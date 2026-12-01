'use server'

import { refresh } from 'next/cache'
import { getCurrentUser } from '@/lib/auth'
import { DOC_ID } from '@/lib/catalyst/doc-format'
import { buildLeads } from '@/lib/catalyst/leads'
import { findLead, readCatalyst, toView } from '@/lib/catalyst/load'
import { type Added, addedText, missingInputs, missingText, newRunMaterial, notesWithInputs, teamInputsOf } from '@/lib/catalyst/inputs'
import { moveLead } from '@/lib/catalyst/move-lead'
import { ENTRY, RUN_HOOKS, type ReadRow, composeNote, planFor } from '@/lib/catalyst/plan'
import {
  type Gathered, callsOfLead, fathomList, fathomTranscript, fileCall, fileUsed, gather, kbText, readRows, readSetting, recordRun, startStage,
} from '@/lib/catalyst/run'
import { readConfig } from '@/lib/catalyst/settings'
import { stageRec, stageRunInputs } from '@/lib/catalyst/setup'
import { type Stage, nextStageKey, stageIn, stageOfKey } from '@/lib/catalyst/stages'
import { viewStage } from '@/lib/catalyst/view'
import { callN8n, startN8n } from '@/lib/n8n'
import { createClient } from '@/lib/supabase/server'

export type ReadDocResult = { ok: true; kind: 'pdf' | 'doc'; text: string } | { ok: false; error: string }

/**
 * Read here, for a document with no saved text: the Google Doc (or the PDF in Drive) read through the Dashboard · Doc
 * Reader workflow, as the signed-in teammate.
 */
export async function readDocument(id: string): Promise<ReadDocResult> {
  const user = await getCurrentUser()
  if (!user) return { ok: false, error: 'You are signed out. Sign in again to read documents.' }
  if (!DOC_ID.test(String(id))) return { ok: false, error: 'That is not a Google Doc or a Drive file.' }
  try {
    const j = await callN8n<{ ok?: boolean; kind?: string; text?: unknown; message?: string }>(
      'doc-reader',
      { id },
      { what: 'Document', workflow: 'Dashboard · Doc Reader' },
    )
    if (!j || j.ok === false) return { ok: false, error: (j && j.message) || 'Could not read that document.' }
    return { ok: true, kind: j.kind === 'pdf' ? 'pdf' : 'doc', text: String(j.text ?? '') }
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : 'Could not read that document.' }
  }
}

// ---------- running a stage ----------

export type ReadsResult =
  | { ok: true; rows: ReadRow[]; found: { calls: number; emails: number } }
  | { ok: false; error: string }

/** The question's Reads list: the template, the calls, the emails and the CRM record a stage's run would read. */
export async function stageReads(leadId: string, stage: string): Promise<ReadsResult> {
  const user = await getCurrentUser()
  if (!user) return { ok: false, error: 'You are signed out. Sign in again.' }
  const read = await readCatalyst()
  const st = stageIn(read.stages, stage)
  if (!st) return { ok: false, error: 'That is not a stage.' }
  if (st.norun) return { ok: true, rows: [], found: { calls: 0, emails: 0 } }
  const { leads } = buildLeads(read.rows, read.outs)
  const lead = findLead(leads, leadId)
  if (!lead) return { ok: false, error: 'Could not find this lead any more. Refresh the page.' }
  const g = await gather(await createClient(), lead, st, false, read.config)
  return { ok: true, rows: readRows(g), found: { calls: g.calls.length, emails: g.emails.length } }
}

export type GoResult = { ok: true; toast: string } | { ok: false; error: string }

const msgOf = (e: unknown) => (e instanceof Error ? e.message : String(e)) || 'something went wrong'

/** What the team added for a stage's inputs, as the browser sends it (the names it asks for, cut to size). */
function addedFrom(v: unknown): Added[] {
  return (Array.isArray(v) ? v : []).slice(0, 30).map((x) => {
    const o = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>
    return { name: String(o.name ?? '').slice(0, 80), text: String(o.text ?? '').slice(0, 20_000), ready: !!o.ready }
  })
}

/**
 * The question's answer (v136Go): move the lead to the stage, run the stage's document, or both. The lead is read
 * again first; a run reads what the stage reads (the call transcripts, the emails, the CRM record), starts only that
 * stage's workflow, files the calls it read and is kept for the team until its document lands. What the team added for
 * the stage's inputs (v159) goes first in the notes, or for the prospect brief as `teamInputs`; a Required one not added
 * holds the run back. A move is logged for the team (v154).
 */
export async function goStage(input: {
  leadId: string
  stage: string
  move: boolean
  run: boolean
  notes: string
  added?: Added[]
}): Promise<GoResult> {
  const user = await getCurrentUser()
  if (!user) return { ok: false, error: 'You are signed out. Sign in again.' }
  const supabase = await createClient()
  const read = await readCatalyst()
  const st = stageIn(read.stages, input?.stage)
  if (!st) return { ok: false, error: 'That is not a stage.' }
  const stage = st.key
  const { leads, outs } = buildLeads(read.rows, read.outs)
  const lead = findLead(leads, String(input.leadId))
  if (!lead) return { ok: false, error: 'Could not find this lead any more. Refresh the page.' }
  const view = toView(lead, outs, read.runs, Date.now(), read.stages)
  if (view.run) return { ok: false, error: `Catalyst is still writing for ${view.name}. It shows on the card when it is done.` }
  const was = viewStage(view)
  const moving = !!input.move && stage !== was
  // a stage that runs nothing only moves (v145)
  const run = !!input.run && !st.norun
  if (!moving && !run) return { ok: false, error: st.norun ? `${st.name} runs nothing yet. Pick a meeting type in its setup.` : `${view.name} is in ${st.name} already.` }
  let notes = String(input.notes ?? '').trim().slice(0, 200_000)
  let teamInputs = ''
  let g: Gathered | null = null
  if (run) {
    const plan = planFor(view, st)
    if (plan.blocked) return { ok: false, error: plan.blocked }
    // what the team added for the stage's inputs (v159): first in the notes, or the prospect brief's teamInputs
    const list = stageRunInputs(read.config, st)
    const added = addedFrom(input.added)
    const miss = missingInputs(list, added)
    if (miss.length) return { ok: false, error: missingText(miss) }
    const text = addedText(list, added)
    if (stage === 'research') teamInputs = teamInputsOf(text)
    else notes = notesWithInputs(text, notes)
    try {
      g = await gather(supabase, lead, st, true, read.config)
    } catch {
      g = null
    }
    // the client workspace's files count as something to work from too (v145)
    const has = !!notes || !!g?.calls.some((c) => c.text) || !!g?.emails.length || !!g?.ws.length
    if (plan.need && !has) {
      return { ok: false, error: `Paste the meeting transcript or your notes first. This lead has no ${plan.need} to work from yet, and no recorded call with it.` }
    }
  }
  if (moving) {
    try {
      await moveLead(supabase, lead, was, stage, user)
    } catch (e) {
      return { ok: false, error: `Could not move the lead: ${msgOf(e)}. Try again in a minute.` }
    }
  }
  if (run) {
    const note = stage === 'research' ? '' : await runNote(supabase, read, st, notes, g)
    try {
      await startStage(lead, outs, st, note, g, read.config, teamInputs)
    } catch (e) {
      if (moving) refresh()
      return { ok: false, error: (moving ? `Moved to ${st.name}, but it could not start: ` : 'Could not start it: ') + msgOf(e) + '. Try again in a minute.' }
    }
    try {
      await recordRun(supabase, lead, outs, st, user.email)
    } catch {
      // the run is under way; only its "Writing" line on the board is missing
    }
    await fileUsed(supabase, lead, g, moving ? was : stage, user.email)
  }
  refresh()
  if (run) return { ok: true, toast: `Started. ${st.doc} shows up on the card when it is done.` }
  // a stage that runs by hand (v159): moving a client there only moves it
  return { ok: true, toast: stageRec(read.config, stage)?.trigger === 'hand' ? `Moved to ${st.name}. It runs when someone presses Run.` : `Moved to ${st.name}.` }
}

/**
 * The notes a stage run sends: the team's notes with the meeting type's knowledge base context after them (v145's
 * v137Start), then the CRM record, the emails, the transcripts and the client workspace's sources.
 */
async function runNote(supabase: Awaited<ReturnType<typeof createClient>>, read: Awaited<ReturnType<typeof readCatalyst>>, st: Stage, notes: string, g: Gathered | null) {
  const kb = await kbText(supabase, read.config, st).catch(() => '')
  const typed = kb ? (notes ? notes + '\n\n' : '') + kb : notes
  return composeNote({ typed, crm: g?.crm ?? null, calls: g?.calls ?? [], emails: g?.emails ?? [], stages: read.stages, workspace: g?.ws ?? [] })
}

// ---------- New run (the older form: a lead that is not on the board yet) ----------

export type NewRunInput = {
  entry: 'research' | 'consultation' | 'assessment'
  firstName: string
  lastName: string
  title: string
  company: string
  link: string
  email: string
  phone: string
  firmType: string
  firmSize: string
  transcript: string
  doc: string
  /** what the team added for the stage's inputs (v159) */
  added?: Added[]
}

/**
 * New run: the lead's details and the stage the client is at; only that stage runs (the prospect brief through the
 * full run, the consultation guide or the assessment through the custom run), then the lead is put in that stage. The
 * stage's inputs are asked for (v159): a Required one not ticked holds the run back, and what is added goes first in
 * the transcript. The prospect brief takes material too: everything the team gave goes as `teamInputs`.
 */
export async function newRun(input: NewRunInput): Promise<GoResult> {
  const user = await getCurrentUser()
  if (!user) return { ok: false, error: 'You are signed out. Sign in again.' }
  const t = (v: unknown) => String(v ?? '').trim()
  const entry = input?.entry === 'consultation' || input?.entry === 'assessment' ? input.entry : 'research'
  const email = t(input?.email)
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, error: 'Email is required: it is the run ID across the pipeline.' }
  const supabase = await createClient()
  const list = stageRunInputs(await readConfig(supabase), { key: entry, mt: entry })
  const added = addedFrom(input.added)
  const miss = missingInputs(list, added)
  if (miss.length) return { ok: false, error: missingText(miss) }
  const addedTxt = addedText(list, added)
  const typed = t(input.transcript).slice(0, 120_000)
  const doc = t(input.doc).slice(0, 400_000)
  if (entry !== 'research' && !typed && !doc && !addedTxt) return { ok: false, error: 'Add a transcript or document: Catalyst works from it for this stage.' }
  const { teamInputs, transcript } = newRunMaterial(entry === 'research', addedTxt, typed, doc)
  const name = [t(input.firstName), t(input.lastName)].filter(Boolean).join(' ')
  const base = {
    firstName: t(input.firstName), lastName: t(input.lastName), prospectName: name, prospectTitle: t(input.title),
    firmName: t(input.company), companyName: t(input.company), companyUrl: t(input.link), emailAddress: email, email,
    website: t(input.link), phone: t(input.phone), firmType: t(input.firmType), firmSize: t(input.firmSize),
    hearAboutUs: 'Dashboard run', whatBringsYouHere: '', aiInterests: [] as string[], currentAIStage: '', preferredFollowUp: '',
  }
  try {
    if (entry === 'research') await startN8n(RUN_HOOKS.full, { ...base, only: true, stage: 'research', ...(teamInputs ? { teamInputs } : {}) })
    else await startN8n(RUN_HOOKS.custom, { ...base, entry: ENTRY[entry]!, transcript, extraDoc: doc, only: true, stage: entry })
  } catch (e) {
    return { ok: false, error: `Couldn’t start the run: ${msgOf(e)}. Check the workflow is published in n8n.` }
  }
  // the lead goes in the stage it is at (a row is made when it has none); a failure here leaves the run going
  try {
    const now = new Date().toISOString()
    const { data } = await supabase.from('e1_leads').update({ stage: entry, updated_at: now }).eq('email', email).select('email')
    if (!data?.length) {
      await supabase
        .from('e1_leads')
        .upsert({ email, prospect_name: name || null, company_name: t(input.company) || null, stage: entry }, { onConflict: 'email' })
    }
    const read = await readCatalyst()
    const { leads, outs } = buildLeads(read.rows, read.outs)
    const lead = leads.find((l) => l.emails.includes(email))
    if (lead) await recordRun(supabase, lead, outs, stageOfKey(entry), user.email)
  } catch {
    // the run is under way
  }
  refresh()
  return { ok: true, toast: 'Started. The document lands on the lead when it is done.' }
}

export type CallPick = { id: string; title: string; start: string; minutes: number; guest: { name: string; email: string } | null }

/** New run's "Use a Fathom call": the newest recorded calls. */
export async function recentCalls(): Promise<{ ok: true; calls: CallPick[] } | { ok: false; error: string }> {
  const user = await getCurrentUser()
  if (!user) return { ok: false, error: 'You are signed out. Sign in again.' }
  try {
    const list = (await fathomList()).slice(0, 40)
    // the team's name for each call (call_meta.title, v157), as Calls shows it
    const names: Record<string, string> = {}
    if (list.length) {
      const { data } = await (await createClient()).from('call_meta').select('call_id,title').in('call_id', list.map((c) => c.id))
      for (const m of (data ?? []) as { call_id: unknown; title: unknown }[]) if (m.title) names[String(m.call_id)] = String(m.title).trim()
    }
    return {
      ok: true,
      calls: list.map((c) => {
        const a = Date.parse(c.start)
        const b = Date.parse(c.end)
        const g = c.invitees.find((i) => i.email && i.email.toLowerCase() !== c.recorder) ?? null
        return { id: c.id, title: names[c.id] || c.title, start: c.start, minutes: a && b && b > a ? Math.round((b - a) / 60000) : 0, guest: g }
      }),
    }
  } catch (e) {
    return { ok: false, error: msgOf(e) }
  }
}

/** A call's transcript for New run's box. */
export async function callText(id: string): Promise<{ ok: true; text: string } | { ok: false; error: string }> {
  const user = await getCurrentUser()
  if (!user) return { ok: false, error: 'You are signed out. Sign in again.' }
  if (!/^[\w-]{1,80}$/.test(String(id))) return { ok: false, error: 'That is not a Fathom call.' }
  try {
    return { ok: true, text: (await fathomTranscript(String(id))).slice(0, 120_000) }
  } catch (e) {
    return { ok: false, error: msgOf(e) }
  }
}

// ---------- a lead's calls, and filing one (v137LeadCalls, v137AskCall, v137CallGo) ----------

export type LeadCallRow = {
  id: string
  title: string
  start: string
  minutes: number
  stage: string
  who: string
  summary: string
  link?: string
  /** the call's type: the team's (call_meta.meeting_type), else the AI's pick on its post-call actions */
  type?: string
}

/** The lead's Calls tab: every recorded call with it, and the stage each is filed under. */
export async function leadCallsFor(leadId: string): Promise<{ ok: true; calls: LeadCallRow[]; error: string } | { ok: false; error: string }> {
  if (!(await getCurrentUser())) return { ok: false, error: 'You are signed out. Sign in again.' }
  const read = await readCatalyst()
  const lead = findLead(buildLeads(read.rows, read.outs).leads, String(leadId))
  if (!lead) return { ok: false, error: 'Could not find this lead any more. Refresh the page.' }
  const supabase = await createClient()
  const r = await callsOfLead(supabase, lead)
  // each call's post-call summary, its first point (the client workspace's Calls), and the AI's pick of its type
  const sums: Record<string, string> = {}
  const picks: Record<string, string> = {}
  if (r.calls.length) {
    const { data } = await supabase
      .from('call_outputs')
      .select('call_id,summary,meeting_type,created_at')
      .in('call_id', r.calls.map((c) => c.id))
      .order('created_at', { ascending: false })
    for (const o of (data ?? []) as Record<string, unknown>[]) {
      const id = String(o.call_id)
      if (id in sums) continue
      picks[id] = String(o.meeting_type ?? '')
      const s = Array.isArray(o.summary) ? o.summary[0] : o.summary
      sums[id] = typeof s === 'string' ? s : s && typeof s === 'object' ? String((s as Record<string, unknown>).text ?? '') : ''
    }
  }
  return {
    ok: true,
    calls: r.calls.map((c) => ({
      id: c.id, title: c.title, start: c.start, minutes: c.minutes, stage: c.stage, who: c.who, summary: sums[c.id] ?? '', link: c.link, type: c.type || picks[c.id] || '',
    })),
    error: r.err,
  }
}

/** Up to three points of a call's post-call summary, for the question. */
export async function callSummary(callId: string): Promise<string[]> {
  if (!(await getCurrentUser()) || !/^[\w-]{1,80}$/.test(String(callId))) return []
  const { data } = await (await createClient())
    .from('call_outputs')
    .select('summary,status')
    .eq('call_id', String(callId))
    .order('created_at', { ascending: false })
    .limit(1)
  const row = (data ?? [])[0] as { summary?: unknown } | undefined
  const list = Array.isArray(row?.summary) ? row.summary : []
  return list
    .map((x) => (typeof x === 'string' ? x : String((x as Record<string, unknown>)?.text || (x as Record<string, unknown>)?.point || '')))
    .filter(Boolean)
    .slice(0, 3)
}

/**
 * The answer to a new transcript: set the call aside, file it under the stage the lead is in, or file it and run the
 * next stage with it (the lead moved there first), as the current dashboard does.
 */
export async function answerCall(input: { leadId: string; callId: string; action: 'skip' | 'file' | 'run'; notes: string }): Promise<GoResult> {
  const user = await getCurrentUser()
  if (!user) return { ok: false, error: 'You are signed out. Sign in again.' }
  const callId = String(input?.callId ?? '')
  if (!/^[\w-]{1,80}$/.test(callId)) return { ok: false, error: 'That is not a Fathom call.' }
  const supabase = await createClient()
  let read = await readCatalyst()
  let built = buildLeads(read.rows, read.outs)
  let lead = findLead(built.leads, String(input.leadId))
  if (!lead) return { ok: false, error: 'Could not find this lead any more. Refresh the page.' }
  let view = toView(lead, built.outs, read.runs, Date.now(), read.stages)
  const cur = viewStage(view)
  const nx = nextStageKey(read.stages, cur)
  const curSt = stageIn(read.stages, cur) ?? read.stages[0]
  const st = stageIn(read.stages, nx) ?? curSt
  const meta = await supabase.from('call_meta').select('meeting_type').eq('call_id', callId).maybeSingle()
  const call = { id: callId, type: String(meta.data?.meeting_type ?? '') }
  const saved = await readSetting(supabase, 'catalyst_stage_setup')

  if (input.action === 'skip' || input.action === 'file') {
    try {
      await fileCall(supabase, call, lead.email, input.action === 'skip' ? 'none' : cur, user.email, saved)
    } catch (e) {
      return { ok: false, error: 'Could not save it: ' + msgOf(e) }
    }
    refresh()
    return { ok: true, toast: input.action === 'skip' ? 'Set aside. The call stays on Calls.' : `Filed under ${curSt.name}.` }
  }

  if (view.run) return { ok: false, error: `Catalyst is still writing for ${view.name}. File the transcript now, and run the next stage once that is done.` }
  try {
    await fileCall(supabase, call, lead.email, cur, user.email, saved)
  } catch (e) {
    return { ok: false, error: 'Could not file it: ' + msgOf(e) }
  }
  read = await readCatalyst()
  built = buildLeads(read.rows, read.outs)
  lead = findLead(built.leads, String(input.leadId))
  if (!lead) return { ok: false, error: 'Could not find this lead any more. Refresh the page.' }
  view = toView(lead, built.outs, read.runs, Date.now(), read.stages)
  const plan = planFor(view, st)
  if (plan.blocked) return { ok: false, error: plan.blocked }
  const notes = String(input.notes ?? '').trim().slice(0, 200_000)
  let g: Gathered | null = null
  try {
    g = await gather(supabase, lead, st, true, read.config)
  } catch {
    g = null
  }
  if (plan.need && !notes && !(g && (g.calls.some((x) => x.text) || g.emails.length || g.ws.length))) {
    return { ok: false, error: `The transcript could not be read from Fathom, and this lead has no ${plan.need} to work from. Add your notes from the meeting.` }
  }
  const moving = nx !== cur
  if (moving) {
    try {
      await moveLead(supabase, lead, cur, nx, user)
    } catch (e) {
      return { ok: false, error: 'Filed, but the lead could not be moved: ' + msgOf(e) }
    }
  }
  const note = await runNote(supabase, read, st, notes, g)
  try {
    await startStage(lead, built.outs, st, note, g, read.config)
  } catch (e) {
    refresh()
    return { ok: false, error: (moving ? `Moved to ${st.name}, but it could not start: ` : 'Could not start it: ') + msgOf(e) + '. Try again in a minute.' }
  }
  try {
    await recordRun(supabase, lead, built.outs, st, user.email)
  } catch {
    // the run is under way; only its "Writing" line on the board is missing
  }
  await fileUsed(supabase, lead, g, cur, user.email)
  refresh()
  return { ok: true, toast: `Started. ${st.doc} shows on the Lead pipeline when it is done.` }
}

// ---------- a lead's HubSpot tab, read live (v144HsLoad) ----------

export type HubspotLiveResult = { ok: true; found: boolean; id: string; contact: Record<string, string>; at: string } | { ok: false; error: string }

/**
 * What HubSpot has for the lead right now, through Dashboard · HubSpot Contact Proxy (team sign-in only, reads only):
 * `{ok, found, id, contact, at}`, or why it could not be read.
 */
export async function hubspotLive(email: string): Promise<HubspotLiveResult> {
  if (!(await getCurrentUser())) return { ok: false, error: 'You are signed out. Sign in again.' }
  const e = String(email ?? '').trim().toLowerCase()
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) || e === 'contact@deltaadvisory.com') return { ok: false, error: 'That is not a lead’s email.' }
  let j: Record<string, unknown>
  try {
    j = await callN8n('catalyst-hubspot-contact', { email: e }, { what: 'HubSpot Contact', workflow: 'Dashboard · HubSpot Contact Proxy' })
  } catch (x) {
    return { ok: false, error: (x instanceof Error && x.message) || 'HubSpot could not be reached.' }
  }
  if (!j || j.ok === false) return { ok: false, error: String(j?.message || '') || 'HubSpot did not answer.' }
  const c = j.contact && typeof j.contact === 'object' ? (j.contact as Record<string, unknown>) : {}
  const contact: Record<string, string> = {}
  for (const [k, v] of Object.entries(c)) if (v !== null && v !== undefined && typeof v !== 'object') contact[k] = String(v)
  return { ok: true, found: !!j.found, id: String(j.id ?? ''), contact, at: String(j.at || '') || new Date().toISOString() }
}
