import test from 'node:test'
import assert from 'node:assert/strict'
import { createRagClient, sharedOverlap } from '../src/lib/ragApi.js'

function memoryStorage() {
  const data = new Map()
  return { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, v) }
}

/** A fetch that answers with one canned response and records every call. */
function fakeFetch(status, body) {
  const calls = []
  const impl = async (url, options = {}) => {
    calls.push({ url, options })
    const text = typeof body === 'string' ? body : body === null ? null : JSON.stringify(body)
    return new Response(text, { status })
  }
  return { impl, calls }
}

function client(fetchImpl, overrides = {}) {
  return createRagClient({
    baseUrl: 'http://api.test/',
    fetchImpl,
    storage: memoryStorage(),
    ...overrides,
  })
}

test('session id is valid for the backend and survives a reload', () => {
  const storage = memoryStorage()
  const first = client(null, { storage }).sessionId()
  assert.match(first, /^[A-Za-z0-9_-]{16,64}$/)
  assert.equal(client(null, { storage }).sessionId(), first)
})

test('blocked storage still gives one stable session id', () => {
  const storage = {
    getItem: () => {
      throw new Error('blocked')
    },
    setItem: () => {
      throw new Error('blocked')
    },
  }
  const api = client(null, { storage })
  assert.match(api.sessionId(), /^[A-Za-z0-9_-]{16,64}$/)
  assert.equal(api.sessionId(), api.sessionId())
})

test('listDocuments sends the session header and returns the results', async () => {
  const { impl, calls } = fakeFetch(200, { count: 1, next: null, results: [{ id: 'a' }] })
  const api = client(impl)
  assert.deepEqual(await api.listDocuments(), [{ id: 'a' }])
  assert.equal(calls[0].url, 'http://api.test/api/rag/documents/')
  assert.equal(calls[0].options.headers['X-Session-Id'], api.sessionId())
})

test('uploadDocument posts the file with the chunking options', async () => {
  const { impl, calls } = fakeFetch(201, { id: 'a' })
  await client(impl).uploadDocument(new Blob(['hello']), {
    strategy: 'fixed',
    size: 500,
    overlap: 50,
  })
  const { url, options } = calls[0]
  assert.equal(url, 'http://api.test/api/rag/documents/upload/')
  assert.equal(options.method, 'POST')
  assert.equal(options.body.get('strategy'), 'fixed')
  assert.equal(options.body.get('chunk_size'), '500')
  assert.equal(options.body.get('chunk_overlap'), '50')
  assert.ok(options.body.get('file'))
  assert.equal(options.headers['Content-Type'], undefined)
})

test('deleteDocument accepts an empty 204 reply', async () => {
  const { impl, calls } = fakeFetch(204, null)
  await client(impl).deleteDocument('abc')
  assert.equal(calls[0].url, 'http://api.test/api/rag/documents/abc/')
  assert.equal(calls[0].options.method, 'DELETE')
})

test('listChunks returns one page and says whether more exist', async () => {
  const { impl, calls } = fakeFetch(200, {
    count: 60,
    next: 'http://api.test/?page=2',
    results: [{ index: 0 }],
  })
  assert.deepEqual(await client(impl).listChunks('abc', 1), {
    chunks: [{ index: 0 }],
    total: 60,
    hasMore: true,
  })
  assert.equal(calls[0].url, 'http://api.test/api/rag/documents/abc/chunks/?page=1')
})

test('an API error keeps its code and readable message', async () => {
  const { impl } = fakeFetch(409, { code: 'duplicate', detail: 'Already there.' })
  await assert.rejects(client(impl).listDocuments(), {
    code: 'duplicate',
    message: 'Already there.',
    status: 409,
  })
})

test('the session error shape is readable too', async () => {
  const { impl } = fakeFetch(400, { session: 'Missing or invalid X-Session-Id header.' })
  await assert.rejects(client(impl).listDocuments(), {
    message: 'Missing or invalid X-Session-Id header.',
  })
})

test('an HTML error page becomes a plain message', async () => {
  const { impl } = fakeFetch(502, '<html>Bad gateway</html>')
  await assert.rejects(client(impl).listDocuments(), {
    code: 'server_error',
    message: 'The server returned an error (502).',
  })
})

test('a network failure is reported as unreachable', async () => {
  const api = client(async () => {
    throw new TypeError('fetch failed')
  })
  await assert.rejects(api.listDocuments(), { code: 'unreachable' })
})

test('without an API address nothing is requested', async () => {
  const { impl, calls } = fakeFetch(200, { results: [] })
  const api = client(impl, { baseUrl: '' })
  assert.equal(api.configured, false)
  await assert.rejects(api.listDocuments(), { code: 'not_configured' })
  assert.equal(calls.length, 0)
})

test('sharedOverlap finds the text repeated from the previous chunk', () => {
  const prev = 'Django serves the API. Postgres stores the vectors.'
  const next = 'Postgres stores the vectors. React draws the page.'
  assert.equal(sharedOverlap(prev, next), 'Postgres stores the vectors.'.length)
})

test('sharedOverlap ignores tiny coincidences and missing neighbours', () => {
  assert.equal(sharedOverlap('abc the', 'the end'), 0)
  assert.equal(sharedOverlap(undefined, 'anything at all here'), 0)
})

test('search posts the question and settings as JSON', async () => {
  const { impl, calls } = fakeFetch(200, { results: [] })
  const api = client(impl)
  await api.search({ query: 'what is rag', topK: '3', threshold: '0.4', documentId: 'abc' })
  assert.equal(calls[0].url, 'http://api.test/api/rag/search/')
  assert.equal(calls[0].options.method, 'POST')
  assert.equal(calls[0].options.headers['Content-Type'], 'application/json')
  assert.equal(calls[0].options.headers['X-Session-Id'], api.sessionId())
  assert.deepEqual(JSON.parse(calls[0].options.body), {
    query: 'what is rag',
    top_k: 3,
    threshold: 0.4,
    document_id: 'abc',
  })
})

test('search over all documents sends no document id', async () => {
  const { impl, calls } = fakeFetch(200, { results: [] })
  await client(impl).search({ query: 'q', topK: 5, threshold: 0 })
  assert.equal('document_id' in JSON.parse(calls[0].options.body), false)
})
