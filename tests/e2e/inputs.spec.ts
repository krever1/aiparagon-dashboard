import { type Page, expect, test } from '@playwright/test'
import { fixtures } from '../stub/fixtures.mjs'
import { leadId } from '../../src/lib/catalyst/lead-id'
import { STUB, TEAM, serveLogo, signIn, stubCalls, stubReset, stubRows, stubSeed } from './helpers'

// The current dashboard's v159 (Erica's notes of Nov 29 on meeting types and stages): a stage's and a meeting type's
// inputs (named, Required or not, with an example file in Storage), a built-in one's template document filed on Atlas ›
// Templates, sections filled from a document's headings, when a stage runs (asked on a move, or only on Run), and the
// run question and New run asking "What do you want to add?". Made-up leads and files.

test.use({ timezoneId: 'UTC', viewport: { width: 1440, height: 900 } })

test.beforeEach(async ({ page }) => {
  await stubReset()
  await serveLogo(page)
})

const FULL = '/webhook/870a1ffa-cbc6-4085-894a-6f3bc90a40f2'
const CUSTOM = '/webhook/e1-custom-run-erica'
const PREP = '/webhook/catalyst-meeting-prep'
const HEAD = 'What the AI Paragon team added for this run (their notes, not the prospect’s own words):'
const F = () => fixtures() as unknown as { ai_settings: Record<string, unknown>[] }
const toasts = (page: Page) => page.getByTestId('toasts')
const col = (page: Page, stage: string) => page.locator(`[role="group"][data-s="${stage}"]`)
const card = (page: Page, stage: string, name: string) => page.locator(`[data-s="${stage}"] [data-lead^="${name}-"]`)
const file = (name: string, text: string, mimeType = 'text/plain') => ({ name, mimeType, buffer: Buffer.from(text) })

/** A made-up Word file: Heading 1 sections in a brand color and font. */
async function docx(headings: string[]): Promise<Buffer> {
  const JSZip = (await import('jszip')).default
  const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"'
  const p = (t: string, style = '') => `<w:p>${style ? `<w:pPr><w:pStyle w:val="${style}"/></w:pPr>` : ''}<w:r><w:t>${t}</w:t></w:r></w:p>`
  const z = new JSZip()
  z.file('[Content_Types].xml', '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"></Types>')
  z.file('word/document.xml', `<?xml version="1.0"?><w:document ${W}><w:body>${p('Our proposal', 'Title')}${headings.map((h) => p(h, 'Heading1') + p('Made-up words under ' + h + '.')).join('')}</w:body></w:document>`)
  z.file(
    'word/styles.xml',
    `<?xml version="1.0"?><w:styles ${W}><w:style w:styleId="Normal"><w:name w:val="Normal"/></w:style><w:style w:styleId="Title"><w:name w:val="Title"/></w:style>` +
      `<w:style w:styleId="Heading1"><w:name w:val="heading 1"/><w:rPr><w:rFonts w:ascii="Georgia"/><w:color w:val="1F5E8C"/></w:rPr></w:style></w:styles>`,
  )
  return z.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' })
}

async function setting<T = Record<string, unknown>>(key: string): Promise<T | undefined> {
  return (await stubRows<{ key: string; value: T }>('ai_settings')).find((r) => r.key === key)?.value
}
async function posts(path: string) {
  return (await stubCalls()).filter((c) => c.method === 'POST' && c.path === path)
}
async function guides(): Promise<Record<string, { type: string; size: number }>> {
  return (await fetch(STUB + '/__storage?bucket=guide-files')).json()
}
/** The team's settings with these stage and meeting type items (made up). */
async function seed(cs: Record<string, unknown>, mt: Record<string, unknown> = {}) {
  await stubSeed({
    ai_settings: [
      ...F().ai_settings,
      { key: 'catalyst_client_stages', value: { items: cs } },
      { key: 'catalyst_meeting_types', value: { items: mt } },
    ],
  })
}

test('a stage’s inputs: named, Required, an example file in Storage; saved with the inputs line in step, and kept by a save that does not send them', async ({ page }) => {
  await signIn(page, '/lead-pipeline')
  await page.getByRole('button', { name: 'Set up the Proposal stage' }).click()
  const dlg = page.getByRole('dialog', { name: 'Proposal' })
  const box = dlg.getByTestId('inputs-box')
  await expect(box).toContainText('Name each thing a run of this stage needs, like an email, a transcript or a signed form.')
  await expect(box.getByTestId('inputs-list')).toHaveText('No inputs yet.')
  await box.getByRole('button', { name: 'Add an input' }).click()
  const names = box.getByRole('textbox', { name: 'Input name' })
  await expect(names.nth(0)).toBeFocused()
  await names.nth(0).fill('Signed NDA')
  await box.locator('[data-i="0"]').getByRole('checkbox', { name: 'Required' }).check()
  await box.getByLabel('Attach an example for Signed NDA').setInputFiles(file('nda example.pdf', '%PDF-1.4 a made-up example', 'application/pdf'))
  await expect(box.getByTestId('inputs-msg')).toHaveText('Attached. Save to keep it.')
  await expect(box.locator('[data-i="0"]').getByRole('link', { name: 'nda example.pdf' })).toBeVisible()
  await box.getByRole('button', { name: 'Add an input' }).click()
  await names.nth(1).fill('Budget')
  await box.getByRole('button', { name: 'Add an input' }).click() // left empty: not saved
  await dlg.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(dlg).toBeHidden()
  await expect(toasts(page)).toContainText('Proposal saved.')

  const kept = Object.keys(await guides())
  expect(kept).toHaveLength(1)
  expect(kept[0]).toMatch(/^catalyst\/inputs\/\d+-nda_example\.pdf$/)
  let item = (await setting<{ items: Record<string, Record<string, unknown>> }>('catalyst_client_stages'))!.items.proposal
  expect(item.inputs).toBe('Signed NDA, Budget')
  expect(item.inputx).toEqual([
    {
      id: expect.stringMatching(/^in/), name: 'Signed NDA', req: true,
      file: { name: 'nda example.pdf', url: STUB + '/storage/v1/object/public/guide-files/' + kept[0], path: kept[0] },
    },
    { id: expect.stringMatching(/^in/), name: 'Budget', req: false, file: null },
  ])
  const inputx = item.inputx

  // the example opens from the link it was saved with
  const res = await fetch(STUB + '/storage/v1/object/public/guide-files/' + kept[0])
  expect(await res.text()).toBe('%PDF-1.4 a made-up example')

  // Edit stages saves names and order only: the inputs stay
  await page.getByRole('button', { name: 'Edit stages' }).click()
  const ed = page.getByRole('dialog', { name: 'Client stages' })
  await ed.getByLabel('Stage name: Proposal').fill('Offer')
  await ed.getByRole('button', { name: 'Save changes' }).click()
  await expect(ed).toBeHidden()
  item = (await setting<{ items: Record<string, Record<string, unknown>> }>('catalyst_client_stages'))!.items.proposal
  expect(item.inputx).toEqual(inputx)
  expect(item.inputs).toBe('Signed NDA, Budget')

  // opened again: as saved; the file and an input taken out
  await page.getByRole('button', { name: 'Set up the Offer stage' }).click()
  const again = page.getByRole('dialog', { name: 'Offer' })
  await expect(again.getByRole('textbox', { name: 'Input name' })).toHaveCount(2)
  await expect(again.getByRole('textbox', { name: 'Input name' }).nth(0)).toHaveValue('Signed NDA')
  await again.locator('[data-i="0"]').getByRole('button', { name: 'Remove', exact: true }).click()
  await again.getByRole('button', { name: 'Remove Budget' }).click()
  await again.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(again).toBeHidden()
  item = (await setting<{ items: Record<string, Record<string, unknown>> }>('catalyst_client_stages'))!.items.proposal
  expect(item.inputx).toEqual([{ id: (inputx as { id: string }[])[0].id, name: 'Signed NDA', req: true, file: null }])
  expect(item.inputs).toBe('Signed NDA')

  // a stage saved by the current dashboard with only the older line reads it as the list
  await seed({ onboarding: { inputs: 'Signed SOW; kickoff date' } })
  await page.goto('/lead-pipeline')
  await page.getByRole('button', { name: 'Set up the Onboarding stage' }).click()
  const ob = page.getByRole('dialog', { name: 'Onboarding' })
  await expect(ob.getByRole('textbox', { name: 'Input name' })).toHaveCount(2)
  await expect(ob.getByRole('textbox', { name: 'Input name' }).nth(1)).toHaveValue('kickoff date')
})

test('a meeting type’s inputs, a built-in one’s template document filed on Templates, and sections filled from a document’s headings', async ({ page }) => {
  await signIn(page, '/engine-1')
  await page.locator('li[data-mt="onboarding"]').getByRole('button').click()
  const dlg = page.getByRole('dialog', { name: 'Onboarding' })
  await expect(dlg.getByTestId('runs-in')).toHaveText('Runs in Onboarding (asks when a client moves there).')
  const box = dlg.getByTestId('inputs-box')
  await expect(box).toContainText('Every stage that runs it asks for these too, after its own.')
  await box.getByRole('button', { name: 'Add an input' }).click()
  await box.getByRole('textbox', { name: 'Input name' }).fill('Kickoff date')
  await box.getByRole('checkbox', { name: 'Required' }).check()

  // the template document: read here, stored in guide-files under sources/, filed as the stage's kind
  const tpl = dlg.getByTestId('template-box')
  await expect(tpl).toContainText('Catalyst reads it from Atlas › Templates, where it is filed under this stage.')
  await expect(tpl.getByTestId('template-file')).toHaveText('None yet')
  await tpl.getByLabel('Upload the output template document').setInputFiles(file('tiny.txt', 'Hi.'))
  await expect(tpl.getByTestId('template-msg')).toHaveText('Could not use it: No text could be read from it. If it is a scan, upload the Word version instead.')
  await tpl.getByLabel('Upload the output template document').setInputFiles(file('notes.doc', 'old Word'))
  await expect(tpl.getByTestId('template-msg')).toHaveText('Could not use it: Save it as a .docx first: the older .doc format cannot be read here.')
  const md = '# Onboarding plan\n\n## Welcome\nWho we are and how we work together.\n\n## First 30 days\nWhat happens first.\n\n## Who does what\nThe team and the client.\n'
  await tpl.getByLabel('Upload the output template document').setInputFiles(file('Our onboarding plan.md', md, 'text/markdown'))
  await expect(tpl.getByTestId('template-msg')).toHaveText('Saved. Catalyst follows it from the next run (3 sections found).')
  await expect(tpl.getByTestId('template-file')).toHaveText('Our onboarding plan.md')
  await expect(tpl.getByText('Upload a new one')).toBeVisible()
  const src = (await stubRows<Record<string, unknown>>('catalyst_sources')).find((r) => r.file_name === 'Our onboarding plan.md')!
  expect(src).toMatchObject({
    kind: 'past_onboarding', file_type: 'md', file_size: md.length, active: true, uploaded_by: TEAM.email,
    sections: [{ title: 'Welcome' }, { title: 'First 30 days' }, { title: 'Who does what' }],
    brand: { colors: {}, fonts: {}, found: [] },
  })
  expect(String(src.file_path)).toMatch(/^sources\/\d+-Our_onboarding_plan\.md$/)
  expect(src.file_url).toBe(STUB + '/storage/v1/object/public/guide-files/' + src.file_path)
  expect(String(src.file_text)).toContain('## First 30 days')
  expect(Object.keys(await guides())).toEqual([src.file_path])

  await dlg.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(dlg).toBeHidden()
  const mt = (await setting<{ items: Record<string, Record<string, unknown>> }>('catalyst_meeting_types'))!
  expect(mt.items.onboarding.inputx).toEqual([{ id: expect.stringMatching(/^in/), name: 'Kickoff date', req: true, file: null }])

  // opened again, the file in use shows
  await page.locator('li[data-mt="onboarding"]').getByRole('button').click()
  await expect(dlg.getByTestId('template-file')).toHaveText('Our onboarding plan.md')
  await expect(dlg.getByRole('textbox', { name: 'Input name' })).toHaveValue('Kickoff date')
  await page.keyboard.press('Escape')

  // a meeting type of the team's own: its sections from a document's headings, read here and sent nowhere
  await page.getByRole('button', { name: /New meeting type/ }).click()
  const nt = page.getByRole('dialog', { name: 'New meeting type' })
  await expect(nt.getByTestId('template-box')).toHaveCount(0)
  await expect(nt.getByTestId('fill-msg')).toHaveText('Its headings become the sections.')
  await nt.getByLabel('Fill the sections from a document').setInputFiles(file('plain.txt', 'Just some words with no headings at all.'))
  await expect(nt.getByTestId('fill-msg')).toHaveText('No headings were found in it. Type the sections, one per line.')
  await nt.getByLabel('Fill the sections from a document').setInputFiles(file('qbr.md', '# QBR\n## Wins\ntext\n## Misses\n## Next quarter\n', 'text/markdown'))
  await expect(nt.getByTestId('fill-msg')).toHaveText('3 sections from qbr.md. Save to keep them.')
  await expect(nt.getByRole('textbox', { name: /^Output template/ })).toHaveValue('Wins\nMisses\nNext quarter')
  // a Word file's headings
  await nt.getByLabel('Fill the sections from a document').setInputFiles('tests/fixtures/meeting-notes.docx')
  await expect(nt.getByTestId('fill-msg')).toHaveText('No headings were found in it. Type the sections, one per line.')
  await expect(nt.getByRole('textbox', { name: /^Output template/ })).toHaveValue('Wins\nMisses\nNext quarter')
  // a PDF, read with pdf.js in the browser
  await nt.getByLabel('Fill the sections from a document').setInputFiles('tests/fixtures/onboarding-week.pdf')
  await expect(nt.getByTestId('fill-msg')).toHaveText('1 section from onboarding-week.pdf. Save to keep them.')
  expect(Object.keys(await guides())).toHaveLength(1) // nothing more stored
})

test('a built-in stage’s template document from Word: its sections and brand filed on Templates; the newest is the one in use', async ({ page }) => {
  await signIn(page, '/lead-pipeline')
  await page.getByRole('button', { name: 'Set up the Proposal stage' }).click()
  const dlg = page.getByRole('dialog', { name: 'Proposal' })
  const tpl = dlg.getByTestId('template-box')
  await expect(tpl.getByTestId('template-file')).toHaveText('None yet')
  const buffer = await docx(['Why now', 'What we will do', 'Fees'])
  await tpl.getByLabel('Upload the output template document').setInputFiles({
    name: 'Proposal template.docx', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', buffer,
  })
  await expect(tpl.getByTestId('template-msg')).toHaveText('Saved. Catalyst follows it from the next run (3 sections found).')
  await expect(tpl.getByTestId('template-file')).toHaveText('Proposal template.docx')
  const src = (await stubRows<Record<string, unknown>>('catalyst_sources')).find((r) => r.file_name === 'Proposal template.docx')!
  expect(src).toMatchObject({
    kind: 'proposal_template', file_type: 'docx', file_size: buffer.length, active: true, uploaded_by: TEAM.email,
    sections: [{ title: 'Why now' }, { title: 'What we will do' }, { title: 'Fees' }],
    brand: { colors: { primary: '#1F5E8C' }, fonts: { heading: 'Georgia' }, found: ['colors', 'fonts'] },
  })
  expect(String(src.file_text)).toBe('# Our proposal\n\n## Why now\nMade-up words under Why now.\n\n## What we will do\nMade-up words under What we will do.\n\n## Fees\nMade-up words under Fees.')
  const stored = await (await fetch(String(src.file_url))).arrayBuffer()
  expect(Buffer.from(stored).equals(buffer)).toBe(true)

  // the stage question's Reads list names the template now in use
  await page.keyboard.press('Escape')
  await page.goto('/lead-pipeline/' + leadId({ prospect_name: 'Pat Example', email: 'pat.example@example.com' }) + '?tab=proposal')
  await page.getByRole('button', { name: 'Run again' }).click()
  await expect(page.getByRole('dialog', { name: /Pat Example/ }).getByTestId('reads')).toContainText('Proposal template.docx')
})

test('When it runs: by hand, a move there only moves (and is logged); Run still asks; a stage that runs nothing has no choice', async ({ page }) => {
  await stubSeed({
    ai_settings: [
      ...F().ai_settings,
      { key: 'catalyst_client_stages', value: { order: ['research', 'consultation', 'assessment', 'proposal', 'onboarding', 'review', 'cs-hold01'], items: { 'cs-hold01': { name: 'On hold', type: '' } } } },
    ],
  })
  await signIn(page, '/lead-pipeline')
  await page.getByRole('button', { name: 'Set up the On hold stage' }).click()
  await expect(page.getByRole('dialog', { name: 'On hold' }).getByLabel('When it runs')).toHaveCount(0)
  await page.keyboard.press('Escape')

  await page.getByRole('button', { name: 'Set up the Assessment stage' }).click()
  const dlg = page.getByRole('dialog', { name: 'Assessment' })
  await expect(dlg.getByLabel('When it runs')).toHaveValue('ask')
  await expect(dlg.getByLabel('When it runs').locator('option')).toHaveText([
    'Ask to run it when a client moves into this stage (the usual)', 'Only when someone presses Run (moving a client here only moves it)',
  ])
  await dlg.getByLabel('When it runs').selectOption('hand')
  await dlg.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(dlg).toBeHidden()
  expect((await setting<{ items: Record<string, Record<string, unknown>> }>('catalyst_client_stages'))!.items.assessment.trigger).toBe('hand')

  // a drop there only moves: no question, nothing runs, the move logged
  await card(page, 'consultation', 'robin-sample').dragTo(col(page, 'assessment'), { sourcePosition: { x: 14, y: 14 } })
  await expect(toasts(page)).toContainText('Moved to Assessment. It runs when someone presses Run.')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(card(page, 'assessment', 'robin-sample')).toBeVisible()
  expect((await stubRows<Record<string, unknown>>('e1_leads')).find((r) => r.email === 'robin.sample@example.com')!.stage).toBe('assessment')
  expect(await posts(CUSTOM)).toHaveLength(0)
  expect((await setting<{ items: Record<string, unknown>[] }>('catalyst_moves'))!.items[0]).toMatchObject({
    email: 'robin.sample@example.com', from: 'consultation', to: 'assessment', by: TEAM.name,
  })

  // Run on its card still asks, and runs it
  await card(page, 'assessment', 'robin-sample').getByRole('button', { name: /^Run / }).click()
  const q = page.getByRole('dialog', { name: /Robin Sample/ })
  await expect(q.getByRole('button', { name: 'Run it' })).toBeVisible()
  await q.getByLabel('Transcript or notes from the last meeting').fill('We met on Tuesday.')
  await q.getByRole('button', { name: 'Run it' }).click()
  await expect(q).toBeHidden()
  expect(await posts(CUSTOM)).toHaveLength(1)

  // the lead page's Stage picker into a stage that runs by hand only moves too
  await page.goto('/lead-pipeline/' + leadId({ prospect_name: 'Casey Review', email: 'casey.review@example.com' }))
  await page.getByLabel('Move this lead to another stage').selectOption('assessment')
  await expect(toasts(page)).toContainText('Moved to Assessment. It runs when someone presses Run.')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  expect((await stubRows<Record<string, unknown>>('e1_leads')).find((r) => r.email === 'casey.review@example.com')!.stage).toBe('assessment')
})

test('the run question: What do you want to add?, the stage’s inputs then its meeting type’s; Required holds Run back; what was added goes first in the notes', async ({ page }) => {
  const EX = { name: 'example-email.txt', url: 'https://example.com/example-email.txt', path: 'catalyst/inputs/1-example-email.txt' }
  await seed(
    { review: { inputs: 'Their last email', inputx: [{ id: 'r1', name: 'Their last email', req: true, file: EX }], before: 'Read the plan' } },
    { review: { inputx: [{ id: 't1', name: 'Quarter numbers', req: false }, { id: 't2', name: 'their last email', req: false }] } },
  )
  await signIn(page, '/lead-pipeline')
  await card(page, 'review', 'casey-review').getByRole('button', { name: /^Run / }).click()
  const dlg = page.getByRole('dialog', { name: /Casey Review/ })
  const ask = dlg.getByTestId('inputs-ask')
  await expect(ask.getByText('What do you want to add?')).toBeVisible()
  await expect(ask).toContainText('Tick what you have and add it here. It goes with the run, before the notes.')
  await expect(ask.locator('li')).toHaveCount(2)
  await expect(ask.locator('li').nth(0)).toContainText('Their last email')
  await expect(ask.locator('li').nth(0)).toContainText('Required')
  await expect(ask.locator('li').nth(0).getByRole('link', { name: 'See the example' })).toHaveAttribute('href', EX.url)
  await expect(ask.locator('li').nth(1)).toContainText('Quarter numbers')
  await expect(ask.locator('li').nth(1)).not.toContainText('Required')
  // the stage's inputs line is asked for here, so "Have these ready" is not said again
  await expect(dlg.getByTestId('stage-needs')).toHaveText('Before this stage Read the plan')

  const run = dlg.getByRole('button', { name: 'Run it' })
  await expect(run).toBeDisabled()
  await expect(run).toHaveAttribute('title', 'Tick or add: Their last email')
  await expect(ask.getByTestId('inputs-ask-msg')).toHaveText('Needed before it runs: Their last email.')

  // ticked with nothing pasted, it says the team has it; typing ticks it
  await ask.getByRole('checkbox', { name: 'Quarter numbers' }).check()
  await ask.getByRole('button', { name: 'Add it: Their last email' }).click()
  const pasted = ask.getByRole('textbox', { name: 'Paste their last email here' })
  await expect(pasted).toBeFocused()
  await pasted.fill('Hi team, the numbers are up this quarter.')
  await expect(ask.getByRole('checkbox', { name: 'Their last email' })).toBeChecked()
  await expect(run).toBeEnabled()
  await expect(ask.getByTestId('inputs-ask-msg')).toHaveText('')

  // a file read here: too little text says so; a text file's words go in the box
  await ask.getByRole('button', { name: 'Add it: Quarter numbers' }).click()
  await ask.getByLabel('Add a file for Quarter numbers').setInputFiles(file('tiny.txt', 'Q3'))
  await expect(ask.locator('li').nth(1)).toContainText('No text could be read from it.')
  await ask.getByLabel('Add a file for Quarter numbers').setInputFiles(file('quarter.txt', 'Q3 revenue was up. Q4 target is higher.'))
  await expect(ask.locator('li').nth(1)).toContainText('Added the text of quarter.txt.')
  await expect(ask.getByRole('textbox', { name: 'Paste quarter numbers here' })).toHaveValue('Q3 revenue was up. Q4 target is higher.')

  await dlg.getByLabel('Transcript or notes from the last meeting').fill('We reviewed the quarter.')
  await run.click()
  await expect(dlg).toBeHidden()
  await expect(toasts(page)).toContainText('Started. Client review brief shows up on the card when it is done.')
  const sent = await posts(PREP)
  expect(sent).toHaveLength(1)
  expect(sent[0].body.transcript).toBe(
    'INPUTS FOR THIS RUN\n[Their last email]\nHi team, the numbers are up this quarter.\n\n[Quarter numbers]\nQ3 revenue was up. Q4 target is higher.\n\nWe reviewed the quarter.',
  )
})

test('the prospect brief: what was added goes as teamInputs; nothing added, none sent', async ({ page }) => {
  await seed({ research: { inputx: [{ id: 'r1', name: 'Referral note', req: false }] } })
  await signIn(page, '/lead-pipeline')
  await card(page, 'research', 'jordan-merge').getByRole('button', { name: 'Run prospect brief' }).click()
  const dlg = page.getByRole('dialog', { name: /Run the pre-meeting prospect brief/ })
  const ask = dlg.getByTestId('inputs-ask')
  await expect(ask).toContainText('Tick what you have and add it here. The prospect brief reads it with the lead’s details.')
  await ask.getByRole('button', { name: 'Add it: Referral note' }).click()
  await ask.getByRole('textbox', { name: 'Paste referral note here' }).fill('Met at the Reno meetup.')
  await dlg.getByRole('button', { name: 'Run it' }).click()
  await expect(dlg).toBeHidden()
  const sent = await posts(FULL)
  expect(sent).toHaveLength(1)
  expect(sent[0].body).toMatchObject({ only: true, stage: 'research', teamInputs: HEAD + '\n[Referral note]\nMet at the Reno meetup.' })

  // Sam's brief again, from its page: nothing added, so no teamInputs
  await page.goto('/lead-pipeline/' + leadId({ prospect_name: 'Sam Synth', email: 'sam.synth@example.com' }) + '?tab=research')
  await page.getByRole('button', { name: 'Run again' }).click()
  await page.getByRole('dialog', { name: /Sam Synth/ }).getByRole('button', { name: /Run it/ }).click()
  await expect.poll(async () => (await posts(FULL)).length).toBe(2)
  expect((await posts(FULL))[1].body).not.toHaveProperty('teamInputs')
})

test('New run asks for the stage’s inputs, and takes source material for the prospect brief too (as teamInputs)', async ({ page }) => {
  await seed({ research: { inputx: [{ id: 'r1', name: 'Referral note' }] }, consultation: { inputx: [{ id: 'c1', name: 'Signed NDA', req: true }] } })
  await signIn(page, '/lead-pipeline')
  await page.getByRole('button', { name: 'New run' }).click()
  const dlg = page.getByRole('dialog', { name: 'New Catalyst run' })
  const ask = dlg.getByTestId('inputs-ask')
  await expect(ask.locator('li')).toHaveText(['Referral noteAdd it'])
  await expect(dlg.getByRole('region', { name: 'Source material' })).toContainText('an email, a transcript or notes: the run reads it')
  await dlg.getByLabel('First name').fill('Nia')
  await dlg.getByLabel('Last name').fill('New')
  await dlg.getByLabel('Email').fill('nia.new@example.com')
  await ask.getByRole('button', { name: 'Add it: Referral note' }).click()
  await ask.getByRole('textbox', { name: 'Paste referral note here' }).fill('Met at the meetup.')
  await dlg.getByLabel('Call transcript or notes').fill('Notes from the intro call.')
  await dlg.getByRole('button', { name: 'Start run ▶' }).click()
  await expect(dlg.getByTestId('new-run-msg')).toHaveText('Started ✓: the document lands on the lead when it is done.')
  const full = await posts(FULL)
  expect(full).toHaveLength(1)
  expect(full[0].body).toMatchObject({ email: 'nia.new@example.com', only: true, stage: 'research', teamInputs: HEAD + '\n[Referral note]\nMet at the meetup.\n\nNotes from the intro call.' })
  await dlg.getByRole('button', { name: 'Close' }).click()

  // a later stage: its Required input holds the run back; ticked, it is the material
  await page.getByRole('button', { name: 'New run' }).click()
  await dlg.getByRole('radio', { name: /Discovery consultation/ }).check()
  await expect(ask.locator('li')).toHaveCount(1)
  await expect(ask.locator('li')).toContainText('Signed NDA')
  await expect(ask.locator('li')).toContainText('Required')
  const start = dlg.getByRole('button', { name: 'Start run ▶' })
  await expect(start).toBeDisabled()
  await expect(ask.getByTestId('inputs-ask-msg')).toHaveText('Needed before it runs: Signed NDA.')
  await ask.getByRole('checkbox', { name: 'Signed NDA' }).check()
  await expect(start).toBeEnabled()
  await dlg.getByLabel('Email').fill('robin.sample@example.com')
  await start.click()
  await expect(dlg.getByTestId('new-run-msg')).toHaveText('Started ✓: the document lands on the lead when it is done.')
  const custom = await posts(CUSTOM)
  expect(custom).toHaveLength(1)
  expect(custom[0].body).toMatchObject({ entry: 'interview_script', stage: 'consultation', only: true, transcript: 'INPUTS FOR THIS RUN\n[Signed NDA] The team has it ready.' })

  // back to the prospect brief: what was ticked for the other stage goes
  await dlg.getByRole('button', { name: 'Close' }).click()
  await page.getByRole('button', { name: 'New run' }).click()
  await dlg.getByRole('radio', { name: /Discovery consultation/ }).check()
  await ask.getByRole('checkbox', { name: 'Signed NDA' }).check()
  await dlg.getByRole('radio', { name: /Prospect research/ }).check()
  await dlg.getByRole('radio', { name: /Discovery consultation/ }).check()
  await expect(ask.getByRole('checkbox', { name: 'Signed NDA' })).not.toBeChecked()
})
