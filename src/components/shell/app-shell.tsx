'use client'

import { type ReactNode, Suspense, useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { ChevronLeft, ChevronRight, Menu, X } from 'lucide-react'
import { Icon } from '@/components/icon'
import { Toaster } from '@/components/ui/toast'
import { AsanaReturn } from '@/components/tasks/asana-return'
import { NotionReturn } from '@/components/tasks/notion-return'
import { FathomReturn } from '@/components/calls/fathom-connect'
import { DocuSignTick } from '@/components/catalyst/docusign'
import { pageForPath, productOf } from '@/lib/nav'
import { previousPlace, recordPlace, subscribePlaces, takeBack } from './back-store'
import { FeedbackButton, FeedbackLayer } from './feedback'
import { Rail, setRailCollapsed } from './rail'
import { Sidebar } from './sidebar'

/**
 * The frame every signed-in page sits in: the sidebar and the top bar, which says where you are (product, then page)
 * and when the page last read its data (the Live line). The sidebar has three bands (v163): below 900px a drawer; from
 * 900 to 1199px the icon rail, whose Expand sidebar opens the full sidebar over the page, as the drawer does; from
 * 1200px the full sidebar, which Collapse sidebar turns into the rail (kept in this browser). Which shows is CSS
 * (`.ap-shell` in globals.css, with html[data-rail]), so the server's page is right before the browser takes over. Both
 * read the address inside <Suspense>: a page whose address is only known at request time (a lead's page) still gets a
 * static shell, with nothing open until the address is known.
 */
export function AppShell({ userCard, railUser, live, children }: { userCard: ReactNode; railUser: ReactNode; live: ReactNode; children: ReactNode }) {
  const [drawer, setDrawer] = useState(false)
  const opener = useRef<HTMLElement | null>(null)
  const closeBtn = useRef<HTMLButtonElement>(null)

  const openDrawer = () => {
    opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    setDrawer(true)
  }
  /** closes it; the keyboard goes back to the button that opened it, unless a page was picked in it */
  const closeDrawer = useCallback((back: unknown = false) => {
    setDrawer(false)
    if (back === true) opener.current?.focus()
    opener.current = null
  }, [])

  // the drawer (or the sidebar over the page) takes the keyboard; Esc closes it, and it closes from 1200px wide
  useEffect(() => {
    if (!drawer) return
    closeBtn.current?.focus()
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeDrawer(true)
    }
    const wide = window.matchMedia('(min-width: 1200px)')
    const size = () => {
      if (wide.matches) closeDrawer(false)
    }
    document.addEventListener('keydown', key)
    wide.addEventListener('change', size)
    return () => {
      document.removeEventListener('keydown', key)
      wide.removeEventListener('change', size)
    }
  }, [drawer, closeDrawer])

  // Expand sidebar: from 1200px the collapse is undone; in the rail's band the full sidebar opens over the page
  const expand = () => {
    if (window.matchMedia('(min-width: 1200px)').matches) {
      setRailCollapsed(false)
      document.querySelector<HTMLElement>('[data-collapse]')?.focus()
    } else openDrawer()
  }
  const collapse = () => {
    setRailCollapsed(true)
    document.querySelector<HTMLElement>('[data-expand]')?.focus()
  }

  return (
    <div className="ap-shell">
      {/* the full sidebar in the page, from 1200px wide (unless collapsed) */}
      <div className="ap-side-full sticky top-0 h-screen">
        <SidebarSlot userCard={userCard} onCollapse={collapse} />
      </div>
      {/* the icon rail, from 900 to 1199px wide, and from 1200px when collapsed */}
      <div className="ap-side-rail sticky top-0 z-40 h-screen">
        <Suspense fallback={<Rail pathname={null} user={railUser} onExpand={expand} />}>
          <RoutedRail user={railUser} onExpand={expand} />
        </Suspense>
      </div>
      {drawer ? (
        <div className="fixed inset-0 z-40 min-[1200px]:hidden" role="dialog" aria-modal="true" aria-label="Menu">
          <button type="button" aria-label="Close the menu" className="absolute inset-0 bg-[rgba(14,18,34,.36)]" onClick={() => closeDrawer(true)} />
          <div className="absolute inset-y-0 left-0 w-[280px] max-w-[85vw] shadow-pop">
            <SidebarSlot userCard={userCard} onNavigate={closeDrawer} />
            <button
              ref={closeBtn}
              type="button"
              aria-label="Close the menu"
              onClick={() => closeDrawer(true)}
              className="absolute right-2 top-3 grid h-9 w-9 place-items-center rounded-[7px] text-side-ink hover:bg-white/[0.07] hover:text-white"
            >
              <X size={18} aria-hidden="true" />
            </button>
          </div>
        </div>
      ) : null}

      <div className="flex min-w-0 flex-col">
        <header data-topbar="" className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-line bg-bg/90 px-4 backdrop-blur sm:px-6">
          <button
            type="button"
            aria-label="Open the menu"
            onClick={openDrawer}
            className="grid h-9 w-9 place-items-center rounded-sm text-ink-2 hover:bg-panel min-[900px]:hidden"
          >
            <Menu size={20} aria-hidden="true" />
          </button>
          {/* Back reads the search too, so it has a boundary of its own: the breadcrumb stays in the static shell */}
          <Suspense fallback={null}>
            <Back />
          </Suspense>
          <Suspense fallback={null}>
            <Crumb />
          </Suspense>
          <div className="ml-auto flex shrink-0 items-center gap-3">
            {live}
            <FeedbackButton />
          </div>
        </header>
        <main id="main" className="w-full max-w-[1280px] px-4 py-6 sm:px-8 sm:py-8">
          {children}
        </main>
        <Toaster />
        <AsanaReturn />
        <NotionReturn />
        <FathomReturn />
        <DocuSignTick />
        <Suspense fallback={null}>
          <FeedbackLayer />
        </Suspense>
      </div>
    </div>
  )
}

/** The sidebar, in the page or in the drawer, reading the address inside <Suspense>. */
function SidebarSlot({ userCard, onNavigate, onCollapse }: { userCard: ReactNode; onNavigate?: () => void; onCollapse?: () => void }) {
  return (
    <Suspense fallback={<Sidebar userCard={userCard} pathname={null} onNavigate={onNavigate} onCollapse={onCollapse} />}>
      <RoutedSidebar userCard={userCard} onNavigate={onNavigate} onCollapse={onCollapse} />
    </Suspense>
  )
}

function RoutedSidebar({ userCard, onNavigate, onCollapse }: { userCard: ReactNode; onNavigate?: () => void; onCollapse?: () => void }) {
  return <Sidebar userCard={userCard} pathname={usePathname()} onNavigate={onNavigate} onCollapse={onCollapse} />
}

function RoutedRail({ user, onExpand }: { user: ReactNode; onExpand: () => void }) {
  return <Rail pathname={usePathname()} user={user} onExpand={onExpand} />
}

/** The top bar's "Catalyst › Lead pipeline". */
function Crumb() {
  const page = pageForPath(usePathname())
  if (!page) return null
  const product = productOf(page.product)
  return (
    <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 text-[14px]">
      <Icon name={product.icon} size={17} className="shrink-0 text-accent" />
      <span className="hidden text-ink-2 sm:inline">{product.name}</span>
      <ChevronRight size={14} aria-hidden="true" className="hidden shrink-0 text-ink-3 sm:inline" />
      <span className="truncate font-semibold text-ink" aria-current="page">
        {page.label}
      </span>
    </nav>
  )
}

/** A lead's own page (/lead-pipeline/<lead>): it names itself by the lead's name once it shows. */
const LEAD_PAGE = /^\/lead-pipeline\/[^/]+\/?$/

/**
 * Back (v143): the page before this one in this browser tab, a lead's own page included. It records where each page
 * settles (a page kept alive by Next comes back without mounting again, so the address is what counts), and going
 * back takes the place off the list first, so arriving there adds nothing. Hidden on the first page; on a phone only
 * the arrow shows.
 */
function Back() {
  const pathname = usePathname()
  const search = useSearchParams().toString()
  const router = useRouter()
  useEffect(() => {
    const name = LEAD_PAGE.test(pathname) ? 'the lead' : (pageForPath(pathname)?.title ?? 'the last page')
    recordPlace(pathname, pathname + (search ? '?' + search : ''), name)
  }, [pathname, search])
  const prev = useSyncExternalStore(subscribePlaces, previousPlace, () => null)
  if (!prev) return null
  const label = 'Back to ' + (prev.name || 'the last page')
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      data-testid="back"
      onClick={() => {
        const to = takeBack()
        if (to) router.push(to.href)
      }}
      // v155: filled in gold, and from 1640px wide it says where it goes ("Back to Today")
      className="inline-flex shrink-0 items-center gap-1.5 rounded-[9px] border border-accent bg-accent-soft py-1.5 pl-[9px] pr-[9px] text-[13px] font-[650] text-accent-text hover:bg-accent hover:text-white sm:pr-[13px]"
    >
      <ChevronLeft size={15} strokeWidth={2} aria-hidden="true" />
      <span className="hidden sm:inline min-[1640px]:hidden!" data-testid="back-word">
        Back
      </span>
      <span aria-hidden="true" className="hidden max-w-[200px] truncate min-[1640px]:inline" data-testid="back-to">
        {label}
      </span>
    </button>
  )
}
