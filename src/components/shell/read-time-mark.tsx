'use client'

import { usePathname } from 'next/navigation'
import { useEffect } from 'react'
import { publishRead } from './live-store'

/** What `<ReadTime />` draws: nothing, but it tells the top bar when this page read its data (again on every read). */
export function ReadTimeMark({ at }: { at: number }) {
  const path = usePathname()
  useEffect(() => {
    publishRead(path, at)
  }, [path, at])
  return null
}
