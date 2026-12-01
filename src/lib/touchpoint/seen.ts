// v155's statuses on what waits for a person, and Approvals' rows as v155 tidies them. Pure: the pages and the tests
// both use it.
//
// - New: its first day, and nobody on the team has opened it.
// - Needs review: older, and nobody has opened it.
// - Under review: someone on the team opened it (Review on a row, or the brief on the briefs page). Who and when are on
//   hover. Kept for the team in ai_settings `review_seen` ({key: {by, at}}, the last 60 days), with the same keys as the
//   current dashboard's (an Approvals row's own key; a brief is `brief:<agent>:<run>`), so both apps share them.
// - On a brief's record bar: Approved or Changes requested, who and when on hover.
// Not on a request that failed, or a lead waiting on its next run.

import type { Item, Kind, Tag } from './approvals'

export type Seen = Record<string, { by: string; at: string }>
export type StatusKey = 'new' | 'need' | 'under' | 'ok' | 'bad'
export type Status = { k: StatusKey; t: string; title: string }

/** How long `review_seen` keeps a mark, and how often one person's opening is written again. */
export const SEEN_DAYS = 60
export const SEEN_AGAIN_MS = 6 * 36e5

const str = (v: unknown) => (v === null || v === undefined ? '' : String(v))

/** The setting's value as a map of marks (a JSON string or a broken value reads as none). */
export function seenOf(v: unknown): Seen {
  let x = v
  if (typeof x === 'string') {
    try {
      x = JSON.parse(x)
    } catch {
      return {}
    }
  }
  if (!x || typeof x !== 'object' || Array.isArray(x)) return {}
  const out: Seen = {}
  for (const [k, m] of Object.entries(x as Record<string, unknown>)) {
    const o = (m ?? {}) as Record<string, unknown>
    if (o && typeof o === 'object' && str(o.at)) out[k] = { by: str(o.by) || 'Someone', at: str(o.at) }
  }
  return out
}

/** A mark to save, or null when this person opened it in the last six hours (once in six hours is enough). */
export function shouldMark(seen: Seen, key: string, me: string, now: number): boolean {
  const was = seen[key]
  return !(was && was.by === me && now - Date.parse(was.at) < SEEN_AGAIN_MS)
}

/** The marks with the new one, those older than 60 days dropped (v155Seen). */
export function withMark(seen: Seen, key: string, mark: { by: string; at: string }, now: number): Seen {
  const cut = now - SEEN_DAYS * 864e5
  const out: Seen = {}
  for (const [k, m] of Object.entries(seen)) if (Date.parse(m.at) > cut) out[k] = m
  out[key] = mark
  return out
}

/** "Monday, November 23 at 4:07 PM" pieces, from the page's own formatters (they know the viewer's time zone). */
export type Fmt = { long: (iso: string) => string; time: (iso: string) => string }

/** An item's status: Under review once someone has opened it, New on its first day, else Needs review (v155Status). */
export function statusOf(seen: Seen, key: string, when: string, now: number, f: Fmt): Status {
  const s = seen[key]
  if (s) return { k: 'under', t: 'Under review', title: 'Opened by ' + s.by + ' on ' + f.long(s.at) + ' at ' + f.time(s.at) }
  const t = Date.parse(when)
  if (Number.isFinite(t) && now - t < 864e5) return { k: 'new', t: 'New', title: 'Came in ' + f.long(when) + '. Nobody has opened it yet.' }
  return { k: 'need', t: 'Needs review', title: 'Nobody has opened it yet.' }
}

/** What gets a status: everything waiting for a person, not a request that failed or a lead waiting on its next run. */
export const wantsStatus = (x: Pick<Item, 'kind' | 'approve'>) => x.kind !== 'failed' && !(x.kind === 'lead' && !x.approve)

/** The key the current dashboard marks an item opened under: its own key, but a lead's email as the lead keeps it. */
export const seenKey = (x: Pick<Item, 'key' | 'seen'>) => x.seen ?? x.key

/** Each kind in its own colour (V155_KIND, V155_TONE): brief blue, ad gold, draft green, reply purple, lead amber. */
export const KIND_TONE: Record<Kind, 'info' | 'gold' | 'good' | 'purple' | 'warn' | 'soft' | 'bad'> = {
  // v166: a deliverable in Canvas's colour (V162_KIND)
  deliverable: 'purple',
  brief: 'info',
  ad: 'gold',
  draft: 'good',
  reply: 'purple',
  lead: 'warn',
  comment: 'soft',
  failed: 'bad',
}

/** A brief's record bar: Approved or Changes requested, who and when on hover; else whether someone has opened it. */
export function briefStatus(dec: { action: string; author: string; created_at: string } | null, seen: Seen, keys: string[], f: Fmt): Status {
  const who = (d: { author: string; created_at: string }) =>
    (d.author ? ' by ' + str(d.author).split('@')[0] : '') + (d.created_at ? ' on ' + f.long(d.created_at) : '')
  if (dec?.action === 'approved') return { k: 'ok', t: 'Approved', title: 'Approved' + who(dec) }
  if (dec?.action === 'changes') return { k: 'bad', t: 'Changes requested', title: 'Changes requested' + who(dec) }
  const k = keys.find((x) => seen[x])
  if (k) return statusOf(seen, k, '', 0, f)
  return { k: 'need', t: 'Needs review', title: 'Nobody has opened it yet.' }
}

/**
 * A row as v155 draws it (v155Tidy): the title without its day (the day is a chip on the right), the tags without the
 * item's own day, and a lead whose document is ready tagged Lead (its status says it is ready for review).
 */
export function tidyItem(x: Item): Item {
  let tags: Tag[] = x.tags.filter((t) => !('day' in t && !t.before && t.day === x.when))
  if (x.kind === 'lead' && x.approve && tags[0] && 'text' in tags[0] && tags[0].text === 'Ready for review') tags = [{ text: 'Lead' }, ...tags.slice(1)]
  return { ...x, titleDay: undefined, tags }
}
