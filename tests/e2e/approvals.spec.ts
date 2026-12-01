import { type Page, expect, test } from '@playwright/test'
import { leadId } from '../../src/lib/catalyst/lead-id'
import { LEGACY, TEAM, serveLogo, signIn, stubReset, stubRows, stubSeed } from './helpers'
import { CM, DR, IMG, RID, RQ, RUN1, RUN2, RUN3, RUN4, approvalRows, campaignRows, catalystRows, file, reply } from './approvals-fixtures'

// Approvals: the briefs and the Intel Tracker's replies waiting for a person, the tabs, approving several at once and
// undoing it, skipping for now, a reply's window (edit, copy, approve, reject with a reason). On the made-up rows in
// tests/e2e/approvals-fixtures.ts.

test.use({ timezoneId: 'UTC', permissions: ['clipboard-read', 'clipboard-write'] })

const ORG = 'brief:intel_tracker:intel_run_new'
const ADS = 'brief:ad_strategist:ads_run_new'
const R = (n: number) => 'reply:' + RID(n)

const tabs = (page: Page) => page.getByRole('tablist', { name: 'Filter' }).getByRole('tab')
const list = (page: Page) => page.getByTestId('approval-list').getByTestId('approval')
const row = (page: Page, key: string) => page.locator(`[data-testid="approval"][data-key="${key}"]`)
const status = (page: Page) => page.getByTestId('approvals-status')
const bulk = (page: Page) => page.getByRole('region', { name: 'Selection' })
const toast = (page: Page, text: string) => page.getByTestId('toasts').getByText(text, { exact: true })
const undo = (page: Page) => page.getByTestId('toasts').getByRole('button', { name: 'Undo' })

const draftOf = async (n: number) => (await stubRows<Record<string, unknown>>('engagement_drafts')).find((r) => r.id === RID(n))!
const said = async () =>
  (await stubRows<Record<string, unknown>>('agent_feedback')).map((f) => [f.agent, f.target_type, f.target_id, f.action, f.feedback, f.author].join(' | '))

/** A day as the page draws it in UTC: "Nov 5", with the year when it is not this year. */
function day(iso: string) {
  const d = new Date(iso)
  const year = (x: Date) => x.toLocaleDateString('en-US', { year: 'numeric', timeZone: 'UTC' })
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC', ...(year(d) !== year(new Date()) ? { year: 'numeric' as const } : {}) })
}
/** The date chip on the right of a row (v155): "Monday, November 23", with the year when it is not this year. */
function long(iso: string) {
  const d = new Date(iso)
  const year = (x: Date) => x.toLocaleDateString('en-US', { year: 'numeric', timeZone: 'UTC' })
  return d.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC', ...(year(d) !== year(new Date()) ? { year: 'numeric' as const } : {}) })
}

let rows: ReturnType<typeof approvalRows>
test.beforeEach(async ({ page }) => {
  await stubReset()
  await serveLogo(page)
  rows = approvalRows()
  await stubSeed(rows)
})

test('everything waiting: the tabs, the counts and what each row says', async ({ page }) => {
  await signIn(page, '/approvals')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Approvals')
  await expect(status(page)).toContainText('8 waiting')
  await expect(status(page)).toContainText('Nothing posts or goes live until you approve it')
  await expect(status(page).getByRole('listitem')).toHaveText(['Approve in bulk', 'Edit before approving', 'Undo anytime'])
  await expect(tabs(page)).toHaveText(['All 8', 'Briefs 2', 'Replies 6'])
  await expect(tabs(page).first()).toHaveAttribute('aria-selected', 'true')

  // the briefs first, then five of the replies, newest first
  await expect(list(page)).toHaveCount(7)
  expect(await list(page).evaluateAll((els) => els.map((e) => e.getAttribute('data-key')))).toEqual([ORG, ADS, R(1), R(2), R(3), R(4), R(5)])
  const org = row(page, ORG)
  // v155: the title alone, its day a chip on the right
  await expect(org.locator('b').first()).toHaveText('Organic brief')
  await expect(org.getByTestId('date-chip')).toHaveText(long(rows.agent_outputs[0].created_at))
  await expect(org).toContainText('Onboarding is the theme. Three firms you follow posted about slow client onboarding this week.')
  await expect(org).toContainText('From Intel Tracker')
  await expect(org).toContainText('12 posts')
  await expect(org.getByRole('link', { name: 'Review' })).toHaveAttribute('href', '/briefs?run=intel_run_new')
  await expect(org.getByRole('link', { name: 'Review' })).not.toHaveAttribute('title', 'Opens in the current dashboard')
  await expect(row(page, ADS).getByRole('link', { name: 'Review' })).toHaveAttribute('href', '/briefs?tab=ads&run=ads_run_new')
  await expect(row(page, ADS)).toContainText('Onboarding should take days, not weeks')
  await expect(row(page, ADS)).toContainText('20 days old')
  await expect(row(page, R(1)).locator('b').first()).toHaveText('Reply to Northwind Advisors')
  // v162: the product last among the tags, in its colour
  await expect(row(page, R(1))).toContainText('ReplyLinkedInPipeline' + long(rows.engagement_drafts[0].created_at))
  await expect(row(page, R(2)).locator('b').first()).toHaveText('Quote post on Sample Peak Partners')
  await expect(row(page, R(1)).getByRole('button', { name: 'Review' })).toBeVisible()

  // the sixth reply is behind the line under them; the old ones are not on All; an approved one is not here at all
  await expect(row(page, R(6))).toHaveCount(0)
  await expect(row(page, R(9))).toHaveCount(0)
  await expect(page.getByTestId('older')).toHaveCount(0)
  await page.getByRole('button', { name: '1 reply more from the Intel Tracker' }).click()
  await expect(page).toHaveURL(/\/approvals\?tab=replies$/)
  await expect(tabs(page).nth(2)).toHaveAttribute('aria-selected', 'true')
  await expect(list(page)).toHaveCount(6)
  const older = page.getByTestId('older')
  await expect(older.locator('summary')).toHaveText('Older than a week 2')
  await older.locator('summary').click()
  await expect(older).toContainText('The posts these reply to are more than a week old, so they are left out of the count.')
  await expect(older.getByTestId('approval')).toHaveCount(2)
  await expect(row(page, R(8))).toContainText('Harbor Example Group')
})

test('the tab is the address’s; one with nothing in it shows All, and the address follows', async ({ page }) => {
  await signIn(page, '/approvals?tab=briefs')
  await expect(tabs(page).nth(1)).toHaveAttribute('aria-selected', 'true')
  await expect(list(page)).toHaveCount(2)
  await tabs(page).first().click()
  await expect(page).toHaveURL(/\/approvals$/)
  await expect(list(page)).toHaveCount(7)

  await page.goto('/approvals?tab=ads')
  await expect(tabs(page).first()).toHaveAttribute('aria-selected', 'true')
  await expect(page).toHaveURL(/\/approvals$/)
})

test('approve several together, then undo them', async ({ page }) => {
  await signIn(page, '/approvals')
  await row(page, ORG).getByRole('checkbox', { name: 'Select Organic brief' }).click()
  await row(page, R(1)).getByRole('checkbox', { name: 'Select Reply to Northwind Advisors' }).click()
  await expect(row(page, R(1)).getByRole('checkbox')).toHaveAttribute('aria-checked', 'true')
  await expect(bulk(page)).toContainText('2 selected')
  await bulk(page).getByRole('button', { name: 'Approve 2' }).click()
  await expect(toast(page, 'Approved 2')).toBeVisible()
  await expect(row(page, ORG)).toHaveCount(0)
  await expect(row(page, R(1))).toHaveCount(0)
  await expect(bulk(page)).toHaveCount(0)
  await expect(status(page)).toContainText('6 waiting')
  await expect(tabs(page)).toHaveText(['All 6', 'Briefs 1', 'Replies 5'])
  expect((await draftOf(1)).status).toBe('approved')
  expect(await said()).toEqual([
    `intel_tracker | brief_approval | intel_run_new | approved | Approved in Approvals | ${TEAM.email}`,
    `intel_tracker | engagement_draft | ${RID(1)} | approved | Reviewed on the dashboard | ${TEAM.email}`,
  ])

  await undo(page).click()
  await expect(toast(page, 'Undone. They are waiting again.')).toBeVisible()
  await expect(row(page, ORG)).toBeVisible()
  await expect(row(page, R(1))).toBeVisible()
  await expect(tabs(page)).toHaveText(['All 8', 'Briefs 2', 'Replies 6'])
  expect((await draftOf(1)).status).toBe('pending')
  expect((await said()).slice(2)).toEqual([
    `intel_tracker | brief_approval | intel_run_new | reopened | Undone in Approvals | ${TEAM.email}`,
    `intel_tracker | engagement_draft | ${RID(1)} | reopened | Undone in Approvals | ${TEAM.email}`,
  ])
})

test('Select all, a tab change clears the selection, and one approved from its own button', async ({ page }) => {
  await signIn(page, '/approvals?tab=replies')
  const all = page.getByRole('button', { name: 'Select all' })
  await all.click()
  await expect(bulk(page)).toContainText('6 selected')
  await expect(all).toHaveAttribute('aria-pressed', 'true')
  await all.click()
  await expect(bulk(page)).toHaveCount(0)

  await row(page, R(3)).getByRole('checkbox').click()
  await expect(bulk(page)).toContainText('1 selected')
  await bulk(page).getByRole('button', { name: 'Clear' }).click()
  await expect(bulk(page)).toHaveCount(0)
  await row(page, R(3)).getByRole('checkbox').click()
  await tabs(page).first().click()
  await expect(bulk(page)).toHaveCount(0)

  await row(page, ADS).getByRole('button', { name: 'Approve' }).click()
  await expect(toast(page, 'Approved')).toBeVisible()
  await expect(row(page, ADS)).toHaveCount(0)
  expect(await said()).toEqual([`ad_strategist | brief_approval | ads_run_new | approved | Approved in Approvals | ${TEAM.email}`])
  await undo(page).click()
  await expect(toast(page, 'Undone. It is waiting again.')).toBeVisible()
  await expect(row(page, ADS)).toBeVisible()
})

test('skip for now: kept in this browser, in a tab of its own, and brought back; nothing is saved', async ({ page }) => {
  await signIn(page, '/approvals')
  await row(page, R(1)).getByRole('button', { name: 'Skip' }).click()
  await expect(toast(page, 'Skipped for now')).toBeVisible()
  await expect(row(page, R(1))).toHaveCount(0)
  await expect(tabs(page)).toHaveText(['All 7', 'Briefs 2', 'Replies 5', 'Skipped 1'])
  await expect(status(page)).toContainText('7 waiting')
  // five replies left, so the sixth shows on All
  await expect(row(page, R(6))).toBeVisible()
  await expect(page.getByRole('button', { name: /more from the Intel Tracker/ })).toHaveCount(0)

  await page.reload()
  await expect(tabs(page)).toHaveText(['All 7', 'Briefs 2', 'Replies 5', 'Skipped 1'])
  await tabs(page).last().click()
  await expect(page).toHaveURL(/\/approvals\?tab=skipped$/)
  await page.reload()
  await expect(tabs(page).last()).toHaveAttribute('aria-selected', 'true')
  await expect(list(page)).toHaveCount(1)
  await expect(row(page, R(1)).getByRole('checkbox')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Select all' })).toHaveCount(0)
  await row(page, R(1)).getByRole('button', { name: 'Bring back' }).click()
  await expect(tabs(page)).toHaveText(['All 8', 'Briefs 2', 'Replies 6'])
  await expect(tabs(page).first()).toHaveAttribute('aria-selected', 'true')
  await expect(page).toHaveURL(/\/approvals$/)

  // several at once, then Undo; a later skip stays on All
  await row(page, R(2)).getByRole('checkbox').click()
  await row(page, R(3)).getByRole('checkbox').click()
  await bulk(page).getByRole('button', { name: 'Skip' }).click()
  await expect(toast(page, 'Skipped 2')).toBeVisible()
  await expect(tabs(page).last()).toHaveText('Skipped 2')
  await expect(tabs(page).first()).toHaveAttribute('aria-selected', 'true')
  await undo(page).click()
  await expect(tabs(page)).toHaveText(['All 8', 'Briefs 2', 'Replies 6'])
  expect(await said()).toEqual([])
  expect((await draftOf(2)).status).toBe('pending')
})

test('a reply in its window: edit it, copy it, approve it', async ({ page }) => {
  await signIn(page, '/approvals')
  await row(page, R(1)).getByRole('button', { name: 'Review' }).click()
  const dlg = page.getByRole('dialog', { name: 'Reply to Northwind Advisors' })
  await expect(dlg.locator('p').first()).toHaveText('Reply · LinkedIn · ' + day(rows.engagement_drafts[0].created_at))
  await expect(dlg.getByRole('link', { name: 'Open the post it answers' })).toHaveAttribute('href', rows.engagement_drafts[0].source_url)
  const box = dlg.getByRole('textbox', { name: /The drafted reply/ })
  await expect(box).toHaveValue('Thanks for sharing this, Northwind Advisors. We see the same with onboarding.')
  await expect(dlg).toContainText('Approving does not post it. You copy it and post it yourself.')
  await box.fill('Good point on onboarding. We cut it to days by automating one workflow first.')
  await dlg.getByRole('button', { name: 'Copy' }).click()
  await expect(toast(page, 'Copied')).toBeVisible()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('Good point on onboarding. We cut it to days by automating one workflow first.')
  await dlg.getByRole('button', { name: 'Approve' }).click()
  await expect(dlg).toHaveCount(0)
  await expect(toast(page, 'Approved')).toBeVisible()
  await expect(row(page, R(1))).toHaveCount(0)
  const saved = await draftOf(1)
  expect([saved.status, saved.draft]).toEqual(['approved', 'Good point on onboarding. We cut it to days by automating one workflow first.'])
  expect(await said()).toEqual([`intel_tracker | engagement_draft | ${RID(1)} | approved | Reviewed on the dashboard | ${TEAM.email}`])

  // a quote post, whose link is not a web address: no link to open; Esc closes it and saves nothing
  await row(page, R(2)).getByRole('button', { name: 'Review' }).click()
  const quote = page.getByRole('dialog', { name: 'Quote post on Sample Peak Partners' })
  await expect(quote.locator('p').first()).toHaveText('Quote post · X · ' + day(rows.engagement_drafts[1].created_at))
  await expect(quote.getByRole('textbox', { name: /The drafted quote post/ })).toBeVisible()
  await expect(quote.getByRole('link')).toHaveCount(0)
  await quote.getByRole('textbox').fill('changed and closed')
  await page.keyboard.press('Escape')
  await expect(quote).toHaveCount(0)
  expect((await draftOf(2)).draft).toBe(rows.engagement_drafts[1].draft)
})

test('reject a reply with a reason, or without one; Cancel keeps it', async ({ page }) => {
  await signIn(page, '/approvals')
  const reject = async (n: number) => {
    await row(page, R(n)).getByRole('button', { name: 'Review' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Reject' }).click()
    return page.getByRole('dialog', { name: 'Why reject this reply?' })
  }
  let why = await reject(1)
  await expect(why.locator('p').first()).toHaveText('Intel Tracker · reply to Northwind Advisors')
  await expect(why.getByRole('group', { name: 'What was off?' }).getByRole('button')).toHaveText([
    'Off-voice', 'Too salesy', 'Too long', 'Too generic', 'Off-topic', 'Not worth a reply',
  ])
  await expect(why.getByRole('button', { name: 'Off-voice' })).toBeFocused()
  await why.getByRole('button', { name: 'Cancel' }).click()
  await expect(why).toHaveCount(0)
  await expect(row(page, R(1))).toBeVisible()
  expect((await draftOf(1)).status).toBe('pending')

  why = await reject(1)
  await why.getByRole('button', { name: 'Too long' }).click()
  await why.getByRole('button', { name: 'Too salesy' }).click()
  await expect(why.getByRole('button', { name: 'Too salesy' })).toHaveAttribute('aria-pressed', 'true')
  await why.getByLabel('Anything to add?').fill('Skip posts about a client loss.')
  await why.getByRole('button', { name: 'Reject' }).click()
  await expect(toast(page, 'Rejected. The reason is on AI settings, where it can become a rule the tracker follows.')).toBeVisible()
  await expect(why).toHaveCount(0)
  await expect(row(page, R(1))).toHaveCount(0)
  expect((await draftOf(1)).status).toBe('rejected')
  expect(await said()).toEqual([
    `intel_tracker | engagement_draft | ${RID(1)} | rejected | Reply: too salesy, too long. Skip posts about a client loss. | ${TEAM.email}`,
  ])

  why = await reject(3)
  await why.getByRole('button', { name: 'Reject' }).click()
  await expect(toast(page, 'Rejected.')).toBeVisible()
  expect((await draftOf(3)).status).toBe('rejected')
  expect((await said())[1]).toBe(`intel_tracker | engagement_draft | ${RID(3)} | rejected | Reviewed on the dashboard | ${TEAM.email}`)
})

test('a reply that is gone meanwhile says so, and the rest still go through', async ({ page }) => {
  await signIn(page, '/approvals')
  await row(page, R(1)).getByRole('checkbox').click()
  await row(page, R(2)).getByRole('checkbox').click()
  await stubSeed({ engagement_drafts: rows.engagement_drafts.filter((d) => d.id !== RID(2)) })
  await bulk(page).getByRole('button', { name: 'Approve 2' }).click()
  await expect(toast(page, 'Could not approve that: that reply is gone')).toBeVisible()
  await expect(toast(page, 'Approved')).toBeVisible()
  await expect(row(page, R(1))).toHaveCount(0)
  await expect(row(page, R(2))).toHaveCount(0)
  expect((await draftOf(1)).status).toBe('approved')
  expect(await said()).toHaveLength(1)
})

test('a brief decided already is not waiting; one undone is; a snapshot that reads names it', async ({ page }) => {
  const at = (s: number) => new Date(Date.now() - s * 1000).toISOString()
  await stubSeed({
    agent_feedback: [
      { id: 'f1', agent: 'ad_strategist', target_type: 'brief_approval', target_id: 'ads_run_new', action: 'approved', created_at: at(300) },
      { id: 'f2', agent: 'intel_tracker', target_type: 'brief_approval', target_id: 'intel_run_new', action: 'approved', created_at: at(300) },
      { id: 'f3', agent: 'intel_tracker', target_type: 'brief_approval', target_id: 'intel_run_new', action: 'reopened', created_at: at(200) },
    ],
    agent_outputs: [
      ...rows.agent_outputs,
      // the newest snapshot of the run does not read, so the one before it is used
      { id: 'snap-2', agent: 'intel_tracker', run_id: 'intel_run_new', created_at: at(100), snapshot: '{not json' },
      { id: 'snap-1', agent: 'intel_tracker', run_id: 'intel_run_new', created_at: at(400), snapshot: JSON.stringify({ items: [{ text: 'Onboarding — again', why: 'three posts', tag: 'Theme' }] }) },
    ],
  })
  await signIn(page, '/approvals')
  await expect(tabs(page)).toHaveText(['All 7', 'Briefs 1', 'Replies 6'])
  await expect(row(page, ADS)).toHaveCount(0)
  await expect(row(page, ORG)).toContainText('Onboarding, again. three posts')
})

test('20 at a time; nothing waiting; nothing runs off the side on a phone', async ({ page }) => {
  const now = Date.now()
  await stubSeed({ agent_outputs: [], creative_briefs: [], engagement_drafts: Array.from({ length: 25 }, (_, i) => reply(100 + i, 'Firm ' + i, (i + 1) * 60e3, now)) })
  await signIn(page, '/approvals?tab=replies')
  await expect(list(page)).toHaveCount(20)
  await page.getByRole('button', { name: 'Show 5 more of 25' }).click()
  await expect(list(page)).toHaveCount(25)
  await tabs(page).first().click()
  await expect(page.getByRole('button', { name: '20 replies more from the Intel Tracker' })).toBeVisible()

  await page.setViewportSize({ width: 390, height: 844 })
  await expect(list(page)).toHaveCount(5)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  await row(page, 'reply:' + RID(100)).getByRole('button', { name: 'Review' }).click()
  await expect(page.getByRole('dialog', { name: 'Reply to Firm 0' }).getByRole('button', { name: 'Approve' })).toBeInViewport()
  await page.keyboard.press('Escape')
  await row(page, 'reply:' + RID(100)).getByRole('checkbox').click()
  await expect(bulk(page).getByRole('button', { name: 'Approve 1' })).toBeInViewport()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)

  await stubSeed({ engagement_drafts: [] })
  await page.reload()
  await expect(status(page)).toContainText('Nothing waiting')
  await expect(page.getByTestId('approvals-empty')).toContainText('You are all caught up')
  await expect(page.getByTestId('approvals-empty')).toContainText('New briefs, ads and replies land here when the agents finish.')
  await expect(tabs(page)).toHaveText(['All 0'])
  await expect(page.getByRole('button', { name: 'Select all' })).toHaveCount(0)
})

// ---------- part B: failed requests, ad images, content drafts ----------

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64')
const AD = (run: string, v: string) => `ad:${run}:${file(run, v)}`

async function seedB(page: Page) {
  const b = campaignRows()
  await stubSeed({
    agent_outputs: [...rows.agent_outputs, ...b.campaigns, ...b.drafts],
    agent_feedback: b.adFeedback,
    funnel_packages: b.funnel_packages,
    content_requests: b.content_requests,
  })
  await page.route(IMG + '**', (route) => route.fulfill({ status: 200, contentType: 'image/png', body: PNG }))
  return b
}

test('failed requests, ad images and content drafts: their tabs, rows and where they open', async ({ page }) => {
  const b = await seedB(page)
  await signIn(page, '/approvals')
  await expect(status(page)).toContainText('16 waiting')
  await expect(tabs(page)).toHaveText(['All 16', 'Briefs 2', 'Ads 4', 'Drafts 2', 'Replies 6', 'Failed 2'])
  expect(await list(page).evaluateAll((els) => els.map((e) => e.getAttribute('data-key')))).toEqual([
    'req:' + RQ(1), 'req:' + RQ(3), ORG, ADS, AD(RUN1, 'b'), AD(RUN1, 'c'), AD(RUN2, 'a'), AD(RUN2, 'b'), 'draft:' + DR(1), 'draft:' + DR(2),
    R(1), R(2), R(3), R(4), R(5),
  ])

  // a failed request: why, and where to try again; nothing to approve here
  const failed = row(page, 'req:' + RQ(1))
  await expect(failed.locator('b').first()).toHaveText('LinkedIn post from the webinar did not finish')
  await expect(failed).toContainText('The transcript could not be read.')
  await expect(failed).toContainText('FailedContent TransformationPipeline' + long(b.content_requests[0].created_at))
  // a request that failed has no review status
  await expect(failed.getByTestId('status')).toHaveCount(0)
  // made from the team's own material: it opens on Content Transformation's Drafts, where Try again is
  await expect(failed.getByRole('link', { name: 'Review' })).toHaveAttribute('href', '/content-transformation?tab=drafts')
  await expect(failed.getByRole('checkbox')).toHaveCount(0)
  await expect(failed.getByRole('button', { name: 'Approve' })).toHaveCount(0)
  await expect(row(page, 'req:' + RQ(3)).locator('b').first()).toHaveText('A content request did not finish')
  await expect(row(page, 'req:' + RQ(2))).toHaveCount(0)

  // an ad image: its picture, the campaign's hook for it, the campaign's day and how many of its ads are approved
  const ad = row(page, AD(RUN1, 'b'))
  await expect(ad.locator('b').first()).toHaveText('Ad 2 · Onboarding Audit')
  await expect(ad).toContainText('Your first workflow, automated')
  await expect(ad).toContainText('Campaign of ' + day(b.campaigns[1].created_at))
  await expect(ad).toContainText('1 of 3 approved')
  await expect(ad.locator('img')).toHaveAttribute('src', IMG + file(RUN1, 'b'))
  await expect(ad.getByRole('link', { name: 'Review' })).toHaveAttribute('href', LEGACY + '/marketing-generation')
  await expect(ad.getByRole('checkbox', { name: 'Select Ad 2 · Onboarding Audit' })).toBeVisible()
  await expect(row(page, AD(RUN1, 'c'))).toContainText('Calm photo')
  await expect(row(page, AD(RUN2, 'a')).locator('b').first()).toHaveText('Ad 1 · Campaign')
  await expect(row(page, AD(RUN2, 'a'))).toContainText('Onboarding in days, not weeks')
  // a picture that is not a web address is left out
  await expect(row(page, AD(RUN2, 'b')).locator('img')).toHaveCount(0)
  for (const k of [AD(RUN1, 'a'), AD(RUN3, 'a'), AD(RUN4, 'a'), AD(RUN1, 'z')]) await expect(row(page, k)).toHaveCount(0)

  // a content draft: checked and approved on its own page
  const draft = row(page, 'draft:' + DR(1))
  await expect(draft.locator('b').first()).toHaveText('Why onboarding stalls')
  await expect(draft).toContainText('Most firms lose a week to onboarding.')
  await expect(draft).toContainText('Thought leadership')
  await expect(draft.getByRole('link', { name: 'Check and approve' })).toHaveAttribute('href', '/content-transformation?tab=drafts&draft=' + DR(1))
  await expect(draft.getByRole('checkbox')).toHaveCount(0)
  await expect(row(page, 'draft:' + DR(2)).locator('b').first()).toHaveText('Content draft')
  await expect(row(page, 'draft:' + DR(3))).toHaveCount(0)
})

test('approve the ads together; their tab empties and All becomes the choice; undo brings them back', async ({ page }) => {
  await seedB(page)
  await signIn(page, '/approvals?tab=ads')
  await expect(tabs(page).nth(2)).toHaveAttribute('aria-selected', 'true')
  await expect(list(page)).toHaveCount(4)
  await page.getByRole('button', { name: 'Select all' }).click()
  await expect(bulk(page)).toContainText('4 selected')
  await bulk(page).getByRole('button', { name: 'Approve 4' }).click()
  await expect(toast(page, 'Approved 4')).toBeVisible()
  await expect(tabs(page)).toHaveText(['All 12', 'Briefs 2', 'Drafts 2', 'Replies 6', 'Failed 2'])
  await expect(tabs(page).first()).toHaveAttribute('aria-selected', 'true')
  await expect(page).toHaveURL(/\/approvals$/)
  const ads = [AD(RUN1, 'b'), AD(RUN1, 'c'), AD(RUN2, 'a'), AD(RUN2, 'b')].map((k) => k.split(':').slice(2).join(':'))
  expect((await said()).slice(5)).toEqual(ads.map((f) => `low_ticket_content | ad_image_variant | ${f} | approved | Approved in Approvals | ${TEAM.email}`))

  await undo(page).click()
  await expect(toast(page, 'Undone. They are waiting again.')).toBeVisible()
  await expect(tabs(page)).toHaveText(['All 16', 'Briefs 2', 'Ads 4', 'Drafts 2', 'Replies 6', 'Failed 2'])
  // the ads are back, and the page stays on All
  await expect(tabs(page).first()).toHaveAttribute('aria-selected', 'true')
  await expect(row(page, AD(RUN2, 'b'))).toBeVisible()
  expect((await said()).slice(9)).toEqual(ads.map((f) => `low_ticket_content | ad_image_variant | ${f} | reopened | Undone in Approvals | ${TEAM.email}`))
})

test('leads waiting on their stage’s document open on their page; comments are resolved from the list, and undone', async ({ page }) => {
  const c = catalystRows()
  await stubSeed({ ...c, agent_outputs: [...rows.agent_outputs, ...c.agent_outputs] })
  const LEE = leadId({ prospect_name: 'Lee Ready', email: 'lee.ready@example.com' })
  await signIn(page, '/approvals')
  await expect(tabs(page)).toHaveText(['All 12', 'Briefs 2', 'Replies 6', 'Leads 2', 'Comments 2'])

  // a lead: what it needs next, and its page at that document; nothing to approve here. Wes is a weak fit, Dana's
  // stage document is written (so it waits for a read, below), and Max's is being written.
  await tabs(page).nth(3).click()
  await expect(page).toHaveURL(/\/approvals\?tab=leads$/)
  await expect(list(page)).toHaveCount(2)
  const lead = row(page, 'lead:lee.ready@example.com')
  await expect(lead.locator('b').first()).toHaveText('Lee Ready · Ready Example LLC')
  await expect(lead).toContainText('Next: Assessment report')
  await expect(lead).toContainText('LeadAssessment')
  await expect(lead.getByRole('checkbox')).toHaveCount(0)
  await expect(lead.getByRole('button', { name: 'Approve' })).toHaveCount(0)
  const open = lead.getByRole('link', { name: 'Open lead' })
  await expect(open).toHaveAttribute('href', `/lead-pipeline/${LEE}?tab=assessment`)
  await expect(open).not.toHaveAttribute('title', /current dashboard/)
  await open.click()
  await expect(page).toHaveURL(new RegExp(`/lead-pipeline/${LEE}\\?tab=assessment$`))
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Lee Ready')

  // the comments, newest first: who wrote each, and Open goes where it was left (the resolved one is not here)
  await page.goto('/approvals?tab=comments')
  await expect(list(page)).toHaveCount(2)
  expect(await list(page).evaluateAll((els) => els.map((e) => e.getAttribute('data-key')))).toEqual(['cmt:' + CM(1), 'cmt:' + CM(2)])
  const c1 = row(page, 'cmt:' + CM(1))
  await expect(c1.locator('b').first()).toHaveText('Comment from Erin Example')
  await expect(c1).toContainText('Ask about the custodian move before the call.')
  await expect(c1.getByRole('link', { name: 'Open' })).toHaveAttribute('href', `/lead-pipeline/${LEE}?tab=consultation`)
  const c2 = row(page, 'cmt:' + CM(2))
  await expect(c2.locator('b').first()).toHaveText('Comment from robin')
  await expect(c2.getByRole('link', { name: 'Open' })).toHaveAttribute('href', '/briefs?run=agent1_2026-11-08_0700')
  await expect(c2.getByRole('link', { name: 'Open' })).not.toHaveAttribute('title', 'Opens in the current dashboard')

  // Resolve: saved with who resolved it; Undo opens it again
  await c2.getByRole('button', { name: 'Resolve' }).click()
  await expect(toast(page, 'Comment resolved')).toBeVisible()
  await expect(row(page, 'cmt:' + CM(2))).toHaveCount(0)
  const cm = async (n: number) => (await stubRows<Record<string, unknown>>('dashboard_comments')).find((r) => r.id === CM(n))!
  expect(await cm(2)).toMatchObject({ resolved: true, resolved_by: TEAM.name })
  await undo(page).click()
  await expect(toast(page, 'Undone. It is waiting again.')).toBeVisible()
  await expect(row(page, 'cmt:' + CM(2))).toBeVisible()
  expect(await cm(2)).toMatchObject({ resolved: false, resolved_by: null })

  // several at once; the tab empties and All becomes the choice
  await page.getByRole('button', { name: 'Select all' }).click()
  await bulk(page).getByRole('button', { name: 'Approve 2' }).click()
  await expect(toast(page, '2 comments resolved')).toBeVisible()
  expect([(await cm(1)).resolved, (await cm(2)).resolved, (await cm(3)).resolved]).toEqual([true, true, true])
  await expect(tabs(page)).toHaveText(['All 10', 'Briefs 2', 'Replies 6', 'Leads 2'])
  await expect(page).toHaveURL(/\/approvals$/)
  // nothing went to agent_feedback for a comment
  expect(await said()).toEqual([])
})

test('v143: a lead’s stage document waits for a read: Review opens it, Mark reviewed saves it for the team, Undo reopens it', async ({ page }) => {
  const c = catalystRows()
  const DANA = leadId({ prospect_name: 'Dana Done', email: 'dana.done@example.com' })
  const doc = c.agent_outputs.find((o) => o.run_id === 'dana.done@example.com')!
  const before = new Date(Date.parse(doc.created_at) - 60e3).toISOString()
  // a read of an earlier version (before the document) does not count; a change asked is not a read
  const marks = [
    { id: 'm1', agent: 'meeting_prep', target_type: 'e1_document', target_id: 'dana.done@example.com:meeting_prep:review', action: 'reviewed', feedback: 'Reviewed in Approvals', author: 'x@aiparagonconsulting.com', created_at: before },
    { id: 'm2', agent: 'meeting_prep', target_type: 'e1_document', target_id: 'dana.done@example.com:meeting_prep:review', action: 'changes', feedback: 'Shorter please, and the numbers first.', author: 'x@aiparagonconsulting.com', created_at: new Date().toISOString() },
  ]
  await stubSeed({ ...c, dashboard_comments: [], agent_outputs: [...rows.agent_outputs, ...c.agent_outputs], agent_feedback: marks })
  await signIn(page, '/approvals?tab=leads')
  await expect(list(page)).toHaveCount(2)
  const dana = row(page, 'lead:dana.done@example.com:review')
  await expect(dana.locator('b').first()).toHaveText('Dana Done · Done Example Group')
  await expect(dana).toContainText('Ready for review: Client review brief')
  // v155: tagged Lead, in its colour; its status says it waits for a read
  await expect(dana).toContainText('LeadClient review')
  await expect(dana.getByTestId('status')).toHaveText(/^(New|Needs review)$/)
  await expect(row(page, 'lead:lee.ready@example.com').getByTestId('status')).toHaveCount(0)
  await expect(dana.getByRole('link', { name: 'Review' })).toHaveAttribute('href', `/lead-pipeline/${DANA}?tab=review`)
  // the waiting one has no button to approve; the written one is marked reviewed
  await expect(row(page, 'lead:lee.ready@example.com').getByRole('button', { name: 'Mark reviewed' })).toHaveCount(0)

  await dana.getByRole('button', { name: 'Mark reviewed' }).click()
  await expect(toast(page, 'Marked reviewed')).toBeVisible()
  await expect(row(page, 'lead:dana.done@example.com:review')).toHaveCount(0)
  await expect(tabs(page)).toHaveText(['All 9', 'Briefs 2', 'Replies 6', 'Leads 1'])
  const mine = async () => (await said()).slice(2)
  expect(await mine()).toEqual([`meeting_prep | e1_document | dana.done@example.com:meeting_prep:review | reviewed | Reviewed in Approvals | ${TEAM.email}`])

  // Undo: a reopened row, and it waits again
  await undo(page).click()
  await expect(toast(page, 'Undone. It is waiting again.')).toBeVisible()
  await expect(row(page, 'lead:dana.done@example.com:review')).toBeVisible()
  expect((await mine())[1]).toBe(`meeting_prep | e1_document | dana.done@example.com:meeting_prep:review | reopened | Undone in Approvals | ${TEAM.email}`)

  // Review opens the lead's page at the document
  await row(page, 'lead:dana.done@example.com:review').getByRole('link', { name: 'Review' }).click()
  await expect(page).toHaveURL(new RegExp(`/lead-pipeline/${DANA}\\?tab=review$`))
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Dana Done')

  // marked reviewed again, it stays out after a reload; a new version of the document would bring it back
  await page.goto('/approvals?tab=leads')
  await row(page, 'lead:dana.done@example.com:review').getByRole('checkbox').check()
  await bulk(page).getByRole('button', { name: 'Approve 1' }).click()
  await expect(toast(page, 'Marked reviewed')).toBeVisible()
  await page.reload()
  await expect(row(page, 'lead:lee.ready@example.com')).toBeVisible()
  await expect(row(page, 'lead:dana.done@example.com:review')).toHaveCount(0)
})

test('v155: the day a chip on the right, each kind in its colour, and New, Needs review or Under review', async ({ page }) => {
  await stubSeed({ ai_settings: [{ key: 'review_seen', value: { [R(3)]: { by: 'erica', at: rows.engagement_drafts[0].created_at } } }] })
  await signIn(page, '/approvals')
  const org = row(page, ORG)
  const chip = org.getByTestId('date-chip')
  const at = rows.agent_outputs[0].created_at
  const time = new Date(at).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'UTC' })
  await expect(chip).toHaveAttribute('title', long(at) + ', ' + time)
  // the kind first, in its own colour: brief blue, reply purple
  await expect(org.locator('[data-kind]')).toHaveText('Brief')
  await expect(org.locator('[data-kind]')).toHaveAttribute('data-kind', 'brief')
  await expect(org.locator('[data-kind]')).toHaveClass(/bg-info-soft/)
  await expect(row(page, R(1)).locator('[data-kind]')).toHaveClass(/bg-purple-soft/)
  // two days old and nobody has opened it; an hour old; opened by Erica
  await expect(org.getByTestId('status')).toHaveText('Needs review')
  await expect(org.getByTestId('status')).toHaveAttribute('title', 'Nobody has opened it yet.')
  await expect(row(page, R(1)).getByTestId('status')).toHaveText('New')
  await expect(row(page, R(1)).getByTestId('status')).toHaveAttribute('title', 'Came in ' + long(rows.engagement_drafts[0].created_at) + '. Nobody has opened it yet.')
  await expect(row(page, R(3)).getByTestId('status')).toHaveText('Under review')
  await expect(row(page, R(3)).getByTestId('status')).toHaveAttribute('title', /^Opened by erica on .+ at \d{1,2}:\d{2} [AP]M$/)

  // Review opens it and tells the team, once in six hours per person
  await row(page, R(2)).getByRole('button', { name: 'Review' }).click()
  await expect(page.getByRole('dialog', { name: 'Quote post on Sample Peak Partners' })).toBeVisible()
  await expect(row(page, R(2)).getByTestId('status')).toHaveText('Under review')
  const seen = async () => ((await stubRows<{ key: string; value: Record<string, { by: string }> }>('ai_settings')).find((x) => x.key === 'review_seen')?.value ?? {})
  await expect.poll(async () => (await seen())[R(2)]?.by).toBe(TEAM.name)
  expect(Object.keys(await seen()).sort()).toEqual([R(2), R(3)].sort())
  await page.keyboard.press('Escape')
  await page.reload()
  await expect(row(page, R(2)).getByTestId('status')).toHaveAttribute('title', new RegExp('^Opened by ' + TEAM.name + ' on '))
})

test('a comment approved with something else says Approved', async ({ page }) => {
  const c = catalystRows()
  await stubSeed({ dashboard_comments: c.dashboard_comments })
  await signIn(page, '/approvals')
  await row(page, ORG).getByRole('checkbox').check()
  await row(page, 'cmt:' + CM(1)).getByRole('checkbox').check()
  await bulk(page).getByRole('button', { name: 'Approve 2' }).click()
  await expect(toast(page, 'Approved 2')).toBeVisible()
})
