'use client'

import { useEffect, useRef, useState } from 'react'
import { type GOwn, gcalOauth } from '@/app/(app)/calendar/actions'
import { toast } from '@/components/ui/toast'
import { DONE_ORIGIN, doneUrl } from '@/lib/asana-oauth'
import { GCAL_ERR } from '@/lib/touchpoint/gcal'

// Connect Google Calendar (Dec 11): Google's sign-in in a small window (the same tab when the browser blocks windows),
// where the teammate picks the Google account (Erica's own @gmail.com one) and clicks Allow, then the wait: the return page
// on the current dashboard's site tells this window, and n8n is asked every 4 seconds for 4 minutes in case Google's pages
// cut the link between the two windows. Connect with Notion's flow (notion-connect.tsx), with Google's words.

const link = 'font-semibold text-ink underline underline-offset-2 hover:text-accent-text'

/** Google's G, in its own colours. */
export function GoogleMark() {
  return (
    <svg viewBox="0 0 18 18" width="18" height="18" aria-hidden="true" focusable="false" className="shrink-0">
      <path fill="#4285F4" d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.92c1.7-1.57 2.68-3.88 2.68-6.62z" />
      <path fill="#34A853" d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.92-2.26c-.8.54-1.84.86-3.04.86-2.34 0-4.32-1.58-5.03-3.7H.96v2.33A9 9 0 0 0 9 18z" />
      <path fill="#FBBC05" d="M3.97 10.72A5.4 5.4 0 0 1 3.68 9c0-.6.1-1.18.29-1.72V4.95H.96A9 9 0 0 0 0 9c0 1.45.35 2.83.96 4.05l3.01-2.33z" />
      <path fill="#EA4335" d="M9 3.58c1.32 0 2.5.45 3.44 1.35l2.58-2.58A9 9 0 0 0 9 0 9 9 0 0 0 .96 4.95l3.01 2.33C4.68 5.16 6.66 3.58 9 3.58z" />
    </svg>
  )
}

export function GoogleConnect({ again = false, since = 0, onConnected }: { again?: boolean; since?: number; onConnected: (name: string) => void }) {
  const [phase, setPhase] = useState<'idle' | 'opening' | 'waiting'>('idle')
  const [err, setErr] = useState('')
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
  const label = again ? 'Switch Google account' : 'Connect Google Calendar'
  const fail = (msg: string) => {
    stop()
    setPhase('idle')
    setErr(msg)
  }
  const check = async () => {
    const x = w.current
    if (!x.on || x.checking) return
    if (Date.now() - x.t0 > 4 * 60_000) return fail('Google didn’t finish in time. Click ' + label + ' to try again.')
    x.checking = true
    try {
      const r = await gcalOauth('status')
      // connected, and (when already connected before) a login saved since the window opened
      if (x.on && r.ok && r.connected && !(x.since && !(r.since > x.since))) {
        stop()
        setPhase('idle')
        toast('Google Calendar connected' + (r.name ? ' as ' + r.name : '') + '.')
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
      const ww = 520
      const hh = 680
      const l = Math.max(0, Math.round(window.screenX + (window.outerWidth - ww) / 2))
      const t = Math.max(0, Math.round(window.screenY + (window.outerHeight - hh) / 2))
      pop = window.open('about:blank', 'apGoogleConnect', 'popup=yes,width=' + ww + ',height=' + hh + ',left=' + l + ',top=' + t)
    } catch {
      pop = null
    }
    if (pop) {
      try {
        pop.focus()
        pop.document.title = 'Connecting Google Calendar…'
        pop.document.body.innerHTML = '<p style="font:15px/1.5 system-ui,sans-serif;padding:28px;color:#172c3c">Opening Google…</p>'
      } catch {
        // a window from another address: nothing to write
      }
    }
    setPhase('opening')
    const r = await gcalOauth('start', doneUrl(pop ? 'popup' : 'tab')).catch((): GOwn => ({ ok: false, code: 'error', error: 'The dashboard could not be reached.' }))
    if (!r.ok || !r.url) {
      try {
        pop?.close()
      } catch {
        // already gone
      }
      setPhase('idle')
      setErr((r.ok ? '' : GCAL_ERR[r.code] || r.error) || 'Couldn’t start the Google sign-in.')
      return
    }
    if (!pop) {
      window.location.assign(r.url)
      return
    }
    try {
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
      if (d.type !== 'ap-oauth' || d.provider !== 'google' || !(DONE_ORIGIN.test(e.origin) || e.origin === window.location.origin)) return
      if (d.ok) void check()
      else fail(GCAL_ERR[String(d.error)] || 'Google didn’t finish connecting' + (d.why ? ' (' + String(d.why).replace(/_/g, ' ') + ')' : '') + '. Try again.')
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
    <div className="grid gap-2" data-testid="gcal-connect">
      <button
        type="button"
        data-testid="gcal-connect-go"
        disabled={phase !== 'idle'}
        onClick={start}
        className="inline-flex min-h-11 max-w-full items-center gap-2.5 justify-self-start rounded-sm border border-line-2 bg-panel px-4 py-2 text-[15px] font-semibold text-ink hover:bg-sunk disabled:cursor-progress disabled:opacity-80"
      >
        <GoogleMark />
        <span>{phase === 'opening' ? 'Opening Google…' : phase === 'waiting' ? 'Waiting for Google…' : label}</span>
      </button>
      <p className="max-w-[62ch] text-[13.5px] text-ink-3" data-testid="gcal-connect-how">
        {phase === 'waiting' ? (
          <>
            Finish in the Google window: pick the Google account, then click <b>Allow</b>.{' '}
            <button type="button" className={link} onClick={cancel}>
              Cancel
            </button>
          </>
        ) : (
          <>
            Google’s sign-in opens in a new window. Pick the Google account whose calendars you want here (a personal @gmail.com one works), then click <b>Allow</b>. Only you
            see your calendars, and it works on any computer you sign in on.
          </>
        )}
      </p>
      <p role="alert" data-testid="gcal-connect-err" className="text-[13.5px] text-bad empty:hidden">
        {err}
      </p>
    </div>
  )
}
