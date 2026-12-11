import { type Page, expect, test } from '@playwright/test'
import { plusDays } from '../../src/lib/touchpoint/home'
import { serveLogo, signIn, stubFathom, stubReset, stubRows, stubSeed, untilHydrated } from './helpers'
import { approvalRows } from './approvals-fixtures'

// The dark sidebar from Erica's homepage mockup and the Updates page (v161): Touchpoint's pages first with their counts
// (Approvals, Tasks, Updates), Your workspaces with their lines, Settings at the foot; Updates lists every update Today
// does, the last 30 days, with All or Unread, a category, a search and Mark all read, read and unread the same as Today's.

test.use({ timezoneId: 'UTC' })

const USER = '00000000-0000-4000-8000-0000000000a1'
const H = 36e5
const D = 864e5
const NOW = Date.now()
const at = (ms: number) => new Date(NOW - ms).toISOString()
const TODAY = new Date(NOW).toISOString().slice(0, 10)

function rows() {
  return {
    ...approvalRows(NOW),
    e1_leads: [{ email: 'ria.review@example.com', prospect_name: 'Ria Review', company_name: 'Review Example LLC', fit_rating: 'Strong', stage: 'review', updated_at: at(D) }],
    ai_settings: [
      {
        key: 'team_tasks',
        value: { items: [{ id: 'tt-1', title: 'Draft the pilot plan', client: '', due: plusDays(TODAY, 3), notes: '', done: false, by: 'erica', created_at: at(4 * D), at: at(4 * D) }] },
      },
      {
        key: 'catalyst_moves',
        value: {
          items: [
            { email: 'ria.review@example.com', name: 'Ria Review', company: 'Review Example LLC', from: 'proposal', to: 'review', at: at(2 * H), by: 'erica' },
            { email: 'nia.new@example.com', name: 'Nia New', company: 'New Example Partners', from: '', to: 'research', at: at(10 * D), by: 'erica' },
          ],
        },
      },
    ],
    call_outputs: [
      {
        id: '42000000-0000-4000-8000-000000000001', call_id: '8001', call_title: 'Onboarding call with Ria', status: 'done', created_at: at(2 * D),
        tasks: [
          { id: 't1', text: 'Send the onboarding checklist', owner: '', due: TODAY, why: '', done: false },
          { id: 't2', text: 'Already done', owner: '', due: TODAY, why: '', done: true },
        ],
      },
    ],
    runs: [
      { run_id: 'run-1', agent: 'intel_tracker', status: 'success', started_at: at(H + 600e3), finished_at: at(H) },
      { run_id: 'run-2', agent: 'ad_strategist', status: 'error', started_at: at(5 * H), finished_at: at(5 * H - 60e3) },
    ],
    hubspot_contacts: [{ email: 'tom.becker@example.org', first_name: 'Tom', last_name: 'Becker', company: 'Halvern Example Foods', first_seen: at(20 * D), synced_at: at(2 * H) }],
    guide_files: [{ id: '74000000-0000-4000-8000-000000000001', file_name: 'Pricing guide.pdf', uploaded_by: 'erica', created_at: at(40 * H) }],
    lp_signups: [],
    landing_pages: [],
    ap_prefs: [{ user_id: USER, prefs: { v: 1, theme: 'light', rd: { v154: { base: at(7 * D), read: {} } } }, updated_at: at(D) }],
  }
}

const nav = (page: Page) => page.getByRole('navigation', { name: 'Main' })
// Today's page can stay alive (hidden) behind Updates: the feed on screen
const feed = (page: Page) => page.getByTestId('feed').filter({ visible: true })
const count = (page: Page, slug: string) => nav(page).getByTestId('nav-count-' + slug)

test.beforeEach(async ({ page }) => {
  await stubReset()
  await serveLogo(page)
  await stubSeed(rows())
  await stubFathom({ connected: false })
})

test('the sidebar: navy, the brand, Touchpoint’s pages with their counts, Your workspaces with their lines, Settings at the foot', async ({ page }) => {
  await signIn(page, '/today')
  const n = nav(page)
  await expect(n).toHaveCSS('background-color', 'rgb(23, 44, 60)')
  await expect(n.getByRole('link', { name: 'AI Paragon home' })).toContainText('AI PARAGON')
  await expect(n.getByRole('link', { name: 'AI Paragon home' })).toContainText('YOUR CONNECTED WORKSPACE')
  // Touchpoint's own pages first, in the mockup's order, Today current with the gold bar
  const top = n.getByRole('list', { name: 'Touchpoint' }).getByRole('link')
  await expect(top).toHaveText([/^Today$/, /^Approvals\d*$/, /^Tasks\d*$/, /^Updates\d*$/, /^Calendar$/])
  // the counts are what the links say about themselves; their names stay the pages'
  await expect(n.getByRole('link', { name: 'Tasks', exact: true })).toHaveAttribute('title', '2 open')
  await expect(n.getByRole('link', { name: 'Today' })).toHaveAttribute('aria-current', 'page')
  await expect(n.getByRole('link', { name: 'Today' })).toHaveCSS('color', 'rgb(241, 223, 185)')
  // the counts say what the page says: Approvals what waits for a decision (in the gold "hot" badge), Tasks the open
  // ones, Updates the unread
  const tiles = page.getByTestId('tiles').getByTestId('tile-n')
  await expect(count(page, 'approvals')).toHaveText(await tiles.nth(0).innerText())
  await expect(count(page, 'tasks')).toHaveText(await tiles.nth(1).innerText())
  await expect(count(page, 'updates')).toHaveText(await tiles.nth(3).innerText())
  await expect(count(page, 'tasks')).toHaveText('2')
  await expect(count(page, 'approvals')).not.toHaveCSS('background-color', await count(page, 'tasks').evaluate((e) => getComputedStyle(e).backgroundColor))
  // then Your workspaces, each with its icon and its line
  await expect(n.getByText('YOUR WORKSPACES')).toBeVisible()
  for (const [key, line] of [
    ['catalyst', 'Clients, contacts & calls'],
    ['canvas', 'Client deliverables'],
    ['pipeline', 'Content & campaigns'],
    ['atlas', 'Knowledge & files'],
  ]) {
    await expect(n.locator(`button[data-product="${key}"]`)).toContainText(line)
    await expect(n.locator(`button[data-product="${key}"]`)).toHaveAttribute('aria-expanded', 'false')
  }
  // Settings at the foot, just above the person
  const settingsBox = await n.locator('button[data-product="settings"]').boundingBox()
  const cardBox = await page.getByTestId('user-card').boundingBox()
  expect(settingsBox!.y).toBeLessThan(cardBox!.y)
  expect(cardBox!.y - settingsBox!.y).toBeLessThan(120)

  // the product you are in opens to its pages under its row, one at a time; Touchpoint's pages stay on top
  await n.locator('button[data-product="catalyst"]').click()
  await n.getByRole('link', { name: 'Calls', exact: true }).click()
  await expect(page).toHaveURL(/\/calls$/)
  await expect(n.locator('button[data-product="catalyst"]')).toHaveAttribute('aria-expanded', 'true')
  await expect(n.getByRole('link', { name: 'Calls', exact: true })).toHaveAttribute('aria-current', 'page')
  await n.locator('button[data-product="pipeline"]').click()
  await expect(n.locator('button[data-product="catalyst"]')).toHaveAttribute('aria-expanded', 'false')
  await n.getByRole('link', { name: 'Today' }).click()
  await expect(page).toHaveURL(/\/today$/)
  await expect(n.locator('button[data-product="pipeline"]')).toHaveAttribute('aria-expanded', 'false')
})

test('the sidebar’s words are at least 4.5:1 on the navy, the small lines too, and the focus ring shows', async ({ page }) => {
  await signIn(page, '/calls')
  const n = nav(page)
  await expect(n.locator('button[data-product="catalyst"]')).toHaveAttribute('aria-expanded', 'true')
  const worst = await n.evaluate((root) => {
    const rgb = (s: string) => (s.match(/[\d.]+/g) ?? []).map(Number)
    const lum = ([r, g, b]: number[]) => {
      const f = (c: number) => ((c /= 255) <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
      return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b)
    }
    // what is behind a piece of text: the nearest background that is not see-through, with the washes over it
    const behind = (el: Element): number[] => {
      const layers: number[][] = []
      for (let e: Element | null = el; e; e = e.parentElement) {
        const c = rgb(getComputedStyle(e).backgroundColor)
        if (c.length === 4 && c[3] === 0) continue
        layers.push(c)
        if (c.length === 3 || c[3] === 1) break
      }
      let base = layers.pop() ?? [255, 255, 255]
      for (const l of layers.reverse()) base = [0, 1, 2].map((i) => l[i] * l[3] + base[i] * (1 - l[3]))
      return base
    }
    let min = 99
    let what = ''
    for (const el of root.querySelectorAll('b, small, span, a')) {
      const own = [...el.childNodes].some((x) => x.nodeType === 3 && x.textContent!.trim())
      if (!own || !(el as HTMLElement).offsetParent) continue
      const fg = rgb(getComputedStyle(el).color)
      const bg = behind(el)
      const a = lum(fg.slice(0, 3))
      const b = lum(bg.slice(0, 3))
      const r = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
      if (r < min) {
        min = r
        what = el.textContent!.trim()
      }
    }
    return { min, what }
  })
  expect(worst.min, 'the lowest contrast is ' + worst.what).toBeGreaterThanOrEqual(4.5)
  // the keyboard's focus ring is the light gold on the navy
  await n.getByRole('link', { name: 'Calls', exact: true }).focus()
  await page.keyboard.press('Shift+Tab')
  await page.keyboard.press('Tab')
  await expect(n.getByRole('link', { name: 'Calls', exact: true })).toHaveCSS('outline-color', 'rgb(207, 176, 117)')
})

test('Updates: every update by day, the search, the category, Unread, opening one and Mark all read, the same as Today', async ({ page }) => {
  await signIn(page, '/today')
  // Today shows the newest seven, and View all updates opens the Updates page
  await expect(feed(page).getByTestId('update')).toHaveCount(7)
  const unreadOnToday = await feed(page).getByTestId('feed-unread').innerText()
  await feed(page).getByRole('link', { name: 'View all updates' }).click()
  await expect(page).toHaveURL(/\/updates$/)
  await expect(page).toHaveTitle('Updates · AI Paragon')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Updates')
  await expect(page.getByText('Touchpoint · Home and tasks', { exact: true })).toBeVisible()
  await expect(nav(page).getByRole('link', { name: 'Updates', exact: true })).toHaveAttribute('aria-current', 'page')
  const ups = feed(page).getByTestId('update')
  await untilHydrated(feed(page).getByLabel('Search updates'))
  await expect(ups).toHaveCount(9)
  await expect(feed(page).getByTestId('feed-unread')).toHaveText(unreadOnToday)
  await expect(feed(page).getByTestId('feed-day').first()).toHaveText('Today')
  await expect(feed(page)).toContainText('9 updates in the last 30 days')
  // the sidebar's count is the unread
  await expect(count(page, 'updates')).toHaveText(unreadOnToday.replace(' unread', ''))

  // the search reads the words, the product, the category and the status
  const search = feed(page).getByLabel('Search updates')
  await search.fill('becker')
  await expect(ups.locator('b')).toHaveText(['New HubSpot contact: Tom Becker'])
  await search.fill('needs approval')
  await expect(ups.locator('b')).toHaveText(['Organic brief ready', 'Organic brief ready', 'Ads brief ready'])
  await search.fill('nothing like this')
  await expect(feed(page).getByTestId('feed-empty')).toHaveText('No update matches “nothing like this”.')
  await search.fill('')
  await feed(page).getByLabel('Category').selectOption('runs')
  await expect(ups.locator('b')).toHaveText(['Intel Tracker run finished', 'Ad Strategist run did not finish'])
  await feed(page).getByLabel('Category').selectOption('')

  // opening one marks it read for this person, on Today too
  const unread0 = Number(unreadOnToday.replace(' unread', ''))
  await expect(ups.filter({ hasText: 'Ria Review moved to Client review' })).toHaveAttribute('data-unread', 'true')
  await ups.filter({ hasText: 'Ria Review moved to Client review' }).click()
  await expect(page).toHaveURL(/\/lead-pipeline\/ria-review-/)
  await expect
    .poll(async () => Object.keys((await stubRows<{ prefs: { rd: { v154: { read: Record<string, number> } } } }>('ap_prefs'))[0]?.prefs.rd.v154.read ?? {}).length)
    .toBe(1)
  await page.goto('/today')
  await expect(feed(page).getByTestId('feed-unread')).toHaveText(unread0 - 1 + ' unread')
  await page.goto('/updates')
  await expect(feed(page).getByTestId('feed-unread')).toHaveText(unread0 - 1 + ' unread')
  await feed(page).getByRole('button', { name: 'Unread ' + (unread0 - 1) }).click()
  await expect(ups).toHaveCount(unread0 - 1)

  // Mark all read: saved for this person, the rest of their saved workspace kept, and the sidebar's count follows
  await feed(page).getByRole('button', { name: 'Mark all read' }).click()
  await expect(feed(page).getByTestId('feed-unread')).toHaveText('0 unread')
  // nothing unread: no badge, as in the current dashboard; the link still says it
  await expect(count(page, 'updates')).toHaveCount(0)
  await expect(nav(page).getByRole('link', { name: 'Updates', exact: true })).toHaveAttribute('title', '0 unread')
  await expect
    .poll(async () => {
      const p = (await stubRows<{ prefs: { theme: string; rd: { v154: { base: string; read: Record<string, number> } } } }>('ap_prefs'))[0].prefs
      return [p.theme, Date.parse(p.rd.v154.base) >= NOW - 60e3, Object.keys(p.rd.v154.read).length]
    })
    .toEqual(['light', true, 0])
  await page.goto('/today')
  await expect(feed(page).getByTestId('feed-unread')).toHaveText('0 unread')
})

test('the sidebar’s counts on a page that does not say them: asked once the page is up; a skip on Approvals takes one off', async ({ page }) => {
  await signIn(page, '/intel-tracker')
  // the Intel Tracker works none of them out: the sidebar asks
  await expect(count(page, 'tasks')).toHaveText('2')
  await expect(count(page, 'updates')).toHaveText(/^\d+$/)
  const before = Number(await count(page, 'approvals').innerText())
  expect(before).toBeGreaterThan(0)
  await page.goto('/approvals')
  const first = page.locator('[data-testid="approval"]').first()
  await first.getByRole('button', { name: 'Skip' }).click()
  await expect(count(page, 'approvals')).toHaveText(String(before - 1))
})

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 } })

  test('the menu opens the dark sidebar as a drawer, with the counts; Updates fits the screen', async ({ page }) => {
    await signIn(page, '/updates')
    await expect(nav(page)).toBeHidden()
    await page.getByRole('button', { name: 'Open the menu' }).click()
    const drawer = page.getByRole('dialog', { name: 'Menu' })
    await expect(drawer.getByRole('navigation', { name: 'Main' })).toHaveCSS('background-color', 'rgb(23, 44, 60)')
    await expect(drawer.getByRole('link', { name: 'Updates', exact: true })).toHaveAttribute('aria-current', 'page')
    await drawer.getByRole('link', { name: 'Today' }).click()
    await expect(page).toHaveURL(/\/today$/)
    await expect(drawer).toBeHidden()
    await page.goto('/updates')
    await expect(feed(page).getByTestId('update').first()).toBeVisible()
    const wide = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
    expect(wide).toBeLessThanOrEqual(0)
  })
})
