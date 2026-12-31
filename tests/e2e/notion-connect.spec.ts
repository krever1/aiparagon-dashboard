import { type BrowserContext, type Page, expect, test } from '@playwright/test'
import { STUB, byCall, serveLogo, signIn, stubReset, stubSeed } from './helpers'
import { TASK_METAS, TASK_OUTPUTS } from './tasks-fixtures'

// Connect with Notion (the current dashboard's v168): Notion's own sign-in in a small window (the same tab when windows
// are blocked), where the teammate picks the pages the dashboard may use; the wait (the return page's message, else
// asking n8n every 4 seconds); then Dashboard · Notion Proxy uses that login for them (the stand-in's notion-proxy answers
// from their own databases while connected). The browser never holds a Notion token. Notion's sign-in page is answered
// here through context.route.

test.use({ timezoneId: 'UTC', viewport: { width: 1440, height: 900 } })

type Own = { connected: boolean; since: number; starts: string[]; disconnects: number; dbs: unknown[] }
const own = async (state?: Record<string, unknown>) =>
  (await fetch(STUB + '/__notionOwn', state ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(state) } : undefined)).json() as Promise<Own>
const notion = async (state: Record<string, unknown>) =>
  fetch(STUB + '/__notion', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(state) })
const added = async () => ((await (await fetch(STUB + '/__notion')).json()) as { added: { db: string; title: string }[] }).added
const toasts = (page: Page) => page.getByTestId('toasts')
const dlg = (page: Page) => page.getByRole('dialog', { name: 'Send tasks to Notion' })

/** Notion's sign-in page for the whole context (the sign-in opens in a window of its own). */
const notionWorld = (ctx: BrowserContext) =>
  ctx.route('https://api.notion.com/**', (route) =>
    route.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><title>Notion sign-in (stand-in)</title><h1>Notion sign-in (stand-in)</h1>' }),
  )

/** The return page telling this window, as oauth-done.html does (from the dashboard's own address here). */
const tell = (page: Page, data: Record<string, unknown>) => page.evaluate((d) => window.postMessage({ type: 'ap-oauth', provider: 'notion', ...d }, window.location.origin), data)

async function openSend(page: Page) {
  await signIn(page, '/tasks')
  const robin = page.locator('[data-testid="task-card"][data-id="9001"]')
  await robin.getByRole('button', { name: 'Select' }).click()
  await robin.getByTestId('pick-bar').getByRole('button', { name: 'Send to Notion' }).click()
  return robin
}

test.beforeEach(async ({ page }) => {
  await byCall(page)
  await stubReset()
  await serveLogo(page)
  await stubSeed({ call_outputs: TASK_OUTPUTS, call_meta: TASK_METAS })
})

test('Connect your own Notion from Send to Notion: a window on Notion’s sign-in, the return page’s message, then your own databases', async ({ page, context }) => {
  await notionWorld(context)
  await openSend(page)
  const d = dlg(page)
  await expect(d.getByTestId('notion-via')).toHaveText('Sending through the team’s Notion connection in n8n. Connect your own Notion to pick the pages yourself.')
  await d.getByRole('button', { name: 'Connect your own Notion' }).click()
  await expect(d.getByTestId('notion-own-go')).toHaveText('Connect with Notion')
  await expect(d.getByTestId('notion-own-how')).toContainText('pick the pages and databases the dashboard may use, then click Allow access')
  const [pop] = await Promise.all([page.waitForEvent('popup'), d.getByTestId('notion-own-go').click()])
  await pop.waitForURL(/api\.notion\.com\/v1\/oauth\/authorize/)
  const s = await own()
  expect(s.starts[0]).toMatch(/^https:\/\/aiparagon\.vercel\.app\/oauth-done\.html\?mode=popup&back=/)
  expect(decodeURIComponent(s.starts[0]!.split('&back=')[1]!)).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/tasks$/)
  await expect(d.getByTestId('notion-own-go')).toHaveText('Waiting for Notion…')

  await own({ connected: true })
  const t0 = Date.now()
  await tell(page, { ok: true })
  await expect(toasts(page)).toContainText('Notion connected to QA Workspace · Pat QA.')
  expect(Date.now() - t0).toBeLessThan(3500) // the message, not the 4 s poll
  // the window reads the databases again: yours now
  await expect(d.getByTestId('notion-via')).toHaveText('Sending with your own Notion (QA Workspace · Pat QA).')
  await expect(d.getByRole('combobox').locator('option')).toHaveText(['My tasks'])
  await d.getByRole('combobox').selectOption('db-mine')
  await d.getByRole('button', { name: 'Send to Notion' }).click()
  await expect(d).toHaveCount(0)
  expect((await added()).every((x) => x.db === 'db-mine')).toBe(true)
  expect(await page.evaluate(() => Object.keys(localStorage).filter((k) => /notion/i.test(k)))).toEqual([])
})

test('no message from the return page (the windows lost their link) still finishes by asking n8n', async ({ page, context }) => {
  await notionWorld(context)
  await openSend(page)
  const d = dlg(page)
  await d.getByRole('button', { name: 'Connect your own Notion' }).click()
  const [pop] = await Promise.all([page.waitForEvent('popup'), d.getByTestId('notion-own-go').click()])
  await pop.waitForURL(/oauth\/authorize/)
  await own({ connected: true })
  await pop.close()
  await expect(toasts(page)).toContainText('Notion connected to QA Workspace · Pat QA.', { timeout: 9000 })
  await expect(d.getByTestId('notion-via')).toHaveText('Sending with your own Notion (QA Workspace · Pat QA).')
})

test('nothing shared and not connected: Connect with Notion first, then the team’s share steps', async ({ page }) => {
  await notion({ dbs: [] })
  await openSend(page)
  const d = dlg(page)
  await expect(d).toContainText('Notion shares no databases with the dashboard yet.')
  await expect(d.getByTestId('notion-own-go')).toHaveText('Connect with Notion')
  await expect(d).toContainText('Or share a database with the team’s Notion connection in n8n:')
  await expect(d.getByTestId('notion-steps')).toBeVisible()
  const order = await d.evaluate((el) => {
    const go = el.querySelector('[data-testid="notion-own-go"]')
    const steps = el.querySelector('[data-testid="notion-steps"]')
    return !!(go && steps && go.compareDocumentPosition(steps) & Node.DOCUMENT_POSITION_FOLLOWING)
  })
  expect(order).toBe(true)
  await expect(d.getByRole('button', { name: 'Check again' })).toBeVisible()
})

test('Pick pages again: connected with nothing picked waits for the new login, then lists what was picked', async ({ page, context }) => {
  await notionWorld(context)
  await own({ connected: true, dbs: [] })
  await openSend(page)
  const d = dlg(page)
  await expect(d).toContainText('Your Notion connection has no databases yet.')
  await expect(d.getByTestId('notion-steps')).toHaveCount(0)
  await expect(d.getByTestId('notion-own-go')).toHaveText('Pick pages again')
  const [pop] = await Promise.all([page.waitForEvent('popup'), d.getByTestId('notion-own-go').click()])
  await pop.waitForURL(/oauth\/authorize/)
  await page.waitForTimeout(5000)
  // still the login from before: no false finish
  await expect(d.getByTestId('notion-own-go')).toHaveText('Waiting for Notion…')
  await own({ since: 1796000060000, dbs: [{ object: 'database', id: 'db-mine', title: [{ plain_text: 'My tasks' }] }] })
  await tell(page, { ok: true })
  await expect(toasts(page)).toContainText('Notion pages updated.')
  await expect(d.getByRole('combobox').locator('option')).toHaveText(['My tasks'])
})

test('denied, Cancel, not set up, switched off, and a connection that stopped working say so', async ({ page, context }) => {
  await notionWorld(context)
  await openSend(page)
  const d = dlg(page)
  await d.getByRole('button', { name: 'Connect your own Notion' }).click()
  // denied in Notion
  let [pop] = await Promise.all([page.waitForEvent('popup'), d.getByTestId('notion-own-go').click()])
  await pop.waitForURL(/oauth\/authorize/)
  await tell(page, { ok: false, error: 'denied', why: 'access_denied' })
  await expect(d.getByTestId('notion-own-err')).toHaveText('You chose not to connect Notion. Nothing was changed.')
  await expect(d.getByTestId('notion-own-go')).toHaveText('Connect with Notion')
  await pop.close()
  // Cancel while waiting
  ;[pop] = await Promise.all([page.waitForEvent('popup'), d.getByTestId('notion-own-go').click()])
  await pop.waitForURL(/oauth\/authorize/)
  await d.getByRole('button', { name: 'Cancel' }).click()
  await expect(d.getByTestId('notion-own-go')).toHaveText('Connect with Notion')
  expect(pop.isClosed()).toBe(true)
  // not set up, then switched off: the blank window closes and the reason shows
  await own({ setUp: false })
  await d.getByTestId('notion-own-go').click()
  await expect(d.getByTestId('notion-own-err')).toHaveText('Connect with Notion isn’t set up yet. Share a database with the team’s Notion connection for now.')
  await expect.poll(() => context.pages().length).toBe(1)
  await own({ setUp: true, off: true })
  await d.getByTestId('notion-own-go').click()
  await expect(d.getByTestId('notion-own-err')).toContainText('switched off in n8n (“Integrations · Notion Connect”)')
  // Back goes to the databases again
  await own({ off: false })
  await d.getByRole('button', { name: 'Back' }).click()
  await expect(d.getByTestId('notion-via')).toBeVisible()
  await d.getByRole('button', { name: 'Cancel' }).click()

  // your connection stopped working: the proxy says so once, and the window offers Connect with Notion
  await own({ connected: true, reconnect: true })
  const robin = page.locator('[data-testid="task-card"][data-id="9001"]')
  await robin.getByTestId('pick-bar').getByRole('button', { name: 'Send to Notion' }).click()
  await expect(d).toContainText('Notion could not be read: Your Notion connection stopped working. Connect Notion again.')
  await expect(d.getByTestId('notion-own-go')).toHaveText('Connect with Notion')
})

test('windows blocked: the tab goes to Notion and comes back with ?ap_oauth=notion, said in a toast', async ({ page, context }) => {
  await notionWorld(context)
  await page.addInitScript(() => {
    window.open = () => null
  })
  await openSend(page)
  const d = dlg(page)
  await d.getByRole('button', { name: 'Connect your own Notion' }).click()
  await d.getByTestId('notion-own-go').click()
  await page.waitForURL(/api\.notion\.com\/v1\/oauth\/authorize/)
  expect((await own()).starts[0]).toMatch(/mode=tab&back=/)
  await own({ connected: true })
  await page.goto('/tasks?ap_oauth=notion&provider=notion&ok=1')
  await expect(toasts(page)).toContainText('Notion connected to QA Workspace · Pat QA.')
  await expect(page).toHaveURL(/\/tasks$/)
  // an error coming back says so
  await page.goto('/tasks?ap_oauth=notion&provider=notion&error=denied')
  await expect(toasts(page)).toContainText('You chose not to connect Notion. Nothing was changed.')
})

test('on a phone the connect panel fits', async ({ page, context }) => {
  await notionWorld(context)
  await page.setViewportSize({ width: 390, height: 844 })
  await openSend(page)
  const d = dlg(page)
  await d.getByRole('button', { name: 'Connect your own Notion' }).click()
  const box = await d.getByTestId('notion-own-go').boundingBox()
  expect(box && box.x >= 0 && box.x + box.width <= 390).toBe(true)
  expect(box && box.height >= 44).toBe(true)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true)
})

test('v182: Notion’s page not loading (Erica’s blank window) offers it in a new tab and the link to copy; it still finishes', async ({ page, context }) => {
  await notionWorld(context)
  await page.addInitScript(() => ((window as unknown as { __apFbAfter: number }).__apFbAfter = 400))
  await openSend(page)
  const d = dlg(page)
  await d.getByRole('button', { name: 'Connect your own Notion' }).click()
  const [pop] = await Promise.all([page.waitForEvent('popup'), d.getByTestId('notion-own-go').click()])
  await pop.waitForURL(/api\.notion\.com\/v1\/oauth\/authorize/)
  await page.bringToFront()
  const fb = d.getByTestId('notion-own-fb')
  await expect(fb).toContainText('Notion’s page not loading? Open it in a new tab · Copy the link')
  await expect(fb.getByRole('link', { name: 'Open it in a new tab' })).toHaveAttribute('href', /^https:\/\/api\.notion\.com\/v1\/oauth\/authorize/)
  // a browser that will not copy: the link in a box, picked to copy by hand
  await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', { value: { writeText: () => Promise.reject(new Error('no')) } }))
  await fb.getByRole('button', { name: 'Copy the link' }).click()
  await expect(fb.getByRole('textbox', { name: 'Notion sign-in link' })).toHaveValue(/^https:\/\/api\.notion\.com\/v1\/oauth\/authorize/)
  await own({ connected: true })
  await tell(page, { ok: true })
  await expect(toasts(page)).toContainText('Notion connected to QA Workspace · Pat QA.')
  await expect(page.getByTestId('notion-own-fb')).toHaveCount(0)
})
