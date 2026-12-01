'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useRef, useState } from 'react'
import { CircleUser, Globe } from 'lucide-react'
import { RailBar, RailPanel, flyRow, useRail } from './rail'
import { SignOutButton } from './sign-out'
import { TimeZoneWindowSaved } from './time-zone-window'

const KEY = 'me'

/**
 * The person at the rail's foot (v163): their initials, and a flyout with their name and email and what the user card
 * offers: Time zone, Your account and Sign out. On Your account the avatar has the gold bar.
 */
export function RailAvatar({ name, email, initials }: { name: string; email: string; initials: string }) {
  const rail = useRail()
  const here = usePathname() === '/account'
  const btn = useRef<HTMLButtonElement>(null)
  const [tz, setTz] = useState(false)
  if (!rail) return null
  const isOpen = rail.open?.key === KEY
  const panelId = 'rail-fly-' + KEY
  return (
    <div className="relative flex w-full justify-center">
      {here ? <RailBar /> : null}
      <button
        ref={btn}
        type="button"
        aria-label={name}
        aria-describedby="rail-line-me"
        aria-expanded={isOpen}
        aria-controls={panelId}
        data-rail-item=""
        data-rail-fly={KEY}
        data-testid="rail-avatar"
        onClick={(e) => rail.toggle(KEY, e.currentTarget)}
        className={'grid h-10 w-11 place-items-center rounded-[7px] transition-colors hover:bg-white/[0.05] ' + (isOpen ? 'bg-white/[0.1]' : '')}
        {...rail.tipFor(name, email)}
      >
        <span
          aria-hidden="true"
          className={
            'grid h-[30px] w-[30px] place-items-center rounded-full border bg-[#355063] text-[11.5px] font-semibold text-[#e5c98e] ' +
            (here ? 'border-side-bar' : 'border-[#5b7281]')
          }
        >
          {initials}
        </span>
      </button>
      <span id="rail-line-me" hidden>
        {email}
      </span>
      <RailPanel id={panelId} labelId={panelId + '-name'} open={isOpen} top={isOpen ? rail.open!.top : 0}>
        {/* a long address wraps rather than being cut off */}
        <p id={panelId + '-name'} className="px-2.5 pt-1 text-[14px] font-semibold text-side-strong [overflow-wrap:anywhere]">
          {name}
        </p>
        <p className="px-2.5 pb-2 text-[12px] text-side-ink-2 [overflow-wrap:anywhere]">{email}</p>
        <div className="grid gap-0.5 border-t border-white/10 pt-1.5">
          <button
            type="button"
            data-fly-item=""
            className={flyRow()}
            onClick={() => {
              rail.close(false)
              setTz(true)
            }}
          >
            <Globe size={16} strokeWidth={1.75} aria-hidden="true" className="text-side-ink-2" />
            <span>Time zone</span>
          </button>
          <Link href="/account" data-fly-item="" aria-current={here ? 'page' : undefined} className={flyRow(here)} onClick={() => rail.close(true)}>
            <CircleUser size={16} strokeWidth={1.75} aria-hidden="true" className={here ? 'text-side-active' : 'text-side-ink-2'} />
            <span>Your account</span>
          </Link>
          <SignOutButton label row className={flyRow() + ' [&>svg]:text-side-ink-2'} />
        </div>
      </RailPanel>
      {tz ? (
        <TimeZoneWindowSaved
          onClose={() => {
            setTz(false)
            // after the window is gone: the browser puts the keyboard back where it was (a row of the closed flyout)
            window.setTimeout(() => btn.current?.focus(), 0)
          }}
        />
      ) : null}
    </div>
  )
}
