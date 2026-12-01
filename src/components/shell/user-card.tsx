import Link from 'next/link'
import { cache } from 'react'
import { getCurrentUser } from '@/lib/auth'
import { RailAvatar } from './rail-user'
import { SignOutButton } from './sign-out'
import { TimeZoneButton } from './time-zone-window'

const ICON_BTN = 'grid h-9 w-9 shrink-0 place-items-center rounded-[7px] text-side-ink hover:bg-white/[0.07] hover:text-white'

function initials(name: string) {
  return name
    .split(/[\s._-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('')
}

/** The user card and the rail's avatar ask once per request. */
const me = cache(getCurrentUser)

/** Who is signed in, with Your account, Time zone (v160) and Sign out. Reads the session, so it streams in behind <Suspense>. */
export async function UserCard() {
  const user = await me()
  if (!user) return null
  return (
    <div className="mt-2 flex items-center gap-1 border-t border-white/10 pt-3" data-testid="user-card">
      <Link href="/account" className="flex min-w-0 flex-1 items-center gap-2.5 rounded-[7px] p-1.5 hover:bg-white/[0.05]" title="Your account">
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-[#5b7281] bg-[#355063] text-[12px] font-semibold text-[#e5c98e]">
          {initials(user.name)}
        </span>
        <span className="min-w-0">
          <b className="block truncate text-[13.5px] font-semibold text-side-strong">{user.name}</b>
          <small className="block truncate text-[12px] text-side-ink-2">{user.email}</small>
        </span>
      </Link>
      <TimeZoneButton className={ICON_BTN} />
      <SignOutButton className={ICON_BTN} />
    </div>
  )
}

export function UserCardFallback() {
  return <div className="mt-2 h-[52px] border-t border-white/10" aria-hidden="true" />
}

/** The person at the foot of the icon rail (v163): their initials, opening the same choices as the user card. */
export async function RailUser() {
  const user = await me()
  if (!user) return null
  return <RailAvatar name={user.name} email={user.email} initials={initials(user.name)} />
}

export function RailUserFallback() {
  return <div className="h-10 w-11" aria-hidden="true" />
}
