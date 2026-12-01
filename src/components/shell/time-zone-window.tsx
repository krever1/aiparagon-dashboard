'use client'

import { useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Globe } from 'lucide-react'
import { saveTimeZone } from '@/app/(app)/account/actions'
import { Dialog } from '@/components/ui/dialog'
import { useSavedZoneRaw, useSetZone } from '@/components/ui/time-zone'
import { toast } from '@/components/ui/toast'
import { US_ZONES, allZones, deviceZone, savedText, searchZones, validZone, zoneHay, zoneLabel, zoneOption, zoneShort } from '@/lib/tz'

// Your account's Time zone (v160), from the user card at the foot of the sidebar: Automatic (this computer's zone), the
// US zones, then every zone the browser knows, with a search. Saving applies at once and says where times now show.

const AUTO = '__auto'

/** The clock button beside Sign out, and its window. */
export function TimeZoneButton({ className }: { className?: string }) {
  const [open, setOpen] = useState(false)
  const raw = useSavedZoneRaw()
  const zone = validZone(raw)
  const title = 'Time zone: ' + (zone ? zoneLabel(zone) : 'Automatic')
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} title={title} aria-label="Time zone" data-testid="tz-button" className={className}>
        <Globe size={17} strokeWidth={1.75} aria-hidden="true" />
      </button>
      {open ? <TimeZoneWindow raw={raw} onClose={() => setOpen(false)} /> : null}
    </>
  )
}

/** The window on its own, for the rail's avatar (v163), which opens it from its flyout. */
export function TimeZoneWindowSaved({ onClose }: { onClose: () => void }) {
  return <TimeZoneWindow raw={useSavedZoneRaw()} onClose={onClose} />
}

function TimeZoneWindow({ raw, onClose }: { raw: string | null; onClose: () => void }) {
  const router = useRouter()
  const setZone = useSetZone()
  const saved = validZone(raw)
  const device = useMemo(() => deviceZone(), [])
  const all = useMemo(() => allZones(), [])
  // each zone's words and its search text, worked out once (Intl is slow to ask 400 times a keystroke)
  const index = useMemo(() => {
    const m = new Map<string, { label: string; hay: string }>()
    for (const z of [...US_ZONES.map((x) => x[0]), ...all]) {
      const us = US_ZONES.some((x) => x[0] === z)
      const short = zoneShort(z)
      m.set(z, { label: us ? zoneLabel(z) : zoneOption(z) + (short ? ' (' + short + ')' : ''), hay: zoneHay(z) })
    }
    return m
  }, [all])
  const hay = (z: string) => index.get(z)?.hay ?? z.toLowerCase()
  const label = (z: string) => index.get(z)?.label ?? zoneOption(z)
  const [pick, setPick] = useState(saved ?? AUTO)
  const [q, setQ] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)

  const usShown = searchZones(
    US_ZONES.map((z) => z[0]),
    q,
    undefined,
    hay,
  )
  const allShown = searchZones(all, q, undefined, hay)
  // the zone picked stays on the list while a search hides the rest
  const keepPick = pick !== AUTO && !usShown.includes(pick) && !allShown.includes(pick)

  const save = async () => {
    setBusy(true)
    setErr('')
    const zone = pick === AUTO ? null : pick
    const r = await saveTimeZone(zone).catch(() => ({ ok: false as const, error: 'Could not reach the dashboard. Try again in a minute.' }))
    setBusy(false)
    if (!r.ok) return setErr(r.error)
    setZone(r.zone)
    toast(savedText(r.zone, device))
    router.refresh()
    onClose()
  }

  return (
    <Dialog
      open
      onClose={onClose}
      kicker="Your account"
      title="Time zone"
      width={520}
      footer={
        <>
          <button type="button" onClick={onClose} className="rounded-sm px-3.5 py-2 text-[14px] font-semibold text-ink-2 hover:bg-sunk hover:text-ink">
            Cancel
          </button>
          <button
            type="button"
            onClick={save}
            disabled={busy}
            className="rounded-sm bg-action px-3.5 py-2 text-[14px] font-semibold text-action-ink hover:bg-action-hover disabled:opacity-60"
          >
            {busy ? 'Saving…' : 'Save'}
          </button>
        </>
      }
    >
      <p className="mb-3 text-[14.5px] text-ink-2">Every date and time on the dashboard shows in this zone. It is yours only: each teammate picks their own.</p>
      <p className="mb-3 text-[13.5px] text-ink" data-testid="tz-now">
        Now: {saved ? zoneLabel(saved) : 'Automatic, this computer’s ' + zoneLabel(device)}
      </p>
      {raw && !saved ? (
        <p role="status" className="mb-3 rounded-sm bg-warn-soft px-3 py-2 text-[13.5px] text-warn" data-testid="tz-unknown">
          Your saved zone, {raw}, is not one this browser knows, so times follow this computer. Pick another, or Automatic.
        </p>
      ) : null}
      <label className="mb-2 block text-[13px] font-semibold text-ink">
        Search time zones
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Pacific, Berlin, GMT+1…"
          className="mt-1 block w-full rounded-sm border border-line bg-panel px-3 py-2 text-[14.5px] font-normal text-ink"
        />
      </label>
      <label htmlFor="tz-pick" className="block text-[13px] font-semibold text-ink">
        Time zone
      </label>
      {/* its own label: a label wrapped around a select also holds every option's words */}
      <select
        id="tz-pick"
        size={9}
        value={pick}
        onChange={(e) => setPick(e.target.value)}
        className="mt-1 block w-full rounded-sm border border-line bg-panel px-1 py-1 text-[14px] font-normal text-ink"
      >
        <option value={AUTO}>Automatic (this computer: {zoneLabel(device)})</option>
        {keepPick ? <option value={pick}>{label(pick)}</option> : null}
        {usShown.length ? (
          <optgroup label="United States">
            {usShown.map((z) => (
              <option key={z} value={z}>
                {label(z)}
              </option>
            ))}
          </optgroup>
        ) : null}
        {allShown.length ? (
          <optgroup label="All time zones">
            {allShown.map((z) => (
              <option key={z} value={z}>
                {label(z)}
              </option>
            ))}
          </optgroup>
        ) : null}
      </select>
      {q && !usShown.length && !allShown.length ? <p className="mt-2 text-[13px] text-ink-3">No time zone matches “{q}”.</p> : null}
      <p role="alert" aria-live="polite" className="mt-2 min-h-5 text-[13.5px] font-semibold text-bad" data-testid="tz-msg">
        {err}
      </p>
    </Dialog>
  )
}
