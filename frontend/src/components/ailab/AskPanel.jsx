import { useEffect, useRef, useState } from 'react'
import { Loader2, MessageSquare } from 'lucide-react'
import { rag } from '../../lib/ragClient'

const EXAMPLES = ['What is this document about?', 'List the key points']

const field =
  'w-full rounded-xl border border-white/10 bg-ink-800 px-3 py-2 text-sm text-slate-200 focus:border-accent/60 focus:outline-none'

export default function AskPanel({ documents, selected }) {
  const [query, setQuery] = useState('')
  const [scope, setScope] = useState('all')
  const [answer, setAnswer] = useState(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const running = useRef(null)

  // An answer must not outlive the documents it was written from.
  const askedIn =
    scope === 'selected' ? selected.id : documents.map((d) => `${d.id}:${d.status}`).join()
  useEffect(() => {
    setAnswer(null)
    setMessage('')
    setBusy(false)
    return () => running.current?.abort()
  }, [askedIn])

  const submit = async (e) => {
    e.preventDefault()
    if (busy || !query.trim()) return
    const controller = new AbortController()
    running.current = controller
    setBusy(true)
    setMessage('')
    setAnswer({ text: '', sources: [], trace: null })
    const update = (change) => {
      if (!controller.signal.aborted) setAnswer((prev) => prev && { ...prev, ...change(prev) })
    }
    try {
      await rag.ask({
        query: query.trim(),
        documentId: scope === 'selected' ? selected.id : undefined,
        signal: controller.signal,
        onEvent: (name, data) => {
          if (name === 'sources') update(() => ({ sources: data.sources }))
          if (name === 'token') update((prev) => ({ text: prev.text + data.text }))
          if (name === 'done') update(() => ({ trace: data }))
        },
      })
    } catch (err) {
      if (!controller.signal.aborted) setMessage(err.message)
    } finally {
      if (running.current === controller) setBusy(false)
    }
  }

  return (
    <section className="glass rounded-2xl p-5">
      <h2 className="font-display text-base font-semibold text-slate-100">Ask your documents</h2>
      <p className="mt-1 text-[12px] text-slate-500">
        Google Gemini writes the answer from the closest chunks, which are sent to it with your
        question.
      </p>

      <form onSubmit={submit} className="mt-4 space-y-3">
        <div className="flex gap-2">
          <input
            type="text"
            value={query}
            maxLength={500}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="What do you want to know?"
            aria-label="Question to answer"
            className={`${field} flex-1`}
          />
          <button
            type="submit"
            disabled={busy || !query.trim()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-accent/40 bg-accent/10 px-4 text-sm font-semibold text-slate-100 transition-colors hover:border-accent disabled:cursor-not-allowed disabled:opacity-50"
          >
            {busy ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <MessageSquare className="h-4 w-4" />
            )}
            Ask
          </button>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-[12px] text-slate-500">
          Try:
          {EXAMPLES.map((example) => (
            <button
              key={example}
              type="button"
              onClick={() => setQuery(example)}
              className="rounded-full border border-white/10 px-3 py-1 text-slate-300 transition-colors hover:border-accent/60"
            >
              {example}
            </button>
          ))}
        </div>
        <label className="block text-[12px] text-slate-400">
          Answer from
          <select value={scope} onChange={(e) => setScope(e.target.value)} className={`${field} mt-1`}>
            <option value="all">All documents</option>
            <option value="selected">{selected.filename}</option>
          </select>
        </label>
      </form>

      {message && (
        <p role="alert" className="mt-3 text-[13px] text-rose-300">
          {message}
        </p>
      )}

      {answer && (
        <div className="mt-5">
          <p
            aria-live="polite"
            className="whitespace-pre-wrap break-words text-[14px] leading-relaxed text-slate-200"
          >
            {answer.text || (busy ? 'Thinking…' : '')}
          </p>

          {answer.trace?.model && (
            <p className="mt-2 font-mono text-[11px] text-slate-500">
              {answer.trace.model} · answered in {answer.trace.generation_ms} ms ·{' '}
              {answer.trace.candidates} chunks searched
            </p>
          )}

          {answer.sources.length > 0 && (
            <div className="mt-4 space-y-2">
              <h3 className="text-[12px] font-semibold text-slate-400">Sources</h3>
              {answer.sources.map((source) => (
                <details
                  key={source.chunk_id}
                  className="rounded-xl border border-white/10 bg-white/[0.03] p-3"
                >
                  <summary className="cursor-pointer break-all font-mono text-[11px] text-slate-400">
                    [{source.number}] {source.filename} · #{source.index + 1} · similarity{' '}
                    {source.score.toFixed(3)}
                  </summary>
                  <p className="mt-2 whitespace-pre-wrap break-words text-[13px] leading-relaxed text-slate-300">
                    {source.content}
                  </p>
                </details>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  )
}
