import { expect, test } from '@playwright/test'
import { badgeOf, cfClients, cfRows, cfShown, clientLabel, previewHref } from '../../src/lib/catalyst/client-files'
import { stagesNamed } from '../../src/lib/catalyst/stages'
import { KINDS, type DelivRow, deliverableItems, kindLabel, parseKey, todoMarks, viewOf } from '../../src/lib/touchpoint/approvals'
import { fbKey } from '../../src/lib/touchpoint/feedback'
import { KIND_PROD, RUN_AGENTS, agentRuns, runCounts, runTabOf, runsLine } from '../../src/lib/touchpoint/home'
import { KIND_TONE } from '../../src/lib/touchpoint/seen'
import { type ListTask, callTodos, rowKey, taskChip, taskList, taskListEmpty, taskListSub, teamTodos } from '../../src/lib/touchpoint/task-list'
import { PAGES, PORTED, listed, pageForPath, PRODUCTS } from '../../src/lib/nav'
import { normMeta, normOutput } from '../../src/lib/catalyst/calls'
import { teamTasksOf } from '../../src/lib/touchpoint/home'

// The current dashboard's v166, checked without a browser: Deliverables in Approvals, Agent runs, Tasks as one list,
// Client files and the new pages' place in the app. Everyone here is made up (example.com).

const NOW = Date.parse('2026-12-01T18:00:00Z')
const H = 36e5
const D = 864e5
const at = (ms: number) => new Date(NOW - ms).toISOString()
const U = (n: number) => '00000000-0000-4000-8000-0000000dd' + String(n).padStart(3, '0')
const PAT = 'pat.example@example.com'

const recap = (n: number, o: Partial<DelivRow> = {}): DelivRow => ({
  id: U(n), agent: 'deliverable', email: PAT, title: 'Meeting recap: Example Ridge Advisors', md: '# Recap\n\nWe agreed the pilot.', status: 'draft', docTitle: '',
  name: 'Pat Example', company: 'Example Ridge Advisors', at: at(3 * H), ...o,
})
const proposal = (n: number, o: Partial<DelivRow> = {}): DelivRow => ({
  id: U(n), agent: 'client_proposal', email: PAT, title: 'Client proposal', md: '', status: '', docTitle: 'Proposal and Scope of Work', name: 'Pat Example',
  company: 'Example Ridge Advisors', at: at(4 * H), ...o,
})

test('the new pages: Touchpoint’s two are reached from Today, Client files sits in Catalyst after Calls', () => {
  expect(PAGES).toHaveLength(30)
  for (const s of ['attention', 'agent-runs', 'client-files']) expect(PORTED.has(s)).toBe(true)
  expect(pageForPath('/attention')).toMatchObject({ product: 'touchpoint', title: 'Needs your attention', hidden: true })
  expect(pageForPath('/agent-runs')).toMatchObject({ product: 'touchpoint', title: 'Agent runs', hidden: true })
  expect(pageForPath('/client-files')).toMatchObject({ product: 'catalyst', title: 'Client files', legacy: 'client-files' })
  expect(listed(PRODUCTS[0]).map((p) => p.label)).toEqual(['Today', 'Approvals', 'Tasks', 'Updates', 'Calendar'])
  expect(listed(PRODUCTS[1]).map((p) => p.label)).toEqual(['Overview', 'Lead pipeline', 'HubSpot contacts', 'Calls', 'Client files'])
  // a feedback note left on each is on the same page in both apps
  expect(fbKey('/attention')).toBe('fb:attention')
  expect(fbKey('/agent-runs')).toBe('fb:agentruns')
  expect(fbKey('/client-files')).toBe('fb:clientfiles')
})

test('Deliverables in Approvals: recap drafts and the newest client proposal not marked reviewed, newest first', () => {
  const rows = [
    recap(1, { at: at(2 * H), title: 'Meeting recap: second call', md: 'Start on [TO CONFIRM: the start date] and [FILL IN: the owner].' }),
    recap(2),
    recap(3, { status: 'ready', at: at(H) }),
    proposal(4),
    proposal(5, { at: at(5 * D), docTitle: 'An older proposal' }),
    proposal(6, { email: 'contact@deltaadvisory.com' }),
    recap(7, { email: 'nia.new@example.com', title: '', name: 'Nia New', company: '', at: at(6 * H) }),
  ]
  const x = deliverableItems({ deliverables: rows, leadIds: { [PAT]: 'pat-example-abc123' }, leadNames: { [PAT]: 'Pat Example' }, leadCompanies: { [PAT]: 'Example Ridge Advisors' } })
  expect(x.map((i) => i.key)).toEqual(['dlv:recap:' + U(1), 'dlv:recap:' + U(2), 'dlv:prop:' + U(4) + ':' + PAT, 'dlv:recap:' + U(7)])
  const [todo, plain, prop, nia] = x
  expect(todo).toMatchObject({
    kind: 'deliverable', title: 'Meeting recap: second call', approve: false, approveLabel: 'Mark ready',
    text: '2 things marked TO CONFIRM. Open it to settle them before it goes to the client.',
    tags: [{ text: 'Deliverable' }, { text: 'Example Ridge Advisors' }], review: { kind: 'link', href: '/deliverables?recap=' + U(1), label: 'Review' },
  })
  expect(plain).toMatchObject({ approve: true, text: 'A recap for the client, waiting for a check before it is sent.' })
  expect(prop).toMatchObject({
    title: 'Proposal and Scope of Work · Example Ridge Advisors', approve: true, approveLabel: 'Mark reviewed',
    text: 'The client proposal, waiting for a read before it goes to the client.',
    review: { kind: 'link', href: '/lead-pipeline/pat-example-abc123?tab=proposal&read=proposal' },
  })
  // a recap for a client the board does not know: named as it was written, its title made up when it has none
  expect(nia).toMatchObject({ title: 'Meeting recap · Nia New', tags: [{ text: 'Deliverable' }, { text: 'Nia New' }] })
  expect(todoMarks('[TO CONFIRM a] [fill in b] [TO CONFIRM]')).toBe(3)

  // marked reviewed since it was written: gone; a later reopen brings it back; a mark older than the proposal counts for nothing
  const mark = (action: string, ms: number) => ({ target: PAT + ':client_proposal', action, at: at(ms) })
  const props = (marks: { target: string; action: string; at: string }[]) => deliverableItems({ deliverables: [proposal(4)], proposalMarks: marks }).length
  expect(props([mark('reviewed', H)])).toBe(0)
  expect(props([mark('reopened', H / 2), mark('reviewed', H)])).toBe(1)
  expect(props([mark('reviewed', 5 * H)])).toBe(1)
  expect(props([{ ...mark('reviewed', H), target: PAT.toUpperCase() + ':client_proposal' }])).toBe(0)
})

test('Deliverables: the first tab after All, their keys, colour and product', () => {
  expect(KINDS[0]).toEqual(['deliverable', 'Deliverables', 'deliverables'])
  expect(kindLabel('deliverable', 1)).toBe('1 deliverable')
  expect(kindLabel('deliverable', 3)).toBe('3 deliverables')
  expect(KIND_TONE.deliverable).toBe('purple')
  expect(KIND_PROD.deliverable).toBe('Canvas')
  const items = deliverableItems({ deliverables: [recap(1), proposal(4)] })
  expect(viewOf(items, {}, 'deliverable', 20).tabs.map((t) => t.label + ' ' + t.n)).toEqual(['All 2', 'Deliverables 2'])
  expect(parseKey('dlv:recap:' + U(1))).toEqual({ kind: 'recap', id: U(1) })
  expect(parseKey('dlv:prop:' + U(4) + ':Pat.Example@Example.com')).toEqual({ kind: 'proposal', id: U(4), email: PAT })
  expect(parseKey('dlv:prop:' + U(4) + ':contact@deltaadvisory.com')).toBeNull()
  expect(parseKey('dlv:recap:not-an-id')).toBeNull()
  expect(parseKey('dlv:prop:' + U(4))).toBeNull()
})

test('Agent runs: every run Today knows, newest first, each with its status and where its output is', () => {
  const legacy = (s: string) => 'https://aiparagon.vercel.app/dashboard/' + s
  const R = agentRuns({
    runs: [
      { id: 'r1', agent: 'intel_tracker', status: 'success', at: at(H) },
      { id: 'r2', agent: 'ad_strategist', status: 'error', at: at(5 * H) },
      { id: 'r3', agent: 'low_ticket_content', status: 'done', at: at(6 * H) },
      { id: 'r4', agent: 'strategy_insights', status: 'running', at: at(30 * 60e3) },
      { id: 'r5', agent: 'some_new_agent', status: 'ok', at: at(7 * H) },
    ],
    outs: [
      { callId: '8001', title: 'Onboarding call with Ria', status: 'done', error: '', tasks: [{ id: 't1', text: 'a', owner: '', due: '', done: false }, { id: 't2', text: 'b', owner: '', due: '', done: true }], createdAt: at(2 * D), updatedAt: '' },
      { callId: '8002', title: 'Pilot call', status: 'error', error: 'no', tasks: [], createdAt: at(3 * H), updatedAt: '' },
      { callId: '8003', title: 'Old call', status: 'done', error: '', tasks: [], createdAt: at(31 * D), updatedAt: '' },
    ],
    cat: [{ leadId: 'pat-x', name: 'Pat Example', stage: 'assessment', at: at(10 * 60e3) }],
    recaps: [{ email: PAT, name: 'Pat Example', at: at(2 * 60e3) }],
    hsLast: at(30 * H),
    stages: stagesNamed({}),
    legacy,
    now: NOW,
  })
  expect(R.map((r) => [r.name, r.st, r.line])).toEqual([
    ['Meeting recap', 'run', 'Writing the recap for Pat Example'],
    ['Catalyst', 'run', 'Writing assessment report for Pat Example'],
    ['strategy insights', 'run', 'Working on it'],
    ['Intel Tracker', 'done', 'Wrote the organic brief'],
    ['Post-call actions', 'bad', 'Did not finish for Pilot call. Review and try again'],
    ['Ad Strategist', 'bad', 'Did not finish. Review and try again'],
    ['Marketing Generation', 'done', 'Wrote the campaign'],
    ['some new agent', 'done', 'Finished'],
    ['HubSpot contact sync', 'bad', 'Last ran 30 hours ago. It runs every 6 hours. Review and retry'],
    ['Post-call actions', 'done', 'Onboarding call with Ria · 2 tasks'],
  ])
  const go = Object.fromEntries(R.map((r) => [r.key, r.go]))
  expect(go['run:r1']).toEqual({ href: '/intel-tracker' })
  expect(go['run:r2']).toEqual({ href: '/runs' })
  expect(go['run:r3']).toEqual({ href: legacy('marketing-generation'), out: true })
  expect(go['run:r4']).toEqual({ href: '/runs' })
  expect(go['co:8002']).toEqual({ href: '/calls?call=8002&seg=post' })
  expect(go['cat:pat-x']).toEqual({ href: '/lead-pipeline/pat-x' })
  expect(go['rc:' + PAT]).toEqual({ href: '/deliverables' })
  expect(go.hs).toEqual({ href: '/hubspot' })
  const n = runCounts(R)
  expect(n).toEqual({ done: 4, run: 3, bad: 3 })
  expect(runsLine(n.bad, n.run)).toBe('3 need attention · 3 running')
  expect(runsLine(1, 0)).toBe('1 needs attention · 0 running')
  // a sync in the last 13 hours is done
  const ok = agentRuns({ runs: [], outs: [], cat: [], recaps: [], hsLast: at(2 * H), stages: [], legacy, now: NOW })
  expect(ok).toMatchObject([{ name: 'HubSpot contact sync', st: 'done', line: 'Contacts synced from HubSpot' }])
  expect([runTabOf('attention'), runTabOf('running'), runTabOf('done'), runTabOf(null), runTabOf('bad')]).toEqual(['bad', 'run', 'done', 'all', 'all'])
  expect(RUN_AGENTS.map((a) => a.name)).toEqual(['Intel Tracker', 'Ad Strategist', 'Catalyst: a new lead', 'Catalyst: a client document', 'Meeting recap', 'Strategy read'])
  expect(RUN_AGENTS.map((a) => a.href)).toEqual(['/intel-tracker?start=1', '/ad-strategist?start=1', '/lead-pipeline?run=new', '', '/deliverables?make=1', '/ad-testing'])
})

test('Tasks as one list: overdue oldest first, due today, later, no date; the counts, the chips and the search', () => {
  const today = '2026-12-01'
  const outs = {
    '9001': normOutput({
      id: 'o1', call_id: '9001', call_title: 'Pilot call', status: 'done', created_at: at(D), updated_at: at(2 * H),
      tasks: [
        { id: 'a', text: 'Send the revised scope', owner: 'Kaeser', due: '2026-11-29', done: false },
        { id: 'b', text: 'Book the follow-up', due: today, done: false },
        { id: 'c', text: 'Draft the pilot plan', due: '2026-12-04', done: false },
        { id: 'd', text: 'Already done', due: '2026-11-30', done: true },
        { id: 'e', text: 'Check the proposal numbers', due: '2026-11-26', done: false },
      ],
    }),
    '9002': normOutput({ id: 'o2', call_id: '9002', call_title: 'Not written', status: 'error', tasks: [{ id: 'x', text: 'Never shown', done: false }] }),
  }
  const meta = { '9001': normMeta({ call_id: '9001', title: 'Pilot call (renamed)' }) }
  const team = teamTasksOf({
    items: [
      { id: 'tt1', title: 'Confirm the pilot owner', client: 'Example Ridge Advisors', due: '2026-11-30', done: false },
      { id: 'tt2', title: 'Add approved FAQs to the knowledge base', client: '', due: '', done: false },
      { id: 'tt3', title: 'Done a while ago', client: '', due: '', done: true, done_at: at(5 * D) },
    ],
  })
  const all: ListTask[] = [...callTodos(outs, meta), ...teamTodos(team)]
  const { list, n } = taskList(all, 'open', '', today)
  expect(list.map((t) => t.title)).toEqual([
    'Check the proposal numbers', 'Send the revised scope', 'Confirm the pilot owner', 'Book the follow-up', 'Draft the pilot plan', 'Add approved FAQs to the knowledge base',
  ])
  expect(n).toEqual({ open: 6, over: 3, today: 1, done: 2 })
  expect(taskListSub(n)).toBe('6 open tasks · 3 overdue · 1 due today. Clear owners and direct links to the work.')
  const day = (iso: string) => iso.slice(5, 10)
  const chip = (t: ListTask) => taskChip(t, today, day)?.text ?? ''
  expect(list.map(chip)).toEqual(['Overdue · Nov 26', 'Overdue · Nov 29', 'Overdue · Nov 30', 'Due today', 'Due Dec 4', 'No due date'])
  expect([list[0].where, list[0].owner, list[0].prod, list[1].owner]).toEqual(['Pilot call (renamed)', '', 'Catalyst', 'Kaeser'])
  expect([list[2].where, list[2].prod, list[5].where]).toEqual(['Example Ridge Advisors', 'Touchpoint', 'Team task'])
  // Completed: newest done first, with the day it was done (else when its call's row last changed)
  const done = taskList(all, 'done', '', today).list
  expect(done.map((t) => [t.title, chip(t)])).toEqual([
    ['Already done', 'Done · ' + day(at(2 * H))],
    ['Done a while ago', 'Done · ' + day(at(5 * D))],
  ])
  expect(taskList(all, 'over', '', today).list).toHaveLength(3)
  expect(taskList(all, 'today', '', today).list.map((t) => t.title)).toEqual(['Book the follow-up'])
  // the search reads the title, where it is from and its owner: every to-do of the pilot call, and the pilot owner
  expect(taskList(all, 'open', 'PILOT', today).list.map((t) => t.title)).toEqual([
    'Check the proposal numbers', 'Send the revised scope', 'Confirm the pilot owner', 'Book the follow-up', 'Draft the pilot plan',
  ])
  expect(taskList(all, 'open', 'kaeser', today).list.map((t) => t.title)).toEqual(['Send the revised scope'])
  expect(taskList(all, 'open', 'pilot plan', today).list.map((t) => t.title)).toEqual(['Draft the pilot plan'])
  // a to-do's key carries its call's row (two calls can have a task a)
  expect(rowKey(list[0])).toBe('call:o1:e')
  expect(rowKey(list[2])).toBe('team:tt1')
  expect(taskListEmpty('open', ' scope? ')).toBe('No task matches “scope?”.')
  expect([taskListEmpty('done', ''), taskListEmpty('over', ''), taskListEmpty('today', ''), taskListEmpty('open', '')]).toEqual([
    'Nothing ticked off yet.', 'Nothing overdue.', 'Nothing due today.', 'No open tasks. New task adds one for the team.',
  ])
})

test('Client files: each file with its client, the type badge, the filters and Preview’s address', () => {
  const files = [
    { id: 'f1', lead_email: 'Pat.Example@example.com', file_name: 'QA call notes.txt', file_url: 'https://example.com/n.txt', category: 'transcript', uploaded_by: 'qa.teammate@aiparagonconsulting.com', created_at: at(H), note: 'From the second call' },
    { id: 'f2', lead_email: PAT, file_name: 'Form-ADV.pdf', file_url: 'https://example.com/a.pdf', file_path: 'hubspot/123-Form-ADV.pdf', created_at: at(D) },
    { id: 'f3', lead_email: 'nobody@example.com', file_name: 'scan', created_at: at(2 * D), hs_file_id: '999' },
    { id: 'f4', lead_email: null, file_name: 'Not a client file.pdf', created_at: at(3 * D) },
  ]
  const rows = cfRows(files, [{ id: 'pat-x', emails: [PAT], name: 'Pat Example', company: 'Example Ridge Advisors' }])
  expect(rows.map((r) => [r.name, clientLabel(r), badgeOf(r), r.transcript, r.hs, r.leadId])).toEqual([
    ['QA call notes.txt', 'Pat Example · Example Ridge Advisors', 'TXT', true, false, 'pat-x'],
    ['Form-ADV.pdf', 'Pat Example · Example Ridge Advisors', 'PDF', false, true, 'pat-x'],
    ['scan', 'nobody@example.com', 'FILE', false, true, ''],
  ])
  expect(cfClients(rows)).toEqual([
    { key: 'nobody@example.com', label: 'nobody@example.com', n: 1 },
    { key: PAT, label: 'Pat Example · Example Ridge Advisors', n: 2 },
  ])
  expect(cfShown(rows, { q: '', lead: '', kind: 'tr' }).map((r) => r.id)).toEqual(['f1'])
  expect(cfShown(rows, { q: '', lead: '', kind: 'file' }).map((r) => r.id)).toEqual(['f2', 'f3'])
  expect(cfShown(rows, { q: 'form-adv', lead: '', kind: '' }).map((r) => r.id)).toEqual(['f2'])
  expect(cfShown(rows, { q: 'second call', lead: '', kind: '' }).map((r) => r.id)).toEqual(['f1'])
  expect(cfShown(rows, { q: 'ridge', lead: PAT, kind: '' }).map((r) => r.id)).toEqual(['f1', 'f2'])
  expect(previewHref(rows[0])).toBe('/lead-pipeline/pat-x?tab=files&file=f%3Af1')
})
