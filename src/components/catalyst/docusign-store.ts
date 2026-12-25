'use client'

import { useSyncExternalStore } from 'react'
import { dsFile, dsList, dsSync } from '@/app/(app)/lead-pipeline/docusign-actions'
import { toast } from '@/components/ui/toast'
import { DONE_ORIGIN } from '@/lib/asana-oauth'
import { type DsRow, dsToFile } from '@/lib/catalyst/docusign'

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
      for (const f of r.filed) toast('Signed: ' + f.doc + '. The signed copy is in ' + f.lead + '’s files.')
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

/** While DocuSign's window is open, ask every 4 seconds whether it went out (v177Watch), at most 10 minutes. */
export function watchEnvelope(win: DsWin, id: string, name: string, every = 4000) {
  let n = 0
  let over = false
  let timer: ReturnType<typeof setInterval> | null = null
  const onMsg = (e: MessageEvent) => {
    if (!(DONE_ORIGIN.test(e.origin) || e.origin === window.location.origin)) return
    const d = (e.data ?? {}) as { type?: string; provider?: string; sent?: unknown; ok?: unknown }
    if (d.type === 'ap-oauth' && d.provider === 'docusign' && d.sent) void done(!!d.ok)
  }
  const done = async (sent: boolean) => {
    if (over) return
    over = true
    if (timer) clearInterval(timer)
    window.removeEventListener('message', onMsg)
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
      try {
        if (st && st !== 'draft' && !win.closed) win.close()
      } catch {
        // already gone
      }
      void done(!!st && st !== 'draft')
    }
  }, every)
}
