import { type Page, expect, test } from '@playwright/test'
import { dateText, dayText } from '../../src/components/ui/local-date'
import { trailWhen } from '../../src/lib/pipeline/saved'
import { TEAM, serveLogo, signIn, stubCalls, stubReset, stubRows, stubSeed } from './helpers'
import { A, LIB, RUN1, RUN1_AT, adsRows, ago, ymd } from './ads-fixtures'
import { P, RUN_A, intelRows } from './intel-fixtures'

// The current dashboard's v158: where an ad or a post came from (the Intel Tracker run before an Ad Strategist run, the
// run that found the ad, the brief copy it went into), the note on a stopped ad, the All ads columns, Save on an ad or a
// post for the whole team (ai_settings saved_items), the Saved filters, and Build a brief with the saved ads and posts.
// On the made-up rows in ads-fixtures.ts and intel-fixtures.ts.

test.use({ timezoneId: 'UTC', viewport: { width: 1440, height: 1000 } })

const toast = (page: Page, text: string) => page.getByTestId('toasts').getByText(text, { exact: true })
const panel = (page: Page) => page.getByTestId('ad-panel')
const rows = (page: Page) => page.getByTestId('ad-row')
const steps = (page: Page, name: string) => page.getByRole('list', { name }).getByTestId('trail-step')
const setting = async (key: string) => (await stubRows<{ key: string; value: Record<string, unknown> }>('ai_settings')).find((r) => r.key === key)?.value
const record = async (n: number) => (await stubRows<Record<string, unknown>>('ad_records')).find((r) => r.id === A(n))!
const hooks = async (name: string) => (await stubCalls()).filter((c) => c.path === '/webhook/' + name)
// the time the seeded brief was written, read back from the stand-in: the fixtures count back from now, so making them
// again after a minute turns over gives a minute later than the page shows (it failed CI on Dec 1: 12:43 against 12:42)
const brief1 = async () => {
  const id = adsRows().agent_outputs[0].id
  return (await stubRows<{ id: unknown; created_at: string }>('agent_outputs')).find((r) => r.id === id)!.created_at
}
const ERICA = { by: 'Erica', at: '2026-11-29T09:00:00.000Z' }

// the Intel Tracker ran twenty minutes before the newest Ad Strategist run (which it chains), and once long before
const INTEL_AT = `${ymd(2)}T13:40:00.000Z`
function adsWith(saved?: Record<string, unknown>) {
  const R = adsRows()
  return {
    ...R,
    runs: [
      ...R.runs,
      { run_id: 'agent1_before', agent: 'intel_tracker', run_date: ymd(2), started_at: `${ymd(2)}T13:30:00.000Z`, finished_at: INTEL_AT, status: 'success', stats: '{}' },
      { run_id: 'agent1_week_ago', agent: 'intel_tracker', run_date: ymd(9), started_at: ago(9), finished_at: ago(9), status: 'success', stats: '{}' },
    ],
    ai_settings: [...R.ai_settings, ...(saved ? [{ key: 'saved_items', value: saved, updated_by: 'erica@aiparagonconsulting.com', updated_at: ago(1) }] : [])],
  }
}

test.beforeEach(async ({ page }) => {
  await stubReset()
  await serveLogo(page)
  // the industry agent is asked once per browser tab; these tests leave it out
  await page.addInitScript(() => window.sessionStorage.setItem('ap.ads.indAuto', '1'))
})

test('an ad’s panel starts with where it came from: the Intel Tracker run before it, its Ad Strategist run, its brief copy', async ({ page }) => {
  await stubSeed(adsWith())
  await signIn(page, '/ad-strategist?ad=' + A(1))
  const p = panel(page)
  await expect(p.getByRole('heading', { level: 2 })).toHaveText('Your clients want proof, not promises')
  const s = steps(page, 'Where this ad came from')
  await expect(s).toHaveText([
    'Intel Tracker run' + trailWhen(INTEL_AT, 'UTC') + 'Open the run',
    'Ad Strategist run' + dayText(RUN1_AT, 'UTC') + 'See every ad it found',
    'Brief copy' + trailWhen(await brief1(), 'UTC') + 'Open the brief',
  ])
  // the steps come before everything else in the panel
  expect(
    await page.evaluate(() => {
      const t = document.querySelector('[data-testid="ad-panel"] [data-testid="trail"]')
      const k = document.querySelector('[data-testid="ad-panel"] [data-testid="ad-key"]')
      return !!t && !!k && (t.compareDocumentPosition(k) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0
    }),
  ).toBe(true)
  await expect(s.nth(0).getByRole('link')).toHaveAttribute('href', '/intel-tracker?run=agent1_before')
  await expect(s.nth(2).getByRole('link')).toHaveAttribute('href', '/briefs?tab=ads&run=' + RUN1)
  // still running: no note about the Ad Library link
  await expect(p.getByTestId('ad-gone')).toHaveCount(0)

  // the Ad Strategist run closes the panel and lists every ad it found, the other filters off
  await s.nth(1).getByRole('button').click()
  await expect(p).toHaveCount(0)
  await expect(page).toHaveURL('/ad-strategist?tab=all&run=' + RUN1)
  await expect(page.getByLabel('Ad Strategist run')).toHaveValue(RUN1)
  await expect(rows(page)).toHaveCount(5)

  // the brief copy opens that brief
  await page.goto('/ad-strategist?ad=' + A(1))
  await steps(page, 'Where this ad came from').nth(2).getByRole('link').click()
  // RUN1's brief is the newest, so the briefs page may trim its run from the address straight away: either address,
  // and the brief on screen is RUN1's
  await expect(page).toHaveURL(new RegExp('/briefs\\?tab=ads(&run=' + RUN1 + ')?$'))
  await expect(page.getByTestId('brief-bar')).toContainText('Ads brief · ' + dayText(await brief1(), 'UTC'))
})

test('an upload says Uploaded, an ad no brief used says so, and a stopped ad says its Ad Library link can open empty', async ({ page }) => {
  await stubSeed(adsWith())
  await signIn(page, '/ad-strategist?ad=' + A(7))
  await expect(panel(page).getByRole('heading', { level: 2 })).toHaveText('Paperwork in an afternoon')
  const up = steps(page, 'Where this ad came from')
  await expect(up.nth(0)).toHaveText('Uploaded' + trailWhen((await record(7)).created_at as string, 'UTC') + 'by qa.teammate')
  await expect(up.nth(0).getByRole('link')).toHaveCount(0)
  await expect(up.nth(0).getByRole('button')).toHaveCount(0)
  await expect(panel(page).getByTestId('ad-gone')).toHaveCount(0)

  // a library ad that stopped running and that no brief used
  await page.goto('/ad-strategist?ad=' + A(6))
  const p = panel(page)
  await expect(p.getByRole('heading', { level: 2 })).toHaveText('Your first workflow, automated in a week')
  const s = steps(page, 'Where this ad came from')
  await expect(s.nth(2)).toHaveText('Brief copyNot in a brief yet')
  await expect(s.nth(2).getByRole('link')).toHaveCount(0)
  await expect(p.getByTestId('ad-gone')).toHaveText('Meta stopped showing this ad, so the Ad Library link can open empty. Its picture and copy are kept here.')
  await expect(p.getByRole('link', { name: /Ad Library/ })).toHaveAttribute('href', LIB(6))

  // an Ad Strategist run with no Intel Tracker run in the 12 hours before it
  await stubSeed({ runs: adsRows().runs })
  await page.reload()
  await expect(steps(page, 'Where this ad came from').nth(0)).toHaveText('Intel Tracker runNone just before itThe Ad Strategist ran on its own')
})

test('Save on an ad: kept for the team, back in the next ads brief, the Saved filter on All ads, and taken out', async ({ page }) => {
  await stubSeed(adsWith({ ads: { [A(1)]: ERICA }, posts: { 'post-kept': ERICA } }))
  await signIn(page, '/ad-strategist?ad=' + A(6))
  const p = panel(page)
  // switched out of the next ads brief
  await expect(p).toContainText('Left out of briefs')
  const save = p.getByRole('button', { name: 'Save', exact: true })
  await expect(save).toHaveAttribute('aria-pressed', 'false')
  await expect(save).toHaveAttribute('title', 'Keep it for later, for the whole team')
  await save.click()
  await expect(toast(page, 'Saved. It goes in the next ads brief, and Build a brief offers it.')).toBeVisible()
  const saved = p.getByRole('button', { name: 'Saved', exact: true })
  await expect(saved).toHaveAttribute('aria-pressed', 'true')
  await expect(saved).toHaveAttribute('title', 'Saved for the team. Click to take it out.')
  // the setting read fresh and merged: the ad and post a teammate saved stay
  const v = (await setting('saved_items')) as { ads: Record<string, { by: string; at: string }>; posts: Record<string, unknown> }
  expect(Object.keys(v.ads).sort()).toEqual([A(1), A(6)].sort())
  expect(v.ads[A(1)]).toEqual(ERICA)
  expect(v.ads[A(6)].by).toBe(TEAM.name)
  expect(Date.now() - Date.parse(v.ads[A(6)].at)).toBeLessThan(5 * 60e3)
  expect(v.posts).toEqual({ 'post-kept': ERICA })
  // a saved ad goes back in the next ads brief
  expect((await record(6)).in_brief).toBe(true)
  await expect(p).not.toContainText('Left out of briefs')
  await page.keyboard.press('Escape')

  // All ads: Saved, with its count, in the address
  await page.goto('/ad-strategist?tab=all')
  await expect(rows(page)).toHaveCount(9)
  const chip = page.getByRole('button', { name: /Saved/ })
  await expect(chip).toHaveText('★ Saved2')
  await expect(chip).toHaveAttribute('aria-pressed', 'false')
  await chip.click()
  await expect(chip).toHaveAttribute('aria-pressed', 'true')
  await expect(rows(page)).toHaveCount(2)
  await expect(page).toHaveURL('/ad-strategist?tab=all&saved=1')
  // with the other filters
  await page.getByRole('button', { name: /^Uploaded/ }).click()
  await expect(page.getByText('Nothing matches')).toBeVisible()
  await page.getByRole('button', { name: /^All\s*\d+$/ }).click()
  await expect(rows(page)).toHaveCount(2)
  await page.reload()
  await expect(rows(page)).toHaveCount(2)
  await expect(page.getByRole('button', { name: /Saved/ })).toHaveAttribute('aria-pressed', 'true')

  // taken out again: the ad stays in the next brief
  await rows(page).getByRole('button', { name: 'Your first workflow, automated in a week', exact: true }).click()
  await panel(page).getByRole('button', { name: 'Saved', exact: true }).click()
  await expect(toast(page, 'Taken out of saved.')).toBeVisible()
  await expect(panel(page).getByRole('button', { name: 'Save', exact: true })).toHaveAttribute('aria-pressed', 'false')
  expect(Object.keys(((await setting('saved_items')) as { ads: object }).ads)).toEqual([A(1)])
  expect((await record(6)).in_brief).toBe(true)
  await page.keyboard.press('Escape')
  await expect(page.getByRole('button', { name: /Saved/ })).toHaveText('★ Saved1')
  await expect(rows(page)).toHaveCount(1)

  // nothing saved: says how to save one
  await stubSeed({ ai_settings: adsRows().ai_settings })
  await page.reload()
  await expect(page.getByText('No saved ads yet. Open an ad and press Save.')).toBeVisible()
  await page.getByRole('button', { name: 'Clear filters' }).click()
  await expect(page).toHaveURL('/ad-strategist?tab=all')
  await expect(rows(page)).toHaveCount(9)
})

test('a save that fails says why and leaves the button as it was', async ({ page }) => {
  await stubSeed({ ...adsWith(), __refuse: [{ table: 'ai_settings', col: 'key', value: 'saved_items' }] })
  await signIn(page, '/ad-strategist?ad=' + A(1))
  await panel(page).getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByTestId('toasts')).toContainText('Could not save: ')
  await expect(panel(page).getByRole('button', { name: 'Save', exact: true })).toHaveAttribute('aria-pressed', 'false')
  await expect(panel(page).getByRole('button', { name: 'Save', exact: true })).toBeEnabled()
  expect(await setting('saved_items')).toBeUndefined()
})

test('All ads: the columns and filters say Ad Strategist run and Brief copy', async ({ page }) => {
  await stubSeed(adsWith())
  await signIn(page, '/ad-strategist?tab=all')
  await expect(page.getByRole('columnheader')).toHaveText([
    'Ad', 'Source', 'Days running', 'Status', /^Score/, 'Ad Strategist run', /^Brief copy/, 'View',
  ])
  await expect(page.getByLabel('Ad Strategist run').locator('option').first()).toHaveText('Ad Strategist run: every run')
  await expect(page.getByLabel('Brief copy', { exact: true }).locator('option').first()).toHaveText('Brief copy: any')
})

test('a post’s panel: its Intel Tracker run and its brief copy, Save for the team, and Saved on the run’s posts', async ({ page }) => {
  await stubSeed(intelRows())
  await signIn(page, '/intel-tracker')
  await page.locator(`[data-testid="post"][data-id="${P(1)}"]`).getByRole('button', { name: 'Full analysis' }).click()
  const d = page.getByTestId('post-drawer')
  await expect(d.getByRole('heading', { level: 2 })).toHaveText('Show the proof, not the promise')
  const s = steps(page, 'Where this post came from')
  await expect(s).toHaveText([
    'Intel Tracker run' + trailWhen('2026-11-09T14:08:00Z', 'UTC') + 'Open the run',
    'Brief copy' + trailWhen('2026-11-09T14:08:00Z', 'UTC') + 'Open the organic brief',
  ])
  await expect(s.nth(1).getByRole('link')).toHaveAttribute('href', '/briefs?run=' + RUN_A)

  // Save: for the whole team
  await d.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(toast(page, 'Saved. Build a brief reads it.')).toBeVisible()
  await expect(d.getByRole('button', { name: 'Saved', exact: true })).toHaveAttribute('aria-pressed', 'true')
  const v = (await setting('saved_items')) as { ads: object; posts: Record<string, { by: string }> }
  // only the kind saved is written, as v158Toggle's patch did
  expect(v.ads).toBeUndefined()
  expect(Object.keys(v.posts)).toEqual([P(1)])
  expect(v.posts[P(1)].by).toBe(TEAM.name)

  // a post left out of the brief: not a click
  await page.keyboard.press('Escape')
  await page.getByTestId('intel-panel').getByRole('button', { name: 'We are hiring' }).click()
  await expect(steps(page, 'Where this post came from').nth(1)).toHaveText('Brief copyNot picked for the brief')
  await expect(steps(page, 'Where this post came from').nth(1).getByRole('link')).toHaveCount(0)
  await page.keyboard.press('Escape')

  // Saved on the run's posts, in the address
  const chip = page.getByTestId('posts-toolbar').getByRole('button', { name: /Saved/ })
  await expect(chip).toHaveText('★ Saved1')
  await chip.click()
  await expect(page.getByTestId('post')).toHaveCount(1)
  await expect(page).toHaveURL(/saved=1/)
  await page.reload()
  await expect(page.getByTestId('post')).toHaveCount(1)
  // taken out: nothing saved in this run says how to save one
  await page.getByTestId('post').getByRole('button', { name: 'Full analysis' }).click()
  await page.getByTestId('post-drawer').getByRole('button', { name: 'Saved', exact: true }).click()
  await expect(toast(page, 'Taken out of saved.')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByText('No saved posts in this run yet. Open a post and press Save.')).toBeVisible()
  await page.getByRole('button', { name: 'Clear filters' }).click()
  await expect(page.getByTestId('post')).toHaveCount(6)

  // from another tab, Open the run shows the run's posts with the post left open (v158GoIntel)
  await page.getByRole('tablist', { name: 'Intel Tracker' }).getByRole('tab', { name: /Takeaways/ }).click()
  await page.getByTestId('five').getByRole('button').first().click()
  await page.getByTestId('five-drawer').getByRole('button', { name: /Show the proof/ }).click()
  const run = steps(page, 'Where this post came from').nth(0)
  await expect(run.getByRole('link')).toHaveCount(0)
  await run.getByRole('button').click()
  await expect(page.getByRole('tablist', { name: 'Intel Tracker' }).getByRole('tab', { name: /Posts/ })).toHaveAttribute('aria-selected', 'true')
  await expect(page.getByTestId('post-drawer').getByRole('heading', { level: 2 })).toHaveText('Show the proof, not the promise')
})

test('a post opened on the briefs page: Open the run opens it on the Intel Tracker', async ({ page }) => {
  await stubSeed(intelRows())
  await signIn(page, '/briefs')
  await page.getByTestId('ev-row').filter({ hasText: 'Show the proof, not the promise' }).getByRole('button').first().click()
  const d = page.getByTestId('post-drawer')
  await expect(d.getByRole('heading', { level: 2 })).toHaveText('Show the proof, not the promise')
  const s = steps(page, 'Where this post came from')
  await expect(s.nth(0).getByRole('link')).toHaveAttribute('href', `/intel-tracker?run=${RUN_A}&post=${P(1)}`)
  // the brief copy is the brief on screen: it closes the panel
  await s.nth(1).getByRole('button').click()
  await expect(d).toHaveCount(0)

  await page.getByTestId('ev-row').filter({ hasText: 'Show the proof, not the promise' }).getByRole('button').first().click()
  await steps(page, 'Where this post came from').nth(0).getByRole('link').click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Intel Tracker')
  await expect(page.getByTestId('post-drawer').getByRole('heading', { level: 2 })).toHaveText('Show the proof, not the promise')
  // the post leaves the address once it is open, and closing it keeps it closed
  await expect(page).not.toHaveURL(/post=/)
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('post-drawer')).toHaveCount(0)
  // the panel on the briefs page closed as the link was followed, so Back finds the brief as it was
  await page.goBack()
  await expect(page.getByTestId('ev-row').first()).toBeVisible()
  await expect(page.getByTestId('post-drawer').filter({ visible: true })).toHaveCount(0)
})

test('Build a brief: the saved ads with no uploads, and the saved posts sent with the intel, marked saved', async ({ page }) => {
  const R = adsWith({ ads: { [A(1)]: ERICA, [A(4)]: { by: 'QA Teammate', at: '2026-11-30T08:00:00.000Z' } }, posts: { 'ii-saved': ERICA, 'ii-2': ERICA } })
  await stubSeed({
    ...R,
    // no uploads read yet
    ad_records: R.ad_records.filter((r) => !r.uploaded_by),
    intel_items: [
      { id: 'ii-2', summary: 'Proof wins', signal: 'Results get replies', themes: ['proof'], ad_context_value: 'high', created_at: ago(1) },
      { id: 'ii-1', summary: 'Fees asked first', signal: 'Clients ask about fees', themes: ['fees'], ad_context_value: 'high', created_at: ago(3) },
      { id: 'ii-saved', summary: 'An old post the team kept', signal: 'Kept for later', themes: ['kept'], ad_context_value: 'low', created_at: ago(60) },
    ],
  })
  await signIn(page, '/ad-strategist')
  await page.getByRole('button', { name: 'Run now' }).click()
  await page.getByRole('dialog', { name: 'Run the Ad Strategist' }).getByRole('button', { name: 'Pick ads' }).click()
  const d = page.getByRole('dialog', { name: 'Build an ad strategy from your uploads' })
  await expect(d).toContainText('No uploads read yet. The saved ads below can make a brief on their own.')
  const list = d.getByRole('list', { name: 'Saved ads' }).getByRole('listitem')
  // the newest saved first, each ticked
  await expect(list).toHaveText(['Example Ridge Advisors · The checklist advisors keep · saved', 'Northwind Advisors · Your clients want proof, not promises · saved'])
  await expect(list.nth(0).getByRole('checkbox')).toBeChecked()
  await expect(list.nth(1).getByRole('checkbox')).toBeChecked()
  await expect(d.getByTestId('brief-saved-posts')).toHaveText('The 2 posts your team saved go with it too.')
  await list.nth(0).getByRole('checkbox').uncheck()
  await d.getByRole('button', { name: 'Build the strategy' }).click()
  await expect(d.getByRole('status')).toHaveText('Strategy saved as run agent2_custom_stub. It is now the newest brief.')

  const sent = await hooks('ad-brief')
  expect(sent).toHaveLength(1)
  const body = sent[0].body as { ads: { id: string }[]; intel: unknown[]; requested_by: string }
  expect(body.requested_by).toBe(TEAM.email)
  expect(body.ads.map((a) => a.id)).toEqual([A(1)])
  // the findings asked for, then the saved posts marked saved; one both is sent once, as saved
  expect(body.intel).toEqual([
    { summary: 'Fees asked first', signal: 'Clients ask about fees', themes: ['fees'] },
    { summary: 'An old post the team kept', signal: 'Kept for later', themes: ['kept'], saved: true },
    { summary: 'Proof wins', signal: 'Results get replies', themes: ['proof'], saved: true },
  ])
})

test('Build a brief without the intel still sends the saved posts', async ({ page }) => {
  const R = adsWith({ posts: { 'ii-saved': ERICA } })
  await stubSeed({
    ...R,
    intel_items: [
      { id: 'ii-1', summary: 'Fees asked first', signal: 'Clients ask about fees', themes: ['fees'], ad_context_value: 'high', created_at: ago(3) },
      { id: 'ii-saved', summary: 'An old post the team kept', signal: 'Kept for later', themes: ['kept'], ad_context_value: 'low', created_at: ago(60) },
    ],
  })
  await signIn(page, '/ad-strategist?tab=uploads')
  await page.getByRole('button', { name: 'Build a brief from these' }).click()
  const d = page.getByRole('dialog', { name: 'Build an ad strategy from your uploads' })
  await expect(d.getByRole('list', { name: 'Saved ads' })).toHaveCount(0)
  await expect(d.getByTestId('brief-saved-posts')).toHaveText('The post your team saved goes with it too.')
  await d.getByLabel('Also use high-value intel from the last 30 days').uncheck()
  await d.getByRole('button', { name: 'Build the strategy' }).click()
  await expect(d.getByRole('status')).toContainText('Strategy saved as run agent2_custom_stub.')
  const body = (await hooks('ad-brief'))[0].body as { ads: { id: string }[]; intel: unknown[] }
  expect(body.ads.map((a) => a.id)).toEqual([A(7)])
  expect(body.intel).toEqual([{ summary: 'An old post the team kept', signal: 'Kept for later', themes: ['kept'], saved: true }])
  // an upload listed with its day
  await expect(d.getByRole('list', { name: 'Uploaded ads' }).getByRole('listitem').first()).toContainText(dateText(ago(5), 'UTC'))
})

test('on a phone the steps and Save fit the panel', async ({ page }) => {
  await stubSeed(adsWith())
  await page.setViewportSize({ width: 390, height: 844 })
  await signIn(page, '/ad-strategist?ad=' + A(1))
  await expect(steps(page, 'Where this ad came from')).toHaveCount(3)
  await expect(panel(page).getByRole('button', { name: 'Save', exact: true })).toBeVisible()
  const wide = await page.evaluate(() => {
    const d = document.querySelector('[data-testid="ad-panel"]') as HTMLElement
    return [document.documentElement.scrollWidth <= window.innerWidth + 1, d.scrollWidth <= d.clientWidth + 1]
  })
  expect(wide).toEqual([true, true])
})
