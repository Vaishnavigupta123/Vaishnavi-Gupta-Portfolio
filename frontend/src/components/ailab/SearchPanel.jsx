import { useEffect, useState } from 'react'
import { Info, Loader2, Search } from 'lucide-react'
import { rag } from '../../lib/ragClient'

const field =
  'mt-1 w-full rounded-xl border border-white/10 bg-ink-800 px-3 py-2 text-sm text-slate-200 focus:border-accent/60 focus:outline-none'

/** A retrieved chunk, shortened so that several results fit on one screen. */
function ChunkText({ text }) {
  const [open, setOpen] = useState(false)
  const long = text.length > 280
  return (
    <>
      <p
        className={`mt-2 whitespace-pre-wrap break-words text-[13px] leading-relaxed text-slate-300 ${
          long && !open ? 'line-clamp-4' : ''
        }`}
      >
        {text}
      </p>
      {long && (
        <button
          type="button"
          onClick={() => setOpen(!open)}
          className="mt-1 text-[12px] font-semibold text-accent hover:underline"
        >
          {open ? 'Show less' : 'Show full chunk'}
        </button>
      )}
    </>
  )
}

export default function SearchPanel({ documents, selected }) {
  const [query, setQuery] = useState('')
  const [scope, setScope] = useState('all')
  const [topK, setTopK] = useState(5)
  const [threshold, setThreshold] = useState(0)
  const [response, setResponse] = useState(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')

  // Results must not outlive what they were searched in.
  const searchedIn =
    scope === 'selected' ? selected.id : documents.map((d) => `${d.id}:${d.status}`).join()
  useEffect(() => {
    setResponse(null)
    setMessage('')
  }, [searchedIn])

  const submit = async (e) => {
    e.preventDefault()
    if (busy || !query.trim()) return
    setBusy(true)
    setMessage('')
    try {
      const documentId = scope === 'selected' ? selected.id : undefined
      setResponse(await rag.search({ query: query.trim(), topK, threshold, documentId }))
    } catch (err) {
      setResponse(null)
      setMessage(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="glass rounded-2xl p-5">
      <h2 className="font-display text-base font-semibold text-slate-100">Semantic search</h2>
      <p className="mt-1 text-[12px] text-slate-500">
        Finds the chunks closest in meaning to your question, without writing an answer.
      </p>
      <p className="mt-3 flex gap-2 rounded-xl border border-accent/25 bg-accent/[0.07] px-3 py-2 text-[12px] leading-relaxed text-slate-300">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent" />
        Search always returns the closest chunks, even if none of them answer your question. A
        higher score means closer, not correct.
      </p>

      <form onSubmit={submit} className="mt-4 space-y-3">
        <div className="flex gap-2">
          <input
            type="text"
            value={query}
            maxLength={500}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Ask about your documents"
            aria-label="Question"
            className={`${field} mt-0 flex-1`}
          />
          <button
            type="submit"
            disabled={busy || !query.trim()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-accent/40 bg-accent/10 px-4 text-sm font-semibold text-slate-100 transition-colors hover:border-accent disabled:cursor-not-allowed disabled:opacity-50"
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
            Search
          </button>
        </div>

        <div className="grid gap-3 text-[12px] text-slate-400 sm:grid-cols-3">
          <label>
            Search in
            <select value={scope} onChange={(e) => setScope(e.target.value)} className={field}>
              <option value="all">All documents</option>
              <option value="selected">{selected.filename}</option>
            </select>
          </label>
          <label>
            Results (top K)
            <input
              type="number"
              min={1}
              max={10}
              value={topK}
              onChange={(e) => setTopK(e.target.value)}
              className={field}
            />
          </label>
          <label>
            Minimum similarity
            <input
              type="number"
              min={0}
              max={1}
              step={0.05}
              value={threshold}
              onChange={(e) => setThreshold(e.target.value)}
              className={field}
            />
          </label>
        </div>
      </form>

      {message && (
        <p role="alert" className="mt-3 text-[13px] text-rose-300">
          {message}
        </p>
      )}

      {response && (
        <div className="mt-5">
          <p className="font-mono text-[11px] text-slate-500">
            {response.model} · {response.dimensions} dimensions · question embedded in{' '}
            {response.embedding_ms} ms · {response.candidates} chunks searched in{' '}
            {response.search_ms} ms
          </p>

          {response.candidates === 0 && (
            <p className="mt-3 text-[13px] text-amber-200">
              Nothing to search yet. Documents uploaded before embeddings were added need to be
              deleted and uploaded again.
            </p>
          )}
          {response.candidates > 0 && response.results.length === 0 && (
            <p className="mt-3 text-[13px] text-amber-200">
              No chunk reached the minimum similarity. Lower it and search again.
            </p>
          )}

          <ol className="mt-3 space-y-3">
            {response.results.map((hit, i) => (
              <li key={hit.chunk_id} className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
                <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px]">
                  <span className="break-all text-slate-500">
                    {i + 1}. {hit.filename} · #{hit.index + 1}
                  </span>
                  <span className="text-accent">similarity {hit.score.toFixed(3)}</span>
                </div>
                <div className="mt-2 h-1 rounded-full bg-white/10">
                  <div
                    className="h-1 rounded-full bg-accent"
                    style={{ width: `${Math.max(0, Math.min(1, hit.score)) * 100}%` }}
                  />
                </div>
                <ChunkText text={hit.content} />
              </li>
            ))}
          </ol>
        </div>
      )}
    </section>
  )
}
