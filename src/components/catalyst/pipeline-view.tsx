'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { Check, PenLine, Search } from 'lucide-react'
import { renameStage } from '@/app/(app)/lead-pipeline/setup-actions'
import { LocalDate, LocalDay } from '@/components/ui/local-date'
import { toast } from '@/components/ui/toast'
import { nameOf } from '@/lib/catalyst/setup'
import { type Stage, firmTypeLabel, runLabel } from '@/lib/catalyst/stages'
import { type LeadView, type PipelineData, type PipelineTab, hasDoc, leadHref, matchesSearch, pipelineTab, viewStage } from '@/lib/catalyst/view'
import { StageChip } from '@/components/ui/tone'
import { Banner, ErrorNotice, FitPill, StageDot, Tabs, plural } from './bits'
import { useCheckBack } from './check-back'
import { StageSetup, StagesEdit } from './setup-dialogs'
import { type Ask, StageQuestion, moveOnly, stillWriting } from './stage-question'

/**
 * Lead pipeline: every prospect and client, by meeting stage. Two tabs (v156): Client Stages, the board with a column
 * per stage (each counts its leads), and All clients, the list. The tab is the address's (?tab=all), so a link opens
 * the same view and the sidebar's Lead pipeline goes back to the board; a stage's own tab, from before, opens the board.
 */
export function PipelineView({ data }: { data: PipelineData }) {
  const stages = data.stages
  const tab = pipelineTab(useSearchParams().get('tab'))
  const [listQ, setListQ] = useState('')
  const [editing, setEditing] = useState(false)
  const [setup, setSetup] = useState<string | null>(null)
  const [ask, setAsk] = useState<Ask | null>(null)
  useCheckBack(data.leads.some((l) => l.run))
  const onAsk = (lead: LeadView, stage: string, move: boolean) => {
    if (stillWriting(lead) || moveOnly(lead, stages.find((s) => s.key === stage), move, data.recs.find((r) => r.key === stage))) return
    setAsk({ lead, stage, move })
  }
  const setupRec = setup ? data.recs.find((r) => r.key === setup) : null
  // Edit stages draws afresh when the stages change (a stage brought back or deleted)
  const recsKey = data.recs.map((r) => r.key + (r.removed ? '-' : '+')).join(',')

  const go = (t: PipelineTab) => {
    const u = new URL(window.location.href)
    if (t === 'board') u.searchParams.delete('tab')
    else u.searchParams.set('tab', t)
    window.history.replaceState(null, '', u.pathname + u.search)
  }

  return (
    <>
      <Banner tag="Catalyst" text="One card per prospect" tip="Open a card for every document it has. All clients lists the same leads." />
      <Tabs<PipelineTab>
        label="Lead pipeline views"
        active={tab}
        onPick={go}
        tabs={[
          { key: 'board', label: 'Client Stages' },
          { key: 'all', label: 'All clients', count: data.leads.length },
        ]}
      />
      {data.error ? <ErrorNotice>{data.error}</ErrorNotice> : null}
      {tab === 'board' ? (
        <Board leads={data.leads} stages={stages} onEdit={() => setEditing(true)} onSetup={setSetup} onAsk={onAsk} />
      ) : (
        <LeadList leads={data.leads} stages={stages} q={listQ} setQ={setListQ} />
      )}
      {editing ? <StagesEdit key={recsKey} recs={data.recs} types={data.types} leads={data.leads} onClose={() => setEditing(false)} /> : null}
      {setupRec ? <StageSetup rec={setupRec} types={data.types} onClose={() => setSetup(null)} /> : null}
      {ask ? (
        <StageQuestion
          key={ask.lead.id + ask.stage}
          ask={ask}
          stages={stages}
          rec={data.recs.find((r) => r.key === ask.stage)}
          types={data.types}
          onClose={() => setAsk(null)}
        />
      ) : null}
    </>
  )
}

function SearchBox({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) {
  return (
    <label className="relative block w-full max-w-[360px]">
      <Search size={16} aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-3" />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Search prospect, company or email…"
        aria-label={label}
        className="h-10 w-full rounded-sm border border-line bg-panel pl-9 pr-3 text-[14.5px] text-ink placeholder:text-ink-3 focus:border-accent focus:outline-none"
      />
    </label>
  )
}

function Board({
  leads,
  stages,
  onEdit,
  onSetup,
  onAsk,
}: {
  leads: LeadView[]
  stages: Stage[]
  onEdit: () => void
  onSetup: (key: string) => void
  onAsk: (lead: LeadView, stage: string, move: boolean) => void
}) {
  const router = useRouter()
  const [q, setQ] = useState('')
  const [drag, setDrag] = useState<LeadView | null>(null)
  const [over, setOver] = useState<string | null>(null)
  const shown = leads.filter((l) => matchesSearch(l, q))
  const open = (l: LeadView) => router.push(leadHref(l.id))
  // a lead can go to any other stage; its own column takes no drop, and a lead being written takes no move
  const canDrop = (l: LeadView | null, s: string) => !!l && !l.run && viewStage(l) !== s
  return (
    <section aria-label="Board">
      <p className="mb-3 text-[14.5px] text-ink-2">
        Move a lead to the stage it is in. Catalyst writes that stage’s prep, and asks before it runs anything. Click a stage’s name to set it up.
      </p>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <SearchBox value={q} onChange={setQ} label="Search leads" />
        <span className="text-[13.5px] text-ink-3" data-testid="board-count">
          {q.trim() ? `${shown.length} of ${leads.length} shown` : plural(leads.length, 'lead')}
        </span>
        <button
          type="button"
          onClick={onEdit}
          className="ml-auto inline-flex items-center gap-2 rounded-sm border border-line bg-panel px-3 py-2 text-[13.5px] font-semibold text-ink hover:border-line-2"
        >
          <PenLine size={15} aria-hidden="true" />
          Edit stages
        </button>
      </div>
      <div className="@container">
        <div
          className="grid grid-cols-1 gap-3 @min-[600px]:grid-cols-3 @min-[940px]:grid-cols-[repeat(var(--cols),minmax(0,1fr))]"
          style={{ '--cols': Math.min(stages.length, 8) } as React.CSSProperties}
        >
          {stages.map((s) => {
            const col = shown.filter((l) => viewStage(l) === s.key)
            const no = !!drag && !canDrop(drag, s.key)
            return (
              <div
                key={s.key}
                role="group"
                data-s={s.key}
                data-over={over === s.key ? 'yes' : undefined}
                aria-label={`${s.name}, ${plural(col.length, 'lead')}`}
                onDragOver={(e) => {
                  if (!canDrop(drag, s.key)) return
                  e.preventDefault()
                  e.dataTransfer.dropEffect = 'move'
                  if (over !== s.key) setOver(s.key)
                }}
                onDragLeave={(e) => {
                  if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver((o) => (o === s.key ? null : o))
                }}
                onDrop={(e) => {
                  e.preventDefault()
                  const id = e.dataTransfer.getData('text/plain')
                  const lead = drag ?? leads.find((l) => l.id === id) ?? null
                  setDrag(null)
                  setOver(null)
                  if (lead && canDrop(lead, s.key)) onAsk(lead, s.key, true)
                }}
                className={`flex flex-col gap-2.5 rounded-md p-2.5 transition-[opacity,background-color] @min-[600px]:max-h-[72vh] @min-[600px]:min-h-[220px] @min-[600px]:overflow-y-auto @min-[940px]:min-h-[320px] ${
                  over === s.key ? 'bg-info-soft outline-2 outline-dashed outline-info/60' : 'bg-[#e5e8ef]'
                } ${no ? 'opacity-50' : ''}`}
              >
                <ColumnHead stage={s} stages={stages} count={col.length} onSetup={onSetup} />
                {col.length ? (
                  col.map((l) => (
                    <Card
                      key={l.id}
                      l={l}
                      s={s}
                      stages={stages}
                      onOpen={open}
                      onRun={() => onAsk(l, s.key, false)}
                      dragging={drag?.id === l.id}
                      onDrag={(on) => {
                        setDrag(on ? l : null)
                        if (!on) setOver(null)
                      }}
                    />
                  ))
                ) : (
                  <p className="py-6 text-center text-[13.5px] text-ink-3">No leads here</p>
                )}
              </div>
            )
          })}
        </div>
      </div>
    </section>
  )
}

/**
 * A column's head: the stage's name (it opens the stage's setup), ✎ to rename it right there (v156: Enter saves for the
 * team, Esc puts it back, a name another stage has is refused), and how many leads are in it.
 */
function ColumnHead({ stage: s, stages, count, onSetup }: { stage: Stage; stages: Stage[]; count: number; onSetup: (key: string) => void }) {
  const [edit, setEdit] = useState<string | null>(null)
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const box = useRef<HTMLInputElement>(null)
  const done = useRef(false)
  const editing = edit !== null
  // the name is picked when the box opens
  useEffect(() => {
    if (!editing) return
    box.current?.focus()
    box.current?.select()
  }, [editing])
  const back = () => {
    done.current = true
    setEdit(null)
    setMsg('')
  }
  const save = async () => {
    const name = nameOf(edit)
    if (!name) {
      setMsg('Give the stage a name.')
      return box.current?.focus()
    }
    if (name === s.name) return back()
    if (stages.some((x) => x.key !== s.key && x.name.toLowerCase() === name.toLowerCase())) {
      setMsg('There is already a stage called ' + name + '.')
      return box.current?.focus()
    }
    done.current = true
    setBusy(true)
    const r = await renameStage({ key: s.key, name }).catch(() => ({ ok: false as const, error: 'Could not reach the dashboard. Try again in a minute.' }))
    setBusy(false)
    if (!r.ok) {
      done.current = false
      setMsg(r.error)
      return box.current?.focus()
    }
    back()
    toast(r.toast)
  }
  if (edit !== null) {
    return (
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 px-1 pt-1" data-renaming="yes">
        <input
          ref={box}
          type="text"
          value={edit}
          maxLength={60}
          disabled={busy}
          aria-label={'New name for ' + s.name}
          onChange={(e) => {
            setEdit(e.target.value)
            if (msg) setMsg('')
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              void save()
            } else if (e.key === 'Escape') {
              e.preventDefault()
              e.stopPropagation()
              back()
            }
          }}
          onBlur={() => {
            if (done.current || busy) return
            if (nameOf(edit) === s.name) return back()
            void save()
          }}
          className="min-w-0 flex-1 rounded-sm border border-accent bg-panel px-1.5 py-0.5 text-[14px] font-semibold text-ink focus:outline-none"
        />
        <span className="basis-full text-[11.5px] text-ink-3">Enter saves for the team · Esc puts it back</span>
        {msg ? (
          <span role="status" className="basis-full text-[12px] text-bad">
            {msg}
          </span>
        ) : null}
      </div>
    )
  }
  return (
    // the dot and the name come first and take the whole width when they need it, so a stage's name keeps its words
    // whole; ✎ and the count follow, on the next line when there is no room beside the name, the count on the right
    // ("Assessment" broke mid-word at 1280 and 1440 wide when ✎ and the count sat beside it, as on dev before Dec 1)
    <div className="flex flex-wrap items-start gap-x-1.5 gap-y-0.5 px-1 pt-1">
      <div className="flex min-w-0 max-w-full items-start gap-1.5">
        <StageDot color={s.color} className="mt-[7px] shrink-0" />
        <button
          type="button"
          data-stage-name=""
          onClick={() => onSetup(s.key)}
          title={'Set up ' + s.name}
          aria-label={'Set up the ' + s.name + ' stage'}
          className="min-w-0 rounded-sm text-left text-[14.5px] font-semibold leading-snug text-ink [overflow-wrap:break-word] hover:underline hover:underline-offset-[3px] focus-visible:outline-2 focus-visible:outline-accent"
        >
          {s.name}
        </button>
      </div>
      <button
        type="button"
        onClick={() => {
          done.current = false
          setMsg('')
          setEdit(s.name)
        }}
        title={'Rename ' + s.name}
        aria-label={'Rename ' + s.name}
        className="grid h-[22px] w-[22px] shrink-0 place-items-center rounded-sm text-ink-3 hover:bg-panel hover:text-ink focus-visible:outline-2 focus-visible:outline-accent"
      >
        <PenLine size={13} aria-hidden="true" />
      </button>
      <span className="ml-auto shrink-0 rounded-full bg-panel px-2 py-0.5 text-[11.5px] font-semibold text-ink-2">{count}</span>
    </div>
  )
}

function Card({
  l,
  s,
  stages,
  onOpen,
  onRun,
  dragging,
  onDrag,
}: {
  l: LeadView
  s: Stage
  stages: Stage[]
  onOpen: (l: LeadView) => void
  onRun: () => void
  dragging: boolean
  onDrag: (on: boolean) => void
}) {
  const ready = hasDoc(l, s.key)
  const writing = l.run ? stages.find((x) => x.key === l.run!.s) : null
  const meta = [l.company, firmTypeLabel(l.firmType)].filter(Boolean).join(' · ')
  const label = `${l.name}, ${s.name}${writing ? `, writing ${writing.what}` : ready ? `, ${s.doc} ready` : ''}. Open the lead`
  return (
    <div
      role="button"
      tabIndex={0}
      aria-label={label}
      data-lead={l.id}
      draggable={!l.run}
      onDragStart={(e) => {
        e.dataTransfer.setData('text/plain', l.id)
        e.dataTransfer.effectAllowed = 'move'
        onDrag(true)
      }}
      onDragEnd={() => onDrag(false)}
      onClick={() => onOpen(l)}
      onKeyDown={(e) => {
        if (e.target !== e.currentTarget) return
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          onOpen(l)
        }
      }}
      className={`cursor-pointer rounded-[10px] border border-t-[3px] border-line bg-panel p-3 shadow-card transition-[box-shadow,opacity] hover:shadow-pop ${
        dragging ? 'opacity-45' : ''
      }`}
      style={{ borderTopColor: s.color }}
    >
      <b className="block break-words text-[15px] font-semibold leading-snug text-ink">{l.name}</b>
      {meta ? <div className="mt-0.5 break-words text-[13px] leading-snug text-ink-2">{meta}</div> : null}
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[12.5px] text-ink-3">
        <LocalDay iso={l.updatedAt} />
        <FitPill fit={l.fit} />
      </div>
      <div className="mt-2.5">
        {writing ? (
          <div role="status" className="flex items-center gap-2 text-[13px] font-semibold text-accent-text">
            <span aria-hidden="true" className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-accent" />
            Writing {writing.what}
          </div>
        ) : ready ? (
          <Link
            href={leadHref(l.id, s.key)}
            title={`Open the ${s.doc.toLowerCase()}`}
            onClick={(e) => e.stopPropagation()}
            onKeyDown={(e) => e.stopPropagation()}
            className="inline-flex items-center gap-1.5 rounded-sm bg-good-soft px-2.5 py-1.5 text-[13px] font-semibold text-good hover:bg-[#d3ebdd]"
          >
            <Check size={14} aria-hidden="true" />
            {s.short} ready
          </Link>
        ) : s.norun ? null : (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              onRun()
            }}
            onKeyDown={(e) => e.stopPropagation()}
            className="rounded-sm border border-line-2 bg-panel px-2.5 py-1.5 text-[13px] font-semibold text-ink hover:border-action"
          >
            {runLabel(s)}
          </button>
        )}
      </div>
    </div>
  )
}

function LeadList({ leads, stages, q, setQ }: { leads: LeadView[]; stages: Stage[]; q: string; setQ: (v: string) => void }) {
  const router = useRouter()
  const shown = leads.filter((l) => matchesSearch(l, q))
  const anyFit = shown.some((l) => l.fit)
  const eyebrow = 'All clients'
  const title = 'Every prospect in Catalyst'
  const byKey: Record<string, Stage> = Object.fromEntries(stages.map((s) => [s.key, s]))

  return (
    <section aria-label={title} className="rounded-lg border border-line bg-panel shadow-card">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-line px-5 py-4">
        <div>
          <p className="text-[11.5px] font-semibold uppercase tracking-[0.1em] text-accent-text">{eyebrow}</p>
          <h2 className="font-display text-[22px] font-semibold text-ink">
            {title} <span className="ml-1 font-sans text-[13.5px] font-normal text-ink-3">{shown.length} shown</span>
          </h2>
        </div>
        <SearchBox value={q} onChange={setQ} label="Search the list" />
      </div>
      {/* relative: the hidden "Open" header label is absolutely placed, and must stay inside the scroll box */}
      <div className="relative overflow-x-auto">
        <table className="w-full min-w-[760px] text-left text-[14px]">
          <thead className="text-[12px] font-semibold uppercase tracking-[0.06em] text-ink-3">
            <tr className="border-b border-line">
              <th scope="col" className="px-5 py-2.5 font-semibold">Prospect</th>
              <th scope="col" className="px-3 py-2.5 font-semibold">Company</th>
              <th scope="col" className="px-3 py-2.5 font-semibold">Stage</th>
              {anyFit ? <th scope="col" className="px-3 py-2.5 font-semibold">Fit</th> : null}
              <th scope="col" className="px-3 py-2.5 font-semibold">Updated</th>
              <th scope="col" className="px-5 py-2.5">
                <span className="sr-only">Open</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {shown.map((l) => {
              const s = byKey[viewStage(l)] ?? stages[0]
              return (
                <tr
                  key={l.id}
                  data-lead={l.id}
                  onClick={() => router.push(leadHref(l.id))}
                  className="cursor-pointer border-b border-line last:border-b-0 hover:bg-sunk"
                >
                  <td className="px-5 py-3 align-top">
                    <b className="block font-semibold text-ink">{l.name === l.email ? '—' : l.name}</b>
                    <span className="block text-[13px] text-ink-2">{l.email}</span>
                    {l.anonEmail ? (
                      <span
                        className="mt-1 inline-block rounded-full bg-sunk px-2 py-0.5 text-[12px] text-ink-2"
                        title={`Anonymized identity used by agents 3–5: ${l.anonCompany} · ${l.anonEmail}`}
                      >
                        🕶 {l.anonEmail}
                      </span>
                    ) : l.emails.length > 1 ? (
                      <span className="mt-1 inline-block rounded-full bg-sunk px-2 py-0.5 text-[12px] text-ink-2" title={`Merged runs: ${l.emails.join(', ')}`}>
                        +{l.emails.length - 1} run
                      </span>
                    ) : null}
                  </td>
                  <td className="px-3 py-3 align-top">
                    <span className="block text-ink">{l.company || '—'}</span>
                    {l.firmType ? <small className="block text-[12.5px] text-ink-3">{l.firmType}</small> : null}
                  </td>
                  <td className="px-3 py-3 align-top">
                    <StageChip small name={s.name} color={s.color} />
                    <small className="block text-[12.5px] text-ink-3">{plural(l.docCount, 'document')}</small>
                  </td>
                  {anyFit ? (
                    <td className="px-3 py-3 align-top">
                      <FitPill fit={l.fit} />
                    </td>
                  ) : null}
                  <td className="px-3 py-3 align-top text-ink-2">
                    <LocalDate iso={l.updatedAt} />
                  </td>
                  <td className="px-5 py-3 text-right align-top">
                    <Link
                      href={leadHref(l.id)}
                      onClick={(e) => e.stopPropagation()}
                      className="inline-flex rounded-sm border border-line bg-panel px-3 py-1.5 text-[13px] font-semibold text-ink hover:border-line-2"
                    >
                      Full view
                    </Link>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
        {shown.length === 0 ? (
          <div className="px-5 py-10 text-center">
            {leads.length === 0 ? (
              <>
                <b className="block font-display text-[19px] text-ink">No leads yet</b>
                <p className="mt-1 text-[14px] text-ink-2">
                  New webhook submissions appear here after the first run with the dashboard save nodes in place.
                </p>
              </>
            ) : (
              <p className="text-[14.5px] text-ink-2">{q.trim() ? 'No leads match this search.' : 'No leads here'}</p>
            )}
          </div>
        ) : null}
      </div>
    </section>
  )
}
