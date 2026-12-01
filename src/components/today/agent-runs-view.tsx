'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { ChevronDown, Sparkles } from 'lucide-react'
import { type Ask, StageQuestion, moveOnly, stillWriting } from '@/components/catalyst/stage-question'
import { useNow } from '@/components/ui/clock'
import { Dialog } from '@/components/ui/dialog'
import { useTz } from '@/components/ui/time-zone'
import type { LeadView } from '@/lib/catalyst/view'
import { RUN_AGENTS, RUN_EMPTY, RUN_TABS, RUN_TAB_WORD, type RunTab, agentRuns, runCounts, runTabOf, runsLine } from '@/lib/touchpoint/home'
import type { TodayData } from '@/lib/touchpoint/today-load'
import { out } from './cards'
import { IconBox, RunRow, card, empty, foot } from './home-bits'
import { DeliverableDialog } from './today-view'

// Agent runs as a page of its own (v166, /agent-runs; the current dashboard's /dashboard/agent-runs): every run Today
// knows, newest first, with Done, Running or Needs attention, each opening where its output is; the tabs All, Needs
// attention, Running and Done (?tab=attention, running, done), 40 at a time; and Run an agent, which lists the agents and
// opens each one's own run window or page. Today's All runs opens it. It reads its data again every 10 minutes.

const PER = 40
const REFRESH_MS = 10 * 60_000

export function AgentRunsView({ data }: { data: TodayData }) {
  const router = useRouter()
  const sp = useSearchParams()
  const tab = runTabOf(sp.get('tab'))
  const t = useNow(data.now)
  const tz = useTz()
  const [more, setMore] = useState<{ tab: RunTab; n: number }>({ tab, n: PER })
  const [pick, setPick] = useState(false)
  const [deliv, setDeliv] = useState(false)
  const [ask, setAsk] = useState<Ask | null>(null)

  useEffect(() => {
    const id = window.setInterval(() => router.refresh(), REFRESH_MS)
    return () => window.clearInterval(id)
  }, [router])

  const R = agentRuns({ runs: data.runs, outs: data.outs, cat: data.catRuns, recaps: data.recapRuns, hsLast: data.hsLast, stages: data.stages, legacy: out, now: t })
  const n = runCounts(R)
  const count: Record<RunTab, number> = { all: R.length, bad: n.bad, run: n.run, done: n.done }
  const list = tab === 'all' ? R : R.filter((r) => r.st === tab)
  const shownN = more.tab === tab ? more.n : PER
  const shown = list.slice(0, shownN)

  const setTab = (k: RunTab) => {
    const u = new URL(window.location.href)
    if (RUN_TAB_WORD[k]) u.searchParams.set('tab', RUN_TAB_WORD[k])
    else u.searchParams.delete('tab')
    window.history.replaceState(null, '', u.pathname + u.search)
    setMore({ tab: k, n: PER })
  }

  // Catalyst: a client document asks for the client and the document, then the board's run question without a move
  const askFor = (l: LeadView, stage: string) => {
    if (stillWriting(l) || moveOnly(l, data.stages.find((s) => s.key === stage), false)) return
    setAsk({ lead: l, stage, move: false })
  }

  return (
    <div data-testid="agent-runs">
      <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-2" data-testid="runs-status">
        <span className="inline-flex items-center gap-2 text-[14.5px] font-semibold text-ink">
          <span aria-hidden="true" className={`h-2 w-2 rounded-full ${n.bad ? 'bg-bad' : n.run ? 'bg-warn' : 'bg-good'}`} />
          {runsLine(n.bad, n.run)}
        </span>
        <span className="text-[14px] text-ink-2">Each run links to the item it made.</span>
        <button
          type="button"
          onClick={() => setPick(true)}
          className="ml-auto inline-flex items-center gap-2 rounded-md bg-action px-4 py-2.5 text-[14.5px] font-semibold text-action-ink shadow-card hover:bg-action-hover"
        >
          <Sparkles size={17} aria-hidden="true" />
          Run an agent
        </button>
      </div>

      <section className={card} aria-label="Agent runs" data-testid="runs-list">
        <div role="group" aria-label="Which runs" className="flex flex-wrap gap-1 border-b border-line px-5 pb-2.5 pt-3.5 max-[640px]:px-4">
          {RUN_TABS.map(([k, label]) => (
            <button
              key={k}
              type="button"
              aria-pressed={tab === k}
              onClick={() => setTab(k)}
              className={`border-b-2 px-2 py-1.5 text-[13px] ${tab === k ? 'border-ink font-semibold text-ink' : 'border-transparent text-ink-2 hover:text-ink'}`}
            >
              {label}
              <small className="ml-1 font-normal text-ink-3">{count[k]}</small>
            </button>
          ))}
        </div>
        {list.length ? (
          <ul className="px-5 py-0.5 max-[640px]:px-4">
            {shown.map((r) => (
              <RunRow key={r.key} r={r} now={t} tz={tz} />
            ))}
          </ul>
        ) : (
          <p className={empty}>{RUN_EMPTY[tab]}</p>
        )}
        {list.length > shown.length ? (
          <div className="flex justify-center px-5 pb-3.5 pt-2.5">
            <button
              type="button"
              onClick={() => setMore({ tab, n: shownN + PER })}
              className="inline-flex items-center gap-1.5 rounded-sm border border-line bg-panel px-3 py-1.5 text-[13px] font-semibold text-ink hover:border-line-2"
            >
              Show {Math.min(PER, list.length - shown.length)} more of {list.length}
              <ChevronDown size={15} aria-hidden="true" />
            </button>
          </div>
        ) : null}
        <div className={foot}>
          <span>
            The Pipeline agents, post-call actions, Catalyst documents being written, meeting recaps and the HubSpot sync. The full Pipeline history is
            on{' '}
            <Link href="/runs" className="font-semibold text-accent-text hover:underline">
              Runs &amp; uploads
            </Link>
            .
          </span>
        </div>
      </section>

      {pick ? (
        <Dialog open onClose={() => setPick(false)} kicker="Touchpoint · Agent runs" title="Run an agent" width={540}>
          <p className="mb-2 text-[14px] text-ink-2">Pick the agent. Each one asks before it runs and says what it will read.</p>
          <ul className="grid" data-testid="run-agents">
            {RUN_AGENTS.map((a) => {
              const body = (
                <>
                  <IconBox tone="info">
                    <Sparkles size={16} />
                  </IconBox>
                  <span className="min-w-0">
                    <b className="block text-[14.5px] font-semibold text-ink">{a.name}</b>
                    <small className="mt-0.5 block text-[13px] text-ink-3">{a.line}</small>
                  </span>
                </>
              )
              const cls = 'flex w-full items-start gap-3 px-0.5 py-3 text-left hover:bg-sunk/60'
              return (
                <li key={a.key} className="border-b border-line last:border-b-0">
                  {a.href ? (
                    <Link href={a.href} className={cls} onClick={() => setPick(false)} data-agent={a.key}>
                      {body}
                    </Link>
                  ) : (
                    <button
                      type="button"
                      className={cls}
                      data-agent={a.key}
                      onClick={() => {
                        setPick(false)
                        setDeliv(true)
                      }}
                    >
                      {body}
                    </button>
                  )}
                </li>
              )
            })}
          </ul>
        </Dialog>
      ) : null}
      {deliv ? (
        <DeliverableDialog
          data={data}
          onClose={() => setDeliv(false)}
          onPick={(l, stage) => {
            setDeliv(false)
            askFor(l, stage)
          }}
        />
      ) : null}
      {ask ? <StageQuestion key={ask.lead.id + ':' + ask.stage} ask={ask} stages={data.stages} rec={data.recs.find((r) => r.key === ask.stage)} onClose={() => setAsk(null)} /> : null}
    </div>
  )
}
