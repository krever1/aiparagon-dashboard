// What goes into a stage's run and what comes out (the current dashboard's v159): each stage and meeting type names its
// inputs (Required or not, with an example file), a built-in one has a template document on Atlas › Templates (a row
// of `catalyst_sources`), and a stage says when it runs (asked on a move, or only when someone presses Run). The run
// question and New run ask for the inputs; what is added goes first in the run's notes, or for the prospect brief as
// `teamInputs`. Pure functions, for the server and the browser.

import { STAGE_SETUP } from './plan'
import { isStageKey } from './stages'

/** An input a run needs: `inputx` on `catalyst_client_stages` and `catalyst_meeting_types` items, as both apps keep it. */
export type InputX = { id: string; name: string; req: boolean; file: { name: string; url: string; path: string } | null }

/** When a stage runs: ask on a move (the usual), or only when someone presses Run. */
export type Trigger = 'ask' | 'hand'

export const TRIGGERS: { key: Trigger; text: string }[] = [
  { key: 'ask', text: 'Ask to run it when a client moves into this stage (the usual)' },
  { key: 'hand', text: 'Only when someone presses Run (moving a client here only moves it)' },
]

/** At most this many inputs a stage or a meeting type. */
export const INPUT_MAX = 14
/** An example file, and a template document, up to 25 MB. */
export const INPUT_FILE_MAX = 25 * 1024 * 1024
/** What one input sends at most, and what the prospect brief's teamInputs holds. */
export const INPUT_TEXT_MAX = 20_000
export const TEAM_INPUTS_MAX = 24_000

/** Where the example files are kept in Storage (guide-files). */
export const INPUT_DIR = 'catalyst/inputs/'
/** Where the template documents are kept (guide-files), as Atlas › Templates keeps them. */
export const SOURCE_DIR = 'sources/'

export const INPUTS_HEAD = 'INPUTS FOR THIS RUN'
export const TEAM_INPUTS_HEAD = 'What the AI Paragon team added for this run (their notes, not the prospect’s own words):'

const str = (v: unknown) => (v === null || v === undefined ? '' : String(v))

/** A new input's id (v159Id). */
export function newInputId(): string {
  return 'in' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6)
}

/**
 * The older inputs line as a list (v159Parse): split on lines, commas and semicolons. The ids follow their place, so a
 * line read twice gives the same list.
 */
export function parseInputs(t: unknown): InputX[] {
  return str(t)
    .split(/[\n,;]+/)
    .map((x) => x.trim())
    .filter(Boolean)
    .slice(0, INPUT_MAX)
    .map((n, i) => ({ id: 'p' + i, name: n.slice(0, 80), req: false, file: null }))
}

/** A list as it may be saved (v159Clean): named, each name once, a file only with a web address, 14 at most. */
export function cleanInputs(list: unknown): InputX[] {
  const seen = new Set<string>()
  const out: InputX[] = []
  for (const raw of Array.isArray(list) ? list : []) {
    const x = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
    const name = str(x.name).replace(/\s+/g, ' ').trim().slice(0, 80)
    const k = name.toLowerCase()
    if (!name || seen.has(k)) continue
    seen.add(k)
    const f = (x.file && typeof x.file === 'object' ? x.file : null) as Record<string, unknown> | null
    out.push({
      id: str(x.id) || newInputId(),
      name,
      req: !!x.req,
      file: f && /^https?:\/\//.test(str(f.url)) ? { name: str(f.name || 'Example').slice(0, 120), url: str(f.url), path: str(f.path) } : null,
    })
    if (out.length >= INPUT_MAX) break
  }
  return out
}

/** A stage's own inputs: its list when it has one, else its older inputs line. */
export function stageInputs(item: { inputx?: unknown; inputs?: unknown } | null | undefined): InputX[] {
  if (!item) return []
  return Array.isArray(item.inputx) ? cleanInputs(item.inputx) : parseInputs(item.inputs)
}

/** The inputs line kept in step with the list (the names), as v145 and the current dashboard read it. */
export function inputsLine(list: InputX[]): string {
  return list.map((x) => x.name).join(', ')
}

/** What a stage's run asks for (v159Ins): its own inputs, then its meeting type's, each name once. */
export function runInputs(own: InputX[], type: InputX[] = []): InputX[] {
  return cleanInputs([...own, ...type])
}

export function triggerOf(v: unknown): Trigger {
  return v === 'hand' ? 'hand' : 'ask'
}

/** A built-in stage's (and its meeting type's) template document kind on Templates (V137_TPL's kind). */
export function templateKind(key: string): string {
  return isStageKey(key) ? STAGE_SETUP[key].kind : ''
}

/** What the team added for one input, as the run question and New run collect it: ticked (typing or a file ticks it),
 * and what was pasted or read from a file. */
export type Added = { name: string; text: string; ready: boolean }

/** The inputs Required and not ticked (v159Missing). */
export function missingInputs(list: InputX[], added: Added[]): InputX[] {
  return list.filter((x) => x.req && !added.some((a) => a.name.toLowerCase() === x.name.toLowerCase() && a.ready))
}

/** "Needed before it runs: Signed scope, Budget." */
export function missingText(miss: Pick<InputX, 'name'>[]): string {
  return miss.length ? 'Needed before it runs: ' + miss.map((x) => x.name).join(', ') + '.' : ''
}

/**
 * What was added, in the inputs' order (v159QText): "[Name]" and its text, or "[Name] The team has it ready." for one
 * ticked with nothing pasted. Names the stage does not ask for are left out.
 */
export function addedText(list: InputX[], added: Added[]): string {
  const out: string[] = []
  for (const x of list) {
    const a = added.find((y) => y.name.toLowerCase() === x.name.toLowerCase())
    if (!a) continue
    const t = a.text.trim()
    if (t) out.push('[' + x.name + ']\n' + t.slice(0, INPUT_TEXT_MAX))
    else if (a.ready) out.push('[' + x.name + '] The team has it ready.')
  }
  return out.join('\n\n')
}

/** The run's notes with what was added first (v159's v136Go wrapper). */
export function notesWithInputs(text: string, notes: string): string {
  if (!text) return notes
  return INPUTS_HEAD + '\n' + text + (notes.trim() ? '\n\n' + notes : '')
}

/** What the prospect brief gets as `teamInputs` (its agent reads the whole request), or '' for nothing. */
export function teamInputsOf(text: string): string {
  return text ? (TEAM_INPUTS_HEAD + '\n' + text).slice(0, TEAM_INPUTS_MAX) : ''
}

/**
 * What New run sends (v159's submitE1Run). The prospect brief takes everything the team gave as `teamInputs`: what was
 * added for the inputs, then the transcript or notes, then the document. The other stages get what was added first in
 * the transcript.
 */
export function newRunMaterial(research: boolean, added: string, transcript: string, doc: string): { teamInputs: string; transcript: string } {
  if (research) return { teamInputs: teamInputsOf([added, transcript, doc].filter(Boolean).join('\n\n')), transcript: '' }
  return { teamInputs: '', transcript: [added ? INPUTS_HEAD + '\n' + added : '', transcript].filter(Boolean).join('\n\n') }
}

/** A file name made safe for a Storage path. */
export function safeName(name: string): string {
  return str(name).replace(/[^\w.\-]+/g, '_')
}

/** The headings a text or markdown file names (v132ReadText): its ## headings (a # line above them is the title), else
 * its # headings, else numbered lines that read as headings. */
export function textSections(t: string): { title: string; sections: { title: string }[] } {
  const lines = str(t).replace(/\r\n?/g, '\n').split('\n')
  const h1: { title: string }[] = []
  const h2: { title: string }[] = []
  for (const l of lines) {
    const m = l.match(/^\s{0,3}(#{1,2})\s+(.+?)\s*#*\s*$/)
    if (m) (m[1].length === 1 ? h1 : h2).push({ title: m[2].trim().slice(0, 120) })
  }
  let secs = h2.length ? h2 : h1
  if (!secs.length) {
    secs = []
    for (const l of lines) {
      const s = l.trim()
      if (/^\d{1,2}[.)]\s+\S/.test(s) && s.length < 80 && !/[.:;,]$/.test(s)) secs.push({ title: s.replace(/^\d{1,2}[.)]\s+/, '').slice(0, 120) })
    }
  }
  return { title: h2.length && h1.length ? h1[0].title : '', sections: secs }
}
