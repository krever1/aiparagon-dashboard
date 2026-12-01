// Every stage move, logged for the team (the current dashboard's v154: a wrapper on v136SetStage and v154LogMove), so
// Today can say who moved whom: ai_settings `catalyst_moves` {items: [{email, name, company, from, to, at, by}]}, the
// newest first, 100 at most. Both apps write the same shape. Pure functions; `move-lead.ts` writes them.

export type Move = { email: string; name: string; company: string; from: string; to: string; at: string; by: string }

export const MOVES_KEY = 'catalyst_moves'
export const MOVES_MAX = 100

/** One move: the lead as it is kept (its email, name and company), where it was and where it went. */
export function moveOf(
  lead: { email: string; prospect_name?: string | null; company_name?: string | null },
  from: string,
  to: string,
  by: string,
  at = new Date().toISOString(),
): Move {
  return { email: lead.email, name: lead.prospect_name || '', company: lead.company_name || '', from: from || '', to, at, by }
}

/** The log with a move added first, as saved (the row read fresh: a teammate's move in between is kept). */
export function withMove(cur: Record<string, unknown>, m: Move): { items: unknown[] } {
  const items = Array.isArray(cur.items) ? cur.items : []
  return { items: [m, ...items].slice(0, MOVES_MAX) }
}
