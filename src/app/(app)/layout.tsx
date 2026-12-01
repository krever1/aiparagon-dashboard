import { Suspense } from 'react'
import { AppShell } from '@/components/shell/app-shell'
import { UserCard, UserCardFallback } from '@/components/shell/user-card'
import { TimeZoneProvider } from '@/components/ui/time-zone'
import { savedTimeZone } from '@/lib/tz-load'

/**
 * Every signed-in page: the shell is static; only the user card reads the session, behind <Suspense>. The person's own
 * time zone (v160) is read without waiting: what shows a date reads it inside its own <Suspense>.
 */
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <TimeZoneProvider saved={savedTimeZone()}>
      <AppShell
        userCard={
          <Suspense fallback={<UserCardFallback />}>
            <UserCard />
          </Suspense>
        }
      >
        {children}
      </AppShell>
    </TimeZoneProvider>
  )
}
