import 'server-only'
import type { Supa } from '@/lib/catalyst/run'
import { type HomePrefs, prefsOf } from './home'

// Each person's own Today state (v154: what they have read, their quick start), kept where the current dashboard's
// saved workspace lives: ap_prefs, one row per person, at prefs.rd.v154 ({base, read, quick}). The row is read fresh
// and only that part is replaced, so the rest of the person's saved workspace stays as it was.
//
// The current dashboard saves its whole prefs object on its own saves (apPrefsPush), without this part, so what is
// saved here is lost the next time the person's workspace is saved there. See CLAUDE.md, Gotchas.

type Row = Record<string, unknown>
const obj = (v: unknown): Row => {
  let x = v
  if (typeof x === 'string') {
    try {
      x = JSON.parse(x)
    } catch {
      return {}
    }
  }
  return x && typeof x === 'object' && !Array.isArray(x) ? (x as Row) : {}
}

/** Change the person's Today state: `fn` gets what is saved (a missing base is a week before now) and returns what to keep. */
export async function patchHomePrefs(supabase: Supa, userId: string, fn: (cur: HomePrefs, now: number) => HomePrefs): Promise<HomePrefs> {
  const got = await supabase.from('ap_prefs').select('prefs').eq('user_id', userId).maybeSingle()
  if (got.error) throw new Error(got.error.message)
  const prefs = obj(got.data?.prefs)
  const rd = obj(prefs.rd)
  const now = Date.now()
  const next = fn(prefsOf(rd.v154, now), now)
  const value = { ...(got.data ? prefs : { v: 1 }), rd: { ...rd, v154: next } }
  const { error } = await supabase.from('ap_prefs').upsert({ user_id: userId, prefs: value, updated_at: new Date(now).toISOString() }, { onConflict: 'user_id' })
  if (error) throw new Error(error.message)
  return next
}
