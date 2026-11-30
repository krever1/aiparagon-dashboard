'use client'

import { useState } from 'react'
import { Upload } from 'lucide-react'
import { type Added, INPUT_TEXT_MAX, type InputX, missingInputs, missingText } from '@/lib/catalyst/inputs'
import { readDoc } from './template-read'

// "What do you want to add?" (the current dashboard's v159QHtml): the run question and New run list the inputs a stage
// asks for, its own and then its meeting type's. Each can be ticked, pasted in, or read from a Word, PDF or text file
// in the browser. A Required one not ticked holds the run back.

type One = { ready: boolean; text: string; open: boolean; note: string; bad?: boolean }
/** What the team added so far, by the input's name in lower case. */
export type AskState = Record<string, One>

const NONE: One = { ready: false, text: '', open: false, note: '' }
const keyOf = (x: Pick<InputX, 'name'>) => x.name.toLowerCase()

/** What goes to the server: every input ticked or with text. */
export function addedOf(list: InputX[], st: AskState): Added[] {
  return list.map((x) => ({ name: x.name, text: (st[keyOf(x)]?.text ?? '').slice(0, INPUT_TEXT_MAX), ready: !!st[keyOf(x)]?.ready }))
}

/** The inputs a run asks for, as state: what was added, and which Required ones still hold the run back. */
export function useInputsAsk(list: InputX[]) {
  const [st, setSt] = useState<AskState>({})
  const added = addedOf(list, st)
  const missing = missingInputs(list, added)
  return { st, setSt, added, missing, hold: missing.length ? 'Tick or add: ' + missing.map((x) => x.name).join(', ') : '' }
}

export function InputsAsk({
  list,
  research,
  st,
  setSt,
  missing,
}: {
  list: InputX[]
  /** the prospect brief reads what is added with the lead's details; every other stage gets it before the notes */
  research: boolean
  st: AskState
  setSt: (f: (cur: AskState) => AskState) => void
  missing: InputX[]
}) {
  if (!list.length) return null
  const patch = (x: InputX, p: Partial<One>) => setSt((cur) => ({ ...cur, [keyOf(x)]: { ...(cur[keyOf(x)] ?? NONE), ...p } }))

  const readFile = async (x: InputX, f: File | undefined) => {
    if (!f) return
    patch(x, { note: 'Reading ' + f.name + '…', bad: false })
    try {
      const t = (await readDoc(f, { csv: true })).text.trim()
      if (t.replace(/\s+/g, '').length < 10) throw new Error('No text could be read from it.')
      setSt((cur) => {
        const one = cur[keyOf(x)] ?? NONE
        const text = ((one.text.trim() ? one.text.trim() + '\n\n' : '') + t.slice(0, INPUT_TEXT_MAX)).slice(0, INPUT_TEXT_MAX * 2)
        return { ...cur, [keyOf(x)]: { ...one, text, ready: true, open: true, note: 'Added the text of ' + f.name + '.', bad: false } }
      })
    } catch (e) {
      patch(x, { note: (e instanceof Error ? e.message : String(e)) || 'Could not read that file.', bad: true })
    }
  }

  return (
    <div className="mb-3 rounded-md border border-line bg-sunk px-3 py-2.5" data-testid="inputs-ask">
      <b className="mb-0.5 block text-[14px] font-semibold text-ink">What do you want to add?</b>
      <small className="mb-1.5 block text-[12.5px] text-ink-3">
        {research
          ? 'Tick what you have and add it here. The prospect brief reads it with the lead’s details.'
          : 'Tick what you have and add it here. It goes with the run, before the notes.'}
      </small>
      <ul>
        {list.map((x, i) => {
          const one = st[keyOf(x)] ?? NONE
          return (
            <li key={keyOf(x)} data-input={x.name} className="border-t border-line py-1.5 first:border-t-0">
              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex min-w-0 cursor-pointer items-center gap-2 text-[14px] font-semibold text-ink [overflow-wrap:anywhere]">
                  <input type="checkbox" className="h-4 w-4 shrink-0" checked={one.ready} onChange={(e) => patch(x, { ready: e.target.checked })} />
                  {x.name}
                </label>
                {x.req ? <span className="rounded-[6px] bg-warn-soft px-[7px] py-px text-[11px] font-bold text-warn">Required</span> : null}
                {x.file ? (
                  <a href={x.file.url} target="_blank" rel="noopener noreferrer" className="text-[12.5px] font-semibold text-info hover:underline">
                    See the example
                  </a>
                ) : null}
                <span className="flex-1" />
                <button
                  type="button"
                  aria-expanded={one.open}
                  aria-label={'Add it: ' + x.name}
                  onClick={() => patch(x, { open: !one.open })}
                  className="text-[12.5px] font-semibold text-info hover:underline"
                >
                  Add it
                </button>
              </div>
              {one.open ? (
                <div className="mb-0.5 ml-6 mt-1.5 grid gap-1.5">
                  <textarea
                    rows={3}
                    // the box takes the keyboard when it opens (the window is open already, so autoFocus works here)
                    autoFocus
                    value={one.text}
                    aria-label={'Paste ' + x.name.toLowerCase() + ' here'}
                    placeholder={'Paste ' + x.name.toLowerCase() + ' here'}
                    onChange={(e) => patch(x, e.target.value.trim() ? { text: e.target.value, ready: true } : { text: e.target.value })}
                    className="min-h-[64px] w-full rounded-sm border border-line bg-panel px-3 py-2 text-[14px] text-ink focus:border-accent focus:outline-none"
                  />
                  <label className="relative inline-flex w-fit cursor-pointer items-center gap-1.5 text-[12.5px] font-semibold text-info hover:underline">
                    <Upload size={14} aria-hidden="true" />
                    Or add a file (Word, PDF or text)
                    <input
                      type="file"
                      className="sr-only"
                      accept=".docx,.pdf,.txt,.md,.csv"
                      aria-label={'Add a file for ' + x.name}
                      data-file={i}
                      onChange={(e) => {
                        const f = e.target.files?.[0]
                        e.target.value = ''
                        void readFile(x, f)
                      }}
                    />
                  </label>
                  {one.note ? <span className={`text-[12.5px] ${one.bad ? 'text-bad' : 'text-ink-3'}`}>{one.note}</span> : null}
                </div>
              ) : null}
            </li>
          )
        })}
      </ul>
      <p role="status" aria-live="polite" data-testid="inputs-ask-msg" className="mt-1 text-[12.5px] text-ink-3">
        {missingText(missing)}
      </p>
    </div>
  )
}
