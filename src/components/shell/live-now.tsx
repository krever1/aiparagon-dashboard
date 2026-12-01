import { readClock } from '@/lib/read-clock'
import { LiveLine } from './live'

/**
 * The top bar's Live line, drawn on the server at the request's time (in UTC, or the person's saved zone), so the first
 * page shows its time before the browser takes over. It sits in a <Suspense> hole of the layout.
 */
export async function LiveNow() {
  return <LiveLine server={await readClock()} />
}
