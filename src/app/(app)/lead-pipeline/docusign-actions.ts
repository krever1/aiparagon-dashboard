'use server'

import { after } from 'next/server'
import { getCurrentUser } from '@/lib/auth'
import { SUPABASE_URL } from '@/lib/config'
import { buildLeads } from '@/lib/catalyst/leads'
import { findLead, readCatalyst } from '@/lib/catalyst/load'
import {
  DS_HTML_MAX, DS_MAX, type DsRow, SENDER_URL, dsRowsOf, dsToFile, signedName, signerProblem, signersOf, withEnding,
} from '@/lib/catalyst/docusign'
import { N8nError, callN8n } from '@/lib/n8n'
import { createClient } from '@/lib/supabase/server'
import { savedTimeZone } from '@/lib/tz-load'

// DocuSign for the team (the current dashboard's v177 and v178). Integrations · DocuSign Connect (`docusign-oauth`:
// start, status, disconnect) keeps one DocuSign login for the whole team in n8n; Dashboard · DocuSign (`docusign`: send,
// list, sync, void, sign, signed, filed) does the rest, with the envelopes in the n8n data table esign_envelopes. Both workflows
// are the current dashboard's, so a login made in either app works in both. The browser never holds a DocuSign token.
// Files go to n8n from here (read from the lead files' storage as the teammate), never from the browser, so a 10 MB
// file never passes through the page; a proposal goes as the web page the browser draws.

const SIGNED_OUT = 'You are signed out. Sign in again.'
const BUCKET = 'lead-files'
const CONNECT = { what: 'DocuSign', workflow: 'Integrations · DocuSign Connect' }
const DS = { what: 'DocuSign', workflow: 'Dashboard · DocuSign' }
const DONE = /^https:\/\/aiparagon(-[a-z0-9-]+-kaesers-projects)?\.vercel\.app\/oauth-done\.html\?mode=(popup|tab)(&back=[^#\s]*)?$/
const str = (v: unknown) => (v === null || v === undefined ? '' : String(v))
const msgOf = (e: unknown) => (e instanceof Error ? e.message : str(e)) || 'no answer'
const ENV_ID = /^[\w-]{1,80}$/

export type DsOwn = { ok: true; connected: boolean; name: string; since: number; url?: string } | { ok: false; code: string; error: string }

/** The team's login as n8n sees it: on, off (not connected), nosetup (no app keys), missing (the workflow is off), err. */
export type DsState = { st: 'on' | 'off' | 'nosetup' | 'missing' | 'err'; name: string; user: string; by: string; since: number; env: string; msg: string }

/** Connect with DocuSign, for the shared sign-in window (OwnConnect): start, status, disconnect. */
export async function dsOauth(action: 'start' | 'status' | 'disconnect', returnTo = ''): Promise<DsOwn> {
  if (!(await getCurrentUser())) return { ok: false, code: 'unauthorized', error: SIGNED_OUT }
  if (!['start', 'status', 'disconnect'].includes(action)) return { ok: false, code: 'bad_request', error: 'Unknown action.' }
  const back = str(returnTo)
  if (action === 'start' && (!DONE.test(back) || back.length > 1500)) return { ok: false, code: 'bad_request', error: 'That return address is not allowed.' }
  let j: Record<string, unknown>
  try {
    j = await callN8n<Record<string, unknown>>('docusign-oauth', { action, ...(action === 'start' ? { return_to: back } : {}) }, { ...CONNECT, timeoutMs: 15_000 })
  } catch (e) {
    const off = e instanceof N8nError && e.code === 'off'
    return { ok: false, code: off ? 'off' : 'error', error: off ? 'The DocuSign Connect workflow is not switched on in n8n yet.' : msgOf(e) }
  }
  if (!j || j.ok === false) return { ok: false, code: str(j?.code) || 'error', error: str(j?.message) || 'DocuSign could not be reached.' }
  if (action === 'start') {
    const url = str(j.url)
    if (!/^https:\/\/account(-d)?\.docusign\.com\/oauth\/auth\?/.test(url)) return { ok: false, code: 'error', error: 'Couldn’t start the DocuSign sign-in.' }
    return { ok: true, connected: false, name: '', since: 0, url }
  }
  return { ok: true, connected: !!j.connected, name: str(j.name).slice(0, 140), since: Number(j.since) || 0 }
}

/** The team's login, with what the Send window says about it (v177Load). */
export async function dsStatus(): Promise<DsState> {
  const none = { name: '', user: '', by: '', since: 0, env: '', msg: '' }
  if (!(await getCurrentUser())) return { st: 'err', ...none, msg: SIGNED_OUT }
  let j: Record<string, unknown>
  try {
    j = await callN8n<Record<string, unknown>>('docusign-oauth', { action: 'status' }, { ...CONNECT, timeoutMs: 15_000 })
  } catch (e) {
    return { st: e instanceof N8nError && e.code === 'off' ? 'missing' : 'err', ...none, msg: msgOf(e) }
  }
  if (!j || j.ok === false) return { st: str(j?.code) === 'not_set_up' ? 'nosetup' : 'err', ...none, msg: str(j?.message) }
  return {
    st: j.connected ? 'on' : j.set_up === false ? 'nosetup' : 'off',
    name: str(j.name).slice(0, 140),
    user: str(j.user_name).slice(0, 120),
    by: str(j.by).slice(0, 200),
    since: Number(j.since) || 0,
    env: str(j.env).slice(0, 20),
    msg: '',
  }
}

/** Every envelope (the newest 100), asking DocuSign about open ones it has not checked in the last minute. */
export async function dsList(): Promise<{ ok: true; rows: DsRow[] } | { ok: false; error: string }> {
  if (!(await getCurrentUser())) return { ok: false, error: SIGNED_OUT }
  try {
    const j = await callN8n<Record<string, unknown>>('docusign', { action: 'list' }, { ...DS, timeoutMs: 30_000 })
    if (!j || j.ok === false) return { ok: false, error: str(j?.message) || 'DocuSign could not be reached.' }
    return { ok: true, rows: dsRowsOf(j.rows) }
  } catch (e) {
    return { ok: false, error: msgOf(e) }
  }
}

/**
 * One envelope as n8n has it (the watch while DocuSign's window is open). DocuSign's notices keep n8n's row, and n8n
 * reads DocuSign itself only from 20 minutes after it was sent, once every 20 minutes (DocuSign's rule for going live,
 * v181). sent: DocuSign's window came back with Send, so n8n marks it out for signature with no read.
 */
export async function dsSync(envelopeId: string, sent = false): Promise<{ ok: true; status: string } | { ok: false; error: string }> {
  if (!(await getCurrentUser())) return { ok: false, error: SIGNED_OUT }
  if (!ENV_ID.test(str(envelopeId))) return { ok: false, error: 'That is not an envelope.' }
  try {
    const j = await callN8n<Record<string, unknown>>('docusign', { action: 'sync', envelope_id: envelopeId, ...(sent === true ? { sent: true } : {}) }, { ...DS, timeoutMs: 20_000 })
    if (!j || j.ok === false) return { ok: false, error: str(j?.message) || 'DocuSign could not be reached.' }
    return { ok: true, status: dsRowsOf(j.rows)[0]?.status ?? '' }
  } catch (e) {
    return { ok: false, error: msgOf(e) }
  }
}

/** Cancel a request (or set a draft aside): signers can no longer sign it. */
export async function dsVoid(envelopeId: string): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!(await getCurrentUser())) return { ok: false, error: SIGNED_OUT }
  if (!ENV_ID.test(str(envelopeId))) return { ok: false, error: 'That is not an envelope.' }
  try {
    const j = await callN8n<Record<string, unknown>>('docusign', { action: 'void', envelope_id: envelopeId }, { ...DS, timeoutMs: 30_000 })
    if (!j || j.ok === false) return { ok: false, error: str(j?.message) || 'DocuSign didn’t cancel it. Try again.' }
    return { ok: true }
  } catch (e) {
    return { ok: false, error: msgOf(e) }
  }
}

/** here (v178): they sign on this computer, one after another, and DocuSign emails them nothing. */
export type DsSendInput = { leadId: string; signers: { name: string; email: string }[]; order: boolean; subject: string; message: string; here?: boolean }
/** here: n8n took it as signing here (an older Dashboard · DocuSign sends by email whatever it is asked). */
export type DsSent = { ok: true; envelopeId: string; senderUrl: string; warn: string; here: boolean } | { ok: false; error: string }

/** DocuSign's signing page for the next one signing here (v178Sign): its address, who, and how many sign after them. */
/** What DocuSign's own window just showed (v181): Send was pressed, or the signer whose page was open signed. */
export type DsAfter = 'send' | 'complete'
export type DsSignPage = { ok: true; url: string; signer: string; left: number } | { ok: false; code: string; error: string }

/**
 * The signing page (DocuSign's recipient view) for the next one still to sign here. n8n answers not_sent while DocuSign
 * hasn't sent it yet, signed when nobody is left and by_email for an envelope sent by email. The page comes back to the
 * current dashboard's oauth-done.html (signed=1, keep=1 while someone signs after them), which tells this page how it went.
 * after (v181): what DocuSign's window just showed, so n8n knows who signs next without reading DocuSign; with it, n8n
 * answers wait while DocuSign is still catching up.
 */
export async function dsSign(envelopeId: string, after?: DsAfter): Promise<DsSignPage> {
  if (!(await getCurrentUser())) return { ok: false, code: 'unauthorized', error: SIGNED_OUT }
  if (!ENV_ID.test(str(envelopeId))) return { ok: false, code: 'bad_request', error: 'That is not an envelope.' }
  const told = after === 'send' || after === 'complete' ? { after } : {}
  let j: Record<string, unknown>
  try {
    j = await callN8n<Record<string, unknown>>('docusign', { action: 'sign', envelope_id: envelopeId, ...told }, { ...DS, timeoutMs: 30_000 })
  } catch (e) {
    return { ok: false, code: 'error', error: msgOf(e) }
  }
  if (!j || j.ok === false) return { ok: false, code: str(j?.code) || 'error', error: str(j?.message) || 'DocuSign didn’t open the signing page. Use Sign now to try again.' }
  const url = str(j.url)
  if (!SENDER_URL.test(url)) return { ok: false, code: 'error', error: 'DocuSign didn’t open the signing page. Use Sign now to try again.' }
  return { ok: true, url, signer: str(j.signer).slice(0, 100), left: Math.max(0, Math.min(10, Number(j.left) || 0)) }
}

async function leadOf(leadId: string) {
  const read = await readCatalyst()
  return findLead(buildLeads(read.rows, read.outs).leads, str(leadId))
}

/** Hands the document to Dashboard · DocuSign, which makes it a draft and gives DocuSign's own window to send it from. */
async function send(name: string, b64: string, input: DsSendInput, lead: { email: string; prospect_name?: string | null }, source: 'file' | 'proposal', fileId: string): Promise<DsSent> {
  const signers = signersOf(Array.isArray(input.signers) ? input.signers : [])
  const bad = signerProblem(signers)
  if (bad) return { ok: false, error: bad }
  let j: Record<string, unknown>
  try {
    j = await callN8n<Record<string, unknown>>(
      'docusign',
      {
        action: 'send',
        name,
        b64,
        signers,
        // v178: signing here goes one after another, with no email message (n8n uses the live return page)
        order: !!input.here || !!input.order,
        subject: str(input.subject).trim().slice(0, 100),
        message: input.here ? '' : str(input.message).trim().slice(0, 2000),
        ...(input.here ? { here: true } : {}),
        lead_email: lead.email.toLowerCase(),
        lead_name: str(lead.prospect_name).trim().slice(0, 200),
        source,
        file_id: fileId,
      },
      { ...DS, timeoutMs: 60_000 },
    )
  } catch (e) {
    return { ok: false, error: msgOf(e) }
  }
  if (!j || j.ok === false) return { ok: false, error: str(j?.message) || 'DocuSign didn’t take the document. Try again.' }
  const url = str(j.sender_url)
  return { ok: true, envelopeId: str(j.envelope_id).slice(0, 80), senderUrl: SENDER_URL.test(url) ? url : '', warn: str(j.warn).slice(0, 300), here: !!input.here && j.here === true }
}

/** Send for signature on one of a lead's uploaded files: read from the lead files' storage here, then to DocuSign. */
export async function dsSendFile(input: DsSendInput & { fileId: string }): Promise<DsSent> {
  if (!(await getCurrentUser())) return { ok: false, error: SIGNED_OUT }
  const lead = await leadOf(input?.leadId)
  if (!lead) return { ok: false, error: 'Could not find this lead any more. Refresh the page.' }
  const id = str(input.fileId)
  if (!/^[\w-]{1,80}$/.test(id)) return { ok: false, error: 'That is not a file.' }
  const { data: row, error } = await (await createClient()).from('lead_files').select('id,lead_email,file_name,file_url,file_path').eq('id', id).maybeSingle()
  if (error) return { ok: false, error: error.message }
  if (!row || str(row.lead_email).toLowerCase() !== lead.email.toLowerCase()) return { ok: false, error: 'Could not find this file any more. Refresh the page.' }
  const url = str(row.file_url)
  if (!url.startsWith(SUPABASE_URL.replace(/\/+$/, '') + '/storage/v1/object/public/' + BUCKET + '/')) {
    return { ok: false, error: 'This file is not kept in the lead files’ storage, so it can’t be sent from here.' }
  }
  let buf: Buffer
  try {
    const res = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(60_000) })
    if (!res.ok) return { ok: false, error: `The file couldn’t be read (${res.status}).` }
    buf = Buffer.from(await res.arrayBuffer())
  } catch (e) {
    return { ok: false, error: 'The file couldn’t be read: ' + msgOf(e) }
  }
  if (!buf.length) return { ok: false, error: 'That file is empty, so there is nothing to sign.' }
  if (buf.length > DS_MAX) return { ok: false, error: 'That file is larger than 10 MB. DocuSign gets files up to 10 MB from the dashboard.' }
  const name = withEnding(str(row.file_name).trim().slice(0, 200) || 'Document', str(row.file_path))
  return send(name, buf.toString('base64'), input, lead, 'file', id)
}

/** Send for signature on the client proposal: the web page the browser drew (the document with its styles). */
export async function dsSendProposal(input: DsSendInput & { html: string; name: string }): Promise<DsSent> {
  if (!(await getCurrentUser())) return { ok: false, error: SIGNED_OUT }
  const lead = await leadOf(input?.leadId)
  if (!lead) return { ok: false, error: 'Could not find this lead any more. Refresh the page.' }
  const html = str(input.html)
  if (!/^<!doctype html>/i.test(html)) return { ok: false, error: 'The proposal couldn’t be read. Refresh the page.' }
  if (html.length > DS_HTML_MAX) return { ok: false, error: 'That document is too large to send from here.' }
  let name = str(input.name).replace(/[\\/:*?"<>|]+/g, ' ').trim().slice(0, 140) || 'Proposal'
  if (!/\.html?$/i.test(name)) name += '.html'
  return send(name, Buffer.from(html, 'utf8').toString('base64'), input, lead, 'proposal', '')
}

/**
 * The signed copies, filed with their leads (v177FileSigned): for each envelope everyone has signed and nobody filed,
 * n8n hands over the combined PDF once (claimed for 5 minutes, so one browser of either app files it); it goes into the
 * lead's files (Storage, a lead_files row, source docusign), to HubSpot like any upload, and n8n is told it is filed.
 */
export async function dsFile(): Promise<{ ok: true; filed: { doc: string; lead: string; source: string }[] } | { ok: false; error: string }> {
  const user = await getCurrentUser()
  if (!user) return { ok: false, error: SIGNED_OUT }
  const list = await dsList()
  if (!list.ok) return list
  const todo = list.rows.filter(dsToFile)
  if (!todo.length) return { ok: true, filed: [] }
  const read = await readCatalyst()
  const leads = buildLeads(read.rows, read.outs).leads
  const supabase = await createClient()
  const zone = (await savedTimeZone().catch(() => null)) || 'America/Los_Angeles'
  const filed: { doc: string; lead: string; source: string }[] = []
  for (const r of todo) {
    try {
      const j = await callN8n<Record<string, unknown>>('docusign', { action: 'signed', envelope_id: r.envelope_id }, { ...DS, timeoutMs: 60_000 })
      if (!j || j.ok === false || !j.claimed || typeof j.b64 !== 'string') continue
      const buf = Buffer.from(j.b64, 'base64')
      if (!buf.length) continue
      // the lead's email as stored (its uploads are kept under it), else the envelope's
      const email = leads.find((l) => l.email.toLowerCase() === r.lead_email)?.email ?? r.lead_email
      const fname = signedName(r.doc_name)
      const path = email + '/' + Date.now() + '-' + fname.replace(/[^\w.\-]+/g, '_')
      const up = await supabase.storage.from(BUCKET).createSignedUploadUrl(path)
      if (up.error || !up.data) throw new Error('Storage turned the signed copy away: ' + (up.error?.message || 'no upload address'))
      const put = await supabase.storage.from(BUCKET).uploadToSignedUrl(path, up.data.token, buf, { contentType: 'application/pdf' })
      if (put.error) throw new Error('Storage turned the signed copy away: ' + put.error.message)
      const url = supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl
      const day = r.completed_ms ? new Date(r.completed_ms).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: zone }) : ''
      const note = 'Signed with DocuSign' + (day ? ' on ' + day : '')
      const made = await supabase
        .from('lead_files')
        .insert({ lead_email: email, file_name: fname, file_url: url, file_path: path, stage: 'manual', note, source: 'docusign', uploaded_by: user.name })
        .select('id')
        .single()
      if (made.error || !made.data) throw new Error('The signed copy was stored, but its row was not saved.')
      const body = { fileUrl: url, fileName: fname, leadEmail: email, note, uploadedBy: user.name }
      after(async () => {
        try {
          await callN8n('hubspot-file-sync', body, { what: 'HubSpot file sync', workflow: 'Lead File → HubSpot Sync', timeoutMs: 120_000 })
        } catch {
          // the signed copy stays with the lead; HubSpot gets the next one
        }
      })
      await callN8n('docusign', { action: 'filed', envelope_id: r.envelope_id }, { ...DS, timeoutMs: 30_000 })
      filed.push({ doc: fname.replace(/ - signed\.pdf$/, ''), lead: r.lead_name || email, source: r.source })
    } catch {
      // n8n's claim lapses in 5 minutes, so the next read files it
    }
  }
  return { ok: true, filed }
}
