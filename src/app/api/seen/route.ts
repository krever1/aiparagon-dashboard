import { NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/auth'
import { sameOrigin } from '@/lib/same-origin'
import { createClient } from '@/lib/supabase/server'
import { markSeen } from '@/lib/touchpoint/seen-save'

// POST /api/seen {key}: someone on the team opened a thing that waits for a review (v155Seen), as the signed-in
// teammate. A Route Handler, not a Server Action: the click that opens the thing also leaves the page (often for the
// current dashboard), and a request sent with keepalive outlives that.

/** The keys Approvals gives what waits (a brief, an ad image, a draft, a reply, a lead, a comment). */
const KEY = /^(brief|ad|draft|reply|lead|cmt):[^\s]{1,300}$/

export async function POST(req: Request) {
  if (!sameOrigin(req)) return NextResponse.json({ ok: false, error: 'Not from this dashboard.' }, { status: 403 })
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ ok: false, error: 'You are signed out. Sign in again.' }, { status: 401 })
  const body = (await req.json().catch(() => null)) as { key?: unknown } | null
  const key = typeof body?.key === 'string' ? body.key : ''
  if (!KEY.test(key)) return NextResponse.json({ ok: false, error: 'That is not something waiting for a review.' }, { status: 400 })
  try {
    const seen = await markSeen(await createClient(), key, user.name.split('@')[0] || 'Someone')
    return NextResponse.json({ ok: true, seen }, { headers: { 'cache-control': 'no-store' } })
  } catch (e) {
    return NextResponse.json({ ok: false, error: e instanceof Error ? e.message : 'Could not save that.' }, { status: 500 })
  }
}
