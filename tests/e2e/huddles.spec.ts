import { type Page, expect, test } from '@playwright/test'
import { fixtures } from '../stub/fixtures.mjs'
import { byCall, serveLogo, signIn, stubCalls, stubReset, stubRows, stubSeed } from './helpers'
import { huddleCall, huddleCalls, isHuddle, normOutput } from '../../src/lib/catalyst/calls'

// Slack huddles: n8n's Meetings · Slack Huddles reads the huddle notes Slack AI writes and saves each huddle as
// post-call actions (call_outputs, call id slack:<file id>). Calls lists it with the Fathom calls, under AI Paragon
// (internal), with its notes, its action items and its notes in Slack; nothing on it asks Fathom. A made-up huddle.

test.use({ timezoneId: 'UTC', viewport: { width: 1440, height: 1000 } })

const NOTES = 'https://aiparagonconsulting.slack.com/docs/T0QA/FQA1'
const HUDDLE = {
  id: '40000000-0000-4000-8000-0000000000f1',
  call_id: 'slack:FQA1',
  call_title: 'Slack huddle with Erica and Kaeser',
  call_start: '2026-11-05T15:00:00Z',
  meeting_type: 'internal',
  meeting_type_guess: false,
  status: 'done',
  source: 'slack_huddle',
  created_by: 'qa.teammate@aiparagonconsulting.com',
  created_at: '2026-11-05T15:40:00Z',
  summary: ['Voice agent testing', 'Website updates'],
  tasks: [
    { id: 't1', text: 'Test the voice agent and share the transcript with Kaeser.', owner: 'Erica', due: '', why: '', done: false },
    { id: 't2', text: 'Fix what the test finds.', owner: 'Kaeser', due: '', why: '', done: false },
  ],
  deliverable: {
    title: 'Huddle notes: 11/5/26 with Erica and Kaeser',
    markdown: '## Summary\n- Voice agent testing\n    - Erica will test it this week\n## Action items\n- [ ] Erica test the voice agent',
    url: NOTES,
    attendees: ['Erica', 'Kaeser'],
    kind: 'slack_huddle',
  },
  follow_up: {},
}

const row = (page: Page, id: string) => page.getByTestId('call-rows').locator(`button[data-id="${id}"]`)
const detail = (page: Page) => page.getByTestId('call-detail')

test.beforeEach(async ({ page }) => {
  await stubReset()
  await serveLogo(page)
  const f = fixtures()
  await stubSeed({ call_outputs: [...f.call_outputs, HUDDLE] })
})

test('the huddle rules: a huddle is a call with its notes, people and Slack link', () => {
  expect(isHuddle('slack:FQA1')).toBe(true)
  expect(isHuddle('9001')).toBe(false)
  const o = normOutput(HUDDLE as unknown as Record<string, unknown>)
  expect(o.deliverable).toEqual({ title: HUDDLE.deliverable.title, markdown: HUDDLE.deliverable.markdown, url: NOTES, attendees: ['Erica', 'Kaeser'] })
  const c = huddleCall(o)
  expect(c).toMatchObject({ id: 'slack:FQA1', title: 'Slack huddle with Erica and Kaeser', start: '2026-11-05T15:00:00Z', url: NOTES, shareUrl: '', external: false, actions: [] })
  expect(c.invitees).toEqual([{ name: 'Erica', email: '', external: false }, { name: 'Kaeser', email: '', external: false }])
  expect(c.summary).toContain('## Summary')
  // a link that is not Slack's is dropped; a huddle whose notes could not be read is not listed
  const bad = normOutput({ ...HUDDLE, deliverable: { ...HUDDLE.deliverable, url: 'javascript:alert(1)' } } as unknown as Record<string, unknown>)
  expect(bad.deliverable?.url).toBeUndefined()
  const failed = normOutput({ ...HUDDLE, call_id: 'slack:FQA2', status: 'error' } as unknown as Record<string, unknown>)
  expect(huddleCalls({ a: o, b: failed, c: normOutput({ ...HUDDLE, call_id: '9001' } as unknown as Record<string, unknown>) }).map((x) => x.id)).toEqual(['slack:FQA1'])
})

test('Calls lists the huddle under the team’s own calls, with its notes, action items and Slack link', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-11-06T12:00:00Z') })
  await signIn(page, '/calls?call=' + encodeURIComponent('slack:FQA1'))
  const h = row(page, 'slack:FQA1')
  await expect(h).toBeVisible()
  await expect(h).toContainText('Slack huddle with Erica and Kaeser')
  await expect(h.getByText('Actions ready')).toBeVisible()
  await expect(page.getByRole('tablist', { name: 'Calls' }).getByRole('tab')).toHaveText(['All 5', 'Clients 3', 'Internal 2', 'Calendar'])

  const d = detail(page)
  await expect(d).toHaveAttribute('data-id', 'slack:FQA1')
  await expect(d).toContainText('Slack huddle')
  await expect(d.getByTestId('huddle-note')).toContainText('the recording and transcript stay in Slack')
  await expect(d.getByText('Filed under')).toContainText('AI Paragon (internal)')
  await expect(d.getByRole('link', { name: 'Open the notes in Slack ↗' })).toHaveAttribute('href', NOTES)
  await expect(d.getByRole('link', { name: '✎ Use as content source' })).toHaveCount(0)
  await expect(d.getByRole('button', { name: '⧉ Copy transcript' })).toHaveCount(0)
  await expect(d.getByText('Open in Fathom ↗')).toHaveCount(0)
  await expect(d.getByRole('button', { name: /Sync to HubSpot/ })).toHaveCount(0)
  await expect(d.getByRole('tablist', { name: 'About this call' }).getByRole('tab')).toHaveText(['Huddle notes', 'Post-call ✓', 'People (2)'])
  await expect(d.getByRole('tabpanel')).toContainText('Erica will test it this week')

  await d.getByRole('tab', { name: 'People (2)' }).click()
  await expect(d.getByRole('tabpanel')).toContainText('Erica')
  await expect(d.getByRole('tabpanel')).toContainText('Kaeser')

  await d.getByRole('tab', { name: 'Post-call ✓' }).click()
  const panel = d.getByRole('tabpanel')
  await expect(panel).toContainText('From Slack AI’s huddle notes, read')
  await expect(panel.getByRole('button', { name: '↻ Write again' })).toHaveCount(0)
  await expect(panel.getByRole('region', { name: 'Next steps' })).toContainText('2 of 2 open')
  await expect(panel.getByText('Test the voice agent and share the transcript with Kaeser.')).toBeVisible()
  // the notes are the summary tab; they are not repeated as a deliverable
  await expect(panel.getByRole('region', { name: HUDDLE.deliverable.title })).toHaveCount(0)

  // a tick saves on the huddle's row, as on any call
  await expect(panel.getByRole('checkbox', { name: 'Auto for new calls' })).toHaveCount(0)
  await panel.getByRole('region', { name: 'Next steps' }).getByRole('checkbox').first().check()
  await expect
    .poll(async () => {
      const r = (await stubRows<Record<string, unknown>>('call_outputs')).find((x) => x.call_id === 'slack:FQA1')
      return (r?.tasks as { done: boolean }[] | undefined)?.[0]?.done
    })
    .toBe(true)

  // nothing on the huddle asked Fathom for it
  const asked = (await stubCalls()).filter((c) => c.method === 'POST' && c.path === '/webhook/fathom-proxy' && JSON.stringify(c.body).includes('slack:FQA1'))
  expect(asked).toEqual([])
})

test('a link to the huddle’s transcript opens its notes instead', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-11-06T12:00:00Z') })
  await signIn(page, '/calls?call=' + encodeURIComponent('slack:FQA1') + '&seg=transcript')
  const d = detail(page)
  await expect(d).toHaveAttribute('data-id', 'slack:FQA1')
  await expect(d.getByRole('tab', { name: 'Huddle notes' })).toHaveAttribute('aria-selected', 'true')
  await expect(d.getByRole('tabpanel')).toContainText('Voice agent testing')
})

test('Tasks shows the huddle’s action items under the team’s own calls, opening on Calls', async ({ page }) => {
  await byCall(page)
  await signIn(page, '/tasks')
  const c = page.locator('[data-testid="task-card"][data-id="slack:FQA1"]')
  await expect(c).toBeVisible()
  await expect(c.getByRole('heading', { level: 3 })).toHaveText('Slack huddle with Erica and Kaeser 2 of 2 open')
  await expect(c.getByRole('link', { name: 'Open call' })).toHaveAttribute('href', '/calls?call=slack%3AFQA1&seg=post')
  await expect(page.getByTestId('task-folder').filter({ has: c })).toContainText('AI Paragon (internal)')
})
