import { type Page, expect, test } from '@playwright/test'
import { fixtures } from '../stub/fixtures.mjs'
import { leadId } from '../../src/lib/catalyst/lead-id'
import { STUB, serveLogo, signIn, stubReset, stubRows, stubSeed } from './helpers'

// Sign here now (the current dashboard's v178) and the signed copy in its original's folder (v179), on the stand-in's
// made-up Pat Example: How they sign in the Send window (here by default, kept per browser), one DocuSign window from
// placing the fields to each signer's signing page (the return page's messages), DocuSign still calling it a draft for a
// moment, the last signature filing the copy, finish later and Sign now, a window closed early, by email as before, the
// signed copy shown in its original's folder (the proposal's in Proposal) with Open the signed copy and Open the original,
// and a phone. DocuSign's pages and Dashboard · DocuSign are stand-ins.

test.use({ timezoneId: 'UTC', viewport: { width: 1440, height: 900 } })

const PAT = leadId({ prospect_name: 'Pat Example', email: 'pat.example@example.com' })
const EM = 'pat.example@example.com'
const LETTER = '20000000-0000-4000-8000-0000000d6001'
const ADV = '20000000-0000-4000-8000-0000000d6002'
const PATH = EM + '/1796000000000-Engagement_letter.pdf'
const PDF = Buffer.from('%PDF-1.4\n% a made-up engagement letter for the tests\n%%EOF\n')
const F = () => fixtures() as unknown as Record<string, Record<string, unknown>[]>
const toasts = (page: Page) => page.getByTestId('toasts')
const item = (page: Page, name: string) => page.getByTestId('ws-item').filter({ hasText: name })
const panel = (page: Page) => page.getByTestId('ws-preview')

type Ds = { sends: Record<string, unknown>[]; envelopes: Record<string, unknown>[]; signs: string[]; calls: { action: string; sent?: boolean; after?: string; at: number }[] }
const ds = async (): Promise<Ds> => (await fetch(STUB + '/__ds')).json()
const setDs = (body: Record<string, unknown>) => fetch(STUB + '/__ds', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
const done = (page: Page, d: Record<string, unknown>) => page.evaluate((m) => window.postMessage({ type: 'ap-oauth', provider: 'docusign', ok: true, ...m }, '*'), d)

async function seedFiles(extra: Record<string, unknown>[] = []) {
  await fetch(STUB + '/__storage', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ put: { path: PATH, b64: PDF.toString('base64'), type: 'application/pdf' } }) })
  await stubSeed({
    lead_files: [
      ...F().lead_files,
      {
        id: LETTER, lead_email: EM, file_name: 'Engagement letter.pdf', file_url: STUB + '/storage/v1/object/public/lead-files/' + PATH, file_path: PATH, stage: 'manual',
        source: 'upload', note: '', uploaded_by: 'QA Teammate', created_at: '2026-11-21T09:00:00Z',
      },
      {
        id: ADV, lead_email: EM, file_name: 'Form-ADV.pdf', file_url: STUB + '/storage/v1/object/public/lead-files/' + PATH, file_path: 'pat/Form-ADV.pdf', stage: 'lead_research',
        source: 'upload', note: '', uploaded_by: 'QA Teammate', created_at: '2026-10-02T09:00:00Z',
      },
      ...extra,
    ],
  })
}

/** DocuSign's own windows, as stand-ins the page writes its address to; the newest is __dsWin. */
async function fakeWindows(page: Page) {
  await page.evaluate(() => {
    const w = window as unknown as Record<string, unknown>
    w.__dsWins = []
    w.__apDsPop = () => {
      const x = { closed: false, location: { href: 'about:blank' }, close() { (this as { closed: boolean }).closed = true } }
      ;(w.__dsWins as unknown[]).push(x)
      w.__dsWin = x
      return x
    }
  })
}
const winHref = (page: Page) => page.evaluate(() => (window as unknown as { __dsWin?: { location: { href: string } } }).__dsWin?.location.href ?? '')
const winClosed = (page: Page) => page.evaluate(() => !!(window as unknown as { __dsWin?: { closed: boolean } }).__dsWin?.closed)
const wins = (page: Page) => page.evaluate(() => ((window as unknown as { __dsWins?: unknown[] }).__dsWins ?? []).length)

async function openFile(page: Page, name: string) {
  await expect(item(page, name)).toBeVisible()
  await item(page, name).getByTestId('ws-open').click()
  await expect(panel(page)).toBeVisible()
}
async function sendHere(page: Page, signers: { name: string; email: string }[]) {
  await panel(page).getByTestId('ds-send').click()
  await expect(page.getByTestId('ds-form')).toBeVisible()
  for (let i = 1; i < signers.length; i++) await page.getByRole('button', { name: '+ Add a signer' }).click()
  for (let i = 0; i < signers.length; i++) {
    await page.getByLabel('Signer ' + (i + 1) + ' name').fill(signers[i].name)
    await page.getByLabel('Signer ' + (i + 1) + ' email').fill(signers[i].email)
  }
  await fakeWindows(page)
  await page.getByTestId('ds-go').click()
  await expect(page.getByTestId('ds-dialog')).toHaveCount(0)
}

test.beforeEach(async ({ page }) => {
  await stubReset()
  await serveLogo(page)
  await page.route('https://fonts.googleapis.com/**', (r) => r.fulfill({ status: 200, contentType: 'text/css', body: '/* stub */' }))
  await page.context().route(/https:\/\/(account-d|appdemo|demo)\.docusign\.(com|net)\/.*/, (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<p>DocuSign (stand-in)</p>' }))
  await page.addInitScript(() => {
    ;(window as unknown as { __apDsFast: boolean }).__apDsFast = true
  })
})

test('signing here: the Send window asks how they sign, then one DocuSign window goes to each signer in turn and the copy is filed', async ({ page }) => {
  await seedFiles()
  await setDs({ connected: true, notSent: 1 })
  await signIn(page, `/lead-pipeline/${PAT}?tab=files`)
  await openFile(page, 'Engagement letter.pdf')
  await panel(page).getByTestId('ds-send').click()
  await expect(page.getByTestId('ds-form')).toBeVisible()

  // How they sign: here by default, with no email fields; email shows them again and is kept on this browser
  await expect(page.getByRole('radio', { name: /Sign here now/ })).toBeChecked()
  await expect(page.getByTestId('ds-mail')).toHaveCount(0)
  await expect(page.getByTestId('ds-note')).toContainText('No email goes out.')
  await page.getByText('Email them a link').click()
  await expect(page.getByLabel('Email subject')).toBeVisible()
  expect(await page.evaluate(() => localStorage.getItem('ap.next.ds.how'))).toBe('email')
  await page.getByRole('button', { name: 'Cancel' }).click()
  await panel(page).getByTestId('ds-send').click()
  await expect(page.getByRole('radio', { name: /Email them a link/ })).toBeChecked()
  await page.getByText('Sign here now').click()
  await page.getByRole('button', { name: 'Cancel' }).click()

  await sendHere(page, [{ name: 'Pat Example', email: EM }, { name: 'Alex Rivera', email: 'alex.rivera@example.org' }])
  const sent = (await ds()).sends[0]
  expect(sent).toMatchObject({ here: true, order: true, message: '', source: 'file', file_id: LETTER })
  await expect(toasts(page)).toContainText('The signing page opens right after.')
  await expect.poll(() => winHref(page)).toBe('https://appdemo.docusign.com/send/prepare/env-1')

  // Send pressed: the return page says so; DocuSign still calls it a draft once, then the first signer's page, same window
  await setDs({ set: { envelope_id: 'env-1', status: 'sent', sent_ms: Date.now() } })
  await done(page, { sent: true, keep: true })
  await expect.poll(() => winHref(page)).toBe('https://demo.docusign.net/Signing/env-1/PatExample')
  await expect(toasts(page)).toContainText('Signing page open for Pat Example. Then 1 more signer.')
  await expect(panel(page).getByTestId('ds-status')).toContainText('Out for signature')
  expect(await winClosed(page)).toBe(false)
  expect(await wins(page)).toBe(1)

  // Pat signed (keep=1): the same window goes on to Alex
  await setDs({ set: { envelope_id: 'env-1', signers: [{ name: 'Pat Example', email: EM, status: 'completed', here: true }, { name: 'Alex Rivera', email: 'alex.rivera@example.org', status: 'sent', here: true }] } })
  await done(page, { signed: true, keep: true, event: 'signing_complete' })
  await expect.poll(() => winHref(page)).toBe('https://demo.docusign.net/Signing/env-1/AlexRivera')
  await expect(toasts(page)).toContainText('Signing page open for Alex Rivera.')
  // v181: n8n is told Pat signed (sign with after complete), so it needn't ask DocuSign who is next
  expect((await ds()).calls.filter((c) => c.action === 'sign' && c.after === 'complete')).toHaveLength(1)
  expect((await ds()).signs).toEqual(['Pat Example', 'Alex Rivera'])

  // the last one signed: the window closes, DocuSign calls it completed, the copy is filed and the toast says where
  await setDs({ set: { envelope_id: 'env-1', status: 'completed', completed_ms: Date.parse('2026-11-23T18:00:00Z') } })
  await done(page, { signed: true, event: 'signing_complete' })
  await expect(toasts(page)).toContainText('Signed: Engagement letter.pdf. Filing the signed copy…')
  await expect(toasts(page)).toContainText('Signed: Engagement letter. The signed copy is in Pat Example’s files, next to the original.', { timeout: 15_000 })
  await expect.poll(() => winClosed(page)).toBe(true)
  await expect(item(page, 'Engagement letter - signed.pdf')).toBeVisible()
  expect((await stubRows<Record<string, unknown>>('lead_files')).filter((r) => r.source === 'docusign')).toHaveLength(1)
})

test('finish later, then Sign now; a signing window closed early; and sending by email asks for no signing page', async ({ page }) => {
  await seedFiles()
  await setDs({ connected: true })
  await signIn(page, `/lead-pipeline/${PAT}?tab=files`)
  await openFile(page, 'Engagement letter.pdf')
  await sendHere(page, [{ name: 'Pat Example', email: EM }])
  await setDs({ set: { envelope_id: 'env-1', status: 'sent', sent_ms: Date.now() } })
  // DocuSign says sent before the return page loads: the signing page opens anyway (the watch asks n8n every 15 seconds;
  // 1.5 in the tests' fast mode)
  await expect.poll(() => winHref(page), { timeout: 10_000 }).toBe('https://demo.docusign.net/Signing/env-1/PatExample')

  // Finish later
  await done(page, { signed: true, event: 'cancel' })
  await expect(toasts(page)).toContainText('Not signed yet: Engagement letter.pdf. When they’re ready, use Sign now on it.')
  await expect(panel(page).getByTestId('ds-sign-now')).toBeVisible()

  // Sign now: a new window, at the signing page
  await panel(page).getByTestId('ds-sign-now').click()
  await expect.poll(() => wins(page)).toBe(2)
  await expect.poll(() => winHref(page)).toBe('https://demo.docusign.net/Signing/env-1/PatExample')

  // closed with no word from DocuSign: asked once, and Sign now is still offered
  await page.evaluate(() => {
    ;(window as unknown as { __dsWin: { closed: boolean } }).__dsWin.closed = true
  })
  await expect(toasts(page)).toContainText('Not signed yet: Engagement letter.pdf.')
  await expect(panel(page).getByTestId('ds-sign-now')).toBeVisible()

  // declined
  await panel(page).getByTestId('ds-sign-now').click()
  await expect.poll(() => wins(page)).toBe(3)
  await expect.poll(() => winHref(page)).toBe('https://demo.docusign.net/Signing/env-1/PatExample')
  await done(page, { signed: true, event: 'decline' })
  await expect(toasts(page)).toContainText('Declined: Engagement letter.pdf. It won’t be signed.')

  // by email: no here, the message kept, and no signing page asked for
  const before = (await ds()).signs.length
  await panel(page).getByTestId('ds-send').click()
  await page.getByText('Email them a link').click()
  await page.getByLabel('Message (optional)').fill('Thanks, Pat.')
  await fakeWindows(page)
  await page.getByTestId('ds-go').click()
  await expect(page.getByTestId('ds-dialog')).toHaveCount(0)
  const sent = (await ds()).sends.at(-1)!
  expect(sent.here).toBeUndefined()
  expect(sent.message).toBe('Thanks, Pat.')
  await setDs({ set: { envelope_id: 'env-2', status: 'sent', sent_ms: Date.now() } })
  await done(page, { sent: true })
  await expect(toasts(page)).toContainText('Sent for signature: Engagement letter.pdf.')
  await page.waitForTimeout(500)
  expect((await ds()).signs.length).toBe(before)
})

test('DocuSign’s rules for going live (v181): with its window open n8n is asked every 15 seconds, and is told what the window showed', async ({ page }) => {
  test.setTimeout(120_000)
  await page.addInitScript(() => {
    ;(window as unknown as { __apDsFast: boolean }).__apDsFast = false
  })
  await seedFiles()
  await setDs({ connected: true })
  await signIn(page, `/lead-pipeline/${PAT}?tab=files`)
  await openFile(page, 'Engagement letter.pdf')
  await sendHere(page, [{ name: 'Pat Example', email: EM }])
  const syncs = async () => (await ds()).calls.filter((c) => c.action === 'sync').length
  // DocuSign's window open for 12 seconds with no word from it: n8n not asked at all (it was every 4 seconds), then once
  await page.waitForTimeout(12_000)
  expect(await syncs()).toBe(0)
  await expect.poll(syncs, { timeout: 8_000 }).toBe(1)

  // Send pressed: n8n is told so (sync with sent), then asked for the signing page after send, and it opens
  await done(page, { sent: true, keep: true })
  await expect.poll(() => winHref(page)).toBe('https://demo.docusign.net/Signing/env-1/PatExample')
  const c1 = (await ds()).calls
  expect(c1.some((c) => c.action === 'sync' && c.sent === true)).toBe(true)
  expect(c1.findIndex((c) => c.action === 'sync' && c.sent === true)).toBeLessThan(c1.findIndex((c) => c.action === 'sign' && c.after === 'send'))

  // the last one signed: no more signing pages asked for; the copy waits for DocuSign's notice
  await done(page, { signed: true, event: 'signing_complete' })
  await expect(toasts(page)).toContainText('Signed: Engagement letter.pdf. Filing the signed copy…')
  expect((await ds()).calls.filter((c) => c.action === 'sign' && c.after === 'complete')).toHaveLength(0)
  await page.waitForTimeout(6_000)
  const waiting = (await ds()).calls.filter((c) => c.action === 'sync' && !c.sent)
  expect(waiting.length).toBeLessThanOrEqual(3)
  await setDs({ set: { envelope_id: 'env-1', status: 'completed', completed_ms: Date.parse('2026-11-23T18:00:00Z') } })
  await expect(toasts(page)).toContainText('The signed copy is in Pat Example’s files', { timeout: 20_000 })
})

test('a signed copy shows in its original’s folder, and the two open each other; the proposal’s in Proposal', async ({ page }) => {
  const COPY = '20000000-0000-4000-8000-0000000d6003'
  const PCOPY = '20000000-0000-4000-8000-0000000d6004'
  await seedFiles([
    {
      id: COPY, lead_email: EM, file_name: 'Form-ADV - signed.pdf', file_url: STUB + '/storage/v1/object/public/lead-files/' + PATH, file_path: EM + '/1-Form-ADV_-_signed.pdf', stage: 'manual',
      source: 'docusign', note: 'Signed with DocuSign on Nov 23, 2026', uploaded_by: 'QA Teammate', created_at: '2026-11-23T18:05:00Z',
    },
    {
      id: PCOPY, lead_email: EM, file_name: 'Proposal and Scope of Work - Example Ridge Advisors - signed.pdf', file_url: STUB + '/storage/v1/object/public/lead-files/' + PATH,
      file_path: EM + '/2-Proposal_-_signed.pdf', stage: 'manual', source: 'docusign', note: 'Signed with DocuSign on Nov 24, 2026', uploaded_by: 'QA Teammate', created_at: '2026-11-24T18:05:00Z',
    },
  ])
  await setDs({
    connected: true,
    envelopes: [
      {
        envelope_id: 'env-8', status: 'completed', doc_name: 'Proposal and Scope of Work - Example Ridge Advisors.html', lead_email: EM, lead_name: 'Pat Example', source: 'proposal', file_id: '',
        signers: [{ name: 'Pat Example', email: EM, status: 'completed', here: true }], sent_ms: Date.parse('2026-11-24T17:00:00Z'), completed_ms: Date.parse('2026-11-24T18:00:00Z'), filed_ms: Date.parse('2026-11-24T18:05:00Z'),
      },
      {
        envelope_id: 'env-7', status: 'completed', doc_name: 'Form-ADV.pdf', lead_email: EM, lead_name: 'Pat Example', source: 'file', file_id: ADV,
        signers: [{ name: 'Pat Example', email: EM, status: 'completed', here: true }], sent_ms: Date.parse('2026-11-23T17:00:00Z'), completed_ms: Date.parse('2026-11-23T18:00:00Z'), filed_ms: Date.parse('2026-11-23T18:05:00Z'),
      },
    ],
  })
  await page.addInitScript(() => localStorage.setItem('ap.next.ds.on', '1'))
  await signIn(page, `/lead-pipeline/${PAT}?tab=files`)

  // the original is in Prospect research (its stage); the copy, filed with nobody moving it, shows there too
  await openFile(page, 'Form-ADV.pdf')
  await expect(panel(page).getByTestId('ws-folder-chip')).toHaveText('Prospect research')
  await expect(panel(page).getByTestId('ds-open-signed')).toBeVisible({ timeout: 10_000 })
  await panel(page).getByTestId('ds-open-signed').click()
  await expect(panel(page)).toContainText('Form-ADV - signed.pdf')
  await expect(panel(page).getByTestId('ws-folder-chip')).toHaveText('Prospect research')
  await expect(panel(page).getByTestId('ds-from')).toContainText('Signed with DocuSign from Form-ADV.pdf on Nov 23, 2026.')
  await panel(page).getByTestId('ds-open-orig').click()
  await expect(panel(page).getByTestId('ws-folder-chip')).toHaveText('Prospect research')
  await expect(panel(page).getByTestId('ds-open-signed')).toBeVisible()
  await page.keyboard.press('Escape')

  // the client proposal's signed copy is in the Proposal folder
  await openFile(page, 'Proposal and Scope of Work - Example Ridge Advisors - signed.pdf')
  await expect(panel(page).getByTestId('ws-folder-chip')).toHaveText('Proposal')
  await expect(panel(page).getByTestId('ds-from')).toContainText('Signed with DocuSign from the client proposal on Nov 24, 2026.')
})

test('by name alone, before the list is read: a signed copy still shows in its original’s folder', async ({ page }) => {
  const COPY = '20000000-0000-4000-8000-0000000d6005'
  await seedFiles([
    {
      id: COPY, lead_email: EM, file_name: 'Form-ADV - signed.pdf', file_url: STUB + '/storage/v1/object/public/lead-files/' + PATH, file_path: EM + '/1-Form-ADV_-_signed.pdf', stage: 'manual',
      source: 'docusign', note: 'Signed with DocuSign', uploaded_by: 'QA Teammate', created_at: '2026-11-23T18:05:00Z',
    },
  ])
  await setDs({ listOff: true })
  await signIn(page, `/lead-pipeline/${PAT}?tab=files`)
  await openFile(page, 'Form-ADV - signed.pdf')
  await expect(panel(page).getByTestId('ws-folder-chip')).toHaveText('Prospect research')
  await expect(panel(page).getByTestId('ds-from')).toContainText('Signed with DocuSign from Form-ADV.pdf.')
})

test('a signed copy of a signed copy goes to the first original’s folder, with the envelopes and by name (v180)', async ({ page }) => {
  const C1 = '20000000-0000-4000-8000-0000000d6006'
  const C2 = '20000000-0000-4000-8000-0000000d6007'
  const copy = (id: string, name: string, at: string) => ({
    id, lead_email: EM, file_name: name, file_url: STUB + '/storage/v1/object/public/lead-files/' + PATH, file_path: EM + '/' + id + '.pdf', stage: 'manual',
    source: 'docusign', note: 'Signed with DocuSign', uploaded_by: 'QA Teammate', created_at: at,
  })
  const env = (id: string, doc: string, file: string, day: string) => ({
    envelope_id: id, status: 'completed', doc_name: doc, lead_email: EM, lead_name: 'Pat Example', source: 'file', file_id: file,
    signers: [{ name: 'Pat Example', email: EM, status: 'completed', here: true }], sent_ms: Date.parse(day + 'T17:00:00Z'), completed_ms: Date.parse(day + 'T18:00:00Z'), filed_ms: Date.parse(day + 'T18:05:00Z'),
  })
  await seedFiles([copy(C1, 'Form-ADV - signed.pdf', '2026-11-23T18:05:00Z'), copy(C2, 'Form-ADV - signed - signed.pdf', '2026-11-25T18:05:00Z')])
  await setDs({ connected: true, envelopes: [env('env-9', 'Form-ADV - signed.pdf', C1, '2026-11-25'), env('env-7', 'Form-ADV.pdf', ADV, '2026-11-23')] })
  await page.addInitScript(() => localStorage.setItem('ap.next.ds.on', '1'))
  await signIn(page, `/lead-pipeline/${PAT}?tab=files`)

  // the second copy (signed from the first, which nobody moved) is in the first original's folder, not To organize
  await openFile(page, 'Form-ADV - signed - signed.pdf')
  await expect(panel(page).getByTestId('ws-folder-chip')).toHaveText('Prospect research', { timeout: 10_000 })
  await expect(panel(page).getByTestId('ds-from')).toContainText('Signed with DocuSign from Form-ADV - signed.pdf on Nov 25, 2026.')
  await panel(page).getByTestId('ds-open-orig').click()
  await expect(panel(page).getByTestId('ds-from')).toContainText('Signed with DocuSign from Form-ADV.pdf on Nov 23, 2026.')
  await expect(panel(page).getByTestId('ws-folder-chip')).toHaveText('Prospect research')
  await page.keyboard.press('Escape')

  // with no list read, each copy is matched by name to the one before it
  await setDs({ listOff: true, envelopes: [] })
  await page.evaluate(() => localStorage.removeItem('ap.next.ds.on'))
  await page.reload()
  await openFile(page, 'Form-ADV - signed - signed.pdf')
  await expect(panel(page).getByTestId('ws-folder-chip')).toHaveText('Prospect research')
  await expect(panel(page).getByTestId('ds-from')).toContainText('Signed with DocuSign from Form-ADV - signed.pdf.')
})

test('a phone: How they sign fits', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await seedFiles()
  await setDs({ connected: true })
  await signIn(page, `/lead-pipeline/${PAT}?tab=files`)
  await openFile(page, 'Engagement letter.pdf')
  await panel(page).getByTestId('ds-send').click()
  await expect(page.getByTestId('ds-how')).toBeVisible()
  const w = await page.evaluate(() => ({ doc: document.documentElement.scrollWidth, fit: [...document.querySelectorAll('[data-testid="ds-how"] label')].every((l) => l.scrollWidth <= l.clientWidth + 1) }))
  expect(w.doc).toBeLessThanOrEqual(391)
  expect(w.fit).toBe(true)
})
