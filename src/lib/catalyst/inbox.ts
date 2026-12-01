// Catalyst's new clients and transcripts (v137Load, v137ItemText): a HubSpot contact the sync first saw in the last 14
// days that is not a lead yet, and a recorded call from the last 14 days with a lead among its guests that is not filed
// yet. Today shows them first, each with its question. Pure: the page and the tests both use it.

import { isTeamEmail } from '@/lib/config'
import { type CallMeta, type FilingCtx, type FtCall, type Guest, companyOf, leadOf, matchCall, outsiders } from './calls'
import { STAGES, type Stage, nextStageKey, stageIn } from './stages'
import { type LeadView, viewStage } from './view'

export const INBOX_DAYS = 14

const str = (v: unknown) => (v === null || v === undefined ? '' : String(v))
const lower = (v: unknown) => str(v).trim().toLowerCase()

/** Within the last 14 days (v137Recent). */
export function recent(iso: string, now: number, days = INBOX_DAYS): boolean {
  const t = Date.parse(iso)
  return !!t && now - t <= days * 864e5
}

export type InboxContact = {
  email: string
  first_name?: string | null
  last_name?: string | null
  company?: string | null
  job_title?: string | null
  website?: string | null
  first_seen?: string | null
}

/** A contact's name, else its email (v137Name). */
export const contactNameOf = (c: Pick<InboxContact, 'first_name' | 'last_name' | 'email'>) =>
  [c.first_name, c.last_name].map(str).filter(Boolean).join(' ').trim() || str(c.email)

export type CrmItem = {
  kind: 'crm'
  key: string
  /** in lower case; `raw` as the sync kept it */
  email: string
  raw: string
  name: string
  title: string
  company: string
  website: string
  at: string
}
export type CallItem = {
  kind: 'call'
  key: string
  id: string
  title: string
  start: string
  minutes: number
  leadId: string
  leadName: string
  /** the stage the lead is in, and the one the call would run */
  cur: string
  nx: string
  at: string
}
/** A recorded call with someone from outside who matches nobody (v144NewCalls). */
export type ClientItem = {
  kind: 'client'
  key: string
  id: string
  title: string
  start: string
  minutes: number
  /** the people from outside, the first one first */
  people: Guest[]
  at: string
}
export type InboxItem = CrmItem | CallItem | ClientItem

/** New clients: contacts first seen lately that are not a lead, not set aside and not the team's. */
export function crmItems(contacts: InboxContact[], leadEmails: Set<string>, aside: Record<string, unknown>, now: number): CrmItem[] {
  const out: CrmItem[] = []
  const seen = new Set<string>()
  for (const c of contacts) {
    const e = lower(c.email)
    if (!e || seen.has(e) || !c.first_seen || !recent(str(c.first_seen), now) || leadEmails.has(e) || aside[e] || isTeamEmail(e)) continue
    seen.add(e)
    out.push({
      kind: 'crm',
      key: 'crm:' + e,
      email: e,
      raw: str(c.email).trim(),
      name: contactNameOf(c),
      title: str(c.job_title),
      company: str(c.company),
      website: str(c.website),
      at: str(c.first_seen),
    })
  }
  return out
}

/** New transcripts: recorded calls lately with a lead among the guests that nobody has filed yet. */
export function callItems(
  calls: FtCall[],
  metas: Record<string, CallMeta>,
  leads: LeadView[],
  now: number,
  stages: readonly Pick<Stage, 'key'>[] = STAGES,
): CallItem[] {
  const out: CallItem[] = []
  for (const c of calls) {
    const at = c.start
    if (!recent(at, now)) continue
    const m = metas[c.id]
    if (m?.lead_stage) continue
    const lead = leadOf(c, m, leads)
    if (!lead) continue
    const cur = viewStage(lead)
    const a = Date.parse(c.start)
    const b = Date.parse(c.end)
    out.push({
      kind: 'call',
      key: 'call:' + c.id,
      id: c.id,
      // the team's name for the call, else Fathom's (as Calls shows it)
      title: m?.title || c.title,
      start: c.start,
      minutes: a && b && b > a ? Math.round((b - a) / 60000) : 0,
      leadId: lead.id,
      leadName: lead.name,
      cur,
      nx: nextStageKey(stages, cur),
      at,
    })
  }
  return out
}

/**
 * New contacts on calls (v144NewCalls): a recorded call from the last 14 days with someone from outside the team on it,
 * not filed, with no folder or client set and not set aside (catalyst_inbox.calls), whose people match no lead, lead's
 * company, HubSpot contact or folder, and none of whom is a new client from HubSpot already.
 */
export function clientItems(calls: FtCall[], metas: Record<string, CallMeta>, ctx: FilingCtx, crmEmails: Set<string>, aside: Record<string, unknown>, now: number): ClientItem[] {
  const out: ClientItem[] = []
  for (const c of calls) {
    const at = c.start
    if (!recent(at, now)) continue
    const m = metas[c.id]
    if (m?.folder || m?.client || m?.lead_stage || aside[c.id]) continue
    const ext = outsiders(c, m)
    if (!ext.length || ext.some((p) => crmEmails.has(lower(p.email)))) continue
    if (matchCall(c, m, ctx)) continue
    const a = Date.parse(c.start)
    const b = Date.parse(c.end)
    out.push({
      kind: 'client',
      key: 'client:' + c.id,
      id: c.id,
      title: m?.title || c.title,
      start: c.start,
      minutes: a && b && b > a ? Math.round((b - a) / 60000) : 0,
      people: ext,
      at,
    })
  }
  return out
}

/** All of them, newest first. */
export const inboxItems = (crm: CrmItem[], calls: CallItem[], clients: ClientItem[] = []): InboxItem[] =>
  [...crm, ...calls, ...clients].sort((a, b) => b.at.localeCompare(a.at))

const lc = (t: string) => t.charAt(0).toLowerCase() + t.slice(1)

/** What a row says, and its button (v137ItemText); `day` is the call's day as the page draws it ("Nov 4"). */
export function itemText(x: InboxItem, stages: readonly Stage[], day: string): { t: string; s: string; b: string } {
  if (x.kind === 'crm') {
    return { t: 'New client from HubSpot: ' + x.name + (x.company ? ', ' + x.company : ''), s: 'Run the pre-meeting prospect brief?', b: 'Run the brief' }
  }
  if (x.kind === 'client') {
    const p = x.people[0]
    const co = companyOf(p?.email ?? '')
    return { t: 'New contact on a call: ' + (p?.name || p?.email || '') + (co ? ', ' + co : '') + (day ? ' on ' + day : ''), s: 'Create a client record for them?', b: 'Create client' }
  }
  const cur = stageIn(stages, x.cur) ?? stages[0]
  const nx = stageIn(stages, x.nx) ?? cur
  const same = x.nx === x.cur
  return {
    t: 'New transcript: your call with ' + x.leadName + (day ? ' on ' + day : ''),
    s: 'In ' + cur.name + '. ' + (same ? 'Run ' + nx.what + ' again with it?' : 'Run the ' + lc(nx.name) + ' stage?'),
    b: same ? 'Run it again' : 'Run ' + lc(nx.name),
  }
}
