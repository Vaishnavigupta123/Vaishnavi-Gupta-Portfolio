import { useCallback, useEffect, useState } from 'react'
import { rag } from '../../lib/ragClient'
import { sharedOverlap } from '../../lib/ragApi'

export default function ChunkInspector({ document }) {
  const [chunks, setChunks] = useState([])
  const [page, setPage] = useState(0)
  const [total, setTotal] = useState(0)
  const [hasMore, setHasMore] = useState(false)
  const [error, setError] = useState('')
  const ready = document.status === 'completed'

  const load = useCallback(
    async (next) => {
      try {
        const result = await rag.listChunks(document.id, next)
        // Keyed by page position, so running twice (React strict mode) cannot duplicate.
        setChunks((old) => [...old.slice(0, (next - 1) * 50), ...result.chunks])
        setPage(next)
        setTotal(result.total)
        setHasMore(result.hasMore)
        setError('')
      } catch (err) {
        setError(err.message)
      }
    },
    [document.id]
  )

  useEffect(() => {
    if (ready) load(1)
  }, [ready, load])

  if (!ready) return null

  return (
    <section className="glass rounded-2xl p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-display text-base font-semibold text-slate-100">
          Chunks <span className="text-slate-500">({total})</span>
        </h2>
        <p className="text-[11px] text-slate-500">
          <mark className="rounded bg-accent-warm/25 px-1 text-violet-200">highlighted</mark> text
          is repeated from the previous chunk (overlap)
        </p>
      </div>

      {error && <p className="mt-3 text-[13px] text-rose-300">{error}</p>}

      <ol className="mt-4 space-y-3">
        {chunks.map((chunk, i) => {
          const repeated = sharedOverlap(chunks[i - 1]?.content, chunk.content)
          return (
            <li key={chunk.id} className="rounded-xl border border-white/10 bg-white/[0.02] p-4">
              <p className="font-mono text-[11px] text-slate-500">
                #{chunk.index + 1} · {chunk.char_count} chars · ~{chunk.token_count} tokens
              </p>
              <p className="mt-2 whitespace-pre-wrap break-words text-[13px] leading-relaxed text-slate-300">
                {repeated > 0 && (
                  <mark className="rounded bg-accent-warm/25 text-violet-200">
                    {chunk.content.slice(0, repeated)}
                  </mark>
                )}
                {chunk.content.slice(repeated)}
              </p>
            </li>
          )
        })}
      </ol>

      {hasMore && (
        <button type="button" onClick={() => load(page + 1)} className="btn-ghost mt-4 w-full">
          Load more
        </button>
      )}
    </section>
  )
}
