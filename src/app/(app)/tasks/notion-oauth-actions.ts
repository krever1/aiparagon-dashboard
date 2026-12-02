'use server'

import { getCurrentUser } from '@/lib/auth'
import { N8nError, callN8n } from '@/lib/n8n'

// Connect with Notion (the current dashboard's v168): Integrations · Notion Connect (`notion-oauth`) keeps each
// teammate's Notion login (Notion's own sign-in, where they pick the pages the dashboard may use), and Dashboard · Notion
// Proxy uses it for them, else the team's Notion connection in n8n. `start` gives Notion's sign-in address; it comes
// back through n8n to the return page on the current dashboard's site (oauth-done.html), which tells this window.
// Unlike Asana, no token ever comes here: the proxy uses it in n8n. `since` is when the login was last saved, so Pick
// pages again can wait for the new one.

const SIGNED_OUT = 'You are signed out. Sign in again.'
const str = (v: unknown) => (v === null || v === undefined ? '' : String(v))
const msgOf = (e: unknown) => (e instanceof Error ? e.message : str(e)) || 'no answer'
const CONNECT = { what: 'Notion', workflow: 'Integrations · Notion Connect' }
const DONE = /^https:\/\/aiparagon(-[a-z0-9-]+-kaesers-projects)?\.vercel\.app\/oauth-done\.html\?mode=(popup|tab)(&back=[^#\s]*)?$/

export type NotionOwn =
  | { ok: true; connected: boolean; name: string; since: number; url?: string }
  | { ok: false; code: string; error: string }

export async function notionOauth(action: 'start' | 'status' | 'disconnect', returnTo = ''): Promise<NotionOwn> {
  if (!(await getCurrentUser())) return { ok: false, code: 'unauthorized', error: SIGNED_OUT }
  if (!['start', 'status', 'disconnect'].includes(action)) return { ok: false, code: 'bad_request', error: 'Unknown action.' }
  const back = str(returnTo)
  if (action === 'start' && (!DONE.test(back) || back.length > 1500)) return { ok: false, code: 'bad_request', error: 'That return address is not allowed.' }
  let j: Record<string, unknown>
  try {
    j = await callN8n<Record<string, unknown>>('notion-oauth', { action, ...(action === 'start' ? { return_to: back } : {}) }, { ...CONNECT, timeoutMs: 15_000 })
  } catch (e) {
    const off = e instanceof N8nError && e.code === 'off'
    return {
      ok: false,
      code: off ? 'off' : 'error',
      error: off ? 'Connect with Notion is switched off in n8n (“Integrations · Notion Connect”). Share a database with the team’s Notion connection for now.' : msgOf(e),
    }
  }
  if (!j || j.ok === false) return { ok: false, code: str(j?.code) || 'error', error: str(j?.message) || 'Notion could not be reached.' }
  if (action === 'start') {
    const url = str(j.url)
    if (!/^https:\/\/api\.notion\.com\/v1\/oauth\/authorize\?/.test(url)) return { ok: false, code: 'error', error: 'Couldn’t start the Notion sign-in.' }
    return { ok: true, connected: false, name: '', since: 0, url }
  }
  return { ok: true, connected: !!j.connected, name: str(j.name).slice(0, 140), since: Number(j.since) || 0 }
}
