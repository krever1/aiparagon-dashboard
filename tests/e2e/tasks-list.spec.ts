import { type Page, expect, test } from '@playwright/test'
import { mdText, plusDays } from '../../src/lib/touchpoint/home'
import { serveLogo, signIn, stubFathom, stubReset, stubRows, stubSeed, untilHydrated } from './helpers'

// Tasks as one list (the current dashboard's v166, Erica's mockup): All tasks (the usual view) or By call (the page as it
// was), kept in this browser; every post-call to-do and team task in one card with a search and Open tasks, Overdue, Due
// today or Completed; ticks saved for the team; New task. On made-up rows, dated from today.

test.use({ timezoneId: 'UTC', viewport: { width: 1440, height: 900 } })

const TODAY = new Date().toISOString().slice(0, 10)
const day = (n: number) => plusDays(TODAY, n)
const H = 36e5
const at = (ms: number) => new Date(Date.now() - ms).toISOString()
const OUT = '42000000-0000-4000-8000-000000000a01'

const rows = () => ({
  call_outputs: [
    {
      id: OUT, call_id: '7101', call_title: 'Pilot call with Pat', status: 'done', created_at: at(10 * H), updated_at: at(4 * H),
      tasks: [
        { id: 'a', text: 'Send the revised scope', owner: 'Kaeser', due: day(-2), done: false },
        { id: 'b', text: 'Book the follow-up', due: day(0), done: false },
        { id: 'c', text: 'Draft the pilot plan', due: day(3), done: false },
        { id: 'd', text: 'Already done', due: day(-1), done: true },
        { id: 'e', text: 'Check the proposal numbers', due: day(-5), done: false },
      ],
    },
    // still being written: its to-dos are not listed
    { id: '42000000-0000-4000-8000-000000000a02', call_id: '7102', call_title: 'Not yet', status: 'running', created_at: at(H), tasks: [{ id: 'x', text: 'Never shown', done: false }] },
  ],
  call_meta: [],
  ai_settings: [
    {
      key: 'team_tasks',
      value: {
        items: [
          { id: 'tt1', title: 'Confirm the pilot owner', client: 'Example Ridge Advisors', due: day(-1), notes: '', done: false, by: 'erica', created_at: at(48 * H), at: at(48 * H) },
          { id: 'tt2', title: 'Add approved FAQs to the knowledge base', client: '', due: '', notes: '', done: false, by: 'erica', created_at: at(48 * H), at: at(48 * H) },
          { id: 'tt3', title: 'Send the welcome pack', client: '', due: '', notes: '', done: true, by: 'erica', created_at: at(96 * H), at: at(96 * H), done_at: at(30 * H), done_by: 'erica' },
        ],
      },
    },
  ],
})

const list = (page: Page) => page.getByTestId('all-tasks')
const taskRows = (page: Page) => list(page).getByTestId('task-row')
const sub = (page: Page) => page.getByTestId('tasks-sub')

test.beforeEach(async ({ page }) => {
  await stubReset()
  await serveLogo(page)
  await stubFathom({ connected: false })
  await stubSeed(rows())
})

test('All tasks: every to-do and team task in one list, overdue first, with when, where, who and the product', async ({ page }) => {
  await signIn(page, '/tasks')
  await expect(sub(page)).toHaveText('6 open tasks · 3 overdue · 1 due today. Clear owners and direct links to the work.')
  const tabs = page.getByRole('tablist', { name: 'Show tasks' }).getByRole('tab')
  await expect(tabs).toHaveText(['All tasks', 'By call'])
  await expect(tabs.first()).toHaveAttribute('aria-selected', 'true')
  await expect(list(page)).toBeVisible()
  await expect(page.getByTestId('task-card')).toHaveCount(1)
  await expect(page.getByTestId('task-card')).toBeHidden()
  await expect(taskRows(page).locator('b')).toHaveText([
    'Check the proposal numbers', 'Send the revised scope', 'Confirm the pilot owner', 'Book the follow-up', 'Draft the pilot plan', 'Add approved FAQs to the knowledge base',
  ])
  const meta = taskRows(page).getByTestId('task-meta')
  await expect(meta.nth(0)).toHaveText('Overdue · ' + mdText(day(-5)) + 'Pilot call with Pat · Catalyst')
  await expect(meta.nth(1)).toHaveText('Overdue · ' + mdText(day(-2)) + 'Pilot call with Pat · Kaeser · Catalyst')
  await expect(meta.nth(2)).toHaveText('Overdue · ' + mdText(day(-1)) + 'Example Ridge Advisors · Touchpoint')
  await expect(meta.nth(3)).toHaveText('Due todayPilot call with Pat · Catalyst')
  await expect(meta.nth(4)).toHaveText('Due ' + mdText(day(3)) + 'Pilot call with Pat · Catalyst')
  await expect(meta.nth(5)).toHaveText('No due dateTeam task · Touchpoint')
  // View task: a to-do opens its call's post-call actions, a team task its own window
  await expect(taskRows(page).nth(0).getByRole('link', { name: 'View task' })).toHaveAttribute('href', '/calls?call=7101&seg=post')
  await taskRows(page).nth(2).getByRole('button', { name: 'View task' }).click()
  const dlg = page.getByRole('dialog', { name: 'Task' })
  await expect(dlg.getByLabel('What needs to happen?')).toHaveValue('Confirm the pilot owner')
  await page.keyboard.press('Escape')

  // the filters, each with its count
  const which = list(page).getByRole('combobox', { name: 'Which tasks' })
  await expect(which.locator('option')).toHaveText(['Open tasks (6)', 'Overdue (3)', 'Due today (1)', 'Completed (2)'])
  await which.selectOption('over')
  await expect(taskRows(page)).toHaveCount(3)
  await which.selectOption('today')
  await expect(taskRows(page).locator('b')).toHaveText(['Book the follow-up'])
  await which.selectOption('done')
  await expect(taskRows(page).locator('b')).toHaveText(['Already done', 'Send the welcome pack'])
  await expect(taskRows(page).nth(1).getByTestId('task-meta')).toContainText('Done · ')
  await expect(taskRows(page).nth(0).getByRole('checkbox')).toBeChecked()
  await which.selectOption('open')
  const q = list(page).getByRole('searchbox', { name: 'Search tasks' })
  await q.fill('kaeser')
  await expect(taskRows(page).locator('b')).toHaveText(['Send the revised scope'])
  await expect(q).toBeFocused()
  await q.fill('nothing like this')
  await expect(list(page).getByTestId('tasks-list-empty')).toHaveText('No task matches “nothing like this”.')
  await q.fill('')

  // New task opens the team task window
  await page.getByRole('button', { name: 'New task' }).click()
  await expect(page.getByRole('dialog', { name: 'New task' })).toBeVisible()
  await page.keyboard.press('Escape')
})

test('a tick saves the to-do on its call, or the team task for the team, and the counts follow', async ({ page }) => {
  await signIn(page, '/tasks')
  const a = list(page).locator('[data-k="call:' + OUT + ':a"]')
  await untilHydrated(a.getByRole('checkbox'))
  // a ticked task leaves the open list, so the box is clicked, not checked
  await a.getByRole('checkbox', { name: 'Done: Send the revised scope' }).click()
  await expect
    .poll(async () => ((await stubRows<{ id: string; tasks: { id: string; done: boolean }[] }>('call_outputs')).find((r) => r.id === OUT)?.tasks ?? []).find((t) => t.id === 'a')?.done)
    .toBe(true)
  await expect(a).toHaveCount(0)
  await expect(sub(page)).toHaveText('5 open tasks · 2 overdue · 1 due today. Clear owners and direct links to the work.')
  await list(page).locator('[data-k="team:tt1"]').getByRole('checkbox').click()
  await expect(page.getByText('Task done')).toBeVisible()
  await expect
    .poll(async () => {
      const r = (await stubRows<{ key: string; value: { items: { id: string; done: boolean }[] } }>('ai_settings')).find((x) => x.key === 'team_tasks')
      return r?.value.items.find((x) => x.id === 'tt1')?.done
    })
    .toBe(true)
  await expect(sub(page)).toHaveText('4 open tasks · 1 overdue · 1 due today. Clear owners and direct links to the work.')
})

test('By call shows the page as it was, and the choice is kept in this browser', async ({ page }) => {
  await signIn(page, '/tasks')
  const byCall = page.getByRole('tablist', { name: 'Show tasks' }).getByRole('tab', { name: 'By call' })
  await untilHydrated(byCall)
  await byCall.click()
  await expect(byCall).toHaveAttribute('aria-selected', 'true')
  await expect(list(page)).toBeHidden()
  await expect(page.getByTestId('task-card')).toBeVisible()
  await expect(page.getByTestId('team-tasks')).toBeVisible()
  expect(await page.evaluate(() => localStorage.getItem('ap.next.tk.view'))).toBe('calls')
  await page.reload()
  await expect(page.getByTestId('task-card')).toBeVisible()
  await expect(list(page)).toBeHidden()
})

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 } })
  test('the list fits the screen', async ({ page }) => {
    await signIn(page, '/tasks')
    await expect(taskRows(page)).toHaveCount(6)
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
  })
})
