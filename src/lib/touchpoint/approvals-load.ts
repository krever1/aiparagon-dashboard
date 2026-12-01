import 'server-only'
import { loadPipeline } from '@/lib/catalyst/load'
import { type PipelineData, hasDoc, inApprovals, viewStage } from '@/lib/catalyst/view'
import { LEGACY_DASHBOARD_URL } from '@/lib/config'
import { legacyUrl, pageBySlug } from '@/lib/nav'
import { createClient } from '@/lib/supabase/server'
import {
  type AdsBrief, type Campaign, type CommentRow, type ContentDraft, type ContentRequest, type DelivRow, type IntelBrief, type Item, type ReplyRow, adImages,
  type ReviewMark, approvalItems, draftTitle, hookText, leadWaits, reviewKey, snapItems,
} from './approvals'
import type { FeedBrief, FeedCampaign, FeedDraft } from './home'
import { type Seen, seenOf } from './seen'

// Approvals' data, read as the signed-in teammate (apCfLoad, v97LtLoad, e9SnapLoad and apLoad, the parts Approvals
// uses): the newest organic and ads briefs with their decisions and snapshots, failed content requests, content drafts
// not marked ready, the ad images of the three newest campaigns with their decisions, the replies waiting, the leads
// on the board waiting on their stage's document or a read of it (with the marks that say it was read), the open
// comments, and since v166 the deliverables: meeting recaps not marked ready and client proposals not marked reviewed.
// Read fresh on every visit.

export type ApprovalsData = {
  items: Item[]
  /** who on the team has opened what (v155: ai_settings review_seen), for the statuses */
  seen: Seen
  /** what Today's latest updates take from the same reads (v154Feed): the two newest briefs of each kind with their
   * newest decision, the five newest drafts and the three newest campaigns */
  feed: { intel: FeedBrief[]; ads: FeedBrief[]; drafts: FeedDraft[]; campaigns: FeedCampaign[] }
  /** a read that failed, said on the page (the current dashboard showed nothing waiting instead) */
  error: string | null
  /** when the server read it: New (its first day) is worked out from it until the page is in the browser */
  now: number
}

const str = (v: unknown) => (v === null || v === undefined ? '' : String(v))

/** A JSON column as an object: some are kept as text (a campaign's data is a JSON string inside jsonb). */
function json(v: unknown): Record<string, unknown> {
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
const arr = (v: unknown): unknown[] => {
  if (Array.isArray(v)) return v
  if (typeof v === 'string') {
    try {
      const p = JSON.parse(v)
      return Array.isArray(p) ? p : []
    } catch {
      return []
    }
  }
  return []
}
type Row = Record<string, unknown>
const rowsOf = (r: { data: unknown }) => (r.data ?? []) as Row[]

/** `pipeline`: the board's leads when the caller reads them already (Today), so they are read once. */
export async function loadApprovals(opts: { pipeline?: Promise<PipelineData | null> } = {}): Promise<ApprovalsData> {
  const supabase = await createClient()
  const pipelineP = opts.pipeline ?? loadPipeline().catch(() => null)
  const [ib, ab, dr, rq, df, lt, cm, pipeline, sn0, rc, pp, pm] = await Promise.all([
    supabase
      .from('agent_outputs')
      .select('run_id,created_at,content_md,data')
      .eq('agent', 'intel_tracker')
      .eq('output_type', 'intel_brief')
      .order('created_at', { ascending: false })
      .limit(2),
    supabase.from('creative_briefs').select('run_id,created_at,winning_hooks,core_pain_points').order('created_at', { ascending: false }).limit(2),
    supabase
      .from('engagement_drafts')
      .select('id,competitor_name,platform,action,draft,source_url,created_at')
      .eq('status', 'pending')
      .order('created_at', { ascending: false })
      .limit(500),
    supabase.from('content_requests').select('id,title,status,error,created_at,source_type').order('created_at', { ascending: false }).limit(60),
    supabase
      .from('agent_outputs')
      .select('id,title,created_at,data')
      .eq('agent', 'content_generation')
      .eq('output_type', 'content_draft')
      .order('created_at', { ascending: false })
      .limit(60),
    supabase.from('agent_outputs').select('run_id,created_at,data').eq('agent', 'low_ticket_content').order('created_at', { ascending: false }).limit(40),
    // the newest 40 open comments (the current dashboard read the newest 40 and kept the open ones)
    supabase.from('dashboard_comments').select('id,target_key,author,body,created_at').not('resolved', 'is', true).order('created_at', { ascending: false }).limit(40),
    pipelineP,
    supabase.from('ai_settings').select('value').eq('key', 'review_seen').maybeSingle(),
    // v166: the deliverables (v166DlvLoad): the newest 40 recaps, the newest 60 client proposals and the marks on them
    supabase.from('agent_outputs').select('id,run_id,title,created_at,content_md,data').eq('agent', 'deliverable').order('created_at', { ascending: false }).limit(40),
    supabase.from('agent_outputs').select('id,run_id,title,created_at,data').eq('agent', 'client_proposal').order('created_at', { ascending: false }).limit(60),
    supabase
      .from('agent_feedback')
      .select('target_id,action,created_at')
      .eq('agent', 'client_proposal')
      .eq('target_type', 'e1_document')
      .in('action', ['reviewed', 'reopened'])
      .order('created_at', { ascending: false })
      .limit(300),
  ])
  const errors = [ib.error, ab.error, dr.error, rq.error, df.error, lt.error, cm.error, rc.error, pp.error, pm.error].filter(Boolean).map((e) => e!.message)
  if (!pipeline) errors.push('the leads could not be read')
  else if (pipeline.error) errors.push(pipeline.error)

  const i0 = rowsOf(ib)[0]
  const a0 = rowsOf(ab)[0]
  const intel: IntelBrief | null = i0
    ? { run_id: str(i0.run_id), created_at: str(i0.created_at), content_md: str(i0.content_md), n_items: Number(json(i0.data).n_items) || 0 }
    : null
  const ads: AdsBrief | null = a0
    ? { run_id: str(a0.run_id), created_at: str(a0.created_at), winning_hooks: a0.winning_hooks, core_pain_points: a0.core_pain_points }
    : null
  const requests: ContentRequest[] = rowsOf(rq).map((r) => ({
    id: str(r.id),
    title: str(r.title),
    status: str(r.status),
    error: str(r.error),
    created_at: str(r.created_at),
    source_type: str(r.source_type),
  }))
  const drafts: ContentDraft[] = rowsOf(df).map((o) => ({ id: str(o.id), title: str(o.title), created_at: str(o.created_at), data: json(o.data) }))
  // the newest row of each campaign, then the three newest campaigns (as nwApprovalAll takes them)
  const campaigns: Campaign[] = []
  for (const o of rowsOf(lt)) {
    const run = str(o.run_id)
    if (!run || campaigns.some((c) => c.run_id === run)) continue
    campaigns.push({ run_id: run, created_at: str(o.created_at), data: json(o.data) })
  }
  const shown = campaigns.slice(0, 3)
  const files = shown.flatMap((c) => adImages(c).map((i) => i.file))

  // what the first reads point to, read together: the briefs' decisions and snapshots, the drafts marked ready, the
  // campaigns' hooks and their images' decisions
  const runs = [intel?.run_id, ads?.run_id].filter((r): r is string => !!r)
  // the decisions of the two newest briefs of each kind too, for Today's updates
  const feedRuns = [...new Set([...rowsOf(ib), ...rowsOf(ab)].map((r) => str(r.run_id)).filter(Boolean))]
  const none = Promise.resolve({ data: [] as Row[], error: null })
  // the review keys of the leads whose stage document is written (only those can be marked reviewed)
  const reviewIds = [
    ...new Set(
      (pipeline && !pipeline.error ? pipeline.leads : [])
        .filter((l) => inApprovals(l) && hasDoc(l, viewStage(l)))
        .flatMap((l) => (l.emails.length ? l.emails : [l.email]).map((e) => reviewKey(e, viewStage(l)))),
    ),
  ]
  const [fb, sn, rd, pk, ad, rv] = await Promise.all([
    feedRuns.length
      ? supabase.from('agent_feedback').select('target_id,action,created_at').eq('target_type', 'brief_approval').in('target_id', feedRuns).order('created_at', { ascending: false }).limit(200)
      : none,
    runs.length
      ? supabase.from('agent_outputs').select('run_id,snapshot').not('snapshot', 'is', null).in('run_id', runs).order('created_at', { ascending: false }).limit(20)
      : none,
    drafts.length
      ? supabase.from('agent_feedback').select('target_id').eq('target_type', 'draft_review').eq('action', 'ready').in('target_id', drafts.map((d) => d.id)).limit(200)
      : none,
    shown.length
      ? supabase.from('funnel_packages').select('run_id,ad_variations').in('run_id', shown.map((c) => c.run_id)).order('created_at', { ascending: false }).limit(20)
      : none,
    files.length
      ? supabase.from('agent_feedback').select('target_id,action,created_at').eq('target_type', 'ad_image_variant').in('target_id', files).order('created_at', { ascending: false }).limit(300)
      : none,
    reviewIds.length
      ? supabase
          .from('agent_feedback')
          .select('target_id,action,created_at')
          .eq('target_type', 'e1_document')
          .in('action', ['reviewed', 'reopened'])
          .in('target_id', reviewIds)
          .order('created_at', { ascending: false })
          .limit(1000)
      : none,
  ])
  for (const r of [fb, rd, pk, ad, rv]) if (r.error) errors.push(r.error.message)

  const decisions: Record<string, { action: string }[]> = {}
  for (const r of rowsOf(fb)) (decisions[str(r.target_id)] ??= []).push({ action: str(r.action) })
  // the newest snapshot that reads, as e9SnapLoad keeps it (one that does not parse gives way to an older one)
  const snaps: Record<string, unknown> = {}
  for (const r of rowsOf(sn)) if (!(str(r.run_id) in snaps) && snapItems(r.snapshot)) snaps[str(r.run_id)] = r.snapshot
  // a campaign's hooks from its newest package (v97LtLoad), each image's newest decision
  const hooks: Record<string, string[]> = {}
  for (const p of rowsOf(pk)) {
    const run = str(p.run_id)
    if (!(run in hooks)) hooks[run] = arr(json(p.ad_variations).hook_variations).map(hookText).filter(Boolean)
  }
  const adDecisions: Record<string, string> = {}
  for (const r of rowsOf(ad)) if (!(str(r.target_id) in adDecisions)) adDecisions[str(r.target_id)] = str(r.action)

  // the board's leads: the ones waiting on their stage's document or a read of it (only from a whole read: without the
  // documents every lead would look as if it had none, and without the marks every document as if nobody had read it),
  // and every lead's page by its emails (a comment on a lead's document opens there)
  const leadIds: Record<string, string> = {}
  const leadNames: Record<string, string> = {}
  const leadCompanies: Record<string, string> = {}
  for (const l of pipeline?.leads ?? []) {
    for (const e of l.emails) {
      leadIds[e.trim().toLowerCase()] ??= l.id
      leadNames[e.trim().toLowerCase()] ??= l.name
      if (l.company) leadCompanies[e.trim().toLowerCase()] ??= l.company
    }
  }
  // the deliverables, newest first: a recap's status and marks, a proposal's title (data.doc.title)
  const deliverables: DelivRow[] = [
    ...rowsOf(rc).map((o): DelivRow => {
      const d = json(o.data)
      return {
        id: str(o.id), agent: 'deliverable', email: str(o.run_id), title: str(o.title), md: str(o.content_md), status: str(d.status), docTitle: '',
        name: str(d.prospectName), company: str(d.companyName), at: str(o.created_at),
      }
    }),
    ...rowsOf(pp).map((o): DelivRow => {
      const d = json(o.data)
      return {
        id: str(o.id), agent: 'client_proposal', email: str(o.run_id), title: str(o.title), md: '', status: '', docTitle: str(json(d.doc).title),
        name: str(d.prospectName), company: str(d.companyName), at: str(o.created_at),
      }
    }),
  ].sort((a, b) => b.at.localeCompare(a.at))
  const proposalMarks: ReviewMark[] = rowsOf(pm).map((r) => ({ target: str(r.target_id), action: str(r.action), at: str(r.created_at) }))
  const marks: ReviewMark[] = rowsOf(rv).map((r) => ({ target: str(r.target_id), action: str(r.action), at: str(r.created_at) }))
  const waits = pipeline && !pipeline.error && !rv.error ? leadWaits(pipeline.leads, marks, pipeline.stages) : []
  const comments: CommentRow[] = rowsOf(cm).map((c) => ({
    id: str(c.id),
    target: str(c.target_key),
    author: str(c.author),
    body: str(c.body),
    createdAt: str(c.created_at),
  }))

  const replies: ReplyRow[] = rowsOf(dr).map((d) => ({
    id: str(d.id),
    competitor: str(d.competitor_name),
    platform: str(d.platform),
    action: str(d.action),
    draft: str(d.draft),
    sourceUrl: str(d.source_url),
    createdAt: str(d.created_at),
  }))

  const now = Date.now()
  // Today's updates: a brief's state is its newest decision (undone or edited is no decision)
  const briefState = (run: string): FeedBrief['state'] => {
    const a = decisions[run]?.[0]?.action
    return a === 'approved' ? 'approved' : a === 'changes' ? 'changes' : ''
  }
  const feedBrief = (r: Row): FeedBrief => ({ run: str(r.run_id), at: str(r.created_at), state: briefState(str(r.run_id)) })
  const readySet = new Set(rowsOf(rd).map((r) => str(r.target_id)))
  const fromBriefs = new Set(requests.filter((r) => r.source_type === 'brief').map((r) => r.id))
  const feed: ApprovalsData['feed'] = {
    intel: rowsOf(ib).filter((r) => r.run_id).map(feedBrief),
    ads: rowsOf(ab).filter((r) => r.run_id).map(feedBrief),
    drafts: drafts.slice(0, 5).map((o) => {
      // one made from the briefs is Marketing Generation's, still in the current dashboard
      const briefMade = str(o.data.source_type) === 'brief' || fromBriefs.has(str(o.data.request_id))
      return {
        id: o.id,
        title: draftTitle(o),
        at: o.created_at,
        ready: readySet.has(o.id),
        href: briefMade ? legacyUrl(LEGACY_DASHBOARD_URL, pageBySlug('marketing-generation')) : '/content-transformation?tab=drafts&draft=' + encodeURIComponent(o.id),
        out: briefMade,
      }
    }),
    campaigns: shown.map((c) => ({ run: c.run_id, offer: str(c.data.offer_name), at: c.created_at })),
  }

  return {
    feed,
    items: approvalItems({
      intel,
      ads,
      decisions,
      snaps,
      replies,
      requests,
      drafts,
      ready: rowsOf(rd).map((r) => str(r.target_id)),
      campaigns,
      hooks,
      adDecisions,
      leads: waits,
      stages: pipeline?.stages,
      comments,
      leadIds,
      leadNames,
      leadCompanies,
      // a proposal is listed only from a whole read of its marks (else every proposal would look unread)
      deliverables: pm.error ? deliverables.filter((d) => d.agent === 'deliverable') : deliverables,
      proposalMarks,
      legacy: LEGACY_DASHBOARD_URL,
      now,
    }),
    seen: sn0.error ? {} : seenOf(sn0.data?.value),
    now,
    error: errors.length ? errors[0] : null,
  }
}
