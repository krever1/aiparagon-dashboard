import { Suspense } from 'react'
import { redirect } from 'next/navigation'
import { PageHeader, pageMetadata } from '@/components/moving-page'
import { ListSkeleton } from '@/components/catalyst/skeletons'
import { TasksSwitch } from '@/components/tasks/all-tasks'
import { AsanaCard } from '@/components/tasks/asana-send'
import { TasksView } from '@/components/tasks/tasks-view'
import { TeamTasksCard } from '@/components/today/team-tasks'
import { getCurrentUser } from '@/lib/auth'
import { loadTasks } from '@/lib/catalyst/tasks-load'
import { LEGACY_DASHBOARD_URL } from '@/lib/config'
import { legacyUrl, pageBySlug } from '@/lib/nav'
import { clientNames } from '@/lib/touchpoint/home'
import { loadTeamTasks } from '@/lib/touchpoint/team-tasks-load'
import { ReadTime } from '@/components/shell/read-time'

export const metadata = pageMetadata('tasks')

export default function Page() {
  return (
    <>
      <PageHeader page={pageBySlug('tasks')} sub="Your post-call to-dos and Asana tasks." />
      <Suspense fallback={<ListSkeleton label="Loading your calls…" />}>
        <Tasks />
      </Suspense>
    </>
  )
}

async function Tasks() {
  const user = await getCurrentUser()
  if (!user) redirect('/login?next=%2Ftasks')
  const [data, team] = await Promise.all([loadTasks(), loadTeamTasks()])
  const clients = clientNames(data.leads)
  return (
    <>
      <ReadTime />
      {/* v166: All tasks (one list, the usual view) or By call (the page as it was) */}
      <TasksSwitch todos={data.todos} team={team.tasks} clients={clients} now={team.now} error={data.error}>
        {/* v154: the team's own tasks, above the post-call to-dos */}
        <TeamTasksCard tasks={team.tasks} clients={clients} now={team.now} error={team.error} />
        <TasksView data={data} />
        <AsanaCard legacy={legacyUrl(LEGACY_DASHBOARD_URL, pageBySlug('tasks'))} />
      </TasksSwitch>
    </>
  )
}
