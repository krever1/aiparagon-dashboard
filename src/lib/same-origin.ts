/**
 * A write that comes through a Route Handler is taken only from this app's own pages: a browser says where a POST comes
 * from (Origin), and it has to be this host. Server Actions check this themselves; Route Handlers do not.
 */
export function sameOrigin(req: Request): boolean {
  const origin = req.headers.get('origin')
  const site = req.headers.get('sec-fetch-site')
  if (site && site !== 'same-origin') return false
  if (!origin) return !!site
  const host = req.headers.get('x-forwarded-host') ?? req.headers.get('host')
  try {
    return !!host && new URL(origin).host === host
  } catch {
    return false
  }
}
