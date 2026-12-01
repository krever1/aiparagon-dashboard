import { type Page, expect, test } from '@playwright/test'
import { fathomCalls, fixtures } from '../stub/fixtures.mjs'
import { leadId } from '../../src/lib/catalyst/lead-id'
import { TEAM, serveLogo, signIn, stubFathom, stubReset, stubRows, stubSeed, byCall } from './helpers'

// Calls, the current dashboard's v157: ✎ next to a call's title renames it in place, with a suggested name (its call
// type, its client folder or the people on it, its date), kept for the team in call_meta.title and shown wherever the
// call is listed; Open client folder opens the lead's Files tab on its Calls view, or shows the calls in the call's
// folder when it has no lead. Made-up calls and people from tests/stub/fixtures.mjs.

test.use({ timezoneId: 'UTC', viewport: { width: 1440, height: 1000 } })

test.beforeEach(async ({ page }) => {
  await byCall(page)
  await stubReset()
  await serveLogo(page)
})

const ROBIN = leadId({ prospect_name: 'Robin Sample', email: 'robin.sample@example.com' })
const PAT = leadId({ prospect_name: 'Pat Example', email: 'pat.example@example.com' })
const SUGGESTED = 'Discovery · Sample Peak Partners · Nov 4, 2026'

const rows = (page: Page) => page.getByTestId('call-rows').locator('button[data-id]')
const row = (page: Page, id: string) => page.getByTestId('call-rows').locator(`button[data-id="${id}"]`)
const detail = (page: Page) => page.getByTestId('call-detail')
const toasts = (page: Page) => page.getByTestId('toasts')
const pen = (page: Page) => detail(page).getByRole('button', { name: 'Rename this call' })
const box = (page: Page) => detail(page).getByRole('textbox', { name: 'Call name' })
const meta = async (id: string) => (await stubRows<Record<string, unknown>>('call_meta')).find((r) => r.call_id === id)
const F = () => fixtures() as unknown as { ai_settings: Record<string, unknown>[]; call_meta: Record<string, unknown>[] }

test('✎ renames a call in place: the suggested name, Esc, Enter, and empty goes back to Fathom’s title', async ({ page }) => {
  await signIn(page, '/calls?call=9001')
  const d = detail(page)
  await expect(d.getByRole('heading', { level: 2 })).toHaveText('Discovery consultation with RobinClient')
  await expect(pen(page)).toHaveAttribute('title', 'Rename this call')

  // the title becomes a box holding the name, with the cursor in it and a suggested name under it
  await pen(page).click()
  await expect(box(page)).toHaveValue('Discovery consultation with Robin')
  await expect(box(page)).toBeFocused()
  await expect(box(page)).toHaveAttribute('placeholder', 'Discovery consultation with Robin')
  await expect(box(page)).toHaveAttribute('maxlength', '200')
  await expect(d.getByRole('heading', { level: 2 })).toHaveCount(0)
  const use = d.getByRole('button', { name: 'Use: ' + SUGGESTED })
  await expect(use).toBeVisible()
  await expect(d.getByText('For the whole team, here only. Fathom keeps its own title. Leave it empty to go back to Fathom’s.')).toBeVisible()

  // Esc puts the title back and saves nothing
  await page.keyboard.type(' x')
  await page.keyboard.press('Escape')
  await expect(box(page)).toHaveCount(0)
  await expect(d.getByRole('heading', { level: 2 })).toHaveText('Discovery consultation with RobinClient')
  expect(await meta('9001')).toBeUndefined()
  // and so does Cancel
  await pen(page).click()
  await box(page).fill('Something else')
  await d.getByRole('button', { name: 'Cancel' }).click()
  await expect(d.getByRole('heading', { level: 2 })).toHaveText('Discovery consultation with RobinClient')
  expect(await meta('9001')).toBeUndefined()

  // the suggestion fills the box; Enter keeps it for the whole team
  await pen(page).click()
  await use.click()
  await expect(box(page)).toHaveValue(SUGGESTED)
  await expect(box(page)).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(toasts(page)).toContainText('Renamed to ' + SUGGESTED + '.')
  await expect(box(page)).toHaveCount(0)
  await expect(d.getByRole('heading', { level: 2 })).toHaveText(SUGGESTED + 'Client')
  await expect(row(page, '9001').locator('b')).toHaveText(SUGGESTED + 'Client')
  await expect(pen(page)).toBeVisible()
  expect(await meta('9001')).toMatchObject({ call_id: '9001', title: SUGGESTED, updated_by: TEAM.email })
  // Fathom's own title still finds it
  await page.getByLabel('Search calls').fill('consultation with robin')
  await expect(rows(page)).toHaveCount(1)
  await page.getByLabel('Search calls').fill('')

  // the name it has is not suggested again; spaces are tidied and Save name saves too
  await pen(page).click()
  await expect(box(page)).toHaveValue(SUGGESTED)
  await expect(d.getByRole('button', { name: /^Use: / })).toHaveCount(0)
  await box(page).fill('  Robin’s   kickoff  ')
  await d.getByRole('button', { name: 'Save name' }).click()
  await expect(toasts(page)).toContainText('Renamed to Robin’s kickoff.')
  await expect(d.getByRole('heading', { level: 2 })).toHaveText('Robin’s kickoffClient')
  expect((await meta('9001'))?.title).toBe('Robin’s kickoff')

  // empty goes back to Fathom's title; the other details of the call stay
  await pen(page).click()
  await box(page).fill('')
  await page.keyboard.press('Enter')
  await expect(toasts(page)).toContainText('Back to Fathom’s title.')
  await expect(d.getByRole('heading', { level: 2 })).toHaveText('Discovery consultation with RobinClient')
  await expect(row(page, '9001').locator('b')).toHaveText('Discovery consultation with RobinClient')
  expect((await meta('9001'))?.title).toBeNull()
})

test('the suggested name uses the team’s call types and, with no client, the people on the call', async ({ page }) => {
  await stubSeed({
    ai_settings: [...F().ai_settings.filter((r) => r.key !== 'call_type_names'), { key: 'call_type_names', value: { discovery: 'Deep dive' } }],
  })
  await signIn(page, '/calls?call=9001')
  await pen(page).click()
  await expect(detail(page).getByRole('button', { name: /^Use: / })).toHaveText('Use: Deep dive · Sample Peak Partners · Nov 4, 2026')
  await page.keyboard.press('Escape')

  // the team's own call: no client folder, so who was on it; no type yet reads Meeting
  await row(page, '9003').click()
  await expect(detail(page).getByRole('heading', { level: 2 })).toHaveText('Team sync')
  await pen(page).click()
  await expect(box(page)).toHaveValue('Team sync')
  await expect(detail(page).getByRole('button', { name: /^Use: / })).toHaveText('Use: Meeting · QA · Oct 25, 2026')
  await page.keyboard.press('Escape')

  // a call the team already named keeps its other details when it is renamed
  await row(page, '9002').click()
  await expect(detail(page).getByRole('heading', { level: 2 })).toHaveText('Intro call with RobinClient')
  await pen(page).click()
  const use = detail(page).getByRole('button', { name: /^Use: / })
  await expect(use).toHaveText('Use: Sales call · Sample Peak Partners · Oct 20, 2026')
  await use.click()
  await detail(page).getByRole('button', { name: 'Save name' }).click()
  await expect(toasts(page)).toContainText('Renamed to Sales call · Sample Peak Partners · Oct 20, 2026.')
  expect(await meta('9002')).toMatchObject({
    title: 'Sales call · Sample Peak Partners · Oct 20, 2026', lead_email: 'robin.sample@example.com', lead_stage: 'research', meeting_type: 'sales',
    updated_by: TEAM.email,
  })
})

test('a name that cannot be saved says why and keeps the box open', async ({ page }) => {
  await stubSeed({ __refuse: [{ table: 'call_meta', col: 'call_id', value: '9001' }] })
  await signIn(page, '/calls?call=9001')
  await pen(page).click()
  await box(page).fill('A name the database turns away')
  await page.keyboard.press('Enter')
  await expect(detail(page).getByRole('alert')).toContainText('Could not save: ')
  await expect(box(page)).toHaveValue('A name the database turns away')
  await expect(box(page)).toBeEnabled()
  expect(await meta('9001')).toBeUndefined()
})

test('the team’s name shows wherever the call is listed: Calls, Tasks, a lead’s Calls tab and its workspace', async ({ page }) => {
  await stubSeed({ call_meta: [...F().call_meta, { call_id: '9001', title: 'Kickoff with Robin', updated_by: TEAM.email, updated_at: '2026-11-05T10:00:00Z' }] })
  await signIn(page, '/calls')
  await expect(row(page, '9001').locator('b')).toHaveText('Kickoff with RobinClient')
  await expect(detail(page).getByRole('heading', { level: 2 })).toHaveText('Kickoff with RobinClient')
  // Use as content source carries the team's name
  await expect(detail(page).getByRole('link', { name: '✎ Use as content source' })).toHaveAttribute('href', /title=Kickoff\+with\+Robin/)

  await page.goto('/tasks')
  await expect(page.locator('[data-testid="task-card"][data-id="9001"]').getByRole('heading', { level: 3 })).toContainText('Kickoff with Robin')

  await page.goto(`/lead-pipeline/${ROBIN}?tab=calls`)
  const list = page.getByTestId('lead-calls').locator('li')
  await expect(list).toHaveCount(2)
  await expect(list.nth(0)).toContainText('Kickoff with Robin')
  await expect(list.nth(1)).toContainText('Intro call with Robin')

  await page.goto(`/lead-pipeline/${ROBIN}?tab=files&ws=calls`)
  await expect(page.getByTestId('ws-item').filter({ hasText: 'Kickoff with Robin' })).toHaveCount(1)
})

test('Open client folder: the lead’s Files tab on its Calls view, by the lead it is filed under or the lead its people match', async ({ page }) => {
  await signIn(page, '/calls?call=9001')
  const d = detail(page)
  // Robin is on the call (it is not filed under anyone yet)
  const open = d.getByRole('link', { name: 'Open client folder' })
  await expect(open).toHaveAttribute('href', `/lead-pipeline/${ROBIN}?tab=files&ws=calls`)
  await expect(open).toHaveAttribute('title', 'The client’s folder, with all their calls and files')
  await open.click()
  await expect(page).toHaveURL(`/lead-pipeline/${ROBIN}?tab=files&ws=calls`)
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Robin Sample')
  await expect(page.getByRole('tab', { name: /^Files/, selected: true })).toBeVisible()
  const ws = page.getByRole('tablist', { name: 'Workspace' })
  await expect(ws.getByRole('tab', { name: /^Calls/ })).toHaveAttribute('aria-selected', 'true')
  await expect(ws.getByRole('tab', { name: /^Calls/ })).toHaveText('Calls 2')
  await expect(page.getByTestId('ws-item')).toHaveCount(2)
  await expect(page.getByTestId('ws-item').first()).toContainText('Discovery consultation with Robin')

  // the workspace's own switch keeps the address in step, so a reload stays on the view
  await ws.getByRole('tab', { name: /^Files/ }).click()
  await expect(page).toHaveURL(`/lead-pipeline/${ROBIN}?tab=files`)
  await ws.getByRole('tab', { name: /^Calls/ }).click()
  await expect(page).toHaveURL(`/lead-pipeline/${ROBIN}?tab=files&ws=calls`)
  await page.reload()
  await expect(page.getByRole('tablist', { name: 'Workspace' }).getByRole('tab', { name: /^Calls/ })).toHaveAttribute('aria-selected', 'true')

  // a call filed under a lead opens that lead's folder (Pat's call was set aside for Pat)
  await page.goto('/calls?call=9004')
  await expect(detail(page).getByRole('link', { name: 'Open client folder' })).toHaveAttribute('href', `/lead-pipeline/${PAT}?tab=files&ws=calls`)
  // a plain link to a lead's Files tab still opens on Files
  await page.goto(`/lead-pipeline/${PAT}?tab=files`)
  await expect(page.getByRole('tablist', { name: 'Workspace' }).getByRole('tab', { name: /^Files/ })).toHaveAttribute('aria-selected', 'true')
})

test('Open client folder with no lead: the calls in the call’s folder, with the call left open', async ({ page }) => {
  // someone new on a call, filed by hand in a folder of its own, beside the usual calls
  const nia = {
    id: 9010, title: 'Intro with someone new', start: '2026-11-05T18:00:00Z', end: '2026-11-05T18:20:00Z', recorded_by: TEAM,
    invitees: [TEAM, { name: 'Nia New', email: 'nia@newco.example', external: true }],
  }
  await stubFathom({ connected: true, items: [nia, ...fathomCalls()] })
  await stubSeed({ call_meta: [...F().call_meta, { call_id: '9010', folder: 'Newco', updated_by: TEAM.email, updated_at: '2026-11-05T19:00:00Z' }] })
  await signIn(page, '/calls?call=9010')
  const d = detail(page)
  await expect(d.getByRole('heading', { level: 2 })).toHaveText('Intro with someone newClient')
  await expect(rows(page)).toHaveCount(5)
  await expect(d.getByRole('link', { name: 'Open client folder' })).toHaveCount(0)
  const open = d.getByRole('button', { name: 'Open client folder' })
  await expect(open).toHaveAttribute('title', 'The other calls in its folder')
  await open.click()
  await expect(toasts(page)).toContainText('Showing the calls in Newco.')
  await expect(page.getByLabel('All folders')).toHaveValue('Newco')
  await expect(rows(page)).toHaveCount(1)
  await expect(row(page, '9010')).toBeVisible()
  await expect(detail(page).getByRole('heading', { level: 2 })).toHaveText('Intro with someone newClient')
  await expect(page).toHaveURL(/call=9010/)
  // Clear shows every call again
  await page.getByRole('button', { name: 'Clear', exact: true }).click()
  await expect(rows(page)).toHaveCount(5)

  // the team's own call: its folder is the team's
  await row(page, '9003').click()
  await detail(page).getByRole('button', { name: 'Open client folder' }).click()
  await expect(toasts(page)).toContainText('Showing the calls in AI Paragon (internal).')
  await expect(rows(page)).toHaveCount(1)
  await expect(row(page, '9003')).toBeVisible()
})

test('on a phone the rename box and the call’s buttons fit', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await signIn(page, '/calls?call=9001')
  await pen(page).click()
  await expect(box(page)).toBeVisible()
  await expect(detail(page).getByRole('button', { name: 'Use: ' + SUGGESTED })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true)
  await page.keyboard.press('Escape')
  await expect(detail(page).getByRole('link', { name: 'Open client folder' })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true)
})
