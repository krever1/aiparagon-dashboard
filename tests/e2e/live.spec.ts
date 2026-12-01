import { type Page, expect, test } from '@playwright/test'
import { liveTime } from '../../src/lib/live'
import { serveLogo, signIn, stubFathom, stubReset, stubSeed, untilHydrated } from './helpers'

// The top bar's "Live · updated 4:07 PM PST" (the current dashboard's v155 and v160; v163 here): when the page on
// screen last read its data, in the person's own zone with its short name. It is not a clock: it moves on when the page
// reads again. The browser runs in Tokyo, so its own zone is never the one picked.

test.use({ timezoneId: 'Asia/Tokyo' })

const USER = '00000000-0000-4000-8000-0000000000a1'
const LA = 'America/Los_Angeles'
const HINT = 'Change it with Time zone in the user card.'

async function seed(zone: string | null) {
  await stubSeed({
    ap_profiles: [{ id: USER, email: 'qa.teammate@aiparagonconsulting.com', display_name: 'QA Teammate', time_zone: zone }],
    ap_prefs: [],
    runs: [],
    call_outputs: [],
  })
}

const live = (page: Page) => page.getByTestId('live')
/** when the line says the page read its data */
const readAt = async (page: Page) => Date.parse((await page.getByTestId('live-time').getAttribute('datetime'))!)

const errors: string[] = []
test.beforeEach(async ({ page }) => {
  errors.length = 0
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  page.on('pageerror', (e) => errors.push(e.message))
  await stubReset()
  await serveLogo(page)
  await stubFathom({ connected: false })
})

test('a saved zone: "Live · updated 4:07 PM PST" at 1440, "Live · 4:07 PM PST" below, the server draws it in that zone, hidden on a phone', async ({ page }) => {
  await seed(LA)
  await page.setViewportSize({ width: 1440, height: 900 })
  const t0 = Date.now()
  await signIn(page, '/today')
  const at = await readAt(page)
  // the time of the page's read, not of the browser's clock
  expect(at).toBeGreaterThanOrEqual(t0 - 1000)
  expect(at).toBeLessThanOrEqual(Date.now())
  const words = liveTime(at, LA)
  expect(words).toMatch(/^\d{1,2}:\d{2} (AM|PM) P[SD]T$/)
  await expect(live(page)).toHaveText('Live · updated ' + words, { useInnerText: true })
  await expect(live(page)).toHaveAttribute('title', `The data on this page was last read at ${words}. Times are in Pacific Time (${LA}). ${HINT}`)
  // to the left of Feedback, in the top bar
  const bar = page.locator('header[data-topbar]')
  await expect(bar.getByTestId('live')).toBeVisible()
  expect((await live(page).boundingBox())!.x).toBeLessThan((await page.getByTestId('feedback-btn').boundingBox())!.x)

  await page.setViewportSize({ width: 1280, height: 800 })
  await expect(live(page)).toHaveText('Live · ' + words, { useInnerText: true })
  await page.setViewportSize({ width: 1024, height: 800 })
  await expect(live(page)).toHaveText('Live · ' + words, { useInnerText: true })
  await page.setViewportSize({ width: 390, height: 844 })
  await expect(live(page)).toBeHidden()

  // the page as the server sends it already says the Pacific time (nothing changes once it is in the browser)
  const html = await (await page.request.get('/today')).text()
  expect(html).toMatch(/data-testid="live-time"[^>]*>\d{1,2}:\d{2} (AM|PM) P[SD]T</)
  expect(errors.filter((e) => /hydrat|did not match|didn’t match/i.test(e))).toEqual([])
})

test('Automatic: the server draws UTC, the browser this computer’s zone, and the hover says so', async ({ page }) => {
  await seed(null)
  await page.setViewportSize({ width: 1440, height: 900 })
  await signIn(page, '/approvals')
  const at = await readAt(page)
  const words = liveTime(at, 'Asia/Tokyo')
  expect(words).toMatch(/ GMT\+9$/)
  await expect(live(page)).toHaveText('Live · updated ' + words, { useInnerText: true })
  await expect(live(page)).toHaveAttribute(
    'title',
    `The data on this page was last read at ${words}. Times are in Japan Standard Time (Asia/Tokyo), this computer’s zone. ${HINT}`,
  )
  const html = await (await page.request.get('/approvals')).text()
  expect(html).toMatch(/data-testid="live-time"[^>]*>\d{1,2}:\d{2} (AM|PM) UTC</)
  expect(errors.filter((e) => /hydrat|did not match|didn’t match/i.test(e))).toEqual([])
})

test('it moves on when the page reads again (Today every 10 minutes), and a new zone applies at once', async ({ page }) => {
  await seed(LA)
  await page.clock.install({ time: new Date() })
  await signIn(page, '/today')
  const first = await readAt(page)
  // the page sets its timer once it is in the browser
  await expect(page.locator('html[data-today-refresh="on"]')).toHaveCount(1)
  // the server's clock has to move on too
  await page.waitForTimeout(1200)
  await page.clock.fastForward(10 * 60_000 + 1_000)
  await expect.poll(() => readAt(page)).toBeGreaterThan(first)
  await expect(live(page)).toHaveText('Live · ' + liveTime(await readAt(page), LA), { useInnerText: true })

  // Time zone: Eastern applies at once to the line and its hover
  await page.getByTestId('user-card').getByRole('button', { name: 'Time zone' }).click()
  const d = page.getByRole('dialog', { name: 'Time zone' })
  await d.getByLabel('Time zone', { exact: true }).selectOption('America/New_York')
  await d.getByRole('button', { name: 'Save' }).click()
  await expect(live(page)).toHaveText(/ E[SD]T$/, { useInnerText: true })
  await expect(live(page)).toHaveAttribute('title', new RegExp(`Times are in Eastern Time \\(America/New_York\\)\\. ${HINT}$`))
})

test('each page has its own time: a page kept alive shows its read again; a page not moved yet counts from when it arrived', async ({ page }) => {
  await seed(LA)
  // the browser's clock three hours behind the server's, so a time the browser makes up shows
  const fake = Date.now() - 3 * 36e5
  await page.clock.install({ time: new Date(fake) })
  await signIn(page, '/calls')
  const calls = await readAt(page)
  expect(Math.abs(calls - Date.now())).toBeLessThan(60_000)
  // Atlas is still in the current dashboard: its page says nothing, so the line counts from when it arrived
  const side = page.getByRole('navigation', { name: 'Main' })
  await untilHydrated(side.locator('button[data-product="atlas"]'))
  await side.locator('button[data-product="atlas"]').click()
  await side.getByRole('link', { name: 'Knowledge base' }).click()
  await expect(page).toHaveURL(/\/knowledge-base$/)
  await expect.poll(async () => Math.abs((await readAt(page)) - fake)).toBeLessThan(5 * 60_000)
  await expect(live(page)).toHaveText('Live · ' + liveTime(await readAt(page), LA), { useInnerText: true })
  // back on Calls, its own read (kept, or read again), never the arrival
  await side.locator('button[data-product="catalyst"]').click()
  await side.getByRole('link', { name: 'Calls', exact: true }).click()
  await expect(page).toHaveURL(/\/calls$/)
  await expect.poll(async () => (await readAt(page)) >= calls).toBe(true)
})
