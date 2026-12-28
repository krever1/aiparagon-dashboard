'use client'

import { useSyncExternalStore } from 'react'
import { type DsSignPage, dsFile, dsList, dsSign, dsSync } from '@/app/(app)/lead-pipeline/docusign-actions'
import { toast } from '@/components/ui/toast'
import { DONE_ORIGIN } from '@/lib/asana-oauth'
import { type DsRow, dsAfterText, dsPending, dsToFile } from '@/lib/catalyst/docusign'

// The team's envelopes in this page (v177Rows): read from n8n at most every 20 seconds, shared by every place that shows
// them. Reading the list also files the signed copies: when one is signed and not filed, dsFile puts it in the lead's
// files (one browser of either app does, n8n's claim decides) and the shell reads the page again ('ap:ds-filed').
// While Dashboard · DocuSign is switched off, the list is not asked for again for 10 minutes.

/** Set once this browser has read the list (DocuSign is in use): the shell then checks every 5 minutes. */
export const DS_SEEN = 'ap.next.ds.on'
export const DS_FILED = 'ap:ds-filed'

const EMPTY: DsRow[] = []
const S = { rows: EMPTY, at: 0, offAt: 0, busy: null as Promise<DsRow[]> | null, filing: false }
const listeners = new Set<() => void>()
const notify = () => {
  for (const l of listeners) l()
}
const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => {
    listeners.delete(l)
  }
}

/** The envelopes as last read, outside React (the shell's 2-minute check). */
export const dsRowsNow = () => S.rows

/** The envelopes this page knows of (none until the list is read). */
export function useDsRows(): DsRow[] {
  return useSyncExternalStore(subscribe, () => S.rows, () => EMPTY)
}

/** The list, read again when it is over 20 seconds old (or forced); a failure keeps what was there. */
export function loadDs(force = false): Promise<DsRow[]> {
  const now = Date.now()
  if (!force && S.at && now - S.at < 20_000) return Promise.resolve(S.rows)
  if (S.offAt && now - S.offAt < 10 * 60_000) return Promise.resolve(S.rows)
  if (S.busy) return S.busy
  S.busy = (async () => {
    try {
      const r = await dsList()
      if (r.ok) {
        S.rows = r.rows
        S.at = Date.now()
        S.offAt = 0
        try {
          localStorage.setItem(DS_SEEN, '1')
        } catch {
          // a browser that keeps nothing: the shell just checks less
        }
        notify()
        if (r.rows.some(dsToFile)) void fileSigned()
      } else if (/switched off/i.test(r.error)) {
        S.offAt = Date.now()
        try {
          localStorage.removeItem(DS_SEEN)
        } catch {
          // nothing kept
        }
      }
    } catch {
      // not known this time: asked again later
    }
    return S.rows
  })().finally(() => {
    S.busy = null
  })
  return S.busy
}

async function fileSigned() {
  if (S.filing) return
  S.filing = true
  try {
    const r = await dsFile()
    if (r.ok && r.filed.length) {
      // v179: the signed copy shows in its original's folder (the proposal's in the Proposal folder)
      for (const f of r.filed) toast('Signed: ' + f.doc + '. The signed copy is in ' + f.lead + '’s files, ' + (f.source === 'proposal' ? 'in the Proposal folder.' : 'next to the original.'))
      window.dispatchEvent(new Event(DS_FILED))
      S.at = 0
      await loadDs(true)
    }
  } catch {
    // filed on a later read
  } finally {
    S.filing = false
  }
}

/** DocuSign's own window, or what a test hands in instead (window.__apDsPop). */
export type DsWin = { closed: boolean; close: () => void; location: { href: string } }

/** DocuSign's window, opened before anything waits (a window opened after an await is blocked as a pop-up). */
export function dsPopup(): DsWin | null {
  const hook = (window as unknown as { __apDsPop?: () => DsWin | null }).__apDsPop
  if (hook) return hook()
  let w: Window | null = null
  try {
    w = window.open('about:blank', 'apDocuSign', 'popup=yes,width=1100,height=820')
  } catch {
    w = null
  }
  if (w) {
    try {
      w.document.title = 'DocuSign'
      w.document.body.innerHTML = '<p style="font:16px system-ui,sans-serif;margin:40px;color:#172c3c">Opening DocuSign…</p>'
    } catch {
      // a window from another address: nothing to write
    }
  }
  return w
}

const fast = () => !!(window as unknown as { __apDsFast?: boolean }).__apDsFast
const wait = (ms: number) => new Promise((r) => setTimeout(r, fast() ? 20 : ms))
const shut = (win: DsWin | null) => {
  try {
    if (win && !win.closed) win.close()
  } catch {
    // already gone
  }
}
/** The return page (the current dashboard's oauth-done.html) or this app's own address. */
const fromDone = (e: MessageEvent) => DONE_ORIGIN.test(e.origin) || e.origin === window.location.origin
type DoneMsg = { type?: string; provider?: string; sent?: unknown; ok?: unknown; signed?: unknown; keep?: unknown; event?: unknown }

// v178: signing here. One signing loop at a time: DocuSign's window goes from placing the fields to each signer's
// signing page in turn (the return page says keep=1 while someone signs after them), then closes once the last has signed
let signing: { stop: () => void } | null = null
function stopSigning() {
  if (signing) signing.stop()
  signing = null
}

/** DocuSign's signing page for the next one signing here, in the window given (v178Sign). */
export async function signHere(win: DsWin | null, id: string, name: string, tries = 0): Promise<void> {
  let r: DsSignPage
  try {
    r = await dsSign(id)
  } catch {
    r = { ok: false, code: 'error', error: 'The dashboard could not be reached. Use Sign now to try again.' }
  }
  // DocuSign can take a moment after Send before it calls the envelope sent
  if (!r.ok && r.code === 'not_sent' && tries < 4) {
    await wait(2000)
    return signHere(win, id, name, tries + 1)
  }
  if (!r.ok) {
    if (r.code === 'signed') return finished(win, id, name)
    shut(win)
    void loadDs(true)
    toast(r.error || 'DocuSign didn’t open the signing page. Use Sign now to try again.', 'warn')
    return
  }
  let went = false
  if (win && !win.closed) {
    try {
      win.location.href = r.url
      went = true
    } catch {
      went = false
    }
  }
  if (!went) {
    // the window was closed: a button, so the browser lets a new window open (v178Offer)
    void loadDs(true)
    toast('Ready to sign: ' + name + (r.signer ? ', for ' + r.signer : '') + '.', 'ok', { label: 'Sign now', run: () => signNowId(id, name) })
    return
  }
  toast('Signing page open for ' + (r.signer || 'the signer') + (r.left ? '. Then ' + r.left + ' more signer' + (r.left === 1 ? '' : 's') + '.' : '.'))
  watchSigning(win as DsWin, id, name)
}

/** While a signing page is open: the return page says how it went; a window closed with no word is asked about once. */
function watchSigning(win: DsWin, id: string, name: string) {
  stopSigning()
  let over = false
  const t0 = Date.now()
  const end = () => {
    if (over) return false
    over = true
    stopSigning()
    return true
  }
  const onMsg = (e: MessageEvent) => {
    if (!fromDone(e)) return
    const d = (e.data ?? {}) as DoneMsg
    if (d.type !== 'ap-oauth' || d.provider !== 'docusign' || !d.signed || !end()) return
    const ev = String(d.event ?? '')
    if (ev === 'signing_complete' && d.keep) return void signHere(win, id, name)
    if (ev === 'signing_complete') return void finished(win, id, name)
    void loadDs(true)
    toast(dsAfterText(ev, name), 'warn')
  }
  window.addEventListener('message', onMsg)
  const tick = setInterval(
    () => {
      if (over) return
      if (Date.now() - t0 > 30 * 60_000) {
        end()
        return
      }
      if (!win || win.closed) {
        if (end()) void closedEarly(id, name)
      }
    },
    fast() ? 100 : 1500,
  )
  signing = {
    stop: () => {
      clearInterval(tick)
      window.removeEventListener('message', onMsg)
    },
  }
}

async function statusOf(id: string): Promise<string> {
  try {
    const r = await dsSync(id)
    return r.ok ? r.status : ''
  } catch {
    return ''
  }
}

/** The signing window closed with no word from DocuSign: ask once where it stands (v178Check). */
async function closedEarly(id: string, name: string) {
  const st = await statusOf(id)
  if (st === 'completed') return finished(null, id, name)
  const rows = await loadDs(true)
  if (st === 'declined') return void toast('Declined: ' + name + '. It won’t be signed.', 'warn')
  if (dsPending(rows.find((r) => r.envelope_id === id))) toast('Not signed yet: ' + name + '. When they’re ready, use Sign now on it.')
}

/** Everyone here has signed: DocuSign can take a few seconds to call it completed, then the copy is filed (v178Finished). */
async function finished(win: DsWin | null, id: string, name: string) {
  setTimeout(() => shut(win), fast() ? 50 : 3000)
  toast('Signed: ' + name + '. Filing the signed copy…')
  let st = ''
  for (let i = 0; i < 10; i++) {
    st = await statusOf(id)
    if (['completed', 'declined', 'voided'].includes(st)) break
    await wait(3000)
  }
  S.at = 0
  await loadDs(true)
  if (st !== 'completed') toast('Signed. DocuSign is still finishing it, so the signed copy is filed in a few minutes.')
}

/** Sign now (v178SignNow): the signing page again, for anyone still to sign here. The window opens before any await. */
export function signNow(r: DsRow) {
  signNowId(r.envelope_id, r.doc_name || 'The document')
}
function signNowId(id: string, name: string) {
  const win = dsPopup()
  if (!win) return void toast('Your browser blocked the DocuSign window. Allow pop-ups for this site, then try again.', 'warn')
  stopSigning()
  void signHere(win, id, name)
}

/** While DocuSign's window is open, ask every 4 seconds whether it went out (v177Watch), at most 10 minutes. Signing here
 * (v178), the same window then goes on to the first signer's signing page. */
export function watchEnvelope(win: DsWin, id: string, name: string, every = 4000, here = false) {
  let n = 0
  let over = false
  let timer: ReturnType<typeof setInterval> | null = null
  const onMsg = (e: MessageEvent) => {
    if (!fromDone(e)) return
    const d = (e.data ?? {}) as DoneMsg
    if (d.type === 'ap-oauth' && d.provider === 'docusign' && d.sent) void done(!!d.ok)
  }
  const done = async (sent: boolean) => {
    if (over) return
    over = true
    if (timer) clearInterval(timer)
    window.removeEventListener('message', onMsg)
    // v178: this envelope is asked about first, so the page doesn't show it as a draft for another minute
    if (sent) await statusOf(id)
    if (sent && here) {
      void loadDs(true)
      return signHere(win, id, name)
    }
    const rows = await loadDs(true)
    const row = rows.find((x) => x.envelope_id === id)
    if ((row && row.status !== 'draft') || sent) toast('Sent for signature: ' + name + '. The signed copy is filed with the lead once everyone has signed.')
    else toast(name + ' isn’t sent yet. It’s in the team’s DocuSign drafts.', 'warn')
  }
  window.addEventListener('message', onMsg)
  timer = setInterval(async () => {
    n++
    const closed = !win || win.closed
    let st = ''
    try {
      const r = await dsSync(id)
      if (r.ok) st = r.status
    } catch {
      // asked again on the next tick
    }
    if ((st && st !== 'draft') || closed || n > 150) {
      // signing here keeps the window: the signing page opens in it next
      if (!here && st && st !== 'draft') shut(win)
      void done(!!st && st !== 'draft')
    }
  }, every)
}
