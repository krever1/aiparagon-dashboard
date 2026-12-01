// Reading a document in the browser, as the current dashboard's Templates does (v132ReadDocx, v132DocxLogo,
// v132ReadPdf, v132ReadText): its text, its sections (the headings), and for a template its brand (a Word file's theme
// colors, fonts and header logo; a PDF's fonts and colors). The stage and meeting type setups use it (v159): a
// built-in one's template document, a section list filled from a document's headings, and the run question's inputs.
// Nothing is sent anywhere while it reads.

import { textSections } from '@/lib/catalyst/inputs'

export type Brand = { colors: Record<string, string>; fonts: Record<string, string>; found: string[]; logo_url?: string }
export type Logo = { blob: Blob; ext: string; type: string }
export type ReadDoc = { title: string; text: string; sections: { title: string }[]; brand: Brand; logo: Logo | null }

/** A file that cannot be read, in the words the window shows. */
export class DocError extends Error {}

const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'
const A = 'http://schemas.openxmlformats.org/drawingml/2006/main'
const R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'

const emptyBrand = (): Brand => ({ colors: {}, fonts: {}, found: [] })
export const extOf = (name: string) => (/\.([a-z0-9]+)$/i.exec(String(name))?.[1] ?? '').toLowerCase()

/** A document's text, sections and brand: a Word file (.docx), a PDF, or a text or markdown file (and csv for an input). */
export async function readDoc(file: File, opts: { csv?: boolean } = {}): Promise<ReadDoc> {
  const ext = extOf(file.name)
  if (ext === 'docx') return readDocx(file)
  if (ext === 'pdf') return readPdf(file)
  if (/^(txt|md|markdown)$/.test(ext) || (opts.csv && ext === 'csv')) return readText(await file.text())
  if (ext === 'doc') throw new DocError('Save it as a .docx first: the older .doc format cannot be read here.')
  throw new DocError('Use a Word file (.docx), a PDF or a text file.')
}

export function readText(t: string): ReadDoc {
  const text = String(t || '').replace(/\r\n?/g, '\n')
  const r = textSections(text)
  return { title: r.title, text: text.trim(), sections: r.sections, brand: emptyBrand(), logo: null }
}

// ---------- a Word file: a zip, opened with the browser's own inflate ----------

type Zip = { names: string[]; bytes: (name: string) => Promise<Uint8Array | null>; text: (name: string) => Promise<string | null> }

async function unzip(buf: ArrayBuffer): Promise<Zip> {
  const u8 = new Uint8Array(buf)
  const dv = new DataView(buf)
  let e = -1
  for (let i = u8.length - 22; i >= Math.max(0, u8.length - 66000); i--) {
    if (dv.getUint32(i, true) === 0x06054b50) {
      e = i
      break
    }
  }
  if (e < 0) throw new DocError('This Word file looks damaged. Open it in Word and save it again.')
  const n = dv.getUint16(e + 10, true)
  let p = dv.getUint32(e + 16, true)
  const files: Record<string, { meth: number; csz: number; off: number }> = {}
  for (let k = 0; k < n && p + 46 <= u8.length; k++) {
    if (dv.getUint32(p, true) !== 0x02014b50) break
    const meth = dv.getUint16(p + 10, true)
    const csz = dv.getUint32(p + 20, true)
    const nl = dv.getUint16(p + 28, true)
    const xl = dv.getUint16(p + 30, true)
    const cl = dv.getUint16(p + 32, true)
    const off = dv.getUint32(p + 42, true)
    files[new TextDecoder().decode(u8.subarray(p + 46, p + 46 + nl))] = { meth, csz, off }
    p += 46 + nl + xl + cl
  }
  async function bytes(name: string): Promise<Uint8Array | null> {
    const f = files[name]
    if (!f || f.off + 30 > u8.length) return null
    const at = f.off + 30 + dv.getUint16(f.off + 26, true) + dv.getUint16(f.off + 28, true)
    const data = u8.subarray(at, at + f.csz)
    if (f.meth === 0) return data.slice()
    if (f.meth !== 8) throw new DocError('This Word file is packed in a way the page cannot read. Save it again in Word.')
    if (typeof DecompressionStream === 'undefined') throw new DocError('This browser cannot open Word files here. Use Chrome, Edge, Firefox or Safari 16.4 or newer.')
    const stream = new Blob([data.slice()]).stream().pipeThrough(new DecompressionStream('deflate-raw'))
    return new Uint8Array(await new Response(stream).arrayBuffer())
  }
  return {
    names: Object.keys(files),
    bytes,
    text: async (name) => {
      const b = await bytes(name)
      return b ? new TextDecoder().decode(b) : null
    },
  }
}

const xml = (s: string | null) => (s ? new DOMParser().parseFromString(s, 'application/xml') : null)
function hexOf(v: string | null | undefined): string {
  const x = String(v || '').replace(/^#/, '').toUpperCase()
  return /^[0-9A-F]{6}$/.test(x) ? '#' + x : ''
}
/** A color with next to no hue (black, white, greys) is not a brand color. */
function grey(h: string): boolean {
  if (!h) return true
  const r = parseInt(h.slice(1, 3), 16)
  const g = parseInt(h.slice(3, 5), 16)
  const b = parseInt(h.slice(5, 7), 16)
  return Math.max(r, g, b) - Math.min(r, g, b) < 28
}
function fontName(n: string | null | undefined): string {
  const x = String(n || '').replace(/["';{}<>]/g, '').trim()
  return /^\+m[nj]-/.test(x) ? '' : x.slice(0, 60)
}

async function readDocx(file: File): Promise<ReadDoc> {
  const z = await unzip(await file.arrayBuffer())
  const doc = xml(await z.text('word/document.xml'))
  const body = doc?.getElementsByTagNameNS(W, 'body')[0]
  if (!doc || !body) throw new DocError('This Word file has no document inside.')
  const styles = xml(await z.text('word/styles.xml'))
  const theme = xml(await z.text('word/theme/theme1.xml'))
  const att = (el: Element | null | undefined, n: string) => (el ? el.getAttributeNS(W, n) || el.getAttribute('w:' + n) || '' : '')
  const kid = (el: Element | null | undefined, n: string) => (el ? el.getElementsByTagNameNS(W, n)[0] || null : null)
  type Sty = { name: string; based: string; color: string; themeColor: string; font: string; fontTheme: string }
  const S: Record<string, Sty> = {}
  let normal = ''
  let h1 = ''
  let h2 = ''
  let title = ''
  if (styles) {
    for (const s of Array.from(styles.getElementsByTagNameNS(W, 'style'))) {
      const id = att(s, 'styleId')
      const nm = att(kid(s, 'name'), 'val').toLowerCase()
      const rp = kid(s, 'rPr')
      const c = kid(rp, 'color')
      const f = kid(rp, 'rFonts')
      S[id] = { name: nm, based: att(kid(s, 'basedOn'), 'val'), color: att(c, 'val'), themeColor: att(c, 'themeColor'), font: att(f, 'ascii'), fontTheme: att(f, 'asciiTheme') }
      if (nm === 'normal') normal = id
      else if (nm === 'heading 1') h1 = id
      else if (nm === 'heading 2') h2 = id
      else if (nm === 'title') title = id
    }
  }
  const sty = (id0: string, k: keyof Sty) => {
    let id = id0
    for (let i = 0; id && S[id] && i < 8; i++, id = S[id].based) if (S[id][k]) return S[id][k]
    return ''
  }
  // the theme: the brand's colors and its heading and body fonts
  const T: Record<string, string> = {}
  if (theme) {
    const cs = theme.getElementsByTagNameNS(A, 'clrScheme')[0]
    if (cs) {
      for (const c of Array.from(cs.children)) {
        const v = c.firstElementChild
        if (v) T[c.localName] = hexOf(v.getAttribute('lastClr') || v.getAttribute('val'))
      }
    }
    for (const k of ['majorFont', 'minorFont']) {
      const f = theme.getElementsByTagNameNS(A, k)[0]
      const l = f && f.getElementsByTagNameNS(A, 'latin')[0]
      T[k] = l ? l.getAttribute('typeface') || '' : ''
    }
  }
  const dflt = styles && styles.getElementsByTagNameNS(W, 'rPrDefault')[0]
  const themeFont = (t: string) => (/^major/i.test(t) ? T.majorFont : /^minor/i.test(t) ? T.minorFont : '')
  const TC: Record<string, string> = { text1: 'dk1', text2: 'dk2', background1: 'lt1', background2: 'lt2' }
  const colorOf = (id: string) => {
    const v = sty(id, 'color')
    if (v && !/^auto$/i.test(v)) return hexOf(v)
    const tc = sty(id, 'themeColor')
    return tc ? T[TC[tc] || tc] || '' : ''
  }
  // the sections: the headings in order (Heading 1, else Heading 2); the text keeps them as ## lines for the agents
  const paras = Array.from(body.getElementsByTagNameNS(W, 'p'))
  const textOf = (p: Element) =>
    Array.from(p.getElementsByTagNameNS(W, 't'))
      .map((t) => t.textContent)
      .join('')
      .replace(/\s+/g, ' ')
      .trim()
  const styleOf = (p: Element) => att(kid(kid(p, 'pPr'), 'pStyle'), 'val')
  const lvl = h1 && paras.some((p) => styleOf(p) === h1) ? h1 : h2 && paras.some((p) => styleOf(p) === h2) ? h2 : ''
  const secs: { title: string }[] = []
  const lines: string[] = []
  let docTitle = ''
  for (const p of paras) {
    const t = textOf(p)
    const s = styleOf(p)
    if (!t) continue
    if (title && s === title && !docTitle) {
      docTitle = t
      lines.push('# ' + t)
      continue
    }
    if (lvl && s === lvl) {
      secs.push({ title: t.slice(0, 120) })
      lines.push('', '## ' + t)
      continue
    }
    lines.push((kid(kid(p, 'pPr'), 'numPr') || /^list/.test(S[s]?.name || '') ? '- ' : '') + t)
  }
  // the brand: the heading color and font, then the theme
  const hid = lvl || title
  let primary = hid ? colorOf(hid) : ''
  if (!primary || grey(primary)) primary = T.accent1 && !grey(T.accent1) ? T.accent1 : ''
  const accent = [T.accent2, T.accent1, T.accent3, T.accent4].filter((c) => c && !grey(c) && c !== primary)[0] || ''
  const text = colorOf(normal) || T.dk2 || ''
  const hfont = fontName((hid && (sty(hid, 'font') || themeFont(sty(hid, 'fontTheme')))) || T.majorFont)
  const bfont = fontName(sty(normal, 'font') || themeFont(sty(normal, 'fontTheme')) || att(dflt ? kid(dflt, 'rFonts') : null, 'ascii') || T.minorFont)
  let logo: Logo | null = null
  try {
    logo = await docxLogo(z, doc, paras, lvl, styleOf)
  } catch {
    logo = null
  }
  const brand = emptyBrand()
  if (primary) brand.colors.primary = primary
  if (accent) brand.colors.accent = accent
  if (text) brand.colors.text = text
  if (hfont) brand.fonts.heading = hfont
  if (bfont) brand.fonts.body = bfont
  if (logo) brand.found.push('logo')
  if (primary || accent) brand.found.push('colors')
  if (hfont || bfont) brand.found.push('fonts')
  return { title: docTitle, text: lines.join('\n').replace(/\n{3,}/g, '\n\n').trim(), sections: secs, brand, logo }
}

/** The logo: the picture in the page header, else a picture before the first heading (a cover); pictures only, never SVG. */
async function docxLogo(z: Zip, doc: Document, paras: Element[], lvl: string, styleOf: (p: Element) => string): Promise<Logo | null> {
  const rels = async (path: string) => {
    const x = xml(await z.text(path))
    const m: Record<string, string> = {}
    if (x) for (const r of Array.from(x.getElementsByTagName('Relationship'))) m[r.getAttribute('Id') || ''] = r.getAttribute('Target') || ''
    return m
  }
  const pick = async (target: string | undefined): Promise<Logo | null> => {
    const p = ('word/' + String(target || '').replace(/^\.?\//, '')).replace(/\/[^/]+\/\.\.\//g, '/')
    const ext = extOf(p)
    if (!/^(png|jpe?g|gif|webp)$/.test(ext)) return null
    const b = await z.bytes(p)
    if (!b || !b.length || b.length > 4 * 1024 * 1024) return null
    const type = 'image/' + (ext === 'jpg' ? 'jpeg' : ext)
    return { blob: new Blob([b.slice()], { type }), ext: ext === 'jpeg' ? 'jpg' : ext, type }
  }
  const docRels = await rels('word/_rels/document.xml.rels')
  const sect = doc.getElementsByTagNameNS(W, 'sectPr')[0]
  const hdrs = (sect ? Array.from(sect.getElementsByTagNameNS(W, 'headerReference')) : []).map((r) => docRels[r.getAttributeNS(R, 'id') || '']).filter(Boolean)
  for (const n of z.names.filter((x) => /^word\/header\d*\.xml$/.test(x))) {
    const t = n.slice(5)
    if (!hdrs.includes(t)) hdrs.push(t)
  }
  for (const h of hdrs) {
    const hx = xml(await z.text('word/' + h))
    const blip = hx && hx.getElementsByTagNameNS(A, 'blip')[0]
    if (!blip) continue
    const hr = await rels('word/_rels/' + h.replace(/^.*\//, '') + '.rels')
    const g = await pick(hr[blip.getAttributeNS(R, 'embed') || ''])
    if (g) return g
  }
  for (const p of paras) {
    if (lvl && styleOf(p) === lvl) break
    const blip = p.getElementsByTagNameNS(A, 'blip')[0]
    if (!blip) continue
    const g = await pick(docRels[blip.getAttributeNS(R, 'embed') || ''])
    if (g) return g
  }
  return null
}

// ---------- a PDF: its text, headings (by size), fonts and colors ----------

type PdfLib = typeof import('pdfjs-dist/legacy/build/pdf.mjs')
let pdfLib: Promise<PdfLib> | null = null
function loadPdf(): Promise<PdfLib> {
  pdfLib ??= Promise.all([import('pdfjs-dist/legacy/build/pdf.mjs'), import('pdfjs-dist/legacy/build/pdf.worker.mjs')]).then(([lib]) => lib)
  pdfLib.catch(() => {
    pdfLib = null
  })
  return pdfLib
}

/** "ABCDEF+SourceSerif4-Semibold" → "Source Serif 4" */
function pdfFont(n0: string | null | undefined): string {
  let n = String(n0 || '').replace(/^[A-Z]{6}\+/, '').split(/[-,]/)[0].replace(/(MT|PS|PSMT)$/, '')
  if (!n || /^(g_d|f\d|t\d|font\d|Type3)/i.test(n)) return ''
  const w = n.replace(/(Thin|ExtraLight|UltraLight|Light|Regular|Book|Medium|SemiBold|DemiBold|ExtraBold|UltraBold|Bold|Black|Heavy|Italic|Oblique)+$/, '')
  if (w.length >= 3) n = w
  return n.replace(/([a-z])([A-Z0-9])/g, '$1 $2').replace(/([0-9])([A-Za-z])/g, '$1 $2').trim()
}

/** The two most used colors with a real hue on a drawn page. */
function canvasColors(c: HTMLCanvasElement | null): string[] {
  if (!c) return []
  let px: Uint8ClampedArray
  try {
    px = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data
  } catch {
    return []
  }
  const m: Record<number, number> = {}
  for (let i = 0; i < px.length; i += 4 * 3) {
    const r = px[i]
    const g = px[i + 1]
    const b = px[i + 2]
    const mx = Math.max(r, g, b)
    const mn = Math.min(r, g, b)
    if (px[i + 3] < 200 || mx - mn < 40 || mx < 40 || mn > 230) continue
    const k = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4)
    m[k] = (m[k] || 0) + 1
  }
  const q = (v: number) => ('0' + ((v << 4) | 8).toString(16)).slice(-2)
  const hex = (k: number) => ('#' + q(k >> 8) + q((k >> 4) & 15) + q(k & 15)).toUpperCase()
  const keys = Object.keys(m)
    .map(Number)
    .sort((a, b) => m[b] - m[a])
  const out: number[] = []
  for (const k of keys) {
    if (out.length >= 2 || m[k] < 40) continue
    const far = out.every((o) => Math.abs((o >> 8) - (k >> 8)) + Math.abs(((o >> 4) & 15) - ((k >> 4) & 15)) + Math.abs((o & 15) - (k & 15)) >= 5)
    if (far) out.push(k)
  }
  return out.map(hex)
}

async function readPdf(file: File): Promise<ReadDoc> {
  let lib: PdfLib
  try {
    lib = await loadPdf()
  } catch {
    throw new DocError('The PDF reader could not load. Check your connection and try again.')
  }
  const task = lib.getDocument({ data: new Uint8Array(await file.arrayBuffer()) })
  type Line = { y: number; size: number; font: string; text: string; page: number }
  const lines: Line[] = []
  let canvas: HTMLCanvasElement | null = null
  try {
    const pdf = await task.promise
    for (let n = 1; n <= Math.min(pdf.numPages, 30); n++) {
      const page = await pdf.getPage(n)
      if (n === 1) {
        // the first page drawn: its colors, and the real names of the fonts on it
        try {
          const vp = page.getViewport({ scale: 1 })
          canvas = document.createElement('canvas')
          canvas.width = Math.ceil(vp.width)
          canvas.height = Math.ceil(vp.height)
          await page.render({ canvas, viewport: vp }).promise
        } catch {
          canvas = null
        }
      }
      const tc = await page.getTextContent()
      let cur: Line | null = null
      let end = 0
      for (const it of tc.items) {
        if (!('str' in it) || !it.str || !it.transform) continue
        const y = Math.round(it.transform[5])
        const x = it.transform[4]
        const size = Math.round(Math.hypot(it.transform[2], it.transform[3]) * 10) / 10
        let font = ''
        if (n === 1) {
          try {
            const f = page.commonObjs.has(it.fontName) ? (page.commonObjs.get(it.fontName) as { name?: string } | null) : null
            font = pdfFont(f?.name)
          } catch {
            font = ''
          }
        }
        if (!cur || Math.abs(cur.y - y) > Math.max(2, size * 0.4)) {
          cur = { y, size, font, text: '', page: n }
          lines.push(cur)
          end = x
        } else if (x - end > size * 0.2 && !/\s$/.test(cur.text) && !/^\s/.test(it.str)) cur.text += ' '
        cur.text += it.str
        cur.size = Math.max(cur.size, size)
        if (!cur.font) cur.font = font
        end = x + (it.width || 0)
      }
    }
  } catch (e) {
    if (e instanceof Error && e.name === 'PasswordException') throw new DocError('This PDF is locked with a password. Remove it and try again.')
    if (e instanceof DocError) throw e
    throw new DocError('Could not read that PDF. It may be damaged.')
  } finally {
    void task.destroy()
  }
  for (const l of lines) l.text = l.text.replace(/\s+/g, ' ').trim()
  const real = lines.filter((l) => l.text)
  if (!real.length) return { title: '', text: '', sections: [], brand: emptyBrand(), logo: null }
  // the usual size of the text; lines well above it are headings, the biggest on page 1 the title
  const weights: Record<string, number> = {}
  for (const l of real) weights[l.size] = (weights[l.size] || 0) + l.text.length
  const bodySize = +Object.keys(weights).sort((a, b) => weights[b] - weights[a])[0]
  const top = Math.max(...real.filter((l) => l.page === 1).map((l) => l.size), 0)
  const isHead = (l: Line) => l.size >= bodySize * 1.25 && l.text.length >= 2 && l.text.length <= 90 && !/[.,;]$/.test(l.text) && /[A-Za-z]/.test(l.text)
  const secs: { title: string }[] = []
  const out: string[] = []
  let title = ''
  for (const l of real) {
    if (l.page === 1 && l.size === top && !title && top >= bodySize * 1.6) {
      title = l.text
      out.push('# ' + l.text)
      continue
    }
    if (isHead(l)) {
      const t = l.text.replace(/^\d{1,2}[.)]?\s+/, '')
      if (!secs.some((s) => s.title === t)) secs.push({ title: t.slice(0, 120) })
      out.push('', '## ' + t)
      continue
    }
    out.push(l.text)
  }
  const count = (f: (l: Line) => boolean) => {
    const m: Record<string, number> = {}
    for (const l of real.filter(f)) if (l.font) m[l.font] = (m[l.font] || 0) + l.text.length
    return Object.keys(m).sort((a, b) => m[b] - m[a])[0] || ''
  }
  const hfont = count((l) => l.page === 1 && (isHead(l) || l.size === top))
  const bfont = count((l) => l.page === 1 && !isHead(l) && l.size !== top)
  const col = canvasColors(canvas)
  const brand = emptyBrand()
  if (col[0]) brand.colors.primary = col[0]
  if (col[1]) brand.colors.accent = col[1]
  if (hfont) brand.fonts.heading = hfont
  if (bfont) brand.fonts.body = bfont
  if (col.length) brand.found.push('colors')
  if (hfont || bfont) brand.found.push('fonts')
  return { title, text: out.join('\n').replace(/\n{3,}/g, '\n\n').trim(), sections: secs, brand, logo: null }
}
