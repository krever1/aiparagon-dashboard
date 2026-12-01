import 'server-only'
import { createClient } from '@/lib/supabase/server'
import { type Lead, type OutRow, buildLeads } from '@/lib/catalyst/leads'
import { leadId, readCatalyst } from '@/lib/catalyst/load'
import { stageOfKey } from '@/lib/catalyst/stages'
import { type DlRow, type IdLead, type RecapRow, type RecapRun, catalystRows, liveRuns, newestFirst, recapRows, recapRunsFrom } from './deliverables'

// Deliverables' reads, as the signed-in teammate (v115DlLoad with v132, v148 and v157): the leads and their Catalyst
// documents, the client proposals, the meeting recaps (agent deliverable, without their text) and the recaps being
// written for the team (ai_settings `deliverable_runs`). Read fresh on every visit.

export type DeliverablesData = {
  rows: DlRow[]
  /** recaps being written: not landed yet, started in the last 10 minutes */
  runs: RecapRun[]
  /** a read that failed, in words */
  error: string | null
  now: number
}

/** The setting that keeps the recaps being written, for the whole team. */
export const RUNS_KEY = 'deliverable_runs'

const RECAP_COLS = 'id,run_id,title,created_at,data'

export const withIds = (leads: Lead[]): IdLead[] => leads.map((l) => ({ ...l, id: leadId(l) }))

/** The leads with their address words, and every document row the list reads (the client proposals too). */
export async function readLeads(): Promise<{ leads: IdLead[]; outs: OutRow[]; read: Awaited<ReturnType<typeof readCatalyst>>; error: string | null }> {
  const supabase = await createClient()
  const [read, cp] = await Promise.all([
    readCatalyst(),
    supabase.from('agent_outputs').select('id,run_id,agent,title,created_at,data').eq('agent', 'client_proposal').order('created_at', { ascending: false }).limit(300),
  ])
  const { leads, outs } = buildLeads(read.rows, [...read.outs, ...((cp.data ?? []) as OutRow[])])
  return { leads: withIds(leads), outs, read, error: read.error || (cp.error ? 'Couldn’t load the client proposals. ' + cp.error.message : null) }
}

export async function loadDeliverables(): Promise<DeliverablesData> {
  const supabase = await createClient()
  const now = Date.now()
  const [base, recaps, runs] = await Promise.all([
    readLeads(),
    supabase.from('agent_outputs').select(RECAP_COLS).eq('agent', 'deliverable').order('created_at', { ascending: false }).limit(300),
    supabase.from('ai_settings').select('value').eq('key', RUNS_KEY).maybeSingle(),
  ])
  const list = (recaps.data ?? []) as RecapRow[]
  const rows = newestFirst([
    ...catalystRows(base.leads, base.outs, base.read.stages, base.read.names),
    ...recapRows(list, base.leads),
  ])
  const error = base.error || (recaps.error ? 'Couldn’t load the meeting recaps. ' + recaps.error.message : null)
  return { rows, runs: liveRuns(recapRunsFrom(runs.data?.value), list, now), error, now }
}

/** The first stage's name, as the team calls it (an inquiry that is not a lead is added there). */
export const researchName = (names: Parameters<typeof stageOfKey>[1]) => stageOfKey('research', names).name
