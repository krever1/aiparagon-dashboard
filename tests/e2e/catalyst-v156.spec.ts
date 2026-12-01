import { type Page, expect, test } from '@playwright/test'
import { fixtures } from '../stub/fixtures.mjs'
import { leadId } from '../../src/lib/catalyst/lead-id'
import { TEAM, serveLogo, signIn, stubReset, stubRows, stubSeed } from './helpers'

// The current dashboard's v156 (Erica's notes of Nov 29 on Catalyst): the Overview's Client 360 (every client by when
// it last changed, its stage in its colour, Last updated with the full date, View client profile), the Lead pipeline's
// two tabs (dashboard-v156's tabs, catalyst.spec.ts), a stage renamed on the board with ✎, Edit stages' handle, and
// v154's move log. Made-up leads from tests/stub/fixtures.mjs.

test.use({ timezoneId: 'UTC', viewport: { width: 1440, height: 900 } })

test.beforeEach(async ({ page }) => {
  await stubReset()
  await serveLogo(page)
})

const F = () => fixtures() as unknown as { e1_leads: Record<string, unknown>[]; agent_outputs: Record<string, unknown>[]; ai_settings: Record<string, unknown>[] }
const toasts = (page: Page) => page.getByTestId('toasts')
const heads = (page: Page) => page.locator('[role="group"][data-s] [data-stage-name]')
const col = (page: Page, stage: string) => page.locator(`[role="group"][data-s="${stage}"]`)
const card = (page: Page, stage: string, name: string) => page.locator(`[data-s="${stage}"] [data-lead^="${name}-"]`)

async function setting<T = Record<string, unknown>>(key: string): Promise<T | undefined> {
  return (await stubRows<{ key: string; value: T }>('ai_settings')).find((r) => r.key === key)?.value
}

test('Client 360: every client, the one that changed last first, its stage, Last updated, View client profile; eight, then all', async ({ page }) => {
  await signIn(page, '/engine-1?tab=leads')
  const c360 = page.getByRole('region', { name: /Client 360/ })
  await expect(c360.getByRole('heading', { name: 'Client 360 6 total' })).toBeVisible()
  await expect(c360).toContainText('Every client, the stage they are in, and when they last changed. Open one to see everything about them.')
  const rows = c360.locator('li[data-lead]')
  // by when each last changed: its row, or its newest document (Lee's onboarding plan came after its row)
  await expect(rows.locator('b')).toHaveText([
    'Pat Example · Example Ridge Advisors', 'Robin Sample · Sample Peak Partners', 'Lee Client · Client Harbor Group',
    'Sam Synth · Synth Partners', /^Jordan Merge · /, 'Casey Review · Review Lane LLC',
  ])
  const pat = rows.first()
  await expect(pat.getByTestId('stage-chip')).toHaveText('Proposal')
  await expect(pat.getByTestId('stage-chip')).toHaveAttribute('title', 'The stage this client is in')
  await expect(pat.getByTestId('last-updated')).toHaveText('Last updated Thursday, November 5, 2026')
  await expect(rows.nth(1).getByTestId('stage-chip')).toHaveText('Kickoff call') // the team's name for the stage
  await expect(rows.nth(2).getByTestId('last-updated')).toHaveText('Last updated Tuesday, November 3, 2026')
  // no email and no "5/5 stages", and no fit pill
  await expect(c360).not.toContainText('@')
  await expect(c360).not.toContainText('stages')
  await expect(c360).not.toContainText('Strong')
  await expect(c360.getByRole('button', { name: /Show all/ })).toHaveCount(0)

  // a document written today puts its client first
  await stubSeed({
    e1_leads: [
      ...F().e1_leads,
      ...[1, 2, 3, 4].map((n) => ({
        email: `extra${n}@example.com`, prospect_name: `Extra Client ${n}`, company_name: `Extra Co ${n}`,
        created_at: '2026-09-01T10:00:00Z', updated_at: `2026-09-0${n}T10:00:00Z`,
      })),
    ],
    agent_outputs: [
      ...F().agent_outputs,
      {
        id: '10000000-0000-4000-8000-0000000000c1', run_id: 'casey.review@example.com', agent: 'meeting_prep', output_type: 'json',
        title: 'Client review brief: Casey Review', created_at: '2026-11-30T15:00:00Z', content_md: '# Review\n\nShort.',
        data: { stage: 'review', stage_name: 'Client review', doc_name: 'Client review brief', prospectName: 'Casey Review' },
      },
    ],
  })
  await page.goto('/engine-1?tab=leads')
  await expect(c360.getByRole('heading', { name: 'Client 360 10 total' })).toBeVisible()
  await expect(rows).toHaveCount(8)
  await expect(rows.first().locator('b')).toHaveText('Casey Review · Review Lane LLC')
  await expect(rows.first().getByTestId('stage-chip')).toHaveText('Client review')
  await expect(rows.first().getByTestId('last-updated')).toHaveText('Last updated Monday, November 30, 2026')
  await c360.getByRole('button', { name: 'Show all 10 clients' }).click()
  await expect(rows).toHaveCount(10)
  await expect(rows.last().locator('b')).toHaveText('Extra Client 1 · Extra Co 1')
  await expect(c360.getByRole('button', { name: /Show all/ })).toHaveCount(0)

  // View client profile opens the client's page; the heading's link opens the board
  await expect(c360.getByRole('link', { name: 'Open the lead pipeline →' })).toHaveAttribute('href', '/lead-pipeline')
  await rows.first().getByRole('link', { name: 'View the client profile of Casey Review' }).click()
  await expect(page).toHaveURL(/\/lead-pipeline\/casey-review-[0-9a-f]{10}$/)
})

test('Client 360 fits a phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 })
  await signIn(page, '/engine-1?tab=leads')
  await expect(page.getByRole('region', { name: /Client 360/ }).locator('li[data-lead]')).toHaveCount(6)
  const [sw, iw] = await page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth])
  expect(sw).toBeLessThanOrEqual(iw + 1)
})

test('rename a stage on the board: ✎ turns the name into a box; Enter saves for the team, Esc puts it back; a name taken is refused', async ({ page }) => {
  await stubSeed({
    ai_settings: [
      ...F().ai_settings,
      {
        key: 'catalyst_client_stages',
        value: {
          order: ['research', 'consultation', 'assessment', 'proposal', 'cs-strat01', 'onboarding', 'review'],
          items: { 'cs-strat01': { name: 'Strategy', type: '', desc: 'Plan the quarter', c: '#2F6FB0' } },
        },
      },
    ],
  })
  await signIn(page, '/lead-pipeline')
  await expect(page.getByRole('button', { name: /^Rename / })).toHaveCount(7)
  await col(page, 'assessment').getByRole('button', { name: 'Rename Assessment' }).click()
  const box = col(page, 'assessment').getByRole('textbox', { name: 'New name for Assessment' })
  await expect(box).toBeFocused()
  await expect(box).toHaveValue('Assessment')
  expect(await box.evaluate((el: HTMLInputElement) => [el.selectionStart, el.selectionEnd])).toEqual([0, 'Assessment'.length])
  await expect(col(page, 'assessment')).toContainText('Enter saves for the team · Esc puts it back')

  // a name another stage has is refused, with why, and nothing is saved
  const before = JSON.stringify(await setting('catalyst_stages'))
  await page.keyboard.type('proposal')
  await page.keyboard.press('Enter')
  await expect(col(page, 'assessment').getByRole('status')).toHaveText('There is already a stage called proposal.')
  await expect(box).toBeFocused()
  expect(JSON.stringify(await setting('catalyst_stages'))).toBe(before)
  await box.fill('   ')
  await page.keyboard.press('Enter')
  await expect(col(page, 'assessment').getByRole('status')).toHaveText('Give the stage a name.')

  await box.fill('Readiness review')
  await page.keyboard.press('Enter')
  await expect(toasts(page)).toContainText('Renamed to Readiness review.')
  await expect(heads(page)).toHaveText(['Prospect research', 'Kickoff call', 'Readiness review', 'Proposal', 'Strategy', 'Onboarding', 'Client review'])
  expect((await setting<Record<string, { name: string; by: string; at: string }>>('catalyst_stages'))!.assessment).toMatchObject({
    name: 'Readiness review', by: TEAM.email,
  })

  // Esc puts the name back and saves nothing
  const saved = JSON.stringify(await setting('catalyst_stages'))
  await col(page, 'proposal').getByRole('button', { name: 'Rename Proposal' }).click()
  await page.keyboard.type('Something else')
  await page.keyboard.press('Escape')
  await expect(col(page, 'proposal').getByRole('textbox')).toHaveCount(0)
  await expect(col(page, 'proposal').locator('[data-stage-name]')).toHaveText('Proposal')
  expect(JSON.stringify(await setting('catalyst_stages'))).toBe(saved)

  // the usual name again is kept as the usual one
  await col(page, 'assessment').getByRole('button', { name: 'Rename Readiness review' }).click()
  await col(page, 'assessment').getByRole('textbox').fill('Assessment')
  await page.keyboard.press('Enter')
  await expect(col(page, 'assessment').locator('[data-stage-name]')).toHaveText('Assessment')
  await expect.poll(async () => (await setting<Record<string, { name: string }>>('catalyst_stages'))!.assessment.name).toBe('')

  // a stage of the team's own: its name on its item, the rest of it kept; clicking away saves too
  await col(page, 'cs-strat01').getByRole('button', { name: 'Rename Strategy' }).click()
  await col(page, 'cs-strat01').getByRole('textbox').fill('Quarterly plan')
  await page.getByRole('heading', { name: 'Lead pipeline' }).click()
  await expect(col(page, 'cs-strat01').locator('[data-stage-name]')).toHaveText('Quarterly plan')
  const cs = (await setting<{ items: Record<string, Record<string, unknown>>; order: string[] }>('catalyst_client_stages'))!
  expect(cs.items['cs-strat01']).toMatchObject({ name: 'Quarterly plan', desc: 'Plan the quarter', c: '#2F6FB0', by: TEAM.email })
  expect(cs.order).toContain('cs-strat01')

  // the name still opens the stage's setup
  await col(page, 'proposal').locator('[data-stage-name]').click()
  await expect(page.getByRole('dialog', { name: 'Proposal' })).toBeVisible()
})

test('Edit stages: a stage dragged by its handle lands where it is dropped, and Save changes keeps the order for the team', async ({ page }) => {
  await signIn(page, '/lead-pipeline')
  await page.getByRole('button', { name: 'Edit stages' }).click()
  const dlg = page.getByRole('dialog', { name: 'Client stages' })
  const rows = dlg.getByTestId('stage-rows').locator('li')
  await expect(dlg.getByRole('button', { name: /^Move .* (up|down)$/ })).toHaveCount(0)
  await expect(dlg.locator('[data-grip]')).toHaveCount(6)
  const order = () => rows.evaluateAll((li) => li.map((x) => (x as HTMLElement).dataset.k))

  // the arrow keys on a handle, which say where the stage is now; the keyboard stays on the handle
  const grip = rows.nth(4).locator('[data-grip]')
  await expect(grip).toHaveAttribute('aria-label', 'Move Onboarding: drag it, or press the up and down arrow keys')
  await grip.focus()
  await page.keyboard.press('ArrowUp')
  await expect(dlg.getByTestId('setup-msg')).toHaveText('Onboarding is now 4 of 6. Save changes to keep it.')
  expect(await order()).toEqual(['research', 'consultation', 'assessment', 'onboarding', 'proposal', 'review'])
  await expect(dlg.locator('li[data-k="onboarding"] [data-grip]')).toBeFocused()
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('ArrowDown')
  await expect(dlg.getByTestId('setup-msg')).toHaveText('Onboarding is now 6 of 6. Save changes to keep it.')
  expect(await order()).toEqual(['research', 'consultation', 'assessment', 'proposal', 'review', 'onboarding'])

  // dragged by the handle onto the top half of a row: it lands before it
  await dlg.locator('li[data-k="review"] [data-grip]').dragTo(dlg.locator('li[data-k="consultation"]'), { targetPosition: { x: 60, y: 3 } })
  await expect(dlg.getByTestId('setup-msg')).toHaveText('Moved. Save changes to keep the new order.')
  expect(await order()).toEqual(['research', 'review', 'consultation', 'assessment', 'proposal', 'onboarding'])
  // a row does not move when dragged by anything but its handle (its name box still selects text)
  await expect(dlg.locator('li[data-k="assessment"]')).toHaveAttribute('draggable', 'false')

  await dlg.getByRole('button', { name: 'Save changes' }).click()
  await expect(dlg).toBeHidden()
  expect((await setting<{ order: string[] }>('catalyst_client_stages'))!.order.slice(0, 6)).toEqual([
    'research', 'review', 'consultation', 'assessment', 'proposal', 'onboarding',
  ])
  await expect(page.locator('[role="group"][data-s]')).toHaveCount(6)
  expect(await page.locator('[role="group"][data-s]').evaluateAll((g) => g.map((x) => (x as HTMLElement).dataset.s))).toEqual([
    'research', 'review', 'consultation', 'assessment', 'proposal', 'onboarding',
  ])
})

test('every move is logged for the team (v154): who, from where, to where; the newest first, 100 at most; a run with no move logs nothing', async ({ page }) => {
  const old = Array.from({ length: 100 }, (_, i) => ({
    email: `old${i}@example.com`, name: `Old ${i}`, company: '', from: 'research', to: 'consultation', at: '2026-11-01T10:00:00Z', by: 'Someone',
  }))
  await stubSeed({ ai_settings: [...F().ai_settings, { key: 'catalyst_moves', value: { items: old } }] })
  await signIn(page, '/lead-pipeline')
  await card(page, 'consultation', 'robin-sample').dragTo(col(page, 'assessment'), { sourcePosition: { x: 14, y: 14 } })
  await page.getByRole('dialog', { name: 'Move Robin Sample to Assessment?' }).getByRole('button', { name: 'Just move it' }).click()
  await expect(toasts(page)).toContainText('Moved to Assessment.')
  const items = (await setting<{ items: Record<string, unknown>[] }>('catalyst_moves'))!.items
  expect(items).toHaveLength(100)
  expect(items[0]).toMatchObject({
    email: 'robin.sample@example.com', name: 'Robin Sample', company: 'Sample Peak Partners', from: 'consultation', to: 'assessment', by: TEAM.name,
  })
  expect(Date.now() - Date.parse(String(items[0].at))).toBeLessThan(120_000)
  expect(items[1]).toEqual(old[0])
  expect(items[99]).toEqual(old[98])

  // Run on a card moves nothing, so nothing is logged
  await card(page, 'research', 'jordan-merge').getByRole('button', { name: 'Run prospect brief' }).click()
  await page.getByRole('dialog', { name: /Run the pre-meeting prospect brief/ }).getByRole('button', { name: 'Run it' }).click()
  await expect(toasts(page)).toContainText('Started.')
  expect((await setting<{ items: Record<string, unknown>[] }>('catalyst_moves'))!.items[0]).toEqual(items[0])

  // a move from a lead's page (its Stage picker) is logged too
  await page.goto('/lead-pipeline/' + leadId({ prospect_name: 'Casey Review', email: 'casey.review@example.com' }))
  await page.getByLabel('Move this lead to another stage').selectOption('onboarding')
  await page.getByRole('dialog', { name: 'Move Casey Review to Onboarding?' }).getByRole('button', { name: 'Just move it' }).click()
  await expect(toasts(page)).toContainText('Moved to Onboarding.')
  expect((await setting<{ items: Record<string, unknown>[] }>('catalyst_moves'))!.items[0]).toMatchObject({
    email: 'casey.review@example.com', name: 'Casey Review', company: 'Review Lane LLC', from: 'review', to: 'onboarding', by: TEAM.name,
  })
})

test('the board at 1440 and 1280 wide keeps every stage name’s words whole, with ✎ and the count inside the column', async ({ page }) => {
  await signIn(page, '/lead-pipeline')
  await expect(heads(page)).toHaveCount(6)
  for (const width of [1440, 1280]) {
    await page.setViewportSize({ width, height: 900 })
    // a word broken over two lines has two boxes ("Assessme" / "nt" before)
    const broken = await heads(page).evaluateAll((els) =>
      els.flatMap((el) => {
        const t = el.firstChild as Text
        const out: string[] = []
        for (const m of (t?.data ?? '').matchAll(/\S+/g)) {
          const r = document.createRange()
          r.setStart(t, m.index!)
          r.setEnd(t, m.index! + m[0].length)
          if (r.getClientRects().length > 1) out.push(m[0])
        }
        return out
      }),
    )
    expect(broken, width + ' wide').toEqual([])
    for (const key of ['research', 'assessment', 'onboarding', 'proposal']) {
      const c = (await col(page, key).boundingBox())!
      for (const el of [col(page, key).getByRole('button', { name: /^Rename / }), col(page, key).locator('[data-stage-name]')]) {
        const b = (await el.boundingBox())!
        expect(b.x + b.width, key + ' at ' + width).toBeLessThanOrEqual(c.x + c.width)
      }
    }
  }
  // a short name keeps ✎ and the count on its own line
  const p = (await col(page, 'proposal').locator('[data-stage-name]').boundingBox())!
  const pen = (await col(page, 'proposal').getByRole('button', { name: 'Rename Proposal' }).boundingBox())!
  expect(Math.abs(pen.y - p.y)).toBeLessThan(8)
})
