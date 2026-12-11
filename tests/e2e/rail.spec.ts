import { type Locator, type Page, expect, test } from '@playwright/test'
import { plusDays } from '../../src/lib/touchpoint/home'
import { approvalRows } from './approvals-fixtures'
import { TEAM, serveLogo, signIn, stubFathom, stubReset, stubSeed, untilHydrated } from './helpers'

// The icon rail (v163, Erica's homepage mockup): below 900px the drawer, from 900 to 1199px the rail on its own, from
// 1200px the full sidebar, which Collapse sidebar turns into the rail (kept in this browser). The rail: the brand,
// Expand sidebar, Touchpoint's four pages with their counts, a thin line, the four products, then Settings and the
// person; a product's icon opens a flyout with its pages.

test.use({ timezoneId: 'UTC' })

const D = 864e5
const NOW = Date.now()
const at = (ms: number) => new Date(NOW - ms).toISOString()
const TODAY = new Date(NOW).toISOString().slice(0, 10)

function rows(tasks = true) {
  return {
    ...approvalRows(NOW),
    e1_leads: [{ email: 'ria.rail@example.com', prospect_name: 'Ria Rail', company_name: 'Rail Example LLC', fit_rating: 'Strong', stage: 'review', updated_at: at(D) }],
    ai_settings: tasks
      ? [
          {
            key: 'team_tasks',
            value: { items: [{ id: 'tt-1', title: 'Draft the pilot plan', client: '', due: plusDays(TODAY, 3), notes: '', done: false, by: 'erica', created_at: at(4 * D), at: at(4 * D) }] },
          },
        ]
      : [],
    call_outputs: tasks
      ? [
          {
            id: '42000000-0000-4000-8000-0000000000b1', call_id: '8101', call_title: 'Kickoff with Ria', status: 'done', created_at: at(2 * D),
            tasks: [{ id: 't1', text: 'Send the kickoff notes', owner: '', due: TODAY, why: '', done: false }],
          },
        ]
      : [],
    runs: [],
    hubspot_contacts: [],
    guide_files: [],
    lp_signups: [],
    landing_pages: [],
    ap_prefs: [],
  }
}

const rail = (page: Page) => page.getByTestId('rail')
const full = (page: Page) => page.locator('.ap-side-full')
const item = (page: Page, name: string | RegExp) => rail(page).getByRole('link', { name })
const btn = (page: Page, name: string) => rail(page).getByRole('button', { name, exact: true })
const tip = (page: Page) => page.getByTestId('rail-tip')
const wide = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
const leftOf = async (l: Locator) => Math.round((await l.boundingBox())!.x)

async function contrast(el: Locator) {
  return el.evaluate((e) => {
    const rgb = (s: string) => (s.match(/[\d.]+/g) ?? []).map(Number)
    const lum = ([r, g, b]: number[]) => {
      const f = (c: number) => ((c /= 255) <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
      return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b)
    }
    const s = getComputedStyle(e)
    const a = lum(rgb(s.color))
    const b = lum(rgb(s.backgroundColor))
    return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
  })
}

test.beforeEach(async ({ page }) => {
  await stubReset()
  await serveLogo(page)
  await stubSeed(rows())
  await stubFathom({ connected: false })
})

test('three bands: the drawer below 900px, the rail from 900 to 1199px, the full sidebar from 1200px; the page takes the room, nothing scrolls sideways', async ({ page }) => {
  await signIn(page, '/today')
  const menu = page.getByRole('button', { name: 'Open the menu' })
  const top = page.locator('header[data-topbar]')
  for (const [w, band] of [
    [390, 'drawer'],
    [899, 'drawer'],
    [900, 'rail'],
    [1024, 'rail'],
    [1100, 'rail'],
    [1150, 'rail'],
    [1199, 'rail'],
    [1200, 'full'],
    [1280, 'full'],
  ] as const) {
    await page.setViewportSize({ width: w, height: 800 })
    if (band === 'rail') await expect(rail(page), w + ' wide').toBeVisible()
    else await expect(rail(page), w + ' wide').toBeHidden()
    if (band === 'full') await expect(full(page), w + ' wide').toBeVisible()
    else await expect(full(page), w + ' wide').toBeHidden()
    if (band === 'drawer') await expect(menu, w + ' wide').toBeVisible()
    else await expect(menu, w + ' wide').toBeHidden()
    // the top bar and the page start where the sidebar ends
    expect(await leftOf(top), w + ' wide').toBe(band === 'drawer' ? 0 : band === 'rail' ? 68 : 252)
    if (band === 'rail') expect(Math.round((await rail(page).boundingBox())!.width)).toBe(68)
    expect(await wide(page), w + ' wide scrolls sideways').toBeLessThanOrEqual(0)
  }
  // and on the busier pages, at the rail's widths and the first full one
  for (const path of ['/lead-pipeline', '/calls', '/intel-tracker', '/content-transformation']) {
    await page.goto(path)
    for (const w of [900, 1024, 1100, 1199, 1200]) {
      await page.setViewportSize({ width: w, height: 800 })
      expect(await wide(page), path + ' at ' + w + ' scrolls sideways').toBeLessThanOrEqual(0)
    }
  }
})

test('the rail: the brand, Expand sidebar, Touchpoint’s pages with their counts, a line, the products, Settings and the person, in that order', async ({ page }) => {
  await signIn(page, '/today')
  // the counts as Today says them
  const tiles = page.getByTestId('tiles').getByTestId('tile-n')
  const approvals = await tiles.nth(0).innerText()
  const unread = await tiles.nth(3).innerText()
  await page.setViewportSize({ width: 1024, height: 800 })
  const r = rail(page)
  await expect(r).toHaveCSS('background-color', 'rgb(23, 44, 60)')
  // every icon in the order it is drawn, top to bottom, each named
  const names = await r.locator('[data-rail-item]').evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')))
  expect(names).toEqual([
    'AI Paragon home',
    'Expand sidebar',
    'Today',
    `Approvals, ${approvals} waiting`,
    'Tasks, 2 open',
    `Updates, ${unread} unread`,
    'Calendar',
    'Catalyst',
    'Canvas',
    'Pipeline',
    'Atlas',
    'Settings',
    TEAM.name,
  ])
  const ys = await r.locator('[data-rail-item]').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().top))
  expect([...ys].sort((a, b) => a - b)).toEqual(ys)
  // the thin line where YOUR WORKSPACES was, between Updates and Catalyst; no words
  const line = (await r.getByTestId('rail-divider').boundingBox())!
  expect(line.y).toBeGreaterThan((await item(page, /^Updates/).boundingBox())!.y)
  expect(line.y).toBeLessThan((await btn(page, 'Catalyst').boundingBox())!.y)
  await expect(r.getByText('YOUR WORKSPACES')).toHaveCount(0)
  // the products' lines are their descriptions
  await expect(btn(page, 'Catalyst')).toHaveAccessibleDescription('Clients, contacts & calls')
  await expect(btn(page, 'Pipeline')).toHaveAccessibleDescription('Content & campaigns')

  // the page you are on: the gold bar at the left edge and the light gold
  await expect(item(page, 'Today')).toHaveAttribute('aria-current', 'page')
  await expect(item(page, 'Today')).toHaveCSS('color', 'rgb(241, 223, 185)')
  const bar = (await r.getByTestId('rail-bar').boundingBox())!
  expect(Math.round(bar.x)).toBe(0)
  expect(Math.abs(bar.y + bar.height / 2 - ((await item(page, 'Today').boundingBox())!.y + 20))).toBeLessThan(2)

  // the counts: a bubble on the icon's top-right corner, Approvals' gold, each at least 4.5:1; the name says it
  const ap = r.getByTestId('rail-count-approvals')
  await expect(ap).toHaveText(approvals)
  await expect(ap).toHaveCSS('background-color', 'rgb(207, 176, 117)')
  await expect(r.getByTestId('rail-count-tasks')).toHaveText('2')
  expect(await contrast(ap)).toBeGreaterThanOrEqual(4.5)
  expect(await contrast(r.getByTestId('rail-count-tasks'))).toBeGreaterThanOrEqual(4.5)
  const icon = (await item(page, /^Approvals/).boundingBox())!
  const bub = (await ap.boundingBox())!
  expect(bub.x + bub.width).toBeGreaterThan(icon.x + icon.width - 2)
  expect(bub.y).toBeLessThan(icon.y + 2)
  // Today has no count, and none is drawn
  await expect(r.getByTestId('rail-count-today')).toHaveCount(0)

  // a tooltip on every icon: its name with the count; for a product its line too
  await item(page, /^Approvals/).hover()
  await expect(tip(page)).toHaveText(`Approvals, ${approvals} waiting`)
  const t = (await tip(page).boundingBox())!
  expect(t.x).toBeGreaterThanOrEqual(68)
  await btn(page, 'Catalyst').hover()
  await expect(tip(page)).toHaveText('CatalystClients, contacts & calls')
  await btn(page, 'Settings').hover()
  await expect(tip(page)).toHaveText('SettingsIntegrations and AI')
  await page.getByTestId('rail-avatar').hover()
  await expect(tip(page)).toHaveText(TEAM.name + TEAM.email)
  await page.mouse.move(600, 400)
  await expect(tip(page)).toHaveCount(0)

  // the keyboard: a tooltip on focus, the light gold focus ring, and the arrow keys go in the order drawn
  await item(page, 'Today').focus()
  await page.keyboard.press('Shift+Tab')
  await page.keyboard.press('Tab')
  await expect(item(page, 'Today')).toBeFocused()
  await expect(tip(page)).toHaveText('Today')
  await expect(item(page, 'Today')).toHaveCSS('outline-color', 'rgb(207, 176, 117)')
  await page.keyboard.press('ArrowDown')
  await expect(item(page, /^Approvals/)).toBeFocused()
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('ArrowDown')
  await expect(item(page, 'Calendar')).toBeFocused()
  await page.keyboard.press('ArrowDown')
  await expect(btn(page, 'Catalyst')).toBeFocused()
  await page.keyboard.press('End')
  await expect(page.getByTestId('rail-avatar')).toBeFocused()
  await page.keyboard.press('ArrowDown')
  await expect(item(page, 'AI Paragon home')).toBeFocused()
  await page.keyboard.press('ArrowUp')
  await expect(page.getByTestId('rail-avatar')).toBeFocused()
  await page.keyboard.press('Home')
  await expect(item(page, 'AI Paragon home')).toBeFocused()

  // a page link goes there; a product page marks its product's icon
  await item(page, 'Tasks, 2 open').click()
  await expect(page).toHaveURL(/\/tasks$/)
  await expect(item(page, 'Tasks, 2 open')).toHaveAttribute('aria-current', 'page')
  await page.goto('/lead-pipeline')
  await expect(btn(page, 'Catalyst')).toHaveAttribute('data-current', '')
  await expect(btn(page, 'Catalyst')).toHaveCSS('color', 'rgb(241, 223, 185)')
  await expect(item(page, 'Today')).not.toHaveAttribute('aria-current', 'page')
})

test('a count of 0 draws no bubble; the name still says it', async ({ page }) => {
  await stubSeed(rows(false))
  await signIn(page, '/today')
  await expect(page.getByTestId('tiles').getByTestId('tile-n').nth(1)).toHaveText('0')
  await page.setViewportSize({ width: 1024, height: 800 })
  await expect(item(page, 'Tasks, 0 open')).toBeVisible()
  await expect(rail(page).getByTestId('rail-count-tasks')).toHaveCount(0)
  await expect(rail(page).getByTestId('rail-count-approvals')).toBeVisible()
})

test('a product’s flyout: its name, line and pages; Esc, a click outside or a page closes it and the keyboard goes back to the icon', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 800 })
  await signIn(page, '/lead-pipeline')
  const cat = btn(page, 'Catalyst')
  await untilHydrated(cat)
  await expect(cat).toHaveAttribute('aria-expanded', 'false')
  await cat.click()
  await expect(cat).toHaveAttribute('aria-expanded', 'true')
  const fly = page.getByRole('group', { name: 'Catalyst' })
  await expect(fly).toBeVisible()
  await expect(cat).toHaveAttribute('aria-controls', (await fly.getAttribute('id'))!)
  await expect(fly).toContainText('Clients, contacts & calls')
  await expect(fly.getByRole('link')).toHaveText(['Overview', 'Lead pipeline', 'HubSpot contacts', 'Calls', 'Client files'])
  await expect(fly.getByRole('link', { name: 'Lead pipeline' })).toHaveAttribute('aria-current', 'page')
  // to the right of the rail, beside its icon, no tooltip over it
  const box = (await fly.boundingBox())!
  expect(box.x).toBeGreaterThanOrEqual(68)
  expect(Math.abs(box.y - (await cat.boundingBox())!.y)).toBeLessThan(2)
  await expect(tip(page)).toHaveCount(0)

  // Esc
  await page.keyboard.press('Escape')
  await expect(fly).toBeHidden()
  await expect(cat).toHaveAttribute('aria-expanded', 'false')
  await expect(cat).toBeFocused()
  // a click outside, on nothing that takes the keyboard
  await cat.click()
  await expect(fly).toBeVisible()
  await page.getByRole('heading', { level: 1 }).click()
  await expect(fly).toBeHidden()
  await expect(cat).toBeFocused()
  // one open at a time
  await cat.click()
  await btn(page, 'Atlas').click()
  await expect(fly).toBeHidden()
  await expect(page.getByRole('group', { name: 'Atlas' }).getByRole('link')).toHaveText(['Knowledge base', 'Files', 'Company profile', 'Templates'])
  await btn(page, 'Atlas').click()
  await expect(page.getByRole('group', { name: 'Atlas' })).toBeHidden()

  // the keyboard: Enter opens it and stays on the button, Tab goes in, the arrow keys go row to row, ← closes it
  const pipe = btn(page, 'Pipeline')
  await pipe.focus()
  await page.keyboard.press('Enter')
  const pf = page.getByRole('group', { name: 'Pipeline' })
  await expect(pf).toBeVisible()
  await expect(pipe).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(pf.getByRole('link', { name: 'Overview' })).toBeFocused()
  await page.keyboard.press('ArrowDown')
  await expect(pf.getByRole('link', { name: 'Intel Tracker' })).toBeFocused()
  await page.keyboard.press('ArrowLeft')
  await expect(pf).toBeHidden()
  await expect(pipe).toBeFocused()
  // → opens it with the keyboard on its first page
  await page.keyboard.press('ArrowRight')
  await expect(pf).toBeVisible()
  await expect(pf.getByRole('link', { name: 'Overview' })).toBeFocused()
  // picking a page goes there, closes it, and the keyboard is back on the icon, now marked
  await pf.getByRole('link', { name: 'Ad Testing' }).click()
  await expect(page).toHaveURL(/\/ad-testing$/)
  await expect(pf).toBeHidden()
  await expect(pipe).toBeFocused()
  await expect(pipe).toHaveAttribute('data-current', '')

  // Settings at the foot opens its pages the same way, kept on screen
  await btn(page, 'Settings').click()
  const sf = page.getByRole('group', { name: 'Settings' })
  await expect(sf.getByRole('link')).toHaveText(['Integrations', 'AI settings', 'Audit log'])
  const sb = (await sf.boundingBox())!
  expect(sb.y + sb.height).toBeLessThanOrEqual(800)
  await sf.getByRole('link', { name: 'Integrations' }).click()
  await expect(page).toHaveURL(/\/integrations$/)
})

test('the person’s flyout: name and email, Time zone, Your account and Sign out', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 800 })
  await signIn(page, '/today')
  const me = page.getByTestId('rail-avatar')
  await untilHydrated(me)
  await expect(me).toHaveAccessibleName(TEAM.name)
  await expect(me).toHaveText('QT')
  await me.click()
  const fly = page.getByRole('group', { name: TEAM.name })
  await expect(fly).toBeVisible()
  await expect(fly).toContainText(TEAM.email)
  await expect(fly.getByRole('button', { name: 'Time zone' })).toBeVisible()
  await expect(fly.getByRole('link', { name: 'Your account' })).toBeVisible()
  await expect(fly.getByRole('button', { name: 'Sign out' })).toBeVisible()
  // kept on screen above the foot
  const box = (await fly.boundingBox())!
  expect(box.y + box.height).toBeLessThanOrEqual(800)

  // Time zone opens the same window as the user card; closing it puts the keyboard back on the person
  await fly.getByRole('button', { name: 'Time zone' }).click()
  await expect(fly).toBeHidden()
  const d = page.getByRole('dialog', { name: 'Time zone' })
  await expect(d).toBeVisible()
  await d.getByRole('button', { name: 'Cancel' }).click()
  await expect(d).toBeHidden()
  await expect(me).toBeFocused()

  // Your account, and the person is marked there
  await me.click()
  await fly.getByRole('link', { name: 'Your account' }).click()
  await expect(page).toHaveURL(/\/account$/)
  await expect(rail(page).getByTestId('rail-bar')).toHaveCount(1)
  await expect(me).toBeFocused()

  // Sign out
  await me.click()
  await fly.getByRole('button', { name: 'Sign out' }).click()
  await expect(page).toHaveURL(/\/login/)
})

test('in the rail’s band Expand sidebar opens the full sidebar over the page; Esc, a click outside or a page closes it', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 800 })
  await signIn(page, '/today')
  const expand = btn(page, 'Expand sidebar')
  await untilHydrated(expand)
  const before = await leftOf(page.locator('header[data-topbar]'))
  await expand.click()
  const over = page.getByRole('dialog', { name: 'Menu' })
  await expect(over).toBeVisible()
  const side = over.getByRole('navigation', { name: 'Main' })
  await expect(side.getByText('YOUR WORKSPACES')).toBeVisible()
  await expect(side.locator('button[data-product="catalyst"]')).toContainText('Clients, contacts & calls')
  // over the page: the page does not move, and the full sidebar has no collapse of its own there
  expect(await leftOf(page.locator('header[data-topbar]'))).toBe(before)
  await expect(over.getByRole('button', { name: 'Collapse sidebar' })).toHaveCount(0)
  await expect(over.getByRole('button', { name: 'Close the menu' }).last()).toBeFocused()
  // Esc
  await page.keyboard.press('Escape')
  await expect(over).toBeHidden()
  await expect(expand).toBeFocused()
  // a click on the dimmed page
  await expand.click()
  await expect(over).toBeVisible()
  await page.mouse.click(700, 400)
  await expect(over).toBeHidden()
  // a page picked in it
  await expand.click()
  await over.locator('button[data-product="catalyst"]').click()
  await over.getByRole('link', { name: 'Calls', exact: true }).click()
  await expect(page).toHaveURL(/\/calls$/)
  await expect(over).toBeHidden()
  // growing past 1200px closes it, and the full sidebar is in the page
  await expand.click()
  await expect(over).toBeVisible()
  await page.setViewportSize({ width: 1280, height: 800 })
  await expect(over).toBeHidden()
  await expect(full(page)).toBeVisible()
})

test('from 1200px Collapse sidebar turns it into the rail, kept in this browser before the page paints; Expand sidebar opens it again', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await signIn(page, '/today')
  const collapse = full(page).getByRole('button', { name: 'Collapse sidebar' })
  await untilHydrated(collapse)
  await collapse.click()
  await expect(rail(page)).toBeVisible()
  await expect(full(page)).toBeHidden()
  expect(await leftOf(page.locator('header[data-topbar]'))).toBe(68)
  await expect(btn(page, 'Expand sidebar')).toBeFocused()
  expect(await page.evaluate(() => localStorage.getItem('ap.next.rail'))).toBe('1')
  expect(await wide(page)).toBeLessThanOrEqual(0)

  // kept: the next page load starts as the rail, before the app's own script runs (the layout's script marks <html>)
  const noApp = await page.context().newPage()
  await serveLogo(noApp)
  await noApp.setViewportSize({ width: 1280, height: 800 })
  await noApp.route(/\/_next\/static\/.*\.js(\?|$)/, (r) => r.abort())
  await noApp.goto('/today')
  await expect(noApp.locator('html')).toHaveAttribute('data-rail', '')
  await expect(noApp.locator('.ap-side-rail')).toBeVisible()
  await expect(noApp.locator('.ap-side-full')).toBeHidden()
  await noApp.close()
  await page.reload()
  await expect(rail(page)).toBeVisible()
  await expect(full(page)).toBeHidden()

  // in the rail's band the collapse makes no difference: Expand opens the sidebar over the page
  await page.setViewportSize({ width: 1024, height: 800 })
  await untilHydrated(btn(page, 'Expand sidebar'))
  await btn(page, 'Expand sidebar').click()
  await expect(page.getByRole('dialog', { name: 'Menu' })).toBeVisible()
  await page.keyboard.press('Escape')
  expect(await page.evaluate(() => localStorage.getItem('ap.next.rail'))).toBe('1')

  // from 1200px Expand sidebar undoes the collapse, for good
  await page.setViewportSize({ width: 1280, height: 800 })
  await btn(page, 'Expand sidebar').click()
  await expect(full(page)).toBeVisible()
  await expect(rail(page)).toBeHidden()
  await expect(collapse).toBeFocused()
  expect(await page.evaluate(() => localStorage.getItem('ap.next.rail'))).toBeNull()
  expect(await leftOf(page.locator('header[data-topbar]'))).toBe(252)
  await page.reload()
  await expect(full(page)).toBeVisible()
})

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 } })

  test('the drawer as before: no rail, no collapse, the menu opens it and a page closes it', async ({ page }) => {
    await signIn(page, '/today')
    await expect(rail(page)).toBeHidden()
    await page.getByRole('button', { name: 'Open the menu' }).click()
    const drawer = page.getByRole('dialog', { name: 'Menu' })
    await expect(drawer).toBeVisible()
    expect(Math.round((await drawer.getByRole('navigation', { name: 'Main' }).boundingBox())!.width)).toBe(280)
    await expect(drawer.getByRole('button', { name: 'Collapse sidebar' })).toHaveCount(0)
    await drawer.getByRole('link', { name: 'Updates' }).click()
    await expect(page).toHaveURL(/\/updates$/)
    await expect(drawer).toBeHidden()
    expect(await wide(page)).toBeLessThanOrEqual(0)
  })
})
