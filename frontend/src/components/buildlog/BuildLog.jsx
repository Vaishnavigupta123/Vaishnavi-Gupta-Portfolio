import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ArrowUpRight, Github, Linkedin, Radar, Terminal } from 'lucide-react'
import SectionHeading from '../ui/SectionHeading'
import Reveal, { RevealGroup, RevealItem } from '../ui/Reveal'
import BuildFilters from './BuildFilters'
import BuildTimeline from './BuildTimeline'
import {
  buildFilterOrder,
  builds,
  buildStatuses,
  comingUp,
  currentlyExploring,
} from '../../data/buildLog'
import { profile } from '../../data/content'

const ALL = 'All'

/** Newest first. Sorting here means the data file does not have to be ordered. */
const sortedBuilds = [...builds].sort((a, b) => b.date.localeCompare(a.date))

/** Every tag in use, ordered by the curated list first, then anything new. */
const tagList = (() => {
  const seen = new Set()
  for (const b of sortedBuilds) for (const t of b.tags ?? []) seen.add(t)
  const known = buildFilterOrder.filter((t) => seen.has(t))
  const extra = [...seen].filter((t) => !buildFilterOrder.includes(t)).sort()
  return [...known, ...extra]
})()

function matchesQuery(build, q) {
  if (!q) return true
  const haystack = [
    build.title,
    build.description,
    build.category,
    ...(build.technologies ?? []),
    ...(build.learned ?? []),
    ...(build.tags ?? []),
  ]
    .join(' ')
    .toLowerCase()
  return haystack.includes(q)
}

/** "3 builds · 2 completed · 1 in progress" */
function useSummary() {
  return useMemo(() => {
    const counts = sortedBuilds.reduce((acc, b) => {
      acc[b.status] = (acc[b.status] ?? 0) + 1
      return acc
    }, {})
    const parts = [`${sortedBuilds.length} ${sortedBuilds.length === 1 ? 'build' : 'builds'}`]
    for (const key of Object.keys(buildStatuses)) {
      if (counts[key]) parts.push(`${counts[key]} ${buildStatuses[key].label.toLowerCase()}`)
    }
    return parts.join('  ·  ')
  }, [])
}

export default function BuildLog() {
  const [filter, setFilter] = useState(ALL)
  const [query, setQuery] = useState('')
  const searchRef = useRef(null)
  const summary = useSummary()

  const normalizedQuery = query.trim().toLowerCase()

  // Search first, so the filter counts describe the current search.
  const searched = useMemo(
    () => sortedBuilds.filter((b) => matchesQuery(b, normalizedQuery)),
    [normalizedQuery]
  )

  const filters = useMemo(
    () => [
      { label: ALL, count: searched.length },
      ...tagList.map((tag) => ({
        label: tag,
        count: searched.filter((b) => b.tags?.includes(tag)).length,
      })),
    ],
    [searched]
  )

  const visible = useMemo(
    () => (filter === ALL ? searched : searched.filter((b) => b.tags?.includes(filter))),
    [searched, filter]
  )

  const reset = useCallback(() => {
    setFilter(ALL)
    setQuery('')
  }, [])

  // "/" focuses search, the way a developer tool would.
  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey) return
      const tag = e.target?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || e.target?.isContentEditable) return
      e.preventDefault()
      searchRef.current?.focus()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const github = profile.socials.find((s) => s.label === 'GitHub')
  const linkedin = profile.socials.find((s) => s.label === 'LinkedIn')

  return (
    <section id="buildlog" className="section">
      <SectionHeading
        eyebrow="Engineering journal"
        title="Build *Log*"
        subtitle="Things I build, break, understand, and learn along the way."
      />

      <Reveal delay={0.08}>
        <p className="-mt-8 mb-12 font-mono text-[11.5px] uppercase tracking-[0.16em] text-slate-600">
          {summary}
        </p>
      </Reveal>

      <BuildFilters
        filters={filters}
        active={filter}
        onFilterChange={setFilter}
        query={query}
        onQueryChange={setQuery}
        inputRef={searchRef}
      />

      <div className="grid gap-12 lg:grid-cols-[minmax(0,1fr)_17rem] lg:gap-10">
        {/* Currently exploring — first on mobile, right rail on desktop */}
        <aside className="lg:order-2">
          <div className="lg:sticky lg:top-28">
            <Reveal direction="up">
              <div className="rounded-2xl border border-white/[0.08] bg-white/[0.02] p-5">
                <h3 className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.18em] text-accent">
                  <Radar aria-hidden="true" className="h-3.5 w-3.5" />
                  Currently exploring
                </h3>
                <p className="mt-2 text-[12.5px] leading-relaxed text-slate-500">
                  Concepts I am reading and experimenting with right now — not finished work.
                </p>

                <ul className="mt-5 space-y-3.5">
                  {currentlyExploring.map(({ topic, note }) => (
                    <li key={topic} className="group flex gap-2.5">
                      <span
                        aria-hidden="true"
                        className="mt-[3px] font-mono text-[12px] text-slate-600 transition-colors duration-300 group-hover:text-accent"
                      >
                        →
                      </span>
                      <span className="min-w-0">
                        <span className="block text-[13.5px] font-medium text-slate-300 transition-colors duration-300 group-hover:text-white">
                          {topic}
                        </span>
                        {note && (
                          <span className="mt-0.5 block font-mono text-[11px] leading-relaxed text-slate-600">
                            {note}
                          </span>
                        )}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            </Reveal>
          </div>
        </aside>

        {/* Timeline */}
        <div className="min-w-0 lg:order-1">
          <BuildTimeline builds={visible} onReset={reset} />
        </div>
      </div>

      {/* Coming up — deliberately different from anything shipped */}
      <Reveal direction="up" className="mt-20">
        <div className="rounded-2xl border border-dashed border-white/[0.11] bg-white/[0.015] p-6 sm:p-8">
          <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
            <h3 className="font-mono text-[11px] uppercase tracking-[0.18em] text-slate-400">
              Coming up
            </h3>
            <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-slate-600">
              Planned · not started
            </p>
          </div>

          <RevealGroup className="mt-6 grid gap-x-8 gap-y-5 sm:grid-cols-2" stagger={0.06}>
            {comingUp.map((item) => (
              <RevealItem key={item.id}>
                <div className="flex items-start gap-4 border-t border-white/[0.06] pt-4">
                  <span className="font-mono text-[12px] tabular-nums text-slate-700">
                    {String(item.id).padStart(2, '0')}
                  </span>
                  <span className="min-w-0">
                    <span className="block text-[14px] font-medium text-slate-400">
                      {item.title}
                    </span>
                    {item.note && (
                      <span className="mt-1 block font-mono text-[11px] leading-relaxed text-slate-600">
                        {item.note}
                      </span>
                    )}
                  </span>
                </div>
              </RevealItem>
            ))}
          </RevealGroup>
        </div>
      </Reveal>

      {/* CTA */}
      <Reveal direction="up" className="mt-16">
        <div className="relative overflow-hidden rounded-2xl glass px-6 py-8 sm:px-10 sm:py-10">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -left-20 -top-24 h-56 w-56 rounded-full bg-accent/10 blur-3xl"
          />
          <div className="relative flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="flex items-center gap-2.5 font-display text-xl font-semibold text-white sm:text-2xl">
                <Terminal aria-hidden="true" className="h-5 w-5 text-accent" />
                Follow the build journey
              </h3>
              <p className="mt-2 max-w-md text-[14px] leading-relaxed text-slate-400">
                New experiments, engineering notes and things I&apos;m learning.
              </p>
            </div>

            <div className="flex flex-wrap gap-3">
              {github && (
                <a
                  href={github.url}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="btn-ghost !px-5 !py-2.5 !text-[13px]"
                >
                  <Github className="h-4 w-4" />
                  GitHub
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </a>
              )}
              {linkedin && (
                <a
                  href={linkedin.url}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="btn-ghost !px-5 !py-2.5 !text-[13px]"
                >
                  <Linkedin className="h-4 w-4" />
                  LinkedIn
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </a>
              )}
            </div>
          </div>
        </div>
      </Reveal>
    </section>
  )
}
