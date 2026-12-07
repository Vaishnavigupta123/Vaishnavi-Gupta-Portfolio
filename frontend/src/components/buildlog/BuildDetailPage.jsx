import { useEffect, useMemo } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, ArrowRight } from 'lucide-react'
import BuildArticle from './BuildArticle'
import Reveal from '../ui/Reveal'
import { builds } from '../../data/buildLog'
import { profile } from '../../data/content'

const DEFAULT_TITLE = `${profile.name} — ${profile.role}`

/** Newest first, so "previous" means the build before this one chronologically. */
const ordered = [...builds].sort((a, b) => b.date.localeCompare(a.date))

/**
 * Dedicated page for one build: /build-log/:slug
 *
 * Sets the document title so a shared link reads correctly in a browser tab
 * and in search results. Note that link-preview crawlers (LinkedIn, WhatsApp,
 * Twitter) do not run JavaScript, so they still show the static tags from
 * index.html — per-build previews would need prerendering.
 */
export default function BuildDetailPage() {
  const { slug } = useParams()

  const index = ordered.findIndex((b) => b.slug === slug)
  const build = index === -1 ? null : ordered[index]

  const { newer, older } = useMemo(
    () => ({
      newer: index > 0 ? ordered[index - 1] : null,
      older: index !== -1 && index < ordered.length - 1 ? ordered[index + 1] : null,
    }),
    [index]
  )

  useEffect(() => {
    document.title = build ? `${build.title} — Build Log · ${profile.name}` : `Build not found — ${profile.name}`

    const meta = document.querySelector('meta[name="description"]')
    const previous = meta?.getAttribute('content')
    if (meta && build) meta.setAttribute('content', build.description)

    return () => {
      document.title = DEFAULT_TITLE
      if (meta && previous != null) meta.setAttribute('content', previous)
    }
  }, [build])

  if (!build) {
    return (
      <main className="section min-h-[70vh] pt-32">
        <div className="mx-auto max-w-lg text-center">
          <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-slate-600">404</p>
          <h1 className="mt-4 font-display text-2xl font-bold text-white sm:text-3xl">
            That build does not exist
          </h1>
          <p className="mt-3 text-[14px] leading-relaxed text-slate-400">
            The link may be out of date, or the write-up has not been published yet.
          </p>
          <Link to="/#buildlog" className="btn-ghost mt-8 !text-[13px]">
            <ArrowLeft className="h-4 w-4" />
            Back to the Build Log
          </Link>
        </div>
      </main>
    )
  }

  return (
    <main className="section max-w-3xl pt-28 sm:pt-32">
      <Reveal direction="up" duration={0.5}>
        <Link
          to="/#buildlog"
          className="inline-flex items-center gap-2 rounded-lg border border-white/10 bg-white/[0.03]
                     px-3.5 py-2 text-[12.5px] font-medium text-slate-400 transition-all duration-300
                     hover:-translate-x-0.5 hover:border-white/25 hover:text-white
                     focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent
                     focus-visible:ring-offset-2 focus-visible:ring-offset-ink-950"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Build Log
        </Link>
      </Reveal>

      <Reveal direction="up" delay={0.06} className="mt-10">
        <BuildArticle build={build} />
      </Reveal>

      {(newer || older) && (
        <nav
          aria-label="More builds"
          className="mt-16 grid gap-3 border-t border-white/[0.07] pt-8 sm:grid-cols-2"
        >
          {older ? (
            <Link
              to={`/build-log/${older.slug}`}
              className="group rounded-xl border border-white/[0.08] bg-white/[0.02] p-4
                         transition-colors duration-300 hover:border-accent/30 hover:bg-white/[0.04]
                         focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              <span className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.16em] text-slate-600">
                <ArrowLeft className="h-3 w-3 transition-transform duration-300 group-hover:-translate-x-0.5" />
                Previous build
              </span>
              <span className="mt-2 block text-[14px] font-medium text-slate-300 transition-colors group-hover:text-white">
                {older.title}
              </span>
            </Link>
          ) : (
            <span />
          )}

          {newer && (
            <Link
              to={`/build-log/${newer.slug}`}
              className="group rounded-xl border border-white/[0.08] bg-white/[0.02] p-4 text-right
                         transition-colors duration-300 hover:border-accent/30 hover:bg-white/[0.04]
                         focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              <span className="flex items-center justify-end gap-1.5 font-mono text-[10px] uppercase tracking-[0.16em] text-slate-600">
                Next build
                <ArrowRight className="h-3 w-3 transition-transform duration-300 group-hover:translate-x-0.5" />
              </span>
              <span className="mt-2 block text-[14px] font-medium text-slate-300 transition-colors group-hover:text-white">
                {newer.title}
              </span>
            </Link>
          )}
        </nav>
      )}
    </main>
  )
}
