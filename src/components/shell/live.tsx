'use client'

import { usePathname } from 'next/navigation'
import { useEffect, useRef } from 'react'
import { useHydrated } from '@/components/ui/hydrated'
import { useSavedZone, useTz } from '@/components/ui/time-zone'
import { liveTime, liveTitle } from '@/lib/live'
import { deviceZone } from '@/lib/tz'
import { noteArrival, useLive } from './live-store'

/**
 * The top bar's "Live · updated 4:07 PM PST" (v155 and v160 in the current dashboard; v163 here): when the page on
 * screen last read its data, as the page said it (`<ReadTime />`), else when it arrived, else, on the first page, the
 * time the server drew it. "updated" from 1440px wide; hidden on a phone.
 */
export function LiveLine({ server }: { server: number }) {
  const path = usePathname()
  const live = useLive()
  const prev = useRef(path)
  useEffect(() => {
    if (prev.current === path) return
    prev.current = path
    noteArrival(path, Date.now())
  }, [path])
  const at = live.reads[path] ?? live.arrived[path] ?? server
  return <LiveText at={at} />
}

function LiveText({ at }: { at: number }) {
  const tz = useTz()
  const saved = useSavedZone()
  const hydrated = useHydrated()
  const zone = saved ?? tz ?? deviceZone()
  const time = liveTime(at, tz)
  return (
    <p
      data-testid="live"
      title={liveTitle(at, zone, !saved && hydrated, tz)}
      className="hidden shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-[#cfe3d7] bg-good-soft px-2.5 py-1 text-[11.5px] font-bold tracking-[0.04em] text-good sm:inline-flex"
    >
      <i aria-hidden="true" className="h-[7px] w-[7px] rounded-full bg-good" />
      <span>
        Live · <span className="hidden min-[1440px]:inline">updated </span>
        <time dateTime={new Date(at).toISOString()} data-testid="live-time">
          {time}
        </time>
      </span>
    </p>
  )
}
