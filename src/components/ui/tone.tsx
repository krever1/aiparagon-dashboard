// One tone map for every chip, pill and tag (v162: more colour, less grey). The colours are the theme's tokens in
// globals.css (Erica's mockup palette, each text colour at least 4.5:1 on its own light background); no page picks its
// own hex. What a colour means is the same everywhere:
// - status: done, approved, ready, live, sent are green; waiting, needs review, draft, running, queued are amber; failed,
//   overdue, sent back, rejected, needs attention, stopped are red; new, under review and plain information are blue;
// - products: Touchpoint gold, Catalyst blue, Canvas purple, Pipeline green, Atlas amber;
// - kinds keep v155's (brief blue, ad gold, draft green, reply purple, lead amber), call types and meeting stages keep
//   theirs; a plain label with no meaning (a count, "1 document") stays neutral (`soft`).

export type Tone = 'bad' | 'warn' | 'gold' | 'info' | 'good' | 'purple' | 'soft'

/** A chip's background and text. */
export const TONE: Record<Tone, string> = {
  bad: 'bg-bad-soft text-bad',
  warn: 'bg-warn-soft text-warn',
  gold: 'bg-accent-soft text-accent-text',
  info: 'bg-info-soft text-info',
  good: 'bg-good-soft text-good',
  purple: 'bg-purple-soft text-purple',
  soft: 'bg-sunk text-ink-2',
}

/** A dot's colour, the same tones. */
export const TONE_DOT: Record<Tone, string> = {
  bad: 'bg-bad',
  warn: 'bg-warn',
  gold: 'bg-accent',
  info: 'bg-info',
  good: 'bg-good',
  purple: 'bg-purple',
  soft: 'bg-ink-3',
}

export type ProductName = 'Touchpoint' | 'Catalyst' | 'Canvas' | 'Pipeline' | 'Atlas'

export const PRODUCT_TONE: Record<ProductName, Tone> = { Touchpoint: 'gold', Catalyst: 'info', Canvas: 'purple', Pipeline: 'good', Atlas: 'warn' }

/** A product's tone by its name (any case), else neutral. */
export function productTone(name: string | null | undefined): Tone {
  const k = String(name ?? '').trim().toLowerCase()
  const hit = (Object.keys(PRODUCT_TONE) as ProductName[]).find((p) => p.toLowerCase() === k)
  return hit ? PRODUCT_TONE[hit] : 'soft'
}

const GOOD = /^(done|approved|ready|live|sent|connected|complete|completed|finished|actions ready|all \d+ approved|in the brief|added|filed|reviewed|marked ready|published)\b/i
const WARN = /^(waiting|needs review|to review|to check|needs approval|draft|running|queued|reading|writing|pending|in progress|paused|not picked up|scheduled|on hold|due today|waiting for approval|\d+ of \d+ approved|not checked yet)\b/i
const BAD = /^(failed|did not finish|overdue|sent back|rejected|needs attention|stopped|error|not added|changes requested|turned down|disqualified|weak)\b/i
const INFO = /^(new|under review|info|uploaded|from notion)\b/i

/** A status word's tone, by what it says ("Done", "Needs review", "Did not finish", "New"); neutral when it says none. */
export function statusTone(word: string | null | undefined): Tone {
  const w = String(word ?? '').trim()
  if (!w) return 'soft'
  if (BAD.test(w)) return 'bad'
  if (GOOD.test(w)) return 'good'
  if (WARN.test(w)) return 'warn'
  if (INFO.test(w)) return 'info'
  return 'soft'
}

/** A small chip in a tone (v154Chip). */
export function Chip({ tone, children, title, className = '' }: { tone: Tone; children: React.ReactNode; title?: string; className?: string }) {
  return (
    <span
      data-tone={tone}
      title={title}
      className={`inline-flex shrink-0 items-center whitespace-nowrap rounded-[6px] px-2 py-0.5 text-[12px] ${tone === 'soft' ? 'font-medium' : 'font-semibold'} ${TONE[tone]} ${className}`}
    >
      {children}
    </span>
  )
}

/** A colour that is a stage's own (#rrggbb), else a slate. */
export function stageColor(c: string | null | undefined): string {
  return /^#[0-9a-f]{6}$/i.test(String(c ?? '')) ? String(c) : '#5B6B85'
}

/** A meeting stage's name as a chip in the stage's own colour (the board's, Client 360's), its dot first. */
export function StageChip({ name, color, title, testid = 'stage-chip', small }: { name: string; color: string | null | undefined; title?: string; testid?: string; small?: boolean }) {
  const c = stageColor(color)
  return (
    <span
      data-testid={testid}
      data-stage-color={c}
      title={title}
      className={`inline-flex max-w-full items-center gap-1.5 font-semibold [overflow-wrap:anywhere] ${small ? 'rounded-[6px] px-2 py-0.5 text-[12px]' : 'rounded-[7px] px-2.5 py-[3px] text-[12px]'}`}
      style={{ background: c + '1f', color: `color-mix(in srgb, ${c} 64%, #000)` }}
    >
      <i aria-hidden="true" className="h-[7px] w-[7px] shrink-0 rounded-full" style={{ background: c }} />
      {name}
    </span>
  )
}

/**
 * A call type's tone, close to the colours the current dashboard gives them (ap-cx-chip mt-*): interview and check-in
 * blue, discovery amber, proposal and demo purple, onboarding and dev green, sales gold, internal and other neutral,
 * the team's own types amber.
 */
const CALL_TYPE_TONE: Record<string, Tone> = {
  interview: 'info', checkin: 'info', discovery: 'warn', proposal: 'purple', demo: 'purple', onboarding: 'good', dev: 'good', sales: 'gold',
  internal: 'soft', other: 'soft',
}
export function callTypeTone(type: string | null | undefined): Tone {
  const t = String(type ?? '').trim()
  if (!t) return 'soft'
  return CALL_TYPE_TONE[t] ?? 'warn'
}
