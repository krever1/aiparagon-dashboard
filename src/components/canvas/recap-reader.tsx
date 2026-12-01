'use client'

import { useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { createRoot } from 'react-dom/client'
import Link from 'next/link'
import Markdown, { type Components } from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { Check, CircleAlert, Copy, FileText, PenLine, Users } from 'lucide-react'
import { markRecap, openRecap, saveRecap } from '@/app/(app)/deliverables/actions'
import { Dialog } from '@/components/ui/dialog'
import { dayText } from '@/components/ui/local-date'
import { useTz } from '@/components/ui/time-zone'
import { toast } from '@/components/ui/toast'
import { type RecapView, bodyOf, plainText, recapMeta, things, todoCount } from '@/lib/canvas/deliverables'
import { leadHref } from '@/lib/catalyst/view'

// A meeting recap, read (v148Open, v148ReadPaint): its client, the call it came from, how many things are marked TO
// CONFIRM, the recap itself; Edit (the markdown, saved with its title from the H1), Copy (plain text), Save as PDF (the
// recap alone), Open lead, and Mark ready for the client (it asks again while something is TO CONFIRM) or Back to draft.

const btn =
  'inline-flex items-center gap-1.5 rounded-sm border border-line bg-panel px-3 py-2 text-[14px] font-semibold text-ink hover:border-line-2 disabled:opacity-60'
const primary =
  'inline-flex items-center gap-1.5 rounded-sm bg-action px-3.5 py-2 text-[14px] font-semibold text-action-ink hover:bg-action-hover disabled:opacity-60'

// ---------- the recap's markdown, with [TO CONFIRM …] and [FILL IN …] marked ----------

type MdNode = { type: string; value?: string; children?: MdNode[]; data?: Record<string, unknown> }
const MARK = /\[(?:TO CONFIRM|FILL IN)[^\]]*\]/gi
const HAS_MARK = /\[(?:TO CONFIRM|FILL IN)[^\]]*\]/i

/** A remark step: each marker in the text becomes a <mark> (its own node, drawn by remark-rehype from data.hName). */
function remarkMarkers() {
  const walk = (n: MdNode) => {
    if (!n.children) return
    const out: MdNode[] = []
    for (const c of n.children) {
      if (c.type === 'text' && c.value && HAS_MARK.test(c.value)) {
        let last = 0
        for (const m of c.value.matchAll(MARK)) {
          const at = m.index ?? 0
          if (at > last) out.push({ type: 'text', value: c.value.slice(last, at) })
          out.push({ type: 'text', value: m[0], data: { hName: 'mark', hProperties: { className: ['recap-mark'] } } })
          last = at + m[0].length
        }
        if (last < c.value.length) out.push({ type: 'text', value: c.value.slice(last) })
      } else {
        walk(c)
        out.push(c)
      }
    }
    n.children = out
  }
  return (tree: MdNode) => walk(tree)
}

const link: Components['a'] = ({ node, href, children, ...p }) => {
  void node
  if (!href) return <span>{children}</span>
  return (
    <a {...p} href={href} target="_blank" rel="noopener noreferrer">
      {children}
    </a>
  )
}

export function RecapBody({ md }: { md: string }) {
  return (
    <div className="md recap-doc" data-testid="recap-doc">
      <Markdown remarkPlugins={[remarkGfm, remarkMarkers]} components={{ a: link }} skipHtml>
        {bodyOf(md)}
      </Markdown>
    </div>
  )
}

const escHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const PRINT_CSS =
  '@page{size:letter;margin:.8in .85in}html,body{margin:0;background:#fff;color:#1d2433;font:15px/1.55 "Instrument Sans",system-ui,sans-serif}' +
  '.recap-print h1{font-size:26px;line-height:1.25;margin:0 0 14px}.recap-mark{background:#FFF3D6;color:inherit}'

/**
 * Save as PDF (v148Print): the saved recap alone in a new window, its title as the heading, with the page's styles, then
 * printed. Tests set window.__apPrint to look at the window instead of printing it.
 */
export function printRecap(v: RecapView) {
  const w = window.open('', '_blank')
  if (!w) {
    toast('Allow pop-ups for this site to save the PDF.', 'warn')
    return
  }
  const styles = [...document.querySelectorAll('link[rel="stylesheet"], style')]
    .map((n) => (n.tagName === 'LINK' ? `<link rel="stylesheet" href="${escHtml((n as HTMLLinkElement).href)}">` : `<style>${n.textContent ?? ''}</style>`))
    .join('')
  w.document.open()
  w.document.write(
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${escHtml(v.title)}</title>${styles}<style>${PRINT_CSS}</style></head><body><div id="print-root"></div></body></html>`,
  )
  w.document.close()
  const root = createRoot(w.document.getElementById('print-root')!)
  flushSync(() =>
    root.render(
      <div className="recap-print">
        <h1>{v.title}</h1>
        <RecapBody md={v.md} />
      </div>,
    ),
  )
  let done = false
  const go = () => {
    if (done) return
    done = true
    try {
      const hook = (window as unknown as { __apPrint?: (w: Window) => void }).__apPrint
      if (hook) hook(w)
      else {
        w.focus()
        w.print()
      }
    } catch {
      // a closed window prints nothing
    }
  }
  try {
    ;(w.document.fonts?.ready ?? Promise.resolve()).then(() => setTimeout(go, 300))
  } catch {
    // no font loading in this browser
  }
  setTimeout(go, 3000)
}

// ---------- the reader ----------

export function RecapReader({ id, onClose }: { id: string; onClose: () => void }) {
  const tz = useTz()
  const [state, setState] = useState<{ view: RecapView } | { error: string } | null>(null)
  const [edit, setEdit] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  // a second click on Mark ready while something is TO CONFIRM marks it anyway
  const [sure, setSure] = useState(false)
  const area = useRef<HTMLTextAreaElement>(null)
  const editing = edit !== null

  useEffect(() => {
    let live = true
    openRecap(id)
      .then((r) => live && setState(r.ok ? { view: r.view } : { error: r.error }))
      .catch(() => live && setState({ error: 'Could not reach the dashboard. Try again in a minute.' }))
    return () => {
      live = false
    }
  }, [id])
  useEffect(() => {
    if (editing) area.current?.focus()
  }, [editing])

  if (!state) {
    return (
      <Dialog open onClose={onClose} kicker="Canvas · Meeting recap" title="Meeting recap and next steps" width={760}>
        <p className="text-[14.5px] text-ink-3">Opening the recap…</p>
      </Dialog>
    )
  }
  if ('error' in state) {
    return (
      <Dialog open onClose={onClose} kicker="Canvas · Meeting recap" title="Meeting recap and next steps" width={760}>
        <p role="alert" className="text-[14.5px] text-bad">
          {state.error}
        </p>
      </Dialog>
    )
  }
  const v = state.view
  const ready = v.status === 'ready'
  const todo = todoCount(v.md)
  const meta = recapMeta(v, (iso) => dayText(iso, tz))

  const save = async () => {
    setBusy(true)
    setMsg('')
    const r = await saveRecap(v.id, edit ?? '').catch(() => ({ ok: false as const, error: 'Could not save it: the dashboard could not be reached.' }))
    setBusy(false)
    if (!r.ok) {
      setMsg(r.error)
      return
    }
    setState({ view: r.view })
    setEdit(null)
    setSure(false)
    toast(r.same ? 'Nothing changed.' : 'Saved. Save as PDF prints this version.')
  }
  const mark = async (on: boolean) => {
    if (on && todo && !sure) {
      setSure(true)
      setMsg(things(todo) + ' still marked TO CONFIRM. Click again to mark it ready anyway.')
      return
    }
    setBusy(true)
    setMsg('')
    const r = await markRecap(v.id, on).catch(() => ({ ok: false as const, error: 'Could not save it: the dashboard could not be reached.' }))
    setBusy(false)
    if (!r.ok) {
      setMsg(r.error)
      return
    }
    setState({ view: r.view })
    setSure(false)
    toast(on ? 'Marked ready for the client.' : 'Back to draft.')
  }
  const copy = async () => {
    const t = plainText(v.md)
    try {
      await navigator.clipboard.writeText(t)
      toast('Copied. Paste it into your email.')
    } catch {
      toast('Your browser did not allow copying. Use Edit, select the text and copy it.', 'warn')
    }
  }

  const footer =
    edit !== null ? (
      <>
        <button
          type="button"
          className={btn + ' border-transparent'}
          onClick={() => {
            setEdit(null)
            setMsg('')
          }}
        >
          Cancel
        </button>
        <span className="grow" />
        <button type="button" className={primary} disabled={busy} onClick={save}>
          <Check size={15} aria-hidden="true" />
          {busy ? 'Saving…' : 'Save changes'}
        </button>
      </>
    ) : (
      <>
        <button
          type="button"
          className={btn}
          onClick={() => {
            setEdit(v.md)
            setMsg('')
            setSure(false)
          }}
        >
          <PenLine size={15} aria-hidden="true" />
          Edit
        </button>
        <button type="button" className={btn} onClick={copy}>
          <Copy size={15} aria-hidden="true" />
          Copy
        </button>
        <button type="button" className={btn} onClick={() => printRecap(v)}>
          <FileText size={15} aria-hidden="true" />
          Save as PDF
        </button>
        {v.leadId ? (
          <Link href={leadHref(v.leadId)} className={btn}>
            <Users size={15} aria-hidden="true" />
            Open lead
          </Link>
        ) : null}
        <span className="grow" />
        <button type="button" className={ready ? btn : primary} disabled={busy} onClick={() => mark(!ready)}>
          {ready ? (
            'Back to draft'
          ) : (
            <>
              <Check size={15} aria-hidden="true" />
              Mark ready for the client
            </>
          )}
        </button>
      </>
    )

  return (
    <Dialog open onClose={onClose} kicker={'Canvas · Meeting recap · ' + (ready ? 'Ready for the client' : 'Draft')} title={v.title} width={760} footer={footer}>
      <p className="mb-3 text-[13.5px] text-ink-2 [overflow-wrap:anywhere]" data-testid="recap-meta">
        {meta}
      </p>
      {todo && edit === null ? (
        <div className="mb-3 flex items-start gap-2 rounded-md border border-warn/30 bg-warn-soft px-3.5 py-2.5 text-[14px] text-warn" data-testid="recap-todo">
          <CircleAlert size={16} aria-hidden="true" className="mt-0.5 shrink-0" />
          <span>{things(todo) + ' marked TO CONFIRM. Settle ' + (todo === 1 ? 'it' : 'them') + ' (Edit) before sending.'}</span>
        </div>
      ) : null}
      {edit !== null ? (
        <label className="block text-[13px] font-semibold text-ink">
          The recap, in markdown (# title, ## sections, - bullets, 1. steps, **bold**)
          <textarea
            ref={area}
            value={edit}
            onChange={(e) => setEdit(e.target.value)}
            rows={18}
            maxLength={40000}
            className="mt-1 block min-h-[46vh] w-full resize-y rounded-sm border border-line bg-panel px-3 py-2 font-mono text-[13.5px] font-normal leading-normal text-ink focus:border-accent focus:outline-none"
          />
        </label>
      ) : (
        <div className="rounded-md border border-line bg-panel px-4 py-3">
          <RecapBody md={v.md} />
        </div>
      )}
      <p role="status" aria-live="polite" className={`mt-2 min-h-[1.25rem] text-[13.5px] ${msg ? 'text-bad' : ''}`} data-testid="recap-msg">
        {msg}
      </p>
    </Dialog>
  )
}
