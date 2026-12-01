'use client'

import { agoText } from '@/lib/catalyst/calls'
import { useHydrated } from './hydrated'
import { useTz } from './time-zone'

export { useHydrated } from './hydrated'
export { useTz } from './time-zone'

// Dates in the person's own time zone (v160: useTz), else the viewer's computer's. With no zone saved the server
// (UTC) draws them in UTC first and the browser redraws them in its own zone, with no hydration mismatch.

function parse(iso: string | null | undefined): Date | null {
  if (!iso) return null
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? null : d
}

/** "Nov 5", with the year when it is not this year ("Nov 5, 2025"; the board's cards, nwDay since v155). */
export function dayText(iso: string | null | undefined, timeZone?: string): string {
  const d = parse(iso)
  if (!d) return ''
  const year = (x: Date) => x.toLocaleDateString('en-US', { year: 'numeric', timeZone })
  const opts: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric', timeZone }
  if (year(d) !== year(new Date())) opts.year = 'numeric'
  return d.toLocaleDateString('en-US', opts)
}

/** "Nov 5, 2026" (the list's Updated column; fmtDate since v155). */
export function dateText(iso: string | null | undefined, timeZone?: string): string {
  const d = parse(iso)
  if (!d) return ''
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone })
}

/** "4:07 PM" (v155T). */
export function timeText(iso: string | null | undefined, timeZone?: string): string {
  const d = parse(iso)
  return d ? d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone }) : ''
}

/** "Monday, November 23", with the year when it is not this year (v155Long). */
export function longText(iso: string | null | undefined, timeZone?: string): string {
  const d = parse(iso)
  if (!d) return ''
  const year = (x: Date) => x.toLocaleDateString('en-US', { year: 'numeric', timeZone })
  const opts: Intl.DateTimeFormatOptions = { weekday: 'long', month: 'long', day: 'numeric', timeZone }
  if (year(d) !== year(new Date())) opts.year = 'numeric'
  return d.toLocaleDateString('en-US', opts)
}

export function LocalDay({ iso, className }: { iso: string | null | undefined; className?: string }) {
  const text = dayText(iso, useTz())
  if (!text) return null
  return (
    <time dateTime={iso ?? undefined} className={className}>
      {text}
    </time>
  )
}

export function LocalDate({ iso, className }: { iso: string | null | undefined; className?: string }) {
  const text = dateText(iso, useTz())
  if (!text) return null
  return (
    <time dateTime={iso ?? undefined} className={className}>
      {text}
    </time>
  )
}

/** "Oct 15 · 6:00 AM" (when HubSpot last synced a contact; fmtDateTime since v155). */
export function dateTimeText(iso: string | null | undefined, timeZone?: string): string {
  const d = parse(iso)
  if (!d) return ''
  const day = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone })
  const time = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone })
  return day + ' · ' + time
}

export function LocalDateTime({ iso, className }: { iso: string | null | undefined; className?: string }) {
  const text = dateTimeText(iso, useTz())
  if (!text) return null
  return (
    <time dateTime={iso ?? undefined} className={className}>
      {text}
    </time>
  )
}

/** "Nov 4", with the year when it is not this year (the run question's Reads list, as the current dashboard says it). */
export function usDayText(iso: string | null | undefined, timeZone?: string): string {
  const d = parse(iso)
  if (!d) return ''
  const year = (x: Date) => x.toLocaleDateString('en-US', { year: 'numeric', timeZone })
  const opts: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric', timeZone }
  if (year(d) !== year(new Date())) opts.year = 'numeric'
  return d.toLocaleDateString('en-US', opts)
}

export function LocalUsDay({ iso }: { iso: string | null | undefined }) {
  const text = usDayText(iso, useTz())
  return text ? <time dateTime={iso ?? undefined}>{text}</time> : null
}

/** "Tue, Nov 4 · 5:00 PM", with the year in place of the weekday when it is not this year (a Fathom call, apFtWhen). */
export function callWhenText(iso: string | null | undefined, timeZone?: string): string {
  const d = parse(iso)
  if (!d) return ''
  const year = (x: Date) => x.toLocaleDateString('en-US', { year: 'numeric', timeZone })
  const same = year(d) === year(new Date())
  const day = d.toLocaleDateString(
    'en-US',
    same ? { weekday: 'short', month: 'short', day: 'numeric', timeZone } : { month: 'short', day: 'numeric', year: 'numeric', timeZone },
  )
  return day + ' · ' + d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone })
}

export function LocalCallWhen({ iso }: { iso: string | null | undefined }) {
  const text = callWhenText(iso, useTz())
  return text ? <time dateTime={iso ?? undefined}>{text}</time> : null
}

/** "Nov 4, 2026", always with the year (apCxDay). */
export function usDateText(iso: string | null | undefined, timeZone?: string): string {
  const d = parse(iso)
  if (!d) return ''
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone })
}

/** "Nov 12, 2026" from a due date ("2026-11-12"), without moving it a day in another time zone. */
export function dueText(v: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(v)
  if (!m) return v
  return new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })
}

/** "Nov 4, 2026" in the viewer's own time zone (apCxDay), UTC while the server draws it. */
export function LocalUsDate({ iso }: { iso: string | null | undefined }) {
  const text = usDateText(iso, useTz())
  return text ? <time dateTime={iso ?? undefined}>{text}</time> : null
}

/** "3h ago" in the browser (the current dashboard's apAgo); the day while the server draws the page. */
export function Ago({ iso }: { iso: string | null | undefined }) {
  const hydrated = useHydrated()
  const tz = useTz()
  if (!iso) return null
  return <time dateTime={iso}>{hydrated ? agoText(iso) : usDateText(iso, tz)}</time>
}
