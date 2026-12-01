// Canvas · Deliverables, as the current dashboard has it at v157 (v115's list, v132's client proposal row, v148's
// meeting recaps and Make a deliverable, v157's reports only): the reports made for each client, the Catalyst documents
// and the recaps for clients, newest first, each with its client, its category and its date, Open file, the PDF when
// there is one, and Open client folder. Pure functions: the server builds the rows with them and the tests check them.

import { type Lead, type OutRow, asObj, docOf, leadEmails } from '@/lib/catalyst/leads'
import { type Contact, NOTE_BUDGET, crmLine } from '@/lib/catalyst/plan'
import { FOLLOW_UP, type Stage, type StageKey, type StageNames, stagesNamed } from '@/lib/catalyst/stages'
import { leadHref, safeUrl } from '@/lib/catalyst/view'

const str = (v: unknown) => (v === null || v === undefined ? '' : String(v))
const lower = (v: unknown) => str(v).trim().toLowerCase()
const time = (iso: unknown) => {
  const t = Date.parse(str(iso))
  return Number.isFinite(t) ? t : 0
}

/** What Make a deliverable writes (V148_DOC), and the stage Meeting Prep is told it is (V148_ST). */
export const RECAP_DOC = 'Meeting recap and next steps'
export const RECAP_STAGE = { key: 'recap', name: 'Meeting recap', doc: RECAP_DOC } as const
/** A recap's category on the list. */
export const RECAP_KIND = 'Canvas · Meeting recap'
/** A recap being written shows as Writing… for 10 minutes at most (V148_WAIT); a failed run saves nothing. */
export const RECAP_WAIT_MS = 10 * 60 * 1000
/** With no recording, the notes need a few lines (20 characters) to write from. */
export const NOTE_MIN = 20
export const NOTE_MAX = 6000
/** The placeholder email the anonymizer gives every lead: never a client to write to. */
export const PLACEHOLDER = 'contact@deltaadvisory.com'

// ---------- the list ----------

export type DlSrc = 'e1' | 'canvas'

export type DlRow = {
  key: string
  src: DlSrc
  /** the deliverable */
  title: string
  /** its category: "Catalyst · Assessment", "Canvas · Meeting recap" */
  kind: string
  /** the client: the lead's name (else its email) and its company */
  who: string
  org: string
  when: string | null
  /** the PDF or Google Doc, when the agent saved one */
  url: string
  /** Open file: the document on its lead's page; a recap opens in the reader (recapId) */
  href: string
  recapId?: string
  /** a recap's status: a draft to check, or ready for the client */
  status?: 'draft' | 'ready'
  /** Open client folder: the lead's Files tab ('' when the recap's client is no lead the dashboard knows) */
  folder: string
}

/** The older documents in their order (E1_STAGES), the stage whose name is their category, and their lead page tab. */
export const E1_DL: readonly { agent: string; label: string; stage: StageKey | ''; kind?: string; urlCol: keyof Lead; tab: string }[] = [
  { agent: 'lead_research', label: 'Pre-meeting prospect brief', stage: 'research', urlCol: 'lead_research_url', tab: 'research' },
  { agent: 'interview_script', label: 'Consultation guide', stage: 'consultation', urlCol: 'interview_url', tab: 'consultation' },
  { agent: 'anonymizer', label: 'Assessment report', stage: 'assessment', urlCol: 'assessment_url', tab: 'assessment' },
  { agent: FOLLOW_UP.agent, label: FOLLOW_UP.name, stage: '', kind: 'Follow-up (earlier runs)', urlCol: FOLLOW_UP.urlCol, tab: 'followup' },
  { agent: 'growth_plan', label: 'Proposal presentation', stage: 'proposal', urlCol: 'growth_plan_url', tab: 'proposal' },
]

/** The agents whose rows the list reads (the older five, the client proposal, the meeting prep). */
export const DL_AGENTS = [...E1_DL.map((d) => d.agent), 'client_proposal', 'meeting_prep']

export type IdLead = Lead & { id: string }

/** A lead's name as the list shows it: its name, else its email (v148LeadName). */
export const leadName = (l: Pick<Lead, 'prospect_name' | 'email'> | null | undefined) => (l ? str(l.prospect_name).trim() || str(l.email) : '')

/** The PDF or Google Doc an agent saved: the lead's link column, else the row's pdfUrl (only web addresses). */
function pdfOf(lead: Lead, col: keyof Lead, out: OutRow | null): string {
  const d = out ? asObj(out.data) : {}
  return safeUrl(lead[col]) || safeUrl(d.pdfUrl) || safeUrl(d.pdf_url)
}

/**
 * Catalyst's documents for each lead (v115DlLoad, v132): the older five (a row when the lead has the document or a link
 * to it), the client proposal, and each meeting prep stage's document on the board. Opens on the lead's page, at the
 * document's tab; the client proposal opens read.
 */
export function catalystRows(leads: IdLead[], outs: OutRow[], stages: readonly Stage[], names: StageNames = {}): DlRow[] {
  const named = stagesNamed(names)
  const rows: DlRow[] = []
  for (const l of leads) {
    const base = { src: 'e1' as const, who: leadName(l), org: str(l.company_name).trim(), folder: leadHref(l.id, 'files') }
    for (const d of E1_DL) {
      const doc = docOf(l, { key: d.tab, agent: d.agent, urlCol: null }, outs)
      const url = pdfOf(l, d.urlCol, doc?.out ?? null)
      if (!doc && !url) continue
      const st = d.stage ? named.find((s) => s.key === d.stage) : null
      rows.push({
        ...base,
        key: 'e1:' + l.email + ':' + d.agent,
        title: d.label,
        kind: 'Catalyst · ' + (st ? st.name : d.kind),
        when: doc?.out?.created_at || l.updated_at || null,
        url,
        href: leadHref(l.id, d.tab),
      })
    }
    // v132: the client proposal, written after the proposal presentation; Open shows it read on its lead
    const cp = docOf(l, { key: 'client_proposal', agent: 'client_proposal', urlCol: null }, outs)
    if (cp?.out) {
      rows.push({
        ...base,
        key: 'e1:' + l.email + ':client_proposal',
        title: 'Client proposal',
        kind: 'Catalyst · Proposal for the client',
        when: cp.out.created_at || l.updated_at || null,
        url: '',
        href: leadHref(l.id, 'proposal') + '&read=proposal',
      })
    }
    // the meeting prep on the board (onboarding, the client review, the team's own stages)
    for (const st of stages.filter((s) => s.agent === 'meeting_prep')) {
      const doc = docOf(l, st, outs)
      if (!doc?.out) continue
      rows.push({
        ...base,
        key: 'e1:' + l.email + ':meeting_prep:' + st.key,
        title: st.doc,
        kind: 'Catalyst · ' + st.name,
        when: doc.out.created_at || l.updated_at || null,
        url: '',
        href: leadHref(l.id, st.key),
      })
    }
  }
  return rows
}

/** A row of agent_outputs with agent deliverable (a meeting recap; its text is read only when it opens). */
export type RecapRow = { id: string; run_id: string; title?: string | null; created_at?: string | null; data?: unknown }

/** The lead a recap is for: the lead with its email among its own (v148's leads.find). */
export function leadOfEmail<L extends Pick<Lead, 'email' | 'emails'>>(leads: L[], email: string): L | null {
  const e = lower(email)
  return (e && leads.find((l) => leadEmails(l).map(lower).includes(e))) || null
}

/** The recaps for clients (v148's v115DlLoad wrapper), each opening in the reader. */
export function recapRows(recaps: RecapRow[], leads: IdLead[]): DlRow[] {
  return recaps.map((x) => {
    const d = asObj(x.data)
    const l = leadOfEmail(leads, x.run_id)
    return {
      key: 'dl:' + x.id,
      src: 'canvas' as const,
      title: str(x.title).trim() || RECAP_DOC,
      kind: RECAP_KIND,
      who: (l && leadName(l)) || str(d.prospectName) || str(x.run_id),
      org: (l && str(l.company_name).trim()) || str(d.companyName),
      when: x.created_at || null,
      url: '',
      href: '',
      recapId: str(x.id),
      status: d.status === 'ready' ? 'ready' : 'draft',
      folder: l ? leadHref(l.id, 'files') : '',
    }
  })
}

/** Newest first (the date, not the text: rows come from tables that write dates differently). */
export function newestFirst<T extends { when: string | null }>(rows: T[]): T[] {
  return [...rows].sort((a, b) => time(b.when) - time(a.when))
}

/** The list's tabs (?tab= in the address): All, For clients (the recaps) and Catalyst. A word from the current
 * dashboard (canvas, e1) is the same tab; its Calls tab (gone since v157) is All. */
export type DlTab = 'all' | 'clients' | 'catalyst'

export function dlTab(v: unknown): DlTab {
  const t = str(v)
  if (t === 'clients' || t === 'canvas') return 'clients'
  if (t === 'catalyst' || t === 'e1') return 'catalyst'
  return 'all'
}

/** The rows a tab and a search show (v115DlRows): the search reads the deliverable, its category and its client. */
export function shownRows(rows: DlRow[], tab: DlTab, q: string): DlRow[] {
  const t = q.trim().toLowerCase()
  return rows.filter(
    (r) =>
      (tab === 'all' || (tab === 'clients' ? r.src === 'canvas' : r.src === 'e1')) &&
      (!t || (r.title + ' ' + r.kind + ' ' + r.who + ' ' + r.org).toLowerCase().includes(t)),
  )
}

// ---------- recaps being written ----------

/** A recap being written, kept for the whole team (ai_settings `deliverable_runs`, by the lead's email in lower case). */
export type RecapRun = { email: string; t0: string; by: string; name: string; call: string }

export function recapRunsFrom(value: unknown): RecapRun[] {
  const o = asObj(value)
  const out: RecapRun[] = []
  for (const [email, v] of Object.entries(o)) {
    const r = asObj(v)
    if (!email.includes('@') || !time(r.t0)) continue
    out.push({ email: lower(email), t0: str(r.t0), by: str(r.by), name: str(r.name) || email, call: str(r.call) })
  }
  return out
}

/** Whether a recap landed for a run: a row for its lead written since it started (a minute's slack for the clocks). */
export function landed(run: Pick<RecapRun, 'email' | 't0'>, recaps: Pick<RecapRow, 'run_id' | 'created_at'>[]): boolean {
  const t0 = time(run.t0)
  return recaps.some((x) => lower(x.run_id) === run.email && time(x.created_at) >= t0 - 60_000)
}

/** The runs still being written: not landed, and started less than 10 minutes ago (v148Running). */
export function liveRuns(runs: RecapRun[], recaps: Pick<RecapRow, 'run_id' | 'created_at'>[], now: number): RecapRun[] {
  return runs.filter((r) => now - time(r.t0) <= RECAP_WAIT_MS && !landed(r, recaps)).sort((a, b) => time(b.t0) - time(a.t0))
}

/** A run as a row of the list, on All and For clients (v148's v115DlRows wrapper); the search reads its client. */
export function runRows(runs: RecapRun[], tab: DlTab, q: string): DlRow[] {
  if (tab === 'catalyst') return []
  const t = q.trim().toLowerCase()
  return runs
    .filter((r) => !t || (r.name + ' meeting recap').toLowerCase().includes(t))
    .map((r) => ({ key: 'run:' + r.email, src: 'canvas' as const, title: RECAP_DOC, kind: RECAP_KIND, who: r.name, org: '', when: r.t0, url: '', href: '', folder: '' }))
}

/** The run list as written: this one first, those older than 10 minutes dropped. */
export function withRun(runs: RecapRun[], run: RecapRun, now: number): Record<string, Omit<RecapRun, 'email'>> {
  const out: Record<string, Omit<RecapRun, 'email'>> = {}
  for (const r of runs) if (now - time(r.t0) <= RECAP_WAIT_MS && r.email !== run.email) out[r.email] = { t0: r.t0, by: r.by, name: r.name, call: r.call }
  out[run.email] = { t0: run.t0, by: run.by, name: run.name, call: run.call }
  return out
}

// ---------- Make a deliverable ----------

/** "Nov 4" (the year when it is not this one) in a time zone, as v137D says a call's day. */
export function shortDay(iso: string, timeZone?: string, now = Date.now()): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const year = (x: Date) => x.toLocaleDateString('en-US', { year: 'numeric', timeZone })
  const opts: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric', timeZone }
  if (year(d) !== year(new Date(now))) opts.year = 'numeric'
  return d.toLocaleDateString('en-US', opts)
}

/** A call in the lists and the notes: its day, its title and how long it ran (v148CallLine). */
export function callLine(c: { title: string; minutes: number }, day: string): string {
  return [day, c.title || 'A call', c.minutes ? c.minutes + ' min' : ''].filter(Boolean).join(' · ')
}

/** A call the dialog offers: the team's name for it (else Fathom's), its people's emails in lower case, and the lead it
 * is filed under, when it is. */
export type MakeCall = { id: string; title: string; start: string; minutes: number; guests: { name: string; email: string }[]; filedTo: string }

const TEAM = /@aiparagonconsulting\.com$/i
const outside = (g: { email: string }) => !!g.email && !TEAM.test(g.email)

/** Recorded calls with someone from outside the team on them, newest first, 40 at most (v148Calls). */
export function clientCalls(calls: MakeCall[]): MakeCall[] {
  return calls
    .filter((c) => c.guests.some(outside))
    .sort((a, b) => time(b.start) - time(a.start))
    .slice(0, 40)
}

/** A lead's calls: one of its emails is among the people, and the call is not filed under another lead (v137CallsOf);
 * with no lead, the calls with that email on them (v148CallsFor). Newest first. */
export function callsFor(calls: MakeCall[], lead: { emails: string[] } | null, email = ''): MakeCall[] {
  const em = lead ? lead.emails.map(lower).filter(Boolean) : [lower(email)].filter(Boolean)
  if (!em.length) return []
  return calls
    .filter((c) => (!lead || !c.filedTo || em.includes(lower(c.filedTo))) && c.guests.some((g) => em.includes(lower(g.email))))
    .sort((a, b) => time(b.start) - time(a.start))
}

/** The lead on a call: the first person from outside the team who is a lead (v137LeadOfCall). */
export function leadOfCall<L extends { emails: string[] }>(c: MakeCall, leads: L[]): L | null {
  for (const g of c.guests.filter(outside)) {
    const e = lower(g.email)
    const l = leads.find((x) => x.emails.map(lower).includes(e))
    if (l) return l
  }
  return null
}

/** An inquiry: a landing page sign-up, or a contact HubSpot first saw in the last 14 days (v148SignLoad). */
export type Inquiry = {
  key: string
  kind: 'su' | 'hs'
  email: string
  name: string
  company: string
  title: string
  when: string
  /** the landing page (its slug) a sign-up came from */
  page: string
  /** a sign-up's answers, in words (v148Answers) */
  answers: string
}

/** A sign-up's answers as lines ("budget: 10k"), each cut to 300 characters (v148Answers). */
export function answersText(a: unknown): string {
  const o = asObj(a)
  return Object.keys(o)
    .map((k) => {
      const v = o[k]
      const t = Array.isArray(v) ? v.map(str).join(', ') : v && typeof v === 'object' ? JSON.stringify(v) : str(v)
      return t.trim() ? k.replace(/[_-]+/g, ' ') + ': ' + clip(t, 300) : ''
    })
    .filter(Boolean)
    .join('\n')
}

export function clip(s: string, n: number): string {
  const t = str(s).replace(/\s+/g, ' ').trim()
  return t.length > n ? t.slice(0, n - 1) + '…' : t
}

/**
 * The inquiries the dialog offers, newest first, 40 at most: the newest sign-ups, once per email, then the contacts
 * HubSpot first saw in the last 14 days that are not the team's and not a sign-up already.
 */
export function inquiriesOf(
  signups: { id: string; slug?: string | null; name?: string | null; email?: string | null; company?: string | null; job_title?: string | null; answers?: unknown; created_at?: string | null }[],
  contacts: { email?: string | null; first_name?: string | null; last_name?: string | null; company?: string | null; job_title?: string | null; first_seen?: string | null }[],
  now: number,
): Inquiry[] {
  const out: Inquiry[] = []
  const seen = new Set<string>()
  for (const s of signups) {
    const e = lower(s.email)
    if (!e || seen.has(e)) continue
    seen.add(e)
    out.push({
      key: 'su:' + s.id, kind: 'su', email: e, name: str(s.name).trim() || e, company: str(s.company), title: str(s.job_title), when: str(s.created_at),
      page: str(s.slug), answers: answersText(s.answers),
    })
  }
  const since = now - 14 * 864e5
  for (const c of contacts) {
    const e = lower(c.email)
    if (!e || seen.has(e) || TEAM.test(e) || !(time(c.first_seen) >= since)) continue
    seen.add(e)
    const name = [c.first_name, c.last_name].map(str).filter(Boolean).join(' ').trim() || e
    out.push({ key: 'hs:' + e, kind: 'hs', email: e, name, company: str(c.company), title: str(c.job_title), when: str(c.first_seen), page: '', answers: '' })
  }
  return out.sort((a, b) => time(b.when) - time(a.when)).slice(0, 40)
}

/** An inquiry in the dialog's list: who, the company, where it came from, the day. */
export function inquiryLine(s: Inquiry, day: string): string {
  return [s.name, s.company, s.kind === 'su' ? 'Sign-up' + (s.page ? ' on /go/' + s.page : '') : 'New in HubSpot', day].filter(Boolean).join(' · ')
}

/** What the run reads, in words (v148Reads). */
export function readsList(p: { call: string | null; signup: Pick<Inquiry, 'kind' | 'page' | 'answers'> | null; crm: boolean; lead: boolean }): string[] {
  const out: string[] = []
  if (p.call) out.push('The transcript of ' + p.call)
  out.push('Your notes, when you add some')
  if (p.signup && p.signup.kind === 'su') out.push('The sign-up' + (p.signup.page ? ' on /go/' + p.signup.page : '') + (p.signup.answers ? ' and its answers' : ''))
  if (p.crm) out.push('The CRM record in HubSpot')
  if (p.lead) out.push('The lead’s Catalyst documents, as background only (never quoted)')
  out.push('Your house rules')
  return out
}

/**
 * The notes a recap run sends (v148Go): the team's notes, the CRM record, the sign-up and its answers, then the call's
 * transcript, within 44,000 characters (the transcript is what gets cut).
 */
export function recapNotes(p: {
  note: string
  crm: Contact | null
  signup: Pick<Inquiry, 'kind' | 'page' | 'name' | 'title' | 'company' | 'answers'> | null
  call: { line: string; text: string } | null
}): string {
  const parts: string[] = []
  const note = str(p.note).trim()
  if (note) parts.push('NOTES FROM THE TEAM:\n' + note)
  if (p.crm) parts.push('CRM RECORD (HubSpot): ' + crmLine(p.crm))
  const s = p.signup
  if (s && s.kind === 'su') {
    parts.push(
      'LANDING PAGE SIGN-UP' + (s.page ? ' (/go/' + s.page + ')' : '') + ': ' + [s.name, s.title, s.company].filter(Boolean).join(' · ') + (s.answers ? '\n' + s.answers : ''),
    )
  }
  if (p.call && p.call.text) parts.push('CALL TRANSCRIPT (' + p.call.line + '):\n' + p.call.text)
  return parts.join('\n\n').slice(0, NOTE_BUDGET)
}

// ---------- a recap, read ----------

/** How many things the recap marks TO CONFIRM (or FILL IN) (v148Todo). */
export function todoCount(md: string): number {
  return (str(md).match(/\[TO CONFIRM[^\]]*\]|\[FILL IN[^\]]*\]/gi) || []).length
}

/** The recap without its H1 (the reader and the print show the title above it). */
export function bodyOf(md: string): string {
  return str(md).replace(/^#[ \t]+.+\n?/m, '')
}

/** Its title from its H1, the markdown marks taken out; else the one it had (v148Save). */
export function titleOf(md: string, fallback: string): string {
  const h1 = /^#[ \t]+(.+)$/m.exec(str(md))?.[1]
  const t = h1 ? h1.replace(/[*_`]/g, '').trim().slice(0, 200) : ''
  return t || fallback || RECAP_DOC
}

/** Copy: the recap as plain text, the markdown marks taken out (v148Plain). */
export function plainText(md: string): string {
  return str(md)
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((s) =>
      s
        .replace(/^#{1,6}\s+/, '')
        .replace(/^[*•]\s+/, '- ')
        .replace(/\*\*([^*]+)\*\*/g, '$1')
        .replace(/(^|[^*])\*([^*\n]+)\*/g, '$1$2'),
    )
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

/** A recap as the reader shows it. */
export type RecapView = {
  id: string
  title: string
  md: string
  createdAt: string
  status: 'draft' | 'ready'
  call: { title: string; date: string }
  edited: { at: string; by: string } | null
  ready: { at: string; by: string } | null
  /** its lead, when the dashboard knows it: its address word, name and company */
  leadId: string
  who: string
  org: string
}

export function recapView(o: { id: string; run_id: string; title?: string | null; created_at?: string | null; content_md?: string | null; data?: unknown }, lead: IdLead | null): RecapView {
  const d = asObj(o.data)
  const call = asObj(d.call)
  const ed = asObj(d.edited)
  const rd = asObj(d.ready)
  return {
    id: str(o.id),
    title: str(o.title).trim() || RECAP_DOC,
    md: str(o.content_md),
    createdAt: str(o.created_at),
    status: d.status === 'ready' ? 'ready' : 'draft',
    call: { title: str(call.title), date: str(call.date) },
    edited: ed.at || ed.by ? { at: str(ed.at), by: str(ed.by) } : null,
    ready: rd.at || rd.by ? { at: str(rd.at), by: str(rd.by) } : null,
    leadId: lead ? lead.id : '',
    who: (lead && leadName(lead)) || str(d.prospectName) || str(o.run_id),
    org: (lead && str(lead.company_name).trim()) || str(d.companyName),
  }
}

/** The line under the reader's title: the client, the company, the call it came from, when it was written, who edited
 * it. `day` says a date the way the page does. */
export function recapMeta(v: RecapView, day: (iso: string) => string): string {
  return [
    v.who,
    v.org,
    v.call.title ? 'From ' + v.call.title + (v.call.date && day(v.call.date) ? ' (' + day(v.call.date) + ')' : '') : '',
    v.createdAt ? 'Written ' + day(v.createdAt) : '',
    v.edited ? 'edited by ' + v.edited.by.split('@')[0] : '',
  ]
    .filter(Boolean)
    .join(' · ')
}

/** "1 thing", "3 things" */
export const things = (n: number) => n + ' ' + (n === 1 ? 'thing' : 'things')

/** The leads the dialog offers, by name, without the anonymizer's placeholder (v148Leads). */
export function makeLeads<L extends { email: string; name: string }>(leads: L[]): L[] {
  return leads.filter((l) => l.email && lower(l.email) !== PLACEHOLDER).sort((a, b) => a.name.localeCompare(b.name))
}

export const isPlaceholder = (email: string) => lower(email) === PLACEHOLDER
