'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { AlertTriangle, ArrowRight, ArrowUpRight, Clock, Sparkles } from 'lucide-react'
import { ItemIcon } from '@/components/approvals/item-icon'
import { useSkips } from '@/components/approvals/skips'
import { StatusPill, postSeen } from '@/components/approvals/status'
import { Chip, TONE, type Tone, productTone } from '@/components/ui/tone'
import { useNow } from '@/components/ui/clock'
import { dayText, longText, timeText } from '@/components/ui/local-date'
import { useTz } from '@/components/ui/time-zone'
import type { Seen } from '@/lib/touchpoint/seen'
import { type Go, type QRow, type RunLine, decisions, homeTasks, issues, queue, taskCounts, whenShort, ymdOf } from '@/lib/touchpoint/home'
import { waiting } from '@/lib/touchpoint/today'
import type { TodayData } from '@/lib/touchpoint/today-load'
import { OUT_TIP } from './cards'

// What Today and its two pages share (v154, v166): the cards' looks, a row of Needs your attention, a run's row, and the
// queue worked out from Today's data with who on the team has opened what.

export const card = 'min-w-0 overflow-hidden rounded-lg border border-line bg-panel shadow-card'
export const head = 'flex items-start gap-2.5 px-5 pb-2.5 pt-[18px] max-[640px]:px-4'
export const h2 = 'flex flex-wrap items-center gap-2 text-[17px] font-semibold text-ink'
export const count = 'rounded-full bg-sunk px-2 py-px text-[12px] font-medium text-ink-2'
export const lead = 'mt-0.5 text-[13px] text-ink-3'
export const foot = 'flex flex-wrap items-center gap-2.5 border-t border-line px-5 py-3 text-[12.5px] text-ink-3 max-[640px]:px-4'
export const empty = 'px-5 py-5 text-[13.5px] text-ink-2 max-[640px]:px-4'
export const smallBtn = 'inline-flex shrink-0 items-center gap-1.5 rounded-sm border border-line bg-panel px-2.5 py-1.5 text-[13px] font-semibold text-ink hover:border-line-2'
export const ICON_BOX: Record<Tone, string> = TONE

export const IconBox = ({ tone, children }: { tone: Tone; children: React.ReactNode }) => (
  <span aria-hidden="true" className={`grid h-[34px] w-[34px] shrink-0 place-items-center rounded-[10px] ${ICON_BOX[tone]}`}>
    {children}
  </span>
)

/** The moment of a click (not the page's clock, which goes by the minute). */
const clickTime = () => Date.now()

/** A row's way in: a page here, a page still in the current dashboard, or a team task's own window. */
export function GoButton({ go, label, onClick, onTask }: { go: Go; label: string; onClick?: () => void; onTask: (id: string) => void }) {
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

/** A row's line, its product (the last part) as a chip in the product's colour (v162). */
export function SubWithProduct({ sub }: { sub: string }) {
  const parts = sub.split(' · ')
  const last = parts[parts.length - 1] ?? ''
  const tone = productTone(last)
  if (tone === 'soft') return <span className="[overflow-wrap:anywhere]">{sub}</span>
  const rest = parts.slice(0, -1).join(' · ')
  return (
    <>
      {rest ? <span className="[overflow-wrap:anywhere]">{rest}</span> : null}
      <Chip tone={tone}>{last}</Chip>
    </>
  )
}

/** One row of Needs your attention: its icon, title, chips and line, and its way in. */
export function QueueRow({ x, onSeen, onTask }: { x: QRow; onSeen: (key: string) => void; onTask: (id: string) => void }) {
  return (
    <li className="flex min-w-0 flex-wrap items-center gap-3 border-b border-line py-[13px] last:border-b-0" data-testid="att-row" data-key={x.key}>
      <IconBox tone={x.tone}>{x.icon === 'clock' ? <Clock size={18} /> : x.icon === 'alert' ? <AlertTriangle size={18} /> : <ItemIcon icon={x.icon} size={18} />}</IconBox>
      <div className="min-w-0 flex-[1_1_220px]">
        <b className="block text-[14.5px] font-semibold text-ink [overflow-wrap:anywhere]">{x.title}</b>
        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1.5 text-[12.5px] text-ink-3" data-testid="att-meta">
          {x.chip ? <Chip tone={x.chip.tone}>{x.chip.text}</Chip> : null}
          {x.status ? <StatusPill status={x.status} small /> : null}
          <SubWithProduct sub={x.sub} />
        </div>
      </div>
      <span className="max-[640px]:ml-[46px]">
        <GoButton go={x.go} label={x.btn} onClick={x.seen ? () => onSeen(x.seen!) : undefined} onTask={onTask} />
      </span>
    </li>
  )
}

/** Done, Running or Needs attention, in their colours (v162: a run still going is amber). */
export const RUN_PILL = { done: ['good', 'Done'], run: ['warn', 'Running'], bad: ['bad', 'Needs attention'] } as const

/** One agent run: its name, when and what it made, its status; opens where its output is. */
export function RunRow({ r, now, tz }: { r: RunLine; now: number; tz: string | undefined }) {
  const [tone, word] = RUN_PILL[r.st]
  const body = (
    <>
      <IconBox tone={r.st === 'bad' ? 'bad' : r.st === 'run' ? 'warn' : 'good'}>{r.st === 'bad' ? <AlertTriangle size={16} /> : <Sparkles size={16} />}</IconBox>
      <span className="min-w-0 grow">
        <b className="block text-[14px] font-semibold text-ink">{r.name}</b>
        <small className="block text-[12.5px] text-ink-3 [overflow-wrap:anywhere]">
          {whenShort(r.at, now, tz)} · {r.line}
        </small>
      </span>
      <span className={`shrink-0 rounded-full px-2 py-0.5 text-[12px] font-semibold ${ICON_BOX[tone]}`}>{word}</span>
    </>
  )
  const cls = 'flex items-center gap-[11px] py-[11px] hover:bg-sunk/60'
  const go = r.go as { href: string; out?: boolean }
  return (
    <li className="border-b border-line last:border-b-0">
      {go.out ? (
        <a href={go.href} title={OUT_TIP} className={cls} data-testid="run">
          {body}
        </a>
      ) : (
        <Link href={go.href} className={cls} data-testid="run">
          {body}
        </Link>
      )}
    </li>
  )
}

/**
 * Today's queue (v154Queue), as Today and Needs your attention work it out: what Approvals lists less this browser's
 * skips, the open tasks, the agent issues and the decisions with their statuses; opening a decision marks it Under
 * review for the team (and here at once).
 */
export function useQueue(data: TodayData, name: string) {
  const skips = useSkips()
  // the server's clock in UTC while the page hydrates, then the viewer's own
  const t = useNow(data.now)
  const tz = useTz()
  const today = ymdOf(t, tz)
  const [opened, setOpened] = useState<Seen>({})
  const seen = useMemo(() => ({ ...data.approvals.seen, ...opened }), [data.approvals.seen, opened])
  const me = name.split('@')[0] || 'Someone'
  const markSeen = (key: string) => {
    const at = new Date(clickTime()).toISOString()
    setOpened((s) => ({ ...s, [key]: { by: me, at } }))
    postSeen(key)
  }
  const items = waiting(data.approvals.items, skips)
  const fmt = { long: (iso: string) => longText(iso, tz), time: (iso: string) => timeText(iso, tz) }
  const tasks = homeTasks(data.outs, data.tasks)
  const iss = issues({ runs: data.runs, outs: data.outs, failed: items.filter((x) => x.kind === 'failed'), hsLast: data.hsLast, now: t, tz })
  const dec = decisions(items, seen, t, fmt, (tag) => ('text' in tag ? tag.text : (tag.before ?? '') + dayText(tag.day, tz)))
  const Q = queue(tasks, iss, dec, today)
  const tc = taskCounts(tasks, today)
  return { t, tz, today, Q, tc, dec, markSeen }
}
