// Client files (v166, Catalyst; /client-files): every file on a client record (lead_files with a lead_email), newest
// first, with its client, a type badge, Transcript and From HubSpot, who added it and when, Preview (the client's
// workspace, with the file in the preview panel) and Download; a search, a client and a kind, 40 at a time. Pure: the
// page and the tests both use it.

const str = (v: unknown) => (v === null || v === undefined ? '' : String(v))
const lower = (v: unknown) => str(v).trim().toLowerCase()

export type CfRow = {
  id: string
  /** the lead's email as the row keeps it */
  email: string
  name: string
  url: string
  /** the lead's name (else its email), its company, and its page when the board knows it */
  who: string
  co: string
  leadId: string
  /** the client, in lower case: what the client filter picks by */
  key: string
  transcript: boolean
  hs: boolean
  by: string
  at: string
  note: string
}

export type CfLead = { id: string; emails: string[]; name: string; company: string }

/** The rows, as the page lists them (v166CfRows): each file with its client. */
export function cfRows(files: Record<string, unknown>[], leads: CfLead[]): CfRow[] {
  const byEmail = new Map<string, CfLead>()
  for (const l of leads) for (const e of l.emails) if (!byEmail.has(lower(e))) byEmail.set(lower(e), l)
  return files
    .filter((f) => str(f.lead_email).trim())
    .map((f) => {
      const l = byEmail.get(lower(f.lead_email))
      return {
        id: str(f.id),
        email: str(f.lead_email),
        name: str(f.file_name) || 'File',
        url: str(f.file_url),
        who: l?.name || lower(f.lead_email),
        co: l?.company || '',
        leadId: l?.id || '',
        key: lower(f.lead_email),
        transcript: /transcript/i.test(str(f.category)),
        hs: !!str(f.hs_file_id) || str(f.source) === 'hubspot' || /^hubspot\//.test(str(f.file_path)),
        by: str(f.uploaded_by),
        at: str(f.created_at),
        note: str(f.note),
      }
    })
}

/** The type badge: TXT for a transcript, else the file's ending in capitals, else FILE (v166Ext). */
export function badgeOf(r: Pick<CfRow, 'name' | 'transcript'>): string {
  if (r.transcript) return 'TXT'
  return /\.([A-Za-z0-9]{1,5})$/.exec(r.name)?.[1].toUpperCase() ?? 'FILE'
}

/** "Pat Example · Example Ridge Advisors" (the client's chip and its option in the client filter). */
export const clientLabel = (r: Pick<CfRow, 'who' | 'co'>) => r.who + (r.co ? ' · ' + r.co : '')

/** The client filter's options: each client once, with its count, by name. */
export function cfClients(rows: CfRow[]): { key: string; label: string; n: number }[] {
  const m = new Map<string, { key: string; label: string; n: number }>()
  for (const r of rows) {
    const x = m.get(r.key)
    if (x) x.n++
    else m.set(r.key, { key: r.key, label: clientLabel(r), n: 1 })
  }
  return [...m.values()].sort((a, b) => a.label.localeCompare(b.label))
}

export type CfKind = '' | 'file' | 'tr'

/** What a search, a client and a kind keep: by the file's name, its client and company, and its note. */
export function cfShown(rows: CfRow[], f: { q: string; lead: string; kind: CfKind }): CfRow[] {
  const q = f.q.trim().toLowerCase()
  return rows.filter(
    (r) =>
      (!f.lead || r.key === f.lead) &&
      (!f.kind || (f.kind === 'tr' ? r.transcript : !r.transcript)) &&
      (!q || [r.name, r.who, r.co, r.note].join(' ').toLowerCase().includes(q)),
  )
}

/** "Added by erica · Nov 30" (the part before the @ of who added it). */
export function addedLine(r: Pick<CfRow, 'by' | 'at'>, day: (iso: string) => string): string {
  return [r.by ? 'Added by ' + r.by.split('@')[0] : '', r.at ? day(r.at) : ''].filter(Boolean).join(' · ')
}

/** Preview: the client's Files tab, with the file open in the workspace's preview panel (?file=f:<id>). */
export const previewHref = (r: Pick<CfRow, 'leadId' | 'id'>) =>
  '/lead-pipeline/' + encodeURIComponent(r.leadId) + '?tab=files&file=' + encodeURIComponent('f:' + r.id)
