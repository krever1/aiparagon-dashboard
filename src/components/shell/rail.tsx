'use client'

import Link from 'next/link'
import {
  type FocusEvent,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { PanelLeftOpen } from 'lucide-react'
import { BrandMark } from '@/components/brand-mark'
import { Icon } from '@/components/icon'
import { PRODUCTS, type PageDef, type ProductDef, SETTINGS, listed, pageForPath } from '@/lib/nav'
import { RAIL_KEY } from '@/lib/rail'
import { countOf, countWords, useCounts } from './nav-counts'

// The icon rail (v163, Erica's homepage mockup): the sidebar as a 68px navy column of icons, on its own from 900 to
// 1199px wide, and from 1200px when the person collapses the sidebar (kept in localStorage `ap.next.rail`; the root
// layout's script puts `data-rail` on <html> before the page paints, so a collapsed sidebar never flashes open). The
// brand, Expand sidebar, Touchpoint's four pages with their counts, a thin line where YOUR WORKSPACES was, the four
// products, then Settings and the person at the foot. A product's icon (and the person's) opens a flyout to the right:
// its name and line, then its pages. Every icon has a tooltip, its name says its count, and the arrow keys go from icon
// to icon in the order they are drawn.

/** Collapses the sidebar to the rail from 1200px wide, or opens it again. */
export function setRailCollapsed(on: boolean) {
  try {
    if (on) localStorage.setItem(RAIL_KEY, '1')
    else localStorage.removeItem(RAIL_KEY)
  } catch {
    // a browser that keeps nothing still collapses for this visit
  }
  document.documentElement.toggleAttribute('data-rail', on)
}

const TOUCH = PRODUCTS[0]
const WORKSPACES = PRODUCTS.slice(1)

type Tip = { text: string; sub?: string; top: number }
type Open = { key: string; top: number; first: boolean }

type RailCtx = {
  open: Open | null
  /** opens (or closes) a flyout from its icon; `first` puts the keyboard on its first item */
  toggle: (key: string, el: HTMLElement, first?: boolean) => void
  /** closes the flyout; `back` puts the keyboard back on its icon */
  close: (back: boolean) => void
  /** the tooltip's handlers for an icon */
  tipFor: (text: string, sub?: string) => {
    onPointerEnter: (e: PointerEvent<HTMLElement>) => void
    onPointerLeave: () => void
    onFocus: (e: FocusEvent<HTMLElement>) => void
    onBlur: () => void
  }
}

const Ctx = createContext<RailCtx | null>(null)

/** The rail's flyouts and tooltips, for the person's avatar at its foot (rendered from the server, `RailUser`). */
export function useRail(): RailCtx | null {
  return useContext(Ctx)
}

/** An icon's look: centred in the rail, light gold when it is where you are. */
export const railItem = (here: boolean) =>
  'relative grid h-10 w-11 place-items-center rounded-[7px] transition-colors ' +
  (here ? 'bg-white/[0.07] text-side-active' : 'text-side-ink hover:bg-white/[0.05] hover:text-white')

/** The gold bar at the rail's left edge, beside the icon of the page you are on. */
export const RailBar = () => (
  <span aria-hidden="true" data-testid="rail-bar" className="absolute left-0 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-r-[3px] bg-side-bar" />
)

/** A flyout to the right of the rail, kept on screen (it moves up when it would run off the bottom). */
export function RailPanel({ id, labelId, open, top, children }: { id: string; labelId: string; open: boolean; top: number; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el || !open) return
    const h = el.offsetHeight
    el.style.top = Math.max(8, Math.min(top, window.innerHeight - 8 - h)) + 'px'
  }, [open, top])
  return (
    <div
      ref={ref}
      id={id}
      role="group"
      aria-labelledby={labelId}
      hidden={!open}
      data-rail-panel=""
      data-side=""
      style={{ top }}
      className="fixed left-[76px] z-50 w-[272px] rounded-[10px] border border-white/10 bg-navy p-2 text-side-ink shadow-pop"
    >
      {children}
    </div>
  )
}

/** A row in a flyout: a page, or one of the person's own (Time zone, Your account, Sign out). */
export const flyRow = (here = false) =>
  'relative flex min-h-[36px] w-full items-center gap-[11px] rounded-[7px] px-2.5 py-1.5 text-left text-[13.5px] transition-colors ' +
  (here ? 'bg-white/[0.07] font-semibold text-side-active' : 'text-side-ink hover:bg-white/[0.05] hover:text-white')

export function Rail({ pathname, user, onExpand }: { pathname: string | null; user: ReactNode; onExpand: () => void }) {
  const current = pathname === null ? null : pageForPath(pathname)
  const counts = useCounts(pathname)
  const root = useRef<HTMLElement>(null)
  const [open, setOpen] = useState<Open | null>(null)
  const [tip, setTip] = useState<Tip | null>(null)
  const openRef = useRef<Open | null>(null)
  useEffect(() => {
    openRef.current = open
  }, [open])

  // a new page closes the flyout (state adjusted while rendering, not in an effect)
  const [seenPath, setSeenPath] = useState(pathname)
  if (pathname !== seenPath) {
    setSeenPath(pathname)
    setOpen(null)
  }

  const trigger = (key: string) => root.current?.querySelector<HTMLElement>(`[data-rail-fly="${key}"]`) ?? null

  const close = useCallback((back: boolean) => {
    const o = openRef.current
    openRef.current = null
    setOpen(null)
    if (o && back) root.current?.querySelector<HTMLElement>(`[data-rail-fly="${o.key}"]`)?.focus()
  }, [])

  const toggle = useCallback((key: string, el: HTMLElement, first = false) => {
    setTip(null)
    const o = openRef.current
    if (o?.key === key && !first) {
      openRef.current = null
      setOpen(null)
      return
    }
    const next = { key, top: el.getBoundingClientRect().top, first }
    openRef.current = next
    setOpen(next)
  }, [])

  const tipFor = useCallback(
    (text: string, sub?: string) => {
      const show = (el: HTMLElement) => {
        // no tooltip beside an open flyout: the flyout says the same
        if (openRef.current && el.getAttribute('data-rail-fly') === openRef.current.key) return
        const r = el.getBoundingClientRect()
        setTip({ text, sub, top: r.top + r.height / 2 })
      }
      return {
        onPointerEnter: (e: PointerEvent<HTMLElement>) => show(e.currentTarget),
        onPointerLeave: () => setTip(null),
        onFocus: (e: FocusEvent<HTMLElement>) => show(e.currentTarget),
        onBlur: () => setTip(null),
      }
    },
    [],
  )

  // the open flyout's keyboard: its first item when it was opened with the arrow key
  useEffect(() => {
    if (!open?.first) return
    document.getElementById('rail-fly-' + open.key)?.querySelector<HTMLElement>('[data-fly-item]')?.focus()
  }, [open])

  // Esc, a click outside, a resized window: the flyout closes, and the keyboard goes back to its icon
  useEffect(() => {
    if (!open) return
    const down = (e: globalThis.PointerEvent) => {
      const t = e.target as Element | null
      const panel = document.getElementById('rail-fly-' + open.key)
      if (!t || panel?.contains(t) || trigger(open.key)?.contains(t)) return
      // a click on something that takes the keyboard keeps it; anywhere else the icon gets it back (after the
      // browser has moved the focus for the click)
      const takes = t.closest?.('a,button,input,select,textarea,summary,[tabindex],[contenteditable="true"]')
      close(false)
      if (!takes) window.setTimeout(() => trigger(open.key)?.focus(), 0)
    }
    const key = (e: globalThis.KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.preventDefault()
      e.stopPropagation()
      close(true)
    }
    const size = () => close(false)
    document.addEventListener('pointerdown', down, true)
    document.addEventListener('keydown', key, true)
    window.addEventListener('resize', size)
    return () => {
      document.removeEventListener('pointerdown', down, true)
      document.removeEventListener('keydown', key, true)
      window.removeEventListener('resize', size)
    }
  }, [open, close])

  // the arrow keys go from icon to icon in the order they are drawn, and from row to row in a flyout
  const onKey = (e: KeyboardEvent<HTMLElement>) => {
    const t = e.target as HTMLElement
    const panel = t.closest('[data-rail-panel]')
    const move = (items: HTMLElement[]) => {
      const i = items.indexOf(t)
      if (i < 0 || !items.length) return false
      let j = i
      if (e.key === 'ArrowDown') j = (i + 1) % items.length
      else if (e.key === 'ArrowUp') j = (i - 1 + items.length) % items.length
      else if (e.key === 'Home') j = 0
      else if (e.key === 'End') j = items.length - 1
      else return false
      e.preventDefault()
      items[j].focus()
      return true
    }
    if (panel) {
      if (e.key === 'ArrowLeft') {
        e.preventDefault()
        close(true)
        return
      }
      move(Array.from(panel.querySelectorAll<HTMLElement>('[data-fly-item]')))
      return
    }
    if (!t.hasAttribute('data-rail-item')) return
    if (e.key === 'ArrowRight' && t.hasAttribute('data-rail-fly')) {
      e.preventDefault()
      toggle(t.getAttribute('data-rail-fly')!, t, true)
      return
    }
    move(Array.from(root.current?.querySelectorAll<HTMLElement>('[data-rail-item]') ?? []))
  }

  const ctx = useMemo<RailCtx>(() => ({ open, toggle, close, tipFor }), [open, toggle, close, tipFor])

  const page = (p: PageDef) => {
    const here = current?.slug === p.slug
    const n = countOf(counts, p.slug)
    const words = countWords(counts, p.slug)
    const name = words ? p.label + ', ' + words : p.label
    return (
      <li key={p.slug} className="relative flex justify-center">
        {here ? <RailBar /> : null}
        <Link href={'/' + p.slug} aria-label={name} aria-current={here ? 'page' : undefined} data-rail-item="" className={railItem(here)} {...tipFor(name)}>
          <Icon name={p.icon} size={19} />
          {n !== undefined && n > 0 ? (
            <span
              aria-hidden="true"
              data-testid={'rail-count-' + p.slug}
              className={
                'absolute -right-1.5 -top-1.5 grid h-[18px] min-w-[18px] place-items-center rounded-full px-1 text-[10.5px] font-bold leading-none tabular-nums ring-2 ring-navy ' +
                (p.slug === 'approvals' ? 'bg-side-bar text-navy' : 'bg-[#3b5b70] text-white')
              }
            >
              {n > 99 ? '99+' : n}
            </span>
          ) : null}
        </Link>
      </li>
    )
  }

  const product = (p: ProductDef) => {
    const line = p.line ?? p.sub
    const isOpen = open?.key === p.key
    const active = current?.product === p.key
    const panelId = 'rail-fly-' + p.key
    return (
      <li key={p.key} className="relative flex justify-center">
        {active ? <RailBar /> : null}
        <button
          type="button"
          aria-label={p.name}
          aria-describedby={'rail-line-' + p.key}
          aria-expanded={isOpen}
          aria-controls={panelId}
          data-rail-item=""
          data-rail-fly={p.key}
          data-current={active ? '' : undefined}
          onClick={(e) => toggle(p.key, e.currentTarget)}
          className={railItem(active) + (isOpen ? ' bg-white/[0.1] text-white' : '')}
          {...tipFor(p.name, line)}
        >
          <Icon name={p.icon} size={19} />
        </button>
        <span id={'rail-line-' + p.key} hidden>
          {line}
        </span>
        <RailPanel id={panelId} labelId={panelId + '-name'} open={isOpen} top={isOpen ? open!.top : 0}>
          <p id={panelId + '-name'} className="px-2.5 pt-1 text-[14px] font-semibold text-side-strong">
            {p.name}
          </p>
          <p className="px-2.5 pb-2 text-[12px] text-side-ink-2">{line}</p>
          <ul role="list" className="grid gap-0.5 border-t border-white/10 pt-1.5">
            {listed(p).map((pg) => {
              const here = current?.slug === pg.slug
              return (
                <li key={pg.slug}>
                  <Link href={'/' + pg.slug} aria-current={here ? 'page' : undefined} data-fly-item="" onClick={() => close(true)} className={flyRow(here)}>
                    {here ? <span aria-hidden="true" className="absolute -left-2 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-r-[3px] bg-side-bar" /> : null}
                    <Icon name={pg.icon} size={16} className={here ? 'text-side-active' : 'text-side-ink-2'} />
                    <span className="truncate">{pg.label}</span>
                  </Link>
                </li>
              )
            })}
          </ul>
        </RailPanel>
      </li>
    )
  }

  return (
    <Ctx.Provider value={ctx}>
      <nav ref={root} aria-label="Main" data-side="" data-testid="rail" onKeyDown={onKey} className="flex h-full w-[68px] flex-col items-center bg-navy pb-3 pt-4 text-side-ink">
        <Link href="/today" aria-label="AI Paragon home" data-rail-item="" className="grid place-items-center rounded-[10px]" {...tipFor('AI Paragon home')}>
          <BrandMark className="border border-[#ad915b]" />
        </Link>
        <button
          type="button"
          aria-label="Expand sidebar"
          data-expand=""
          data-rail-item=""
          onClick={() => {
            setTip(null)
            onExpand()
          }}
          className="mt-2 grid h-9 w-9 place-items-center rounded-[7px] text-side-ink hover:bg-white/[0.07] hover:text-white"
          {...tipFor('Expand sidebar')}
        >
          <PanelLeftOpen size={18} strokeWidth={1.75} aria-hidden="true" />
        </button>
        <div className="mt-2 min-h-0 w-full flex-1 overflow-y-auto overflow-x-hidden py-1.5" onScroll={() => (openRef.current ? close(false) : setTip(null))}>
          <ul role="list" aria-label={TOUCH.name} className="grid gap-1.5">
            {listed(TOUCH).map(page)}
          </ul>
          <div aria-hidden="true" data-testid="rail-divider" className="mx-auto my-3 h-px w-8 bg-white/15" />
          <ul role="list" aria-label="Your workspaces" className="grid gap-1.5">
            {WORKSPACES.map(product)}
          </ul>
        </div>
        <div className="mt-2 grid w-full justify-items-center gap-2 border-t border-white/10 pt-2">
          <ul role="list" aria-label={SETTINGS.name} className="grid w-full">
            {product(SETTINGS)}
          </ul>
          {user}
        </div>
        {tip ? (
          <span
            aria-hidden="true"
            data-testid="rail-tip"
            style={{ top: tip.top }}
            className="pointer-events-none fixed left-[76px] z-50 -translate-y-1/2 whitespace-nowrap rounded-[7px] bg-[#0f2230] px-2.5 py-1.5 text-[12.5px] font-semibold text-side-strong shadow-pop"
          >
            {tip.text}
            {tip.sub ? <small className="block text-[11.5px] font-normal text-side-ink">{tip.sub}</small> : null}
          </span>
        ) : null}
      </nav>
    </Ctx.Provider>
  )
}
