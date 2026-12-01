import { type Page, expect, test } from '@playwright/test'
import { mdText, plusDays } from '../../src/lib/touchpoint/home'
import { LEGACY, TEAM, serveLogo, signIn, stubFathom, stubReset, stubRows, stubSeed, untilHydrated } from './helpers'
import { RID, approvalRows } from './approvals-fixtures'

// Today as Erica's homepage (v154): the greeting, four numbers, one list of what needs attention (overdue tasks, agent
// issues, the decisions, then the rest of the week), the latest updates with read and unread for each person, a quick
// start each person picks, the lead pipeline's latest moves, the agents' latest runs, and the team's own tasks. With
// v155's statuses on the decisions. On made-up rows; the page's clock is set to noon (UTC) yesterday, and the rows count
// back from it (yesterday, so that the server's own clock, which the tests cannot move, is always later).

test.use({ timezoneId: 'UTC' })

const TODAY = new Date(Date.now() - 864e5).toISOString().slice(0, 10)
const T = Date.parse(TODAY + 'T12:00:00Z')
const H = 36e5
const D = 864e5
const at = (ms: number) => new Date(T - ms).toISOString()
const USER = '00000000-0000-4000-8000-0000000000a1'
const OUT = 'Opens in the current dashboard'
const LONG = (t: number) => new Date(t).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC' })

const card = (page: Page, id: string) => page.getByTestId(id)
const rowsOf = (page: Page) => card(page, 'attention').getByTestId('att-row')
// v166: Needs your attention as a page of its own (/attention)
const pageRows = (page: Page) => card(page, 'attention-page').getByTestId('att-row')

function rows() {
  const base = approvalRows(T)
  return {
    ...base,
    e1_leads: [
      { email: 'sam.weak@example.com', prospect_name: 'Sam Weak', company_name: 'Weak Example Co', fit_rating: 'Weak', updated_at: at(D) },
      { email: 'ria.review@example.com', prospect_name: 'Ria Review', company_name: 'Review Example LLC', fit_rating: 'Strong', stage: 'review', updated_at: at(D) },
      { email: 'nia.new@example.com', prospect_name: 'Nia New', company_name: 'New Example Partners', fit_rating: 'Moderate', updated_at: at(3 * D) },
    ],
    ai_settings: [
      {
        key: 'team_tasks',
        value: {
          items: [
            { id: 'tt-1', title: 'Confirm the proposal review date', client: 'Review Example LLC', due: plusDays(TODAY, -2), notes: 'Ask about the second meeting', done: false, by: 'erica', created_at: at(4 * D), at: at(4 * D) },
            { id: 'tt-2', title: 'Draft the pilot plan', client: '', due: plusDays(TODAY, 3), notes: '', done: false, by: 'erica', created_at: at(4 * D), at: at(4 * D) },
            { id: 'tt-3', title: 'Send the welcome pack', client: 'New Example Partners', due: '', notes: '', done: false, by: 'erica', created_at: at(4 * D), at: at(4 * D) },
            { id: 'tt-4', title: 'An old one, done', client: '', due: plusDays(TODAY, -5), notes: '', done: true, by: 'erica', created_at: at(9 * D), at: at(9 * D), done_at: at(6 * D), done_by: 'erica' },
          ],
        },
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
      // Erica opened one reply an hour ago (v155)
      { key: 'review_seen', value: { ['reply:' + RID(3)]: { by: 'erica', at: at(H) } } },
    ],
    call_outputs: [
      {
        id: '42000000-0000-4000-8000-000000000001', call_id: '8001', call_title: 'Onboarding call with Ria', status: 'done', created_at: at(2 * D),
        tasks: [
          { id: 't1', text: 'Send the onboarding checklist', owner: 'QA Teammate', due: TODAY, why: '', done: false },
          { id: 't2', text: 'Book the follow-up', owner: '', due: plusDays(TODAY, -1), why: '', done: false },
          { id: 't3', text: 'Overdue for weeks', owner: '', due: plusDays(TODAY, -20), why: '', done: false },
          { id: 't4', text: 'Already done', owner: '', due: plusDays(TODAY, -1), why: '', done: true },
        ],
      },
      { id: '42000000-0000-4000-8000-000000000002', call_id: '8002', call_title: 'Pilot call with Ria', status: 'error', error: 'Claude did not answer', created_at: at(3 * H), tasks: [] },
    ],
    runs: [
      { run_id: 'run-1', agent: 'intel_tracker', status: 'success', started_at: at(H + 10 * 60e3), finished_at: at(H) },
      { run_id: 'run-2', agent: 'ad_strategist', status: 'error', started_at: at(5 * H), finished_at: at(5 * H - 60e3) },
    ],
    // seen weeks ago (not a new client) and last synced 30 hours ago (an agent issue)
    hubspot_contacts: [{ email: 'tom.becker@example.org', first_name: 'Tom', last_name: 'Becker', company: 'Halvern Example Foods', first_seen: at(20 * D), synced_at: at(30 * H) }],
    guide_files: [{ id: '74000000-0000-4000-8000-000000000001', file_name: 'Pricing guide.pdf', uploaded_by: 'erica', created_at: at(40 * H) }],
    lp_signups: [],
    landing_pages: [],
    dashboard_comments: [],
    ap_prefs: [],
  }
}

test.beforeEach(async ({ page }) => {
  await stubReset()
  await serveLogo(page)
  await stubSeed(rows())
  // no Fathom: no new transcripts, so the counts are the rows above
  await stubFathom({ connected: false })
  await page.clock.install({ time: new Date(T) })
})

const ALL = [
  'Book the follow-up',
  'Confirm the proposal review date',
  'Send the onboarding checklist',
  'Ad Strategist run did not finish',
  'Post-call actions did not finish for Pilot call with Ria',
  'HubSpot contact sync needs attention',
  'Organic brief',
  'Ads brief',
  'Reply to Northwind Advisors',
  'Quote post on Sample Peak Partners',
  'Reply to Example Ridge Advisors',
  'Reply to Acme Wealth',
  'Reply to Contoso Planning',
  'Reply to Fabrikam Capital',
  'Ria Review · Review Example LLC',
  'Nia New · New Example Partners',
  'Draft the pilot plan',
  'Send the welcome pack',
]

test('the greeting, the date the US way, and the four numbers, each opening where it counts', async ({ page }) => {
  await signIn(page, '/today')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Good afternoon, QA.')
  await expect(page.getByTestId('today-date')).toHaveText('Touchpoint · ' + LONG(T))
  await expect(page.getByTestId('today-need')).toHaveText(ALL.length + ' things need your attention. Your latest updates are below.')
  await expect(page.getByRole('button', { name: 'Take the tour' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'New task' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Review approvals' })).toHaveAttribute('href', '/approvals')

  const tiles = card(page, 'tiles').getByTestId('tile')
  await expect(tiles).toHaveText([
    'Awaiting your decision10ApprovalsBriefs, ads, leads and deliverables',
    // three to-dos from the call and three of the team's own; one overdue for weeks counts here, not in the list
    'Keep work moving6Open tasks3 overdue · 1 due today',
    'Client relationships1Lead changeIn the last 7 days. See who moved',
    'Since your last visit5Unread updatesContacts, calls, files and documents',
  ])
  await expect(tiles.nth(0)).toHaveAttribute('href', '/approvals')
  await expect(tiles.nth(1)).toHaveAttribute('href', '/tasks')
  // Since your last visit shows the unread updates
  await tiles.nth(3).click()
  await expect(card(page, 'feed').getByRole('button', { name: 'Unread 5' })).toHaveAttribute('aria-pressed', 'true')
  await expect(card(page, 'feed').getByTestId('update')).toHaveCount(5)
  await tiles.nth(2).click()
  await expect(card(page, 'moves')).toBeInViewport()
})

test('Needs your attention: overdue and due today first, then agent issues, the decisions, then the rest of the week', async ({ page }) => {
  await signIn(page, '/today')
  const att = card(page, 'attention')
  await expect(att.getByTestId('att-n')).toHaveText(String(ALL.length))
  await expect(rowsOf(page)).toHaveCount(4)
  await expect(rowsOf(page).locator('b')).toHaveText(ALL.slice(0, 4))
  // v166: View all opens the whole queue as a page of its own
  const all = att.getByRole('link', { name: 'View all 18 items' })
  await expect(all).toHaveAttribute('href', '/attention')
  await untilHydrated(all)
  await all.click()
  await expect(page).toHaveURL(/\/attention$/)
  const crumb = page.getByRole('navigation', { name: 'Breadcrumb' })
  await expect(crumb).toContainText('Touchpoint')
  await expect(crumb).toContainText('Needs your attention')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Needs your attention')
  await expect(page.getByText('Your decisions, outstanding tasks and agent issues in one queue. Overdue work and blockers first, then decisions.')).toBeVisible()
  const ap = card(page, 'attention-page')
  await expect(ap.getByTestId('att-page-n')).toHaveText('18 items to address')
  await expect(pageRows(page).locator('b')).toHaveText(ALL)
  await expect(ap).toContainText('Tasks due in the next week and team tasks with no date are listed after the decisions.')
  await expect(ap).toContainText('Opening an item does not finish the work.')
  const meta = pageRows(page).getByTestId('att-meta')
  await expect(meta.nth(0)).toHaveText('Overdue · ' + mdText(plusDays(TODAY, -1)) + 'Onboarding call with RiaCatalyst')
  await expect(meta.nth(1)).toHaveText('Overdue · ' + mdText(plusDays(TODAY, -2)) + 'Review Example LLCTouchpoint')
  await expect(meta.nth(2)).toHaveText('Due todayOnboarding call with Ria · QA TeammateCatalyst')
  await expect(meta.nth(3)).toContainText('Agent issue')
  await expect(meta.nth(4)).toHaveText('Agent issueClaude did not answerCatalyst')
  await expect(meta.nth(5)).toHaveText('Agent issueLast ran 30 hours ago. It runs every 6 hours.Catalyst')
  // v162: each row's product is a chip of its own, in the product's colour
  await expect(meta.nth(0).locator('[data-tone="info"]', { hasText: 'Catalyst' })).toBeVisible()
  // the decisions: the kind first in its colour, then the status (v155)
  await expect(meta.nth(6)).toContainText('BriefNeeds review')
  await expect(meta.nth(6).locator('[data-tone]').first()).toHaveAttribute('data-tone', 'info')
  await expect(meta.nth(8)).toContainText('ReplyNew')
  await expect(meta.nth(8).locator('[data-tone]').first()).toHaveAttribute('data-tone', 'purple')
  await expect(meta.nth(8).getByTestId('status')).toHaveAttribute('title', 'Came in ' + LONG(T - H) + '. Nobody has opened it yet.')
  await expect(meta.nth(10).getByTestId('status')).toHaveText('Under review')
  await expect(meta.nth(10).getByTestId('status')).toHaveAttribute('title', /^Opened by erica on .+ at 11:00 AM$/)
  // a lead waiting on its next run has no status
  await expect(meta.nth(14)).toHaveText('LeadClient reviewCatalyst')
  await expect(meta.nth(16)).toHaveText('Due ' + mdText(plusDays(TODAY, 3)) + 'Team taskTouchpoint')
  await expect(meta.nth(17)).toHaveText('No due dateNew Example PartnersTouchpoint')

  // where each opens
  const btn = (i: number) => pageRows(page).nth(i).getByRole('link').or(pageRows(page).nth(i).getByRole('button'))
  await expect(btn(0)).toHaveAttribute('href', '/tasks')
  await expect(btn(3)).toHaveAttribute('href', '/runs')
  await expect(btn(4)).toHaveAttribute('href', '/calls?call=8002&seg=post')
  await expect(btn(5)).toHaveAttribute('href', '/hubspot')
  await expect(btn(6)).toHaveAttribute('href', '/briefs?run=intel_run_new')
  await expect(btn(8)).toHaveAttribute('href', '/approvals?tab=replies&review=' + encodeURIComponent('reply:' + RID(1)))
  await expect(btn(14)).toHaveText(/Open lead/)

  // the tabs, kept in the address
  const tab = (name: string) => ap.getByRole('group', { name: 'What needs your attention' }).getByRole('button', { name: new RegExp('^' + name) })
  await expect(ap.getByRole('group', { name: 'What needs your attention' }).getByRole('button')).toHaveText(['All18', 'Approvals10', 'Tasks5', 'Agent issues3'])
  await tab('Agent issues').click()
  await expect(page).toHaveURL(/\/attention\?tab=issues$/)
  await expect(pageRows(page).locator('b')).toHaveText(ALL.slice(3, 6))
  await tab('Tasks').click()
  await expect(pageRows(page).locator('b')).toHaveText(['Book the follow-up', 'Confirm the proposal review date', 'Send the onboarding checklist', 'Draft the pilot plan', 'Send the welcome pack'])
  // a reload keeps the page and its tab
  await page.reload()
  await expect(tab('Tasks')).toHaveAttribute('aria-pressed', 'true')
  await expect(pageRows(page)).toHaveCount(5)

  // a team task opens its own window
  await pageRows(page).nth(1).getByRole('button', { name: 'View task' }).click()
  const dlg = page.getByRole('dialog', { name: 'Task' })
  await expect(dlg.getByLabel('What needs to happen?')).toHaveValue('Confirm the proposal review date')
  await expect(dlg.getByRole('button', { name: 'Mark done' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(dlg).toHaveCount(0)

  // Today's View all on a tab opens the page on that tab
  await page.goto('/today')
  const t2 = card(page, 'attention').getByRole('group', { name: 'What needs your attention' }).getByRole('button', { name: /^Approvals/ })
  await untilHydrated(t2)
  await t2.click()
  await expect(card(page, 'attention').getByRole('link', { name: 'View all 10 items' })).toHaveAttribute('href', '/attention?tab=approvals')
})

test('Needs your attention: 30 at a time, then Show more', async ({ page }) => {
  // 35 team tasks with no date in place of the three: the rest of the queue, then these
  const rs = rows()
  const many = Array.from({ length: 35 }, (_, i) => ({ id: 'tt-m' + i, title: 'A task with no date ' + (i + 1), client: '', due: '', notes: '', done: false, by: 'erica', created_at: at(4 * D), at: at(4 * D) }))
  await stubSeed({ ai_settings: rs.ai_settings.map((x) => (x.key === 'team_tasks' ? { key: 'team_tasks', value: { items: many } } : x)) })
  await signIn(page, '/attention')
  const ap = card(page, 'attention-page')
  await expect(ap.getByTestId('att-page-n')).toHaveText('50 items to address')
  await expect(pageRows(page)).toHaveCount(30)
  await ap.getByRole('button', { name: 'Show 20 more of 50' }).click()
  await expect(pageRows(page)).toHaveCount(50)
})

test('opening a decision marks it Under review for the team (v155: review_seen)', async ({ page }) => {
  await signIn(page, '/attention')
  await pageRows(page).filter({ hasText: 'Organic brief' }).getByRole('link', { name: 'Review' }).click()
  await expect(page).toHaveURL(/\/briefs/)
  await expect
    .poll(async () => {
      const r = (await stubRows<{ key: string; value: Record<string, { by: string; at: string }> }>('ai_settings')).find((x) => x.key === 'review_seen')
      return r?.value['brief:intel_tracker:intel_run_new']?.by
    })
    .toBe('QA Teammate')
  // Erica's own mark is kept
  const seen = (await stubRows<{ key: string; value: Record<string, unknown> }>('ai_settings')).find((x) => x.key === 'review_seen')!
  expect(Object.keys(seen.value).sort()).toEqual(['brief:intel_tracker:intel_run_new', 'reply:' + RID(3)])
  // the brief's record bar says so too
  await expect(page.getByTestId('brief-bar').getByTestId('status')).toHaveText('Under review')
  await page.goto('/attention')
  await expect(pageRows(page).filter({ hasText: 'Organic brief' }).getByTestId('status')).toHaveText('Under review')
})

test('Latest updates: by day, newest first; opened or Mark all read, saved for this person only', async ({ page }) => {
  // what the current dashboard saved for this person: Today's part, and the rest of their workspace
  await stubSeed({ ap_prefs: [{ user_id: USER, prefs: { v: 1, theme: 'light', rd: { aptab: { tasks: 'all' }, v154: { base: at(7 * D), read: {} } } }, updated_at: at(D) }] })
  await signIn(page, '/today')
  const feed = card(page, 'feed')
  await expect(feed.getByTestId('feed-unread')).toHaveText('5 unread')
  const ups = feed.getByTestId('update')
  await expect(ups.locator('b')).toHaveText([
    'Intel Tracker run finished',
    'Ria Review moved to Client review',
    'Ad Strategist run did not finish',
    'Added to the files: Pricing guide.pdf',
    'Organic brief ready',
    'Organic brief ready',
    'Nia New moved to Prospect research',
  ])
  await expect(feed.getByTestId('feed-day').first()).toHaveText('Today')
  await expect(ups.nth(1)).toContainText('Review Example LLC · Proposal → Client review · by erica')
  // v162: the product in its colour, then the stage it moved to in the stage's own, then the category
  await expect(ups.nth(1)).toContainText('CatalystClient reviewLead pipeline')
  await expect(ups.nth(1)).toHaveAttribute('data-unread', 'true')
  await expect(ups.nth(1)).toHaveAttribute('href', /^\/lead-pipeline\/ria-review-[0-9a-f]{10}$/)
  await expect(ups.nth(2)).toContainText('Needs attention')
  await expect(ups.nth(3)).toHaveAttribute('href', LEGACY + '/knowledge-base')
  await expect(ups.nth(3)).toHaveAttribute('title', OUT)
  await expect(ups.nth(4)).toContainText('Needs approval')
  await expect(ups.nth(4)).toHaveAttribute('href', '/briefs?run=intel_run_new')
  await expect(feed).toContainText('9 updates in the last 30 days')
  // View all updates opens the Updates page (v161; updates.spec.ts)
  await expect(feed.getByRole('link', { name: 'View all updates' })).toHaveAttribute('href', '/updates')

  // opening one marks it read, for this person, and keeps the rest of their saved workspace
  await ups.nth(1).click()
  await expect(page).toHaveURL(/\/lead-pipeline\/ria-review-/)
  await expect
    .poll(async () => {
      const p = (await stubRows<{ user_id: string; prefs: { rd: { v154: { read: Record<string, number> } } } }>('ap_prefs'))[0]
      return Object.keys(p?.prefs.rd.v154.read ?? {})
    })
    .toEqual(['mv:' + at(2 * H) + ':ria.review@example.com'])
  const saved = (await stubRows<{ prefs: Record<string, unknown> }>('ap_prefs'))[0].prefs as { v: number; theme: string; rd: Record<string, unknown> }
  expect(saved.theme).toBe('light')
  expect(saved.rd.aptab).toEqual({ tasks: 'all' })
  await page.goto('/today')
  await expect(feed.getByTestId('feed-unread')).toHaveText('4 unread')
  await expect(feed.getByTestId('update').nth(1)).toHaveAttribute('data-unread', 'false')

  // the filters
  await feed.getByRole('button', { name: 'Unread 4' }).click()
  await expect(feed.getByTestId('update')).toHaveCount(4)
  await feed.getByRole('button', { name: 'All updates' }).click()
  await feed.getByLabel('Category').selectOption('runs')
  await expect(feed.getByTestId('update').locator('b')).toHaveText(['Intel Tracker run finished', 'Ad Strategist run did not finish'])
  await feed.getByLabel('Category').selectOption('signups')
  await expect(feed.getByTestId('feed-empty')).toHaveText('Nothing in this category in the last 30 days.')
  await feed.getByLabel('Category').selectOption('')

  // Mark all read
  await feed.getByRole('button', { name: 'Mark all read' }).click()
  await expect(feed.getByTestId('feed-unread')).toHaveText('0 unread')
  await expect(card(page, 'tiles').getByTestId('tile').nth(3)).toContainText('0Unread updates')
  await expect
    .poll(async () => {
      const p = (await stubRows<{ prefs: { rd: { v154: { base: string; read: Record<string, number> } } } }>('ap_prefs'))[0]
      return [Date.parse(p.prefs.rd.v154.base) >= T, Object.keys(p.prefs.rd.v154.read).length]
    })
    .toEqual([true, 0])
  await page.reload()
  await expect(feed.getByTestId('feed-unread')).toHaveText('0 unread')
  expect(((await stubRows<{ prefs: { theme: string } }>('ap_prefs'))[0].prefs).theme).toBe('light')
})

test('Quick start: the usual four, Customize up to six, saved for this person', async ({ page }) => {
  await signIn(page, '/today')
  const quick = card(page, 'quick-start')
  const items = quick.getByTestId('quick')
  await expect(items).toHaveText([
    'Run a new leadCatalyst · Lead pipeline',
    'Run a deliverableCatalyst · Client documents',
    'Make an ad campaignPipeline · Marketing Generation',
    'Add a client documentCatalyst · Client files',
  ])
  await expect(items.nth(0)).toHaveAttribute('href', '/lead-pipeline?run=new')
  await expect(items.nth(2)).toHaveAttribute('href', LEGACY + '/marketing-generation')
  await expect(items.nth(2)).toHaveAttribute('title', OUT)

  await quick.getByRole('button', { name: 'Customize quick start' }).click()
  for (const c of await quick.getByRole('checkbox').all()) await c.check()
  await quick.getByRole('button', { name: 'Save' }).click()
  await expect(quick.getByTestId('quick-msg')).toHaveText('Pick up to 6.')
  for (const c of await quick.getByRole('checkbox').all()) await c.uncheck()
  await quick.getByRole('button', { name: 'Save' }).click()
  await expect(quick.getByTestId('quick-msg')).toHaveText('Pick at least one.')
  await quick.getByRole('checkbox', { name: 'Log a result' }).check()
  await quick.getByRole('checkbox', { name: 'New task' }).check()
  await quick.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByText('Quick start saved')).toBeVisible()
  // in the list's order
  await expect(items).toHaveText(['New taskTouchpoint · Tasks', 'Log a resultPipeline · Ad Testing'])
  await expect(items.nth(1)).toHaveAttribute('href', '/ad-testing?tab=results&log=1')
  await expect
    .poll(async () => (await stubRows<{ prefs: { rd: { v154: { quick?: string[] } } } }>('ap_prefs'))[0]?.prefs.rd.v154.quick)
    .toEqual(['task', 'result'])
  await page.reload()
  await expect(items).toHaveCount(2)
  await items.nth(0).click()
  await expect(page.getByRole('dialog', { name: 'New task' })).toBeVisible()
  await page.keyboard.press('Escape')

  await quick.getByRole('button', { name: 'Customize quick start' }).click()
  await quick.getByRole('button', { name: 'Use the usual ones' }).click()
  await expect(items).toHaveCount(4)
  await expect.poll(async () => 'quick' in ((await stubRows<{ prefs: { rd: { v154: object } } }>('ap_prefs'))[0]?.prefs.rd.v154 ?? { quick: 1 })).toBe(false)
})

test('New task: saved for the team, on Today and on Tasks; done with Undo, then deleted', async ({ page }) => {
  await signIn(page, '/today')
  await page.getByRole('button', { name: 'New task' }).click()
  const dlg = page.getByRole('dialog', { name: 'New task' })
  await expect(dlg.getByLabel('What needs to happen?')).toBeFocused()
  // due tomorrow unless changed
  await expect(dlg.getByLabel(/^Due date/)).toHaveValue(plusDays(TODAY, 1))
  await dlg.getByLabel('What needs to happen?').fill('Hi')
  await dlg.getByRole('button', { name: 'Create task' }).click()
  await expect(dlg.getByTestId('task-msg')).toHaveText('Say what needs to happen, in a few words.')
  await dlg.getByLabel('What needs to happen?').fill('Call Ria about the pilot')
  await dlg.getByLabel(/^Client or workspace/).fill('Review Example LLC')
  await dlg.getByLabel(/^Due date/).fill(TODAY)
  await dlg.getByLabel(/^Notes/).fill('She asked for a call this week')
  await dlg.getByRole('button', { name: 'Create task' }).click()
  await expect(dlg).toHaveCount(0)
  await expect(page.getByText('Task created')).toBeVisible()
  // the team's row, newest first, with who and when, the others kept
  const items = async () => (await stubRows<{ key: string; value: { items: Record<string, unknown>[] } }>('ai_settings')).find((x) => x.key === 'team_tasks')!.value.items
  const first = (await items())[0]
  expect(first).toMatchObject({ title: 'Call Ria about the pilot', client: 'Review Example LLC', due: TODAY, notes: 'She asked for a call this week', done: false, by: TEAM.name })
  expect(String(first.id)).toMatch(/^tt-/)
  expect((await items()).length).toBe(5)
  // on Today, due today
  await expect(rowsOf(page).filter({ hasText: 'Call Ria about the pilot' }).getByTestId('att-meta')).toHaveText('Due todayReview Example LLCTouchpoint')
  await expect(card(page, 'tiles').getByTestId('tile').nth(1)).toContainText('7Open tasks3 overdue · 2 due today')

  // on Tasks: in All tasks (v166), and in By call above the post-call to-dos
  await page.goto('/tasks')
  await expect(card(page, 'all-tasks').getByTestId('task-row').filter({ hasText: 'Call Ria about the pilot' }).getByTestId('task-meta')).toHaveText(
    'Due todayReview Example LLC · Touchpoint',
  )
  const byCall = page.getByRole('tablist', { name: 'Show tasks' }).getByRole('tab', { name: 'By call' })
  await untilHydrated(byCall)
  await byCall.click()
  const tt = card(page, 'team-tasks')
  await expect(tt.getByRole('heading')).toHaveText('Team tasks 4 open')
  await expect(tt.getByTestId('team-task').filter({ visible: true }).locator('b')).toHaveText(['Call Ria about the pilot', 'Confirm the proposal review date', 'Draft the pilot plan', 'Send the welcome pack'])
  await expect(tt.getByTestId('team-task').nth(1)).toContainText('Review Example LLC · Overdue · ' + mdText(plusDays(TODAY, -2)) + ' · Ask about the second meeting')
  await expect(tt).toContainText('1 done task')
  // a done task moves under its fold, so the box is clicked, not checked
  await tt.getByRole('checkbox', { name: 'Done: Call Ria about the pilot' }).click()
  await expect(page.getByText('Task done')).toBeVisible()
  await expect(tt.getByRole('heading')).toHaveText('Team tasks 3 open')
  await expect.poll(async () => (await items())[0]).toMatchObject({ done: true, done_by: TEAM.name })
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(page.getByText('Task open again')).toBeVisible()
  await expect.poll(async () => (await items())[0]).toMatchObject({ done: false, done_by: null, done_at: null })
  await expect(tt.getByRole('heading')).toHaveText('Team tasks 4 open')

  // a task's own window: change it, then delete it (it asks once more)
  await tt.getByTestId('team-task').filter({ hasText: 'Draft the pilot plan' }).getByRole('button', { name: 'Open' }).click()
  const w = page.getByRole('dialog', { name: 'Task' })
  await w.getByLabel('What needs to happen?').fill('Draft the pilot plan for Nia')
  await w.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByText('Task saved')).toBeVisible()
  await expect.poll(async () => (await items()).find((x) => x.id === 'tt-2')).toMatchObject({ title: 'Draft the pilot plan for Nia', edited_by: TEAM.name })
  await tt.getByTestId('team-task').filter({ hasText: 'Draft the pilot plan for Nia' }).getByRole('button', { name: 'Open' }).click()
  await w.getByRole('button', { name: 'Delete' }).click()
  await w.getByRole('button', { name: 'Delete it for the team?' }).click()
  await expect(page.getByText('Task deleted')).toBeVisible()
  await expect.poll(async () => (await items()).map((x) => x.id)).not.toContain('tt-2')
  await expect(tt.getByTestId('team-task').filter({ visible: true }).locator('b')).toHaveText(['Call Ria about the pilot', 'Confirm the proposal review date', 'Send the welcome pack'])
})

test('Run a deliverable and Add a client document start from Today', async ({ page }) => {
  await signIn(page, '/today')
  const quick = card(page, 'quick-start')
  await quick.getByRole('button', { name: /^Run a deliverable/ }).click()
  const d = page.getByRole('dialog', { name: 'Run a deliverable' })
  // the clients by name (the weak fit too: it is still on the Lead pipeline)
  // a label that wraps a select is named with its option too: the selects by their place
  const client = d.getByRole('combobox').nth(0)
  const docSel = d.getByRole('combobox').nth(1)
  await expect(client.locator('option')).toHaveText(['Nia New · New Example Partners', 'Ria Review · Review Example LLC', 'Sam Weak · Weak Example Co'])
  await expect(docSel.locator('option').last()).toHaveText('Meeting recap and next steps · Canvas')
  await docSel.selectOption({ label: 'Meeting recap and next steps · Canvas' })
  await expect(d.getByTestId('recap-note')).toBeVisible()
  // Make a deliverable opens on Deliverables here, with the client picked (Canvas moved on Dec 1)
  await expect(d.getByRole('link', { name: 'Continue' })).toHaveAttribute('href', /^\/deliverables\?make=1&lead=nia-new-[0-9a-f]{10}$/)
  await client.selectOption({ label: 'Ria Review · Review Example LLC' })
  await docSel.selectOption({ index: 2 })
  await d.getByRole('button', { name: 'Continue' }).click()
  // the board's run question, without a move
  await expect(page.getByRole('dialog', { name: /^Run the assessment report for Ria Review\?$/ })).toBeVisible()
  await page.keyboard.press('Escape')

  await quick.getByRole('button', { name: /^Add a client document/ }).click()
  const a = page.getByRole('dialog', { name: 'Add a client document' })
  await a.getByRole('combobox').selectOption({ label: 'Nia New · New Example Partners' })
  await a.getByRole('button', { name: 'Continue' }).click()
  await expect(page).toHaveURL(/\/lead-pipeline\/nia-new-[0-9a-f]{10}\?tab=files/)
  await expect(page.getByRole('dialog', { name: 'Add a client file' })).toBeVisible()
  await page.keyboard.press('Escape')
  // closing it takes the ask out of the address
  await expect(page).not.toHaveURL(/upload=1/)
})

test('Pipeline changes and recent agent runs', async ({ page }) => {
  await signIn(page, '/today')
  const moves = card(page, 'moves')
  await expect(moves.getByTestId('move')).toHaveText(['RRRia ReviewReview Example LLCProposal→Client review2 hr ago', 'NNNia NewNew Example PartnersProspect research10 days ago'])
  await expect(moves.getByTestId('move').first()).toHaveAttribute('href', /^\/lead-pipeline\/ria-review-/)
  await expect(moves.getByRole('link', { name: 'Open lead pipeline' })).toHaveAttribute('href', '/lead-pipeline')

  const runs = card(page, 'runs').getByTestId('run')
  await expect(runs).toHaveText([
    /^Intel Tracker.+ · Wrote the organic briefDone$/,
    /^Post-call actions.+ · Review and try againNeeds attention$/,
    /^Ad Strategist.+ · Review and try againNeeds attention$/,
    /^Post-call actions.+ · Onboarding call with Ria · 4 tasksDone$/,
  ])
  await expect(card(page, 'runs').getByTestId('run-counts')).toHaveText('2 completed · 0 running · 2 need attention')
  await expect(runs.nth(1)).toHaveAttribute('href', '/calls?call=8002&seg=post')
  // v166: All runs opens Agent runs
  await expect(card(page, 'runs').getByRole('link', { name: 'All runs' })).toHaveAttribute('href', '/agent-runs')
})

test('Agent runs: every run, its status and where its output is; the tabs; Run an agent', async ({ page }) => {
  await signIn(page, '/today')
  const allRuns = card(page, 'runs').getByRole('link', { name: 'All runs' })
  await untilHydrated(allRuns)
  await allRuns.click()
  await expect(page).toHaveURL(/\/agent-runs$/)
  const crumb = page.getByRole('navigation', { name: 'Breadcrumb' })
  await expect(crumb).toContainText('Touchpoint')
  await expect(crumb).toContainText('Agent runs')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Agent runs')
  await expect(page.getByTestId('runs-status')).toContainText('3 need attention · 0 running')
  await expect(page.getByTestId('runs-status')).toContainText('Each run links to the item it made.')
  const list = card(page, 'runs-list')
  const runs = list.getByTestId('run')
  await expect(runs).toHaveText([
    /^Intel Tracker.+ · Wrote the organic briefDone$/,
    /^Post-call actions.+ · Did not finish for Pilot call with Ria\. Review and try againNeeds attention$/,
    /^Ad Strategist.+ · Did not finish\. Review and try againNeeds attention$/,
    /^HubSpot contact sync.+ · Last ran 30 hours ago\. It runs every 6 hours\. Review and retryNeeds attention$/,
    /^Post-call actions.+ · Onboarding call with Ria · 4 tasksDone$/,
  ])
  await expect(runs.nth(0)).toHaveAttribute('href', '/intel-tracker')
  await expect(runs.nth(2)).toHaveAttribute('href', '/runs')
  await expect(runs.nth(3)).toHaveAttribute('href', '/hubspot')
  const tabs = list.getByRole('group', { name: 'Which runs' }).getByRole('button')
  await expect(tabs).toHaveText(['All5', 'Needs attention3', 'Running0', 'Done2'])
  await tabs.nth(1).click()
  await expect(page).toHaveURL(/\/agent-runs\?tab=attention$/)
  await expect(runs).toHaveCount(3)
  await tabs.nth(2).click()
  await expect(list).toContainText('Nothing is running right now.')
  await expect(list.getByRole('link', { name: 'Runs & uploads' })).toHaveAttribute('href', '/runs')

  // Run an agent lists the agents, each opening its own run window or page
  await page.getByRole('button', { name: 'Run an agent' }).click()
  const dlg = page.getByRole('dialog', { name: 'Run an agent' })
  await expect(dlg.getByTestId('run-agents').locator('b')).toHaveText(['Intel Tracker', 'Ad Strategist', 'Catalyst: a new lead', 'Catalyst: a client document', 'Meeting recap', 'Strategy read'])
  await expect(dlg.getByRole('link', { name: /^Catalyst: a new lead/ })).toHaveAttribute('href', '/lead-pipeline?run=new')
  await expect(dlg.getByRole('link', { name: /^Meeting recap/ })).toHaveAttribute('href', '/deliverables?make=1')
  await expect(dlg.getByRole('link', { name: /^Strategy read/ })).toHaveAttribute('href', '/ad-testing')
  await dlg.getByRole('button', { name: /^Catalyst: a client document/ }).click()
  await expect(page.getByRole('dialog', { name: 'Run a deliverable' })).toBeVisible()
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Run an agent' }).click()
  await dlg.getByRole('link', { name: /^Intel Tracker/ }).click()
  // the Intel Tracker opens with its Run now window, and the address drops the ask
  await expect(page).toHaveURL(/\/intel-tracker$/)
  await expect(page.getByRole('dialog', { name: 'Run now with new names' })).toBeVisible()
  await page.keyboard.press('Escape')
  // and the Ad Strategist with its own
  await page.goto('/agent-runs')
  const again = page.getByRole('button', { name: 'Run an agent' })
  await untilHydrated(again)
  await again.click()
  await page.getByRole('dialog', { name: 'Run an agent' }).getByRole('link', { name: /^Ad Strategist/ }).click()
  await expect(page).toHaveURL(/\/ad-strategist$/)
  await expect(page.getByRole('dialog', { name: 'Run the Ad Strategist' })).toBeVisible()
})

test('what is skipped on Approvals is left out of Today, in this browser', async ({ page }) => {
  await signIn(page, '/approvals')
  await page.locator(`[data-testid="approval"][data-key="reply:${RID(1)}"]`).getByRole('button', { name: 'Skip' }).click()
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Today' }).click()
  await expect(page.getByTestId('today-need')).toHaveText(ALL.length - 1 + ' things need your attention. Your latest updates are below.')
  await expect(card(page, 'tiles').getByTestId('tile').nth(0)).toContainText('9Approvals')
})

test('Next.js keeps a page alive between visits: a link that asks again opens again', async ({ page }) => {
  await signIn(page, '/today')
  const nav = page.getByRole('navigation', { name: 'Main' })
  for (let i = 0; i < 2; i++) {
    // the Approvals tab (kept from the first visit, or picked)
    const tab = card(page, 'attention').getByRole('group', { name: 'What needs your attention' }).getByRole('button', { name: /^Approvals/ })
    await untilHydrated(tab)
    if ((await tab.getAttribute('aria-pressed')) !== 'true') await tab.click()
    await rowsOf(page).filter({ hasText: 'Reply to Northwind Advisors' }).getByRole('link').click()
    const dlg = page.getByRole('dialog', { name: 'Reply to Northwind Advisors' })
    await expect(dlg, 'visit ' + (i + 1)).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(dlg).toHaveCount(0)
    await nav.getByRole('link', { name: 'Today' }).click()
    await expect(page).toHaveURL('/today')
  }
})
