import { readClock } from '@/lib/read-clock'
import { ReadTimeMark } from './read-time-mark'

/**
 * When this page read its data, for the top bar's "Live · updated 4:07 PM PST" (v163). A ported page renders it in its
 * data component, beside its view, after its read: `return <><ReadTime /><TodayView … /></>`. It draws on the server
 * with that render, so it says the time of the read the page is showing, and again after every router.refresh().
 */
export async function ReadTime() {
  return <ReadTimeMark at={await readClock()} />
}
