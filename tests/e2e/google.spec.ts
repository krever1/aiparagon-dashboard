import { expect, test } from '@playwright/test'
import { OUTSIDER, STUB, TEAM, serveLogo, stubCalls, stubReset } from './helpers'

// Continue with Google (Dec 8): Supabase's Google sign-in, answered by the stand-in (its authorize sends the browser
// straight back with a code, or with the error Google would send). Nothing reaches Google or Supabase.
async function google(state: Record<string, unknown>) {
  await fetch(STUB + '/__google', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(state) })
}

test.beforeEach(async ({ page }) => {
  await stubReset()
  await serveLogo(page)
})

test('the sign-in form is one a password manager can read', async ({ page }) => {
  await page.goto('/login')
  const email = page.getByLabel('Work email')
  await expect(email).toHaveAttribute('autocomplete', 'username')
  await expect(email).toHaveAttribute('name', 'email')
  await expect(page.getByLabel('Password')).toHaveAttribute('autocomplete', 'current-password')
  await expect(page.locator('form', { has: email })).toHaveAttribute('method', 'post')
})

test('Continue with Google signs a teammate in and opens the page asked for', async ({ page }) => {
  await page.goto('/lead-pipeline')
  await expect(page).toHaveURL(/\/login\?next=%2Flead-pipeline$/)
  await page.getByRole('button', { name: 'Continue with Google' }).click()
  await expect(page).toHaveURL(/\/lead-pipeline$/)
  await expect(page.getByRole('heading', { level: 1, name: 'Lead pipeline' })).toBeVisible()
  const calls = await stubCalls()
  const authorize = calls.find((c) => c.path === '/auth/v1/authorize')
  const q = new URLSearchParams(authorize?.query ?? '')
  expect(q.get('provider')).toBe('google')
  expect(q.get('prompt')).toBe('select_account')
  expect(q.get('code_challenge_method')).toBe('s256')
  expect(new URL(q.get('redirect_to') ?? '').pathname).toBe('/auth/callback')
  expect(new URL(q.get('redirect_to') ?? '').searchParams.get('next')).toBe('/lead-pipeline')
  // the code was swapped with this browser's verifier (the stand-in checks it against the challenge)
  expect(calls.some((c) => c.path === '/auth/v1/token' && /grant_type=pkce/.test(c.query))).toBe(true)
  await page.reload()
  await expect(page.getByRole('heading', { level: 1, name: 'Lead pipeline' })).toBeVisible()
})

test('a Google account outside the team is signed out and told why', async ({ page }) => {
  await google({ as: OUTSIDER })
  await page.goto('/login')
  await page.getByRole('button', { name: 'Continue with Google' }).click()
  await expect(page).toHaveURL(/\/login\?denied=1$/)
  await expect(page.locator('form').getByRole('alert')).toContainText('This workspace is for the AI Paragon team.')
  await page.goto('/today')
  await expect(page).toHaveURL(/\/login\?next=%2Ftoday$/)
})

for (const [label, error, says] of [
  ['cancelled at Google', { error: 'access_denied', description: 'The user denied the request' }, 'Google sign-in was cancelled.'],
  ['a new account outside the team, refused by the database', { error: 'server_error', code: 'unexpected_failure', description: 'Database error saving new user' }, 'Google sign-in is for @aiparagonconsulting.com accounts. Pick your work account.'],
  ['anything else', { error: 'server_error', description: 'Something odd' }, 'Google sign-in didn’t work. Try again, or sign in with your email and password.'],
] as const) {
  test(`an error back from Google: ${label}`, async ({ page }) => {
    await google({ error })
    await page.goto('/login?next=%2Fcalls')
    await page.getByRole('button', { name: 'Continue with Google' }).click()
    await expect(page.locator('form').getByRole('alert')).toHaveText(says)
    await expect(page).toHaveURL(/\/login\?google=\w+&next=%2Fcalls$/)
  })
}

test('switched off in Supabase: said, and the browser goes nowhere', async ({ page }) => {
  await google({ on: false })
  await page.goto('/login')
  await page.getByRole('button', { name: 'Continue with Google' }).click()
  await expect(page.locator('form').getByRole('alert')).toHaveText('Google sign-in isn’t switched on yet. Sign in with your email and password for now.')
  await expect(page).toHaveURL(/\/login$/)
  expect((await stubCalls()).some((c) => c.path === '/auth/v1/authorize')).toBe(false)
})

test('a code opened without this browser\'s verifier signs nobody in', async ({ page }) => {
  await page.goto('/auth/callback?code=made-up&next=%2Ftoday')
  await expect(page).toHaveURL(/\/login\?google=expired&next=%2Ftoday$/)
  await expect(page.locator('form').getByRole('alert')).toHaveText('That Google sign-in took too long or was opened in another browser. Try again.')
})

test('the password still works next to it', async ({ page }) => {
  await page.goto('/login')
  await page.getByLabel('Work email').fill(TEAM.email)
  await page.getByLabel('Password').fill('correct horse battery')
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page).toHaveURL(/\/today$/)
})

test('on a phone the button fits', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 760 })
  await page.goto('/login')
  const box = await page.getByRole('button', { name: 'Continue with Google' }).boundingBox()
  expect(box && box.x >= 0 && box.x + box.width <= 375).toBe(true)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375)
})
