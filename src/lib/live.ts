import { zoneName } from './tz'

// The top bar's "Live · updated 4:07 PM PST" (v155, v160, v163): when the page on screen last read its data, in the
// person's own zone with its short name. It is not a clock. Pure, so the server, the page and the tests share it.

/** "4:07 PM PST" (the zone the person picked; UTC while the server draws Automatic; this computer's after). */
export function liveTime(at: number, timeZone?: string): string {
  try {
    return new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', timeZoneName: 'short', timeZone }).format(at)
  } catch {
    return new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', timeZoneName: 'short', timeZone: 'UTC' }).format(at)
  }
}

/**
 * The hover: when the data was last read, and which zone times are in. "Times are in Pacific Time
 * (America/Los_Angeles). Change it with Time zone in the user card."; Automatic adds ", this computer’s zone".
 */
export function liveTitle(at: number, zone: string, automatic: boolean, timeZone?: string): string {
  return (
    'The data on this page was last read at ' +
    liveTime(at, timeZone) +
    '. Times are in ' +
    zoneName(zone, at) +
    ' (' +
    zone +
    ')' +
    (automatic ? ', this computer’s zone' : '') +
    '. Change it with Time zone in the user card.'
  )
}
