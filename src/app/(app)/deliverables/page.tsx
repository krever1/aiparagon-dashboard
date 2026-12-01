import { Suspense } from 'react'
import { redirect } from 'next/navigation'
import { DeliverablesView } from '@/components/canvas/deliverables-view'
import { MakeButton } from '@/components/canvas/make-dialog'
import { ListSkeleton } from '@/components/catalyst/skeletons'
import { PageHeader, pageMetadata } from '@/components/moving-page'
import { getCurrentUser } from '@/lib/auth'
import { loadDeliverables } from '@/lib/canvas/deliverables-load'
import { pageBySlug } from '@/lib/nav'
import { ReadTime } from '@/components/shell/read-time'

export const metadata = pageMetadata('deliverables')

/** Canvas · Deliverables: /deliverables, the tabs at ?tab=clients and ?tab=catalyst, a recap at ?recap=<id>, and
 * ?make=1 (with ?lead=<lead>) opens Make a deliverable once. */
export default function Page() {
  return (
    <>
      <PageHeader
        page={pageBySlug('deliverables')}
        sub="The reports made for each client: Catalyst’s documents and the meeting recaps."
        actions={<MakeButton />}
      />
      <Suspense fallback={<ListSkeleton label="Loading reports…" />}>
        <Deliverables />
      </Suspense>
    </>
  )
}

async function Deliverables() {
  const user = await getCurrentUser()
  if (!user) redirect('/login?next=%2Fdeliverables')
  const data = await loadDeliverables()
  return (
    <>
      <ReadTime />
      <DeliverablesView data={data} />
    </>
  )
}
