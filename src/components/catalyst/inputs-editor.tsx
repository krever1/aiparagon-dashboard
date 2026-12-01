'use client'

import { useEffect, useRef, useState } from 'react'
import { FileText, Plus, Upload, X } from 'lucide-react'
import { finishSourceUpload, startInputUpload, startSourceUpload, templateInUse } from '@/app/(app)/lead-pipeline/input-actions'
import { INPUT_FILE_MAX, INPUT_MAX, type InputX, newInputId } from '@/lib/catalyst/inputs'
import { SUPABASE_ANON_KEY } from '@/lib/config'
import { plural } from './bits'
import { DocError, readDoc } from './template-read'

// What goes into a run and what comes out, in a stage's and a meeting type's setup (the current dashboard's v159): the
// inputs editor (each input named, Required or not, with an example file), a built-in one's template document, and a
// section list filled from a document's headings. Files go from the browser straight into Storage (guide-files) at an
// address the server signs as the teammate.

type Msg = { text: string; tone?: 'bad' | 'good' } | null

const field = 'w-full min-w-0 max-w-full rounded-sm border border-line bg-panel px-3 py-2 text-[14.5px] text-ink focus:border-accent focus:outline-none'
// relative: the file box inside is hidden with sr-only, which is absolutely placed
const small = 'relative inline-flex cursor-pointer items-center gap-1.5 rounded-sm border border-line bg-panel px-3 py-1.5 text-[13px] font-semibold text-ink hover:border-line-2'
const link = 'relative inline-flex cursor-pointer items-center gap-1.5 text-[12.5px] font-semibold text-info hover:underline'
const box = 'mb-3 rounded-md border border-line bg-panel px-3.5 py-3'

const msgOf = (e: unknown) => (e instanceof Error ? e.message : String(e)) || 'something went wrong'

function Note({ msg, id }: { msg: Msg; id?: string }) {
  return (
    <p role="status" aria-live="polite" data-testid={id} className={`mt-1.5 text-[12.5px] ${msg?.tone === 'bad' ? 'text-bad' : msg?.tone === 'good' ? 'text-good' : 'text-ink-3'}`}>
      {msg?.text ?? ''}
    </p>
  )
}

/** A file to Storage at an address the server signed (the upload itself needs no session). */
async function put(url: string, body: Blob, type: string): Promise<void> {
  let res: Response | null = null
  try {
    res = await fetch(url, { method: 'PUT', headers: { 'content-type': type || 'application/octet-stream', 'x-upsert': 'false', apikey: SUPABASE_ANON_KEY }, body })
  } catch {
    res = null
  }
  if (!res || !res.ok) throw new Error(`The upload failed${res ? ' (' + res.status + ')' : ''}.`)
}

/**
 * The inputs a run needs (v159EdHtml): each one named, Required or not, with an example file to attach. The list is
 * the caller's; nothing is saved until the setup is.
 */
export function InputsEditor({ value, onChange, help }: { value: InputX[]; onChange: (v: InputX[]) => void; help: string }) {
  const [msg, setMsg] = useState<Msg>(null)
  const newest = useRef<HTMLInputElement | null>(null)
  const focusNew = useRef(false)
  // an upload ends after the list may have changed: it finds its input again in the newest list
  const latest = useRef(value)
  useEffect(() => {
    latest.current = value
    if (focusNew.current) {
      focusNew.current = false
      newest.current?.focus()
    }
  }, [value])
  const set = (i: number, patch: Partial<InputX>) => onChange(value.map((x, j) => (j === i ? { ...x, ...patch } : x)))

  const attach = async (id: string, file: File | undefined) => {
    if (!file) return
    if (file.size > INPUT_FILE_MAX) return setMsg({ text: 'Keep the example under 25 MB.', tone: 'bad' })
    setMsg({ text: 'Uploading ' + file.name + '…' })
    try {
      const s = await startInputUpload({ name: file.name, size: file.size })
      if (!s.ok) throw new Error(s.error)
      await put(s.url, file, file.type)
      onChange(latest.current.map((x) => (x.id === id ? { ...x, file: { name: file.name, url: s.publicUrl, path: s.path } } : x)))
      setMsg({ text: 'Attached. Save to keep it.', tone: 'good' })
    } catch (e) {
      setMsg({ text: 'Could not upload it: ' + msgOf(e), tone: 'bad' })
    }
  }

  return (
    <div className={box} data-testid="inputs-box">
      <b className="block text-[13.5px] font-semibold text-ink">Inputs</b>
      <small className="mb-2 mt-0.5 block text-[12.5px] leading-snug text-ink-3">{help}</small>
      <div data-testid="inputs-list">
        {value.length ? (
          value.map((x, i) => (
            <div key={x.id} data-i={i} className="flex flex-wrap items-center gap-2 border-t border-line py-1.5 first:border-t-0">
              <input
                ref={i === value.length - 1 ? newest : undefined}
                type="text"
                maxLength={80}
                aria-label="Input name"
                placeholder="e.g. Their last email"
                value={x.name}
                onChange={(e) => set(i, { name: e.target.value })}
                className={field + ' h-9 flex-[1_1_200px]'}
              />
              <label className="inline-flex items-center gap-1.5 whitespace-nowrap text-[12.5px] text-ink">
                <input type="checkbox" checked={x.req} onChange={(e) => set(i, { req: e.target.checked })} /> Required
              </label>
              <span className="inline-flex min-w-0 items-center gap-1.5 text-[12.5px]" data-testid="input-file">
                {x.file ? (
                  <>
                    <FileText size={14} aria-hidden="true" className="shrink-0 text-ink-3" />
                    <a href={x.file.url} target="_blank" rel="noopener noreferrer" title={x.file.name} className="max-w-[180px] truncate font-semibold text-ink hover:underline">
                      {x.file.name}
                    </a>
                    <button type="button" className={link} onClick={() => set(i, { file: null })}>
                      Remove
                    </button>
                  </>
                ) : (
                  <label className={link}>
                    <Upload size={14} aria-hidden="true" />
                    Attach an example
                    <input
                      type="file"
                      className="sr-only"
                      aria-label={'Attach an example for ' + (x.name.trim() || 'this input')}
                      onChange={(e) => {
                        const f = e.target.files?.[0]
                        e.target.value = ''
                        void attach(x.id, f)
                      }}
                    />
                  </label>
                )}
              </span>
              <button
                type="button"
                aria-label={'Remove ' + (x.name.trim() || 'this input')}
                onClick={() => onChange(value.filter((_, j) => j !== i))}
                className="grid h-8 w-8 shrink-0 place-items-center rounded-sm text-ink-2 hover:bg-sunk hover:text-ink"
              >
                <X size={15} aria-hidden="true" />
              </button>
            </div>
          ))
        ) : (
          <p className="text-[12.5px] text-ink-3">No inputs yet.</p>
        )}
      </div>
      {value.length < INPUT_MAX ? (
        <button
          type="button"
          className={small + ' mt-1.5'}
          onClick={() => {
            focusNew.current = true
            onChange([...value, { id: newInputId(), name: '', req: false, file: null }])
          }}
        >
          <Plus size={14} aria-hidden="true" />
          Add an input
        </button>
      ) : null}
      <Note msg={msg} id="inputs-msg" />
    </div>
  )
}

/**
 * A built-in stage's (and its meeting type's) template document (v159TplBox, v159TplUp): uploaded right here, read in
 * the browser and filed on Atlas › Templates under the stage, which is what Catalyst reads.
 */
export function TemplateDoc({ stage }: { stage: string }) {
  const [file, setFile] = useState<string | null>(null)
  const [msg, setMsg] = useState<Msg>(null)
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    let live = true
    templateInUse(stage)
      .then((r) => live && setFile(r.ok ? r.file : ''))
      .catch(() => live && setFile(''))
    return () => {
      live = false
    }
  }, [stage])

  const upload = async (f: File | undefined) => {
    if (!f) return
    setBusy(true)
    setMsg({ text: 'Reading and saving ' + f.name + '…' })
    try {
      if (f.size > INPUT_FILE_MAX) throw new Error('Keep each file under 25 MB.')
      const r = await readDoc(f)
      if (!r.text || r.text.replace(/\s+/g, '').length < 20) throw new Error('No text could be read from it. If it is a scan, upload the Word version instead.')
      const s = await startSourceUpload({ name: f.name, size: f.size, logo: r.logo?.ext })
      if (!s.ok) throw new Error(s.error)
      await put(s.file.url, f, f.type)
      // the logo is kept beside the file; a brand without one is still a brand
      let logo = ''
      if (r.logo && s.logo) {
        try {
          await put(s.logo.url, r.logo.blob, r.logo.type)
          logo = s.logo.path
        } catch {
          logo = ''
        }
      }
      const done = await finishSourceUpload({ stage, path: s.file.path, name: f.name, size: f.size, text: r.text, sections: r.sections, brand: r.brand, logo })
      if (!done.ok) throw new Error(done.error)
      setFile(done.file)
      setMsg({ text: `Saved. Catalyst follows it from the next run (${plural(done.sections, 'section')} found).`, tone: 'good' })
    } catch (e) {
      setMsg({ text: 'Could not use it: ' + (e instanceof DocError ? e.message : msgOf(e)), tone: 'bad' })
    }
    setBusy(false)
  }

  return (
    <div className={box} data-testid="template-box">
      <b className="block text-[13.5px] font-semibold text-ink">Output template document</b>
      <small className="mb-2 mt-0.5 block text-[12.5px] leading-snug text-ink-3">
        What it writes follows this document’s sections and tone. Catalyst reads it from Atlas › Templates, where it is filed under this stage.
      </small>
      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-flex min-w-0 items-center gap-1.5 rounded-sm bg-sunk px-3 py-1.5 text-[13.5px] text-ink [overflow-wrap:anywhere]" data-testid="template-file">
          {file === null ? (
            'Checking…'
          ) : file ? (
            <>
              <FileText size={14} aria-hidden="true" className="shrink-0 text-ink-3" />
              {file}
            </>
          ) : (
            'None yet'
          )}
        </span>
        <label className={small + (busy ? ' pointer-events-none opacity-60' : '')}>
          <Upload size={14} aria-hidden="true" />
          {file ? 'Upload a new one' : 'Upload one'}
          <input
            type="file"
            className="sr-only"
            accept=".docx,.pdf,.txt,.md"
            disabled={busy}
            aria-label="Upload the output template document"
            onChange={(e) => {
              const f = e.target.files?.[0]
              e.target.value = ''
              void upload(f)
            }}
          />
        </label>
      </div>
      <Note msg={msg} id="template-msg" />
    </div>
  )
}

/**
 * A stage's or a meeting type's own sections, filled from a document's headings (v159TplFill): the document is read in
 * the browser and goes nowhere.
 */
export function FillSections({ onFill }: { onFill: (sections: string[]) => void }) {
  const [msg, setMsg] = useState<Msg>({ text: 'Its headings become the sections.' })
  const fill = async (f: File | undefined) => {
    if (!f) return
    setMsg({ text: 'Reading ' + f.name + '…' })
    try {
      const r = await readDoc(f, { csv: true })
      const secs = r.sections.map((s) => String(s.title || '').trim()).filter(Boolean).slice(0, 14)
      if (!secs.length) throw new Error('No headings were found in it. Type the sections, one per line.')
      onFill(secs)
      setMsg({ text: `${plural(secs.length, 'section')} from ${f.name}. Save to keep them.`, tone: 'good' })
    } catch (e) {
      setMsg({ text: msgOf(e), tone: 'bad' })
    }
  }
  return (
    <div className="-mt-1.5 mb-3 flex flex-wrap items-center gap-x-2.5" data-testid="fill-sections">
      <label className={small}>
        <Upload size={14} aria-hidden="true" />
        Fill it from a document
        <input
          type="file"
          className="sr-only"
          accept=".docx,.pdf,.txt,.md"
          aria-label="Fill the sections from a document"
          onChange={(e) => {
            const f = e.target.files?.[0]
            e.target.value = ''
            void fill(f)
          }}
        />
      </label>
      <Note msg={msg} id="fill-msg" />
    </div>
  )
}
