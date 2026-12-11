import { expect, test } from '@playwright/test'
import {
  BIRTHDAYS,
  type GCal,
  type GEvent,
  byDay,
  calOf,
  canDelete,
  canRemove,
  cleanPicks,
  eventDays,
  eventOf,
  groupCals,
  monthDays,
  nameProblem,
  picksOf,
  rangeOf,
  rangeProblem,
  shownIds,
  subscribeProblem,
  whenText,
} from '../../src/lib/touchpoint/gcal'

// The Calendar page's rules (Dec 11), without a browser: the list as Google groups it, which calendars show, the month's
// days from Monday, an event's days in the viewer's zone, and the words for when it is.

const cal = (id: string, x: Partial<GCal> = {}): GCal => ({ id, name: id, color: '#9fc6e7', primary: false, role: 'reader', selected: false, tz: '', desc: '', ...x })
const ev = (x: Partial<GEvent>): GEvent => ({ id: 'e', cal: 'c', title: 'T', start: '', end: '', allDay: false, where: '', link: '', meet: '', busy: true, ...x })

test('the list: My calendars hold the main one, the ones owned and Birthdays; the rest are Other calendars', () => {
  const cals = [cal('zeta@group', { role: 'owner', name: 'Zeta' }), cal('me@gmail.com', { primary: true, role: 'owner', name: 'Me' }), cal(BIRTHDAYS, { name: 'Birthdays' }), cal('h', { name: 'Holidays' }), cal('a', { name: 'AI Cohort' })]
  const g = groupCals(cals)
  expect(g.mine.map((c) => c.name)).toEqual(['Me', 'Birthdays', 'Zeta'])
  expect(g.other.map((c) => c.name)).toEqual(['AI Cohort', 'Holidays'])
  expect(canRemove(cals[1])).toBe(false)
  expect(canDelete(cals[1])).toBe(false)
  expect(canDelete(cals[0])).toBe(true)
  expect(canDelete(cals[2])).toBe(false)
  expect(canRemove(cals[3])).toBe(true)
  expect(canDelete(cals[3])).toBe(false)
})

test('which show: the person’s picks among the calendars still there, else Google’s own ticks', () => {
  const cals = [cal('a', { selected: true }), cal('b'), cal('c', { selected: true })]
  expect(shownIds(cals, null)).toEqual(['a', 'c'])
  expect(shownIds(cals, ['b', 'gone'])).toEqual(['b'])
  expect(shownIds(cals, [])).toEqual([])
  expect(picksOf({ ids: ['a', 'a', '', 5, 'b'], at: 'x' })).toEqual(['a', 'b'])
  expect(picksOf(null)).toBeNull()
  expect(picksOf({})).toBeNull()
  expect(cleanPicks('a')).toBeNull()
  expect(cleanPicks(Array.from({ length: 300 }, (_, i) => 'c' + i))).toHaveLength(250)
})

test('what the proxy answers is checked: colours, roles, links and days', () => {
  expect(calOf({ id: 'x', color: 'red', role: 'boss', selected: 'yes' })).toEqual({ id: 'x', name: 'x', color: '#9fc6e7', primary: false, role: 'reader', selected: false, tz: '', desc: '' })
  expect(calOf({ id: '' })).toBeNull()
  expect(eventOf({ id: 'e', cal: 'c', start: '2026-12-12', end: '2026-12-12', allDay: true })?.end).toBe('2026-12-13')
  expect(eventOf({ id: 'e', cal: 'c', start: 'soon', allDay: false })).toBeNull()
  const e = eventOf({ id: 'e', cal: 'c', start: '2026-12-11T10:00:00Z', end: '2026-12-11T11:00:00Z', link: 'javascript:alert(1)', meet: 'https://evil.example/x' })!
  expect([e.link, e.meet]).toEqual(['', ''])
})

test('the month: whole weeks from Monday; the span asked for covers any time zone', () => {
  const d = monthDays(2026, 11) // December 2026: Tuesday the 1st, Thursday the 31st
  expect(d[0]).toBe('2026-11-30')
  expect(d[d.length - 1]).toBe('2027-01-03')
  expect(d.length % 7).toBe(0)
  const feb = monthDays(2027, 1) // February 2027: Monday the 1st, Sunday the 28th
  expect([feb[0], feb[feb.length - 1], feb.length]).toEqual(['2027-02-01', '2027-02-28', 28])
  expect(rangeOf(d)).toEqual({ from: '2026-11-29T00:00:00.000Z', to: '2027-01-05T00:00:00.000Z' })
  expect(rangeProblem('2026-11-29T00:00:00Z', '2027-01-05T00:00:00Z')).toBe('')
  expect(rangeProblem('2026-01-01T00:00:00Z', '2026-12-01T00:00:00Z')).toBe('Pick a range of 70 days or less.')
})

test('an event’s days are the viewer’s: a late call in Los Angeles is the day before in UTC terms', () => {
  const late = ev({ start: '2026-12-12T03:00:00Z', end: '2026-12-12T04:00:00Z' })
  expect(eventDays(late, 'America/Los_Angeles')).toEqual(['2026-12-11'])
  expect(eventDays(late, 'UTC')).toEqual(['2026-12-12'])
  // an event ending at midnight stays on its day; an all-day event covers its days, not its end day
  expect(eventDays(ev({ start: '2026-12-11T22:00:00Z', end: '2026-12-12T00:00:00Z' }), 'UTC')).toEqual(['2026-12-11'])
  expect(eventDays(ev({ allDay: true, start: '2026-12-12', end: '2026-12-14' }), 'Asia/Tokyo')).toEqual(['2026-12-12', '2026-12-13'])
  const m = byDay([ev({ id: 'b', title: 'B', start: '2026-12-11T15:00:00Z', end: '2026-12-11T16:00:00Z' }), ev({ id: 'a', title: 'All', allDay: true, start: '2026-12-11', end: '2026-12-12' }), ev({ id: 'c', title: 'Early', start: '2026-12-11T09:00:00Z', end: '2026-12-11T09:30:00Z' })], 'UTC')
  expect(m['2026-12-11'].map((e) => e.id)).toEqual(['a', 'c', 'b'])
})

test('when an event is, in words, and the add window’s checks', () => {
  expect(whenText(ev({ start: '2026-12-11T17:00:00Z', end: '2026-12-11T17:45:00Z' }), 'America/Los_Angeles')).toBe('9:00 AM to 9:45 AM')
  expect(whenText(ev({ start: '2026-12-11T22:00:00Z', end: '2026-12-12T09:00:00Z' }), 'UTC')).toBe('Dec 11, 10:00 PM to Dec 12, 9:00 AM')
  expect(whenText(ev({ allDay: true, start: '2026-12-12', end: '2026-12-13' }))).toBe('All day')
  expect(whenText(ev({ allDay: true, start: '2026-12-24', end: '2026-12-27' }))).toBe('Dec 24 to Dec 26 · All day')
  expect(nameProblem('  ')).toBe('Give the calendar a name.')
  expect(nameProblem('x'.repeat(101))).toBe('Keep the name to 100 characters.')
  expect(subscribeProblem('')).toBe('Paste the calendar’s ID or the email address it’s shared from.')
  expect(subscribeProblem('two words')).toMatch(/^That doesn’t look like a calendar ID/)
  expect(subscribeProblem('abc@group.calendar.google.com')).toBe('')
})
