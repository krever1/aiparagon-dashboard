'use client'

import { useActionState, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { LEGACY_DASHBOARD_URL, NOT_SET_UP, TEAM_EMAIL_DOMAIN, supabaseConfigured } from '@/lib/config'
import { GOOGLE_SAYS } from '@/lib/google-signin'
import { type AuthState, sendReset, signIn, signInWithGoogle } from './actions'

const field =
  'w-full rounded-sm border border-line-2 bg-panel px-3 py-2.5 text-[15px] text-ink placeholder:text-ink-3 focus:border-accent focus:outline-none'
const label = 'mb-1.5 block text-[13px] font-semibold text-ink-2'

export function LoginForm() {
  const params = useSearchParams()
  const next = params.get('next') ?? ''
  const denied = params.get('denied') === '1'
  const [email, setEmail] = useState('')
  const [signInState, signInAction, signingIn] = useActionState<AuthState, FormData>(signIn, {})
  const [resetState, resetAction, resetting] = useActionState<AuthState, FormData>(sendReset, {})
  const [googleState, googleAction, googling] = useActionState<AuthState, FormData>(signInWithGoogle, {})
  const googleWord = params.get('google') ?? ''

  // The settings are built into the page, so a deployment without them says so before anyone tries.
  const error =
    signInState.error ||
    resetState.error ||
    googleState.error ||
    (GOOGLE_SAYS[googleWord] ?? '') ||
    (supabaseConfigured() ? '' : NOT_SET_UP) ||
    (denied ? `This workspace is for the AI Paragon team. Sign in with your @${TEAM_EMAIL_DOMAIN} account.` : '')
  const ok = !signInState.error ? resetState.ok : ''

  return (
    <div className="w-full max-w-[380px]">
      {/* method post and the email as the username: what password managers look for to save and fill this sign-in */}
      <form action={signInAction} method="post" noValidate>
      <h2 className="font-display text-[30px] font-semibold leading-tight text-ink">Welcome back</h2>
      <p className="mb-5 mt-1.5 text-[14px] text-ink-2">Sign in with your AI Paragon account.</p>

      <div aria-live="polite" className="mb-4 empty:hidden">
        {error ? (
          <p role="alert" className="rounded-sm border border-bad/30 bg-bad-soft px-3 py-2 text-[14px] text-bad">
            {error}
          </p>
        ) : ok ? (
          <p role="status" className="rounded-sm border border-good/30 bg-good-soft px-3 py-2 text-[14px] text-good">
            {ok}
          </p>
        ) : null}
      </div>

      <input type="hidden" name="next" value={next} />
      <label htmlFor="email" className={label}>
        Work email
      </label>
      <input
        id="email"
        name="email"
        type="email"
        autoComplete="username"
        placeholder={`you@${TEAM_EMAIL_DOMAIN}`}
        className={field + ' mb-4'}
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        required
      />
      <label htmlFor="password" className={label}>
        Password
      </label>
      <input id="password" name="password" type="password" autoComplete="current-password" className={field + ' mb-6'} required />

      <button
        type="submit"
        disabled={signingIn}
        className="w-full rounded-sm bg-action px-4 py-3 text-[15px] font-semibold text-action-ink transition-colors hover:bg-action-hover disabled:opacity-60"
      >
        {signingIn ? 'Signing in…' : 'Sign in'}
      </button>
      <button
        type="submit"
        formAction={resetAction}
        formNoValidate
        disabled={resetting}
        className="mt-3 block text-[14px] font-medium text-accent-text underline-offset-2 hover:underline disabled:opacity-60"
      >
        Forgot your password?
      </button>
      </form>

      <form action={googleAction}>
        <input type="hidden" name="next" value={next} />
        <div className="my-5 flex items-center gap-3 text-[12.5px] text-ink-3" aria-hidden="true">
          <span className="h-px flex-1 bg-line" />
          or
          <span className="h-px flex-1 bg-line" />
        </div>
        <button
          type="submit"
          disabled={googling}
          className="flex w-full items-center justify-center gap-2.5 rounded-sm border border-line-2 bg-panel px-4 py-3 text-[15px] font-semibold text-ink transition-colors hover:bg-sunk disabled:opacity-60"
        >
          <GoogleMark />
          {googling ? 'Opening Google…' : 'Continue with Google'}
        </button>
      </form>

      <p className="mt-6 text-[13px] text-ink-3">
        Accounts are limited to <b className="text-ink-2">@{TEAM_EMAIL_DOMAIN}</b> addresses. New to the team?{' '}
        <a className="font-medium text-accent-text underline-offset-2 hover:underline" href={`${LEGACY_DASHBOARD_URL}/login`}>
          Create your account in the current dashboard
        </a>
        .
      </p>
    </div>
  )
}

/** Google's G, in its own colours. */
function GoogleMark() {
  return (
    <svg viewBox="0 0 18 18" width="18" height="18" aria-hidden="true" focusable="false" className="shrink-0">
      <path fill="#4285F4" d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.92c1.7-1.57 2.68-3.88 2.68-6.62z" />
      <path fill="#34A853" d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.92-2.26c-.8.54-1.84.86-3.04.86-2.34 0-4.32-1.58-5.03-3.7H.96v2.33A9 9 0 0 0 9 18z" />
      <path fill="#FBBC05" d="M3.97 10.72A5.4 5.4 0 0 1 3.68 9c0-.6.1-1.18.29-1.72V4.95H.96A9 9 0 0 0 0 9c0 1.45.35 2.83.96 4.05l3.01-2.33z" />
      <path fill="#EA4335" d="M9 3.58c1.32 0 2.5.45 3.44 1.35l2.58-2.58A9 9 0 0 0 9 0 9 9 0 0 0 .96 4.95l3.01 2.33C4.68 5.16 6.66 3.58 9 3.58z" />
    </svg>
  )
}
