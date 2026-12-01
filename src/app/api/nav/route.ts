import { NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/auth'
import { prefsOf } from '@/lib/touchpoint/home'
import { loadToday } from '@/lib/touchpoint/today-load'
import { navCountsOf } from '@/lib/touchpoint/updates'

// GET /api/nav: the sidebar's counts (v161) for the signed-in teammate: what waits on Approvals (its keys, so the page
// takes this browser's skips off), the open tasks and their own unread updates, from the same reads Today makes. A Route
// Handler, not a Server Action: the sidebar asks as a page loads, and an action started then holds up the page's own
// navigations (see CLAUDE.md, Gotchas).

export async function GET() {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ ok: false }, { status: 401 })
  try {
    const data = await loadToday(user.id)
    const now = Date.now()
    return NextResponse.json({ ok: true, ...navCountsOf(data, prefsOf(data.prefs, data.now), now) }, { headers: { 'cache-control': 'no-store' } })
  } catch {
    return NextResponse.json({ ok: false }, { status: 500, headers: { 'cache-control': 'no-store' } })
  }
}
