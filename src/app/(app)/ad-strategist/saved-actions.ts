'use server'

import { refresh } from 'next/cache'
import { getCurrentUser } from '@/lib/auth'
import { patchSetting } from '@/lib/catalyst/settings'
import { objOf } from '@/lib/catalyst/setup'
import type { SavedKind } from '@/lib/pipeline/saved'
import { createClient } from '@/lib/supabase/server'

// Save (☆) on an ad or a post (v158Toggle): kept for the whole team in ai_settings saved_items {ads: {id: {by, at}},
// posts: {id: {by, at}}}, read fresh and merged. A saved ad that was switched out of the next ads brief goes back in.

const ID = /^[0-9a-f-]{36}$/i
const str = (v: unknown) => (v === null || v === undefined ? '' : String(v))
const msgOf = (e: unknown) => (e instanceof Error ? e.message : str(e)) || 'something went wrong'

export type SaveResult = { ok: true; on: boolean; toast: string } | { ok: false; error: string }

export async function saveItem(input: { kind: SavedKind; id: string; on: boolean }): Promise<SaveResult> {
  const user = await getCurrentUser()
  if (!user) return { ok: false, error: 'You are signed out. Sign in again.' }
  const kind = input?.kind === 'ads' || input?.kind === 'posts' ? input.kind : null
  const id = str(input?.id)
  if (!kind || !ID.test(id)) return { ok: false, error: 'Could not save: that is not an ad or a post.' }
  const on = input.on === true
  const supabase = await createClient()
  const by = user.name.split('@')[0]
  const at = new Date().toISOString()
  try {
    await patchSetting(supabase, 'saved_items', user.email, (cur) => {
      const m = { ...objOf(cur[kind]) }
      if (on) m[id] = { by, at }
      else if (id in m) delete m[id]
      else return null
      return { [kind]: m }
    })
  } catch (e) {
    return { ok: false, error: 'Could not save: ' + msgOf(e) }
  }
  if (kind === 'ads' && on) {
    // a saved ad goes in the next ads brief (an error here keeps it saved)
    await supabase.from('ad_records').update({ in_brief: true }).eq('id', id).eq('in_brief', false)
  }
  refresh()
  return {
    ok: true,
    on,
    toast: on ? (kind === 'ads' ? 'Saved. It goes in the next ads brief, and Build a brief offers it.' : 'Saved. Build a brief reads it.') : 'Taken out of saved.',
  }
}
