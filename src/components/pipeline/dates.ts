import { dayText } from '@/components/ui/local-date'

// Dates the Pipeline pages draw, in the viewer's own time zone once the page is in the browser (UTC before).

/** "Jul 20 to 21", "Oct 4 to 8", "Sep 30 to Oct 2", or one day (nwSpan, the US way). */
export function spanText(a: string, z: string | null, timeZone?: string): string {
  const da = new Date(a)
  if (Number.isNaN(da.getTime())) return ''
  if (!z || dayText(a, timeZone) === dayText(z, timeZone)) return dayText(a, timeZone)
  const dz = new Date(z)
  if (Number.isNaN(dz.getTime())) return dayText(a, timeZone)
  const parts = (d: Date) => {
    const p = new Intl.DateTimeFormat('en-US', { timeZone, day: 'numeric', month: 'numeric', year: 'numeric' }).formatToParts(d)
    const g = (k: string) => p.find((x) => x.type === k)?.value ?? ''
    return { day: g('day'), month: g('month'), year: g('year') }
  }
  const pa = parts(da)
  const pz = parts(dz)
  if (pa.month === pz.month && pa.year === pz.year) {
    // "Nov 21" (or "Nov 21, 2025") becomes "Nov 20 to 21" (or "Nov 20 to 21, 2025")
    return dayText(z, timeZone).replace(/^(\S+) (\d+)/, (_, m: string, d: string) => m + ' ' + pa.day + ' to ' + d)
  }
  return dayText(a, timeZone) + ' to ' + dayText(z, timeZone)
}
