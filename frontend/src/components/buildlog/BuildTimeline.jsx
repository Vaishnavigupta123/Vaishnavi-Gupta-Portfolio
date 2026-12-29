import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { SearchX } from 'lucide-react'
import BuildCard from './BuildCard'
import { formatDayMonth, getYear } from '../../data/buildLog'

/** Rail geometry — one place to change, used by the line, the node and the date. */
const RAIL = 'left-[1.15rem] sm:left-[4.65rem]'
const RAIL_PAD = 'pl-12 sm:pl-[7.5rem]'

/** Groups an already-sorted list into [{ year, items }] buckets. */
function groupByYear(items) {
  const groups = []
  for (const item of items) {
    const year = getYear(item.date)
    const last = groups[groups.length - 1]
    if (last && last.year === year) last.items.push(item)
    else groups.push({ year, items: [item] })
  }
  return groups
}

function TimelineEntry({ build, reduced }) {
  return (
    <motion.li
      layout
      initial={reduced ? false : { opacity: 0, y: 24 }}
      whileInView={reduced ? undefined : { opacity: 1, y: 0 }}
      exit={reduced ? undefined : { opacity: 0, y: -12, scale: 0.98 }}
      viewport={{ once: true, amount: 0.15 }}
      transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
      className={`group/entry relative pb-8 last:pb-0 ${RAIL_PAD}`}
    >
      {/* connector line — stops at the last entry of the group */}
      <span
        aria-hidden="true"
        className={`absolute ${RAIL} top-3 bottom-0 w-px -translate-x-1/2
                    bg-gradient-to-b from-white/[0.14] to-white/[0.03]`}
      />

      {/* date on the rail (desktop) */}
      <span
        className={`absolute left-0 top-[0.35rem] hidden w-[3.9rem] text-right font-mono text-[11px]
                    tracking-wide text-slate-500 transition-colors duration-300
                    group-hover/entry:text-slate-300 sm:block`}
      >
        {formatDayMonth(build.date)}
      </span>

      {/* node */}
      <span
        aria-hidden="true"
        className={`absolute ${RAIL} top-[0.3rem] grid h-[1.15rem] w-[1.15rem] -translate-x-1/2
                    place-items-center rounded-full border border-white/15 bg-ink-900
                    transition-colors duration-300 group-hover/entry:border-accent/50`}
      >
        <span className="h-1.5 w-1.5 rounded-full bg-accent/60 transition-all duration-300 group-hover/entry:bg-accent group-hover/entry:shadow-glow" />
      </span>

      {/* date above the card (mobile) */}
      <span className="mb-2 block font-mono text-[11px] tracking-wide text-slate-500 sm:hidden">
        {formatDayMonth(build.date)}
      </span>

      <BuildCard build={build} />
    </motion.li>
  )
}

function EmptyState({ onReset }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      className="rounded-2xl border border-dashed border-white/10 bg-white/[0.02] px-6 py-14 text-center"
    >
      <SearchX aria-hidden="true" className="mx-auto h-6 w-6 text-slate-600" />
      <p className="mt-4 font-mono text-[13px] text-slate-400">No builds match that filter.</p>
      <p className="mt-1.5 text-[13px] text-slate-600">
        Try a different category, or search for a technology.
      </p>
      <button
        type="button"
        onClick={onReset}
        className="mt-5 rounded-full border border-white/12 bg-white/[0.04] px-4 py-2 text-[12.5px]
                   font-medium text-slate-300 transition-colors hover:border-accent/40 hover:text-white
                   focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent
                   focus-visible:ring-offset-2 focus-visible:ring-offset-ink-950"
      >
        Reset filters
      </button>
    </motion.div>
  )
}

/**
 * Vertical engineering timeline, newest first, grouped by year.
 */
export default function BuildTimeline({ builds, onReset }) {
  const reduced = useReducedMotion()
  const groups = groupByYear(builds)

  if (builds.length === 0) return <EmptyState onReset={onReset} />

  return (
    <div>
      {groups.map(({ year, items }) => (
        <section key={year} aria-label={`Builds from ${year}`}>
          {/* year marker */}
          <div className={`relative mb-6 flex items-center gap-3 ${RAIL_PAD}`}>
            <span
              aria-hidden="true"
              className={`absolute ${RAIL} top-1/2 h-px w-3 -translate-x-1/2 bg-white/10`}
            />
            <span className="absolute left-0 top-1/2 hidden w-[3.9rem] -translate-y-1/2 text-right font-mono text-[13px] font-semibold tracking-[0.18em] text-slate-300 sm:block">
              {year}
            </span>
            <span className="font-mono text-[13px] font-semibold tracking-[0.18em] text-slate-300 sm:hidden">
              {year}
            </span>
            <span
              aria-hidden="true"
              className="h-px flex-1 bg-gradient-to-r from-white/10 to-transparent"
            />
          </div>

          <ol className="relative">
            <AnimatePresence mode="popLayout" initial={false}>
              {items.map((build) => (
                <TimelineEntry key={build.slug} build={build} reduced={reduced} />
              ))}
            </AnimatePresence>
          </ol>
        </section>
      ))}
    </div>
  )
}
