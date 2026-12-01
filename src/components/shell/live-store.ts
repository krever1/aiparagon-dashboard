'use client'

import { useSyncExternalStore } from 'react'

// The top bar's "Live · updated 4:07 PM PST" (v155, v160): when the page on screen last read its data. A ported page
// says when its server read ran (`<ReadTime />`, the time of the read it is showing), again after every read it makes
// (router.refresh() by its timers); a page that says nothing counts from when it arrived. Kept per address, so a page
// Next keeps alive shows its own time again when it comes back.

type LiveState = {
  /** each address's last read, as its page said it */
  reads: Record<string, number>
  /** when each address was last arrived at in this tab (a page that says nothing) */
  arrived: Record<string, number>
}

const EMPTY: LiveState = { reads: {}, arrived: {} }
let state: LiveState = EMPTY
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())

/** A page says when it read its data. */
export function publishRead(path: string, at: number) {
  if (state.reads[path] === at) return
  state = { ...state, reads: { ...state.reads, [path]: at } }
  emit()
}

/** The top bar notes when an address was arrived at, for a page that says nothing. */
export function noteArrival(path: string, at: number) {
  state = { ...state, arrived: { ...state.arrived, [path]: at } }
  emit()
}

/** The times as the pages said them (none while the server draws, so hydration matches). */
export function useLive(): LiveState {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => {
        listeners.delete(l)
      }
    },
    () => state,
    () => EMPTY,
  )
}

/** Signing out: whoever signs in next starts afresh. */
export function clearLive() {
  state = EMPTY
  emit()
}
