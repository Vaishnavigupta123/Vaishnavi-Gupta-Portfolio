import { useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { ChevronDown } from 'lucide-react'
import { labLinks } from '../../data/content'

export default function AiLabMenu() {
  const [open, setOpen] = useState(false)
  const ref = useRef(null)
  const { pathname } = useLocation()
  const active = pathname.startsWith('/ai-lab')

  useEffect(() => setOpen(false), [pathname])

  useEffect(() => {
    if (!open) return
    const close = (e) => {
      if (e.key === 'Escape' || (e.type === 'pointerdown' && !ref.current.contains(e.target))) {
        setOpen(false)
      }
    }
    window.addEventListener('pointerdown', close)
    window.addEventListener('keydown', close)
    return () => {
      window.removeEventListener('pointerdown', close)
      window.removeEventListener('keydown', close)
    }
  }, [open])

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className={`flex items-center gap-1 whitespace-nowrap rounded-full border px-3 py-1.5 text-[13px] font-medium transition-colors ${
          active
            ? 'border-accent-warm/60 bg-accent-warm/15 text-white'
            : 'border-accent-warm/30 text-violet-200 hover:border-accent-warm/60'
        }`}
      >
        AI Lab
        <ChevronDown className={`h-3.5 w-3.5 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div className="absolute right-0 top-full mt-3 w-64 rounded-2xl border border-white/10 bg-ink-900/95 p-2 shadow-glass backdrop-blur-xl">
          {labLinks.map((link) => (
            <Link
              key={link.to}
              to={link.to}
              onClick={() => setOpen(false)}
              className="block rounded-xl px-3 py-2.5 transition-colors hover:bg-white/[0.06]"
            >
              <span className="block text-[13px] font-semibold text-slate-100">{link.label}</span>
              <span className="mt-0.5 block text-[11px] text-slate-500">{link.note}</span>
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}
