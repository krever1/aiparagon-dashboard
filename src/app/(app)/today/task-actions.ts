'use server'

import { refresh } from 'next/cache'
import { getCurrentUser } from '@/lib/auth'
import { patchSetting } from '@/lib/catalyst/settings'
import { createClient } from '@/lib/supabase/server'
import { TASK_CLIENT_MAX, TASK_NOTES_MAX, TASK_TITLE_MAX, TEAM_TASKS_MAX, type TeamTask, taskProblem, teamTasksOf } from '@/lib/touchpoint/home'

// The team's own tasks (v154TaskSave, v154TaskDone, v154TaskDel), saved as the signed-in teammate in ai_settings
// `team_tasks` ({items: [{id, title, client, due, notes, done, by, created_at, at, done_at, done_by}]}), the current
// dashboard's shape. Every save reads the row fresh and changes only the one task, so a teammate's task saved in
// between is kept. They show on Today and on Tasks, in both dashboards.

const SIGNED_OUT = 'You are signed out. Sign in again.'
const str = (v: unknown) => (v === null || v === undefined ? '' : String(v))
const msgOf = (e: unknown) => (e instanceof Error ? e.message : str(e)) || 'no answer'

export type TaskRes = { ok: true; tasks: TeamTask[] } | { ok: false; error: string }

type Raw = Record<string, unknown>
const itemsOf = (cur: Record<string, unknown>): Raw[] => (Array.isArray(cur.items) ? (cur.items as unknown[]).filter((t): t is Raw => !!t && typeof t === 'object') : [])

/** Reads the tasks fresh, lets `fn` change them (null: nothing to change), and saves; the tasks as they now stand. */
async function put(by: string, fn: (items: Raw[]) => Raw[] | null): Promise<TeamTask[]> {
  const supabase = await createClient()
  const value = await patchSetting(supabase, 'team_tasks', by, (cur) => {
    const next = fn(itemsOf(cur))
    return next ? { items: next.slice(0, TEAM_TASKS_MAX) } : null
  })
  return teamTasksOf(value)
}

/** New task, or a task changed (`id`): what needs to happen, for whom, by when, and notes. */
export async function saveTeamTask(input: { id?: string; title: string; client: string; due: string; notes: string }): Promise<TaskRes> {
  const user = await getCurrentUser()
  if (!user) return { ok: false, error: SIGNED_OUT }
  const id = str(input?.id)
  const title = str(input?.title).trim().slice(0, TASK_TITLE_MAX)
  const client = str(input?.client).trim().slice(0, TASK_CLIENT_MAX)
  const due = str(input?.due).trim()
  const notes = str(input?.notes).trim().slice(0, TASK_NOTES_MAX)
  const problem = taskProblem(title, due)
  if (problem) return { ok: false, error: problem }
  const now = new Date().toISOString()
  let found = true
  try {
    const tasks = await put(user.name, (items) => {
      if (id) {
        const t = items.find((x) => str(x.id) === id)
        if (!t) {
          found = false
          return null
        }
        Object.assign(t, { title, client, due, notes, at: now, edited_by: user.name })
        return items
      }
      const fresh = { id: 'tt-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), title, client, due, notes, done: false, by: user.name, created_at: now, at: now }
      return [fresh, ...items]
    })
    if (!found) return { ok: false, error: 'Could not save the task: it was deleted.' }
    refresh()
    return { ok: true, tasks }
  } catch (e) {
    return { ok: false, error: 'Could not save the task: ' + msgOf(e) }
  }
}

/** Done, or open again, for the team. */
export async function doneTeamTask(id: string, done: boolean): Promise<TaskRes> {
  const user = await getCurrentUser()
  if (!user) return { ok: false, error: SIGNED_OUT }
  const key = str(id)
  let found = true
  try {
    const tasks = await put(user.name, (items) => {
      const t = items.find((x) => str(x.id) === key)
      if (!t) {
        found = false
        return null
      }
      t.done = !!done
      t.done_at = done ? new Date().toISOString() : null
      t.done_by = done ? user.name : null
      return items
    })
    if (!found) return { ok: false, error: 'Could not save the task: it was deleted.' }
    refresh()
    return { ok: true, tasks }
  } catch (e) {
    return { ok: false, error: 'Could not save the task: ' + msgOf(e) }
  }
}

/** Deleted for the team. */
export async function deleteTeamTask(id: string): Promise<TaskRes> {
  const user = await getCurrentUser()
  if (!user) return { ok: false, error: SIGNED_OUT }
  const key = str(id)
  try {
    const tasks = await put(user.name, (items) => {
      const next = items.filter((x) => str(x.id) !== key)
      return next.length === items.length ? null : next
    })
    refresh()
    return { ok: true, tasks }
  } catch (e) {
    return { ok: false, error: 'Could not delete the task: ' + msgOf(e) }
  }
}
