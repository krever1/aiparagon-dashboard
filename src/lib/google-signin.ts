import { TEAM_EMAIL_DOMAIN } from '@/lib/config'

/** What the sign-in page says for each way Google sign-in can come back (the `google` word in its address). */
export const GOOGLE_SAYS: Record<string, string> = {
  off: 'Google sign-in isn’t switched on yet. Sign in with your email and password for now.',
  cancelled: 'Google sign-in was cancelled.',
  team: `Google sign-in is for @${TEAM_EMAIL_DOMAIN} accounts. Pick your work account.`,
  expired: 'That Google sign-in took too long or was opened in another browser. Try again.',
  failed: 'Google sign-in didn’t work. Try again, or sign in with your email and password.',
}

/** The word for an error Supabase or Google sent back to /auth/callback. */
export function googleErrorWord(error: string, description: string): string {
  const e = (error + ' ' + description).toLowerCase()
  if (/access_denied|denied|cancel/.test(e)) return 'cancelled'
  if (/database error saving new user|signups? not allowed|aiparagonconsulting/.test(e)) return 'team'
  if (/provider is not enabled|unsupported provider/.test(e)) return 'off'
  if (/flow.state|code.verifier|code.challenge|expired/.test(e)) return 'expired'
  return 'failed'
}
