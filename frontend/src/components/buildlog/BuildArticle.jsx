import {
  ArrowDown,
  ExternalLink,
  Github,
  GitBranch,
  Lightbulb,
  Linkedin,
  TriangleAlert,
  Wrench,
} from 'lucide-react'
import StatusBadge from './StatusBadge'
import { buildNumber, formatLongDate } from '../../data/buildLog'

function Section({ title, icon: Icon, children }) {
  return (
    <section className="mt-10 first:mt-0">
      <h2 className="mb-3.5 flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.18em] text-slate-500">
        {Icon && <Icon aria-hidden="true" className="h-3.5 w-3.5 text-slate-600" />}
        {title}
      </h2>
      {children}
    </section>
  )
}

function Prose({ children }) {
  return <p className="text-[14.5px] leading-[1.85] text-slate-400">{children}</p>
}

function BulletList({ items, marker = 'dot' }) {
  return (
    <ul className="space-y-2.5">
      {items.map((item) => (
        <li key={item} className="flex gap-3 text-[14px] leading-[1.8] text-slate-400">
          {marker === 'dot' ? (
            <span
              aria-hidden="true"
              className="mt-[10px] h-1 w-1 shrink-0 rounded-full bg-accent/70"
            />
          ) : (
            <span
              aria-hidden="true"
              className="mt-[1px] shrink-0 font-mono text-[12px] text-slate-600"
            >
              →
            </span>
          )}
          <span>{item}</span>
        </li>
      ))}
    </ul>
  )
}

/** Vertical "how it works" flow — one step per line, arrows between. */
function FlowDiagram({ steps }) {
  return (
    <div className="relative overflow-hidden rounded-xl border border-white/[0.08] bg-ink-950/50 px-4 py-6 sm:px-6">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-grid-fade bg-grid opacity-[0.5]"
      />
      <ol className="relative flex flex-col items-center gap-0">
        {steps.map((step, i) => (
          <li key={step} className="flex flex-col items-center">
            <span
              className="rounded-lg border border-white/10 bg-white/[0.04] px-3.5 py-2 text-center
                         font-mono text-[12px] leading-snug text-slate-300"
            >
              {step}
            </span>
            {i < steps.length - 1 && (
              <ArrowDown aria-hidden="true" className="my-2 h-3.5 w-3.5 text-slate-600" />
            )}
          </li>
        ))}
      </ol>
    </div>
  )
}

/** ASCII architecture block. Scrolls horizontally on narrow screens. */
function ArchitectureBlock({ lines }) {
  return (
    <div className="overflow-hidden rounded-xl border border-white/[0.08] bg-ink-950/60">
      <div className="flex items-center gap-1.5 border-b border-white/[0.06] px-4 py-2.5">
        <span aria-hidden="true" className="h-2 w-2 rounded-full bg-white/12" />
        <span aria-hidden="true" className="h-2 w-2 rounded-full bg-white/12" />
        <span aria-hidden="true" className="h-2 w-2 rounded-full bg-white/12" />
        <span className="ml-2 font-mono text-[10px] uppercase tracking-[0.16em] text-slate-600">
          architecture
        </span>
      </div>
      <pre className="overflow-x-auto px-4 py-4 font-mono text-[11.5px] leading-[1.75] text-slate-400 sm:px-5 sm:text-[12px]">
        <code>{lines.join('\n')}</code>
      </pre>
    </div>
  )
}

function DetailLink({ href, icon: Icon, children }) {
  if (!href) return null
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer noopener"
      className="btn-ghost !px-5 !py-2.5 !text-[13px]"
    >
      <Icon className="h-4 w-4" />
      {children}
    </a>
  )
}

/**
 * The full write-up for one build: header, meta strip and every section the
 * data provides. Sections render only when the data has them, so an
 * in-progress build can publish a partial write-up.
 *
 * Kept separate from the page shell so the article can be dropped into any
 * container without dragging page layout along with it.
 */
export default function BuildArticle({ build }) {
  if (!build) return null

  const d = build.detail ?? {}
  const learned = d.learned ?? build.learned

  return (
    <article className="relative">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-28 -top-32 h-64 w-64 rounded-full bg-accent/10 blur-3xl"
      />

      <header className="relative">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <span className="font-mono text-[11px] font-semibold tracking-[0.14em] text-accent">
            BUILD #{buildNumber(build.id)}
          </span>
          <span aria-hidden="true" className="h-3 w-px bg-white/10" />
          <span className="font-mono text-[11px] uppercase tracking-[0.12em] text-slate-500">
            {build.category}
          </span>
        </div>

        <h1 className="mt-4 font-display text-[2rem] font-bold leading-[1.1] tracking-[-0.02em] text-white sm:text-[2.6rem]">
          {build.title}
        </h1>

        <p className="mt-4 max-w-2xl text-[15px] leading-relaxed text-slate-400">
          {build.description}
        </p>
      </header>

      <dl className="relative mt-8 grid grid-cols-2 gap-x-6 gap-y-4 rounded-xl border border-white/[0.07] bg-white/[0.02] px-5 py-4 sm:grid-cols-3">
        <div>
          <dt className="font-mono text-[10px] uppercase tracking-[0.16em] text-slate-600">Date</dt>
          <dd className="mt-1 text-[13px] text-slate-300">{formatLongDate(build.date)}</dd>
        </div>
        <div>
          <dt className="font-mono text-[10px] uppercase tracking-[0.16em] text-slate-600">
            Status
          </dt>
          <dd className="mt-1.5">
            <StatusBadge status={build.status} />
          </dd>
        </div>
        <div className="col-span-2 sm:col-span-1">
          <dt className="font-mono text-[10px] uppercase tracking-[0.16em] text-slate-600">
            Stack
          </dt>
          <dd className="mt-1 font-mono text-[12px] leading-relaxed text-slate-300">
            {build.technologies.join(' · ')}
          </dd>
        </div>
      </dl>

      <div className="relative mt-10">
        {d.why && (
          <Section title="Why I built this" icon={Lightbulb}>
            <Prose>{d.why}</Prose>
          </Section>
        )}

        {d.problem && (
          <Section title="The problem">
            <Prose>{d.problem}</Prose>
          </Section>
        )}

        {d.flow?.length > 0 && (
          <Section title="How it works">
            <FlowDiagram steps={d.flow} />
          </Section>
        )}

        {d.implemented?.length > 0 && (
          <Section title="What I implemented" icon={Wrench}>
            <BulletList items={d.implemented} />
          </Section>
        )}

        {learned?.length > 0 && (
          <Section title="What I learned">
            <BulletList items={learned} />
          </Section>
        )}

        {d.challenges?.length > 0 && (
          <Section title="Challenges" icon={TriangleAlert}>
            <BulletList items={d.challenges} />
          </Section>
        )}

        {d.improvements?.length > 0 && (
          <Section title="What I'd improve" icon={GitBranch}>
            <BulletList items={d.improvements} marker="arrow" />
          </Section>
        )}

        {d.architecture?.length > 0 && (
          <Section title="Architecture">
            <ArchitectureBlock lines={d.architecture} />
          </Section>
        )}

        {(build.githubUrl || build.demoUrl || build.linkedinUrl) && (
          <Section title="Links">
            <div className="flex flex-wrap gap-3">
              <DetailLink href={build.githubUrl} icon={Github}>
                GitHub repository
              </DetailLink>
              <DetailLink href={build.demoUrl} icon={ExternalLink}>
                Live demo
              </DetailLink>
              <DetailLink href={build.linkedinUrl} icon={Linkedin}>
                LinkedIn post
              </DetailLink>
            </div>
          </Section>
        )}
      </div>
    </article>
  )
}
