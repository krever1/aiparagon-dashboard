import { type Page, expect, test } from '@playwright/test'
import { serveLogo, signIn, stubFathom, stubReset, stubSeed } from './helpers'
import { RID, approvalRows } from './approvals-fixtures'
import { contentRows } from './content-fixtures'

// More colour, less grey (v162): the chips and tags that mean something are in their meaning's colour, the same on
// every page (products, statuses, stages, call types), and every one of them reads 4.5:1 or more.

test.use({ timezoneId: 'UTC' })

const H = 36e5
const D = 864e5
const NOW = Date.now()
const at = (ms: number) => new Date(NOW - ms).toISOString()

/** Every chip with a tone on the page reads 4.5:1 or more on its own background. */
async function chipsReadWell(page: Page, scope = '#main') {
  const worst = await page.locator(scope).evaluate((root) => {
    const rgb = (s: string) => (s.match(/[\d.]+/g) ?? []).map(Number)
    const lum = ([r, g, b]: number[]) => {
      const f = (c: number) => ((c /= 255) <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
      return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b)
    }
    let min = 99
    let what = ''
    for (const el of root.querySelectorAll<HTMLElement>('[data-tone], [data-stage-color], [data-testid="status"]')) {
      if (!el.offsetParent) continue
      const bg = rgb(getComputedStyle(el).backgroundColor)
      if (bg.length === 4 && bg[3] < 0.05) continue
      // a see-through background is drawn over the white card
      const base = bg.length === 4 ? [0, 1, 2].map((i) => bg[i] * bg[3] + 255 * (1 - bg[3])) : bg
      const a = lum(rgb(getComputedStyle(el).color).slice(0, 3))
      const b = lum(base)
      const r = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
      if (r < min) {
        min = r
        what = el.textContent!.trim()
      }
    }
    return { min, what }
  })
  expect(worst.min, 'the weakest chip is “' + worst.what + '”').toBeGreaterThanOrEqual(4.5)
}

test.beforeEach(async ({ page }) => {
  await stubReset()
  await serveLogo(page)
  await stubFathom({ connected: false })
})

test('Today and Updates: each product in its colour, the stages in theirs, a running run amber', async ({ page }) => {
  await stubSeed({
    ...approvalRows(NOW),
    e1_leads: [{ email: 'ria.review@example.com', prospect_name: 'Ria Review', company_name: 'Review Example LLC', stage: 'review', updated_at: at(D) }],
    ai_settings: [
      {
        key: 'catalyst_moves',
        value: { items: [{ email: 'ria.review@example.com', name: 'Ria Review', company: 'Review Example LLC', from: 'proposal', to: 'review', at: at(2 * H), by: 'erica' }] },
      },
      { key: 'review_seen', value: { ['reply:' + RID(3)]: { by: 'erica', at: at(H) } } },
    ],
    call_outputs: [
      {
        id: '42000000-0000-4000-8000-000000000001', call_id: '8001', call_title: 'Onboarding call with Ria', status: 'done', created_at: at(2 * D),
        tasks: [{ id: 't1', text: 'Send the onboarding checklist', owner: '', due: new Date(NOW).toISOString().slice(0, 10), why: '', done: false }],
      },
    ],
    runs: [
      { run_id: 'run-1', agent: 'intel_tracker', status: 'success', started_at: at(H + 600e3), finished_at: at(H) },
      { run_id: 'run-3', agent: 'ad_strategist', status: 'running', started_at: at(10 * 60e3) },
    ],
    guide_files: [{ id: '74000000-0000-4000-8000-000000000001', file_name: 'Pricing guide.pdf', uploaded_by: 'erica', created_at: at(40 * H) }],
    hubspot_contacts: [],
    lp_signups: [],
    landing_pages: [],
    ap_prefs: [],
  })
  await signIn(page, '/today')
  // Needs your attention: the product as a chip in its colour (Catalyst blue, Pipeline green)
  const att = page.getByTestId('attention')
  await expect(att.getByTestId('att-row').filter({ hasText: 'Send the onboarding checklist' }).locator('[data-tone="info"]', { hasText: 'Catalyst' })).toBeVisible()
  await att.getByRole('button', { name: /^Approvals/ }).click()
  await expect(att.getByTestId('att-row').first().locator('[data-tone="good"]', { hasText: 'Pipeline' })).toBeVisible()
  // the updates: Catalyst blue, Pipeline green, Atlas amber; a move with its stage in the stage's own colour
  const feed = page.getByTestId('feed')
  const update = (t: string) => feed.getByTestId('update').filter({ hasText: t })
  await expect(update('Ria Review moved to Client review').locator('[data-tone="info"]', { hasText: 'Catalyst' })).toBeVisible()
  await expect(update('Ria Review moved to Client review').getByTestId('update-stage')).toHaveAttribute('data-stage-color', '#8A6BB5')
  await expect(update('Intel Tracker run finished').locator('[data-tone="good"]', { hasText: 'Pipeline' })).toBeVisible()
  await expect(update('Added to the files').locator('[data-tone="warn"]', { hasText: 'Atlas' })).toBeVisible()
  // Pipeline changes: from and to in their stages' colours (Proposal, then Client review)
  await expect(page.getByTestId('move').getByTestId('stage-chip')).toHaveText(['Proposal', 'Client review'])
  expect(await page.getByTestId('move').getByTestId('stage-chip').evaluateAll((els) => els.map((e) => e.getAttribute('data-stage-color')))).toEqual(['#2E7D5B', '#8A6BB5'])
  // a run still going is amber
  await expect(page.getByTestId('runs').getByTestId('run').filter({ hasText: 'Ad Strategist' })).toContainText('Running')
  await expect(page.getByTestId('runs').getByTestId('run').filter({ hasText: 'Ad Strategist' }).locator('.bg-warn-soft').last()).toHaveText('Running')
  // the quick start: each in its product's colour
  await expect(page.getByTestId('quick').filter({ hasText: 'Make an ad campaign' }).locator('[data-tone]')).toHaveAttribute('data-tone', 'good')
  await expect(page.getByTestId('quick').filter({ hasText: 'Run a new lead' }).locator('[data-tone]')).toHaveAttribute('data-tone', 'info')
  await chipsReadWell(page)

  // the Updates page draws its updates the same way
  await page.goto('/updates')
  const upd = page.getByTestId('feed').filter({ visible: true }).getByTestId('update').filter({ hasText: 'Ria Review moved to Client review' })
  await expect(upd.getByTestId('update-stage')).toHaveText('Client review')
  await chipsReadWell(page)
})

test('Approvals: each row’s product in its colour, Under review blue, the kinds as before', async ({ page }) => {
  await stubSeed({ ...approvalRows(NOW), ai_settings: [{ key: 'review_seen', value: { ['reply:' + RID(3)]: { by: 'erica', at: at(H) } } }] })
  await signIn(page, '/approvals')
  const row = (k: string) => page.locator(`[data-testid="approval"][data-key="${k}"]`)
  await expect(row('reply:' + RID(1)).getByTestId('prod')).toHaveText('Pipeline')
  await expect(row('reply:' + RID(1)).getByTestId('prod')).toHaveAttribute('data-tone', 'good')
  await expect(row('reply:' + RID(3)).getByTestId('status')).toHaveText('Under review')
  await expect(row('reply:' + RID(3)).getByTestId('status')).toHaveClass(/bg-info-soft/)
  await expect(row('reply:' + RID(1)).locator('[data-kind]')).toHaveClass(/bg-purple-soft/)
  await chipsReadWell(page)
})

test('Calls: each call type in its colour; the banner’s product tag blue on Catalyst’s pages', async ({ page }) => {
  await stubFathom({ connected: true })
  await signIn(page, '/calls')
  const types = page.getByRole('region', { name: 'Calls' }).locator('[data-tone]')
  await expect(types.first()).toBeVisible()
  const tones = await types.evaluateAll((els) => els.map((e) => [e.textContent, e.getAttribute('data-tone')]))
  expect(tones).toContainEqual(['Discovery', 'warn'])
  await chipsReadWell(page)
  await page.goto('/lead-pipeline')
  await expect(page.locator('[data-tone="info"]', { hasText: /^Catalyst$/ })).toBeVisible()
  // the list: each lead's stage as a chip in the stage's colour
  await page.getByRole('tab', { name: /All clients/ }).click()
  await expect(page.getByRole('table').getByTestId('stage-chip').first()).toHaveAttribute('data-stage-color', /^#[0-9A-F]{6}$/i)
  await chipsReadWell(page)
})

test('Content Transformation: a draft being written is amber, one not picked up red', async ({ page }) => {
  await stubSeed(contentRows())
  await signIn(page, '/content-transformation?tab=drafts')
  const prog = page.getByTestId('progress-row')
  await expect(prog.filter({ hasText: 'Client story: Halvern' }).locator('[data-tone]')).toHaveAttribute('data-tone', 'warn')
  await expect(prog.filter({ hasText: 'Year-end checklist' }).locator('[data-tone]')).toHaveAttribute('data-tone', 'bad')
  await chipsReadWell(page)
})

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 } })
  test('the coloured chips still fit: nothing runs off the side', async ({ page }) => {
    await stubSeed(approvalRows(NOW))
    await signIn(page, '/approvals')
    await expect(page.getByTestId('prod').first()).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
    // every row's buttons inside its row (the card hides what runs over, so the page did not scroll but Review was cut)
    const over = await page.locator('[data-testid="approval"]').evaluateAll((rows) =>
      rows.flatMap((r) => {
        const box = r.getBoundingClientRect()
        return [...r.querySelectorAll('button')]
          .filter((b) => b.getBoundingClientRect().right > box.right + 1)
          .map((b) => (b.textContent || '').trim())
      }),
    )
    expect(over).toEqual([])
  })
})
