import 'server-only'
import { cache } from 'react'
import { getCurrentUser } from '@/lib/auth'
import { createClient } from '@/lib/supabase/server'
import { ZONE_MAX } from './tz'

/**
 * The signed-in teammate's own time zone (v160: ap_profiles.time_zone) as saved, or null for Automatic. Read as the
 * teammate (their own row), once per request. Quiet when the read fails (the column not added yet, the profile missing,
 * signed out): the dashboard then shows this computer's zone, as before. Whoever shows a date checks the zone is one it
 * knows (`validZone`), so a zone this browser does not know is Automatic.
 */
export const savedTimeZone = cache(async (): Promise<string | null> => {
  try {
    const user = await getCurrentUser()
    if (!user) return null
    const supabase = await createClient()
    const r = await supabase.from('ap_profiles').select('time_zone').eq('id', user.id).maybeSingle()
    if (r.error) return null
    const z = (r.data as { time_zone?: unknown } | null)?.time_zone
    return typeof z === 'string' && z.trim() && z.trim().length <= ZONE_MAX ? z.trim() : null
  } catch {
    return null
  }
})
