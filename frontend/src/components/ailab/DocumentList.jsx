import { FileText, Trash2 } from 'lucide-react'

export const statusStyle = {
  pending: 'text-slate-400',
  processing: 'text-accent-soft animate-pulse',
  completed: 'text-accent',
  failed: 'text-rose-300',
}

export default function DocumentList({ documents, loading, selectedId, onSelect, onDelete }) {
  return (
    <section className="glass rounded-2xl p-5">
      <h2 className="font-display text-base font-semibold text-slate-100">
        Documents <span className="text-slate-500">({documents.length}/5)</span>
      </h2>

      {documents.length === 0 && (
        <p className="mt-3 text-[13px] text-slate-500">{loading ? 'Loading…' : 'Nothing yet.'}</p>
      )}

      <ul className="mt-3 space-y-2">
        {documents.map((doc) => (
          <li
            key={doc.id}
            className={`flex items-center gap-2 rounded-xl border px-3 py-2.5 transition-colors ${
              doc.id === selectedId
                ? 'border-accent/50 bg-white/[0.07]'
                : 'border-white/10 hover:border-white/20'
            }`}
          >
            <button
              type="button"
              onClick={() => onSelect(doc.id)}
              className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
            >
              <FileText className="h-4 w-4 shrink-0 text-slate-500" />
              <span className="min-w-0">
                <span className="block truncate text-[13px] text-slate-200">{doc.filename}</span>
                <span className="text-[11px]">
                  <span className={statusStyle[doc.status]}>{doc.status}</span>
                  {doc.status === 'completed' && (
                    <span className="text-slate-500"> · {doc.chunk_count} chunks</span>
                  )}
                </span>
              </span>
            </button>
            <button
              type="button"
              onClick={() => onDelete(doc.id)}
              aria-label={`Delete ${doc.filename}`}
              className="rounded-lg p-1.5 text-slate-500 transition-colors hover:text-rose-300"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}
