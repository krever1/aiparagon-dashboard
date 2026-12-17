'use client'

import { useRouter } from 'next/navigation'
import { fathomOauth } from '@/app/(app)/calls/fathom-oauth-actions'
import { Dialog } from '@/components/ui/dialog'
import { type OwnApp, OwnConnect, ownErrors, useOwnReturn } from '@/components/ui/own-connect'

// Connect with Fathom (v172): each teammate's own Fathom, read through n8n's Dashboard · Fathom Proxy (via 'own'), else
// the team's API key. The window and the wait are the shared OwnConnect.

export const FATHOM_APP: OwnApp = {
  key: 'fathom',
  name: 'Fathom',
  allow: 'Allow',
  mark: (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="h-5 w-5 shrink-0">
      <rect x="2.5" y="2.5" width="19" height="19" rx="5" fill="#5b45d6" />
      <path d="M8.5 17V7h7M8.5 12h5.5" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  ),
  how: (
    <>
      Fathom’s sign-in opens in a new window. Sign in if it asks, then click <b>Allow</b>. It’s your own Fathom, kept in the team’s n8n, and the dashboard only reads
      your calls.
    </>
  ),
  err: ownErrors('Fathom', 'The team’s Fathom key still works for now.'),
  oauth: fathomOauth,
}

export function FathomConnect({ onConnected }: { onConnected?: (name: string) => void }) {
  const router = useRouter()
  return (
    <OwnConnect
      app={FATHOM_APP}
      onConnected={(name) => {
        router.refresh()
        onConnected?.(name)
      }}
    />
  )
}

/** Connect your own Fathom, from the Calls page when it reads the team's key. */
export function FathomOwnDialog({ onClose }: { onClose: () => void }) {
  return (
    <Dialog open onClose={onClose} title="Connect Fathom" width={560}>
      <p className="mb-3 text-[14.5px] text-ink-2">See your own Fathom recordings on Calls, Tasks and Today, on any computer you sign in on.</p>
      <FathomConnect onConnected={onClose} />
    </Dialog>
  )
}

/** Back from Fathom's sign-in in the same tab. */
export function FathomReturn() {
  const router = useRouter()
  // the page read the team's calls before the return: read them again with the new login
  useOwnReturn(FATHOM_APP, () => router.refresh())
  return null
}
