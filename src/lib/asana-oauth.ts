import { asanaOauth } from '@/app/(app)/tasks/asana-actions'

// Connect with Asana in the browser (the current dashboard's v167): the teammate's own hour-long Asana token, fetched
// from Integrations · Asana Connect when something needs Asana and kept in this page only (never in localStorage). The
// browser path (asana-browser.ts) uses it when no token was pasted in this browser; a pasted token still wins.

/** Where Asana's sign-in comes back to: the return page on the current dashboard's site (oauth-done.html). */
export const DONE_PAGE = 'https://aiparagon.vercel.app/oauth-done.html'
/** The return page's addresses: production and the aiparagon project's previews. This app's own is accepted too. */
export const DONE_ORIGIN = /^https:\/\/aiparagon(-[a-z0-9-]+-kaesers-projects)?\.vercel\.app$/

type Snap = { conn: boolean; name: string }
const S = { tok: '', exp: 0, name: '', conn: false, at: 0 }
let busy: Promise<void> | null = null
let snap: Snap = { conn: false, name: '' }
const SERVER: Snap = { conn: false, name: '' }
const listeners = new Set<() => void>()
const notify = () => {
  if (snap.conn !== S.conn || snap.name !== S.name) snap = { conn: S.conn, name: S.name }
  for (const l of listeners) l()
}

export function subscribeOwn(l: () => void) {
  listeners.add(l)
  return () => {
    listeners.delete(l)
  }
}
export const ownSnap = () => snap
export const ownServerSnap = () => SERVER

/** The teammate's own token while it has over a minute left, else nothing. */
export function ownToken(): string {
  return S.conn && S.tok && S.exp - Date.now() > 60_000 ? S.tok : ''
}

/** Fetches the token when it is missing or has under 2 minutes left (at most every 30 s while not connected). */
export function ensureOwn(force = false): Promise<void> {
  const now = Date.now()
  if (!force && S.conn && S.tok && S.exp - now > 120_000) return Promise.resolve()
  if (!force && !S.conn && S.at && now - S.at < 30_000) return Promise.resolve()
  if (busy) return busy
  busy = (async () => {
    try {
      const r = await asanaOauth('token')
      if (r.ok && r.connected && r.token) {
        S.tok = r.token
        S.exp = r.expiresAt || Date.now() + 3_000_000
        S.name = r.name
        S.conn = true
      } else if (r.ok) {
        S.tok = ''
        S.exp = 0
        S.name = ''
        S.conn = false
      }
    } catch {
      // not known this time: asked again later
    } finally {
      S.at = Date.now()
      notify()
    }
  })().finally(() => {
    busy = null
  })
  return busy
}

/** After Disconnect: nothing kept in this page. */
export function forgetOwn() {
  S.tok = ''
  S.exp = 0
  S.name = ''
  S.conn = false
  S.at = Date.now()
  notify()
}

/** The return page's address for this page: in a window of its own, or the same tab (a browser that blocks windows). */
export function doneUrl(mode: 'popup' | 'tab'): string {
  return DONE_PAGE + '?mode=' + mode + '&back=' + encodeURIComponent(window.location.origin + window.location.pathname)
}
