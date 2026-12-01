import 'server-only'
import { type Supa, readSetting } from '@/lib/catalyst/run'
import { type Seen, seenOf, shouldMark, withMark } from './seen'

// Who on the team has opened what (v155Seen): ai_settings `review_seen` {key: {by, at}}, the last 60 days, the keys the
// current dashboard uses, so a thing opened in either app reads Under review in both.

/** Marks `key` opened by `by`, unless they opened it in the last six hours; the marks as they now stand. */
export async function markSeen(supabase: Supa, key: string, by: string): Promise<Seen> {
  const cur = seenOf(await readSetting(supabase, 'review_seen'))
  const now = Date.now()
  if (!shouldMark(cur, key, by, now)) return cur
  const at = new Date(now).toISOString()
  const value = withMark(cur, key, { by, at }, now)
  const { error } = await supabase.from('ai_settings').upsert({ key: 'review_seen', value, updated_by: by, updated_at: at }, { onConflict: 'key' })
  if (error) throw new Error(error.message)
  return value
}
