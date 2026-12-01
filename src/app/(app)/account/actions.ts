'use server'

import { refresh } from 'next/cache'
import { getCurrentUser } from '@/lib/auth'
import { createClient } from '@/lib/supabase/server'
import { validZone } from '@/lib/tz'

// Your account's Time zone (v160): each person's own, in their ap_profiles row (`time_zone`, an IANA name; null is
// Automatic, this computer's zone), saved as the signed-in teammate (the row rule lets each person change only theirs).

export type ZoneRes = { ok: true; zone: string | null } | { ok: false; error: string }

export async function saveTimeZone(zone: string | null): Promise<ZoneRes> {
  const user = await getCurrentUser()
  if (!user) return { ok: false, error: 'You are signed out. Sign in again.' }
  const z = zone === null || zone === '' ? null : validZone(zone)
  if (zone && !z) return { ok: false, error: 'That is not a time zone this dashboard knows. Pick one from the list.' }
  const supabase = await createClient()
  const { data, error } = await supabase.from('ap_profiles').update({ time_zone: z }).eq('id', user.id).select('id')
  if (error) return { ok: false, error: 'Could not save your time zone: ' + error.message }
  if (!data?.length) return { ok: false, error: 'Could not save your time zone: your profile was not found. Sign out and in again.' }
  refresh()
  return { ok: true, zone: z }
}
