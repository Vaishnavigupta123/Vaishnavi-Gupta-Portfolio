/**
 * Client for the RAG backend. Everything environment-specific (address, fetch,
 * storage) is passed in, so it runs the same in the browser and under node:test.
 */
const SESSION_KEY = 'rag-session-id'

export class RagApiError extends Error {
  constructor(code, message, status = 0) {
    super(message)
    this.name = 'RagApiError'
    this.code = code
    this.status = status
  }
}

function newSessionId() {
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
}

export function createRagClient({ baseUrl, fetchImpl, storage }) {
  const root = (baseUrl || '').replace(/\/+$/, '')
  let session = null

  // Anonymous id: the backend uses it to keep each visitor's documents private.
  function sessionId() {
    if (session) return session
    try {
      session = storage.getItem(SESSION_KEY)
    } catch {
      session = null
    }
    if (!session) {
      session = newSessionId()
      try {
        storage.setItem(SESSION_KEY, session)
      } catch {
        // storage blocked: the id lasts as long as the tab
      }
    }
    return session
  }

  async function request(path, options = {}) {
    if (!root) {
      throw new RagApiError('not_configured', 'The demo server is not connected yet.')
    }

    let response
    try {
      response = await fetchImpl(`${root}/api/rag${path}`, {
        ...options,
        headers: { ...options.headers, 'X-Session-Id': sessionId() },
      })
    } catch {
      throw new RagApiError('unreachable', 'Cannot reach the server.')
    }

    if (response.status === 204) return null

    const body = await response.json().catch(() => null)
    if (!response.ok || body === null) {
      throw new RagApiError(
        body?.code ?? 'server_error',
        body?.detail ?? body?.session ?? `The server returned an error (${response.status}).`,
        response.status
      )
    }
    return body
  }

  return {
    configured: Boolean(root),
    sessionId,

    async listDocuments() {
      return (await request('/documents/')).results
    },

    uploadDocument(file, { strategy, size, overlap }) {
      const form = new FormData()
      form.append('file', file)
      form.append('strategy', strategy)
      form.append('chunk_size', String(size))
      form.append('chunk_overlap', String(overlap))
      return request('/documents/upload/', { method: 'POST', body: form })
    },

    deleteDocument(id) {
      return request(`/documents/${id}/`, { method: 'DELETE' })
    },

    search({ query, topK, threshold, documentId }) {
      return request('/search/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query,
          top_k: Number(topK),
          threshold: Number(threshold),
          ...(documentId ? { document_id: documentId } : {}),
        }),
      })
    },

    async listChunks(id, page = 1) {
      const body = await request(`/documents/${id}/chunks/?page=${page}`)
      return { chunks: body.results, total: body.count, hasMore: Boolean(body.next) }
    },
  }
}

/**
 * How many leading characters of `next` repeat the end of `previous`.
 * Short matches are ignored: two chunks can share a word by chance.
 */
export function sharedOverlap(previous, next, minimum = 10) {
  if (!previous || !next) return 0
  for (let n = Math.min(previous.length, next.length); n >= minimum; n -= 1) {
    if (previous.endsWith(next.slice(0, n))) return n
  }
  return 0
}
