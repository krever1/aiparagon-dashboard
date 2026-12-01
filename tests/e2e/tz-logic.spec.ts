import { expect, test } from '@playwright/test'
import { dayLabel, whenShort, ymdOf } from '../../src/lib/touchpoint/home'
import { US_ZONES, allZones, hourIn, partsIn, savedText, searchZones, validZone, zoneLabel, zoneName, zoneOption, zonePlace, zoneShort } from '../../src/lib/tz'

// Each person's own time zone (v160), without a browser: which zones count, how they are named, what saving says, the
// search, and the hours, days and times the pages draw in a zone.

const WINTER = Date.parse('2026-12-01T20:30:00Z')
const SUMMER = Date.parse('2026-07-01T20:30:00Z')

test('a zone counts only when Intl knows it; anything else is Automatic', () => {
  expect(validZone('America/Los_Angeles')).toBe('America/Los_Angeles')
  expect(validZone(' Europe/Berlin ')).toBe('Europe/Berlin')
  expect(validZone('UTC')).toBe('UTC')
  for (const bad of ['Mars/Base', '', '   ', null, undefined, 42, {}, 'x'.repeat(70)]) expect(validZone(bad)).toBeNull()
})

test('names: the US zones in our words, the rest as Intl names them, with the short name of the season', () => {
  expect(US_ZONES.map((z) => z[1])).toEqual(['Pacific Time', 'Mountain Time', 'Arizona Time', 'Central Time', 'Eastern Time', 'Alaska Time', 'Hawaii Time'])
  expect(zoneLabel('America/Los_Angeles', WINTER)).toBe('Pacific Time (PST)')
  expect(zoneLabel('America/Los_Angeles', SUMMER)).toBe('Pacific Time (PDT)')
  expect(zoneLabel('America/New_York', WINTER)).toBe('Eastern Time (EST)')
  expect(zoneLabel('America/Phoenix', SUMMER)).toBe('Arizona Time (MST)')
  expect(zoneLabel('Pacific/Honolulu', WINTER)).toBe('Hawaii Time (HST)')
  expect(zoneName('Europe/Berlin', WINTER)).toBe('Central European Time')
  expect(zoneShort('Europe/Berlin', WINTER)).toBe('GMT+1')
  expect(zoneLabel('UTC', WINTER)).toBe('Coordinated Universal Time (UTC)')
  expect(zonePlace('America/Argentina/Buenos_Aires')).toBe('Buenos Aires')
  expect(zoneOption('America/Argentina/Buenos_Aires')).toBe('America / Argentina / Buenos Aires')
})

test('what saving says', () => {
  expect(savedText('America/Los_Angeles', 'Asia/Tokyo', WINTER)).toBe('Times now show in Pacific Time (PST).')
  expect(savedText(null, 'Asia/Tokyo', WINTER)).toBe('Times now follow this computer: Japan Standard Time (GMT+9).')
})

test('the picker: every zone the browser knows after the US ones, with UTC, and a search by name, place or short name', () => {
  const all = allZones()
  expect(all).toContain('UTC')
  expect(all).toContain('Europe/Berlin')
  for (const [z] of US_ZONES) expect(all).not.toContain(z)
  expect(searchZones(all, 'berlin', WINTER)).toContain('Europe/Berlin')
  expect(searchZones(all, 'buenos aires', WINTER)).toHaveLength(1)
  expect(searchZones(US_ZONES.map((z) => z[0]), 'pst', WINTER)).toEqual(['America/Los_Angeles'])
  expect(searchZones(US_ZONES.map((z) => z[0]), 'arizona', WINTER)).toEqual(['America/Phoenix'])
  expect(searchZones(all, 'no such place', WINTER)).toEqual([])
  expect(searchZones(all, '  ', WINTER)).toHaveLength(all.length)
})

test('hours, days and times in a zone: the greeting, the day boundary, a call’s calendar day', () => {
  // 08:30 UTC is half past midnight in Los Angeles, the evening in Tokyo
  const t = Date.parse('2026-12-01T08:30:00Z')
  expect(hourIn(t, 'UTC')).toBe(8)
  expect(hourIn(t, 'America/Los_Angeles')).toBe(0)
  expect(hourIn(t, 'Asia/Tokyo')).toBe(17)
  expect(ymdOf(t, 'America/Los_Angeles')).toBe('2026-12-01')
  expect(ymdOf(t - 36e5, 'America/Los_Angeles')).toBe('2026-11-30')
  expect(partsIn(t - 36e5, 'America/Los_Angeles')).toEqual({ y: 2026, m: 11, d: 30, wd: 1 })
  expect(partsIn(t, 'Asia/Tokyo')).toEqual({ y: 2026, m: 12, d: 1, wd: 2 })
  // an hour back is yesterday in Los Angeles, today in Tokyo and in UTC
  const iso = new Date(t - 36e5).toISOString()
  expect(dayLabel(iso, t, 'America/Los_Angeles')).toBe('Yesterday')
  expect(dayLabel(iso, t, 'Asia/Tokyo')).toBe('Today')
  expect(dayLabel(iso, t, 'UTC')).toBe('Today')
  // a time today is the time alone, another day carries the day
  expect(whenShort(new Date(WINTER).toISOString(), WINTER + 60e3, 'America/Los_Angeles')).toBe('12:30 PM')
  expect(whenShort(new Date(WINTER).toISOString(), WINTER + 60e3, 'Asia/Tokyo')).toBe('5:30 AM')
  expect(whenShort(new Date(WINTER).toISOString(), WINTER + 2 * 864e5, 'America/New_York')).toBe('Tue, Dec 1, 3:30 PM')
})
