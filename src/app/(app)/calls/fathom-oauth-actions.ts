'use server'

import { refresh } from 'next/cache'
import { getCurrentUser } from '@/lib/auth'
import { N8nError, callN8n } from '@/lib/n8n'

// Connect with Fathom (the current dashboard's v172): Integrations · Fathom Connect (`fathom-oauth`) keeps each
// teammate's own Fathom login (Fathom's OAuth, scope public_api), and Dashboard · Fathom Proxy reads their own
// recordings with it (its status then says via 'own'), else the team's API key as before. `start` gives Fathom's
// sign-in address; it comes back through n8n to the return page on the current dashboard's site (oauth-done.html),
// which tells this window. No token ever comes here: the proxy uses it in n8n.

const SIGNED_OUT = 'You are signed out. Sign in again.'
const str = (v: unknown) => (v === null || v === undefined ? '' : String(v))
const msgOf = (e: unknown) => (e instanceof Error ? e.message : str(e)) || 'no answer'
const CONNECT = { what: 'Fathom', workflow: 'Integrations · Fathom Connect' }
const DONE = /^https:\/\/aiparagon(-[a-z0-9-]+-kaesers-projects)?\.vercel\.app\/oauth-done\.html\?mode=(popup|tab)(&back=[^#\s]*)?$/
const AUTHORIZE = /^https:\/\/fathom\.video\/external\/v1\/oauth2\/authorize\?/

export type FathomOwn =
  | { ok: true; connected: boolean; name: string; since: number; url?: string }
  | { ok: false; code: string; error: string }

export async function fathomOauth(action: 'start' | 'status' | 'disconnect', returnTo = ''): Promise<FathomOwn> {
  if (!(await getCurrentUser())) return { ok: false, code: 'unauthorized', error: SIGNED_OUT }
  if (!['start', 'status', 'disconnect'].includes(action)) return { ok: false, code: 'bad_request', error: 'Unknown action.' }
  const back = str(returnTo)
  if (action === 'start' && (!DONE.test(back) || back.length > 1500)) return { ok: false, code: 'bad_request', error: 'That return address is not allowed.' }
  let j: Record<string, unknown>
  try {
    j = await callN8n<Record<string, unknown>>('fathom-oauth', { action, ...(action === 'start' ? { return_to: back } : {}) }, { ...CONNECT, timeoutMs: 15_000 })
  } catch (e) {
    const off = e instanceof N8nError && e.code === 'off'
    return {
      ok: false,
      code: off ? 'off' : 'error',
      error: off ? 'Connect with Fathom is switched off in n8n (“Integrations · Fathom Connect”). The team’s Fathom key still works for now.' : msgOf(e),
    }
  }
  if (!j || j.ok === false) return { ok: false, code: str(j?.code) || 'error', error: str(j?.message) || 'Fathom could not be reached.' }
  if (action === 'start') {
    const url = str(j.url)
    if (!AUTHORIZE.test(url)) return { ok: false, code: 'error', error: 'Couldn’t start the Fathom sign-in.' }
    return { ok: true, connected: false, name: '', since: 0, url }
  }
  // a new or ended login changes whose calls every Fathom page reads
  if (action === 'disconnect') refresh()
  return { ok: true, connected: action === 'disconnect' ? false : !!j.connected, name: str(j.name).slice(0, 140), since: Number(j.since) || 0 }
}
