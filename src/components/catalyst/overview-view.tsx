'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { Plus } from 'lucide-react'
import { useHydrated } from '@/components/ui/local-date'
import type { MeetingType } from '@/lib/catalyst/setup'
import type { Stage } from '@/lib/catalyst/stages'
import {
  type LeadView, type OverviewTab, type PipelineData, byLastChange, chipColor, hasDoc, leadHref, overviewTab, stripCounts, viewStage,
} from '@/lib/catalyst/view'
import { Banner, ErrorNotice, StripTile, Tabs, initials, plural } from './bits'
import { TypeSetup } from './setup-dialogs'

/**
 * Catalyst's Overview: the meetings a client goes through and the prep for each, Client 360 (every client, the stage
 * it is in and when it last changed, v156), and how many leads have each stage's document.
 */
export function OverviewView({ data }: { data: PipelineData }) {
  const tab = overviewTab(useSearchParams().get('tab'))
  const stages = data.stages
  const c = useMemo(() => stripCounts(data.leads, stages), [data.leads, stages])
  const [typeOpen, setTypeOpen] = useState<MeetingType | 'new' | null>(null)
  // the stages a meeting type runs in: the stage whose type it is, or that lists it among its other types (v145)
  const inStages = (t: MeetingType) =>
    stages.filter((s) => s.mt === t.key || (data.recs.find((r) => r.key === s.key)?.also ?? []).includes(t.key)).map((s) => s.name)
  const leadsIn = (t: MeetingType) => {
    const s = stages.filter((x) => x.mt === t.key)
    return s.length ? plural(s.reduce((a, x) => a + (c.by[x.key] ?? 0), 0), 'lead') + ' in this stage' : 'Not run by a client stage yet'
  }

  const go = (t: OverviewTab) => {
    const u = new URL(window.location.href)
    if (t === 'stages') u.searchParams.delete('tab')
    else u.searchParams.set('tab', t)
    window.history.replaceState(null, '', u.pathname + u.search)
  }

  const tiles: { n: number; label: string; tip: string; to: OverviewTab }[] = [
    { n: c.leads, label: 'Clients', tip: 'every client, in Client 360', to: 'leads' },
    { n: c.strong, label: 'Strong fit', tip: 'rated before the call', to: 'leads' },
    { n: c.clients, label: 'Onboarding and review', tip: 'clients after the sale', to: 'leads' },
    { n: data.types.filter((t) => !t.hidden).length, label: 'Meeting types', tip: 'a document for each', to: 'stages' },
  ]
  const lit = tiles.findIndex((t) => t.to === tab)

  return (
    <>
      <Banner
        tag="Catalyst"
        text="From the first research to the client review"
        tip="A client moves through six meetings. Catalyst writes the prep for each one when the client gets there, from everything before it, and your team reviews it first."
        right={
          <>
            <span className="text-[14px] text-ink-2">Every prospect lives in the lead pipeline.</span>
            <Link
              href="/lead-pipeline"
              className="rounded-sm border border-line bg-panel px-3 py-1.5 text-[13.5px] font-semibold text-ink hover:border-line-2"
            >
              Open
            </Link>
          </>
        }
      />
      <div className="mb-4 flex flex-wrap gap-2" data-testid="strip">
        {tiles.map((t, i) => (
          <StripTile key={t.label} n={t.n} label={t.label} tip={t.tip} active={i === lit} onClick={() => go(t.to)} />
        ))}
      </div>
      <Tabs<OverviewTab>
        label="Overview views"
        active={tab}
        onPick={go}
        tabs={[
          { key: 'stages', label: 'Meeting Types' },
          { key: 'leads', label: 'Client 360' },
          { key: 'documents', label: 'Documents' },
        ]}
      />
      {data.error ? <ErrorNotice>{data.error}</ErrorNotice> : null}

      {tab === 'stages' ? (
        <section aria-labelledby="ov-stages" className="overflow-hidden rounded-lg border border-line bg-panel shadow-card">
          <div className="border-b border-line bg-[#fbf8f0] px-6 py-5">
            <p className="text-[11.5px] font-semibold uppercase tracking-[0.14em] text-accent-text">Meeting Types</p>
            <h2 id="ov-stages" className="mt-2 font-display text-[23px] font-semibold text-ink">
              Meeting types, prep for each
            </h2>
          </div>
          <div className="@container p-5 sm:p-6">
            <ol className="grid grid-cols-1 gap-5 @min-[700px]:grid-cols-3" data-testid="meeting-types">
              {data.types.map((t, i) => {
                const st = inStages(t)
                return (
                  <li key={t.key} data-mt={t.key} className={t.hidden ? 'opacity-60' : ''}>
                    <button
                      type="button"
                      onClick={() => setTypeOpen(t)}
                      aria-label={'Set up ' + t.name}
                      className="block h-full w-full rounded-md border border-t-[3px] border-line border-t-accent bg-panel p-4 text-left hover:shadow-pop"
                    >
                      <div className="flex items-start gap-3">
                        <span className="grid h-7 w-7 shrink-0 place-items-center rounded-sm bg-action text-[13px] font-semibold text-action-ink">{i + 1}</span>
                        <div className="min-w-0">
                          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-accent-text [overflow-wrap:anywhere]">
                            {t.name}
                            {t.custom ? ' · yours' : ''}
                            {t.hidden ? ' · hidden' : ''}
                          </p>
                          <b data-testid="type-doc" className="block font-display text-[18.5px] font-semibold leading-snug text-ink [overflow-wrap:anywhere]">{t.doc}</b>
                        </div>
                      </div>
                      {t.desc ? <p className="mt-2 text-[13.5px] text-ink-2 [overflow-wrap:anywhere]">{t.desc}</p> : null}
                      <p className="mt-2 text-[13px] text-ink-2">
                        <b className="text-ink">In</b> {st.length ? st.join(', ') : 'no client stage yet'}
                      </p>
                      <p className="mt-3 border-t border-line pt-3 text-[13px] text-ink-2">{leadsIn(t)}</p>
                    </button>
                  </li>
                )
              })}
              <li>
                <button
                  type="button"
                  onClick={() => setTypeOpen('new')}
                  className="flex h-full w-full flex-col justify-center gap-1.5 rounded-md border border-dashed border-line-2 bg-panel p-4 text-left hover:border-action"
                >
                  <b className="flex items-center gap-1.5 text-[15px] font-semibold text-ink">
                    <Plus size={16} aria-hidden="true" /> New meeting type
                  </b>
                  <p className="text-[13.5px] text-ink-2">A meeting of your own: what it writes, its sections, what it reads.</p>
                </button>
              </li>
            </ol>
          </div>
        </section>
      ) : null}
      {typeOpen ? (
        <TypeSetup
          type={typeOpen === 'new' ? null : typeOpen}
          usedBy={typeOpen === 'new' ? [] : data.recs.filter((r) => r.custom && r.type === typeOpen.key).map((r) => r.name)}
          runsIn={
            typeOpen === 'new'
              ? []
              : data.recs.filter((r) => !r.removed && (r.type === typeOpen.key || r.also.includes(typeOpen.key))).map((r) => ({ name: r.name, trigger: r.trigger }))
          }
          onClose={() => setTypeOpen(null)}
        />
      ) : null}

      {tab === 'leads' ? <Client360 leads={data.leads} stages={stages} /> : null}

      {tab === 'documents' ? (
        <section aria-labelledby="ov-docs" className="rounded-lg border border-line bg-panel shadow-card">
          <div className="border-b border-line px-5 py-4">
            <h2 id="ov-docs" className="font-display text-[21px] font-semibold text-ink">
              Stage completion
            </h2>
          </div>
          <ul className="space-y-3.5 px-5 py-5">
            {stages.filter((s) => !s.norun).map((s) => {
              const done = data.leads.filter((l) => hasDoc(l, s.key)).length
              const total = data.leads.length
              const pct = total ? Math.max(2, (done / total) * 100) : 2
              return (
                <li key={s.key} data-s={s.key} className="grid grid-cols-[minmax(0,150px)_minmax(0,1fr)_auto] items-center gap-3 text-[14px]">
                  <span className="truncate text-ink">{s.short}</span>
                  <span aria-hidden="true" className="h-2.5 overflow-hidden rounded-full bg-sunk">
                    <span className="block h-full rounded-full bg-accent" style={{ width: pct + '%' }} />
                  </span>
                  <span className="tabular-nums text-ink-2">
                    {done}/{total}
                  </span>
                </li>
              )
            })}
          </ul>
        </section>
      ) : null}
    </>
  )
}

/** "Monday, November 30, 2026" in the viewer's own time zone (UTC while the server draws it). */
function FullDay({ iso }: { iso: string }) {
  const hydrated = useHydrated()
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return null
  return (
    <time dateTime={iso}>
      {d.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric', timeZone: hydrated ? undefined : 'UTC' })}
    </time>
  )
}

/**
 * Client 360 (v156ClientsHtml): every client, the one that changed last first, each with the stage it is in (in the
 * stage's colour), when it last changed and a way to its page. Eight at first, then all of them.
 */
function Client360({ leads, stages }: { leads: LeadView[]; stages: Stage[] }) {
  const [all, setAll] = useState(false)
  const list = useMemo(() => byLastChange(leads), [leads])
  const shown = all ? list : list.slice(0, 8)
  const byKey = Object.fromEntries(stages.map((s) => [s.key, s]))
  return (
    <section aria-labelledby="ov-leads" className="rounded-lg border border-line bg-panel p-5 shadow-card sm:p-6" data-testid="client-360">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="ov-leads" className="flex items-center gap-2.5 font-display text-[21px] font-semibold text-ink">
          Client 360 <span className="rounded-full bg-accent-soft px-2.5 py-0.5 font-sans text-[11.5px] font-bold text-accent-text">{list.length} total</span>
        </h2>
        <Link href="/lead-pipeline" className="text-[14px] font-semibold text-info hover:underline">
          Open the lead pipeline →
        </Link>
      </div>
      <p className="mt-1.5 text-[13.5px] text-ink-3">
        Every client, the stage they are in, and when they last changed. Open one to see everything about them.
      </p>
      {list.length ? (
        <ul className="mt-1.5">
          {shown.map((l) => {
            const named = l.name !== l.email
            const title = named ? l.name : l.company || l.email
            const st = byKey[viewStage(l)] ?? stages[0]
            const c = chipColor(st?.color)
            const at = l.lastAt ?? l.updatedAt
            return (
              <li key={l.id} data-lead={l.id} className="flex flex-wrap items-center gap-x-3.5 gap-y-2 border-b border-line py-3.5 last:border-b-0 sm:flex-nowrap">
                <span aria-hidden="true" className="grid h-10 w-10 shrink-0 place-items-center rounded-[12px] bg-sunk text-[13px] font-bold text-ink">
                  {initials(title)}
                </span>
                <div className="min-w-0 flex-1 basis-[200px]">
                  <b className="block text-[15px] font-semibold text-ink [overflow-wrap:anywhere]">
                    {title}
                    {named && l.company ? <span className="font-medium text-ink-3"> · {l.company}</span> : null}
                  </b>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {st ? (
                      <span
                        data-testid="stage-chip"
                        title="The stage this client is in"
                        className="inline-flex max-w-full items-center gap-1.5 rounded-[7px] px-2.5 py-[3px] text-[12px] font-semibold [overflow-wrap:anywhere]"
                        style={{ background: c + '1f', color: `color-mix(in srgb, ${c} 72%, #000)` }}
                      >
                        <i aria-hidden="true" className="h-[7px] w-[7px] shrink-0 rounded-full" style={{ background: c }} />
                        {st.name}
                      </span>
                    ) : null}
                    {at ? (
                      <span data-testid="last-updated" className="inline-flex items-center rounded-[7px] bg-info-soft px-2.5 py-[3px] text-[12px] font-semibold text-info">
                        Last updated&nbsp;
                        <FullDay iso={at} />
                      </span>
                    ) : null}
                  </div>
                </div>
                <Link
                  href={leadHref(l.id)}
                  aria-label={'View the client profile of ' + (named ? l.name : l.email)}
                  className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[10px] bg-accent-soft px-3.5 py-2 text-[13px] font-bold text-ink hover:bg-accent hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent max-sm:ml-[54px]"
                >
                  View client profile →
                </Link>
              </li>
            )
          })}
        </ul>
      ) : (
        <p className="py-8 text-center text-[14.5px] text-ink-2">No clients yet. New runs appear here automatically.</p>
      )}
      {list.length > shown.length ? (
        <button type="button" onClick={() => setAll(true)} className="mx-auto mt-3 block rounded-sm px-2 py-1 text-[13.5px] font-semibold text-ink hover:underline">
          Show all {list.length} clients
        </button>
      ) : null}
    </section>
  )
}
