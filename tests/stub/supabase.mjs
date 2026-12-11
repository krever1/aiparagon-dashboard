// A stand-in for Supabase for the browser tests, with made-up accounts and rows. It never talks to the real project.
// Auth (GoTrue): password sign-in, refresh, the user check, sign-out and password reset.
// Data (PostgREST, /rest/v1): see rest.mjs; the starting rows are in fixtures.mjs.
// n8n (/webhook/*): the dashboard's webhooks, each checking the caller's token in the body's `auth` as the real ones do.
// doc-reader, fathom-proxy (status, list a page at a time, transcript, access, connect, disconnect), catalyst-emails,
// call-actions, slack-proxy and call-to-crm answer from fixtures.mjs or as the workflows would; the three stage runs (the
// full run, the custom run, Meeting Prep) answer started; the Intel Tracker's custom run (intel-run) answers with its
// run id and the names it tracks; any webhook can be given a canned answer.
// Test-only routes: GET /health, GET /__calls (requests seen, passwords left out), POST /__reset (calls, the account
// override, the rows, the documents and canned answers back to the start), POST /__as {email} (from now on /user
// answers as that account, to test a session that is not the team's), POST /__seed {table: rows[]} (a test's own rows),
// GET /__rows?table=<name>, POST /__recovery {email} (the session a password reset link carries), POST /__google
// {on, as, error: {error, code, description}} (Google sign-in: switched on, whose account comes back, or an error instead), POST /__docs {id: {kind, text} | {ok: false, message}} (documents doc-reader can read),
// POST /__hook {path, status, body} (a canned answer for /webhook/<path>), POST /__fathom {connected, hint, items?,
// transcripts?, ...} (the team's Fathom key as the Fathom proxy keeps it, and the first page of calls it lists and their
// transcripts when a test gives them), GET /__storage (the files kept; ?bucket=creatives or guide-files for those),
// POST /__storage {deny} (Storage turns signed-in teammates away, as before its rules for them were added).
// Storage (/storage/v1): an upload address signed for a signed-in session, the upload to it, public reads and removal,
// for the lead-files bucket, the ads' pictures (creatives) and guide-files (a Catalyst input's example file under
// catalyst/inputs/, a template document under sources/); it answers the browser's CORS checks. catalyst-proposal answers started;
// file-ingest reads a stored file and saves its text on the row as Lead File Text Ingest does (a file named "scan..."
// has none); hubspot-file-sync answers synced. e3-autofill fills New draft from what it is sent (Engine 3 · Auto-fill).
// notion-proxy (databases, add) answers from the databases it shares and keeps what it added (GET/POST /__notion);
// catalyst-hubspot-contact answers what HubSpot has for a contact (hubspotLive in fixtures.mjs).
// catalyst-meeting-prep with kind recap (Make a deliverable) checks its lead, stage and notes as the workflow does.
// asana-proxy (status, projects, users, tasks, create) answers as Integrations · Asana Proxy would: connected with a
// workspace, projects and people, or not connected yet; it keeps the tasks it made and can stop after so many (once, so
// Send the rest goes on): GET/POST /__asana.
// asana-oauth (start, status, token, disconnect) answers as Integrations · Asana Connect would (Connect with Asana):
// not connected until a suite says so; GET/POST /__asanaOwn (connected, name, token, life, setUp, off, starts, tokens).
// notion-oauth (start, status, disconnect) answers as Integrations · Notion Connect would (Connect with Notion): not
// connected until a suite says so; while connected, notion-proxy answers from the teammate's own databases (`dbs`), and
// `reconnect` makes its next answer the one for a connection that stopped working. GET/POST /__notionOwn.
// gcal-oauth (start, status, disconnect) and gcal-proxy (calendars, events, create, subscribe, remove, delete) answer as
// Integrations · Google Calendar Connect and Dashboard · Google Calendar Proxy would (the Calendar page): set up, not
// connected until a suite says so; while connected, the account's calendars and their events (made up, dated from now
// unless a suite gives its own). `reconnect` makes the next proxy answer the one for a login Google stopped taking,
// `failCal` a calendar Google cannot read; the proxy keeps what it was asked. GET/POST /__gcal.
import http from 'node:http'
import crypto from 'node:crypto'
import { createRest } from './rest.mjs'
import { fixtures, docs as docFixtures, fathomCalls, fathomOlderCalls, fathomTranscripts, hubspotEmails, hubspotLive } from './fixtures.mjs'

/** The text Engine 3 · Read a Link answers with (made up). */
const READ_TEXT =
  'Most new tools do not fail on the first day. They fail in week three, when the launch buzz fades and the tool meets the real work.\n\n' +
  'In the first two weeks someone watches every output and fixes the odd case by hand. Then the launch team goes back to its day job, ' +
  'nobody owns the workflow, and people quietly route around the tool.\n\n' +
  'The teams that get past week three name an owner, write down what happens when the tool is unsure, and pick the number that says it works.'

const PORT = Number(process.env.STUB_PORT || 54399)
const SECRET = 'stub-only-secret'
const PASSWORD = 'correct horse battery'
const USERS = {
  'qa.teammate@aiparagonconsulting.com': { id: '00000000-0000-4000-8000-0000000000a1', name: 'QA Teammate' },
  'outsider@example.org': { id: '00000000-0000-4000-8000-0000000000b2', name: 'Someone Else' },
}

let calls = []
// Google sign-in (Supabase's Google provider): switched on or not, whose Google account comes back, an error Google or
// Supabase sends back instead, and the codes handed out (code -> {email, challenge})
const GOOGLE = () => ({ on: true, as: 'qa.teammate@aiparagonconsulting.com', error: null, codes: {} })
let google = GOOGLE()
// passwords changed through the reset page (email -> password); the rest keep PASSWORD
let passwords = new Map()
let actAs = null
let docs = docFixtures()
let hooks = {}
// the team's Fathom key, as Dashboard · Fathom Proxy keeps it
const FATHOM = () => ({ connected: true, hint: 'ab12', updated_by: 'qa.teammate@aiparagonconsulting.com', updated_at: '2026-11-01T10:00:00Z' })
let fathom = FATHOM()
// Dashboard · Notion Proxy: the databases shared with the n8n connection, the entries added, and a stop after so many
// entries (once, so Send the rest goes on)
const NOTION = () => ({
  dbs: [
    { object: 'database', id: 'db-clients', title: [{ plain_text: 'Clients' }] },
    { object: 'database', id: 'db-tasks', title: [{ plain_text: 'Team tasks' }] },
  ],
  added: [],
  stopAfter: null,
})
let notion = NOTION()
// Integrations · Asana Proxy: whether n8n has an Asana login, its workspace, projects and people, the tasks made, and a
// stop after so many tasks (once)
const ASANA = () => ({
  connected: true,
  workspace: { gid: 'w1', name: 'AI Paragon' },
  projects: [
    { gid: 'p1', name: 'Client onboarding' },
    { gid: 'p2', name: 'Internal' },
  ],
  users: [
    { gid: 'u1', name: 'QA Teammate' },
    { gid: 'u2', name: 'Erica Example' },
  ],
  created: [],
  stopAfter: null,
})
let asana = ASANA()
const ASANA_OWN = () => ({ connected: false, name: 'Pat QA', token: 'own-qa-token-1', life: 3_600_000, setUp: true, off: false, starts: [], tokens: 0, disconnects: 0 })
let asanaOwn = ASANA_OWN()
const NOTION_OWN = () => ({
  connected: false,
  name: 'QA Workspace · Pat QA',
  since: 1796000000000,
  setUp: true,
  off: false,
  reconnect: false,
  dbs: [{ object: 'database', id: 'db-mine', title: [{ plain_text: 'My tasks' }] }],
  starts: [],
  disconnects: 0,
})
let notionOwn = NOTION_OWN()
const GCAL_BDAY = 'addressbook#contacts@group.v.calendar.google.com'
const GCAL = () => {
  const day = (n) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10)
  return {
    setUp: true,
    off: false,
    proxyOff: false,
    connected: false,
    account: 'pat.qa@gmail.com',
    since: 1796000000000,
    reconnect: false,
    failCal: null,
    calendars: [
      { id: 'pat.qa@gmail.com', name: 'Pat QA', color: '#9fe1e7', primary: true, role: 'owner', selected: true, tz: 'America/Los_Angeles', desc: '' },
      { id: GCAL_BDAY, name: 'Birthdays', color: '#16a765', primary: false, role: 'reader', selected: true, tz: '', desc: '' },
      { id: 'family@group.calendar.google.com', name: 'Family', color: '#f691b2', primary: false, role: 'owner', selected: false, tz: 'America/Los_Angeles', desc: '' },
      { id: 'cohort2020@group.calendar.google.com', name: '2020 Cohort Schedule', color: '#cd74e6', primary: false, role: 'reader', selected: true, tz: '', desc: '' },
      { id: 'en.usa#holiday@group.v.calendar.google.com', name: 'Holidays in United States', color: '#16a765', primary: false, role: 'reader', selected: false, tz: '', desc: '' },
    ],
    events: [
      { id: 'ev-standup', cal: 'pat.qa@gmail.com', title: 'Client call: Example Ridge', start: day(0) + 'T17:00:00Z', end: day(0) + 'T17:45:00Z', allDay: false, where: 'Zoom', link: 'https://www.google.com/calendar/event?eid=ev-standup', meet: '', busy: true },
      { id: 'ev-bday', cal: GCAL_BDAY, title: 'Sam’s birthday', start: day(0), end: day(1), allDay: true, where: '', link: '', meet: '', busy: false },
      { id: 'ev-family', cal: 'family@group.calendar.google.com', title: 'Family dinner', start: day(0) + 'T02:00:00Z', end: day(0) + 'T03:30:00Z', allDay: false, where: '', link: '', meet: '', busy: true },
      { id: 'ev-cohort', cal: 'cohort2020@group.calendar.google.com', title: 'Cohort session', start: day(0) + 'T19:00:00Z', end: day(0) + 'T20:00:00Z', allDay: false, where: '', link: '', meet: 'https://meet.google.com/abc-defg-hij', busy: true },
    ],
    starts: [],
    disconnects: 0,
    asked: [],
    made: [],
    added: [],
    removed: [],
    deleted: [],
  }
}
let gcal = GCAL()
const refresh = new Map() // refresh token -> email
// Storage: path -> {type, body (Buffer)}, lead-files in `store`, the ads' pictures (creatives) in `creatives`, the
// example files and template documents (guide-files) in `guides`; signed upload tokens -> bucket and path
let store = new Map()
let creatives = new Map()
let guides = new Map()
let signed = new Map()
const BUCKETS = '(lead-files|creatives|guide-files)'
const bucketOf = (b) => (b === 'creatives' ? creatives : b === 'guide-files' ? guides : store)
let denyStorage = false
const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET,POST,PUT,DELETE,OPTIONS',
  'access-control-allow-headers': 'authorization,apikey,content-type,x-upsert,cache-control,x-client-info',
}

const b64url = (b) => Buffer.from(b).toString('base64url')
function jwt(payload) {
  const head = b64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }))
  const body = b64url(JSON.stringify(payload))
  const sig = crypto.createHmac('sha256', SECRET).update(head + '.' + body).digest('base64url')
  return head + '.' + body + '.' + sig
}
function verify(token) {
  const [h, b, s] = String(token || '').split('.')
  if (!h || !b || !s) return null
  const want = crypto.createHmac('sha256', SECRET).update(h + '.' + b).digest('base64url')
  if (want !== s) return null
  const p = JSON.parse(Buffer.from(b, 'base64url').toString())
  return p.exp * 1000 > Date.now() ? p : null
}
function userJson(email) {
  const u = USERS[email]
  const now = new Date().toISOString()
  return {
    id: u.id, aud: 'authenticated', role: 'authenticated', email, phone: '',
    email_confirmed_at: now, confirmed_at: now, last_sign_in_at: now,
    app_metadata: { provider: 'email', providers: ['email'] }, user_metadata: { display_name: u.name },
    identities: [], created_at: now, updated_at: now, is_anonymous: false,
  }
}
function session(email) {
  const now = Math.floor(Date.now() / 1000)
  const u = USERS[email]
  const access_token = jwt({
    aud: 'authenticated', exp: now + 3600, iat: now, sub: u.id, email, role: 'authenticated', aal: 'aal1',
    session_id: crypto.randomUUID(), is_anonymous: false, user_metadata: { display_name: u.name }, app_metadata: { provider: 'email' },
  })
  const refresh_token = crypto.randomBytes(12).toString('hex')
  refresh.set(refresh_token, email)
  return { access_token, token_type: 'bearer', expires_in: 3600, expires_at: now + 3600, refresh_token, user: userJson(email) }
}

/** The caller's verified claims from `Authorization: Bearer <token>`, or null (the public key alone is not a session). */
function claimsOf(req) {
  return verify(String(req.headers.authorization || '').replace(/^Bearer\s+/i, ''))
}
const rest = createRest(fixtures, claimsOf)

function send(res, status, body, headers = {}) {
  res.writeHead(status, { 'content-type': 'application/json', ...headers })
  res.end(body === undefined ? '' : JSON.stringify(body))
}

/** Storage for the lead-files bucket, as the app and the browser use it. */
function storage(req, res, url, buf, body) {
  const p = decodeURIComponent(url.pathname.replace(/^\/storage\/v1\//, ''))
  if (req.method === 'OPTIONS') {
    res.writeHead(204, CORS)
    return res.end()
  }
  let m
  if (req.method === 'POST' && (m = p.match(new RegExp('^object/upload/sign/' + BUCKETS + '/(.+)$')))) {
    if (!claimsOf(req)) return send(res, 400, { statusCode: '403', error: 'Unauthorized', message: 'Invalid Compact JWS' }, CORS)
    // the creatives bucket takes the team's uploads under uploads/ only, as the project's rule does
    if (denyStorage || (m[1] === 'creatives' && !m[2].startsWith('uploads/'))) {
      return send(res, 400, { statusCode: '403', error: 'Unauthorized', message: 'new row violates row-level security policy' }, CORS)
    }
    const token = crypto.randomBytes(10).toString('hex')
    signed.set(token, m[1] + '/' + m[2])
    return send(res, 200, { url: '/object/upload/sign/' + m[1] + '/' + m[2] + '?token=' + token }, CORS)
  }
  if (req.method === 'PUT' && (m = p.match(new RegExp('^object/upload/sign/' + BUCKETS + '/(.+)$')))) {
    const token = url.searchParams.get('token')
    if (!token || signed.get(token) !== m[1] + '/' + m[2]) return send(res, 400, { statusCode: '400', error: 'InvalidSignature', message: 'The signature does not match' }, CORS)
    signed.delete(token)
    bucketOf(m[1]).set(m[2], { type: String(req.headers['content-type'] || 'application/octet-stream'), body: buf })
    return send(res, 200, { Key: m[1] + '/' + m[2] }, CORS)
  }
  if (req.method === 'GET' && (m = p.match(new RegExp('^object/public/' + BUCKETS + '/(.+)$')))) {
    const f = bucketOf(m[1]).get(m[2])
    if (!f) return send(res, 400, { statusCode: '404', error: 'not_found', message: 'Object not found' }, CORS)
    res.writeHead(200, { 'content-type': f.type, ...CORS })
    return res.end(f.body)
  }
  if (req.method === 'DELETE' && (p === 'object/lead-files' || p === 'object/guide-files')) {
    // without a rule for teammates, Storage removes nothing and says nothing
    if (!claimsOf(req) || denyStorage) return send(res, 200, [], CORS)
    const bucket = p.slice('object/'.length)
    const gone = (body.prefixes || []).filter((x) => bucketOf(bucket).delete(x)).map((name) => ({ name, bucket_id: bucket }))
    return send(res, 200, gone, CORS)
  }
  return send(res, 400, { statusCode: '404', error: 'not_found', message: 'stub: storage route not supported' }, CORS)
}

/** Lead File Text Ingest: the file's text on its row (a file named "scan..." has none, as an image-only PDF). */
function ingest(body) {
  const key = String(body.fileUrl || '').replace(/^.*\/object\/public\/lead-files\//, '')
  const f = store.get(decodeURIComponent(key))
  const scan = /scan/i.test(String(body.fileName || ''))
  const text = scan ? null : f ? f.body.toString('utf8').slice(0, 60000) : 'Text read from ' + body.fileName
  rest.patch(body.table === 'guide_files' ? 'guide_files' : 'lead_files', body.fileId, { file_text: text, indexed_at: new Date().toISOString() })
  return { ok: true, chars: text ? text.length : 0, extracted: !!text }
}
const fail = (res, status, code, msg) => send(res, status, { code: status, error_code: code, msg, error: code, error_description: msg })

http
  .createServer((req, res) => {
    const chunks = []
    req.on('data', (c) => chunks.push(c))
    req.on('end', () => {
      const buf = Buffer.concat(chunks)
      const url = new URL(req.url, 'http://stub')
      const binary = url.pathname.startsWith('/storage/v1/object/upload/sign/') && req.method === 'PUT'
      const raw = binary ? '' : buf.toString('utf8')
      let body = {}
      try { body = raw ? JSON.parse(raw) : {} } catch { body = {} }
      if (url.pathname === '/health') return send(res, 200, { ok: true })
      if (url.pathname === '/__calls') return send(res, 200, calls)
      if (url.pathname === '/__reset') {
        calls = []
        actAs = null
        rest.reset()
        docs = docFixtures()
        hooks = {}
        google = GOOGLE()
        fathom = FATHOM()
        notion = NOTION()
        asana = ASANA()
        asanaOwn = ASANA_OWN()
        notionOwn = NOTION_OWN()
        gcal = GCAL()
        store = new Map()
        signed = new Map()
        creatives = new Map()
        guides = new Map()
        denyStorage = false
        passwords = new Map()
        return send(res, 200, { ok: true })
      }
      if (url.pathname === '/__storage') {
        if (req.method === 'POST') {
          denyStorage = !!body.deny
          return send(res, 200, { ok: true })
        }
        const kept = bucketOf(url.searchParams.get('bucket') || 'lead-files')
        return send(res, 200, Object.fromEntries([...kept].map(([k, v]) => [k, { type: v.type, size: v.body.length }])))
      }
      if (url.pathname === '/__docs') { Object.assign(docs, body); return send(res, 200, { ok: true }) }
      if (url.pathname === '/__hook') { hooks[body.path] = { status: body.status || 200, body: body.body }; return send(res, 200, { ok: true }) }
      // a reset email's link: the session Supabase puts in the address it sends the browser to
      if (url.pathname === '/__recovery') return send(res, 200, session(String(body.email || '').toLowerCase()))
      if (url.pathname === '/__google') {
        if (req.method === 'POST') { google = { ...google, ...body }; return send(res, 200, { ok: true }) }
        return send(res, 200, google)
      }
      if (url.pathname === '/__as') { actAs = body.email || null; return send(res, 200, { ok: true }) }
      if (url.pathname === '/__fathom') { fathom = { ...body }; return send(res, 200, { ok: true }) }
      if (url.pathname === '/__notion') {
        if (req.method === 'POST') { notion = { ...notion, ...body }; return send(res, 200, { ok: true }) }
        return send(res, 200, notion)
      }
      if (url.pathname === '/__notionOwn') {
        if (req.method === 'POST') { notionOwn = { ...notionOwn, ...body }; return send(res, 200, { ok: true }) }
        return send(res, 200, notionOwn)
      }
      if (url.pathname === '/__gcal') {
        if (req.method === 'POST') { gcal = { ...gcal, ...body }; return send(res, 200, { ok: true }) }
        return send(res, 200, gcal)
      }
      if (url.pathname === '/__asanaOwn') {
        if (req.method === 'POST') { asanaOwn = { ...asanaOwn, ...body }; return send(res, 200, { ok: true }) }
        return send(res, 200, asanaOwn)
      }
      if (url.pathname === '/__asana') {
        if (req.method === 'POST') { asana = { ...asana, ...body }; return send(res, 200, { ok: true }) }
        return send(res, 200, asana)
      }
      if (url.pathname === '/__seed') { rest.seed(body); return send(res, 200, { ok: true }) }
      if (url.pathname === '/__rows') return send(res, 200, rest.dump(url.searchParams.get('table') || undefined))

      const seen = Array.isArray(body) ? body : { ...body }
      if (!Array.isArray(seen)) delete seen.password
      calls.push({ method: req.method, path: url.pathname, query: url.search, body: seen, ...(binary ? { size: buf.length, type: req.headers['content-type'] } : {}) })
      if (url.pathname.startsWith('/storage/v1/')) return storage(req, res, url, buf, body)

      if (req.method === 'GET' && url.pathname === '/auth/v1/settings') return send(res, 200, { external: { email: true, google: !!google.on }, disable_signup: false })
      // Supabase's Google sign-in: straight back to redirect_to with a code (PKCE), or with the error Google or Supabase sends
      if (req.method === 'GET' && url.pathname === '/auth/v1/authorize') {
        if (!google.on) return fail(res, 400, 'validation_failed', 'Unsupported provider: provider is not enabled')
        const to = new URL(url.searchParams.get('redirect_to') || 'http://localhost/')
        if (google.error) {
          to.searchParams.set('error', google.error.error || 'server_error')
          if (google.error.code) to.searchParams.set('error_code', google.error.code)
          to.searchParams.set('error_description', google.error.description || '')
        } else {
          const code = crypto.randomUUID()
          google.codes[code] = { email: google.as, challenge: url.searchParams.get('code_challenge'), method: url.searchParams.get('code_challenge_method') }
          to.searchParams.set('code', code)
        }
        res.writeHead(302, { location: to.toString() })
        return res.end()
      }
      if (req.method === 'POST' && url.pathname === '/auth/v1/token' && url.searchParams.get('grant_type') === 'pkce') {
        const c = google.codes[body.auth_code]
        if (!c) return fail(res, 400, 'flow_state_not_found', 'invalid flow state, no valid flow state found')
        delete google.codes[body.auth_code]
        const s256 = crypto.createHash('sha256').update(String(body.code_verifier || '')).digest('base64url')
        if (!c.challenge || (c.method === 's256' ? s256 : String(body.code_verifier || '')) !== c.challenge) return fail(res, 400, 'bad_code_verifier', 'code challenge does not match previously saved code verifier')
        return send(res, 200, session(c.email))
      }
      if (req.method === 'POST' && url.pathname === '/auth/v1/token') {
        const grant = url.searchParams.get('grant_type')
        if (grant === 'password') {
          const email = String(body.email || '').toLowerCase()
          if (!USERS[email] || body.password !== (passwords.get(email) ?? PASSWORD)) return fail(res, 400, 'invalid_credentials', 'Invalid login credentials')
          return send(res, 200, session(email))
        }
        if (grant === 'refresh_token') {
          const email = refresh.get(body.refresh_token)
          if (!email) return fail(res, 400, 'refresh_token_not_found', 'Invalid Refresh Token: Refresh Token Not Found')
          refresh.delete(body.refresh_token)
          return send(res, 200, session(email))
        }
        return fail(res, 400, 'unsupported_grant_type', 'Unsupported grant type')
      }
      if (req.method === 'GET' && url.pathname === '/auth/v1/user') {
        const claims = verify(String(req.headers.authorization || '').replace(/^Bearer\s+/i, ''))
        if (!claims) return fail(res, 401, 'bad_jwt', 'invalid JWT: unable to parse or verify signature')
        return send(res, 200, userJson(actAs || claims.email))
      }
      if (req.method === 'PUT' && url.pathname === '/auth/v1/user') {
        const claims = claimsOf(req)
        if (!claims) return fail(res, 401, 'bad_jwt', 'invalid JWT: unable to parse or verify signature')
        const email = actAs || claims.email
        if (typeof body.password === 'string') {
          if (body.password.length < 6) return fail(res, 422, 'weak_password', 'Password should be at least 6 characters.')
          if (body.password === (passwords.get(email) ?? PASSWORD)) return fail(res, 422, 'same_password', 'New password should be different from the old password.')
          passwords.set(email, body.password)
        }
        return send(res, 200, userJson(email))
      }
      if (req.method === 'POST' && url.pathname === '/auth/v1/logout') return send(res, 204)
      if (req.method === 'POST' && url.pathname === '/auth/v1/recover') return send(res, 200, {})
      if (url.pathname.startsWith('/rest/v1/')) return rest.handle(req, res, url, raw)
      if (req.method === 'POST' && url.pathname.startsWith('/webhook/')) {
        const name = url.pathname.slice('/webhook/'.length)
        // Check Dashboard User: the body's `auth` must be a signed-in session.
        if (!verify(body.auth)) return send(res, 401, { code: 'unauthorized', message: 'stub: the request carries no signed-in user' })
        const canned = hooks[name]
        if (canned) return send(res, canned.status, canned.body)
        if (name === 'doc-reader') {
          const d = docs[body.id]
          if (!d) return send(res, 200, { ok: false, message: 'Could not read that document.' })
          return send(res, 200, d.ok === false ? d : { ok: true, ...d })
        }
        if (name === 'fathom-proxy') {
          const off = { ok: false, code: 'not_connected', message: 'Fathom is not connected. Paste a Fathom API key to connect it.' }
          if (body.action === 'status') return send(res, 200, fathom.connected ? { ok: true, ...fathom } : { ok: true, connected: false })
          if (body.action === 'connect') {
            const key = String(body.key || '')
            if (key.startsWith('bad')) return send(res, 200, { ok: false, code: 'bad_key', message: 'Fathom did not accept that key.' })
            fathom = { connected: true, hint: key.slice(-4), updated_by: 'qa.teammate@aiparagonconsulting.com', updated_at: new Date().toISOString() }
            return send(res, 200, { ok: true, connected: true, hint: fathom.hint })
          }
          if (body.action === 'disconnect') {
            fathom = { connected: false }
            return send(res, 200, { ok: true, connected: false })
          }
          if (!fathom.connected) return send(res, 200, off)
          if (body.action === 'list') {
            if (body.cursor === 'page2') return send(res, 200, { ok: true, items: fathom.older ?? fathomOlderCalls(), next_cursor: null })
            // a test can give its own first page ({connected: true, items}), dated from now
            return send(res, 200, { ok: true, items: fathom.items ?? fathomCalls(), next_cursor: 'page2' })
          }
          if (body.action === 'transcript') {
            // a test can give transcripts of its own ({connected: true, transcripts: {id: lines}})
            const own = fathom.transcripts && fathom.transcripts[body.id]
            return send(res, 200, { ok: true, transcript: own || fathomTranscripts()[body.id] || [] })
          }
          if (body.action === 'access') {
            const access = Object.fromEntries((body.tokens || []).map((t) => [t, /TeamOnly/.test(t) ? 'team' : 'anyone']))
            return send(res, 200, { ok: true, access })
          }
          return send(res, 200, { ok: false, code: 'bad_action', message: 'stub: unknown action' })
        }
        // Dashboard · Notion Proxy: the databases shared with the connection, and an entry added by its title
        if (name === 'notion-proxy') {
          if (notionOwn.connected && notionOwn.reconnect) {
            notionOwn.reconnect = false
            notionOwn.connected = false
            return send(res, 200, { object: 'error', status: 401, code: 'notion_reconnect', message: 'Your Notion connection stopped working. Connect Notion again.' })
          }
          const dbs = notionOwn.connected ? notionOwn.dbs : notion.dbs
          if (body.action === 'databases') return send(res, 200, { results: dbs, ...(notionOwn.connected ? { via: 'own' } : {}) })
          if (body.action === 'add') {
            if (notion.stopAfter !== null && notion.added.length >= notion.stopAfter) {
              notion.stopAfter = null
              return send(res, 200, { object: 'error', message: 'Notion is busy right now.' })
            }
            if (!dbs.some((d) => d.id === body.id)) return send(res, 200, { object: 'error', message: 'That database is not shared.' })
            notion.added.push({ db: body.id, title: body.title })
            return send(res, 200, { results: [{ object: 'page', id: 'page-' + notion.added.length }] })
          }
          return send(res, 200, { object: 'error', message: 'stub: unknown action' })
        }
        // Integrations · Notion Connect: the teammate's own Notion (start gives Notion's sign-in; the proxy uses the login)
        if (name === 'notion-oauth') {
          if (notionOwn.off) return send(res, 404, { code: 404, message: 'The requested webhook is not registered.' })
          const a = String(body.action || '')
          if (a === 'start') {
            notionOwn.starts.push(String(body.return_to || ''))
            if (!notionOwn.setUp) return send(res, 200, { ok: false, code: 'not_set_up', message: 'Connect with Notion is not set up yet.' })
            return send(res, 200, { ok: true, url: 'https://api.notion.com/v1/oauth/authorize?client_id=qa&response_type=code&owner=user&state=qa' })
          }
          if (a === 'status') return send(res, 200, { ok: true, set_up: notionOwn.setUp, connected: notionOwn.connected, name: notionOwn.connected ? notionOwn.name : '', since: notionOwn.connected ? notionOwn.since : 0 })
          if (a === 'disconnect') { notionOwn.disconnects++; notionOwn.connected = false; return send(res, 200, { ok: true, connected: false }) }
          return send(res, 200, { ok: false, code: 'bad_request', message: 'Unknown action.' })
        }
        // Integrations · Google Calendar Connect: the teammate's own Google login (start gives Google's sign-in)
        if (name === 'gcal-oauth') {
          if (gcal.off) return send(res, 404, { code: 404, message: 'The requested webhook is not registered.' })
          const a = String(body.action || '')
          if (a === 'start') {
            gcal.starts.push(String(body.return_to || ''))
            if (!gcal.setUp) return send(res, 200, { ok: false, code: 'not_set_up', message: 'Connect Google Calendar is not set up yet.' })
            return send(res, 200, { ok: true, url: 'https://accounts.google.com/o/oauth2/v2/auth?client_id=qa&response_type=code&state=qa' })
          }
          if (a === 'status') return send(res, 200, { ok: true, set_up: gcal.setUp, connected: gcal.connected, name: gcal.connected ? gcal.account : '', since: gcal.connected ? gcal.since : 0 })
          if (a === 'disconnect') { gcal.disconnects++; gcal.connected = false; return send(res, 200, { ok: true, connected: false }) }
          return send(res, 200, { ok: false, code: 'bad_request', message: 'Unknown action.' })
        }
        // Dashboard · Google Calendar Proxy: the connected account's calendars and events, and changes to the list
        if (name === 'gcal-proxy') {
          if (gcal.proxyOff) return send(res, 404, { code: 404, message: 'The requested webhook is not registered.' })
          const a = String(body.action || '')
          const fail = (code, message) => send(res, 200, { ok: false, code, message })
          if (a === 'calendars' && !gcal.setUp) return send(res, 200, { ok: true, set_up: false, connected: false, account: '', since: 0, calendars: [] })
          if (a === 'calendars' && !gcal.connected) return send(res, 200, { ok: true, set_up: true, connected: false, account: '', since: 0, calendars: [] })
          if (!gcal.connected) return fail('not_connected', 'Connect Google Calendar first.')
          if (gcal.reconnect) {
            gcal.reconnect = false
            gcal.connected = false
            return fail('gcal_reconnect', 'Your Google Calendar connection stopped working. Connect Google Calendar again.')
          }
          if (a === 'calendars') return send(res, 200, { ok: true, set_up: true, connected: true, account: gcal.account, since: gcal.since, calendars: gcal.calendars })
          if (a === 'events') {
            const ids = Array.isArray(body.ids) ? body.ids.map(String) : []
            const from = Date.parse(body.from)
            const to = Date.parse(body.to)
            gcal.asked.push({ ids, from: body.from, to: body.to })
            if (!(to > from) || to - from > 70 * 86_400_000) return fail('bad_request', 'Pick a range of 70 days or less.')
            const at = (v, allDay) => Date.parse(allDay ? v + 'T00:00:00Z' : v)
            const events = gcal.events.filter((e) => ids.includes(e.cal) && e.cal !== gcal.failCal && at(e.start, e.allDay) < to && at(e.end, e.allDay) > from)
            const failed = gcal.failCal && ids.includes(gcal.failCal) ? [{ id: gcal.failCal, why: 'Not Found' }] : []
            return send(res, 200, { ok: true, events, failed })
          }
          if (a === 'create') {
            const n = String(body.name || '').trim()
            if (!n) return fail('bad_request', 'Give the calendar a name.')
            const c = { id: 'made' + (gcal.made.length + 1) + '@group.calendar.google.com', name: n, color: '#7bd148', primary: false, role: 'owner', selected: true, tz: String(body.timeZone || ''), desc: String(body.description || '') }
            gcal.made.push({ name: n, description: String(body.description || ''), timeZone: String(body.timeZone || '') })
            gcal.calendars.push(c)
            return send(res, 200, { ok: true, calendar: c })
          }
          const id = String(body.id || '')
          if (a === 'subscribe') {
            if (/^nope/.test(id)) return fail('not_found', 'Google has no calendar with that ID, or it isn’t shared with you.')
            const c = { id, name: id, color: '#a4bdfc', primary: false, role: 'reader', selected: true, tz: '', desc: '' }
            gcal.added.push(id)
            gcal.calendars = [...gcal.calendars.filter((x) => x.id !== id), c]
            return send(res, 200, { ok: true, calendar: c })
          }
          const c = gcal.calendars.find((x) => x.id === id)
          if (!c) return send(res, 200, { ok: true, gone: true })
          if (c.primary) return fail('primary', 'Your main calendar can’t be removed or deleted.')
          if (a === 'remove') {
            gcal.removed.push(id)
            gcal.calendars = gcal.calendars.filter((x) => x.id !== id)
            return send(res, 200, { ok: true })
          }
          if (a === 'delete') {
            if (c.role !== 'owner') return fail('not_owner', 'Only the calendar’s owner can delete it. Remove it from your list instead.')
            gcal.deleted.push(id)
            gcal.calendars = gcal.calendars.filter((x) => x.id !== id)
            return send(res, 200, { ok: true })
          }
          return fail('bad_request', 'Unknown action.')
        }
        // Integrations · Asana Connect: the teammate's own Asana (start gives Asana's sign-in, token an hour-long token)
        if (name === 'asana-oauth') {
          if (asanaOwn.off) return send(res, 404, { code: 404, message: 'The requested webhook is not registered.' })
          const a = String(body.action || '')
          if (a === 'start') {
            asanaOwn.starts.push(String(body.return_to || ''))
            if (!asanaOwn.setUp) return send(res, 200, { ok: false, code: 'not_set_up', message: 'Connect with Asana is not set up yet.' })
            return send(res, 200, { ok: true, url: 'https://app.asana.com/-/oauth_authorize?client_id=1&state=qa' })
          }
          if (a === 'status') return send(res, 200, { ok: true, set_up: asanaOwn.setUp, connected: asanaOwn.connected, name: asanaOwn.connected ? asanaOwn.name : '' })
          if (a === 'token') {
            asanaOwn.tokens++
            return send(res, 200, asanaOwn.connected ? { ok: true, connected: true, name: asanaOwn.name, token: asanaOwn.token, expires_at: Date.now() + asanaOwn.life } : { ok: true, connected: false })
          }
          if (a === 'disconnect') { asanaOwn.disconnects++; asanaOwn.connected = false; return send(res, 200, { ok: true, connected: false }) }
          return send(res, 200, { ok: false, code: 'bad_request', message: 'Unknown action.' })
        }
        // Integrations · Asana Proxy: not connected until n8n has an Asana login; a create makes each task in turn
        if (name === 'asana-proxy') {
          if (!asana.connected) return send(res, 200, { ok: false, code: 'not_connected', message: 'Asana is not connected in n8n yet.' })
          const ws = asana.workspace
          if (body.action === 'status') return send(res, 200, { ok: true, connected: true, name: 'QA Teammate', email: 'qa.teammate@aiparagonconsulting.com', workspaces: [ws] })
          if (body.action === 'projects') return send(res, 200, { ok: true, workspace: ws, projects: asana.projects })
          if (body.action === 'users') return send(res, 200, { ok: true, workspace: ws, users: asana.users })
          if (body.action === 'tasks') return send(res, 200, { ok: true, tasks: asana.created.filter((t) => t.project === body.project) })
          if (body.action === 'create') {
            if (!asana.projects.some((p) => p.gid === body.project)) return send(res, 200, { ok: false, code: 'asana_error', message: 'You don’t have access to that project in Asana.' })
            const created = []
            let failed = 0
            for (const t of Array.isArray(body.tasks) ? body.tasks : []) {
              if (asana.stopAfter !== null && asana.created.length >= asana.stopAfter) {
                asana.stopAfter = null
                failed++
                continue
              }
              const gid = 't' + (asana.created.length + 1)
              asana.created.push({ gid, project: body.project, name: t.text, notes: t.notes, due: t.due, assignee: t.assignee || body.assignee || '' })
              created.push({ gid, name: t.text, url: 'https://app.asana.com/0/' + body.project + '/' + gid })
            }
            if (!created.length) return send(res, 200, { ok: false, code: 'asana_error', message: 'Asana is busy right now.', created, failed })
            return send(res, 200, { ok: true, created, failed })
          }
          return send(res, 200, { ok: false, code: 'bad_action', message: 'stub: unknown action' })
        }
        // Dashboard · HubSpot Contact Proxy: the contact HubSpot has with that email right now (a test gives other answers
        // with stubHook)
        if (name === 'catalyst-hubspot-contact') {
          const e = String(body.email || '').trim().toLowerCase()
          const c = hubspotLive()[e]
          return send(res, 200, c ? { ok: true, found: true, id: c.id, contact: c.contact, at: new Date().toISOString() } : { ok: true, found: false, at: new Date().toISOString() })
        }
        // Meetings · Post-call Actions answers that it started; the test writes the row the workflow would save
        if (name === 'call-actions') return send(res, 200, { ok: true, started: true })
        // Catalyst · Client Proposal answers once its caller check passes; the test writes the row it would save
        if (name === 'catalyst-proposal') {
          if (!body.leadEmail) return send(res, 400, { ok: false, code: 'bad_request', message: 'stub: leadEmail is required' })
          return send(res, 200, { ok: true, started: true })
        }
        if (name === 'file-ingest') return send(res, 200, ingest(body))
        if (name === 'hubspot-file-sync') return send(res, 200, { synced: true, hubspotFileId: 'HF-1', noteId: 'N-1' })
        if (name === 'slack-proxy') {
          if (body.action === 'channels') {
            return send(res, 200, { ok: true, channels: [{ id: 'C1', name: 'new-leads', member: true }, { id: 'C2', name: 'random', member: false }] })
          }
          if (body.action === 'post') return send(res, 200, { ok: true, ts: '1.2' })
          return send(res, 200, { ok: false, message: 'stub: unknown action' })
        }
        if (name === 'call-to-crm') {
          const contacts = (body.emails || []).map((e) => ({ email: e, name: e === 'robin.sample@example.com' ? 'Robin Sample' : '' }))
          return send(res, 200, { ok: true, synced_at: '2026-11-05T12:00:00Z', engagement_id: 'E-1', contacts })
        }
        if (name === 'catalyst-emails') {
          const all = hubspotEmails()
          const items = (body.emails || []).flatMap((e) => all[String(e).toLowerCase()] || []).slice(0, body.limit || 8)
          return send(res, 200, { ok: true, items, total: items.length })
        }
        // Engine 3 · Intel Tracker: a custom run starts and says which names it tracks
        if (name === 'intel-run') {
          const names = (body.competitors || []).map((c) => c.name).filter(Boolean)
          return send(res, 200, { ok: true, run_id: 'agent1_custom_stub', tracking: names })
        }
        // Engine 3 · Ad Strategist: a run starts; Engine 3 · Advertiser Industries: names an industry for the advertisers
        // whose ads say what they sell (a test gives its own answer with /__hook)
        if (name === 'ad-strategist-run') return send(res, 200, { ok: true, run_id: 'agent2_stub' })
        // Engine 3 · Strategy Insights: a read started as insights_stub; the test writes the read (or the error row) n8n
        // would save under it, or gives another answer with stubHook
        if (name === 'e3-strategy-insights') return send(res, 200, { ok: true, started: true, run_id: 'insights_stub', counts: {} })
        // Engine 3 · Ad Results Sync: nothing connected yet (a test gives connected platforms, and the rows a sync updated, with stubHook)
        if (name === 'e3-ad-results') {
          return send(res, 200, body.action === 'sync' ? { ok: true, rows: 0 } : { ok: true, meta: { connected: false }, linkedin: { connected: false } })
        }
        // Engine 3 · Ad Upload Analyzer: reads an ad (an advertiser named "Unreadable…" cannot be read), or writes copy
        if (name === 'ad-upload' && body.mode === 'copy') {
          const n = Number(body.count) || 3
          const variants = Array.from({ length: n }, (_, i) => ({
            angle: ['Time back', 'Proof', 'Simple start', 'Risk', 'Speed'][i % 5],
            hook: 'Stub hook ' + (i + 1) + ' for ' + (body.offer?.name || 'the offer'),
            primary_text: 'Stub primary text ' + (i + 1) + '.',
            headline: 'Stub headline ' + (i + 1),
            cta: 'Book a call',
            image_direction: 'A clear desk',
            pattern_borrowed: 'Proof first',
          }))
          return send(res, 200, { ok: true, variants, takeaways: ['Lead with the result'], guideline_notes: ['Kept to plain words', 'No promises of results'] })
        }
        if (name === 'ad-upload') {
          if (/^unreadable/i.test(String(body.advertiser || ''))) return send(res, 200, { ok: false, error: 'The analyzer could not read this ad.' })
          const imgs = Array.isArray(body.images) ? body.images : []
          return send(res, 200, {
            ok: true,
            analysis: {
              hook: body.copy ? String(body.copy).split('\n')[0] : 'Hook read from the screenshot',
              body: body.copy || 'Body read from the screenshot.',
              cta: 'Learn more',
              copy_formula: 'Problem -> Proof -> Offer',
              offer_inferred: 'Free audit',
              price_point_inferred: 0,
              funnel_stage: 'mof',
              format: imgs.length > 1 ? 'carousel' : imgs.length ? 'static_image' : 'text',
              extracted_patterns: ['Proof first: a client result'],
              visual: { visual_hook: 'A checklist on a desk', text_on_image: 'Free audit' },
              takeaways: ['Opens with a result', 'Names the offer'],
              confidence: 0.8,
            },
          })
        }
        // Engine 3 · Custom Ad Strategy: answers with the brief it would save (a test writes the rows it would save)
        if (name === 'ad-brief') {
          return send(res, 200, { ok: true, run_id: 'agent2_custom_stub', brief: { differentiation_angle: 'Proof you can check in a week.', winning_hooks: ['Your week back', 'Proof first'] } })
        }
        // Low-Ticket Ads Content Agent: answers that it started
        if (name === 'e3-low-ticket-run') return send(res, 200, { ok: true, started: true })
        if (name === 'e3-ad-industries') return send(res, 200, { ok: true, industries: {} })
        // Engine 3 · Content from Source answers at once (Respond Started) and writes the draft later
        if (name === 'e3-content-run') return send(res, 200, { ok: true, queued: true })
        // Engine 3 · Read a Link: a page's text, and YouTube turned away as it is (a test gives other answers with stubHook)
        if (name === 'e3-read-link') {
          const u = String(body.url || '').trim()
          if (/youtu\.?be/.test(u)) return send(res, 200, { ok: false, code: 'youtube_blocked', message: 'YouTube did not share the captions.', title: 'A video' })
          const url = /^https?:\/\//.test(u) ? u : 'https://' + u
          const text = READ_TEXT
          return send(res, 200, { ok: true, kind: 'article', url, host: url.replace(/^https?:\/\//, '').split('/')[0], title: 'The week-three slump', text, words: text.split(/\s+/).length, cut: false })
        }
        // Engine 3 · Auto-fill: fills the form from what it is sent, as the workflow answers: the first voice, the second call to
        // action and the first simple shape; an idea (or the team's own idea kept), else a library piece of 300 characters or more
        // when the form has no material (a test gives other answers with stubHook)
        if (name === 'e3-autofill') {
          const ty = body.typed || {}
          const O = body.options || {}
          const pick = (k, i) => (Array.isArray(O[k]) && O[k].length ? O[k][Math.min(i, O[k].length - 1)].value : undefined)
          const at = (table, run) => (rest.dump(table).find((r) => r.run_id === run) || {}).created_at || null
          const used = {
            ad_brief: body.brief_run ? { run_id: body.brief_run, created_at: at('creative_briefs', body.brief_run) } : null,
            organic_brief: body.organic_run ? { run_id: body.organic_run, created_at: at('agent_outputs', body.organic_run) } : null,
            lead: body.format === 'ad' ? 'ad' : 'organic',
          }
          const filled = { voice: pick('voice', 0), cta: pick('cta', 1), structure: pick('structure', 1) }
          const why = {
            voice: 'Your saved voice keeps it sounding like you.',
            cta: 'The brief says buyers want a small first step.',
            structure: 'The brief found that problem-first posts land.',
          }
          if (body.start === 'idea') {
            filled.thesis =
              ty.thesis ||
              'We think most firms start with the tool. They should start with one meeting type, because the brief shows buyers asking where to begin before they ask what to buy.'
            filled.audience = 'Founders of small advisory firms'
            filled.pain = 'Too many tools and no clear first step'
            if (!ty.thesis) why.thesis = 'The brief’s top finding: buyers ask where to begin.'
          } else {
            if (!ty.text) {
              const piece = rest.dump('content_pieces').find((p) => p.status !== 'archived' && String(p.body || '').length >= 300)
              if (!piece) {
                return send(res, 200, {
                  ok: false,
                  code: 'no_material',
                  message: 'There is nothing of yours to repurpose yet. Add a source on this page or a file in Files, or switch to Describe a new idea.',
                })
              }
              filled.source = { kind: 'piece', id: piece.id, title: piece.title }
              why.pick = 'It answers the question the brief says buyers ask most.'
            }
            filled.takeaway = ty.take || 'Start with one meeting type, not the tool.'
            if (!ty.take) why.takeaway = 'The brief says buyers want a first step they can take this week.'
          }
          return send(res, 200, { ok: true, page: 'ct', format: body.format, start: body.start, filled, why, based_on: 'Buyers ask where to begin before what to buy', used, flags: [], model: 'stub' })
        }
        // Catalyst · Meeting Prep's recap (Canvas · Make a deliverable): as the workflow, 400 without a lead or a stage,
        // for the placeholder email, or with no notes to write from; else started
        if (name === 'catalyst-meeting-prep' && body.kind === 'recap') {
          const lead = String(body.leadEmail || '').toLowerCase()
          if (!lead || !body.stage) return send(res, 400, { ok: false, message: 'stub: a recap needs a lead and a stage' })
          if (lead === 'contact@deltaadvisory.com') return send(res, 400, { ok: false, message: 'stub: not for the placeholder email' })
          if (!String(body.transcript || '').trim()) return send(res, 400, { ok: false, message: 'stub: no notes, no recap' })
          return send(res, 200, { ok: true, started: true, kind: 'recap' })
        }
        if (['870a1ffa-cbc6-4085-894a-6f3bc90a40f2', 'e1-custom-run-erica', 'catalyst-meeting-prep'].includes(name)) {
          return send(res, 200, { ok: true, started: true })
        }
        return send(res, 404, { code: 404, message: 'stub: the requested webhook "' + name + '" is not registered.' })
      }
      return fail(res, 404, 'not_found', 'Not found in the stub: ' + req.method + ' ' + url.pathname)
    })
  })
  .listen(PORT, '127.0.0.1', () => console.log('supabase stub on ' + PORT))
