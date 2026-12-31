'use client'

import { useSyncExternalStore } from 'react'
import { UP_SCOPES, type UpScope } from '@/lib/pipeline/ad-strategist'

// Which uploads the Uploads overview sums up, kept in this browser (v182: `ap.v182.scope` and `ap.v182.pick` in the
// current dashboard; this app is on another address, so it keeps its own, `ap.next.ads.up` {scope, pick}).

const KEY = 'ap.next.ads.up'
type Saved = { scope: UpScope; pick: string[] }
const NONE: Saved = { scope: 'all', pick: [] }
let mem: Saved = NONE
let cache: { raw: string | null; val: Saved } = { raw: null, val: NONE }
const listeners = new Set<() => void>()

function read(): Saved {
  let raw: string | null
  try {
    raw = localStorage.getItem(KEY)
  } catch {
    return mem
  }
  if (raw === cache.raw) return cache.val
  let val: Saved = NONE
  try {
    const p = JSON.parse(raw || '{}') as Partial<Saved>
    val = {
      scope: UP_SCOPES.includes(p.scope as UpScope) ? (p.scope as UpScope) : 'all',
      pick: Array.isArray(p.pick) ? p.pick.map(String).slice(0, 200) : [],
    }
  } catch {
    // a broken entry is all uploads
  }
  cache = { raw, val }
  return val
}

function write(v: Saved) {
  mem = v
  try {
    localStorage.setItem(KEY, JSON.stringify(v))
  } catch {
    // kept for this page only
  }
  for (const l of listeners) l()
}

export const setUpScope = (scope: UpScope) => write({ ...read(), scope })
export function pickUpload(id: string, on: boolean) {
  const cur = read()
  const pick = cur.pick.filter((x) => x !== id)
  if (on) pick.push(id)
  write({ ...cur, pick })
}

function subscribe(l: () => void) {
  listeners.add(l)
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY) l()
  }
  window.addEventListener('storage', onStorage)
  return () => {
    listeners.delete(l)
    window.removeEventListener('storage', onStorage)
  }
}

/** All uploads while the page hydrates. */
export const useUpScope = (): Saved => useSyncExternalStore(subscribe, read, () => NONE)
