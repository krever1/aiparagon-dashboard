import { type Page, expect, test } from '@playwright/test'
import { fixtures } from '../stub/fixtures.mjs'
import { leadId } from '../../src/lib/catalyst/lead-id'
import { TEAM, serveLogo, signIn, stubFathom, stubReset, stubRows, stubSeed } from './helpers'

// Deliverables in Approvals (the current dashboard's v166): each meeting recap not marked ready for the client (Mark
// ready, unless something in it is still TO CONFIRM) and each client's newest proposal nobody has marked reviewed
// (Mark reviewed), first after All; Undo puts them back; Today counts them. On the stand-in's made-up Pat Example.

test.use({ timezoneId: 'UTC', viewport: { width: 1440, height: 900 } })

const PAT = 'pat.example@example.com'
const PAT_ID = leadId({ prospect_name: 'Pat Example', email: PAT })
const R1 = '30000000-0000-4000-8000-0000000dd001'
const R2 = '30000000-0000-4000-8000-0000000dd002'
const R3 = '30000000-0000-4000-8000-0000000dd003'
const P1 = '30000000-0000-4000-8000-0000000dd004'
const P0 = '30000000-0000-4000-8000-0000000dd005'
const at = (h: number) => new Date(Date.now() - h * 36e5).toISOString()
const F = () => fixtures() as unknown as Record<string, Record<string, unknown>[]>

const rows = (marks: Record<string, unknown>[] = []) => ({
  agent_outputs: [
    ...F().agent_outputs,
    { id: R1, run_id: PAT, agent: 'deliverable', output_type: 'markdown', title: 'Meeting recap: Example Ridge Advisors', content_md: '# Meeting recap: Example Ridge Advisors\n\n## Summary\nWe agreed the pilot.', data: { kind: 'recap', status: 'draft', prospectName: 'Pat Example', companyName: 'Example Ridge Advisors' }, created_at: at(3) },
    { id: R2, run_id: PAT, agent: 'deliverable', output_type: 'markdown', title: 'Meeting recap: second call', content_md: '# Meeting recap: second call\n\n## Next steps\nStart on [TO CONFIRM: the start date].', data: { kind: 'recap', status: 'draft' }, created_at: at(2) },
    { id: R3, run_id: PAT, agent: 'deliverable', output_type: 'markdown', title: 'Meeting recap: ready one', content_md: '# Ready', data: { kind: 'recap', status: 'ready' }, created_at: at(1) },
    { id: P1, run_id: PAT, agent: 'client_proposal', output_type: 'json', title: 'Client proposal', content_md: '# Proposal', data: { doc: { title: 'Proposal and Scope of Work', sections: [] }, prospectName: 'Pat Example', companyName: 'Example Ridge Advisors' }, created_at: at(4) },
    // an older proposal for the same client: only the newest waits
    { id: P0, run_id: PAT, agent: 'client_proposal', output_type: 'json', title: 'Client proposal', content_md: '# Old', data: { doc: { title: 'An older proposal' } }, created_at: at(90) },
  ],
  agent_feedback: marks,
})

const rowsOf = (page: Page) => page.getByTestId('approval-list').getByTestId('approval')
const row = (page: Page, key: string) => page.locator(`[data-testid="approval"][data-key="${key}"]`)

test.beforeEach(async ({ page }) => {
  await stubReset()
  await serveLogo(page)
  await stubFathom({ connected: false })
})

test('the recap drafts and the newest client proposal wait in Approvals, first after All', async ({ page }) => {
  await stubSeed(rows())
  await signIn(page, '/approvals')
  const tabs = page.getByRole('tablist', { name: 'Filter' }).getByRole('tab')
  await expect(tabs.nth(1)).toHaveText('Deliverables 3')
  await tabs.nth(1).click()
  await expect(page).toHaveURL(/\/approvals\?tab=deliverables$/)
  await expect(rowsOf(page).locator('b').first()).toHaveText('Meeting recap: second call')
  await expect(rowsOf(page)).toHaveCount(3)
  const todo = row(page, 'dlv:recap:' + R2)
  await expect(todo).toContainText('1 thing marked TO CONFIRM. Open it to settle them before it goes to the client.')
  await expect(todo.getByRole('button', { name: 'Mark ready' })).toHaveCount(0)
  const recap = row(page, 'dlv:recap:' + R1)
  await expect(recap).toContainText('A recap for the client, waiting for a check before it is sent.')
  const prop = row(page, `dlv:prop:${P1}:${PAT}`)
  await expect(prop.locator('b')).toHaveText('Proposal and Scope of Work · Example Ridge Advisors')
  await expect(prop).toContainText('The client proposal, waiting for a read before it goes to the client.')
  // tagged Deliverable (Canvas's purple), the client and Canvas
  await expect(prop.locator('[data-kind="deliverable"]')).toHaveText('Deliverable')
  await expect(prop).toContainText('Example Ridge Advisors')
  await expect(prop.getByTestId('prod')).toHaveText('Canvas')
  await expect(prop.getByRole('link', { name: 'Review' })).toHaveAttribute('href', `/lead-pipeline/${PAT_ID}?tab=proposal&read=proposal`)
  await expect(recap.getByRole('link', { name: 'Review' })).toHaveAttribute('href', '/deliverables?recap=' + R1)

  // Mark ready: the recap is ready for the client, saved as the recap reader saves it
  await recap.getByRole('button', { name: 'Mark ready' }).click()
  await expect(page.getByTestId('toasts')).toContainText('Marked ready')
  await expect.poll(async () => {
    const r = (await stubRows<{ id: string; data: { status?: string; ready?: { at: string; by: string } } }>('agent_outputs')).find((x) => x.id === R1)
    return [r?.data.status, r?.data.ready?.by, !!r?.data.ready?.at]
  }).toEqual(['ready', TEAM.email, true])
  await expect(recap).toHaveCount(0)
  // Undo: back to draft
  await page.getByTestId('toasts').locator(':scope > div').filter({ hasText: 'Marked ready' }).getByRole('button', { name: 'Undo' }).click()
  await expect.poll(async () => {
    const r = (await stubRows<{ id: string; data: { status?: string; ready?: unknown } }>('agent_outputs')).find((x) => x.id === R1)
    return [r?.data.status, r?.data.ready]
  }).toEqual(['draft', null])
  await expect(recap).toBeVisible()

  // Mark reviewed: a review mark on the proposal, as a lead's documents are marked; then Undo
  await prop.getByRole('button', { name: 'Mark reviewed' }).click()
  await expect.poll(async () => (await stubRows<Record<string, unknown>>('agent_feedback')).filter((x) => x.agent === 'client_proposal')).toEqual([
    expect.objectContaining({ target_type: 'e1_document', target_id: PAT + ':client_proposal', action: 'reviewed', feedback: 'Reviewed in Approvals', author: TEAM.email }),
  ])
  await expect(prop).toHaveCount(0)
  await page.getByTestId('toasts').locator(':scope > div').filter({ hasText: 'Marked reviewed' }).getByRole('button', { name: 'Undo' }).click()
  await expect.poll(async () => (await stubRows<{ agent: string; action: string }>('agent_feedback')).filter((x) => x.agent === 'client_proposal').map((x) => x.action)).toEqual([
    'reviewed',
    'reopened',
  ])
  await expect(prop).toBeVisible()

  // Review opens the recap in Deliverables' reader
  await todo.getByRole('link', { name: 'Review' }).click()
  await expect(page).toHaveURL('/deliverables?recap=' + R2)
  await expect(page.getByRole('dialog', { name: 'Meeting recap: second call' })).toBeVisible()
})

test('a proposal marked reviewed since it was written is not listed; Today counts the deliverables', async ({ page }) => {
  await stubSeed(rows([{ id: '30000000-0000-4000-8000-0000000ee001', agent: 'client_proposal', target_type: 'e1_document', target_id: PAT + ':client_proposal', action: 'reviewed', feedback: 'Reviewed in Approvals', author: TEAM.email, created_at: at(0.5) }]))
  await signIn(page, '/approvals?tab=deliverables')
  await expect(rowsOf(page)).toHaveCount(2)
  await expect(page.locator('[data-key^="dlv:prop:"]')).toHaveCount(0)
  await page.goto('/today')
  const tile = page.getByTestId('tiles').getByTestId('tile').first()
  await expect(tile).toContainText('Briefs, ads, leads and deliverables')
  const att = page.getByTestId('attention')
  await att.getByRole('group', { name: 'What needs your attention' }).getByRole('button', { name: /^Approvals/ }).click()
  await expect(att.getByTestId('att-row').first().getByTestId('att-meta')).toContainText('Deliverable')
  await expect(att.getByTestId('att-row').first().getByTestId('att-meta')).toContainText('Canvas')
})
