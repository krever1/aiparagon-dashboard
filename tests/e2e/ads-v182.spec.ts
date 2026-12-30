import { type Page, expect, test } from '@playwright/test'
import { serveLogo, signIn, stubReset, stubSeed } from './helpers'
import { A, adsRows, ago, ymd } from './ads-fixtures'

// v182 on the Ad Strategist (Erica's notes of Dec 30): Top puts ads still running first and says which run it is from
// and when each ad was last seen and first found; a run started is shown with when and by whom, the page checks back
// every 30 seconds and says what changed when it lands; the Uploads overview says what the uploads have in common, for
// all uploads, the last 30 days or the ads picked. On the made-up rows in tests/e2e/ads-fixtures.ts.

test.use({ timezoneId: 'America/Los_Angeles', viewport: { width: 1440, height: 900 } })

const toast = (page: Page, text: string) => page.getByTestId('toasts').getByText(text, { exact: true })

test.beforeEach(async ({ page }) => {
  await stubReset()
  await serveLogo(page)
  await page.addInitScript(() => window.sessionStorage.setItem('ap.ads.indAuto', '1'))
})

test('Top: a stopped July ad with the best score comes after the running ones; the run line and each ad’s seen line', async ({ page }) => {
  const R = adsRows()
  // an old ad from July, scored best, last seen months ago while its advertiser runs newer ads: stopped
  const july = { ...R.ad_records.find((r) => r.id === A(1))!, id: '93000000-0000-4000-8000-0000000000f1', hook: 'A July ad that stopped', headline: 'A July ad that stopped', performance_score: 0.99, days_running: 300, last_seen: '2026-07-30', created_at: '2026-07-30T16:00:00Z' }
  await stubSeed({ ...R, ad_records: [july, ...R.ad_records] })
  await signIn(page, '/ad-strategist')
  const top = page.getByTestId('top')
  const titles = await top.getByTestId('ad-card').evaluateAll((els) => els.map((e) => e.textContent || ''))
  expect(titles.findIndex((t) => t.includes('A July ad that stopped'))).toBe(titles.length - 1)
  await expect(top.getByTestId('top-run')).toContainText(/^From the run of .+: \d+ new ads?, \d+ seen again\. \d+ ads? still running\.$/)
  const seen = top.getByTestId('ad-card').filter({ hasText: 'A July ad that stopped' }).getByTestId('ad-seen')
  await expect(seen).toHaveText('Stopped · last seen Jul 30 · first found Jul 30')
  const first = top.getByTestId('ad-card').first().getByTestId('ad-seen')
  await expect(first).toHaveText(/^Last seen [A-Z][a-z]{2} \d{1,2} · first found [A-Z][a-z]{2} \d{1,2}$/)
  await expect(top).toContainText('Ads still running come first, then the highest score and the longest running. A stopped ad only fills a spot when there are not enough running ones.')
})

test('Run now: a run someone else started says when and who; the page checks back and says what changed when it lands', async ({ page }) => {
  const R = adsRows()
  const t = Date.now() - 2 * 60_000
  const settings = [...R.ai_settings.filter((r) => r.key !== 'ad_runs'), { key: 'ad_runs', value: { runs: [{ run_id: 'agent2_new', names: [], t, by: 'erica.dresslar@aiparagonconsulting.com', cascade: false }] }, updated_by: 'x', updated_at: ago(0) }]
  await stubSeed({ ...R, ai_settings: settings })
  await page.clock.install()
  await signIn(page, '/ad-strategist')
  const time = new Date(t).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'America/Los_Angeles' })
  await expect(page.getByTestId('ads-status')).toContainText('Run started ' + time + ' by Erica Dresslar. It takes about 5 to 10 minutes, and this page updates when it lands')
  await expect(page.locator('html[data-check-back="on"]')).toHaveCount(1)

  // the run lands: one new ad, and one known ad seen again
  const fresh = { ...R.ad_records.find((r) => r.id === A(2))!, id: '93000000-0000-4000-8000-0000000000f2', hook: 'A brand new ad', headline: 'A brand new ad', run_id: 'agent2_new', created_at: new Date().toISOString(), last_seen: ymd(0) }
  const again = { ...R.ad_records.find((r) => r.id === A(4))!, last_seen: ymd(0) }
  await stubSeed({
    ad_records: [fresh, again, ...R.ad_records.filter((r) => r.id !== A(4))],
    runs: [{ run_id: 'agent2_new', agent: 'ad_strategist', run_date: ymd(0), started_at: new Date(t).toISOString(), finished_at: new Date().toISOString(), status: 'success', stats: '{}' }, ...R.runs],
  })
  await page.clock.fastForward(31_000)
  await expect(toast(page, 'The Ad Strategist finished: 1 new ad, 1 seen again. Top is up to date.')).toBeVisible()
  await expect(page.getByTestId('ads-status')).not.toContainText('Run started')
  await expect(page.locator('html[data-check-back="on"]')).toHaveCount(0)
})

test('Uploads: what they have in common, for all uploads, the last 30 days or the ads picked, kept in this browser', async ({ page }) => {
  await stubSeed(adsRows())
  await signIn(page, '/ad-strategist?tab=uploads')
  const o = page.getByTestId('uploads-overview')
  await expect(o.getByRole('heading', { level: 3 })).toHaveText('What they have in common')
  await expect(o.getByTestId('uploads-how')).toHaveText(
    'Built from the ads your team uploaded that have been read (2 ads), newest first. 1 ad is still being read and will be added once read. It updates on its own: a new upload is added about a minute after it is uploaded, once it has been read.',
  )
  await expect(o).toContainText('What to take from themOpens with the time it saves · Old Mill Advisors')
  await expect(o).toContainText('Offers they makePaperwork reviewPlanning session')
  const scope = o.getByRole('group', { name: 'Which uploads to summarize' })
  await expect(scope.getByRole('button')).toHaveText(['All uploads3', 'Last 30 days2', 'Pick ads'])

  await scope.getByRole('button', { name: /Last 30 days/ }).click()
  await expect(o.getByTestId('uploads-how')).toContainText('Built from the ads uploaded in the last 30 days that have been read (1 ad)')
  await expect(o).not.toContainText('Planning session')

  await scope.getByRole('button', { name: /Pick ads/ }).click()
  await expect(o.getByTestId('uploads-how')).toHaveText('Tick the ads to include below. The summary covers only those.')
  const list = o.getByRole('group', { name: 'Uploaded ads to include' })
  await expect(list.getByRole('checkbox')).toHaveCount(3)
  await list.getByRole('checkbox', { name: /Contoso Planning: Plan your next decade/ }).check()
  await expect(o.getByTestId('uploads-how')).toContainText('Built from the ads you picked below that have been read (1 ad)')
  await expect(o).toContainText('Planning session')
  await expect(o).not.toContainText('Paperwork review')

  await page.reload()
  await expect(page.getByTestId('uploads-overview').getByRole('button', { name: /Pick ads/ })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByTestId('uploads-overview').getByRole('checkbox', { name: /Contoso Planning/ })).toBeChecked()
  await expect(page.getByRole('button', { name: 'Build an ads brief from your uploads' })).toBeVisible()
})
