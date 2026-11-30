'use server'

import { refresh } from 'next/cache'
import { getCurrentUser } from '@/lib/auth'
import { patchSetting } from '@/lib/catalyst/settings'
import { type SavedKind, savePatch, savedIdOk } from '@/lib/pipeline/saved'
import { createClient } from '@/lib/supabase/server'

// Save (☆) on an ad or a post (v158Toggle): kept for the whole team in ai_settings saved_items {ads: {id: {by, at}},
// posts: {id: {by, at}}}, read fresh and merged. A saved ad that was switched out of the next ads brief goes back in.

const str = (v: unknown) => (v === null || v === undefined ? '' : String(v))
const msgOf = (e: unknown) => (e instanceof Error ? e.message : str(e)) || 'something went wrong'

export type SaveResult = { ok: true; on: boolean; toast: string } | { ok: false; error: string }

export async function saveItem(input: { kind: SavedKind; id: string; on: boolean }): Promise<SaveResult> {
  const user = await getCurrentUser()
  if (!user) return { ok: false, error: 'You are signed out. Sign in again.' }
  const kind = input?.kind === 'ads' || input?.kind === 'posts' ? input.kind : null
  const id = str(input?.id)
  if (!kind || !savedIdOk(id)) return { ok: false, error: 'Could not save: that is not an ad or a post.' }
  const on = input.on === true
  const supabase = await createClient()
  // who saved it, as the current dashboard names them (v155Me): the teammate's name, an email's part before the @
  const mark = { by: user.name.split('@')[0] || 'Someone', at: new Date().toISOString() }
  try {
    await patchSetting(supabase, 'saved_items', user.email, (cur) => savePatch(cur, kind, id, on, mark))
  } catch (e) {
    return { ok: false, error: 'Could not save: ' + msgOf(e) }
  }
  if (kind === 'ads' && on) {
    // a saved ad goes in the next ads brief; a failure here leaves it saved, as before
    await supabase.from('ad_records').update({ in_brief: true }).eq('id', id).eq('in_brief', false)
  }
  refresh()
  return {
    ok: true,
    on,
    toast: on ? (kind === 'ads' ? 'Saved. It goes in the next ads brief, and Build a brief offers it.' : 'Saved. Build a brief reads it.') : 'Taken out of saved.',
  }
}
