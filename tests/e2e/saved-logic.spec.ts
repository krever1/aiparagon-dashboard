import { expect, test } from '@playwright/test'
import { NO_FILTERS, capIndex, capOfAd, filterAds, poolOf } from '../../src/lib/pipeline/ad-strategist'
import {
  type RunAt, adTrailOf, intelBefore, isSaved, postTrailOf, savePatch, savedIdOk, savedIds, savedOf, trailHref, trailWhen,
} from '../../src/lib/pipeline/saved'
import { briefIntel } from '../../src/lib/pipeline/uploads'
import { A, CUSTOM, RUN0, RUN1, adsRows, ymd } from './ads-fixtures'

// The current dashboard's v158, checked without a browser: the ads and posts the team saved (ai_settings saved_items),
// where an ad or a post came from (the Intel Tracker run before an Ad Strategist run, the run, the brief copy), the
// Saved filter on All ads, and the intel a brief built from saved posts reads. On the made-up rows in ads-fixtures.ts.

const R = adsRows()
const pool = poolOf(R.ad_records as Record<string, unknown>[], Date.now())
const by = (n: number) => pool.find((a) => a.id === A(n))!
const cap = capIndex(
  R.agent_outputs.filter((o) => o.output_type === 'creative_brief') as Record<string, unknown>[],
  R.creative_briefs as Record<string, unknown>[],
)
const caps = Object.fromEntries(pool.map((a) => [a.id, capOfAd(a, cap)]))
const label = (run: string) => 'run ' + run

test('the saved items as the setting keeps them: an object, a JSON string, or nothing', () => {
  const v = { ads: { a1: { by: 'QA', at: '2026-11-20T10:00:00Z' }, bad: 'x', '': { by: 'n', at: 'n' } }, posts: { p1: { by: 'Kser', at: '2026-11-21T10:00:00Z' } }, other: 1 }
  expect(savedOf(v)).toEqual({ ads: { a1: { by: 'QA', at: '2026-11-20T10:00:00Z' } }, posts: { p1: { by: 'Kser', at: '2026-11-21T10:00:00Z' } } })
  expect(savedOf(JSON.stringify(v))).toEqual(savedOf(v))
  expect(savedOf(null)).toEqual({ ads: {}, posts: {} })
  expect(savedOf('not json')).toEqual({ ads: {}, posts: {} })
  expect(savedOf({ ads: [1, 2], posts: 'x' })).toEqual({ ads: {}, posts: {} })
  const S = savedOf(v)
  expect(isSaved(S, 'ads', 'a1')).toBe(true)
  expect(isSaved(S, 'posts', 'a1')).toBe(false)
  expect(isSaved(S, 'posts', 'p1')).toBe(true)
  // the newest saved first
  const T = savedOf({ ads: { old: { by: 'a', at: '2026-11-01T00:00:00Z' }, new: { by: 'a', at: '2026-11-09T00:00:00Z' }, mid: { by: 'a', at: '2026-11-05T00:00:00Z' } } })
  expect(savedIds(T, 'ads')).toEqual(['new', 'mid', 'old'])
  expect(savedIds(T, 'posts')).toEqual([])
  expect(savedIdOk('93000000-0000-4000-8000-000000000001')).toBe(true)
  expect(savedIdOk('')).toBe(false)
  expect(savedIdOk('a b')).toBe(false)
  expect(savedIdOk('x'.repeat(65))).toBe(false)
})

test('Save changes only its own kind in the setting read fresh, and taking out one that is not there changes nothing', () => {
  const mark = { by: 'QA Teammate', at: '2026-11-30T12:00:00Z' }
  const cur = { ads: { a1: { by: 'Erica', at: '2026-11-29T09:00:00Z' } }, posts: { p1: { by: 'Kser', at: '2026-11-28T09:00:00Z' } } }
  // only the kind comes back, so the merge keeps the other kind as a teammate left it
  expect(savePatch(cur, 'ads', 'a2', true, mark)).toEqual({ ads: { a1: { by: 'Erica', at: '2026-11-29T09:00:00Z' }, a2: mark } })
  expect(savePatch(cur, 'posts', 'p1', false, mark)).toEqual({ posts: {} })
  expect(savePatch(cur, 'posts', 'nope', false, mark)).toBeNull()
  // saving again takes the new mark
  expect(savePatch(cur, 'ads', 'a1', true, mark)).toEqual({ ads: { a1: mark } })
  // a setting with nothing, or junk, under the kind
  expect(savePatch({}, 'posts', 'p9', true, mark)).toEqual({ posts: { p9: mark } })
  expect(savePatch({ ads: 'junk' }, 'ads', 'a1', true, mark)).toEqual({ ads: { a1: mark } })
  // the setting it was given is left as it was
  expect(cur.ads).toEqual({ a1: { by: 'Erica', at: '2026-11-29T09:00:00Z' } })
})

test('the Intel Tracker run an Ad Strategist run followed: the newest within 12 hours before it', () => {
  const runs: RunAt[] = [
    { runId: 'i-after', at: '2026-10-10T09:20:00Z' },
    { runId: 'i-near', at: '2026-10-10T08:09:00Z' },
    { runId: 'i-early', at: '2026-10-10T02:00:00Z' },
    { runId: 'i-old', at: '2026-10-09T20:59:00Z' },
    { runId: 'i-bad', at: 'never' },
  ]
  // the run's time comes from its id (09:00 here); a tracker run up to half an hour after it still counts
  expect(intelBefore('agent2_2026-10-10_0900', runs)?.runId).toBe('i-after')
  expect(intelBefore('agent2_2026-10-10_0830', runs)?.runId).toBe('i-near')
  // 12 hours or more before is not its run
  expect(intelBefore('agent2_2026-10-10_0858', [runs[3]])?.runId).toBe('i-old')
  expect(intelBefore('agent2_2026-10-10_0859', [runs[3]])).toBeNull()
  expect(intelBefore('agent2_2026-10-10_0700', [runs[0], runs[1]])).toBeNull()
  // an id with a day and no time reads as noon
  expect(intelBefore('agent2_2026-10-10', runs)?.runId).toBe('i-after')
  expect(intelBefore('agent2_nodate', runs)).toBeNull()
  expect(intelBefore('agent2_2026-10-10_0900', [])).toBeNull()
})

test('a date as the trail says it', () => {
  expect(trailWhen('2026-10-10T08:09:00Z', 'UTC')).toBe('Sat, Oct 10, 8:09 AM')
  expect(trailWhen('2026-10-10T08:09:00Z', 'America/Los_Angeles')).toBe('Sat, Oct 10, 1:09 AM')
  expect(trailWhen('2026-10-14T14:00:00Z', 'UTC')).toBe('Wed, Oct 14, 2:00 PM')
  expect(trailWhen('', 'UTC')).toBe('')
  expect(trailWhen(null, 'UTC')).toBe('')
  expect(trailWhen('nope', 'UTC')).toBe('')
})

test('where an ad came from: the tracker’s run, the Ad Strategist run and the brief copy', () => {
  const at = `${ymd(2)}T13:40:00.000Z`
  const intel: RunAt[] = [{ runId: 'agent1_before', at }, { runId: 'agent1_week_ago', at: `${ymd(9)}T13:40:00.000Z` }]
  // an Ad Library ad the newest brief used
  const t = adTrailOf(by(1), caps[A(1)], intel, label, 'UTC')
  expect(t.map((s) => s.label)).toEqual(['Intel Tracker run', 'Ad Strategist run', 'Brief copy'])
  expect(t[0]).toEqual({ label: 'Intel Tracker run', main: trailWhen(at, 'UTC'), sub: 'Open the run', to: { kind: 'intel', run: 'agent1_before' } })
  expect(t[1]).toEqual({ label: 'Ad Strategist run', main: 'run ' + RUN1, sub: 'See every ad it found', to: { kind: 'adrun', run: RUN1 } })
  expect(caps[A(1)].list[0].B.runId).toBe(RUN1)
  expect(t[2]).toEqual({ label: 'Brief copy', main: trailWhen(caps[A(1)].list[0].B.createdAt, 'UTC'), sub: 'Open the brief', to: { kind: 'brief', run: RUN1, tab: 'ads' } })
  // no tracker run just before it: said, and not a click
  expect(adTrailOf(by(1), caps[A(1)], [], label, 'UTC')[0]).toEqual({ label: 'Intel Tracker run', main: 'None just before it', sub: 'The Ad Strategist ran on its own', to: null })
  // an ad no brief used
  expect(adTrailOf(by(6), caps[A(6)], intel, label, 'UTC')[2]).toEqual({ label: 'Brief copy', main: 'Not in a brief yet', sub: '', to: null })
  // an upload says Uploaded, with who and when, and the brief built from it
  const u = adTrailOf(by(7), caps[A(7)], intel, label, 'UTC')
  expect(u[0]).toEqual({ label: 'Uploaded', main: trailWhen(by(7).createdAt, 'UTC'), sub: 'by qa.teammate', to: null })
  expect(u[2].to).toEqual({ kind: 'brief', run: CUSTOM, tab: 'ads' })
  // the swipe file's ad is the team's too
  expect(adTrailOf(by(9), caps[A(9)], intel, label, 'UTC')[0]).toMatchObject({ label: 'Uploaded', sub: '', to: null })
  // in several briefs: the newest, and how many
  const many = { st: 'in' as const, list: [{ B: { runId: RUN1, createdAt: '2026-11-20T10:00:00Z' } }, { B: { runId: RUN0, createdAt: '2026-10-20T10:00:00Z' } }] }
  expect(adTrailOf(by(1), many as never, intel, label, 'UTC')[2]).toEqual({
    label: 'Brief copy', main: 'Fri, Nov 20, 10:00 AM', sub: 'In 2 briefs · open the first', to: { kind: 'brief', run: RUN1, tab: 'ads' },
  })
  // an ad with no run
  expect(adTrailOf({ ...by(1), runId: '' }, undefined, intel, label, 'UTC')[1]).toEqual({ label: 'Ad Strategist run', main: 'Not known', sub: '', to: null })
})

test('where a post came from: its run and the organic brief it went into', () => {
  const B = { runId: 'agent1_x', createdAt: '2026-10-14T14:05:00Z' }
  const p = { id: 'p1', runId: 'agent1_x', cap: 'in' as const }
  expect(postTrailOf(p, B, '2026-10-14T14:00:00Z', 'UTC')).toEqual([
    { label: 'Intel Tracker run', main: 'Wed, Oct 14, 2:00 PM', sub: 'Open the run', to: { kind: 'intel', run: 'agent1_x', post: 'p1' } },
    { label: 'Brief copy', main: 'Wed, Oct 14, 2:05 PM', sub: 'Open the organic brief', to: { kind: 'brief', run: 'agent1_x', tab: 'organic' } },
  ])
  // a brief that keeps no list of posts took the whole run
  expect(postTrailOf({ ...p, cap: 'run' }, B, '', 'UTC')[1].to).toEqual({ kind: 'brief', run: 'agent1_x', tab: 'organic' })
  expect(postTrailOf({ ...p, cap: 'run' }, B, '', 'UTC')[0].main).toBe('This run')
  expect(postTrailOf({ ...p, cap: 'out' }, B, '', 'UTC')[1]).toEqual({ label: 'Brief copy', main: 'Not picked for the brief', sub: '', to: null })
  expect(postTrailOf({ ...p, cap: 'none' }, null, '', 'UTC')[1]).toEqual({ label: 'Brief copy', main: 'No brief for this run', sub: '', to: null })
  expect(postTrailOf({ ...p, cap: 'wait' }, null, '', 'UTC')[1]).toEqual({ label: 'Brief copy', main: 'Not known', sub: '', to: null })
})

test('where each step opens', () => {
  expect(trailHref({ kind: 'intel', run: 'agent1_2026-10-10_0800' })).toBe('/intel-tracker?run=agent1_2026-10-10_0800')
  expect(trailHref({ kind: 'intel', run: 'r 1', post: 'p/1' })).toBe('/intel-tracker?run=r%201&post=p%2F1')
  expect(trailHref({ kind: 'adrun', run: RUN1 })).toBe('/ad-strategist?tab=all&run=' + RUN1)
  expect(trailHref({ kind: 'brief', run: RUN1, tab: 'ads' })).toBe('/briefs?tab=ads&run=' + RUN1)
  expect(trailHref({ kind: 'brief', run: 'agent1_x', tab: 'organic' })).toBe('/briefs?run=agent1_x')
})

test('Saved on All ads: the saved ads only, with any of the other filters', () => {
  const saved = { [A(1)]: { by: 'QA', at: 'x' }, [A(7)]: { by: 'QA', at: 'x' } }
  const ids = (f: Partial<typeof NO_FILTERS>) => filterAds(pool, { ...NO_FILTERS, ...f }, caps, saved).map((a) => a.id).sort()
  expect(ids({ saved: true })).toEqual([A(1), A(7)])
  expect(ids({ saved: true, st: 'up' })).toEqual([A(7)])
  expect(ids({ saved: true, adv: 'Northwind Advisors' })).toEqual([A(1)])
  expect(ids({ saved: true, q: 'nothing like this' })).toEqual([])
  expect(ids({}).length).toBe(9)
  // nothing saved: the filter shows none, and without it every ad
  expect(filterAds(pool, { ...NO_FILTERS, saved: true }, caps)).toEqual([])
  expect(filterAds(pool, NO_FILTERS, caps).length).toBe(9)
})

test('the intel a brief reads: the high-value findings, then the saved posts marked saved, each once', () => {
  const high = [
    { id: 'h1', summary: 'A finding', signal: 'Signal one', themes: ['ai'] },
    { id: 's1', summary: 'Saved and high', signal: 'Signal two', themes: '["ops"]' },
  ]
  const saved = [
    { id: 's1', summary: 'Saved and high', signal: 'Signal two', themes: '["ops"]' },
    { id: 's2', summary: 'Saved only', signal: null, themes: null },
  ]
  expect(briefIntel(high, saved)).toEqual([
    { summary: 'A finding', signal: 'Signal one', themes: ['ai'] },
    { summary: 'Saved and high', signal: 'Signal two', themes: ['ops'], saved: true },
    { summary: 'Saved only', signal: '', themes: [], saved: true },
  ])
  // no saved posts: the findings as before, with no saved key at all
  expect(briefIntel(high, [])).toEqual([
    { summary: 'A finding', signal: 'Signal one', themes: ['ai'] },
    { summary: 'Saved and high', signal: 'Signal two', themes: ['ops'] },
  ])
  // the findings not asked for: the saved posts still go
  expect(briefIntel([], saved).map((x) => x.saved)).toEqual([true, true])
  expect(briefIntel([], [])).toEqual([])
})
