'use client'

import { useEffect, useRef, useState } from 'react'
import { type NotionOwn, notionOauth } from '@/app/(app)/tasks/notion-oauth-actions'
import { toast } from '@/components/ui/toast'
import { SignInFallback } from '@/components/ui/own-connect'
import { DONE_ORIGIN, doneUrl } from '@/lib/asana-oauth'

// Connect with Notion (v168): Notion's sign-in in a small window (the same tab when the browser blocks windows), where the
// teammate picks the pages and databases the dashboard may use, then the wait: the return page tells this window, and n8n
// is asked every 4 seconds for 4 minutes in case Notion's pages cut the link between the two windows. Pick pages again
// (`again`, for someone already connected) waits until the login's `since` moves, since status answers connected from
// the start.

const link = 'font-semibold text-ink underline underline-offset-2 hover:text-accent-text'
export const NOTION_ERR: Record<string, string> = {
  denied: 'You chose not to connect Notion. Nothing was changed.',
  expired: 'That Notion sign-in took too long or was already used. Click Connect with Notion to try again.',
  not_set_up: 'Connect with Notion isn’t set up yet. Share a database with the team’s Notion connection for now.',
}
const NOTION_MARK = (
  <svg viewBox="0 0 24 24" aria-hidden="true" className="h-5 w-5 shrink-0">
    <rect x="3.5" y="3.5" width="17" height="17" rx="3.2" fill="#fff" stroke="#111" strokeWidth="1.6" />
    <path d="M8.6 16.4V7.6l6.8 8.8V7.6" fill="none" stroke="#111" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
)

export function NotionConnect({ again = false, since = 0, onConnected }: { again?: boolean; since?: number; onConnected: (name: string) => void }) {
  const [phase, setPhase] = useState<'idle' | 'opening' | 'waiting'>('idle')
  // v182: the sign-in address, for the way out when its window does not load
  const [signUrl, setSignUrl] = useState('')
  const [err, setErr] = useState('')
  const btn = useRef<HTMLButtonElement>(null)
  const w = useRef<{ on: boolean; t0: number; since: number; timer: ReturnType<typeof setInterval> | null; checking: boolean; pop: Window | null; onMsg: ((e: MessageEvent) => void) | null }>({
    on: false,
    t0: 0,
    since: 0,
    timer: null,
    checking: false,
    pop: null,
    onMsg: null,
  })
  const done = useRef(onConnected)
  useEffect(() => {
    done.current = onConnected
  })
  const stop = () => {
    const x = w.current
    x.on = false
    if (x.timer) clearInterval(x.timer)
    x.timer = null
    if (x.onMsg) window.removeEventListener('message', x.onMsg)
    x.onMsg = null
  }
  useEffect(() => stop, [])
  const label = again ? 'Pick pages again' : 'Connect with Notion'
  const fail = (msg: string) => {
    stop()
    setPhase('idle')
    setErr(msg)
  }
  const check = async () => {
    const x = w.current
    if (!x.on || x.checking) return
    if (Date.now() - x.t0 > 4 * 60_000) return fail('Notion didn’t finish in time. Click ' + label + ' to try again.')
    x.checking = true
    try {
      const r = await notionOauth('status')
      // connected, and (when already connected before) a login saved since the window opened
      if (x.on && r.ok && r.connected && !(x.since && !(r.since > x.since))) {
        stop()
        setPhase('idle')
        toast(again ? 'Notion pages updated.' : 'Notion connected to ' + (r.name || 'your workspace') + '.')
        done.current(r.name)
      }
    } catch {
      // asked again on the next tick
    } finally {
      x.checking = false
    }
  }
  const start = async () => {
    setErr('')
    let pop: Window | null = null
    try {
      const ww = 560
      const hh = 720
      const l = Math.max(0, Math.round(window.screenX + (window.outerWidth - ww) / 2))
      const t = Math.max(0, Math.round(window.screenY + (window.outerHeight - hh) / 2))
      pop = window.open('about:blank', 'apNotionConnect', 'popup=yes,width=' + ww + ',height=' + hh + ',left=' + l + ',top=' + t)
    } catch {
      pop = null
    }
    if (pop) {
      try {
        pop.focus()
        pop.document.title = 'Connecting Notion…'
        pop.document.body.innerHTML = '<p style="font:15px/1.5 system-ui,sans-serif;padding:28px;color:#172c3c">Opening Notion…</p>'
      } catch {
        // a window from another address: nothing to write
      }
    }
    setPhase('opening')
    const r = await notionOauth('start', doneUrl(pop ? 'popup' : 'tab')).catch((): NotionOwn => ({ ok: false, code: 'error', error: 'The dashboard could not be reached.' }))
    if (!r.ok || !r.url) {
      try {
        pop?.close()
      } catch {
        // already gone
      }
      setPhase('idle')
      setErr((r.ok ? '' : NOTION_ERR[r.code] || r.error) || 'Couldn’t start the Notion sign-in.')
      return
    }
    if (!pop) {
      window.location.assign(r.url)
      return
    }
    try {
      setSignUrl(r.url)
      pop.location.href = r.url
    } catch {
      window.location.assign(r.url)
      return
    }
    const x = w.current
    stop()
    x.on = true
    x.t0 = Date.now()
    x.since = again ? since : 0
    x.pop = pop
    x.onMsg = (e: MessageEvent) => {
      const d = (e.data ?? {}) as { type?: string; provider?: string; ok?: boolean; error?: string; why?: string }
      if (d.type !== 'ap-oauth' || d.provider !== 'notion' || !(DONE_ORIGIN.test(e.origin) || e.origin === window.location.origin)) return
      if (d.ok) void check()
      else fail(NOTION_ERR[String(d.error)] || 'Notion didn’t finish connecting' + (d.why ? ' (' + String(d.why).replace(/_/g, ' ') + ')' : '') + '. Try again.')
    }
    window.addEventListener('message', x.onMsg)
    x.timer = setInterval(() => void check(), 4000)
    setPhase('waiting')
  }
  const cancel = () => {
    try {
      w.current.pop?.close()
    } catch {
      // already gone
    }
    stop()
    setPhase('idle')
  }
  return (
    <div className="grid gap-2" data-testid="notion-own">
      <button
        ref={btn}
        type="button"
        data-testid="notion-own-go"
        disabled={phase !== 'idle'}
        onClick={start}
        className="inline-flex min-h-11 max-w-full items-center gap-2.5 justify-self-start rounded-md border border-[#111] bg-white px-4 py-2 text-[15px] font-semibold text-[#111] hover:bg-sunk disabled:cursor-progress disabled:opacity-80"
      >
        {NOTION_MARK}
        <span>{phase === 'opening' ? 'Opening Notion…' : phase === 'waiting' ? 'Waiting for Notion…' : label}</span>
      </button>
      <p className="max-w-[60ch] text-[13.5px] text-ink-3" data-testid="notion-own-how">
        {phase === 'waiting' ? (
          <>
            Finish in the Notion window: sign in if it asks, pick the pages, then click <b>Allow access</b>.{' '}
            <button type="button" className={link} onClick={cancel}>
              Cancel
            </button>
            {signUrl ? <SignInFallback name="Notion" url={signUrl} testId="notion-own-fb" /> : null}
          </>
        ) : again ? (
          <>
            Notion shows the dashboard only the pages you picked when you connected. Pick pages again to add one: sign in if it asks, tick the pages and databases, then click{' '}
            <b>Allow access</b>.
          </>
        ) : (
          <>
            Notion’s sign-in opens in a new window. Sign in if it asks, pick the pages and databases the dashboard may use, then click <b>Allow access</b>. It’s your own
            Notion, and it works on any computer you sign in on.
          </>
        )}
      </p>
      <p role="alert" data-testid="notion-own-err" className="text-[13.5px] text-bad empty:hidden">
        {err}
      </p>
    </div>
  )
}
