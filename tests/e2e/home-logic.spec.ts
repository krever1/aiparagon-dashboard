import { expect, test } from '@playwright/test'
import { STAGES } from '../../src/lib/catalyst/stages'
import type { Item } from '../../src/lib/touchpoint/approvals'
import {
  type CallOut, type HomeLead, type HomeRun, type Move, type TeamTask, QUICK_DEFAULT, agoShort, allRead, attentionLine, clientNames, dayLabel, decisions, feed,
  homeTasks, initials, isUnread, issues, leadChoices, longDay, mdText, movesOf, movesThisWeek, plusDays, prefsOf, pruneRead, queue, quickKeys, quickPick, runCounts,
  runLines, taskCounts, taskProblem, teamTaskLine, teamTasksOf, whenShort, withQuick, withRead, ymdOf,
} from '../../src/lib/touchpoint/home'
import { type Fmt, briefStatus, seenOf, shouldMark, statusOf, tidyItem, wantsStatus, withMark } from '../../src/lib/touchpoint/seen'

// Today as the homepage (v154) and the statuses on what waits (v155), checked without a browser: days the US way, the
// team's own tasks, the one list and its order, the agent issues, the latest updates with read and unread, the quick
// start, the runs, and New, Needs review, Under review. Everyone is made up.

const NOW = Date.parse('2026-11-30T17:00:00Z') // a Monday
const H = 36e5
const D = 864e5
const ago = (ms: number) => new Date(NOW - ms).toISOString()
const fmt: Fmt = {
  long: (iso) => new Date(iso).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC' }),
  time: (iso) => new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'UTC' }),
}

const item = (o: Partial<Item> & Pick<Item, 'key' | 'kind'>): Item => ({
  icon: 'file',
  title: 'Something',
  text: '',
  tags: [],
  approve: true,
  review: { kind: 'link', href: '/approvals' },
  when: ago(2 * D),
  ...o,
})

test('days and times the US way, in the viewer’s time zone', () => {
  expect(ymdOf(NOW, 'UTC')).toBe('2026-11-30')
  // late on the 30th in Los Angeles is already December 1st in Manila
  expect(ymdOf(Date.parse('2026-11-30T20:00:00Z'), 'Asia/Manila')).toBe('2026-12-01')
  expect([plusDays('2026-11-30', 1), plusDays('2026-12-01', -14), plusDays('2026-02-28', 1)]).toEqual(['2026-12-01', '2026-11-17', '2026-03-01'])
  expect([mdText('2026-11-28'), mdText('2026-01-05'), mdText('soon')]).toEqual(['Nov 28', 'Jan 5', ''])
  expect(longDay('2026-11-23T15:00:00Z', 'UTC')).toBe('Monday, November 23')
  expect(whenShort(ago(2 * H), NOW, 'UTC')).toBe('3:00 PM')
  expect(whenShort(ago(2 * D), NOW, 'UTC')).toBe('Sat, Nov 28, 5:00 PM')
  expect([ago(20e3), ago(5 * 60e3), ago(3 * H), ago(30 * H), ago(4 * D)].map((x) => agoShort(x, NOW))).toEqual(['just now', '5 min ago', '3 hr ago', 'yesterday', '4 days ago'])
  expect([dayLabel(ago(H), NOW, 'UTC'), dayLabel(ago(D), NOW, 'UTC'), dayLabel(ago(3 * D), NOW, 'UTC')]).toEqual(['Today', 'Yesterday', 'Friday, November 27'])
  expect([attentionLine(0), attentionLine(1), attentionLine(7)]).toEqual([
    'Nothing needs your attention right now. Your latest updates are below.',
    '1 thing needs your attention. Your latest updates are below.',
    '7 things need your attention. Your latest updates are below.',
  ])
  expect([initials('Pat Example'), initials('ria'), initials(''), initials('Mary Ann Smith')]).toEqual(['PE', 'R', '?', 'MS'])
})

test('the team’s own tasks, as the current dashboard keeps them', () => {
  const raw = {
    items: [
      { id: 'tt-1', title: 'Confirm the review date', client: 'Example Ridge', due: '2026-11-28', notes: 'Ask about the second meeting', done: false, by: 'QA', created_at: ago(D), at: ago(D) },
      { id: 'tt-2', title: 'Send the welcome pack', due: 'next week', done: true, done_at: ago(H), done_by: 'Erica' },
      { title: 'No id: dropped' },
      null,
    ],
  }
  const T = teamTasksOf(JSON.stringify(raw))
  expect(T.map((t) => t.id)).toEqual(['tt-1', 'tt-2'])
  // a due date that is not a day reads as none
  expect(T[1]).toMatchObject({ due: '', done: true, done_by: 'Erica', client: '' })
  expect(teamTasksOf('not json')).toEqual([])
  expect(teamTasksOf({ items: 'x' })).toEqual([])
  expect(taskProblem('Hi', '')).toBe('Say what needs to happen, in a few words.')
  expect(taskProblem('Call Pat', '30/11/2026')).toBe('Pick a due date, or leave it empty.')
  expect(taskProblem('Call Pat', '')).toBe('')
  expect(teamTaskLine(T[0], '2026-11-30')).toBe('Example Ridge · Overdue · Nov 28 · Ask about the second meeting')
  expect(teamTaskLine({ ...T[0], done: true }, '2026-11-30')).toBe('Example Ridge · Due Nov 28 · Ask about the second meeting')
  expect(teamTaskLine({ ...T[0], notes: 'x'.repeat(40) + ' ' + 'y'.repeat(60) }, '2026-11-01')).toBe('Example Ridge · Due Nov 28 · ' + 'x'.repeat(40) + '…')
  // New task's suggestions: each lead's company, else its name, never the anonymizer's placeholder
  expect(clientNames([{ name: 'Pat', company: 'Example Ridge' }, { name: 'Nia New', company: '' }, { name: 'Pat 2', company: 'Example Ridge' }, { name: 'x', company: 'DeltaAdvisory' }])).toEqual([
    'Example Ridge',
    'Nia New',
  ])
  expect(leadChoices([{ email: 'contact@deltaadvisory.com', name: 'Delta', company: '' }, { email: 'z@example.com', name: 'Zed', company: '' }, { email: 'a@example.com', name: 'Ada', company: '' }, { email: 'none', name: 'No', company: '' }]).map((l) => l.name)).toEqual(['Ada', 'Zed'])
})

const outs: CallOut[] = [
  {
    callId: '9001', title: 'Discovery with Robin', status: 'done', error: '', createdAt: ago(3 * D), updatedAt: ago(3 * D),
    tasks: [
      { id: 't1', text: 'Overdue a few days', owner: 'QA Teammate', due: '2026-11-27', done: false },
      { id: 't2', text: 'Due today', owner: '', due: '2026-11-30', done: false },
      { id: 't3', text: 'Overdue long ago', owner: '', due: '2026-10-01', done: false },
      { id: 't4', text: 'Already done', owner: '', due: '2026-11-29', done: true },
      { id: 't5', text: 'Due Thursday', owner: '', due: '2026-12-03', done: false },
      { id: 't6', text: 'Due in three weeks', owner: '', due: '2026-12-21', done: false },
      { id: 't7', text: 'No date from a call', owner: '', due: '', done: false },
    ],
  },
  { callId: '9002', title: 'Still writing', status: 'running', error: '', createdAt: ago(H), updatedAt: ago(H), tasks: [{ id: 'x', text: 'Not counted', owner: '', due: '', done: false }] },
  { callId: '9003', title: 'Pilot call', status: 'error', error: 'Claude did not answer', createdAt: ago(2 * D), updatedAt: ago(2 * D), tasks: [] },
  { callId: '9004', title: 'Old failure', status: 'failed', error: '', createdAt: ago(20 * D), updatedAt: ago(20 * D), tasks: [] },
]
const team: TeamTask[] = teamTasksOf({
  items: [
    { id: 'tt-1', title: 'Team task, no date', client: 'Example Ridge' },
    { id: 'tt-2', title: 'Team task, tomorrow', due: '2026-12-01' },
    { id: 'tt-3', title: 'Team task done', due: '2026-11-29', done: true },
  ],
})

test('Keep work moving counts every open task; the list puts overdue and today first, then issues, decisions, then the week', () => {
  const tasks = homeTasks(outs, team)
  expect(tasks.map((t) => t.title)).toEqual([
    'Overdue a few days', 'Due today', 'Overdue long ago', 'Due Thursday', 'Due in three weeks', 'No date from a call', 'Team task, no date', 'Team task, tomorrow',
  ])
  expect(taskCounts(tasks, '2026-11-30')).toEqual({ open: 8, over: 2, today: 1 })

  const iss = issues({
    runs: [
      { id: 'r1', agent: 'ad_strategist', status: 'error', at: ago(5 * H) },
      { id: 'r2', agent: 'intel_tracker', status: 'running', at: ago(H) },
      { id: 'r3', agent: 'intel_tracker', status: 'success', at: ago(H) },
      { id: 'r4', agent: 'funnel_builder', status: 'error', at: ago(15 * D) },
    ],
    outs,
    failed: [item({ key: 'req:1', kind: 'failed', title: 'LinkedIn post did not finish', text: 'The workflow stopped.', approve: false, review: { kind: 'link', href: '/content-transformation?tab=drafts' } })],
    hsLast: ago(30 * H),
    now: NOW,
    tz: 'UTC',
  })
  expect(iss.map((x) => x.title)).toEqual([
    'Ad Strategist run did not finish',
    'Post-call actions did not finish for Pilot call',
    'LinkedIn post did not finish',
    'HubSpot contact sync needs attention',
  ])
  expect(iss[0]).toMatchObject({ chip: { tone: 'bad', text: 'Agent issue' }, sub: '12:00 PM · Pipeline', btn: 'Review issue', go: { href: '/runs' } })
  expect(iss[1]).toMatchObject({ sub: 'Claude did not answer · Catalyst', go: { href: '/calls?call=9003&seg=post' } })
  expect(iss[3].sub).toBe('Last ran 30 hours ago. It runs every 6 hours. · Catalyst')
  // a sync in the last 13 hours is fine
  expect(issues({ runs: [], outs: [], failed: [], hsLast: ago(12 * H), now: NOW }).length).toBe(0)

  const dec = decisions(
    [
      item({ key: 'brief:intel_tracker:run1', kind: 'brief', title: 'Organic brief', titleDay: ago(2 * D), tags: [{ text: 'Brief' }, { text: 'From Intel Tracker' }] }),
      item({ key: 'req:1', kind: 'failed', title: 'A request that failed', approve: false }),
      item({ key: 'reply:1', kind: 'reply', icon: 'message', title: 'Reply to Northwind', tags: [{ text: 'Reply' }, { text: 'LinkedIn' }, { day: ago(H) }], when: ago(H), review: { kind: 'reply' } }),
      item({ key: 'lead:ria@example.com', kind: 'lead', icon: 'users', title: 'Ria Review', approve: false, tags: [{ text: 'Lead' }, { text: 'Client review' }], review: { kind: 'link', href: '/lead-pipeline/ria', label: 'Open lead' } }),
    ],
    { 'brief:intel_tracker:run1': { by: 'erica', at: '2026-11-29T15:00:00Z' } },
    NOW,
    fmt,
    (t) => ('text' in t ? t.text : 'a day'),
  )
  expect(dec.map((x) => x.title)).toEqual(['Organic brief', 'Reply to Northwind', 'Ria Review'])
  expect(dec[0]).toMatchObject({ chip: { tone: 'info', text: 'Brief' }, sub: 'From Intel Tracker · Pipeline', btn: 'Review', go: { href: '/approvals' } })
  expect(dec[0].status).toEqual({ k: 'under', t: 'Under review', title: 'Opened by erica on Sunday, November 29 at 3:00 PM' })
  // the rest of the tags as they were (v155 changes only the first chip); it came in an hour ago and nobody has opened it
  expect(dec[1]).toMatchObject({ chip: { tone: 'purple', text: 'Reply' }, sub: 'LinkedIn · a day · Pipeline', go: { href: '/approvals?tab=replies&review=reply%3A1' } })
  expect(dec[1].status?.t).toBe('New')
  // a lead waiting on its next run has no status
  expect(dec[2]).toMatchObject({ chip: { tone: 'warn', text: 'Lead' }, status: null, btn: 'Open lead' })

  const Q = queue(tasks, iss, dec, '2026-11-30')
  expect(Q.all.map((x) => x.title)).toEqual([
    'Overdue a few days', 'Due today',
    'Ad Strategist run did not finish', 'Post-call actions did not finish for Pilot call', 'LinkedIn post did not finish', 'HubSpot contact sync needs attention',
    'Organic brief', 'Reply to Northwind', 'Ria Review',
    'Team task, tomorrow', 'Due Thursday', 'Team task, no date',
  ])
  expect(Q.all.slice(0, 2).map((x) => x.chip?.text)).toEqual(['Overdue · Nov 27', 'Due today'])
  expect(Q.all.slice(-3).map((x) => x.chip?.text)).toEqual(['Due Dec 1', 'Due Dec 3', 'No due date'])
  expect(Q.all[0]).toMatchObject({ sub: 'Discovery with Robin · QA Teammate · Catalyst', btn: 'View task', go: { href: '/tasks' } })
  expect(Q.all[Q.all.length - 1]).toMatchObject({ sub: 'Example Ridge · Touchpoint', go: { task: 'tt-1' } })
  expect([Q.approvals.length, Q.tasks.length, Q.issues.length]).toEqual([3, 5, 4])
})

const leads: HomeLead[] = [{ id: 'pat-abc', emails: ['pat@example.com'], name: 'Pat Example', company: 'Example Ridge' }]
const moves: Move[] = movesOf({
  items: [
    { email: 'Pat@Example.com', name: 'Pat old name', company: '', from: 'assessment', to: 'proposal', at: ago(2 * H), by: 'erica' },
    { email: 'nia@example.com', name: 'Nia New', company: 'New Example', from: '', to: 'research', at: ago(9 * D), by: '' },
    { email: '', to: 'x', at: ago(H) },
  ],
})

test('the latest updates: what changed, newest first, read and unread for each person', () => {
  expect(moves.length).toBe(2)
  expect(movesThisWeek(moves, NOW)).toBe(1)
  const runs: HomeRun[] = [
    { id: 'r1', agent: 'ad_strategist', status: 'error', at: ago(5 * H) },
    { id: 'r2', agent: 'intel_tracker', status: 'success', at: ago(40 * D) },
  ]
  const F = feed({
    moves,
    docs: [
      { id: 'd1', email: 'pat@example.com', agent: 'anonymizer', stage: '', name: '', company: '', at: ago(3 * H) },
      { id: 'd2', email: 'contact@deltaadvisory.com', agent: 'growth_plan', stage: '', name: '', company: '', at: ago(3 * H) },
      { id: 'd3', email: 'pat@example.com', agent: 'deliverable', stage: '', name: '', company: '', at: ago(4 * H) },
      { id: 'd4', email: 'pat@example.com', agent: 'meeting_prep', stage: 'onboarding', name: '', company: '', at: ago(26 * H) },
    ],
    calls: [{ id: '9001', title: 'Discovery with Robin', at: ago(28 * H), minutes: 45 }],
    contacts: [{ email: 'Tom@Example.org', name: 'Tom Becker', company: 'Halvern Foods', at: ago(50 * H) }],
    intel: [{ run: 'run1', at: ago(3 * D), state: 'approved' }],
    ads: [{ run: 'ads1', at: ago(3 * D + H), state: '' }],
    drafts: [{ id: 'dr1', title: 'Onboarding post', at: ago(4 * D), ready: false, href: '/content-transformation?tab=drafts&draft=dr1', out: false }],
    campaigns: [{ run: 'lt1', offer: 'Onboarding Audit', at: ago(5 * D) }],
    signups: [{ id: 's1', who: 'Casey', page: 'Onboarding audit', at: ago(6 * D) }],
    kb: [{ id: 'k1', name: 'Pricing.pdf', by: 'erica', at: ago(7 * D) }],
    runs,
    leads,
    stages: STAGES,
    legacy: (slug) => 'https://legacy.example/dashboard/' + slug,
    now: NOW,
  })
  expect(F.map((i) => i.title)).toEqual([
    'Pat Example moved to Proposal',
    'Assessment report ready for Pat Example',
    'Meeting recap ready for Pat Example',
    'Ad Strategist run did not finish',
    'Onboarding plan ready for Pat Example',
    'Call transcript ready: Discovery with Robin',
    'New HubSpot contact: Tom Becker',
    'Organic brief ready',
    'Ads brief ready',
    'Draft ready: Onboarding post',
    'Ad campaign ready: Onboarding Audit',
    'New sign-up: Casey',
    'Added to the files: Pricing.pdf',
    'Nia New moved to Prospect research',
  ])
  const by = (t: string) => F.find((i) => i.title === t)!
  expect(by('Pat Example moved to Proposal')).toMatchObject({ sub: 'Example Ridge · Assessment → Proposal · by erica', cat: 'leads', prod: 'Catalyst', stage: 'proposal', go: { href: '/lead-pipeline/pat-abc' } })
  expect(by('Assessment report ready for Pat Example')).toMatchObject({ cat: 'docs', status: ['warn', 'To review'], stage: 'assessment', go: { href: '/lead-pipeline/pat-abc?tab=assessment' } })
  // a meeting recap opens in Deliverables' reader (Canvas moved here on Dec 1)
  expect(by('Meeting recap ready for Pat Example')).toMatchObject({ cat: 'deliverables', prod: 'Canvas', go: { href: '/deliverables?recap=d3' } })
  expect(by('Meeting recap ready for Pat Example').go).not.toHaveProperty('out')
  expect(by('Ad Strategist run did not finish').status).toEqual(['bad', 'Needs attention'])
  expect(by('Organic brief ready')).toMatchObject({ status: ['good', 'Approved'], go: { href: '/briefs?run=run1' } })
  expect(by('Ads brief ready')).toMatchObject({ status: ['warn', 'Needs approval'], go: { href: '/briefs?tab=ads&run=ads1' } })
  expect(by('Draft ready: Onboarding post').status).toEqual(['warn', 'To check'])
  expect(by('Nia New moved to Prospect research').sub).toBe('New Example')

  // read and unread: newer than the base and not opened
  const p0 = prefsOf(undefined, NOW)
  expect(Date.parse(p0.base)).toBe(NOW - 7 * D)
  // the file added exactly a week ago is at the base, so it reads as read
  expect(F.filter((i) => isUnread(i, p0)).length).toBe(12)
  const p1 = withRead(p0, 'mv:' + moves[0].at + ':pat@example.com', NOW)
  expect(isUnread(F[0], p1)).toBe(false)
  expect(isUnread(F[1], p1)).toBe(true)
  const p2 = allRead(p1, NOW)
  expect(F.filter((i) => isUnread(i, p2)).length).toBe(0)
  expect(p2.read).toEqual({})
  // marks older than 31 days are dropped
  expect(pruneRead({ a: NOW - 32 * D, b: NOW - 2 * D }, NOW)).toEqual({ b: NOW - 2 * D })
  // what the current dashboard saved, as it saved it
  const saved = prefsOf({ base: ago(D), read: { a: NOW - H, b: 'x' }, quick: ['task', 'nope', 'lead'] }, NOW)
  expect(saved).toEqual({ base: ago(D), read: { a: NOW - H }, quick: ['task', 'lead'] })
})

test('quick start: the usual four, each person’s own pick of up to six', () => {
  expect(quickKeys({})).toEqual(QUICK_DEFAULT)
  expect(QUICK_DEFAULT).toEqual(['lead', 'deliverable', 'campaign', 'doc'])
  expect(quickKeys({ quick: ['result', 'task'] })).toEqual(['result', 'task'])
  expect(quickPick([])).toEqual({ ok: false, error: 'Pick at least one.' })
  expect(quickPick(['lead', 'deliverable', 'campaign', 'doc', 'recap', 'task', 'post'])).toEqual({ ok: false, error: 'Pick up to 6.' })
  // in the list's order, whatever order they were ticked in
  expect(quickPick(['result', 'lead', 'bogus'])).toEqual({ ok: true, keys: ['lead', 'result'] })
  const p = withQuick(prefsOf(undefined, NOW), ['task'])
  expect(p.quick).toEqual(['task'])
  expect(withQuick(p, null)).not.toHaveProperty('quick')
})

test('recent agent runs: the Pipeline agents, post-call actions and Catalyst runs being written', () => {
  const R = runLines(
    [
      { id: 'r1', agent: 'intel_tracker', status: 'success', at: ago(H) },
      { id: 'r2', agent: 'ad_strategist', status: 'running', at: ago(20 * 60e3) },
      { id: 'r3', agent: 'funnel_builder', status: 'error', at: ago(2 * H) },
    ],
    outs,
    [{ leadId: 'pat-abc', name: 'Pat Example', stage: 'assessment', at: ago(10 * 60e3) }],
    STAGES,
  )
  expect(R.map((r) => [r.name, r.st, r.line])).toEqual([
    ['Catalyst', 'run', 'Writing assessment report for Pat Example'],
    ['Ad Strategist', 'run', 'Working on it'],
    ['Intel Tracker', 'done', 'Wrote the organic brief'],
    ['Post-call actions', 'run', 'Working on it'],
    ['funnel builder', 'bad', 'Review and try again'],
    ['Post-call actions', 'bad', 'Review and try again'],
    ['Post-call actions', 'done', 'Discovery with Robin · 7 tasks'],
  ])
  expect(runCounts(R)).toEqual({ done: 2, run: 3, bad: 2 })
})

test('v155: New, Needs review, Under review; once in six hours per person; marks kept 60 days', () => {
  const seen = seenOf(JSON.stringify({ 'reply:1': { by: 'erica', at: '2026-11-30T15:05:00Z' }, broken: 'x', 'reply:2': { at: '' } }))
  expect(Object.keys(seen)).toEqual(['reply:1'])
  expect(statusOf(seen, 'reply:1', ago(D), NOW, fmt)).toEqual({ k: 'under', t: 'Under review', title: 'Opened by erica on Monday, November 30 at 3:05 PM' })
  expect(statusOf(seen, 'reply:9', ago(3 * H), NOW, fmt)).toEqual({ k: 'new', t: 'New', title: 'Came in Monday, November 30. Nobody has opened it yet.' })
  expect(statusOf(seen, 'reply:9', ago(25 * H), NOW, fmt)).toEqual({ k: 'need', t: 'Needs review', title: 'Nobody has opened it yet.' })
  expect(shouldMark(seen, 'reply:1', 'erica', NOW)).toBe(false)
  expect(shouldMark(seen, 'reply:1', 'erica', NOW + 6 * H)).toBe(true)
  expect(shouldMark(seen, 'reply:1', 'kser', NOW)).toBe(true)
  const next = withMark({ old: { by: 'a', at: ago(61 * D) }, keep: { by: 'b', at: ago(59 * D) } }, 'reply:3', { by: 'kser', at: ago(0) }, NOW)
  expect(Object.keys(next)).toEqual(['keep', 'reply:3'])

  // what gets a status: not a request that failed, not a lead waiting on its next run
  expect(wantsStatus({ kind: 'failed', approve: false })).toBe(false)
  expect(wantsStatus({ kind: 'lead', approve: false })).toBe(false)
  expect(wantsStatus({ kind: 'lead', approve: true })).toBe(true)
  expect(wantsStatus({ kind: 'comment', approve: true })).toBe(true)

  // the row without its day; a lead ready for review is tagged Lead (its status says it is ready)
  const t = tidyItem(item({ key: 'draft:1', kind: 'draft', titleDay: ago(D), when: ago(D), tags: [{ text: 'Draft' }, { text: 'LinkedIn post' }, { day: ago(D) }, { day: ago(5 * D), before: 'Campaign of ' }] }))
  expect(t.titleDay).toBeUndefined()
  expect(t.tags).toEqual([{ text: 'Draft' }, { text: 'LinkedIn post' }, { day: ago(5 * D), before: 'Campaign of ' }])
  expect(tidyItem(item({ key: 'lead:a:assessment', kind: 'lead', approve: true, tags: [{ text: 'Ready for review' }, { text: 'Assessment' }] })).tags).toEqual([{ text: 'Lead' }, { text: 'Assessment' }])

  // a brief's record bar
  const keys = ['brief:intel_tracker:run1', 'brief:ad_strategist:run1']
  expect(briefStatus({ action: 'approved', author: 'erica@aiparagonconsulting.com', created_at: '2026-11-29T15:00:00Z' }, {}, keys, fmt)).toEqual({
    k: 'ok', t: 'Approved', title: 'Approved by erica on Sunday, November 29',
  })
  expect(briefStatus({ action: 'changes', author: '', created_at: '' }, {}, keys, fmt)).toEqual({ k: 'bad', t: 'Changes requested', title: 'Changes requested' })
  expect(briefStatus(null, { 'brief:ad_strategist:run1': { by: 'kser', at: '2026-11-30T16:00:00Z' } }, keys, fmt).t).toBe('Under review')
  expect(briefStatus(null, {}, keys, fmt)).toEqual({ k: 'need', t: 'Needs review', title: 'Nobody has opened it yet.' })
})
