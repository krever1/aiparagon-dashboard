'use client'

import Link from 'next/link'
import { type ReactNode, useEffect, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { useSkips } from '@/components/approvals/skips'
import { BrandMark } from '@/components/brand-mark'
import { Icon } from '@/components/icon'
import { PRODUCTS, type PageDef, type ProductDef, type ProductKey, SETTINGS, pageForPath } from '@/lib/nav'
import { countsSaidAt, publishCounts, useNavCounts } from './nav-counts'

// The sidebar as in Erica's homepage mockup (v161): deep navy, the brand at the top, Touchpoint's pages first (Today,
// Approvals, Tasks, Updates, with their counts), then Your workspaces (Catalyst, Canvas, Pipeline, Atlas, each with its
// line); the product you are in opens to its pages under its row, one at a time. Settings sits at the foot, above the
// person. `pathname` is null while the address is not known yet (the static shell of a page whose address is only known
// at request time): nothing is open then.

/** How often the counts are asked for again while a page stays open. */
const COUNTS_MS = 5 * 60_000

const TOUCH = PRODUCTS[0]
const WORKSPACES = PRODUCTS.slice(1)

/** When the sidebar last asked for the counts (one ask a minute at most). */
let asked = 0

/** Asks GET /api/nav for the counts, unless a page said them, or they were asked for, in the last minute. */
function askCounts() {
  const now = Date.now()
  if (now - countsSaidAt() < 60_000 || now - asked < 60_000) return
  asked = now
  fetch('/api/nav', { headers: { accept: 'application/json' } })
    .then((r) => (r.ok ? r.json() : null))
    .then((j) => {
      // a page that said its counts meanwhile knows better
      if (j?.ok && Date.now() - countsSaidAt() > 2_000) publishCounts({ approvalKeys: j.approvalKeys, tasks: j.tasks, updates: j.updates })
    })
    .catch(() => {})
}

/** The counts, as the pages say them, else as GET /api/nav answers once a page is up (and every few minutes). */
function useCounts(pathname: string | null): { approvals?: number; tasks?: number; updates?: number } {
  const c = useNavCounts()
  const skips = useSkips()
  useEffect(() => {
    // a moment after the page settles, so a page that works the counts out itself says them first
    const t = window.setTimeout(askCounts, 800)
    return () => window.clearTimeout(t)
  }, [pathname])
  useEffect(() => {
    const again = window.setInterval(() => {
      if (document.visibilityState === 'visible') askCounts()
    }, COUNTS_MS)
    return () => window.clearInterval(again)
  }, [])
  const approvals = c.approvalKeys ? c.approvalKeys.filter((k) => !skips[k]).length : c.approvals
  return { approvals, tasks: c.tasks, updates: c.updates }
}

const pageLink = (here: boolean, sub = false) =>
  'relative flex items-center gap-[11px] rounded-[7px] transition-colors ' +
  (sub ? 'min-h-[34px] px-2.5 py-1.5 text-[13.5px] ' : 'min-h-[40px] px-3 py-2 text-[14px] ') +
  (here ? 'bg-white/[0.07] font-semibold text-side-active' : 'text-side-ink hover:bg-white/[0.05] hover:text-white')

/** The gold bar at the left edge of the page you are on. */
const Bar = ({ sub }: { sub?: boolean }) => (
  <span aria-hidden="true" className={`absolute top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-r-[3px] bg-side-bar ${sub ? '-left-[13px]' : '-left-3'}`} />
)

export function Sidebar({
  userCard,
  pathname,
  onNavigate,
}: {
  userCard: ReactNode
  pathname: string | null
  onNavigate?: () => void
}) {
  const current = pathname === null ? null : pageForPath(pathname)
  const counts = useCounts(pathname)
  const startOpen = (): ProductKey | null => (current && current.product !== 'touchpoint' && current.product !== 'account' ? current.product : null)
  const [openKey, setOpenKey] = useState<ProductKey | null>(startOpen)
  const [seenPath, setSeenPath] = useState(pathname)
  if (pathname !== seenPath) {
    // a new page: open its product (state adjusted while rendering, not in an effect); Touchpoint's pages have no group
    setSeenPath(pathname)
    if (current && current.product !== 'account') setOpenKey(current.product === 'touchpoint' ? null : current.product)
  }

  const countOf = (slug: string) => (slug === 'approvals' ? counts.approvals : slug === 'tasks' ? counts.tasks : slug === 'updates' ? counts.updates : undefined)
  /** "10 waiting": what the count says, as the link's description (its name stays the page's) */
  const countWords = (slug: string) => {
    const n = countOf(slug)
    return n === undefined ? undefined : n + (slug === 'updates' ? ' unread' : slug === 'tasks' ? ' open' : ' waiting')
  }
  const badge = (slug: string) => {
    const n = countOf(slug)
    // nothing to count shows no badge, as in the current dashboard (v161Top); the link's title still says 0
    if (n === undefined || n <= 0) return null
    const hot = slug === 'approvals' && n > 0
    return (
      <span
        data-testid={'nav-count-' + slug}
        aria-hidden="true"
        className={`ml-auto rounded-[5px] px-1.5 py-px text-[11.5px] font-semibold tabular-nums ${hot ? 'bg-side-hot text-side-hot-ink' : 'bg-white/[0.07] text-side-ink'}`}
      >
        {n}
      </span>
    )
  }

  const top = (page: PageDef) => {
    const here = current?.slug === page.slug
    return (
      <li key={page.slug}>
        <Link href={'/' + page.slug} aria-current={here ? 'page' : undefined} onClick={onNavigate} className={pageLink(here)} title={countWords(page.slug)}>
          {here ? <Bar /> : null}
          <Icon name={page.icon} size={17} className={here ? 'text-side-active' : 'text-side-ink'} />
          <span className="truncate">{page.label}</span>
          {badge(page.slug)}
        </Link>
      </li>
    )
  }

  const group = (p: ProductDef, line: string) => {
    const open = openKey === p.key
    const active = current?.product === p.key
    const listId = 'nav-' + p.key
    return (
      <div key={p.key} className="mb-0.5">
        <button
          type="button"
          aria-expanded={open}
          aria-controls={listId}
          data-product={p.key}
          onClick={() => setOpenKey(open ? null : p.key)}
          title={`${p.name}: ${line}`}
          className={
            'relative flex w-full items-start gap-[11px] rounded-[7px] px-3 py-2.5 text-left transition-colors hover:bg-white/[0.05] ' +
            (active && !open ? 'bg-white/[0.07] ' : '')
          }
        >
          {active && !open ? <Bar /> : null}
          <Icon name={p.icon} size={17} className={'mt-0.5 ' + (active ? 'text-side-active' : 'text-side-ink')} />
          <span className="min-w-0 flex-1">
            <b className={'block truncate text-[14px] font-semibold ' + (active ? 'text-side-active' : 'text-side-strong')}>{p.name}</b>
            <small className="mt-0.5 block truncate text-[12px] text-side-ink-2">{line}</small>
          </span>
          <ChevronDown size={15} strokeWidth={1.75} aria-hidden="true" className={'mt-1 text-side-ink-2 transition-transform ' + (open ? 'rotate-180' : '')} />
        </button>
        <ul id={listId} role="list" aria-label={p.name} hidden={!open} className="mb-1 ml-[20px] border-l border-white/10 pl-2.5">
          {p.pages.map((page) => {
            const here = current?.slug === page.slug
            return (
              <li key={page.slug}>
                <Link href={'/' + page.slug} aria-current={here ? 'page' : undefined} onClick={onNavigate} className={'mt-0.5 ' + pageLink(here, true)}>
                  {here ? <Bar sub /> : null}
                  <Icon name={page.icon} size={16} className={here ? 'text-side-active' : 'text-side-ink-2'} />
                  <span className="truncate">{page.label}</span>
                </Link>
              </li>
            )
          })}
        </ul>
      </div>
    )
  }

  return (
    <nav aria-label="Main" data-side="" className="flex h-full flex-col bg-navy px-3 pb-3 pt-5 text-side-ink">
      <Link href="/today" onClick={onNavigate} className="mb-5 flex items-center gap-[11px] rounded-[7px] px-2" aria-label="AI Paragon home">
        <BrandMark className="border border-[#ad915b]" />
        <span className="min-w-0">
          <b className="block whitespace-nowrap text-[12.5px] font-semibold tracking-[0.13em] text-side-strong">AI PARAGON</b>
          <small className="mt-0.5 block whitespace-nowrap text-[9px] font-medium tracking-[0.12em] text-side-ink-2">YOUR CONNECTED WORKSPACE</small>
        </span>
      </Link>
      <div className="-mx-1 min-h-0 flex-1 overflow-y-auto px-1">
        <ul role="list" aria-label={TOUCH.name} className="grid gap-1">
          {TOUCH.pages.map(top)}
        </ul>
        <div className="mx-3 mb-2 mt-6 text-[11px] font-semibold tracking-[0.13em] text-side-ink-2">YOUR WORKSPACES</div>
        {WORKSPACES.map((p) => group(p, p.line ?? p.sub))}
      </div>
      <div className="mt-2 border-t border-white/10 pt-2">{group(SETTINGS, SETTINGS.line ?? SETTINGS.sub)}</div>
      {userCard}
    </nav>
  )
}
