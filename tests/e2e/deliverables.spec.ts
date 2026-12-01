import { type Page, expect, test } from '@playwright/test'
import { fathomCalls, fixtures } from '../stub/fixtures.mjs'
import { leadId } from '../../src/lib/catalyst/lead-id'
import { TEAM, serveLogo, signIn, stubCalls, stubFathom, stubHook, stubReset, stubRows, stubSeed } from './helpers'

// Canvas · Deliverables (the current dashboard's v115, v132, v148 and v157): the reports only, each with its client,
// category and date; the tabs and the search; Open file, the PDF and Open client folder; Make a deliverable from a lead,
// a recorded call or an inquiry, through the Meeting Prep stand-in; a recap being written, followed until it lands; the
// reader (edit, copy, Save as PDF, mark ready, back to draft); and a phone. On the stand-in's made-up leads.

test.use({ timezoneId: 'UTC' })

const PAT = 'pat.example@example.com'
const PAT_ID = leadId({ prospect_name: 'Pat Example', email: PAT })
const ROBIN_ID = leadId({ prospect_name: 'Robin Sample', email: 'robin.sample@example.com' })
const F = () => fixtures() as unknown as Record<string, Record<string, unknown>[]>
const toasts = (page: Page) => page.getByTestId('toasts')
const rows = (page: Page) => page.getByTestId('dl-row')
const row = (page: Page, title: string, who?: string) =>
  rows(page)
    .filter({ has: page.locator('b', { hasText: new RegExp('^' + title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$') }) })
    .filter(who ? { hasText: who } : {})

const RECAP_PAT = '60000000-0000-4000-8000-000000000001'
const RECAP_NIA = '60000000-0000-4000-8000-000000000002'
const PROPOSAL = '50000000-0000-4000-8000-000000000009'
const PAT_MD =
  '# Recap: Example Ridge Advisors\n\n## Summary\nWe met **Pat** about intake. The start date is [TO CONFIRM: start date].\n\n## Next steps\n1. Send the intake map (QA Teammate, Friday)\n2. Book the review'

function recapRows() {
  return [
    {
      id: RECAP_PAT, run_id: PAT, agent: 'deliverable', output_type: 'deliverable', title: 'Recap: Example Ridge Advisors', created_at: '2026-11-20T15:00:00Z',
      content_md: PAT_MD,
      data: { kind: 'recap', status: 'draft', call: { id: '9004', title: 'Catch-up with Pat', date: '2026-10-30T16:00:00Z' }, prospectName: 'Pat Example', companyName: 'Example Ridge Advisors' },
    },
    {
      // a recap for someone the Lead pipeline does not have (any more): no client folder to open
      id: RECAP_NIA, run_id: 'nia.new@example.com', agent: 'deliverable', output_type: 'deliverable', title: 'Recap: New Example Partners', created_at: '2026-11-21T15:00:00Z',
      content_md: '# Recap: New Example Partners\n\n## Summary\nA short made-up recap for the tests, long enough.',
      data: { kind: 'recap', status: 'ready', prospectName: 'Nia New', companyName: 'New Example Partners' },
    },
    {
      id: PROPOSAL, run_id: PAT, agent: 'client_proposal', output_type: 'client_proposal', title: 'Proposal and Scope of Work · Example Ridge Advisors',
      created_at: '2026-11-06T15:00:00Z', content_md: '# Proposal', data: { doc: { title: 'Proposal for Example Ridge', sections: [] } },
    },
  ]
}

test.beforeEach(async ({ page }) => {
  await stubReset()
  await serveLogo(page)
})

test('the list: the reports only, newest first, each with its client, its category and date, and its links', async ({ page }) => {
  await stubSeed({ agent_outputs: [...F().agent_outputs, ...recapRows()] })
  await signIn(page, '/deliverables')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Deliverables')
  await expect(page.getByTestId('dl-status')).toHaveText('11 reports')
  await expect(rows(page).locator('b').first()).toBeVisible()
  expect(await rows(page).evaluateAll((els) => els.map((e) => e.querySelector('b')!.textContent + ' / ' + (e.querySelector('[data-testid="dl-client"]')?.textContent ?? '')))).toEqual([
    'Recap: New Example Partners / Nia New · New Example Partners',
    'Recap: Example Ridge Advisors / Pat Example · Example Ridge Advisors',
    'Client proposal / Pat Example · Example Ridge Advisors',
    'Pre-meeting prospect brief / Robin Sample · Sample Peak Partners',
    'Onboarding plan / Lee Client · Client Harbor Group',
    'Pre-meeting prospect brief / Sam Synth · Synth Partners',
    'Proposal presentation / Pat Example · Example Ridge Advisors',
    'Follow-up guide / Pat Example · Example Ridge Advisors',
    'Assessment report / Pat Example · Example Ridge Advisors',
    'Consultation guide / Pat Example · Example Ridge Advisors',
    'Pre-meeting prospect brief / Pat Example · Example Ridge Advisors',
  ])
  // the numbers and the tabs count the same
  await expect(page.getByTestId('dl-strip').getByRole('button')).toHaveText(['11 reports', '2 for clients', '9 from Catalyst'])
  await expect(page.getByRole('tablist', { name: 'Show' }).getByRole('tab')).toHaveText(['All 11', 'For clients 2', 'Catalyst 9'])

  // a recap: Canvas's category (purple), its status, the date as a chip; Open file, Open client folder
  const pr = row(page, 'Recap: Example Ridge Advisors')
  await expect(pr.locator('[data-tone]')).toHaveText(['Canvas · Meeting recap', 'Draft · check before sending'])
  await expect(pr.locator('[data-tone]').first()).toHaveAttribute('data-tone', 'purple')
  await expect(pr.locator('[data-tone]').nth(1)).toHaveAttribute('data-tone', 'warn')
  await expect(pr.getByTestId('date-chip')).toHaveText(/^Friday, November 20(, 2026)?$/)
  await expect(pr.getByTestId('date-chip')).toHaveAttribute('title', /November 20.*, 3:00 PM$/)
  await expect(pr.getByRole('button', { name: 'Open file' })).toBeVisible()
  await expect(pr.getByRole('link', { name: 'Open client folder' })).toHaveAttribute('href', `/lead-pipeline/${PAT_ID}?tab=files`)
  await expect(pr.getByRole('link', { name: 'PDF' })).toHaveCount(0)
  // ready for the client is green; a client the Lead pipeline does not have has no folder
  const nr = row(page, 'Recap: New Example Partners')
  await expect(nr.locator('[data-tone]').nth(1)).toHaveText('Ready for the client')
  await expect(nr.locator('[data-tone]').nth(1)).toHaveAttribute('data-tone', 'good')
  await expect(nr.getByRole('link', { name: 'Open client folder' })).toHaveCount(0)

  // a Catalyst document: Catalyst's category (blue), its PDF, Open file at its tab
  const pp = row(page, 'Proposal presentation')
  await expect(pp.locator('[data-tone]')).toHaveText(['Catalyst · Proposal'])
  await expect(pp.locator('[data-tone]')).toHaveAttribute('data-tone', 'info')
  await expect(pp.getByTestId('date-chip')).toHaveText(/^Friday, October 16(, 2026)?$/)
  await expect(pp.getByRole('link', { name: 'PDF' })).toHaveAttribute('href', 'https://drive.google.com/file/d/pdfPatGrowth00000000000001/view')
  await expect(pp.getByRole('link', { name: 'PDF' })).toHaveAttribute('target', '_blank')
  await expect(pp.getByRole('link', { name: 'Open file' })).toHaveAttribute('href', `/lead-pipeline/${PAT_ID}?tab=proposal`)
  await expect(row(page, 'Consultation guide').locator('[data-tone]')).toHaveText(['Catalyst · Kickoff call'])
  await expect(row(page, 'Follow-up guide').getByRole('link', { name: 'Open file' })).toHaveAttribute('href', `/lead-pipeline/${PAT_ID}?tab=followup`)
  await expect(row(page, 'Client proposal').getByRole('link', { name: 'Open file' })).toHaveAttribute('href', `/lead-pipeline/${PAT_ID}?tab=proposal&read=proposal`)
  // Robin's prospect brief is a link saved on the lead: it is the PDF
  await expect(row(page, 'Pre-meeting prospect brief', 'Robin Sample').getByRole('link', { name: 'PDF' })).toHaveAttribute(
    'href',
    'https://docs.google.com/document/d/docRobinResearch00000001/edit',
  )
  await expect(row(page, 'Onboarding plan').getByRole('link', { name: 'Open file' })).toHaveAttribute('href', /\?tab=onboarding$/)

  // reports only: call write-ups are on Calls
  await expect(page.getByTestId('dl-note')).toHaveText('Reports only. Call write-ups are on Calls, filed in each client’s folder.')
  await expect(page.getByTestId('dl-note').getByRole('link', { name: 'Calls' })).toHaveAttribute('href', '/calls')
  await expect(page.getByText('Discovery recap: Sample Peak Partners')).toHaveCount(0)

  // Open client folder: the lead's Files tab
  await pr.getByRole('link', { name: 'Open client folder' }).click()
  await expect(page).toHaveURL(new RegExp(`/lead-pipeline/${PAT_ID}\\?tab=files$`))
  await expect(page.getByRole('tablist', { name: 'This lead’s documents' }).getByRole('tab', { name: /^Files/ })).toHaveAttribute('aria-selected', 'true')
  await page.goBack()
  await expect(page).toHaveURL(/\/deliverables$/)
  // the client proposal opens read
  await row(page, 'Client proposal').getByRole('link', { name: 'Open file' }).click()
  await expect(page).toHaveURL(new RegExp(`/lead-pipeline/${PAT_ID}\\?tab=proposal&read=proposal$`))
  await expect(page.getByRole('button', { name: 'Hide ▴' })).toBeVisible()
})

test('the tabs and the search, kept in the address; the current dashboard’s tab words', async ({ page }) => {
  await stubSeed({ agent_outputs: [...F().agent_outputs, ...recapRows()] })
  await signIn(page, '/deliverables')
  const tabs = page.getByRole('tablist', { name: 'Show' })
  await tabs.getByRole('tab', { name: /^For clients/ }).click()
  await expect(page).toHaveURL(/\/deliverables\?tab=clients$/)
  await expect(rows(page)).toHaveCount(2)
  await expect(page.getByTestId('dl-strip').getByRole('button', { name: '2 for clients' })).toHaveAttribute('aria-pressed', 'true')
  await page.getByTestId('dl-strip').getByRole('button', { name: '9 from Catalyst' }).click()
  await expect(page).toHaveURL(/\/deliverables\?tab=catalyst$/)
  await expect(rows(page)).toHaveCount(9)
  await expect(tabs.getByRole('tab', { name: /^Catalyst/ })).toHaveAttribute('aria-selected', 'true')
  // the search reads the deliverable, its category and its client
  const q = page.getByRole('searchbox', { name: 'Search reports' })
  await expect(q).toHaveAttribute('placeholder', 'Search reports or clients')
  await q.fill('harbor')
  await expect(rows(page).locator('b')).toHaveText(['Onboarding plan'])
  await q.fill('zzz')
  await expect(page.getByText('Nothing matches')).toBeVisible()
  await expect(page.getByText('Try another search.')).toBeVisible()
  await q.fill('')
  await tabs.getByRole('tab', { name: /^All/ }).click()
  await expect(page).toHaveURL(/\/deliverables$/)
  await expect(rows(page)).toHaveCount(11)

  // an address the current dashboard would give: its Calls tab is gone (All), canvas is For clients
  await page.goto('/deliverables?tab=call')
  await expect(page.getByRole('tablist', { name: 'Show' }).getByRole('tab', { name: /^All/ })).toHaveAttribute('aria-selected', 'true')
  await page.goto('/deliverables?tab=canvas')
  await expect(page.getByRole('tablist', { name: 'Show' }).getByRole('tab', { name: /^For clients/ })).toHaveAttribute('aria-selected', 'true')

  // 40 at a time
  const many = Array.from({ length: 45 }, (_, i) => ({
    id: 'r' + String(i).padStart(3, '0'), run_id: 'someone@example.com', agent: 'deliverable', title: 'Recap ' + i,
    created_at: new Date(Date.UTC(2026, 10, 1, 0, i)).toISOString(), data: { status: 'draft' },
  }))
  await stubSeed({ agent_outputs: many })
  await page.goto('/deliverables?tab=clients')
  await expect(rows(page)).toHaveCount(40)
  await page.getByRole('button', { name: 'Show more' }).click()
  await expect(rows(page)).toHaveCount(45)
  await expect(page.getByRole('button', { name: 'Show more' })).toHaveCount(0)
})

test('nothing yet: the empty list says what lands here', async ({ page }) => {
  await stubSeed({ agent_outputs: [], e1_leads: [] })
  await signIn(page, '/deliverables')
  await expect(page.getByTestId('dl-status')).toHaveText('0 reports')
  await expect(page.getByText('No reports yet')).toBeVisible()
  await expect(page.getByText('Catalyst documents and meeting recaps land here as they are made.')).toBeVisible()
})

/** The Make a deliverable dialog, opened from the page header. */
async function openMake(page: Page) {
  await page.getByRole('button', { name: 'Make a deliverable' }).click()
  const d = page.getByRole('dialog', { name: 'Meeting recap and next steps' })
  await expect(d.getByRole('tablist', { name: 'Start from' })).toBeVisible()
  return d
}
const prepCalls = async () => (await stubCalls()).filter((c) => c.path === '/webhook/catalyst-meeting-prep')

test('Make a deliverable from a lead: its calls, what it reads, the recap request, and Writing… for the team', async ({ page }) => {
  await signIn(page, '/deliverables')
  const d = await openMake(page)
  await expect(d.getByText('Canvas · Make a deliverable')).toBeVisible()
  await expect(d.getByRole('tab', { name: 'A lead' })).toHaveAttribute('aria-selected', 'true')
  // the leads by name, never the anonymizer's placeholder
  await expect(d.getByLabel('The lead').locator('option')).toHaveText([
    'Pick a lead…',
    'Casey Review · Review Lane LLC',
    'Jordan Merge · Merge Works',
    'Lee Client · Client Harbor Group',
    'Pat Example · Example Ridge Advisors',
    'Robin Sample · Sample Peak Partners',
    'Sam Synth · Synth Partners',
  ])
  await expect(d.getByRole('button', { name: 'Write the recap' })).toBeDisabled()
  await d.getByLabel('The lead').selectOption({ label: 'Robin Sample · Sample Peak Partners' })
  // Robin's recorded calls, newest first (the first picked), or the notes only
  const meeting = d.getByLabel('The meeting')
  await expect(meeting.locator('option')).toHaveText([/^Nov 4(, 2026)? · Discovery consultation with Robin · 45 min$/, /^Oct 20(, 2026)? · Intro call with Robin · 30 min$/, 'No recording: use my notes'])
  await expect(meeting).toHaveValue('9001')
  const reads = d.getByTestId('make-reads')
  await expect(reads.locator('li')).toHaveText([
    /^The transcript of Nov 4(, 2026)? · Discovery consultation with Robin · 45 min$/,
    'Your notes, when you add some',
    'The lead’s Catalyst documents, as background only (never quoted)',
    'Your house rules',
  ])
  await expect(reads).toContainText('Anything the meeting did not settle is marked TO CONFIRM.')
  await d.getByLabel('What was said, or anything to add (optional with a recorded call)').fill('Robin agreed to start with the intake paperwork in January.')
  // a double click sends one request
  await d.getByRole('button', { name: 'Write the recap' }).dblclick()
  await expect(toasts(page)).toContainText('Writing the meeting recap for Robin Sample. It lands on Deliverables as a draft in a minute or two.')
  await expect(d).toBeHidden()
  expect(await prepCalls()).toHaveLength(1)

  // the request: Catalyst · Meeting Prep, kind recap, the call, the notes then the transcript
  const [call] = await prepCalls()
  expect(call.body).toMatchObject({
    kind: 'recap', from: 'canvas', stage: 'recap', stageName: 'Meeting recap', docName: 'Meeting recap and next steps',
    leadEmail: 'robin.sample@example.com', email: 'robin.sample@example.com', emails: ['robin.sample@example.com'], prospectName: 'Robin Sample', companyName: 'Sample Peak Partners',
    callId: '9001', callTitle: 'Discovery consultation with Robin', callDate: '2026-11-04T17:00:00Z',
  })
  expect(call.body.auth).toBeTruthy()
  expect(String(call.body.transcript)).toMatch(
    /^NOTES FROM THE TEAM:\nRobin agreed to start with the intake paperwork in January\.\n\nCALL TRANSCRIPT \(Nov 4(, 2026)? · Discovery consultation with Robin · 45 min\):\nRobin Sample: We spend hours on onboarding paperwork\.\nQA Teammate: What would you stop doing first\?$/,
  )

  // kept for the team: Writing… on All and For clients, first
  const runs = (await stubRows<{ key: string; value: Record<string, { by: string; name: string; call: string; t0: string }> }>('ai_settings')).find((r) => r.key === 'deliverable_runs')!
  expect(runs.value['robin.sample@example.com']).toMatchObject({ by: TEAM.email, name: 'Robin Sample', call: 'Discovery consultation with Robin' })
  const w = rows(page).first()
  await expect(w).toHaveAttribute('data-key', 'run:robin.sample@example.com')
  await expect(w).toContainText('Meeting recap and next steps')
  await expect(w.locator('[data-tone]')).toHaveText(['Canvas · Meeting recap', 'Writing…'])
  await expect(w.getByRole('button')).toHaveCount(0)
  await expect(page.getByText('1 recap being written')).toBeVisible()
  // the numbers count finished reports: a recap being written is not one yet (v164)
  await expect(page.getByTestId('dl-strip').getByRole('button', { name: '0 for clients' })).toBeVisible()

  // one at a time for a lead
  const d2 = await openMake(page)
  await d2.getByLabel('The lead').selectOption({ label: 'Robin Sample · Sample Peak Partners' })
  await d2.getByRole('button', { name: 'Write the recap' }).click()
  await expect(d2.getByTestId('make-msg')).toHaveText('A recap for Robin Sample is being written. It lands on Deliverables in a minute or two.')
  expect(await prepCalls()).toHaveLength(1)
})

test('with no recording, the notes are needed; Meeting Prep turning it away says so', async ({ page }) => {
  await signIn(page, '/deliverables')
  const d = await openMake(page)
  await d.getByLabel('The lead').selectOption({ label: 'Lee Client · Client Harbor Group' })
  // Lee has no recorded call: the notes only
  await expect(d.getByLabel('The meeting').locator('option')).toHaveText(['No recording: use my notes'])
  await expect(d.getByTestId('make-reads').locator('li').first()).toHaveText('Your notes, when you add some')
  await d.getByRole('button', { name: 'Write the recap' }).click()
  await expect(d.getByTestId('make-msg')).toHaveText('Pick the recorded call, or write what was said in the meeting (a few lines at least).')
  expect(await prepCalls()).toHaveLength(0)

  await stubHook('catalyst-meeting-prep', 500, { message: 'down' })
  await d.getByLabel('What was said, or anything to add (optional with a recorded call)').fill('We agreed on a two-week pilot and Lee sends the logins.')
  await d.getByRole('button', { name: 'Write the recap' }).click()
  await expect(d.getByTestId('make-msg')).toHaveText('It could not start: Webhook returned 500')
  await expect(d).toBeVisible()
  expect((await stubRows<{ key: string }>('ai_settings')).some((r) => r.key === 'deliverable_runs')).toBe(false)
})

test('Make a deliverable from a recorded call: the lead on it, or the client record to create first', async ({ page }) => {
  const nora = {
    id: 9010, title: 'Intro with Nora', start: '2026-11-24T16:00:00Z', end: '2026-11-24T16:30:00Z',
    recorded_by: { name: TEAM.name, email: TEAM.email },
    invitees: [{ name: TEAM.name, email: TEAM.email }, { name: 'Nora New', email: 'nora@newco.example', external: true }],
  }
  await stubFathom({ connected: true, hint: 'ab12', items: [nora, ...fathomCalls()] })
  await signIn(page, '/deliverables')
  const d = await openMake(page)
  await d.getByRole('tab', { name: 'A recorded call' }).click()
  // the calls with someone from outside the team (the team sync is not one)
  await expect(d.getByLabel('The call').locator('option')).toHaveText([
    'Pick a recorded call…',
    /^Nov 24(, 2026)? · Intro with Nora · 30 min$/,
    /^Nov 4(, 2026)? · Discovery consultation with Robin · 45 min$/,
    /^Oct 30(, 2026)? · Catch-up with Pat · 20 min$/,
    /^Oct 20(, 2026)? · Intro call with Robin · 30 min$/,
  ])
  await d.getByLabel('The call').selectOption({ index: 1 })
  await expect(d.getByTestId('make-not-lead')).toContainText('Nora New is not a lead yet. Create the client record first, then make the recap.')
  await expect(d.getByRole('button', { name: 'Write the recap' })).toBeDisabled()
  await d.getByRole('button', { name: 'Create the client record' }).click()
  await expect(page.getByRole('dialog', { name: 'Create a client record for Nora New?' })).toBeVisible()
  await page.keyboard.press('Escape')

  const d2 = await openMake(page)
  await d2.getByRole('tab', { name: 'A recorded call' }).click()
  await d2.getByLabel('The call').selectOption({ index: 3 })
  await expect(d2.getByText('For Pat Example, Example Ridge Advisors.')).toBeVisible()
  await expect(d2.getByTestId('make-reads').locator('li')).toHaveText([
    /^The transcript of Oct 30(, 2026)? · Catch-up with Pat · 20 min$/,
    'Your notes, when you add some',
    'The CRM record in HubSpot',
    'The lead’s Catalyst documents, as background only (never quoted)',
    'Your house rules',
  ])
  // optional with a recorded call
  await d2.getByRole('button', { name: 'Write the recap' }).click()
  await expect(toasts(page)).toContainText('Writing the meeting recap for Pat Example.')
  const [call] = await prepCalls()
  expect(call.body).toMatchObject({ kind: 'recap', leadEmail: PAT, callId: '9004', callTitle: 'Catch-up with Pat' })
  expect(String(call.body.transcript)).toMatch(
    /^CRM RECORD \(HubSpot\): Pat Example · Managing Partner · Example Ridge Advisors · lifecycle stage: lead · lead status: NEW · website: example\.com\n\nCALL TRANSCRIPT \(Oct 30(, 2026)? · Catch-up with Pat · 20 min\):\nPat Example: Just checking in\.$/,
  )
})

test('Make a deliverable from an inquiry: a sign-up that is not a lead goes on the Lead pipeline first', async ({ page }) => {
  const recent = new Date(Date.now() - 2 * 3600e3).toISOString()
  await stubSeed({
    lp_signups: [
      { id: 'su-1', slug: 'ai-audit', name: 'Quinn Query', email: 'Quinn@Query.example', company: 'Query Co', job_title: 'Ops lead', answers: { budget: '10k', team_size: '12' }, created_at: recent },
    ],
    hubspot_contacts: [
      ...F().hubspot_contacts,
      { email: 'tom@halvern.example', first_name: 'Tom', last_name: 'Becker', company: 'Halvern Foods', job_title: 'COO', first_seen: new Date(Date.now() - 5 * 3600e3).toISOString() },
    ],
  })
  await signIn(page, '/deliverables')
  const d = await openMake(page)
  await d.getByRole('tab', { name: 'An inquiry' }).click()
  await expect(d.getByLabel('The inquiry').locator('option')).toHaveText([
    'Pick a sign-up or a new contact…',
    /^Quinn Query · Query Co · Sign-up on \/go\/ai-audit · \w{3} \d+$/,
    /^Tom Becker · Halvern Foods · New in HubSpot · \w{3} \d+$/,
  ])
  await d.getByLabel('The inquiry').selectOption({ index: 1 })
  await expect(d.getByTestId('make-sig-line')).toHaveText('Not a lead yet. Making the recap adds Quinn Query to the Lead pipeline in Prospect research.')
  await expect(d.getByLabel('The meeting').locator('option')).toHaveText(['No recording: use my notes'])
  await expect(d.getByTestId('make-reads').locator('li')).toHaveText(['Your notes, when you add some', 'The sign-up on /go/ai-audit and its answers', 'Your house rules'])
  await d.getByLabel('What was said, or anything to add (optional with a recorded call)').fill('Quinn wants the audit before the board meeting on the 12th.')
  await d.getByRole('button', { name: 'Write the recap' }).click()
  await expect(toasts(page)).toContainText('Writing the meeting recap for Quinn Query.')
  // on the Lead pipeline, in Prospect research, from the landing page
  const lead = (await stubRows<Record<string, unknown>>('e1_leads')).find((r) => r.email === 'quinn@query.example')
  expect(lead).toMatchObject({ prospect_name: 'Quinn Query', prospect_title: 'Ops lead', company_name: 'Query Co', lead_source: 'Landing page · ai-audit', stage: 'research' })
  const [call] = await prepCalls()
  expect(call.body).toMatchObject({ kind: 'recap', leadEmail: 'quinn@query.example', callId: '', callTitle: '', callDate: '', prospectName: 'Quinn Query' })
  expect(call.body.transcript).toBe(
    'NOTES FROM THE TEAM:\nQuinn wants the audit before the board meeting on the 12th.\n\n' +
      'LANDING PAGE SIGN-UP (/go/ai-audit): Quinn Query · Ops lead · Query Co\nbudget: 10k\nteam size: 12',
  )
  await expect(rows(page).first()).toHaveAttribute('data-key', 'run:quinn@query.example')

  // a HubSpot contact: its CRM record; a lead already is said so
  const d2 = await openMake(page)
  await d2.getByRole('tab', { name: 'An inquiry' }).click()
  await d2.getByLabel('The inquiry').selectOption({ index: 1 })
  await expect(d2.getByTestId('make-sig-line')).toHaveText('Already a lead: Quinn Query.')
  await d2.getByLabel('The inquiry').selectOption({ index: 2 })
  await expect(d2.getByTestId('make-reads').locator('li')).toHaveText(['Your notes, when you add some', 'The CRM record in HubSpot', 'Your house rules'])
})

test('a recap being written is followed until it lands; one older than 10 minutes is no longer shown', async ({ page }) => {
  const ago = (ms: number) => new Date(Date.now() - ms).toISOString()
  await stubSeed({
    ai_settings: [
      ...F().ai_settings,
      {
        key: 'deliverable_runs',
        value: {
          'robin.sample@example.com': { t0: ago(60_000), by: 'erica.example@aiparagonconsulting.com', name: 'Robin Sample', call: 'Intro call with Robin' },
          'pat.example@example.com': { t0: ago(11 * 60_000), by: TEAM.email, name: 'Pat Example', call: '' },
        },
      },
    ],
  })
  await signIn(page, '/deliverables')
  await expect(rows(page).first()).toHaveAttribute('data-key', 'run:robin.sample@example.com')
  await expect(page.locator('[data-key="run:pat.example@example.com"]')).toHaveCount(0)
  await expect(page.getByText('1 recap being written')).toBeVisible()
  // every number counts finished reports, as the status line does: the recap being written is said apart (v164)
  await expect(page.getByTestId('dl-status')).toHaveText('8 reports')
  await expect(page.getByTestId('dl-strip').getByRole('button')).toHaveText(['8 reports', '0 for clients', '8 from Catalyst'])
  await expect(page.getByRole('tablist', { name: 'Show' }).getByRole('tab')).toHaveText(['All 8', 'For clients 0', 'Catalyst 8'])
  await expect(page.locator('html')).toHaveAttribute('data-recap-check', 'on')

  // Meeting Prep saves the recap (as the workflow does, with its own credentials)
  await stubSeed({
    agent_outputs: [
      ...F().agent_outputs,
      {
        id: '60000000-0000-4000-8000-000000000003', run_id: 'robin.sample@example.com', agent: 'deliverable', title: 'Recap: Sample Peak Partners', created_at: new Date().toISOString(),
        content_md: '# Recap: Sample Peak Partners\n\n## Summary\nMade up.', data: { kind: 'recap', status: 'draft' },
      },
    ],
  })
  await expect(toasts(page)).toContainText('The meeting recap for Robin Sample is ready to check.', { timeout: 20_000 })
  await expect(page.locator('[data-key="run:robin.sample@example.com"]')).toHaveCount(0)
  const got = row(page, 'Recap: Sample Peak Partners')
  await expect(got.locator('[data-tone]').nth(1)).toHaveText('Draft · check before sending')
  await expect(page.getByText('1 recap being written')).toHaveCount(0)
  // once it lands it is a report, and every number counts it
  await expect(page.getByTestId('dl-status')).toHaveText('9 reports')
  await expect(page.getByTestId('dl-strip').getByRole('button')).toHaveText(['9 reports', '1 for clients', '8 from Catalyst'])
  await expect(page.locator('html')).not.toHaveAttribute('data-recap-check', 'on')
})

test('the reader: TO CONFIRM, copy, edit with the agent’s version kept, Save as PDF, mark ready and back to draft', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await stubSeed({ agent_outputs: [...F().agent_outputs, ...recapRows()] })
  await signIn(page, '/deliverables')
  await row(page, 'Recap: Example Ridge Advisors').getByRole('button', { name: 'Open file' }).click()
  await expect(page).toHaveURL(new RegExp(`/deliverables\\?recap=${RECAP_PAT}$`))
  const r = page.getByRole('dialog', { name: 'Recap: Example Ridge Advisors' })
  await expect(r.getByText('Canvas · Meeting recap · Draft')).toBeVisible()
  await expect(r.getByTestId('recap-meta')).toHaveText(/^Pat Example · Example Ridge Advisors · From Catch-up with Pat \(Oct 30(, 2026)?\) · Written Nov 20(, 2026)?$/)
  await expect(r.getByTestId('recap-todo')).toHaveText('1 thing marked TO CONFIRM. Settle it (Edit) before sending.')
  // the recap without its H1 (the title is the heading), its marker marked
  const doc = r.getByTestId('recap-doc')
  await expect(doc.locator('h1')).toHaveCount(0)
  await expect(doc.locator('h2')).toHaveText(['Summary', 'Next steps'])
  await expect(doc.locator('mark')).toHaveText(['[TO CONFIRM: start date]'])
  await expect(r.getByRole('link', { name: 'Open lead' })).toHaveAttribute('href', `/lead-pipeline/${PAT_ID}`)

  // Copy: plain text, the markdown marks taken out
  await r.getByRole('button', { name: 'Copy' }).click()
  await expect(toasts(page)).toContainText('Copied. Paste it into your email.')
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
    'Recap: Example Ridge Advisors\n\nSummary\nWe met Pat about intake. The start date is [TO CONFIRM: start date].\n\nNext steps\n1. Send the intake map (QA Teammate, Friday)\n2. Book the review',
  )

  // Mark ready asks again while something is TO CONFIRM
  const saved = async () => (await stubRows<Record<string, unknown>>('agent_outputs')).find((x) => x.id === RECAP_PAT)!
  await r.getByRole('button', { name: 'Mark ready for the client' }).click()
  await expect(r.getByTestId('recap-msg')).toHaveText('1 thing still marked TO CONFIRM. Click again to mark it ready anyway.')
  expect(((await saved()).data as { status: string }).status).toBe('draft')
  await r.getByRole('button', { name: 'Mark ready for the client' }).click()
  await expect(toasts(page)).toContainText('Marked ready for the client.')
  await expect(r.getByText('Canvas · Meeting recap · Ready for the client')).toBeVisible()
  await expect.poll(async () => (await saved()).data).toMatchObject({ status: 'ready', ready: { by: TEAM.email }, call: { title: 'Catch-up with Pat' } })
  await expect(row(page, 'Recap: Example Ridge Advisors').locator('[data-tone]').nth(1)).toHaveText('Ready for the client')
  await r.getByRole('button', { name: 'Back to draft' }).click()
  await expect(toasts(page)).toContainText('Back to draft.')
  await expect.poll(async () => (await saved()).data).toMatchObject({ status: 'draft', ready: null })

  // Edit: the markdown; too short is refused; a save keeps the agent's version once
  await r.getByRole('button', { name: 'Edit' }).click()
  const box = r.getByRole('textbox', { name: 'The recap, in markdown (# title, ## sections, - bullets, 1. steps, **bold**)' })
  await expect(box).toHaveValue(PAT_MD)
  await expect(box).toBeFocused()
  await box.fill('# Hi')
  await r.getByRole('button', { name: 'Save changes' }).click()
  await expect(r.getByTestId('recap-msg')).toHaveText('The recap is too short to save.')
  const v2 = '# Recap: Example Ridge, revised\n\n## Summary\nWe met **Pat** about intake. The pilot starts on January 12.\n\n## Next steps\n1. Send the intake map'
  await box.fill(v2)
  await r.getByRole('button', { name: 'Save changes' }).click()
  await expect(toasts(page)).toContainText('Saved. Save as PDF prints this version.')
  const r2 = page.getByRole('dialog', { name: 'Recap: Example Ridge, revised' })
  await expect(r2.getByTestId('recap-meta')).toHaveText(/ · edited by qa\.teammate$/)
  await expect(r2.getByTestId('recap-todo')).toHaveCount(0)
  await expect.poll(async () => (await saved()).content_md).toBe(v2)
  const one = await saved()
  expect(one).toMatchObject({
    title: 'Recap: Example Ridge, revised', edited_by_human: true,
    snapshot: { content_md: PAT_MD, title: 'Recap: Example Ridge Advisors', written_at: '2026-11-20T15:00:00Z' },
    data: { status: 'draft', edited: { by: TEAM.email }, call: { id: '9004' } },
  })
  // a second edit keeps the first version as the agent's
  await r2.getByRole('button', { name: 'Edit' }).click()
  await r2.getByRole('textbox').fill(v2 + '\n2. Book the review')
  await r2.getByRole('button', { name: 'Save changes' }).click()
  await expect.poll(async () => (await saved()).content_md).toBe(v2 + '\n2. Book the review')
  expect(((await saved()).snapshot as { content_md: string }).content_md).toBe(PAT_MD)
  await expect(row(page, 'Recap: Example Ridge, revised')).toHaveCount(1)

  // Save as PDF: the saved recap alone, its title as the heading
  await page.evaluate(() => {
    ;(window as unknown as { __apPrint: (w: Window) => void }).__apPrint = (w) => {
      ;(window as unknown as { __printed: unknown }).__printed = {
        title: w.document.title,
        h1: [...w.document.querySelectorAll('h1')].map((h) => h.textContent),
        h2: [...w.document.querySelectorAll('.recap-doc h2')].map((h) => h.textContent),
        print: [...w.document.querySelectorAll('style')].some((s) => (s.textContent ?? '').includes('@page{size:letter')),
      }
    }
  })
  const popup = page.waitForEvent('popup')
  await r2.getByRole('button', { name: 'Save as PDF' }).click()
  await popup
  await expect.poll(() => page.evaluate(() => (window as unknown as { __printed?: unknown }).__printed)).toEqual({
    title: 'Recap: Example Ridge, revised',
    h1: ['Recap: Example Ridge, revised'],
    h2: ['Summary', 'Next steps'],
    print: true,
  })

  // a reload keeps it open; closing it leaves the address
  await page.reload()
  await expect(page.getByRole('dialog', { name: 'Recap: Example Ridge, revised' })).toBeVisible()
  await page.getByRole('dialog', { name: 'Recap: Example Ridge, revised' }).getByRole('button', { name: 'Close' }).click()
  await expect(page).toHaveURL(/\/deliverables$/)
  // a recap that is not on file
  await page.goto('/deliverables?recap=60000000-0000-4000-8000-000000000099')
  await expect(page.getByRole('dialog', { name: 'Meeting recap and next steps' }).getByRole('alert')).toHaveText('This recap is not on file any more.')
})

test('Today and Updates open Canvas here: Write a meeting recap, Run a deliverable’s recap, a recap in the updates', async ({ page }) => {
  const USER = '00000000-0000-4000-8000-0000000000a1'
  const recent = new Date(Date.now() - 3600e3).toISOString()
  await stubSeed({
    ap_prefs: [{ user_id: USER, prefs: { rd: { v154: { base: new Date(Date.now() - 7 * 864e5).toISOString(), read: {}, quick: ['recap', 'deliverable'] } } }, updated_at: recent }],
    agent_outputs: [...F().agent_outputs, { ...recapRows()[0], created_at: recent }],
  })
  await signIn(page, '/today')
  const quick = page.getByTestId('quick-start')
  await expect(quick.getByRole('link', { name: /^Write a meeting recap/ })).toHaveAttribute('href', '/deliverables?make=1')
  await quick.getByRole('link', { name: /^Write a meeting recap/ }).click()
  await expect(page).toHaveURL(/\/deliverables$/)
  const d = page.getByRole('dialog', { name: 'Meeting recap and next steps' })
  await expect(d.getByLabel('The lead')).toHaveValue('')
  await page.keyboard.press('Escape')

  await page.goto('/today')
  await page.getByTestId('quick-start').getByRole('button', { name: /^Run a deliverable/ }).click()
  const run = page.getByRole('dialog', { name: 'Run a deliverable' })
  await run.getByRole('combobox').nth(0).selectOption({ label: 'Robin Sample · Sample Peak Partners' })
  await run.getByRole('combobox').nth(1).selectOption({ label: 'Meeting recap and next steps · Canvas' })
  await expect(run.getByTestId('recap-note')).toHaveText('Continue opens Make a deliverable on Deliverables, with this client picked: pick the meeting, add notes, and it writes the recap.')
  await expect(run.getByRole('link', { name: 'Continue' })).toHaveAttribute('href', `/deliverables?make=1&lead=${ROBIN_ID}`)
  await run.getByRole('link', { name: 'Continue' }).click()
  await expect(page).toHaveURL(/\/deliverables$/)
  await expect(page.getByRole('dialog', { name: 'Meeting recap and next steps' }).getByLabel('The lead')).toHaveValue(ROBIN_ID)
  await expect(page.getByRole('dialog', { name: 'Meeting recap and next steps' }).getByLabel('The meeting')).toHaveValue('9001')
  await page.keyboard.press('Escape')

  // a recap in the latest updates opens in the reader
  await page.goto('/updates')
  await page.getByRole('link', { name: /Meeting recap ready for Pat Example/ }).click()
  await expect(page).toHaveURL(new RegExp(`/deliverables\\?recap=${RECAP_PAT}$`))
  await expect(page.getByRole('dialog', { name: 'Recap: Example Ridge Advisors' })).toBeVisible()
})

test('on a phone: the rows wrap inside the screen, and the dialog and the reader fit', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await stubSeed({ agent_outputs: [...F().agent_outputs, ...recapRows()] })
  await signIn(page, '/deliverables')
  await expect(rows(page)).toHaveCount(11)
  const fits = () => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)
  expect(await fits()).toBe(true)
  const pr = row(page, 'Recap: Example Ridge Advisors')
  for (const name of ['Open file', 'Open client folder']) {
    const b = await pr.getByRole(name === 'Open file' ? 'button' : 'link', { name }).boundingBox()
    expect(b!.x).toBeGreaterThanOrEqual(0)
    expect(b!.x + b!.width).toBeLessThanOrEqual(390)
  }
  const d = await openMake(page)
  const db = await d.boundingBox()
  expect(db!.width).toBeLessThanOrEqual(390)
  await d.getByLabel('The lead').selectOption({ label: 'Robin Sample · Sample Peak Partners' })
  await expect(d.getByRole('button', { name: 'Write the recap' })).toBeInViewport()
  await page.keyboard.press('Escape')
  await pr.getByRole('button', { name: 'Open file' }).click()
  const r = page.getByRole('dialog', { name: 'Recap: Example Ridge Advisors' })
  await expect(r.getByTestId('recap-doc')).toBeVisible()
  expect((await r.boundingBox())!.width).toBeLessThanOrEqual(390)
  expect(await fits()).toBe(true)
})
