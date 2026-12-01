'use client'

import { useSyncExternalStore } from 'react'

const noop = () => () => {}

/**
 * True in the browser once the page has hydrated, false while the server renders. Dates are shown in the person's own
 * time zone (v160), else the viewer's computer's; with no zone saved, the server (UTC) draws them in UTC first, and the
 * browser redraws them in its own zone, with no hydration mismatch.
 */
export function useHydrated(): boolean {
  return useSyncExternalStore(noop, () => true, () => false)
}
