import { Link, useNavigate } from 'react-router-dom'
import { BookOpen, ExternalLink, Github, Linkedin, Sparkles } from 'lucide-react'
import SpotlightCard from '../ui/SpotlightCard'
import StatusBadge from './StatusBadge'
import { buildNumber, formatMonthYear } from '../../data/buildLog'

/** Small labelled row — keeps TECH / LEARNED aligned on wide screens. */
function MetaRow({ label, children }) {
  return (
    <div className="grid gap-1.5 sm:grid-cols-[4.5rem_minmax(0,1fr)] sm:gap-x-4">
      <span className="pt-0.5 font-mono text-[10px] uppercase tracking-[0.18em] text-slate-600">
        {label}
      </span>
      <div className="min-w-0">{children}</div>
    </div>
  )
}

function LinkButton({ href, icon: Icon, children }) {
  if (!href) return null
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer noopener"
      onClick={(e) => e.stopPropagation()}
      className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.03]
                 px-3 py-1.5 text-[12.5px] font-medium text-slate-400 transition-all duration-300
                 hover:-translate-y-0.5 hover:border-white/25 hover:text-white
                 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent
                 focus-visible:ring-offset-2 focus-visible:ring-offset-ink-950"
    >
      <Icon className="h-3.5 w-3.5" />
      {children}
    </a>
  )
}

/**
 * One entry in the Build Log.
 *
 * The whole card is clickable for convenience, but the keyboard/AT path is the
 * explicit "Read build" link — so there is exactly one tab stop for reaching
 * the write-up, and no interactive element nested inside another.
 */
export default function BuildCard({ build }) {
  const navigate = useNavigate()
  const {
    id,
    title,
    date,
    category,
    description,
    technologies,
    learned,
    status,
    featured,
    githubUrl,
    demoUrl,
    linkedinUrl,
  } = build

  return (
    <SpotlightCard
      as="article"
      glow="rgba(94,234,212,0.16)"
      className="cursor-pointer p-5 transition-colors duration-500 sm:p-6"
      onClick={() => navigate(`/build-log/${build.slug}`)}
    >
      {/* faint technical grid, only on hover */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-grid-fade bg-grid opacity-0
                   transition-opacity duration-700 group-hover:opacity-100"
      />

      {/* header strip */}
      <div className="relative mb-4 flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-white/[0.06] pb-4">
        <span className="font-mono text-[11px] font-semibold tracking-[0.14em] text-accent">
          BUILD #{buildNumber(id)}
        </span>
        <span aria-hidden="true" className="h-3 w-px bg-white/10" />
        <span className="font-mono text-[11px] uppercase tracking-[0.12em] text-slate-500">
          {formatMonthYear(date)}
        </span>
        <span aria-hidden="true" className="hidden h-3 w-px bg-white/10 sm:block" />
        <span className="hidden font-mono text-[11px] uppercase tracking-[0.12em] text-slate-500 sm:block">
          {category}
        </span>

        <div className="ml-auto flex items-center gap-2">
          {featured && (
            <span
              className="hidden items-center gap-1 rounded-full border border-white/10 bg-white/5
                         px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.12em] text-slate-500 sm:inline-flex"
            >
              <Sparkles className="h-2.5 w-2.5" />
              Featured
            </span>
          )}
          <StatusBadge status={status} />
        </div>
      </div>

      {/* category on mobile, where the header strip is too tight for it */}
      <p className="relative mb-2 font-mono text-[11px] uppercase tracking-[0.12em] text-slate-500 sm:hidden">
        {category}
      </p>

      <h3 className="relative font-display text-[1.35rem] font-semibold leading-snug tracking-[-0.01em] text-white sm:text-2xl">
        {title}
      </h3>

      <p className="relative mt-3 max-w-2xl text-[14px] leading-relaxed text-slate-400">
        {description}
      </p>

      <div className="relative mt-6 space-y-3.5">
        <MetaRow label="Tech">
          <ul className="flex flex-wrap gap-1.5">
            {technologies.map((t) => (
              <li key={t}>
                <span className="chip-accent">{t}</span>
              </li>
            ))}
          </ul>
        </MetaRow>

        <MetaRow label="Learned">
          <p className="font-mono text-[12px] leading-relaxed text-slate-500">
            {learned.join('  ·  ')}
          </p>
        </MetaRow>
      </div>

      {/* actions */}
      <div className="relative mt-6 flex flex-wrap items-center gap-2 border-t border-white/[0.06] pt-5">
        <Link
          to={`/build-log/${build.slug}`}
          onClick={(e) => e.stopPropagation()}
          className="inline-flex items-center gap-1.5 rounded-lg border border-accent/30 bg-accent/[0.08]
                     px-3 py-1.5 text-[12.5px] font-semibold text-accent transition-all duration-300
                     hover:-translate-y-0.5 hover:border-accent/60 hover:bg-accent/[0.14]
                     focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent
                     focus-visible:ring-offset-2 focus-visible:ring-offset-ink-950"
        >
          <BookOpen className="h-3.5 w-3.5" />
          Read build
          <span className="sr-only">: {title}</span>
        </Link>

        <LinkButton href={githubUrl} icon={Github}>
          GitHub
        </LinkButton>
        <LinkButton href={demoUrl} icon={ExternalLink}>
          Live demo
        </LinkButton>
        <LinkButton href={linkedinUrl} icon={Linkedin}>
          LinkedIn post
        </LinkButton>
      </div>
    </SpotlightCard>
  )
}
