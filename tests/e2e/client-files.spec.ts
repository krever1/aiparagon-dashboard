import { type Page, expect, test } from '@playwright/test'
import { fixtures } from '../stub/fixtures.mjs'
import { leadId } from '../../src/lib/catalyst/lead-id'
import { serveLogo, signIn, stubFathom, stubReset, stubSeed, untilHydrated } from './helpers'

// Client files (the current dashboard's v166, Catalyst): every file on a client record, newest first, with its client,
// a type badge, Transcript and From HubSpot, who added it and when, Preview (the client's workspace with the file in its
// preview panel) and Download; a search, a client and a kind; Add a client document. On the stand-in's made-up Pat
// Example and two more made-up files.

test.use({ timezoneId: 'UTC', viewport: { width: 1440, height: 900 } })

const PAT = 'pat.example@example.com'
const PAT_ID = leadId({ prospect_name: 'Pat Example', email: PAT })
const NOTES = '20000000-0000-4000-8000-0000000c1002'
const HS = '20000000-0000-4000-8000-0000000c1003'
const F = () => fixtures() as unknown as Record<string, Record<string, unknown>[]>

const files = () => [
  ...F().lead_files,
  {
    id: NOTES, lead_email: PAT, file_name: 'QA call notes.txt', file_url: 'https://example.com/files/qa-notes.txt', file_path: 'pat/qa-notes.txt', stage: 'manual',
    source: 'upload', note: 'From the second call', uploaded_by: 'erica@aiparagonconsulting.com', created_at: '2026-11-30T09:00:00Z', category: 'transcript',
    file_text: 'Made-up call notes text for the preview.', indexed_at: '2026-11-30T09:01:00Z',
  },
  {
    id: HS, lead_email: 'robin.sample@example.com', file_name: 'Signed-engagement.pdf', file_url: 'https://example.com/files/engagement.pdf', file_path: 'hubspot/77-Signed-engagement.pdf',
    stage: 'manual', source: 'hubspot', note: '', uploaded_by: 'HubSpot sync', created_at: '2026-11-20T09:00:00Z',
  },
]

const card = (page: Page) => page.getByTestId('cf-card')
const rowsOf = (page: Page) => card(page).getByTestId('cf-row')

test.beforeEach(async ({ page }) => {
  await stubReset()
  await serveLogo(page)
  await stubFathom({ connected: false })
})

test('every file on a client record, newest first, with its client, kind and who added it; the filters', async ({ page }) => {
  await stubSeed({ lead_files: files() })
  await signIn(page, '/lead-pipeline')
  const nav = page.getByRole('navigation', { name: 'Main' })
  await expect(nav.getByRole('list', { name: 'Catalyst' }).getByRole('link')).toHaveText(['Overview', 'Lead pipeline', 'HubSpot contacts', 'Calls', 'Client files'])
  await nav.getByRole('link', { name: 'Client files' }).click()
  await expect(page).toHaveURL(/\/client-files$/)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Client files')
  await expect(page.getByText('Catalyst · Clients and meetings', { exact: true }).filter({ visible: true })).toBeVisible()
  await expect(page.getByText('Documents attached to their client records, with previews and downloads.')).toBeVisible()
  const crumb = page.getByRole('navigation', { name: 'Breadcrumb' })
  await expect(crumb).toContainText('Catalyst')
  await expect(crumb).toContainText('Client files')
  await expect(page.getByTestId('cf-stats')).toHaveText('3 files · 2 clients · 1 transcript')

  await expect(rowsOf(page).locator('b')).toHaveText(['QA call notes.txt', 'Signed-engagement.pdf', 'Intake notes.docx'])
  await expect(rowsOf(page).getByTestId('cf-badge')).toHaveText(['TXT', 'PDF', 'DOCX'])
  await expect(rowsOf(page).nth(0)).toContainText('Pat Example · Example Ridge Advisors')
  await expect(rowsOf(page).nth(0)).toContainText('Transcript')
  await expect(rowsOf(page).nth(0)).toContainText('Added by erica · Nov 30')
  await expect(rowsOf(page).nth(1)).toContainText('Robin Sample · Sample Peak Partners')
  await expect(rowsOf(page).nth(1)).toContainText('From HubSpot')
  const dl = rowsOf(page).nth(0).getByRole('link', { name: 'Download' })
  await expect(dl).toHaveAttribute('href', 'https://example.com/files/qa-notes.txt')
  await expect(dl).toHaveAttribute('target', '_blank')

  const kind = card(page).getByRole('combobox', { name: 'Kind' })
  await untilHydrated(kind)
  await kind.selectOption('tr')
  await expect(rowsOf(page).locator('b')).toHaveText(['QA call notes.txt'])
  await kind.selectOption('file')
  await expect(rowsOf(page)).toHaveCount(2)
  await kind.selectOption('')
  const client = card(page).getByRole('combobox', { name: 'Client' })
  await expect(client.locator('option')).toHaveText(['All clients', 'Pat Example · Example Ridge Advisors (2)', 'Robin Sample · Sample Peak Partners (1)'])
  await client.selectOption({ label: 'Robin Sample · Sample Peak Partners (1)' })
  await expect(rowsOf(page).locator('b')).toHaveText(['Signed-engagement.pdf'])
  await client.selectOption('')
  const q = card(page).getByRole('searchbox', { name: 'Search client files' })
  await q.fill('intake')
  await expect(rowsOf(page).locator('b')).toHaveText(['Intake notes.docx'])
  await q.fill('no such file')
  await expect(card(page)).toContainText('No file matches.')
  await q.fill('')

  // Add a client document: Today's window, then the client's Files tab with the upload open
  await page.getByRole('button', { name: 'Add a client document' }).click()
  await expect(page.getByRole('dialog', { name: 'Add a client document' })).toBeVisible()
  await page.keyboard.press('Escape')
})

test('Preview opens the client’s workspace with the file in its preview panel', async ({ page }) => {
  await stubSeed({ lead_files: files() })
  await signIn(page, '/client-files')
  const prev = rowsOf(page).filter({ hasText: 'QA call notes.txt' }).getByRole('link', { name: 'Preview' })
  await expect(prev).toHaveAttribute('href', `/lead-pipeline/${PAT_ID}?tab=files&file=f%3A${NOTES}`)
  await untilHydrated(prev)
  await prev.click()
  const panel = page.getByTestId('ws-preview')
  await expect(panel).toBeVisible()
  await expect(panel.getByRole('heading', { name: 'QA call notes.txt' })).toBeVisible()
  await expect(panel.getByTestId('ws-pane')).toContainText('Made-up call notes text for the preview.')
  // closing the panel takes the ask out of the address
  await page.keyboard.press('Escape')
  await expect(panel).toHaveCount(0)
  await expect(page).toHaveURL(`/lead-pipeline/${PAT_ID}?tab=files`)
})

test('with no files it says how to add one', async ({ page }) => {
  await stubSeed({ lead_files: [] })
  await signIn(page, '/client-files')
  await expect(page.getByTestId('cf-empty')).toHaveText(/No client documents yet\s*Use Add a client document to attach a file to a client record\./)
  await expect(page.getByTestId('cf-stats')).toHaveCount(0)
})

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 } })
  test('the list fits the screen, and so do the two Touchpoint pages', async ({ page }) => {
    await stubSeed({ lead_files: files() })
    await signIn(page, '/client-files')
    await expect(rowsOf(page)).toHaveCount(3)
    for (const path of ['/client-files', '/attention', '/agent-runs']) {
      await page.goto(path)
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
      await page.waitForLoadState('networkidle')
      const wide = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
      expect(wide, path + ' scrolls sideways').toBeLessThanOrEqual(0)
    }
  })
})
