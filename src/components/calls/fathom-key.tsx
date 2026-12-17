'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { connectFathom, disconnectFathom, fathomKey } from '@/app/(app)/calls/actions'
import { fathomOauth } from '@/app/(app)/calls/fathom-oauth-actions'
import { FathomConnect } from './fathom-connect'
import { Dialog } from '@/components/ui/dialog'
import { Ago } from '@/components/ui/local-date'
import { toast } from '@/components/ui/toast'

// Connecting Fathom for the whole team (apCallsSetup, apFathomModal): the key is stored in the team's n8n, never in
// the browser; the dashboard only reads calls. Since v172 each teammate can connect their own Fathom first
// (FathomConnect); the team's key is the fallback, folded under it on Set up.

const input = 'h-10 min-w-0 flex-1 rounded-sm border border-line bg-panel px-3 text-[14.5px] text-ink focus:border-accent focus:outline-none'
const ghost = 'rounded-sm border border-line px-3.5 py-2 text-[14px] font-semibold text-ink hover:border-line-2 disabled:opacity-60'
const primary = 'rounded-sm bg-action px-4 py-2 text-[14px] font-semibold text-action-ink hover:bg-action-hover disabled:opacity-60'

function Steps() {
  return (
    <ol className="my-3 list-decimal space-y-1 pl-5 text-[14px] text-ink-2">
      <li>
        In Fathom, open your <b className="font-semibold text-ink">User Settings</b> and go to <b className="font-semibold text-ink">API Access</b>.
      </li>
      <li>Generate an API key and copy it.</li>
      <li>Paste it below.</li>
    </ol>
  )
}

function KeyForm({ id, onRetry }: { id: string; onRetry?: () => void }) {
  const [key, setKey] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const go = async () => {
    setErr('')
    if (key.trim().length < 10) return setErr('Paste the whole API key from Fathom.')
    setBusy(true)
    const r = await connectFathom(key).catch(() => ({ ok: false as const, error: 'Could not reach the dashboard.' }))
    setBusy(false)
    if (!r.ok) return setErr(r.error)
    toast('Fathom connected')
  }
  return (
    <>
      <div className="flex flex-wrap gap-2">
        <input
          id={id}
          type="password"
          autoComplete="off"
          aria-label="Fathom API key"
          placeholder="Fathom API key"
          value={key}
          onChange={(e) => setKey(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') go()
          }}
          className={input}
        />
        <button type="button" className={primary} disabled={busy} onClick={go}>
          {busy ? 'Checking…' : 'Connect'}
        </button>
        {onRetry ? (
          <button type="button" className={ghost} onClick={onRetry}>
            Retry
          </button>
        ) : null}
      </div>
      <p role="alert" className="mt-2 min-h-[1.2em] text-[13.5px] text-bad">
        {err}
      </p>
    </>
  )
}

/** The Set up tab when Fathom is not connected, or the Connection tab when it could not be reached. */
export function FathomSetup({ error, onRetry }: { error: { message: string; code: string } | null; onRetry: () => void }) {
  const code = error?.code ?? ''
  const shown = error && code !== 'not_connected'
  return (
    <div className="max-w-[640px] rounded-lg border border-line bg-panel p-5 shadow-card">
      {shown ? <div className="mb-3.5 rounded-md border border-bad/30 bg-bad-soft px-3.5 py-2.5 text-[14px] text-bad">{error.message}</div> : null}
      <h3 className="font-display text-[20px] font-semibold text-ink">{code && code !== 'not_connected' && code !== 'bad_key' ? 'Try again, or check the key' : 'Connect Fathom'}</h3>
      <p className="mt-1.5 text-[14.5px] leading-relaxed text-ink-2">
        Sign in to your own Fathom and see your recordings here: watch them, read the summaries and use transcripts as sources for new drafts.
      </p>
      <div className="mt-3">
        <FathomConnect />
      </div>
      <details className="mt-3" open={!!shown} data-testid="fathom-team-key">
        <summary className="cursor-pointer text-[14px] font-semibold text-accent-text">Or use an API key for the whole team</summary>
        <Steps />
        <KeyForm id="fathom-key-setup" onRetry={error ? onRetry : undefined} />
        <p className="mt-1 text-[12.5px] leading-snug text-ink-3">
          The key is stored in the team’s n8n, not in this browser. The dashboard only reads calls, it never changes anything in Fathom. A key sees the calls its
          owner recorded plus anything shared with them or their team.
        </p>
      </details>
    </div>
  )
}

/** The key's window: who added it, replace it, or disconnect Fathom for the team. */
export function FathomKeyDialog({ onClose }: { onClose: () => void }) {
  const router = useRouter()
  const [st, setSt] = useState<{ connected: boolean; hint: string; updatedBy: string; updatedAt: string; error: string; team?: boolean; via?: string } | null>(null)
  const [own, setOwn] = useState<{ connected: boolean; name: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [ownBusy, setOwnBusy] = useState(false)
  useEffect(() => {
    let live = true
    fathomKey()
      .then((r) => live && setSt(r.ok ? r : { connected: false, hint: '', updatedBy: '', updatedAt: '', error: r.error }))
      .catch(() => live && setSt({ connected: false, hint: '', updatedBy: '', updatedAt: '', error: 'Fathom could not be reached.' }))
    fathomOauth('status')
      .then((r) => live && setOwn(r.ok ? { connected: r.connected, name: r.name } : { connected: false, name: '' }))
      .catch(() => live && setOwn({ connected: false, name: '' }))
    return () => {
      live = false
    }
  }, [])
  // the team key's own state: a teammate with their own Fathom is told connected by the proxy whatever the key does
  const keyOn = !!st && st.connected && st.via !== 'own' ? true : !!st?.team
  const disconnectOwn = async () => {
    if (!window.confirm('Disconnect your Fathom? The dashboard goes back to the team’s Fathom key, on every computer. Nothing in Fathom changes.')) return
    setOwnBusy(true)
    const r = await fathomOauth('disconnect').catch(() => ({ ok: false as const, code: 'error', error: 'Could not reach the dashboard.' }))
    setOwnBusy(false)
    if (!r.ok) return toast('Couldn’t disconnect Fathom: ' + r.error, 'warn')
    setOwn({ connected: false, name: '' })
    toast('Fathom disconnected.')
    router.refresh()
  }

  const disconnect = async () => {
    if (!window.confirm('Disconnect Fathom for the whole team? The Calls page will stop showing recordings until a key is added again.')) return
    setBusy(true)
    const r = await disconnectFathom().catch(() => ({ ok: false as const, error: 'Could not reach the dashboard.' }))
    setBusy(false)
    if (!r.ok) return toast(r.error, 'warn')
    onClose()
    toast('Fathom disconnected')
  }

  return (
    <Dialog
      open
      onClose={onClose}
      title="Fathom"
      width={560}
      footer={
        keyOn ? (
          <>
            <button type="button" className={ghost + ' mr-auto'} disabled={busy} onClick={disconnect}>
              {busy ? 'Disconnecting…' : 'Disconnect the team key'}
            </button>
            <button type="button" className={primary} onClick={onClose}>
              Open Calls
            </button>
          </>
        ) : undefined
      }
    >
      <section className="mb-4 rounded-lg border border-line p-4" data-testid="fathom-yours">
        <h3 className="text-[15px] font-semibold text-ink">Your Fathom</h3>
        {!own ? (
          <p role="status" className="mt-1 text-[14px] text-ink-3">
            Checking…
          </p>
        ) : own.connected ? (
          <>
            <p className="mt-1 text-[14px] text-ink-2">
              Connected{own.name ? (
                <>
                  {' '}
                  as <b className="font-semibold text-ink">{own.name}</b>
                </>
              ) : null}
              . Calls, Tasks and Today read your own recordings, on any computer you sign in on.
            </p>
            <button type="button" className={ghost + ' mt-2'} disabled={ownBusy} onClick={disconnectOwn}>
              {ownBusy ? 'Disconnecting…' : 'Disconnect your Fathom'}
            </button>
          </>
        ) : (
          <>
            <p className="mb-2 mt-1 text-[14px] text-ink-2">Sign in to your own Fathom to see your recordings. Until you do, the dashboard uses the team’s key below.</p>
            <FathomConnect onConnected={(name) => setOwn({ connected: true, name })} />
          </>
        )}
      </section>
      <h3 className="mb-1.5 text-[15px] font-semibold text-ink">The team’s key</h3>
      {!st ? (
        <p role="status" className="text-[14px] text-ink-3">
          Checking the connection…
        </p>
      ) : keyOn ? (
        <>
          <p className="text-[14.5px] text-ink">
            Connected. Using the key ending <b className="font-semibold">{st.hint || '····'}</b>
            {st.updatedBy ? (
              <>
                , added by {st.updatedBy.split('@')[0]} <Ago iso={st.updatedAt} />
              </>
            ) : null}
            .
          </p>
          <p className="mt-1.5 text-[14px] text-ink-2">Everyone at AI Paragon sees the calls this key can see, on the Calls page and in Content Transformation.</p>
          <details className="mt-3">
            <summary className="cursor-pointer text-[14px] font-semibold text-accent-text">Replace the key</summary>
            <div className="mt-3">
              <Steps />
              <KeyForm id="fathom-key-replace" />
            </div>
          </details>
        </>
      ) : (
        <>
          {st.error ? <div className="mb-3 rounded-md border border-bad/30 bg-bad-soft px-3.5 py-2.5 text-[14px] text-bad">{st.error}</div> : null}
          <p className="text-[14.5px] text-ink-2">Connect Fathom once and the team can watch calls here, read the summaries and use transcripts as sources for new drafts.</p>
          <Steps />
          <KeyForm id="fathom-key-new" />
          <p className="mt-1 text-[12.5px] text-ink-3">The key is stored in the team’s n8n, not in this browser. The dashboard only reads calls, it never changes anything in Fathom.</p>
        </>
      )}
    </Dialog>
  )
}
