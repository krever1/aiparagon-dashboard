'use client'

import { useEffect, useSyncExternalStore } from 'react'
import { useSkips } from '@/components/approvals/skips'

// The sidebar's counts (v161): Approvals (what waits for a decision, less what this browser skipped), Tasks (the open
// to-dos and team tasks) and Updates (the person's unread updates). The pages that work them out (Today, Updates,
// Approvals, Tasks) say them here as they change; on a page that does not, the sidebar asks GET /api/nav once the page
// is up, and again every few minutes while it stays open. The icon rail (v163) shows the same counts.

export type NavCounts = {
  /** the waiting things' keys, so this browser's skips come off (Approvals' own count when it says it) */
  approvalKeys?: string[]
  approvals?: number
  tasks?: number
  updates?: number
}

let counts: NavCounts = {}
let said = 0
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())

/** A page that has worked a count out says it, so the sidebar shows what the page shows. */
export function publishCounts(next: NavCounts) {
  const merged = { ...counts, ...next }
  if (next.approvals !== undefined && next.approvalKeys === undefined) delete merged.approvalKeys
  if (JSON.stringify(merged) === JSON.stringify(counts)) {
    said = Date.now()
    return
  }
  counts = merged
  said = Date.now()
  emit()
}

/** When a page last said its counts (0: never), so the sidebar does not ask for them again at once. */
export const countsSaidAt = () => said

export function useNavCounts(): NavCounts {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => {
        listeners.delete(l)
      }
    },
    () => counts,
    () => EMPTY,
  )
}
const EMPTY: NavCounts = {}

/** Signing out: whoever signs in next starts with no counts. */
export function clearCounts() {
  counts = {}
  said = 0
  emit()
}

/** How often the counts are asked for again while a page stays open. */
const COUNTS_MS = 5 * 60_000

/** When the counts were last asked for (one ask a minute at most, however many navs show them). */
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

export type ShownCounts = { approvals?: number; tasks?: number; updates?: number }

/** The counts, as the pages say them, else as GET /api/nav answers once a page is up (and every few minutes). */
export function useCounts(pathname: string | null): ShownCounts {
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

/** A Touchpoint page's count (Approvals, Tasks, Updates), or undefined. */
export function countOf(counts: ShownCounts, slug: string): number | undefined {
  return slug === 'approvals' ? counts.approvals : slug === 'tasks' ? counts.tasks : slug === 'updates' ? counts.updates : undefined
}

/** "10 waiting", "2 open", "3 unread": what a count says, or undefined when there is none. */
export function countWords(counts: ShownCounts, slug: string): string | undefined {
  const n = countOf(counts, slug)
  return n === undefined ? undefined : n + (slug === 'updates' ? ' unread' : slug === 'tasks' ? ' open' : ' waiting')
}
