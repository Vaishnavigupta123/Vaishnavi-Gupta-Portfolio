import { buildStatuses } from '../../data/buildLog'

/**
 * Status pill for a build entry. Deliberately low-saturation — the status
 * should be readable at a glance without competing with the title.
 */
const TONE = {
  done: {
    dot: 'bg-emerald-300/80',
    text: 'text-emerald-200/90',
    ring: 'border-emerald-300/25 bg-emerald-300/[0.07]',
  },
  active: {
    dot: 'bg-amber-300/90',
    text: 'text-amber-200/90',
    ring: 'border-amber-300/25 bg-amber-300/[0.07]',
  },
  study: {
    dot: 'bg-transparent ring-1 ring-inset ring-slate-400/70',
    text: 'text-slate-300',
    ring: 'border-white/12 bg-white/[0.04]',
  },
  future: {
    dot: 'bg-slate-600',
    text: 'text-slate-500',
    ring: 'border-dashed border-white/12 bg-transparent',
  },
}

export default function StatusBadge({ status, className = '' }) {
  const meta = buildStatuses[status]
  if (!meta) return null

  const tone = TONE[meta.tone] ?? TONE.study

  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1
                  font-mono text-[10px] uppercase tracking-[0.12em] ${tone.ring} ${tone.text} ${className}`}
    >
      <span className="relative grid h-2 w-2 place-items-center" aria-hidden="true">
        <span className={`h-2 w-2 rounded-full ${tone.dot}`} />
        {meta.tone === 'active' && (
          <span className="absolute inset-0 animate-ping rounded-full bg-amber-300/40" />
        )}
      </span>
      {meta.label}
    </span>
  )
}
