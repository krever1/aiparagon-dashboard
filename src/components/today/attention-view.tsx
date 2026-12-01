'use client'

import { useEffect, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { ChevronDown, Inbox } from 'lucide-react'
import { publishCounts } from '@/components/shell/nav-counts'
import { ATTENTION_EMPTY, ATTENTION_TABS, type AttTab, clientNames } from '@/lib/touchpoint/home'
import { plural } from '@/lib/touchpoint/today'
import type { TodayData } from '@/lib/touchpoint/today-load'
import { IconBox, QueueRow, card, empty, foot, h2, head, useQueue } from './home-bits'
import { TaskDialog } from './team-tasks'

// Needs your attention as a page of its own (v166, /attention; the current dashboard's /dashboard/attention): Today's
// queue in full, with its tabs, 30 at a time. Today's "View all" opens it on the tab it was on (?tab=approvals). It
// reads its data again every 10 minutes while open, as Today does.

const PER = 30
const REFRESH_MS = 10 * 60_000

const tabOf = (w: string | null): AttTab => ATTENTION_TABS.find(([k]) => k !== 'all' && k === w)?.[0] ?? 'all'

export function AttentionView({ data, name }: { data: TodayData; name: string }) {
  const router = useRouter()
  const sp = useSearchParams()
  const tab = tabOf(sp.get('tab'))
  const { today, Q, tc, dec, markSeen } = useQueue(data, name)
  const [more, setMore] = useState<{ tab: AttTab; n: number }>({ tab, n: PER })
  const [task, setTask] = useState<string | null>(null)

  useEffect(() => {
    const id = window.setInterval(() => router.refresh(), REFRESH_MS)
    return () => window.clearInterval(id)
  }, [router])

  // the sidebar's counts say what this page knows
  const nDecisions = dec.length
  useEffect(() => {
    publishCounts({ approvals: nDecisions, tasks: tc.open })
  }, [nDecisions, tc.open])

  const setTab = (t: AttTab) => {
    const u = new URL(window.location.href)
    if (t === 'all') u.searchParams.delete('tab')
    else u.searchParams.set('tab', t)
    window.history.replaceState(null, '', u.pathname + u.search)
    setMore({ tab: t, n: PER })
  }

  const list = Q[tab]
  const n = more.tab === tab ? more.n : PER
  const shown = list.slice(0, n)
  const open = task ? data.tasks.find((x) => x.id === task) : null

  return (
    <section className={card} aria-labelledby="att-page-h" data-testid="attention-page">
      <div className={head}>
        <IconBox tone="gold">
          <Inbox size={18} />
        </IconBox>
        <div>
          <h2 id="att-page-h" className={h2} data-testid="att-page-n">
            {plural(Q.all.length, 'item')} to address
          </h2>
        </div>
      </div>
      <div role="group" aria-label="What needs your attention" className="flex flex-wrap gap-1 border-b border-line px-5 pb-2.5 max-[640px]:px-4">
        {ATTENTION_TABS.map(([k, label]) => (
          <button
            key={k}
            type="button"
            aria-pressed={tab === k}
            onClick={() => setTab(k)}
            className={`border-b-2 px-2 py-1.5 text-[13px] ${tab === k ? 'border-ink font-semibold text-ink' : 'border-transparent text-ink-2 hover:text-ink'}`}
          >
            {label}
            <small className="ml-1 font-normal text-ink-3">{Q[k].length}</small>
          </button>
        ))}
      </div>
      {data.approvals.error ? <p className="px-5 pt-3 text-[13px] text-bad max-[640px]:px-4">Could not read everything waiting: {data.approvals.error}</p> : null}
      {list.length ? (
        <ul className="px-5 py-0.5 max-[640px]:px-4">
          {shown.map((x) => (
            <QueueRow key={x.key} x={x} onSeen={markSeen} onTask={setTask} />
          ))}
        </ul>
      ) : (
        <p className={empty}>{ATTENTION_EMPTY[tab]}</p>
      )}
      {list.length > shown.length ? (
        <div className="flex justify-center px-5 pb-3.5 pt-2.5">
          <button
            type="button"
            onClick={() => setMore({ tab, n: n + PER })}
            className="inline-flex items-center gap-1.5 rounded-sm border border-line bg-panel px-3 py-1.5 text-[13px] font-semibold text-ink hover:border-line-2"
          >
            Show {Math.min(PER, list.length - shown.length)} more of {list.length}
            <ChevronDown size={15} aria-hidden="true" />
          </button>
        </div>
      ) : null}
      <div className={foot}>
        <span>Tasks due in the next week and team tasks with no date are listed after the decisions.</span>
        <span className="grow" />
        <span>Opening an item does not finish the work.</span>
      </div>
      {open ? <TaskDialog key={open.id} task={open} clients={clientNames(data.leads)} today={today} onClose={() => setTask(null)} /> : null}
    </section>
  )
}
