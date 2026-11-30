'use server'

import { refresh } from 'next/cache'
import { getCurrentUser } from '@/lib/auth'
import { INPUT_DIR, INPUT_FILE_MAX, type InputX, SOURCE_DIR, safeName, templateKind } from '@/lib/catalyst/inputs'
import { readCatalyst } from '@/lib/catalyst/load'
import { stageRunInputs } from '@/lib/catalyst/setup'
import { isStageKey } from '@/lib/catalyst/stages'
import { createClient } from '@/lib/supabase/server'

// What goes into a run and what comes out (v159), the parts that touch Storage and the database: an example file for
// an input and a template document go from the browser straight into Storage (guide-files) at an address signed here as
// the teammate; a template document is then filed on Atlas › Templates (`catalyst_sources`), which is what the agents
// read. The New run form asks which inputs a stage asks for.

const BUCKET = 'guide-files'
const SIGNED_OUT = 'You are signed out. Sign in again.'
const KINDS = ['past_brief', 'discovery_template', 'past_assessment', 'proposal_template', 'past_onboarding', 'past_review']
const msgOf = (e: unknown) => (e instanceof Error ? e.message : String(e)) || 'something went wrong'

export type SignedUpload = { path: string; url: string; publicUrl: string }

async function sign(path: string): Promise<SignedUpload | string> {
  const supabase = await createClient()
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUploadUrl(path)
  if (error || !data) return 'Storage turned the upload away: ' + (error?.message || 'no upload address') + '.'
  return { path, url: data.signedUrl, publicUrl: supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl }
}

/** An upload address for an input's example file (v159Attach: guide-files under catalyst/inputs/). */
export async function startInputUpload(input: { name: string; size: number }): Promise<({ ok: true } & SignedUpload) | { ok: false; error: string }> {
  if (!(await getCurrentUser())) return { ok: false, error: SIGNED_OUT }
  const name = String(input?.name ?? '').trim()
  if (!name) return { ok: false, error: 'Choose a file first.' }
  if (!(Number(input?.size) > 0)) return { ok: false, error: 'That file is empty.' }
  if (Number(input.size) > INPUT_FILE_MAX) return { ok: false, error: 'Keep the example under 25 MB.' }
  const s = await sign(INPUT_DIR + Date.now() + '-' + safeName(name).slice(0, 160))
  return typeof s === 'string' ? { ok: false, error: s } : { ok: true, ...s }
}

/** Upload addresses for a template document and, when it has one, its logo (v132AddOne: guide-files under sources/). */
export async function startSourceUpload(input: {
  name: string
  size: number
  logo?: string
}): Promise<{ ok: true; file: SignedUpload; logo: SignedUpload | null } | { ok: false; error: string }> {
  if (!(await getCurrentUser())) return { ok: false, error: SIGNED_OUT }
  const name = String(input?.name ?? '').trim()
  if (!name) return { ok: false, error: 'Choose a file first.' }
  if (!(Number(input?.size) > 0)) return { ok: false, error: 'That file is empty.' }
  if (Number(input.size) > INPUT_FILE_MAX) return { ok: false, error: 'Keep each file under 25 MB.' }
  const stamp = Date.now()
  const file = await sign(SOURCE_DIR + stamp + '-' + safeName(name).slice(0, 160))
  if (typeof file === 'string') return { ok: false, error: file }
  const ext = String(input.logo ?? '')
  let logo: SignedUpload | null = null
  if (/^(png|jpg|gif|webp)$/.test(ext)) {
    const l = await sign(SOURCE_DIR + stamp + '-logo.' + ext)
    logo = typeof l === 'string' ? null : l
  }
  return { ok: true, file, logo }
}

export type SourceInput = {
  /** the stage or meeting type whose template it is (a built-in key) */
  stage: string
  path: string
  name: string
  size: number
  text: string
  sections: { title: string }[]
  brand: { colors?: Record<string, unknown>; fonts?: Record<string, unknown>; found?: unknown[] }
  /** the logo's path, when it was stored */
  logo: string
}

/**
 * Files a template document on Atlas › Templates, under its stage (a `catalyst_sources` row as v132AddOne saves it:
 * the kind, the file, its text, its sections and its brand), so the agents follow it from the next run.
 */
export async function finishSourceUpload(input: SourceInput): Promise<{ ok: true; file: string; sections: number } | { ok: false; error: string }> {
  const user = await getCurrentUser()
  if (!user) return { ok: false, error: SIGNED_OUT }
  const kind = templateKind(String(input?.stage ?? ''))
  if (!kind || !KINDS.includes(kind)) return { ok: false, error: 'That stage has no template document.' }
  const path = String(input.path ?? '')
  if (!path.startsWith(SOURCE_DIR) || path.includes('..') || path.length > 400) return { ok: false, error: 'That is not a template upload.' }
  const name = String(input.name ?? '').trim().slice(0, 300) || path.split('/').pop()!
  const text = String(input.text ?? '').replace(/\r\n?/g, '\n').trim()
  if (text.replace(/\s+/g, '').length < 20) return { ok: false, error: 'No text could be read from it. If it is a scan, upload the Word version instead.' }
  const sections = (Array.isArray(input.sections) ? input.sections : [])
    .map((s) => ({ title: String((s && typeof s === 'object' ? (s as { title?: unknown }).title : s) ?? '').trim().slice(0, 120) }))
    .filter((s) => s.title)
    .slice(0, 60)
  const supabase = await createClient()
  const b = input.brand && typeof input.brand === 'object' ? input.brand : {}
  const pick = (o: unknown, test: (v: string) => boolean) => {
    const out: Record<string, string> = {}
    for (const [k, v] of Object.entries(o && typeof o === 'object' ? (o as Record<string, unknown>) : {})) {
      if (/^(primary|accent|text|heading|body)$/.test(k) && typeof v === 'string' && test(v)) out[k] = v.slice(0, 60)
    }
    return out
  }
  const brand: Record<string, unknown> = {
    colors: pick(b.colors, (v) => /^#[0-9A-F]{6}$/i.test(v)),
    fonts: pick(b.fonts, (v) => !/["';{}<>]/.test(v)),
    found: (Array.isArray(b.found) ? b.found : []).filter((x): x is string => x === 'logo' || x === 'colors' || x === 'fonts'),
  }
  const logo = String(input.logo ?? '')
  if (logo && logo.startsWith(SOURCE_DIR) && !logo.includes('..')) brand.logo_url = supabase.storage.from(BUCKET).getPublicUrl(logo).data.publicUrl
  else brand.found = (brand.found as string[]).filter((x) => x !== 'logo')
  const ext = (/\.([a-z0-9]+)$/i.exec(name)?.[1] ?? '').toLowerCase()
  const { error } = await supabase.from('catalyst_sources').insert({
    kind,
    file_name: name,
    file_path: path,
    file_url: supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl,
    file_type: ext,
    file_size: Math.max(0, Math.floor(Number(input.size) || 0)),
    file_text: text.slice(0, 60_000),
    sections,
    brand,
    active: true,
    uploaded_by: user.name || user.email,
  })
  if (error) {
    await supabase.storage.from(BUCKET).remove([path, ...(logo ? [logo] : [])])
    return { ok: false, error: 'Could not save it: ' + msgOf(error.message) + '.' }
  }
  refresh()
  return { ok: true, file: name, sections: sections.length }
}

/** The template document in use for a built-in stage or meeting type: the newest active file of its kind, or ''. */
export async function templateInUse(stage: string): Promise<{ ok: true; file: string } | { ok: false; error: string }> {
  if (!(await getCurrentUser())) return { ok: false, error: SIGNED_OUT }
  const kind = templateKind(String(stage ?? ''))
  if (!kind) return { ok: true, file: '' }
  const { data, error } = await (await createClient())
    .from('catalyst_sources')
    .select('file_name,active,created_at')
    .eq('kind', kind)
    .order('created_at', { ascending: false })
    .limit(20)
  if (error) return { ok: false, error: error.message }
  const row = ((data ?? []) as { file_name: string; active: boolean | null }[]).find((r) => r.active !== false)
  return { ok: true, file: row ? String(row.file_name ?? '') : '' }
}

/** The inputs New run asks for (v159FormPaint): the stage's own, then its meeting type's. */
export async function newRunInputs(stage: string): Promise<{ ok: true; inputs: InputX[] } | { ok: false; error: string }> {
  if (!(await getCurrentUser())) return { ok: false, error: SIGNED_OUT }
  if (!isStageKey(stage)) return { ok: true, inputs: [] }
  const read = await readCatalyst()
  return { ok: true, inputs: stageRunInputs(read.config, { key: stage, mt: stage }) }
}
