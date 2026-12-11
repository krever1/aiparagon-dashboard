import { Suspense } from 'react'
import { redirect } from 'next/navigation'
import { ListSkeleton } from '@/components/catalyst/skeletons'
import { CalendarView } from '@/components/calendar/calendar-view'
import { PageHeader, pageMetadata } from '@/components/moving-page'
import { ReadTime } from '@/components/shell/read-time'
import { getCurrentUser } from '@/lib/auth'
import { pageBySlug } from '@/lib/nav'
import { gcalLoad } from './actions'

export const metadata = pageMetadata('calendar')

/** Calendar (Dec 11): the teammate's own Google calendars, connected through n8n; which show is theirs to pick. */
export default function Page() {
  return (
    <>
      <PageHeader page={pageBySlug('calendar')} sub="Your Google calendars on the dashboard. Pick which ones show, add a calendar, or remove one, as in Google Calendar." />
      <Suspense fallback={<ListSkeleton label="Loading your calendars…" />}>
        <Calendar />
      </Suspense>
    </>
  )
}

async function Calendar() {
  const user = await getCurrentUser()
  if (!user) redirect('/login?next=%2Fcalendar')
  const initial = await gcalLoad()
  return (
    <>
      <ReadTime />
      <CalendarView initial={initial} />
    </>
  )
}
