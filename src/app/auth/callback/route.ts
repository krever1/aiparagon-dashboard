import { NextResponse, type NextRequest } from 'next/server'
import { isTeamEmail } from '@/lib/config'
import { googleErrorWord } from '@/lib/google-signin'
import { safeNext } from '@/lib/nav'
import { createClient } from '@/lib/supabase/server'

/**
 * Where Google sign-in comes back (through Supabase): the code is swapped for the session (its verifier is in a cookie
 * this browser got when it set off, so a code opened anywhere else does nothing), then only a team account stays
 * signed in. Errors go back to the sign-in page as one word it explains.
 */
/** A redirect to a path on this site, given as a path: the server's own idea of its host can differ from the address
 * the browser used (the session cookies are that address's), so the browser fills in its own. */
function goTo(path: string) {
  return new NextResponse(null, { status: 307, headers: { location: path, 'cache-control': 'no-store' } })
}

export async function GET(request: NextRequest) {
  const url = request.nextUrl
  const next = url.searchParams.get('next')
  const back = (word: string | null) => {
    const q = new URLSearchParams()
    if (word === 'denied') q.set('denied', '1')
    else if (word) q.set('google', word)
    if (next && word !== 'denied') q.set('next', next)
    return goTo('/login?' + q.toString())
  }

  const error = url.searchParams.get('error') || url.searchParams.get('error_code')
  if (error) return back(googleErrorWord(error, url.searchParams.get('error_description') || ''))
  const code = url.searchParams.get('code')
  if (!code) return back('failed')

  const supabase = await createClient()
  const { data, error: swap } = await supabase.auth.exchangeCodeForSession(code)
  if (swap || !data.user) return back(googleErrorWord(swap?.code || '', swap?.message || ''))
  if (!isTeamEmail(data.user.email)) {
    await supabase.auth.signOut({ scope: 'local' })
    return back('denied')
  }
  // the page asked for, with its own query (?tab=...) if it had one
  return goTo(safeNext(next))
}
