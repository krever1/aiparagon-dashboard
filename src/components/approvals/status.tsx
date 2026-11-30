'use client'

import type { Status, StatusKey } from '@/lib/touchpoint/seen'

// v155's marks on what waits for a person: the status pill (New, Needs review, Under review; on a brief also Approved
// and Changes requested), a chip in a tone (each kind in its own colour), and telling the team a thing was opened.

export type Tone = 'bad' | 'warn' | 'gold' | 'info' | 'good' | 'purple' | 'soft'

export const TONE: Record<Tone, string> = {
  bad: 'bg-bad-soft text-bad',
  warn: 'bg-warn-soft text-warn',
  gold: 'bg-accent-soft text-accent-text',
  info: 'bg-info-soft text-info',
  good: 'bg-good-soft text-good',
  purple: 'bg-purple-soft text-purple',
  soft: 'bg-sunk text-ink-2',
}

const STATUS: Record<StatusKey, string> = {
  new: TONE.info,
  need: TONE.warn,
  under: TONE.purple,
  ok: TONE.good,
  bad: TONE.bad,
}

/** A status, with who and when on hover (v155Pill). */
export function StatusPill({ status, small }: { status: Status; small?: boolean }) {
  return (
    <span
      title={status.title}
      data-testid="status"
      data-status={status.k}
      className={`inline-flex shrink-0 items-center whitespace-nowrap rounded-full font-semibold ${small ? 'px-2 py-px text-[11px]' : 'px-2.5 py-0.5 text-[12px]'} ${STATUS[status.k]}`}
    >
      {status.t}
    </span>
  )
}

/** A small chip in a tone (v154Chip). */
export function Chip({ tone, children }: { tone: Tone; children: React.ReactNode }) {
  return (
    <span data-tone={tone} className={`inline-flex shrink-0 items-center whitespace-nowrap rounded-[6px] px-2 py-0.5 text-[12px] ${tone === 'soft' ? 'font-medium' : 'font-semibold'} ${TONE[tone]}`}>
      {children}
    </span>
  )
}

/**
 * Tells the team this thing was opened (v155Seen: ai_settings review_seen). Sent so that it outlives the click's own
 * navigation, which often leaves for another page or the current dashboard; nothing waits on it.
 */
export function postSeen(key: string): void {
  try {
    void fetch('/api/seen', { method: 'POST', keepalive: true, headers: { 'content-type': 'application/json' }, body: JSON.stringify({ key }) }).catch(() => {})
  } catch {
    // the status only says Needs review a while longer
  }
}
