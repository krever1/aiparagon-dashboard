import { Suspense } from 'react'
import { redirect } from 'next/navigation'
import { ListSkeleton } from '@/components/catalyst/skeletons'
import { PageHeader, pageMetadata } from '@/components/moving-page'
import { ReadTime } from '@/components/shell/read-time'
import { AgentRunsView } from '@/components/today/agent-runs-view'
import { getCurrentUser } from '@/lib/auth'
import { pageBySlug } from '@/lib/nav'
import { loadToday } from '@/lib/touchpoint/today-load'

export const metadata = pageMetadata('agent-runs')

/** Agent runs (v166): every run Today knows, at /agent-runs (?tab=attention, running or done), with Run an agent. */
export default function Page() {
  return (
    <>
      <PageHeader page={pageBySlug('agent-runs')} />
      <Suspense fallback={<ListSkeleton label="Loading the runs…" />}>
        <Runs />
      </Suspense>
    </>
  )
}

async function Runs() {
  const user = await getCurrentUser()
  if (!user) redirect('/login?next=%2Fagent-runs')
  const data = await loadToday(user.id)
  return (
    <>
      <ReadTime />
      <AgentRunsView data={data} />
    </>
  )
}
