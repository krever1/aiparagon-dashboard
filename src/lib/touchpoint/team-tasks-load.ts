import 'server-only'
import { createClient } from '@/lib/supabase/server'
import { type TeamTask, teamTasksOf } from './home'

/** The team's own tasks (ai_settings team_tasks), read as the signed-in teammate, for Tasks' Team tasks card. */
export async function loadTeamTasks(): Promise<{ tasks: TeamTask[]; error: string | null; now: number }> {
  const supabase = await createClient()
  const { data, error } = await supabase.from('ai_settings').select('value').eq('key', 'team_tasks').maybeSingle()
  return { tasks: error ? [] : teamTasksOf(data?.value), error: error ? error.message || 'no answer' : null, now: Date.now() }
}
