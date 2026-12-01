import { Suspense } from 'react'
import { redirect } from 'next/navigation'
import { ClientFilesView } from '@/components/catalyst/client-files-view'
import { ListSkeleton } from '@/components/catalyst/skeletons'
import { PageHeader, pageMetadata } from '@/components/moving-page'
import { ReadTime } from '@/components/shell/read-time'
import { getCurrentUser } from '@/lib/auth'
import { loadClientFiles } from '@/lib/catalyst/client-files-load'
import { pageBySlug } from '@/lib/nav'

export const metadata = pageMetadata('client-files')

/** Client files (v166): every file on a client record, at /client-files. */
export default function Page() {
  return (
    <>
      <PageHeader page={pageBySlug('client-files')} sub="Documents attached to their client records, with previews and downloads." />
      <Suspense fallback={<ListSkeleton label="Loading client files…" />}>
        <Files />
      </Suspense>
    </>
  )
}

async function Files() {
  const user = await getCurrentUser()
  if (!user) redirect('/login?next=%2Fclient-files')
  const data = await loadClientFiles()
  return (
    <>
      <ReadTime />
      <ClientFilesView data={data} />
    </>
  )
}
