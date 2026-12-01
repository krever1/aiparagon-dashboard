'use client'

import { useSyncExternalStore } from 'react'

// The sidebar's counts (v161): Approvals (what waits for a decision, less what this browser skipped), Tasks (the open
// to-dos and team tasks) and Updates (the person's unread updates). The pages that work them out (Today, Updates,
// Approvals, Tasks) say them here as they change; on a page that does not, the sidebar asks GET /api/nav once the page
// is up, and again every few minutes while it stays open.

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
