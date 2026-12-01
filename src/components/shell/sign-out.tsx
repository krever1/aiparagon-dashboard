'use client'

import { LogOut } from 'lucide-react'
import { clearPlaces } from './back-store'
import { clearFeedback } from './feedback-store'
import { clearLive } from './live-store'
import { clearCounts } from './nav-counts'

/**
 * Sign out: this browser's session ends, and Back starts a new list for whoever signs in next. The user card shows the
 * icon alone; the rail's avatar flyout (v163) shows the words too (`label`), as one of its rows (`row`).
 */
export function SignOutButton({ className, label = false, row = false }: { className?: string; label?: boolean; row?: boolean }) {
  return (
    <form action="/auth/signout" method="post" onSubmit={() => {
        clearPlaces()
        clearFeedback()
        clearCounts()
        clearLive()
      }}>
      <button
        type="submit"
        className={className ?? 'grid h-9 w-9 place-items-center rounded-sm text-ink-2 hover:bg-sunk hover:text-ink'}
        title={label ? undefined : 'Sign out'}
        aria-label={label ? undefined : 'Sign out'}
        data-fly-item={row ? '' : undefined}
      >
        <LogOut size={label ? 16 : 17} strokeWidth={1.75} aria-hidden="true" />
        {label ? <span>Sign out</span> : null}
      </button>
    </form>
  )
}
