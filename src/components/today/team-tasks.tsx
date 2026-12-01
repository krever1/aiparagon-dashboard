'use client'

import { useEffect, useRef, useState } from 'react'
import { deleteTeamTask, doneTeamTask, saveTeamTask } from '@/app/(app)/today/task-actions'
import { useNow } from '@/components/ui/clock'
import { Dialog } from '@/components/ui/dialog'
import { useHydrated } from '@/components/ui/local-date'
import { toast } from '@/components/ui/toast'
import { TASK_CLIENT_MAX, TASK_NOTES_MAX, TASK_TITLE_MAX, type TeamTask, plusDays, taskProblem, teamTaskLine, ymdOf } from '@/lib/touchpoint/home'
import { plural } from '@/lib/touchpoint/today'

// The team's own tasks (v154TaskDialog, v154TkHtml): New task and a task's own window, on Today and on Tasks, and the
// Team tasks card above the post-call to-dos. Saved for the whole team (ai_settings team_tasks).

const btn = 'rounded-sm border border-line px-3.5 py-2 text-[14px] font-semibold text-ink hover:border-line-2 disabled:opacity-60'
const ghost = 'rounded-sm px-3 py-2 text-[14px] font-semibold text-ink-2 hover:bg-sunk hover:text-ink disabled:opacity-60'
const primary = 'rounded-sm bg-action px-4 py-2 text-[14px] font-semibold text-action-ink hover:bg-action-hover disabled:opacity-60'
const input = 'mt-1 block w-full rounded-sm border border-line bg-panel px-3 py-2 text-[14.5px] font-normal text-ink placeholder:text-ink-3'
const label = 'mb-3 block text-[13px] font-semibold text-ink'
const DOWN = 'the dashboard could not be reached'

/** Done or open again, with Undo in the message (v154TaskDone). */
export async function setTaskDone(id: string, done: boolean): Promise<boolean> {
  const r = await doneTeamTask(id, done).catch(() => ({ ok: false as const, error: 'Could not save the task: ' + DOWN }))
  if (!r.ok) {
    toast(r.error, 'warn')
    return false
  }
  toast(done ? 'Task done' : 'Task open again', 'ok', { label: 'Undo', run: () => void setTaskDone(id, !done) })
  return true
}

/**
 * New task, or a task's own window (`task`): what needs to happen, the client or workspace, a due date and notes; a
 * task on file can be marked done or deleted (Delete asks once more).
 */
export function TaskDialog({ task, clients, today, onClose }: { task: TeamTask | null; clients: string[]; today: string; onClose: () => void }) {
  const [title, setTitle] = useState(task?.title ?? '')
  const [client, setClient] = useState(task?.client ?? '')
  const [due, setDue] = useState(task ? task.due : plusDays(today, 1))
  const [notes, setNotes] = useState(task?.notes ?? '')
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const [sure, setSure] = useState(false)
  const first = useRef<HTMLInputElement>(null)
  useEffect(() => {
    first.current?.focus()
  }, [])

  const save = async () => {
    const problem = taskProblem(title, due)
    if (problem) return setMsg(problem)
    if (busy) return
    setBusy(true)
    const r = await saveTeamTask({ id: task?.id, title, client, due, notes }).catch(() => ({ ok: false as const, error: 'Could not save the task: ' + DOWN }))
    setBusy(false)
    if (!r.ok) return setMsg(r.error)
    toast(task ? 'Task saved' : 'Task created')
    onClose()
  }
  const del = async () => {
    if (!task) return
    if (!sure) return setSure(true)
    setBusy(true)
    const r = await deleteTeamTask(task.id).catch(() => ({ ok: false as const, error: 'Could not delete the task: ' + DOWN }))
    setBusy(false)
    if (!r.ok) return setMsg(r.error)
    toast('Task deleted')
    onClose()
  }
  const done = async () => {
    if (!task) return
    setBusy(true)
    const ok = await setTaskDone(task.id, !task.done)
    setBusy(false)
    if (ok) onClose()
  }

  return (
    <Dialog
      open
      onClose={onClose}
      kicker="Touchpoint · Tasks"
      title={task ? 'Task' : 'New task'}
      width={520}
      footer={
        <>
          {task ? (
            <>
              <button type="button" className={ghost} disabled={busy} onClick={() => void del()}>
                {sure ? 'Delete it for the team?' : 'Delete'}
              </button>
              <button type="button" className={btn} disabled={busy} onClick={() => void done()}>
                {task.done ? 'Mark not done' : 'Mark done'}
              </button>
            </>
          ) : null}
          <span className="grow" />
          <button type="button" className={ghost} onClick={onClose}>
            Cancel
          </button>
          <button type="button" className={primary} disabled={busy} onClick={() => void save()}>
            {task ? 'Save' : 'Create task'}
          </button>
        </>
      }
    >
      <form
        onSubmit={(e) => {
          e.preventDefault()
          void save()
        }}
      >
        <label className={label}>
          What needs to happen?
          <input ref={first} className={input} maxLength={TASK_TITLE_MAX} placeholder="e.g. Confirm the proposal review date" value={title} onChange={(e) => setTitle(e.target.value)} />
        </label>
        <label className={label}>
          Client or workspace <small className="font-normal text-ink-3">Optional</small>
          <input
            className={input}
            maxLength={TASK_CLIENT_MAX}
            list="team-task-clients"
            placeholder="e.g. Example Wealth Partners"
            value={client}
            onChange={(e) => setClient(e.target.value)}
          />
          <datalist id="team-task-clients">
            {clients.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </label>
        <label className={label}>
          Due date <small className="font-normal text-ink-3">Optional</small>
          <input className={input} type="date" value={due} onChange={(e) => setDue(e.target.value)} />
        </label>
        <label className={label}>
          Notes <small className="font-normal text-ink-3">Optional</small>
          <textarea className={input} rows={3} maxLength={TASK_NOTES_MAX} placeholder="Add context for the next step" value={notes} onChange={(e) => setNotes(e.target.value)} />
        </label>
        <p className="text-[13px] text-ink-3">Saved for the team. It shows on Today and on Tasks.</p>
        <p role="status" aria-live="polite" className="mt-2 min-h-5 text-[13.5px] font-semibold text-bad" data-testid="task-msg">
          {msg}
        </p>
      </form>
    </Dialog>
  )
}

/**
 * Tasks' Team tasks card, above the post-call to-dos (v154TkHtml): the open ones, each with a tick and Open; the done
 * ones folded under their count.
 */
export function TeamTasksCard({ tasks, clients, now, error }: { tasks: TeamTask[]; clients: string[]; now: number; error: string | null }) {
  const hydrated = useHydrated()
  const t = useNow(now)
  const today = ymdOf(t, hydrated ? undefined : 'UTC')
  // a tick shows at once; the page's data follows
  const [ticks, setTicks] = useState<{ tasks: TeamTask[]; by: Record<string, boolean> }>({ tasks, by: {} })
  const by = ticks.tasks === tasks ? ticks.by : {}
  const [open, setOpen] = useState<{ task: TeamTask | null } | null>(null)
  const list = tasks.map((x) => (x.id in by ? { ...x, done: by[x.id] } : x))
  const todo = list.filter((x) => !x.done)
  const done = list.filter((x) => x.done)

  const tick = async (x: TeamTask, v: boolean) => {
    setTicks((s) => ({ tasks, by: { ...(s.tasks === tasks ? s.by : {}), [x.id]: v } }))
    if (!(await setTaskDone(x.id, v))) setTicks((s) => ({ tasks, by: { ...(s.tasks === tasks ? s.by : {}), [x.id]: !v } }))
  }

  const row = (x: TeamTask) => (
    <li key={x.id} className="flex items-start gap-2.5 border-t border-line py-2.5 first:border-t-0" data-testid="team-task">
      <input type="checkbox" className="mt-1 h-4 w-4 shrink-0 accent-[var(--color-action)]" aria-label={'Done: ' + x.title} checked={x.done} onChange={(e) => void tick(x, e.target.checked)} />
      <span className="min-w-0 grow">
        <b className={`block text-[14.5px] font-semibold [overflow-wrap:anywhere] ${x.done ? 'text-ink-3 line-through' : 'text-ink'}`}>{x.title}</b>
        <small className="block text-[12.5px] text-ink-3 [overflow-wrap:anywhere]">{teamTaskLine(x, today)}</small>
      </span>
      <button type="button" className="shrink-0 rounded-sm border border-line bg-panel px-2.5 py-1 text-[13px] font-semibold text-ink hover:border-line-2" onClick={() => setOpen({ task: x })}>
        Open
      </button>
    </li>
  )

  return (
    <section className="mb-4 rounded-lg border border-line bg-panel p-4 shadow-card sm:p-5" aria-labelledby="tt-h" data-testid="team-tasks">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-3">
        <h2 id="tt-h" className="font-display text-[22px] font-semibold leading-tight text-ink">
          Team tasks <small className="ml-1 align-middle font-sans text-[13px] font-semibold text-ink-3">{todo.length} open</small>
        </h2>
        <button type="button" className={primary} onClick={() => setOpen({ task: null })}>
          + New task
        </button>
      </div>
      {error ? <p className="mb-2 text-[13.5px] text-bad">Could not read the team tasks: {error}</p> : null}
      {todo.length ? (
        <ul>{todo.map(row)}</ul>
      ) : error ? null : (
        <p className="text-[14px] text-ink-3">No team tasks open. New task adds one for the team; it shows here and on Today.</p>
      )}
      {done.length ? (
        <details className="mt-2">
          <summary className="cursor-pointer text-[13px] text-ink-3">{plural(done.length, 'done task')}</summary>
          <ul>{done.slice(0, 20).map(row)}</ul>
        </details>
      ) : null}
      {open ? <TaskDialog key={open.task?.id ?? 'new'} task={open.task} clients={clients} today={today} onClose={() => setOpen(null)} /> : null}
    </section>
  )
}
