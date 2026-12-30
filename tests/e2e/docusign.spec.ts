import { type Page, expect, test } from '@playwright/test'
import { fixtures } from '../stub/fixtures.mjs'
import { leadId } from '../../src/lib/catalyst/lead-id'
import { STUB, serveLogo, signIn, stubCalls, stubReset, stubRows, stubSeed } from './helpers'

// Send for signature (the current dashboard's v177) on the stand-in's made-up Pat Example: the team's DocuSign login
// made from the Send window, a file read from the lead files' storage and handed to DocuSign, DocuSign's own window and
// the watch until it goes out, the client proposal as its own web page, the signed copy filed with the lead once (and to
// HubSpot), what the window says when DocuSign can't be used yet, and a phone. DocuSign's pages are stand-ins too.

test.use({ timezoneId: 'UTC', viewport: { width: 1440, height: 900 } })

const PAT = leadId({ prospect_name: 'Pat Example', email: 'pat.example@example.com' })
const EM = 'pat.example@example.com'
const LETTER = '20000000-0000-4000-8000-0000000d5001'
const ADV = '20000000-0000-4000-8000-0000000d5002'
const PATH = EM + '/1796000000000-Engagement_letter.pdf'
const PDF = Buffer.from('%PDF-1.4\n% a made-up engagement letter for the tests\n%%EOF\n')
const F = () => fixtures() as unknown as Record<string, Record<string, unknown>[]>
const toasts = (page: Page) => page.getByTestId('toasts')
const dialog = (page: Page) => page.getByTestId('ds-dialog')
const item = (page: Page, name: string) => page.getByTestId('ws-item').filter({ hasText: name })
const panel = (page: Page) => page.getByTestId('ws-preview')
const sendDlg = (page: Page) => page.getByRole('dialog', { name: 'Send for signature' })

type Ds = { starts: string[]; sends: Record<string, unknown>[]; envelopes: Record<string, unknown>[] }
const ds = async (): Promise<Ds> => (await fetch(STUB + '/__ds')).json()
const setDs = (body: Record<string, unknown>) => fetch(STUB + '/__ds', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })

async function seedFiles() {
  await fetch(STUB + '/__storage', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ put: { path: PATH, b64: PDF.toString('base64'), type: 'application/pdf' } }) })
  await stubSeed({
    lead_files: [
      ...F().lead_files,
      {
        id: LETTER, lead_email: EM, file_name: 'Engagement letter.pdf', file_url: STUB + '/storage/v1/object/public/lead-files/' + PATH, file_path: PATH, stage: 'manual',
        source: 'upload', note: '', uploaded_by: 'QA Teammate', created_at: '2026-11-21T09:00:00Z',
      },
      {
        id: ADV, lead_email: EM, file_name: 'Form-ADV.pdf', file_url: 'https://example.com/files/Form-ADV.pdf', file_path: 'pat/Form-ADV.pdf', stage: 'lead_research',
        source: 'upload', note: '', uploaded_by: 'QA Teammate', created_at: '2026-10-02T09:00:00Z',
      },
    ],
  })
}

async function openFile(page: Page, name: string) {
  await signIn(page, `/lead-pipeline/${PAT}?tab=files`)
  await expect(item(page, name)).toBeVisible()
  await item(page, name).getByTestId('ws-open').click()
  await expect(panel(page)).toBeVisible()
}

/** DocuSign's own window, as a stand-in the page writes its address to. */
async function fakeWindow(page: Page, blocked = false) {
  await page.evaluate((b) => {
    const w = window as unknown as Record<string, unknown>
    w.__apDsPop = () => (b ? null : (w.__dsWin = { closed: false, location: { href: 'about:blank' }, close() { (this as { closed: boolean }).closed = true } }))
  }, blocked)
}
const winHref = (page: Page) => page.evaluate(() => (window as unknown as { __dsWin?: { location: { href: string } } }).__dsWin?.location.href ?? '')

test.beforeEach(async ({ page }) => {
  await stubReset()
  await serveLogo(page)
  await page.route('https://fonts.googleapis.com/**', (r) => r.fulfill({ status: 200, contentType: 'text/css', body: '/* stub */' }))
  // DocuSign's pages (its sign-in window too, so the whole browser context): a stand-in
  await page.context().route(/https:\/\/(account-d|appdemo)\.docusign\.com\/.*/, (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<p>DocuSign (stand-in)</p>' }))
})

test('a file: the team’s DocuSign connects from the window, then the file goes to DocuSign, its window opens and the watch sees it sent', async ({ page }) => {
  await seedFiles()
  await openFile(page, 'Engagement letter.pdf')
  await panel(page).getByTestId('ds-send').click()
  await expect(dialog(page)).toContainText('Sending Engagement letter.pdf · Pat Example')
  await expect(page.getByTestId('ds-connect')).toContainText('Sign in to DocuSign once for the whole team.')

  // Connect with DocuSign: its sign-in in a window, then the return page's message
  const pop = page.waitForEvent('popup')
  await page.getByTestId('docusign-own-go').click()
  await (await pop).waitForURL(/account-d\.docusign\.com\/oauth\/auth/)
  expect((await ds()).starts[0]).toMatch(/^https:\/\/aiparagon\.vercel\.app\/oauth-done\.html\?mode=popup&back=/)
  await setDs({ connected: true })
  await page.evaluate(() => window.postMessage({ type: 'ap-oauth', provider: 'docusign', ok: true }, '*'))
  await expect(toasts(page)).toContainText('DocuSign connected as QA Team DocuSign.')
  await expect(page.getByTestId('ds-form')).toBeVisible()
  await expect(sendDlg(page)).toContainText('DocuSign · test mode')
  await expect(page.getByTestId('ds-form')).toContainText('From QA Team DocuSign (QA Teammate)')

  // who signs: the lead first, a second signer, the checks
  await expect(page.getByLabel('Signer 1 name')).toHaveValue('Pat Example')
  await expect(page.getByLabel('Signer 1 email')).toHaveValue(EM)
  // v178: Sign here now is the usual way; this test sends by email, as v177 did
  await page.getByText('Email them a link').click()
  await expect(page.getByLabel('Email subject')).toHaveValue('Please sign: Engagement letter.pdf')
  await page.getByRole('button', { name: '+ Add a signer' }).click()
  await page.getByLabel('Signer 2 name').fill('Alex Rivera')
  await fakeWindow(page)
  await page.getByTestId('ds-go').click()
  await expect(page.getByTestId('ds-err')).toHaveText('Each signer needs a name and an email address.')
  expect((await ds()).sends).toHaveLength(0)
  await page.getByLabel('Signer 2 email').fill('alex.rivera@example.org')
  await page.getByText('Sign in this order').click()
  await page.getByLabel('Message (optional)').fill('Thanks, Pat.')
  await page.getByTestId('ds-go').click()

  await expect(page.getByTestId('ds-dialog')).toHaveCount(0)
  await expect(toasts(page)).toContainText('In the DocuSign window: place the signature fields, then press Send.')
  await expect.poll(() => winHref(page)).toBe('https://appdemo.docusign.com/send/prepare/env-1')
  const sent = (await ds()).sends[0]
  expect(sent).toMatchObject({
    name: 'Engagement letter.pdf', size: PDF.length, order: true, subject: 'Please sign: Engagement letter.pdf', message: 'Thanks, Pat.',
    lead_email: EM, lead_name: 'Pat Example', source: 'file', file_id: LETTER,
  })
  expect(sent.head).toBe(PDF.toString('utf8'))
  expect(sent.signers).toEqual([{ name: 'Pat Example', email: EM }, { name: 'Alex Rivera', email: 'alex.rivera@example.org' }])

  // DocuSign says it went out: the watch closes its window and the preview shows where it stands
  await setDs({ set: { envelope_id: 'env-1', status: 'sent', sent_ms: Date.now() } })
  // v181: with DocuSign's window open the watch asks n8n every 15 seconds (it was every 4)
  await expect(toasts(page)).toContainText('Sent for signature: Engagement letter.pdf. The signed copy is filed with the lead once everyone has signed.', { timeout: 20_000 })
  await expect(panel(page).getByTestId('ds-status')).toHaveText('DocuSign:Out for signature')
  expect(await page.evaluate(() => (window as unknown as { __dsWin: { closed: boolean } }).__dsWin.closed)).toBe(true)
})

test('the signed copy is filed with the lead once, and goes to HubSpot', async ({ page }) => {
  await seedFiles()
  await setDs({
    connected: true,
    envelopes: [
      {
        envelope_id: 'env-9', status: 'completed', doc_name: 'Engagement letter.pdf', lead_email: EM, lead_name: 'Pat Example', source: 'file', file_id: LETTER,
        signers: [{ name: 'Pat Example', email: EM, status: 'completed' }], sent_ms: Date.parse('2026-11-22T18:00:00Z'), completed_ms: Date.parse('2026-11-23T18:00:00Z'), filed_ms: 0, claimed: false,
      },
    ],
  })
  // a browser that has used DocuSign before checks a few seconds after the page opens
  await page.addInitScript(() => localStorage.setItem('ap.next.ds.on', '1'))
  await signIn(page, `/lead-pipeline/${PAT}?tab=files`)
  await expect(toasts(page)).toContainText('Signed: Engagement letter. The signed copy is in Pat Example’s files, next to the original.', { timeout: 15_000 })
  await expect(item(page, 'Engagement letter - signed.pdf')).toBeVisible()

  const rows = (await stubRows<Record<string, unknown>>('lead_files')).filter((r) => r.source === 'docusign')
  expect(rows).toHaveLength(1)
  expect(rows[0]).toMatchObject({ lead_email: EM, file_name: 'Engagement letter - signed.pdf', stage: 'manual', note: 'Signed with DocuSign on Nov 23, 2026', uploaded_by: 'QA Teammate' })
  expect(String(rows[0].file_path)).toMatch(new RegExp('^' + EM.replace(/\./g, '\\.') + '/\\d+-Engagement_letter_-_signed\\.pdf$'))
  const kept = await (await fetch(STUB + '/__storage')).json()
  expect(kept[String(rows[0].file_path)]).toMatchObject({ type: 'application/pdf' })
  await expect.poll(async () => (await stubCalls()).filter((c) => c.path === '/webhook/hubspot-file-sync' && c.body.fileName === 'Engagement letter - signed.pdf').length).toBe(1)
  expect(Number((await ds()).envelopes[0].filed_ms)).toBeGreaterThan(0)

  // opened again: nothing to file, nothing filed twice
  await page.reload()
  await expect(item(page, 'Engagement letter - signed.pdf')).toBeVisible()
  await page.waitForTimeout(5000)
  expect((await stubRows<Record<string, unknown>>('lead_files')).filter((r) => r.source === 'docusign')).toHaveLength(1)
})

const PROPOSAL = {
  id: '50000000-0000-4000-8000-0000000d5003',
  run_id: EM,
  agent: 'client_proposal',
  output_type: 'client_proposal',
  title: 'Proposal and Scope of Work · Example Ridge Advisors',
  created_at: '2026-11-06T15:00:00Z',
  content_md: '# Proposal for Example Ridge',
  data: {
    doc: {
      title: 'Proposal for Example Ridge', subtitle: 'Intake, automated first', kicker: 'Proposal and Scope of Work', client: 'Example Ridge Advisors',
      prepared_for: 'Pat Example', prepared_by: 'AI Paragon', date: 'November 6, 2026',
      sections: [{ title: 'Where you are', body: 'Paperwork takes **most** of the week.', sources: ['call'] }],
    },
    brand: { colors: { primary: '0b6e4f' }, fonts: { heading: 'Montserrat', body: 'Georgia' }, found: [] },
    sources: [{ key: 'call', label: 'the call on Nov 4' }],
    prospectName: 'Pat Example',
    status: 'success',
  },
}

test('the client proposal goes to DocuSign as its own web page, and its status shows under the toolbar', async ({ page }) => {
  await stubSeed({ agent_outputs: [...F().agent_outputs, PROPOSAL] })
  await setDs({ connected: true })
  await signIn(page, `/lead-pipeline/${PAT}?tab=proposal`)
  await page.getByTestId('proposal-card').getByRole('button', { name: 'Read here ▾' }).click()
  const bar = page.getByTestId('proposal-bar')
  await expect(bar.getByTestId('ds-send')).toBeVisible()
  // not while editing
  await bar.getByRole('button', { name: '✎ Edit' }).click()
  await expect(bar.getByTestId('ds-send')).toHaveCount(0)
  await bar.getByRole('button', { name: 'Cancel' }).click()

  await bar.getByTestId('ds-send').click()
  await expect(dialog(page)).toContainText('Sending Proposal and Scope of Work - Example Ridge Advisors · Pat Example')
  await expect(page.getByLabel('Signer 1 email')).toHaveValue(EM)
  // by email, as v177 (signing here is tests/e2e/docusign-here.spec.ts)
  await page.getByText('Email them a link').click()
  await fakeWindow(page)
  await page.getByTestId('ds-go').click()
  await expect.poll(() => winHref(page)).toBe('https://appdemo.docusign.com/send/prepare/env-1')
  const sent = (await ds()).sends[0]
  expect(sent).toMatchObject({ name: 'Proposal and Scope of Work - Example Ridge Advisors.html', source: 'proposal', file_id: '', lead_email: EM })
  const html = String(sent.head)
  expect(html).toMatch(/^<!doctype html>/i)
  expect(html).toContain('Proposal for Example Ridge')
  expect(html).toContain('Paperwork takes')
  expect(html).toContain('.prop-page')
  expect(html).not.toContain('contenteditable')
  expect(html.length).toBeLessThan(900_000)

  await setDs({ set: { envelope_id: 'env-1', status: 'delivered' } })
  // v181: the watch asks n8n every 15 seconds while DocuSign's window is open (it was every 4)
  await expect(page.getByTestId('ds-status')).toHaveText('DocuSign:Opened by a signer', { timeout: 20_000 })
})

test('when DocuSign can’t be used yet the window says why, and nothing is sent', async ({ page }) => {
  await seedFiles()
  await setDs({ off: true })
  await openFile(page, 'Engagement letter.pdf')
  await panel(page).getByTestId('ds-send').click()
  await expect(page.getByTestId('ds-blocked')).toHaveText('The DocuSign Connect workflow is not switched on in n8n yet.')
  await sendDlg(page).getByRole('button', { name: 'Close' }).last().click()

  await setDs({ off: false, setUp: false })
  await panel(page).getByTestId('ds-send').click()
  await expect(page.getByTestId('ds-blocked')).toHaveText('DocuSign isn’t set up for the dashboard yet: the DocuSign app’s keys aren’t in n8n.')
  await sendDlg(page).getByRole('button', { name: 'Close' }).last().click()

  // connected, but the browser blocks DocuSign's window
  await setDs({ setUp: true, connected: true })
  await panel(page).getByTestId('ds-send').click()
  await expect(page.getByTestId('ds-form')).toBeVisible()
  await fakeWindow(page, true)
  await page.getByTestId('ds-go').click()
  await expect(page.getByTestId('ds-err')).toHaveText('Your browser blocked the DocuSign window. Allow pop-ups for this site, then try again.')
  await sendDlg(page).getByRole('button', { name: 'Cancel' }).click()

  // a file that isn't in the lead files' storage: the window opened for it closes again
  await page.keyboard.press('Escape')
  await item(page, 'Form-ADV.pdf').getByTestId('ws-open').click()
  await panel(page).getByTestId('ds-send').click()
  await expect(page.getByTestId('ds-form')).toBeVisible()
  await fakeWindow(page)
  await page.getByTestId('ds-go').click()
  await expect(page.getByTestId('ds-err')).toHaveText('This file is not kept in the lead files’ storage, so it can’t be sent from here.')
  expect(await page.evaluate(() => (window as unknown as { __dsWin: { closed: boolean } }).__dsWin.closed)).toBe(true)
  expect((await ds()).sends).toHaveLength(0)
})

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 } })
  test('the Send window fits the screen, its buttons included', async ({ page }) => {
    await seedFiles()
    await setDs({ connected: true })
    await openFile(page, 'Engagement letter.pdf')
    await panel(page).getByTestId('ds-send').click()
    await expect(page.getByTestId('ds-form')).toBeVisible()
    await page.getByRole('button', { name: '+ Add a signer' }).click()
    const d = sendDlg(page)
    expect(await d.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0)
    const go = await page.getByTestId('ds-go').boundingBox()
    expect(go && go.x >= 0 && go.x + go.width <= 390 && go.height >= 32).toBeTruthy()
    for (const l of ['Signer 2 name', 'Signer 2 email', 'Remove signer 2']) {
      const b = await page.getByLabel(l).boundingBox()
      expect(b && b.x >= 0 && b.x + b.width <= 390, l).toBeTruthy()
    }
  })
})
