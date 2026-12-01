'use client'

import { Suspense, useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { CircleAlert, Plus, Sparkles } from 'lucide-react'
import { type MakeChoices, type MakeLead, makeChoices, writeRecap } from '@/app/(app)/deliverables/actions'
import { ClientQuestion } from '@/components/today/client-question'
import { Dialog } from '@/components/ui/dialog'
import { dayText } from '@/components/ui/local-date'
import { useTz } from '@/components/ui/time-zone'
import { toast } from '@/components/ui/toast'
import { type MakeCall, NOTE_MAX, NOTE_MIN, RECAP_DOC, callLine, callsFor, clientCalls, inquiryLine, leadOfCall, readsList, shortDay } from '@/lib/canvas/deliverables'
import type { ClientItem } from '@/lib/catalyst/inbox'
import { stageOfKey } from '@/lib/catalyst/stages'

// Canvas · Make a deliverable (v148Make, v148Body, v148Go): a meeting recap and next steps for the client, from a lead
// (its recorded calls, or the notes only), a recorded call (with someone from outside the team on it) or an inquiry (a
// landing page sign-up or a contact HubSpot first saw lately; one that is not a lead is added in Prospect research). It
// says what the run reads, then Write the recap starts Catalyst · Meeting Prep. The button sits in the page header;
// ?make=1 opens the dialog once (Today's quick start), with ?lead=<lead> picking the client.

type Src = 'lead' | 'call' | 'inquiry'
export type MakePre = { src?: Src; lead?: string; call?: string }

const field = 'mt-1 block w-full rounded-sm border border-line bg-panel px-3 py-2 text-[14.5px] font-normal text-ink focus:border-accent focus:outline-none'
const label = 'block text-[13px] font-semibold text-ink'
const dlgBtn = 'rounded-sm px-3.5 py-2 text-[14px] font-semibold'

export function MakeButton() {
  return (
    <Suspense fallback={<Make asked={false} lead="" />}>
      <AskedMake />
    </Suspense>
  )
}

function AskedMake() {
  const sp = useSearchParams()
  return <Make asked={sp.get('make') === '1'} lead={sp.get('lead') ?? ''} />
}

function Make({ asked, lead }: { asked: boolean; lead: string }) {
  const [open, setOpen] = useState(asked)
  // Next.js keeps this page alive between visits: a link that asks again opens the dialog again
  const [seenAsked, setSeenAsked] = useState(asked)
  const [pre, setPre] = useState<MakePre>(() => (asked && lead ? { src: 'lead', lead } : {}))
  if (asked !== seenAsked) {
    setSeenAsked(asked)
    if (asked) {
      setOpen(true)
      setPre(lead ? { src: 'lead', lead } : {})
    }
  }
  // the address forgets the ask once the dialog is open, so a reload or Back does not open it again
  useEffect(() => {
    if (!open) return
    const u = new URL(window.location.href)
    if (u.searchParams.has('make') || u.searchParams.has('lead')) {
      u.searchParams.delete('make')
      u.searchParams.delete('lead')
      window.history.replaceState(null, '', u.pathname + u.search)
    }
  }, [open])
  return (
    <>
      <button
        type="button"
        onClick={() => {
          setPre({})
          setOpen(true)
        }}
        className="inline-flex items-center gap-2 rounded-md bg-action px-4 py-2.5 text-[15px] font-semibold text-action-ink shadow-card hover:bg-action-hover"
      >
        <Plus size={17} aria-hidden="true" />
        Make a deliverable
      </button>
      {open ? <MakeDialog key={JSON.stringify(pre)} pre={pre} onClose={() => setOpen(false)} /> : null}
    </>
  )
}

/** The value the meeting picker shows: the call picked when it is among the client's, else their newest, else none. */
function meetingOf(picked: string, list: MakeCall[]): string {
  if (picked === 'none') return 'none'
  if (picked && list.some((c) => c.id === picked)) return picked
  return list[0]?.id ?? 'none'
}

export function MakeDialog({ pre, onClose }: { pre: MakePre; onClose: () => void }) {
  const tz = useTz()
  const [choices, setChoices] = useState<MakeChoices | null>(null)
  const [src, setSrc] = useState<Src>(pre.src ?? 'lead')
  const [lead, setLead] = useState(pre.lead ?? '')
  const [call, setCall] = useState(pre.call ?? '')
  const [sig, setSig] = useState('')
  const [note, setNote] = useState('')
  const [msg, setMsg] = useState<{ text: string; bad?: boolean } | null>(null)
  const [busy, setBusy] = useState(false)
  const [client, setClient] = useState<ClientItem | null>(null)
  // one request per click: a second click before the first answers sends nothing (the button is off only once drawn)
  const sending = useRef(false)

  useEffect(() => {
    let live = true
    makeChoices()
      .then((r) => live && setChoices(r))
      .catch(() => live && setChoices({ ok: false, error: 'Could not reach the dashboard. Try again in a minute.' }))
    return () => {
      live = false
    }
  }, [])

  if (client && choices?.ok) {
    return <ClientQuestion item={client} research={{ ...stageOfKey('research'), name: choices.research }} onClose={onClose} />
  }

  const head = { kicker: 'Canvas · Make a deliverable', title: RECAP_DOC }
  if (!choices || !choices.ok) {
    return (
      <Dialog open onClose={onClose} {...head} width={640}>
        {choices ? (
          <p role="alert" className="text-[14.5px] text-bad">
            {choices.error}
          </p>
        ) : (
          <p className="text-[14.5px] text-ink-3">Loading your leads and calls…</p>
        )}
      </Dialog>
    )
  }

  const C = choices
  const lineOf = (c: MakeCall) => callLine(c, shortDay(c.start, tz))
  const leadById = (id: string): MakeLead | null => C.leads.find((l) => l.id === id) ?? null

  // what is picked, and what it still needs (v148Pick)
  let l: MakeLead | null = null
  let picked: MakeCall | null = null
  let meetings: MakeCall[] | null = null
  let need = ''
  const s = src === 'inquiry' ? (C.inquiries.find((x) => x.key === sig) ?? null) : null
  if (src === 'lead') {
    l = leadById(lead)
    if (!l) need = 'lead'
    else meetings = callsFor(C.calls, l)
  } else if (src === 'call') {
    picked = clientCalls(C.calls).find((c) => c.id === call) ?? null
    if (!picked) need = 'call'
    else {
      l = leadOfCall(picked, C.leads)
      if (!l) need = 'client'
    }
  } else {
    if (!s) need = 'sig'
    else {
      l = s.leadId ? leadById(s.leadId) : null
      meetings = callsFor(C.calls, l, s.email)
    }
  }
  const meeting = meetings ? meetingOf(call, meetings) : ''
  if (meetings && meeting !== 'none') picked = meetings.find((c) => c.id === meeting) ?? null

  const reads = readsList({
    call: picked ? lineOf(picked) : null,
    signup: s,
    crm: l ? l.crm : s ? s.crm : false,
    lead: !!l,
  })

  const setSource = (x: Src) => {
    setSrc(x)
    setCall('')
    setMsg(null)
  }

  const go = async () => {
    if (need || busy || sending.current) return
    const n = note.trim()
    if (!picked && n.length < NOTE_MIN) {
      setMsg({ text: 'Pick the recorded call, or write what was said in the meeting (a few lines at least).', bad: true })
      return
    }
    sending.current = true
    setBusy(true)
    setMsg({ text: !l && s ? 'Adding ' + s.name + ' to the Lead pipeline and starting…' : picked ? 'Reading the call and starting…' : 'Starting…' })
    const r = await writeRecap({
      src,
      lead: src === 'lead' ? lead : '',
      call: src === 'call' ? call : meeting,
      sig: src === 'inquiry' ? sig : '',
      note: n,
    }).catch(() => ({ ok: false as const, error: 'It could not start: the dashboard could not be reached. Try again in a minute.' }))
    sending.current = false
    if (!r.ok) {
      setBusy(false)
      setMsg({ text: r.error, bad: true })
      return
    }
    onClose()
    toast(r.toast)
    // the recap shows on All, as Writing… until it lands
    const u = new URL(window.location.href)
    if (u.searchParams.has('tab')) {
      u.searchParams.delete('tab')
      window.history.replaceState(null, '', u.pathname + u.search)
    }
  }

  const meetingPicker = meetings ? (
    <div className="mb-3">
      <label htmlFor="make-meeting" className={label}>
        The meeting
      </label>
      <select id="make-meeting" className={field} value={meeting} onChange={(e) => setCall(e.target.value)}>
        {meetings.map((c) => (
          <option key={c.id} value={c.id}>
            {lineOf(c)}
          </option>
        ))}
        <option value="none">No recording: use my notes</option>
      </select>
    </div>
  ) : null

  const recorded = clientCalls(C.calls)
  const outsider = picked && need === 'client' ? picked.guests.find((g) => g.email && !/@aiparagonconsulting\.com$/i.test(g.email)) : null

  return (
    <Dialog
      open
      onClose={onClose}
      {...head}
      width={640}
      footer={
        <>
          <button type="button" className={dlgBtn + ' text-ink-2 hover:bg-sunk hover:text-ink'} onClick={onClose}>
            Cancel
          </button>
          <span className="grow" />
          <button
            type="button"
            className={dlgBtn + ' inline-flex items-center gap-1.5 bg-action text-action-ink hover:bg-action-hover disabled:opacity-60'}
            disabled={!!need || busy}
            onClick={go}
          >
            <Sparkles size={15} aria-hidden="true" className="text-art-gold" />
            Write the recap
          </button>
        </>
      }
    >
      <div role="tablist" aria-label="Start from" className="mb-4 flex w-fit max-w-full flex-wrap gap-1 rounded-md border border-line bg-panel p-1">
        {(
          [
            ['lead', 'A lead'],
            ['call', 'A recorded call'],
            ['inquiry', 'An inquiry'],
          ] as const
        ).map(([k, t]) => (
          <button
            key={k}
            type="button"
            role="tab"
            aria-selected={src === k}
            onClick={() => setSource(k)}
            className={`rounded-sm px-3 py-1.5 text-[14px] font-medium ${src === k ? 'bg-action text-action-ink' : 'text-ink-2 hover:bg-sunk hover:text-ink'}`}
          >
            {t}
          </button>
        ))}
      </div>

      {src === 'lead' ? (
        <>
          <div className="mb-3">
            <label htmlFor="make-lead" className={label}>
              The lead
            </label>
            <select
              id="make-lead"
              className={field}
              value={l ? lead : ''}
              onChange={(e) => {
                setLead(e.target.value)
                setCall('')
              }}
            >
              <option value="">{C.leads.length ? 'Pick a lead…' : 'No leads yet'}</option>
              {C.leads.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name + (x.company ? ' · ' + x.company : '')}
                </option>
              ))}
            </select>
          </div>
          {meetingPicker}
        </>
      ) : src === 'call' ? (
        <>
          {C.ftError && !recorded.length ? (
            <p role="alert" className="mb-3 text-[14px] text-bad">
              {'Fathom calls could not load: ' + C.ftError}
            </p>
          ) : null}
          <div className="mb-3">
            <label htmlFor="make-call" className={label}>
              The call
            </label>
            <select id="make-call" className={field} value={picked ? call : ''} onChange={(e) => setCall(e.target.value)}>
              <option value="">{recorded.length ? 'Pick a recorded call…' : 'No recorded calls with a client yet'}</option>
              {recorded.map((c) => (
                <option key={c.id} value={c.id}>
                  {lineOf(c)}
                </option>
              ))}
            </select>
          </div>
          {need === 'client' && picked ? (
            <div className="mb-3 flex flex-wrap items-center gap-2 rounded-md border border-warn/30 bg-warn-soft px-3.5 py-2.5 text-[14px] text-warn" data-testid="make-not-lead">
              <CircleAlert size={16} aria-hidden="true" className="shrink-0" />
              <span className="min-w-0 flex-[1_1_240px]">
                {(outsider?.name || outsider?.email || 'The client') + ' is not a lead yet. Create the client record first, then make the recap.'}
              </span>
              <button
                type="button"
                className="rounded-sm border border-line bg-panel px-2.5 py-1.5 text-[13px] font-semibold text-ink hover:border-line-2"
                onClick={() => {
                  const ext = picked!.guests.filter((g) => g.email && !/@aiparagonconsulting\.com$/i.test(g.email))
                  setClient({
                    kind: 'client',
                    key: 'client:' + picked!.id,
                    id: picked!.id,
                    title: picked!.title,
                    start: picked!.start,
                    minutes: picked!.minutes,
                    people: ext.map((g) => ({ name: g.name, email: g.email, external: true })),
                    at: picked!.start,
                  })
                }}
              >
                Create the client record
              </button>
            </div>
          ) : l ? (
            <p className="mb-3 text-[13.5px] text-ink-2">{'For ' + l.name + (l.company ? ', ' + l.company : '') + '.'}</p>
          ) : null}
        </>
      ) : (
        <>
          <div className="mb-3">
            <label htmlFor="make-sig" className={label}>
              The inquiry
            </label>
            <select
              id="make-sig"
              className={field}
              value={s ? sig : ''}
              onChange={(e) => {
                setSig(e.target.value)
                setCall('')
              }}
            >
              <option value="">{C.inquiries.length ? 'Pick a sign-up or a new contact…' : 'No sign-ups or new HubSpot contacts yet'}</option>
              {C.inquiries.map((x) => (
                <option key={x.key} value={x.key}>
                  {inquiryLine(x, x.when ? dayText(x.when, tz) : '')}
                </option>
              ))}
            </select>
          </div>
          {s ? (
            <>
              <p className="mb-3 text-[13.5px] text-ink-2" data-testid="make-sig-line">
                {l ? 'Already a lead: ' + l.name + '.' : 'Not a lead yet. Making the recap adds ' + s.name + ' to the Lead pipeline in ' + C.research + '.'}
              </p>
              {meetingPicker}
            </>
          ) : null}
        </>
      )}

      <div className="mb-3">
        <label htmlFor="make-note" className={label}>
          What was said, or anything to add (optional with a recorded call)
        </label>
        <textarea
          id="make-note"
          className={field + ' resize-y'}
          rows={4}
          maxLength={NOTE_MAX}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Decisions, who does what, dates, anything the recording missed."
        />
      </div>

      <div className="rounded-md border border-line bg-sunk/60 px-3.5 py-3" data-testid="make-reads">
        <b className="text-[13.5px] text-ink">Reads</b>
        <ul className="mt-1 list-disc pl-5 text-[13.5px] text-ink-2">
          {reads.map((x) => (
            <li key={x}>{x}</li>
          ))}
        </ul>
        <p className="mt-2 text-[12.5px] text-ink-3">
          It writes to the client: summary, what we discussed, what we agreed, next steps with who and when, what we need from you, open questions. Anything
          the meeting did not settle is marked TO CONFIRM. It lands as a draft on Deliverables for you to check before sending.
        </p>
      </div>

      <p role="status" aria-live="polite" className={`mt-2 min-h-[1.25rem] text-[13.5px] ${msg?.bad ? 'text-bad' : 'text-ink-2'}`} data-testid="make-msg">
        {msg?.text ?? ''}
      </p>
    </Dialog>
  )
}
