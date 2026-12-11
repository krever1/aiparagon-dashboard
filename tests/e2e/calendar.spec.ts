import { type BrowserContext, type Page, expect, test } from '@playwright/test'
import { STUB, serveLogo, signIn, stubReset, stubRows, stubSeed, untilHydrated } from './helpers'

// The Calendar page (Dec 11): the teammate's own Google calendars, through Integrations · Google Calendar Connect (the
// login, kept in n8n) and Dashboard · Google Calendar Proxy (the stand-in's gcal-oauth and gcal-proxy). Google's
// sign-in is answered here through context.route. The browser runs in UTC, and the stand-in's events are dated from
// today (UTC), so "today" is the same on both sides.

test.use({ timezoneId: 'UTC', viewport: { width: 1440, height: 900 } })

const USER = '00000000-0000-4000-8000-0000000000a1'
const PAT = 'pat.qa@gmail.com'
const FAMILY = 'family@group.calendar.google.com'
const COHORT = 'cohort2020@group.calendar.google.com'
const BDAY = 'addressbook#contacts@group.v.calendar.google.com'
const HOLIDAYS = 'en.usa#holiday@group.v.calendar.google.com'

type G = {
  connected: boolean
  starts: string[]
  disconnects: number
  asked: { ids: string[]; from: string; to: string }[]
  made: { name: string; description: string; timeZone: string }[]
  added: string[]
  removed: string[]
  deleted: string[]
}
const gcal = async (state?: Record<string, unknown>) =>
  (await fetch(STUB + '/__gcal', state ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(state) } : undefined)).json() as Promise<G>
const toasts = (page: Page) => page.getByTestId('toasts')
const mine = (page: Page) => page.getByTestId('gcal-list-mine')
const other = (page: Page) => page.getByTestId('gcal-list-other')
const day = (page: Page) => page.getByTestId('gcal-day')
const picks = async () => ((await stubRows<{ prefs: { gcal?: { ids: string[] } } }>('ap_prefs'))[0]?.prefs?.gcal?.ids ?? null) as string[] | null

/** Google's sign-in page for the whole context (it opens in a window of its own). */
const googleWorld = (ctx: BrowserContext) =>
  ctx.route('https://accounts.google.com/**', (route) =>
    route.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><title>Google sign-in (stand-in)</title><h1>Google sign-in (stand-in)</h1>' }),
  )
/** The return page telling this window, as oauth-done.html does (from the dashboard's own address here). */
const tell = (page: Page, data: Record<string, unknown>) => page.evaluate((d) => window.postMessage({ type: 'ap-oauth', provider: 'google', ...d }, window.location.origin), data)

test.beforeEach(async ({ page }) => {
  await stubReset()
  await serveLogo(page)
  await stubSeed({ ap_prefs: [{ user_id: USER, prefs: { v: 1, theme: 'light', rd: { v154: { base: '2026-11-01T00:00:00.000Z', read: {} } } }, updated_at: '2026-11-01T00:00:00.000Z' }] })
})

test('Calendar is in Touchpoint; not connected, Connect Google Calendar opens Google’s sign-in, and the return page’s message brings the calendars', async ({ page, context }) => {
  await googleWorld(context)
  await signIn(page, '/calendar')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Calendar')
  const nav = page.getByRole('navigation', { name: 'Main' })
  await expect(nav.getByRole('list', { name: 'Touchpoint' }).getByRole('link', { name: 'Calendar' })).toHaveAttribute('aria-current', 'page')
  const card = page.getByTestId('gcal-not-connected')
  await expect(card).toContainText('See your Google calendars here')
  await expect(page.getByTestId('gcal-connect-how')).toContainText('a personal @gmail.com one works')

  const [pop] = await Promise.all([page.waitForEvent('popup'), page.getByTestId('gcal-connect-go').click()])
  await pop.waitForURL(/accounts\.google\.com\/o\/oauth2\/v2\/auth/)
  const s = await gcal()
  expect(s.starts[0]).toMatch(/^https:\/\/aiparagon\.vercel\.app\/oauth-done\.html\?mode=popup&back=/)
  expect(decodeURIComponent(s.starts[0]!.split('&back=')[1]!)).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/calendar$/)
  await expect(page.getByTestId('gcal-connect-go')).toHaveText('Waiting for Google…')

  await gcal({ connected: true })
  const t0 = Date.now()
  await tell(page, { ok: true })
  await expect(toasts(page)).toContainText('Google Calendar connected as ' + PAT + '.')
  expect(Date.now() - t0).toBeLessThan(3500) // the message, not the 4 s check
  await expect(page.getByTestId('gcal-account')).toContainText(PAT)
  // the list as Google groups it, ticked as Google has them
  await expect(mine(page).getByRole('checkbox')).toHaveCount(3)
  await expect(mine(page).locator('li label')).toHaveText(['Pat QA', 'Birthdays', 'Family'])
  await expect(other(page).locator('li label')).toHaveText(['2020 Cohort Schedule', 'Holidays in United States'])
  await expect(mine(page).getByRole('checkbox', { name: 'Pat QA' })).toBeChecked()
  await expect(mine(page).getByRole('checkbox', { name: 'Family' })).not.toBeChecked()
  await expect(other(page).getByRole('checkbox', { name: '2020 Cohort Schedule' })).toBeChecked()
  await expect(other(page).getByRole('checkbox', { name: 'Holidays in United States' })).not.toBeChecked()
  // today's events of the calendars that show
  const d = day(page)
  await expect(d).toContainText('Client call: Example Ridge')
  await expect(d).toContainText('5:00 PM to 5:45 PM')
  await expect(d).toContainText('Sam’s birthday')
  await expect(d).toContainText('Cohort session')
  await expect(d).not.toContainText('Family dinner')
  await expect(d.getByRole('link', { name: 'Join Google Meet' })).toHaveAttribute('href', 'https://meet.google.com/abc-defg-hij')
  await expect(d.getByRole('link', { name: 'Open in Google Calendar' }).first()).toHaveAttribute('target', '_blank')
  // the day's cell in the month says how many
  const today = new Date().toISOString().slice(0, 10)
  await expect(page.locator(`[data-testid="gcal-grid"] [data-d="${today}"]`)).toHaveAttribute('aria-label', /, 3 events$/)
  // the events were asked for the calendars that show, over the month's weeks
  const asked = (await gcal()).asked
  expect(asked[0]!.ids.sort()).toEqual([BDAY, COHORT, PAT].sort())
  expect(Date.parse(asked[0]!.to) - Date.parse(asked[0]!.from)).toBeLessThanOrEqual(70 * 86_400_000)
  // no Google token in the browser
  expect(await page.evaluate(() => Object.keys(localStorage).filter((k) => /google|gcal/i.test(k)))).toEqual([])
})

test('the ticks pick which calendars show, kept in the person’s own row; Show only this', async ({ page }) => {
  await gcal({ connected: true })
  await signIn(page, '/calendar')
  const d = day(page)
  await expect(d).toContainText('Client call: Example Ridge')
  await untilHydrated(mine(page).getByRole('checkbox', { name: 'Family' }))
  await mine(page).getByRole('checkbox', { name: 'Family' }).check()
  await expect(d).toContainText('Family dinner')
  // only the calendar newly picked is asked for
  await expect.poll(async () => (await gcal()).asked.at(-1)?.ids).toEqual([FAMILY])
  await other(page).getByRole('checkbox', { name: '2020 Cohort Schedule' }).uncheck()
  await expect(d).not.toContainText('Cohort session')
  await expect.poll(picks).toEqual([PAT, BDAY, FAMILY])
  // the rest of the person's saved workspace stays
  const row = (await stubRows<{ prefs: Record<string, unknown> }>('ap_prefs'))[0]!.prefs
  expect(row.theme).toBe('light')
  expect(row.rd).toEqual({ v154: { base: '2026-11-01T00:00:00.000Z', read: {} } })

  // a reload keeps the picks
  await page.reload()
  await expect(mine(page).getByRole('checkbox', { name: 'Family' })).toBeChecked()
  await expect(other(page).getByRole('checkbox', { name: '2020 Cohort Schedule' })).not.toBeChecked()
  await expect(day(page)).toContainText('Family dinner')

  // Show only this
  await untilHydrated(mine(page).getByRole('button', { name: 'Options for Birthdays' }))
  await mine(page).getByRole('button', { name: 'Options for Birthdays' }).click()
  await mine(page).getByRole('button', { name: 'Show only this' }).click()
  await expect(mine(page).getByRole('checkbox', { name: 'Birthdays' })).toBeChecked()
  await expect(mine(page).getByRole('checkbox', { name: 'Pat QA' })).not.toBeChecked()
  await expect(mine(page).getByRole('checkbox', { name: 'Family' })).not.toBeChecked()
  await expect(day(page).locator('li')).toHaveCount(1)
  await expect(day(page)).toContainText('Sam’s birthday')
  await expect.poll(picks).toEqual([BDAY])
})

test('+ adds a calendar: a new one made in Google, or one shared with you; both show at once', async ({ page }) => {
  await gcal({ connected: true })
  await signIn(page, '/calendar')
  await untilHydrated(page.getByRole('button', { name: 'Add a calendar' }))
  await page.getByRole('button', { name: 'Add a calendar' }).click()
  const dlg = page.getByRole('dialog', { name: 'Add a calendar' })
  await expect(dlg.getByRole('tab', { name: 'Create new calendar' })).toHaveAttribute('aria-selected', 'true')
  await dlg.getByTestId('gcal-add-go').click()
  await expect(dlg.getByTestId('gcal-add-err')).toHaveText('Give the calendar a name.')
  await dlg.getByRole('textbox', { name: 'Name', exact: true }).fill('Projects')
  await dlg.getByRole('textbox', { name: 'Description (optional)', exact: true }).fill('Client work')
  await dlg.getByTestId('gcal-add-go').click()
  await expect(toasts(page)).toContainText('Calendar “Projects” made in Google. It shows here now.')
  await expect(dlg).toBeHidden()
  await expect(mine(page).getByRole('checkbox', { name: 'Projects' })).toBeChecked()
  const g = await gcal()
  expect(g.made).toEqual([{ name: 'Projects', description: 'Client work', timeZone: expect.stringMatching(/UTC/) }])

  // subscribe: one Google does not have, then one shared with this account
  await page.getByRole('button', { name: 'Add a calendar' }).click()
  await dlg.getByRole('tab', { name: 'Subscribe to calendar' }).click()
  const box = dlg.getByRole('textbox', { name: 'Calendar ID or email' })
  await box.fill('two words')
  await dlg.getByTestId('gcal-add-go').click()
  await expect(dlg.getByTestId('gcal-add-err')).toContainText('That doesn’t look like a calendar ID.')
  await box.fill('nope@example.com')
  await dlg.getByTestId('gcal-add-go').click()
  await expect(dlg.getByTestId('gcal-add-err')).toHaveText('Google has no calendar with that ID, or it isn’t shared with you.')
  await box.fill('team.shared@example.com')
  await dlg.getByTestId('gcal-add-go').click()
  await expect(toasts(page)).toContainText('“team.shared@example.com” added to your calendars.')
  await expect(other(page).getByRole('checkbox', { name: 'team.shared@example.com' })).toBeChecked()
  expect((await gcal()).added).toEqual(['team.shared@example.com'])
  await expect.poll(picks).toEqual([PAT, BDAY, COHORT, 'made1@group.calendar.google.com', 'team.shared@example.com'])
})

test('Remove from my list and Delete calendar ask first; the main calendar stays, and one you don’t own can’t be deleted', async ({ page }) => {
  await gcal({ connected: true })
  await signIn(page, '/calendar')
  await untilHydrated(mine(page).getByRole('button', { name: 'Options for Pat QA' }))
  await mine(page).getByRole('button', { name: 'Options for Pat QA' }).click()
  await expect(mine(page)).toContainText('Your main calendar stays in the list.')
  await expect(mine(page).getByRole('button', { name: 'Remove from my list' })).toHaveCount(0)
  await expect(mine(page).getByRole('button', { name: 'Delete calendar' })).toHaveCount(0)

  // a calendar shared with you: remove only
  await other(page).getByRole('button', { name: 'Options for Holidays in United States' }).click()
  await expect(other(page).getByRole('button', { name: 'Delete calendar' })).toHaveCount(0)
  await other(page).getByRole('button', { name: 'Remove from my list' }).click()
  let ask = page.getByRole('dialog', { name: 'Remove “Holidays in United States” from your list?' })
  await expect(ask).toContainText('The calendar itself stays in Google for everyone it’s shared with')
  await ask.getByRole('button', { name: 'Cancel' }).click()
  await expect(other(page).getByRole('checkbox', { name: 'Holidays in United States' })).toHaveCount(1)
  await other(page).getByRole('button', { name: 'Options for Holidays in United States' }).click()
  await other(page).getByRole('button', { name: 'Remove from my list' }).click()
  ask = page.getByRole('dialog', { name: 'Remove “Holidays in United States” from your list?' })
  await ask.getByTestId('gcal-ask-go').click()
  await expect(toasts(page)).toContainText('“Holidays in United States” removed from your list.')
  await expect(other(page).getByRole('checkbox', { name: 'Holidays in United States' })).toHaveCount(0)
  expect((await gcal()).removed).toEqual([HOLIDAYS])

  // one you own: delete, after the warning
  await mine(page).getByRole('button', { name: 'Options for Family' }).click()
  await mine(page).getByRole('button', { name: 'Delete calendar' }).click()
  ask = page.getByRole('dialog', { name: 'Delete “Family”?' })
  await expect(ask).toContainText('This deletes the calendar and all its events in Google, for you and everyone it’s shared with. It can’t be undone.')
  await ask.getByTestId('gcal-ask-go').click()
  await expect(toasts(page)).toContainText('“Family” deleted in Google.')
  await expect(mine(page).getByRole('checkbox', { name: 'Family' })).toHaveCount(0)
  expect((await gcal()).deleted).toEqual([FAMILY])
})

test('the month: Previous, Next and Today; a day picked lists its events; another month asks Google for its weeks', async ({ page }) => {
  await gcal({ connected: true })
  await signIn(page, '/calendar')
  const now = new Date()
  const label = (d: Date) => d.toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' })
  const month = page.getByTestId('gcal-month')
  await expect(month.getByRole('heading', { level: 2 })).toHaveText(label(now))
  await expect(page.getByTestId('gcal-count')).toHaveText('3 events this month')
  const asked0 = (await gcal()).asked.length
  await month.getByRole('button', { name: 'Next month' }).click()
  const next = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1))
  await expect(month.getByRole('heading', { level: 2 })).toHaveText(label(next))
  await expect.poll(async () => (await gcal()).asked.length).toBe(asked0 + 1)
  const a = (await gcal()).asked.at(-1)!
  // the grid's weeks, a day either side
  expect(Date.parse(a.from)).toBeLessThan(next.getTime())
  expect(Date.parse(a.to)).toBeGreaterThan(Date.UTC(next.getUTCFullYear(), next.getUTCMonth() + 1, 1))
  await expect(day(page)).toContainText('Nothing on this day.')
  await month.getByRole('button', { name: 'Today' }).click()
  await expect(month.getByRole('heading', { level: 2 })).toHaveText(label(now))
  // the month already read is not asked again
  await expect(day(page)).toContainText('Client call: Example Ridge')
  expect((await gcal()).asked.length).toBe(asked0 + 1)
  // another day
  const pickDay = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() === 15 ? 16 : 15)).toISOString().slice(0, 10)
  await page.locator(`[data-testid="gcal-grid"] [data-d="${pickDay}"]`).click()
  await expect(day(page).getByRole('heading')).toHaveText(new Date(pickDay + 'T12:00:00Z').toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC' }))
})

test('Disconnect asks first and leaves Google as it is; a login Google stopped taking says to connect again', async ({ page }) => {
  await gcal({ connected: true })
  await signIn(page, '/calendar')
  await expect(day(page)).toContainText('Client call: Example Ridge')
  await page.getByTestId('gcal-account').getByRole('button', { name: 'Disconnect' }).click()
  const dlg = page.getByRole('dialog', { name: 'Disconnect Google Calendar?' })
  await expect(dlg).toContainText('Nothing changes in Google')
  await dlg.getByRole('button', { name: 'Disconnect' }).click()
  await expect(toasts(page)).toContainText('Google Calendar disconnected. Your calendars stay as they are in Google.')
  await expect(page.getByTestId('gcal-not-connected')).toBeVisible()
  expect((await gcal()).disconnects).toBe(1)

  // connected again, then Google stops taking the login
  await gcal({ connected: true })
  await page.reload()
  await expect(day(page)).toContainText('Client call: Example Ridge')
  await gcal({ reconnect: true })
  await page.getByTestId('gcal-month').getByRole('button', { name: 'Next month' }).click()
  await expect(toasts(page)).toContainText('Your Google Calendar connection stopped working. Connect Google Calendar again.')
  await expect(page.getByTestId('gcal-not-connected')).toBeVisible()
})

test('not set up, switched off, a calendar Google can’t read, and back from Google in the same tab', async ({ page }) => {
  await gcal({ setUp: false })
  await signIn(page, '/calendar')
  await expect(page.getByTestId('gcal-not-set-up')).toContainText('Google Calendar isn’t set up yet')

  await gcal({ setUp: true, proxyOff: true })
  await page.reload()
  await expect(page.getByTestId('gcal-error')).toContainText('Google Calendar is switched off in n8n (“Dashboard · Google Calendar Proxy”).')

  await gcal({ proxyOff: false, connected: true, failCal: COHORT })
  await page.reload()
  await expect(page.getByTestId('gcal-events-failed')).toHaveText('Couldn’t read 2020 Cohort Schedule (Not Found).')
  await expect(day(page)).toContainText('Client call: Example Ridge')

  // the browser blocked the window: Google came back to this tab
  await page.goto('/calendar?ap_oauth=google&provider=google&ok=1')
  await expect(toasts(page)).toContainText('Google Calendar connected as ' + PAT + '.')
  await expect(page).toHaveURL(/\/calendar$/)
  await page.goto('/calendar?ap_oauth=google&provider=google&error=denied&why=access_denied')
  await expect(toasts(page)).toContainText('You chose not to connect Google Calendar. Nothing was changed.')
  await expect(page).toHaveURL(/\/calendar$/)
})

test('on a phone: the list, then the month, no sideways scroll', async ({ page }) => {
  await gcal({ connected: true })
  await page.setViewportSize({ width: 390, height: 844 })
  await signIn(page, '/calendar')
  await expect(day(page)).toContainText('Client call: Example Ridge')
  await expect(mine(page).getByRole('checkbox', { name: 'Pat QA' })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  const list = (await mine(page).boundingBox())!
  const grid = (await page.getByTestId('gcal-grid').boundingBox())!
  expect(grid.y).toBeGreaterThan(list.y)
  expect(grid.x + grid.width).toBeLessThanOrEqual(390)
})
