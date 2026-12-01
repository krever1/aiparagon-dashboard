import 'server-only'
import { createClient } from '@/lib/supabase/server'
import { loadPipeline } from './load'
import { type CfLead, type CfRow, cfRows } from './client-files'
import type { LeadView } from './view'

// Client files' data (v166CfLoad), read as the signed-in teammate on every visit: the 500 newest files on a client
// record (lead_files with a lead_email), and the board's leads for their names, companies and pages.

export type ClientFilesData = {
  rows: CfRow[]
  /** the board's leads, for Add a client document */
  leads: LeadView[]
  error: string | null
  now: number
}

export async function loadClientFiles(): Promise<ClientFilesData> {
  const supabase = await createClient()
  const [files, pipeline] = await Promise.all([
    supabase
      .from('lead_files')
      .select('id,lead_email,file_name,file_url,file_path,category,source,note,uploaded_by,created_at,hs_file_id')
      .not('lead_email', 'is', null)
      .order('created_at', { ascending: false })
      .limit(500),
    loadPipeline().catch(() => null),
  ])
  const leads = pipeline?.leads ?? []
  const cl: CfLead[] = leads.map((l) => ({ id: l.id, emails: l.emails.length ? l.emails : [l.email], name: l.name, company: l.company }))
  return {
    rows: cfRows((files.data ?? []) as Record<string, unknown>[], cl),
    leads,
    // the leads only name the files' clients: without them a file shows its client's email
    error: files.error ? files.error.message || 'the files could not be read' : null,
    now: Date.now(),
  }
}
