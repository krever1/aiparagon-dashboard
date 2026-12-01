// Approvals' rules (nwApprovalAll, nwApprovalsHtml and nwRowHtml as v117 and v127 left them): one list of everything
// waiting for a person, the filter tabs and their counts, and what a tab shows. Pure: the page and the tests both use it.

import { CUSTOM_STAGE, FOLLOW_UP, STAGES, type Stage, isBoardKey, isStageKey } from '@/lib/catalyst/stages'
import { type LeadView, hasDoc, inApprovals, leadHref, viewStage } from '@/lib/catalyst/view'
import { PORTED, legacyUrl, pageBySlug } from '@/lib/nav'
import { fbPlace, goHref, whoOf } from './feedback'

export type Kind = 'deliverable' | 'brief' | 'ad' | 'draft' | 'reply' | 'lead' | 'comment' | 'failed'

/** The tabs after All, in the current dashboard's order: the kind, its label, and its word in the address (?tab=).
 * v166 puts Deliverables first after All. */
export const KINDS: readonly (readonly [Kind, string, string])[] = [
  ['deliverable', 'Deliverables', 'deliverables'],
  ['brief', 'Briefs', 'briefs'],
  ['ad', 'Ads', 'ads'],
  ['draft', 'Drafts', 'drafts'],
  ['reply', 'Replies', 'replies'],
  ['lead', 'Leads', 'leads'],
  ['comment', 'Comments', 'comments'],
  ['failed', 'Failed', 'failed'],
]

export type Icon = 'file' | 'megaphone' | 'pen' | 'message' | 'users' | 'alert'
/** A tag under a row: words, or a day drawn in the viewer's time zone ("5 Nov", "Campaign of 5 Nov"). */
export type Tag = { text: string; tone?: 'bad' | 'warn' | 'good' } | { day: string; before?: string }
/** Where Review goes: the reply window here, or a page (`out`: still in the current dashboard). */
export type Review = { kind: 'reply' } | { kind: 'link'; href: string; label?: string; out?: boolean }

export type ReplyRow = {
  id: string
  competitor: string
  platform: string
  action: string
  draft: string
  sourceUrl: string
  createdAt: string
}

export type Item = {
  key: string
  kind: Kind
  icon: Icon
  img?: string
  title: string
  /** a day after the title ("Organic brief · 5 Nov"), drawn in the viewer's time zone */
  titleDay?: string
  text: string
  tags: Tag[]
  /** it can be approved (or resolved) from the list */
  approve: boolean
  approveLabel?: string
  review: Review
  when: string
  /** a reply more than a week old: left out of the counts and of All */
  stale?: boolean
  reply?: ReplyRow
  /** the key the current dashboard marks it opened under (v155's review_seen), when it is not `key`: a lead's email as
   * the lead keeps it */
  seen?: string
}

const str = (v: unknown) => (v === null || v === undefined ? '' : String(v))

/** "1 reply", "3 replies", "2 failed requests" (nwKindLabel). */
export function kindLabel(k: Kind, n: number): string {
  const one: Record<Kind, string> = {
    deliverable: 'deliverable', brief: 'brief', ad: 'ad', draft: 'draft', reply: 'reply', lead: 'lead', comment: 'comment', failed: 'failed request',
  }
  const many: Partial<Record<Kind, string>> = { reply: 'replies', failed: 'failed requests' }
  return n + ' ' + (n === 1 ? one[k] : (many[k] ?? one[k] + 's'))
}

/** Cut to n characters at a word, with an ellipsis (nwClip). */
export function clip(t: string, n: number): string {
  const s = str(t).replace(/\s+/g, ' ').trim()
  return s.length > n ? s.slice(0, n - 1).replace(/\s+\S*$/, '') + '…' : s
}

/** A snapshot line as the current dashboard tidies it: dashes become commas, spaces fold (e9Clean). */
export const tidy = (s: unknown) =>
  str(s)
    .replace(/\s*[‒-―]\s*/g, ', ')
    .replace(/\s+/g, ' ')
    .trim()

/** The first n words, with an ellipsis when there were more (e9Words). */
export function words(s: unknown, n: number): string {
  const w = str(s).split(/\s+/).filter(Boolean)
  return w.length > n ? w.slice(0, n).join(' ') + '…' : w.join(' ')
}

/** Markdown's emphasis and links taken out of a TL;DR line (apCfClean). */
const mdClean = (s: unknown) =>
  str(s)
    .replace(/\\([_*#])/g, '$1')
    .replace(/\*\*/g, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .trim()

/** The TL;DR bullets of an intel brief's markdown: [{title, text}] (apCfTldr). */
export function tldr(md: string): { title: string; text: string }[] {
  const s = str(md)
  const i = s.search(/TL;DR/i)
  if (i < 0) return []
  const out: { title: string; text: string }[] = []
  for (const line of s.slice(i).split('\n').slice(1)) {
    if (/^\s*(##|---)/.test(line) && out.length) break
    const m = /^\s*[-*]\s+(.*)$/.exec(line)
    if (!m) continue
    const b = /^\*\*([^*]+?):?\*\*:?\s*(.*)$/.exec(m[1])
    out.push(b ? { title: mdClean(b[1]).replace(/:$/, ''), text: mdClean(b[2]) } : { title: '', text: mdClean(m[1]) })
  }
  return out
}

export type SnapItem = { text: string; why: string; tag: string }

/** A brief's snapshot ("five things, one minute"): JSON, maybe stored as a string twice over (e9Parse, e9Snap). */
export function snapItems(v: unknown): SnapItem[] | null {
  let x = v
  for (let i = 0; i < 2 && typeof x === 'string'; i++) {
    try {
      x = JSON.parse(x)
    } catch {
      return null
    }
  }
  const items = x && typeof x === 'object' ? (x as { items?: unknown }).items : null
  if (!Array.isArray(items) || !items.length) return null
  return items.map((it) => {
    const o = (it ?? {}) as Record<string, unknown>
    return { text: str(o.text), why: str(o.why), tag: str(o.tag) }
  })
}

/** The organic brief's fallback when it has no snapshot: its TL;DR (e9OrgFallback). */
export const orgFallback = (md: string): SnapItem[] =>
  tldr(md)
    .slice(0, 5)
    .map((x) => ({ text: words(x.title || x.text, 8), why: words(x.text, 16), tag: 'Theme' }))

const list = (v: unknown): unknown[] => {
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

/** The ads brief's fallback: its winning hooks, then one pain point (e9AdFallback). */
export const adFallback = (b: { winning_hooks?: unknown; core_pain_points?: unknown }): SnapItem[] =>
  list(b.winning_hooks)
    .slice(0, 4)
    .map((h) => ({ text: words(h, 8), why: '', tag: 'Hook' }))
    .concat(
      list(b.core_pain_points)
        .slice(0, 1)
        .map((p) => ({ text: words(p, 8), why: '', tag: 'Pain' })),
    )

/** "text. why" (nwItemLine). */
export const itemLine = (it: SnapItem | undefined) => (it ? tidy(it.text) + (it.why ? '. ' + tidy(it.why) : '') : '')

/** A brief waits for a decision when it has none, or its newest one was undone ("reopened") or an edit ("edited"). */
export function undecided(decisions: { action: string }[]): boolean {
  const d = decisions[0]
  return !d || d.action === 'reopened' || d.action === 'edited'
}

/** Whole days since a time (nwDaysAgo), or null. */
export function daysAgo(iso: string, now: number): number | null {
  const t = Date.parse(iso)
  return Number.isNaN(t) ? null : Math.floor((now - t) / 864e5)
}

export type IntelBrief = { run_id: string; created_at: string; content_md: string; n_items: number }
export type AdsBrief = { run_id: string; created_at: string; winning_hooks: unknown; core_pain_points: unknown }
/** A content request (content_requests): one with status error waits as a failed request. source_type brief: made on Marketing Generation. */
export type ContentRequest = { id: string; title: string; status: string; error: string; created_at: string; source_type?: string }
/** A content draft (agent_outputs, content_generation content_draft), its data read from JSON. */
export type ContentDraft = { id: string; title: string; created_at: string; data: Record<string, unknown> }
/** A book a call or low-ticket campaign (agent_outputs, low_ticket_content): the newest row of a run, data read. */
export type Campaign = { run_id: string; created_at: string; data: Record<string, unknown> }
/** A lead waiting on a person (see leadWaits): its own stage's document to write (`ready` false), or to read (`ready`). */
export type LeadWait = {
  id: string
  email: string
  name: string
  company: string
  stage: string
  /** its stage's document is written and nobody has marked it reviewed since */
  ready: boolean
  /** when that document was written (ready), else when the lead last changed */
  when: string
}
/** A document marked reviewed, or that undone: agent_feedback e1_document with action reviewed or reopened. */
export type ReviewMark = { target: string; action: string; at: string }
/** An open comment (dashboard_comments): what it is about (target_key), who wrote it and what it says. */
export type CommentRow = { id: string; target: string; author: string; body: string; createdAt: string }

/** A deliverable that may wait on a person (v166): a meeting recap (agent deliverable) or a client proposal
 * (agent client_proposal), newest first. `email` is its run_id (the lead's email); `name` and `company` what it was
 * written with, for a client the board does not know. */
export type DelivRow = {
  id: string
  agent: 'deliverable' | 'client_proposal'
  email: string
  title: string
  /** a recap's markdown (its TO CONFIRM and FILL IN marks are counted) */
  md: string
  /** a recap's data.status (ready once marked ready for the client) */
  status: string
  /** a proposal's data.doc.title */
  docTitle: string
  name: string
  company: string
  at: string
}

/** A stage document's review key (v143LdKey): `<email>:<agent>`, with `:<stage>` for the meeting prep (one agent writes
 * the onboarding plan and the client review brief). The email in lower case. */
export function reviewKey(email: string, stage: string): string {
  const agent = reviewAgent(stage)
  return str(email).trim().toLowerCase() + ':' + agent + (agent === 'meeting_prep' ? ':' + stage : '')
}

/** The agent whose document a stage is: a built-in stage's own, Meeting Prep for a stage of the team's own (v145). */
export function reviewAgent(stage: string): string {
  if (isStageKey(stage)) return STAGES.find((s) => s.key === stage)!.agent
  return CUSTOM_STAGE.test(stage) ? 'meeting_prep' : ''
}

/** A lead's stage document counts as reviewed (v143Reviewed) when the newest mark on any of its emails says reviewed and
 * was made at or after the document was written (a new version needs a new read). */
export function isReviewed(emails: string[], stage: string, docAt: number, marks: ReviewMark[]): boolean {
  const keys = new Set(emails.map((e) => reviewKey(e, stage)))
  let last: { t: number; a: string } | null = null
  for (const m of marks) {
    if (!keys.has(str(m.target).toLowerCase()) || (m.action !== 'reviewed' && m.action !== 'reopened')) continue
    const t = Date.parse(m.at) || 0
    if (!last || t > last.t) last = { t, a: m.action }
  }
  return !!last && last.a === 'reviewed' && last.t >= docAt
}

/** The leads on the board that wait on a person, newest first (v143LdItems): not a weak fit, nothing being written for
 * them, and their own stage's document either not written yet or written and not reviewed since. A document only
 * linked on the lead (no row of its own) waits on neither. */
export function leadWaits(leads: LeadView[], marks: ReviewMark[] = [], stages?: readonly Pick<Stage, 'key' | 'norun'>[]): LeadWait[] {
  const out: LeadWait[] = []
  for (const l of leads) {
    if (!inApprovals(l)) continue
    const stage = viewStage(l)
    // a stage of the team's own that runs nothing has no document to wait on (v145)
    if (stages && stages.find((s) => s.key === stage)?.norun) continue
    const base = { id: l.id, email: l.email, name: l.name, company: l.company, stage }
    if (!hasDoc(l, stage)) {
      out.push({ ...base, ready: false, when: l.updatedAt ?? '' })
      continue
    }
    const at = l.docs[stage] ?? 0
    if (!at || isReviewed(l.emails.length ? l.emails : [l.email], stage, at, marks)) continue
    out.push({ ...base, ready: true, when: new Date(at).toISOString() })
  }
  return out.sort((a, b) => b.when.localeCompare(a.when))
}

/** The lead page's tab for a document's agent (the comment keys say e1:<email>:<agent>). */
function tabOfAgent(agent: string): string | undefined {
  if (agent === FOLLOW_UP.agent) return 'followup'
  if (agent === 'client_proposal') return 'proposal'
  return STAGES.find((s) => s.agent === agent && s.agent !== 'meeting_prep')?.key
}

/** Where a comment's Open goes: what it is about. A lead's document opens on the lead's page here (e1:<email>:<agent>),
 * a brief on the briefs (brief:<run>), a campaign on Marketing Generation (funnel:<run>:<part>), in the current
 * dashboard; anything else on the Intel Tracker there, where the current dashboard always sent it. */
export function commentReview(target: string, leadIds: Record<string, string>, legacy: string): Review {
  const at = (slug: string): Review => ({ kind: 'link', href: legacyUrl(legacy, pageBySlug(slug)), label: 'Open', out: true })
  const p = str(target).split(':')
  if (p[0] === 'e1') {
    const id = leadIds[str(p[1]).trim().toLowerCase()]
    return { kind: 'link', href: id ? leadHref(id, tabOfAgent(p.slice(2).join(':'))) : '/lead-pipeline', label: 'Open' }
  }
  if (p[0] === 'brief') return { kind: 'link', href: briefHref(p.slice(1).join(':')), label: 'Open' }
  if (p[0] === 'funnel') return at('marketing-generation')
  return at('intel-tracker')
}

export type ApprovalInput = {
  intel: IntelBrief | null
  ads: AdsBrief | null
  /** brief_approval decisions by run id, newest first */
  decisions: Record<string, { action: string }[]>
  /** snapshots by run id */
  snaps: Record<string, unknown>
  /** pending replies, newest first */
  replies: ReplyRow[]
  /** content requests, newest first (the newest 60, as apCfLoad reads them) */
  requests?: ContentRequest[]
  /** content drafts, newest first, and the ones marked ready (a draft_review row with action ready) */
  drafts?: ContentDraft[]
  ready?: string[]
  /** campaigns, newest first, one per run; their ad hooks by run (funnel_packages); each image's newest decision */
  campaigns?: Campaign[]
  hooks?: Record<string, string[]>
  adDecisions?: Record<string, string>
  /** the leads waiting on their stage's document, or a read of it, newest first (leadWaits); the board's stages */
  leads?: LeadWait[]
  stages?: readonly Stage[]
  /** open comments, newest first, and each lead's page by its emails (lower case), for a comment on a lead's document */
  comments?: CommentRow[]
  leadIds?: Record<string, string>
  /** each lead's name by its emails (lower case), for where a feedback note was left */
  leadNames?: Record<string, string>
  /** each lead's company by its emails (lower case), for a deliverable's client */
  leadCompanies?: Record<string, string>
  /** recaps and client proposals, newest first, and the review marks on the proposals (v166) */
  deliverables?: DelivRow[]
  proposalMarks?: ReviewMark[]
  /** the current dashboard's address, where the briefs page still lives */
  legacy: string
  now: number
}

/** A hook as a campaign keeps it: a line, or {hook | text | line} (v97Hook). */
export function hookText(h: unknown): string {
  if (typeof h === 'string') return h
  const o = (h ?? {}) as Record<string, unknown>
  return str(o.hook || o.text || o.line)
}

/** A campaign's ad images that have a file (the ones that can be decided on). */
export function adImages(c: Campaign): { file: string; url: string; label: string }[] {
  return list(c.data.ad_images)
    .filter((i): i is Record<string, unknown> => !!i && typeof i === 'object' && !!(i as Record<string, unknown>).file)
    .map((i) => ({ file: str(i.file), url: str(i.url), label: str(i.label) }))
}

/** The labels Approvals gives a draft's format (AP_CF_FMT); any other format is Content. */
export const FORMATS: Record<string, string> = { ad: 'Paid ad', thought_leadership: 'Thought leadership', newsletter: 'Newsletter', email: 'Email' }

/** A draft's title (apCfDraftTitle): its own, the brief's when the agent left "Draft title", else Content draft. */
export function draftTitle(o: ContentDraft): string {
  let t = str(o.data.title || o.title)
  if (/^draft title$/i.test(t)) t = str(((o.data.brief ?? {}) as Record<string, unknown>).title)
  return t || 'Content draft'
}

/** How many things a recap marks TO CONFIRM (or FILL IN) (v148Todo). */
export const todoMarks = (md: string) => (str(md).match(/\[TO CONFIRM[^\]]*\]|\[FILL IN[^\]]*\]/gi) || []).length

/** The anonymizer's placeholder email: never a client. */
const PLACEHOLDER = 'contact@deltaadvisory.com'

/**
 * Deliverables waiting on a person (v166DlvItems), newest first: each recap not marked ready for the client (Mark ready,
 * unless something in it is still TO CONFIRM), and each client's newest proposal that nobody has marked reviewed since
 * it was written (Mark reviewed: agent_feedback client_proposal e1_document, target_id `<email>:client_proposal`).
 */
export function deliverableItems(x: Pick<ApprovalInput, 'deliverables' | 'proposalMarks' | 'leadIds' | 'leadNames' | 'leadCompanies'>): Item[] {
  const out: Item[] = []
  const seen = new Set<string>()
  for (const o of x.deliverables ?? []) {
    const e = str(o.email).trim().toLowerCase()
    if (!e || e === PLACEHOLDER) continue
    const who = x.leadNames?.[e] || o.name || e
    const co = x.leadCompanies?.[e] || o.company || ''
    const client = co || who
    if (o.agent === 'deliverable') {
      if (o.status === 'ready') continue
      const todo = todoMarks(o.md)
      out.push({
        key: 'dlv:recap:' + o.id,
        kind: 'deliverable',
        icon: 'file',
        title: o.title || 'Meeting recap · ' + client,
        text: todo
          ? (todo === 1 ? '1 thing' : todo + ' things') + ' marked TO CONFIRM. Open it to settle them before it goes to the client.'
          : 'A recap for the client, waiting for a check before it is sent.',
        tags: [{ text: 'Deliverable' }, { text: client }],
        approve: !todo,
        approveLabel: 'Mark ready',
        review: { kind: 'link', href: '/deliverables?recap=' + encodeURIComponent(o.id), label: 'Review' },
        when: o.at,
      })
      continue
    }
    // the newest proposal per client: rows come newest first
    if (seen.has(e)) continue
    seen.add(e)
    const target = e + ':client_proposal'
    let last: { t: number; a: string } | null = null
    for (const m of x.proposalMarks ?? []) {
      if (str(m.target).toLowerCase() !== target || (m.action !== 'reviewed' && m.action !== 'reopened')) continue
      const t = Date.parse(m.at) || 0
      if (!last || t > last.t) last = { t, a: m.action }
    }
    if (last && last.a === 'reviewed' && last.t >= (Date.parse(o.at) || 0)) continue
    const id = x.leadIds?.[e]
    out.push({
      key: 'dlv:prop:' + o.id + ':' + e,
      kind: 'deliverable',
      icon: 'file',
      title: (o.docTitle || 'Proposal and scope') + ' · ' + client,
      text: 'The client proposal, waiting for a read before it goes to the client.',
      tags: [{ text: 'Deliverable' }, { text: client }],
      approve: true,
      approveLabel: 'Mark reviewed',
      review: { kind: 'link', href: id ? leadHref(id, 'proposal') + '&read=proposal' : '/lead-pipeline', label: 'Review' },
      when: o.at,
    })
  }
  return out.sort((a, b) => str(b.when).localeCompare(str(a.when)))
}

/** Everything waiting for a person, in the current dashboard's order (deliverables first since v166, then failed
 * requests, the organic brief, the ads brief, ads, drafts, replies, leads, comments). */
export function approvalItems(x: ApprovalInput): Item[] {
  const out: Item[] = deliverableItems(x)
  const at = (slug: string, label?: string): Review => ({ kind: 'link', href: legacyUrl(x.legacy, pageBySlug(slug)), label, out: true })
  for (const r of x.requests ?? []) {
    if (r.status !== 'error') continue
    out.push({
      key: 'req:' + r.id,
      kind: 'failed',
      icon: 'alert',
      title: (r.title || 'A content request') + ' did not finish',
      text: r.error || 'Open it to see why and try again.',
      tags: [{ text: 'Failed', tone: 'bad' }, { text: r.source_type === 'brief' ? 'Marketing Generation' : 'Content Transformation' }, { day: r.created_at }],
      approve: false,
      // one made from your own material opens on Content Transformation's Drafts, with Try again; one made from the
      // briefs on Marketing Generation, still in the current dashboard
      review: r.source_type === 'brief' ? at('marketing-generation') : { kind: 'link', href: '/content-transformation?tab=drafts' },
      when: r.created_at,
    })
  }
  const ib = x.intel
  if (ib && ib.run_id && undecided(x.decisions[ib.run_id] ?? [])) {
    const items = (snapItems(x.snaps[ib.run_id]) ?? orgFallback(ib.content_md)).filter((s) => s.text).slice(0, 5)
    out.push({
      key: 'brief:intel_tracker:' + ib.run_id,
      kind: 'brief',
      icon: 'file',
      title: 'Organic brief',
      titleDay: ib.created_at,
      text: items[0] ? itemLine(items[0]) : 'What the people and topics you follow are talking about.',
      tags: [{ text: 'Brief' }, { text: 'From Intel Tracker' }, ...(ib.n_items ? [{ text: ib.n_items + (ib.n_items === 1 ? ' post' : ' posts') }] : [])],
      approve: true,
      review: { kind: 'link', href: briefHref(ib.run_id, 'organic') },
      when: ib.created_at,
    })
  }
  const ab = x.ads
  if (ab && ab.run_id && undecided(x.decisions[ab.run_id] ?? [])) {
    const days = daysAgo(ab.created_at, x.now)
    const it = (snapItems(x.snaps[ab.run_id]) ?? adFallback(ab))[0]
    out.push({
      key: 'brief:ad_strategist:' + ab.run_id,
      kind: 'brief',
      icon: 'file',
      title: 'Ads brief',
      titleDay: ab.created_at,
      text: it ? itemLine(it) : 'The competitor ads that keep running, and why.',
      tags: [{ text: 'Brief' }, { text: 'From Ad Strategist' }, ...(days !== null && days >= 14 ? [{ text: days + ' days old', tone: 'warn' as const }] : [])],
      approve: true,
      review: { kind: 'link', href: briefHref(ab.run_id, 'ads') },
      when: ab.created_at,
    })
  }
  // the ad images of the three newest campaigns that nobody has approved or turned down
  for (const c of (x.campaigns ?? []).slice(0, 3)) {
    const imgs = adImages(c)
    const dec = x.adDecisions ?? {}
    const ok = imgs.filter((i) => dec[i.file] === 'approved').length
    const hooks = x.hooks?.[c.run_id] ?? []
    imgs.forEach((im, i) => {
      if (dec[im.file] === 'approved' || dec[im.file] === 'rejected') return
      out.push({
        key: 'ad:' + c.run_id + ':' + im.file,
        kind: 'ad',
        icon: 'megaphone',
        img: safeUrl(im.url) || undefined,
        title: 'Ad ' + (i + 1) + ' · ' + (str(c.data.offer_name) || 'Campaign'),
        text: hooks[i] || im.label,
        tags: [{ text: 'Ad' }, { day: c.created_at, before: 'Campaign of ' }, { text: ok + ' of ' + imgs.length + ' approved' }],
        approve: true,
        review: at('marketing-generation'),
        when: c.created_at,
      })
    })
  }
  // content drafts nobody has marked ready: checked and approved on their own page (Content Transformation's Drafts
  // for one made from your own material, Marketing Generation for one made from the briefs)
  const ready = new Set(x.ready ?? [])
  const fromBriefs = new Set((x.requests ?? []).filter((r) => r.source_type === 'brief').map((r) => r.id))
  for (const o of x.drafts ?? []) {
    if (ready.has(o.id)) continue
    const briefMade = str(o.data.source_type) === 'brief' || fromBriefs.has(str(o.data.request_id))
    const h = list(o.data.hooks)[0] as Record<string, unknown> | undefined
    out.push({
      key: 'draft:' + o.id,
      kind: 'draft',
      icon: 'pen',
      title: draftTitle(o),
      text: clip(str(h?.text) || str(o.data.body), 200),
      tags: [{ text: 'Draft' }, { text: FORMATS[str(o.data.format)] || 'Content' }, { day: o.created_at }],
      approve: false,
      review: briefMade
        ? at('marketing-generation', 'Check and approve')
        : { kind: 'link', href: '/content-transformation?tab=drafts&draft=' + encodeURIComponent(o.id), label: 'Check and approve' },
      when: o.created_at,
    })
  }
  for (const r of x.replies) {
    const age = daysAgo(r.createdAt, x.now)
    out.push({
      key: 'reply:' + r.id,
      kind: 'reply',
      icon: 'message',
      title: (r.action === 'quote_post' ? 'Quote post on ' : 'Reply to ') + (r.competitor || 'a post'),
      text: r.draft,
      tags: [{ text: 'Reply' }, { text: platformLabel(r.platform) }, { day: r.createdAt }],
      approve: true,
      review: { kind: 'reply' },
      when: r.createdAt,
      stale: age !== null && age > 7,
      reply: r,
    })
  }
  // leads (v143): a stage document written and not read yet is marked reviewed from the list, or read on the lead's page
  // at its tab; one not written yet opens there, where it runs
  for (const l of x.leads ?? []) {
    const st = (x.stages ?? STAGES).find((s) => s.key === l.stage)
    if (!st || st.norun) continue
    const title = l.name + (l.company ? ' · ' + l.company : '')
    if (l.ready) {
      out.push({
        key: 'lead:' + l.email.toLowerCase() + ':' + st.key,
        ...(l.email !== l.email.toLowerCase() ? { seen: 'lead:' + l.email + ':' + st.key } : {}),
        kind: 'lead',
        icon: 'users',
        title,
        text: 'Ready for review: ' + st.doc,
        tags: [{ text: 'Ready for review', tone: 'good' }, { text: st.name }],
        approve: true,
        approveLabel: 'Mark reviewed',
        review: { kind: 'link', href: leadHref(l.id, st.key), label: 'Review' },
        when: l.when,
      })
    } else {
      out.push({
        key: 'lead:' + l.email.toLowerCase(),
        ...(l.email !== l.email.toLowerCase() ? { seen: 'lead:' + l.email } : {}),
        kind: 'lead',
        icon: 'users',
        title,
        text: 'Next: ' + st.doc,
        tags: [{ text: 'Lead' }, { text: st.name }],
        approve: false,
        review: { kind: 'link', href: leadHref(l.id, st.key), label: 'Open lead' },
        when: l.when,
      })
    }
  }
  // open comments: resolved from the list, or opened where they were left
  for (const c of x.comments ?? []) {
    // a feedback note (v144): "Feedback from <name>", where it was left, and Go to it opens the page at the note
    if (str(c.target).startsWith('fb:')) {
      const place = fbPlace(c.target, (e) => (x.leadIds?.[e] ? { id: x.leadIds[e], name: x.leadNames?.[e] ?? '' } : null), PORTED)
      out.push({
        key: 'cmt:' + c.id,
        kind: 'comment',
        icon: 'message',
        title: 'Feedback from ' + whoOf(c.author).replace(/^Someone$/, 'someone'),
        text: c.body,
        tags: [{ text: 'Feedback' }, { text: place.where }],
        approve: true,
        approveLabel: 'Resolve',
        review: { kind: 'link', href: goHref(place, c.id), label: 'Go to it', ...(place.out ? { out: true } : {}) },
        when: c.createdAt,
      })
      continue
    }
    out.push({
      key: 'cmt:' + c.id,
      kind: 'comment',
      icon: 'message',
      title: 'Comment from ' + ((str(c.author) || 'someone').split('@')[0] || 'someone'),
      text: c.body,
      tags: [{ text: 'Comment' }, { day: c.createdAt }],
      approve: true,
      approveLabel: 'Resolve',
      review: commentReview(c.target, x.leadIds ?? {}, x.legacy),
      when: c.createdAt,
    })
  }
  return out
}

export const platformLabel = (p: string) => (str(p).toLowerCase() === 'linkedin' ? 'LinkedIn' : p || 'Social')

// ---------- what a tab shows ----------

export type TabKey = Kind | 'all' | 'skipped'
export const PAGE = 20

/** The tab an address word asks for (?tab=replies), All when it is unknown. */
export function tabFromWord(w: string | null): TabKey {
  if (w === 'skipped') return 'skipped'
  return KINDS.find((k) => k[2] === w)?.[0] ?? 'all'
}
export const wordOf = (t: TabKey) => (t === 'all' ? '' : t === 'skipped' ? 'skipped' : (KINDS.find((k) => k[0] === t)?.[2] ?? ''))

export type View = {
  /** the tab shown: a kind with nothing in it, or Skipped with nothing skipped, shows All */
  tab: TabKey
  /** waiting: not skipped and not older than a week */
  waiting: number
  tabs: { key: TabKey; label: string; n: number }[]
  rows: Item[]
  /** how many rows the tab has in all (the "Show 20 more of N" line) */
  total: number
  /** on All: how many replies more than the five shown */
  replyMore: number
  /** on Replies: the ones more than a week old */
  old: Item[]
  skipped: Item[]
}

export function viewOf(all: Item[], skips: Record<string, unknown>, asked: TabKey, more: number): View {
  const isSkipped = (x: Item) => !!skips[x.key]
  const live = all.filter((x) => !isSkipped(x))
  const fresh = live.filter((x) => !x.stale)
  const skipped = all.filter(isSkipped)
  const cnt: Partial<Record<Kind, number>> = {}
  for (const x of fresh) cnt[x.kind] = (cnt[x.kind] ?? 0) + 1
  // v117: a Replies tab shows 0 when only replies older than a week are left; they sit in their own box
  if (cnt.reply === undefined && live.some((x) => x.stale)) cnt.reply = 0
  let tab = asked
  if (tab !== 'all' && tab !== 'skipped' && cnt[tab] === undefined) tab = 'all'
  if (tab === 'skipped' && !skipped.length) tab = 'all'
  let rows = tab === 'all' ? fresh : tab === 'skipped' ? skipped : live.filter((x) => x.kind === tab)
  let replyMore = 0
  if (tab === 'all') {
    const r = rows.filter((x) => x.kind === 'reply')
    if (r.length > 5) {
      replyMore = r.length - 5
      const keep = new Set(r.slice(0, 5).map((x) => x.key))
      rows = rows.filter((x) => x.kind !== 'reply' || keep.has(x.key))
    }
  }
  const old = tab === 'reply' ? rows.filter((x) => x.stale) : []
  if (tab === 'reply') rows = rows.filter((x) => !x.stale)
  const tabs: View['tabs'] = [{ key: 'all', label: 'All', n: fresh.length }]
  for (const [k, label] of KINDS) if (cnt[k] !== undefined) tabs.push({ key: k, label, n: cnt[k]! })
  if (skipped.length) tabs.push({ key: 'skipped', label: 'Skipped', n: skipped.length })
  return { tab, waiting: fresh.length, tabs, rows: rows.slice(0, more), total: rows.length, replyMore, old, skipped }
}

/** The kinds waiting, as Today's chips say them ("2 briefs", "4 replies"). */
export function waitingChips(all: Item[], skips: Record<string, unknown>): { kind: Kind; n: number; label: string }[] {
  const fresh = all.filter((x) => !skips[x.key] && !x.stale)
  return KINDS.map(([k]) => ({ kind: k, n: fresh.filter((x) => x.kind === k).length }))
    .filter((c) => c.n > 0)
    .map((c) => ({ ...c, label: kindLabel(c.kind, c.n) }))
}

// ---------- a rejected reply's reason ----------

export const WHY: readonly (readonly [string, string])[] = [
  ['voice', 'Off-voice'],
  ['salesy', 'Too salesy'],
  ['long', 'Too long'],
  ['generic', 'Too generic'],
  ['topic', 'Off-topic'],
  ['skip', 'Not worth a reply'],
]

/** "Reply: too salesy, too long. Skip posts about a client loss." ('' with nothing picked or written; v127WhyText). */
export function whyText(picked: string[], note: string): string {
  const w = WHY.filter((x) => picked.includes(x[0])).map((x) => x[1].toLowerCase())
  const n = str(note).replace(/\s+/g, ' ').trim()
  if (!w.length && !n) return ''
  return ('Reply: ' + [w.length ? w.join(', ') + '.' : '', n].filter(Boolean).join(' ')).slice(0, 600)
}

// ---------- the keys a write takes ----------

export type Key =
  | { kind: 'brief'; agent: 'intel_tracker' | 'ad_strategist'; runId: string }
  | { kind: 'reply'; id: string }
  | { kind: 'ad'; runId: string; file: string }
  | { kind: 'comment'; id: string }
  | { kind: 'lead'; email: string; stage: string }
  | { kind: 'recap'; id: string }
  | { kind: 'proposal'; id: string; email: string }

const EMAIL = /^[^\s:@<>"'`]{1,120}@[^\s:@<>"'`]{1,200}$/
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const RUN = /^[\w.:-]{1,120}$/
const AD_RUN = /^[\w.-]{1,120}$/
const FILE = /^[^\s<>"'`\\]{1,300}$/

/** A row's key read back from the browser: only the kinds this page writes, with ids that look like ids. */
export function parseKey(k: unknown): Key | null {
  const p = str(k).split(':')
  if (p[0] === 'brief' && (p[1] === 'intel_tracker' || p[1] === 'ad_strategist')) {
    const runId = p.slice(2).join(':')
    return RUN.test(runId) ? { kind: 'brief', agent: p[1], runId } : null
  }
  if (p[0] === 'reply' && p.length === 2 && UUID.test(p[1])) return { kind: 'reply', id: p[1] }
  if (p[0] === 'cmt' && p.length === 2 && UUID.test(p[1])) return { kind: 'comment', id: p[1] }
  // a deliverable (v166): a recap marked ready (dlv:recap:<id>), a client proposal marked reviewed (dlv:prop:<id>:<email>)
  if (p[0] === 'dlv' && p[1] === 'recap' && p.length === 3 && UUID.test(p[2])) return { kind: 'recap', id: p[2] }
  if (p[0] === 'dlv' && p[1] === 'prop' && p.length === 4 && UUID.test(p[2]) && EMAIL.test(p[3]) && p[3].toLowerCase() !== PLACEHOLDER) {
    return { kind: 'proposal', id: p[2], email: p[3].toLowerCase() }
  }
  // a lead's stage document, marked reviewed: lead:<email>:<stage> ("lead:<email>" alone waits on a run, not a read)
  if (p[0] === 'lead' && p.length === 3 && EMAIL.test(p[1]) && isBoardKey(p[2])) return { kind: 'lead', email: p[1].toLowerCase(), stage: p[2] }
  // an ad image: its campaign's run, then its file (the decision's target_id, as nwApproveOne keeps it)
  if (p[0] === 'ad' && AD_RUN.test(p[1] ?? '')) {
    const file = p.slice(2).join(':')
    return FILE.test(file) ? { kind: 'ad', runId: p[1], file } : null
  }
  return null
}

/**
 * A brief on the Market Intelligence Briefs page: its tab from its kind, else from its run (agent2_… is the Ad
 * Strategist's), and its run, so the brief that waits opens even after a newer one lands.
 */
export function briefHref(run: string, kind?: 'organic' | 'ads'): string {
  const k = kind ?? (/^agent2_/.test(run) ? 'ads' : 'organic')
  return '/briefs?' + (k === 'ads' ? 'tab=ads&' : '') + 'run=' + encodeURIComponent(run)
}

/** A link a reply answers, only when it is a web address. */
export const safeUrl = (u: unknown) => (/^https?:\/\/[^\s"'<>]+$/i.test(str(u)) ? str(u) : '')
