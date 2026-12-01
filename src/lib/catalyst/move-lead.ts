import 'server-only'
import type { Lead } from './leads'
import { MOVES_KEY, moveOf, withMove } from './moves'
import { type Supa, setStage } from './run'
import { patchSetting } from './settings'

/**
 * Moves a lead to a stage (every e1_leads row of the person) and, when it went somewhere new, logs the move for the team
 * (v154's v136SetStage wrapper). The move stands when the log cannot be saved; `by` is the teammate's name, as v154Me.
 */
export async function moveLead(supabase: Supa, lead: Lead, from: string, to: string, user: { name: string; email: string }): Promise<void> {
  await setStage(supabase, lead, to)
  if (!to || from === to) return
  try {
    await patchSetting(supabase, MOVES_KEY, user.email, (cur) => withMove(cur, moveOf(lead, from, to, user.name || user.email)))
  } catch {
    // the lead moved; only Today's line about it is missing
  }
}
