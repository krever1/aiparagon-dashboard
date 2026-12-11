'use server'

import { getCurrentUser } from '@/lib/auth'
import { N8nError, callN8n } from '@/lib/n8n'
import { createClient } from '@/lib/supabase/server'
import {
  CAL_DESC_MAX,
  CAL_NAME_MAX,
  EVENTS_MAX_CALS,
  type GCal,
  type GEvent,
  type GState,
  calOf,
  cleanPicks,
  eventOf,
  goodCalId,
  nameProblem,
  picksOf,
  rangeProblem,
  subscribeProblem,
} from '@/lib/touchpoint/gcal'
import { validZone } from '@/lib/tz'

// Google Calendar (Dec 11). Two n8n workflows, called from here only, with the teammate's token as `auth`:
// Integrations · Google Calendar Connect (`gcal-oauth`: start, status, disconnect) keeps each teammate's own Google
// login, and Dashboard · Google Calendar Proxy (`gcal-proxy`) uses it: calendars, events, create, subscribe, remove,
// delete. No Google token ever comes here. Which calendars show is each person's own, in their ap_prefs row
// (prefs.gcal {ids, at}), read fresh and only that part replaced.

const SIGNED_OUT = 'You are signed out. Sign in again.'
const str = (v: unknown) => (v === null || v === undefined ? '' : String(v))
const msgOf = (e: unknown) => (e instanceof Error ? e.message : str(e)) || 'no answer'
const CONNECT = { what: 'Google Calendar', workflow: 'Integrations · Google Calendar Connect' }
const PROXY = { what: 'Google Calendar', workflow: 'Dashboard · Google Calendar Proxy' }
const DONE = /^https:\/\/aiparagon(-[a-z0-9-]+-kaesers-projects)?\.vercel\.app\/oauth-done\.html\?mode=(popup|tab)(&back=[^#\s]*)?$/

export type Fail = { ok: false; code: string; error: string }
export type GOwn = { ok: true; connected: boolean; name: string; since: number; url?: string } | Fail

const offWord = (wf: string) => 'Google Calendar is switched off in n8n (“' + wf + '”).'

/** Start, status or disconnect the teammate's own Google login. */
export async function gcalOauth(action: 'start' | 'status' | 'disconnect', returnTo = ''): Promise<GOwn> {
  if (!(await getCurrentUser())) return { ok: false, code: 'unauthorized', error: SIGNED_OUT }
  if (!['start', 'status', 'disconnect'].includes(action)) return { ok: false, code: 'bad_request', error: 'Unknown action.' }
  const back = str(returnTo)
  if (action === 'start' && (!DONE.test(back) || back.length > 1500)) return { ok: false, code: 'bad_request', error: 'That return address is not allowed.' }
  let j: Record<string, unknown>
  try {
    j = await callN8n<Record<string, unknown>>('gcal-oauth', { action, ...(action === 'start' ? { return_to: back } : {}) }, { ...CONNECT, timeoutMs: 20_000 })
  } catch (e) {
    const off = e instanceof N8nError && e.code === 'off'
    return { ok: false, code: off ? 'off' : 'error', error: off ? offWord(CONNECT.workflow) : msgOf(e) }
  }
  if (!j || j.ok === false) return { ok: false, code: str(j?.code) || 'error', error: str(j?.message) || 'Google could not be reached.' }
  if (action === 'start') {
    const url = str(j.url)
    if (!/^https:\/\/accounts\.google\.com\/o\/oauth2\/v2\/auth\?/.test(url)) return { ok: false, code: 'error', error: 'Couldn’t start the Google sign-in.' }
    return { ok: true, connected: false, name: '', since: 0, url }
  }
  return { ok: true, connected: !!j.connected, name: str(j.name).slice(0, 140), since: Number(j.since) || 0 }
}

async function proxy(body: Record<string, unknown>, timeoutMs = 45_000): Promise<Record<string, unknown> | Fail> {
  let j: Record<string, unknown>
  try {
    j = await callN8n<Record<string, unknown>>('gcal-proxy', body, { ...PROXY, timeoutMs })
  } catch (e) {
    const off = e instanceof N8nError && e.code === 'off'
    return { ok: false, code: off ? 'off' : 'error', error: off ? offWord(PROXY.workflow) : msgOf(e) }
  }
  if (!j || typeof j !== 'object') return { ok: false, code: 'error', error: 'Google Calendar could not be reached.' }
  if (j.ok === false) return { ok: false, code: str(j.code) || 'error', error: str(j.message) || 'Google Calendar could not be reached.' }
  return j
}
const failed = (x: Record<string, unknown> | Fail): x is Fail => x.ok === false

async function readPicks(userId: string): Promise<string[] | null> {
  const supabase = await createClient()
  const { data, error } = await supabase.from('ap_prefs').select('prefs').eq('user_id', userId).maybeSingle()
  if (error || !data) return null
  let p: unknown = data.prefs
  if (typeof p === 'string') {
    try {
      p = JSON.parse(p)
    } catch {
      return null
    }
  }
  return p && typeof p === 'object' ? picksOf((p as Record<string, unknown>).gcal) : null
}

/** Is Google Calendar set up and connected, the calendars in the account, and which this person picked. */
export async function gcalLoad(): Promise<({ ok: true } & GState) | Fail> {
  const user = await getCurrentUser()
  if (!user) return { ok: false, code: 'unauthorized', error: SIGNED_OUT }
  const [j, picks] = await Promise.all([proxy({ action: 'calendars' }), readPicks(user.id)])
  if (failed(j)) return j
  const calendars = (Array.isArray(j.calendars) ? j.calendars : []).map(calOf).filter((c): c is GCal => !!c)
  return { ok: true, setUp: j.set_up !== false, connected: !!j.connected, account: str(j.account).slice(0, 140), since: Number(j.since) || 0, calendars, picks }
}

/** The events of the calendars asked for, between two times (70 days at most). */
export async function gcalEvents(ids: string[], from: string, to: string): Promise<{ ok: true; events: GEvent[]; failed: { id: string; why: string }[] } | Fail> {
  if (!(await getCurrentUser())) return { ok: false, code: 'unauthorized', error: SIGNED_OUT }
  const list = (Array.isArray(ids) ? ids : []).filter(goodCalId).slice(0, EVENTS_MAX_CALS)
  const bad = rangeProblem(str(from), str(to))
  if (bad) return { ok: false, code: 'bad_request', error: bad }
  if (!list.length) return { ok: true, events: [], failed: [] }
  const j = await proxy({ action: 'events', ids: list, from: new Date(from).toISOString(), to: new Date(to).toISOString() }, 60_000)
  if (failed(j)) return j
  const events = (Array.isArray(j.events) ? j.events : []).map(eventOf).filter((e): e is GEvent => !!e && list.includes(e.cal))
  const why = (Array.isArray(j.failed) ? j.failed : [])
    .map((f) => (f && typeof f === 'object' ? { id: str((f as Record<string, unknown>).id), why: str((f as Record<string, unknown>).why).slice(0, 200) } : null))
    .filter((f): f is { id: string; why: string } => !!f && list.includes(f.id))
  return { ok: true, events, failed: why }
}

/** Keep which calendars show for this person (their ap_prefs row, prefs.gcal). */
export async function gcalPick(ids: string[]): Promise<{ ok: true } | Fail> {
  const user = await getCurrentUser()
  if (!user) return { ok: false, code: 'unauthorized', error: SIGNED_OUT }
  const picks = cleanPicks(ids)
  if (!picks) return { ok: false, code: 'bad_request', error: 'Pick the calendars to show.' }
  const supabase = await createClient()
  const got = await supabase.from('ap_prefs').select('prefs').eq('user_id', user.id).maybeSingle()
  if (got.error) return { ok: false, code: 'error', error: 'Could not save which calendars show: ' + got.error.message }
  let prefs: Record<string, unknown> = {}
  const raw: unknown = got.data?.prefs
  try {
    const p = typeof raw === 'string' ? JSON.parse(raw) : raw
    if (p && typeof p === 'object' && !Array.isArray(p)) prefs = p as Record<string, unknown>
  } catch {
    prefs = {}
  }
  const now = new Date()
  const value = { ...(got.data ? prefs : { v: 1 }), gcal: { ids: picks, at: now.toISOString() } }
  const { error } = await supabase.from('ap_prefs').upsert({ user_id: user.id, prefs: value, updated_at: now.toISOString() }, { onConflict: 'user_id' })
  if (error) return { ok: false, code: 'error', error: 'Could not save which calendars show: ' + error.message }
  return { ok: true }
}

/** Make a new calendar in the connected Google account. */
export async function gcalCreate(name: string, description = '', timeZone = ''): Promise<{ ok: true; calendar: GCal } | Fail> {
  if (!(await getCurrentUser())) return { ok: false, code: 'unauthorized', error: SIGNED_OUT }
  const n = str(name).trim()
  const bad = nameProblem(n)
  if (bad) return { ok: false, code: 'bad_request', error: bad }
  const tz = validZone(timeZone) ?? ''
  const j = await proxy({ action: 'create', name: n.slice(0, CAL_NAME_MAX), description: str(description).trim().slice(0, CAL_DESC_MAX), ...(tz ? { timeZone: tz } : {}) })
  if (failed(j)) return j
  const calendar = calOf(j.calendar)
  if (!calendar) return { ok: false, code: 'error', error: 'Google made the calendar but didn’t say which. Refresh to see it.' }
  return { ok: true, calendar }
}

/** Add a calendar shared with this account (a calendar ID, or a person's or group's email) to the list. */
export async function gcalSubscribe(id: string): Promise<{ ok: true; calendar: GCal } | Fail> {
  if (!(await getCurrentUser())) return { ok: false, code: 'unauthorized', error: SIGNED_OUT }
  const v = str(id).trim()
  const bad = subscribeProblem(v)
  if (bad) return { ok: false, code: 'bad_request', error: bad }
  const j = await proxy({ action: 'subscribe', id: v })
  if (failed(j)) return j
  const calendar = calOf(j.calendar)
  if (!calendar) return { ok: false, code: 'error', error: 'Google added the calendar but didn’t say which. Refresh to see it.' }
  return { ok: true, calendar }
}

/** Take a calendar off this account's list (it stays in Google for everyone else). */
export async function gcalRemove(id: string): Promise<{ ok: true } | Fail> {
  if (!(await getCurrentUser())) return { ok: false, code: 'unauthorized', error: SIGNED_OUT }
  if (!goodCalId(id)) return { ok: false, code: 'bad_request', error: 'Give a calendar ID.' }
  const j = await proxy({ action: 'remove', id })
  return failed(j) ? j : { ok: true }
}

/** Delete a calendar this account owns, for everyone, in Google. */
export async function gcalDelete(id: string): Promise<{ ok: true } | Fail> {
  if (!(await getCurrentUser())) return { ok: false, code: 'unauthorized', error: SIGNED_OUT }
  if (!goodCalId(id)) return { ok: false, code: 'bad_request', error: 'Give a calendar ID.' }
  const j = await proxy({ action: 'delete', id })
  return failed(j) ? j : { ok: true }
}
