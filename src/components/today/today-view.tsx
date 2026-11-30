'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  AlertTriangle, ArrowRight, ArrowUpRight, BookOpen, Check, ChevronDown, Clock, FileText, FlaskConical, History, Inbox, LayoutTemplate, Megaphone, MessageSquare,
  PenLine, Plus, Radar, Repeat, Rocket, Sparkles, Upload, User, Users,
} from 'lucide-react'
import { ItemIcon } from '@/components/approvals/item-icon'
import { useSkips } from '@/components/approvals/skips'
import { Chip, StatusPill, type Tone, postSeen } from '@/components/approvals/status'
import { CallQuestion } from '@/components/catalyst/call-question'
import { type Ask, StageQuestion, moveOnly, stillWriting } from '@/components/catalyst/stage-question'
import { useNow } from '@/components/ui/clock'
import { Dialog } from '@/components/ui/dialog'
import { dayText, longText, timeText, usDayText, useHydrated } from '@/components/ui/local-date'
import { toast } from '@/components/ui/toast'
import { type CallItem, type ClientItem, type CrmItem, type InboxItem, itemText } from '@/lib/catalyst/inbox'
import { stageOfKey } from '@/lib/catalyst/stages'
import { type LeadView, leadHref } from '@/lib/catalyst/view'
import type { Seen } from '@/lib/touchpoint/seen'
import {
  ATTENTION_EMPTY, ATTENTION_SHOWN, ATTENTION_TABS, type AttTab, FEED_CATS, FEED_SHOWN, type FeedCat, type FeedIcon, type FeedItem, type Go, type HomeLead,
  type HomePrefs, QUICK, QUICK_KEYS, QUICK_MAX, type QRow, type QuickIcon, type QuickKey, type RunLine, type TeamTask, agoShort, allRead, approvalWord,
  attentionLine, catName, clientNames, dayLabel, decisions, feed, homeTasks, initials, isUnread, issues, leadBy, leadChoices, movesThisWeek, movesWord, prefsOf, queue,
  quickKeys, quickPick, runCounts, runLines, stageName, taskCounts, tasksWord, unreadWord, whenShort, withQuick, withRead, ymdOf,
} from '@/lib/touchpoint/home'
import { hello, plural, waiting } from '@/lib/touchpoint/today'
import type { TodayData } from '@/lib/touchpoint/today-load'
import { ClientQuestion } from './client-question'
import { CrmQuestion } from './crm-question'
import { Card, OUT_TIP, linkBtn, out } from './cards'
import { TaskDialog } from './team-tasks'
import { TourButton } from './tour'

// Today, as Erica's homepage (v154Html): the greeting, four numbers, Catalyst's new clients and transcripts when there
// are any, one list of what needs attention (overdue tasks, agent issues, the decisions, then the rest of the week),
// the latest updates with read and unread, a quick start each person picks, the lead pipeline's latest moves and the
// agents' latest runs. The page reads its data again every 10 minutes while it is open.

const REFRESH_MS = 10 * 60_000

const card = 'min-w-0 overflow-hidden rounded-lg border border-line bg-panel shadow-card'
const head = 'flex items-start gap-2.5 px-5 pb-2.5 pt-[18px] max-[640px]:px-4'
const h2 = 'flex flex-wrap items-center gap-2 text-[17px] font-semibold text-ink'
const count = 'rounded-full bg-sunk px-2 py-px text-[12px] font-medium text-ink-2'
const lead = 'mt-0.5 text-[13px] text-ink-3'
const foot = 'flex flex-wrap items-center gap-2.5 border-t border-line px-5 py-3 text-[12.5px] text-ink-3 max-[640px]:px-4'
const empty = 'px-5 py-5 text-[13.5px] text-ink-2 max-[640px]:px-4'
const smallBtn = 'inline-flex shrink-0 items-center gap-1.5 rounded-sm border border-line bg-panel px-2.5 py-1.5 text-[13px] font-semibold text-ink hover:border-line-2'
const ICON_BOX: Record<Tone, string> = {
  bad: 'bg-bad-soft text-bad',
  warn: 'bg-warn-soft text-warn',
  gold: 'bg-accent-soft text-accent-text',
  info: 'bg-info-soft text-info',
  good: 'bg-good-soft text-good',
  purple: 'bg-purple-soft text-purple',
  soft: 'bg-sunk text-ink-2',
}
const IconBox = ({ tone, children }: { tone: Tone; children: React.ReactNode }) => (
  <span aria-hidden="true" className={`grid h-[34px] w-[34px] shrink-0 place-items-center rounded-[10px] ${ICON_BOX[tone]}`}>
    {children}
  </span>
)

/** Saves a piece of the person's own Today state; it outlives the click's own navigation. Nothing waits on it. */
function postToday(body: Record<string, unknown>): Promise<boolean> {
  return fetch('/api/today', { method: 'POST', keepalive: true, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
    .then((r) => r.ok)
    .catch(() => false)
}

/** The moment of a click (not the page's clock, which goes by the minute). */
const clickTime = () => Date.now()

type Local = { read: Record<string, number>; base: string | null; quick: QuickKey[] | null | undefined }
type Open = { kind: 'task'; task: TeamTask | null } | { kind: 'deliverable' } | { kind: 'doc' } | null

export function TodayView({ data, name }: { data: TodayData; name: string }) {
  const router = useRouter()
  const hydrated = useHydrated()
  const skips = useSkips()
  // the server's clock in UTC while the page hydrates, then the viewer's own
  const t = useNow(data.now)
  const tz = hydrated ? undefined : 'UTC'
  const d = new Date(t)
  const hour = hydrated ? d.getHours() : d.getUTCHours()
  const today = ymdOf(t, tz)

  useEffect(() => {
    const id = window.setInterval(() => router.refresh(), REFRESH_MS)
    // marks the page while its timer is set, so a test can wait for it before moving the clock on
    document.documentElement.dataset.todayRefresh = 'on'
    return () => {
      window.clearInterval(id)
      delete document.documentElement.dataset.todayRefresh
    }
  }, [router])

  // ---- the person's own: what they have read and their quick start (the server's copy, and what changed here since)
  const [local, setLocal] = useState<Local>({ read: {}, base: null, quick: undefined })
  const prefs: HomePrefs = useMemo(() => {
    const p = prefsOf(data.prefs, data.now)
    const base = local.base && Date.parse(local.base) > Date.parse(p.base) ? local.base : p.base
    const quick = local.quick === undefined ? p.quick : (local.quick ?? undefined)
    return { base, read: { ...p.read, ...local.read }, ...(quick ? { quick } : {}) }
  }, [data.prefs, data.now, local])

  // ---- who has opened what (the team's, and what was opened here since)
  const [opened, setOpened] = useState<Seen>({})
  const seen = useMemo(() => ({ ...data.approvals.seen, ...opened }), [data.approvals.seen, opened])
  const me = name.split('@')[0] || 'Someone'
  const markSeen = (key: string) => {
    const at = new Date(clickTime()).toISOString()
    setOpened((s) => ({ ...s, [key]: { by: me, at } }))
    postSeen(key)
  }

  const [tab, setTab] = useState<AttTab>('all')
  const [allAtt, setAllAtt] = useState(false)
  const [feedAll, setFeedAll] = useState(false)
  const [unreadOnly, setUnreadOnly] = useState(false)
  const [cat, setCat] = useState<FeedCat | ''>('')
  const [open, setOpen] = useState<Open>(null)
  const [ask, setAsk] = useState<Ask | null>(null)
  const [inboxOpen, setInboxOpen] = useState<InboxItem | null>(null)

  // ---- what needs attention
  const items = waiting(data.approvals.items, skips)
  const fmt = { long: (iso: string) => longText(iso, tz), time: (iso: string) => timeText(iso, tz) }
  const tasks = homeTasks(data.outs, data.tasks)
  const iss = issues({ runs: data.runs, outs: data.outs, failed: items.filter((x) => x.kind === 'failed'), hsLast: data.hsLast, now: t, tz })
  const dec = decisions(items, seen, t, fmt, (tag) => ('text' in tag ? tag.text : (tag.before ?? '') + dayText(tag.day, tz)))
  const Q = queue(tasks, iss, dec, today)
  const tc = taskCounts(tasks, today)

  // ---- the latest updates
  const leads: HomeLead[] = useMemo(() => data.leads.map((l) => ({ id: l.id, emails: l.emails.map((e) => e.trim().toLowerCase()), name: l.name, company: l.company })), [data.leads])
  const F = feed({
    moves: data.moves, docs: data.docs, calls: data.calls, contacts: data.contacts, intel: data.approvals.feed.intel, ads: data.approvals.feed.ads,
    drafts: data.approvals.feed.drafts, campaigns: data.approvals.feed.campaigns, signups: data.signups, kb: data.kb, runs: data.runs, leads, stages: data.stages,
    legacy: out, now: t,
  })
  const unread = F.filter((i) => isUnread(i, prefs))

  const readUpdate = (key: string) => {
    const now = clickTime()
    setLocal((l) => ({ ...l, read: withRead({ base: '', read: l.read }, key, now).read }))
    void postToday({ op: 'read', key })
  }
  const markAllRead = () => {
    const now = clickTime()
    setLocal((l) => ({ ...l, ...allRead({ base: '', read: {} }, now) }))
    setUnreadOnly(false)
    toast('Marked all read')
    void postToday({ op: 'allRead' }).then((ok) => {
      if (!ok) toast('Could not save that for next time. It is marked read on this page.', 'warn')
    })
  }
  const saveQuick = (keys: QuickKey[] | null) => {
    setLocal((l) => ({ ...l, quick: withQuick({ base: '', read: {} }, keys).quick ?? null }))
    void postToday({ op: 'quick', keys }).then((ok) => {
      if (!ok) toast('Could not save your quick start for next time.', 'warn')
    })
  }

  const scrollTo = (id: string) => window.setTimeout(() => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 30)

  // Run a deliverable: the board's run question, without a move (v136Ask(email, stage, false))
  const askFor = (l: LeadView, stage: string) => {
    if (stillWriting(l) || moveOnly(l, data.stages.find((s) => s.key === stage), false)) return
    setAsk({ lead: l, stage, move: false })
  }

  const callLead = inboxOpen?.kind === 'call' ? data.inbox.leads.find((l) => l.id === (inboxOpen as CallItem).leadId) : null
  const mv = movesThisWeek(data.moves, t)
  const ap = dec.length

  return (
    <div data-testid="today">
      <header className="mb-5 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div className="min-w-0">
          <p className="text-[12px] font-semibold uppercase tracking-[0.1em] text-accent-text" data-testid="today-date">
            Touchpoint · {longText(d.toISOString(), tz)}
          </p>
          <h1 className="mt-1 break-words font-display text-[34px] font-semibold leading-tight text-ink sm:text-[38px]">{hello(hour, name)}</h1>
          <p className="mt-1.5 text-[15px] leading-relaxed text-ink-2" data-testid="today-need">
            {attentionLine(Q.all.length + data.inbox.items.length)}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <TourButton />
          <button
            type="button"
            onClick={() => setOpen({ kind: 'task', task: null })}
            className="inline-flex items-center gap-2 rounded-md border border-line bg-panel px-3.5 py-2.5 text-[14.5px] font-semibold text-ink hover:border-line-2"
          >
            <Plus size={17} aria-hidden="true" />
            New task
          </button>
          <Link href="/approvals" className="inline-flex items-center gap-2 rounded-md bg-action px-4 py-2.5 text-[14.5px] font-semibold text-action-ink shadow-card hover:bg-action-hover">
            <Check size={17} aria-hidden="true" />
            Review approvals
          </Link>
        </div>
      </header>

      <div className="mb-[18px] grid grid-cols-2 gap-2.5 min-[641px]:gap-3.5 min-[1181px]:grid-cols-4" data-testid="tiles">
        <Tile first icon={Check} k="Awaiting your decision" n={ap} label={approvalWord(ap)} href="/approvals">
          Briefs, ads, leads and replies
        </Tile>
        <Tile icon={Clock} k="Keep work moving" n={tc.open} label={tasksWord(tc.open)} href="/tasks">
          <span className={tc.over ? 'text-bad' : ''}>{tc.over} overdue</span> · {tc.today} due today
        </Tile>
        <Tile icon={Users} k="Client relationships" n={mv} label={movesWord(mv)} onClick={() => scrollTo('today-moves')}>
          In the last 7 days. See who moved
        </Tile>
        <Tile
          icon={Inbox}
          k="Since your last visit"
          n={unread.length}
          label={unreadWord(unread.length)}
          onClick={() => {
            setUnreadOnly(true)
            scrollTo('today-feed')
          }}
        >
          Contacts, calls, files and documents
        </Tile>
      </div>

      {data.inbox.items.length ? (
        <div className="mb-[18px]">
          <CatalystCard data={data} tz={tz} onOpen={setInboxOpen} />
        </div>
      ) : null}

      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-[18px] min-[1081px]:grid-cols-[minmax(0,1fr)_minmax(0,340px)]">
        <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-[18px]">
          <Attention
            Q={Q}
            error={data.approvals.error}
            tab={tab}
            all={allAtt}
            onTab={(x) => {
              setTab(x)
              setAllAtt(false)
            }}
            onAll={() => setAllAtt((v) => !v)}
            onSeen={markSeen}
            onTask={(id) => {
              const task = data.tasks.find((x) => x.id === id)
              if (task) setOpen({ kind: 'task', task })
            }}
          />
          <Feed
            F={F}
            prefs={prefs}
            unread={unread.length}
            missing={data.missing}
            all={feedAll}
            unreadOnly={unreadOnly}
            cat={cat}
            now={t}
            tz={tz}
            onAll={() => setFeedAll((v) => !v)}
            onUnreadOnly={setUnreadOnly}
            onCat={setCat}
            onRead={readUpdate}
            onAllRead={markAllRead}
          />
        </div>
        <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-[18px]">
          <QuickStart keys={quickKeys(prefs)} onOpen={(k) => setOpen({ kind: k } as Open)} onNewTask={() => setOpen({ kind: 'task', task: null })} onSave={saveQuick} />
          <Moves data={data} leads={leads} now={t} />
          <RunsCard R={runLines(data.runs, data.outs, data.catRuns, data.stages)} now={t} tz={tz} />
        </div>
      </div>

      {open?.kind === 'task' ? (
        <TaskDialog key={open.task?.id ?? 'new'} task={open.task} clients={clientNames(data.leads)} today={today} onClose={() => setOpen(null)} />
      ) : null}
      {open?.kind === 'deliverable' ? (
        <DeliverableDialog
          data={data}
          onClose={() => setOpen(null)}
          onPick={(l, stage) => {
            setOpen(null)
            askFor(l, stage)
          }}
        />
      ) : null}
      {open?.kind === 'doc' ? <AddDocDialog leads={data.leads} onClose={() => setOpen(null)} /> : null}
      {ask ? <StageQuestion key={ask.lead.id + ':' + ask.stage} ask={ask} stages={data.stages} rec={data.recs.find((r) => r.key === ask.stage)} onClose={() => setAsk(null)} /> : null}

      {inboxOpen?.kind === 'client' ? <ClientQuestion item={inboxOpen as ClientItem} research={stageOfKey('research', data.names)} onClose={() => setInboxOpen(null)} /> : null}
      {inboxOpen?.kind === 'crm' ? <CrmQuestion item={inboxOpen as CrmItem} research={stageOfKey('research', data.names)} onClose={() => setInboxOpen(null)} /> : null}
      {inboxOpen?.kind === 'call' && callLead ? (
        <CallQuestion
          lead={callLead}
          stages={data.stages}
          call={{ id: inboxOpen.id, title: inboxOpen.title, start: inboxOpen.start, minutes: inboxOpen.minutes, stage: '', who: '', summary: '' }}
          onClose={() => setInboxOpen(null)}
          onDone={() => {}}
        />
      ) : null}
    </div>
  )
}

// ---------- the four numbers (v154Tiles) ----------

function Tile({
  first,
  icon: I,
  k,
  n,
  label,
  href,
  onClick,
  children,
}: {
  first?: boolean
  icon: typeof Check
  k: string
  n: number
  label: string
  href?: string
  onClick?: () => void
  children: React.ReactNode
}) {
  const cls = `flex min-w-0 flex-col gap-1.5 rounded-lg border border-line bg-panel p-[13px] text-left shadow-card hover:border-line-2 min-[641px]:px-[18px] min-[641px]:py-4 ${first ? 'border-t-[3px] border-t-accent' : ''}`
  const body = (
    <>
      <span className="flex items-center gap-1.5 text-[13px] text-ink-2">
        <I size={15} aria-hidden="true" className="shrink-0 text-accent" />
        {k}
      </span>
      <span className="flex flex-wrap items-baseline gap-x-2">
        <b className="font-display text-[28px] font-medium leading-[1.05] text-ink min-[641px]:text-[34px]" data-testid="tile-n">
          {n}
        </b>
        <span className="text-[15px] text-ink">{label}</span>
      </span>
      <small className="text-[12.5px] text-ink-3">{children}</small>
    </>
  )
  return href ? (
    <Link href={href} className={cls} data-testid="tile">
      {body}
    </Link>
  ) : (
    <button type="button" onClick={onClick} className={cls} data-testid="tile">
      {body}
    </button>
  )
}

// ---------- Catalyst · Before your next meetings (v137TodayCard) ----------

const INBOX_SHOWN = 4

/** New clients from HubSpot, new transcripts and new contacts on calls, each with its question. */
function CatalystCard({ data, tz, onOpen }: { data: TodayData; tz: string | undefined; onOpen: (x: InboxItem) => void }) {
  const [all, setAll] = useState(false)
  const items = data.inbox.items
  const shown = all ? items : items.slice(0, INBOX_SHOWN)
  return (
    <Card w={3} title="Catalyst · Before your next meetings" testid="catalyst-inbox">
      <ul className="grid gap-1">
        {shown.map((x) => {
          const t = itemText(x, data.stages, x.kind !== 'crm' ? usDayText(x.at, tz) : '')
          return (
            <li key={x.key} className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-md px-2.5 py-2 hover:bg-sunk/60" data-testid="inbox-item" data-key={x.key}>
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-md bg-sunk text-ink-2">
                {x.kind === 'crm' ? <User size={17} aria-hidden="true" /> : <MessageSquare size={17} aria-hidden="true" />}
              </span>
              <span className="min-w-0 flex-[1_1_240px]">
                <b className="block text-[14.5px] font-semibold text-ink">{t.t}</b>
                <small className="block text-[13px] text-ink-3">{t.s}</small>
              </span>
              <button
                type="button"
                onClick={() => onOpen(x)}
                className="ml-auto inline-flex shrink-0 items-center gap-1.5 rounded-sm bg-action px-3 py-1.5 text-[13.5px] font-semibold text-action-ink hover:bg-action-hover"
              >
                {t.b}
              </button>
            </li>
          )
        })}
      </ul>
      {items.length > INBOX_SHOWN ? (
        <div className="mt-2 border-t border-line pt-2">
          <button type="button" aria-expanded={all} onClick={() => setAll((v) => !v)} className={linkBtn}>
            {all ? 'Show fewer' : `Show ${items.length - INBOX_SHOWN} more`}
            <ChevronDown size={15} aria-hidden="true" className={all ? 'rotate-180' : ''} />
          </button>
        </div>
      ) : null}
    </Card>
  )
}

// ---------- Needs your attention (v154Attention) ----------

/** A row's way in: a page here, a page still in the current dashboard, or a team task's own window. */
function GoButton({ go, label, onClick, onTask }: { go: Go; label: string; onClick?: () => void; onTask: (id: string) => void }) {
  if ('task' in go) {
    return (
      <button type="button" className={smallBtn} onClick={() => onTask(go.task)}>
        {label}
        <ArrowRight size={15} aria-hidden="true" />
      </button>
    )
  }
  if (go.out) {
    return (
      <a href={go.href} className={smallBtn} title={OUT_TIP} onClick={onClick}>
        {label}
        <ArrowUpRight size={15} aria-hidden="true" />
      </a>
    )
  }
  return (
    <Link href={go.href} className={smallBtn} onClick={onClick}>
      {label}
      <ArrowRight size={15} aria-hidden="true" />
    </Link>
  )
}

function Attention({
  Q,
  error,
  tab,
  all,
  onTab,
  onAll,
  onSeen,
  onTask,
}: {
  Q: ReturnType<typeof queue>
  error: string | null
  tab: AttTab
  all: boolean
  onTab: (t: AttTab) => void
  onAll: () => void
  onSeen: (key: string) => void
  onTask: (id: string) => void
}) {
  const list = Q[tab]
  const shown = all ? list : list.slice(0, ATTENTION_SHOWN)
  const row = (x: QRow) => (
    <li key={x.key} className="flex min-w-0 flex-wrap items-center gap-3 border-b border-line py-[13px] last:border-b-0" data-testid="att-row" data-key={x.key}>
      <IconBox tone={x.tone}>{x.icon === 'clock' ? <Clock size={18} /> : x.icon === 'alert' ? <AlertTriangle size={18} /> : <ItemIcon icon={x.icon} size={18} />}</IconBox>
      <div className="min-w-0 flex-[1_1_220px]">
        <b className="block text-[14.5px] font-semibold text-ink [overflow-wrap:anywhere]">{x.title}</b>
        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1.5 text-[12.5px] text-ink-3" data-testid="att-meta">
          {x.chip ? <Chip tone={x.chip.tone}>{x.chip.text}</Chip> : null}
          {x.status ? <StatusPill status={x.status} small /> : null}
          <span className="[overflow-wrap:anywhere]">{x.sub}</span>
        </div>
      </div>
      <span className="max-[640px]:ml-[46px]">
        <GoButton go={x.go} label={x.btn} onClick={x.seen ? () => onSeen(x.seen!) : undefined} onTask={onTask} />
      </span>
    </li>
  )
  return (
    <section className={card} aria-labelledby="att-h" data-testid="attention">
      <div className={head}>
        <IconBox tone="gold">
          <Inbox size={18} />
        </IconBox>
        <div>
          <h2 id="att-h" className={h2}>
            Needs your attention{' '}
            <span className={count} data-testid="att-n">
              {Q.all.length}
            </span>
          </h2>
          <p className={lead}>Overdue work and blockers first. Then, decisions.</p>
        </div>
      </div>
      <div role="group" aria-label="What needs your attention" className="flex flex-wrap gap-1 border-b border-line px-5 pb-2.5 max-[640px]:px-4">
        {ATTENTION_TABS.map(([k, label]) => (
          <button
            key={k}
            type="button"
            aria-pressed={tab === k}
            onClick={() => onTab(k)}
            className={`border-b-2 px-2 py-1.5 text-[13px] ${tab === k ? 'border-ink font-semibold text-ink' : 'border-transparent text-ink-2 hover:text-ink'}`}
          >
            {label}
            <small className="ml-1 font-normal text-ink-3">{Q[k].length}</small>
          </button>
        ))}
      </div>
      {error ? <p className="px-5 pt-3 text-[13px] text-bad max-[640px]:px-4">Could not read everything waiting: {error}</p> : null}
      {list.length ? <ul className="px-5 py-0.5 max-[640px]:px-4">{shown.map(row)}</ul> : <p className={empty}>{ATTENTION_EMPTY[tab]}</p>}
      <div className={foot}>
        {list.length > ATTENTION_SHOWN ? (
          <button type="button" className={linkBtn} aria-expanded={all} onClick={onAll}>
            {all ? 'Show fewer' : 'View all ' + plural(list.length, 'item')}
            <ArrowRight size={15} aria-hidden="true" />
          </button>
        ) : null}
        <span className="grow" />
        <span>Opening an item does not finish the work.</span>
      </div>
    </section>
  )
}

// ---------- Latest updates (v154FeedHtml) ----------

const FEED_ICON: Record<FeedIcon, typeof Users> = {
  users: Users, file: FileText, msg: MessageSquare, user: User, radar: Radar, megaphone: Megaphone, pen: PenLine, rocket: Rocket, book: BookOpen, history: History,
}

function Feed({
  F,
  prefs,
  unread,
  missing,
  all,
  unreadOnly,
  cat,
  now,
  tz,
  onAll,
  onUnreadOnly,
  onCat,
  onRead,
  onAllRead,
}: {
  F: FeedItem[]
  prefs: HomePrefs
  unread: number
  missing: string[]
  all: boolean
  unreadOnly: boolean
  cat: FeedCat | ''
  now: number
  tz: string | undefined
  onAll: () => void
  onUnreadOnly: (v: boolean) => void
  onCat: (c: FeedCat | '') => void
  onRead: (key: string) => void
  onAllRead: () => void
}) {
  let list = unreadOnly ? F.filter((i) => isUnread(i, prefs)) : F
  if (cat) list = list.filter((i) => i.cat === cat)
  const shown = all ? list : list.slice(0, FEED_SHOWN)
  // grouped by day: Today, Yesterday, then the day itself
  const days: { day: string; items: FeedItem[] }[] = []
  for (const i of shown) {
    const day = dayLabel(i.at, now, tz)
    if (days.length && days[days.length - 1].day === day) days[days.length - 1].items.push(i)
    else days.push({ day, items: [i] })
  }
  const seg = (on: boolean) => `px-3 py-1.5 text-[12.5px] ${on ? 'bg-sunk font-semibold text-ink' : 'bg-panel text-ink-2 hover:text-ink'}`
  const rowCls = 'relative flex w-full items-start gap-3 border-b border-line px-5 py-[13px] text-left hover:bg-sunk max-[640px]:px-4'
  return (
    <section className={card} id="today-feed" aria-labelledby="feed-h" data-testid="feed">
      <div className={head}>
        <div>
          <h2 id="feed-h" className={h2}>
            Latest updates{' '}
            <span className={count} data-testid="feed-unread">
              {unread} unread
            </span>
          </h2>
          <p className={lead}>What changed, where it happened, and a direct way in.</p>
        </div>
        <span className="grow" />
        {unread ? (
          <button type="button" className={linkBtn + ' shrink-0 whitespace-nowrap'} onClick={onAllRead}>
            Mark all read
          </button>
        ) : null}
      </div>
      <div className="flex flex-wrap items-center gap-2.5 border-b border-line px-5 pb-3 max-[640px]:px-4">
        <div role="group" aria-label="Which updates" className="inline-flex overflow-hidden rounded-[9px] border border-line">
          <button type="button" aria-pressed={!unreadOnly} className={seg(!unreadOnly)} onClick={() => onUnreadOnly(false)}>
            All updates
          </button>
          <button type="button" aria-pressed={unreadOnly} className={seg(unreadOnly) + ' border-l border-line'} onClick={() => onUnreadOnly(true)}>
            Unread {unread}
          </button>
        </div>
        <select
          aria-label="Category"
          value={cat}
          onChange={(e) => onCat(e.target.value as FeedCat | '')}
          className="max-w-full rounded-sm border border-line bg-panel px-2.5 py-1.5 text-[13px] text-ink min-[641px]:ml-auto min-[641px]:max-w-[220px]"
        >
          <option value="">All categories</option>
          {FEED_CATS.map(([k, label]) => (
            <option key={k} value={k}>
              {label}
            </option>
          ))}
        </select>
      </div>
      {missing.length ? (
        <p role="status" className={empty + ' text-warn'} data-testid="feed-missing">
          Could not load the {missing.join(', ')}. The rest is below.
        </p>
      ) : null}
      {days.length ? (
        days.map((g) => (
          <div key={g.day} role="group" aria-label={g.day}>
            <div className="px-5 pb-0.5 pt-3.5 text-[11.5px] font-semibold uppercase tracking-[0.06em] text-ink-3 max-[640px]:px-4" data-testid="feed-day">
              {g.day}
            </div>
            {g.items.map((i) => {
              const un = isUnread(i, prefs)
              const I = FEED_ICON[i.icon]
              const body = (
                <>
                  {un ? <i role="img" aria-label="Unread" className="absolute left-2 top-6 h-1.5 w-1.5 rounded-full bg-info" /> : null}
                  <IconBox tone={i.status?.[0] === 'bad' ? 'bad' : 'info'}>
                    <I size={17} />
                  </IconBox>
                  <span className="min-w-0 grow">
                    <b className={`block text-[14.5px] [overflow-wrap:anywhere] ${un ? 'font-semibold text-ink' : 'font-medium text-ink-2'}`}>{i.title}</b>
                    {i.sub ? <span className="mt-0.5 block text-[13px] text-ink-2 [overflow-wrap:anywhere]">{i.sub}</span> : null}
                    <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1.5">
                      <Chip tone="soft">{i.prod}</Chip>
                      <Chip tone="soft">{catName(i.cat)}</Chip>
                      {i.status ? <Chip tone={i.status[0]}>{i.status[1]}</Chip> : null}
                    </span>
                  </span>
                  <span className="shrink-0 whitespace-nowrap text-[12px] text-ink-3">{agoShort(i.at, now)}</span>
                </>
              )
              const go = i.go as Exclude<Go, { task: string }>
              return go.out ? (
                <a key={i.key} href={go.href} title={OUT_TIP} className={rowCls} data-testid="update" data-key={i.key} data-unread={un} onClick={() => onRead(i.key)}>
                  {body}
                </a>
              ) : (
                <Link key={i.key} href={go.href} className={rowCls} data-testid="update" data-key={i.key} data-unread={un} onClick={() => onRead(i.key)}>
                  {body}
                </Link>
              )
            })}
          </div>
        ))
      ) : (
        <p className={empty} data-testid="feed-empty">
          {unreadOnly ? 'Nothing unread.' : cat ? 'Nothing in this category in the last 30 days.' : 'No updates in the last 30 days.'}
        </p>
      )}
      <div className={foot}>
        {list.length > FEED_SHOWN ? (
          <button type="button" className={linkBtn} aria-expanded={all} onClick={onAll}>
            {all ? 'Show fewer' : 'View all updates'}
            <ArrowRight size={15} aria-hidden="true" />
          </button>
        ) : null}
        <span className="grow" />
        <span>{plural(F.length, 'update')} in the last 30 days</span>
      </div>
    </section>
  )
}

// ---------- Quick start, as the person picks it (v154QuickHtml) ----------

const QUICK_ICON: Record<QuickIcon, typeof Users> = {
  users: Users, file: FileText, rocket: Rocket, upload: Upload, msg: MessageSquare, check: Check, repeat: Repeat, layers: LayoutTemplate, flask: FlaskConical,
}

function QuickStart({
  keys,
  onOpen,
  onNewTask,
  onSave,
}: {
  keys: QuickKey[]
  onOpen: (k: 'deliverable' | 'doc') => void
  onNewTask: () => void
  onSave: (keys: QuickKey[] | null) => void
}) {
  const [edit, setEdit] = useState<Record<string, boolean> | null>(null)
  const [msg, setMsg] = useState('')
  const kicker = 'text-[12px] font-semibold uppercase tracking-[0.1em] text-ink-3'
  if (edit) {
    const save = () => {
      const pick = quickPick(QUICK_KEYS.filter((k) => edit[k]))
      if (!pick.ok) return setMsg(pick.error)
      onSave(pick.keys)
      setEdit(null)
      toast('Quick start saved')
    }
    return (
      <section className={card} aria-label="Quick start" data-testid="quick-start">
        <div className={head}>
          <div>
            <h2 className={kicker}>Quick start</h2>
            <p className={lead}>Pick up to {QUICK_MAX}. Saved for you.</p>
          </div>
        </div>
        <div className="grid gap-1.5 px-[18px] pb-4 pt-1">
          {QUICK_KEYS.map((k) => (
            <label key={k} className="flex items-center gap-2.5 py-1 text-[13.5px] text-ink">
              <input type="checkbox" className="h-4 w-4 accent-[var(--color-action)]" checked={!!edit[k]} onChange={(e) => setEdit({ ...edit, [k]: e.target.checked })} />
              {QUICK[k].label}
            </label>
          ))}
          <p role="status" aria-live="polite" className="min-h-5 text-[13.5px] font-semibold text-bad" data-testid="quick-msg">
            {msg}
          </p>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <button type="button" className="rounded-sm bg-action px-3 py-1.5 text-[13.5px] font-semibold text-action-ink hover:bg-action-hover" onClick={save}>
              Save
            </button>
            <button type="button" className={smallBtn} onClick={() => setEdit(null)}>
              Cancel
            </button>
            <button
              type="button"
              className={linkBtn}
              onClick={() => {
                onSave(null)
                setEdit(null)
              }}
            >
              Use the usual ones
            </button>
          </div>
        </div>
      </section>
    )
  }
  const item = 'flex min-w-0 items-center gap-3 rounded-md border border-transparent bg-sunk px-3.5 py-3 text-left text-ink hover:border-line-2'
  return (
    <section className={card} aria-label="Quick start" data-testid="quick-start">
      <div className={head + ' items-center'}>
        <h2 className={kicker}>Quick start</h2>
        <span className="grow" />
        <button
          type="button"
          className={linkBtn}
          aria-label="Customize quick start"
          onClick={() => {
            setMsg('')
            setEdit(Object.fromEntries(keys.map((k) => [k, true])))
          }}
        >
          Customize
        </button>
      </div>
      <div className="grid gap-2 px-4 pb-4 pt-1">
        {keys.map((k) => {
          const q = QUICK[k]
          const I = QUICK_ICON[q.icon]
          const body = (
            <>
              <span className="grid h-[34px] w-[34px] shrink-0 place-items-center rounded-[10px] bg-panel text-accent-text">
                <I size={18} aria-hidden="true" />
              </span>
              <span className="min-w-0">
                <b className="block text-[14px] font-semibold">{q.label}</b>
                <small className="block text-[12px] text-ink-3">{q.sub}</small>
              </span>
            </>
          )
          if ('href' in q.go) {
            return (
              <Link key={k} href={q.go.href} className={item} data-testid="quick" data-q={k}>
                {body}
              </Link>
            )
          }
          if ('legacy' in q.go) {
            return (
              <a key={k} href={out(q.go.legacy)} title={OUT_TIP} className={item} data-testid="quick" data-q={k}>
                {body}
                <ArrowUpRight size={15} aria-hidden="true" className="ml-auto shrink-0 text-ink-3" />
              </a>
            )
          }
          const what = q.go.open
          return (
            <button key={k} type="button" className={item} data-testid="quick" data-q={k} onClick={() => (what === 'task' ? onNewTask() : onOpen(what))}>
              {body}
            </button>
          )
        })}
      </div>
    </section>
  )
}

// ---------- Pipeline changes (v154MovesHtml) ----------

function Moves({ data, leads, now }: { data: TodayData; leads: HomeLead[]; now: number }) {
  const M = data.moves.slice(0, 3)
  return (
    <section className={card} id="today-moves" aria-labelledby="moves-h" data-testid="moves">
      <div className={head}>
        <div>
          <h2 id="moves-h" className={h2}>
            Pipeline changes
          </h2>
          <p className={lead}>Recent moves and where each lead is now</p>
        </div>
        <span className="grow" />
        <Chip tone="soft">{data.moves.length}</Chip>
      </div>
      {M.length ? (
        <ul className="px-5 py-0.5 max-[640px]:px-4">
          {M.map((m) => {
            const l = leadBy(leads, m.email)
            const who = l?.name || m.name || m.email.trim().toLowerCase()
            const company = l?.company || m.company
            return (
              <li key={m.at + m.email} className="border-b border-line last:border-b-0">
                <Link href={l ? leadHref(l.id) : '/lead-pipeline'} className="flex w-full gap-[11px] py-3 text-left hover:bg-sunk/60" data-testid="move">
                  <span aria-hidden="true" className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-sunk text-[11.5px] font-semibold text-ink-2">
                    {initials(who)}
                  </span>
                  <span className="min-w-0 grow">
                    <b className="block text-[14px] font-semibold text-ink [overflow-wrap:anywhere]">{who}</b>
                    <small className="block text-[12.5px] text-ink-3 [overflow-wrap:anywhere]">{company || m.email.trim().toLowerCase()}</small>
                    <span className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[12px] text-ink-3">
                      {m.from ? (
                        <>
                          <Chip tone="soft">{stageName(data.stages, m.from)}</Chip>→
                        </>
                      ) : null}
                      <Chip tone="good">{stageName(data.stages, m.to)}</Chip>
                    </span>
                  </span>
                  <span className="shrink-0 whitespace-nowrap text-[12px] text-ink-3">{agoShort(m.at, now)}</span>
                </Link>
              </li>
            )
          })}
        </ul>
      ) : (
        <p className={empty}>No moves yet. When a lead moves to another stage on the Lead pipeline, it shows here.</p>
      )}
      <div className={foot}>
        <Link href="/lead-pipeline" className={linkBtn}>
          Open lead pipeline
          <ArrowRight size={15} aria-hidden="true" />
        </Link>
      </div>
    </section>
  )
}

// ---------- Recent agent runs (v154RunsHtml) ----------

const RUN_PILL = { done: ['good', 'Done'], run: ['info', 'Running'], bad: ['bad', 'Needs attention'] } as const

function RunsCard({ R, now, tz }: { R: RunLine[]; now: number; tz: string | undefined }) {
  const n = runCounts(R)
  return (
    <section className={card} aria-labelledby="runs-h" data-testid="runs">
      <div className={head}>
        <div>
          <h2 id="runs-h" className={h2}>
            Recent agent runs
          </h2>
          <p className={lead}>Status, output, and anything to resolve</p>
        </div>
        <span className="grow" />
        <Link href="/runs" className={linkBtn + ' shrink-0 whitespace-nowrap'}>
          All runs
          <ArrowRight size={15} aria-hidden="true" />
        </Link>
      </div>
      {R.length ? (
        <ul className="px-5 py-0.5 max-[640px]:px-4">
          {R.slice(0, 5).map((r) => {
            const [tone, word] = RUN_PILL[r.st]
            const go = r.go as { href: string }
            return (
              <li key={r.key} className="border-b border-line last:border-b-0">
                <Link href={go.href} className="flex items-center gap-[11px] py-[11px] hover:bg-sunk/60" data-testid="run">
                  <IconBox tone={r.st === 'bad' ? 'bad' : r.st === 'run' ? 'info' : 'good'}>{r.st === 'bad' ? <AlertTriangle size={16} /> : <Sparkles size={16} />}</IconBox>
                  <span className="min-w-0 grow">
                    <b className="block text-[14px] font-semibold text-ink">{r.name}</b>
                    <small className="block text-[12.5px] text-ink-3 [overflow-wrap:anywhere]">
                      {whenShort(r.at, now, tz)} · {r.line}
                    </small>
                  </span>
                  <span className={`shrink-0 rounded-full px-2 py-0.5 text-[12px] font-semibold ${ICON_BOX[tone]}`}>{word}</span>
                </Link>
              </li>
            )
          })}
        </ul>
      ) : (
        <p className={empty}>Agent runs show up here as they finish.</p>
      )}
      <div className={foot}>
        <span data-testid="run-counts">
          {n.done} completed · {n.run} running · {n.bad} need attention
        </span>
      </div>
    </section>
  )
}

// ---------- Run a deliverable, Add a client document (v154Deliv, v154AddDoc) ----------

const dlgBtn = 'rounded-sm px-3.5 py-2 text-[14px] font-semibold'
const field = 'mt-1 block w-full rounded-sm border border-line bg-panel px-3 py-2 text-[14.5px] font-normal text-ink'
const leadOption = (l: LeadView) => l.name + (l.company ? ' · ' + l.company : '')

/** Run a deliverable: a client and a stage's document, then the board's run question without a move. */
function DeliverableDialog({ data, onClose, onPick }: { data: TodayData; onClose: () => void; onPick: (lead: LeadView, stage: string) => void }) {
  const L = leadChoices(data.leads)
  const S = data.stages.filter((s) => s.agent && !s.norun)
  const [lead, setLead] = useState(L[0]?.id ?? '')
  const [doc, setDoc] = useState(S[0] ? 's:' + S[0].key : 'recap')
  const newLead = (
    <Link href="/lead-pipeline?run=new" className={dlgBtn + ' bg-action text-action-ink hover:bg-action-hover'}>
      Run a new lead
    </Link>
  )
  if (!L.length) {
    return (
      <Dialog open onClose={onClose} kicker="Catalyst · Client documents" title="Run a deliverable" width={520} footer={newLead}>
        <p className="text-[14.5px] text-ink-2">No clients on the Lead pipeline yet.</p>
      </Dialog>
    )
  }
  const recap = doc === 'recap'
  return (
    <Dialog
      open
      onClose={onClose}
      kicker="Catalyst · Client documents"
      title="Run a deliverable"
      width={520}
      footer={
        <>
          <button type="button" className={dlgBtn + ' text-ink-2 hover:bg-sunk hover:text-ink'} onClick={onClose}>
            Cancel
          </button>
          {recap ? (
            <a href={out('deliverables')} title={OUT_TIP} className={dlgBtn + ' inline-flex items-center gap-1.5 bg-action text-action-ink hover:bg-action-hover'}>
              Continue
              <ArrowUpRight size={15} aria-hidden="true" />
            </a>
          ) : (
            <button
              type="button"
              className={dlgBtn + ' inline-flex items-center gap-1.5 bg-action text-action-ink hover:bg-action-hover'}
              onClick={() => {
                const l = L.find((x) => x.id === lead)
                if (l) onPick(l, doc.slice(2))
              }}
            >
              Continue
              <ArrowRight size={15} aria-hidden="true" />
            </button>
          )}
        </>
      }
    >
      <p className="mb-3 text-[14.5px] text-ink-2">Choose the client and the document. Catalyst asks before it runs anything, and shows what it will read.</p>
      <label className="mb-3 block text-[13px] font-semibold text-ink">
        Client
        <select className={field} value={lead} onChange={(e) => setLead(e.target.value)}>
          {L.map((l) => (
            <option key={l.id} value={l.id}>
              {leadOption(l)}
            </option>
          ))}
        </select>
      </label>
      <label className="mb-3 block text-[13px] font-semibold text-ink">
        Document
        <select className={field} value={doc} onChange={(e) => setDoc(e.target.value)}>
          {S.map((s) => (
            <option key={s.key} value={'s:' + s.key}>
              {s.doc + ' · ' + s.name}
            </option>
          ))}
          <option value="recap">Meeting recap and next steps · Canvas</option>
        </select>
      </label>
      {recap ? (
        <p className="mb-2 text-[13px] text-ink-3" data-testid="recap-note">
          Meeting recaps are still written in the current dashboard: Continue opens Deliverables there, where Make a deliverable starts one.
        </p>
      ) : null}
      <p className="text-[13px] text-ink-3">
        Not on the list?{' '}
        <Link href="/lead-pipeline?run=new" className="font-semibold text-accent-text hover:underline">
          Run a new lead
        </Link>
      </p>
    </Dialog>
  )
}

/** Add a client document: the client's workspace, with the upload ready. */
function AddDocDialog({ leads, onClose }: { leads: LeadView[]; onClose: () => void }) {
  const router = useRouter()
  const L = leadChoices(leads)
  const [lead, setLead] = useState(L[0]?.id ?? '')
  if (!L.length) {
    return (
      <Dialog open onClose={onClose} kicker="Catalyst · Client files" title="Add a client document" width={520}>
        <p className="text-[14.5px] text-ink-2">No clients on the Lead pipeline yet.</p>
      </Dialog>
    )
  }
  return (
    <Dialog
      open
      onClose={onClose}
      kicker="Catalyst · Client files"
      title="Add a client document"
      width={520}
      footer={
        <>
          <button type="button" className={dlgBtn + ' text-ink-2 hover:bg-sunk hover:text-ink'} onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className={dlgBtn + ' inline-flex items-center gap-1.5 bg-action text-action-ink hover:bg-action-hover'}
            onClick={() => {
              if (!lead) return
              onClose()
              router.push(leadHref(lead, 'files') + '&upload=1')
            }}
          >
            Continue
            <ArrowRight size={15} aria-hidden="true" />
          </button>
        </>
      }
    >
      <p className="mb-3 text-[14.5px] text-ink-2">Pick the client. Their workspace opens with the upload ready: a file, or a call transcript pasted in.</p>
      <label className="mb-1 block text-[13px] font-semibold text-ink">
        Client
        <select className={field} value={lead} onChange={(e) => setLead(e.target.value)}>
          {L.map((l) => (
            <option key={l.id} value={l.id}>
              {leadOption(l)}
            </option>
          ))}
        </select>
      </label>
    </Dialog>
  )
}
