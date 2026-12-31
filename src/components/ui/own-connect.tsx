'use client'

import { type ReactNode, useEffect, useRef, useState } from 'react'
import { toast } from '@/components/ui/toast'
import { DONE_ORIGIN, doneUrl } from '@/lib/asana-oauth'

// A teammate's own sign-in to an app (v172, the engine Connect with Notion and Asana were the first of): the app's
// sign-in in a small window (the same tab when the browser blocks windows), then the wait: the return page
// (oauth-done.html) tells this window, and n8n is asked every 4 seconds for 4 minutes in case the app's pages cut the
// link between the two windows. `oauth` is the app's server action (start, status); the browser never holds a token.

const link = 'font-semibold text-ink underline underline-offset-2 hover:text-accent-text'

export type OwnAnswer = { ok: true; connected: boolean; name: string; since: number; url?: string } | { ok: false; code: string; error: string }

export type OwnApp = {
  /** the provider word the return page sends back (fathom, calendly…) */
  key: string
  name: string
  mark: ReactNode
  /** what the window's button says Allow as (Allow, Allow access…) */
  allow: string
  how: ReactNode
  err: Record<string, string>
  oauth: (action: 'start' | 'status' | 'disconnect', returnTo?: string) => Promise<OwnAnswer>
}

export function ownErrors(name: string, fallback = ''): Record<string, string> {
  return {
    denied: 'You chose not to connect ' + name + '. Nothing was changed.',
    expired: 'That ' + name + ' sign-in took too long or was already used. Click Connect with ' + name + ' to try again.',
    not_set_up: 'Connect with ' + name + ' isn’t set up yet.' + (fallback ? ' ' + fallback : ''),
  }
}

export function OwnConnect({ app, onConnected }: { app: OwnApp; onConnected: (name: string) => void }) {
  const [phase, setPhase] = useState<'idle' | 'opening' | 'waiting'>('idle')
  const [err, setErr] = useState('')
  // v182: the sign-in address, for the way out when its window does not load (SignInFallback)
  const [signUrl, setSignUrl] = useState('')
  const w = useRef<{ on: boolean; t0: number; timer: ReturnType<typeof setInterval> | null; checking: boolean; pop: Window | null; onMsg: ((e: MessageEvent) => void) | null }>({
    on: false,
    t0: 0,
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
  const label = 'Connect with ' + app.name
  const fail = (msg: string) => {
    stop()
    setPhase('idle')
    setErr(msg)
  }
  const check = async () => {
    const x = w.current
    if (!x.on || x.checking) return
    if (Date.now() - x.t0 > 4 * 60_000) return fail(app.name + ' didn’t finish in time. Click ' + label + ' to try again.')
    x.checking = true
    try {
      const r = await app.oauth('status')
      if (x.on && r.ok && r.connected) {
        stop()
        setPhase('idle')
        toast(app.name + ' connected' + (r.name ? ' as ' + r.name : '') + '.')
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
      pop = window.open('about:blank', 'ap' + app.name + 'Connect', 'popup=yes,width=' + ww + ',height=' + hh + ',left=' + l + ',top=' + t)
    } catch {
      pop = null
    }
    if (pop) {
      try {
        pop.focus()
        pop.document.title = 'Connecting ' + app.name + '…'
        pop.document.body.innerHTML = '<p style="font:15px/1.5 system-ui,sans-serif;padding:28px;color:#172c3c">Opening ' + app.name + '…</p>'
      } catch {
        // a window from another address: nothing to write
      }
    }
    setPhase('opening')
    const r = await app.oauth('start', doneUrl(pop ? 'popup' : 'tab')).catch((): OwnAnswer => ({ ok: false, code: 'error', error: 'The dashboard could not be reached.' }))
    if (!r.ok || !r.url) {
      try {
        pop?.close()
      } catch {
        // already gone
      }
      setPhase('idle')
      setErr((r.ok ? '' : app.err[r.code] || r.error) || 'Couldn’t start the ' + app.name + ' sign-in.')
      return
    }
    if (!pop) {
      window.location.assign(r.url)
      return
    }
    setSignUrl(/^https:\/\//.test(r.url) ? r.url : '')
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
    x.pop = pop
    x.onMsg = (e: MessageEvent) => {
      const d = (e.data ?? {}) as { type?: string; provider?: string; ok?: boolean; error?: string; why?: string }
      if (d.type !== 'ap-oauth' || d.provider !== app.key || !(DONE_ORIGIN.test(e.origin) || e.origin === window.location.origin)) return
      if (d.ok) void check()
      else fail(app.err[String(d.error)] || app.name + ' didn’t finish connecting' + (d.why ? ' (' + String(d.why).replace(/_/g, ' ') + ')' : '') + '. Try again.')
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
    <div className="grid gap-2" data-testid={app.key + '-own'}>
      <button
        type="button"
        data-testid={app.key + '-own-go'}
        disabled={phase !== 'idle'}
        onClick={start}
        className="inline-flex min-h-11 max-w-full items-center gap-2.5 justify-self-start rounded-md border border-line-2 bg-panel px-4 py-2 text-[15px] font-semibold text-ink hover:bg-sunk disabled:cursor-progress disabled:opacity-80"
      >
        {app.mark}
        <span>{phase === 'opening' ? 'Opening ' + app.name + '…' : phase === 'waiting' ? 'Waiting for ' + app.name + '…' : label}</span>
      </button>
      <p className="max-w-[60ch] text-[13.5px] text-ink-3" data-testid={app.key + '-own-how'}>
        {phase === 'waiting' ? (
          <>
            Finish in the {app.name} window: sign in if it asks, then click <b>{app.allow}</b>.{' '}
            <button type="button" className={link} onClick={cancel}>
              Cancel
            </button>
            {signUrl ? <SignInFallback name={app.name} url={signUrl} testId={app.key + '-own-fb'} /> : null}
          </>
        ) : (
          app.how
        )}
      </p>
      <p role="alert" data-testid={app.key + '-own-err'} className="text-[13.5px] text-bad empty:hidden">
        {err}
      </p>
    </div>
  )
}

/** Back from an app's sign-in in the same tab: ?ap_oauth=<key>&ok=1 (or an error) comes out of the address at once. */
export function useOwnReturn(app: Pick<OwnApp, 'key' | 'name' | 'err' | 'oauth'>, onDone?: () => void) {
  const after = useRef(onDone)
  useEffect(() => {
    after.current = onDone
  })
  useEffect(() => {
    const q = new URLSearchParams(window.location.search)
    if (q.get('ap_oauth') !== app.key) return
    const ok = q.get('ok') === '1'
    const err = String(q.get('error') || '').replace(/[^a-z_]/g, '')
    for (const k of ['ap_oauth', 'provider', 'ok', 'error', 'why']) q.delete(k)
    const s = q.toString()
    window.history.replaceState(null, '', window.location.pathname + (s ? '?' + s : '') + window.location.hash)
    const again = 'Try Connect with ' + app.name + ' again.'
    if (ok) {
      void app.oauth('status').then((r) => {
        const on = r.ok && r.connected
        toast(on ? app.name + ' connected' + (r.name ? ' as ' + r.name : '') + '.' : app.name + ' didn’t finish connecting. ' + again, on ? 'ok' : 'warn')
        if (on) after.current?.()
      })
    } else toast(app.err[err] || app.name + ' didn’t finish connecting. ' + again, 'warn')
  }, [app])
}

/**
 * v182: a sign-in window that has not finished after 10 seconds (window.__apFbAfter in tests) offers its page in a new
 * tab, and its address to copy (shown in a box to copy by hand when the browser will not). Rendered only while waiting.
 */
export function SignInFallback({ name, url, testId }: { name: string; url: string; testId: string }) {
  const [late, setLate] = useState(false)
  const [box, setBox] = useState(false)
  useEffect(() => {
    const w = window as { __apFbAfter?: number }
    const t = window.setTimeout(() => setLate(true), typeof w.__apFbAfter === 'number' ? w.__apFbAfter : 10_000)
    return () => window.clearTimeout(t)
  }, [url])
  if (!late || !/^https:\/\//.test(url)) return null
  return (
    <span className="mt-1 block" data-testid={testId}>
      {name}’s page not loading?{' '}
      <a href={url} target="_blank" rel="noopener" className={link}>
        Open it in a new tab
      </a>{' '}
      ·{' '}
      <button
        type="button"
        className={link}
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(url)
            toast('Link copied. Paste it into a new browser tab.')
          } catch {
            setBox(true)
          }
        }}
      >
        Copy the link
      </button>
      {box ? (
        <input
          readOnly
          aria-label={name + ' sign-in link'}
          value={url}
          onFocus={(e) => e.currentTarget.select()}
          autoFocus
          className="mt-1 block w-full rounded border border-line bg-sunk px-2 py-1 text-[12.5px]"
        />
      ) : null}
    </span>
  )
}
