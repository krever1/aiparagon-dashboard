'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, EllipsisVertical, ExternalLink, MapPin, Plus, RefreshCw, Video } from 'lucide-react'
import {
  type Fail,
  gcalCreate,
  gcalDelete,
  gcalEvents,
  gcalLoad,
  gcalOauth,
  gcalPick,
  gcalRemove,
  gcalSubscribe,
} from '@/app/(app)/calendar/actions'
import { Dialog } from '@/components/ui/dialog'
import { useNow } from '@/components/ui/clock'
import { useHydrated, useTz } from '@/components/ui/local-date'
import { toast } from '@/components/ui/toast'
import {
  CAL_NAME_MAX,
  EVENTS_MAX_CALS,
  GCAL_ERR,
  type GCal,
  type GEvent,
  type GState,
  byDay,
  canDelete,
  canRemove,
  groupCals,
  isNow,
  monthDays,
  monthStart,
  nameProblem,
  rangeOf,
  shownIds,
  startText,
  subscribeProblem,
  titleOf,
  whenText,
} from '@/lib/touchpoint/gcal'
import { ymdOf } from '@/lib/touchpoint/home'
import { deviceZone } from '@/lib/tz'
import { GoogleConnect } from './google-connect'

// The Calendar page (Dec 11): the teammate's own Google calendars. Left, the list as Google's sidebar has it (My
// calendars, Other calendars with + to add one), each with a tick for whether it shows here and its options (Show only
// this, Remove from my list, Delete calendar); right, the month from Monday with each day's events, and the day picked
// listed beside it. Which show is the person's own (their ap_prefs row); with nothing picked yet, Google's own ticks.
// Events are read for the month on screen and kept while the page is open; Refresh reads everything again, and so does
// the page every 10 minutes.

type Loaded = { ok: true } & GState
const btn = 'inline-flex items-center gap-1.5 rounded-sm border border-line bg-panel px-2.5 py-1 text-[13px] font-semibold text-ink hover:border-line-2 disabled:opacity-50'
const linkBtn = 'font-semibold text-accent-text underline-offset-2 hover:underline disabled:opacity-60'
const dayWords = (k: string, o: Intl.DateTimeFormatOptions) => new Date(k + 'T12:00:00Z').toLocaleDateString('en-US', { ...o, timeZone: 'UTC' })

export function CalendarView({ initial }: { initial: Loaded | Fail }) {
  const [st, setSt] = useState<Loaded | Fail>(initial)
  const [busy, setBusy] = useState(false)
  // the page's events are read again when this moves (Refresh, a new connection, every 10 minutes)
  const [tick, setTick] = useState(0)

  const reload = (then?: (s: Loaded | Fail) => void) => {
    setBusy(true)
    void gcalLoad()
      .catch((): Fail => ({ ok: false, code: 'error', error: 'The dashboard could not be reached.' }))
      .then((s) => {
        setSt(s)
        setTick((t) => t + 1)
        setBusy(false)
        then?.(s)
      })
  }

  // back from Google's sign-in in the same tab (a browser that blocks windows): ?ap_oauth=google&ok=1, or an error
  useEffect(() => {
    const q = new URLSearchParams(window.location.search)
    if (q.get('ap_oauth') !== 'google') return
    const ok = q.get('ok') === '1'
    const err = String(q.get('error') || '').replace(/[^a-z_]/g, '')
    for (const k of ['ap_oauth', 'provider', 'ok', 'error', 'why']) q.delete(k)
    const s = q.toString()
    window.history.replaceState(null, '', window.location.pathname + (s ? '?' + s : '') + window.location.hash)
    if (!ok) {
      toast(GCAL_ERR[err] || 'Google didn’t finish connecting. Try Connect Google Calendar again.', 'warn')
      return
    }
    let live = true
    void gcalLoad().then((r) => {
      if (!live) return
      setSt(r)
      setTick((t) => t + 1)
      const on = r.ok && r.connected
      toast(on ? 'Google Calendar connected' + (r.account ? ' as ' + r.account : '') + '.' : 'Google didn’t finish connecting. Try Connect Google Calendar again.', on ? 'ok' : 'warn')
    })
    return () => {
      live = false
    }
  }, [])

  // every 10 minutes while open, the events again
  useEffect(() => {
    const t = window.setInterval(() => setTick((n) => n + 1), 10 * 60_000)
    document.documentElement.dataset.gcalRefresh = 'on'
    return () => {
      window.clearInterval(t)
      delete document.documentElement.dataset.gcalRefresh
    }
  }, [])

  if (!st.ok) {
    return (
      <div role="alert" className="rounded-lg border border-line bg-panel p-5" data-testid="gcal-error">
        <p className="text-[15px] font-semibold text-ink">Google Calendar could not be read.</p>
        <p className="mt-1 text-[14px] text-ink-2">{GCAL_ERR[st.code] || st.error}</p>
        <button type="button" className={btn + ' mt-3'} disabled={busy} onClick={() => reload()}>
          {busy ? 'Trying…' : 'Try again'}
        </button>
      </div>
    )
  }
  if (!st.setUp) {
    return (
      <section className="rounded-lg border border-line bg-panel p-5 shadow-card" data-testid="gcal-not-set-up">
        <h2 className="font-display text-[22px] font-semibold text-ink">Google Calendar isn’t set up yet</h2>
        <p className="mt-1.5 max-w-[66ch] text-[14.5px] leading-relaxed text-ink-2">
          Once the Google app is added in n8n (Integrations · Google Calendar Connect), each of you can connect your own Google account here and see its calendars.
        </p>
      </section>
    )
  }
  if (!st.connected) {
    return (
      <section className="rounded-lg border border-line bg-panel p-5 shadow-card" data-testid="gcal-not-connected">
        <h2 className="font-display text-[22px] font-semibold text-ink">See your Google calendars here</h2>
        <p className="mb-4 mt-1.5 max-w-[66ch] text-[14.5px] leading-relaxed text-ink-2">
          Connect your Google account to see its calendars on the dashboard. Pick which ones show, add a new calendar or one shared with you, and remove the ones you don’t
          need, as in Google Calendar’s own list.
        </p>
        <GoogleConnect onConnected={() => reload()} />
      </section>
    )
  }
  return <Connected st={st} setSt={setSt} tick={tick} busy={busy} onRefresh={() => reload()} />
}

function Connected({
  st,
  setSt,
  tick,
  busy,
  onRefresh,
}: {
  st: Loaded
  setSt: React.Dispatch<React.SetStateAction<Loaded | Fail>>
  tick: number
  busy: boolean
  onRefresh: () => void
}) {
  const hydrated = useHydrated()
  const shown = shownIds(st.calendars, st.picks)
  const saveT = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [adding, setAdding] = useState(false)
  const [ask, setAsk] = useState<{ kind: 'remove' | 'delete'; cal: GCal } | null>(null)
  const [disc, setDisc] = useState(false)
  const [switching, setSwitching] = useState(false)

  useEffect(
    () => () => {
      if (saveT.current) clearTimeout(saveT.current)
    },
    [],
  )

  /** Show these calendars, now, and keep the pick for this person (half a second after the last change). */
  const pick = (ids: string[]) => {
    setSt((s) => (s.ok ? { ...s, picks: ids } : s))
    if (saveT.current) clearTimeout(saveT.current)
    saveT.current = setTimeout(() => {
      void gcalPick(ids).then((r) => {
        if (!r.ok) toast(r.error, 'warn')
      })
    }, 500)
  }
  const toggle = (id: string) => pick(shown.includes(id) ? shown.filter((x) => x !== id) : [...shown, id])
  const added = (c: GCal) => {
    setSt((s) => (s.ok ? { ...s, calendars: [...s.calendars.filter((x) => x.id !== c.id), c] } : s))
    pick([...shown.filter((x) => x !== c.id), c.id])
  }
  const gone = (id: string) => {
    setSt((s) => (s.ok ? { ...s, calendars: s.calendars.filter((x) => x.id !== id) } : s))
    if (st.picks) pick(shown.filter((x) => x !== id))
  }
  const lost = (code: string) => {
    if (code !== 'gcal_reconnect' && code !== 'not_connected') return
    toast(GCAL_ERR.gcal_reconnect, 'warn')
    setSt((s) => (s.ok ? { ...s, connected: false, calendars: [] } : s))
  }
  const disconnect = async () => {
    const r = await gcalOauth('disconnect')
    setDisc(false)
    if (!r.ok) return toast('Could not disconnect: ' + r.error, 'warn')
    setSt((s) => (s.ok ? { ...s, connected: false, account: '', calendars: [] } : s))
    toast('Google Calendar disconnected. Your calendars stay as they are in Google.')
  }

  const { mine, other } = groupCals(st.calendars)
  const byId = new Map(st.calendars.map((c) => [c.id, c]))

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 min-[1100px]:grid-cols-[280px_minmax(0,1fr)]" data-testid="gcal">
      <aside className="grid gap-3 min-[1100px]:sticky min-[1100px]:top-[72px]" aria-label="Your calendars">
        <div className="rounded-lg border border-line bg-panel p-3" data-testid="gcal-account">
          <p className="text-[12px] font-semibold uppercase tracking-[0.06em] text-ink-3">Google account</p>
          <p className="mt-0.5 truncate text-[14px] font-semibold text-ink" title={st.account}>
            {st.account || 'Connected'}
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px]">
            <button type="button" className={linkBtn + ' inline-flex items-center gap-1'} disabled={busy} onClick={onRefresh}>
              <RefreshCw size={13} aria-hidden="true" className={busy ? 'animate-spin' : ''} />
              {busy ? 'Refreshing…' : 'Refresh'}
            </button>
            <button type="button" className={linkBtn} onClick={() => setSwitching((v) => !v)} aria-expanded={switching}>
              Switch account
            </button>
            <button type="button" className={linkBtn} onClick={() => setDisc(true)}>
              Disconnect
            </button>
          </div>
          {switching ? (
            <div className="mt-3 border-t border-line pt-3">
              <GoogleConnect
                again
                since={st.since}
                onConnected={() => {
                  setSwitching(false)
                  onRefresh()
                }}
              />
            </div>
          ) : null}
        </div>
        <CalList title="My calendars" cals={mine} shown={shown} onToggle={toggle} onOnly={(id) => pick([id])} onAsk={setAsk} />
        <CalList title="Other calendars" cals={other} shown={shown} onToggle={toggle} onOnly={(id) => pick([id])} onAsk={setAsk} onAdd={() => setAdding(true)} />
      </aside>
      <div className="min-w-0">
        {hydrated ? (
          <Month cals={byId} shown={shown} tick={tick} onLost={lost} />
        ) : (
          <p role="status" className="rounded-lg border border-line bg-panel p-4 text-[14px] text-ink-3">
            Loading the calendar…
          </p>
        )}
      </div>
      {/* the shared Dialog titles itself with one fixed id, so only the window that is open is mounted */}
      {adding ? <AddCalendar open onClose={() => setAdding(false)} onAdded={added} onLost={lost} /> : null}
      {ask ? <AskDialog ask={ask} onClose={() => setAsk(null)} onGone={gone} onLost={lost} /> : null}
      {disc ? (
        <Dialog
          open={disc}
          onClose={() => setDisc(false)}
          kicker="Google Calendar"
          title="Disconnect Google Calendar?"
          width={480}
          footer={
            <>
              <button type="button" className={btn} onClick={() => setDisc(false)}>
                Cancel
              </button>
              <button type="button" className="rounded-sm bg-bad px-3 py-1.5 text-[14px] font-semibold text-white hover:opacity-90" onClick={disconnect}>
                Disconnect
              </button>
            </>
          }
        >
          <p className="text-[14.5px] text-ink-2">
            The dashboard stops reading {st.account || 'your Google account'}. Nothing changes in Google: your calendars and events stay as they are. You can connect again any time.
          </p>
        </Dialog>
      ) : null}
    </div>
  )
}

function CalList({
  title,
  cals,
  shown,
  onToggle,
  onOnly,
  onAsk,
  onAdd,
}: {
  title: string
  cals: GCal[]
  shown: string[]
  onToggle: (id: string) => void
  onOnly: (id: string) => void
  onAsk: (a: { kind: 'remove' | 'delete'; cal: GCal }) => void
  onAdd?: () => void
}) {
  const id = useId()
  const [open, setOpen] = useState('')
  return (
    <section className="rounded-lg border border-line bg-panel p-3" aria-labelledby={id} data-testid={'gcal-list-' + (onAdd ? 'other' : 'mine')}>
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <h2 id={id} className="text-[14px] font-semibold text-ink">
          {title}
        </h2>
        {onAdd ? (
          <button type="button" onClick={onAdd} aria-label="Add a calendar" title="Add a calendar" className="grid h-7 w-7 place-items-center rounded-sm text-ink-2 hover:bg-sunk hover:text-ink">
            <Plus size={17} aria-hidden="true" />
          </button>
        ) : null}
      </div>
      {cals.length ? (
        <ul className="grid gap-0.5">
          {cals.map((c) => {
            const on = shown.includes(c.id)
            const menu = 'gcal-opt-' + c.id.replace(/[^a-z0-9]/gi, '')
            const isOpen = open === c.id
            return (
              <li key={c.id} data-cal={c.id}>
                <div className="flex items-center gap-1 rounded-sm hover:bg-sunk">
                  <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 px-1.5 py-1.5 text-[14px] text-ink">
                    <input type="checkbox" checked={on} onChange={() => onToggle(c.id)} className="h-[17px] w-[17px] shrink-0" style={{ accentColor: c.color }} />
                    <span className="truncate" title={c.name}>
                      {c.name}
                    </span>
                  </label>
                  <button
                    type="button"
                    aria-label={'Options for ' + c.name}
                    aria-expanded={isOpen}
                    aria-controls={menu}
                    onClick={() => setOpen(isOpen ? '' : c.id)}
                    className="grid h-7 w-7 shrink-0 place-items-center rounded-sm text-ink-3 hover:bg-panel hover:text-ink"
                  >
                    <EllipsisVertical size={16} aria-hidden="true" />
                  </button>
                </div>
                {isOpen ? (
                  <div id={menu} className="mb-1 ml-8 mt-0.5 grid justify-items-start gap-1 text-[13px]">
                    <button
                      type="button"
                      className={linkBtn}
                      onClick={() => {
                        setOpen('')
                        onOnly(c.id)
                      }}
                    >
                      Show only this
                    </button>
                    {canRemove(c) ? (
                      <button
                        type="button"
                        className={linkBtn}
                        onClick={() => {
                          setOpen('')
                          onAsk({ kind: 'remove', cal: c })
                        }}
                      >
                        Remove from my list
                      </button>
                    ) : null}
                    {canDelete(c) ? (
                      <button
                        type="button"
                        className="font-semibold text-bad underline-offset-2 hover:underline"
                        onClick={() => {
                          setOpen('')
                          onAsk({ kind: 'delete', cal: c })
                        }}
                      >
                        Delete calendar
                      </button>
                    ) : null}
                    {!canRemove(c) ? <span className="text-ink-3">Your main calendar stays in the list.</span> : null}
                  </div>
                ) : null}
              </li>
            )
          })}
        </ul>
      ) : (
        <p className="px-1.5 py-1 text-[13px] text-ink-3">{onAdd ? 'None yet. Add one with +.' : 'None.'}</p>
      )}
    </section>
  )
}

type Read = { ids: string[]; events: GEvent[]; failed: { id: string; why: string }[]; error: string }
const EMPTY: Read = { ids: [], events: [], failed: [], error: '' }

function Month({ cals, shown, tick, onLost }: { cals: Map<string, GCal>; shown: string[]; tick: number; onLost: (code: string) => void }) {
  const tz = useTz()
  const now = useNow(0)
  const today = ymdOf(now, tz)
  const [cur, setCur] = useState<{ y: number; m: number; day: string }>(() => ({ y: Number(today.slice(0, 4)), m: Number(today.slice(5, 7)) - 1, day: today }))
  const [cache, setCache] = useState<{ tick: number; reads: Record<string, Read> }>({ tick, reads: {} })
  const lostRef = useRef(onLost)
  useEffect(() => {
    lostRef.current = onLost
  })
  // Refresh, a new connection or the 10-minute timer: everything is read again
  const reads = cache.tick === tick ? cache.reads : {}
  if (cache.tick !== tick) setCache({ tick, reads: {} })

  const days = monthDays(cur.y, cur.m)
  const range = rangeOf(days)
  const key = range.from + '|' + range.to
  const entry = reads[key] ?? EMPTY
  const ids = shown.slice(0, EVENTS_MAX_CALS)
  const need = ids.filter((id) => !entry.ids.includes(id))
  const needKey = need.join('\n')

  useEffect(() => {
    if (!needKey) return
    let live = true
    const list = needKey.split('\n')
    void gcalEvents(list, range.from, range.to)
      .catch((): Fail => ({ ok: false, code: 'error', error: 'The dashboard could not be reached.' }))
      .then((r) => {
        if (!live) return
        if (!r.ok) lostRef.current(r.code)
        setCache((c) => {
          const e = c.reads[key] ?? EMPTY
          const next: Read = r.ok
            ? {
                ids: [...e.ids, ...list],
                events: [...e.events.filter((x) => !list.includes(x.cal)), ...r.events],
                failed: [...e.failed.filter((f) => !list.includes(f.id)), ...r.failed],
                error: e.error,
              }
            : { ...e, ids: [...e.ids, ...list], error: GCAL_ERR[r.code] || r.error }
          return { ...c, reads: { ...c.reads, [key]: next } }
        })
      })
    return () => {
      live = false
    }
  }, [key, needKey, range.from, range.to])

  const visible = entry.events.filter((e) => shown.includes(e.cal))
  const map = byDay(visible, tz)
  const start = monthStart(cur.y, cur.m)
  const ym = start.slice(0, 7)
  const label = dayWords(start, { month: 'long', year: 'numeric' })
  const day = cur.day.slice(0, 7) === ym ? cur.day : start
  const inMonth = days.filter((d) => d.slice(0, 7) === ym)
  const n = new Set(inMonth.flatMap((d) => (map[d] ?? []).map((e) => e.cal + '\n' + e.id))).size
  const loading = need.length > 0

  const go = (step: number) => {
    const d = new Date(Date.UTC(cur.y, cur.m + step, 1))
    const y = d.getUTCFullYear()
    const m = d.getUTCMonth()
    setCur({ y, m, day: monthStart(y, m) === today.slice(0, 8) + '01' ? today : monthStart(y, m) })
  }
  const retry = () => setCache((c) => ({ ...c, reads: Object.fromEntries(Object.entries(c.reads).filter(([k]) => k !== key)) }))

  const colorOf = (e: GEvent) => cals.get(e.cal)?.color ?? '#9fc6e7'
  const failedNames = entry.failed.map((f) => (cals.get(f.id)?.name ?? f.id) + (f.why ? ' (' + f.why + ')' : ''))

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 min-[1400px]:grid-cols-[minmax(0,1fr)_300px]" data-testid="gcal-month">
      <div className="min-w-0 rounded-lg border border-line bg-panel p-3 shadow-card sm:p-4">
        <div className="mb-2.5 flex flex-wrap items-center gap-2">
          <button type="button" className={btn} aria-label="Previous month" onClick={() => go(-1)}>
            <ChevronLeft size={16} aria-hidden="true" />
          </button>
          <h2 className="min-w-[160px] text-center font-display text-[20px] font-semibold text-ink" aria-live="polite">
            {label}
          </h2>
          <button type="button" className={btn} aria-label="Next month" onClick={() => go(1)}>
            <ChevronRight size={16} aria-hidden="true" />
          </button>
          <button type="button" className={btn} onClick={() => setCur({ y: Number(today.slice(0, 4)), m: Number(today.slice(5, 7)) - 1, day: today })}>
            Today
          </button>
          <span className="ml-auto text-[12.5px] text-ink-3" role="status" data-testid="gcal-count">
            {loading ? 'Reading your calendars…' : !shown.length ? 'No calendar picked' : n + ' event' + (n === 1 ? '' : 's') + ' this month'}
          </span>
        </div>
        {entry.error ? (
          <p role="alert" className="mb-2 rounded-md bg-bad-soft px-3 py-2 text-[13.5px] text-bad" data-testid="gcal-events-error">
            {entry.error}{' '}
            <button type="button" className="font-semibold underline underline-offset-2" onClick={retry}>
              Try again
            </button>
          </p>
        ) : null}
        {failedNames.length ? (
          <p className="mb-2 rounded-md bg-warn-soft px-3 py-2 text-[13.5px] text-warn" data-testid="gcal-events-failed">
            Couldn’t read {failedNames.join(', ')}.
          </p>
        ) : null}
        {shown.length > EVENTS_MAX_CALS ? (
          <p className="mb-2 text-[13px] text-ink-3">Showing the events of the first {EVENTS_MAX_CALS} calendars picked.</p>
        ) : null}
        <div className="grid grid-cols-7 gap-1" aria-hidden="true">
          {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((w) => (
            <span key={w} className="px-1.5 pb-1 text-[11.5px] uppercase tracking-[0.04em] text-ink-3">
              {w}
            </span>
          ))}
        </div>
        <div role="group" aria-label={label} className="grid grid-cols-7 gap-1" data-testid="gcal-grid">
          {days.map((k) => {
            const L = map[k] ?? []
            const on = k === day
            const out = k.slice(0, 7) !== ym
            const aria = dayWords(k, { weekday: 'long', month: 'long', day: 'numeric' }) + (L.length ? ', ' + L.length + ' event' + (L.length === 1 ? '' : 's') : ', no events')
            return (
              <button
                key={k}
                type="button"
                data-d={k}
                aria-label={aria}
                aria-pressed={on}
                onClick={() => setCur((c) => (out ? { ...c, y: Number(k.slice(0, 4)), m: Number(k.slice(5, 7)) - 1, day: k } : { ...c, day: k }))}
                className={`flex min-h-[52px] flex-col gap-[3px] overflow-hidden rounded-md border p-1 text-left sm:min-h-[96px] sm:p-1.5 ${out ? 'bg-sunk' : 'bg-panel'} ${
                  on ? 'border-action shadow-[0_0_0_2px_rgba(201,162,39,.45)]' : 'border-line hover:border-accent'
                }`}
              >
                <span
                  className={`self-start text-[12.5px] font-semibold ${k === today ? 'rounded-full bg-action px-1.5 text-action-ink' : out ? 'text-ink-3' : 'text-ink'}`}
                >
                  {Number(k.slice(8, 10))}
                </span>
                {L.slice(0, 3).map((e) => (
                  <span
                    key={e.cal + e.id}
                    className="hidden truncate rounded-[4px] border-l-[3px] bg-sunk px-1 py-px text-[11.5px] leading-snug text-ink sm:block"
                    style={{ borderLeftColor: colorOf(e) }}
                  >
                    {(e.allDay ? '' : startText(e, tz) + ' ') + titleOf(e)}
                  </span>
                ))}
                {L.length > 3 ? <span className="hidden text-[11px] text-ink-3 sm:block">+{L.length - 3} more</span> : null}
                {L.length ? (
                  <span aria-hidden="true" className="mt-auto flex gap-0.5 sm:hidden">
                    {L.slice(0, 3).map((e) => (
                      <span key={e.cal + e.id} className="h-1.5 w-1.5 rounded-full" style={{ background: colorOf(e) }} />
                    ))}
                  </span>
                ) : null}
              </button>
            )
          })}
        </div>
      </div>
      <DayList day={day} events={map[day] ?? []} cals={cals} tz={tz} now={now} loading={loading} />
    </div>
  )
}

function DayList({ day, events, cals, tz, now, loading }: { day: string; events: GEvent[]; cals: Map<string, GCal>; tz: string | undefined; now: number; loading: boolean }) {
  return (
    <aside aria-live="polite" className="rounded-lg border border-line bg-panel p-3 shadow-card min-[1400px]:sticky min-[1400px]:top-[72px]" data-testid="gcal-day">
      <h3 className="mb-2 text-[15px] font-semibold text-ink">{dayWords(day, { weekday: 'long', month: 'long', day: 'numeric' })}</h3>
      {events.length ? (
        <ul className="grid gap-2">
          {events.map((e) => {
            const c = cals.get(e.cal)
            return (
              <li key={e.cal + e.id} className="rounded-md border border-line border-l-[4px] px-2.5 py-2" style={{ borderLeftColor: c?.color ?? '#9fc6e7' }} data-event={e.id}>
                <b className="block text-[14px] font-semibold text-ink [overflow-wrap:anywhere]">{titleOf(e)}</b>
                <small className="block text-[12.5px] text-ink-2">
                  {whenText(e, tz)}
                  {isNow(e, now) ? <span className="ml-1.5 font-semibold text-good">Now</span> : null}
                </small>
                <small className="block text-[12.5px] text-ink-3">{c?.name ?? e.cal}</small>
                {e.where ? (
                  <small className="mt-0.5 flex items-start gap-1 text-[12.5px] text-ink-2 [overflow-wrap:anywhere]">
                    <MapPin size={13} aria-hidden="true" className="mt-0.5 shrink-0" />
                    {e.where}
                  </small>
                ) : null}
                {e.meet || e.link ? (
                  <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-[12.5px]">
                    {e.meet ? (
                      <a href={e.meet} target="_blank" rel="noreferrer" className={linkBtn + ' inline-flex items-center gap-1'}>
                        <Video size={13} aria-hidden="true" />
                        Join Google Meet
                      </a>
                    ) : null}
                    {e.link ? (
                      <a href={e.link} target="_blank" rel="noreferrer" className={linkBtn + ' inline-flex items-center gap-1'}>
                        <ExternalLink size={13} aria-hidden="true" />
                        Open in Google Calendar
                      </a>
                    ) : null}
                  </div>
                ) : null}
              </li>
            )
          })}
        </ul>
      ) : (
        <p className="text-[13.5px] text-ink-3">{loading ? 'Reading…' : 'Nothing on this day.'}</p>
      )}
    </aside>
  )
}

function AddCalendar({ open, onClose, onAdded, onLost }: { open: boolean; onClose: () => void; onAdded: (c: GCal) => void; onLost: (code: string) => void }) {
  const [tab, setTab] = useState<'create' | 'subscribe'>('create')
  const [name, setName] = useState('')
  const [desc, setDesc] = useState('')
  const [sub, setSub] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const tz = useTz()
  const close = () => {
    setErr('')
    onClose()
  }
  const save = async () => {
    const bad = tab === 'create' ? nameProblem(name) : subscribeProblem(sub)
    if (bad) return setErr(bad)
    setBusy(true)
    setErr('')
    const r = tab === 'create' ? await gcalCreate(name.trim(), desc, tz || deviceZone()) : await gcalSubscribe(sub.trim())
    setBusy(false)
    if (!r.ok) {
      onLost(r.code)
      return setErr(GCAL_ERR[r.code] || r.error)
    }
    onAdded(r.calendar)
    toast(tab === 'create' ? 'Calendar “' + r.calendar.name + '” made in Google. It shows here now.' : '“' + r.calendar.name + '” added to your calendars.')
    setName('')
    setDesc('')
    setSub('')
    close()
  }
  const tabBtn = (k: 'create' | 'subscribe', words: string) => (
    <button
      type="button"
      role="tab"
      aria-selected={tab === k}
      onClick={() => {
        setTab(k)
        setErr('')
      }}
      className={`rounded-sm px-3 py-1.5 text-[14px] font-semibold ${tab === k ? 'bg-ink text-panel' : 'text-ink-2 hover:bg-sunk'}`}
    >
      {words}
    </button>
  )
  return (
    <Dialog
      open={open}
      onClose={close}
      kicker="Google Calendar"
      title="Add a calendar"
      width={540}
      footer={
        <>
          <button type="button" className={btn} onClick={close}>
            Cancel
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={save}
            className="rounded-sm bg-action px-3 py-1.5 text-[14px] font-semibold text-action-ink hover:opacity-90 disabled:opacity-60"
            data-testid="gcal-add-go"
          >
            {busy ? (tab === 'create' ? 'Making it…' : 'Adding it…') : tab === 'create' ? 'Create calendar' : 'Add calendar'}
          </button>
        </>
      }
    >
      <div role="tablist" aria-label="Add a calendar" className="mb-4 flex gap-1">
        {tabBtn('create', 'Create new calendar')}
        {tabBtn('subscribe', 'Subscribe to calendar')}
      </div>
      {tab === 'create' ? (
        <div className="grid gap-3">
          <label className="grid gap-1 text-[13.5px] font-semibold text-ink">
            Name
            <input
              value={name}
              maxLength={CAL_NAME_MAX}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') void save()
              }}
              className="rounded-sm border border-line-2 bg-panel px-2.5 py-2 text-[14.5px] font-normal text-ink"
            />
          </label>
          <label className="grid gap-1 text-[13.5px] font-semibold text-ink">
            Description (optional)
            <textarea value={desc} rows={3} maxLength={1000} onChange={(e) => setDesc(e.target.value)} className="rounded-sm border border-line-2 bg-panel px-2.5 py-2 text-[14.5px] font-normal text-ink" />
          </label>
          <p className="text-[13px] text-ink-3">It’s made in your Google account, so it shows in Google Calendar too.</p>
        </div>
      ) : (
        <div className="grid gap-3">
          <label className="grid gap-1 text-[13.5px] font-semibold text-ink">
            Calendar ID or email
            <input
              value={sub}
              onChange={(e) => setSub(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') void save()
              }}
              placeholder="name@gmail.com or …@group.calendar.google.com"
              className="rounded-sm border border-line-2 bg-panel px-2.5 py-2 text-[14.5px] font-normal text-ink"
            />
          </label>
          <p className="text-[13px] text-ink-3">
            Type the email of someone who shared their calendar with you, or paste a calendar’s ID: in Google Calendar, open the calendar’s Settings and sharing, then copy
            the Calendar ID under Integrate calendar.
          </p>
        </div>
      )}
      <p role="alert" className="mt-3 text-[13.5px] text-bad empty:hidden" data-testid="gcal-add-err">
        {err}
      </p>
    </Dialog>
  )
}

function AskDialog({
  ask,
  onClose,
  onGone,
  onLost,
}: {
  ask: { kind: 'remove' | 'delete'; cal: GCal } | null
  onClose: () => void
  onGone: (id: string) => void
  onLost: (code: string) => void
}) {
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const del = ask?.kind === 'delete'
  const name = ask?.cal.name ?? ''
  const close = () => {
    setErr('')
    onClose()
  }
  const go = async () => {
    if (!ask) return
    setBusy(true)
    setErr('')
    const r = del ? await gcalDelete(ask.cal.id) : await gcalRemove(ask.cal.id)
    setBusy(false)
    if (!r.ok) {
      onLost(r.code)
      return setErr(GCAL_ERR[r.code] || r.error)
    }
    onGone(ask.cal.id)
    toast(del ? '“' + name + '” deleted in Google.' : '“' + name + '” removed from your list.')
    close()
  }
  return (
    <Dialog
      open={!!ask}
      onClose={close}
      kicker="Google Calendar"
      title={del ? 'Delete “' + name + '”?' : 'Remove “' + name + '” from your list?'}
      width={500}
      footer={
        <>
          <button type="button" className={btn} onClick={close}>
            Cancel
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={go}
            data-testid="gcal-ask-go"
            className={`rounded-sm px-3 py-1.5 text-[14px] font-semibold hover:opacity-90 disabled:opacity-60 ${del ? 'bg-bad text-white' : 'bg-action text-action-ink'}`}
          >
            {busy ? (del ? 'Deleting…' : 'Removing…') : del ? 'Delete calendar' : 'Remove'}
          </button>
        </>
      }
    >
      <p className="text-[14.5px] leading-relaxed text-ink-2">
        {del
          ? 'This deletes the calendar and all its events in Google, for you and everyone it’s shared with. It can’t be undone.'
          : 'It comes off your list here and in Google Calendar. The calendar itself stays in Google for everyone it’s shared with, and you can add it back with +.'}
      </p>
      <p role="alert" className="mt-3 text-[13.5px] text-bad empty:hidden">
        {err}
      </p>
    </Dialog>
  )
}
