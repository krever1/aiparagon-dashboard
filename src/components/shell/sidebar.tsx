'use client'

import Link from 'next/link'
import { type ReactNode, useState } from 'react'
import { ChevronDown, PanelLeftClose } from 'lucide-react'
import { BrandMark } from '@/components/brand-mark'
import { Icon } from '@/components/icon'
import { PRODUCTS, type PageDef, type ProductDef, type ProductKey, SETTINGS, listed, pageForPath } from '@/lib/nav'
import { countOf as countIn, countWords as wordsIn, useCounts } from './nav-counts'

// The sidebar as in Erica's homepage mockup (v161): deep navy, the brand at the top, Touchpoint's pages first (Today,
// Approvals, Tasks, Updates, with their counts), then Your workspaces (Catalyst, Canvas, Pipeline, Atlas, each with its
// line); the product you are in opens to its pages under its row, one at a time. Settings sits at the foot, above the
// person. `pathname` is null while the address is not known yet (the static shell of a page whose address is only known
// at request time): nothing is open then. In the page from 1200px wide it has Collapse sidebar (v163), which turns it
// into the icon rail (`rail.tsx`); as the drawer or over the page it has none.

const TOUCH = PRODUCTS[0]
const WORKSPACES = PRODUCTS.slice(1)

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
  onCollapse,
}: {
  userCard: ReactNode
  pathname: string | null
  onNavigate?: () => void
  /** the full sidebar in the page (from 1200px): Collapse sidebar turns it into the rail */
  onCollapse?: () => void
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

  const countOf = (slug: string) => countIn(counts, slug)
  /** "10 waiting": what the count says, as the link's description (its name stays the page's) */
  const countWords = (slug: string) => wordsIn(counts, slug)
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
          {listed(p).map((page) => {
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
      {/* the brand line is 8.5px so it fits beside Collapse sidebar, as in the current dashboard */}
      <div className={'mb-5 flex items-center gap-0.5' + (onCollapse ? ' -mr-2' : '')}>
        <Link href="/today" onClick={onNavigate} className="flex min-w-0 flex-1 items-center gap-[10px] rounded-[7px] pl-2" aria-label="AI Paragon home">
          <BrandMark className="border border-[#ad915b]" />
          <span className="min-w-0">
            <b className="block whitespace-nowrap text-[12.5px] font-semibold tracking-[0.13em] text-side-strong">AI PARAGON</b>
            <small className="mt-0.5 block whitespace-nowrap text-[8.5px] font-medium tracking-[0.08em] text-side-ink-2">YOUR CONNECTED WORKSPACE</small>
          </span>
        </Link>
        {onCollapse ? (
          <button
            type="button"
            onClick={onCollapse}
            title="Collapse sidebar"
            aria-label="Collapse sidebar"
            data-collapse=""
            className="grid h-8 w-7 shrink-0 place-items-center rounded-[7px] text-side-ink hover:bg-white/[0.07] hover:text-white"
          >
            <PanelLeftClose size={18} strokeWidth={1.75} aria-hidden="true" />
          </button>
        ) : null}
      </div>
      <div className="-mx-1 min-h-0 flex-1 overflow-y-auto px-1">
        <ul role="list" aria-label={TOUCH.name} className="grid gap-1">
          {listed(TOUCH).map(top)}
        </ul>
        <div className="mx-3 mb-2 mt-6 text-[11px] font-semibold tracking-[0.13em] text-side-ink-2">YOUR WORKSPACES</div>
        {WORKSPACES.map((p) => group(p, p.line ?? p.sub))}
      </div>
      <div className="mt-2 border-t border-white/10 pt-2">{group(SETTINGS, SETTINGS.line ?? SETTINGS.sub)}</div>
      {userCard}
    </nav>
  )
}
