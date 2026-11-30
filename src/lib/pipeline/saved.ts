import type { Cap } from './ad-strategist'
import { runDateOf } from './ads'
import type { CapState } from './intel'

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

/** An ad's or a post's own id, as the setting keys it. */
export const savedIdOk = (id: unknown) => /^[A-Za-z0-9_-]{1,64}$/.test(str(id))

/**
 * What Save changes in the setting read fresh (v158Toggle's patch): the kind's marks with this one in or out, the other
 * kind left as it is. Null when there is nothing to change (taking out one that is not there).
 */
export function savePatch(cur: Record<string, unknown>, kind: SavedKind, id: string, on: boolean, mark: SavedMark): Record<string, unknown> | null {
  const was = cur[kind]
  const m: Record<string, unknown> = was && typeof was === 'object' && !Array.isArray(was) ? { ...(was as Record<string, unknown>) } : {}
  if (on) m[id] = mark
  else if (id in m) delete m[id]
  else return null
  return { [kind]: m }
}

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

/** Where a step of the trail goes: the tracker on a run (with a post open), All ads on a run, or a brief. None: it is not a click. */
export type TrailTo = { kind: 'intel'; run: string; post?: string } | { kind: 'adrun'; run: string } | { kind: 'brief'; run: string; tab: 'ads' | 'organic' }
export type TrailPart = { label: string; main: string; sub: string; to: TrailTo | null }

/**
 * Where an ad came from (v158AdTrail): the Intel Tracker run just before its Ad Strategist run (the tracker chains it),
 * the Ad Strategist run that found it, and the brief copy it went into (the newest, when there are several), each with
 * its date. An upload, or an ad from the swipe file, says Uploaded in place of the tracker's run.
 */
export function adTrailOf(
  a: { runId: string; up: boolean; sw: boolean; createdAt: string; uploadedBy: string },
  cap: Pick<Cap, 'st' | 'list'> | undefined,
  intelRuns: RunAt[],
  runLabel: (run: string) => string,
  timeZone?: string,
): TrailPart[] {
  const run = a.runId
  const up = /^upload/.test(run) || a.up || a.sw
  const it = up ? null : intelBefore(run, intelRuns)
  const L = cap?.st === 'in' ? cap.list : []
  const B = L[0]?.B ?? null
  return [
    up
      ? { label: 'Uploaded', main: trailWhen(a.createdAt, timeZone) || 'By your team', sub: a.uploadedBy ? 'by ' + a.uploadedBy.split('@')[0] : '', to: null }
      : {
          label: 'Intel Tracker run',
          main: it ? trailWhen(it.at, timeZone) : 'None just before it',
          sub: it ? 'Open the run' : 'The Ad Strategist ran on its own',
          to: it ? { kind: 'intel', run: it.runId } : null,
        },
    { label: 'Ad Strategist run', main: run ? runLabel(run) : 'Not known', sub: run ? 'See every ad it found' : '', to: run ? { kind: 'adrun', run } : null },
    {
      label: 'Brief copy',
      main: B ? trailWhen(B.createdAt, timeZone) : 'Not in a brief yet',
      sub: B ? (L.length > 1 ? 'In ' + L.length + ' briefs · open the first' : 'Open the brief') : '',
      to: B?.runId ? { kind: 'brief', run: B.runId, tab: 'ads' } : null,
    },
  ]
}

/**
 * Where a post came from (v158PostTrail): its Intel Tracker run, and the copy of the organic brief it went into. A post
 * of a run whose brief keeps no list of posts counts as in that brief, as the panel's own line and the Posts list say
 * (the old trail said Not picked for the brief). `brief` is the run's organic brief, when it has one.
 */
export function postTrailOf(
  p: { id: string; runId: string; cap: CapState },
  brief: { runId: string; createdAt: string } | null,
  runAt: string,
  timeZone?: string,
): TrailPart[] {
  const inB = !!brief && (p.cap === 'in' || p.cap === 'run')
  return [
    { label: 'Intel Tracker run', main: trailWhen(runAt, timeZone) || 'This run', sub: 'Open the run', to: { kind: 'intel', run: p.runId, post: p.id } },
    {
      label: 'Brief copy',
      main: inB ? trailWhen(brief.createdAt, timeZone) : p.cap === 'wait' ? 'Not known' : brief ? 'Not picked for the brief' : 'No brief for this run',
      sub: inB ? 'Open the organic brief' : '',
      to: inB ? { kind: 'brief', run: brief.runId, tab: 'organic' } : null,
    },
  ]
}

/** The address a step opens (an ad run is a filter on the Ad Strategist's All ads). */
export function trailHref(to: TrailTo): string {
  if (to.kind === 'intel') return '/intel-tracker?run=' + encodeURIComponent(to.run) + (to.post ? '&post=' + encodeURIComponent(to.post) : '')
  if (to.kind === 'adrun') return '/ad-strategist?tab=all&run=' + encodeURIComponent(to.run)
  return '/briefs?' + (to.tab === 'ads' ? 'tab=ads&' : '') + 'run=' + encodeURIComponent(to.run)
}
