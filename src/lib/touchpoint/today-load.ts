import 'server-only'
import { liveRuns, recapRunsFrom } from '@/lib/canvas/deliverables'
import { normOutput } from '@/lib/catalyst/calls'
import { type InboxData, loadInbox } from '@/lib/catalyst/inbox-load'
import { loadPipeline } from '@/lib/catalyst/load'
import type { StageRec } from '@/lib/catalyst/setup'
import { STAGES, type Stage, type StageNames } from '@/lib/catalyst/stages'
import type { LeadView } from '@/lib/catalyst/view'
import { createClient } from '@/lib/supabase/server'
import { type ApprovalsData, loadApprovals } from './approvals-load'
import {
  type CallOut, type CatDoc, type CatRun, type FeedCall, type FeedSignup, type HomeRun, type KbFile, type Move, type NewContact, type RecapRunLine, type TeamTask, movesOf,
  teamTasksOf,
} from './home'

// Today's data, read as the signed-in teammate on every visit (v154Load, with what the older pages had loaded for it):
// what Approvals lists, the leads, Catalyst's new clients and transcripts, the team's own tasks and the post-call
// to-dos, the lead pipeline's moves, the agents' runs, and what the latest updates list. A read that fails says so on
// the page; the rest still shows.

export type TodayData = {
  approvals: ApprovalsData
  /** Catalyst's new clients from HubSpot, new transcripts and new contacts on calls, and the stages for their questions */
  inbox: InboxData
  names: StageNames
  /** the board's stages (v145) */
  stages: Stage[]
  /** each stage's setup, for the run question */
  recs: StageRec[]
  /** the board's leads: who a move or a document is about, and the clients Run a deliverable and Add a client document
   * offer; empty when they could not be read */
  leads: LeadView[]
  /** the team's own tasks (ai_settings team_tasks) */
  tasks: TeamTask[]
  /** the lead pipeline's moves, newest first (ai_settings catalyst_moves, the newest 100) */
  moves: Move[]
  /** each call's newest post-call actions */
  outs: CallOut[]
  /** the 40 newest runs */
  runs: HomeRun[]
  /** Catalyst runs being written (the board's cards) */
  catRuns: CatRun[]
  /** meeting recaps being written (ai_settings deliverable_runs, 10 minutes at most, until one lands) */
  recapRuns: RecapRunLine[]
  docs: CatDoc[]
  calls: FeedCall[]
  contacts: NewContact[]
  signups: FeedSignup[]
  kb: KbFile[]
  /** when the HubSpot sync last ran, or null */
  hsLast: string | null
  /** the person's own read marks and quick start (ap_prefs.prefs.rd.v154), as saved */
  prefs: unknown
  /** the reads that failed, as the updates name them ("client documents", "files"…) */
  missing: string[]
  /** when the server read it: the greeting and the date until the page is in the browser */
  now: number
}

type Row = Record<string, unknown>
const str = (v: unknown) => (v === null || v === undefined ? '' : String(v))
const rowsOf = (r: { data: unknown }) => (r.data ?? []) as Row[]
const obj = (v: unknown): Row => {
  let x = v
  if (typeof x === 'string') {
    try {
      x = JSON.parse(x)
    } catch {
      return {}
    }
  }
  return x && typeof x === 'object' && !Array.isArray(x) ? (x as Row) : {}
}

const DOC_AGENTS = ['lead_research', 'interview_script', 'anonymizer', 'discovery_call', 'growth_plan', 'meeting_prep', 'client_proposal', 'deliverable']

export async function loadToday(userId: string): Promise<TodayData> {
  const supabase = await createClient()
  // the board's leads, read once for Approvals' Leads, the new clients and transcripts, and the names in the updates
  const pipelineP = loadPipeline().catch(() => null)
  const [approvals, pipeline, set, co, runs, outs, kb, hs, hsLast, su, prefs] = await Promise.all([
    loadApprovals({ pipeline: pipelineP }),
    pipelineP,
    supabase.from('ai_settings').select('key,value').in('key', ['team_tasks', 'catalyst_moves', 'deliverable_runs']),
    supabase.from('call_outputs').select('*').order('created_at', { ascending: false }).limit(400),
    supabase.from('runs').select('run_id,agent,run_date,started_at,finished_at,status').order('started_at', { ascending: false, nullsFirst: false }).limit(40),
    supabase
      .from('agent_outputs')
      .select('id,run_id,agent,created_at,stage:data->>stage,prospectName:data->>prospectName,companyName:data->>companyName')
      .in('agent', DOC_AGENTS)
      .order('created_at', { ascending: false })
      .limit(40),
    supabase.from('guide_files').select('id,file_name,created_at,uploaded_by').order('created_at', { ascending: false }).limit(15),
    supabase
      .from('hubspot_contacts')
      .select('email,first_name,last_name,company,first_seen')
      .not('first_seen', 'is', null)
      .order('first_seen', { ascending: false })
      .limit(15),
    supabase.from('hubspot_contacts').select('synced_at').order('synced_at', { ascending: false, nullsFirst: false }).limit(1),
    supabase.from('lp_signups').select('id,name,email,page_id,created_at').order('created_at', { ascending: false }).limit(8),
    supabase.from('ap_prefs').select('prefs').eq('user_id', userId).maybeSingle(),
  ])

  // new clients and transcripts are checked against the leads, so they wait for a good read of them
  const now = Date.now()
  const whole = pipeline && !pipeline.error ? pipeline : null
  const inbox: InboxData = whole ? await loadInbox(whole.leads, now, whole.stages).catch(() => ({ items: [], leads: [] })) : { items: [], leads: [] }

  // the sign-ups' pages, by name
  const suRows = rowsOf(su)
  const ids = [...new Set(suRows.map((r) => str(r.page_id)).filter(Boolean))]
  const titles: Record<string, string> = {}
  if (ids.length) {
    const pg = await supabase.from('landing_pages').select('id,title').in('id', ids)
    for (const p of rowsOf(pg)) titles[str(p.id)] = str(p.title)
  }

  const setting: Record<string, unknown> = {}
  for (const r of rowsOf(set)) setting[str(r.key)] = r.value

  // the newest post-call actions of each call (apCxLoad)
  const seen = new Set<string>()
  const callOuts: CallOut[] = []
  for (const r of rowsOf(co)) {
    const o = normOutput(r)
    if (!o.call_id || seen.has(o.call_id)) continue
    seen.add(o.call_id)
    callOuts.push({
      callId: o.call_id,
      title: o.call_title,
      status: o.status,
      error: o.error,
      tasks: o.tasks.map((t) => ({ id: t.id, text: t.text, owner: t.owner, due: t.due, done: t.done })),
      createdAt: o.created_at,
      updatedAt: str(r.updated_at),
    })
  }

  const missing: string[] = []
  if (set.error) missing.push('tasks and pipeline changes')
  if (outs.error) missing.push('client documents')
  if (kb.error) missing.push('files')
  if (hs.error) missing.push('HubSpot contacts')
  if (su.error) missing.push('sign-ups')
  if (co.error) missing.push('post-call to-dos')
  if (runs.error) missing.push('agent runs')

  const leads = whole?.leads ?? []
  return {
    approvals,
    inbox: { items: inbox.items, leads: inbox.leads },
    names: pipeline?.names ?? {},
    stages: pipeline?.stages ?? [...STAGES],
    recs: pipeline?.recs ?? [],
    leads,
    tasks: teamTasksOf(setting.team_tasks),
    moves: movesOf(setting.catalyst_moves),
    outs: callOuts,
    runs: rowsOf(runs).map(
      (r): HomeRun => ({ id: str(r.run_id || r.id), agent: str(r.agent), status: str(r.status), at: str(r.finished_at || r.started_at || r.run_date) }),
    ),
    catRuns: leads.filter((l) => l.run).map((l): CatRun => ({ leadId: l.id, name: l.name, stage: l.run!.s, at: l.run!.t0 })),
    recapRuns: liveRuns(
      recapRunsFrom(setting.deliverable_runs),
      rowsOf(outs)
        .filter((r) => str(r.agent) === 'deliverable')
        .map((r) => ({ run_id: str(r.run_id), created_at: str(r.created_at) })),
      now,
    ).map((r): RecapRunLine => ({ email: r.email, name: r.name, at: r.t0 })),
    docs: rowsOf(outs).map((r): CatDoc => ({ id: str(r.id), email: str(r.run_id), agent: str(r.agent), stage: str(r.stage), name: str(r.prospectName), company: str(r.companyName), at: str(r.created_at) })),
    calls: (inbox.calls ?? []).map((c): FeedCall => ({ id: c.id, title: c.title, at: c.start, minutes: c.minutes })),
    contacts: rowsOf(hs).map(
      (c): NewContact => ({ email: str(c.email), name: [str(c.first_name), str(c.last_name)].filter(Boolean).join(' '), company: str(c.company), at: str(c.first_seen) }),
    ),
    signups: suRows.map((r): FeedSignup => ({ id: str(r.id), who: str(r.name).trim() || str(r.email), page: titles[str(r.page_id)] ?? '', at: str(r.created_at) })),
    kb: rowsOf(kb).map((f): KbFile => ({ id: str(f.id), name: str(f.file_name), by: str(f.uploaded_by), at: str(f.created_at) })),
    hsLast: hsLast.error ? null : str(rowsOf(hsLast)[0]?.synced_at) || null,
    prefs: obj(obj(obj(prefs.data?.prefs).rd).v154),
    missing,
    now,
  }
}
