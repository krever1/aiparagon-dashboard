'use client'

import { useEffect, useRef, useState } from 'react'
import { Check, Plus, X } from 'lucide-react'
import {
  type KbFile, type TypeInfo, bringBackStage, deleteMeetingType, deleteStage, hideMeetingType, saveMeetingType, saveStageSetup, saveStages, tickStage,
  typeInfo,
} from '@/app/(app)/lead-pipeline/setup-actions'
import { Dialog } from '@/components/ui/dialog'
import { toast } from '@/components/ui/toast'
import { type InputX, TRIGGERS, type Trigger, templateKind } from '@/lib/catalyst/inputs'
import { type MeetingType, STAGE_COLORS, type StageRec, nameOf, newKey } from '@/lib/catalyst/setup'
import { STAGES, type Stage } from '@/lib/catalyst/stages'
import { type LeadView, viewStage } from '@/lib/catalyst/view'
import { plural } from './bits'
import { FillSections, InputsEditor, TemplateDoc } from './inputs-editor'

// The windows of Meeting Types and Client Stages (v145, with v146's fixes): Edit stages, a stage's setup, a meeting
// type's setup, and a lead's stage checklist. Since v159 a setup also says what goes into a run (its inputs), what
// comes out (the template document, or sections filled from one) and, for a stage, when it runs.

const btn = 'inline-flex items-center gap-1.5 rounded-sm border border-line px-3.5 py-2 text-[14px] font-semibold text-ink hover:border-line-2 disabled:opacity-60'
const ghost = 'rounded-sm px-3 py-2 text-[14px] font-semibold text-ink-2 hover:bg-sunk hover:text-ink disabled:opacity-60'
const primary =
  'inline-flex items-center gap-2 rounded-sm bg-action px-4 py-2 text-[14px] font-semibold text-action-ink hover:bg-action-hover disabled:opacity-60'
const del = 'rounded-sm px-3 py-2 text-[14px] font-semibold text-bad hover:bg-bad-soft disabled:opacity-60'
const field = 'w-full min-w-0 max-w-full rounded-sm border border-line bg-panel px-3 py-2 text-[14.5px] text-ink focus:border-accent focus:outline-none disabled:bg-sunk disabled:text-ink-3'
const icon = 'grid h-8 w-8 shrink-0 place-items-center rounded-sm text-ink-2 hover:bg-sunk hover:text-ink'

type Msg = { text: string; bad?: boolean } | null

function Status({ msg }: { msg: Msg }) {
  return (
    <span role="status" aria-live="polite" className={`mr-auto text-[13.5px] ${msg?.bad ? 'text-bad' : 'text-ink-2'}`} data-testid="setup-msg">
      {msg?.text ?? ''}
    </span>
  )
}

function Area({ label, value, onChange, placeholder, help, disabled, rows = 3 }: {
  label: string
  value: string
  onChange: (v: string) => void
  placeholder?: string
  help?: string
  disabled?: boolean
  rows?: number
}) {
  return (
    <label className="mb-3 block min-w-0">
      <span className="block text-[13.5px] font-semibold text-ink">{label}</span>
      {help ? <small className="mb-1 block text-[12.5px] text-ink-3">{help}</small> : null}
      <textarea rows={rows} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} disabled={disabled} className={field + ' mt-1 resize-y'} />
    </label>
  )
}

function Text({ label, value, onChange, placeholder, disabled, max = 60 }: {
  label: string
  value: string
  onChange: (v: string) => void
  placeholder?: string
  disabled?: boolean
  max?: number
}) {
  return (
    <label className="mb-3 block min-w-0">
      <span className="block text-[13.5px] font-semibold text-ink">{label}</span>
      <input type="text" maxLength={max} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} disabled={disabled} className={field + ' mt-1 h-10'} />
    </label>
  )
}

const fail = { ok: false as const, error: 'Could not reach the dashboard. Try again in a minute.' }

// ---------- Edit stages ----------

type Row = { key: string; name: string; isNew?: boolean; type?: string; c: string; label: string }

/**
 * Client stages (v145StagesEdit): the board's columns for the whole team, in this order. Rename, move by the handle
 * (v156: drag it, or the up and down arrow keys on it, which say where the stage is now), add (with the meeting type
 * it runs) and delete; removed built-in stages can be brought back. Delete and Bring back need the changes saved first
 * (v146), and Prospect research is always kept.
 */
export function StagesEdit({
  recs,
  types,
  leads,
  onClose,
}: {
  recs: StageRec[]
  types: MeetingType[]
  leads: LeadView[]
  onClose: () => void
}) {
  const own = types.filter((t) => t.custom && !t.hidden)
  const label = (r: StageRec) => {
    if (!r.custom) return 'Built in · ' + STAGES.find((s) => s.key === r.key)!.doc
    const t = types.find((x) => x.key === r.type)
    return r.type ? 'Runs ' + (t?.doc || 'its meeting type') : 'Runs nothing yet'
  }
  const start = recs.filter((r) => !r.removed).map((r): Row => ({ key: r.key, name: r.name, c: r.c, label: label(r) }))
  const opened = start.map((r) => r.key + '=' + r.name).join('|')
  const [rows, setRows] = useState<Row[]>(start)
  const [newName, setNewName] = useState('')
  const [newType, setNewType] = useState('')
  const [msg, setMsg] = useState<Msg>(null)
  const [busy, setBusy] = useState(false)
  const [deleting, setDeleting] = useState<StageRec | null>(null)
  const removed = recs.filter((r) => r.removed)
  const dirty = () => rows.some((r) => r.isNew) || rows.map((r) => r.key + '=' + nameOf(r.name)).join('|') !== opened

  // the handle (v156Grips): a row can be dragged only while its handle is held, so text in a name box still selects
  const [armed, setArmed] = useState<string | null>(null)
  const [drag, setDrag] = useState<string | null>(null)
  const [over, setOver] = useState<{ key: string; after: boolean } | null>(null)
  const grips = useRef<Record<string, HTMLElement | null>>({})
  const refocus = useRef<string | null>(null)
  // a row moved with the arrow keys keeps the keyboard on its handle
  useEffect(() => {
    const k = refocus.current
    if (!k) return
    refocus.current = null
    grips.current[k]?.focus()
  }, [rows])
  const nudge = (i: number, d: number) => {
    const j = Math.max(0, Math.min(rows.length - 1, i + d))
    const name = nameOf(rows[i].name) || 'This stage'
    if (j !== i) {
      const next = [...rows]
      ;[next[i], next[j]] = [next[j], next[i]]
      refocus.current = rows[i].key
      setRows(next)
    }
    setMsg({ text: `${name} is now ${j + 1} of ${rows.length}. Save changes to keep it.` })
  }
  const after = (e: React.DragEvent<HTMLElement>) => {
    const b = e.currentTarget.getBoundingClientRect()
    return e.clientY > b.top + b.height / 2
  }
  const drop = (onto: string, below: boolean) => {
    const from = rows.find((r) => r.key === drag)
    if (!from || from.key === onto) return
    const rest = rows.filter((r) => r.key !== from.key)
    const at = rest.findIndex((r) => r.key === onto)
    if (at < 0) return
    rest.splice(at + (below ? 1 : 0), 0, from)
    setRows(rest)
    setMsg({ text: 'Moved. Save changes to keep the new order.' })
  }
  const dragDone = () => {
    setDrag(null)
    setArmed(null)
    setOver(null)
  }
  const add = () => {
    const n = nameOf(newName)
    if (!n) return setMsg({ text: 'Give the stage a name first.', bad: true })
    if (rows.some((r) => nameOf(r.name).toLowerCase() === n.toLowerCase())) return setMsg({ text: 'There is already a stage called ' + n + '.', bad: true })
    const t = own.find((x) => x.key === newType)
    setRows([
      ...rows,
      { key: newKey('cs'), name: n, isNew: true, type: newType, c: STAGE_COLORS[rows.length % STAGE_COLORS.length], label: 'New · ' + (t ? 'runs ' + t.doc : 'runs nothing yet') },
    ])
    setNewName('')
    setMsg({ text: 'Added. Save changes to keep it.' })
  }
  const save = async () => {
    setBusy(true)
    setMsg({ text: 'Saving…' })
    const r = await saveStages({ rows: rows.map((x) => ({ key: x.key, name: x.name, isNew: x.isNew, type: x.type, c: x.c })) }).catch(() => fail)
    if (!r.ok) {
      setBusy(false)
      return setMsg({ text: r.error, bad: true })
    }
    onClose()
    toast(r.toast)
  }
  const askDelete = (k: string) => {
    if (dirty()) return setMsg({ text: 'Save your changes first, then delete a stage.', bad: true })
    const r = recs.find((x) => x.key === k)
    if (r) setDeleting(r)
  }
  const back = async (k: string) => {
    if (dirty()) return setMsg({ text: 'Save your changes first, then bring a stage back.', bad: true })
    setBusy(true)
    const r = await bringBackStage(k).catch(() => fail)
    setBusy(false)
    if (!r.ok) return setMsg({ text: r.error, bad: true })
    toast(r.toast)
  }

  if (deleting) return <DeleteStage rec={deleting} recs={recs} leads={leads} onBack={() => setDeleting(null)} />

  return (
    <Dialog
      open
      onClose={onClose}
      kicker="Catalyst · Lead pipeline"
      title="Client stages"
      width={720}
      footer={
        <>
          <Status msg={msg} />
          <button
            type="button"
            className={ghost}
            onClick={() => setRows(rows.map((r) => ({ ...r, name: STAGES.find((s) => s.key === r.key)?.defaultName ?? r.name })))}
          >
            Use the usual names
          </button>
          <button type="button" className={btn} onClick={onClose}>
            Cancel
          </button>
          <button type="button" className={primary} disabled={busy} onClick={save}>
            <Check size={16} aria-hidden="true" />
            Save changes
          </button>
        </>
      }
    >
      <p className="mb-3 text-[14px] text-ink-2">
        The board’s columns, for the whole team, in this order. Click a stage’s name on the board to set up what it needs and what it runs.
      </p>
      <ul className="divide-y divide-line" data-testid="stage-rows">
        {rows.map((r, i) => (
          <li
            key={r.key}
            data-k={r.key}
            draggable={armed === r.key}
            onDragStart={(e) => {
              if (armed !== r.key) return e.preventDefault()
              setDrag(r.key)
              e.dataTransfer.effectAllowed = 'move'
              e.dataTransfer.setData('text/plain', r.key)
            }}
            onDragOver={(e) => {
              if (!drag || drag === r.key) return
              e.preventDefault()
              const below = after(e)
              if (over?.key !== r.key || over.after !== below) setOver({ key: r.key, after: below })
            }}
            onDrop={(e) => {
              if (!drag) return
              e.preventDefault()
              drop(r.key, after(e))
              dragDone()
            }}
            onDragEnd={dragDone}
            className={`flex flex-wrap items-center gap-2 py-2 sm:flex-nowrap ${drag === r.key ? 'opacity-45' : ''} ${
              over?.key === r.key ? (over.after ? 'shadow-[0_3px_0_0_var(--color-accent)]' : 'shadow-[0_-3px_0_0_var(--color-accent)]') : ''
            }`}
          >
            {/* not a <button>: a drag does not start from one in every browser */}
            <span
              ref={(el) => {
                grips.current[r.key] = el
              }}
              role="button"
              tabIndex={0}
              data-grip=""
              title="Drag to move it. Or use the up and down arrow keys."
              aria-label={'Move ' + (nameOf(r.name) || 'this stage') + ': drag it, or press the up and down arrow keys'}
              onMouseDown={() => setArmed(r.key)}
              onMouseUp={() => setArmed(null)}
              onTouchStart={() => setArmed(r.key)}
              onKeyDown={(e) => {
                if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return
                e.preventDefault()
                nudge(i, e.key === 'ArrowUp' ? -1 : 1)
              }}
              className="grid h-[30px] w-[26px] shrink-0 cursor-grab select-none place-items-center rounded-sm text-[16px] leading-none tracking-[-2px] text-ink-3 hover:bg-sunk hover:text-ink focus-visible:outline-2 focus-visible:outline-accent"
            >
              ⠿
            </span>
            <span aria-hidden="true" className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: r.c }} />
            <input
              type="text"
              aria-label={'Stage name: ' + (nameOf(r.name) || r.label)}
              value={r.name}
              maxLength={60}
              onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))}
              className={field + ' h-9 flex-[1_1_160px]'}
            />
            <span className="min-w-0 flex-[0_1_200px] truncate text-[12.5px] text-ink-3 max-sm:basis-full">{r.label}</span>
            {r.key === 'research' ? (
              <span className="whitespace-nowrap px-1.5 text-[12px] text-ink-3" title="New leads start here, so it stays. Rename it if you like.">
                Always kept
              </span>
            ) : (
              <button
                type="button"
                className={icon + ' text-bad hover:bg-bad-soft hover:text-bad'}
                aria-label={(r.isNew ? 'Remove ' : 'Delete ') + r.name}
                onClick={() => (r.isNew ? setRows(rows.filter((x) => x.key !== r.key)) : askDelete(r.key))}
              >
                <X size={15} aria-hidden="true" />
              </button>
            )}
          </li>
        ))}
      </ul>
      {removed.length ? (
        <details className="my-3 text-[13.5px]">
          <summary className="cursor-pointer font-semibold text-ink-2">Removed stages</summary>
          <ul className="mt-1 divide-y divide-line">
            {removed.map((r) => (
              <li key={r.key} data-k={r.key} className="flex items-center gap-2 py-2 opacity-80">
                <span aria-hidden="true" className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: r.c }} />
                <span className="min-w-0 flex-1 truncate text-ink">{r.name}</span>
                <span className="hidden truncate text-[12.5px] text-ink-3 sm:inline">{label(r)}</span>
                <button type="button" className={btn + ' py-1'} disabled={busy} onClick={() => back(r.key)}>
                  Bring back
                </button>
              </li>
            ))}
          </ul>
        </details>
      ) : null}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <input
          type="text"
          maxLength={60}
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') add()
          }}
          placeholder="New stage, e.g. Strategy session"
          aria-label="New stage name"
          className={field + ' h-10 flex-[1_1_200px]'}
        />
        <select aria-label="Meeting type it runs" value={newType} onChange={(e) => setNewType(e.target.value)} className={field + ' h-10 w-auto flex-[0_1_220px]'}>
          <option value="">Runs nothing yet</option>
          {own.map((t) => (
            <option key={t.key} value={t.key}>
              Runs {t.doc}
            </option>
          ))}
        </select>
        <button type="button" className={btn} onClick={add}>
          <Plus size={15} aria-hidden="true" />
          Add stage
        </button>
      </div>
    </Dialog>
  )
}

/** Delete a stage (v145StageDelAsk): a stage with leads in it asks where they go first. */
function DeleteStage({ rec, recs, leads, onBack }: { rec: StageRec; recs: StageRec[]; leads: LeadView[]; onBack: () => void }) {
  const others = recs.filter((r) => !r.removed && r.key !== rec.key)
  const here = leads.filter((l) => viewStage(l) === rec.key)
  const [to, setTo] = useState(others[0]?.key ?? '')
  const [msg, setMsg] = useState<Msg>(null)
  const [busy, setBusy] = useState(false)
  const go = async () => {
    setBusy(true)
    const r = await deleteStage({ key: rec.key, to }).catch(() => fail)
    if (!r.ok) {
      setBusy(false)
      return setMsg({ text: r.error, bad: true })
    }
    toast(r.toast)
    onBack()
  }
  return (
    <Dialog
      open
      onClose={onBack}
      kicker="Catalyst · Client stages"
      title={'Delete ' + rec.name + '?'}
      width={560}
      footer={
        <>
          <Status msg={msg} />
          <button type="button" className={btn} onClick={onBack}>
            Cancel
          </button>
          <button type="button" className={primary} disabled={busy} onClick={go}>
            Delete the stage
          </button>
        </>
      }
    >
      {here.length ? (
        <label className="block">
          <span className="mb-1.5 block text-[14.5px] text-ink">
            {plural(here.length, 'lead')} {here.length === 1 ? 'is' : 'are'} in {rec.name}. Move {here.length === 1 ? 'it' : 'them'} to:
          </span>
          <select aria-label="Move its leads to" value={to} onChange={(e) => setTo(e.target.value)} className={field + ' h-10'}>
            {others.map((x) => (
              <option key={x.key} value={x.key}>
                {x.name}
              </option>
            ))}
          </select>
        </label>
      ) : (
        <p className="text-[14.5px] text-ink">No leads are in it.</p>
      )}
      {rec.custom ? null : (
        <p className="mt-3 text-[13.5px] text-ink-3">A built-in stage can be brought back later under Removed stages. Its documents stay on each lead.</p>
      )}
    </Dialog>
  )
}

// ---------- a stage's setup ----------

/**
 * A stage's setup (v145StageOpen): what it is, what it runs, what it needs, before and after, its checklists. With
 * v159: the inputs a run needs (named, Required or not, each with an example file), a built-in stage's template
 * document, a stage of the team's own's sections filled from a document, and when it runs.
 */
export function StageSetup({ rec, types, onClose }: { rec: StageRec; types: MeetingType[]; onClose: () => void }) {
  const b = STAGES.find((s) => s.key === rec.key) ?? null
  const shown = types.filter((t) => !t.hidden)
  const own = shown.filter((t) => t.custom)
  const [v, setV] = useState({
    name: rec.name,
    desc: rec.desc,
    type: rec.type,
    also: rec.also,
    before: rec.before,
    after: rec.after,
    template: rec.template,
    deliverables: rec.deliverables.join('\n'),
    tasks: rec.tasks.join('\n'),
  })
  const set = (k: keyof typeof v) => (x: string) => setV({ ...v, [k]: x })
  const [inputx, setInputx] = useState<InputX[]>(rec.inputx)
  const [trigger, setTrigger] = useState<Trigger>(rec.trigger)
  // when it runs: only a stage that runs something (built in, or one of the team's own with a meeting type)
  const runs = !!b || !!v.type
  const [msg, setMsg] = useState<Msg>(null)
  const [busy, setBusy] = useState(false)
  const save = async () => {
    if (!nameOf(v.name)) return setMsg({ text: 'Give the stage a name.', bad: true })
    setBusy(true)
    setMsg({ text: 'Saving…' })
    const r = await saveStageSetup(rec.key, { ...v, inputx, ...(runs ? { trigger } : {}) }).catch(() => fail)
    if (!r.ok) {
      setBusy(false)
      return setMsg({ text: r.error, bad: true })
    }
    onClose()
    toast(r.toast)
  }
  return (
    <Dialog
      open
      onClose={onClose}
      kicker="Catalyst · Client stage"
      title={rec.name}
      width={680}
      footer={
        <>
          <Status msg={msg} />
          <button type="button" className={btn} onClick={onClose}>
            Cancel
          </button>
          <button type="button" className={primary} disabled={busy} onClick={save}>
            <Check size={16} aria-hidden="true" />
            Save
          </button>
        </>
      }
    >
      <Text label="Name" value={v.name} onChange={set('name')} />
      <Area label="Description" value={v.desc} onChange={set('desc')} placeholder="What this stage is for, and when a client is in it." />
      <div className="mb-3">
        <span className="block text-[13.5px] font-semibold text-ink">Meeting type it runs</span>
        <small className="mb-1 block text-[12.5px] text-ink-3">Runs when a lead moves into this stage, after the team says so.</small>
        {b ? (
          <p className="rounded-sm bg-sunk px-3 py-1.5 text-[13.5px] text-ink">{b.doc} (built in)</p>
        ) : (
          <>
            <select aria-label="Meeting type it runs" value={v.type} onChange={(e) => set('type')(e.target.value)} className={field + ' h-10'}>
              <option value="">Nothing</option>
              {own.map((t) => (
                <option key={t.key} value={t.key}>
                  {t.doc} · {t.name}
                </option>
              ))}
            </select>
            {own.length ? null : <small className="mt-1 block text-[12.5px] text-ink-3">Add a meeting type of your own on the Catalyst Overview, then pick it here.</small>}
          </>
        )}
      </div>
      {runs ? (
        <label className="mb-3 block min-w-0">
          <span className="block text-[13.5px] font-semibold text-ink">When it runs</span>
          <select value={trigger} onChange={(e) => setTrigger(e.target.value === 'hand' ? 'hand' : 'ask')} className={field + ' mt-1 h-10'}>
            {TRIGGERS.map((t) => (
              <option key={t.key} value={t.key}>
                {t.text}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      <fieldset className="mb-3 min-w-0">
        <legend className="text-[13.5px] font-semibold text-ink">Other meeting types in this stage</legend>
        <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1.5 text-[13.5px]">
          {shown
            .filter((t) => t.key !== v.type)
            .map((t) => (
              <label key={t.key} className="inline-flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={v.also.includes(t.key)}
                  onChange={(e) => setV({ ...v, also: e.target.checked ? [...v.also, t.key] : v.also.filter((x) => x !== t.key) })}
                />
                {t.name}
              </label>
            ))}
        </div>
      </fieldset>
      <InputsEditor
        value={inputx}
        onChange={setInputx}
        help="Name each thing a run of this stage needs, like an email, a transcript or a signed form. Tick Required for the ones it cannot run without. The run asks for them."
      />
      {b && templateKind(rec.key) ? <TemplateDoc stage={rec.key} /> : null}
      <Area label="Before this stage" value={v.before} onChange={set('before')} placeholder="What to do or run before the meeting" />
      <Area label="After this stage" value={v.after} onChange={set('after')} placeholder="Follow-up: what to send, run or decide after it" />
      {b && b.agent !== 'meeting_prep' ? null : (
        <Area
          label="Output template"
          value={v.template}
          onChange={set('template')}
          placeholder="One section per line"
          help="The sections its prep follows. Leave it empty to use the meeting type’s."
        />
      )}
      {b ? null : <FillSections onFill={(secs) => set('template')(secs.join('\n'))} />}
      <Area label="Deliverables" value={v.deliverables} onChange={set('deliverables')} placeholder="One per line, e.g. Signed SOW" help="A checklist on each lead in this stage." />
      <Area label="Workflow tasks" value={v.tasks} onChange={set('tasks')} placeholder="One per line, e.g. Send the welcome email" help="A checklist on each lead in this stage." />
      {b ? <p className="text-[13px] text-ink-3">What it reads is set on its meeting type, and on Atlas › Templates under this stage.</p> : null}
    </Dialog>
  )
}

// ---------- a meeting type's setup ----------

/**
 * A meeting type (v145TypeOpen, v146): its name, what it writes, what it is for, its sections, what it reads and its
 * knowledge base context. A built-in type is named as its stage is and can be hidden; one of the team's own can be
 * deleted. `type` null adds a new one. With v159: the inputs a run of it needs (every stage that runs it asks for them
 * after its own), a built-in type's template document, and one of the team's own's sections filled from a document.
 */
export function TypeSetup({
  type,
  usedBy = [],
  runsIn = [],
  onClose,
}: {
  type: MeetingType | null
  usedBy?: string[]
  /** the client stages that run it, and when each runs */
  runsIn?: { name: string; trigger: Trigger }[]
  onClose: () => void
}) {
  const t: MeetingType = type ?? { key: '', custom: true, name: '', doc: '', desc: '', sections: [], kb: '', kbFiles: [], inputx: [], hidden: false }
  const [info, setInfo] = useState<TypeInfo | null>(null)
  const [v, setV] = useState({ name: t.name, doc: t.doc, desc: t.desc, sections: t.sections.join('\n'), kb: t.kb })
  const [files, setFiles] = useState<string[]>(t.kbFiles)
  const [inputx, setInputx] = useState<InputX[]>(t.inputx)
  const [reads, setReads] = useState<TypeInfo['reads'] | null>(null)
  const [msg, setMsg] = useState<Msg>(null)
  const [busy, setBusy] = useState(false)
  const set = (k: keyof typeof v) => (x: string) => setV({ ...v, [k]: x })

  useEffect(() => {
    let live = true
    typeInfo(t.key)
      .then((r) => {
        if (!live) return
        const i = r.ok ? r.info : { files: [] as KbFile[], reads: { calls: true, crm: true, emails: true } }
        setInfo(i)
        setReads(i.reads)
      })
      .catch(() => live && setInfo({ files: [], reads: { calls: true, crm: true, emails: true } }))
    return () => {
      live = false
    }
  }, [t.key])

  const done = (r: Awaited<ReturnType<typeof saveMeetingType>>) => {
    if (!r.ok) {
      setBusy(false)
      return setMsg({ text: r.error, bad: true })
    }
    onClose()
    toast(r.toast)
  }
  const save = async () => {
    setBusy(true)
    setMsg({ text: 'Saving…' })
    const r = await saveMeetingType(t.key, {
      ...v,
      kbFiles: files.filter((f) => (info?.files ?? []).some((x) => x.id === f)),
      shown: (info?.files ?? []).map((f) => f.id),
      reads: t.key === 'research' ? null : reads,
      inputx,
    }).catch(() => fail)
    done(r)
  }
  const hide = async () => {
    setBusy(true)
    done(await hideMeetingType(t.key, !t.hidden).catch(() => fail))
  }
  const remove = async () => {
    const using = usedBy.length ? ' ' + usedBy.join(', ') + ' will run nothing until you pick another.' : ''
    if (!window.confirm('Delete this meeting type?' + using + ' Documents it wrote stay on each lead.')) return
    setBusy(true)
    done(await deleteMeetingType(t.key).catch(() => fail))
  }

  return (
    <Dialog
      open
      onClose={onClose}
      kicker={'Catalyst · Meeting type' + (t.custom ? '' : ' · built in')}
      title={t.key ? t.name : 'New meeting type'}
      width={680}
      footer={
        <>
          {t.key ? (
            t.custom ? (
              <button type="button" className={del} disabled={busy} onClick={remove}>
                Delete
              </button>
            ) : (
              <button type="button" className={ghost} disabled={busy} onClick={hide}>
                {t.hidden ? 'Show it again' : 'Hide it'}
              </button>
            )
          ) : null}
          <Status msg={msg} />
          <button type="button" className={btn} onClick={onClose}>
            Cancel
          </button>
          <button type="button" className={primary} disabled={busy} onClick={save}>
            <Check size={16} aria-hidden="true" />
            {t.key ? 'Save' : 'Add meeting type'}
          </button>
        </>
      }
    >
      <Text label="Meeting name" value={v.name} onChange={set('name')} placeholder="e.g. Strategy session" />
      <Text label="What it writes" value={v.doc} onChange={set('doc')} placeholder="e.g. Strategy session brief" disabled={!t.custom} />
      <Area label="Description" value={v.desc} onChange={set('desc')} placeholder="What the meeting is for, and what the prep should help the team do." />
      <InputsEditor value={inputx} onChange={setInputx} help="What a run of this meeting needs. Every stage that runs it asks for these too, after its own." />
      {runsIn.length ? (
        <p className="-mt-1 mb-3 text-[13px] text-ink-3" data-testid="runs-in">
          Runs in {runsIn.map((s) => s.name + (s.trigger === 'hand' ? ' (when someone presses Run)' : ' (asks when a client moves there)')).join(', ')}.
        </p>
      ) : null}
      {t.custom ? (
        <>
          <Area
            label="Output template"
            value={v.sections}
            onChange={set('sections')}
            placeholder="One section per line, e.g. Purpose of the meeting"
            help="The sections it writes, in order. Empty: purpose, what we know, what changed, questions, what to decide."
          />
          <FillSections onFill={(secs) => set('sections')(secs.join('\n'))} />
        </>
      ) : (
        <>
          <div className="mb-3">
            <span className="block text-[13.5px] font-semibold text-ink">Output template</span>
            <small className="mb-1 block text-[12.5px] text-ink-3">Its sections, from its template on Atlas › Templates:</small>
            <p className="rounded-sm bg-sunk px-3 py-1.5 text-[13.5px] text-ink">{t.sections.join(' · ') || 'Its own sections'}</p>
          </div>
          {templateKind(t.key) ? <TemplateDoc stage={t.key} /> : null}
        </>
      )}
      <fieldset className="mb-3 min-w-0">
        <legend className="text-[13.5px] font-semibold text-ink">What it reads</legend>
        <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1.5 text-[13.5px]">
          {t.key === 'research' ? (
            <label className="inline-flex items-center gap-1.5">
              <input type="checkbox" checked disabled readOnly /> The CRM record
            </label>
          ) : (
            (
              [
                ['calls', 'Call transcripts'],
                ['crm', 'The CRM record'],
                ['emails', 'Emails in HubSpot'],
              ] as const
            ).map(([k, l]) => (
              <label key={k} className="inline-flex items-center gap-1.5">
                <input type="checkbox" disabled={!reads} checked={!!reads?.[k]} onChange={(e) => reads && setReads({ ...reads, [k]: e.target.checked })} /> {l}
              </label>
            ))
          )}
          <label className="inline-flex items-center gap-1.5">
            <input type="checkbox" checked disabled readOnly /> The lead’s documents so far
          </label>
        </div>
      </fieldset>
      <Area
        label="Knowledge base context"
        value={v.kb}
        onChange={set('kb')}
        placeholder="What Catalyst should know for this meeting: your approach, offers, rules of thumb"
        help="Sent with every run of this meeting type."
      />
      {info?.files.length ? (
        <fieldset className="min-w-0">
          <legend className="text-[13.5px] font-semibold text-ink">Knowledge base files to include</legend>
          <small className="block text-[12.5px] text-ink-3">Up to 6. Their text goes with the run, shortened if long.</small>
          <div className="mt-1 flex max-h-[150px] flex-wrap gap-x-4 gap-y-1.5 overflow-auto text-[13.5px]" data-testid="kb-files">
            {info.files.map((f) => (
              <label key={f.id} className="inline-flex min-w-0 items-center gap-1.5 [overflow-wrap:anywhere]">
                <input
                  type="checkbox"
                  checked={files.includes(f.id)}
                  onChange={(e) => {
                    if (e.target.checked && files.length >= 6) return setMsg({ text: 'Up to 6 files.', bad: true })
                    setFiles(e.target.checked ? [...files, f.id] : files.filter((x) => x !== f.id))
                  }}
                />{' '}
                {f.name}
              </label>
            ))}
          </div>
        </fieldset>
      ) : null}
    </Dialog>
  )
}

// ---------- a lead's stage checklist ----------

/**
 * This stage, on a lead's page (v145StageHtml): what it is, the inputs, before and after, and the deliverables and
 * workflow tasks as checklists, ticked per lead for the team. Nothing when the stage has none of these.
 */
export function StageChecklist({
  rec,
  email,
  ticks,
  onSetup,
}: {
  rec: StageRec | null
  email: string
  ticks: Record<string, boolean>
  onSetup: () => void
}) {
  const [tk, setTk] = useState(ticks)
  if (!rec || (!rec.deliverables.length && !rec.tasks.length && !rec.inputs && !rec.before && !rec.after)) return null
  const tick = async (id: string, on: boolean) => {
    setTk({ ...tk, [id]: on })
    const r = await tickStage({ email, stage: rec.key, id, on }).catch(() => fail)
    if (!r.ok) {
      setTk((x) => ({ ...x, [id]: !on }))
      toast('Could not save the tick: ' + r.error, 'warn')
    }
  }
  const list = (arr: string[], p: string, label: string) =>
    arr.length ? (
      <>
        <h3 className="mb-1 mt-3 text-[12.5px] font-semibold uppercase tracking-[0.06em] text-ink-3">{label}</h3>
        <ul className="space-y-1">
          {arr.map((x, i) => {
            const id = p + ':' + i
            return (
              <li key={id}>
                <label className="flex cursor-pointer items-start gap-2 text-[14px] text-ink">
                  <input type="checkbox" className="mt-1" checked={!!tk[id]} onChange={(e) => tick(id, e.target.checked)} /> <span className="[overflow-wrap:anywhere]">{x}</span>
                </label>
              </li>
            )
          })}
        </ul>
      </>
    ) : null
  return (
    <section aria-labelledby="this-stage" className="mb-4 rounded-lg border border-line bg-panel p-5 shadow-card" data-testid="stage-checklist">
      <h2 id="this-stage" className="flex flex-wrap items-center gap-3 font-display text-[21px] font-semibold text-ink">
        <span className="[overflow-wrap:anywhere]">This stage: {rec.name}</span>
        <button type="button" onClick={onSetup} className="rounded-sm border border-line bg-panel px-3 py-1 font-sans text-[13px] font-semibold text-ink hover:border-line-2">
          Stage setup
        </button>
      </h2>
      <div className="mt-2 space-y-1.5 text-[14px] text-ink-2 [overflow-wrap:anywhere]">
        {rec.desc ? <p>{rec.desc}</p> : null}
        {rec.inputs ? (
          <p>
            <b className="text-ink">Inputs required</b> {rec.inputs}
          </p>
        ) : null}
        {rec.before ? (
          <p>
            <b className="text-ink">Before</b> {rec.before}
          </p>
        ) : null}
        {rec.after ? (
          <p>
            <b className="text-ink">After</b> {rec.after}
          </p>
        ) : null}
      </div>
      {list(rec.deliverables, 'd', 'Deliverables')}
      {list(rec.tasks, 't', 'Workflow tasks')}
    </section>
  )
}

/**
 * What a stage asks to have ready, in the board's question (v145's v136Ask wrapper). When the question asks for the
 * inputs itself (v159: `asked`), the "Have these ready" line is left out.
 */
export function StageNeeds({ rec, asked = false }: { rec: StageRec | null | undefined; asked?: boolean }) {
  const inputs = asked ? '' : (rec?.inputs ?? '')
  if (!rec || !(inputs || rec.before || rec.deliverables.length || rec.tasks.length)) return null
  return (
    <div className="mb-3 space-y-1 rounded-md bg-sunk px-3.5 py-2.5 text-[13.5px] text-ink-2 [overflow-wrap:anywhere]" data-testid="stage-needs">
      {inputs ? (
        <p>
          <b className="text-ink">Have these ready</b> {inputs}
        </p>
      ) : null}
      {rec.before ? (
        <p>
          <b className="text-ink">Before this stage</b> {rec.before}
        </p>
      ) : null}
      {rec.deliverables.length ? (
        <p>
          <b className="text-ink">Deliverables</b> {rec.deliverables.join(' · ')}
        </p>
      ) : null}
      {rec.tasks.length ? (
        <p>
          <b className="text-ink">Workflow tasks</b> {rec.tasks.join(' · ')}
        </p>
      ) : null}
    </div>
  )
}

/** Whether a stage only moves (a stage of the team's own with no meeting type). */
export const onlyMoves = (st: Pick<Stage, 'norun'> | undefined) => !!st?.norun
