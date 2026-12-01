// Tasks as one list (v166, the mockup's All tasks): every post-call to-do and every team task together, with a search
// and Open tasks, Overdue, Due today or Completed. Overdue first (the oldest first), then due today, then by due date,
// then the ones with no date; Completed newest first. By call is the Tasks page as it was. Pure: the page and the tests
// both use it.

import type { CallMeta, CallOutput } from '@/lib/catalyst/calls'
import { type TeamTask, mdText } from './home'
import { plural } from './today'

const str = (v: unknown) => (v === null || v === undefined ? '' : String(v))
const YMD = /^\d{4}-\d{2}-\d{2}$/

export type ListTask = {
  kind: 'call' | 'team'
  /** the to-do's id on its call, or the team task's id */
  id: string
  /** a to-do's call_outputs row and its call (Fathom's id) */
  out: string
  call: string
  title: string
  due: string
  owner: string
  /** the call's title, or the team task's client (else Team task) */
  where: string
  prod: 'Catalyst' | 'Touchpoint'
  done: boolean
  /** when it was ticked off (else when its row last changed), for Completed */
  at: string
}

/** Every to-do of every call whose post-call actions are written (v166TkAll): the call's title is the team's, else the
 * one the actions saved, else Call. */
export function callTodos(outputs: Record<string, CallOutput>, meta: Record<string, CallMeta>): ListTask[] {
  const out: ListTask[] = []
  for (const o of Object.values(outputs)) {
    if (o.status !== 'done') continue
    const where = meta[o.call_id]?.title || o.call_title || 'Call'
    for (const t of o.tasks) {
      if (!t || !t.text) continue
      out.push({
        kind: 'call', id: t.id, out: o.id, call: o.call_id, title: t.text, due: YMD.test(t.due) ? t.due : '', owner: t.owner, where, prod: 'Catalyst',
        done: t.done, at: t.done_at || o.updated_at || o.created_at || '',
      })
    }
  }
  return out
}

/** The team's own tasks, open and done. */
export function teamTodos(team: TeamTask[]): ListTask[] {
  return team
    .filter((t) => t.title)
    .map((t) => ({
      kind: 'team' as const, id: t.id, out: '', call: '', title: t.title, due: t.due, owner: '', where: t.client || 'Team task', prod: 'Touchpoint' as const,
      done: t.done, at: t.done_at || t.at || t.created_at || '',
    }))
}

export const TASK_FILTERS = [
  ['open', 'Open tasks'],
  ['over', 'Overdue'],
  ['today', 'Due today'],
  ['done', 'Completed'],
] as const
export type TaskFilter = (typeof TASK_FILTERS)[number][0]

/** A row's key: its kind, its call's row for a to-do (two calls can have a task t1), and its id. */
export const rowKey = (t: Pick<ListTask, 'kind' | 'out' | 'id'>) => t.kind + ':' + (t.kind === 'call' ? t.out + ':' : '') + t.id

function picked(all: ListTask[], f: TaskFilter, today: string): ListTask[] {
  const L = all.filter((t) => (f === 'done' ? t.done : !t.done))
  if (f === 'over') return L.filter((t) => t.due && t.due < today)
  if (f === 'today') return L.filter((t) => t.due === today)
  return L
}

const rank = (t: ListTask, today: string) => (!t.due ? 3 : t.due < today ? 0 : t.due === today ? 1 : 2)

/** The list a filter and a search show, in order, and how many each filter holds (v166TkList). */
export function taskList(all: ListTask[], f: TaskFilter, q: string, today: string): { list: ListTask[]; n: Record<TaskFilter, number> } {
  const s = str(q).trim().toLowerCase()
  let L = picked(all, f, today)
  if (s) L = L.filter((t) => [t.title, t.where, t.owner].join(' ').toLowerCase().includes(s))
  if (f === 'done') L = [...L].sort((a, b) => b.at.localeCompare(a.at))
  else
    L = [...L].sort((a, b) => {
      const r = rank(a, today) - rank(b, today)
      if (r) return r
      if (a.due && b.due && a.due !== b.due) return a.due.localeCompare(b.due)
      return b.at.localeCompare(a.at)
    })
  const n = Object.fromEntries(TASK_FILTERS.map(([k]) => [k, picked(all, k, today).length])) as Record<TaskFilter, number>
  return { list: L, n }
}

/** "6 open tasks · 3 overdue · 1 due today. Clear owners and direct links to the work." */
export const taskListSub = (n: Record<TaskFilter, number>) =>
  plural(n.open, 'open task') + ' · ' + n.over + ' overdue · ' + n.today + ' due today. Clear owners and direct links to the work.'

/** A row's chip: Done (with its day), Overdue · Nov 26, Due today, Due Dec 4, or No due date for a team task. */
export function taskChip(t: ListTask, today: string, day: (iso: string) => string): { tone: 'good' | 'bad' | 'warn' | 'info' | 'soft'; text: string } | null {
  if (t.done) return { tone: 'good', text: 'Done' + (t.at ? ' · ' + day(t.at) : '') }
  if (!t.due) return t.kind === 'team' ? { tone: 'soft', text: 'No due date' } : null
  if (t.due < today) return { tone: 'bad', text: 'Overdue · ' + mdText(t.due) }
  if (t.due === today) return { tone: 'warn', text: 'Due today' }
  return { tone: 'info', text: 'Due ' + mdText(t.due) }
}

/** What a filter says when it has nothing. */
export function taskListEmpty(f: TaskFilter, q: string): string {
  if (q.trim()) return 'No task matches “' + q.trim() + '”.'
  return f === 'done' ? 'Nothing ticked off yet.' : f === 'over' ? 'Nothing overdue.' : f === 'today' ? 'Nothing due today.' : 'No open tasks. New task adds one for the team.'
}
