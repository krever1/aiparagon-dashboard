import { type BrowserContext, type Page, expect, test } from '@playwright/test'
import { STUB, serveLogo, signIn, stubFathom, stubReset } from './helpers'

// Connect with Fathom (the current dashboard's v172): Fathom's own sign-in in a small window (the same tab when windows
// are blocked); the wait (the return page's message, else asking n8n every 4 seconds); then Dashboard · Fathom Proxy reads
// the teammate's own Fathom (the stand-in's fathom-proxy says via 'own' while connected). The team's API key is the
// fallback. The browser never holds a Fathom token. Fathom's sign-in page is answered here through context.route.

test.use({ timezoneId: 'UTC', viewport: { width: 1440, height: 900 } })

type Own = { connected: boolean; starts: string[]; disconnects: number }
const own = async (state?: Record<string, unknown>) =>
  (await fetch(STUB + '/__fathomOwn', state ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(state) } : undefined)).json() as Promise<Own>
const toasts = (page: Page) => page.getByTestId('toasts')
const fathomWorld = (ctx: BrowserContext) =>
  ctx.route('https://fathom.video/**', (route) =>
    route.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><title>Fathom sign-in (stand-in)</title><h1>Fathom sign-in (stand-in)</h1>' }),
  )
const tell = (page: Page, data: Record<string, unknown>) => page.evaluate((d) => window.postMessage({ type: 'ap-oauth', provider: 'fathom', ...d }, window.location.origin), data)

test.beforeEach(async ({ page }) => {
  await stubReset()
  await serveLogo(page)
})

test('the team’s key: Calls says so and offers Connect your own Fathom; the window, the message, then your own Fathom', async ({ page, context }) => {
  await fathomWorld(context)
  await signIn(page, '/calls')
  await expect(page.getByText('Read live from the team’s Fathom')).toBeVisible()
  await page.getByRole('button', { name: 'Connect your own Fathom' }).click()
  const d = page.getByRole('dialog', { name: 'Connect Fathom' })
  await expect(d.getByTestId('fathom-own-go')).toHaveText('Connect with Fathom')
  await expect(d.getByTestId('fathom-own-how')).toContainText('the dashboard only reads your calls')
  const [pop] = await Promise.all([page.waitForEvent('popup'), d.getByTestId('fathom-own-go').click()])
  await pop.waitForURL(/fathom\.video\/external\/v1\/oauth2\/authorize/)
  const s = await own()
  expect(s.starts[0]).toMatch(/^https:\/\/aiparagon\.vercel\.app\/oauth-done\.html\?mode=popup&back=/)
  await expect(d.getByTestId('fathom-own-go')).toHaveText('Waiting for Fathom…')
  await own({ connected: true })
  const t0 = Date.now()
  await tell(page, { ok: true })
  await expect(toasts(page)).toContainText('Fathom connected as Pat QA.')
  expect(Date.now() - t0).toBeLessThan(3500)
  await expect(d).toHaveCount(0)
  await expect(page.getByText('Read live from your own Fathom')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Your Fathom' })).toBeVisible()
  await expect(page.getByRole('button', { name: /Key ending/ })).toHaveCount(0)
  expect(await page.evaluate(() => Object.keys(localStorage).filter((k) => /fathom/i.test(k)))).toEqual([])
})

test('no message from the return page still finishes by asking n8n', async ({ page, context }) => {
  await fathomWorld(context)
  await signIn(page, '/calls')
  await page.getByRole('button', { name: 'Connect your own Fathom' }).click()
  const d = page.getByRole('dialog', { name: 'Connect Fathom' })
  await Promise.all([page.waitForEvent('popup'), d.getByTestId('fathom-own-go').click()])
  await own({ connected: true })
  await expect(toasts(page)).toContainText('Fathom connected as Pat QA.', { timeout: 9000 })
  await expect(page.getByText('Read live from your own Fathom')).toBeVisible()
})

test('a refusal, not set up and switched off say so', async ({ page, context }) => {
  await fathomWorld(context)
  await signIn(page, '/calls')
  await page.getByRole('button', { name: 'Connect your own Fathom' }).click()
  const d = page.getByRole('dialog', { name: 'Connect Fathom' })
  const [pop] = await Promise.all([page.waitForEvent('popup'), d.getByTestId('fathom-own-go').click()])
  await pop.waitForURL(/oauth2\/authorize/)
  await tell(page, { ok: false, error: 'denied', why: 'access_denied' })
  await expect(d.getByTestId('fathom-own-err')).toHaveText('You chose not to connect Fathom. Nothing was changed.')
  await pop.close()
  await own({ setUp: false })
  const [pop2] = await Promise.all([page.waitForEvent('popup'), d.getByTestId('fathom-own-go').click()])
  await expect(d.getByTestId('fathom-own-err')).toContainText(/set up/i)
  await pop2.close().catch(() => {})
  await own({ setUp: true, off: true })
  const [pop3] = await Promise.all([page.waitForEvent('popup'), d.getByTestId('fathom-own-go').click()])
  await expect(d.getByTestId('fathom-own-err')).toContainText('Integrations · Fathom Connect')
  await pop3.close().catch(() => {})
  expect((await own()).connected).toBe(false)
})

test('no team key: Set up offers your own Fathom first, the key folded under it', async ({ page }) => {
  await stubFathom({ connected: false })
  await signIn(page, '/calls')
  await expect(page.getByText('Connect Fathom to see your calls here')).toBeVisible()
  await expect(page.getByTestId('fathom-own-go')).toHaveText('Connect with Fathom')
  await expect(page.getByLabel('Fathom API key')).toBeHidden()
  await page.getByText('Or use an API key for the whole team').click()
  await expect(page.getByLabel('Fathom API key')).toBeVisible()
})

test('your own Fathom with no team key: Calls reads it; the window lets you disconnect', async ({ page }) => {
  await stubFathom({ connected: false })
  await own({ connected: true })
  await signIn(page, '/calls')
  await expect(page.getByText('Read live from your own Fathom')).toBeVisible()
  await page.getByRole('button', { name: 'Your Fathom' }).click()
  const d = page.getByRole('dialog', { name: 'Fathom' })
  await expect(d.getByTestId('fathom-yours')).toContainText('Connected as Pat QA')
  page.once('dialog', (x) => x.accept())
  await d.getByRole('button', { name: 'Disconnect your Fathom' }).click()
  await expect(toasts(page)).toContainText('Fathom disconnected.')
  expect((await own()).disconnects).toBe(1)
  // no team key and yours gone: Calls is back on Set up
  await expect(page.getByText('Connect Fathom to see your calls here')).toBeVisible()
  await expect(page.getByTestId('fathom-own-go')).toHaveText('Connect with Fathom')
})

test('back from Fathom in the same tab: a toast, and the address cleaned', async ({ page }) => {
  await own({ connected: true })
  // signed in first, as on a real return: the app cleans the address as it loads, so
  // waiting for it with the query still on raced the cleanup (CI, Dec 25)
  await signIn(page, '/calls')
  await page.goto('/calls?ap_oauth=fathom&ok=1')
  await expect(toasts(page)).toContainText('Fathom connected as Pat QA.')
  await expect(page).toHaveURL(/\/calls$/)
})

test('a phone: the window fits and nothing scrolls sideways', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await signIn(page, '/calls')
  await page.getByRole('button', { name: 'Connect your own Fathom' }).click()
  await expect(page.getByRole('dialog', { name: 'Connect Fathom' }).getByTestId('fathom-own-go')).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
})
