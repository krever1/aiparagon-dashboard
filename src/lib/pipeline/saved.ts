import { runDateOf } from './ads'

// Ads and posts kept for later, and where an ad or a post came from (v158). Pure: the pages and the tests both use it.

const str = (v: unknown) => (v === null || v === undefined ? '' : String(v))

// ---------- saved ads and posts (ai_settings saved_items) ----------

export type SavedKind = 'ads' | 'posts'
export type SavedMark = { by: string; at: string }
/** {ads: {id: {by, at}}, posts: {id: {by, at}}}, the current dashboard's shape; the ids are the ad's and the post's own. */
export type SavedItems = Record<SavedKind, Record<string, SavedMark>>

export const NO_SAVED: SavedItems = { ads: {}, posts: {} }

function marks(v: unknown): Record<string, SavedMark> {
  const o = v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {}
  const out: Record<string, SavedMark> = {}
  for (const [id, m] of Object.entries(o)) {
    if (!id || !m || typeof m !== 'object') continue
    const x = m as Record<string, unknown>
    out[id] = { by: str(x.by), at: str(x.at) }
  }
  return out
}

/** The saved items as the setting keeps them (a JSON string too). */
export function savedOf(value: unknown): SavedItems {
  let v = value
  if (typeof v === 'string') {
    try {
      v = JSON.parse(v)
    } catch {
      v = null
    }
  }
  const o = v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {}
  return { ads: marks(o.ads), posts: marks(o.posts) }
}

export const isSaved = (S: SavedItems, kind: SavedKind, id: string) => !!S[kind][String(id)]

/** The saved ids, the newest saved first. */
export const savedIds = (S: SavedItems, kind: SavedKind) =>
  Object.entries(S[kind])
    .sort((a, b) => b[1].at.localeCompare(a[1].at))
    .map(([id]) => id)

// ---------- where it came from ----------

export type RunAt = { runId: string; at: string }

/**
 * The Intel Tracker run an Ad Strategist run followed (v158IntelBefore): the tracker chains the Ad Strategist, so the
 * newest tracker run from 12 hours before the Ad Strategist run (its time from its id) to 30 minutes after it.
 */
export function intelBefore(adRun: string, intelRuns: RunAt[]): RunAt | null {
  const at = Date.parse(runDateOf(adRun) ?? '')
  if (!Number.isFinite(at)) return null
  const near = intelRuns.filter((r) => {
    const t = Date.parse(r.at)
    return Number.isFinite(t) && t <= at + 30 * 60e3 && at - t < 12 * 36e5
  })
  near.sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
  return near[0] ?? null
}

/** "Sat, Oct 10, 8:09 AM" (v158When), in the zone given (the viewer's when none). */
export function trailWhen(iso: string | null | undefined, timeZone?: string): string {
  const d = new Date(str(iso))
  if (!iso || Number.isNaN(d.getTime())) return ''
  return (
    d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone }) +
    ', ' +
    d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone })
  )
}
