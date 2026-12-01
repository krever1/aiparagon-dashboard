'use client'

import { useState } from 'react'
import Link from 'next/link'
import { ChevronDown, Download, Eye, Folder, Upload } from 'lucide-react'
import { AddDocDialog } from '@/components/today/today-view'
import { dayText } from '@/components/ui/local-date'
import { useTz } from '@/components/ui/time-zone'
import { Chip } from '@/components/ui/tone'
import { type CfKind, addedLine, badgeOf, cfClients, cfShown, clientLabel, previewHref } from '@/lib/catalyst/client-files'
import type { ClientFilesData } from '@/lib/catalyst/client-files-load'
import { ErrorNotice, plural } from './bits'

// Client files (v166, Catalyst; the current dashboard's /dashboard/client-files): every file on a client record, newest
// first, with Preview (the client's workspace, the file open in its preview panel) and Download; a search, a client
// and a kind; Add a client document (Today's: the client's Files tab with the upload open).

const PER = 40
const field = 'min-w-0 rounded-sm border border-line bg-panel px-3 py-2 text-[14px] text-ink'
const btnSm = 'inline-flex shrink-0 items-center gap-1.5 rounded-sm border border-line bg-panel px-2.5 py-1.5 text-[13px] font-semibold text-ink hover:border-line-2'
const ghostSm = 'inline-flex shrink-0 items-center gap-1.5 rounded-sm px-2.5 py-1.5 text-[13px] font-semibold text-ink-2 hover:bg-sunk hover:text-ink'
const web = (u: string) => /^https?:\/\//i.test(u)

export function ClientFilesView({ data }: { data: ClientFilesData }) {
  const tz = useTz()
  const [q, setQ] = useState('')
  const [lead, setLead] = useState('')
  const [kind, setKind] = useState<CfKind>('')
  const [more, setMore] = useState(PER)
  const [add, setAdd] = useState(false)
  const A = data.rows
  const clients = cfClients(A)
  const L = cfShown(A, { q, lead, kind })
  const shown = L.slice(0, more)
  const tr = A.filter((r) => r.transcript).length

  return (
    <div data-testid="client-files">
      <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-2">
        {A.length ? (
          <span className="text-[14.5px] font-semibold text-ink" data-testid="cf-stats">
            {plural(A.length, 'file')} · {plural(clients.length, 'client')} · {plural(tr, 'transcript')}
          </span>
        ) : null}
        <button
          type="button"
          onClick={() => setAdd(true)}
          className="ml-auto inline-flex items-center gap-2 rounded-md bg-action px-4 py-2.5 text-[14.5px] font-semibold text-action-ink shadow-card hover:bg-action-hover"
        >
          <Upload size={17} aria-hidden="true" />
          Add a client document
        </button>
      </div>
      {data.error ? <ErrorNotice>Some files could not load: {data.error}</ErrorNotice> : null}

      <section className="min-w-0 overflow-hidden rounded-lg border border-line bg-panel shadow-card" aria-label="Client files" data-testid="cf-card">
        {!A.length ? (
          <div className="grid justify-items-center gap-1.5 px-6 py-10 text-center" data-testid="cf-empty">
            <Folder size={28} aria-hidden="true" className="text-ink-3" />
            <b className="text-[16px] font-semibold text-ink">No client documents yet</b>
            <p className="text-[14px] text-ink-2">Use Add a client document to attach a file to a client record.</p>
          </div>
        ) : (
          <>
            <div className="flex flex-wrap gap-2.5 px-5 pb-1.5 pt-4 max-[640px]:px-4">
              <input
                type="search"
                value={q}
                onChange={(e) => {
                  setQ(e.target.value)
                  setMore(PER)
                }}
                placeholder="Search files or clients…"
                aria-label="Search client files"
                className={field + ' flex-[1_1_240px]'}
              />
              <select
                value={lead}
                aria-label="Client"
                onChange={(e) => {
                  setLead(e.target.value)
                  setMore(PER)
                }}
                className={field + ' max-w-full flex-[0_1_230px]'}
              >
                <option value="">All clients</option>
                {clients.map((c) => (
                  <option key={c.key} value={c.key}>
                    {c.label + ' (' + c.n + ')'}
                  </option>
                ))}
              </select>
              <select
                value={kind}
                aria-label="Kind"
                onChange={(e) => {
                  setKind(e.target.value as CfKind)
                  setMore(PER)
                }}
                className={field + ' max-w-full flex-[0_1_230px]'}
              >
                <option value="">Files and transcripts</option>
                <option value="file">Files</option>
                <option value="tr">Transcripts</option>
              </select>
            </div>
            <div aria-live="polite" className="px-5 pb-1 max-[640px]:px-4">
              {L.length ? (
                <ul>
                  {shown.map((r) => (
                    <li key={r.id} data-id={r.id} data-testid="cf-row" className="flex min-w-0 items-center gap-3 border-b border-line py-3 last:border-b-0 max-[640px]:flex-wrap">
                      <span aria-hidden="true" className="grid h-[34px] w-[42px] shrink-0 place-items-center rounded-lg bg-sunk text-[11px] font-bold tracking-[0.04em] text-ink-2" data-testid="cf-badge">
                        {badgeOf(r)}
                      </span>
                      <div className="min-w-0 flex-1 max-[640px]:basis-[calc(100%-56px)]">
                        <b className="block text-[14.5px] font-semibold text-ink [overflow-wrap:anywhere]">{r.name}</b>
                        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1.5 text-[12.5px] text-ink-3">
                          <Chip tone="info">{clientLabel(r)}</Chip>
                          {r.transcript ? <Chip tone="soft">Transcript</Chip> : null}
                          {r.hs ? <Chip tone="soft">From HubSpot</Chip> : null}
                          <span>{addedLine(r, (iso) => dayText(iso, tz))}</span>
                        </div>
                      </div>
                      <span className="flex shrink-0 flex-wrap gap-1.5 max-[640px]:ml-[54px]">
                        {r.leadId ? (
                          <Link href={previewHref(r)} className={btnSm}>
                            <Eye size={15} aria-hidden="true" />
                            Preview
                          </Link>
                        ) : null}
                        {web(r.url) ? (
                          <a href={r.url} target="_blank" rel="noopener noreferrer" download className={ghostSm}>
                            <Download size={15} aria-hidden="true" />
                            Download
                          </a>
                        ) : null}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="py-5 text-[13.5px] text-ink-2">No file matches.</p>
              )}
            </div>
            {L.length > shown.length ? (
              <div className="flex justify-center px-5 pb-3.5 pt-1.5">
                <button type="button" className={btnSm} onClick={() => setMore((m) => m + PER)}>
                  Show {Math.min(PER, L.length - shown.length)} more of {L.length}
                  <ChevronDown size={15} aria-hidden="true" />
                </button>
              </div>
            ) : null}
          </>
        )}
      </section>
      {add ? <AddDocDialog leads={data.leads} onClose={() => setAdd(false)} /> : null}
    </div>
  )
}
