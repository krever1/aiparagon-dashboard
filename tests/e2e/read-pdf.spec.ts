import { type Page, expect, test } from '@playwright/test'
import { fixtures } from '../stub/fixtures.mjs'
import { leadId } from '../../src/lib/catalyst/lead-id'
import { STUB, serveLogo, signIn, stubCalls, stubReset, stubSeed } from './helpers'

// Read here falls back to the PDF (the current dashboard's v166): live, a growth plan's row has no saved text, an empty
// Google Doc (data.documentId) and the presenter script in a Drive PDF (data.pdfUrl), and the lead's growth_plan_url is
// the Doc. The Doc Reader answers an empty Doc as an error ("That file has no readable text."), not as empty text, so
// the PDF was never tried. On the stand-in's made-up Pat Example, with the Doc Reader answering as it does live.

test.use({ timezoneId: 'UTC', viewport: { width: 1440, height: 900 } })

const PAT = leadId({ prospect_name: 'Pat Example', email: 'pat.example@example.com' })
const DOC = 'docPatGrowthEmpty0000000001'
const PDF = 'pdfPatGrowth00000000000001'
const F = () => fixtures() as unknown as Record<string, Record<string, unknown>[]>

async function docs(d: Record<string, unknown>) {
  await fetch(STUB + '/__docs', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(d) })
}
const asked = async () => (await stubCalls()).filter((c) => c.method === 'POST' && c.path === '/webhook/doc-reader').map((c) => c.body.id)

/** As live: the lead's growth plan link is the Google Doc, and the Doc Reader answers the empty Doc as an error. */
async function asLive(pdf: Record<string, unknown> = { kind: 'pdf', text: 'PROPOSAL PRESENTATION\nA made-up presenter script.\nWHAT WE WILL DO:\nStart with intake.' }) {
  await stubSeed({
    e1_leads: F().e1_leads.map((l) => (l.email === 'pat.example@example.com' ? { ...l, growth_plan_url: `https://docs.google.com/document/d/${DOC}/edit` } : l)),
  })
  await docs({ [DOC]: { ok: false, kind: 'markdown', text: '', message: 'That file has no readable text.' }, [PDF]: pdf })
}

const readHere = async (page: Page) => {
  await signIn(page, `/lead-pipeline/${PAT}?tab=proposal`)
  await page.getByRole('button', { name: 'Read here ▾' }).click()
}

test.beforeEach(async ({ page }) => {
  await stubReset()
  await serveLogo(page)
})

test('Read here: an empty Google Doc reads its PDF, and says so', async ({ page }) => {
  await asLive()
  await readHere(page)
  const reader = page.getByTestId('doc-reader')
  await expect(reader).toContainText('Read from the PDF.')
  await expect(reader.locator('details > summary b')).toHaveText(['PROPOSAL PRESENTATION', 'WHAT WE WILL DO'])
  await expect(reader).toContainText('Start with intake.')
  await expect(page.getByText('That file has no readable text.')).toHaveCount(0)
  // the Doc first, then the PDF (its id from data.pdfUrl, not the lead's link, which is the Doc)
  expect(await asked()).toEqual([DOC, PDF])
})

test('Read here: when the PDF cannot be read either, it says so and points to Open PDF', async ({ page }) => {
  await asLive({ ok: false, code: 'read_failed', message: 'Could not read that file.' })
  await readHere(page)
  await expect(page.getByRole('alert').filter({ hasText: 'Could not read' })).toHaveText('Could not read that file. Use Open PDF or Open Google Doc instead.')
  await expect(page.getByTestId('doc-reader')).toHaveCount(0)
  expect(await asked()).toEqual([DOC, PDF])
})

test('the client workspace’s preview reads the Google Doc, else its PDF; a JSON document says it is kept as data', async ({ page }) => {
  await asLive()
  await signIn(page, `/lead-pipeline/${PAT}?tab=files`)
  const panel = page.getByTestId('ws-preview')
  const pane = panel.getByTestId('ws-pane')
  await page.getByTestId('ws-item').filter({ hasText: 'Proposal presentation' }).getByTestId('ws-open').click()
  await expect(panel).toBeVisible()
  await expect(pane.getByTestId('ws-drive-doc')).toContainText('A made-up presenter script.')
  await expect(pane).toContainText('Read from the PDF.')
  await page.keyboard.press('Escape')
  // the assessment's Google Doc holds JSON: kept as structured data
  await page.getByTestId('ws-item').filter({ hasText: 'Assessment report' }).getByTestId('ws-open').click()
  await expect(pane).toContainText('This document is kept as structured data. Open it from its format above.')
  await page.keyboard.press('Escape')
  // a document Google will not give
  await page.getByTestId('ws-item').filter({ hasText: 'Follow-up guide' }).getByTestId('ws-open').click()
  await expect(pane).toContainText('The document could not be read just now. Open it from its format above.')
  expect(await asked()).toEqual([DOC, PDF, 'docPatAssessment00000000001', 'docPatFollowUp0000000000001'])
})
