import { type BrowserContext, type Page, expect, test } from '@playwright/test'
import { STUB, byCall, serveLogo, signIn, stubReset, stubSeed } from './helpers'
import { TASK_METAS, TASK_OUTPUTS } from './tasks-fixtures'

// Connect with Asana (the current dashboard's v167): Asana's own sign-in in a small window (the same tab when windows are
// blocked), the wait (the return page's message, else asking n8n every 4 seconds), then the teammate's own hour-long
// token from Integrations · Asana Connect (the stand-in's asana-oauth), which the browser sends to Asana itself. A token
// pasted in this browser still wins. Asana's sign-in page and API are answered here through context.route.

test.use({ timezoneId: 'UTC', viewport: { width: 1440, height: 900 } })

const OWN = 'own-qa-token-1'
const PASTED = '2/1200000000/1234567890:goodqatoken'
type Own = { connected: boolean; starts: string[]; tokens: number; disconnects: number }
const own = async (state?: Record<string, unknown>) =>
  (await fetch(STUB + '/__asanaOwn', state ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(state) } : undefined)).json() as Promise<Own>
const toasts = (page: Page) => page.getByTestId('toasts')
const card = (page: Page) => page.getByTestId('asana')
const connectDlg = (page: Page) => page.getByRole('dialog', { name: 'Connect Asana', exact: true })

/** Asana's sign-in page and API for the whole context (the sign-in opens in a window of its own). */
async function asanaWorld(ctx: BrowserContext) {
  const posts: { auth: string; name: string }[] = []
  const auths: string[] = []
  await ctx.route('https://app.asana.com/**', async (route) => {
    const req = route.request()
    const u = new URL(req.url())
    if (u.pathname === '/-/oauth_authorize') return route.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><title>Asana sign-in (stand-in)</title><h1>Asana sign-in (stand-in)</h1>' })
    const p = u.pathname.replace('/api/1.0', '')
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' }
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors })
    const auth = req.headers()['authorization'] || ''
    auths.push(auth)
    const j = (s: number, data: unknown) => route.fulfill({ status: s, contentType: 'application/json', headers: cors, body: JSON.stringify(data) })
    if (auth !== 'Bearer ' + OWN && auth !== 'Bearer ' + PASTED) return j(401, { errors: [{ message: 'Not Authorized' }] })
    if (p === '/users/me') return j(200, { data: { gid: 'u1', name: 'Pat QA', email: 'pat@example.com', workspaces: [{ gid: 'w1', name: 'QA Workspace' }] } })
    if (p === '/workspaces') return j(200, { data: [{ gid: 'w1', name: 'QA Workspace' }] })
    if (p === '/projects') return j(200, { data: [{ gid: 'p1', name: 'Client launches' }, { gid: 'p2', name: 'Internal' }] })
    if (p === '/users') return j(200, { data: [{ gid: 'u1', name: 'Pat QA' }] })
    if (p === '/tasks' && req.method() === 'POST') {
      const body = (JSON.parse(req.postData() || '{}').data || {}) as { name?: string }
      posts.push({ auth, name: String(body.name || '') })
      return j(201, { data: { gid: 'a' + posts.length, name: body.name, permalink_url: 'https://app.asana.com/0/p/' + posts.length } })
    }
    return j(404, { errors: [{ message: 'not stubbed' }] })
  })
  return { posts, auths }
}

/** The return page telling this window, as oauth-done.html does (from the dashboard's own address here). */
const tell = (page: Page, data: Record<string, unknown>) => page.evaluate((d) => window.postMessage({ type: 'ap-oauth', provider: 'asana', ...d }, window.location.origin), data)

test.beforeEach(async ({ page }) => {
  await byCall(page)
  await stubReset()
  await serveLogo(page)
  await stubSeed({ call_outputs: TASK_OUTPUTS, call_meta: TASK_METAS })
})

test('Connect with Asana: a window on Asana’s sign-in, the return page’s message, then the person’s own Asana everywhere; Disconnect ends it', async ({ page, context }) => {
  const world = await asanaWorld(context)
  await signIn(page, '/tasks')
  await expect(card(page).getByTestId('asana-state')).toContainText('Or connect your own Asana: sign in with Asana and click Allow.')
  await card(page).getByRole('button', { name: 'Connect Asana' }).click()
  const d = connectDlg(page)
  await expect(d.getByTestId('asana-own-go')).toHaveText('Connect with Asana')
  await expect(d.getByTestId('asana-steps')).toHaveCount(0)
  const [pop] = await Promise.all([page.waitForEvent('popup'), d.getByTestId('asana-own-go').click()])
  await pop.waitForURL(/app\.asana\.com\/-\/oauth_authorize/)
  const s = await own()
  expect(s.starts[0]).toMatch(/^https:\/\/aiparagon\.vercel\.app\/oauth-done\.html\?mode=popup&back=/)
  expect(decodeURIComponent(s.starts[0]!.split('&back=')[1]!)).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/tasks$/)
  await expect(d.getByTestId('asana-own-go')).toHaveText('Waiting for Asana…')
  await expect(d.getByRole('button', { name: 'Cancel' })).toBeVisible()

  await own({ connected: true })
  const t0 = Date.now()
  await tell(page, { ok: true })
  await expect(toasts(page)).toContainText('Asana connected as Pat QA.')
  expect(Date.now() - t0).toBeLessThan(3500) // the message, not the 4 s poll
  await expect(d).toHaveCount(0)
  await expect(card(page).getByTestId('asana-state')).toContainText('Connected as Pat QA · your own Asana, on any computer.')
  expect(await page.evaluate(() => localStorage.getItem('ap.next.asana.pat'))).toBeNull()

  // Send to Asana: the window says it uses your own Asana, and the task goes with your token
  const robin = page.locator('[data-testid="task-card"][data-id="9001"]')
  await robin.getByRole('button', { name: 'Select' }).click()
  await robin.getByTestId('pick-bar').getByRole('button', { name: 'Send to Asana' }).click()
  const send = page.getByRole('dialog', { name: 'Send tasks to Asana', exact: true })
  await expect(send.getByTestId('asana-via')).toContainText('Sending with your own Asana (Pat QA).')
  await send.getByRole('combobox', { name: 'Project' }).selectOption('p1')
  await send.getByRole('button', { name: 'Send to Asana' }).click()
  await expect(send).toHaveCount(0)
  expect(world.posts.length).toBeGreaterThan(0)
  expect(world.posts.every((x) => x.auth === 'Bearer ' + OWN)).toBe(true)
  expect((await own()).tokens).toBeLessThanOrEqual(3)

  // Disconnect: asks about every computer, ends it in n8n
  let asked = ''
  page.once('dialog', (x) => {
    asked = x.message()
    void x.accept()
  })
  await card(page).getByRole('button', { name: 'Disconnect' }).click()
  await expect(toasts(page)).toContainText('Asana disconnected.')
  expect(asked).toMatch(/^Disconnect your Asana\?.*every computer/)
  expect((await own()).disconnects).toBe(1)
  await expect(card(page).getByTestId('asana-state')).toContainText('uses the team’s Asana connection in n8n')
})

test('Connect with Asana: no message from the return page (the windows lost their link) still finishes by asking n8n', async ({ page, context }) => {
  await asanaWorld(context)
  await signIn(page, '/tasks')
  await card(page).getByRole('button', { name: 'Connect Asana' }).click()
  const [pop] = await Promise.all([page.waitForEvent('popup'), connectDlg(page).getByTestId('asana-own-go').click()])
  await pop.waitForURL(/oauth_authorize/)
  await own({ connected: true })
  await expect(toasts(page)).toContainText('Asana connected as Pat QA.', { timeout: 9000 })
  await expect(connectDlg(page)).toHaveCount(0)
})

test('Connect with Asana: denied, Cancel, not set up and switched off say so; the token steps open when it cannot start', async ({ page, context }) => {
  await asanaWorld(context)
  await signIn(page, '/tasks')
  await card(page).getByRole('button', { name: 'Connect Asana' }).click()
  const d = connectDlg(page)
  // denied in Asana
  let [pop] = await Promise.all([page.waitForEvent('popup'), d.getByTestId('asana-own-go').click()])
  await pop.waitForURL(/oauth_authorize/)
  await tell(page, { ok: false, error: 'denied', why: 'access_denied' })
  await expect(d.getByTestId('asana-own-err')).toHaveText('You chose not to connect Asana. Nothing was changed.')
  await expect(d.getByTestId('asana-own-go')).toHaveText('Connect with Asana')
  await expect(d.getByTestId('asana-own-go')).toBeEnabled()
  await pop.close() // the return page closes itself a few seconds after a refusal
  // Cancel while waiting: the window closes and nothing is asked any more
  ;[pop] = await Promise.all([page.waitForEvent('popup'), d.getByTestId('asana-own-go').click()])
  await pop.waitForURL(/oauth_authorize/)
  await d.getByRole('button', { name: 'Cancel' }).click()
  await expect(d.getByTestId('asana-own-go')).toHaveText('Connect with Asana')
  expect(pop.isClosed()).toBe(true)
  // not set up: says so, the blank window closes, the token steps open
  await own({ setUp: false })
  await d.getByTestId('asana-own-go').click()
  await expect(d.getByTestId('asana-own-err')).toHaveText('Connect with Asana isn’t set up yet. Use a personal access token below for now.')
  await expect(d.getByTestId('asana-steps')).toBeVisible()
  await expect.poll(() => context.pages().length).toBe(1)
  // switched off in n8n
  await own({ setUp: true, off: true })
  await d.getByTestId('asana-own-go').click()
  await expect(d.getByTestId('asana-own-err')).toContainText('switched off in n8n (“Integrations · Asana Connect”)')
})

test('Connect with Asana: windows blocked, the tab goes to Asana and comes back with ?ap_oauth=asana; the address is cleaned', async ({ page, context }) => {
  await asanaWorld(context)
  await context.addInitScript(() => {
    window.open = () => null
  })
  await signIn(page, '/tasks')
  await card(page).getByRole('button', { name: 'Connect Asana' }).click()
  await connectDlg(page).getByTestId('asana-own-go').click()
  await page.waitForURL(/app\.asana\.com\/-\/oauth_authorize/)
  expect((await own()).starts[0]).toMatch(/oauth-done\.html\?mode=tab&back=/)
  await own({ connected: true })
  await page.goto('/tasks?ap_oauth=asana&ok=1')
  await expect(toasts(page)).toContainText('Asana connected as Pat QA.')
  await expect(page).toHaveURL(/\/tasks$/)
  await page.goto('/tasks?ap_oauth=asana&error=denied')
  await expect(toasts(page)).toContainText('You chose not to connect Asana.')
  await expect(page).toHaveURL(/\/tasks$/)
})

test('Connect with Asana: a token near its end is fetched again before Asana is called; a pasted token wins', async ({ page, context }) => {
  const world = await asanaWorld(context)
  await own({ connected: true, life: 90_000 }) // under the 2 minutes the page keeps
  await signIn(page, '/tasks')
  await expect(card(page).getByTestId('asana-state')).toContainText('Connected as Pat QA')
  const before = (await own()).tokens
  const robin = page.locator('[data-testid="task-card"][data-id="9001"]')
  await robin.getByRole('button', { name: 'Select' }).click()
  await robin.getByTestId('pick-bar').getByRole('button', { name: 'Send to Asana' }).click()
  await expect(page.getByRole('dialog', { name: 'Send tasks to Asana', exact: true }).getByTestId('asana-via')).toContainText('your own Asana')
  expect((await own()).tokens).toBeGreaterThan(before)
  expect(world.auths.every((a) => a === 'Bearer ' + OWN)).toBe(true)

  // a token pasted in this browser wins: n8n is not asked for one
  await stubReset()
  await own({ connected: true })
  await page.evaluate((t) => localStorage.setItem('ap.next.asana.pat', t), PASTED)
  await page.goto('/tasks')
  await expect(card(page).getByTestId('asana-state')).toContainText('Connected in this browser with your personal token.')
  expect((await own()).tokens).toBe(0)
})

test('Connect with Asana: the window fits a phone', async ({ page, context }) => {
  await asanaWorld(context)
  await page.setViewportSize({ width: 390, height: 844 })
  await signIn(page, '/tasks')
  await card(page).getByRole('button', { name: 'Connect Asana' }).click()
  const b = connectDlg(page).getByTestId('asana-own-go')
  await expect(b).toBeVisible()
  const fit = await page.evaluate(() => {
    const r = document.querySelector('[data-testid="asana-own-go"]')!.getBoundingClientRect()
    return { over: document.documentElement.scrollWidth > document.documentElement.clientWidth, right: r.right, w: window.innerWidth }
  })
  expect(fit.over).toBe(false)
  expect(fit.right).toBeLessThanOrEqual(fit.w)
})

test('v182: a sign-in window that has not finished after a while offers its page in a new tab and the link to copy', async ({ page, context }) => {
  await asanaWorld(context)
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.addInitScript(() => ((window as unknown as { __apFbAfter: number }).__apFbAfter = 400))
  await signIn(page, '/tasks')
  await card(page).getByRole('button', { name: 'Connect Asana' }).click()
  const d = connectDlg(page)
  const [pop] = await Promise.all([page.waitForEvent('popup'), d.getByTestId('asana-own-go').click()])
  await pop.waitForURL(/app\.asana\.com\/-\/oauth_authorize/)
  await page.bringToFront()
  const fb = d.getByTestId('asana-own-fb')
  await expect(fb).toContainText('Asana’s page not loading? Open it in a new tab · Copy the link')
  await expect(fb.getByRole('link', { name: 'Open it in a new tab' })).toHaveAttribute('href', /^https:\/\/app\.asana\.com\/-\/oauth_authorize/)
  await expect(fb.getByRole('link', { name: 'Open it in a new tab' })).toHaveAttribute('target', '_blank')
  await fb.getByRole('button', { name: 'Copy the link' }).click()
  await expect(toasts(page)).toContainText('Link copied. Paste it into a new browser tab.')
  expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(/^https:\/\/app\.asana\.com\/-\/oauth_authorize/)
  // it still finishes the usual way, and the way out goes with the wait
  await own({ connected: true })
  await tell(page, { ok: true })
  await expect(toasts(page)).toContainText('Asana connected as Pat QA.')
  await expect(page.getByTestId('asana-own-fb')).toHaveCount(0)
})
