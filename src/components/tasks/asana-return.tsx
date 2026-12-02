'use client'

import { useEffect } from 'react'
import { toast } from '@/components/ui/toast'
import { ensureOwn, ownSnap } from '@/lib/asana-oauth'

// Back from Asana's sign-in in the same tab (a browser that blocks windows, v167): the return page sends the tab back to
// the page it came from with ?ap_oauth=asana&ok=1 (or an error). The words come out of the address at once, and the
// teammate's own token is fetched to say who is connected.
const ERR: Record<string, string> = {
  denied: 'You chose not to connect Asana. Nothing was changed.',
  expired: 'That Asana sign-in took too long or was already used. Click Connect with Asana to try again.',
  not_set_up: 'Connect with Asana isn’t set up yet.',
}

export function AsanaReturn() {
  useEffect(() => {
    const q = new URLSearchParams(window.location.search)
    if (q.get('ap_oauth') !== 'asana') return
    const ok = q.get('ok') === '1'
    const err = String(q.get('error') || '').replace(/[^a-z_]/g, '')
    for (const k of ['ap_oauth', 'provider', 'ok', 'error', 'why']) q.delete(k)
    const s = q.toString()
    window.history.replaceState(null, '', window.location.pathname + (s ? '?' + s : '') + window.location.hash)
    if (ok) {
      void ensureOwn(true).then(() => {
        const o = ownSnap()
        toast(o.conn ? 'Asana connected as ' + (o.name || 'you') + '.' : 'Asana didn’t finish connecting. Try Connect with Asana again.', o.conn ? 'ok' : 'warn')
      })
    } else toast(ERR[err] || 'Asana didn’t finish connecting. Try Connect with Asana again.', 'warn')
  }, [])
  return null
}
