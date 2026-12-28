'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { X } from 'lucide-react'
import { type DsSent, type DsState, dsOauth, dsSendFile, dsSendProposal, dsStatus } from '@/app/(app)/lead-pipeline/docusign-actions'
import { Dialog } from '@/components/ui/dialog'
import { type OwnApp, OwnConnect, ownErrors, useOwnReturn } from '@/components/ui/own-connect'
import { Chip, type Tone } from '@/components/ui/tone'
import { toast } from '@/components/ui/toast'
import { DS_HOW, DS_SIGNERS, DS_STATUS, type DsHow, type DsRow, dsHowOf, dsOut, dsPending, signerProblem } from '@/lib/catalyst/docusign'
import { DS_FILED, DS_SEEN, dsPopup, dsRowsNow, loadDs, signNow, useDsRows, watchEnvelope } from './docusign-store'

// Send for signature (the current dashboard's v177 and v178): on a lead's uploaded file (its preview's foot) and on the
// client proposal (its toolbar). How they sign (v178): here on this computer, one after another with no email (the
// default), or by email. Who signs, then DocuSign's own window to place the fields and press Send; signing here, the same
// window then opens each signer's signing page in turn. Sign now opens it again for anyone still to sign here. The
// team's one DocuSign login is made here too (Connect with DocuSign, the shared sign-in window), since this app has no
// Integrations page yet: it is the same login the current dashboard's Integrations card makes.

const btnCls = 'inline-flex items-center gap-1.5 rounded-sm border border-line bg-panel px-3 py-1.5 text-[13.5px] font-semibold text-ink hover:border-line-2'
const primary =
  'inline-flex items-center gap-1.5 rounded-sm bg-action px-3 py-1.5 text-[13.5px] font-semibold text-action-ink hover:bg-action-hover disabled:opacity-60'
const field = 'w-full min-w-0 rounded-sm border border-line bg-panel px-2.5 py-1.5 text-[14px] text-ink focus:border-ink focus:outline-none'
const lbl = 'mt-3 mb-1 block text-[13px] font-semibold text-ink-2'

export const DOCUSIGN_APP: OwnApp = {
  key: 'docusign',
  name: 'DocuSign',
  allow: 'Accept',
  mark: (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="h-5 w-5 shrink-0">
      <rect x="2.5" y="2.5" width="19" height="19" rx="5" fill="#4c00ff" />
      <path d="M8 7.5h4.2a4.5 4.5 0 010 9H8z" fill="none" stroke="#fff" strokeWidth="2" />
      <path d="M6.5 17.5h11" stroke="#ffd33d" strokeWidth="2" strokeLinecap="round" />
    </svg>
  ),
  how: (
    <>
      DocuSign’s sign-in opens in a new window. Sign in with the team’s DocuSign account and click <b>Accept</b>. The login is kept in the team’s n8n, not in anyone’s
      browser, and it works in both dashboards.
    </>
  ),
  err: { ...ownErrors('DocuSign', 'Nothing can be sent for signature until it is connected.'), wrong_account: 'That DocuSign account isn’t the team’s. Sign in with the team’s DocuSign account.' },
  oauth: dsOauth,
}

const TONE_OF: Record<string, Tone> = { draft: 'soft', sent: 'warn', delivered: 'info', completed: 'good', declined: 'bad', voided: 'bad' }

/** Where an envelope stands, as a chip. */
export function DsChip({ row }: { row: DsRow }) {
  return (
    <Chip tone={TONE_OF[row.status] ?? 'soft'} title={row.signers.map((s) => s.name + (s.status === 'completed' ? ' ✓' : '')).join(', ')}>
      {DS_STATUS[row.status] || row.status}
    </Chip>
  )
}

const smallBtn = 'inline-flex items-center rounded-sm border border-line bg-panel px-2 py-0.5 text-[12.5px] font-semibold text-ink hover:border-line-2'
const smallPri = 'inline-flex items-center rounded-sm bg-action px-2 py-0.5 text-[12.5px] font-semibold text-action-ink hover:bg-action-hover'

/**
 * "DocuSign: Out for signature" under a file's preview or the proposal's toolbar, once something was sent. Sign now
 * (v178) for one still to sign here; Open the signed copy (v179) once it is filed, when the page can open it.
 */
export function DsStatusLine({ rows, filedNote, openSigned }: { rows: DsRow[]; filedNote: string; openSigned?: (r: DsRow) => (() => void) | null }) {
  useEffect(() => {
    void loadDs()
  }, [])
  if (!rows.length) return null
  return (
    <p className="mb-2 flex flex-wrap items-center gap-1.5 text-[13px] text-ink-3" data-testid="ds-status">
      <span>DocuSign:</span>
      {rows.map((r) => {
        const open = r.filed_ms && openSigned ? openSigned(r) : null
        return (
          <span key={r.envelope_id} className="inline-flex flex-wrap items-center gap-1.5">
            <DsChip row={r} />
            {r.filed_ms ? <span>{filedNote}</span> : null}
            {dsPending(r) ? (
              <button type="button" className={smallPri} data-testid="ds-sign-now" onClick={() => signNow(r)}>
                Sign now
              </button>
            ) : null}
            {open ? (
              <button type="button" className={smallBtn} data-testid="ds-open-signed" onClick={open}>
                Open the signed copy
              </button>
            ) : null}
          </span>
        )
      })}
    </p>
  )
}

/** What is being sent: a lead's uploaded file (read on the server), or the proposal (the page the browser draws). */
export type DsDoc =
  | { kind: 'file'; leadId: string; leadName: string; leadEmail: string; name: string; fileId: string }
  | { kind: 'proposal'; leadId: string; leadName: string; leadEmail: string; name: string; html: () => string }

export function SendForSignature({ doc, className = btnCls }: { doc: DsDoc; className?: string }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button type="button" className={className} data-testid="ds-send" onClick={() => setOpen(true)}>
        Send for signature
      </button>
      {open ? <DsSendDialog doc={doc} onClose={() => setOpen(false)} /> : null}
    </>
  )
}

type Signer = { name: string; email: string }

/** How they sign, as this browser last picked it (here unless email was picked). */
function howSaved(): DsHow {
  try {
    return dsHowOf(localStorage.getItem(DS_HOW))
  } catch {
    return 'here'
  }
}

function DsSendDialog({ doc, onClose }: { doc: DsDoc; onClose: () => void }) {
  const [st, setSt] = useState<DsState | null>(null)
  const [signers, setSigners] = useState<Signer[]>([{ name: doc.leadName, email: doc.leadEmail }])
  const [order, setOrder] = useState(false)
  const [subject, setSubject] = useState(('Please sign: ' + doc.name).slice(0, 100))
  const [message, setMessage] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [how, setHowState] = useState<DsHow>(howSaved)
  const here = how === 'here'
  const setHow = (h: DsHow) => {
    setHowState(h)
    try {
      localStorage.setItem(DS_HOW, h)
    } catch {
      // nothing kept
    }
  }
  const check = async () => {
    setSt(null)
    const s = await dsStatus().catch((): DsState => ({ st: 'err', name: '', user: '', by: '', since: 0, env: '', msg: 'The dashboard could not be reached.' }))
    if (s.st === 'on') {
      try {
        localStorage.setItem(DS_SEEN, '1')
      } catch {
        // nothing kept
      }
    }
    setSt(s)
  }
  useEffect(() => {
    // the team's login, asked once when the window opens
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void check()
  }, [])

  const setSg = (i: number, k: keyof Signer, v: string) => setSigners((sg) => sg.map((x, j) => (j === i ? { ...x, [k]: v } : x)))
  const go = async () => {
    if (busy) return
    const bad = signerProblem(signers)
    if (bad) return setErr(bad)
    // the window opens before anything waits, or the browser takes it for a pop-up nobody asked for
    const win = dsPopup()
    if (!win) return setErr('Your browser blocked the DocuSign window. Allow pop-ups for this site, then try again.')
    setErr('')
    setBusy(true)
    const input = { leadId: doc.leadId, signers, order, subject, message, here }
    let r: DsSent
    try {
      r = doc.kind === 'file' ? await dsSendFile({ ...input, fileId: doc.fileId }) : await dsSendProposal({ ...input, html: doc.html(), name: doc.name })
    } catch {
      r = { ok: false, error: 'The dashboard could not be reached. Try again in a minute.' }
    }
    if (!r.ok) {
      try {
        win.close()
      } catch {
        // already gone
      }
      setBusy(false)
      setErr(r.error)
      return
    }
    onClose()
    if (!r.senderUrl) {
      try {
        win.close()
      } catch {
        // already gone
      }
      toast(r.warn || 'Sent to DocuSign.')
      void loadDs(true)
      return
    }
    try {
      win.location.href = r.senderUrl
    } catch {
      // the window went away: the watch says it isn't sent
    }
    toast(r.here ? 'In the DocuSign window: place the signature fields, then press Send. The signing page opens right after.' : 'In the DocuSign window: place the signature fields, then press Send.')
    watchEnvelope(win, r.envelopeId, doc.name, 4000, r.here)
  }

  const on = st?.st === 'on'
  const footer = on ? (
    <>
      <button type="button" className={btnCls} onClick={onClose}>
        Cancel
      </button>
      <button type="button" className={primary} disabled={busy} onClick={go} data-testid="ds-go">
        {busy ? 'Sending to DocuSign…' : 'Continue to DocuSign'}
      </button>
    </>
  ) : (
    <button type="button" className={btnCls} onClick={onClose}>
      Close
    </button>
  )
  return (
    <Dialog open onClose={onClose} kicker={'DocuSign' + (on && st?.env === 'demo' ? ' · test mode' : '')} title="Send for signature" footer={footer} width={620}>
      <div data-testid="ds-dialog">
        <p className="text-[14.5px] text-ink-2">
          Sending <b className="text-ink [overflow-wrap:anywhere]">{doc.name}</b>
          {doc.leadName ? <span className="text-ink-3"> · {doc.leadName}</span> : null}
        </p>
        {!st ? (
          <p className="mt-3 text-[14px] text-ink-3">Checking the team’s DocuSign…</p>
        ) : st.st === 'off' ? (
          <div className="mt-3 grid gap-2" data-testid="ds-connect">
            <p className="text-[14px] text-ink-2">
              Sign in to DocuSign once for the whole team. Documents go out from the team’s DocuSign account, and the signed copies come back to the lead’s files.
            </p>
            <OwnConnect app={DOCUSIGN_APP} onConnected={() => void check()} />
          </div>
        ) : !on ? (
          <div className="mt-3 grid gap-2" data-testid="ds-blocked">
            <p className="text-[14px] text-ink-2">
              {st.st === 'missing'
                ? 'The DocuSign Connect workflow is not switched on in n8n yet.'
                : st.st === 'nosetup'
                  ? 'DocuSign isn’t set up for the dashboard yet: the DocuSign app’s keys aren’t in n8n.'
                  : 'Couldn’t check the team’s DocuSign' + (st.msg ? ': ' + st.msg : '.')}
            </p>
            {st.st === 'err' ? (
              <button type="button" className={btnCls + ' justify-self-start'} onClick={() => void check()}>
                Try again
              </button>
            ) : null}
          </div>
        ) : (
          <div data-testid="ds-form">
            {st.name ? (
              <p className="mt-1 text-[13px] text-ink-3">
                From {st.name}
                {st.user ? ' (' + st.user + ')' : ''}
              </p>
            ) : null}
            <span className={lbl} id="ds-how-l">
              How they sign
            </span>
            <div className="grid gap-2 sm:grid-cols-2" role="radiogroup" aria-labelledby="ds-how-l" data-testid="ds-how">
              {(
                [
                  ['here', 'Sign here now', 'On this computer, one after another. No email goes out.'],
                  ['email', 'Email them a link', 'DocuSign emails each signer.'],
                ] as const
              ).map(([v, t, sub]) => (
                <label
                  key={v}
                  className={`flex min-w-0 cursor-pointer items-start gap-2 rounded-sm border px-3 py-2 text-[14px] ${how === v ? 'border-ink bg-sunk' : 'border-line bg-panel'}`}
                >
                  <input type="radio" name="ds-how" value={v} className="mt-1" checked={how === v} onChange={() => setHow(v)} />
                  <span className="min-w-0">
                    <b className="block text-ink">{t}</b>
                    <span className="block text-[13px] text-ink-3">{sub}</span>
                  </span>
                </label>
              ))}
            </div>
            <span className={lbl}>Who signs</span>
            <div className="grid gap-2" data-testid="ds-signers">
              {signers.map((x, i) => (
                <div key={i} className="grid grid-cols-[22px_minmax(0,1fr)_38px] items-center gap-2 sm:grid-cols-[22px_minmax(0,1fr)_minmax(0,1.3fr)_38px]" data-testid="ds-signer">
                  <span className="text-[13px] font-semibold text-ink-3">{i + 1}</span>
                  <input className={field} aria-label={'Signer ' + (i + 1) + ' name'} placeholder="Name" maxLength={100} value={x.name} onChange={(e) => setSg(i, 'name', e.target.value)} />
                  <input
                    className={field + ' col-start-2 sm:col-start-auto'}
                    type="email"
                    aria-label={'Signer ' + (i + 1) + ' email'}
                    placeholder="name@example.com"
                    maxLength={200}
                    value={x.email}
                    onChange={(e) => setSg(i, 'email', e.target.value)}
                  />
                  {signers.length > 1 ? (
                    <button
                      type="button"
                      aria-label={'Remove signer ' + (i + 1)}
                      onClick={() => setSigners((sg) => sg.filter((_, j) => j !== i))}
                      className="row-start-1 col-start-3 inline-flex h-[38px] w-[38px] items-center justify-center rounded-sm text-ink-3 hover:bg-sunk hover:text-ink sm:row-start-auto sm:col-start-auto"
                    >
                      <X size={15} aria-hidden="true" />
                    </button>
                  ) : (
                    <span />
                  )}
                </div>
              ))}
            </div>
            {signers.length < DS_SIGNERS ? (
              <button type="button" className={btnCls + ' mt-2'} onClick={() => setSigners((sg) => [...sg, { name: '', email: '' }])}>
                + Add a signer
              </button>
            ) : null}
            {here ? null : (
              <div data-testid="ds-mail">
                <label className="mt-3 flex items-start gap-2 text-[14px] text-ink-2">
                  <input type="checkbox" className="mt-1" checked={order} onChange={(e) => setOrder(e.target.checked)} />
                  <span>Sign in this order (each signer gets it after the one before)</span>
                </label>
                <label className={lbl} htmlFor="ds-subj">
                  Email subject
                </label>
                <input id="ds-subj" className={field} maxLength={100} value={subject} onChange={(e) => setSubject(e.target.value)} />
                <label className={lbl} htmlFor="ds-msg">
                  Message (optional)
                </label>
                <textarea id="ds-msg" className={field} rows={3} maxLength={2000} value={message} onChange={(e) => setMessage(e.target.value)} />
              </div>
            )}
            <p className="mt-3 text-[13px] text-ink-3" data-testid="ds-note">
              {here
                ? 'Next, DocuSign opens in its own window: place the signature and date fields, then press Send. The signing page opens right after in that window, for each signer in turn. No email goes out. The signed copy comes back to '
                : 'Next, DocuSign opens in its own window so you can place the signature and date fields, then press Send. The signed copy comes back to '}
              {doc.leadName || 'the lead'}’s files.
            </p>
            <p role="status" aria-live="polite" className="mt-2 min-h-[1em] text-[13.5px] text-bad" data-testid="ds-err">
              {err}
            </p>
          </div>
        )}
      </div>
    </Dialog>
  )
}

/**
 * In the shell: back from DocuSign's sign-in in the same tab, and the signed copies filed while the dashboard is open
 * (v177's after sign-in and every 5 minutes): only in a browser that has read the list, so nobody else pays an n8n run.
 */
export function DocuSignTick() {
  const router = useRouter()
  useOwnReturn(DOCUSIGN_APP)
  useEffect(() => {
    let seen = false
    try {
      seen = !!localStorage.getItem(DS_SEEN)
    } catch {
      seen = false
    }
    const first = seen ? setTimeout(() => void loadDs(true), 4000) : null
    const every = setInterval(() => {
      let on = false
      try {
        on = !!localStorage.getItem(DS_SEEN)
      } catch {
        on = false
      }
      if (on && document.visibilityState === 'visible') void loadDs(true)
    }, 300_000)
    // v178: while something is out (sent in the last 2 days) or signed and not filed, every 2 minutes; and coming back
    // to the tab, at most every 15 seconds
    const out = setInterval(() => {
      if (document.visibilityState === 'visible' && dsOut(dsRowsNow())) void loadDs(true)
    }, 120_000)
    let lastBack = 0
    const back = () => {
      if (document.visibilityState !== 'visible' || Date.now() - lastBack < 15_000 || !dsRowsNow().length) return
      lastBack = Date.now()
      void loadDs(true)
    }
    document.addEventListener('visibilitychange', back)
    const filed = () => router.refresh()
    window.addEventListener(DS_FILED, filed)
    return () => {
      if (first) clearTimeout(first)
      clearInterval(every)
      clearInterval(out)
      document.removeEventListener('visibilitychange', back)
      window.removeEventListener(DS_FILED, filed)
    }
  }, [router])
  return null
}

/** The envelopes of one file, for its preview. */
export function useDsFile(fileId: string | undefined): DsRow[] {
  const rows = useDsRows()
  return fileId ? rows.filter((r) => r.source === 'file' && r.file_id === fileId) : []
}
