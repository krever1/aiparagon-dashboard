import { readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import { PRODUCT_TONE, TONE, callTypeTone, productTone, stageColor, statusTone } from '../../src/components/ui/tone'

// More colour, less grey (v162): one tone map, what each colour means, and the palette's contrast, without a browser.

test('what a status word means is the same everywhere', () => {
  for (const w of ['Done', 'Approved', 'Ready', 'Live', 'Sent', 'Actions ready', 'All 3 approved', 'In the brief']) expect(statusTone(w), w).toBe('good')
  for (const w of ['Waiting for approval', 'Needs review', 'Needs approval', 'Draft', 'Running', 'Queued', 'Reading', 'Writing', 'Due today', '1 of 2 approved', 'To review', 'To check'])
    expect(statusTone(w), w).toBe('warn')
  for (const w of ['Failed', 'Did not finish', 'Overdue', 'Sent back', 'Rejected', 'Needs attention', 'Stopped', 'Changes requested', 'Not added'])
    expect(statusTone(w), w).toBe('bad')
  for (const w of ['New', 'Under review', 'Uploaded']) expect(statusTone(w), w).toBe('info')
  // a plain label with no meaning stays neutral
  for (const w of ['', '12 posts', 'LinkedIn', '1 document', null]) expect(statusTone(w)).toBe('soft')
})

test('products, call types and stages', () => {
  expect(PRODUCT_TONE).toEqual({ Touchpoint: 'gold', Catalyst: 'info', Canvas: 'purple', Pipeline: 'good', Atlas: 'warn' })
  expect(productTone('catalyst')).toBe('info')
  expect(productTone(' Pipeline ')).toBe('good')
  expect(productTone('Fathom')).toBe('soft')
  expect(['interview', 'discovery', 'proposal', 'onboarding', 'checkin', 'internal', 'other', 'demo', 'sales', 'dev', 'Partner call', ''].map(callTypeTone)).toEqual([
    'info', 'warn', 'purple', 'good', 'info', 'soft', 'soft', 'purple', 'gold', 'good', 'warn', 'soft',
  ])
  expect(stageColor('#4F7DC0')).toBe('#4F7DC0')
  expect(stageColor('red')).toBe('#5B6B85')
  // every tone is a pair of theme tokens, never a page's own hex
  for (const cls of Object.values(TONE)) expect(cls).toMatch(/^bg-[a-z-]+ text-[a-z0-9-]+$/)
})

test('the palette: Erica’s mockup colours, each text colour 4.5:1 or more on its light background, on white and on the sunk grey', () => {
  const css = readFileSync('src/app/globals.css', 'utf8')
  const token = (n: string) => {
    const m = new RegExp('--color-' + n + ':\\s*(#[0-9a-fA-F]{6})').exec(css)
    if (!m) throw new Error('no token ' + n)
    return m[1]
  }
  const lum = (h: string) => {
    const c = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]
  }
  const ratio = (a: string, b: string) => {
    const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p)
    return (x + 0.05) / (y + 0.05)
  }
  // the mockup's light backgrounds
  expect([token('good-soft'), token('warn-soft'), token('bad-soft'), token('info-soft'), token('purple-soft'), token('accent-soft')].map((x) => x.toLowerCase())).toEqual([
    '#edf5ef', '#fdf5e6', '#fcf0eb', '#edf3f8', '#f3eff7', '#f7f0df',
  ])
  for (const [fg, bg] of [
    ['good', 'good-soft'], ['warn', 'warn-soft'], ['bad', 'bad-soft'], ['info', 'info-soft'], ['purple', 'purple-soft'], ['accent-text', 'accent-soft'],
  ]) {
    for (const on of [token(bg), '#ffffff', token('sunk')]) expect(ratio(token(fg), on), fg + ' on ' + on).toBeGreaterThanOrEqual(4.5)
  }
  // the navy sidebar's words
  for (const fg of ['side-ink', 'side-ink-2', 'side-strong', 'side-active']) expect(ratio(token(fg), token('navy')), fg).toBeGreaterThanOrEqual(4.5)
})
