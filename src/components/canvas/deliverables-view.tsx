'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { ArrowRight, FileText, Folder, Info, Layers, Search, Users } from 'lucide-react'
import { recapLanded } from '@/app/(app)/deliverables/actions'
import { ErrorNotice, StripTile, Tabs, plural } from '@/components/catalyst/bits'
import { Empty } from '@/components/pipeline/bits'
import { useNow } from '@/components/ui/clock'
import { longText, timeText } from '@/components/ui/local-date'
import { useTz } from '@/components/ui/time-zone'
import { toast } from '@/components/ui/toast'
import { Chip, TONE, productTone, statusTone } from '@/components/ui/tone'
import { type DlRow, type DlTab, RECAP_WAIT_MS, dlTab, runRows, shownRows } from '@/lib/canvas/deliverables'
import type { DeliverablesData } from '@/lib/canvas/deliverables-load'
import { RecapReader } from './recap-reader'

// Canvas · Deliverables (v115DlHtml as v148 and v157 left it): the reports only, the Catalyst documents for each client
// and the meeting recaps for clients, newest first. Each row: the deliverable, its client in bold, its category and date
// as chips; Open file, the PDF when there is one, Open client folder. The tab is the address's (?tab=clients,
// ?tab=catalyst), and ?recap=<id> opens a recap in the reader. A recap being written shows as Writing… (for the whole
// team) and the page checks every 8 seconds until it lands, or for 10 minutes.

const PER = 40
const btn =
  'inline-flex items-center gap-1.5 rounded-sm border border-line bg-panel px-2.5 py-1.5 text-[13px] font-semibold text-ink hover:border-line-2 disabled:opacity-60'
const ghost = 'inline-flex items-center gap-1.5 rounded-sm px-2.5 py-1.5 text-[13px] font-semibold text-ink-2 hover:bg-sunk hover:text-ink'
const RUN_TICK = 8000

/** The address with a parameter set (or dropped), the rest kept. */
function withParam(k: string, v: string | null): string {
  const u = new URL(window.location.href)
  if (v) u.searchParams.set(k, v)
  else u.searchParams.delete(k)
  return u.pathname + u.search
}

export function DeliverablesView({ data }: { data: DeliverablesData }) {
  const router = useRouter()
  const sp = useSearchParams()
  const tz = useTz()
  const tab: DlTab = dlTab(sp.get('tab'))
  const recap = sp.get('recap')
  const [q, setQ] = useState('')
  const [more, setMore] = useState(PER)
  const [gone, setGone] = useState<string[]>([])
  const now = useNow(data.now)

  // the recaps being written: not landed (here or on the server), started less than 10 minutes ago
  const live = useMemo(
    () => data.runs.filter((r) => !gone.includes(r.email + '@' + r.t0) && now - (Date.parse(r.t0) || 0) <= RECAP_WAIT_MS),
    [data.runs, gone, now],
  )
  useEffect(() => {
    if (!live.length) return
    const list = live.map((r) => ({ email: r.email, t0: r.t0 }))
    // marks the page while it checks, so a test can wait for it
    document.documentElement.dataset.recapCheck = 'on'
    const t = window.setInterval(() => {
      recapLanded(list)
        .then((r) => {
          if (!r.ok || !r.landed.length) return
          const done = live.filter((x) => r.landed.includes(x.email))
          for (const x of done) toast('The meeting recap for ' + x.name + ' is ready to check.')
          setGone((g) => [...g, ...done.map((x) => x.email + '@' + x.t0)])
          router.refresh()
        })
        .catch(() => {})
    }, RUN_TICK)
    return () => {
      window.clearInterval(t)
      delete document.documentElement.dataset.recapCheck
    }
  }, [live, router])

  const R = data.rows
  const n1 = R.filter((r) => r.src === 'e1').length
  // every number counts finished reports, as the status line does; a recap being written is said apart (v164)
  const n3 = R.length - n1
  const list = [...runRows(live, tab, q), ...shownRows(R, tab, q)]
  const pick = (t: DlTab) => {
    setMore(PER)
    window.history.replaceState(null, '', withParam('tab', t === 'all' ? null : t))
  }
  const open = (id: string) => window.history.replaceState(null, '', withParam('recap', id))

  return (
    <div data-testid="deliverables">
      <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-2">
        <p className="flex items-center gap-2 text-[14px] text-ink-2" data-testid="dl-status">
          <i aria-hidden="true" className={`h-2 w-2 rounded-full ${data.error ? 'bg-bad' : 'bg-good'}`} />
          {data.error ? (R.length ? 'Some could not load: ' : 'Could not load: ') + data.error : plural(R.length, 'report')}
        </p>
        {live.length ? <Chip tone="warn">{plural(live.length, 'recap') + ' being written'}</Chip> : null}
        <ul className="flex flex-wrap gap-2" aria-label="What Deliverables holds">
          {(
            [
              [FileText, 'Meeting recaps for your clients'],
              [Users, 'Catalyst documents for each client'],
            ] as const
          ).map(([Ic, t]) => (
            <li key={t} className="inline-flex items-center gap-1.5 rounded-full border border-line bg-panel px-3 py-1 text-[13px] font-semibold text-ink-2">
              <Ic size={14} aria-hidden="true" />
              {t}
            </li>
          ))}
        </ul>
      </div>

      <div className="mb-4 flex flex-wrap gap-2" data-testid="dl-strip">
        <StripTile n={R.length} label="reports" active={tab === 'all'} onClick={() => pick('all')} />
        <StripTile n={n3} label="for clients" active={tab === 'clients'} onClick={() => pick('clients')} />
        <StripTile n={n1} label="from Catalyst" active={tab === 'catalyst'} onClick={() => pick('catalyst')} />
      </div>

      {data.error && !R.length ? <ErrorNotice>Could not load: {data.error}</ErrorNotice> : null}

      <div className="flex flex-wrap items-start justify-between gap-x-4">
        <Tabs
          label="Show"
          tabs={[
            { key: 'all' as DlTab, label: 'All', count: R.length },
            { key: 'clients' as DlTab, label: 'For clients', count: n3 },
            { key: 'catalyst' as DlTab, label: 'Catalyst', count: n1 },
          ]}
          active={tab}
          onPick={pick}
        />
        <label className="relative mb-5 block w-full max-w-[340px]">
          <Search size={15} aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-3" />
          <input
            type="search"
            value={q}
            onChange={(e) => {
              setQ(e.target.value)
              setMore(PER)
            }}
            placeholder="Search reports or clients"
            aria-label="Search reports"
            className="w-full rounded-sm border border-line bg-panel py-2 pl-9 pr-3 text-[14.5px] text-ink focus:border-accent focus:outline-none"
          />
        </label>
      </div>

      <div role="tabpanel">
        {list.length ? (
          <ul className="grid grid-cols-[minmax(0,1fr)] gap-2" data-testid="dl-list">
            {list.slice(0, more).map((r) => (
              <Row key={r.key} r={r} tz={tz} onOpen={open} />
            ))}
          </ul>
        ) : (
          <Empty
            icon={<Layers size={30} aria-hidden="true" />}
            title={q.trim() ? 'Nothing matches' : 'No reports yet'}
            text={q.trim() ? 'Try another search.' : 'Catalyst documents and meeting recaps land here as they are made.'}
          />
        )}
        {list.length > more ? (
          <div className="mt-3 flex justify-center">
            <button type="button" className={btn} onClick={() => setMore((m) => m + PER)}>
              Show more
            </button>
          </div>
        ) : null}
      </div>

      <p className="mt-5 flex items-start gap-1.5 text-[13.5px] text-ink-3" data-testid="dl-note">
        <Info size={14} aria-hidden="true" className="mt-[3px] shrink-0" />
        <span>
          Reports only. Call write-ups are on{' '}
          <Link href="/calls" className="font-semibold text-ink underline underline-offset-[3px]">
            Calls
          </Link>
          , filed in each client’s folder.
        </span>
      </p>

      {recap ? <RecapReader key={recap} id={recap} onClose={() => window.history.replaceState(null, '', withParam('recap', null))} /> : null}
    </div>
  )
}

function Row({ r, tz, onOpen }: { r: DlRow; tz: string | undefined; onOpen: (id: string) => void }) {
  const running = r.key.startsWith('run:')
  const client = [r.who, r.org].filter(Boolean).join(' · ')
  const ptone = productTone(r.src === 'canvas' ? 'Canvas' : 'Catalyst')
  const status = running ? 'Writing…' : r.status === 'ready' ? 'Ready for the client' : r.status === 'draft' ? 'Draft · check before sending' : ''
  const Ic = r.src === 'canvas' ? FileText : Users
  return (
    <li
      className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-md border border-line bg-panel px-3.5 py-3"
      data-testid="dl-row"
      data-key={r.key}
      data-src={r.src}
    >
      <span aria-hidden="true" className={`grid h-9 w-9 shrink-0 place-items-center rounded-md ${TONE[ptone]}`}>
        <Ic size={18} />
      </span>
      <div className="min-w-0 flex-[1_1_260px]">
        <b className="block text-[15px] font-semibold text-ink [overflow-wrap:anywhere]">{r.title}</b>
        {client ? (
          <span className="mt-0.5 block text-[13.5px] font-semibold text-accent-text [overflow-wrap:anywhere]" data-testid="dl-client">
            {client}
          </span>
        ) : null}
        <span className="mt-1.5 flex flex-wrap items-center gap-1.5">
          <Chip tone={ptone}>{r.kind}</Chip>
          {status ? (
            <Chip tone={statusTone(status)}>{status}</Chip>
          ) : null}
          {r.when && !running && longText(r.when, tz) ? (
            <span
              className="inline-flex items-center whitespace-nowrap rounded-[7px] bg-info-soft px-[9px] py-[3px] text-[12px] font-semibold text-info"
              title={longText(r.when, tz) + ', ' + timeText(r.when, tz)}
              data-testid="date-chip"
            >
              {longText(r.when, tz)}
            </span>
          ) : null}
        </span>
      </div>
      {running ? null : (
        <div className="ml-auto flex max-w-full shrink-0 flex-wrap items-center gap-1.5">
          {r.url ? (
            <a href={r.url} target="_blank" rel="noopener noreferrer" className={ghost} title="The PDF or Google Doc">
              <FileText size={15} aria-hidden="true" />
              PDF
            </a>
          ) : null}
          {r.recapId ? (
            <button type="button" className={btn} onClick={() => onOpen(r.recapId!)}>
              <ArrowRight size={15} aria-hidden="true" />
              Open file
            </button>
          ) : (
            <Link href={r.href} className={btn}>
              <ArrowRight size={15} aria-hidden="true" />
              Open file
            </Link>
          )}
          {r.folder ? (
            <Link href={r.folder} className={ghost} title={'Everything for ' + (r.who || 'this client')}>
              <Folder size={15} aria-hidden="true" />
              Open client folder
            </Link>
          ) : null}
        </div>
      )}
    </li>
  )
}
