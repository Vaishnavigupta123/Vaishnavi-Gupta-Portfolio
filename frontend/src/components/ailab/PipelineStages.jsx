import { statusStyle } from './DocumentList'

const TITLES = { ingestion: 'Upload', extraction: 'Text extraction', chunking: 'Chunking', embedding: 'Embedding' }

/** Turns the facts the backend recorded for a stage into one readable line. */
function describe(name, details) {
  if (name === 'ingestion' && details.size_bytes != null) {
    return `${(details.size_bytes / 1024).toFixed(1)} KB · ${details.file_type.toUpperCase()}`
  }
  if (name === 'extraction' && details.chars != null) {
    const pages = details.pages ? ` · ${details.pages} pages` : ''
    return `${details.chars.toLocaleString()} characters${pages}`
  }
  if (name === 'chunking' && details.chunks != null) {
    return `${details.chunks} chunks · ${details.strategy} · size ${details.size}, overlap ${details.overlap} · avg ${details.avg_chunk_chars} chars`
  }
  if (name === 'embedding' && details.embeddings != null) {
    const cut = details.truncated_chunks
      ? ` · ${details.truncated_chunks} longer than the model limit, so only their start was embedded`
      : ''
    return `${details.embeddings} vectors · ${details.dimensions} dimensions · ${details.model}${cut}`
  }
  return ''
}

export default function PipelineStages({ document }) {
  return (
    <section className="glass rounded-2xl p-5">
      <h2 className="font-display text-base font-semibold text-slate-100">Pipeline</h2>
      <ol className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {document.stages.map((stage, i) => (
          <li key={stage.name} className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
            <div className="flex items-center justify-between font-mono text-[11px]">
              <span className="text-slate-600">0{i + 1}</span>
              <span className={statusStyle[stage.status]}>{stage.status}</span>
            </div>
            <p className="mt-1.5 text-[13px] font-semibold text-slate-200">
              {TITLES[stage.name] ?? stage.name}
            </p>
            <p className="mt-1 break-words text-[12px] leading-relaxed text-slate-400">
              {describe(stage.name, stage.details ?? {})}
            </p>
            {stage.duration_ms != null && stage.name !== 'ingestion' && (
              <p className="mt-1 font-mono text-[11px] text-slate-500">{stage.duration_ms} ms</p>
            )}
          </li>
        ))}
      </ol>
      {document.status === 'failed' && (
        <p role="alert" className="mt-3 text-[13px] text-rose-300">
          {document.error_message}
        </p>
      )}
    </section>
  )
}
