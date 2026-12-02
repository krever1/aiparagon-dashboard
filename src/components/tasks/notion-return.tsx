'use client'

import { useEffect } from 'react'
import { notionOauth } from '@/app/(app)/tasks/notion-oauth-actions'
import { NOTION_ERR } from '@/components/tasks/notion-connect'
import { toast } from '@/components/ui/toast'

// Back from Notion's sign-in in the same tab (a browser that blocks windows, v168): the return page sends the tab back to
// the page it came from with ?ap_oauth=notion&ok=1 (or an error). The words come out of the address at once, and n8n is
// asked who is connected.
export function NotionReturn() {
  useEffect(() => {
    const q = new URLSearchParams(window.location.search)
    if (q.get('ap_oauth') !== 'notion') return
    const ok = q.get('ok') === '1'
    const err = String(q.get('error') || '').replace(/[^a-z_]/g, '')
    for (const k of ['ap_oauth', 'provider', 'ok', 'error', 'why']) q.delete(k)
    const s = q.toString()
    window.history.replaceState(null, '', window.location.pathname + (s ? '?' + s : '') + window.location.hash)
    if (ok) {
      void notionOauth('status').then((r) => {
        const on = r.ok && r.connected
        toast(on ? 'Notion connected to ' + (r.name || 'your workspace') + '.' : 'Notion didn’t finish connecting. Try Connect with Notion again.', on ? 'ok' : 'warn')
      })
    } else toast(NOTION_ERR[err] || 'Notion didn’t finish connecting. Try Connect with Notion again.', 'warn')
  }, [])
  return null
}
