// DocuSign for the team (the current dashboard's v177): the rules shared by the server actions and the page. The
// envelopes live in n8n (Dashboard · DocuSign, data table esign_envelopes); this file only reads and checks them.

export type DsSigner = { name: string; email: string; status: string }

export type DsRow = {
  envelope_id: string
  status: string
  doc_name: string
  lead_email: string
  lead_name: string
  /** file (a lead's uploaded file) or proposal (the client proposal) */
  source: string
  file_id: string
  signers: DsSigner[]
  sent_ms: number
  completed_ms: number
  filed_ms: number
}

/** Where an envelope stands, in the current dashboard's words (V177_ST). */
export const DS_STATUS: Record<string, string> = {
  draft: 'Draft',
  sent: 'Out for signature',
  delivered: 'Opened by a signer',
  completed: 'Signed',
  declined: 'Declined',
  voided: 'Canceled',
}

/** DocuSign takes files up to 10 MB from the dashboard (V177_MAX). */
export const DS_MAX = 10 * 1024 * 1024
/** At most 10 signers, as Dashboard · DocuSign takes. */
export const DS_SIGNERS = 10
/** A proposal goes as a web page through a Server Action, which takes about 1 MB. */
export const DS_HTML_MAX = 900_000

export const EMAIL_RX = /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i

const str = (v: unknown) => (v === null || v === undefined ? '' : String(v))
const num = (v: unknown) => (Number.isFinite(Number(v)) ? Number(v) : 0)

/** n8n's list as rows the page can trust: an id and a status each, nothing else assumed. */
export function dsRowsOf(raw: unknown): DsRow[] {
  if (!Array.isArray(raw)) return []
  return raw
    .filter((r) => r && typeof r === 'object' && str((r as Record<string, unknown>).envelope_id))
    .map((r) => {
      const o = r as Record<string, unknown>
      return {
        envelope_id: str(o.envelope_id).slice(0, 80),
        status: str(o.status).toLowerCase().slice(0, 20),
        doc_name: str(o.doc_name).slice(0, 300),
        lead_email: str(o.lead_email).trim().toLowerCase().slice(0, 200),
        lead_name: str(o.lead_name).slice(0, 200),
        source: str(o.source),
        file_id: str(o.file_id).slice(0, 80),
        signers: Array.isArray(o.signers)
          ? (o.signers as unknown[]).slice(0, DS_SIGNERS).map((s) => {
              const x = (s && typeof s === 'object' ? s : {}) as Record<string, unknown>
              return { name: str(x.name).slice(0, 100), email: str(x.email).slice(0, 200), status: str(x.status).toLowerCase() }
            })
          : [],
        sent_ms: num(o.sent_ms),
        completed_ms: num(o.completed_ms),
        filed_ms: num(o.filed_ms),
      }
    })
}

/** The envelopes sent for one of a lead's files (v177ForFile). */
export const dsForFile = (rows: DsRow[], id: string) => rows.filter((r) => r.source === 'file' && r.file_id === str(id))

/** The envelopes sent for a lead's client proposal, newest first as n8n lists them (v177ForProposal). */
export const dsForProposal = (rows: DsRow[], email: string) => rows.filter((r) => r.source === 'proposal' && r.lead_email === str(email).trim().toLowerCase())

/** A signed envelope whose copy is not filed with its lead yet. */
export const dsToFile = (r: DsRow) => r.status === 'completed' && !r.filed_ms && !!r.lead_email

/** Signers still deciding: a draft, out for signature, opened. */
export const dsOpen = (status: string) => ['draft', 'sent', 'delivered'].includes(status)

/** The signed copy's name: the document's name without its ending, then " - signed.pdf". */
export function signedName(docName: string): string {
  const base = str(docName).replace(/\.[a-z0-9]{1,5}$/i, '') || 'Document'
  return (base.replace(/[^\w.\- ]+/g, '').trim().slice(0, 80) || 'Document') + ' - signed.pdf'
}

/** What is wrong with the signers, in the current dashboard's words, or '' when they can go. */
export function signerProblem(signers: { name: string; email: string }[]): string {
  const sg = signers.filter((x) => x.name.trim() || x.email.trim())
  if (!sg.length) return 'Add who signs.'
  if (sg.length > DS_SIGNERS) return 'Up to ' + DS_SIGNERS + ' people can sign one document.'
  if (sg.some((x) => !x.name.trim() || !EMAIL_RX.test(x.email.trim()))) return 'Each signer needs a name and an email address.'
  return ''
}

/** The signers the page sends: the filled rows, trimmed. */
export const signersOf = (signers: { name: string; email: string }[]) =>
  signers.map((x) => ({ name: x.name.trim().slice(0, 100), email: x.email.trim().slice(0, 200) })).filter((x) => x.name || x.email)

/** A document's name with an ending DocuSign can read: the name's own, else the stored file's. */
export function withEnding(name: string, path: string): string {
  const n = str(name).trim()
  if (/\.[a-z0-9]{1,5}$/i.test(n)) return n
  const ext = (str(path).match(/\.([a-z0-9]{1,5})$/i) || [])[1]
  return ext ? n + '.' + ext.toLowerCase() : n
}

/** DocuSign's own window (the sender view): only DocuSign's addresses. */
export const SENDER_URL = /^https:\/\/[a-z0-9.-]+\.docusign\.(net|com)\//i
