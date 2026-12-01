'use client'

import { useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useSkips } from '@/components/approvals/skips'
import { publishCounts } from '@/components/shell/nav-counts'
import { useNow } from '@/components/ui/clock'
import { useTz } from '@/components/ui/time-zone'
import { homeTasks, isUnread, taskCounts } from '@/lib/touchpoint/home'
import { waiting } from '@/lib/touchpoint/today'
import type { TodayData } from '@/lib/touchpoint/today-load'
import { feedOf, homeLeads } from '@/lib/touchpoint/updates'
import { out } from './cards'
import { FeedCard, useHomePrefs } from './feed'

// The Updates page (v161, the sidebar's Updates): every update Today's Latest updates lists, the last 30 days, newest
// first by day, with All or Unread, a category, a search and Mark all read. What is read is each person's own and the
// same as on Today (ap_prefs prefs.rd.v154), so reading on one page reads on the other. It reads its data again every
// 10 minutes while open, as Today does.

const REFRESH_MS = 10 * 60_000

export function UpdatesView({ data }: { data: TodayData }) {
  const router = useRouter()
  const skips = useSkips()
  const t = useNow(data.now)
  const tz = useTz()
  const { prefs, readUpdate, markAllRead } = useHomePrefs(data.prefs, data.now)
  const [unreadOnly, setUnreadOnly] = useState(false)
  const leads = useMemo(() => homeLeads(data.leads), [data.leads])
  const F = feedOf(data, leads, out, t)
  const unread = F.filter((i) => isUnread(i, prefs)).length

  useEffect(() => {
    const id = window.setInterval(() => router.refresh(), REFRESH_MS)
    return () => window.clearInterval(id)
  }, [router])

  // the sidebar's counts say what this page knows
  const approvals = waiting(data.approvals.items, skips).filter((x) => x.kind !== 'failed').length
  const tasks = taskCounts(homeTasks(data.outs, data.tasks), '').open
  useEffect(() => {
    publishCounts({ approvals, tasks, updates: unread })
  }, [approvals, tasks, unread])

  return (
    <div data-testid="updates">
      <FeedCard
        page
        F={F}
        stages={data.stages}
        prefs={prefs}
        missing={data.missing}
        now={t}
        tz={tz}
        unreadOnly={unreadOnly}
        onUnreadOnly={setUnreadOnly}
        onRead={readUpdate}
        onAllRead={() => {
          setUnreadOnly(false)
          markAllRead()
        }}
      />
    </div>
  )
}
