'use client'

import { useState } from 'react'
import Link from 'next/link'
import { saveItem } from '@/app/(app)/ad-strategist/saved-actions'
import { toast } from '@/components/ui/toast'
import type { SavedKind } from '@/lib/pipeline/saved'
import { btn } from './bits'

// Where an ad or a post came from, and Save (v158): a row of steps at the top of its panel, each with its date and a
// click to it, and the star that keeps it for the team.

export type TrailStep = {
  label: string
  main: string
  sub?: string
  /** a page to open */
  href?: string
  /** something on this page to show */
  onClick?: () => void
}

const box = 'flex min-w-0 flex-col gap-0.5 rounded-md border border-line px-3 py-2.5 text-left'
const inner = (s: TrailStep) => (
  <>
    <span className="text-[11px] font-bold uppercase tracking-[0.06em] text-ink-3">{s.label}</span>
    <b className="text-[13.5px] font-semibold text-ink [overflow-wrap:anywhere]">{s.main}</b>
    {s.sub ? <small className="text-[12px] text-ink-3">{s.sub}</small> : null}
  </>
)

/** The steps, side by side (one under the other on a phone). */
export function Trail({ label, steps }: { label: string; steps: TrailStep[] }) {
  return (
    <ol aria-label={label} className="mb-4 grid grid-cols-[repeat(auto-fit,minmax(150px,1fr))] gap-2" data-testid="trail">
      {steps.map((s) => (
        <li key={s.label} className="grid min-w-0" data-testid="trail-step">
          {s.href ? (
            <Link href={s.href} onClick={s.onClick} className={box + ' bg-panel hover:border-accent hover:bg-accent-soft'}>
              {inner(s)}
            </Link>
          ) : s.onClick ? (
            <button type="button" onClick={s.onClick} className={box + ' bg-panel hover:border-accent hover:bg-accent-soft'}>
              {inner(s)}
            </button>
          ) : (
            <div className={box + ' bg-sunk'}>{inner(s)}</div>
          )}
        </li>
      ))}
    </ol>
  )
}

/** Save (☆) or Saved (★): for the whole team (ai_settings saved_items); the server's newer answer wins when it comes. */
export function SaveButton({ kind, id, saved }: { kind: SavedKind; id: string; saved: boolean }) {
  const [on, setOn] = useState(saved)
  const [seen, setSeen] = useState(saved)
  if (seen !== saved) {
    setSeen(saved)
    setOn(saved)
  }
  const [busy, setBusy] = useState(false)
  return (
    <button
      type="button"
      aria-pressed={on}
      disabled={busy}
      title={on ? 'Saved for the team. Click to take it out.' : 'Keep it for later, for the whole team'}
      onClick={async () => {
        setBusy(true)
        const r = await saveItem({ kind, id, on: !on }).catch(() => ({ ok: false as const, error: 'Could not save: the dashboard could not be reached.' }))
        setBusy(false)
        if (!r.ok) return toast(r.error, 'warn')
        setOn(r.on)
        toast(r.toast)
      }}
      className={
        on
          ? 'inline-flex items-center gap-1.5 rounded-sm border border-accent bg-accent-soft px-2.5 py-1.5 text-[13px] font-semibold text-accent-text disabled:opacity-60'
          : btn
      }
      data-testid="save-item"
    >
      <span aria-hidden="true" className="text-accent-text">
        {on ? '★' : '☆'}
      </span>
      {on ? 'Saved' : 'Save'}
    </button>
  )
}
