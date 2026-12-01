'use server'

import { refresh } from 'next/cache'
import { getCurrentUser } from '@/lib/auth'
import {
  type Inquiry, type MakeCall, type RecapRun, type RecapView, NOTE_MAX, NOTE_MIN, RECAP_STAGE, RECAP_WAIT_MS, callLine, callsFor, inquiriesOf,
  isPlaceholder, landed, leadName, leadOfCall, leadOfEmail, makeLeads, recapNotes, recapRunsFrom, recapView, shortDay, titleOf, withRun,
} from '@/lib/canvas/deliverables'
import { RUNS_KEY, readLeads, researchName } from '@/lib/canvas/deliverables-load'
import { guestsOf, normMeta } from '@/lib/catalyst/calls'
import { ftList } from '@/lib/catalyst/fathom'
import { type Lead, buildLeads, leadEmails } from '@/lib/catalyst/leads'
import { findLead, readCatalyst } from '@/lib/catalyst/load'
import { type Contact, NOTE_TZ, RUN_HOOKS, prepBody } from '@/lib/catalyst/plan'
import { type Supa, fathomTranscript, leadContact, readSetting } from '@/lib/catalyst/run'
import { startN8n } from '@/lib/n8n'
import { createClient } from '@/lib/supabase/server'

// Canvas · Make a deliverable (v148), as the signed-in teammate: what the dialog offers, writing a meeting recap through
// Catalyst · Meeting Prep (kind recap), following it until it lands, and a recap's reader (edit, mark ready, back to
// draft). The n8n call carries the teammate's token, as every stage run does.

const SIGNED_OUT = 'You are signed out. Sign in again.'
const ID = /^[\w-]{1,80}$/
const str = (v: unknown) => (v === null || v === undefined ? '' : String(v))
const lower = (v: unknown) => str(v).trim().toLowerCase()
const msgOf = (e: unknown) => (e instanceof Error ? e.message : str(e)) || 'something went wrong'
const time = (iso: unknown) => Date.parse(str(iso)) || 0

// ---------- what the dialog offers ----------

export type MakeLead = { id: string; email: string; emails: string[]; name: string; company: string; crm: boolean }
export type MakeInquiry = Inquiry & { crm: boolean; leadId: string }
export type MakeChoices =
  | { ok: true; leads: MakeLead[]; calls: MakeCall[]; ftError: string; inquiries: MakeInquiry[]; research: string }
  | { ok: false; error: string }

/** Fathom's newest calls with the team's name for each, its people and the lead it is filed under (call_meta). */
async function makeCalls(supabase: Supa): Promise<{ calls: MakeCall[]; error: string }> {
  let items
  try {
    items = (await ftList(undefined, 15_000)).items
  } catch (e) {
    return { calls: [], error: msgOf(e) }
  }
  const meta = new Map<string, ReturnType<typeof normMeta>>()
  if (items.length) {
    const { data } = await supabase.from('call_meta').select('*').in('call_id', items.map((c) => c.id))
    for (const r of (data ?? []) as Record<string, unknown>[]) meta.set(str(r.call_id), normMeta(r))
  }
  return {
    calls: items.map((c) => {
      const m = meta.get(c.id)
      const a = Date.parse(c.start)
      const b = Date.parse(c.end)
      return {
        id: c.id,
        title: str(m?.title).trim() || c.title,
        start: c.start,
        minutes: a && b && b > a ? Math.round((b - a) / 60000) : 0,
        guests: guestsOf(c, m).map((g) => ({ name: g.name, email: lower(g.email) })),
        filedTo: lower(m?.lead_email),
      }
    }),
    error: '',
  }
}

/** The inquiries: the newest landing page sign-ups and the contacts HubSpot first saw in the last 14 days. */
async function readInquiries(supabase: Supa, now: number): Promise<Inquiry[]> {
  const since = new Date(now - 14 * 864e5).toISOString()
  const [su, hs] = await Promise.all([
    supabase.from('lp_signups').select('id,slug,name,email,company,job_title,answers,created_at').order('created_at', { ascending: false }).limit(60),
    supabase
      .from('hubspot_contacts')
      .select('email,first_name,last_name,company,job_title,first_seen')
      .gte('first_seen', since)
      .order('first_seen', { ascending: false })
      .limit(500),
  ])
  return inquiriesOf((su.data ?? []) as Parameters<typeof inquiriesOf>[0], (hs.data ?? []) as Parameters<typeof inquiriesOf>[1], now)
}

/** Every email HubSpot has a contact for, in lower case (whether a run reads a CRM record). */
async function crmEmails(supabase: Supa): Promise<Set<string>> {
  const { data } = await supabase.from('hubspot_contacts').select('email').limit(5000)
  return new Set(((data ?? []) as { email: string | null }[]).map((r) => lower(r.email)).filter(Boolean))
}

/** What Make a deliverable offers: the leads, the recorded calls and the inquiries, read when it opens (v148Make). */
export async function makeChoices(): Promise<MakeChoices> {
  if (!(await getCurrentUser())) return { ok: false, error: SIGNED_OUT }
  const supabase = await createClient()
  const now = Date.now()
  const [base, calls, inquiries, crm] = await Promise.all([readLeads(), makeCalls(supabase), readInquiries(supabase, now), crmEmails(supabase)])
  const leads = makeLeads(
    base.leads.map((l) => {
      const emails = leadEmails(l).map(lower).filter(Boolean)
      return { id: l.id, email: l.email, emails, name: leadName(l), company: str(l.company_name).trim(), crm: emails.some((e) => crm.has(e)) }
    }),
  )
  return {
    ok: true,
    leads,
    calls: calls.calls,
    ftError: calls.error,
    inquiries: inquiries.map((s) => ({ ...s, crm: s.kind === 'hs' || crm.has(s.email), leadId: leads.find((l) => l.emails.includes(s.email))?.id ?? '' })),
    research: researchName(base.read.names),
  }
}

// ---------- writing a recap ----------

export type WriteInput = {
  src: 'lead' | 'call' | 'inquiry'
  /** the lead's address word (A lead) */
  lead?: string
  /** the call's id; 'none' writes from the notes only */
  call?: string
  /** the inquiry's key (An inquiry) */
  sig?: string
  note?: string
}

export type WriteResult = { ok: true; toast: string; run: RecapRun } | { ok: false; error: string }

/** The lead a recap is written for, read again (its rows as they are now). */
async function leadsNow(): Promise<Lead[]> {
  const read = await readCatalyst()
  return buildLeads(read.rows, read.outs).leads
}

/** An inquiry that is not a lead yet, added in Prospect research (v137AddLead for a HubSpot contact, v148AddSignup for a
 * sign-up); a row there already only gets the stage when it has none. */
async function addInquiry(supabase: Supa, s: Inquiry) {
  const now = new Date().toISOString()
  const got = await supabase.from('e1_leads').select('email,stage').eq('email', s.email)
  if (got.error) throw new Error(got.error.message)
  const row = (got.data ?? [])[0] as { stage?: string | null } | undefined
  if (row) {
    if (!row.stage) {
      const up = await supabase.from('e1_leads').update({ stage: 'research', updated_at: now }).eq('email', s.email)
      if (up.error) throw new Error(up.error.message)
    }
    return
  }
  const ins = await supabase.from('e1_leads').insert({
    email: s.email,
    prospect_name: s.name && s.name !== s.email ? s.name : null,
    prospect_title: s.title || null,
    company_name: s.company || null,
    lead_source: s.kind === 'hs' ? 'HubSpot' : 'Landing page' + (s.page ? ' · ' + s.page : ''),
    stage: 'research',
    updated_at: now,
  })
  if (ins.error) throw new Error(ins.error.message)
}

/** Whether a recap for this lead is being written now (started in the last 10 minutes, nothing landed since). */
async function runningFor(supabase: Supa, lead: Lead, runs: RecapRun[], now: number): Promise<boolean> {
  const em = leadEmails(lead).map(lower)
  const r = runs.find((x) => em.includes(x.email) && now - time(x.t0) <= RECAP_WAIT_MS)
  if (!r) return false
  const { data } = await supabase
    .from('agent_outputs')
    .select('run_id,created_at')
    .eq('agent', 'deliverable')
    .gte('created_at', new Date(time(r.t0) - 60_000).toISOString())
    .limit(40)
  return !landed(r, (data ?? []) as { run_id: string; created_at: string }[])
}

/**
 * Write the recap (v148Go): checks what was picked, adds an inquiry to the Lead pipeline when it is not a lead yet,
 * reads the call's transcript, and sends Catalyst · Meeting Prep a recap request (kind recap, stage recap, the call's id,
 * title and date, from canvas) whose notes are the team's notes, the CRM record, the sign-up and its answers, then the
 * transcript. The run is kept for the team (ai_settings `deliverable_runs`), so Deliverables shows it as Writing… on
 * every computer until the recap lands, or for 10 minutes.
 */
export async function writeRecap(input: WriteInput): Promise<WriteResult> {
  const user = await getCurrentUser()
  if (!user) return { ok: false, error: SIGNED_OUT }
  const src = input?.src === 'call' || input?.src === 'inquiry' ? input.src : 'lead'
  const callId = str(input?.call)
  const note = str(input?.note).replace(/\r\n?/g, '\n').trim().slice(0, NOTE_MAX)
  if (callId && callId !== 'none' && !ID.test(callId)) return { ok: false, error: 'That is not a Fathom call.' }
  const supabase = await createClient()
  const now = Date.now()

  let leads = await leadsNow()
  let lead: Lead | null = null
  let sig: Inquiry | null = null
  let call: MakeCall | null = null
  let calls: MakeCall[] | null = null
  const fathom = async () => {
    if (calls) return calls
    const r = await makeCalls(supabase)
    if (r.error) throw new Error('Fathom calls could not load: ' + r.error)
    calls = r.calls
    return calls
  }

  try {
    if (src === 'lead') {
      lead = findLead(leads, str(input?.lead))
      if (!lead || isPlaceholder(lead.email)) return { ok: false, error: 'Pick a lead.' }
    } else if (src === 'call') {
      if (!callId || callId === 'none') return { ok: false, error: 'Pick a recorded call.' }
      call = (await fathom()).find((c) => c.id === callId) ?? null
      if (!call) return { ok: false, error: 'This call is not among Fathom’s newest calls any more. Pick it again.' }
      lead = leadOfCall(call, leads.map((l) => ({ ...l, emails: leadEmails(l) })))
      if (!lead) {
        const g = call.guests.find((x) => x.email && !/@aiparagonconsulting\.com$/i.test(x.email))
        return { ok: false, error: (g?.name || g?.email || 'The client') + ' is not a lead yet. Create the client record first, then make the recap.' }
      }
    } else {
      const key = str(input?.sig)
      sig = (await readInquiries(supabase, now)).find((s) => s.key === key) ?? null
      if (!sig) return { ok: false, error: 'This sign-up or contact is not on the list any more. Pick it again.' }
      lead = leadOfEmail(leads.map((l) => ({ ...l, emails: leadEmails(l) })), sig.email)
    }
    // the meeting: the one picked, else (A lead, An inquiry) the client's newest call; 'none' is the notes only
    if (src !== 'call' && callId !== 'none') {
      const list = await fathom()
      call = callId ? (list.find((c) => c.id === callId) ?? null) : (callsFor(list, lead ? { emails: leadEmails(lead) } : null, sig?.email)[0] ?? null)
      if (callId && !call) return { ok: false, error: 'This call is not among Fathom’s newest calls any more. Pick it again.' }
    }
  } catch (e) {
    return { ok: false, error: msgOf(e) }
  }

  if (!call && note.length < NOTE_MIN) return { ok: false, error: 'Pick the recorded call, or write what was said in the meeting (a few lines at least).' }
  const runs = recapRunsFrom(await readSetting(supabase, RUNS_KEY))
  if (lead && (await runningFor(supabase, lead, runs, now))) {
    return { ok: false, error: 'A recap for ' + leadName(lead) + ' is being written. It lands on Deliverables in a minute or two.' }
  }

  // an inquiry that is not a lead yet goes on the Lead pipeline first
  if (!lead && sig) {
    try {
      await addInquiry(supabase, sig)
    } catch (e) {
      return { ok: false, error: 'Could not add ' + sig.name + ' to the Lead pipeline: ' + msgOf(e) }
    }
    leads = await leadsNow()
    lead = leadOfEmail(leads.map((l) => ({ ...l, emails: leadEmails(l) })), sig.email) ?? {
      email: sig.email, emails: [sig.email], prospect_name: sig.name, prospect_title: sig.title, company_name: sig.company, stage: 'research',
    }
  }
  if (!lead) return { ok: false, error: 'Pick a lead.' }

  let text = ''
  if (call) {
    try {
      text = (await fathomTranscript(call.id)).trim()
    } catch {
      text = ''
    }
    if (!text && note.length < NOTE_MIN) {
      refresh()
      return { ok: false, error: 'This call has no transcript in Fathom yet. Write what was said in the notes instead.' }
    }
  }
  let crm: Contact | null = null
  try {
    crm = await leadContact(supabase, lead)
  } catch {
    crm = null
  }
  const notes = recapNotes({
    note,
    crm,
    signup: sig,
    call: call && text ? { line: callLine(call, shortDay(call.start, NOTE_TZ, now)), text } : null,
  })
  const body = {
    ...prepBody(lead, leadEmails(lead), RECAP_STAGE, notes),
    from: 'canvas',
    kind: 'recap',
    callId: call ? call.id : '',
    callTitle: call ? call.title : '',
    callDate: call ? call.start : '',
  }
  try {
    await startN8n(RUN_HOOKS.prep, body)
  } catch (e) {
    refresh()
    return { ok: false, error: 'It could not start: ' + msgOf(e) }
  }

  const name = leadName(lead)
  const run: RecapRun = { email: lower(lead.email), t0: new Date(now).toISOString(), by: user.email, name, call: call ? call.title : '' }
  try {
    const value = withRun(recapRunsFrom(await readSetting(supabase, RUNS_KEY)), run, now)
    await supabase.from('ai_settings').upsert({ key: RUNS_KEY, value, updated_by: user.email, updated_at: run.t0 }, { onConflict: 'key' })
  } catch {
    // the recap is being written; only its Writing… line on other computers is missing
  }
  refresh()
  return { ok: true, toast: 'Writing the meeting recap for ' + name + '. It lands on Deliverables as a draft in a minute or two.', run }
}

/** Which of these runs landed: a recap for the lead written since it started (v148Poll). */
export async function recapLanded(runs: { email: string; t0: string }[]): Promise<{ ok: true; landed: string[] } | { ok: false }> {
  if (!(await getCurrentUser())) return { ok: false }
  const list = (Array.isArray(runs) ? runs : []).slice(0, 20).map((r) => ({ email: lower(r?.email), t0: str(r?.t0) })).filter((r) => r.email && time(r.t0))
  if (!list.length) return { ok: true, landed: [] }
  const since = new Date(Math.min(...list.map((r) => time(r.t0))) - 60_000).toISOString()
  const { data, error } = await (await createClient())
    .from('agent_outputs')
    .select('run_id,created_at')
    .eq('agent', 'deliverable')
    .gte('created_at', since)
    .order('created_at', { ascending: false })
    .limit(40)
  if (error) return { ok: false }
  const got = (data ?? []) as { run_id: string; created_at: string }[]
  return { ok: true, landed: list.filter((r) => landed(r, got)).map((r) => r.email) }
}

// ---------- a recap: read, edit, mark ready ----------

export type RecapResult = { ok: true; view: RecapView; same?: boolean } | { ok: false; error: string }

type RecapDbRow = { id: string; run_id: string; title: string | null; created_at: string | null; content_md: string | null; data: unknown; snapshot: unknown }

async function recapRow(supabase: Supa, id: string): Promise<RecapDbRow | null> {
  const { data } = await supabase
    .from('agent_outputs')
    .select('id,run_id,title,created_at,content_md,data,snapshot')
    .eq('id', id)
    .eq('agent', 'deliverable')
    .maybeSingle()
  return (data as RecapDbRow | null) ?? null
}

async function viewOf(o: RecapDbRow): Promise<RecapView> {
  const { leads } = await readLeads()
  return recapView(o, leadOfEmail(leads, o.run_id))
}

const asObj = (v: unknown): Record<string, unknown> => {
  if (v && typeof v === 'object' && !Array.isArray(v)) return v as Record<string, unknown>
  if (typeof v === 'string') {
    try {
      const p = JSON.parse(v)
      return p && typeof p === 'object' && !Array.isArray(p) ? p : {}
    } catch {
      return {}
    }
  }
  return {}
}

/** A recap as the reader shows it (v148Open). */
export async function openRecap(id: string): Promise<RecapResult> {
  if (!(await getCurrentUser())) return { ok: false, error: SIGNED_OUT }
  if (!ID.test(str(id))) return { ok: false, error: 'This recap is not on file any more.' }
  const o = await recapRow(await createClient(), str(id))
  if (!o) return { ok: false, error: 'This recap is not on file any more.' }
  return { ok: true, view: await viewOf(o) }
}

/**
 * Save an edit (v148Save): the markdown, the title from its H1, edited by a person (who and when in data.edited), and
 * the agent's own version kept once in `snapshot`.
 */
export async function saveRecap(id: string, md: string): Promise<RecapResult> {
  const user = await getCurrentUser()
  if (!user) return { ok: false, error: SIGNED_OUT }
  if (!ID.test(str(id))) return { ok: false, error: 'This recap is not on file any more.' }
  const text = str(md).replace(/\r\n?/g, '\n').trim()
  if (text.length < 40) return { ok: false, error: 'The recap is too short to save.' }
  if (text.length > 40_000) return { ok: false, error: 'The recap is too long to save (40,000 characters at most).' }
  const supabase = await createClient()
  const o = await recapRow(supabase, str(id))
  if (!o) return { ok: false, error: 'This recap is not on file any more.' }
  if (text === str(o.content_md).trim()) return { ok: true, view: await viewOf(o), same: true }
  const now = new Date().toISOString()
  const body: Record<string, unknown> = {
    content_md: text,
    title: titleOf(text, str(o.title)),
    edited_by_human: true,
    data: { ...asObj(o.data), edited: { at: now, by: user.email } },
  }
  if (!o.snapshot) body.snapshot = { content_md: o.content_md ?? null, title: o.title ?? null, written_at: o.created_at }
  const { data, error } = await supabase.from('agent_outputs').update(body).eq('id', o.id).eq('agent', 'deliverable').select('id')
  if (error) return { ok: false, error: 'Could not save it: ' + error.message }
  if (!data?.length) return { ok: false, error: 'Supabase did not take the change. Try again, or sign in again.' }
  refresh()
  return { ok: true, view: await viewOf({ ...o, ...(body as Partial<RecapDbRow>) }) }
}

/** Mark ready for the client, or back to draft (v148Ready): data.status, and who and when in data.ready. */
export async function markRecap(id: string, ready: boolean): Promise<RecapResult> {
  const user = await getCurrentUser()
  if (!user) return { ok: false, error: SIGNED_OUT }
  if (!ID.test(str(id))) return { ok: false, error: 'This recap is not on file any more.' }
  const supabase = await createClient()
  const o = await recapRow(supabase, str(id))
  if (!o) return { ok: false, error: 'This recap is not on file any more.' }
  const data = { ...asObj(o.data), status: ready ? 'ready' : 'draft', ready: ready ? { at: new Date().toISOString(), by: user.email } : null }
  const up = await supabase.from('agent_outputs').update({ data }).eq('id', o.id).eq('agent', 'deliverable').select('id')
  if (up.error) return { ok: false, error: 'Could not save it: ' + up.error.message }
  if (!up.data?.length) return { ok: false, error: 'Supabase did not take the change. Try again, or sign in again.' }
  refresh()
  return { ok: true, view: await viewOf({ ...o, data }) }
}
