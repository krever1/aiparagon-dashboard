import { Suspense } from 'react'
import { redirect } from 'next/navigation'
import { ListSkeleton } from '@/components/catalyst/skeletons'
import { PageHeader, pageMetadata } from '@/components/moving-page'
import { ReadTime } from '@/components/shell/read-time'
import { AttentionView } from '@/components/today/attention-view'
import { getCurrentUser } from '@/lib/auth'
import { pageBySlug } from '@/lib/nav'
import { loadToday } from '@/lib/touchpoint/today-load'

export const metadata = pageMetadata('attention')

/** Needs your attention (v166): Today's queue in full, at /attention (?tab=approvals, tasks or issues). */
export default function Page() {
  return (
    <>
      <PageHeader
        page={pageBySlug('attention')}
        sub="Your decisions, outstanding tasks and agent issues in one queue. Overdue work and blockers first, then decisions."
      />
      <Suspense fallback={<ListSkeleton label="Loading what needs you…" />}>
        <Attention />
      </Suspense>
    </>
  )
}

async function Attention() {
  const user = await getCurrentUser()
  if (!user) redirect('/login?next=%2Fattention')
  const data = await loadToday(user.id)
  return (
    <>
      <ReadTime />
      <AttentionView data={data} name={user.name} />
    </>
  )
}
