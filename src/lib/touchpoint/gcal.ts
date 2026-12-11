// Google Calendar on the dashboard (Dec 11; Erica's request: her Google calendars on the dashboard, picking which show,
// adding new ones and removing them). Each teammate connects their own Google account (Integrations · Google Calendar
// Connect, n8n keeps the login) and Dashboard · Google Calendar Proxy reads and changes their calendars for them. The
// dashboard only shows events; calendars can be made, subscribed to, removed from the list or deleted, as in Google's
// own sidebar. Pure rules, shared by the page, its server actions and the tests.

import { plusDays, ymdOf } from './home'

export type GCal = {
  id: string
  name: string
  /** Google's colour for it, "#9fc6e7" */
  color: string
  primary: boolean
  /** owner, writer, reader or freeBusyReader */
  role: string
  /** ticked in Google's own sidebar */
  selected: boolean
  tz: string
  desc: string
}

export type GEvent = {
  id: string
  cal: string
  title: string
  /** an ISO time, or a day ("2026-12-12") for an all-day event */
  start: string
  /** the same; an all-day event's end day is the day after its last */
  end: string
  allDay: boolean
  where: string
  link: string
  meet: string
  busy: boolean
}

export type GState = {
  setUp: boolean
  connected: boolean
  /** the Google account connected ("name@gmail.com") */
  account: string
  /** when the login was last saved (ms) */
  since: number
  calendars: GCal[]
  /** the calendars this person picked to show, or null for Google's own ticks */
  picks: string[] | null
}

/** Google's Birthdays calendar: listed under My calendars, as in Google. */
export const BIRTHDAYS = 'addressbook#contacts@group.v.calendar.google.com'
export const CAL_NAME_MAX = 100
export const CAL_DESC_MAX = 1000
export const CAL_ID_MAX = 300
/** Calendars asked for at once (the proxy reads at most 30). */
export const EVENTS_MAX_CALS = 30
export const PICKS_MAX = 250

const str = (v: unknown) => (v === null || v === undefined ? '' : String(v))
const HEX = /^#[0-9a-f]{6}$/i
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/
const DAY = 86_400_000

/** A calendar ID Google could take: 1 to 300 characters, no control characters. */
export function goodCalId(v: unknown): v is string {
  return typeof v === 'string' && v.length > 0 && v.length <= CAL_ID_MAX && !/[\u0000-\u001f]/.test(v)
}

export function calOf(v: unknown): GCal | null {
  if (!v || typeof v !== 'object') return null
  const o = v as Record<string, unknown>
  const id = str(o.id)
  if (!goodCalId(id)) return null
  return {
    id,
    name: (str(o.name) || id).slice(0, 200),
    color: HEX.test(str(o.color)) ? str(o.color).toLowerCase() : '#9fc6e7',
    primary: o.primary === true,
    role: ['owner', 'writer', 'reader', 'freeBusyReader'].includes(str(o.role)) ? str(o.role) : 'reader',
    selected: o.selected === true,
    tz: str(o.tz).slice(0, 64),
    desc: str(o.desc).slice(0, 300),
  }
}

export function eventOf(v: unknown): GEvent | null {
  if (!v || typeof v !== 'object') return null
  const o = v as Record<string, unknown>
  const start = str(o.start)
  const end = str(o.end) || start
  const allDay = o.allDay === true
  if (allDay ? !DAY_RE.test(start) : !Number.isFinite(Date.parse(start))) return null
  const link = str(o.link)
  const meet = str(o.meet)
  return {
    id: str(o.id).slice(0, 300),
    cal: str(o.cal),
    title: str(o.title).slice(0, 300),
    start,
    end: allDay ? (DAY_RE.test(end) && end > start ? end : plusDays(start, 1)) : Number.isFinite(Date.parse(end)) ? end : start,
    allDay,
    where: str(o.where).slice(0, 300),
    link: /^https:\/\/www\.google\.com\/calendar\//.test(link) ? link : '',
    meet: /^https:\/\/meet\.google\.com\//.test(meet) ? meet : '',
    busy: o.busy !== false,
  }
}

/** My calendars: the main one, the ones this account owns and Birthdays, as Google's sidebar groups them. */
export const isMine = (c: GCal) => c.primary || c.role === 'owner' || c.id === BIRTHDAYS

/** The two groups of the list, the main calendar first, then by name. */
export function groupCals(cals: GCal[]): { mine: GCal[]; other: GCal[] } {
  const by = (a: GCal, b: GCal) => Number(b.primary) - Number(a.primary) || a.name.localeCompare(b.name, 'en', { sensitivity: 'base' })
  return { mine: cals.filter(isMine).sort(by), other: cals.filter((c) => !isMine(c)).sort(by) }
}

/** The calendars that show: the person's own picks, else the ones ticked in Google. Only calendars still in the list. */
export function shownIds(cals: GCal[], picks: string[] | null): string[] {
  if (!picks) return cals.filter((c) => c.selected).map((c) => c.id)
  const have = new Set(cals.map((c) => c.id))
  return picks.filter((id) => have.has(id))
}

/** The picks as saved in the person's ap_prefs row (prefs.gcal), else null. */
export function picksOf(v: unknown): string[] | null {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null
  const ids = (v as Record<string, unknown>).ids
  if (!Array.isArray(ids)) return null
  return [...new Set(ids.filter(goodCalId))].slice(0, PICKS_MAX)
}

/** Picks to save: calendar IDs, each once, at most 250. */
export function cleanPicks(v: unknown): string[] | null {
  if (!Array.isArray(v)) return null
  return [...new Set(v.filter(goodCalId))].slice(0, PICKS_MAX)
}

// ---------- the month ----------

/** "2026-12-01" from a year and a month (0 to 11; months past the year roll over). */
export const monthStart = (y: number, m: number) => new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 10)

/** The days the month's grid shows: whole weeks from Monday, from the week of the 1st to the week of the last day. */
export function monthDays(y: number, m: number): string[] {
  const first = monthStart(y, m)
  const last = new Date(Date.UTC(y, m + 1, 0)).toISOString().slice(0, 10)
  const lead = (new Date(first + 'T12:00:00Z').getUTCDay() + 6) % 7
  const tail = (7 - ((new Date(last + 'T12:00:00Z').getUTCDay() + 6) % 7) - 1) % 7
  const out: string[] = []
  for (let d = plusDays(first, -lead); d <= plusDays(last, tail); d = plusDays(d, 1)) out.push(d)
  return out
}

/** The span to ask Google for: the grid's days, a day either side so any time zone's days are covered. */
export function rangeOf(days: string[]): { from: string; to: string } {
  return { from: plusDays(days[0], -1) + 'T00:00:00.000Z', to: plusDays(days[days.length - 1], 2) + 'T00:00:00.000Z' }
}

/** The days an event covers in the zone: an all-day event its days, a timed one from its start to just before its end. */
export function eventDays(e: GEvent, tz?: string): string[] {
  let a: string
  let b: string
  if (e.allDay) {
    a = e.start
    b = plusDays(e.end > e.start ? e.end : plusDays(e.start, 1), -1)
  } else {
    const s = Date.parse(e.start)
    const t = Math.max(s, Date.parse(e.end) - 1)
    a = ymdOf(s, tz)
    b = ymdOf(t, tz)
  }
  const out: string[] = []
  for (let d = a; d <= b && out.length < 62; d = plusDays(d, 1)) out.push(d)
  return out
}

/** Events by day, all-day ones first, then by start time, then by title. */
export function byDay(events: GEvent[], tz?: string): Record<string, GEvent[]> {
  const m: Record<string, GEvent[]> = {}
  for (const e of events) for (const d of eventDays(e, tz)) (m[d] ??= []).push(e)
  for (const k of Object.keys(m)) m[k].sort(eventOrder)
  return m
}

export function eventOrder(a: GEvent, b: GEvent): number {
  if (a.allDay !== b.allDay) return a.allDay ? -1 : 1
  const ta = a.allDay ? Date.parse(a.start + 'T00:00:00Z') : Date.parse(a.start)
  const tb = b.allDay ? Date.parse(b.start + 'T00:00:00Z') : Date.parse(b.start)
  return ta - tb || a.title.localeCompare(b.title)
}

const clock = (t: number, tz?: string) => new Date(t).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: tz })
const md = (ymd: string) => new Date(ymd + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })

/** "10:00 AM" on a day's chip: the start, or "All day". */
export function startText(e: GEvent, tz?: string): string {
  return e.allDay ? 'All day' : clock(Date.parse(e.start), tz)
}

/** "10:00 AM to 11:00 AM", "All day", "Dec 12 to 13" (all day), "Dec 11, 10:00 PM to Dec 12, 1:00 AM". */
export function whenText(e: GEvent, tz?: string): string {
  if (e.allDay) {
    const last = plusDays(e.end, -1)
    return last > e.start ? md(e.start) + ' to ' + md(last) + ' · All day' : 'All day'
  }
  const s = Date.parse(e.start)
  const t = Date.parse(e.end)
  if (!(t > s)) return clock(s, tz)
  const d1 = ymdOf(s, tz)
  const d2 = ymdOf(t - 1, tz)
  if (d1 === d2) return clock(s, tz) + ' to ' + clock(t, tz)
  return md(d1) + ', ' + clock(s, tz) + ' to ' + md(ymdOf(t, tz)) + ', ' + clock(t, tz)
}

/** Whether a timed event is on now. */
export const isNow = (e: GEvent, now: number) => !e.allDay && Date.parse(e.start) <= now && now < Date.parse(e.end)

/** An event's title, or Google's own "(No title)". */
export const titleOf = (e: GEvent) => e.title.trim() || '(No title)'

/** How long the span to read may be: the proxy takes 70 days at most. */
export function rangeProblem(from: string, to: string): string {
  const a = Date.parse(from)
  const b = Date.parse(to)
  if (!Number.isFinite(a) || !Number.isFinite(b) || b <= a) return 'Pick a month to show.'
  if (b - a > 70 * DAY) return 'Pick a range of 70 days or less.'
  return ''
}

// ---------- add and remove ----------

export function nameProblem(name: string): string {
  const n = name.trim()
  if (!n) return 'Give the calendar a name.'
  if (n.length > CAL_NAME_MAX) return 'Keep the name to ' + CAL_NAME_MAX + ' characters.'
  return ''
}

/** A calendar to subscribe to: its ID, or the email of the person or group that shares it. */
export function subscribeProblem(id: string): string {
  const v = id.trim()
  if (!v) return 'Paste the calendar’s ID or the email address it’s shared from.'
  if (!goodCalId(v) || /\s/.test(v)) return 'That doesn’t look like a calendar ID. It has no spaces, like name@gmail.com or …@group.calendar.google.com.'
  return ''
}

/** What can be done with a calendar in the list, as Google's sidebar allows. */
export function canRemove(c: GCal) {
  return !c.primary
}
export function canDelete(c: GCal) {
  return !c.primary && c.role === 'owner' && c.id !== BIRTHDAYS
}

/** What the proxy's error codes say on the page. */
export const GCAL_ERR: Record<string, string> = {
  denied: 'You chose not to connect Google Calendar. Nothing was changed.',
  expired: 'That Google sign-in took too long or was already used. Click Connect Google Calendar to try again.',
  not_set_up: 'Connect Google Calendar isn’t set up yet: the Google app still has to be added in n8n.',
  scope: 'Google Calendar needs the calendar permission. Click Connect Google Calendar again and leave “See, edit, share and delete all your calendars” ticked.',
  gcal_reconnect: 'Your Google Calendar connection stopped working. Connect Google Calendar again.',
  google_down: 'Couldn’t reach Google Calendar. Try again in a minute.',
}
