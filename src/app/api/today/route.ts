import { NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/auth'
import { sameOrigin } from '@/lib/same-origin'
import { createClient } from '@/lib/supabase/server'
import { allRead, quickPick, withQuick, withRead } from '@/lib/touchpoint/home'
import { patchHomePrefs } from '@/lib/touchpoint/prefs'

// POST /api/today: the person's own Today state (v154Go, v154AllRead, v154QSave, v154QReset), saved as the signed-in
// teammate in their own ap_prefs row. {op: 'read', key}: an update was opened. {op: 'allRead'}: Mark all read.
// {op: 'quick', keys}: the quick start picked (null: the usual ones). A Route Handler, not a Server Action: opening an
// update also leaves the page, and a request sent with keepalive outlives that.

type Body = { op?: unknown; key?: unknown; keys?: unknown }

export async function POST(req: Request) {
  if (!sameOrigin(req)) return NextResponse.json({ ok: false, error: 'Not from this dashboard.' }, { status: 403 })
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ ok: false, error: 'You are signed out. Sign in again.' }, { status: 401 })
  const body = ((await req.json().catch(() => null)) ?? {}) as Body
  const supabase = await createClient()
  try {
    if (body.op === 'read') {
      const key = typeof body.key === 'string' ? body.key : ''
      if (!key || key.length > 300) return NextResponse.json({ ok: false, error: 'That is not an update.' }, { status: 400 })
      const prefs = await patchHomePrefs(supabase, user.id, (p, now) => withRead(p, key, now))
      return NextResponse.json({ ok: true, prefs }, { headers: { 'cache-control': 'no-store' } })
    }
    if (body.op === 'allRead') {
      const prefs = await patchHomePrefs(supabase, user.id, (p, now) => allRead(p, now))
      return NextResponse.json({ ok: true, prefs }, { headers: { 'cache-control': 'no-store' } })
    }
    if (body.op === 'quick') {
      let keys: ReturnType<typeof withQuick>['quick'] | null = null
      if (body.keys !== null) {
        const pick = quickPick(Array.isArray(body.keys) ? body.keys.map(String) : [])
        if (!pick.ok) return NextResponse.json({ ok: false, error: pick.error }, { status: 400 })
        keys = pick.keys
      }
      const prefs = await patchHomePrefs(supabase, user.id, (p) => withQuick(p, keys ?? null))
      return NextResponse.json({ ok: true, prefs }, { headers: { 'cache-control': 'no-store' } })
    }
    return NextResponse.json({ ok: false, error: 'Nothing to save.' }, { status: 400 })
  } catch (e) {
    return NextResponse.json({ ok: false, error: e instanceof Error ? e.message : 'Could not save that.' }, { status: 500 })
  }
}
