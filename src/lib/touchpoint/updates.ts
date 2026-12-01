// The latest updates (v154's feed), as Today, the Updates page (v161) and the sidebar's Updates count read them, from
// Today's data. Pure: the pages, the count and the tests all use it.

import type { LeadView } from '@/lib/catalyst/view'
import { type FeedItem, type HomeLead, type HomePrefs, feed, homeTasks, isUnread, taskCounts } from './home'
import type { TodayData } from './today-load'
import { waiting } from './today'

/** The leads as the updates look them up (any of their emails, in lower case). */
export const homeLeads = (leads: LeadView[]): HomeLead[] =>
  leads.map((l) => ({ id: l.id, emails: l.emails.map((e) => e.trim().toLowerCase()), name: l.name, company: l.company }))

/** Every update of the last 30 days, newest first. */
export function feedOf(data: TodayData, leads: HomeLead[], legacy: (slug: string) => string, now: number): FeedItem[] {
  return feed({
    moves: data.moves, docs: data.docs, calls: data.calls, contacts: data.contacts, intel: data.approvals.feed.intel, ads: data.approvals.feed.ads,
    drafts: data.approvals.feed.drafts, campaigns: data.approvals.feed.campaigns, signups: data.signups, kb: data.kb, runs: data.runs, leads, stages: data.stages,
    legacy, now,
  })
}

/** The updates a search keeps: by their words, product, category or status ("acme", "proposal", "needs approval"). */
export function searchFeed(F: FeedItem[], q: string, catName: (c: string) => string): FeedItem[] {
  const s = q.trim().toLowerCase()
  if (!s) return F
  return F.filter((i) => [i.title, i.sub, i.prod, catName(i.cat), i.status?.[1] ?? ''].join(' ').toLowerCase().includes(s))
}

/** The sidebar's three counts from Today's data: what waits for a decision (keys, so this browser's skips can come off),
 * the open tasks, and the person's unread updates. */
export function navCountsOf(data: TodayData, prefs: HomePrefs, now: number): { approvalKeys: string[]; tasks: number; updates: number } {
  const F = feedOf(data, homeLeads(data.leads), () => '', now)
  return {
    approvalKeys: waiting(data.approvals.items, {})
      .filter((x) => x.kind !== 'failed')
      .map((x) => x.key),
    tasks: taskCounts(homeTasks(data.outs, data.tasks), '').open,
    updates: F.filter((i) => isUnread(i, prefs)).length,
  }
}
