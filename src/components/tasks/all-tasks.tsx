'use client'

import { type ReactNode, useState, useSyncExternalStore } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowRight, ChevronDown, Plus } from 'lucide-react'
import { tickTask } from '@/app/(app)/calls/actions'
import { TaskDialog, setTaskDone } from '@/components/today/team-tasks'
import { useNow } from '@/components/ui/clock'
import { dayText } from '@/components/ui/local-date'
import { useTz } from '@/components/ui/time-zone'
import { toast } from '@/components/ui/toast'
import { Chip } from '@/components/ui/tone'
import { type TeamTask, ymdOf } from '@/lib/touchpoint/home'
import { type ListTask, TASK_FILTERS, type TaskFilter, rowKey, taskChip, taskList, taskListEmpty, taskListSub, teamTodos } from '@/lib/touchpoint/task-list'

// Tasks as one list (v166, the mockup's All tasks): a switch between All tasks (first, the usual one) and By call (the
// page as it was), kept in this browser; a line with how many are open, overdue and due today; New task. All tasks is
// one card: a search, Open tasks, Overdue, Due today or Completed, and every post-call to-do and team task with a tick
// (saved for the team, as each kind's own tick saves it), when it is due, where it is from, who owns it and its product,
// and View task (a team task's window, a to-do's call on Calls). 30 at a time.

const PER = 30
const VIEW_KEY = 'ap.next.tk.view'
const listeners = new Set<() => void>()
let mem: 'list' | 'calls' = 'list'

function readView(): 'list' | 'calls' {
  try {
    return localStorage.getItem(VIEW_KEY) === 'calls' ? 'calls' : 'list'
  } catch {
    return mem
  }
}
function setView(v: 'list' | 'calls') {
  mem = v
  try {
    localStorage.setItem(VIEW_KEY, v)
  } catch {
    // kept for this page only
  }
  for (const l of listeners) l()
}
function subscribe(l: () => void) {
  listeners.add(l)
  return () => {
    listeners.delete(l)
  }
}

const field = 'min-w-0 rounded-sm border border-line bg-panel px-3 py-2 text-[14px] text-ink'
const btnSm = 'inline-flex shrink-0 items-center gap-1.5 rounded-sm border border-line bg-panel px-2.5 py-1.5 text-[13px] font-semibold text-ink hover:border-line-2'

export function TasksSwitch({
  todos,
  team,
  clients,
  now,
  error,
  children,
}: {
  /** every call's to-dos, open and done */
  todos: ListTask[]
  team: TeamTask[]
  clients: string[]
  now: number
  /** the post-call to-dos could not be read */
  error: string | null
  /** By call: the page as it was */
  children: ReactNode
}) {
  const router = useRouter()
  const view = useSyncExternalStore(subscribe, readView, () => 'list' as const)
  const t = useNow(now)
  const tz = useTz()
  const today = ymdOf(t, tz)
  const [f, setF] = useState<TaskFilter>('open')
  const [q, setQ] = useState('')
  const [more, setMore] = useState(PER)
  // ticks made here, until the page's data comes back with them
  const [ticks, setTicks] = useState<{ base: ListTask[]; on: Record<string, boolean> }>({ base: todos, on: {} })
  const on = ticks.base === todos ? ticks.on : {}
  const [open, setOpen] = useState<TeamTask | null | 'new'>(null)

  const all = [...todos, ...teamTodos(team)].map((x) => (rowKey(x) in on ? { ...x, done: on[rowKey(x)] } : x))
  const { list, n } = taskList(all, f, q, today)
  const shown = list.slice(0, more)

  const tick = async (x: ListTask, done: boolean) => {
    const k = rowKey(x)
    setTicks((s) => ({ base: todos, on: { ...(s.base === todos ? s.on : {}), [k]: done } }))
    let ok: boolean
    if (x.kind === 'team') ok = await setTaskDone(x.id, done)
    else {
      const r = await tickTask(x.out, x.id, done).catch(() => ({ ok: false as const, error: 'Could not save that tick: the dashboard could not be reached.' }))
      ok = r.ok
      if (!r.ok) toast(r.error, 'warn')
    }
    if (!ok) {
      setTicks((s) => {
        const next = { ...s.on }
        delete next[k]
        return { ...s, on: next }
      })
      return
    }
    // By call and the sidebar's count read it again
    router.refresh()
  }

  return (
    <div data-testid="tasks-switch">
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <p className="min-w-0 flex-[1_1_260px] text-[14px] text-ink-2" data-testid="tasks-sub">
          {taskListSub(n)}
        </p>
        <div role="tablist" aria-label="Show tasks" className="order-3 flex shrink-0 rounded-md border border-line bg-panel p-0.5 min-[641px]:order-none">
          {(
            [
              ['list', 'All tasks'],
              ['calls', 'By call'],
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              type="button"
              role="tab"
              aria-selected={view === k}
              onClick={() => setView(k)}
              className={`rounded-[5px] px-3 py-1.5 text-[13.5px] font-semibold ${view === k ? 'bg-action text-action-ink' : 'text-ink-2 hover:text-ink'}`}
            >
              {label}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => setOpen('new')}
          className="inline-flex shrink-0 items-center gap-2 rounded-md bg-action px-3.5 py-2 text-[14px] font-semibold text-action-ink hover:bg-action-hover"
        >
          <Plus size={16} aria-hidden="true" />
          New task
        </button>
      </div>

      <section hidden={view !== 'list'} className="min-w-0 overflow-hidden rounded-lg border border-line bg-panel shadow-card" aria-label="All tasks" data-testid="all-tasks">
        <div className="flex flex-wrap gap-2.5 px-5 pb-1.5 pt-4 max-[640px]:px-4">
          <input
            type="search"
            value={q}
            onChange={(e) => {
              setQ(e.target.value)
              setMore(PER)
            }}
            placeholder="Search tasks…"
            aria-label="Search tasks"
            className={field + ' flex-[1_1_240px]'}
          />
          <select
            value={f}
            aria-label="Which tasks"
            onChange={(e) => {
              setF(e.target.value as TaskFilter)
              setMore(PER)
            }}
            className={field + ' max-w-full flex-[0_1_230px]'}
          >
            {TASK_FILTERS.map(([k, label]) => (
              <option key={k} value={k}>
                {label + ' (' + n[k] + ')'}
              </option>
            ))}
          </select>
        </div>
        {error ? <p className="px-5 pt-2 text-[13px] text-bad max-[640px]:px-4">Could not read the post-call to-dos: {error}</p> : null}
        <div aria-live="polite" className="px-5 pb-1 max-[640px]:px-4">
          {list.length ? (
            <ul>
              {shown.map((x) => {
                const k = rowKey(x)
                const chip = taskChip(x, today, (iso) => dayText(iso, tz))
                return (
                  <li key={k} data-k={k} data-testid="task-row" className="flex min-w-0 items-center gap-3.5 border-b border-line py-3.5 last:border-b-0 max-[640px]:flex-wrap">
                    <input
                      type="checkbox"
                      className="h-[18px] w-[18px] shrink-0 cursor-pointer accent-[var(--color-ink)]"
                      checked={x.done}
                      aria-label={(x.done ? 'Open again: ' : 'Done: ') + x.title}
                      onChange={(e) => void tick(x, e.target.checked)}
                    />
                    <div className="min-w-0 flex-1 max-[640px]:basis-[calc(100%-40px)]">
                      <b className={`block text-[14.5px] [overflow-wrap:anywhere] ${x.done ? 'font-medium text-ink-3 line-through' : 'font-semibold text-ink'}`}>{x.title}</b>
                      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1.5 text-[12.5px] text-ink-3" data-testid="task-meta">
                        {chip ? <Chip tone={chip.tone}>{chip.text}</Chip> : null}
                        <span className="[overflow-wrap:anywhere]">{[x.where, x.owner, x.prod].filter(Boolean).join(' · ')}</span>
                      </div>
                    </div>
                    <span className="max-[640px]:ml-8">
                      {x.kind === 'team' ? (
                        <button type="button" className={btnSm} onClick={() => setOpen(team.find((y) => y.id === x.id) ?? null)}>
                          View task
                          <ArrowRight size={15} aria-hidden="true" />
                        </button>
                      ) : (
                        <Link href={'/calls?call=' + encodeURIComponent(x.call) + '&seg=post'} className={btnSm}>
                          View task
                          <ArrowRight size={15} aria-hidden="true" />
                        </Link>
                      )}
                    </span>
                  </li>
                )
              })}
            </ul>
          ) : (
            <p className="py-5 text-[13.5px] text-ink-2" data-testid="tasks-list-empty">
              {taskListEmpty(f, q)}
            </p>
          )}
        </div>
        {list.length > shown.length ? (
          <div className="flex justify-center px-5 pb-3.5 pt-1.5">
            <button type="button" className={btnSm} onClick={() => setMore((m) => m + PER)}>
              Show {Math.min(PER, list.length - shown.length)} more of {list.length}
              <ChevronDown size={15} aria-hidden="true" />
            </button>
          </div>
        ) : null}
      </section>

      <div hidden={view !== 'calls'} data-testid="by-call">
        {children}
      </div>

      {open ? <TaskDialog key={open === 'new' ? 'new' : open.id} task={open === 'new' ? null : open} clients={clients} today={today} onClose={() => setOpen(null)} /> : null}
    </div>
  )
}
