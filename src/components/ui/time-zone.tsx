'use client'

import { createContext, use, useContext, useMemo, useState } from 'react'
import { validZone } from '@/lib/tz'
import { useHydrated } from './hydrated'

// Each person's own time zone (v160), from their ap_profiles row. The (app) layout starts reading it without waiting and
// hands the promise down here; whatever shows a date reads it with useTz(). With a zone saved, the server draws every
// date in it and the browser draws the same, so nothing changes once the page is in the browser. With none (Automatic),
// the server draws UTC and the browser its own zone, as before. Saving a zone here applies at once (`set`), before the
// page's data comes again.

type Ctx = { saved: Promise<string | null> | null; override: string | null | undefined; set: (z: string | null) => void }

const ZoneContext = createContext<Ctx | null>(null)

export function TimeZoneProvider({ saved, children }: { saved: Promise<string | null>; children: React.ReactNode }) {
  const [override, setOverride] = useState<string | null | undefined>(undefined)
  const value = useMemo(() => ({ saved, override, set: setOverride }), [saved, override])
  return <ZoneContext.Provider value={value}>{children}</ZoneContext.Provider>
}

/** The zone as saved, whether or not this browser knows it; null is Automatic. */
export function useSavedZoneRaw(): string | null {
  const c = useContext(ZoneContext)
  if (!c) return null
  if (c.override !== undefined) return c.override
  return c.saved ? use(c.saved) : null
}

/** The zone the person saved, or null (Automatic, or a zone this browser does not know). */
export function useSavedZone(): string | null {
  return validZone(useSavedZoneRaw())
}

/** Applies a zone just saved, until the page's data comes again with it. */
export function useSetZone(): (z: string | null) => void {
  const c = useContext(ZoneContext)
  return c ? c.set : () => {}
}

/** The zone to show dates in: the person's own; else UTC while the server draws, then this computer's (undefined). */
export function useTz(): string | undefined {
  const saved = useSavedZone()
  const hydrated = useHydrated()
  return saved ?? (hydrated ? undefined : 'UTC')
}
