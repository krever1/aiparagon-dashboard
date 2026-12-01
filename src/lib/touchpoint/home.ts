// Today as Erica's homepage (v154): four numbers, one list of what needs attention (overdue tasks, agent issues, the
// decisions Approvals lists, then the rest of the week's tasks), the latest updates with read and unread, a quick start
// each person picks, the lead pipeline's latest moves and the agents' latest runs; and the team's own tasks
// (ai_settings `team_tasks`). Pure: the page and the tests both use it.

import { FOLLOW_UP, STAGES, type Stage } from '@/lib/catalyst/stages'
import type { Item } from './approvals'
import { type Fmt, KIND_TONE, type Seen, type Status, seenKey, statusOf, tidyItem, wantsStatus } from './seen'
import { agentName, plural, runState } from './today'

const str = (v: unknown) => (v === null || v === undefined ? '' : String(v))
const lower = (v: unknown) => str(v).trim().toLowerCase()
const YMD = /^\d{4}-\d{2}-\d{2}$/
const DAY = 864e5

// ---------- days, in the viewer's time zone ----------

/** "2026-11-30": the day a moment falls on, in `timeZone` (the viewer's own when none). */
export function ymdOf(t: number, timeZone?: string): string {
  const p = new Intl.DateTimeFormat('en-US', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date(t))
  const g = (k: string) => p.find((x) => x.type === k)?.value ?? ''
  return g('year') + '-' + g('month') + '-' + g('day')
}

/** A day plus or minus n days. */
export function plusDays(ymd: string, n: number): string {
  const [y, m, d] = ymd.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10)
}

/** "Nov 28" from "2026-11-28" (v154Md), whatever the time zone. */
export function mdText(ymd: string): string {
  if (!YMD.test(ymd)) return ''
  return new Date(ymd + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
}

/** "just now", "5 min ago", "3 hr ago", "yesterday", "4 days ago" (v154Ago). */
export function agoShort(iso: string, now: number): string {
  const t = Date.parse(iso)
  if (!Number.isFinite(t)) return ''
  const m = Math.round((now - t) / 60000)
  return m < 1 ? 'just now' : m < 60 ? m + ' min ago' : m < 1440 ? Math.round(m / 60) + ' hr ago' : m < 2880 ? 'yesterday' : Math.round(m / 1440) + ' days ago'
}

/** "4:07 PM" today, else "Sat, Nov 28, 4:07 PM" (v154When). */
export function whenShort(iso: string, now: number, timeZone?: string): string {
  const t = Date.parse(iso)
  if (!Number.isFinite(t)) return ''
  const d = new Date(t)
  const time = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone })
  return ymdOf(t, timeZone) === ymdOf(now, timeZone) ? time : d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone }) + ', ' + time
}

/** "Monday, November 30" (v154Long). */
export const longDay = (iso: string, timeZone?: string) =>
  new Date(iso).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', timeZone })

/** The feed's day headings: Today, Yesterday, else the long day (v154DayLabel). */
export function dayLabel(iso: string, now: number, timeZone?: string): string {
  const k = ymdOf(Date.parse(iso), timeZone)
  const t = ymdOf(now, timeZone)
  return k === t ? 'Today' : k === plusDays(t, -1) ? 'Yesterday' : longDay(iso, timeZone)
}

// ---------- the team's own tasks (ai_settings team_tasks) ----------

export type TeamTask = {
  id: string
  title: string
  client: string
  due: string
  notes: string
  done: boolean
  by: string
  created_at: string
  at: string
  done_at: string | null
  done_by: string | null
  edited_by?: string
}

export const TASK_TITLE_MAX = 120
export const TASK_CLIENT_MAX = 120
export const TASK_NOTES_MAX = 1000
export const TEAM_TASKS_MAX = 300

/** The setting's tasks, read as the current dashboard keeps them ({items: [...]}). */
export function teamTasksOf(v: unknown): TeamTask[] {
  let x = v
  if (typeof x === 'string') {
    try {
      x = JSON.parse(x)
    } catch {
      return []
    }
  }
  const items = x && typeof x === 'object' ? (x as { items?: unknown }).items : null
  if (!Array.isArray(items)) return []
  return items
    .filter((t): t is Record<string, unknown> => !!t && typeof t === 'object' && !!str((t as Record<string, unknown>).id))
    .map((t) => ({
      id: str(t.id),
      title: str(t.title),
      client: str(t.client),
      due: YMD.test(str(t.due)) ? str(t.due) : '',
      notes: str(t.notes),
      done: t.done === true,
      by: str(t.by),
      created_at: str(t.created_at),
      at: str(t.at),
      done_at: t.done_at ? str(t.done_at) : null,
      done_by: t.done_by ? str(t.done_by) : null,
      ...(t.edited_by ? { edited_by: str(t.edited_by) } : {}),
    }))
}

/** What New task and a task's own window check before saving (v154TaskSave), in their words, or ''. */
export function taskProblem(title: string, due: string): string {
  if (str(title).trim().length < 3) return 'Say what needs to happen, in a few words.'
  if (due && !YMD.test(due)) return 'Pick a due date, or leave it empty.'
  return ''
}

/** The Tasks card's line under a team task (v154TkHtml): its client, when it is due, its notes. */
export function teamTaskLine(t: TeamTask, today: string): string {
  const due = t.due ? (t.due < today && !t.done ? 'Overdue · ' : 'Due ') + mdText(t.due) : ''
  const notes = t.notes.length > 90 ? t.notes.slice(0, 89).replace(/\s+\S*$/, '') + '…' : t.notes
  return [t.client, due, notes].filter(Boolean).join(' · ')
}

// ---------- the moves on the lead pipeline (ai_settings catalyst_moves, written by every stage move) ----------

export type Move = { email: string; name: string; company: string; from: string; to: string; at: string; by: string }

export function movesOf(v: unknown): Move[] {
  let x = v
  if (typeof x === 'string') {
    try {
      x = JSON.parse(x)
    } catch {
      return []
    }
  }
  const items = x && typeof x === 'object' ? (x as { items?: unknown }).items : null
  if (!Array.isArray(items)) return []
  return items
    .filter((m): m is Record<string, unknown> => !!m && typeof m === 'object' && !!str((m as Record<string, unknown>).email) && !!str((m as Record<string, unknown>).at))
    .map((m) => ({ email: str(m.email), name: str(m.name), company: str(m.company), from: str(m.from), to: str(m.to), at: str(m.at), by: str(m.by) }))
    .slice(0, 100)
}

// ---------- what Today reads, as plain rows ----------

/** A lead, for names and links: its page's id, its emails (lower case), name and company. */
export type HomeLead = { id: string; emails: string[]; name: string; company: string }
/** A call's post-call actions (call_outputs, the newest per call). */
export type CallOut = {
  callId: string
  title: string
  status: string
  error: string
  tasks: { id: string; text: string; owner: string; due: string; done: boolean }[]
  createdAt: string
  updatedAt: string
}
/** A run (runs): its id is its run_id, as the current dashboard keys it. */
export type HomeRun = { id: string; agent: string; status: string; at: string }
/** A Catalyst document (agent_outputs of the Catalyst agents, the recaps and the client proposals). */
export type CatDoc = { id: string; email: string; agent: string; stage: string; name: string; company: string; at: string }
export type NewContact = { email: string; name: string; company: string; at: string }
export type KbFile = { id: string; name: string; by: string; at: string }
/** A brief and its newest decision: approved, changes, or '' while nobody has decided (undone and edited are no decision). */
export type FeedBrief = { run: string; at: string; state: 'approved' | 'changes' | '' }
export type FeedDraft = { id: string; title: string; at: string; ready: boolean; href: string; out: boolean }
export type FeedCampaign = { run: string; offer: string; at: string }
export type FeedSignup = { id: string; who: string; page: string; at: string }
export type FeedCall = { id: string; title: string; at: string; minutes: number }
/** A Catalyst run being written (ai_settings catalyst_runs, 45 minutes at most). */
export type CatRun = { leadId: string; name: string; stage: string; at: string }
/** A meeting recap being written (ai_settings deliverable_runs, 10 minutes at most). */
export type RecapRunLine = { email: string; name: string; at: string }

/** The place a row opens: a page here, or one still in the current dashboard (`out`), or a team task's window. */
export type Go = { href: string; out?: boolean } | { task: string }

export type Tone = 'bad' | 'warn' | 'gold' | 'info' | 'good' | 'purple' | 'soft'

// ---------- tasks: the post-call to-dos and the team's own (v154Tasks) ----------

export type HomeTask = { kind: 'call' | 'team'; id: string; call: string; title: string; due: string; owner: string; where: string; prod: string }

export function homeTasks(outs: CallOut[], team: TeamTask[]): HomeTask[] {
  const out: HomeTask[] = []
  for (const o of outs) {
    if (o.status !== 'done') continue
    for (const t of o.tasks) {
      if (!t || t.done || !t.text) continue
      out.push({ kind: 'call', id: t.id, call: o.callId, title: t.text, due: YMD.test(t.due) ? t.due : '', owner: t.owner, where: o.title || 'Call', prod: 'Catalyst' })
    }
  }
  for (const t of team) {
    if (t.done) continue
    out.push({ kind: 'team', id: t.id, call: '', title: t.title, due: t.due, owner: '', where: t.client || 'Team task', prod: 'Touchpoint' })
  }
  return out
}

/** Keep work moving's numbers: every open task, how many are overdue (any day before today) and due today. */
export function taskCounts(tasks: HomeTask[], today: string) {
  return { open: tasks.length, over: tasks.filter((t) => t.due && t.due < today).length, today: tasks.filter((t) => t.due === today).length }
}

// ---------- the one list (v154Queue) ----------

export type QRow = {
  key: string
  icon: 'clock' | 'alert' | Item['icon']
  tone: Tone
  title: string
  /** the first chip: Overdue · Nov 28, Agent issue, or the decision's kind in its colour */
  chip: { tone: Tone; text: string } | null
  /** a decision's status (v155: New, Needs review, Under review) */
  status: Status | null
  sub: string
  btn: string
  go: Go
  /** the key opening it marks under (review_seen), for a decision */
  seen?: string
}

function taskRow(t: HomeTask, today: string): QRow {
  const tone: Tone = !t.due ? 'info' : t.due < today ? 'bad' : t.due === today ? 'warn' : 'info'
  const chip: QRow['chip'] = !t.due
    ? t.kind === 'team'
      ? { tone: 'soft', text: 'No due date' }
      : null
    : t.due < today
      ? { tone: 'bad', text: 'Overdue · ' + mdText(t.due) }
      : t.due === today
        ? { tone: 'warn', text: 'Due today' }
        : { tone: 'info', text: 'Due ' + mdText(t.due) }
  return {
    key: 'task:' + t.kind + ':' + (t.kind === 'call' ? t.call + ':' : '') + t.id,
    icon: 'clock',
    tone,
    title: t.title,
    chip,
    status: null,
    sub: [t.where, t.owner, t.prod].filter(Boolean).join(' · '),
    btn: 'View task',
    go: t.kind === 'team' ? { task: t.id } : { href: '/tasks' },
  }
}

const clip = (s: string, n: number) => {
  const t = str(s).replace(/\s+/g, ' ').trim()
  return t.length > n ? t.slice(0, n - 1).replace(/\s+\S*$/, '') + '…' : t
}

/** Agent issues (v154Issues): a run that did not finish in the last 14 days, post-call actions that failed, a content
 * request that failed (what Approvals lists as failed), and the HubSpot sync not run for 13 hours. */
export function issues(x: { runs: HomeRun[]; outs: CallOut[]; failed: Item[]; hsLast: string | null; now: number; tz?: string }): QRow[] {
  const out: QRow[] = []
  const old = (at: string) => {
    const t = Date.parse(at)
    return !Number.isFinite(t) || x.now - t > 14 * DAY
  }
  for (const r of x.runs) {
    if (runState(r.status) !== 'failed' || old(r.at)) continue
    out.push({
      key: 'run:' + r.id,
      icon: 'alert',
      tone: 'bad',
      title: agentName(r.agent) + ' run did not finish',
      chip: { tone: 'bad', text: 'Agent issue' },
      status: null,
      sub: whenShort(r.at, x.now, x.tz) + ' · Pipeline',
      btn: 'Review issue',
      go: { href: '/runs' },
    })
  }
  for (const o of x.outs) {
    if (!/error|fail/i.test(o.status) || old(o.updatedAt || o.createdAt)) continue
    out.push({
      key: 'co:' + o.callId,
      icon: 'alert',
      tone: 'bad',
      title: 'Post-call actions did not finish for ' + (o.title || 'a call'),
      chip: { tone: 'bad', text: 'Agent issue' },
      status: null,
      sub: clip(o.error || 'Open the call to try again.', 80) + ' · Catalyst',
      btn: 'Review issue',
      go: { href: '/calls?call=' + encodeURIComponent(o.callId) + '&seg=post' },
    })
  }
  for (const f of x.failed) {
    out.push({
      key: f.key,
      icon: 'alert',
      tone: 'bad',
      title: f.title,
      chip: { tone: 'bad', text: 'Agent issue' },
      status: null,
      sub: clip(f.text, 80) + ' · Pipeline',
      btn: 'Review issue',
      go: f.review.kind === 'link' ? { href: f.review.href, ...(f.review.out ? { out: true } : {}) } : { href: '/approvals' },
    })
  }
  if (x.hsLast) {
    const h = (x.now - Date.parse(x.hsLast)) / 36e5
    if (Number.isFinite(h) && h > 13) {
      out.push({
        key: 'hs',
        icon: 'alert',
        tone: 'bad',
        title: 'HubSpot contact sync needs attention',
        chip: { tone: 'bad', text: 'Agent issue' },
        status: null,
        sub: 'Last ran ' + (h < 48 ? Math.round(h) + ' hours ago' : agoShort(x.hsLast, x.now)) + '. It runs every 6 hours. · Catalyst',
        btn: 'Review issue',
        go: { href: '/hubspot' },
      })
    }
  }
  return out
}

/** The product each kind of waiting thing belongs to (v154; v162 shows it on Approvals too). */
export const KIND_PROD: Record<Item['kind'], string> = { deliverable: 'Canvas', brief: 'Pipeline', ad: 'Pipeline', draft: 'Pipeline', reply: 'Pipeline', lead: 'Catalyst', comment: 'Touchpoint', failed: 'Pipeline' }

/** A tag's words: a day in the viewer's time zone. */
export type TagText = (t: Item['tags'][number]) => string

/** Where a waiting thing opens from Today: a reply in its window on Approvals, anything else where Approvals sends it. */
export function decisionGo(x: Item): Go {
  if (x.review.kind === 'reply') return { href: '/approvals?tab=replies&review=' + encodeURIComponent(x.key) }
  return { href: x.review.href, ...(x.review.out ? { out: true } : {}) }
}

/** The decisions, as Approvals lists them less a request that failed (v154Approvals with v155's colours and status). */
export function decisions(items: Item[], seen: Seen, now: number, f: Fmt, tagText: TagText): QRow[] {
  return items
    .filter((x) => x.kind !== 'failed')
    .map((x) => {
      const y = tidyItem(x)
      const first = y.tags[0] && 'text' in y.tags[0] ? y.tags[0].text : 'Approval'
      // the rest of the tags as they were (v155 changes only the first chip), then the product
      const sub = x.tags.slice(1).map(tagText).filter(Boolean).concat(KIND_PROD[x.kind])
      return {
        key: x.key,
        icon: x.icon,
        tone: 'gold' as const,
        title: y.title,
        chip: { tone: KIND_TONE[x.kind], text: first },
        status: wantsStatus(x) ? statusOf(seen, seenKey(x), x.when, now, f) : null,
        sub: sub.join(' · '),
        btn: (x.review.kind === 'link' && x.review.label) || 'Review',
        go: decisionGo(x),
        // a request that failed has no status, so opening it marks nothing
        seen: wantsStatus(x) ? seenKey(x) : undefined,
      }
    })
}

export type Queue = { all: QRow[]; approvals: QRow[]; tasks: QRow[]; issues: QRow[] }

/** One list: tasks overdue in the last 14 days and due today, the agent issues, the decisions, then tasks due this week
 * and team tasks with no date (v154Queue). */
export function queue(tasks: HomeTask[], iss: QRow[], dec: QRow[], today: string): Queue {
  const from = plusDays(today, -14)
  const soon = plusDays(today, 7)
  const over = tasks.filter((t) => t.due && t.due < today && t.due >= from).sort((a, b) => b.due.localeCompare(a.due))
  const due = tasks.filter((t) => t.due === today)
  const later = tasks.filter((t) => t.due && t.due > today && t.due <= soon).sort((a, b) => a.due.localeCompare(b.due))
  const undated = tasks.filter((t) => t.kind === 'team' && !t.due)
  const first = [...over, ...due].map((t) => taskRow(t, today))
  const rest = [...later, ...undated].map((t) => taskRow(t, today))
  return { all: [...first, ...iss, ...dec, ...rest], approvals: dec, tasks: [...first, ...rest], issues: iss }
}

export const ATTENTION_SHOWN = 4

export const ATTENTION_TABS = [
  ['all', 'All'],
  ['approvals', 'Approvals'],
  ['tasks', 'Tasks'],
  ['issues', 'Agent issues'],
] as const
export type AttTab = (typeof ATTENTION_TABS)[number][0]

/** What a tab says when it has nothing. */
export const ATTENTION_EMPTY: Record<AttTab, string> = {
  all: 'You are all caught up.',
  approvals: 'Nothing waiting for a decision.',
  tasks: 'No tasks due this week.',
  issues: 'No agent issues. Every run in the last two weeks finished.',
}

/** "3 things need your attention." and the rest of the hello line (v154Hello). */
export function attentionLine(n: number): string {
  return (n ? (n === 1 ? '1 thing needs your attention.' : n + ' things need your attention.') : 'Nothing needs your attention right now.') + ' Your latest updates are below.'
}

// ---------- the latest updates (v154Feed) ----------

export const FEED_CATS = [
  ['docs', 'Client documents'],
  ['deliverables', 'Deliverables'],
  ['leads', 'Lead pipeline'],
  ['contacts', 'HubSpot contacts'],
  ['calls', 'Call transcripts'],
  ['briefs', 'Pipeline briefs'],
  ['campaigns', 'Ad campaigns'],
  ['content', 'Content drafts'],
  ['signups', 'Sign-ups'],
  ['kb', 'Knowledge base'],
  ['runs', 'Agent runs'],
] as const
export type FeedCat = (typeof FEED_CATS)[number][0]
export const catName = (c: string) => FEED_CATS.find((x) => x[0] === c)?.[1] ?? ''

export const FEED_SHOWN = 7
export const FEED_DAYS = 30

export type FeedIcon = 'users' | 'file' | 'msg' | 'user' | 'radar' | 'megaphone' | 'pen' | 'rocket' | 'book' | 'history'
export type FeedItem = {
  key: string
  at: string
  cat: FeedCat
  prod: 'Catalyst' | 'Canvas' | 'Pipeline' | 'Atlas'
  icon: FeedIcon
  title: string
  sub: string
  go: Go
  status?: [Tone, string]
  /** a lead move's stage, or a Catalyst document's: shown as a chip in the stage's colour (v162) */
  stage?: string
}

export type FeedInput = {
  moves: Move[]
  docs: CatDoc[]
  calls: FeedCall[]
  contacts: NewContact[]
  intel: FeedBrief[]
  ads: FeedBrief[]
  drafts: FeedDraft[]
  campaigns: FeedCampaign[]
  signups: FeedSignup[]
  kb: KbFile[]
  runs: HomeRun[]
  leads: HomeLead[]
  stages: readonly Pick<Stage, 'key' | 'name' | 'doc' | 'agent'>[]
  /** the current dashboard's address of a page still there */
  legacy: (slug: string) => string
  now: number
}

/** A lead by any of its emails. */
export function leadBy(leads: HomeLead[], email: string): HomeLead | undefined {
  const e = lower(email)
  return leads.find((l) => l.emails.includes(e))
}

/** Who a move or a document is about: the lead's name and company, else what the row says, else the email (v154Who). */
function who(leads: HomeLead[], email: string, name?: string, company?: string) {
  const l = leadBy(leads, email)
  return { lead: l, name: l?.name || name || lower(email), company: l?.company || company || '' }
}

const leadGo = (l: HomeLead | undefined, tab?: string): Go =>
  l ? { href: '/lead-pipeline/' + encodeURIComponent(l.id) + (tab ? '?tab=' + encodeURIComponent(tab) : '') } : { href: '/lead-pipeline' }

/** A stage's name by its key, the team's name for it, else the key (v136St). */
export const stageName = (stages: readonly Pick<Stage, 'key' | 'name'>[], key: string) => stages.find((s) => s.key === key)?.name ?? key

/** A Catalyst document's name (V125_DOC, the stages' documents), with its category, product and where it opens. */
function docOf(o: CatDoc, stages: FeedInput['stages']): { doc: string; cat: FeedCat; prod: FeedItem['prod']; tab?: string; canvas?: boolean } {
  if (o.agent === 'client_proposal') return { doc: 'Client proposal', cat: 'deliverables', prod: 'Canvas', tab: 'proposal' }
  if (o.agent === 'deliverable') return { doc: 'Meeting recap', cat: 'deliverables', prod: 'Canvas', canvas: true }
  if (o.agent === FOLLOW_UP.agent) return { doc: FOLLOW_UP.name, cat: 'docs', prod: 'Catalyst', tab: 'followup' }
  const st = o.agent === 'meeting_prep' ? stages.find((s) => s.key === o.stage) : (stages.find((s) => s.agent === o.agent) ?? STAGES.find((s) => s.agent === o.agent))
  return { doc: st?.doc ?? 'Document', cat: 'docs', prod: 'Catalyst', tab: st?.key }
}

/** A brief's chip in the updates: Approved, Changes requested, else Needs approval. */
const briefChip = (b: FeedBrief): [Tone, string] => (b.state === 'approved' ? ['good', 'Approved'] : b.state === 'changes' ? ['bad', 'Changes requested'] : ['warn', 'Needs approval'])

export function feed(x: FeedInput): FeedItem[] {
  const F: FeedItem[] = []
  const add = (i: FeedItem) => {
    if (i.at) F.push(i)
  }
  for (const m of x.moves) {
    const w = who(x.leads, m.email, m.name, m.company)
    const to = stageName(x.stages, m.to)
    const from = m.from ? stageName(x.stages, m.from) : ''
    add({
      key: 'mv:' + m.at + ':' + lower(m.email),
      at: m.at,
      cat: 'leads',
      prod: 'Catalyst',
      icon: 'users',
      title: w.name + ' moved to ' + to,
      sub: [w.company, from ? from + ' → ' + to : '', m.by ? 'by ' + m.by : ''].filter(Boolean).join(' · '),
      go: leadGo(w.lead),
      stage: m.to,
    })
  }
  for (const o of x.docs) {
    const e = lower(o.email)
    if (!e || !e.includes('@') || e === 'contact@deltaadvisory.com') continue
    const w = who(x.leads, e, o.name, o.company)
    const d = docOf(o, x.stages)
    add({
      key: 'doc:' + o.id,
      at: o.at,
      cat: d.cat,
      prod: d.prod,
      icon: 'file',
      title: d.doc + ' ready for ' + w.name,
      sub: [w.company, 'Written by Catalyst'].filter(Boolean).join(' · '),
      // a meeting recap opens in Deliverables' reader (Canvas is here since Dec 1)
      go: d.canvas ? { href: '/deliverables?recap=' + encodeURIComponent(o.id) } : leadGo(w.lead, d.tab),
      // v162: waiting for a person to read it is amber, as every "needs review" is
      status: ['warn', 'To review'],
      ...(d.cat === 'docs' && d.tab && x.stages.some((s) => s.key === d.tab) ? { stage: d.tab } : {}),
    })
  }
  for (const c of x.calls.slice(0, 20)) {
    add({
      key: 'call:' + c.id,
      at: c.at,
      cat: 'calls',
      prod: 'Catalyst',
      icon: 'msg',
      title: 'Call transcript ready: ' + (c.title || 'A call'),
      sub: [c.minutes ? c.minutes + ' minutes' : '', 'Fathom'].filter(Boolean).join(' · '),
      go: { href: '/calls?call=' + encodeURIComponent(c.id) },
    })
  }
  for (const c of x.contacts) {
    add({
      key: 'hs:' + lower(c.email),
      at: c.at,
      cat: 'contacts',
      prod: 'Catalyst',
      icon: 'user',
      title: 'New HubSpot contact: ' + (c.name || c.email),
      sub: [c.company, 'From the HubSpot sync'].filter(Boolean).join(' · '),
      go: { href: '/hubspot' },
    })
  }
  x.intel.slice(0, 2).forEach((b, i) =>
    add({
      key: 'brief:o:' + b.run,
      at: b.at,
      cat: 'briefs',
      prod: 'Pipeline',
      icon: 'radar',
      title: 'Organic brief ready',
      sub: 'What the people and topics you follow are talking about',
      go: { href: i ? '/briefs' : '/briefs?run=' + encodeURIComponent(b.run) },
      status: briefChip(b),
    }),
  )
  x.ads.slice(0, 2).forEach((b, i) =>
    add({
      key: 'brief:a:' + b.run,
      at: b.at,
      cat: 'briefs',
      prod: 'Pipeline',
      icon: 'megaphone',
      title: 'Ads brief ready',
      sub: 'The competitor ads that keep running, and why',
      go: { href: i ? '/briefs?tab=ads' : '/briefs?tab=ads&run=' + encodeURIComponent(b.run) },
      status: briefChip(b),
    }),
  )
  for (const d of x.drafts.slice(0, 5)) {
    add({
      key: 'draft:' + d.id,
      at: d.at,
      cat: 'content',
      prod: 'Pipeline',
      icon: 'pen',
      title: 'Draft ready: ' + d.title,
      sub: 'Content Transformation',
      go: { href: d.href, ...(d.out ? { out: true } : {}) },
      status: d.ready ? ['good', 'Ready'] : ['warn', 'To check'],
    })
  }
  for (const c of x.campaigns.slice(0, 3)) {
    add({
      key: 'camp:' + c.run,
      at: c.at,
      cat: 'campaigns',
      prod: 'Pipeline',
      icon: 'rocket',
      title: 'Ad campaign ready: ' + (c.offer || 'Campaign'),
      sub: 'Marketing Generation',
      go: { href: x.legacy('marketing-generation'), out: true },
    })
  }
  for (const s of x.signups.slice(0, 8)) {
    add({
      key: 'su:' + s.id,
      at: s.at,
      cat: 'signups',
      prod: 'Pipeline',
      icon: 'user',
      title: 'New sign-up: ' + (s.who || 'someone'),
      sub: [s.page, 'Landing pages'].filter(Boolean).join(' · '),
      go: { href: '/landing-pages?tab=signups' },
    })
  }
  for (const f of x.kb) {
    add({
      key: 'kb:' + f.id,
      at: f.at,
      cat: 'kb',
      prod: 'Atlas',
      icon: 'book',
      title: 'Added to the files: ' + (f.name || 'a file'),
      sub: [f.by ? 'By ' + f.by : '', 'Knowledge base'].filter(Boolean).join(' · '),
      go: { href: x.legacy('knowledge-base'), out: true },
    })
  }
  for (const r of x.runs.slice(0, 8)) {
    const st = runState(r.status)
    add({
      key: 'run:' + r.id,
      at: r.at,
      cat: 'runs',
      prod: 'Pipeline',
      icon: 'history',
      title: agentName(r.agent) + (st === 'done' ? ' run finished' : st === 'running' ? ' is running' : ' run did not finish'),
      sub: 'Runs & uploads',
      go: { href: '/runs' },
      ...(st === 'done' ? {} : { status: st === 'running' ? (['info', 'Running'] as [Tone, string]) : (['bad', 'Needs attention'] as [Tone, string]) }),
    })
  }
  const cut = x.now - FEED_DAYS * DAY
  return F.filter((i) => {
    const t = Date.parse(i.at)
    return Number.isFinite(t) && t > cut && t <= x.now + 6e4
  }).sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
}

// ---------- each person's own: read and unread, quick start (ap_prefs.prefs.rd.v154) ----------

export type HomePrefs = { base: string; read: Record<string, number>; quick?: QuickKey[] }

/** The person's state as the current dashboard keeps it (RD.v154); a missing base is a week before now (v154St). */
export function prefsOf(v: unknown, now: number): HomePrefs {
  const o = v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {}
  const base = str(o.base) && Number.isFinite(Date.parse(str(o.base))) ? str(o.base) : new Date(now - 7 * DAY).toISOString()
  const read: Record<string, number> = {}
  if (o.read && typeof o.read === 'object' && !Array.isArray(o.read)) {
    for (const [k, t] of Object.entries(o.read as Record<string, unknown>)) if (Number.isFinite(Number(t))) read[k] = Number(t)
  }
  const quick = Array.isArray(o.quick) ? o.quick.map(str).filter((k): k is QuickKey => k in QUICK) : undefined
  return { base, read, ...(quick ? { quick } : {}) }
}

/** The person's state after an update was opened: its mark, the base kept, old marks dropped (v154Go). */
export function withRead(p: HomePrefs, key: string, now: number): HomePrefs {
  return { ...p, read: pruneRead({ ...p.read, [key]: now }, now) }
}

/** After Mark all read: everything up to now is read, so the marks go (v154AllRead). */
export function allRead(p: HomePrefs, now: number): HomePrefs {
  return { ...p, base: new Date(now).toISOString(), read: {} }
}

/** The quick start picked, or the usual ones again (v154QSave, v154QReset). */
export function withQuick(p: HomePrefs, keys: QuickKey[] | null): HomePrefs {
  const { quick: _was, ...rest } = p
  void _was
  return keys ? { ...rest, quick: keys } : rest
}

export const isUnread = (i: Pick<FeedItem, 'key' | 'at'>, p: HomePrefs) => Date.parse(i.at) > Date.parse(p.base) && !p.read[i.key]
export const unreadOf = (F: FeedItem[], p: HomePrefs) => F.filter((i) => isUnread(i, p))

/** Read marks over 31 days old are dropped, so the list never grows for good (v154Prune). */
export function pruneRead(read: Record<string, number>, now: number): Record<string, number> {
  const cut = now - 31 * DAY
  return Object.fromEntries(Object.entries(read).filter(([, t]) => Number(t) > cut))
}

// ---------- quick start (V154_QUICK) ----------

export type QuickKey = 'lead' | 'deliverable' | 'campaign' | 'doc' | 'recap' | 'task' | 'post' | 'landing' | 'result'
export type QuickIcon = 'users' | 'file' | 'rocket' | 'upload' | 'msg' | 'check' | 'repeat' | 'layers' | 'flask'
/** Each choice: its icon, words, where it lives, and what it does (a page here, one in the current dashboard, or a window). */
export const QUICK: Record<QuickKey, { icon: QuickIcon; label: string; sub: string; go: { href: string } | { legacy: string } | { open: 'deliverable' | 'doc' | 'task' } }> = {
  lead: { icon: 'users', label: 'Run a new lead', sub: 'Catalyst · Lead pipeline', go: { href: '/lead-pipeline?run=new' } },
  deliverable: { icon: 'file', label: 'Run a deliverable', sub: 'Catalyst · Client documents', go: { open: 'deliverable' } },
  campaign: { icon: 'rocket', label: 'Make an ad campaign', sub: 'Pipeline · Marketing Generation', go: { legacy: 'marketing-generation' } },
  doc: { icon: 'upload', label: 'Add a client document', sub: 'Catalyst · Client files', go: { open: 'doc' } },
  recap: { icon: 'msg', label: 'Write a meeting recap', sub: 'Canvas · Deliverables', go: { href: '/deliverables?make=1' } },
  task: { icon: 'check', label: 'New task', sub: 'Touchpoint · Tasks', go: { open: 'task' } },
  post: { icon: 'repeat', label: 'Turn content into a post', sub: 'Pipeline · Content Transformation', go: { href: '/content-transformation?src=upload' } },
  landing: { icon: 'layers', label: 'Put a landing page live', sub: 'Pipeline · Landing pages', go: { href: '/landing-pages?new=1' } },
  result: { icon: 'flask', label: 'Log a result', sub: 'Pipeline · Ad Testing', go: { href: '/ad-testing?tab=results&log=1' } },
}
export const QUICK_KEYS = Object.keys(QUICK) as QuickKey[]
export const QUICK_DEFAULT: QuickKey[] = ['lead', 'deliverable', 'campaign', 'doc']
export const QUICK_MAX = 6

/** The person's quick start, in the list's order, else the usual four (v154QKeys). */
export function quickKeys(p: Pick<HomePrefs, 'quick'>): QuickKey[] {
  const k = (p.quick ?? []).filter((x): x is QuickKey => x in QUICK)
  return k.length ? k : [...QUICK_DEFAULT]
}

/** A pick to save, in the list's order, or what is wrong with it (v154QSave). */
export function quickPick(picked: string[]): { ok: true; keys: QuickKey[] } | { ok: false; error: string } {
  const keys = QUICK_KEYS.filter((k) => picked.includes(k))
  if (!keys.length) return { ok: false, error: 'Pick at least one.' }
  if (keys.length > QUICK_MAX) return { ok: false, error: 'Pick up to ' + QUICK_MAX + '.' }
  return { ok: true, keys }
}

// ---------- recent agent runs (v154Runs) ----------

export type RunLine = { key: string; name: string; at: string; st: 'done' | 'run' | 'bad'; line: string; go: Go }

const DONE_LINE: Record<string, string> = { intel_tracker: 'Wrote the organic brief', ad_strategist: 'Wrote the ads brief', low_ticket_content: 'Wrote the campaign' }

export function runLines(runs: HomeRun[], outs: CallOut[], cat: CatRun[], stages: FeedInput['stages']): RunLine[] {
  const R: RunLine[] = []
  for (const r of runs.slice(0, 8)) {
    const s = runState(r.status)
    R.push({
      key: 'run:' + r.id,
      name: agentName(r.agent),
      at: r.at,
      st: s === 'done' ? 'done' : s === 'running' ? 'run' : 'bad',
      line: s === 'done' ? (DONE_LINE[r.agent] ?? 'Finished') : s === 'running' ? 'Working on it' : 'Review and try again',
      go: { href: '/runs' },
    })
  }
  ;[...outs]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 3)
    .forEach((o) => {
      const bad = /error|fail/i.test(o.status)
      const run = /run|queue|pend/i.test(o.status)
      R.push({
        key: 'co:' + o.callId,
        name: 'Post-call actions',
        at: o.createdAt,
        st: bad ? 'bad' : run ? 'run' : 'done',
        line: bad ? 'Review and try again' : run ? 'Working on it' : (o.title || 'A call') + ' · ' + plural(o.tasks.length, 'task'),
        go: { href: '/calls?call=' + encodeURIComponent(o.callId) + '&seg=post' },
      })
    })
  for (const c of cat) {
    const st = stages.find((s) => s.key === c.stage)
    R.push({
      key: 'cat:' + c.leadId,
      name: 'Catalyst',
      at: c.at,
      st: 'run',
      line: 'Writing ' + (st ? st.doc.toLowerCase() : 'a document') + ' for ' + c.name,
      go: { href: '/lead-pipeline/' + encodeURIComponent(c.leadId) },
    })
  }
  return R.filter((r) => r.at).sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
}

// ---------- Agent runs, a page of its own (v166Runs) ----------

/** What a finished run made, by its agent. */
const MADE: Record<string, string> = {
  intel_tracker: 'Wrote the organic brief',
  ad_strategist: 'Wrote the ads brief',
  low_ticket_content: 'Wrote the campaign',
  funnel_builder: 'Wrote the funnel',
  content_generation: 'Wrote a draft',
  strategy_insights: 'Wrote a strategy read',
}

/** Where a finished run's output is: a page here, or Marketing Generation in the current dashboard. */
function madeGo(agent: string, legacy: (slug: string) => string): Go | null {
  const here: Record<string, string> = { intel_tracker: '/intel-tracker', ad_strategist: '/ad-strategist', content_generation: '/content-transformation', strategy_insights: '/ad-testing' }
  if (here[agent]) return { href: here[agent] }
  if (agent === 'low_ticket_content' || agent === 'funnel_builder') return { href: legacy('marketing-generation'), out: true }
  return null
}

export type AgentRunsInput = {
  runs: HomeRun[]
  outs: CallOut[]
  cat: CatRun[]
  recaps: RecapRunLine[]
  hsLast: string | null
  stages: FeedInput['stages']
  legacy: (slug: string) => string
  now: number
}

/**
 * Every run Today knows (v166Runs), newest first: the Pipeline agents' runs, post-call actions of the last 30 days, the
 * Catalyst documents and meeting recaps being written, and the HubSpot contact sync. Each opens where its output is.
 */
export function agentRuns(x: AgentRunsInput): RunLine[] {
  const R: RunLine[] = []
  for (const r of x.runs) {
    const s = runState(r.status)
    const st = s === 'done' ? 'done' : s === 'running' ? 'run' : 'bad'
    R.push({
      key: 'run:' + r.id,
      name: agentName(r.agent),
      at: r.at,
      st,
      line: st === 'done' ? (MADE[r.agent] ?? 'Finished') : st === 'run' ? 'Working on it' : 'Did not finish. Review and try again',
      go: (st === 'done' && madeGo(r.agent, x.legacy)) || { href: '/runs' },
    })
  }
  for (const o of x.outs) {
    const t = Date.parse(o.createdAt)
    if (!Number.isFinite(t) || x.now - t >= 30 * DAY) continue
    const bad = /error|fail/i.test(o.status)
    const run = /run|queue|pend/i.test(o.status)
    R.push({
      key: 'co:' + o.callId,
      name: 'Post-call actions',
      at: o.createdAt,
      st: bad ? 'bad' : run ? 'run' : 'done',
      line: bad
        ? 'Did not finish for ' + (o.title || 'a call') + '. Review and try again'
        : run
          ? 'Working on ' + (o.title || 'a call')
          : (o.title || 'A call') + ' · ' + plural(o.tasks.length, 'task'),
      go: { href: '/calls?call=' + encodeURIComponent(o.callId) + '&seg=post' },
    })
  }
  for (const c of x.cat) {
    const st = x.stages.find((s) => s.key === c.stage)
    R.push({
      key: 'cat:' + c.leadId,
      name: 'Catalyst',
      at: c.at,
      st: 'run',
      line: 'Writing ' + (st ? st.doc.toLowerCase() : 'a document') + ' for ' + c.name,
      go: { href: '/lead-pipeline/' + encodeURIComponent(c.leadId) },
    })
  }
  for (const r of x.recaps) {
    R.push({ key: 'rc:' + r.email, name: 'Meeting recap', at: r.at, st: 'run', line: 'Writing the recap for ' + r.name, go: { href: '/deliverables' } })
  }
  if (x.hsLast) {
    const h = (x.now - Date.parse(x.hsLast)) / 36e5
    if (Number.isFinite(h)) {
      R.push({
        key: 'hs',
        name: 'HubSpot contact sync',
        at: x.hsLast,
        st: h > 13 ? 'bad' : 'done',
        line: h > 13 ? 'Last ran ' + (h < 48 ? Math.round(h) + ' hours ago' : agoShort(x.hsLast, x.now)) + '. It runs every 6 hours. Review and retry' : 'Contacts synced from HubSpot',
        go: { href: '/hubspot' },
      })
    }
  }
  return R.filter((r) => r.at && Number.isFinite(Date.parse(r.at))).sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
}

export const RUN_TABS = [
  ['all', 'All'],
  ['bad', 'Needs attention'],
  ['run', 'Running'],
  ['done', 'Done'],
] as const
export type RunTab = (typeof RUN_TABS)[number][0]
/** A tab's word in the address (?tab=attention) and back. */
export const RUN_TAB_WORD: Record<RunTab, string> = { all: '', bad: 'attention', run: 'running', done: 'done' }
export const runTabOf = (w: string | null): RunTab => (Object.keys(RUN_TAB_WORD) as RunTab[]).find((k) => k !== 'all' && RUN_TAB_WORD[k] === w) ?? 'all'
export const RUN_EMPTY: Record<RunTab, string> = {
  all: 'Agent runs show up here as they start.',
  bad: 'No run needs attention.',
  run: 'Nothing is running right now.',
  done: 'Agent runs show up here as they start.',
}

/** "1 needs attention · 2 running" (v166RunsHtml's status line). */
export const runsLine = (bad: number, run: number) => bad + ' ' + (bad === 1 ? 'needs' : 'need') + ' attention · ' + run + ' running'

/** Run an agent (V166_AGENTS): each agent, its line, and where its own run window or page is. */
export const RUN_AGENTS = [
  { key: 'intel', name: 'Intel Tracker', line: 'Reads the people and searches you follow and writes the organic brief.', href: '/intel-tracker?start=1' },
  { key: 'ads', name: 'Ad Strategist', line: 'Pulls the ads your market runs and writes the ads brief.', href: '/ad-strategist?start=1' },
  { key: 'lead', name: 'Catalyst: a new lead', line: 'Writes the pre-meeting prospect brief for someone not on the pipeline yet.', href: '/lead-pipeline?run=new' },
  { key: 'doc', name: 'Catalyst: a client document', line: 'Writes a stage document for a client on the pipeline.', href: '' },
  { key: 'recap', name: 'Meeting recap', line: 'Writes a recap and next steps for a client, from a call or your notes.', href: '/deliverables?make=1' },
  { key: 'read', name: 'Strategy read', line: 'Reads your content and results and says what to make next. On Ad Testing.', href: '/ad-testing' },
] as const

export function runCounts(R: RunLine[]) {
  const n = { done: 0, run: 0, bad: 0 }
  for (const r of R) n[r.st]++
  return n
}

// ---------- the four numbers (v154Tiles) ----------

export function movesThisWeek(moves: Move[], now: number): number {
  return moves.filter((m) => Date.parse(m.at) > now - 7 * DAY).length
}

export const approvalWord = (n: number) => (n === 1 ? 'Approval' : 'Approvals')
export const tasksWord = (n: number) => (n === 1 ? 'Open task' : 'Open tasks')
export const movesWord = (n: number) => (n === 1 ? 'Lead change' : 'Lead changes')
export const unreadWord = (n: number) => (n === 1 ? 'Unread update' : 'Unread updates')

/** "3 overdue" in words, as the tile says it. */
export const overdueText = (n: number) => n + ' overdue'

/** Initials for a move's avatar (v154Initials). */
export function initials(n: string): string {
  const p = str(n)
    .replace(/[^A-Za-z ]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
  return (((p[0] ?? '?')[0] ?? '?') + (p.length > 1 ? p[p.length - 1][0] : '')).toUpperCase()
}

/** The names New task suggests for Client or workspace: each lead's company, else its name (v154TaskDialog's list). */
export function clientNames(leads: { name: string; company: string }[]): string[] {
  return [...new Set(leads.map((l) => (l.company || l.name).trim()).filter((n) => n && !/deltaadvisory/i.test(n)))].sort((a, b) => a.localeCompare(b))
}

/** The leads the deliverable and document windows offer, by name (v154LeadNames). */
export function leadChoices<L extends { email: string; name: string; company: string }>(leads: L[]): L[] {
  return leads
    .filter((l) => l.email && l.email.indexOf('@') > 0 && lower(l.email) !== 'contact@deltaadvisory.com')
    .sort((a, b) => (a.name || a.email).localeCompare(b.name || b.email))
}

