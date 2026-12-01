import { type Page, expect, test } from '@playwright/test'
import { serveLogo, signIn, stubFathom, stubReset, stubRows, stubSeed } from './helpers'

// Each person's own time zone (v160): the Time zone window in the user card, saved in their own ap_profiles row, and
// every date and time drawn in it, on the server too. The browser runs in Tokyo, so its own zone is never one we pick.

test.use({ timezoneId: 'Asia/Tokyo' })

const USER = '00000000-0000-4000-8000-0000000000a1'
const OTHER = '00000000-0000-4000-8000-0000000000c3'
const YDAY = new Date(Date.now() - 864e5).toISOString().slice(0, 10)
// the page's clock: 08:30 UTC yesterday, half past midnight in Los Angeles, the evening in Tokyo
const T = Date.parse(YDAY + 'T08:30:00Z')
// an Intel Tracker run that finished at 21:00 UTC two days before: 1:00 PM in Los Angeles, 4:00 PM in New York, 6:00 AM in Tokyo
const RUN_AT = new Date(T - 864e5 + 12.5 * 36e5).toISOString()
// a new HubSpot contact an hour before the page's clock: yesterday in Los Angeles, today in Tokyo
const SEEN_AT = new Date(T - 36e5).toISOString()

function profiles(zone: string | null) {
  return [
    { id: USER, email: 'qa.teammate@aiparagonconsulting.com', display_name: 'QA Teammate', time_zone: zone },
    { id: OTHER, email: 'erica.example@aiparagonconsulting.com', display_name: 'Erica Example', time_zone: 'Europe/Berlin' },
  ]
}

async function seed(zone: string | null | 'none') {
  await stubSeed({
    ap_profiles: zone === 'none' ? [] : profiles(zone),
    runs: [{ run_id: 'run-tz', agent: 'intel_tracker', status: 'success', started_at: RUN_AT, finished_at: RUN_AT }],
    hubspot_contacts: [{ email: 'tia.zone@example.org', first_name: 'Tia', last_name: 'Zone', company: 'Zone Example Co', first_seen: SEEN_AT, synced_at: SEEN_AT }],
    ap_prefs: [],
  })
}

const run = (page: Page) => page.getByTestId('runs').getByTestId('run').filter({ hasText: 'Intel Tracker' })
const contactDay = (page: Page) =>
  page.getByTestId('feed').getByRole('group').filter({ has: page.getByTestId('update').filter({ hasText: 'New HubSpot contact: Tia Zone' }) }).getByTestId('feed-day')

async function openWindow(page: Page) {
  await page.getByTestId('user-card').getByRole('button', { name: 'Time zone' }).click()
  const d = page.getByRole('dialog', { name: 'Time zone' })
  await expect(d).toBeVisible()
  return d
}

test.beforeEach(async ({ page }) => {
  await stubReset()
  await serveLogo(page)
  await stubFathom({ connected: false })
  await page.clock.install({ time: new Date(T) })
})

test('a saved zone: the server draws every time in it, the browser keeps it, and the day boundary is that zone’s', async ({ page }) => {
  await seed('America/Los_Angeles')
  await signIn(page, '/today')
  await expect(run(page)).toContainText('1:00 PM')
  await expect(contactDay(page)).toHaveText('Yesterday')
  // half past midnight in Los Angeles
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Good morning, QA.')
  // the page as the server sends it already has the Pacific times (nothing changes once it is in the browser)
  const html = await (await page.request.get('/today')).text()
  expect(html).toContain('1:00 PM')
  expect(html).not.toContain('9:00 PM')
  // the user card says which zone
  await expect(page.getByTestId('user-card').getByRole('button', { name: 'Time zone' })).toHaveAttribute('title', /^Time zone: Pacific Time \(P[SD]T\)$/)
})

test('Automatic: the server draws UTC, the browser its own zone, as before', async ({ page }) => {
  await seed(null)
  await signIn(page, '/today')
  await expect(run(page)).toContainText('6:00 AM')
  await expect(contactDay(page)).toHaveText('Today')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Good afternoon, QA.')
  const html = await (await page.request.get('/today')).text()
  expect(html).toContain('9:00 PM')
})

test('the Time zone window: pick a zone, it applies at once and is saved in your own row only; Automatic puts it back', async ({ page }) => {
  await seed(null)
  await signIn(page, '/today')
  await expect(run(page)).toContainText('6:00 AM')
  const d = await openWindow(page)
  await expect(d.getByTestId('tz-now')).toHaveText('Now: Automatic, this computer’s Japan Standard Time (GMT+9)')
  const pick = d.getByLabel('Time zone', { exact: true })
  await expect(pick).toHaveValue('__auto')
  // Automatic first, then the US zones, then every zone the browser knows
  await expect(pick.locator('option').first()).toHaveText('Automatic (this computer: Japan Standard Time (GMT+9))')
  await expect(pick.locator('optgroup[label="United States"] option')).toHaveText([
    /^Pacific Time/, /^Mountain Time/, /^Arizona Time/, /^Central Time/, /^Eastern Time/, /^Alaska Time/, /^Hawaii Time/,
  ])
  expect(await pick.locator('optgroup[label="All time zones"] option').count()).toBeGreaterThan(300)
  // the search keeps the zones that match
  await d.getByLabel('Search time zones').fill('berlin')
  await expect(pick.locator('optgroup[label="All time zones"] option')).toHaveText([/^Europe \/ Berlin/])
  await expect(pick.locator('optgroup[label="United States"]')).toHaveCount(0)
  await d.getByLabel('Search time zones').fill('')

  await pick.selectOption('America/New_York')
  await d.getByRole('button', { name: 'Save' }).click()
  await expect(d).toBeHidden()
  await expect(page.getByTestId('toasts')).toContainText(/Times now show in Eastern Time \(E[SD]T\)\./)
  await expect(run(page)).toContainText('4:00 PM')
  const rows = await stubRows<{ id: string; time_zone: string | null }>('ap_profiles')
  expect(rows.find((r) => r.id === USER)?.time_zone).toBe('America/New_York')
  // the other teammate's own zone is untouched
  expect(rows.find((r) => r.id === OTHER)?.time_zone).toBe('Europe/Berlin')

  // after a reload the server draws Eastern too
  await page.reload()
  await expect(run(page)).toContainText('4:00 PM')
  expect(await (await page.request.get('/today')).text()).toContain('4:00 PM')

  const d2 = await openWindow(page)
  await expect(d2.getByTestId('tz-now')).toHaveText(/^Now: Eastern Time \(E[SD]T\)$/)
  await d2.getByLabel('Time zone', { exact: true }).selectOption('__auto')
  await d2.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByTestId('toasts')).toContainText('Times now follow this computer: Japan Standard Time (GMT+9).')
  await expect(run(page)).toContainText('6:00 AM')
  expect((await stubRows<{ id: string; time_zone: string | null }>('ap_profiles')).find((r) => r.id === USER)?.time_zone).toBeNull()
})

test('a zone the browser does not know is Automatic, and the window says so', async ({ page }) => {
  await seed('Mars/Olympus_Mons')
  await signIn(page, '/today')
  await expect(run(page)).toContainText('6:00 AM')
  const d = await openWindow(page)
  await expect(d.getByTestId('tz-unknown')).toContainText('Your saved zone, Mars/Olympus_Mons, is not one this browser knows, so times follow this computer.')
  await expect(d.getByLabel('Time zone', { exact: true })).toHaveValue('__auto')
})

test('no profile row to read: the dates follow this computer quietly, and saving says why it could not', async ({ page }) => {
  await seed('none')
  await signIn(page, '/today')
  await expect(run(page)).toContainText('6:00 AM')
  const d = await openWindow(page)
  await d.getByLabel('Time zone', { exact: true }).selectOption('America/Chicago')
  await d.getByRole('button', { name: 'Save' }).click()
  await expect(d.getByTestId('tz-msg')).toHaveText('Could not save your time zone: your profile was not found. Sign out and in again.')
  await expect(d).toBeVisible()
  await expect(run(page)).toContainText('6:00 AM')
})
