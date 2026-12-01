'use client'

import { useId, useMemo, useState } from 'react'
import Link from 'next/link'
import { ArrowRight, BookOpen, FileText, History, Megaphone, MessageSquare, PenLine, Radar, Rocket, Search, User, Users } from 'lucide-react'
import { Chip, StageChip, TONE, productTone } from '@/components/ui/tone'
import { toast } from '@/components/ui/toast'
import {
  FEED_CATS, FEED_SHOWN, type FeedCat, type FeedIcon, type FeedItem, type Go, type HomePrefs, type QuickKey, agoShort, allRead, catName, dayLabel, isUnread, prefsOf,
  withQuick, withRead,
} from '@/lib/touchpoint/home'
import { plural } from '@/lib/touchpoint/today'
import { searchFeed } from '@/lib/touchpoint/updates'
import { OUT_TIP, linkBtn } from './cards'

// The latest updates (v154's feed), shared by Today (the newest few) and the Updates page (v161: every update of the last
// 30 days, with a search), and each person's own read marks and quick start, which both pages keep in step.

/** Saves a piece of the person's own Today state; it outlives the click's own navigation. Nothing waits on it. */
export function postToday(body: Record<string, unknown>): Promise<boolean> {
  return fetch('/api/today', { method: 'POST', keepalive: true, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
    .then((r) => r.ok)
    .catch(() => false)
}

/** The moment of a click (not the page's clock, which goes by the minute). */
const clickTime = () => Date.now()

type Local = { read: Record<string, number>; base: string | null; quick: QuickKey[] | null | undefined }

/**
 * The person's own read marks and quick start: what the server read, and what changed on this page since. Opening an
 * update marks it read, Mark all read moves the base to now, both saved for the person (POST /api/today).
 */
export function useHomePrefs(saved: unknown, now: number) {
  const [local, setLocal] = useState<Local>({ read: {}, base: null, quick: undefined })
  const prefs: HomePrefs = useMemo(() => {
    const p = prefsOf(saved, now)
    const base = local.base && Date.parse(local.base) > Date.parse(p.base) ? local.base : p.base
    const quick = local.quick === undefined ? p.quick : (local.quick ?? undefined)
    return { base, read: { ...p.read, ...local.read }, ...(quick ? { quick } : {}) }
  }, [saved, now, local])

  const readUpdate = (key: string) => {
    const t = clickTime()
    setLocal((l) => ({ ...l, read: withRead({ base: '', read: l.read }, key, t).read }))
    void postToday({ op: 'read', key })
  }
  const markAllRead = () => {
    const t = clickTime()
    setLocal((l) => ({ ...l, ...allRead({ base: '', read: {} }, t) }))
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
  return { prefs, readUpdate, markAllRead, saveQuick }
}

const FEED_ICON: Record<FeedIcon, typeof Users> = {
  users: Users, file: FileText, msg: MessageSquare, user: User, radar: Radar, megaphone: Megaphone, pen: PenLine, rocket: Rocket, book: BookOpen, history: History,
}

const card = 'min-w-0 overflow-hidden rounded-lg border border-line bg-panel shadow-card'
const head = 'flex items-start gap-2.5 px-5 pb-2.5 pt-[18px] max-[640px]:px-4'
const h2 = 'flex flex-wrap items-center gap-2 text-[17px] font-semibold text-ink'
const count = 'rounded-full bg-info-soft px-2 py-px text-[12px] font-semibold text-info'
const lead = 'mt-0.5 text-[13px] text-ink-3'
const foot = 'flex flex-wrap items-center gap-2.5 border-t border-line px-5 py-3 text-[12.5px] text-ink-3 max-[640px]:px-4'
const empty = 'px-5 py-5 text-[13.5px] text-ink-2 max-[640px]:px-4'

/**
 * The updates card. On Today (`page` false) the newest few and View all updates (the Updates page); on the Updates page
 * every update, with a search. All updates or Unread, a category, Mark all read, each update opening where it happened.
 */
export function FeedCard({
  F,
  stages,
  prefs,
  missing,
  now,
  tz,
  page,
  unreadOnly,
  onUnreadOnly,
  onRead,
  onAllRead,
}: {
  F: FeedItem[]
  /** the board's stages: a move's or a document's stage as a chip in its colour */
  stages: readonly { key: string; name: string; color?: string }[]
  prefs: HomePrefs
  missing: string[]
  now: number
  tz: string | undefined
  /** the Updates page: every update and a search */
  page?: boolean
  unreadOnly: boolean
  onUnreadOnly: (v: boolean) => void
  onRead: (key: string) => void
  onAllRead: () => void
}) {
  const [cat, setCat] = useState<FeedCat | ''>('')
  const [q, setQ] = useState('')
  // Today and Updates can both be in the page (Next keeps the last pages alive), so the heading's id is the card's own
  const hid = useId()
  const unread = F.filter((i) => isUnread(i, prefs)).length
  let list = unreadOnly ? F.filter((i) => isUnread(i, prefs)) : F
  if (cat) list = list.filter((i) => i.cat === cat)
  if (page) list = searchFeed(list, q, catName)
  const shown = page ? list : list.slice(0, FEED_SHOWN)
  // grouped by day: Today, Yesterday, then the day itself
  const days: { day: string; items: FeedItem[] }[] = []
  for (const i of shown) {
    const day = dayLabel(i.at, now, tz)
    if (days.length && days[days.length - 1].day === day) days[days.length - 1].items.push(i)
    else days.push({ day, items: [i] })
  }
  const seg = (on: boolean) => `px-3 py-1.5 text-[12.5px] ${on ? 'bg-accent-soft font-semibold text-accent-text' : 'bg-panel text-ink-2 hover:text-ink'}`
  const rowCls = 'relative flex w-full items-start gap-3 border-b border-line px-5 py-[13px] text-left hover:bg-sunk max-[640px]:px-4'
  return (
    <section className={card} id={page ? undefined : 'today-feed'} aria-labelledby={hid} data-testid="feed">
      <div className={head}>
        <div>
          <h2 id={hid} className={h2}>
            {page ? 'Every update' : 'Latest updates'}{' '}
            <span className={count} data-testid="feed-unread">
              {unread} unread
            </span>
          </h2>
          <p className={lead}>{page ? 'The last 30 days, newest first. Opening one takes you where it happened.' : 'What changed, where it happened, and a direct way in.'}</p>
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
        {page ? (
          <label className="relative flex min-w-[180px] flex-[1_1_220px] items-center">
            <Search size={15} aria-hidden="true" className="pointer-events-none absolute left-2.5 text-ink-3" />
            <span className="sr-only">Search updates</span>
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search updates"
              className="w-full rounded-sm border border-line bg-panel py-1.5 pl-8 pr-2.5 text-[13px] text-ink"
            />
          </label>
        ) : null}
        <select
          aria-label="Category"
          value={cat}
          onChange={(e) => setCat(e.target.value as FeedCat | '')}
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
              // v162: each update in its product's colour; a stage in its own
              const tone = productTone(i.prod)
              const st = i.stage ? stages.find((x) => x.key === i.stage) : undefined
              const body = (
                <>
                  {un ? <i role="img" aria-label="Unread" className="absolute left-2 top-6 h-1.5 w-1.5 rounded-full bg-info" /> : null}
                  <span aria-hidden="true" className={`grid h-[34px] w-[34px] shrink-0 place-items-center rounded-[10px] ${i.status?.[0] === 'bad' ? TONE.bad : TONE[tone]}`}>
                    <I size={17} />
                  </span>
                  <span className="min-w-0 grow">
                    <b className={`block text-[14.5px] [overflow-wrap:anywhere] ${un ? 'font-semibold text-ink' : 'font-medium text-ink-2'}`}>{i.title}</b>
                    {i.sub ? <span className="mt-0.5 block text-[13px] text-ink-2 [overflow-wrap:anywhere]">{i.sub}</span> : null}
                    <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1.5">
                      <Chip tone={tone}>{i.prod}</Chip>
                      {st ? <StageChip small name={st.name} color={st.color} testid="update-stage" /> : null}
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
          {q.trim() && page ? 'No update matches “' + q.trim() + '”.' : unreadOnly ? 'Nothing unread.' : cat ? 'Nothing in this category in the last 30 days.' : 'No updates in the last 30 days.'}
        </p>
      )}
      <div className={foot}>
        {page ? null : (
          <Link href="/updates" className={linkBtn}>
            View all updates
            <ArrowRight size={15} aria-hidden="true" />
          </Link>
        )}
        <span className="grow" />
        <span>{plural(F.length, 'update')} in the last 30 days</span>
      </div>
    </section>
  )
}
