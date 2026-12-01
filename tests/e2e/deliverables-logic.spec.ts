import { expect, test } from '@playwright/test'
import { fixtures } from '../stub/fixtures.mjs'
import {
  type MakeCall, type RecapRun, answersText, bodyOf, callLine, callsFor, catalystRows, clientCalls, dlTab, inquiriesOf, landed, leadOfCall, liveRuns,
  makeLeads, newestFirst, plainText, readsList, recapMeta, recapNotes, recapRows, recapRunsFrom, recapView, runRows, shownRows, titleOf, todoCount, withRun,
} from '../../src/lib/canvas/deliverables'
import { type LeadRow, type OutRow, buildLeads } from '../../src/lib/catalyst/leads'
import { leadId } from '../../src/lib/catalyst/lead-id'
import { STAGES, stagesNamed } from '../../src/lib/catalyst/stages'

// Canvas · Deliverables' rules (the current dashboard's v115, v132, v148 and v157), without a browser: the rows the list
// shows, the tabs and the search, the recaps being written, what Make a deliverable offers and sends, and the reader.

const F = fixtures() as unknown as { e1_leads: LeadRow[]; agent_outputs: OutRow[] }
const PAT = 'pat.example@example.com'
const NOW = Date.parse('2026-11-25T12:00:00Z')

function leadsAnd(outs: OutRow[] = []) {
  const { leads, outs: all } = buildLeads(F.e1_leads, [...F.agent_outputs, ...outs])
  return { leads: leads.map((l) => ({ ...l, id: leadId(l) })), outs: all }
}

test('the Catalyst rows: the older documents, the client proposal and the meeting prep, each opening at its tab', () => {
  const proposal: OutRow = { id: 'cp1', run_id: PAT, agent: 'client_proposal', title: 'Proposal', created_at: '2026-11-06T15:00:00Z', data: {} }
  const { leads, outs } = leadsAnd([proposal])
  const names = { consultation: 'Kickoff call' }
  const rows = newestFirst(catalystRows(leads, outs, stagesNamed(names), names))
  expect(rows.map((r) => r.who + ': ' + r.title)).toEqual([
    'Pat Example: Client proposal',
    'Robin Sample: Pre-meeting prospect brief',
    'Lee Client: Onboarding plan',
    'Sam Synth: Pre-meeting prospect brief',
    'Pat Example: Proposal presentation',
    'Pat Example: Follow-up guide',
    'Pat Example: Assessment report',
    'Pat Example: Consultation guide',
    'Pat Example: Pre-meeting prospect brief',
  ])
  const pat = leadId({ prospect_name: 'Pat Example', email: PAT })
  const by = (t: string, who = 'Pat Example') => rows.find((r) => r.title === t && r.who === who)!
  // the category says the stage by the team's name; the follow-up guide is an earlier run's
  expect(by('Consultation guide')).toMatchObject({ kind: 'Catalyst · Kickoff call', href: `/lead-pipeline/${pat}?tab=consultation`, folder: `/lead-pipeline/${pat}?tab=files`, url: '' })
  expect(by('Follow-up guide')).toMatchObject({ kind: 'Catalyst · Follow-up (earlier runs)', href: `/lead-pipeline/${pat}?tab=followup` })
  // the PDF the growth plan saved (data.pdfUrl); the proposal opens read
  expect(by('Proposal presentation')).toMatchObject({ kind: 'Catalyst · Proposal', url: 'https://drive.google.com/file/d/pdfPatGrowth00000000000001/view', when: '2026-10-16T09:00:00Z' })
  expect(by('Client proposal')).toMatchObject({ kind: 'Catalyst · Proposal for the client', href: `/lead-pipeline/${pat}?tab=proposal&read=proposal`, url: '' })
  expect(by('Client proposal').org).toBe('Example Ridge Advisors')
  // a prospect brief that is only a link on the lead: its link is the PDF, its date the lead's
  expect(by('Pre-meeting prospect brief', 'Robin Sample')).toMatchObject({
    url: 'https://docs.google.com/document/d/docRobinResearch00000001/edit', when: '2026-11-04T10:00:00Z', kind: 'Catalyst · Prospect research',
  })
  expect(by('Onboarding plan', 'Lee Client')).toMatchObject({ kind: 'Catalyst · Onboarding', href: expect.stringMatching(/\?tab=onboarding$/) })
  // a link that is not a web address is no PDF and no document
  const odd = buildLeads([{ email: 'x@example.com', prospect_name: 'Xan', interview_url: 'javascript:alert(1)' }], [])
  expect(catalystRows(odd.leads.map((l) => ({ ...l, id: 'xan' })), [], STAGES)).toEqual([])
})

test('the recaps: their client from the lead (else from the recap), their status, and a folder only for a lead', () => {
  const { leads } = leadsAnd()
  const rows = recapRows(
    [
      { id: 'r1', run_id: 'Pat.Example@example.com', title: 'Recap: Example Ridge', created_at: '2026-11-20T10:00:00Z', data: { status: 'draft' } },
      { id: 'r2', run_id: 'nia@new.example', title: '', created_at: '2026-11-21T10:00:00Z', data: JSON.stringify({ status: 'ready', prospectName: 'Nia New', companyName: 'New Co' }) },
    ],
    leads,
  )
  expect(rows[0]).toMatchObject({ key: 'dl:r1', src: 'canvas', title: 'Recap: Example Ridge', kind: 'Canvas · Meeting recap', who: 'Pat Example', org: 'Example Ridge Advisors', status: 'draft', recapId: 'r1' })
  expect(rows[0].folder).toMatch(/^\/lead-pipeline\/pat-example-[0-9a-f]{10}\?tab=files$/)
  expect(rows[1]).toMatchObject({ title: 'Meeting recap and next steps', who: 'Nia New', org: 'New Co', status: 'ready', folder: '' })
})

test('the tabs and the search; the current dashboard’s words for the tabs', () => {
  expect([dlTab(null), dlTab('clients'), dlTab('canvas'), dlTab('catalyst'), dlTab('e1'), dlTab('call'), dlTab('nope')]).toEqual([
    'all', 'clients', 'clients', 'catalyst', 'catalyst', 'all', 'all',
  ])
  const { leads, outs } = leadsAnd()
  const rows = [...catalystRows(leads, outs, STAGES), ...recapRows([{ id: 'r1', run_id: PAT, title: 'Recap for Pat', created_at: '2026-11-20T10:00:00Z' }], leads)]
  expect(shownRows(rows, 'clients', '').map((r) => r.key)).toEqual(['dl:r1'])
  expect(shownRows(rows, 'catalyst', '').every((r) => r.src === 'e1')).toBe(true)
  // the search reads the deliverable, the category and the client
  expect(shownRows(rows, 'all', 'harbor').map((r) => r.title)).toEqual(['Onboarding plan'])
  expect(shownRows(rows, 'all', 'canvas').map((r) => r.title)).toEqual(['Recap for Pat'])
  expect(shownRows(rows, 'all', 'nothing like it')).toEqual([])
})

test('recaps being written: kept for the team, shown until one lands or for 10 minutes', () => {
  const runs = recapRunsFrom({
    'robin.sample@example.com': { t0: '2026-11-25T11:55:00Z', by: 'qa.teammate@aiparagonconsulting.com', name: 'Robin Sample', call: 'Intro' },
    'Pat.Example@example.com': { t0: '2026-11-25T11:40:00Z', by: 'x', name: 'Pat Example' },
    'nobody': { t0: '2026-11-25T11:59:00Z' },
    'lee.client@example.com': { t0: 'not a date' },
  })
  expect(runs.map((r) => r.email)).toEqual(['robin.sample@example.com', 'pat.example@example.com'])
  // Pat's started 20 minutes ago: no longer shown
  expect(liveRuns(runs, [], NOW).map((r) => r.email)).toEqual(['robin.sample@example.com'])
  // a recap for Robin written since it started (a minute's slack) lands it; one from before does not
  const before = { run_id: 'robin.sample@example.com', created_at: '2026-11-25T11:50:00Z' }
  const after = { run_id: 'Robin.Sample@example.com', created_at: '2026-11-25T11:54:30Z' }
  expect(landed(runs[0], [before])).toBe(false)
  expect(landed(runs[0], [after])).toBe(true)
  expect(liveRuns(runs, [after], NOW)).toEqual([])
  // as rows: on All and For clients, not on Catalyst; the search reads the client
  expect(runRows(runs.slice(0, 1), 'all', '')).toEqual([
    { key: 'run:robin.sample@example.com', src: 'canvas', title: 'Meeting recap and next steps', kind: 'Canvas · Meeting recap', who: 'Robin Sample', org: '', when: '2026-11-25T11:55:00Z', url: '', href: '', folder: '' },
  ])
  expect(runRows(runs, 'catalyst', '')).toEqual([])
  expect(runRows(runs, 'clients', 'robin').length).toBe(1)
  expect(runRows(runs, 'clients', 'recap').length).toBe(2)
  // writing a run: this one first, older ones dropped, another lead's kept
  const run: RecapRun = { email: 'robin.sample@example.com', t0: '2026-11-25T12:00:00Z', by: 'me', name: 'Robin Sample', call: '' }
  const other: RecapRun = { email: 'lee.client@example.com', t0: '2026-11-25T11:58:00Z', by: 'b', name: 'Lee Client', call: '' }
  expect(withRun([...runs, other], run, NOW)).toEqual({
    'lee.client@example.com': { t0: '2026-11-25T11:58:00Z', by: 'b', name: 'Lee Client', call: '' },
    'robin.sample@example.com': { t0: '2026-11-25T12:00:00Z', by: 'me', name: 'Robin Sample', call: '' },
  })
})

const call = (id: string, start: string, guests: string[], filedTo = '', minutes = 30): MakeCall => ({
  id, title: 'Call ' + id, start, minutes, guests: guests.map((e) => ({ name: e.split('@')[0], email: e })), filedTo,
})

test('Make a deliverable: the calls it offers, a lead’s calls, the lead on a call', () => {
  const C = [
    call('1', '2026-11-04T17:00:00Z', ['qa.teammate@aiparagonconsulting.com', 'robin.sample@example.com']),
    call('2', '2026-11-10T17:00:00Z', ['qa.teammate@aiparagonconsulting.com']),
    call('3', '2026-11-12T17:00:00Z', ['robin.sample@example.com'], 'pat.example@example.com'),
    call('4', '2026-11-14T17:00:00Z', ['nora@new.example']),
  ]
  // with someone from outside, newest first
  expect(clientCalls(C).map((c) => c.id)).toEqual(['4', '3', '1'])
  const robin = { emails: ['Robin.Sample@example.com'] }
  // Robin's, not one filed under another lead
  expect(callsFor(C, robin).map((c) => c.id)).toEqual(['1'])
  expect(callsFor(C, null, 'nora@new.example').map((c) => c.id)).toEqual(['4'])
  expect(callsFor(C, null, '')).toEqual([])
  const leads = [{ id: 'r', emails: ['robin.sample@example.com'] }]
  expect(leadOfCall(C[0], leads)?.id).toBe('r')
  expect(leadOfCall(C[3], leads)).toBeNull()
  expect(callLine({ title: 'Intro', minutes: 45 }, 'Nov 4')).toBe('Nov 4 · Intro · 45 min')
  expect(callLine({ title: '', minutes: 0 }, '')).toBe('A call')
  // the leads it offers, by name, never the anonymizer's placeholder
  expect(makeLeads([{ email: 'b@x.com', name: 'Bo' }, { email: 'contact@deltaadvisory.com', name: 'Al' }, { email: 'a@x.com', name: 'Ann' }]).map((l) => l.name)).toEqual(['Ann', 'Bo'])
})

test('the inquiries: sign-ups once per email, then contacts HubSpot first saw in the last 14 days', () => {
  const I = inquiriesOf(
    [
      { id: 's1', slug: 'ai-audit', name: 'Quinn Query', email: 'Quinn@Query.example', company: 'Query Co', job_title: 'Ops lead', answers: { budget: '10k', team_size: ['12', 'growing'], empty: '' }, created_at: '2026-11-24T10:00:00Z' },
      { id: 's0', slug: 'ai-audit', name: 'Quinn again', email: 'quinn@query.example', created_at: '2026-11-20T10:00:00Z' },
      { id: 's2', slug: '', name: '', email: '', created_at: '2026-11-24T11:00:00Z' },
    ],
    [
      { email: 'tom@halvern.example', first_name: 'Tom', last_name: 'Becker', company: 'Halvern Foods', first_seen: '2026-11-23T10:00:00Z' },
      { email: 'old@old.example', first_name: 'Old', first_seen: '2026-10-01T10:00:00Z' },
      { email: 'someone@aiparagonconsulting.com', first_name: 'Team', first_seen: '2026-11-24T10:00:00Z' },
      { email: 'quinn@query.example', first_name: 'Quinn', first_seen: '2026-11-24T12:00:00Z' },
    ],
    NOW,
  )
  expect(I.map((x) => x.key)).toEqual(['su:s1', 'hs:tom@halvern.example'])
  expect(I[0]).toMatchObject({ kind: 'su', email: 'quinn@query.example', name: 'Quinn Query', page: 'ai-audit', answers: 'budget: 10k\nteam size: 12, growing' })
  expect(I[1]).toMatchObject({ kind: 'hs', name: 'Tom Becker', company: 'Halvern Foods' })
  expect(answersText('{"why":"A very long answer"}')).toBe('why: A very long answer')
  expect(answersText({ x: 'y'.repeat(400) })).toBe('x: ' + 'y'.repeat(299) + '…')
})

test('what the run reads, and the notes it sends (the transcript is what gets cut)', () => {
  expect(readsList({ call: 'Nov 4 · Intro · 30 min', signup: null, crm: true, lead: true })).toEqual([
    'The transcript of Nov 4 · Intro · 30 min',
    'Your notes, when you add some',
    'The CRM record in HubSpot',
    'The lead’s Catalyst documents, as background only (never quoted)',
    'Your house rules',
  ])
  expect(readsList({ call: null, signup: { kind: 'su', page: 'ai-audit', answers: 'budget: 10k' }, crm: false, lead: false })).toEqual([
    'Your notes, when you add some',
    'The sign-up on /go/ai-audit and its answers',
    'Your house rules',
  ])
  const crm = { email: PAT, first_name: 'Pat', last_name: 'Example', company: 'Example Ridge Advisors', job_title: 'Managing Partner', lifecycle_stage: 'lead' }
  const notes = recapNotes({
    note: '  They agreed to a pilot.  ',
    crm,
    signup: { kind: 'su', page: 'ai-audit', name: 'Quinn Query', title: 'Ops lead', company: 'Query Co', answers: 'budget: 10k' },
    call: { line: 'Nov 4 · Intro · 30 min', text: 'Pat: Hello.' },
  })
  expect(notes).toBe(
    'NOTES FROM THE TEAM:\nThey agreed to a pilot.\n\n' +
      'CRM RECORD (HubSpot): Pat Example · Managing Partner · Example Ridge Advisors · lifecycle stage: lead\n\n' +
      'LANDING PAGE SIGN-UP (/go/ai-audit): Quinn Query · Ops lead · Query Co\nbudget: 10k\n\n' +
      'CALL TRANSCRIPT (Nov 4 · Intro · 30 min):\nPat: Hello.',
  )
  // a HubSpot inquiry has no sign-up part; nothing at all is empty
  expect(recapNotes({ note: '', crm: null, signup: { kind: 'hs', page: '', name: 'Tom', title: '', company: '', answers: '' }, call: null })).toBe('')
  const long = recapNotes({ note: 'Short note.', crm: null, signup: null, call: { line: 'x', text: 'y'.repeat(60_000) } })
  expect(long.length).toBe(44_000)
  expect(long.startsWith('NOTES FROM THE TEAM:\nShort note.')).toBe(true)
})

test('the reader: TO CONFIRM, the title, plain text, the meta line', () => {
  const md = '# Recap: Example Ridge\n\n## Summary\nWe met **Pat**. Start on [TO CONFIRM: date].\n\n## Next steps\n* Send the plan [FILL IN: owner]\n- *Book* the review\n\n\n\nThanks.'
  expect(todoCount(md)).toBe(2)
  expect(todoCount('Nothing to settle')).toBe(0)
  expect(bodyOf(md).startsWith('\n## Summary')).toBe(true)
  expect(titleOf('# A **new** `title`\n\ntext', 'Old')).toBe('A new title')
  expect(titleOf('no heading here', 'Old')).toBe('Old')
  expect(titleOf('no heading here', '')).toBe('Meeting recap and next steps')
  expect(plainText(md)).toBe(
    'Recap: Example Ridge\n\nSummary\nWe met Pat. Start on [TO CONFIRM: date].\n\nNext steps\n- Send the plan [FILL IN: owner]\n- Book the review\n\nThanks.',
  )
  const v = recapView(
    {
      id: 'r1', run_id: PAT, title: 'Recap', created_at: '2026-11-20T10:00:00Z', content_md: md,
      data: { status: 'ready', call: { title: 'Catch-up with Pat', date: '2026-10-30T16:00:00Z' }, edited: { at: '2026-11-21T10:00:00Z', by: 'erica.example@aiparagonconsulting.com' }, ready: { at: 'x', by: 'y' } },
    },
    { email: PAT, emails: [PAT], prospect_name: 'Pat Example', company_name: 'Example Ridge Advisors', id: 'pat-1' },
  )
  expect(v).toMatchObject({ status: 'ready', leadId: 'pat-1', who: 'Pat Example', org: 'Example Ridge Advisors', call: { title: 'Catch-up with Pat' } })
  expect(recapMeta(v, (iso) => iso.slice(5, 10))).toBe('Pat Example · Example Ridge Advisors · From Catch-up with Pat (10-30) · Written 11-20 · edited by erica.example')
  const bare = recapView({ id: 'r2', run_id: 'nia@new.example', content_md: '', data: { prospectName: 'Nia New' } }, null)
  expect(bare).toMatchObject({ title: 'Meeting recap and next steps', status: 'draft', leadId: '', who: 'Nia New', edited: null, ready: null })
  expect(recapMeta(bare, () => '')).toBe('Nia New')
})
