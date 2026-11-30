import { expect, test } from '@playwright/test'
import {
  INPUTS_HEAD, TEAM_INPUTS_HEAD, addedText, cleanInputs, inputsLine, missingInputs, missingText, newRunMaterial, notesWithInputs, parseInputs,
  runInputs, safeName, stageInputs, teamInputsOf, templateKind, textSections, triggerOf,
} from '../../src/lib/catalyst/inputs'
import { type Lead, type OutRow, lastChange } from '../../src/lib/catalyst/leads'
import { MOVES_MAX, moveOf, withMove } from '../../src/lib/catalyst/moves'
import { configFrom, meetingTypes, stageRecs, stageRunInputs, teamStages } from '../../src/lib/catalyst/setup'
import { byLastChange, chipColor, pipelineTab } from '../../src/lib/catalyst/view'

// The current dashboard's v156 (Client 360, the two tabs), v159 (a stage's and a meeting type's inputs, when a stage
// runs, the run's notes) and v154's move log, checked without a browser. The settings are made up, in the shapes the
// current dashboard saves.

const FILE = { name: 'nda.pdf', url: 'https://example.com/storage/v1/object/public/guide-files/catalyst/inputs/1-nda.pdf', path: 'catalyst/inputs/1-nda.pdf' }

test('inputs: the older line read as a list, a list cleaned as it is saved, the line kept in step', () => {
  expect(parseInputs('Signed NDA, the budget;  last email\nnotes')).toEqual([
    { id: 'p0', name: 'Signed NDA', req: false, file: null },
    { id: 'p1', name: 'the budget', req: false, file: null },
    { id: 'p2', name: 'last email', req: false, file: null },
    { id: 'p3', name: 'notes', req: false, file: null },
  ])
  expect(parseInputs('')).toEqual([])
  expect(parseInputs(null)).toEqual([])
  expect(parseInputs(Array.from({ length: 20 }, (_, i) => 'x' + i).join(','))).toHaveLength(14)

  const clean = cleanInputs([
    { id: 'a', name: '  Signed   NDA ', req: 1, file: FILE },
    { id: 'b', name: 'signed nda', req: false },
    { id: 'c', name: '', req: true },
    { name: 'Budget', file: { name: 'x', url: 'javascript:alert(1)', path: 'x' } },
    'not an object',
    { id: 'd', name: 'A'.repeat(120), file: { url: 'https://example.com/b.pdf' } },
  ])
  expect(clean.map((x) => x.name)).toEqual(['Signed NDA', 'Budget', 'A'.repeat(80)])
  expect(clean[0]).toEqual({ id: 'a', name: 'Signed NDA', req: true, file: FILE })
  // a file only with a web address; a name given to one with none
  expect(clean[1].file).toBeNull()
  expect(clean[1].id).toMatch(/^in[a-z0-9]+$/)
  expect(clean[2].file).toEqual({ name: 'Example', url: 'https://example.com/b.pdf', path: '' })
  expect(cleanInputs(Array.from({ length: 20 }, (_, i) => ({ name: 'n' + i })))).toHaveLength(14)
  expect(cleanInputs('nope')).toEqual([])

  expect(inputsLine(clean)).toBe('Signed NDA, Budget, ' + 'A'.repeat(80))
  // a stage's own: its list when it has one (even empty), else its older line
  expect(stageInputs({ inputx: [], inputs: 'Old line' })).toEqual([])
  expect(stageInputs({ inputs: 'Old line' }).map((x) => x.name)).toEqual(['Old line'])
  expect(stageInputs(null)).toEqual([])
  expect(stageInputs({ inputx: [{ id: 'z', name: 'New', req: true }], inputs: 'Old' })).toEqual([{ id: 'z', name: 'New', req: true, file: null }])

  // the run asks for the stage's own, then its meeting type's, each name once
  const own = cleanInputs([{ id: 'a', name: 'Signed NDA', req: true }])
  const type = cleanInputs([{ id: 'b', name: 'signed NDA' }, { id: 'c', name: 'Budget', req: true }])
  expect(runInputs(own, type).map((x) => [x.name, x.req])).toEqual([['Signed NDA', true], ['Budget', true]])
  expect(triggerOf('hand')).toBe('hand')
  expect(triggerOf('HAND')).toBe('ask')
  expect(triggerOf(undefined)).toBe('ask')
  expect(templateKind('proposal')).toBe('proposal_template')
  expect(templateKind('review')).toBe('past_review')
  expect(templateKind('cs-strat01')).toBe('')
  expect(safeName('My plan (v2) final!.docx')).toBe('My_plan_v2_final_.docx')
})

test('what the run question collects: Required ones hold it back, what was added goes first in the notes, the prospect brief’s teamInputs', () => {
  const list = cleanInputs([
    { id: 'a', name: 'Their last email', req: true },
    { id: 'b', name: 'Quarter numbers' },
    { id: 'c', name: 'Org chart', req: true },
  ])
  const none = missingInputs(list, [])
  expect(none.map((x) => x.name)).toEqual(['Their last email', 'Org chart'])
  expect(missingText(none)).toBe('Needed before it runs: Their last email, Org chart.')
  expect(missingText([])).toBe('')
  // ticking counts; text typed for one not ticked does not (the page ticks it as text comes in)
  const added = [
    { name: 'their last email', text: '  Hi, here are the numbers.  ', ready: true },
    { name: 'Quarter numbers', text: '', ready: true },
    { name: 'Org chart', text: 'CEO, CFO', ready: false },
    { name: 'Not asked for', text: 'ignored', ready: true },
  ]
  expect(missingInputs(list, added).map((x) => x.name)).toEqual(['Org chart'])
  const text = addedText(list, added)
  expect(text).toBe('[Their last email]\nHi, here are the numbers.\n\n[Quarter numbers] The team has it ready.\n\n[Org chart]\nCEO, CFO')
  expect(addedText(list, [{ name: 'Quarter numbers', text: 'x'.repeat(30_000), ready: true }])).toBe('[Quarter numbers]\n' + 'x'.repeat(20_000))
  expect(addedText(list, [])).toBe('')

  expect(notesWithInputs(text, '  We met Tuesday.')).toBe(INPUTS_HEAD + '\n' + text + '\n\n  We met Tuesday.')
  expect(notesWithInputs(text, '   ')).toBe(INPUTS_HEAD + '\n' + text)
  expect(notesWithInputs('', 'notes')).toBe('notes')
  expect(INPUTS_HEAD).toBe('INPUTS FOR THIS RUN')

  expect(teamInputsOf('')).toBe('')
  expect(teamInputsOf('[A]\nb')).toBe('What the AI Paragon team added for this run (their notes, not the prospect’s own words):\n[A]\nb')
  expect(teamInputsOf('y'.repeat(30_000))).toHaveLength(24_000)

  // New run: everything the team gave goes as teamInputs for the prospect brief, else first in the transcript
  expect(newRunMaterial(true, '[A]\nb', 'typed', 'doc')).toEqual({ teamInputs: TEAM_INPUTS_HEAD + '\n[A]\nb\n\ntyped\n\ndoc', transcript: '' })
  expect(newRunMaterial(true, '', '', '')).toEqual({ teamInputs: '', transcript: '' })
  expect(newRunMaterial(false, '[A]\nb', 'typed', 'doc')).toEqual({ teamInputs: '', transcript: INPUTS_HEAD + '\n[A]\nb\n\ntyped' })
  expect(newRunMaterial(false, '', 'typed', '')).toEqual({ teamInputs: '', transcript: 'typed' })
})

test('a text document’s headings: ## under a # title, else #, else numbered lines', () => {
  expect(textSections('# Plan\n## Goals\nsome text\n## Risks ##\n### Not this\n## Asks')).toEqual({
    title: 'Plan',
    sections: [{ title: 'Goals' }, { title: 'Risks' }, { title: 'Asks' }],
  })
  expect(textSections('# One\ntext\n# Two')).toEqual({ title: '', sections: [{ title: 'One' }, { title: 'Two' }] })
  expect(textSections('1. Purpose\nWe meet monthly.\n2) What changed\n3. This line ends in a stop.\n12. Next steps').sections).toEqual([
    { title: 'Purpose' }, { title: 'What changed' }, { title: 'Next steps' },
  ])
  expect(textSections('just text').sections).toEqual([])
})

test('a stage’s inputs and when it runs, as saved by either app; the run asks for the stage’s, then its meeting type’s', () => {
  const cfg = configFrom(
    {},
    {
      order: ['mt-strat01'],
      items: {
        onboarding: { inputx: [{ id: 't1', name: 'Kickoff date', req: true }] },
        'mt-strat01': { name: 'Strategy session', doc: 'Strategy brief', inputx: [{ id: 't2', name: 'Last quarter', req: false }, { id: 't3', name: 'Goals' }] },
      },
    },
    {
      order: ['research', 'consultation', 'assessment', 'proposal', 'cs-strat01', 'onboarding', 'review', 'cs-hold01'],
      items: {
        proposal: { inputs: 'Signed NDA, the budget', trigger: 'hand' },
        onboarding: { inputx: [{ id: 's1', name: 'Signed SOW', req: true, file: FILE }], inputs: 'stale line' },
        'cs-strat01': { name: 'Strategy', type: 'mt-strat01', inputx: [{ id: 's2', name: 'Goals', req: true }], trigger: 'hand' },
        'cs-hold01': { name: 'On hold', type: '', trigger: 'hand' },
      },
    },
  )
  const recs = Object.fromEntries(stageRecs(cfg).map((r) => [r.key, r]))
  expect(recs.proposal.inputx.map((x) => x.name)).toEqual(['Signed NDA', 'the budget'])
  expect(recs.proposal.trigger).toBe('hand')
  expect(recs.onboarding.inputx).toEqual([{ id: 's1', name: 'Signed SOW', req: true, file: FILE }])
  expect(recs.research.trigger).toBe('ask')
  expect(recs.research.inputx).toEqual([])
  const types = Object.fromEntries(meetingTypes(cfg, true).map((t) => [t.key, t]))
  expect(types.onboarding.inputx.map((x) => x.name)).toEqual(['Kickoff date'])
  expect(types.research.inputx).toEqual([])

  const st = Object.fromEntries(teamStages(cfg).map((s) => [s.key, s]))
  expect(stageRunInputs(cfg, st.onboarding).map((x) => [x.name, x.req])).toEqual([['Signed SOW', true], ['Kickoff date', true]])
  // a stage of the team's own: its own, then its type's, a name once
  expect(stageRunInputs(cfg, st['cs-strat01']).map((x) => [x.name, x.req])).toEqual([['Goals', true], ['Last quarter', false]])
  expect(stageRunInputs(cfg, st['cs-hold01'])).toEqual([])
  expect(stageRunInputs(cfg, { key: 'research', mt: 'research' })).toEqual([])
})

test('Client 360: the client that changed last first (its row, or its newest document); the stage chip’s colour; the two tabs', () => {
  const lead = (email: string, updated: string) => ({ email, prospect_name: email, updated_at: updated, created_at: '2026-01-01T00:00:00Z' }) as Lead
  const outs = [
    { agent: 'lead_research', run_id: 'B@example.com', created_at: '2026-11-20T10:00:00Z' },
    { agent: 'lead_research', run_id: 'c@example.com', created_at: '2026-10-01T10:00:00Z' },
  ] as OutRow[]
  expect(lastChange(lead('a@example.com', '2026-11-10T10:00:00Z'), outs)).toBe('2026-11-10T10:00:00Z')
  expect(lastChange(lead('b@example.com', '2026-11-01T10:00:00Z'), outs)).toBe('2026-11-20T10:00:00Z')
  expect(lastChange(lead('c@example.com', '2026-11-02T10:00:00Z'), outs)).toBe('2026-11-02T10:00:00Z')
  expect(lastChange({ email: 'd@example.com' } as Lead, [])).toBeNull()

  const list = [
    { id: 'a', lastAt: '2026-11-10T10:00:00Z', updatedAt: '2026-11-10T10:00:00Z' },
    { id: 'b', lastAt: '2026-11-20T10:00:00Z', updatedAt: '2026-11-01T10:00:00Z' },
    { id: 'c', lastAt: null, updatedAt: '2026-11-15T10:00:00Z' },
    { id: 'd', lastAt: null, updatedAt: null },
  ]
  expect(byLastChange(list).map((x) => x.id)).toEqual(['b', 'c', 'a', 'd'])
  expect(list.map((x) => x.id)).toEqual(['a', 'b', 'c', 'd']) // left as it was

  expect(chipColor('#0F7B5F')).toBe('#0F7B5F')
  expect(chipColor('red')).toBe('#5B6B85')
  expect(chipColor(undefined)).toBe('#5B6B85')
  expect(pipelineTab('all')).toBe('all')
  for (const v of ['board', 'research', 'onboarding', 'cs-strat01', '', null]) expect(pipelineTab(v)).toBe('board')
})

test('the move log: one move in the current dashboard’s shape, the newest first, 100 at most, a teammate’s move kept', () => {
  const m = moveOf({ email: 'robin.sample@example.com', prospect_name: 'Robin Sample', company_name: 'Sample Peak Partners' }, 'consultation', 'assessment', 'QA Teammate', '2026-11-30T10:00:00.000Z')
  expect(m).toEqual({
    email: 'robin.sample@example.com', name: 'Robin Sample', company: 'Sample Peak Partners', from: 'consultation', to: 'assessment',
    at: '2026-11-30T10:00:00.000Z', by: 'QA Teammate',
  })
  expect(moveOf({ email: 'x@example.com' }, '', 'research', 'Kay').name).toBe('')
  expect(moveOf({ email: 'x@example.com' }, '', 'research', 'Kay').from).toBe('')
  expect(withMove({}, m)).toEqual({ items: [m] })
  expect(withMove({ items: 'broken' }, m)).toEqual({ items: [m] })
  const old = Array.from({ length: 100 }, (_, i) => ({ email: 'o' + i + '@example.com', to: 'research' }))
  const next = withMove({ items: old, other: 1 }, m)
  expect(next.items).toHaveLength(MOVES_MAX)
  expect(next.items[0]).toBe(m)
  expect(next.items[1]).toBe(old[0])
  expect(next.items[99]).toBe(old[98])
  expect(Object.keys(next)).toEqual(['items'])
})
