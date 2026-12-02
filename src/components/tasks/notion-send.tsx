'use client'

import { type ReactNode, useEffect, useState } from 'react'
import { type NotionDb, type NotionOwnState, type NotionSent, notionAdd, notionMark, notionStart } from '@/app/(app)/tasks/actions'
import { NotionConnect } from '@/components/tasks/notion-connect'
import { Dialog } from '@/components/ui/dialog'
import { usDateText } from '@/components/ui/local-date'
import { toast } from '@/components/ui/toast'
import type { Task } from '@/lib/catalyst/calls'
import { useTz } from '@/components/ui/time-zone'

// Send to Notion (v144Notion, v144NotionSend, and v151's for the client workspace): each ticked row becomes an entry in the
// database picked, named by its title, plus a follow-up entry if ticked. A stop halfway says how many went, and Send the
// rest sends only the others. `NotionDialog` is the window both use; `NotionSend` is Tasks' (a call's tasks).
// Since v168 the window says which way it sends (your own Notion, or the team's connection with Connect your own Notion),
// and offers Connect with Notion when nothing is shared (Pick pages again when you are connected and picked none).

const ghost = 'rounded-sm border border-line px-3.5 py-2 text-[14px] font-semibold text-ink hover:border-line-2 disabled:opacity-60'
const primary = 'rounded-sm bg-action px-4 py-2 text-[14px] font-semibold text-action-ink hover:bg-action-hover disabled:opacity-60'

/** "<task> · <call>", 300 characters at most (v144NtTitle). */
export function entryTitle(text: string, call: string): string {
  const s = text.trim() + (call ? ' · ' + call : '')
  return s.length > 300 ? s.slice(0, 299) + '…' : s
}

/** The steps to share a database with the dashboard (v144NtShareHelp). */
export function ShareHelp() {
  const steps: [string, string][] = [
    ['Open the database in Notion', 'The one the tasks should go to.'],
    ['⋯ → Connections → add the n8n connection', 'That lets the dashboard add entries to it. Nothing else in Notion is shared.'],
    ['Come back and press Check again', 'The database then shows in the list here.'],
  ]
  return (
    <ol className="mt-2 grid gap-2" data-testid="notion-steps">
      {steps.map(([b, s], i) => (
        <li key={b} className="flex gap-2.5">
          <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-action text-[12px] font-semibold text-action-ink">{i + 1}</span>
          <div>
            <b className="block text-[14px] font-semibold text-ink">{b}</b>
            <small className="block text-[13px] text-ink-3">{s}</small>
          </div>
        </li>
      ))}
    </ol>
  )
}

const NOT_OWN: NotionOwnState = { connected: false, name: '', since: 0 }
type Load =
  | { kind: 'loading' }
  | { kind: 'error'; error: string }
  | { kind: 'ready'; dbs: NotionDb[]; pick: string; sent: NotionSent | null; own: NotionOwnState }
  | { kind: 'connect'; again: boolean; since: number }
type Started = { ok: true; dbs: NotionDb[]; pick: string; sent: NotionSent | null; own?: NotionOwnState } | { ok: false; error: string }

export type NotionRow = {
  id: string
  /** the entry's name in Notion ('' leaves the row out of a send) */
  title: string
  /** what the row says in the window */
  label: ReactNode
  /** ticked to start with */
  on: boolean
}

/** What went: the rows sent (by id), whether the follow-up went, how many entries, and whether that was everything. */
export type NotionSentInfo = { ids: string[]; followUp: boolean; n: number; db: string; name: string; all: boolean }

/**
 * The Send to Notion window: the databases shared with the n8n connection (the one used last picked, else one with
 * "task" in its name), the rows to tick, a follow-up entry, then an entry each, one at a time. `onSent` is told what
 * went when everything went, and when a stop halfway left some sent.
 */
export function NotionDialog({
  title,
  load: start,
  intro,
  rows,
  followUp,
  note,
  nothing,
  onSent,
  doneToast,
  onClose,
  listTestId,
}: {
  title: string
  load: () => Promise<Started>
  intro: ReactNode
  rows: NotionRow[]
  followUp: { title: string; label: string; on: boolean }
  note?: ReactNode
  /** said when nothing is ticked */
  nothing: string
  onSent: (info: NotionSentInfo) => Promise<void> | void
  doneToast: (n: number, name: string) => string
  onClose: () => void
  listTestId: string
}) {
  // the first `load` given is the one used: a redraw's new function is not a new read
  const [read] = useState(() => start)
  const zone = useTz()
  const [load, setLoad] = useState<Load>({ kind: 'loading' })
  const [tries, setTries] = useState(0)
  const [db, setDb] = useState('')
  const [on, setOn] = useState<Record<string, boolean>>(() => Object.fromEntries(rows.map((r) => [r.id, r.on])))
  const [fu, setFu] = useState(followUp.on)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState('')
  const [rest, setRest] = useState(false)

  useEffect(() => {
    let live = true
    read()
      .then((r) => {
        if (!live) return
        if (!r.ok) return setLoad({ kind: 'error', error: r.error })
        const sorted = [...r.dbs].sort((a, b) => a.name.localeCompare(b.name))
        setLoad({ kind: 'ready', dbs: sorted, pick: r.pick, sent: r.sent, own: r.own ?? NOT_OWN })
        setDb(sorted.some((d) => d.id === r.pick) ? r.pick : (sorted.find((d) => /task/i.test(d.name))?.id ?? ''))
      })
      .catch(() => live && setLoad({ kind: 'error', error: 'Notion could not be read: the dashboard could not be reached.' }))
    return () => {
      live = false
    }
  }, [read, tries])

  const name = load.kind === 'ready' ? (load.dbs.find((d) => d.id === db)?.name ?? 'Untitled database') : ''
  /** Read the databases again (after connecting, or Check again). */
  const again = () => {
    setLoad({ kind: 'loading' })
    setTries((n) => n + 1)
  }

  const send = async () => {
    setErr('')
    if (!db) return setErr('Pick a database first.')
    const picked = rows.filter((r) => on[r.id] && r.title)
    if (!picked.length && !fu) return setErr(nothing)
    const list: { id: string; title: string }[] = picked.map((r) => ({ id: r.id, title: r.title }))
    if (fu) list.push({ id: '', title: followUp.title })
    const done: typeof list = []
    const info = (all: boolean): NotionSentInfo => ({
      ids: done.filter((x) => x.id).map((x) => x.id),
      followUp: done.some((x) => !x.id),
      n: done.length,
      db,
      name,
      all,
    })
    for (const t of list) {
      setBusy('Sending ' + (done.length + 1) + ' of ' + list.length + '…')
      const r = await notionAdd(db, t.title).catch(() => ({ ok: false as const, error: 'no answer' }))
      if (!r.ok) {
        const n = done.length
        setBusy('')
        setRest(true)
        setErr((n ? n + ' sent, then ' : '') + 'Notion stopped: ' + r.error + (n ? ' Send the rest picks up from there.' : ''))
        if (n) {
          await Promise.resolve(onSent(info(false))).catch(() => null)
          const gone = done.filter((x) => x.id).map((x) => x.id)
          setOn((x) => ({ ...x, ...Object.fromEntries(gone.map((id) => [id, false])) }))
          if (done.some((x) => !x.id)) setFu(false)
        }
        return
      }
      done.push(t)
    }
    await Promise.resolve(onSent(info(true))).catch(() => null)
    setBusy('')
    onClose()
    toast(doneToast(done.length, name))
  }

  let body: React.ReactNode
  let footer: React.ReactNode
  if (load.kind === 'loading') {
    body = (
      <p role="status" className="text-[14px] text-ink-3">
        Reading your Notion databases…
      </p>
    )
  } else if (load.kind === 'connect') {
    body = (
      <div className="grid gap-3">
        <p className="text-[14px] text-ink-2">{load.again ? 'Change which Notion pages and databases the dashboard may use.' : 'Send to your own Notion, and pick the pages the dashboard may use.'}</p>
        <NotionConnect again={load.again} since={load.since} onConnected={again} />
      </div>
    )
    footer = (
      <button type="button" className={ghost} onClick={again}>
        Back
      </button>
    )
  } else if (load.kind === 'error') {
    body = (
      <div className="grid gap-3">
        <p className="text-[14px] text-ink-2">{load.error}</p>
        {/Connect Notion again/.test(load.error) ? <NotionConnect onConnected={again} /> : null}
      </div>
    )
    footer = (
      <button type="button" className={ghost} onClick={onClose}>
        Close
      </button>
    )
  } else if (!load.dbs.length) {
    body = load.own.connected ? (
      <div className="grid gap-3">
        <p className="text-[14px] text-ink-2">Your Notion connection has no databases yet.</p>
        <NotionConnect again since={load.own.since} onConnected={again} />
      </div>
    ) : (
      <div className="grid gap-3">
        <p className="text-[14px] text-ink-2">Notion shares no databases with the dashboard yet.</p>
        <NotionConnect onConnected={again} />
        <div>
          <p className="text-[14px] text-ink-2">Or share a database with the team’s Notion connection in n8n:</p>
          <ShareHelp />
        </div>
      </div>
    )
    footer = (
      <>
        <button type="button" className={ghost} onClick={onClose}>
          Close
        </button>
        <button type="button" className={primary} onClick={again}>
          Check again
        </button>
      </>
    )
  } else {
    const s = load.sent
    const own = load.own
    body = (
      <div className="grid gap-3">
        <p className="text-[13.5px] text-ink-3" data-testid="notion-via">
          {own.connected ? (
            <>Sending with your own Notion ({own.name || 'your workspace'}).</>
          ) : (
            <>
              Sending through the team’s Notion connection in n8n.{' '}
              <button type="button" className="font-semibold text-ink underline underline-offset-2 hover:text-accent-text" onClick={() => setLoad({ kind: 'connect', again: false, since: 0 })}>
                Connect your own Notion
              </button>{' '}
              to pick the pages yourself.
            </>
          )}
        </p>
        <p className="text-[14px] text-ink-2">{intro}</p>
        {s ? (
          <p className="rounded-md bg-warn-soft px-3 py-2 text-[13px] text-ink" data-testid="notion-was">
            Already sent {s.n} to “{s.name || 'Notion'}” on {usDateText(s.at, zone)}
            {s.by ? ' by ' + s.by : ''}. Sending again adds new entries.
          </p>
        ) : null}
        <label className="block">
          <span className="mb-1 block text-[13px] font-semibold text-ink-2">Database</span>
          <select
            value={db}
            onChange={(e) => setDb(e.target.value)}
            className="h-10 w-full rounded-sm border border-line bg-panel px-3 text-[14.5px] text-ink focus:border-accent focus:outline-none"
          >
            {db ? null : <option value="">Pick a database…</option>}
            {load.dbs.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
        </label>
        <details className="text-[13px]">
          <summary className="cursor-pointer font-semibold text-accent-text">Database not in the list?</summary>
          {own.connected ? (
            <div className="mt-2">
              <NotionConnect again since={own.since} onConnected={again} />
            </div>
          ) : (
            <ShareHelp />
          )}
        </details>
        <div className="grid gap-1" data-testid={listTestId}>
          {rows.map((r) => (
            <label key={r.id} className="flex min-w-0 cursor-pointer items-start gap-2 py-1 text-[14px] text-ink">
              <input type="checkbox" className="mt-1 shrink-0" checked={!!on[r.id]} onChange={(e) => setOn((x) => ({ ...x, [r.id]: e.target.checked }))} />
              <span className="min-w-0 [overflow-wrap:anywhere]">{r.label}</span>
            </label>
          ))}
        </div>
        <label className="flex min-w-0 cursor-pointer items-start gap-2 border-t border-line pt-2.5 text-[14px] text-ink">
          <input type="checkbox" className="mt-1 shrink-0" checked={fu} onChange={(e) => setFu(e.target.checked)} />
          <span className="min-w-0 [overflow-wrap:anywhere]">{followUp.label}</span>
        </label>
        {note}
      </div>
    )
    footer = (
      <>
        <span role="status" aria-live="polite" data-testid="notion-err" className="mr-auto text-[13.5px] text-bad">
          {err}
        </span>
        <button type="button" className={ghost} onClick={onClose}>
          Cancel
        </button>
        <button type="button" className={primary} disabled={!!busy} onClick={send}>
          {busy || (rest ? 'Send the rest' : 'Send to Notion')}
        </button>
      </>
    )
  }

  return (
    <Dialog open onClose={onClose} title={title} width={700} footer={footer}>
      {body}
    </Dialog>
  )
}

/** Tasks' Send to Notion: a call's tasks, named for the task and the call, and a follow-up for the call. */
export function NotionSend({
  callId,
  call,
  start,
  tasks,
  only,
  onClose,
}: {
  callId: string
  /** the call's title as Fathom (or its post-call actions) has it */
  call: string
  start: string
  tasks: Task[]
  /** the tasks picked (Select), else the open ones */
  only: string[]
  onClose: () => void
}) {
  const zone = useTz()
  const callName = call || 'the call'
  return (
    <NotionDialog
      title="Send tasks to Notion"
      load={() => notionStart(callId)}
      intro="Each ticked task becomes an entry in the database you pick, named for the task and the call."
      rows={tasks.map((t) => ({
        id: t.id,
        title: t.text ? entryTitle(t.text, callName) : '',
        on: only.length ? only.includes(t.id) : !t.done,
        label: (
          <>
            {t.text}
            {t.owner ? <small className="text-ink-3"> · {t.owner}</small> : null}
          </>
        ),
      }))}
      followUp={{
        title: entryTitle('Follow-up: ' + callName + (start ? ' (' + usDateText(start, zone) + ')' : ''), ''),
        label: 'Add a follow-up entry: “Follow-up: ' + callName + '”',
        on: true,
      }}
      nothing="Tick at least one task, or the follow-up."
      onSent={async (x) => {
        await notionMark(callId, x.db, x.name, x.n)
      }}
      doneToast={(n, name) => n + ' sent to Notion · ' + name}
      onClose={onClose}
      listTestId="notion-tasks"
    />
  )
}
