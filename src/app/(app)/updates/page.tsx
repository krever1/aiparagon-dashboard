import { Suspense } from 'react'
import { redirect } from 'next/navigation'
import { ListSkeleton } from '@/components/catalyst/skeletons'
import { PageHeader, pageMetadata } from '@/components/moving-page'
import { UpdatesView } from '@/components/today/updates-view'
import { getCurrentUser } from '@/lib/auth'
import { pageBySlug } from '@/lib/nav'
import { loadToday } from '@/lib/touchpoint/today-load'
import { ReadTime } from '@/components/shell/read-time'

export const metadata = pageMetadata('updates')

/** Updates (v161): every update Today lists, the last 30 days, with the same read and unread for each person. */
export default function Page() {
  return (
    <>
      <PageHeader page={pageBySlug('updates')} sub="What changed in the last 30 days, newest first: leads, client documents, calls, contacts, briefs, campaigns, drafts, sign-ups, files and agent runs." />
      <Suspense fallback={<ListSkeleton label="Loading your updates…" />}>
        <Updates />
      </Suspense>
    </>
  )
}

async function Updates() {
  const user = await getCurrentUser()
  if (!user) redirect('/login?next=%2Fupdates')
  const data = await loadToday(user.id)
  return (
    <>
      <ReadTime />
      <UpdatesView data={data} />
    </>
  )
}
