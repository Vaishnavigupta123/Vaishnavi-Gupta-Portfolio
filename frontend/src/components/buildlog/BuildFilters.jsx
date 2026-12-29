import { motion } from 'framer-motion'
import { Search, X } from 'lucide-react'

/**
 * Category pills + search box for the Build Log.
 *
 * Filters are derived from the data (see BuildLog), so a build carrying a new
 * tag adds its own filter. Counts reflect the current search, which makes the
 * bar behave like a faceted filter rather than a static menu.
 */
export default function BuildFilters({
  filters,
  active,
  onFilterChange,
  query,
  onQueryChange,
  inputRef,
}) {
  return (
    <div className="mb-10 flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
      {/* Category pills */}
      <div role="group" aria-label="Filter builds by category" className="flex flex-wrap gap-2">
        {filters.map(({ label, count }) => {
          const isActive = active === label
          const isEmpty = count === 0

          return (
            <button
              key={label}
              type="button"
              onClick={() => onFilterChange(label)}
              aria-pressed={isActive}
              className={`relative rounded-full px-3.5 py-2 text-[13px] font-medium transition-colors duration-300
                          focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent
                          focus-visible:ring-offset-2 focus-visible:ring-offset-ink-950
                          ${isActive ? 'text-ink-950' : isEmpty ? 'text-slate-600' : 'text-slate-400 hover:text-white'}`}
            >
              {isActive && (
                <motion.span
                  layoutId="buildlog-filter-pill"
                  transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                  className="absolute inset-0 rounded-full bg-gradient-to-r from-accent to-accent-soft"
                />
              )}
              {!isActive && (
                <span className="absolute inset-0 rounded-full border border-white/10 bg-white/[0.03]" />
              )}
              <span className="relative z-10 flex items-center gap-1.5">
                {label}
                <span
                  className={`font-mono text-[10px] ${
                    isActive ? 'text-ink-950/60' : 'text-slate-600'
                  }`}
                >
                  {count}
                </span>
              </span>
            </button>
          )
        })}
      </div>

      {/* Search */}
      <div className="relative lg:w-72 lg:shrink-0">
        <Search
          aria-hidden="true"
          className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500"
        />
        <input
          ref={inputRef}
          type="search"
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
          placeholder="Search builds..."
          aria-label="Search builds by title, description or technology"
          className="w-full rounded-full border border-white/10 bg-white/[0.03] py-2.5 pl-10 pr-16
                     font-mono text-[13px] text-slate-200 placeholder:text-slate-600
                     transition-colors duration-300 focus:border-accent/40 focus:bg-white/[0.05]
                     focus:outline-none focus:ring-1 focus:ring-accent/30
                     [&::-webkit-search-cancel-button]:hidden"
        />

        {query ? (
          <button
            type="button"
            onClick={() => onQueryChange('')}
            aria-label="Clear search"
            className="absolute right-3 top-1/2 grid h-6 w-6 -translate-y-1/2 place-items-center
                       rounded-md text-slate-500 transition-colors hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        ) : (
          <kbd
            aria-hidden="true"
            className="pointer-events-none absolute right-3 top-1/2 hidden -translate-y-1/2
                       rounded border border-white/10 bg-white/[0.04] px-1.5 py-0.5
                       font-mono text-[10px] text-slate-500 sm:block"
          >
            /
          </kbd>
        )}
      </div>
    </div>
  )
}
