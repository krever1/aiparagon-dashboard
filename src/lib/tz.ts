// Each person's own time zone (v160): every date and time on the dashboard is shown in it. Kept in their own
// ap_profiles row (`time_zone`, an IANA name such as America/Los_Angeles; null is Automatic: this computer's zone).
// Pure, so the server, the page and the tests all use it.

/** The US zones, first in the picker, in the current dashboard's order and words. */
export const US_ZONES: readonly (readonly [string, string])[] = [
  ['America/Los_Angeles', 'Pacific Time'],
  ['America/Denver', 'Mountain Time'],
  ['America/Phoenix', 'Arizona Time'],
  ['America/Chicago', 'Central Time'],
  ['America/New_York', 'Eastern Time'],
  ['America/Anchorage', 'Alaska Time'],
  ['Pacific/Honolulu', 'Hawaii Time'],
]

export const ZONE_MAX = 64

/** The zone when this browser (or the server's Intl) knows it, else null: a zone it does not know is Automatic. */
export function validZone(v: unknown): string | null {
  if (typeof v !== 'string') return null
  const z = v.trim()
  if (!z || z.length > ZONE_MAX) return null
  try {
    return new Intl.DateTimeFormat('en-US', { timeZone: z }).resolvedOptions().timeZone ? z : null
  } catch {
    return null
  }
}

/** This computer's own zone (the browser's, or the server's while it draws). */
export function deviceZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
  } catch {
    return 'UTC'
  }
}

function zoneNamePart(zone: string, style: Intl.DateTimeFormatOptions['timeZoneName'], at: number): string {
  try {
    return new Intl.DateTimeFormat('en-US', { timeZone: zone, timeZoneName: style }).formatToParts(new Date(at)).find((p) => p.type === 'timeZoneName')?.value ?? ''
  } catch {
    return ''
  }
}

/** "Pacific Time", "Central European Time", "Coordinated Universal Time". */
export function zoneName(zone: string, at = Date.now()): string {
  const us = US_ZONES.find((x) => x[0] === zone)
  if (us) return us[1]
  if (zone === 'UTC' || zone === 'Etc/UTC') return 'Coordinated Universal Time'
  return zoneNamePart(zone, 'longGeneric', at) || zonePlace(zone)
}

/** "PST" (or "PDT" in summer), "GMT+1": the zone's short name at that moment. */
export function zoneShort(zone: string, at = Date.now()): string {
  return zoneNamePart(zone, 'short', at)
}

/** "Pacific Time (PST)". */
export function zoneLabel(zone: string, at = Date.now()): string {
  const s = zoneShort(zone, at)
  const n = zoneName(zone, at)
  return s && s !== n ? n + ' (' + s + ')' : n
}

/** "Buenos Aires" from "America/Argentina/Buenos_Aires". */
export function zonePlace(zone: string): string {
  return (zone.split('/').pop() || zone).replace(/_/g, ' ')
}

/** "America / Argentina / Buenos Aires": an IANA name as the picker lists it. */
export function zoneOption(zone: string): string {
  return zone.replace(/_/g, ' ').split('/').join(' / ')
}

/** What saving says: "Times now show in Pacific Time (PST)." (Automatic names this computer's zone). */
export function savedText(zone: string | null, device: string, at = Date.now()): string {
  return zone ? 'Times now show in ' + zoneLabel(zone, at) + '.' : 'Times now follow this computer: ' + zoneLabel(device, at) + '.'
}

/** Every zone the browser knows, after the US ones, with UTC (Intl leaves it out of its own list). */
export function allZones(): string[] {
  let L: string[] = []
  try {
    L = (Intl as unknown as { supportedValuesOf?: (k: string) => string[] }).supportedValuesOf?.('timeZone') ?? []
  } catch {
    L = []
  }
  const us = new Set(US_ZONES.map((x) => x[0]))
  return [...new Set(['UTC', ...L])].filter((z) => !us.has(z))
}

/** What a search reads of a zone: its IANA name, its place, its name and short name. */
export const zoneHay = (z: string, at = Date.now()) => (z + ' ' + zoneOption(z) + ' ' + zoneName(z, at) + ' ' + zoneShort(z, at)).toLowerCase()

/** The zones a search keeps: by name, place or short name ("pacific", "berlin", "gmt+1", "PST"). */
export function searchZones(zones: readonly string[], q: string, at = Date.now(), hay: (z: string) => string = (z) => zoneHay(z, at)): string[] {
  const s = q.trim().toLowerCase()
  if (!s) return [...zones]
  return zones.filter((z) => hay(z).includes(s))
}

/** The hour of a moment (0 to 23) in a zone (the viewer's own when none): Good morning before noon. */
export function hourIn(t: number, timeZone?: string): number {
  try {
    const h = new Intl.DateTimeFormat('en-US', { timeZone, hour: 'numeric', hourCycle: 'h23' }).formatToParts(new Date(t)).find((p) => p.type === 'hour')?.value
    const n = Number(h)
    return Number.isFinite(n) ? n % 24 : new Date(t).getUTCHours()
  } catch {
    return new Date(t).getUTCHours()
  }
}

/** A moment's calendar parts in a zone: {y, m (1 to 12), d, wd (0 Sunday)}. */
export function partsIn(t: number, timeZone?: string): { y: number; m: number; d: number; wd: number } {
  const p = new Intl.DateTimeFormat('en-US', { timeZone, year: 'numeric', month: 'numeric', day: 'numeric', weekday: 'short' }).formatToParts(new Date(t))
  const g = (k: string) => p.find((x) => x.type === k)?.value ?? ''
  return { y: Number(g('year')), m: Number(g('month')), d: Number(g('day')), wd: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(g('weekday')) }
}
