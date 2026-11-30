import { expect, test } from '@playwright/test'
import {
  type CallMeta, type FilingCtx, type FtCall, IN_FOLDER, NO_CLIENT, callRow, cleanCallName, cleanNames, folderLeadOf, matchCall, matchLead, normCall, normMeta,
  normOutput, peopleOf, suggestedName,
} from '../../src/lib/catalyst/calls'
import { callItems, clientItems } from '../../src/lib/catalyst/inbox'
import type { LeadView } from '../../src/lib/catalyst/view'

// The current dashboard's v157 on Calls, checked without a browser: the name suggested for a call, the name the team
// gives it wherever a call is listed, and whose folder Open client folder opens. Made-up people at example.com.

const TEAM = { name: 'QA Teammate', email: 'qa.teammate@aiparagonconsulting.com' }
const call = (id: string, guests: { name: string; email: string }[], title = 'Zoom meeting 2026-11-20', start = '2026-11-20T17:00:00Z'): FtCall =>
  normCall({ id, title, start, end: '2026-11-20T17:27:00Z', recorded_by: TEAM, invitees: [TEAM, ...guests.map((g) => ({ ...g, external: true }))] })
const meta = (r: Record<string, unknown>): CallMeta => normMeta(r)
const PAT = { name: 'Pat Example', email: 'pat.example@example.com' }
const LEADS = [
  { id: 'pat', emails: ['pat.example@example.com'], company: 'Example Ridge Advisors', name: 'Pat Example' },
  { id: 'robin', emails: ['robin@peak.example.com', 'robin.sample@example.com'], company: 'Sample Peak Partners', name: 'Robin Sample' },
  { id: 'solo', emails: ['solo@gmail.com'], company: '', name: 'Solo Person' },
  { id: 'anon', emails: ['contact@deltaadvisory.com'], company: 'Delta Advisory', name: 'Placeholder' },
]

test('the suggested name: the call type, the client folder or the people, and the date', () => {
  const day = 'Nov 20, 2026'
  const people = peopleOf(call('1', [PAT]), null)
  expect(suggestedName({ type: 'proposal', folder: 'QA Firm LLC', people }, {}, day)).toBe('Proposal · QA Firm LLC · Nov 20, 2026')
  // the team's own name for a built-in type, and a type of the team's own as it is
  expect(suggestedName({ type: 'proposal', folder: 'QA Firm LLC', people }, cleanNames({ proposal: 'Pitch' }), day)).toBe('Pitch · QA Firm LLC · Nov 20, 2026')
  expect(suggestedName({ type: 'Partner call', folder: 'QA Firm LLC', people }, {}, day)).toBe('Partner call · QA Firm LLC · Nov 20, 2026')
  // no type yet
  expect(suggestedName({ type: '', folder: 'QA Firm LLC', people }, {}, day)).toBe('Meeting · QA Firm LLC · Nov 20, 2026')
  // a folder that is not a client's: the first names of the people on it, the person who recorded it first
  expect(suggestedName({ type: 'internal', folder: IN_FOLDER, people: peopleOf(call('2', []), null) }, {}, day)).toBe('Internal meeting · QA · Nov 20, 2026')
  expect(suggestedName({ type: 'sales', folder: NO_CLIENT, people }, {}, day)).toBe('Sales call · QA and Pat · Nov 20, 2026')
  const four = peopleOf(call('3', [PAT, { name: 'Robin Sample', email: 'robin@peak.example.com' }, { name: 'Sam', email: 's@x.example.com' }]), null)
  expect(suggestedName({ type: '', folder: '', people: four }, {}, day)).toBe('Meeting · QA, Pat and others · Nov 20, 2026')
  // nobody named and no day: what is left
  expect(suggestedName({ type: 'demo', folder: '', people: [] }, {}, '')).toBe('Client demo')
})

test('a name the team gives a call: one line, 200 characters at most, empty goes back to Fathom’s', () => {
  expect(cleanCallName('  Proposal ·  QA Firm\n LLC  ')).toBe('Proposal · QA Firm LLC')
  expect(cleanCallName('')).toBe('')
  expect(cleanCallName('   ')).toBe('')
  expect(cleanCallName(null)).toBe('')
  expect(cleanCallName('x'.repeat(300))).toHaveLength(200)
})

test('the lead a call’s people match: by email, then by the same work domain, never free mail or the placeholder', () => {
  expect(matchLead(call('1', [PAT]), null, LEADS)).toMatchObject({ lead: { id: 'pat' }, how: 'lead', email: 'pat.example@example.com' })
  // a colleague at the lead's company
  expect(matchLead(call('2', [{ name: 'Kim', email: 'Kim@Peak.Example.com' }]), null, LEADS)).toMatchObject({ lead: { id: 'robin' }, how: 'domain' })
  // a lead with no company is not matched by domain; free mail never is
  expect(matchLead(call('3', [{ name: 'Other', email: 'other@gmail.com' }]), null, LEADS)).toBeNull()
  expect(matchLead(call('4', [{ name: 'Solo Person', email: 'solo@gmail.com' }]), null, LEADS)).toMatchObject({ lead: { id: 'solo' }, how: 'lead' })
  expect(matchLead(call('5', [{ name: 'Anon', email: 'contact@deltaadvisory.com' }]), null, LEADS)).toBeNull()
  expect(matchLead(call('6', []), null, LEADS)).toBeNull()
  // the guests the team saved on the call count, not Fathom's
  const m = meta({ call_id: '7', guests: [{ name: 'Robin Sample', email: 'robin.sample@example.com', external: true }] })
  expect(matchLead(call('7', [PAT]), m, LEADS)).toMatchObject({ lead: { id: 'robin' } })
  // filing a call by its people reads the same match
  const ctx: FilingCtx = { leads: LEADS, contacts: [], folders: [] }
  expect(matchCall(call('1', [PAT]), null, ctx)).toEqual({ folder: 'Example Ridge Advisors', how: 'lead' })
  expect(matchCall(call('4', [{ name: 'Solo Person', email: 'solo@gmail.com' }]), null, ctx)).toEqual({ folder: 'Solo Person', how: 'lead' })
  expect(matchCall(call('2', [{ name: 'Kim', email: 'kim@peak.example.com' }]), null, ctx)).toEqual({ folder: 'Sample Peak Partners', how: 'domain' })
})

test('whose folder Open client folder opens: the lead the call is filed under, else the lead its people match', () => {
  // filed under Robin, though Pat is on the call
  expect(folderLeadOf(call('1', [PAT]), meta({ call_id: '1', lead_email: 'Robin.Sample@example.com', lead_stage: 'research' }), LEADS)?.id).toBe('robin')
  // set aside (not about this client) still names the lead it was set aside for, as the current dashboard does
  expect(folderLeadOf(call('1', []), meta({ call_id: '1', lead_email: 'pat.example@example.com', lead_stage: 'none' }), LEADS)?.id).toBe('pat')
  // filed under someone who is not a lead any more: its people decide
  expect(folderLeadOf(call('1', [PAT]), meta({ call_id: '1', lead_email: 'gone@example.com' }), LEADS)?.id).toBe('pat')
  expect(folderLeadOf(call('1', [PAT]), null, LEADS)?.id).toBe('pat')
  expect(folderLeadOf(call('2', [{ name: 'Kim', email: 'kim@peak.example.com' }]), null, LEADS)?.id).toBe('robin')
  // nobody: the call's folder on Calls
  expect(folderLeadOf(call('3', [{ name: 'Nia New', email: 'nia@newco.example' }]), meta({ call_id: '3', folder: 'Newco' }), LEADS)).toBeNull()
  expect(folderLeadOf(call('4', []), null, LEADS)).toBeNull()
})

test('the team’s name for a call shows wherever the call is listed', () => {
  const NOW = Date.parse('2026-11-22T12:00:00Z')
  const c = call('9', [PAT])
  const m = meta({ call_id: '9', title: 'Proposal · Example Ridge Advisors · Nov 20, 2026' })
  // Calls' list and search
  const r = callRow(c, m, normOutput({ call_id: '9', meeting_type: 'proposal', status: 'done' }))
  expect(r.title).toBe('Proposal · Example Ridge Advisors · Nov 20, 2026')
  expect(r.hay).toContain('zoom meeting 2026-11-20')
  expect(callRow(c, null, null).title).toBe('Zoom meeting 2026-11-20')
  expect(callRow(c, meta({ call_id: '9', title: '' }), null).title).toBe('Zoom meeting 2026-11-20')
  // Today's new transcript
  const lead = { id: 'pat-0000000000', name: 'Pat Example', email: PAT.email, emails: [PAT.email], stored: 'research', derived: 'research', run: null } as unknown as LeadView
  expect(callItems([c], { '9': m }, [lead], NOW)[0].title).toBe('Proposal · Example Ridge Advisors · Nov 20, 2026')
  expect(callItems([c], {}, [lead], NOW)[0].title).toBe('Zoom meeting 2026-11-20')
  // Today's new contact on a call
  const nia = call('10', [{ name: 'Nia New', email: 'nia@newco.example.com' }], 'Intro with someone new')
  const none: FilingCtx = { leads: [], contacts: [], folders: [] }
  expect(clientItems([nia], { '10': meta({ call_id: '10', title: 'Intro · Newco' }) }, none, new Set(), {}, NOW)[0].title).toBe('Intro · Newco')
  expect(clientItems([nia], {}, none, new Set(), {}, NOW)[0].title).toBe('Intro with someone new')
})
