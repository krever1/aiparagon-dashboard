# AI Paragon internal dashboard (Next.js)

Brief for Claude sessions in this repo. Last reviewed 2026-12-02.

## What this is
The AI Paragon Consulting Group team workspace: Touchpoint (home and tasks), Catalyst (clients and meetings),
Canvas (client deliverables), Pipeline (content and ads), Atlas (knowledge and files) and Settings. It is being
rebuilt here, in Next.js, from the single-file dashboard in krever1/aiparagon (`new-aiparagon-dashboard.html`, live at
aiparagon.vercel.app/dashboard). Both apps use the same Supabase project and n8n workflows, so they run side by side
until every page has moved; then aiparagon.vercel.app/dashboard forwards here.

One repo per project (Kser, Nov 9): this repo is the internal dashboard only. The other projects (care portal, voice
agent Command Center, Advisory demo, website builder) stay in krever1/aiparagon until they get their own repos.

## Where it stands (as of 2026-12-02)
- Phase 1 (Nov 9, on `dev`): sign-in (Supabase Auth, team accounts only), the sidebar by product, the top bar, and
  every current page address. A page not ported yet opens a card that links to it in the current dashboard.
- Catalyst, in four parts (agreed with Kser Nov 9): 1. reading (the Overview, the Lead pipeline board and list, a lead's
  page); 2. acting (moving cards, the run question, stage runs through n8n, run tracking, New run); 3. HubSpot contacts
  and Calls, with a lead's Calls tab; 4. the client proposal (view, edit, print, write), the meeting prep charts, What
  should change?, file uploads. `dev` goes to `main` once parts 1 and 2 are in, so production never has a board that
  cannot run anything.
- Part 1 (Nov 9, branch `catalyst/pipeline-read`) and part 2 (Nov 9, branch `catalyst/pipeline-runs`, on top of part
  1): see Catalyst below. Merged into `dev` (PR #2) and released to production on Nov 10 (PR #3, `dev` into `main`).
- Part 3 (Nov 10, branch `catalyst/hubspot-calls`): HubSpot contacts, Calls and a lead's Calls tab. Merged into `dev`
  (PR #4) and released to production on Nov 10 (PR #5). See Catalyst below.
- Part 4 (Nov 10, branch `catalyst/proposal-files`): What should change? on a lead's documents, the client proposal
  (write, read, edit, Save as PDF), the charts in the proposal and the meeting prep, and file uploads on a lead's Files
  tab. The Storage rules uploads need were added on Nov 10 (see Gotchas). Merged into `dev` (PR #6) and released to
  production on Nov 10 (PR #7). See Catalyst below.
- Not ported from a lead's page, on purpose: comments on a document (only in Full text there; six ever, all resolved)
  and the Edit lead panel (broken in the current dashboard: it saves a column e1_leads does not have).
- Touchpoint, in three parts (Nov 11): 1. Tasks; 2. Approvals; 3. Today, which reads Approvals' list for Needs you.
  Part 1 (Nov 11, branch `touchpoint/tasks`, PR #8 into `dev`): the post-call to-dos. Part 2 (Nov 11, branch
  `touchpoint/approvals`, on top of part 1, PR #9): Approvals, in pieces: A, the briefs and the Intel Tracker's replies,
  and B, ad images waiting for a decision, content drafts and failed requests (both done); C, leads and comments (Nov
  11, in the finishing PR below). `dev` goes to `main` only once Approvals lists every kind the current page does, so
  production never shows fewer things waiting. Part 3 (Nov 11, branch `touchpoint/today`, on top of part 2): Today:
  the hello line, the Catalyst card (new clients from HubSpot, new transcripts), Needs you, Quick start, Your
  workspace, Recent runs and Latest sign-ups. The finishing PR (Nov 11, branch `touchpoint/finish`, on top of part 3;
  Kser: "fix the 3"): Approvals' leads and comments, the Catalyst line by the same rule, and Take the tour on Today.
  With it Approvals lists every kind the current page does. See Touchpoint below.
- Pipeline, in five parts (agreed Nov 11): 1. reading the market (the Intel Tracker, the Market Intelligence Briefs,
  the Overview); 2. ads (the Ad Strategist, Runs & uploads, the upload, build-a-brief and ad copy windows, the brief
  editor); 3. results (Ad Testing, Landing pages); 4. Content Transformation, with the creation kit it shares; 5.
  Marketing Generation. Part 1 comes as two PRs: 1a the Intel Tracker (Nov 11, branch `pipeline/intel-tracker`, on top
  of the finishing PR, PR #12), 1b the Overview and the Market Intelligence Briefs (Nov 11, branch
  `pipeline/briefs-overview`, on top of 1a, PR #13). With 1b, part 1 is done. Part 2 comes as three PRs: 2a the Ad
  Strategist (Nov 11, branch `pipeline/ads`, on top of 1b, PR #14), 2b Runs & uploads and the upload, build-a-brief and
  ad copy windows, with Read this ad and Send to Marketing Generation (Nov 11, branch `pipeline/uploads`, on top of the
  link fix, PR #16), 2c the brief editor and its Structure view (Nov 11, branch `pipeline/brief-editor`, on top of 2b).
  With 2c, part 2 is done. Part 3 comes as three PRs: 3a Landing pages, with the preview of a page that is not live
  (Nov 12, branch `pipeline/landing-pages`, on top of 2c, PR #18), 3b Ad Testing's Results, Leaderboard, Log a
  result and the sync line (Nov 12, branch `pipeline/ad-testing`, on top of 3a, PR #19), 3c Ad Testing's Strategy read
  (New read, Remember) and Import a CSV (Nov 12, branch `pipeline/strategy-read`, on top of 3b). With 3c, part 3 is
  done. Part 4 starts with 4a, Content Transformation's Drafts and Ideas (Nov 12, branch `pipeline/content-drafts`, on
  top of 3c, PR #21); New draft follows: 4b the form and its run, with Paste, Read link and New idea (Nov 12, branch
  `pipeline/content-new`, on top of 4a, PR #22), 4c a file read in the browser, Fathom calls (with Calls' Use as
  content source) and Fill it in for me (Nov 12, branch `pipeline/content-files`, on top of 4b, PR #23), 4d the plan
  (Nov 12, branch `pipeline/content-plan`, on top of 4c, PR #24), 4e the briefs' findings (Nov 12, branch
  `pipeline/briefs-found`, on top of 4d), 4f video and audio (transcription and clips). See Pipeline below.
- Links into a page kept alive (Nov 11, branch `fix/link-state`, on top of 2a): a link that asks for a tab, a filter,
  a reply or a form now gets it on a page Next.js kept from a moment ago (see Gotchas: React Activity). Found while
  testing 2a: the briefs page's link to the Intel Tracker's Following tab landed on the tab the tracker had before.
- Password reset (Nov 17, branch `fix/password-reset`): Set a new password at /auth/reset, and Forgot your password?
  asks for a link back to it. Kser could not reset a password: the link opened http://localhost:3000. See Gotchas.
- Erica's notes of Nov 24, round 1 (Nov 25, branch `nx/feedback-r1`; the current dashboard's v143): Back in the top bar,
  Tasks' fold a call and remove a task, Approvals' "Ready for review" on a lead's stage document, and Run (or Run
  again) on every report of a lead's page. Send to Asana came later (Nov 26). See Touchpoint and Catalyst
  below. Merged into `dev` (PR #33).
- Erica's notes of Nov 24, round 2 (Nov 25, branch `nx/feedback-r2`; the current dashboard's v144): folders and call
  types the team can change (Tasks and Calls), Calls' Calendar tab, calls filed by their people, a new contact on a call
  on Today with its question, a lead's HubSpot tab read live, feedback pins (the top bar's Feedback, Approvals), and
  Tasks' Select and Send to Notion. Send to Asana came later (Nov 26). See Shell, Catalyst and Touchpoint.
- Erica's notes of Nov 24, round 3 (Nov 25, branch `nx/feedback-r3`; the current dashboard's v145, with v146's fixes):
  Meeting Types and Client Stages (the board's columns are the team's stages, each with a setup; the Overview's
  Meeting Types, the team's own included; a lead's stage checklist), the client workspace on a lead's Files tab, and
  the Intel Tracker's replies (who each account is, Draft replies, Why this post, Import LinkedIn connections). See
  Catalyst and Pipeline below. Merged into `dev` (PR #35).
- Erica's notes of Nov 25 (Nov 26, branch `nx/feedback-r4`; the current dashboard's v151): Select in the client
  workspace and Send to Notion, with In Notion and In Asana on each item's row. See Catalyst below.
- Send to Asana (Nov 26, branch `nx/asana`; the current dashboard's v143 and v151): on Tasks' pick bar and the client
  workspace's, through this browser's Asana token or the team's Integrations · Asana Proxy, with Connect Asana in 3
  steps when there is neither, and Tasks' Asana card (Connect, Disconnect). See Touchpoint and Catalyst below.
- The workspace's preview panel and folder suggestions (Nov 26, branch `nx/workspace-preview`; the current dashboard's
  v153, Erica's client workspace mockup): an item's name opens a side panel (Preview, Details, Activity), every change
  made in the workspace is logged on the item, "/" goes to the search, and the calls with no folder have Review
  suggestions. See Catalyst below.
- Erica's homepage and her notes on times, dates and statuses (Nov 30, branch `nx/today-home`; the current dashboard's
  v154 and v155): Today as the homepage (four numbers, one list of what needs attention, the latest updates with read
  and unread for each person, a quick start each person picks, the pipeline's moves, the agents' runs), the team's own
  tasks on Today and Tasks, dates the US way, the date as a chip and each kind in its colour on Approvals, New, Needs
  review and Under review (kept for the team), a brief's Approved or Changes requested, and Back in gold. The move log
  (`catalyst_moves`) is written by the stage moves in the Catalyst branch; Today only reads it. See Touchpoint.
- The current dashboard's v157 and v158 (Nov 30, branch `nx/calls-saved`; Erica's notes of Nov 29): Calls' ✎ rename in
  place with a suggested name, and Open client folder (v157; its Deliverables half came with the Canvas port), and on the
  Pipeline where an ad or a post came from, Save on an ad or a post for the team, the Saved filters, and Build a brief
  with the saved ads and posts (v158). See Catalyst and Pipeline below.
- Erica's notes of Nov 29 on Catalyst (Nov 30, branch `nx/catalyst-inputs`; the current dashboard's v156 and v159, with
  v154's move log): Client 360 on the Overview, the Lead pipeline's two tabs (Client Stages and All clients), ✎ to
  rename a stage on the board, a handle to move a stage in Edit stages, every stage move logged for the team, and each
  stage's and meeting type's inputs (named, Required or not, with an example file), output template document and When
  it runs, with the run question and New run asking "What do you want to add?". Storage rules on guide-files for
  signed-in teammates were added on Dec 1 (see Gotchas). Merged into `dev` (PR #42). See Catalyst below.
- Erica's three pending items from her Loom of Nov 29 and her homepage mockup (Dec 1, branch `nx/sidebar-tz-color`; the
  current dashboard's v160 to v162): each person's own time zone (Time zone in the user card, kept in their own
  ap_profiles row, every date drawn in it, the server too), the dark sidebar from her mockup with Updates as a page of
  its own (`/updates`) and the sidebar's counts, and more colour on chips and tags (one tone map, her palette). Merged
  into `dev` (PR #46) and released to production on Dec 1 (PR #47, `dev` into `main`, with everything else then on
  `dev`). Migration `ap_profiles_time_zone` was applied on Dec 1. See Shell, Touchpoint and the palette below.
- The icon rail and the Live line (Dec 1, branch `nx/rail-live`; the current dashboard's v163, from Erica's homepage
  mockup, and its top bar line from v155 and v160): from 900 to 1199px wide the sidebar is an icon rail, from 1200px it
  can be collapsed to the rail (kept in this browser), and the top bar says when the page last read its data ("Live ·
  updated 4:07 PM PST"). Merged into `dev` (PR #49) and released to production on Dec 1 (PR #51, `dev` into `main`).
  See Shell below.
- Canvas (Dec 1, branch `nx/canvas-deliverables`; the current dashboard's v115, v132, v148 and v157; Kser asked for it
  as the last Next.js gap from Erica's notes of Nov 29): Deliverables with the reports only (Catalyst's documents and the
  recaps for clients; Open file, the PDF, Open client folder), Make a deliverable (a meeting recap and next steps from a
  lead, a recorded call or an inquiry, through Catalyst · Meeting Prep), a recap being written followed for the team,
  and the recap reader (edit, copy, Save as PDF, mark ready, back to draft). Today's and Updates' links to Deliverables
  open here now. Merged into `dev` (PR #50) and released to production on Dec 1 (PR #51). See Canvas below. Fixed on
  the way: `today.spec.ts`'s Under review test clicked View all on a fresh
  Today before React had hydrated it, so under a full run's load the click was lost; it waits now (`untilHydrated`).
- The current dashboard's v166 (Dec 1, branch `nx/v166`; the gaps left from Erica's Loom of Nov 29 and her homepage
  mockup): Read here falls back to the PDF when the Google Doc fails or is empty (the growth plan's presenter script
  Docs are empty, and the Doc Reader answers an empty Doc as an error), on a lead's page and in the client workspace's
  preview panel; Needs your attention (`/attention`) and Agent runs (`/agent-runs`) as pages of their own, reached from
  Today; Tasks as one list (All tasks, beside By call); Deliverables in Approvals (recap drafts to mark ready, client
  proposals to mark reviewed); Client files (`/client-files`, Catalyst). See Touchpoint and Catalyst below.
- Connect with Asana (Dec 2, branch `nx/asana-connect`; the current dashboard's v167; Kser: connect Asana like a Google
  sign-in, Notion next): each teammate signs in to their own Asana in a small window and clicks Allow; n8n keeps the
  login (Integrations · Asana Connect), so it works on any computer. See Touchpoint below.
- Connect with Notion (Dec 2, branch `nx/notion-connect`; the current dashboard's v168): each teammate can sign in to
  their own Notion in a small window and pick the pages the dashboard may use; n8n keeps the login (Integrations ·
  Notion Connect) and Dashboard · Notion Proxy uses it for them, else the team's Notion connection. The Send to Notion
  window says which way it sends and offers Connect with Notion. See Touchpoint below.
- Continue with Google (Dec 8, branch `nx/google-signin`; the current dashboard's v170; Erica could not sign in with
  her saved password, Kaeser: add Google sign-in): under the sign-in form, `signInWithGoogle` (a Server Action in
  `src/app/login/actions.ts`) asks Supabase whether its Google provider is on (`/auth/v1/settings`), then
  `signInWithOAuth` (PKCE: the verifier goes in a cookie, so only this browser can finish it; prompt select_account)
  coming back to /auth/callback?next=<page> (`src/app/auth/callback/route.ts`), which swaps the code for the session
  cookies, keeps only an @aiparagonconsulting.com account (anyone else is signed out and sent to /login?denied=1) and
  opens the page asked for. Errors go back to /login?google=<word> (`GOOGLE_SAYS` in `src/lib/google-signin.ts`:
  off, cancelled, team, expired, failed). The sign-in form is a post form with the email as the username, so password
  managers save and fill it, and the reset page says a password manager saves the new password for this site only.
  Needs before it works: a Google OAuth client, the Google provider on in Supabase, /auth/callback for this app's
  addresses in the project's Redirect URLs (as /auth/reset is), and the database's team-only rule for Google sign-ups.
- Connect with Fathom (Dec 17, branch `nx/fathom-connect`; the current dashboard's v172; Kser: HubSpot, Fathom, Slack and
  Calendly as easy as Asana and Notion, Fathom first; his picks: Fathom and Calendly per teammate with the team's as the
  fallback, HubSpot and Slack once for the team, one at a time, both dashboards): each teammate can sign in to their own
  Fathom in a small window (Fathom's OAuth: authorize at fathom.video/external/v1/oauth2/authorize, scope public_api);
  n8n keeps the login (Integrations · Fathom Connect, `fathom-oauth`: start, status, disconnect) and Dashboard · Fathom
  Proxy reads their calls with it, else the team's API key. Calls says whose Fathom it reads ("Read live from your own
  Fathom", "…the team’s Fathom" with Connect your own Fathom), Set up offers Connect with Fathom first with the key folded
  under "Or use an API key for the whole team", and the Fathom window has Your Fathom (Disconnect your Fathom) above The
  team’s key. The window and the wait are a shared component now (`src/components/ui/own-connect.tsx`: `OwnConnect`,
  `useOwnReturn`, `ownErrors`), so Calendly is a config of its own. Not live until the n8n side is published and the Fathom
  OAuth app's client id and secret are in n8n (`dashboard_integrations`, key fathom_oauth_app).
- Slack huddles on Calls (Dec 22, branch `nx/slack-huddles`; Kser: huddles synced to the dashboard): n8n's Meetings ·
  Slack Huddles saves each huddle Slack AI took notes for as post-call actions (call_outputs, call id `slack:<file id>`,
  source slack_huddle, the notes in `deliverable` with `url`, the notes in Slack, and `attendees`). Calls lists them with
  the Fathom calls (`huddleCalls` in `calls.ts`, `CallsData.huddles`), filed under AI Paragon (internal): the tabs Huddle
  notes, Post-call and People, Open the notes in Slack, and no video, transcript, Use as content source, HubSpot sync,
  Write again or Auto for new calls (nothing on a huddle asks Fathom). Tasks, Today and Updates show and open them as
  calls. Tests: `huddles.spec.ts`.
- Send for signature with DocuSign (Dec 25, branch `nx/docusign`; the current dashboard's v177; Kser: secure document
  signing in both dashboards, DocuSign, the team's own account): on a lead's uploaded file or transcript (the client
  workspace's preview, its foot) and on the client proposal (its toolbar, not while editing). Who signs (the lead first,
  + Add a signer, up to 10, in order or not), subject and message, then DocuSign's own window (the sender view) to place
  the fields and press Send; the page watches every 4 seconds until it goes out. Where each envelope stands shows on the
  preview and under the proposal's toolbar (Draft, Out for signature, Opened by a signer, Signed, Declined, Canceled).
  When everyone has signed, the signed copy (with DocuSign's certificate) is filed in the lead's files, " - signed.pdf",
  source docusign, note "Signed with DocuSign on <day>", and to HubSpot like any upload, once (n8n's claim decides which
  browser of either app files it). This app has no Integrations page yet, so the team's one DocuSign login is made from
  the Send window (Connect with DocuSign, the shared `OwnConnect`); it is the same login the current dashboard's
  Integrations card makes. Uses the current dashboard's two n8n workflows, Integrations · DocuSign Connect and Dashboard ·
  DocuSign, unchanged; both are inactive until the DocuSign app's keys are in n8n and Kser OKs it. Not checked against
  real DocuSign. See Catalyst.
- Sign here now and the signed copy in its folder (Dec 28, branch `nx/docusign-sign-here`; the current dashboard's v178
  and v179; Kser: port it). The Send window asks How they sign: Sign here now (the default, kept in this browser) or
  Email them a link (v177's way, with the order, subject and message). Signing here, no signing email goes out: after
  Send, DocuSign's window stays open and goes on to the signing page for each signer in turn, the lead first, then the
  signed copy is filed once DocuSign calls it completed (it can take a few seconds). Sign now, on a file's preview and
  under the proposal's toolbar, opens the signing page again for anyone still to sign here; finish later, declined and a
  signing window closed early are each said. A signed copy nobody has moved shows in its original's folder (the client
  proposal's in the Proposal folder), the original's status line has Open the signed copy, and the signed copy's preview
  says "Signed with DocuSign from <original> on <day>." with Open the original. The list is read again every 2 minutes
  while something sent in the last two days is out, and on coming back to the tab (at most every 15 seconds), so a copy
  signed by email is filed too. Dashboard · DocuSign's `send` with `here` and its `sign` were already live for the
  current dashboard (checked there on Dec 28 with a real signature); nothing changed in n8n. Not checked against real
  DocuSign from this app. See Catalyst.
- A signed copy of a signed copy (Dec 28, branch `nx/ds-copy-chain`; the current dashboard's v180; found in Kser's test
  of the above on `dev`: he signed "DocuSign-test-agreement - signed.pdf" again and the new copy landed under To
  organize). A signed copy nobody has moved follows its original, and so on back (at most six steps), to the first
  original's folder; matching by name takes a signed copy as the original of the next one too.
- DocuSign's rules for going live (Dec 30, branch `nx/ds-notices`; the current dashboard's v181; Kser: as the care
  portal does since v12.99). DocuSign turns an app down if it reads an envelope more than once every 15 minutes, or at
  all once finished, and wants notices instead of polling. Dashboard · DocuSign (live in n8n since Dec 30, with Kser's
  OK) now reads an envelope at most once every 20 minutes, and DocuSign's notices keep n8n's row (Dashboard · DocuSign
  Notices, new, live the same day). Merged into `dev` as krever1/aiparagon-dashboard#67. This app tells n8n what DocuSign's window showed: after Send `dsSync(id, true)`, then `dsSign(id, 'send')`
  when signing here; when a signer with someone after them signs, `dsSign(id, 'complete')`, which also gives the next one's
  page; n8n's `wait` is asked again like not_sent. `watchEnvelope` checks the window every second but n8n only every 15
  seconds (`DS_WATCH`; 100 ms ticks in the tests' fast mode), and `finished` waits a minute for DocuSign's notice, asking
  every 5 seconds. Works with the old Dashboard · DocuSign too (it only asks less often). The stand-in keeps every
  docusign call in `calls` and does what the real step does with `sent` and `after`.
- The Ad Strategist after Erica's notes of Dec 30 (branch `nx/ads-top-fallback`; the current dashboard's v182; Run now
  seemed slow and Top still showed ads from July 30, and the Uploads takeaways should be clearer and follow a chosen or
  recent set). Top puts ads still running first (`tierOf`: running, not known, stopped), then score and days running,
  and a stopped ad only fills a spot when there are not enough running ones (`topAds`); above the cards "From the run of
  <when>: N new ads, M seen again. K ads still running." (`runLine`), and each Ad Library card says "Last seen Dec 30 ·
  first found Jul 30" (a stopped one "Stopped · last seen …"; a `last_seen` date stays the day it says, `dayOnly`). A run
  under way says "Run started 4:07 PM [by Erica Dresslar]. It takes about 5 to 10 minutes, and this page updates when it
  lands" (after 12 minutes, taking longer than usual), the page reads its data again every 30 seconds (`useCheckBack`),
  and when it lands it says "The Ad Strategist finished: N new ads, M seen again. Top is up to date." The Uploads
  overview is "Your uploaded ads · What they have in common": All uploads, Last 30 days or Pick ads (a tick list; kept in
  this browser, localStorage `ap.next.ads.up` {scope, pick}, `upload-scope.ts`), a line that says what it is built from
  (`overviewHow`), Techniques they use, What to take from them (up to 5, with the advertiser), Offers they make, and Build
  an ads brief from your uploads. Every Connect with … window (Asana, Notion, Fathom, DocuSign) that has not finished
  after 10 seconds adds "<App>’s page not loading? Open it in a new tab · Copy the link" (`SignInFallback` in
  `own-connect.tsx`; the link in a box when the browser will not copy; tests set `window.__apFbAfter`). Tests:
  `ads-v182.spec.ts`, the v182 checks in `ad-strategist-logic.spec.ts`, and one each in `asana-connect.spec.ts` and
  `notion-connect.spec.ts`; `ad-strategist.spec.ts` follows the new words.
- Next: Calendly (per teammate), then HubSpot and Slack (once for the team), each on both dashboards. Then Content
  Transformation's video and audio (Pipeline 4f), then part 5 (Marketing Generation), then Atlas,
  Settings. Then the cutover.
- Not checked yet in production: the first calls from Vercel's servers to n8n (a Read here through the Doc Reader, a
  run question's Reads, a stage run). The current dashboard calls n8n from the browser; this app never does.
- Live (Nov 9, PR #1): production at aiparagon-dashboard.vercel.app, Vercel's own domain for now (Kser's call; a
  custom domain can come later). Vercel project aiparagon-dashboard in Kaeser's projects, framework Next.js, the two
  Supabase values set for Production, Preview and Development. Production builds from `main`; `dev` deploys to
  aiparagon-dashboard-git-dev-kaesers-projects.vercel.app.
- Access: Standard Protection, as on the aiparagon project. Previews and per-deployment URLs need a Vercel login; the
  production domain aiparagon-dashboard.vercel.app is open, guarded by the app's own sign-in.
- Not set up yet: branch protection on `main` (Settings, Rules, Rulesets: block force pushes and deletions, require a
  pull request and the CI check `check`). Rules on a private repo need a paid GitHub plan; there is no API for them in
  these sessions, so Kser sets them in GitHub.

| Product | Pages | Status |
|---|---|---|
| Touchpoint | Today, with Take the tour | here (Touchpoint part 3 and the finishing PR, in production) |
| Touchpoint | Today as the homepage: four numbers, Needs your attention, Latest updates (read and unread), Quick start (Customize), Pipeline changes, Recent agent runs, New task | here (v154, in production) |
| Touchpoint | Tasks: Team tasks (tick, Open, done ones folded) | here (v154, in production) |
| Touchpoint | Approvals: the date as a chip, each kind in its colour, New, Needs review, Under review (also on Today and a brief's record bar) | here (v155, in production) |
| Touchpoint | Approvals: briefs, the Intel Tracker's replies, ad images, content drafts, failed requests, leads, comments | here (Touchpoint part 2 and the finishing PR, in production) |
| Touchpoint | Approvals: a lead's stage document Ready for review, Mark reviewed | here (feedback round 1, in production) |
| Touchpoint | Tasks (the post-call to-dos) | here (Touchpoint part 1, in production) |
| Touchpoint | Tasks: fold a call, remove a task with Undo | here (feedback round 1, in production) |
| Touchpoint | Tasks: Select and Send to Notion, Folders and types | here (feedback round 2, in production) |
| Touchpoint | Tasks: Send to Asana, the Asana card (Connect, Disconnect; the open Asana tasks stay in the current dashboard) | here (Send to Asana, in production) |
| Touchpoint | Connect with Asana (each teammate's own Asana, signed in once, on any computer) | here (v167, in production) |
| Touchpoint | Connect with Notion in the Send to Notion window (each teammate's own Notion, the pages they pick) | here (v168, not released) |
| Touchpoint | Today: a new contact on a call; Approvals: feedback notes | here (feedback round 2, in production) |
| Catalyst | Calls: Slack huddles (Slack AI's notes and action items, as calls) | here (Slack huddles, not released) |
| Catalyst | Calls: Connect with Fathom (each teammate's own Fathom; the team's key as the fallback) | here (v172, not released) |
| Catalyst | Send for signature with DocuSign on a lead's files and the client proposal; signed copies filed with the lead | here (v177, not released) |
| Catalyst | Sign here now (no signing email), Sign now, the signed copy in its original's folder with Open the signed copy and Open the original | here (v178 and v179, not released) |
| Shell | Continue with Google on the sign-in page; the sign-in form password managers can read | here (Google sign-in, not released) |
| Shell | Back in the top bar | here (feedback round 1, in production) |
| Shell | Back in gold, "Back to <page>" from 1640px wide; dates the US way across the app | here (v155, in production) |
| Shell | Feedback pins (the top bar's Feedback, All feedback) | here (feedback round 2, in production) |
| Shell | Each person's own time zone (Time zone in the user card; every date and time drawn in it) | here (v160, in production) |
| Shell | The dark sidebar from Erica's mockup: Touchpoint's pages with their counts, Your workspaces, Settings at the foot | here (v161, in production) |
| Shell | More colour, less grey: one tone map (status, product, stage, call type) on every ported page, Erica's palette | here (v162, in production) |
| Shell | The icon rail from 900 to 1199px wide (flyouts, counts, the person), Collapse sidebar from 1200px | here (v163, in production) |
| Shell | The top bar's "Live · updated 4:07 PM PST": when the page last read its data, in the person's zone | here (v163, in production) |
| Touchpoint | Updates (every update of the last 30 days, the search, read and unread shared with Today) | here (v161, in production) |
| Touchpoint | Needs your attention as a page (`/attention`, Today's View all); Agent runs as a page (`/agent-runs`, Today's All runs) with Run an agent | here (v166, not released) |
| Touchpoint | Tasks: All tasks (one list of every to-do and team task, a search and four filters) beside By call; Approvals: Deliverables (Mark ready, Mark reviewed) | here (v166, not released) |
| Catalyst | Calls: the Calendar tab, Folders and types, filing by people; a lead's HubSpot tab read live | here (feedback round 2, in production) |
| Catalyst | Calls: ✎ rename a call in place (a suggested name), Open client folder | here (v157, in production) |
| Catalyst | Overview, Lead pipeline (board, list, a lead's page), New run | here (in production) |
| Catalyst | HubSpot contacts, Calls, a lead's Calls tab | here (in production) |
| Catalyst | A lead's client proposal, What should change?, meeting prep charts, file uploads | here (in production) |
| Catalyst | Run, or Run again, on every report of a lead's page | here (feedback round 1, in production) |
| Catalyst | Meeting Types and Client Stages (Edit stages, each stage's and meeting type's setup, the team's own, a lead's stage checklist) | here (feedback round 3, in production) |
| Catalyst | A lead's Files tab as the client workspace (folders, star, move, edit, delete, a file or a pasted transcript as a run's source) | here (feedback round 3, in production) |
| Catalyst | The client workspace's Select and Send to Notion, In Notion and In Asana on each row | here (feedback round 4, in production) |
| Catalyst | The client workspace's Send to Asana | here (Send to Asana, in production) |
| Catalyst | The client workspace's preview panel (Preview, Details, Activity, the change log), "/" to search, folder suggestions for calls | here (v153, in production) |
| Catalyst | Client 360 on the Overview, the Lead pipeline's two tabs, ✎ to rename a stage on the board, Edit stages' handle, every stage move logged (v154) | here (v156, in production) |
| Catalyst | Inputs, the output template document and When it runs on a stage's and a meeting type's setup; the run question and New run ask for the inputs | here (v159, in production) |
| Catalyst | Client files (`/client-files`: every file on a client record, Preview in the client workspace, Download); Read here and the workspace preview read the PDF when the Google Doc is empty | here (v166, not released) |
| Canvas | Deliverables (reports only, Open file, PDF, Open client folder), Make a deliverable (a meeting recap), the recap reader | here (Canvas, in production) |
| Pipeline | Intel Tracker | here (Pipeline part 1a, in production) |
| Pipeline | Intel Tracker replies: who each account is, Draft replies, Why this post, Import LinkedIn connections | here (feedback round 3, in production) |
| Pipeline | Overview, Market Intelligence Briefs | here (Pipeline part 1b, in production) |
| Pipeline | Ad Strategist | here (Pipeline part 2a, in production) |
| Pipeline | Runs & uploads; the upload, build-a-brief and ad copy windows; Read this ad | here (Pipeline part 2b, in production) |
| Pipeline | The briefs' editor (Edit, Preview, Put back the agent's version) and Structure view | here (Pipeline part 2c, in production) |
| Pipeline | Where an ad or a post came from, Save and the Saved filters, Build a brief with the saved ads and posts | here (v158, in production) |
| Pipeline | Landing pages, with the preview of a page that is not live | here (Pipeline part 3a, in production) |
| Pipeline | Ad Testing: Results, Leaderboard, Log a result, the Meta and LinkedIn sync line | here (Pipeline part 3b, in production) |
| Pipeline | Ad Testing: the Strategy read (New read, Remember) and Import a CSV | here (Pipeline part 3c, in production) |
| Pipeline | Content Transformation: Drafts (the review, Mark ready, What should change?, the library) and Ideas | here (Pipeline part 4a, in production) |
| Pipeline | Content Transformation's New draft: the kinds, Paste, Read link, New idea, the details, the side, Generate | here (Pipeline part 4b, in production) |
| Pipeline | Content Transformation's New draft: Upload (a file read here), Fathom call, Calls' Use as content source, Fill it in for me | here (Pipeline part 4c, in production) |
| Pipeline | Content Transformation's New draft: the plan (the parts, the team's default) | here (Pipeline part 4d, in production) |
| Pipeline | Content Transformation's New draft: What the briefs found (step 2) | here (Pipeline part 4e, in production) |
| Pipeline | Content Transformation's New draft: video and audio | current dashboard |
| Pipeline | Marketing Generation | current dashboard |
| Atlas | Knowledge base, Files, Company profile, Templates | current dashboard |
| Settings and account | Integrations, AI settings, Audit log, Your account | current dashboard |

## Working with Kser
- Kser (Kaeser Valencerina) builds everything. Erica Dresslar is founder/CEO; she demos to prospects and gives
  feedback by Loom, Slack and call transcripts.
- Casual, direct, short replies. No em dashes, no AI buzzwords, no made-up metrics.
- Targeted fixes, not long discussion. For a big feedback batch, confirm understanding before building.
- Write and run tests (including regression ones) before saying something is done.
- "Quick changelog" = short list by category, no mention of Loom or feedback.
- Keep secrets out of commits and this file, even though the repo is private.

## Stack and commands
Next.js 16.4 (App Router, Cache Components and Partial Prefetching on, Turbopack), React 19, TypeScript,
Tailwind CSS 4, Supabase (`@supabase/ssr`), Lucide icons, Playwright 1.56.1.

`npm run dev` · `npm run build` · `npm run lint` · `npm run typecheck` · `npm run test:e2e`

Read AGENTS.md first: Next.js 16 differs from older versions (middleware is now `proxy.ts`, Cache Components change how
cookies and dynamic routes work). The matching docs are in `node_modules/next/dist/docs/`.

## Branches and releases
- `main`: production, what the team uses. Changes arrive only by pull request from `dev`.
- `dev`: staging. Each change gets its own branch and a pull request into `dev`.
- Vercel: production from `main` (aiparagon-dashboard.vercel.app), a preview link for every other branch.
- CI (`.github/workflows/ci.yml`): lint, type check and the browser tests on every pull request and every push to
  `dev` and `main`.

## Environment
`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_LEGACY_DASHBOARD_URL`,
`NEXT_PUBLIC_TEAM_EMAIL_DOMAIN`, and the server-only `N8N_WEBHOOK_URL` (see `.env.example`). Set in Vercel; locally in
`.env.local`. NEXT_PUBLIC_ values are built into the page, so nothing secret goes in them. Server-only settings get
names without the prefix and are read only in server code. The n8n calls need no secret of their own: they carry the
signed-in teammate's token, as the current dashboard's do.
- The two Supabase values are required. Without them (a new deployment before its variables are set) the proxy sends
  every page to sign-in, which says the settings are missing; creating a Supabase client without them throws, which
  would fail every request. The other two default to the current dashboard's address and aiparagonconsulting.com.
- `N8N_WEBHOOK_URL` is optional (default https://n8n.aiparagonconsulting.com/webhook) and read at run time, in server
  code only; the tests point it at the stand-in.
- NEXT_PUBLIC_ values are read at build time: after changing one in Vercel, redeploy.

## How it is put together
- `src/lib/nav.ts`: every page (address, sidebar label, heading, icon, product, and its address word in the current
  dashboard), grouped as the sidebar shows them. The sidebar, the top bar and the tests read it. A new page needs a
  line here and its own `src/app/(app)/<address>/page.tsx`. A page reached from another page and not listed in the
  sidebar or the rail (v166: Needs your attention and Agent runs, opened from Today) is `unlisted(...)` (`hidden`): it
  keeps its product for the top bar ("Touchpoint › Agent runs") and its address, and the sidebar and the rail list a
  product's pages through `listed(p)`.
- `src/app/(app)/<address>/page.tsx`: one per page. An unported page renders `<MovingPage>`; porting replaces that.
- `src/proxy.ts` and `src/lib/supabase/proxy.ts`: before every page, refresh the Supabase session cookies, send anyone
  signed out to `/login?next=<page>`, and sign out a session that is not an @aiparagonconsulting.com account (the
  Supabase project also holds care portal and voice agent accounts).
- `src/lib/auth.ts` `getCurrentUser()`: the signed-in teammate, checked with Supabase Auth. Call it in every Server
  Component, Server Action and Route Handler that reads or writes data. The proxy is the first check, not the only one.
- `src/lib/supabase/server.ts` `createClient()`: Supabase as the signed-in person, so the database's row rules apply.
  Never use a service key in this app.
- `src/app/login`: email and password sign-in and Forgot your password, in the current dashboard's words.
  `src/app/auth/signout`: signs this browser out. `src/app/auth/reset`: Set a new password, where the reset email's link
  comes back to (see Gotchas). The page takes the link's tokens out of the address at once (`replaceState`), hands them
  to `startReset` (a Server Action: `setSession`, so they become the session cookies; an account outside the team is
  signed out again), then `setPassword` (`updateUser`; at least 8 characters, typed twice). An expired or used link
  (`#error=...`) says so; opened with no link, the page says where links come from, or shows the form to a teammate
  already signed in. `src/components/auth-layout.tsx` is the sign-in pages' frame.
- `src/components/shell`: the sidebar, the icon rail, the top bar (Back, product, then page, then the Live line and
  Feedback) and the user card. Three bands (v163; `.ap-shell`, `.ap-side-full` and `.ap-side-rail` in globals.css):
  below 900px wide the sidebar is a drawer (the same sidebar); from 900 to 1199px the icon rail; from 1200px the full
  sidebar, or the rail when the person collapsed it. Which shows is CSS, so the server's page is already right.
- The sidebar (v161, Erica's homepage mockup; `sidebar.tsx`, `nav-counts.ts`, GET /api/nav): deep navy (`--color-navy`
  and the `side-*` tokens in globals.css, every word 4.5:1 or more on it, the small lines too), the brand at the top (the
  logo on a gold edge, AI PARAGON, YOUR CONNECTED WORKSPACE), Touchpoint's pages first as links (Today, Approvals,
  Tasks, Updates; the Touchpoint group has no button of its own), then YOUR WORKSPACES: Catalyst, Canvas, Pipeline and
  Atlas, each with its icon and its mockup line (`line` in `nav.ts`; `sub` stays the page headings' line), opening to
  their pages under the row, one at a time; the product of the page you are on opens when you get there. Settings sits
  at the foot above the user card. The page you are on has the gold bar at the left edge and light gold words; the focus
  ring on navy is the light gold (`[data-side] :focus-visible`).
- The sidebar's counts: Approvals (what waits for a decision, less a request that failed and this browser's skips; in
  the gold "hot" badge), Tasks (open post-call to-dos and team tasks) and Updates (the person's unread). The badge is
  hidden from screen readers; the link's name stays the page's and its title says the count ("2 open"). Today, Updates
  and Approvals say their counts (`publishCounts`), so the sidebar shows what the page shows; on any other page the
  sidebar asks GET /api/nav (the same reads as Today, `navCountsOf` in `updates.ts`) 0.8 s after the page settles, at
  most once a minute, and every 5 minutes while the tab is visible. Approvals' count comes as keys, so the browser takes
  its own skips off. Sign out clears them.
- The icon rail (v163, Erica's homepage mockup; `rail.tsx`, `rail-user.tsx`, `src/lib/rail.ts`): a 68px navy column
  (the sidebar's tokens): the brand tile, Expand sidebar, Touchpoint's four pages as icons (Today, Approvals, Tasks,
  Updates), a thin line where YOUR WORKSPACES was, the four products' icons, then at the foot Settings and the person
  (their initials). The page you are on (or its product's icon) has the gold bar at the rail's left edge and the light
  gold. Counts are a bubble on the icon's top-right corner, none for 0, Approvals' gold (#cfb075 with navy words), the
  others slate (#3b5b70 with white), both 4.5:1 or more; the icon's name says the count ("Approvals, 7 waiting", "Tasks,
  0 open"), from the same `useCounts` as the sidebar (`nav-counts.ts`). Every icon has a tooltip to its right (its name
  with the count; a product's line under it; the person's email), on hover and on focus, and the light gold focus ring;
  ↑ ↓ Home End go from icon to icon in the order drawn. A product's icon (and Settings, and the person) is a disclosure
  (`aria-expanded`, `aria-controls`; its line is its description) opening a flyout to its right, kept on screen: the
  product's name and line, then its pages as links (the current one marked); Enter opens it and stays on the icon, Tab
  goes in, → opens it with the keyboard on its first page, ↑ ↓ go row to row, ← or Esc close it, as do a click outside
  and picking a page, and the keyboard goes back to the icon (after a click outside, only when the click landed on
  nothing that takes the keyboard). One open at a time; a new page, a resize or scrolling the rail closes it. The
  person's flyout: their name and email, Time zone (the user card's window; closing it puts the keyboard back on the
  person), Your account and Sign out; on Your account the person has the gold bar. From 900 to 1199px Expand sidebar
  opens the full sidebar over the page: the drawer (the same dialog, Menu, hidden from 1200px), the page dimmed and not
  moving, Esc or a click outside closing it, the keyboard going in and back to the button that opened it, and growing
  past 1200px closes it. From 1200px the full sidebar has Collapse sidebar beside the brand (whose line is 8.5px so it
  fits, as in the current dashboard), which turns it into the rail, kept in localStorage `ap.next.rail` ('1'); the
  root layout's inline script (`RAIL_SCRIPT`) puts `data-rail` on `<html>` before the first paint, so a collapsed
  sidebar never flashes open (`<html>` has `suppressHydrationWarning`). The rail's Expand sidebar then undoes it.
- The top bar's Live line (the current dashboard's v155 and v160 `apSetStatus`; here v163; `live.tsx`, `live-store.ts`,
  `live-now.tsx`, `read-time.tsx`, `src/lib/live.ts`): a green dot, then "Live · updated 4:07 PM PST" from 1440px wide,
  "Live · 4:07 PM PST" below, hidden on a phone (under 640px). It is when the page on screen last read its data, not a
  clock, in the person's zone with the zone's short name (Automatic too: "GMT+9"). Its hover: "The data on this page
  was last read at 4:07 PM PST. Times are in Pacific Time (America/Los_Angeles). Change it with Time zone in the user
  card."; Automatic says "…(Asia/Tokyo), this computer’s zone. Change it …", as the current dashboard does. The time is
  each address's own: what its page said with `<ReadTime />` (the server's time of the read the page is showing),
  else when the address was arrived at in this tab (a page not moved yet), else, on the first page, the time the server
  drew it (`LiveNow`, a `<Suspense>` hole of the (app) layout, so the server's page already has it: in UTC, or the
  saved zone, as the dates are). A page Next keeps alive shows its own time again when it comes back. The `<time>` has
  the read's ISO time in `datetime`. Sign out clears them.
- How a page gives the Live line its read time: a ported page renders `<ReadTime />` (`src/components/shell/read-time.tsx`,
  a Server Component) in its data component, beside its view, after its read: `return <><ReadTime /><XView data={data}
  /></>`. It takes the server's time (`readClock`, after `connection()`) when that part draws, so every
  `router.refresh()` (the check-back timers, Today's and Updates' 10-minute reads, Calls' new-call check, a saved time
  zone) moves the line on, and its client half (`ReadTimeMark`) says it for the page's address. A page without it counts
  from when it arrived. Every ported page has one; a page ported later adds it, as Deliverables did.
- Changed on purpose in v163 (reported to Kser): the rail band is 900 to 1199px (the current dashboard's drawer stops at
  861px, so its rail starts there); the drawer now closes on Esc and takes the keyboard (to its close button, and back
  to the button that opened it after), with no change to how it looks; a count of 0 still says it in the icon's name
  ("Tasks, 0 open"), as the sidebar's title does; the Live line is not a button (the current dashboard's pill read every
  table again on a click; here each page reads again on its own timers) and has no Sample data or error state (a page
  whose read fails says so in its own card); its time is the page's own read, so it can differ from page to page (the
  current dashboard has one load for every page); its hover names the user card's Time zone (the current dashboard
  says "Change it in Your account").
- Each person's own time zone (v160; `src/lib/tz.ts` pure rules, `tz-load.ts`, `src/components/ui/time-zone.tsx`,
  `src/components/shell/time-zone-window.tsx`, `saveTimeZone` in `src/app/(app)/account/actions.ts`): Time zone (the
  globe beside Sign out in the user card) opens a small window: Automatic (this computer: its zone), the US zones first
  (Pacific, Mountain, Arizona, Central, Eastern, Alaska, Hawaii), then every zone the browser knows
  (`Intl.supportedValuesOf('timeZone')`, with UTC), with a search by name, place or short name. Saving writes the
  person's own ap_profiles row (`time_zone`: an IANA name, null for Automatic; the row rule lets each person change only
  theirs), says "Times now show in Pacific Time (PST)." (or "Times now follow this computer: …") and applies at once
  (`useSetZone`), then reads the page again. The (app) layout starts the read without waiting (`savedTimeZone()`, React
  `cache`, quiet when the read fails) and hands the promise to `TimeZoneProvider`; `useTz()` gives every formatter the
  zone: with one saved the server draws every date in it and the browser draws the same; Automatic is as before (UTC on
  the server, then the browser's zone). A zone the browser does not know is Automatic, and the window says so. A
  date-only value (a due date) is never shifted. The user card's Your account link still opens the current dashboard's
  Your account (not ported); the window is the user card's own.
- Back (v143, `back-store.ts`, `Back` in `app-shell.tsx`): the pages visited in this browser tab, a lead's own page
  included, in sessionStorage `ap.next.back.v1` (30 at most; this app is on another address, so the current dashboard's
  `ap.back.v1` is not shared). A place is a path; the address it was last at (its tab, its filters) is kept with it, so
  Back opens it the way it was left. `Back` records where each page settles on every path or search change (React
  Activity keeps pages alive, so a page coming back does not mount again); Back takes the place off the list before it
  goes (`takeBack`), so arriving adds nothing. Hidden on the first page; its tooltip and name are "Back to <page>" (the
  page's title from `nav.ts`; a lead's page names itself by the lead with `usePlaceName`); on a phone only the arrow.
  Sign out (`sign-out.tsx`) clears the list.
- Feedback pins (v144Fb*; `src/lib/touchpoint/feedback.ts` pure rules, `feedback-load.ts`, `src/components/shell/feedback.tsx`
  and `feedback-store.ts`, `src/app/(app)/feedback/actions.ts`, `src/app/api/feedback/route.ts`): Feedback in the top bar
  (a count of open notes) turns on feedback mode: a click on anything in the page (not the top bar, a window or the
  messages) opens a note box on that spot instead of running it (a capture-phase listener), and the spot under the
  pointer is outlined. A note (3 to 1500 characters, Save or Ctrl+Enter, Esc closes) goes to `dashboard_comments`:
  target_key `fb:<view>` or `fb:<view>:<lead email>` on a lead's page (the lead page says whose it is with
  `useFeedbackLead`), author the teammate's email, anchor_text JSON {sel, label, x, y} (a path from the nearest unique id,
  what the element says, where in it). Open notes on the page show as numbered pins (oldest first, numbered among all the
  page's open notes, as v144FbPins does; a note whose spot is not found has no pin but keeps its number). A pin is found
  by its path when the element there still says the same, else by what it says (the first 40 characters), so a pin left
  in the current dashboard finds its spot here when the words match. The bar at the bottom: "Feedback mode", how many
  are open here, All feedback (N) and Done; Esc leaves the mode. All feedback lists the open notes by page (newest page
  first), with Go to it (`/<page>?fb=<id>`: the mode turns on there, the note's spot is scrolled to and its note opens;
  a page not moved yet opens in the current dashboard) and Resolve (resolved_by the teammate's name, as Approvals), and
  the last 20 resolved under Resolved. The view is the current dashboard's name for the page (`VIEW_OF`, its ROUTE_SLUG
  read backwards: e3intel, e1pipeline, e3create, learning…), so a pin left in either app is on the same page in both.
  The notes are read through GET /api/feedback, not a server action (see Gotchas), and kept 30 seconds.
- Styling: Tailwind with the current dashboard's tokens in `src/app/globals.css` (`@theme`: colors, Newsreader for
  headings, Instrument Sans for text, IBM Plex Mono). Use the theme names (`bg-panel`, `text-ink-2`, `bg-action`,
  `text-accent-text`, `rounded-lg`, `shadow-card`), not raw hex.
- The palette and the tone map (v162, Erica's mockup; `src/components/ui/tone.tsx`): the tone tokens are her colours,
  each text colour darkened just enough to read 4.5:1 or more on its light background, on white and on `sunk` (green
  #397661 on #edf5ef, amber #8c672b on #fdf5e6, red #a25747 on #fcf0eb, blue #516f87 on #edf3f8, purple #786387 on
  #f3eff7, gold #84662c on #f7f0df). One map, `TONE` (bad, warn, gold, info, good, purple, soft), for every chip, pill and
  tag (`Chip`, Approvals' status pill, the Pipeline's `Pill` and `Tag`, the icon boxes), with what each colour means:
  `statusTone` (done, approved, ready, live, sent green; waiting, needs review, draft, running, queued amber; failed,
  overdue, sent back, rejected, needs attention, stopped red; new, under review and information blue), `PRODUCT_TONE`
  (Touchpoint gold, Catalyst blue, Canvas purple, Pipeline green, Atlas amber; `productTone`), `callTypeTone` (close to
  the current dashboard's mt-* chips), `StageChip` (a stage's name in the stage's own colour, its dot first). The kinds
  keep v155's colours (`KIND_TONE`). A plain label with no meaning (a count, "12 posts", a platform, a theme) stays
  `soft`. A new chip takes a tone from here, never its own hex.
- `next.config.ts` redirects: `/` and `/home` to Today, a product's name to its first page, and
  `/dashboard/<page>` (an address copied from the current dashboard) to the same page here.
- `PORTED` and `HEADINGS` in `src/lib/nav.ts`: the pages that have moved here (the shell test expects the "Still in
  the current dashboard" card on every other page) and a page's h1 when it is not its title.
- `src/lib/n8n.ts` `callN8n()`: a POST to an n8n webhook from server code, with the signed-in teammate's access token as
  `auth`; errors in the current dashboard's words (a 404 says which workflow to switch on). `minLeftSec` renews the
  token first when less time is left on it (a call whose workflow hands the token on).
- `src/components/ui`: dates in the person's own time zone (`LocalDay`, `LocalDate`, `LocalDateTime` and every
  formatter, through `useTz()`: see the time zone above), the toast, the dialog (the browser's
  `<dialog>`) and the side panel (`drawer.tsx`, a `<dialog>` on the right). `useNow` (`clock.ts`) is the clock for
  words that change with the time ("Good morning", "12 days ago"): the server's time while it renders, then the
  browser's, by the minute (React's lint refuses `Date.now()` while drawing).

## Catalyst
- `src/lib/catalyst/stages.ts`: the six built-in meeting stages (V136_STAGES): key, name (the team's, from
  `ai_settings` `catalyst_stages`), short, doc, what, agent, link column, colour, from, role, plus `base`, `custom`,
  `mt` and `norun` (v145). `StageKey` is a built-in key; a board stage's key is any string (a built-in one or `cs-…`).
  The board's columns come from `teamStages` in `setup.ts` (below), read with the leads (`readCatalyst`), and everything
  that lists stages (the board, the tabs, the question, the Overview, a lead's page, Today, Approvals) takes that list.
- Meeting Types and Client Stages (v145, v146; `setup.ts` pure rules, `setup-actions.ts`, `setup-dialogs.tsx`):
  - The settings, in the current dashboard's shapes: `catalyst_meeting_types` ({order, items: {key: {name, doc, desc,
    sections, kb, kbFiles, inputx, hidden, deleted, by, at}}}; built-in keys hold only desc, kb, kbFiles, inputx and
    hidden; the team's own are `mt-…`), `catalyst_client_stages` ({order, items: {key: {name (the team's own only), desc, inputs, before,
    after, template, deliverables, tasks, type, also, c, inputx, trigger, deleted, by, at}}, removed (built-in keys), by,
    at}), and
    `catalyst_stage_ticks` ({lead email as stored: {stage: {`d:<n>` or `t:<n>`: true}}}). A built-in stage's or
    meeting type's name is `catalyst_stages`, so a built-in type is always named as its stage. Every save reads the
    row fresh and merges its top-level keys (`patchSetting` in `settings.ts`, v104SetPatch).
  - `stageRecs` (v145StageRecs): the team's order, then any stage missing from it; removed built-in ones out unless
    asked for, and Prospect research never removed (v146: an older save that removed it is ignored). `teamStages`
    (v145Apply): a built-in stage keeps its agent; one of the team's own runs its meeting type (`mt-…`) through
    Catalyst · Meeting Prep, or nothing (`norun`). `meetingTypes`: the six, then the team's own, hidden ones on ask.
  - The board's tab is Client Stages; a column's name opens its setup (`StageSetup`: name, description, the meeting type
    it runs (fixed for a built-in stage), When it runs, other meeting types in it, its inputs, a built-in stage's template
    document, before, after, the output template (meeting prep stages and the team's own, with Fill it from a document
    for the team's own), deliverables and workflow tasks, one per line). Edit stages (`StagesEdit`)
    renames, moves, adds (with the type it runs) and deletes; Delete (`deleteStage`) moves the stage's leads to the stage
    picked (every row of each, then any other row saved in it), a built-in stage goes to Removed stages and Bring back
    (`bringBackStage`) puts it before the next built-in stage still there (v146); Delete and Bring back with changes not
    saved say to save first (v146); Use the usual names.
  - The Overview's first tab is Meeting Types: a card per type (its name, yours or hidden, what it writes, what it is
    for, the stages it runs in, the leads in them) and New meeting type. `TypeSetup`: name, what it writes (the team's
    own only), description, the output template (the team's own; a built-in one lists its sections), what it reads
    (calls, the CRM record, emails, saved in `catalyst_stage_setup` under the type's key), knowledge base context and
    up to six knowledge base files (`kbFiles`, the newest 60 of guide_files in the knowledge base; a file not among them
    stays, v146); Hide it or Show it again (built in), Delete (the team's own, asks first; stages that ran it run
    nothing). A built-in type renamed onto another stage's name is refused (v146).
  - A stage that runs nothing has no Run on its cards, and a move there is just a move with no question (`moveOnly`).
    The question adds what to have ready, before this stage, deliverables and tasks (`StageNeeds`). A Meeting Prep run
    sends the stage's own output template, else its type's sections (two or more), and what the meeting is for (the
    stage's description, and a type of the team's own's) as `sections` and `purpose` (`prepExtras`), and every run puts
    the type's knowledge base context after the team's notes (`kbText`: the note, then the files' text, 6,000 characters
    in all, 3,000 each). A stage of the team's own follows its type's setup (`setupKeyOf`) and its reads say "Template:
    the meeting type’s sections (N)".
  - A lead's page: the prep tab of every meeting prep stage on the board (the team's own too), and above the tabs This
    stage (`StageChecklist`, when its stage has a description, inputs, before, after, deliverables or tasks), with ticks
    saved for the team (`tickStage`) and Stage setup.
- Client 360 and the board (v156; `Client360` in `overview-view.tsx`, `ColumnHead` in `pipeline-view.tsx`,
  `renameStage` and the handle in `StagesEdit`):
  - The Overview's second tab is Client 360 (`?tab=leads`, the strip's Clients, Strong fit and Onboarding and review
    open it): every client, the one that changed last first (`lastChange`: its row, or its newest document saved under
    one of its emails; `byLastChange`), eight then Show all N clients; each row its initials, its name and company, the
    stage it is in as a chip in the stage's colour (`chipColor`, a slate when it has none), Last updated with the full
    date ("Monday, November 30, 2026", the viewer's zone) and View client profile (the lead's page). No email, no fit,
    no "5/5 stages".
  - The Lead pipeline has two tabs, Client Stages and All clients (with its count); a stage's own tab, from before
    (`?tab=onboarding`), opens the board (`pipelineTab`), and the four counts above the tabs are gone: the board counts
    each stage.
  - ✎ next to a stage's name on the board (Rename <stage>) turns the name into a box with the name picked: Enter, or
    clicking away with a new name, saves it for the team (`renameStage`: a built-in stage in `catalyst_stages`, '' for
    its usual name; one of the team's own on its `catalyst_client_stages` item, its other fields kept); Esc puts it
    back; an empty name or one another stage has is refused, in the box's line. The name itself still opens the setup.
  - Edit stages moves a stage by its handle (⠿, `[data-grip]`, a span so a drag starts from it): drag it onto another
    row (above or below its middle), or the up and down arrow keys on it, which say "Onboarding is now 4 of 6. Save
    changes to keep it." and keep the keyboard on the handle. A row is draggable only while its handle is held, so its
    name box still selects text. The up and down buttons are gone.
- The move log (v154's v136SetStage wrapper; `moves.ts`, `move-lead.ts`): every stage move this app makes (`goStage`,
  a stage that only moves, a call's Move and run it in `answerCall`, a stage deleted in `deleteStage`) goes through
  `moveLead`, which moves the lead and puts {email, name, company, from, to, at, by (the teammate's name)} first in
  ai_settings `catalyst_moves` ({items}, the row read fresh, the newest 100). Today reads it. A move that went nowhere
  logs nothing, and a log that cannot be saved leaves the move as it is. New run and Today's questions set a stage
  without logging, as the current dashboard does.
- Inputs, the template document and When it runs (v159; `inputs.ts` pure rules, `input-actions.ts`,
  `inputs-editor.tsx`, `inputs-ask.tsx`, `template-read.ts`):
  - A stage's and a meeting type's setup have Inputs (`InputsEditor`): each named, Required or not, with Attach an
    example (guide-files under `catalyst/inputs/`, uploaded from the browser at an address signed as the teammate,
    `startInputUpload`), Remove, and Add an input (14 at most). Saved as `inputx` [{id, name, req, file {name, url,
    path}}] on the item (`cleanInputs`: named, each name once, a file only when it is kept in this project's
    guide-files), and a stage's `inputs` line kept in step (the names joined with ", "), which v145 and the current
    dashboard read. A stage with only the older line reads it as the list (`parseInputs`). A save that sends no list
    (Edit stages, the rename, the current dashboard's v145 windows) never wipes it.
  - Output template: a built-in stage's or meeting type's template document (`TemplateDoc`): the one in use (the
    newest active `catalyst_sources` row of its kind, `templateInUse`), and Upload one (or a new one): read in the
    browser (`readDoc`: a Word file's text, Heading 1 sections, theme colors and fonts and header logo; a PDF's with
    pdf.js; a text or markdown file's headings, `textSections`), stored in guide-files under `sources/`, then filed on
    Atlas › Templates as v132AddOne files it (`finishSourceUpload`: kind from the stage, `V137_TPL`; file, text, sections,
    brand, active, uploaded_by the teammate's email), which is what the agents read. A stage or meeting type of the
    team's own has Fill it from a document under its sections: the document's headings, read in the browser and sent
    nowhere.
  - When it runs (`trigger`, on a stage that runs something): ask (the usual) or hand. Moving a client into a hand
    stage only moves it, with no question ("Moved to Assessment. It runs when someone presses Run.", `moveOnly`), on the
    board and from a lead's Stage picker; Run still asks. A meeting type's setup says where it runs and how ("Runs in
    Onboarding (asks when a client moves there).").
  - The run question asks "What do you want to add?" (`InputsAsk`) when the stage can run and it or its meeting type
    names inputs (`stageRunInputs`: the stage's own, then its type's, each name once): each with a tick, Required, See
    the example, and Add it (paste it, or a Word, PDF or text file read in the browser; typing or a file ticks it). A
    Required one not ticked holds Run back (its title and "Needed before it runs: …"), and the server checks again
    (`missingInputs`). What is added (`addedText`: "[Name]" and its text, or "[Name] The team has it ready.") goes first
    in the notes as "INPUTS FOR THIS RUN" (`notesWithInputs`), so it counts as something to work from; for the prospect
    brief it goes as `teamInputs` with "What the AI Paragon team added for this run (their notes, not the prospect’s own
    words):" (`teamInputsOf`, 24,000 characters), as the current dashboard sends it. The "Have these ready" line is
    left out when the question asks for the inputs.
  - New run asks for the inputs of the stage picked (`newRunInputs`; another stage clears what was added), and its
    Source material shows for the prospect brief too: there everything the team gave (what was added, the transcript or
    notes, the document) goes as `teamInputs` (`newRunMaterial`); for a later stage what was added goes first in the
    transcript and counts as material.
- `src/lib/catalyst/leads.ts`: leads worked out as the current dashboard does: `relink` (discovery and growth plan rows
  saved under the anonymizer's placeholder email go back to the lead of the same name), `synthesize` (a lead for
  documents with no e1_leads row), `mergeLeads` (rows of the same person, real rows first), `docOf` (a stage's
  document: the newest row of its agent, meeting prep by `data.stage`, else a link saved on the lead), `stageOf`
  (e1_leads.stage, else the furthest stage with a document), `docIds`, `docCount`.
- `src/lib/catalyst/load.ts` reads e1_leads, agent_outputs (no `content_md`) and the stage names as the teammate, fresh
  on every visit (the current dashboard kept its first read for the session), into `LeadView`s (`view.ts`).
  `lead-page.ts` adds one lead's documents with their text, its files (the agents' links, then uploads) and its HubSpot
  contact.
- A lead's address is `/lead-pipeline/<name>-<code>` (`lead-id.ts`): the code is 10 hex of a SHA-256 of an email, so
  emails stay out of addresses and any of the lead's emails finds it. The board's "✓ … ready" opens `?tab=<stage>`.
- Every Catalyst view keeps its tab in the address (`?tab=`), read with `useSearchParams` and changed with
  `history.replaceState`, so a link opens the same view and the sidebar's link goes back to the first one.
- Read here (`doc-reader.tsx`, `doc-format.ts`): the saved text (`content_md`), else the Google Doc through Dashboard ·
  Doc Reader (`readDocument`, a Server Action), else the PDF in Drive when the Doc could not be read or is empty
  (`loadDocument`, v166DocSrc); Structured (title, key facts, a part per heading; JSON documents as cards) or Full text,
  remembered in this browser. Markdown goes through react-markdown with raw HTML left out and unsafe links as plain
  text (the current dashboard passed raw HTML through).
  - The PDF (v166): live, every growth plan (Proposal presentation) row has no `content_md`, an empty Google Doc
    (`data.documentId`) and the presenter script in a Drive PDF (`data.pdfUrl`), and its lead's `growth_plan_url` is
    the Doc. The Doc Reader answers an empty Doc as `{ok: false, message: 'That file has no readable text.'}`, not as
    empty text, so a failed Doc read tries the PDF too, and the PDF's id comes from `data.pdfUrl` first, then the lead's
    link (`readPdfId` in `lead-page.ts`; the link alone was the Doc, so there was nothing to fall back to). When the PDF
    fails as well, its own error is said, with "Use Open PDF or Open Google Doc instead." It reads "Read from the PDF."
    or "Read from the Google Doc." The client workspace's preview panel does the same for an older agent's document with
    no saved text (below).
- Rename stages is Edit stages since v145, and ✎ on the board since v156 (above): a built-in stage's name is stored ''
  when it is the usual one.
- Runs (part 2): a card's Run, a drop on another column, a lead page's Stage picker or a prep tab's Run opens the
  question (`stage-question.tsx`, v136Ask): what the stage writes and works from, what the run reads (`stageReads`:
  the template, the lead's Fathom calls, its HubSpot emails, the CRM record, the discovery questions), the meeting
  notes, and Just move it / Move and run it. `goStage` (a Server Action) reads the lead again, checks the plan
  (`planFor`: the proposal needs the assessment, a stage with nothing to work from needs notes or a call), moves it
  (e1_leads.stage on every row of the person, not the anonymizer's shared placeholder row), builds the notes
  (`composeNote`: the team's notes, the CRM record, the emails, then the transcripts, within 44,000 characters), starts
  only that stage (`plan.ts` `RUN_HOOKS`: the full run, the custom run with `entry`, or Meeting Prep; `only: true`),
  files the calls it read under the stage the lead was in, and keeps the run for the team in ai_settings
  `catalyst_runs` ({lead email: {s, t0, seen, by}}). A card says "Writing …" until a newer document of the stage lands
  or for 45 minutes (`runOf`), and the page checks back every 30 seconds while one runs (`useCheckBack`).
- New run (`new-run.tsx`, `newRun`): the older form for a lead not on the board yet, with the Fathom call picker
  (`recentCalls`, `callText`); the lead goes in the stage it picked, and its run shows on the board. Since v159 it asks
  for the stage's inputs and takes source material for the prospect brief too (above).
- n8n calls for runs go through `startN8n` (`src/lib/n8n.ts`): any 2xx is started, anything else "Webhook returned
  <status>", and the token goes out with at least 20 minutes left (renewed first), since the run hands it on.
- Changed on purpose from the current dashboard (reported to Kser): the list's rows open the lead's page (its v60 side
  panel saved a column e1_leads does not have); the Overview's Recent leads and Documents count the six stages, not the
  older five documents; a lead opens on the tab of its stage; the Documents tile counts documents, not PDF links; the
  list says 0 shown, not 1, when nothing matches; a run in progress is kept for the team and survives a reload (the
  current dashboard kept it in one tab's memory); a move leaves the anonymizer's shared placeholder row alone; New run
  runs show on the board.
- HubSpot contacts (part 3, `hubspot.ts`, `hubspot-view.tsx`, renderHubspot): the synced contacts, newest sync first,
  with search; Run Catalyst opens New run prefilled from the contact (`NewRunDialog` takes a `prefill`); Follow
  (`follow.ts`, `follow-dialog.tsx`, `followCompany`) puts the company on the watchlist (`competitors`, category
  ads_strategist) the Intel Tracker and the Ad Strategist read; Open lead shows when the contact's email is an
  e1_leads row (never the anonymizer's placeholder row).
- Calls (part 3, `calls.ts` pure rules, `calls-load.ts`, `fathom.ts`, `src/components/calls`, `src/app/(app)/calls`):
  - Fathom is read live through Dashboard · Fathom Proxy from the server (`ftStatus`, `ftList` a page at a time with a
    cursor, `ftTranscript`, `ftAccess` for the share links, `ftConnect`, `ftDisconnect`). Not connected, or the list
    failing, shows the Set up (or Connection) tab with the key form.
  - The page: the strip, All / Clients / Internal, the type buttons (`catButtons`, v121), search, folders and tags, and
    the open call. The tab, the type button, the call and its section are the address's (`?tab= ?type= ?call= ?seg=`),
    so a lead's "Open on Calls" (`/calls?call=<id>&seg=post`) lands on the call's post-call actions.
  - A call's type is the team's (`call_meta.meeting_type`), else the AI's pick on its post-call actions; the team's own
    types are `ai_settings` `call_types` (names). Its folder (`folderOf`): the folder set, the client, the Catalyst
    lead's company, the guests' company from their email domain, else AI Paragon (internal) or No client yet.
  - Edits (Edit details, the type, HubSpot results) go to `call_meta` (update, else insert) with `updated_by`.
  - Post-call actions (`post-call.tsx`): the newest `call_outputs` row per call; Write post-call actions and Write
    again start Meetings · Post-call Actions (`call-actions`) and the page checks `call_outputs` every 5 seconds for 4
    minutes; ticks write the task's `done`; Share to Slack (Integrations · Slack Proxy) and Sync to HubSpot (Meetings ·
    Call to HubSpot, `crmBody`) as the current dashboard words them; Run the assessment from this call opens New run
    with the transcript; Auto for new calls is `ai_settings` `call_auto_actions`.
  - The page checks for new calls every minute (`router.refresh()`, which reads the page's data again) and on coming
    back to the tab, and says "New call from Fathom: …".
- A lead's Calls tab (`leadCallsFor`, `callsOfLead`): every recorded call with the lead (set-aside ones too), filed
  or not; File it opens the new-transcript question (`call-question.tsx`, `answerCall`, v137AskCall): Not about this
  client (filed as none), Just file it (under the lead's stage), Move and run it (filed, the lead moved to the next
  stage, that stage run with the call; in Client review, the review again).
- Folders and call types (v144Manage, v144Save; `folders-types.tsx`, `saveFoldersTypes` in the calls actions, `names.tsx`):
  a window from Tasks' header and Calls' filter row, for the whole team. Client folders (the folder filter's list: every
  call's folder, every folder set on a call and the team's own, `call_folders`), each with its count of calls (every call
  the page knows: Fathom's list, the saved details, the post-call actions, `callsByFolder`); AI Paragon (internal) and No
  client yet are "Set on its own". Renaming a folder sets the new name on every call in it (`call_meta.folder`, with
  updated_by); deleting one takes it off the calls it was set on (they are filed by their people again, and the message
  says how many stay under it that way, `keptAfterDelete`); Add folder keeps it in `call_folders` (a list of names,
  saved as the current dashboard saves a setting). Call types: each button and its built-in types, renamed in
  `call_type_names` ({key or cat:<button>: name}, '' for the usual name, merged into the row read fresh); the team's own
  types renamed on every call (`call_meta.meeting_type`, and the AI's pick on `call_outputs`), added, or deleted from
  their calls (`call_meta` only, so the AI's pick shows again), then `call_types`. Use the usual names; a name already
  there, or under two letters, is refused in the current dashboard's words. The team's names reach every label and picker
  under Calls and Tasks (`TypeNamesProvider`; `typeLabel`, `typeShort`, `catLabel`, `catButtons`, `newTypeProblem`, the
  Slack and HubSpot texts and the set-type message take them).
- Filing a call by its people (v144Match and the v121Folder wrapper; `matchCall`, `filedFolder` in `calls.ts`): a call
  with no folder or client set is filed by a lead with a guest's email (its company, else its name), then a lead at a
  guest's work domain, then a HubSpot contact's company (`hubspot_contacts`, `filingContacts`), then a folder the team has
  with the guest's company name (`knownFolders`: set on a call or in `call_folders`); free mail and the team's own domain
  never count, nor the anonymizer's placeholder. Else folderOf as before, with a company that matches a folder the team
  has taking that folder's name (`normName` drops Inc, LLC, Group, The…). Calls and Tasks read the same (`FilingCtx`).
- Calls' Calendar tab (v144Cal; `calls-calendar.tsx`, `?tab=cal`): a month from Monday, drawn once the page is in the
  browser (the viewer's days), today marked, each day with its first two calls ("10:00 AM <title>", client calls gold)
  and "+N more" (a dot on a phone), how many calls the month has, Previous and Next month (not past this one) and Today.
  The day picked is today when it has calls, else the month's last day with calls; its recordings list beside the month
  (time, minutes, folder, people); one opens on All (`?call=`). Older calls are still in Fathom: Load older calls reads
  older pages (six at most) until they reach the month on screen; they join the All tab too.
- A lead's HubSpot tab, read live (v144HsLoad; `hubspot-live.tsx`, `hubspotLive` in the lead-pipeline actions): Dashboard
  · HubSpot Contact Proxy (`catalyst-hubspot-contact`, the teammate's token as `auth`) answers what HubSpot has for the
  lead's email right now; the box "Live from HubSpot" (read <minutes> ago, Refresh) shows name, email, company, title,
  phone, mobile, website, location, lifecycle, lead status, source, notes, deals, last contacted, next activity, last
  email sent, last reply, in HubSpot since and changed in HubSpot, above the synced copy. HubSpot not answering says why
  ("… The details below are the last copy the sync made."); a contact HubSpot does not have says so. A read is kept a
  minute; never for the anonymizer's placeholder.
- Rename and the client's folder (v157; `RenameBox` in `call-detail.tsx`, `renameCall` in the calls actions,
  `suggestedName`, `cleanCallName`, `matchLead` and `folderLeadOf` in `calls.ts`): ✎ beside a call's title makes it a
  box (the team's name, else Fathom's; Fathom's as the placeholder; 200 characters) with "Use: <suggested name>" under
  it unless that is the name it has: its call type by the team's names (Meeting when none), its client folder (with the
  team's own folder or No client yet, the first names of the people on it: "A and B", "A, B and others"), its date
  ("Proposal · QA Firm LLC · Nov 20, 2026"). Enter or Save name keeps it for the team in `call_meta.title` (update, else
  insert, with updated_by; spaces tidied), "Renamed to X."; empty goes back to Fathom's ("Back to Fathom’s title.");
  Esc or Cancel puts the title back; a refusal says why under the box. Fathom keeps its own title, and search still finds
  it. The team's name shows wherever a call is listed: Calls, Tasks (and what Send to Notion and Send to Asana name it),
  Today's new transcripts and new contacts, a lead's Calls tab and workspace, New run's call picker, Content
  Transformation's Fathom call tab and Use as content source. Open client folder (after Copy transcript): the lead the
  call is filed under (`call_meta.lead_email`, when the page knows that lead), else the lead its people match (a guest's
  email, then a lead at a guest's work domain; never free mail or the placeholder), opens on that lead's Files tab on its
  Calls view (`?tab=files&ws=calls`; the workspace's Files and Calls switch keeps `ws` in the address, so a reload or a
  link keeps the view); with no lead, Calls shows the call's folder (the folder filter, the call left open, "Showing the
  calls in <folder>.").
- Changed on purpose in feedback round 2 (reported to Kser): the Folders and types window is the same on Tasks and
  Calls; File it on a call with no lead opens the client question in the current dashboard, but here File it is only on
  a lead's own Calls tab, where the lead is known, so that case does not come up (the question opens from Today's card);
  a call's live HubSpot read is the tab's own box above the synced copy (the old one was added into the section).
- Send for signature (v177; `src/lib/catalyst/docusign.ts` pure rules, `src/app/(app)/lead-pipeline/docusign-actions.ts`,
  `src/components/catalyst/docusign.tsx` and `docusign-store.ts`): `dsOauth` (start, status, disconnect) and `dsStatus`
  ask Integrations · DocuSign Connect (`docusign-oauth`); `dsList`, `dsSync`, `dsVoid`, `dsSendFile`, `dsSendProposal`
  and `dsFile` ask Dashboard · DocuSign (`docusign`: send, list, sync, void, signed, filed). A file is read on the server
  from the lead files' storage (only a lead-files public address, the row's lead the page's lead, 10 MB at most), so it
  never passes through the browser; the proposal goes as the web page the browser draws (`proposalHtml` in
  proposal-doc.tsx: the document as drawn, with only the style rules it uses, under 900,000 characters for the Server
  Action). DocuSign's window is opened before anything awaits (a pop-up opened after an await is blocked), then sent to
  the sender view (only a docusign.net or docusign.com address); tests hand in `window.__apDsPop`. The list is read at
  most every 20 seconds and shared (`useDsRows`); reading it files any signed copy not filed yet (`dsFile`, which reads
  the list itself, uploads through a signed upload address as the teammate, saves the lead_files row, sends the HubSpot
  copy after, and tells n8n it is filed), then the shell reads the page again (`ap:ds-filed`). `DocuSignTick` (in the
  shell) checks 4 seconds after a page opens and every 5 minutes while visible, only in a browser that has read the list
  once (localStorage `ap.next.ds.on`; dropped when Dashboard · DocuSign answers 404, and the list is then not asked for
  10 minutes), and takes `?ap_oauth=docusign` out of the address after a same-tab sign-in. Changed on purpose: no
  Integrations card (no Integrations page here; Connect with DocuSign is in the Send window, and the list with Cancel
  stays on the current dashboard's Integrations card); the status line shows on a file's preview and the proposal only.
- Sign here now and the signed copy's folder (v178 and v179; the same files, plus `workspace.ts`, `ws-preview.tsx`,
  `proposal-doc.tsx`): `dsSendFile` and `dsSendProposal` pass `here` (Dashboard · DocuSign then gives each signer a
  clientUserId and signs them in order, and the sender view comes back with keep=1), and `DsSent.here` is true only when
  n8n says so. `watchEnvelope(..., here)` keeps DocuSign's window after Send, asks n8n about the envelope first (so the
  line is not Draft for a minute), then `signHere` asks `dsSign` (n8n's `sign`: the recipient view for the next one
  still to sign here; not_sent is asked again up to 4 times) and sends the same window there; `watchSigning` takes the
  return page's message (signing_complete with keep goes to the next signer with `after` complete, without it `finished`,
  which asks n8n up to 12 times every 5 s until DocuSign's notice calls it completed (v181), then reads the list, which
  files the copy; anything else says why with
  `dsAfterText`), and a window closed with no word is asked about once (`closedEarly`). One signing loop at a time.
  `signNow` opens a new window before any await. `dsPending` (someone signing here still to sign, on a sent or opened
  envelope) decides Sign now; `dsOut` (sent in the last two days and out, or completed and not filed) the 2-minute check
  in `DocuSignTick`. The folder: `wsFiles` takes the envelopes and the lead's email, and an upload with source docusign
  and no folder of its own (`FileRow.ds`) takes its original's: the Proposal folder for a proposal envelope, else the
  folder of the envelope's `file_id`, else of a file whose name it was signed from (`dsEnvOfCopy` and `dsOrigByName`, by
  the name `dsFile` writes: "<name> - signed.pdf"; v180: a signed copy can be the original, and `ownFolder` and
  `signedFolder` follow the chain, six steps at most). Worked out as the workspace draws, so nothing is saved and a copy
  someone moves stays where they put it. `dsCopyOf` finds an envelope's signed copy for Open the signed copy. Changed on
  purpose: the filing toast says "next to the original" (or "in the Proposal folder") rather than the folder's name,
  since the list holds the envelopes, not the workspace; and the window takes no `return_to`, so a preview deployment
  also comes back to the live return page. The stub's `docusign` takes `here` and answers `sign` as the current
  dashboard's stand-in does (`/__ds {notSent}`).
- Connect with Fathom (v172; `fathom-connect.tsx`, `fathom-oauth-actions.ts`, `own-connect.tsx`): `ftStatus` reads the
  proxy's `via` ('own' or 'team') and `team` (whether a team key is set; true when the proxy says nothing and a key hint
  exists), and CallsData carries both. The banner and the Fathom window follow them (see Where it stands). Back in the
  same tab, `FathomReturn` (in the shell, next to `NotionReturn`) takes `?ap_oauth=fathom` out of the address, says who is
  connected and reads the page again. The stub's `fathom-oauth` and `/__fathomOwn` (connected, name, setUp, off, starts,
  disconnects) make `fathom-proxy` answer as the teammate's own Fathom while connected (`fathom-connect.spec.ts`).
- Changed on purpose in part 3 (reported to Kser): no Integrations switcher above HubSpot contacts and Calls (the
  sidebar has them under Catalyst); Send to Asana came later (Nov 26, see Touchpoint), and Use as content source came
  with Pipeline 4c; Refresh from Fathom and
  Key ending sit on the banner line; a HubSpot search with no match says so (the old page said no contacts were
  synced); Follow also saves the website it asks for and who added the company; the Assessment card on a discovery
  call says "Next: the Assessment" (the old one said the Growth Plan over the same button); due dates no longer show the
  day before in US time zones; a call's lead box counts the six stages; File it on a lead's page files the call under
  that lead (the old one picked the first lead among the guests).
- What should change? (part 4, `change-ask.tsx`, `askChange`, v125): on each finished document card (the five older
  documents) and on the client proposal. A reason of at least 12 characters goes to `agent_feedback` (target_type
  e1_document, target_id `<lead email, lowercase>:<agent>`, action changes, author the teammate's email); the card counts
  the asks on its document (`lead-page.ts` `asks`, action changes only: Approvals' review marks share the target_type
  and target_id, v143) and the count opens AI settings in the current dashboard. Not on the
  onboarding plan or the client review brief, as before.
- The client proposal (part 4, `proposal.ts` pure rules, `proposal-run.ts`, `proposal-card.tsx`, `proposal-doc.tsx`,
  `doc-actions.ts`; v132 and v138): on the Proposal tab once the assessment is done (or a proposal or a run exists).
  - Write the client proposal asks first (`proposalUses`: the templates in use, what the Proposal stage reads, the
    lead's documents, "Using …"), then `writeProposal` sends the meetings' notes (`composeNote` with no typed notes: the
    CRM record when it is on, the emails, the transcripts; no single call's title) to Catalyst · Client Proposal
    (`catalyst-proposal`) and keeps the run for the team in ai_settings `catalyst_proposal_runs` ({lead email: {t0, by,
    uses}}). The card checks every 8 seconds (`proposalLanded`) and opens the proposal when it lands; after 15 minutes
    it stops and says so. The calls it reads are not filed (only the board's runs file them).
  - Read here draws the newest saved proposal (`data.doc`, else `content_md` read as one) in its brand (its own, else
    the proposal template's in use: `brandVars` CSS variables, the logo, Google Fonts for a font that is not a system
    one), with the chips, the [FILL IN] / [TO CONFIRM] / [ASSUMED] markers and the charts; `?read=proposal` keeps it
    open. The document's styles are the `.prop-*` and `.chart-*` rules in `globals.css`.
  - ✎ Edit makes the title, the subtitle and each section's heading and text editable in place; `saveProposal` applies
    the edits on the server to the row read fresh (`applyEdits`), so only those can change, writes `data.doc`,
    `data.edited`, `content_md` (`docMd`, with a Chart: line under each chart's section) and `edited_by_human`, and keeps
    the agent's version once in `snapshot`. Save as PDF prints the saved version alone in a new window
    (`printProposal`: the page's styles plus letter-page rules; tests set `window.__apPrint`).
- Charts (part 4, `charts.ts`, `chart.tsx`, v138): `checkCharts` checks `visuals` again (two at most, two to twelve
  items each), `layoutChart` lays out a timeline or bars in a 600-wide drawing, with the same numbers as a table for
  screen readers that stands in for the drawing on a phone. A brand color draws the marks only when it stands out on
  white (`inkOf`). In the proposal a chart goes under the section it names (`chartsBySection`), in the onboarding plan and
  client review brief at the end of the ## section it names (`placeCharts`), else at the end.
- Files (part 4, `file-actions.ts`, `files.ts`): an upload goes from the browser straight to Storage (bucket
  lead-files, under the lead's email as stored) at an address signed as the teammate (`startUpload`; a Vercel request
  takes 4.5 MB at most, a file up to 25 MB), then `finishUpload` saves the row and sends a copy to HubSpot after
  answering (Lead File → HubSpot Sync, `after()`), and `indexFile` reads the text for the Ask bot: a Word file on the
  server (mammoth), anything else through Lead File Text Ingest (`file-ingest`). The server fetches only files kept in
  lead-files. Since v145 the tab is the client workspace (below), which has no Index or Re-index, as in the current
  dashboard.
- The client workspace (v145, v146; `workspace.ts` pure rules, `workspace.tsx`, `ws-actions.ts`): a lead's Files tab.
  - Files and Calls; folders on the left (All content, Starred, To organize, a folder per board stage, then the team's
    own), the stage folder cards (the lead's own marked Current), search, a file type, a sort and a grid. Files: the
    older agents' documents (their PDF, Google Doc and slide notes as one row, in the stage folder of their agent), the
    meeting prep (Read opens its tab) and the uploads. Calls: the lead's Fathom calls (in the folder of the stage they
    are filed under) and the uploaded transcripts (Uploaded); "N calls need a folder".
  - Kept for the team in ai_settings `catalyst_ws` ({lead email in lower case: {folders: [{id `wf-…`, name}], items:
    {key: {name, folder, desc, star, source, stage}}}}, keys `a:<agent>`, `p:<stage>`, `f:<lead_files id>`,
    `c:<call id>`), the current dashboard's shape. Star, the folder picker on an item with none, Edit (name, folder,
    description; an upload also Use it as a source, and Delete) and New folder save at once (`wsStar`, `wsMove`,
    `wsEdit`, `wsNewFolder`) and answer with the lead's workspace, which the page keeps.
  - A call moved to a stage folder is filed under that stage (`fileCall`); a move keeps where the call is filed then
    (`stage`), and holds while it is still filed there (v146), with the name and description given in Edit. An item
    whose folder is gone (a stage removed, a folder deleted) is under To organize (`folded`, v146).
  - Upload file (`UploadItem`): a file, or a call transcript pasted in (40 characters at least, kept to 120,000, saved
    as a .txt with its text, category transcript, so nothing reads it again), with a name, a folder (the folder open,
    else the lead's stage), a description and Use it as a source (on by default). The row's stage is the folder's
    built-in stage's agent, else manual; the note is the description; the lead's email as stored (v146).
  - Delete (`wsDelete`, uploads only, asks first): the row, then its stored file, then its entry (v146); a row the
    database keeps says so.
  - What a run reads (`wsSources`, v145WsSources): the lead's uploads with text, under any of its emails as stored or
    in lower case (v146), that are a source (ticked, or a transcript nobody unticked), newest first, 20 characters of
    text at least. Every stage run's notes end with "FILES AND TRANSCRIPTS ADDED TO THE CLIENT WORKSPACE" (8,000
    characters, 3,000 each, `withWorkspace`), the reads list "From the client workspace: …", and they count as
    something to work from. Write the client proposal sends them too.
  - Select and Send to Notion (v151; `NotionDialog` in `notion-send.tsx`, `wsNotionMark` in `ws-actions.ts`,
    `notionDatabases` in the Tasks actions, `pickedOf`, `sendTitle`, `kindWord` and `sentOf` in `workspace.ts`): Select
    in the workspace's header (aria-pressed, as on Tasks) puts a box before each row and the bar under the header: "2
    items picked" (else "Pick items to send"), All shown (adds the items the list shows, in this view), None, Send to
    Notion (off until something is picked) and Done, with Send to Asana before Send to Notion (below). Picks hold across
    Files and Calls; a transcript in both counts once.
  - Send to Notion is Tasks' window (`NotionDialog`, the same databases, the one used last, else one with "task" in its
    name, one entry at a time, a stop halfway with Send the rest, the three steps when nothing is shared, the proxy
    switched off): each picked item is a row named "<item> · <client>" (the client is the lead's company, else its
    name; 300 characters at most) with its kind (File, Transcript, Call, Document), plus "Follow-up: <client>" (not
    ticked to start with), and the note that Notion gets the names only. Entries go in the order the items are listed.
  - What went where (`wsNotionMark`): each item sent gets `notion` {at, by (the teammate's email), db, name} on its
    `catalyst_ws` entry, read fresh and merged (its other fields, other items and other leads kept); after a stop, the
    ones that went. Once everything went, `notion_tasks_db` is the database used last; `notion_sent` (Tasks', per call)
    is not touched. Then picking ends and the message says "3 entries sent to Notion · <database>".
  - Each row shows where it went (`sentOf`): "In Asana · <project_name>" (`asana` {at, by, project, project_name, url},
    as both apps write it) and "In Notion · <database>", the day on hover.
  - Send to Asana (v151Asana, v151AsanaSend; `AsanaDialog` in `asana-send.tsx`, `wsAsanaMark` in `ws-actions.ts`,
    `asanaNotes` and `itemLink` in `workspace.ts`): Tasks' window (see Touchpoint), one task per picked item, its name
    "<item> · <client>" editable in the window, its description the kind, "from <client>’s workspace", the folder and
    the day, "About it: <description>" (else a call's "Summary: …"), and "Open it: <link>" (the file, the Google Doc,
    the call's Fathom link, which now rides on `LeadCallRow.link`); "Tick at least one item, with a name." Each item
    sent gets `asana` {at, by, project, project_name, url} on its `catalyst_ws` entry, read fresh and merged; after a
    stop, the ones that went, and Send the rest. Then picking ends and the message says "2 items sent to <project>."
  - The change log (v153; `logChanges` in `workspace.ts`, run by `put` in `ws-actions.ts` on every save): each item
    keeps `log` [{at, by (the teammate's name), what}], the last 30, the shape the current dashboard writes: "Renamed to
    “X”", "Moved to <folder>" or "Moved to To organize", "Starred" or "Unstarred", "Description changed" or "Description
    removed", "Marked as a source for the stage runs" or "No longer a source for the stage runs". An upload's own
    entry, made with it, is not logged (it is written by `finishUpload`, not `put`, and the rule skips it anyway).
    Edit sends only what its window changed (`wsEdit` takes each field as optional), so a save logs only real changes.
  - The preview panel (v153Open, v153Paint; `ws-preview.tsx` `WsPreview`, on `drawer.tsx`): an item's name is a button
    (inside its `<b>`, so tests that read `:scope > div > b` still do). Head: File preview or Call preview, the folder
    chip (or To organize), the name, who and when (`byLine`: "Uploaded by X · Updated Oct 2, 2026", "AI generated ·
    Updated …", a call's "27 min · people · Fathom · Nov 20, 2026"), Star, ✎ Rename (inline; Enter saves, Esc cancels
    and leaves the panel open) and Move to (the workspace's move, so a call moved to a stage folder is filed under it).
    Tabs Preview, Details, Activity (a tablist, arrow keys). Preview: a document's own text (`content_md` the lead page
    already reads, as markdown; one kept as JSON says so), and since v166 an older agent's document with no saved text
    read from Drive as Read here reads it (its Google Doc, else its PDF: "Reading the document from Google Drive…",
    then the text clipped at 24,000 characters with "Read from the PDF." or "Read from the Google Doc.", "This document
    is kept as structured data." for JSON, "The document could not be read just now." when both fail), an upload's or
    transcript's text as read
    (`wsInfo`, read when the panel opens), a call's post-call summary and next steps (`wsInfo`) and Show the transcript
    (Fathom through `callText`, only on the click); its formats above. Details: name, kind (`wsKindName`), folder,
    filed (a call: Filed under <stage>, Set aside: not about this client, Not filed under a stage yet), formats, people,
    length and call type (`LeadCallRow.type`: the team's, else the AI's pick), who wrote or uploaded it, the date,
    source, sent to; a Description box and, for an upload, Use it as a source, with Save details (`wsSet`, only what
    changed; "Nothing changed." otherwise); Delete for an upload. Activity (`activityOf`): recorded, uploaded or
    written; filed under a stage (call_meta's updated_at and updated_by); post-call actions written; the text read
    (indexed_at); sent to Asana or Notion; every change logged; then "Renames, moves, stars and description changes are
    kept from Nov 26 on." Foot: Open <format> (the first web link; a transcript's "Open the transcript file"), Open its
    tab (a meeting prep), Open in Fathom and Open on Calls (a call), else View related call (`relatedCall`: the newest
    call in the same folder), which opens that call in the panel.
  - "/" (not while typing, not with a window open) puts the cursor in the workspace search.
  - Folder suggestions (v153Suggest, v153Guess, v153SgGo; `WsSuggest`, `guessFolder`, `wsFileMany`): the Calls view's
    "N calls need a folder." says "A folder is suggested for each one, for you to check." with Review suggestions →. The
    window lists each call or uploaded transcript with no folder: its name, date · minutes · people · source, a
    Suggested folder (or Leave in To organize), why, and a tick (on when a folder is suggested). The guess, in order:
    the title names a folder (its name, a stage's short word, or the first word of a stage folder's name of five letters
    or more that is not client, meeting, call, team, first, final or kick; the longest wins; review, call, meeting and
    client never match alone) "Its title says “Proposal”"; its call type is a stage's setup meeting type
    (`LeadPageData.setupTypes`) "Its call type is Onboarding: the Onboarding stage’s meeting"; the latest stage whose
    document was written at or before it "Held after the <doc> was written (Oct 5, 2026)"; else "The client is in
    <stage> now". File N calls files each ticked call put in a stage folder under that stage (call_meta, as a move
    does), then one save puts every item in its folder, with where each call is filed then; "Filed N calls."
- Changed on purpose in part 4 (reported to Kser): deleting a file asks first (the Files page always did); an upload
  whose row cannot be saved takes its stored file back out; Word files are read on the server, not in the browser; an
  upload whose text could not be read says so (the old page said nothing); the question before writing the proposal
  opens at once and checks what it reads inside it (the old one opened only after); a proposal run is kept for the team
  and survives a reload (the old one kept it in one tab); the help under Files says uploads stay with the lead (the old
  one said they land in the shared knowledge base, which lead uploads never did); the stage picker has no "✎ Type your
  own…".

- Run on every report (v143RunBtns, `RunButton` in `lead-view.tsx`): each report tab of a lead's page (the prospect
  brief, the consultation guide, the assessment, the proposal, and the onboarding plan and client review brief when
  their tabs show) has Run ("Run assessment", the card's words) before it is written and Run again after, with the
  current dashboard's tooltips. Either opens the stage question without a move (`askFor(stage, false)`, v136Ask with
  move false): only that report runs, the stage saved for the lead does not change, and the tab says Catalyst is
  writing it until it lands (while it runs the lead shows in that report's stage, as on the board, `viewStage`). A
  lead with a run under way takes no other run (`stillWriting`). The follow-up guide has none: no stage runs it.
- Changed on purpose in feedback round 1 (reported to Kser): a report not written yet has its Run inside the box that
  says so (the old page added a second line, "Not written yet." with the button, above it).
- Changed on purpose in feedback round 3 (reported to Kser): a stage of the team's own picks only the team's own
  meeting types, as its window offers (a saved built-in key reads as none); the Overview's Documents tab leaves out a
  stage that runs nothing; Prospect research can't be taken out in Edit stages either (the server refuses a list
  without it); a lead's Files tab count is the workspace's items (it counted every PDF and Google Doc link); an upload
  from a stage folder whose stage is meeting prep is saved with stage manual (the Files page groups by the older
  agents); the windows' long names wrap on a phone, and so do the tabs' (a long unbroken stage name widened the page).
- Changed on purpose in feedback round 4 (reported to Kser): Select stays Select (pressed) with Done in the bar, as on Tasks (the old
  header button turned into Done); after a stop the rows that went say In Notion at once (the old page showed it only
  after the window closed); a failure to save where they went says so (the old page let it pass).
- Client files (v166; `src/lib/catalyst/client-files.ts` pure rules, `client-files-load.ts`,
  `src/components/catalyst/client-files-view.tsx`, `src/app/(app)/client-files`; v166CfHtml): Catalyst's page after
  Calls, `/client-files` (the current dashboard's `/dashboard/client-files`), "Documents attached to their client
  records, with previews and downloads." It reads the 500 newest `lead_files` rows with a `lead_email` (`cfRows`) and
  the board's leads for each client's name, company and page. "3 files · 2 clients · 1 transcript", Add a client
  document (Today's window, `AddDocDialog`: the client's Files tab with the upload open), a search ("Search files or
  clients…": the file's name, its client and company, its note), Client ("All clients", then each client with its
  count, by name) and Kind (Files and transcripts, Files, Transcripts), 40 at a time with "Show N more of M". A row: a
  type badge (TXT for a transcript, else the file's ending in capitals, else FILE), the name, the client as a chip
  ("Pat Example · Example Ridge Advisors"; a client the board does not know by its email), Transcript (category
  transcript), From HubSpot (`hs_file_id`, source hubspot or a `hubspot/` path), "Added by <before the @> · <day>",
  Preview (the client's Files tab with the file open in the workspace's preview panel: `?tab=files&file=f:<id>`, which
  the workspace reads once; closing the panel drops it from the address; a file not in the workspace any more says
  "This is the client’s workspace. That file is not in it any more.") and Download (the file's web address, a new
  tab). None: "No client documents yet" and "Use Add a client document to attach a file to a client record."; "No file
  matches." when the filters leave none.
- Changed on purpose in v166's Catalyst parts (reported to Kser): Preview shows only on a file whose client the board
  knows (the old one opened a lead page for any email); the page's stats and Add a client document sit on a line under
  the heading (the page header is drawn before the data is read); Client files counts are of the files read, as the old
  page's.
- Changed on purpose in v153's port (reported to Kser): Edit saves only what its window changed (the old window wrote
  the name, folder and description every time, so with v153's log a save with nothing changed logged a rename, a move
  and a new description); a filing that stops halfway still saves the folders of the calls it filed and unticks them,
  so filing again sends only the others (the old one filed them in call_meta but left the workspace unsaved); the
  suggestions window keeps its title while the calls behind it change; an uploaded transcript has no Open on Calls
  (it is not a Fathom call); the panel reads a call's filing and post-call actions from the database when it opens
  (the old page used what it had loaded).
- Changed on purpose in v156 and v159 (reported to Kser): a run with a Required input missing is refused by the server
  too (the old page only held the button back), and the proposal's "needs the assessment" is said before that; an
  example file is uploaded as the teammate (the old page used the public key) and one not kept in this project's
  guide-files is dropped on save (the old page kept any web address); a template document whose row cannot be saved
  takes its stored file back out; When it runs shows on a stage of the team's own as soon as a meeting type is picked
  in its window (the old one only when it had one when opened); a stage renamed on the board onto the name of a removed
  stage is refused too; Client 360's chip shows the stage the board shows (a lead being written for shows in that run's
  stage, as on the board).

- Changed on purpose in v157's port (reported to Kser): a call filed under someone who is no longer a lead opens the
  lead its people match (the old page opened the address it was filed under, which no lead had); the team's name shows
  on a lead's Calls tab, the workspace, Today and New run's picker whatever was read first (the old page showed it once
  Calls' details had been read); v157's Deliverables half (reports only, the client in bold, Open client folder per
  row) came with the Canvas port (Dec 1, see Canvas).

## Touchpoint
- Tasks (part 1, `tasks.ts` pure rules, `tasks-load.ts`, `src/components/tasks/tasks-view.tsx`, `src/app/(app)/tasks`;
  apTkHtml as v121 redefined it): the post-call to-dos.
  - The cards: every call whose post-call actions are written (`call_outputs` status done) and have next steps, open
    ones first, then the newest by `call_start` (else `created_at`), 40 at most (`taskCards`).
  - The type buttons over them (`taskButtons`, the same as Calls'). The pick is the address's (`?type=`); a picked kind
    with nothing in it shows everything again, unless it is one of Erica's three (`shownCat`).
  - The calls are filed in client folders, the folder with the newest call first (`taskFolders`); a folder folds up.
  - Each call: its title (the team's, else `call_outputs.call_title`, else "Call"), the day, "in Asana · <project>"
    once its tasks were sent there, Open call (`/calls?call=<id>&seg=post`), the type picker with + New type…, the
    people line, Edit people and client, and the ticks (`tickTask`, which reads the tasks again before saving).
  - The reads are Calls': `readCallRows`, `callLeads`, and Fathom's first page, waited for 4 seconds
    (`ftList(undefined, 4000)`), as the current dashboard waits. Without Fathom a call has only the people the team
    saved on it, and its folder follows `folderOf` with no call (v121Folder: no people and no folder set means the team's
    own call only when its type is internal or dev). A call Fathom did not list gets a stand-in call for Edit details,
    built from its post-call actions, as apCxEdit does.
  - Send to Asana (v143's apCxAsana and apCxAsanaSend; `src/lib/asana-browser.ts`, `src/components/tasks/asana-send.tsx`,
    `src/app/(app)/tasks/asana-actions.ts`): Send to Asana on the pick bar, before Send to Notion. The window
    (`AsanaDialog`, shared with the client workspace): Project (the one used last in this browser, else the first),
    Assignee (optional; Unassigned and the workspace's people), then a row per task: ticked (the picked ones, else the
    open ones), its due date (the task's) and its description ("From the call “<call>” on <day>", Owner, Why,
    Recording: the Fathom link), each editable; Send to Asana makes a task each, one at a time ("Sending 1 of 2…").
    Then `call_outputs.asana` = {at, project, project_name, url `https://app.asana.com/0/<project>/list`, tasks: [{gid,
    name, url}]} (`asanaMarkCall`, read fresh; Send the rest adds to it), the call says "in Asana · <project>", picking
    ends, and the message says "N tasks sent to <project>." A stop halfway says "1 sent, then Asana stopped: <why>
    Send the rest picks up from there.", saves and unticks the ones that went, and Send the rest sends only the others.
  - Which way it goes: with an Asana token saved in this browser (localStorage `ap.next.asana.pat`, with
    `ap.next.asana.ws`, `.project`, `.user`; this app's own keys, as the two apps are on different addresses) the
    browser calls Asana itself (GET /workspaces, /projects, /users?workspace=, POST /tasks), so the token never reaches
    the dashboard's server or the database. Otherwise the server asks Integrations · Asana Proxy (`asana-proxy`:
    projects, users, then create with one task at a time, so a stop knows which went). The proxy saying not_connected,
    being switched off (404) or having no projects shows Connect Asana in 3 steps (`AsanaSteps`, v143AsSteps: make a
    token at app.asana.com/0/my-apps, paste it, Connect, which checks it with GET /users/me and keeps it only if Asana
    takes it), then the window carries on with the token. A saved token Asana refuses (401) is dropped and the steps
    show: "Asana didn’t accept the saved token. Connect again:". A project with no access says Asana's reason (else
    "You don’t have access to that project in Asana."); Asana down says "Couldn’t reach Asana. Try again in a minute."
    The window says which way it sends; with the token it has Disconnect.
  - Connect with Asana (v167; `src/lib/asana-oauth.ts`, `OwnConnect` in `asana-send.tsx`, `asanaOauth` in
    `asana-actions.ts`, `asana-return.tsx`): every place that asked for the 3 steps now offers Connect with Asana first,
    with the 3 steps folded under "Use a personal access token instead". The button opens a window (opened before
    anything awaits, then sent to Asana's sign-in address from n8n's `start`), the teammate signs in and clicks Allow,
    and Asana sends them to the return page on the current dashboard's site (`https://aiparagon.vercel.app/oauth-done.html`,
    in krever1/aiparagon), which tells this page (postMessage `{type: 'ap-oauth', provider: 'asana', ok}`, taken only
    from `DONE_ORIGIN`) and closes. In case Asana's pages cut the link between the windows, the page also asks n8n
    (`status`) every 4 seconds for 4 minutes. Then "Asana connected as X." and the window carries on. A browser that
    blocks windows goes to Asana in this tab and comes back with `?ap_oauth=asana&ok=1` (or `&error=`), which
    `AsanaReturn` (in the shell) says in a toast and takes out of the address. Saying no in Asana, a sign-in left too
    long, not set up and the workflow switched off say so (the last two open the token steps).
  - What the browser holds: the teammate's own hour-long token, asked of n8n (`token`, renewed there when under 2
    minutes are left) when something needs Asana and kept in this page only (`ensureOwn`: at most every 30 seconds while
    not connected), never in localStorage. The order is: a token pasted in this browser, then the teammate's own
    (`ownToken`, the browser path, so the window says "Sending with your own Asana (X)."), then the team's proxy, where
    the window says "Sending through the team’s Asana connection in n8n. Connect your own Asana to send as you." (the
    link shows Connect with Asana in the window). A
    refusal on the own token asks n8n once more before saying so. The Asana card says "Connected as X · your own Asana,
    on any computer." and Disconnect (asks first) ends the login at Asana and in n8n (`disconnect`).
  - The Asana card under the to-dos (`AsanaCard`): Connect Asana (the 3 steps in a window) or, with a token in this
    browser, Disconnect (asks first: "Disconnect Asana in this browser? Tasks already sent stay in Asana."), and a link
    to the open Asana tasks, which are still browsed in the current dashboard.
  - Fold and remove (v143): each call has a caret before its title that folds its tasks up, kept in this browser
    (localStorage `ap.tk.shut`, {call id: 1}, the current dashboard's key and shape). Each task has × ("Remove this
    task"; shown on hover, always on a touch screen): `removeTask` reads the row fresh, takes the task out of
    `call_outputs.tasks` for the team (v143TkDel) and gives it back with its place; the message "Task removed: <task>"
    has Undo, which puts it back at that place (`restoreTask`, read fresh too; nothing when it is back already). The
    page hides a removed task until its data comes back without it.
  - Select (v143) and Send to Notion (v144Notion, v144NotionSend, v144NtMark; `notion-send.tsx`, `src/app/(app)/tasks/actions.ts`):
    Select on a call opens it (when folded) and puts a box before each task, with the pick bar under them ("2 picked",
    else "Pick the tasks to send"; All, None, Send to Notion, Done). Send to Notion reads the databases shared with the
    n8n Notion connection (Dashboard · Notion Proxy, `notion-proxy`, action databases), the database used last
    (`notion_tasks_db`, {id, name, by, at}) and what this call sent before (`notion_sent`, {call id: {db, name, n, at,
    by}}): "Already sent N to “…” on <day> by <who>. Sending again adds new entries." The database picked is the one used
    last, else one with "task" in its name; the picked tasks are ticked (else the open ones), and a follow-up entry
    ("Follow-up: <call> (<day>)") is ticked too. Each becomes an entry (action add, its title "<task> · <call>", 300
    characters at most), one at a time; a stop halfway says how many went, unticks those, keeps the count, and Send the
    rest sends only the others; then "N sent to Notion · <database>". No database shared shows the three steps to share
    one and Check again; the proxy switched off says so.
  - Connect with Notion (v168; `notion-connect.tsx` `NotionConnect`, `src/app/(app)/tasks/notion-oauth-actions.ts`
    `notionOauth`, `notion-return.tsx`): the proxy uses the teammate's own Notion when they connected it (n8n reads
    their login), so the browser holds no Notion token; `notionStart` and `notionDatabases` also ask Integrations ·
    Notion Connect (`notion-oauth`, status) and return `own` {connected, name, since}. The window says "Sending with
    your own Notion (<workspace · person>)." or "Sending through the team’s Notion connection in n8n. Connect your own
    Notion to pick the pages yourself.", which opens the connect panel (Back reads the databases again). With nothing
    shared and not connected: Connect with Notion first, then "Or share a database with the team’s Notion connection in
    n8n:" and the steps; connected with nothing picked: "Your Notion connection has no databases yet." and Pick pages
    again (no team steps, they would not help); connected, Database not in the list? offers Pick pages again. A proxy
    answer of code notion_reconnect ("Your Notion connection stopped working. Connect Notion again.", the proxy drops the
    login) shows Connect with Notion under the error. `NotionConnect` is Connect with Asana's window flow (opened before
    any await, the return page's message from `DONE_ORIGIN` with provider notion, n8n asked every 4 seconds for 4
    minutes, Cancel, the same tab when windows are blocked); Pick pages again waits until the login's `since` moves,
    since status answers connected from the start. After connecting, the window reads the databases again. Back in the
    same tab, `NotionReturn` (in the shell, next to `AsanaReturn`) takes `?ap_oauth=notion` out of the address and says
    who is connected. The current dashboard also has Integrations' Notion card (Yours and Team, Pick pages, Disconnect)
    and the Notion page's lines; neither page is ported here.
  - Folders and types (v144) by the heading: see Catalyst.
- Tasks as one list (v166, Erica's mockup; `src/lib/touchpoint/task-list.ts` pure rules, `src/components/tasks/all-tasks.tsx`
  `TasksSwitch`; v166TkHtml): above the page, "6 open tasks · 3 overdue · 1 due today. Clear owners and direct links to
  the work.", a switch All tasks | By call (All tasks first and the usual one; the choice kept in this browser,
  localStorage `ap.next.tk.view`, 'calls' for By call) and New task (the team task window). By call is the page as it
  was (Team tasks, the post-call to-dos by folder, the Asana card), kept mounted and hidden while All tasks shows. All
  tasks is one card: Search tasks… (the title, where it is from and its owner) and Open tasks (n) / Overdue (n) / Due
  today (n) / Completed (n); every to-do of every call whose post-call actions are written (`callTodos`, from every
  `call_outputs` row read, not only the 40 cards; the call's title is the team's, else the actions') and every team
  task (`teamTodos`), each with a tick (a to-do's `tickTask`, a team task's `setTaskDone` with its Undo; then the page
  reads its data again), the title, a chip (Overdue · Nov 26 red, Due today amber, Due Dec 4 blue, No due date grey for
  a team task, Done · <day> green), "<where> · <owner> · <product>" (Catalyst for a to-do, Touchpoint for a team task)
  and View task (a team task's window; a to-do's call at its post-call actions, `/calls?call=<id>&seg=post`). Open:
  overdue (the oldest first), due today, then by due date, then those with no date; Completed: newest done first (a
  to-do's `done_at` when the row has one, else when its row last changed). 30 at a time.
- Changed on purpose in v166's Tasks (reported to Kser): a to-do's row key carries its call's row (two calls can have a
  task "a"); the By call view includes the Asana card (it sat under the page before); the switch is a tablist, as the
  old one was.
- Changed on purpose in Send to Asana (reported to Kser): a stop halfway stops and offers Send the rest, as Send to Notion
  does (the old page went on past a failure and said how many did not go through); the team's connection is asked one
  task at a time, so it is known which went; the assignee list comes from the team's connection too (the old page
  offered one only with a token in that browser); the window says which way it sends and has Disconnect for the token;
  the toast counts every task sent from the window, Send the rest included; Tasks' Asana card no longer lists the open
  Asana tasks (they are still in the current dashboard, linked from the card).
- Changed on purpose on Tasks (reported to Kser): the heading line reads
  "Touchpoint · Home and tasks" like every ported page (the old page said "Touchpoint"); the heading's tooltip leaves
  out Send to Asana; a failed read of the post-call actions says so (the old page said "None yet"); the open count is
  the calls shown under the picked button, before and after ticks (the old one changed what it counted after a tick);
  a tick reads the tasks again first, so it never undoes a teammate's tick. On Calls too: the type buttons follow the
  current dashboard's order, Client work before Internal development (the Calls port had them the other way round).
- Approvals (part 2, `approvals.ts` pure rules, `approvals-load.ts`, `src/components/approvals/approvals-view.tsx`,
  `src/app/(app)/approvals`; nwApprovalsHtml as v117 and v127 left it): one list of everything waiting for a person.
  - What waits (`approvalItems`), in the current dashboard's order:
    - failed content requests (content_requests with status error, among the newest 60), opened on Content
      Transformation's Drafts here, where Try again is (since 4a; one made from the briefs on Marketing Generation);
    - the newest organic brief (agent_outputs, intel_tracker intel_brief) and the newest ads brief (creative_briefs)
      while undecided (no brief_approval decision, or the newest one is reopened or edited). A brief's line is the
      first item of its snapshot (agent_outputs.snapshot by run id, the newest that reads), else its TL;DR or its
      hooks; an ads brief 14 days old or more says so. Review opens the briefs page;
    - the ad images of the three newest book a call and low-ticket campaigns (agent_outputs low_ticket_content, the
      newest row per run; its data is a JSON string) that nobody has approved or turned down (agent_feedback
      ad_image_variant by file, the newest decision): "Ad 2 · <offer>", the campaign's hook for that image
      (funnel_packages ad_variations.hook_variations, empty ones dropped first, as v97LtLoad does) else the image's
      label, and how many of the campaign's ads are approved. Review opens Marketing Generation;
    - content drafts not marked ready (agent_outputs content_generation content_draft, newest 60; a draft_review row
      with action ready), with Check and approve to Content Transformation's Drafts here, at that draft (since 4a;
      one made from the briefs on Marketing Generation, in the current dashboard);
    - the Intel Tracker's pending replies (engagement_drafts), newest first;
    - the board's leads waiting on a person (`leadWaits`, v143LdItems; `inApprovals` in `catalyst/view.ts`): not a weak
      fit (`fitTone` bad: weak or disqualified), nothing being written for them, not the anonymizer's placeholder, by
      their own stage only, newest first. Its document not written yet: "Lee Ready · Ready Example LLC", "Next:
      Assessment report", tags Lead and the stage's name, Open lead to the lead's page at that tab, nothing to approve.
      Its document written (a row of its own, not only a link on the lead) and not reviewed since: "Ready for review:
      Assessment report", tags Ready for review and the stage's name, Review to the lead's page at that tab and Mark
      reviewed. Reviewed (`isReviewed`, v143Reviewed) is the newest agent_feedback row with target_type e1_document,
      target_id `reviewKey` (`<lowercase email>:<agent>`, plus `:<stage>` for meeting_prep) on any of the lead's
      emails, action reviewed or reopened, counting only when it says reviewed and was made at or after the document.
      Mark reviewed writes that row (the stage's agent, action reviewed, "Reviewed in Approvals", author the teammate's
      email; key `lead:<email>:<stage>`), Undo one with action reopened ("Undone in Approvals"); the message says
      "Marked reviewed" / "2 marked reviewed". Only from a whole read of the leads, their documents and the marks;
    - open comments (dashboard_comments where resolved is not true, the newest 40): "Comment from <author>" (an email's
      part before the @), the comment, Resolve, and Open where it was left, by its target_key: `e1:<email>:<agent>` a
      lead's page here at that document's tab (the lead found by any of its emails; the board when none has it),
      `brief:<run>` the briefs and `funnel:<run>:<part>` Marketing Generation in the current dashboard, anything else
      the Intel Tracker there, where the current dashboard always sent it. On Nov 11 the live table held 14
      comments (brief, e1 and funnel keys), none open.
    - since v166, first of all and first after All in the tabs (Deliverables), the deliverables waiting on a person
      (`deliverableItems`, v166DlvItems; `DelivRow`): each meeting recap (agent_outputs agent deliverable, the newest
      40) not marked ready (`data.status` ready), and each client's newest client proposal (the newest 60; never the
      anonymizer's placeholder) unless the newest reviewed-or-reopened mark on it (agent_feedback agent client_proposal,
      target_type e1_document, target_id `<lowercase email>:client_proposal`) says reviewed and is as new as the
      proposal. A recap: its title (else "Meeting recap · <company or name>"), "A recap for the client, waiting for a
      check before it is sent." or, with [TO CONFIRM …] or [FILL IN …] in it, "N things marked TO CONFIRM. Open it to
      settle them before it goes to the client." and nothing to approve; Mark ready sets `data.status` ready and
      `data.ready` {at, by} (as the recap reader's Mark ready), Undo back to draft (`ready` null); Review opens it in
      Deliverables' reader (`/deliverables?recap=<id>`). A proposal: "<data.doc.title or Proposal and scope> ·
      <company or name>", "The client proposal, waiting for a read before it goes to the client."; Mark reviewed writes
      that mark (action reviewed, "Reviewed in Approvals", author the teammate's email), Undo one with action reopened
      ("Undone in Approvals"); Review opens the lead's Proposal tab with the proposal open (`?tab=proposal&read=proposal`).
      Tags Deliverable (Canvas's purple) and the client; product Canvas. Keys `dlv:recap:<id>` and
      `dlv:prop:<id>:<email>`; the message says "Marked ready" / "Marked reviewed". Today's decision count, its tile line
      ("Briefs, ads, leads and deliverables"), the queue and the sidebar's count include them. A proposal is listed only
      from a whole read of its marks.
    Every page Review opens but a lead's, a draft's and a failed request's is still in the current dashboard (`out`:
    "Opens in the current dashboard"); a campaign cannot be opened at itself from here.
  - The tabs (`viewOf`): All, each kind with something waiting, then Skipped. The tab is the address's (`?tab=`); a tab
    left with nothing in it shows All and All becomes the choice (as V107D.filter does), so a later skip or undo does
    not jump back. All shows five replies and a line for the rest. Replies more than a week old are out of the counts
    and sit under Older than a week on Replies (v117: Replies says 0 when only those are left). 20 rows at a time.
  - Approve, one or several (the boxes, Select all; `approveItems`, one at a time, the first failure stops the rest):
    a brief's decision in agent_feedback (brief_approval, approved, "Approved in Approvals"), an ad image's
    (low_ticket_content, ad_image_variant, target_id the image's file; Marketing Generation and Landing pages count
    these), a reply's status in engagement_drafts with its agent_feedback row (engagement_draft, "Reviewed on the
    dashboard"), author the teammate's email; a comment's Resolve sets resolved and resolved_by (the teammate's name,
    as the document's own comments do). Drafts, failed requests and leads are not approved from the list. The message
    that confirms has Undo (`undoItems`: reopened, "Undone in Approvals"; a reply back to pending; a comment open
    again, resolved_by cleared); it says "Comment resolved" / "2 comments resolved" when every row was a comment.
  - Skip keeps a row out for now in this browser only (localStorage `ap.nw.skip`, as the current dashboard; the two
    apps are on different addresses, so they do not share it), with Undo and Bring back. Nothing is saved.
  - A reply's Review opens it in full: the post it answers (only a web address), the draft to change (saved when it
    changed, then approved), Copy, Approve, and Reject, which asks why first (v127: six reasons and a note, `whyText`,
    saved as the decision's feedback); Cancel, the X or Esc keep the reply.
  - On Nov 11 the live data had 4 ad images waiting (two campaigns), no content requests, no content drafts, no open
    comments and 3 leads (none with a fit rating).
  - The board's leads are read once per visit: `loadApprovals({pipeline})` takes Today's read of them.
- Approvals opens a reply's window from the address once (`?review=reply:<id>`, a reply on Today's list); closing it
  drops the word from the address. The Skip store is `src/components/approvals/skips.ts` (`useSkips`), shared with Today.
- Statuses and dates (v155; `seen.ts` pure rules, `seen-save.ts`, POST /api/seen, `src/components/approvals/status.tsx`):
  - A row on Approvals: the title without its day (`tidyItem`; "Organic brief", not "Organic brief · Nov 14") and the
    tags without the item's own day; the day as a chip on the right ("Monday, November 23", the year when it is not
    this one; the whole date and time on hover); the first tag, the kind, in its own colour (brief blue, ad gold, draft
    green, reply purple, lead amber, comment grey; `KIND_TONE`; a lead whose document is ready is tagged Lead); and a
    status: New (its first day, nobody has opened it), Needs review, or Under review (someone on the team opened it:
    who and when on hover). Not on a request that failed or a lead waiting on its next run (`wantsStatus`). Today's
    list shows the same kinds and statuses.
  - Opened is kept for the team in ai_settings `review_seen` ({key: {by, at}}, the last 60 days, written at most once in
    six hours per person, `shouldMark`): Review on an Approvals row (not a skipped one) or on Today's list, and a brief
    with no decision opened on the briefs page (`RecordBar`'s effect). The keys are the current dashboard's: an
    Approvals row's own key, a lead's with its email as the lead keeps it (`seen` on the item when the case differs),
    and `brief:<agent>:<run>` for a brief, so a thing opened in either app reads Under review in both. A Route Handler
    with keepalive, as the click leaves the page.
  - A brief's record bar (`briefStatus`, nwBrPill): Approved or Changes requested, who and when on hover; else Under
    review or Needs review.
  - Dates the US way across the app: "Nov 23" (`dayText`, `dayOf`, `ad-testing` and `intel`'s own), "Nov 23, 2026"
    (`dateText`), "Mon, Nov 23, 4:07 PM" (`whenText`), "Monday, November 23" (`longText`, `todayText`), "Oct 15 · 6:00 AM"
    (`dateTimeText`), "Nov 20 to 21" (`spanText`), 12-hour times. No en-GB is left in `src`.
  - Back (`app-shell.tsx`) is filled in gold, and from 1640px wide says where it goes ("Back to Today"; `back-to`,
    `back-word` in the tests).
  - The current dashboard's top bar "Live · updated 4:07 PM PST" (v155, v160) came over in v163: see the Live line
    under How it is put together.
- Today, Erica's homepage since v154 (`home.ts` pure rules, `today-load.ts`, `prefs.ts`, `src/components/today/today-view.tsx`
  and `team-tasks.tsx`, `src/app/(app)/today`, `src/app/api/today/route.ts`; v154Html as v155 left it, with the older
  parts below):
  - The hello line: "Touchpoint · Monday, November 30", "Good afternoon, Kser." (the first word of the teammate's name;
    morning before noon, afternoon until six) and "3 things need your attention. Your latest updates are below." (the
    list's items and the Catalyst card's), with Take the tour, New task and Review approvals. The server draws them in
    UTC, the browser in the viewer's own time zone once the page is in it (`data.now`, then the clock by the minute).
  - Four numbers (`v154Tiles`), each opening where it counts: Awaiting your decision (what Approvals lists less a
    request that failed; Approvals), Keep work moving (every open post-call to-do and open team task, with how many are
    overdue and due today, `taskCounts`; Tasks), Client relationships (the lead moves of the last 7 days, from
    ai_settings `catalyst_moves`; scrolls to Pipeline changes) and Since your last visit (unread updates; the updates,
    Unread only). The Catalyst card (below) comes next when there is anything.
  - Needs your attention (`queue`): one list, in this order: tasks overdue in the last 14 days (newest due first) and
    due today; the agent issues (`issues`: a run that did not finish in the last 14 days, post-call actions that failed,
    a content request that failed, the HubSpot sync not run for 13 hours); the decisions Approvals lists (`decisions`:
    the kind first in its colour and the v155 status, then the rest of the tags and the product; a reply opens in its
    window on Approvals, the rest where Approvals sends them; opening one marks it Under review); then tasks due in the
    next 7 days and team tasks with no date. Tabs All, Approvals, Tasks, Agent issues, four shown. View all N items
    opens Needs your attention (`/attention`, on the same tab: `?tab=approvals`) since v166 (it showed every row in
    place). A call's to-do opens Tasks; a team task its own window.
  - Latest updates (`feed`): the last 30 days, newest first, by day (Today, Yesterday, the day): lead moves, Catalyst
    documents (by their stage's name), meeting recaps and client proposals, recorded calls (Fathom's first page), new
    HubSpot contacts, the two newest briefs of each kind (Approved, Changes requested, else Needs approval), drafts,
    campaigns, sign-ups, files added to the knowledge base and agent runs, each with its product, category and status,
    opening where it happened (a page still in the current dashboard opens there; a meeting recap opens in Deliverables'
    reader, `/deliverables?recap=<id>`). An update is unread while it is newer
    than the person's base and not opened; opening one marks it, Mark all read moves the base to now; All updates or
    Unread, and a category. A read that failed says which ("Could not load the files. The rest is below.").
  - Each person's own (`prefs.ts`, POST /api/today: read, allRead, quick): kept where the current dashboard keeps it,
    ap_prefs `prefs.rd.v154` ({base, read: {key: ms}, quick}); the row is read fresh and only that part replaced, the
    person's other saved workspace kept. A missing base is a week back; read marks over 31 days old are dropped. A Route
    Handler with keepalive, as opening an update also leaves the page. See Gotchas.
  - Quick start (`QUICK`): nine choices, the usual four (Run a new lead, Run a deliverable, Make an ad campaign, Add a
    client document) unless the person picked up to six with Customize ("Pick at least one.", "Pick up to 6.", Use the
    usual ones). Run a new lead opens New run; Run a deliverable asks for a client and a stage's document, then opens
    the board's run question without a move (Meeting recap and next steps opens Make a deliverable on Deliverables
    here, with the client picked: `/deliverables?make=1&lead=<lead>`); Add a client document asks for a client and opens
    its Files tab with the upload open (`?tab=files&upload=1`, which the workspace reads once); Make an ad campaign opens
    the current dashboard; Write a meeting recap (`/deliverables?make=1`), New task, Turn content into a post, Put a
    landing page live and Log a result open here.
  - Pipeline changes: the three newest moves with from and to, and Open lead pipeline. Recent agent runs (`runLines`):
    the Pipeline agents' eight newest runs, the three newest post-call actions and the Catalyst runs being written,
    newest first, five shown, Done, Running or Needs attention, each opening where it ran, with the counts. All runs
    opens Agent runs (v166; it opened Runs & uploads).
  - The team's own tasks (`task-actions.ts`, `team-tasks.tsx`; v154TaskDialog, v154TkHtml): New task (what needs to
    happen, client or workspace with the leads' companies suggested, a due date, tomorrow unless changed, and notes)
    saves to ai_settings `team_tasks` ({items: [{id `tt-…`, title, client, due, notes, done, by, created_at, at, done_at,
    done_by, edited_by}]}, 300 at most), read fresh and changed one task at a time (`patchSetting`), so a teammate's
    task saved in between stays. A task's own window: Save, Mark done or Mark not done, Delete (asks once more). Tasks
    has a Team tasks card above the post-call to-dos: the open ones with a tick and Open, the done ones folded; a tick
    says Task done with Undo.
  - The page reads its data again every 10 minutes while open (`html[data-today-refresh="on"]` while the timer is set).
  - Latest updates shows the newest seven; View all updates opens the Updates page (v161). Today and Updates share the
    card (`FeedCard` and `useHomePrefs` in `src/components/today/feed.tsx`, `feedOf` and `searchFeed` in
    `src/lib/touchpoint/updates.ts`).
- Updates (v161; `src/app/(app)/updates`, `updates-view.tsx`): the sidebar's Updates, `/updates` (the current
  dashboard's `/dashboard/updates`). Every update Today's Latest updates lists, the last 30 days, newest first by day
  (Today, Yesterday, the day, in the person's zone), with All updates or Unread, the category, a search (the words, the
  product, the category and the status) and Mark all read; each update opens where it happened. What is read is each
  person's own and the same as on Today (ap_prefs `prefs.rd.v154`, POST /api/today), so reading on one page reads on the
  other. It reads the same data as Today (`loadToday`) and again every 10 minutes while open.
- Needs your attention (v166; `src/app/(app)/attention`, `src/components/today/attention-view.tsx`; v166AttHtml):
  `/attention`, Touchpoint, not in the sidebar (Today's View all opens it; the top bar says "Touchpoint › Needs your
  attention"). "Your decisions, outstanding tasks and agent issues in one queue. Overdue work and blockers first, then
  decisions." One card: "N items to address", the tabs All, Approvals, Tasks and Agent issues with their counts
  (`?tab=approvals|tasks|issues`), Today's whole queue (the same rows, `useQueue` and `QueueRow` in `home-bits.tsx`,
  which Today uses too), 30 at a time with "Show N more of M", and "Tasks due in the next week and team tasks with no
  date are listed after the decisions." · "Opening an item does not finish the work." It reads Today's data
  (`loadToday`), and again every 10 minutes; opening a decision marks it Under review as on Today.
- Agent runs (v166; `src/app/(app)/agent-runs`, `src/components/today/agent-runs-view.tsx`, `agentRuns` and `RUN_AGENTS`
  in `home.ts`; v166Runs, v166RunsHtml, V166_AGENTS): `/agent-runs`, Touchpoint, not in the sidebar (Today's All runs
  opens it). "1 needs attention · 2 running" (`runsLine`), "Each run links to the item it made." and Run an agent;
  the tabs All, Needs attention, Running and Done with their counts (`?tab=attention|running|done`); 40 at a time. The
  rows, newest first: every run of the 40 read (Done "Wrote the organic brief", "Wrote the ads brief", "Wrote the
  campaign", "Wrote the funnel", "Wrote a draft", "Wrote a strategy read", else "Finished", opening that agent's page
  (Marketing Generation in the current dashboard); Running "Working on it"; else "Did not finish. Review and try
  again", opening Runs & uploads), post-call actions of the last 30 days ("<call> · N tasks", "Did not finish for
  <call>. Review and try again", opening the call's post-call actions), the Catalyst documents being written ("Writing
  <document> for <name>", the lead's page), the meeting recaps being written (ai_settings `deliverable_runs`, until one
  lands or 10 minutes: "Writing the recap for <name>", Deliverables) and the HubSpot contact sync (its newest
  `synced_at`: over 13 hours "Last ran N hours ago. It runs every 6 hours. Review and retry", Needs attention; else
  "Contacts synced from HubSpot", Done). Run an agent opens a window of six (Intel Tracker, Ad Strategist, "Catalyst: a
  new lead", "Catalyst: a client document", Meeting recap, Strategy read, each with its line), each opening its own
  run window or page: the Intel Tracker's and the Ad Strategist's Run now (`?start=1`, which those pages read once),
  New run (`/lead-pipeline?run=new`), Today's Run a deliverable window then the board's run question,
  Make a deliverable (`/deliverables?make=1`) and Ad Testing's Strategy read. The foot links Runs & uploads.
- Changed on purpose in v166's Touchpoint pages (reported to Kser): the two pages' heading line reads "Touchpoint · Home
  and tasks" like every ported page (the mockup's said Touchpoint); Agent runs' status line and Run an agent sit on a
  line under the heading, as on Approvals; Running is amber (the old pill was blue), as the app's tone map says; the
  Intel Tracker and the Ad Strategist open their Run now from the address (the old page opened the page, then the
  window after a pause); the feedback key of Updates is `fb:updates` now (it fell back to Today's).
- The colours on Touchpoint (v162): on Today and Updates each update is in its product's colour (its icon and its
  product chip), a lead move or a Catalyst document shows its stage as a chip in the stage's colour (`FeedItem.stage`),
  and a Catalyst document "To review" is amber; Needs your attention shows each row's product as a chip; Pipeline
  changes draw both stages in their colours; a run still going is amber (Running); the quick start's icons and the
  Catalyst card's are in their product's colour. On Approvals every row ends with its product (`KIND_PROD`), Under
  review is blue (as New), and the kinds keep their colours. On Tasks the open count is amber, and a due date that has
  passed is red, today's amber (the person's own day).
  - The Catalyst card (Catalyst · Before your next meetings; v137TodayCard and v137Load; `inbox.ts` pure rules,
    `inbox-load.ts`, `src/components/today/crm-question.tsx`, `src/app/(app)/today/actions.ts`), first when there is
    anything: new clients from HubSpot (hubspot_contacts first seen in the last 14 days, not a lead, not the team's,
    not set aside in ai_settings `catalyst_inbox`) and new transcripts (Fathom's first page, waited for 4 seconds:
    calls from the last 14 days with a lead among the guests, not filed in call_meta.lead_stage), newest first, four
    at a time with Show N more, and counted in the hello line. They are checked against the leads, so nothing shows
    as new when the leads could not be read.
  - A new client's question: what the prospect brief reads (the template, the CRM record; the contact is looked up by
    its email as HubSpot keeps it and in lower case), then Not a client (set aside for the team), Add without running
    (an e1_leads row in Prospect research, lead_source HubSpot; a row there already only gets the stage when it has
    none) or Run the prospect brief (the same, then the full run with `only: true`, the HubSpot title, company and
    website and hearAboutUs HubSpot, kept in catalyst_runs). A new transcript opens the call question of a lead's
    Calls tab (`CallQuestion`; its Reads list is `reads-box.tsx`, shared with the new client's).
  - Take the tour (`tour.tsx`, `TOUR` in `today.ts`; NW_TOUR, nwTourHtml), a button on the hello line: four steps in a
    window, "1 of 4", a picture, the words, dots, Skip (or Back) and Next (or Done), the main button taking the keyboard
    at each step; Esc or the X close it, and it starts again at the first step. The first three are the current
    dashboard's words (the first as v115 left it, its picture now the five products); the fourth is new (Some pages are
    still moving over: a page not moved yet opens a card that links to it, both work on the same data, and the current
    dashboard has its own sign-in), since the old one spoke of Ask, Ctrl K, G shortcuts and Customize, which this
    dashboard does not have.
- Changed on purpose on Today (reported to Kser): the tour's fourth step and its first picture (the old picture showed
  the Intel Tracker's flow). The Catalyst card's items past four open with Show N more (the old page sent them to the
  bell, which this app does not have yet).
- Changed on purpose in the v154 and v155 port (reported to Kser): a brief in the updates says Changes requested when
  that is its newest decision (the old one said Approved for any decision); Recent agent runs' rows open where they ran
  (the old rows did nothing); Meeting recap and next steps in Run a deliverable opened Deliverables in the current
  dashboard until Canvas moved here (Dec 1: Make a deliverable here, the client picked); the updates say when the post-call to-dos or the agent runs could not be read too;
  Mark all read and a read mark are saved with the server's time; a team task that was deleted meanwhile says so on
  Save or Mark done. A to-do's row key carries its call (two calls can have a task t1).
- Changed on purpose in v160 to v162 (reported to Kser): the Time zone field is a window from the user card (Your
  account is not ported, and a page of its own for one field would be emptier than the window); the zone is kept in
  ap_profiles, not ap_prefs (the current dashboard rewrites that row whole); the sidebar's Touchpoint pages have no
  group button of their own (the mockup's), so the shell test counts four workspaces and Settings; the sidebar's counts
  come from the page when it knows them, else from GET /api/nav (the mockup counted in the page); a sidebar count is the
  link's description, not part of its name, so "Approvals" is still the link's name; the Updates page has a search (the
  mockup's had none) and its card is headed "Every update"; Under review is blue, as New (it was purple, which is a
  reply's kind); a Catalyst document "To review" in the updates, a content request being written and a campaign waiting
  for approval are amber (they were blue); a request not picked up is red, as one that did not finish (it was amber); a
  landing page's Draft is amber and Paused red (Draft was blue, Paused amber); an ad that stopped is red and one not
  checked lately amber (both grey), and one left out of the briefs amber (grey); an upload or a Notion swipe-file ad is
  tagged blue (gold, which is the ad kind's); In the brief on a post's card is green, as the list's column (gold); the
  Runs page's Intel Tracker rows are purple and an agent run blue (grey); the Lead banner's tag is amber (the lead
  kind's), Catalyst's banner tag blue (gold); HubSpot's lifecycle is blue and a lead status by what it says (grey);
  a run, a strategy read or a tracker run still going is amber everywhere (Running, the pulsing dots; it was blue); the
  Catalyst Overview's stage bars are in each stage's colour (gold), the Pipeline Overview's agent tiles green (grey), a
  landing page's icon in its state's colour (grey); the Strategy read's Next priority is blue (grey). Fixed on the way: on a phone an Approvals row's actions take a line of their own and wrap (Review and
  Approve ran off the card, which hid them, so the page did not scroll and the fit test passed). Also fixed (Dec 1, QA): a sidebar count of 0 shows no badge, as in the current dashboard (the link's title still says it); the board's stage names keep their words whole at 1280 and 1440 wide ("Assessme / nt" before, on dev too): ✎ and the count follow the name, on the next line when there is no room beside it.
- A new contact on a call (v144NewCalls, v144AskClient, v144ClientGo; `clientItems` in `inbox.ts`, `client-question.tsx`,
  `answerClient` in the today actions): a recorded call from the last 14 days with someone from outside the team who is
  not a new HubSpot client already, not filed, with no folder or client set, not set aside (`catalyst_inbox.calls`) and
  matched by nothing (`matchCall`) shows on the Catalyst card: "New contact on a call: Nora New, Example on Nov 24",
  "Create a client record for them?", Create client. Its question: who (when there are several), name, email, company
  and client folder (it follows the company until changed), and Write the pre-meeting prospect brief now. Create client
  record: an e1_leads row (lead_source Call, stage research; a row there already only gets the stage when it has none),
  the call filed (`call_meta` folder, lead_email, lead_stage research), the folder in `call_folders`, and if ticked the
  full run with `only: true` (hearAboutUs HubSpot, as v137Start's intake sends it) kept in `catalyst_runs`. Just file the
  call: its folder only. Not a client: set aside for the team.
- Approvals' feedback notes (v144's nwApprovalAll wrapper): an open comment whose target_key starts fb: reads "Feedback
  from <name>", tags Feedback and the page (a lead's page by the lead's name), Resolve, and Go to it to the page at the
  note (`goHref`; a page not moved yet in the current dashboard).
- Changed on purpose in feedback round 1 (reported to Kser): Approvals' leads follow v143 (their own stage only), so a
  lead whose stage document is written now waits for a read instead of showing the next stage's document, and Today's
  Catalyst line counts the "Next: …" ones. The lead page's What should change? count leaves out review marks (it counted
  every e1_document row on the document, so a mark would have counted as a change asked).
- Changed on purpose on Approvals (reported to Kser): a reply's approval or rejection is credited to the teammate's
  email (the old page credited the company profile's contact name, whoever clicked); one message per approval (the old
  page also said "Draft approved"); a failed read says so (the old page showed nothing waiting); Undo says "Undone" only
  when it worked; changing tab clears the selection, so Approve N only takes rows on screen; the tab is in the address;
  the link to a reply's post opens only when it is a web address. Leads: by the six stages (the old page counted the
  five older documents, the follow-up guide among them, and so named a lead's next step wrongly); a lead being written
  for, or disqualified, is not waiting; Open lead opens the lead's page at its next document. Comments: the newest 40
  open ones (the old page took the newest 40 and kept the open ones); Open goes where the comment was left (the old one
  always opened the Intel Tracker); resolved_by is the teammate's name (the old page wrote the company profile's
  contact name).

## Canvas
- Deliverables (`src/lib/canvas/deliverables.ts` pure rules, `deliverables-load.ts`, `src/components/canvas`,
  `src/app/(app)/deliverables`; v115DlLoad and v115DlHtml as v132, v148 and v157 left them): the reports made for each
  client, newest first (by the date, not its text).
  - What it reads, as the teammate, fresh on every visit: the leads and their documents (`readCatalyst`, plus the
    client proposals, `readLeads`), the 300 newest meeting recaps (agent_outputs agent deliverable, without
    `content_md`) and the recaps being written (ai_settings `deliverable_runs`).
  - The rows (`catalystRows`, `recapRows`): for each lead, the older five documents (E1_STAGES: a row when it has the
    document or a link to it on its row), the client proposal and each meeting prep stage's document on the board; then
    every recap. Each row: the deliverable, its client in bold ("Pat Example · Example Ridge Advisors"; the lead's name,
    else its email; a recap for no lead the dashboard knows takes the name and company it was written with), its
    category as a chip in its product's colour ("Catalyst · <the stage's name, the team's>" blue: "Catalyst · Follow-up
    (earlier runs)", "Catalyst · Proposal for the client"; "Canvas · Meeting recap" purple), a recap's status ("Draft ·
    check before sending" amber, "Ready for the client" green) and the date as a chip ("Friday, November 20", the time on
    hover, in the person's zone). Open file opens the document on its lead's page at its tab (`?tab=research`,
    `consultation`, `assessment`, `followup`, `proposal`, a meeting prep stage's key; the client proposal
    `?tab=proposal&read=proposal`, read), or a recap in the reader; PDF (the lead's link column, else the row's pdfUrl;
    web addresses only) in a new tab; Open client folder opens the lead's Files tab (`?tab=files`), not on a recap whose
    client is no lead.
  - The page: the status line ("11 reports", or "Some could not load: …"), "N recaps being written", what it holds, the
    three numbers (reports, for clients, from Catalyst) and the tabs All, For clients and Catalyst (`?tab=clients`,
    `?tab=catalyst`; the current dashboard's words `canvas` and `e1` work, its old Calls tab is All), the search (the
    deliverable, its category and its client), 40 at a time with Show more, and "Reports only. Call write-ups are on
    Calls, filed in each client’s folder." with Calls linked. The numbers and the tab counts are finished reports only, as
    the status line counts them; a recap being written is said apart, in "N recaps being written" and its own Writing…
    row (v164, Dec 1, the same in both apps: they counted it as a report, so "11 reports" sat beside a 12).
- Make a deliverable (v148; `make-dialog.tsx`, `makeChoices` and `writeRecap` in `src/app/(app)/deliverables/actions.ts`):
  the header's button, or `?make=1` once (Today's Write a meeting recap; `&lead=<lead>` picks the client, Run a
  deliverable's recap). The dialog reads when it opens: the leads by name (never the anonymizer's placeholder), Fathom's
  first page of calls (15 seconds at most) with each call's people and where it is filed (call_meta), the inquiries
  (`inquiriesOf`: the 60 newest landing page sign-ups once per email, then the contacts HubSpot first saw in the last 14
  days, not the team's; 40 at most), and which emails HubSpot has a contact for.
  - A lead: its recorded calls (`callsFor`: one of its emails on it, not filed under another lead), newest first and
    picked, or "No recording: use my notes". A recorded call: the calls with someone from outside the team (40 newest);
    its lead is the first outside guest who is a lead (`leadOfCall`), else "<Name> is not a lead yet. Create the client
    record first, then make the recap." with Create the client record (Today's new-contact question, `ClientQuestion`).
    An inquiry: "Already a lead: …" or "Not a lead yet. Making the recap adds … to the Lead pipeline in <Prospect
    research>.", then its calls (a lead's, else those with its email).
  - The notes box, then Reads (`readsList`): the transcript of the call, your notes, the sign-up and its answers, the
    CRM record in HubSpot, the lead's Catalyst documents as background, your house rules; and what it writes.
  - Write the recap (`writeRecap`, the server checks it all again): with no call, a few lines of notes (20 characters);
    one recap at a time for a lead (a run started in the last 10 minutes with nothing landed); an inquiry that is not a
    lead is added in Prospect research (a sign-up: lead_source "Landing page · <slug>"; a HubSpot contact: HubSpot; a
    row there already only gets the stage when it has none); the call's transcript (none and no notes: "This call has no
    transcript in Fathom yet. …"). Catalyst · Meeting Prep (`catalyst-meeting-prep`, `startN8n`) gets `prepBody` with
    stage recap, stageName Meeting recap, docName Meeting recap and next steps, and kind recap, from canvas, callId,
    callTitle (the team's name for the call) and callDate; its notes (`recapNotes`): "NOTES FROM THE TEAM:", "CRM RECORD
    (HubSpot): …", "LANDING PAGE SIGN-UP (/go/<slug>): …" and its answers, then "CALL TRANSCRIPT (<day> · <title> · <n>
    min):", within 44,000 characters (the transcript is what gets cut; the day in Pacific, as the stage runs' notes).
    Then the run is kept for the team in ai_settings `deliverable_runs` ({lead email in lower case: {t0, by, name,
    call}}, read fresh, runs over 10 minutes old dropped as it is written), and the toast says "Writing the meeting recap
    for <name>. It lands on Deliverables as a draft in a minute or two."
- A recap being written (`liveRuns`, `runRows`): "Meeting recap and next steps", its client, "Writing…" (amber), on All
  and For clients, first, until a recap for the lead written since it started lands (`landed`, a minute's slack) or
  for 10 minutes. While there is one the page asks `recapLanded` every 8 seconds
  (`html[data-recap-check="on"]`); when one lands it says "The meeting recap for <name> is ready to check." and reads the
  page again.
- The reader (`recap-reader.tsx`, `openRecap`, `saveRecap`, `markRecap`; v148Open to v148Print): a row's Open file sets
  `?recap=<id>` (a reload keeps it open; closing drops it), Today's and Updates' recap updates link there. Kicker "Canvas
  · Meeting recap · Draft" (or Ready for the client), the title, the line under it (`recapMeta`: the client, the company,
  "From <call> (<day>)", "Written <day>", "edited by <name>"), "N things marked TO CONFIRM. Settle them (Edit) before
  sending.", the recap without its H1, its [TO CONFIRM …] and [FILL IN …] marked (`<mark class="recap-mark">`, a remark
  step). Edit (the markdown; under 40 characters "The recap is too short to save."): saves `content_md`, the title from
  its H1 (`titleOf`), `edited_by_human`, `data.edited` {at, by} and, once, the agent's version in `snapshot`
  {content_md, title, written_at}; the row is read fresh on the server, and only a deliverable row is changed. Copy (plain
  text, `plainText`), Save as PDF (the saved recap alone with its title, `printRecap`; tests set `window.__apPrint`),
  Open lead, Mark ready for the client (`data.status` ready, `data.ready` {at, by}; while something is TO CONFIRM the
  first click asks "… still marked TO CONFIRM. Click again to mark it ready anyway.") or Back to draft (`ready` null).
- Changed on purpose in the Canvas port (reported to Kser): a recap being written is kept for the team in ai_settings
  `deliverable_runs` and shows on every computer (the current dashboard kept it in one browser, `ap.v148.runs`);
  Deliverables also lists the onboarding plan, the client review brief and a stage of the team's own's prep (the old
  list was written before those stages and listed the older five documents and the client proposal only); the category
  names a stage by the team's name ("Catalyst · Kickoff call"); a PDF link that is not a web address falls back to the
  row's pdfUrl; the recap's category chip is Canvas's purple (it was green) and Writing… amber (it was blue), as the
  app's tone map says; Open client folder shows only for a client the Lead pipeline has (the old row opened a lead page
  for any email); the empty list says "No reports yet. Catalyst documents and meeting recaps land here as they are made."
  (it still spoke of call write-ups); the reader keeps its place in the address (`?recap=`); Make a deliverable opens on
  Deliverables from Today (it opened over Today), and Today's and Updates' recap updates open the recap (they opened the
  list); a sign-up added as a lead keeps an empty name when it gave none (the old one saved its email as the name); the
  dialog reads the calls, the inquiries and the CRM on the server when it opens, and the server checks every pick again
  before it writes; a double click on Write the recap sends one request.

## Pipeline
- Notes for the later parts, from the map of the current pages: the old Company profile loaders write while they read
  (v104ReadSync and v104SyncDerived rewrite ai_rules), so that goes with the Company profile port, not a reader. The
  newest strategy read reaches the house rules (ai_rules source profile:read, "From the latest results, lean into: …")
  only through v104ReadSync, which the current dashboard runs when its pages load the reads (Ad Testing, Marketing
  Generation's plan, the Overview, the Company profile); the Ad Testing page here writes nothing on view, so until
  Marketing Generation and the Company profile move, the old pages keep that rule up to date;
  `winner_creatives` is a view of ad_records (the Ad Strategist writes to ad_records); the low-ticket rows keep their data as a
  JSON string; Content Transformation's transcription has size limits to keep; a run in progress is kept for the team
  in ai_settings, as Catalyst's are; the ad-upload, ad-brief, regen-ad-image and e3-content-run webhooks need `auth` in
  the body, like every other; the ads part needs Storage rules for the creatives bucket first, as lead-files did.
- The Intel Tracker (part 1a, `src/lib/pipeline/intel.ts` pure rules, `intel-load.ts`, `src/components/pipeline`,
  `src/app/(app)/intel-tracker`; the nwIntel and apIr functions as v96, v108, v111 and v127 left them):
  - What it reads, as the teammate, fresh on every visit: the tracker's runs (`runs`, agent intel_tracker, the 40
    newest), its organic briefs (agent_outputs intel_tracker intel_brief, the newest per run, and the brief of the run
    on screen when it is older), the posts and drafted replies of the run on screen (intel_items, 400 at most, and
    engagement_drafts), the briefs' snapshots, who it follows (`competitors`), the team settings agent_runs,
    intel_focus, intel_follow, intel_keywords, ad_industries and intel_runs, and the company profile.
  - The run on screen: the newest with posts, else the newest brief's, else the newest run (`pickRun`). The address
    names a run (`?run=`) only when it is not that one (`latest`), so a bare /intel-tracker follows new runs. The tab
    (`?tab=`) and the Posts filters (`val`, `theme`, `cap`, `five`) are in the address; search, sort and the view start
    afresh with each run.
  - The header: a run started (for 45 minutes, until its run shows), the last run, the next one (ai_settings
    agent_runs.intel: cadence, day, time and zone; weekly, Monday 06:00 Pacific when none is saved), the window the run
    covers, the run picker and Run now; what it does; five numbers (posts read, in the brief, high value, replies
    drafted, themes), each opening its view.
  - Posts: cards or a list, by score (`scoreFrom`, five factors weighted 35, 20, 15, 20 and 10), value, engagement or
    date; Value chips, Theme, Captured in, search, Show N more. A post in full (the side panel): its score and factors,
    why it is in the brief or not (`capOf`, `whyShort`, `whyFull`: from the brief's items, high-value signals, shifts
    in language, drafted replies, topic watch and the run's keep count), the takeaways it feeds and its replies.
  - Replies: by status; a reply opens in the window Approvals uses (`src/components/approvals/reply-window.tsx`), and
    Reject asks why first (v127).
  - Takeaways & themes: the five things from the brief (`fiveFor`: its snapshot's items, else its TL;DR), each with the
    posts closest to it (`rankPosts`, the old page's tokens and stop words; ties go to engagement) and See them in Posts;
    posts per theme; the shifts in language. Run library: each run with its numbers, themes and lead finding, and the
    themes across the briefed runs.
  - Following: Reads for (the company profile's industry and target market; Change), what it tracks (ai_settings
    intel_focus: themes, the team's own, categories), who it follows (competitors: people and companies; those followed
    for ads only apart, with Read their posts too; stopped ones below, with Follow again) and the searches (intel_follow,
    with intel_keywords kept in step; 12 at most).
  - Run now: the names (a card each or a pasted list; each needs a website or a social profile; 25 at most), only these
    or everyone followed, and an ad strategy after it if ticked. `startRun` sends them to the Intel Tracker workflow's
    intel-run with the teammate's token (renewed first when under 20 minutes are left, since a run that builds an ad
    strategy hands it on) and keeps the run for the team in ai_settings `intel_runs` ({runs: [{run_id, names, t, by,
    cascade}]}).
  - Write a post on this opens Marketing Generation in the current dashboard, where the current dashboard writes posts
    from the briefs (v97Start('brief')); Open the brief opens the briefs page here.
- The Intel Tracker's replies (feedback round 3, v145 with v146's fixes; `src/lib/pipeline/intel-replies.ts` pure
  rules, `intel-import.tsx`, `followReplies`, `whyPost` and `importConnections` in the Intel Tracker's actions):
  - Following: each account not stopped has who it is to the firm (`competitors.relation`: competitor, connection,
    prospect, client, partner, peer; empty reads as competitor) and Draft replies (`competitors.draft_replies`), saved
    at once ("Replies on for X." / "No more replies drafted to X."). The Intel Tracker reads both (n8n, since v145).
  - A reply's window (Approvals and the Intel Tracker) has Why this post (`whyLines`): how it was found (from an
    account you follow and who it is to you, or a LinkedIn, web or other search), its value, its engagement ("among the
    run’s most engaged" only when the draft's `why.top` says so, v146), the post's own score line, and how replies are
    picked. It reads `engagement_drafts.why`, the post (by `intel_item_id`, else its link) and its account (by the post,
    else for an older draft by the name on it, v146).
  - Import LinkedIn connections (People on Following): LinkedIn's Connections.csv read in the browser (8 MB at most;
    the export's notes lines skipped; linkedin.com/in/ links only, each in one shape, `liUrl`, so a person is listed
    once), with search, 300 shown, those followed already marked (the same profile whatever shape its link was saved
    in, `liKey`, or the same name) and not pickable, 50 picked at most, Draft replies per person. Follow N people saves
    each as a person, posts only, approved, source linkedin_import, relation connection, the handle as
    `https://www.linkedin.com/in/<name>`, notes "<position> at <company>", added_by the teammate's email.
- Changed on purpose in the Intel Tracker's replies (reported to Kser): someone followed already is found by the
  profile whatever shape either link is in (the old page compared the export's link with the saved handle, so
  `in/<name>` handles never matched); the server leaves out anyone followed meanwhile, and says so when that is
  everyone picked.
- Brief sources (Nov 25, branch `fix/brief-sources`): a post counts as a source of a five-things point only when it
  shares two words with the point, or its engagement is quoted there; before, the tag and high-value bonuses alone (3
  points) let unrelated posts in. The current dashboard's v143 does the same.
- Changed on purpose on the Intel Tracker (reported to Kser): a run started is kept for the team (the old page kept it
  in one browser); the run picker lists the tracker's own runs (the old page took the 40 newest runs of every agent,
  so a busy week hid older tracker runs); the address keeps the run, the tab and the filters, and a bare address always
  opens the newest run; the "Social Listening" headings left over say the Intel Tracker; the switched-off message
  names the workflow as n8n does, "(scheduled + custom)" (the old page said daily); Write a post on this opens Marketing
  Generation without filling it in (that page is still in the current dashboard; until 4a it opened Content
  Transformation by mistake).
- The Pipeline Overview (part 1b, `src/lib/pipeline/overview.ts` pure rules, `overview-load.ts`,
  `src/components/pipeline/overview-view.tsx` and `widget-store.ts`, `src/app/(app)/engine-3`; NW_PAGES['e3.overview'] as
  v107 to v115 left it):
  - The hello line ("Pipeline · Overview · <day>", the greeting, what needs you and when the Intel Tracker last ran),
    Take the tour (Today's) and Customize.
  - The cards, in this order until someone moves them: Needs you and Recent runs (Today's, now shared in
    `src/components/today/cards.tsx`); Quick start (Make an ad campaign in the current dashboard, Turn content into a
    post on New draft here, Log a result on Ad Testing here); Agents · open any section (six tiles, each with its number, a line, when it last ran and a dot:
    bad when the last run failed, warn when the tracker or the Ad Strategist last ran over 9 days ago or something
    waits; How it fits together opens six steps); This week's lead (the newest organic brief's five notes, from its
    snapshot, else its TL;DR; Write a post, Open the brief); Latest campaign (the newest book a call or low-ticket
    campaign: up to three pictures, its offer and kind, how many of its ads are approved); Voice and context (eight
    things the agents read: the newest brand voice, its mission and values, the company profile's industry and ideal
    client, ai_settings brand_context's offer and difference, the tracker's topics, the accounts followed); Latest
    thought leadership (the newest content draft, Ready or To check).
  - Customize moves cards earlier or later or hides them, in this browser only (localStorage `ap.nw.ord` and
    `ap.nw.hidew`, as the current dashboard), with Reset.
  - What it reads, as the teammate, on every visit: what Approvals lists (with the board's leads), the four newest runs
    and the newest run of the tracker and of the Ad Strategist, the newest organic brief and its snapshot, the newest ads
    brief, the 60 newest drafts and which are ready, the 40 newest campaign rows (one campaign per run), how many
    results, ads and posts are kept, the newest strategy read, and the voice and context rows. A read that fails says
    so in its card.
- Changed on purpose on the Overview (reported to Kser): each tile's last run is that agent's own newest run (the old
  page looked only among the 40 newest runs of every agent, so a quiet agent said Not run yet); ads and results are
  counted (the old page counted what it had loaded, at most 1,000 ads and 500 results); Write a post opens Marketing
  Generation without the note filled in (it is still in the current dashboard; until 4a it opened Content
  Transformation by mistake), the newest draft's Open opens it on Content Transformation here, and Log a result opens Ad
  Testing's Results here with its form open (`/ad-testing?tab=results&log=1`, since 3b); the How it fits together step that said Create says Content Transformation; a long
  title in Needs you stays inside its card on a phone (Today's had the same overflow).
- The Market Intelligence Briefs (part 1b, `src/lib/pipeline/briefs.ts` and `ads.ts` pure rules, `briefs-load.ts`,
  `src/components/pipeline/briefs-*.tsx`, `src/app/(app)/briefs`; NW_PAGES['e3.briefs'] and the nwBr functions as v109
  to v127 left them):
  - What it reads, as the teammate, fresh on every visit: the 14 newest organic briefs (agent_outputs intel_tracker
    intel_brief, one per run), the 12 newest ads briefs (creative_briefs), the 300 newest brief_approval decisions
    (agent_feedback), the content requests done with a brief (the creative briefs), the team's layout (ai_settings
    brief_structure) and the company profile. Then the brief on screen in full: an organic brief with its snapshot,
    its run's posts and replies; an ads brief with its snapshot and the ads it names by id (winner_creatives), else the
    list in its markdown ("## 8.") matched to ad_records and winner_creatives by link; Combined with the personas,
    offers and proof read directly.
  - The address: `?tab=` (organic when none, ads, combined) and `?run=` only when the brief is not the newest, so a
    bare address follows new briefs. A run older than the newest is read on its own; one nobody has opens the newest.
  - The header: how many of the newest briefs (organic, ads, creative) wait for a review, and a dot on each tab whose
    newest brief waits.
  - Organic: the record bar (published, the period, the agent, the industry with Change, the versions, Brief or
    Structure, the state, Approve brief and Edit), the evidence note, the five things (the snapshot,
    else the TL;DR), each opening what the agent saw and the closest posts, the short version, what changed (the
    first shift open, its evidence opening the post), notable developments, themes (each opening the Intel Tracker on
    it) and topic watch, the content handoff, the posts behind the brief (sortable by engagement; a row opens the
    Intel Tracker's post panel), the review, and the rail with the numbers at a glance.
  - Ads: the same bar, a note when the brief is more than 21 days old, the five things with the ads closest to each,
    the angle and the organic brief it was built with, the creative structure (the copy formula and the hooks, each
    with where it was seen, from the snapshot's hook sources), offers, pains and objections, other markets, the test
    plan, the ads behind the brief (a row opens the Ad Library) and the signal quality numbers.
  - Combined: six cards (angle, audience, hook to test, offer, proof, call to action) from the newest approved brief
    of each kind, else the newest, and the company profile; then the creative briefs Content Transformation wrote from
    the team's own material, each with Approve and Request changes.
  - Approve and Request changes (`decideBrief`): an agent_feedback row (target_type brief_approval, target_id the run
    or `content:<request id>`, agent intel_tracker, ad_strategist or content_generation, action approved or changes,
    the reason as feedback, author the teammate's email), the rows Approvals writes and AI settings reads. On an
    organic or ads brief Request changes opens the editor, whose Leave a note instead asks what should change (the
    old page did both); on a creative brief it asks what should change first.
  - The team's layout (`layoutOf`): the sections in its order, those switched off left out (the record, the evidence
    and the review cannot be), and its options (how many five things, shifts, developments, hooks and offers; short or
    full reasons; topic watch). A section the team added to the layout says it is counted in the current dashboard. A
    saved review (the brief editor's) hides its sections too, and the bar says who edited the brief.
  - The three review checks are kept in this browser (localStorage `ap.nw.brchk`, as the current dashboard; the two
    apps do not share them). `briefs-parts.tsx` holds what the tabs share (the bar, a section, the rail, the review).
  - Structure (part 2c, `briefs-structure.tsx`, `saveLayout`; v111StHtml): the record bar's Brief or Structure. Every
    section of the kind in its order, shown or hidden (the record, the evidence and the review always in; an ads
    brief's creative structure is needed for drafts), moved up or down (the record and the five things lead, the review
    closes), its options (how many, detail, topic watch), the sections a team can add (Added, Take it out), Standard
    layout, Cancel and Save layout. Saved for the team in ai_settings `brief_structure` ({org, ads, updated_by,
    updated_at}; the other kind's layout is kept as it was), read fresh before the save and cleaned (`cleanLayout`:
    known sections, locked ones never off, options with one of their choices). Another tab opens on its brief again.
  - The brief editor (part 2c, `src/lib/pipeline/brief-edit.ts` pure rules, `briefs-edit.tsx`,
    `src/app/(app)/briefs/edit-actions.ts`; v111EdStart, v111EdHtml, v111EdSide, v111EdSave, v111Restore): Edit (or
    Request changes) on an organic or ads brief. A card per section, each row with Edit (its own fields, `FORM`; the
    same words close it, all empty is refused), Remove and, for a post or an ad, Open; Remove section, except the
    sections drafts need and the evidence (single posts or ads come out instead). Removing a post takes it out of the
    brief's lists, topic watch and developments and flags the shifts and lines that quoted it; removing an ad takes it
    out of `source_ad_ids`; the last hook stays. Each change has Undo (the bar, and the message); the bar holds Edit or
    Preview, the count, Undo, Discard (asks when there are changes) and Save changes; the head has the note for the
    record and Leave a note instead. Preview draws the brief as it now stands, every list in full, and the review card
    waits for the edit. The editing state is the page's (`useEditor` in BriefsView): it stays open while another tab
    is looked at, and another brief's Edit asks before dropping it.
  - Save (`saveOrgEdit`, `saveAdsEdit`), as the teammate: an organic brief's words, data (with the review) and
    `edited_by_human` on its intel_brief row, its five things on the run's snapshot row; an ads brief's changed columns
    on creative_briefs (lists kept as JSON text stay text) and the review on the run's Ad Strategist rows. The review
    (`reviewNew`) keeps who, when, what changed (`sumOf`), the note, the sections taken out, the posts or ads removed,
    the agent's own version from the first edit and the last 12 edits. An `edited` decision in agent_feedback (the
    summary and the note) sends the brief back to Needs review, and the decision line says who edited it. Put back the
    agent's version (`restoreBrief`, asks first) writes the kept version back, drops the review and leaves an edited
    decision, "Put back the agent’s own version."; a kept version without its words leaves the words as they are.
- Changed on purpose on the Briefs (reported to Kser): a section the team added to the layout points to the current
  dashboard instead of being counted here; a brief
  older than the newest is read on its own (the old page opened the newest); the tab and the brief are in the address;
  the Call to action card names the action as the company profile does, Book a call when the offer has none (the old
  page showed the stored word, such as call); an angle is quoted from double quotes only (the apostrophe in firm's
  could start a quote); "uploaded by your team" is said once per ad; a shift from the brief's own list no longer
  repeats its note as the reading; a pattern from another market kept as an object reads as its words; the copy
  formula's arrows are spaced once; an ad opens in its own panel on the Ad Strategist here (`/ad-strategist?ad=<id>`;
  one with no record opens in the Meta Ad Library), and "See every ad from this run" opens that run's ads there;
  Combined reads personas, offers and proof directly (the old loader rewrote house rules as it read); Approve cannot
  save twice on a double click; the brief links on Approvals, Today, the Intel Tracker and the Overview open the brief
  here, at its run.
- The Ad Strategist (part 2a, `src/lib/pipeline/ad-strategist.ts` pure rules, `ads-load.ts`,
  `src/components/pipeline/ads-*.tsx`, `src/app/(app)/ad-strategist`; NW_PAGES['e3.ads'] as v109, v111 and v113 left it,
  with v99's "which brief an ad went into"):
  - What it reads, as the teammate, fresh on every visit: the 1,000 newest ads (`winner_creatives`, a view of every
    ad_records row), the Ad Strategist's brief rows (agent_outputs ad_strategist creative_brief, for section 8 of their
    markdown) and its ads briefs (creative_briefs, one per run, the twelve newest), its runs (`runs`, agent
    ad_strategist), the snapshots of those briefs, who it follows (`competitors`), the team settings agent_runs,
    ads_follow, ad_industries, ad_industries_ai and ad_runs, the company profile and the ad copy written from uploads
    (agent_outputs ad_copywriter). An ad asked for in the address that is older than the 1,000 is read on its own.
  - The address: `?tab=` (top when none; the old words winners, swipe, copy, brief and follow still work), `?ad=` (the
    open ad), `?brief=` (the Takeaways brief when not the newest, read on the server) and All ads' filters (`st`, `adv`,
    `ind`, `run`, `cap`, `sort`); search starts afresh. A run with no ads among those read shows the ads in a brief, as
    the briefs page's link did.
  - The header: a run started (for 45 minutes, until a newer run or brief lands), the last run and how long ago, Runs
    after each Intel Tracker run (agent_runs.ads.after_intel), Upload ads, Run now, what it does and five numbers that
    open the list they count (a number clears the search, as the old one did not).
  - The industries banner on Top and All ads (some advertisers with none: Suggest them, Set by hand). Once per browser
    tab (sessionStorage `ap.ads.indAuto`), as the old page did once per page load, the page asks the industry agent
    (Engine 3 · Advertiser Industries, `e3-ad-industries`) for the advertisers with none; the server works out which,
    from the settings read fresh, and keeps the answers in `ad_industries_ai`.
  - Top: the n best scored Ad Library ads (agent_runs.ads.top, 5 when none, 3 to 10), real copy first when there are
    enough, at most two per advertiser; Top 5, 8, 10 and the team's own number; How the score works.
  - All ads: search, Still running and Uploaded, Advertiser, Industry, Found in and Captured in, eight columns that
    sort, 20 at a time; each ad's line says which brief it went into, or why not (`whyShort`).
  - Uploads: what they show (patterns, takeaways, offers, the average fit), the cards and the ad copy sets (search, ten a
    page, each opening in place with Copy). Upload ads, Build a brief from these and Write ad copy open their windows
    (see Runs & uploads and the windows below).
  - Takeaways: the brief's five things (its snapshot, else four hooks and a pain), each with the ads closest to it in a
    side panel, the short version, a brief picker and an old brief's warning. Run library: the twelve newest runs with
    their rule, numbers and lead finding; Open takeaways, Its ads, Brief.
  - An ad in full (`ads-panel.tsx`): the preview, key takeaways and how it fits the strategy (the findings of the six
    newest briefs it backs), the offer, the score and its four parts, the fit with what the team follows, the briefs it
    went into (with the pick and the brief's rule) or why not, the copy (Copy the copy), its patterns, Next ads brief
    (`ad_records.in_brief`) and its details. Change the score keeps 0 to 100 on the ad (`performance_score` / 100,
    `score_overridden`) with an agent_feedback row (`performance_score_override`, "Score manually set to N (was M)").
    Read this ad (an upload not read yet) sends it to the analyzer again; Utilize this ad copy opens Marketing
    Generation in the current dashboard with `?model=<the ad's id>`, where the current dashboard (v183) hands the ad's whole read and up to six of its screenshots to the campaign it writes. An ad's link is named for where it goes (`linkLabel`: the Meta Ad Library,
    LinkedIn, or View the ad).
  - Following: the accounts followed for ads (`competitors` with a Facebook page, not posts only): Add an account,
    Ads only or Ads and posts, Stop following or Stop reading ads (asks first), and those followed for posts only (Pull
    their ads too, Add page); the searches and filters (ai_settings `ads_follow`: keywords up to 10, industries up to 8,
    ad types, running now or not, country), saved with Save; what each advertiser sells, with Suggest the missing ones
    and the window that sets them (`ad_industries`).
  - Run now: Start a run calls Engine 3 · Ad Strategist's `ad-strategist-run` with the team's limits and keeps the run
    for the team in ai_settings `ad_runs` ({runs: [{run_id, names, t, by, cascade}]}); From the ads you uploaded's Pick
    ads opens the build-a-brief window.
  - Writes go to `ad_records` (the table under the view) and `competitors` as the teammate; both take a team account's
    update.
- Changed on purpose on the Ad Strategist (reported to Kser): the tab, the open ad and the filters are in the address;
  a run still going says so (the old page said it did not finish); runs are the Ad Strategist's own (the old page took
  the 40 newest runs of every agent); a number above the tabs clears the search; an ad switched out of the next brief
  says so on any ad (the old page said it only on uploads); no price stored no longer reads as free; Change the score
  works on 0 to 100 as the page shows scores (the old window worked on 0 to 1), saves as the teammate and checks the
  ad took it, and the next-brief switch checks too; the Top choices include the team's own number; All ads with no ads
  says so (the old page said "Nothing matches"); the score's text says 0 to 100; the industry agent gets no catalog
  template words or "Untitled ad"; the industries window saves only the boxes changed, so an agent's suggestion left
  alone stays the agent's, and an emptied box removes the agent's too (the old window saved every suggestion as the
  team's and could not remove one); adding an account keeps what was typed when it fails and finds the account by its
  id for Add page; the searches' Save keeps its message; an ad opened from another page opens here
  (`?ad=<id>`), and one not found says so.
- Runs & uploads (part 2b, `src/lib/pipeline/uploads.ts` pure rules, `runs-load.ts`,
  `src/components/pipeline/runs-view.tsx`, `src/app/(app)/runs`; apRenderHistory and apHistBody with the Intel rows its
  wrapper adds):
  - What it reads, as the teammate, fresh on every visit: the team's uploads (winner_creatives with `uploaded_by`, 300),
    the ads briefs built from them (agent_outputs ad_strategist `agent2_custom_*`, 100), the ad copy sets
    (ad_copywriter, 100), the campaigns (low_ticket_content, 60; listed only when built from a brief made from uploads),
    every Intel Tracker brief (40) and who started each run (`runs`), the custom Intel runs still reading (ai_settings
    `intel_runs`), the campaigns started from here (ai_settings `campaign_runs`) and who the Ad Strategist follows (for
    the upload window's question). A read that fails says so above the list.
  - The page: Build ad strategy and New Intel run (the Intel Tracker's Run now window); the campaign banner; the newest
    ads brief built from uploads, with Send to Marketing Generation; four numbers (uploads, strategies, content runs,
    Intel runs: custom and by the agent) that open their tab; the tabs (All, Intel runs, Uploaded ads, Strategies, Ad
    copy, Content runs) in `?tab=`; Add competitor ads; search (the titles, the line under them and the start of each
    brief's text, 6,000 characters), 12 rows a page. Titles read as the old page showed them (`tidyTitle`: dashes as
    dots, a date at the end left to the date beside it, Creative Brief as Advertisement brief).
  - A row opens in place: an upload (its pictures, hook and takeaways, Open the ad on the Ad Strategist, Read this ad
    when not read yet), a strategy (its hook patterns, Open the brief on the briefs page, Send to Marketing
    Generation), a set of ad copy (the variant cards, `copy-cards.tsx`), a campaign (its ad images, Open in Marketing
    Generation in the current dashboard), an Intel run (custom or by the agent, the first three points of its TL;DR,
    Open in Intel Tracker), or one still reading.
  - Send to Marketing Generation (`startCampaign`): the Low-Ticket Ads Content Agent's `e3-low-ticket-run` with the brief
    (the newest built from uploads when none is named) and who asked. One at a time for the team: a campaign started in
    the last 15 minutes that has not landed holds the next one back. Kept in ai_settings `campaign_runs` ({runs:
    [{brief, t, by}]}, a week). The banner says it is running (the page checks back every 30 seconds), written (a
    low_ticket_content row from that brief, created after the start) or not seen after 15 minutes; Dismiss hides it in
    this browser (localStorage `ap.campaign.dismissed`).
- The windows (part 2b, `upload-window.tsx`, `brief-window.tsx`, `copy-window.tsx`, `copy-cards.tsx`, and
  `src/app/(app)/ad-strategist/upload-actions.ts`), opened from the Ad Strategist (Upload ads, the Uploads tab, Run
  now's Pick ads) and from Runs & uploads:
  - Add competitor ads (apOpenAdUpload with v113's question): screenshots dropped, chosen or pasted (pictures only, 8 MB
    each, 10 at most), Each screenshot is a separate ad, the advertiser (suggested from who is followed and the
    advertisers seen), the platform, the ad link (a web address; a bare one gets https), the copy, and Use these in the
    next ads brief. Each ad's pictures go from the browser straight into Storage (bucket creatives,
    `uploads/<day>/<id>.<ending>`) at addresses the server signs as the teammate (`startAdUploads`); then
    `saveUploadedAd` sends them to Engine 3 · Ad Upload Analyzer (`ad-upload`, mode analyze) and saves the ad_records row
    (`adRowOf`: source swipe_file, run upload_<day>, uploaded_by the teammate's email, in_brief; an ad the analyzer
    cannot read is saved as not read yet). The table takes a link once: only the first ad of a batch keeps it as its Ad
    Library link, and a link already there goes in under an upload id with the link kept as where the ad goes. Then, for
    an advertiser not followed for ads and not set aside in this browser (localStorage `ap.v111.nofollow`, the current
    dashboard's key), Follow them too? (`followForAds`; Not now sets them aside), with the upload's log under it. On the
    Ad Strategist the new ad opens on the Uploads tab; on Runs & uploads its row opens.
  - Read this ad (`rereadAd`): the analyzer reads an upload again; what it does not say keeps the old value, and the
    format and the stage are values the table takes.
  - Build an ad strategy from your uploads (`briefChoices`, `buildBrief`): the team's read uploads (ticked unless
    switched out of the next ads brief) and, if ticked, the high-value Intel Tracker findings of the last 30 days (the
    newest 25), to Engine 3 · Custom Ad Strategy (`ad-brief`), which answers with the brief it saved (`agent2_custom_…`):
    its angle and hook patterns, Open the brief (`/briefs?tab=ads&run=`) and Send to Marketing Generation, which goes on
    to Runs & uploads.
  - Write ad copy (`copyChoices`, `writeAdCopy`, `saveAdCopy`): the read uploads (else up to 12 Ad Library ads with a
    hook), the platform, 2 to 5 variants, the guidelines on file (guide_files with readable text), the brand voice and
    the offer (`offerOf`: the team's default offer, else its newest; the old page's own when there is none) to the
    analyzer's copy mode; Copy all, Save to Pipeline (an agent_outputs row: agent ad_copywriter, run
    `adcopy_<YYYYMMDDHHMM>`), then ✓ Saved · view in history.
- Changed on purpose on Runs & uploads and the windows (reported to Kser): a campaign started from here is kept for the
  team (the old page kept it in one browser) and one runs at a time for the team; its wait ends only on a campaign from
  that brief (the old one ended on anyone's); Dismiss hides the banner in this browser only; a read that fails says so
  (the old page showed an empty list); search reads the start of each brief's text, not all of it; upload rows say Read
  this ad, as the ad panel does (the old row said Analyse again, and on a fresh load it did nothing); a re-read keeps
  values the table takes; an upload from Runs & uploads stays there and opens its row (the old one jumped to the Ad
  Strategist); the upload's log stays on screen during the follow question (the old window replaced it, so an ad the
  analyzer could not read went by unseen); the ad link has to be a web address (a bare one gets https; the old page
  saved any text); the build-a-brief window starts with uploads switched out of the next ads brief unticked, names
  catalog ads instead of showing their template words, reads the newest high-value findings (the old one read 25 in no
  order) and builds one brief per window; Write ad copy writes for the team's default offer from the offers table (the
  old page always sent its own copy of it, the same offer today) and says when it learns from Ad Library ads; brief rows
  say Open the brief (the old Open in Ad Strategist opened the briefs page anyway); an ad's link is named for where it
  goes (the old panel called every link the Meta Ad Library); the copy sets show the picture and the pattern under the
  names the copy writer saves them by (the 2a port read other names and showed neither).

- Changed on purpose in the brief editor (reported to Kser): an ad's Open in the editor opens the ad in a new tab, so
  the edits stay (the old one opened its panel in place); Put back says so when a brief has no agent's version kept
  (the old page stopped without a word) and, for an organic brief kept without its words, leaves the words alone; a
  save that fails says why in the editor, which stays open (the old page did too, with the error's raw text); the
  Edit and Preview buttons are a group of their own, named Editing view.
- Where it came from, and saved ads and posts (v158; `src/lib/pipeline/saved.ts` pure rules, `trail.tsx`,
  `src/app/(app)/ad-strategist/saved-actions.ts`):
  - An ad's panel starts with three steps (`adTrailOf`): the Intel Tracker run just before its Ad Strategist run (the
    newest tracker run from 12 hours before the run's time, read from its id, to 30 minutes after; the tracker chains the
    Ad Strategist; `intelBefore`), else "None just before it"; an upload or the swipe file's ad says Uploaded, when and by
    whom; the Ad Strategist run that found it (See every ad it found: the panel closes and All ads shows that run, the
    other filters off); and the brief copy it went into (the newest, "In N briefs · open the first"), else Not in a brief
    yet. Each step has its date ("Sat, Oct 10, 8:09 AM" in the viewer's zone, `trailWhen`); the tracker's run and the
    brief are links. A post's panel (`postTrailOf`): its Intel Tracker run and the organic brief it went into (else Not
    picked for the brief, or No brief for this run). On the tracker Open the run shows the run's posts with the post left
    open; on the briefs page it opens the tracker at the post (`?run=&post=`; the word leaves the address once the post
    is open, and the briefs page's panel closes first), and the brief copy closes the panel (it is the brief on screen).
    The Ad Strategist reads the tracker's runs and briefs for it (`intelRuns`).
  - A stopped ad with an Ad Library link: "Meta stopped showing this ad, so the Ad Library link can open empty. Its
    picture and copy are kept here."
  - All ads' columns and filters say Ad Strategist run and Brief copy (they said Found in and Captured in; the info
    behind Brief copy keeps its title).
  - Save (☆ Save, ★ Saved, aria-pressed) on an ad's panel and a post's (the tracker and the briefs page): `saveItem` keeps
    it for the team in ai_settings `saved_items` ({ads: {id: {by, at}}, posts: {id: {by, at}}}, the current dashboard's
    shape and ids; `by` the teammate's name), read fresh and merged, only the kind saved written (`savePatch`). A saved
    ad switched out of the next ads brief goes back in (`ad_records.in_brief` true); taking it out of saved leaves it
    in. "Saved. It goes in the next ads brief, and Build a brief offers it.", "Saved. Build a brief reads it.", "Taken
    out of saved.", "Could not save: …".
  - Saved (★ Saved and its count) on All ads and on a run's posts on the Intel Tracker, with any other filter, in the
    address (`?saved=1`); none saved says "No saved ads yet. Open an ad and press Save." or "No saved posts in this run
    yet. Open a post and press Save."
  - Build a brief (`briefChoices`, `buildBrief`): the saved ads that are not among the read uploads, under Saved ads (N),
    newest saved first, ticked ("<advertiser> · <hook> · saved"); with no uploads read, they make a brief on their own.
    The saved posts go with the intel Custom Ad Strategy reads, whether or not the high-value findings are asked for,
    each with `saved: true` (`briefIntel`); a line says how many go. Nothing changed in n8n.
- Changed on purpose in v158's port (reported to Kser): a saved post that is also among the high-value findings goes
  once, as saved (the old page sent it twice); a post of a run whose brief keeps no list of posts reads as in that
  brief, as the panel's own line says (the old trail said Not picked for the brief); the build-a-brief window says how
  many saved posts go with it; See every ad it found turns every other All ads filter off, Saved and Brief copy too (the
  old step kept them); the briefs page's post panel closes when Open the run is followed, so Back finds the brief as it
  was.
- Landing pages (part 3a, `src/lib/pipeline/landing.ts` pure rules, `landing-load.ts`, `src/components/pipeline/landing-*.tsx`,
  `src/app/(app)/landing-pages`, `src/app/preview/landing/[id]`; v115 as v116, v120, v121 and v123 left it):
  - What it reads, as the teammate, fresh on every visit: the 200 most recently changed pages (`landing_pages`), the
    1,000 newest sign-ups (`lp_signups`; never their answers, referrer or address hash) and the visits of the last 30
    days (`lp_views`).
  - The page: how many pages are live, Refresh and Put a page live; four numbers (live, visits and sign-ups in 30 days,
    and the rate: sign-ups in 30 days over visits); Pages and Sign-ups, the tab in the address (`?tab=signups`). A page:
    its address on aiparagon.vercel.app/go (a link once live), its state, kind and numbers, Ad links (a page with ads),
    Copy link (live) and Edit.
  - Sign-ups: when, who, the page, where they came from (the ad's code and source, else Direct), HubSpot (Added, Not
    added with why, Waiting) and Open lead (the lead's page here) for one added to the pipeline; search (name, email,
    company, job title, ad code, page), 200 at a time, and Export CSV of what the search shows (a cell a spreadsheet
    would run as a formula starts with a quote mark).
  - Put a page live (the picker; `?new=1` opens it once: Today's quick start): the 40 newest funnels and book-a-call
    campaigns (`funnel_packages`), where each stands (approved by its status, or a book-a-call campaign whose ad images
    are all approved; a Funnel Builder package sent back reads Sent back) and its page if it has one (Open its page).
    Use this (`makePage`, on the server) builds the page from the campaign (`pageFrom`: its main step and the step after
    sign-up, the link after sign-up from where Marketing Generation saved it, the form's fields, a book-a-call
    campaign's survey questions, the ads with a code each, P and four letters then -A1, -A2…), at an address from its
    name that no other page uses, as a draft carrying the campaign's review flags.
  - The editor (a side panel): the name, the address (a warning once it has been live), the top of the page (When and
    Who presents for a webinar or when filled, How often for a newsletter or when filled, Proof when there is some),
    sections and questions people ask (an unfinished one is left out on Save, and the message says so), the form's
    fields (the email always), the campaign's qualifying questions (on or off), the button, after sign-up (the link a
    book-a-call page and a download need), the lead pipeline switch, and the review flags with I checked these (ticked
    for a page that has been live). What still holds it from going live ([ADD…] and [FILL IN…], by box) shows at the top.
  - `savePage` (as the teammate) reads the page again, checks the address (3 to 60 lowercase letters, numbers and single
    dashes; no other page's), reads the boxes back onto the stored content (`contentFrom`: other keys kept, each box cut
    to what the page shows, the questions only switched), runs the checks before a page goes or stays live
    (`goLiveProblem`, in the old order), and on Put it live reads the campaign behind it: not approved, the first click
    says so and the button becomes Approve and put it live; that click sets the package approved, adds an
    agent_feedback row (target_type funnel_package, "Approved by putting its landing page live (/go/<page>)", author
    the teammate's email) and puts the page live (`published_at` the first time). Pause, Save, and Delete (a draft
    that never went live, asking first; the database keeps any other). A page that goes live with ads opens its Ad
    links.
  - Ad links: each ad's code, its hook, and its link for Meta, LinkedIn and a post (the page's address with
    utm_source, utm_medium paid or organic, utm_campaign the page and utm_content the code), each with Copy; a page
    that is not live says what its links show.
  - Preview saves first, then opens a new tab: a live page on the public page with `?preview=1` (which counts no
    visit), any other page at `/preview/landing/<id>` here, drawn from its row as go.html draws it
    (`landing-preview.tsx`, the `.lp` rules in `globals.css`: the preview line, the brand from the newest company
    profile as lp_public reads it, the top of the page, the form, whose button only says sign-ups are off, the sections,
    the proof, the questions and the footer), with the tab's title from `generateMetadata`.
- Changed on purpose on Landing pages (reported to Kser): Preview of a page that is not live opens here (go.html reads
  a draft only with the current dashboard's own sign-in, kept in that site's browser storage), and a page that is gone
  says so with a link back to Landing pages; Today's quick start opens the picker on Landing pages (the old one opened
  it over Today) and Today's sign-ups open the Sign-ups tab; a save checks the address against every page in the
  database (the old page checked the pages it had loaded); a page's code is made on the server from a strong random
  source, and if another page took the address meanwhile the next one along is used; Delete says when the database
  kept the page (a draft that went live meanwhile; the old page said Deleted); the tab is in the address; the Refresh
  and Put a page live buttons sit together on the right.
- Ad Testing (parts 3b and 3c, `src/lib/pipeline/ad-testing.ts`, `strategy.ts` and `ad-testing-import.ts` pure rules,
  `ad-testing-load.ts`, `src/components/pipeline/testing-*.tsx`, `src/app/(app)/ad-testing`; NW_PAGES['e3.testing']
  with v98, v106, v113, v115 and v116 in the current dashboard):
  - What it reads, as the teammate, fresh on every visit: the 500 newest results (`content_results`, by the day posted,
    newest first, then when they were saved), the 12 newest strategy reads and what the next one would read (below),
    the reads started from the dashboard and what became of them, what is remembered, and the landing pages that have
    been live with their sign-ups and visits of the last 30 days.
  - The header: a strategy read running, the newest read's day and how many results are logged; Import a CSV and Log a
    result; six numbers (posts and ads logged, the ads' spend, leads, clients won and revenue), each opening Results or
    the Leaderboard. The tab is the address's: the Strategy read at a bare address, `?tab=results` and `?tab=board`
    (the old word insights is the Strategy read); `?log=1` opens Log a result once (the Pipeline Overview's quick start
    sends `?tab=results&log=1`).
  - The sync line, once the page is on screen (`syncStatus`: Engine 3 · Ad Results Sync, action status): where the daily
    Meta and LinkedIn numbers come from and the last sync, with Sync now (action sync; "3 ads updated" or "Nothing new
    to sync"); not connected, Connect on Integrations (the current dashboard); the workflow off, it says so.
  - Results: the landing pages' sign-ups by ad code (visits, sign-ups, the rate, the spend matched by the code in the
    ad's name over the same 30 days, its synced numbers when it has any, else what was logged, never both, and the cost
    per sign-up), how the results came in (by hand, imported, from a CRM export, synced), what is working and what is not
    yet (by cost per lead against the middle of the ads with spend, or by return once revenue is logged), then the ads
    and the posts, each with its day, where and how it came in, its link (a web address only), its note, and Edit and
    Delete unless it is synced (the next sync would undo them; the server refuses both too). Download the template.
  - The Leaderboard: the leading ad, cost per lead as bars (lower is better), every ad ranked (return on spend, then what
    a client won, a booked call, a qualified lead and a lead cost, then the most spent) and the posts by engagement.
  - Log a result (`testing-log.tsx`, `saveResult`): an organic post or an ad; the piece it was (a book-a-call or
    low-ticket campaign and which of its ads, which also saves the ad image's file; a draft; a library piece); the title,
    where, the day posted, a link, the platform's numbers as they are (spend, impressions, reactions, comments, shares,
    clicks, leads, qualified leads, booked calls, clients won, revenue: those of the kind) and what the team noticed.
    The server checks it as the old form did (`resultFrom`, in the same order and words) and saves it as the teammate
    (a new one attribution manual, created_by and updated_by the teammate's email). Edit opens the same window; Delete
    asks first.
- The Strategy read (part 3c, `strategy.ts`, `testing-read.tsx`, `read-actions.ts`; nwTsReadHtml, nwTsReadCard and
  nwTsReadsHtml as v107 left them, with v98's run and reference chips, v106's Remember and v113's daily read):
  - The read on screen (the newest, or one picked from Earlier reads, kept by its id): its day, then Daily read or who
    asked; the headline, what was asked and the review flags; Why, Fits your offer and Gaps (the vision fit's gaps, else
    what is missing); Make next, each with its priority and kind, Why (the reason, the angle and its sources) and
    Create, which opens Marketing Generation (a campaign or an ad) in the current dashboard, or New draft here filled in
    from the read (since 4b, `readHref`: the kind, then from the material the title and the angle as the takeaway, or
    an idea of the title and the angle, and the line "Filled in from the strategy read…");
    and More from this read (Double down and Change or stop, each line with Remember; the content mix; what is missing
    when the gaps were given). The read's [CODE]s are chips naming what it read (Organic brief, Ad brief, Campaign
    6 Nov, Draft, Library, Idea, Ad result, Post result; the whole name on hover); a code the read does not name is
    left out. A source opens where it lives: a brief on the briefs page at that brief, a result on Results, a draft on
    Content Transformation's Drafts at that draft, a library piece or an idea on its Ideas (since 4a), a campaign on
    Marketing Generation in the current dashboard. The Drafts, Library and Open ideas chips open those tabs here.
  - What it read (the chips over New read): Voice (a brand_voice row), Offer and context (ai_settings brand_context: an
    offer, a difference or claims to avoid), Campaigns (the runs of agent_outputs funnel_package), Drafts, Library and
    Open ideas (counted), Post results and Ad results (the page's), Briefs (the newest organic and ads briefs' days);
    what is missing is marked.
  - New read, with Anything to focus on? (`startRead`): Engine 3 · Strategy Insights (`e3-strategy-insights`) gets the
    focus and who asked and answers at once with the run id (or "Not enough to read yet…", said on the page). The run is
    kept for the team in ai_settings `strategy_runs` ({runs: [{run_id, t, by, focus}]}, a day of them); a read started
    in the last five minutes that has not landed holds the next one back. While it runs, every teammate sees Reading
    your content and results and the page checks every 5 seconds, on any of its tabs (`useStrategyRun`, `checkRead`),
    for the read, or the row n8n saves when it cannot make one (strategy_insights_error, its data.error said on the
    page for half an hour). After five minutes
    it says it is taking longer and checks every 30 seconds, for half an hour.
  - Remember (`rememberLine`, v106Remember): the line, without its codes, goes first in ai_settings e3_prefs.memory
    ({id read:<read id>:<dd|cs>:<n>, text "Double down: …" or "Change or stop: …", at, by}, 40 at most; the rest of
    e3_prefs is kept), then the post writer's house rules are made again from the list (ai_rules source
    profile:memory, category Other, for content_generation, as few rules as fit 900 characters, "The team asked to
    remember: …"), the new ones in before the old ones come out.
- Import a CSV (part 3c, `ad-testing-import.ts`, `testing-import.tsx`, `import-actions.ts`; v106ImpOpen to v106ImpGo):
  - The file is read in the browser (3 MB, 5,000 rows at most; commas, semicolons or tabs; quotes; the header is the
    first line naming two columns we know, so a report line or two before it is fine). Which column holds what is
    guessed from the headers and can be changed. A file of people with a stage and no spend or impressions is read as a
    CRM export: one row per lead, each stage guessed (Lead, Qualified, Booked a call, Became a client, Leave out; a booked
    call is qualified too) and changeable, forty shown. Numbers and days are read as the file writes them (a decimal
    comma, the day first, no day after today).
  - A results file becomes one result per ad or post, day and platform (two ad sets added together); a CRM export, the
    leads, qualified leads, booked calls and clients won of each ad. Each row matches a result logged here (the same
    kind and name, the same platform when both say; the same day, else the only one with no day; for leads, the one
    logged nearest before), never one synced from the ad platforms. The first six rows show what will be written and
    which update a result already logged.
  - Import reads the results logged again (`importExisting`), then sends the rows a hundred at a time (`importChunk`,
    every row checked again on the server): a new one with attribution csv (crm for a CRM export) and created_by the
    teammate, a matched one with only the numbers the file gives. A stop says how many went in, and Try again matches
    those. The window stays open while it writes.
- Changed on purpose on Ad Testing (reported to Kser): the sync line says when the ad platforms could not be checked
  (the old one said to connect them); a synced result cannot be changed or deleted from the server either (the old page
  only hid the buttons); the Overview's Log a result opens Results here with the form. In 3c: the daily read says Daily
  read (the old page said "asked by Daily read": v113 changed a function the page no longer drew); a read started is
  kept for the team, one runs at a time for the team, and a read that failed or is taking longer says so to every
  teammate (the old page kept a read started in one tab); Create opens Marketing Generation without filling it in, and
  a campaign opens its page, not the item (those are still in the current dashboard; New draft is filled in since 4b); the import never matches or changes a synced result (the old one could, and the
  next sync then counted that ad twice), so a row for such an ad comes in as a new result; the import's preview gives
  the day of a matched result for a results file too; a stage written with a curly apostrophe ("Won’t buy") is a lead,
  not a client won; the newest read's day in the header has the year when it is not this one.

- Content Transformation (part 4a, `src/lib/pipeline/content.ts` pure rules, `content-load.ts`,
  `src/components/pipeline/content-*.tsx`, `src/app/(app)/content-transformation`; NW_PAGES['e3.create'] as v110 to
  v127 left it, with v97's drafts, v113's formats and cards, v126's What should change? and the content library):
  - What it reads, as the teammate, fresh on every visit: the 60 newest content requests and drafts (agent_outputs
    content_generation content_draft), the drafts' reviews (agent_feedback draft_review, by draft), the library
    (content_pieces not archived, 200), the team's ideas (idea_notes, 200), the newest organic brief with its snapshot,
    and the days of the briefs each draft was packaged with (by their runs).
  - It lists the drafts made from the team's own material. One made from the briefs (its source_type, or its request's,
    is brief) is Marketing Generation's (v97DraftOrigin, `draftOrigin`); a link to one here says so.
  - The head: Writing N drafts (requests running for under 12 minutes) or Ready, and N drafts to review (not marked
    ready); the three caps; New draft. The tabs: New draft at a bare address, Drafts (`?tab=drafts`, with
    `?draft=<id>`), Ideas (`?tab=ideas`); the old words library, requests, voice and how are carried over.
  - New draft: see New draft below (4b).
  - Drafts: the requests still being written or that did not finish (8 at most: Queued, Reading, Writing, Not picked up
    after 4 minutes, Did not finish with the request's error), with Try again (`retryRequest`: back to queued, then
    Engine 3 · Content from Source's `e3-content-run` with request_id and requested_by; a workflow that does not start
    leaves it queued and its row says why); the drafts, newest first, each Ready or Needs review; the picked one's
    review under the list: what it was made from and became, the title, the source line and See the creative brief
    (`/briefs?tab=combined&creative=<request id>`, which opens that creative brief's panel there), the hooks or subject
    lines, the draft as it reads (a deck, script, clip plan or event kit with two or more "Slide 1:" style lines as
    cards), where each part came from, Edit and save to library (Open saved piece once kept), Copy this version, Copy
    all hooks, Download .txt; the four checks and Mark ready (`markReady`: agent_feedback draft_review ready with the
    checks as JSON, once per draft); the agent's flags; What should change? (`askDraftChange`: the reasons and the note
    as one sentence that starts with the kind, as v126 saves it, which the next drafts read) and how many changes were
    asked (to AI settings, in the current dashboard); How this draft was made, folded behind Show.
  - While a request is being written the page reads its data again every 5 seconds (`html[data-check-back="on"]`),
    and says when one is ready or failed.
  - The library piece editor (`savePiece`, `archivePiece`; apCpEditor): a draft kept as a piece (the hook on screen
    first) or a piece changed or archived. A draft already in the library opens its piece, and saving a draft twice
    changes the same piece.
  - Ideas: the newest organic brief's five things (its snapshot, else its TL;DR), the team's open ideas with Add an idea
    (`addIdea`) and delete (asks first, `deleteIdea`), and what the team has given the engine (the library's pieces,
    which open in the piece editor, and earlier requests' material, once by title, six then all). Draft this, Use and
    Add a piece open New draft here, filled in (since 4b).
- Changed on purpose on Content Transformation (reported to Kser): a newer format (a report, a deck) is named as such in the list, the
  review and the download (the old list called a report a Newsletter); a draft made from a report, a presentation, a
  video or a call names it (the old page said Your source); the line under a draft's title reads the same whichever
  parts it has (the old one fell back to "Primary signal: …" when a draft had no supporting brief); "2 stories" (the old
  page said storys); the briefs a draft was packaged with are found by their runs, so an older draft's brief shows its
  day (the old page looked among the newest ten and twelve and said Earlier brief); the reviews read are those of the
  drafts on screen (the old page read the 300 newest); Mark ready is saved once per draft, and saving a draft to the
  library twice changes the same piece; Try again checks the request is still on file and not written already; a
  draft's or a failed request's link from Approvals, the Overview or a strategy read opens it here, and one made from
  the briefs goes to Marketing Generation (the old Approvals sent both to Content Transformation, where a draft made
  from the briefs is not listed); Write a post on the Intel Tracker and the Overview opens Marketing Generation, as the
  current dashboard does (the earlier ports sent it to Content Transformation).
- New draft (part 4b, `src/lib/pipeline/content-new.ts` pure rules, `loadForm` in `content-load.ts`,
  `src/components/pipeline/content-new.tsx` and `content-new-preview.tsx`, `sendRequest`, `readLink` and `materialFor` in
  `src/app/(app)/content-transformation/actions.ts`; nwCtFormHtml, nwCtSide and nwCtSend as v105, v111, v113 and v126
  left them):
  - What it reads besides the page's own (`loadForm`, never v104SyncDerived, which rewrote house rules as it read): the
    personas (oldest first) and offers (newest first) not archived, the proof, the newest voice, the team's templates
    (doc_templates, active), the briefs' layout (ai_settings brief_structure), the changes asked on drafts in the last
    120 days with each draft's kind, and the briefs a draft can lead with (the 10 newest organic, the 12 newest ads
    briefs) with the decisions on them, and the five things of the organic one it leads with.
  - 1 What are you making?: the tiles in five groups (13 kinds; `GROUPS`, `MAKES`) and the categories (`CATS`: they set
    the kind of post for LinkedIn post and Newsletter; Email has none). Paid ad left the tiles on Nov 19 (Kser, with v142
    in the current dashboard): ads are made on Marketing Generation. `KINDS.adcopy` stays, to name the ad drafts made
    before, and its code paths (ad types, the ads brief, the ads among the findings) are left in place, though nothing
    reaches them; an address asking for an ad (`kind=ad` or `kind=adcopy`, `asksAd`) opens /marketing-generation, and a
    form sent with `adcopy` is written as a LinkedIn post (`formFrom` takes only `makes()`). 2 Your material: the
    tabs Upload and Fathom call (since 4c, below), Paste (Source text with its word count, Read link, Try it with a
    sample article) and New idea; What is this
    material?; the line for a file's or a call's text. 3 Details: Who is it for? (the persona chips, Anyone who follows
    us, + New persona in the company profile), the kind's questions and Topics (`QS`), Core takeaway or Proof or
    example, Must use (chips; the first three approved proof items and the default offer suggested), Anything else?,
    More options (Voice and its hint, Structure: the usual shape, the simple shapes, Your templates; What are we
    offering?; What should they do?; Source title). The steps number themselves; 4d puts the briefs' findings second.
  - The side: You’ll get, It will use (the brief it leads with: the newest approved, else the newest, Approve while it
    waits, Open once decided, its age past 21 days; the material; the voice; what was asked on earlier drafts), Generate
    (300 characters of material or 60 of an idea), the line under it, See everything it will use (`previewOf`, from the
    same pieces as the request), and the draft on its way (Writing, Draft ready with Review it, did not finish with Try
    again).
  - Generate (`sendRequest`): the form is checked on the server (`formFrom`), what it uses is read fresh, and
    `buildRequest` writes the content_requests row as the current dashboard's wrappers wrote it (the setup in their
    order: type, persona, offer, call to action, angle, source, must use, feedback, questions, notes, format label,
    category; the template: the kind's shape or the one picked, its rules, who it is for, the offer, what it must use,
    the answers and notes in the description, what the briefs' layout leaves out first). A saved template counts a use;
    a team idea drafted from Ideas is marked used (with the request) when the idea that goes out still has its opening
    words; then Engine 3 · Content from Source is asked (`e3-content-run`). After a send the material, the idea, what it
    must use, the notes and the typed answers go; the kind, the choices and More options stay.
  - Read link (`readLink`): Engine 3 · Read a Link (`e3-read-link`), with the current dashboard's messages.
  - Filled in from the address, once, then the address goes back to bare (`prefillOf`, `newDraftHref`): `kind`, `src`,
    `idea`, `note` (a team idea), `use` (`piece:<id>` or `req:<id>`, read by `materialFor`), `title`, `take`, `call`
    and `link` (a Fathom call and its share link, since 4c), and `from=read` (the strategy read's line). Ideas' buttons
    write it with replaceState; Today, the Overview, the briefs page's Start from your own material, the strategy
    read's Create and Calls' Use as content source link to it.
  - The form stays mounted (hidden) on Drafts and Ideas, so what was typed is kept while another tab is looked at.
- Changed on purpose on New draft (reported to Kser): a carousel or video ad keeps
  the team's answers and notes after its own shape (the old page put the shape over them, so they were lost); after a
  send the typed answers (topics, who gets it, the event's date) empty with the notes; a team idea is marked written up
  only when the idea that goes out still has its words (the old page marked it on the next idea sent, whatever it
  said); pasted text is kept to 120,000 characters, as text from a file or a call always was; a brief undone or edited
  reads Needs review with Approve (the old row said Changes asked), as Approvals counts it; Paid ad's What should they
  do? no longer follows the kind picked before it; a template for anything else can be picked under Something else
  (it could never be picked); See everything it will use is built from the request (the old one ignored the answers,
  notes, must use and feedback, and showed the organic brief and the last kind of post for a paid ad); Read link's
  messages say "add it on the Upload tab" (the old ones said "drop it above"); the toast after a workflow that did not
  start says Try again from Drafts (the old one named Your requests); Today's and the Overview's Turn content into a
  post, the briefs page's Start from your own material, Ideas' Draft this, Use and Add a piece, and the strategy read's
  Create open New draft here.
- New draft's material and Fill it in for me (part 4c, `src/lib/pipeline/content-files.ts` and `content-fill.ts` pure
  rules, `withMaterial` in `content-new.ts`, `src/components/pipeline/content-read.ts` and `content-material.tsx`,
  `contentCalls`, `contentCallText` and `fillItIn` in the content actions; apCfFile, apCfReadFile, apCfCallPick,
  apCfUseCall, apCallToCreate and v99Fill with v105's, v110's and v113's wrappers):
  - Upload: the drop zone and the file box (the current dashboard's list: text, captions, PDF, Word, web pages, video and
    audio). A file is read in this browser, of any size (a Vercel request takes 4.5 MB at most), and nothing is sent
    until the draft goes out: txt, md, markdown and csv as they are; vtt and srt without the WEBVTT line, the cue
    numbers, timings and tags; html and htm without scripts, styles, menus and footers, a line per block; a PDF with
    pdf.js (`pdfjs-dist` 6, its legacy build, loaded when the first PDF comes), up to its 120th page, a page's runs of
    text joined by spaces, the pages by a blank line; a Word file with mammoth's browser build. Under 40 characters, a
    type it does not read (.doc, pictures), a damaged file or a locked PDF says why. Video and audio say they are still
    transcribed in the current dashboard, with a link (4f). The text is cut to 120,000 characters, What is this
    material? is guessed from the file (video and captions a video, audio a podcast, PDF and Word a document, else an
    article) unless it was picked by hand (`typeSet`), and the file names the material (`fileTitle`). The zone then
    shows the file and its words; the line under it says Loaded <name> (the first 120,000 characters when cut), with
    See the text.
  - A material's title (`withMaterial`): a file, a call, a link, a piece or request to use, and the piece Fill it in
    picks name the material unless a title was typed (`titleFrom` is the title the last material gave), and a file or a
    call clears the link a link left.
  - Fathom call: the tab reads the newest page of calls (`contentCalls`, through `loadCalls`, again after about a
    minute), each under the title the team gave it (else Fathom's), Client when a client was on it, the day and time in
    the viewer's zone and the minutes; the search reads what Calls' search reads (the people, the folder, the type, the
    tags), never the Calls page's filters, 40 calls at most. A pick reads its transcript (`contentCallText`, "Speaker:
    text" lines) and puts it in with the call's title and share link, What is this material? Call or meeting unless
    picked by hand, says "Call transcript loaded as the source" and puts the cursor in Core takeaway; the list closes,
    with Pick another call. Not connected: Connect Fathom (Calls, which shows the key form). No transcript: said.
  - Calls' ✎ Use as content source (a call's actions, before Open in Fathom): opens
    `/content-transformation?call=<id>&title=<its title>&link=<its share link>`, and New draft loads the transcript on
    its Fathom call tab (a link that is not Fathom's is dropped).
  - Fill it in for me (Details' heading, with an i that says how it works): Engine 3 · Auto-fill (`e3-autofill`, 100
    seconds) gets a request built on the server from the form and what is on file, read fresh (`fillRequest`): the
    format and kind of post, an idea or material, the briefs in use (the newest approved, else the newest; a paid ad
    needs an advertisement brief, anything else an organic brief), what was typed (an idea and who it is for, or the
    team's own material, its first 4,000 characters, when it has 300 or more and is not the sample), and the voices,
    structures (a template with what it is for) and calls to action the form offers. The answer is checked
    (`fillAnswerOf`) and goes in at once (`applyFill`): the idea, the proof (with where it came from) and the takeaway
    only where nothing was typed; with no material of the team's own, the piece it picked (an earlier request's
    material, a knowledge base file or a library piece, read on the server, 300 characters or more) comes in whole and
    the old takeaway goes; the voice, the call to action and the structure when the form offers them; More options
    opens. A reason sits under each field it filled (one line, whole on a click, gone once the field is changed by
    hand); with no personas, who it suggests writing for is said. The strip at the top of Details: Reading the briefs
    and your context… (what is typed meanwhile is kept), Could not fill it in with Try again, or Filled in from the
    organic brief of <day> with what it was built on, Kept what you typed, the figures it flags, Undo (each field it
    changed back) and Fill it in again. Another kind, category, or an idea in place of material ends the fill, as a
    send does; an answer for what is no longer on the form is not put in.
- The plan (part 4d, `src/lib/pipeline/content-plan.ts` pure rules, `baseParts` and `planKeyOf` in `content-new.ts`,
  `src/components/pipeline/content-plan.tsx`, `savePlanDefault`; v121's plan pane for pieces): at the top of the side,
  in place of You’ll get. What comes back ("1 post, in these parts:"), the parts in order (each with what goes in it,
  else "Nothing set for this part yet"), "Also:" the rest of what comes back. The parts start as the template's
  sections (`baseParts`: the structure picked, a saved template (named: "From the <name> template."), else the kind of
  post's usual shape; a carousel or a video ad its own shape), unless the team saved a default for that kind
  (ai_settings `build_plans`, keyed `piece:<kind of post>`, the keys Marketing Generation's posts share; a structure
  picked has a `:tpl:<structure>` key of its own, never the team's). A part opens to rename it (80), say what goes in
  it (600), move it up or down or remove it; Add a part (twelve at most) opens a new part with its name picked. The
  edits stay with that kind and structure while the page is open (a send keeps them, as before), "Changed" says they
  differ from the default, Reset drops them, Save as our default writes the plan for the team (read fresh and merged,
  so another kind's default stays; each part with key, kind part, name, does, note, q and added, who and when, the
  current dashboard's shape) and goes back to it; the team's default says "Your team’s default" with Use the usual
  steps. The request's `template.sections` are the plan's parts (twelve, the untitled left out), when the plan sent is
  for the kind and structure on the form (`plan` in the form, checked by `planFrom`); See everything it will use shows
  them.
- What the briefs found (part 4e, `src/lib/pipeline/briefs-found.ts` pure rules, `loadFound` in `content-load.ts`,
  `src/components/pipeline/briefs-found.tsx`, `keepFinding` in the content actions; v111OrgPool, v111AdPool,
  v111InsAll, v111InsBody, v111InSave, v111WriteFrom and v111Dress, with v113's Topics link): New draft's step 2, so the
  material is step 3.
  - What it reads (the server builds the pools; the page only picks from them): the six newest organic briefs (their
    markdown, data and snapshot) give the five things (weight 3), what changed (2), the notable developments (1) and
    what works in each post (0, an off-topic one left out), each with the category of the closest post's format
    (`catOfFormat`, V99_CAT_OF and v111Cat); the three newest ads briefs give the five things (3), hook patterns (2),
    offers (2), pains and objections (1) and the angle (2); and the ads the Ad Strategist read, 16 of each ad type by
    score then days running (a catalog ad of template words left out). What a brief's review hid or the team's layout
    switched off is skipped, and a post the review removed. Texts tidied, a near copy of the same kind (60% of its
    words) kept once, ids by djb2 as the old page's, so a drop or a kept finding follows from one app to the other.
  - Which show (`findingsFor`): a paid ad, the eight best ads of its type then the brief's findings by weight and day;
    otherwise the category's (Email, which has none: the findings, not the posts), findings first in brief order, posts
    by engagement. The category chips count them (not a paid ad's).
  - The step: "for <category>" (or "across every category"), the lead line, a note when a brief behind them is not
    approved (or a paid ad type with no ads), six cards then Show all; each with its tag, where it is from, See the post
    or See the ad (the ad on the Ad Strategist, in a new tab), Use / Using, Not this (kept in this browser,
    localStorage `ap.v111.drop` as before, with Undo, and "N dropped · bring them back") and Save for later (an open
    idea: the finding, why, "From the organic brief of <day>.", tags From the briefs, the category and
    insight:<id>; a kept one says Saved for later); "N picks in use" and Write it from these. Nothing for the category:
    "Nothing for <category> in the briefs yet" (no organic brief: "No briefs yet").
  - Only the picks of the kind and category on screen count (v111Picks), and they stay after a send. The side lists them
    ("From the briefs · N picks", ✕ stops using them, the title goes to the step), and Topics' "Use what the briefs
    found for the topics" fills Topics from them, else the first three findings.
  - The request (`buildRequest`, the picks checked on the server by `picksFrom`): `setup.insights` ({text, why, from,
    brief, url, ad_id}); a piece made from material gets the rule "Build it on these findings the team picked from the
    market briefs …" first in the template's rules; an idea gets "What the team picked from the briefs to build on:"
    and the numbered picks after it. Write it from these generates when the material is ready; without it, the picks
    become the idea ("The point I want to make, from what the market briefs found:" and a line per pick), on New idea.
- Paid ad off New draft (Nov 19, branch `pipeline/no-paid-ad`, on `dev`): the tile is gone, an address asking for an
  ad opens Marketing Generation, and the paid ad tests went with it (the old dashboard's v142 does the same).
- Changed on purpose in 4e (reported to Kser): an idea written from the picks is named after the first pick (the old
  page named it after the lead line, so every such draft was called "The point I want to make, from what the market
  briefs found:"); the best ads of a type are picked from every ad read (the old page looked among the 1,000 newest),
  and a catalog ad made only of template words is left out (the old page showed "{{product.name}}"); See the ad opens
  the ad on the Ad Strategist in a new tab, so the form stays as it was; an ads brief with no snapshot reads hooks kept
  as objects by their words.
- Changed on purpose in 4d (reported to Kser): a carousel or a video ad's plan starts from its own shape and sends
  it (the old pane showed "Follow the ads brief", then the old page sent the ad type's shape over the plan, so edits
  never reached the writer), and has a key of its own (`piece:ad_carousel`, `piece:ad_video`) so an image ad's plan is
  not a carousel's; See everything it will use lists the plan's parts.
- Changed on purpose in 4c (reported to Kser): video and audio are still transcribed in the current dashboard (a
  dropped one says so, with a link; 4f moves them); a second file, call or link names the material after itself unless
  a title was typed (the old page kept the first file's title, and a call's title replaced even a typed one); a file or
  a call clears the link a read link left (the old page sent that link with the new material); a web page keeps a line
  per block, and a PDF's page loses its runs of spaces; a locked PDF and a damaged PDF or Word file say so in plain words
  (the old page showed pdf.js's own message); the call search reads what Calls' search reads, without the Calls page's
  filters, and the list shows the team's title for a call; Calls' Use as content source opens New draft and loads the
  transcript there (the old page loaded it on Calls first); Fill it in for me's i leaves out the old "Make one from the
  latest brief" (not on this page) and the problem it no longer fills in (the form has no box for it), and names the
  advertisement brief for a paid ad's new idea; the reason for a piece it picked shows on every material tab (the old one
  sat under the Paste box); a piece it picks keeps what kind of material it is (a report, a call), where the old page
  made anything but six kinds Other.

## Porting a page
1. Read the page in the current dashboard's file. The "Finding things in the file" index in krever1/aiparagon's
   CLAUDE.md (section 1) names its functions; its "Where it stands" notes say what each round changed and why.
2. Read data on the server with `getCurrentUser()` and `createClient()`. Anything that reads the session sits inside
   `<Suspense>` (a build error otherwise, with Cache Components).
3. n8n is called only from server code (Route Handlers or Server Actions), never from the browser. Every dashboard
   webhook checks the caller: send the user's Supabase access token as `auth` in the JSON body, as the current
   dashboard does.
4. Keep the same words and behavior as the current page unless Kser asks for a change.
5. Add a Playwright spec for the page, with stand-ins for Supabase and n8n. Update the status table above.

## Shared services
- Supabase project lesyptuwllcgajdxzjje, shared with the care portal (np_*) and the voice agent (vc_*). This
  dashboard's tables (e1_leads, agent_outputs, ai_settings, catalyst_sources, landing_pages and the rest) are listed in
  krever1/aiparagon CLAUDE.md, section 1.
- n8n at n8n.aiparagonconsulting.com runs every AI agent and sync. The workflows, their IDs, webhooks and what each
  writes are in krever1/aiparagon CLAUDE.md, section 1 (n8n workflows). That file stays the reference for the backend
  until those notes move here.

## Tests
- `tests/e2e`: Playwright against a production build. `tests/stub/supabase.mjs` stands in for Supabase (sign-in, and
  the data API over in-memory tables in `rest.mjs`, which answers only a signed-in session) and for n8n (`/webhook/*`,
  each checking the body's `auth`; Doc Reader answers from `docs()` in `fixtures.mjs`, and `/__hook` gives any webhook a
  canned answer), with made-up accounts (qa.teammate@aiparagonconsulting.com, outsider@example.org) and made-up leads
  at example.com (`fixtures.mjs` says where each one sits), so the tests never touch the real project.
  `npm run test:e2e` builds with the stand-in's address (NEXT_PUBLIC_ values are built in).
- `google.spec.ts` checks Continue with Google against the stand-in's Google sign-in (POST /__google {on, as, error}: its
  authorize sends the browser straight back with a code it checks against the PKCE challenge, or with an error).
- `auth.spec.ts` checks sign-in and sign-out, `reset.spec.ts` the password reset: the request's `redirect_to` and no
  PKCE, the link's tokens leaving the address, the form's checks and Supabase's same-password answer, the new password
  signing in and the old one refused, an expired link, a link Supabase refuses, no link, an account outside the team, a
  reload. The stand-in changes a password on `PUT /auth/v1/user` (under 6 characters weak_password, the current one
  same_password; `/__reset` puts every password back) and `POST /__recovery {email}` hands out the session a reset
  link carries.
- `catalyst-logic.spec.ts` checks the lead, call and follow rules without a browser, `proposal-logic.spec.ts` the
  chart and client proposal rules; `catalyst.spec.ts` and `catalyst-runs.spec.ts` the Catalyst pages; `hubspot.spec.ts`
  HubSpot contacts; `calls.spec.ts` Calls and a lead's Calls tab; `call-name-logic.spec.ts` (without a browser) and
  `call-name.spec.ts` v157's rename in place and Open client folder; `proposal.spec.ts` the client proposal;
  `lead-docs.spec.ts` What should change? and the meeting prep charts; `workspace.spec.ts` a lead's Files tab as the
  client workspace (an upload, a pasted transcript read by a run, star, folders, move, edit, a call filed by a move,
  delete, a lead whose email has capitals); `docusign-logic.spec.ts` (without a browser) and `docusign.spec.ts` Send for
  signature (Connect with DocuSign from the window, a file and the proposal sent, the watch, the signed copy filed once
  and to HubSpot, the workflow off, not set up, a blocked window, a file outside the lead files' storage, a phone; the
  stub's `docusign-oauth`, `docusign` and `/__ds`, and `/__storage {put}`); `docusign-here.spec.ts` v178 and v179 (signing here with two signers, finish later then Sign now, a window closed early, declined, by email with no signing page, the signed copy in its original's folder and in Proposal with Open the signed copy and Open the original, by name alone, a phone; `docusign.spec.ts` picks Email them a link); `ws-send.spec.ts` its Select and Send to Notion (the bar, a send, a stop
  and Send the rest, nothing shared, the saved `catalyst_ws` shape with another lead and an Asana entry kept, the chips,
  a phone); `ws-preview-logic.spec.ts` (without a browser) and `ws-preview.spec.ts` its preview panel, change log, "/" and folder suggestions (made-up Fathom calls, files
  and post-call actions for Pat; a filing stopped halfway with `__refuse`); `setup-logic.spec.ts` (without a browser) and `stages.spec.ts` Meeting Types
  and Client Stages (made-up `catalyst_meeting_types` and `catalyst_client_stages` rows and two knowledge base files);
  `saved-logic.spec.ts` (without a browser) and `saved.spec.ts` v158's trails, Save, the Saved filters, Build a brief
  with the saved ads and posts (the payload to Custom Ad Strategy read from the n8n stand-in's calls) and a phone;
  `inputs-logic.spec.ts` (without a browser) the inputs, the run's notes, Client 360's order and the move log;
  `catalyst-v156.spec.ts` Client 360 (extra leads and a fresh document seeded), a phone, the rename on
  the board, Edit stages' handle (a mouse drag and the arrow keys) and the move log; `inputs.spec.ts` the inputs
  editor (an example file into guide-files), a meeting type's inputs, the template document (a text file, and a Word
  file made in the test with jszip for its sections and brand), Fill it from a document (markdown, the Word and PDF
  fixtures), When it runs, the run question (Required, a file read, the notes' head), teamInputs and New run;
  `intel-replies.spec.ts` the Intel Tracker's replies (a made-up Connections.csv);
  `tasks-logic.spec.ts` (without a browser) and `tasks.spec.ts` Tasks (folding a call and removing a task too), on the
  rows in `tasks-fixtures.ts`; `back.spec.ts` the top bar's Back; `r2-logic.spec.ts` (without a browser) the team's
  names, filing a call by its people, new contacts on calls, feedback keys and Approvals' feedback rows;
  `folders-types.spec.ts` Folders and types; `calls-calendar.spec.ts` the Calendar tab (calls dated from now);
  `today-client.spec.ts` a new contact on a call; `hubspot-live.spec.ts` a lead's HubSpot tab read live;
  `v166-logic.spec.ts` (without a browser) v166's rules (the new pages' place, Deliverables in Approvals, Agent runs,
  All tasks, Client files); `read-pdf.spec.ts` Read here and the workspace preview reading the PDF when the Google Doc
  is empty, as live (the lead's link is the Doc, the Doc Reader answers it as an error; `/__docs`), and both failing;
  `approvals-deliverables.spec.ts` recaps and client proposals in Approvals (Mark ready, Mark reviewed, Undo, Review,
  Today's count); `tasks-list.spec.ts` All tasks and By call; `client-files.spec.ts` Client files, its Preview in the
  workspace and the three new pages on a phone; `today.spec.ts` also Needs your attention and Agent runs as pages;
  `deliverables-logic.spec.ts` (without a browser) and `deliverables.spec.ts` Canvas's Deliverables (the list, its tabs,
  chips and links; Make a deliverable from a lead, a recorded call and an inquiry; a run followed until a made-up
  recap lands; the reader's copy, edit, ready, back to draft and Save as PDF; Today's and Updates' links; a phone);
  `feedback.spec.ts` feedback pins; `notion.spec.ts` Select and Send to Notion; `asana.spec.ts` Send to Asana on Tasks
  and the client workspace (the proxy stand-in's projects and people, a stop and Send the rest, not connected and
  switched off, the 3 steps with a bad and a refused token, the token path against Asana's API answered by page.route,
  no access, Asana down, Disconnect, a phone); `asana-connect.spec.ts` Connect with Asana (the window and the return
  page's message, the 4-second check when the message is lost, a refusal, Cancel, not set up, switched off, the same-tab
  path and its toast, a token near its end fetched again, a pasted token winning, a phone); `notion-connect.spec.ts`
  Connect with Notion in the Send to Notion window (the window and the return page's message, your own databases
  after, the 4-second check, nothing shared, Pick pages again waiting for a new login, denied, Cancel, not set up,
  switched off, a connection that stopped working, the same-tab path, a phone);
  `approvals-logic.spec.ts` (without a browser) and `approvals.spec.ts` Approvals, on the rows in
  `approvals-fixtures.ts` (times count back from now, so a week and 14 days hold on any day; `approvalRows` empties
  e1_leads and dashboard_comments, so the stand-in's own leads do not wait there, and `catalystRows` seeds leads and
  comments for their tests; its v155 test the date chips, the kinds' colours and the statuses); `today-logic.spec.ts`
  and `home-logic.spec.ts` (without a browser: the homepage's list, updates, quick start, team tasks and runs, and
  v155's statuses), `today.spec.ts` Today as the homepage (the page's clock set to noon yesterday, UTC, and the rows
  counted back from it, so the server's own clock is always later; Fathom off, so the counts are the rows; the four
  numbers, the list and its tabs, an opened decision in review_seen, the updates read and Mark all read in the person's
  ap_prefs row with the rest of it kept, the quick start, New task on Today and Tasks, Run a deliverable and Add a
  client document) and `today-catalyst.spec.ts` its Catalyst card (contacts and calls dated from now); `back.spec.ts`
  also checks Back's gold and its words from 1640px; `tz-logic.spec.ts` (without a browser) and `tz.spec.ts` each
  person's own time zone (the browser in Tokyo, so its zone is never the one picked; the server's own HTML read with
  `page.request` to show it already has the zone's times; the window, the search, Automatic, a zone the browser does not
  know, no profile row); `updates.spec.ts` the dark sidebar (its counts against Today's tiles, the contrast of every word
  on the navy measured in the page, the focus ring, a page that does not say its counts, a skip on Approvals) and the
  Updates page (read and unread shared with Today, the search, the category, Mark all read in ap_prefs, a phone);
  `rail.spec.ts` the icon rail (v163: the bands at 390, 899, 900, 1024, 1100, 1150, 1199, 1200 and 1280 wide, where the
  page starts and no sideways scroll on the busier pages, the icons in the order drawn with their names and counts
  against Today's tiles, the gold bar, the bubbles' colour, place and contrast and no 0, the tooltips, the focus ring,
  the arrow keys, the flyouts by mouse and keyboard (Esc, a click outside, ←, →, a page picked, one at a time), the
  person's flyout, Expand sidebar over the page, Collapse sidebar kept and set before the app's script runs (its
  scripts blocked), and the phone's drawer as before) and `live.spec.ts` the top bar's Live line (the browser in Tokyo:
  a saved zone and Automatic, its words at 1440, 1280 and 1024, hidden on a phone, the hover, the server's HTML already
  in the zone, no hydration errors, Today's 10-minute read moving it on under the page's clock, a new zone at once, a
  page not moved yet counting from its arrival and a page kept alive keeping its own);
  `tone-logic.spec.ts` (without a browser: what each colour means, the palette's contrast from globals.css) and
  `colour.spec.ts` the colours on Today, Updates, Approvals, Calls, the Lead pipeline and Content Transformation, every
  coloured chip on them measured at 4.5:1 or more; `intel-logic.spec.ts` (without a browser) and `intel.spec.ts`
  the Intel Tracker, on the rows in `intel-fixtures.ts` (three runs: the newest with six posts and two replies, one
  whose posts are not stored, one that did not finish; JSON columns kept as text, as they are live);
  `overview-logic.spec.ts` (without a browser) and `overview.spec.ts` the Pipeline Overview, on `overview-fixtures.ts`
  (Approvals' rows plus runs, a brief's snapshot, results, ads, posts and the voice and context rows);
  `briefs-logic.spec.ts` (without a browser) and `briefs.spec.ts` the Market Intelligence Briefs, on
  `briefs-fixtures.ts` (two organic briefs, the newest in the live markdown with its snapshot and posts, an older
  custom run someone edited; two ads briefs, the newest naming its ads by id, an older one listing them in its
  markdown; a creative brief; a persona, an offer and approved proof); `ad-strategist-logic.spec.ts` (without a
  browser) and `ad-strategist.spec.ts` the Ad Strategist, on `ads-fixtures.ts` (nine ads in ad_records: six from the
  Ad Library, two uploads, one from the swipe file; three ads briefs, one built from uploads and an old one with no
  snapshot; four runs, one that did not finish; who it follows, the searches, the industries and a set of ad copy;
  dates count back from now); `brief-edit-logic.spec.ts` (without a browser) and `brief-edit.spec.ts` the brief editor
  and the Structure view, on the briefs' rows (confirms answered with `page.once('dialog')`: Playwright dismisses
  them otherwise); `uploads-logic.spec.ts` (without a browser) and `uploads.spec.ts` the upload, build-a-brief and ad
  copy windows and Read this ad, on the same rows; `runs.spec.ts` Runs & uploads, on `runs-fixtures.ts` (the ads
  rows plus a newer ads brief built from uploads, two campaigns, a scheduled and a custom Intel brief, and a custom
  Intel run still reading); `landing-logic.spec.ts` (without a browser) and `landing.spec.ts` Landing pages and the
  preview, on `landing-fixtures.ts` (a live book-a-call page with two ads, a draft webinar page whose campaign was sent
  back, a paused download page with no campaign; four campaigns for the picker, one approved by its ads; visits and
  sign-ups dated from now); `testing-logic.spec.ts`, `strategy-logic.spec.ts` and `import-logic.spec.ts` (without a
  browser) and `testing.spec.ts`, `testing-read.spec.ts` (the Strategy read, New read, Remember) and
  `testing-import.spec.ts` (Import a CSV) Ad Testing, on `testing-fixtures.ts` (four ads: one with revenue, one synced
  from Meta whose title holds a landing page ad's code, one logged by hand with the same code and no leads, one
  imported; three posts; a landing page with visits and sign-ups; two strategy reads, a daily one with codes in its
  text and an older one asked for, kept as text; what the next read reads; a line remembered and its house rule; the
  pieces a result can belong to); `content-logic.spec.ts` (without a browser) and `content.spec.ts` Content
  Transformation, on `content-fixtures.ts` (eight requests: a LinkedIn post from an article, a story being read, one
  that failed, one queued and not picked up, one made from the briefs, a newsletter from a new idea, a deck from a report
  and an ad; their drafts, the newest kept as text; one marked ready and two changes asked; a piece kept from the ad
  draft, one of the team's own and one archived; two open ideas and a used one; the newest organic brief and its
  snapshot; every id a uuid); `content-new-logic.spec.ts` (without a browser) and `content-new.spec.ts` New draft, on
  the same rows and `formRows()` (two personas and an archived one, two offers with the default at $497, approved and
  pending proof, the voice, three templates (one for posts, one switched off, one for anything else) and the briefs'
  layout with two organic parts switched off); `content-material-logic.spec.ts` (without a browser) and
  `content-material.spec.ts` Upload, the Fathom call tab, Calls' Use as content source and Fill it in for me, on the
  same rows, the made-up files in `tests/fixtures` (a two-page PDF and a Word file; the others are made in the tests)
  and the Fathom stand-in's calls; `content-plan-logic.spec.ts` (without a browser) and `content-plan.spec.ts` the plan;
  `briefs-found-logic.spec.ts` (without a browser) and `content-found.spec.ts` What the briefs found, on the same rows
  and `foundRows()` (a newer organic brief, approved, with an opinion post, a case study and an off-topic post behind
  it; a newer ads brief, approved; four ads: two image ads, a video ad and a catalog ad of template words).
  A test that opens an address filling the form in signs in first, then
  goes there (`openWith`): the form puts the address back to bare at once, so `signIn` cannot wait for it. Helpers in
  `helpers.ts`: `stubCalls`, `stubRows`, `stubSeed`, `stubHook`, `stubFathom`.
- The data stand-in serves `winner_creatives` as a view of `ad_records`, as the project does, unless a test seeds
  `winner_creatives` itself (the briefs suite does), and keeps each ad link once (`ad_records.ad_library_url`, 23505,
  as the project's unique index does). The n8n stand-in starts an Ad Strategist run (`agent2_stub`) and answers the
  industry agent with no industries; the Ad Upload Analyzer reads an ad from what it is sent (an advertiser named
  "Unreadable…" cannot be read) and writes copy for the offer it is sent; Custom Ad Strategy answers with the brief
  `agent2_custom_stub`; the Low-Ticket agent starts. A test gives its own answer with `stubHook`.
- The data stand-in keeps the project's rules for landing pages: a slug once (23505), the slug, status and kind
  checks (23514, on insert and update), a new page's column defaults (`DEFAULTS`: draft, landing, updated_at now), and
  a delete only of a draft that never went live (`DELETABLE`; the rest are kept, as the project's row rules do); and
  content_results' checks (kind, title, no negative numbers). The n8n stand-in answers Engine 3 · Ad Results Sync
  (`e3-ad-results`) with nothing connected and nothing to sync; a test gives connected platforms and the rows a sync
  updated with one `stubHook` (status and sync read the same answer). Engine 3 · Strategy Insights
  (`e3-strategy-insights`) starts a read as `insights_stub`; a test writes the read, or the error row, n8n would save
  under it.
- The data stand-in gives new content_pieces, idea_notes and content_requests rows a uuid, as the project does (the
  Content Transformation actions check ids are uuids), with their column defaults, and keeps content_requests' checks
  (format, start_mode, status). The n8n stand-in answers Engine 3 · Content from Source (`e3-content-run`) as queued,
  and Engine 3 · Read a Link (`e3-read-link`) with a made-up article for any link but a YouTube one, which it turns
  away as the workflow does (youtube_blocked). It answers Engine 3 · Auto-fill (`e3-autofill`) from what it is sent:
  the first voice, the second call to action and the first simple shape, an idea (the one typed kept) or, with no
  material on the form, the first library piece of 300 characters or more (none: no_material), and the briefs it was
  sent with their days; a test gives other answers with `stubHook`. The Fathom stand-in takes a test's own transcripts
  (`stubFathom({connected: true, items, transcripts})`).
- The data stand-in keeps ap_profiles (each teammate's own row, by `id`, read and written only by that person, as
  ap_prefs; the QA teammate's `time_zone` is null, Automatic) and answers GET /api/nav's reads like Today's.
- The Storage stand-in (`/storage/v1`, buckets lead-files, creatives and guide-files): signs an upload address for a signed-in
  session, takes the upload, serves public reads and removes files, and answers the browser's CORS checks; creatives
  takes uploads under `uploads/` only, as the project's rule does; `/__storage` lists what lead-files keeps
  (`?bucket=creatives` the ads' pictures, `?bucket=guide-files` the inputs' examples and template documents), and `{deny: true}` turns signed-in teammates away, as Storage does before its
  rules for them. File Ingest saves
  a stored file's text on its row (a file named "scan…" has none); Catalyst · Client Proposal and the HubSpot file sync
  answer as their workflows do, and a test writes the client_proposal row n8n would save. `tests/fixtures` holds a
  made-up Word file.
- The Fathom stand-in keeps the team's key (`/__fathom`, `stubFathom({connected: false})` disconnects it; a test can
  give its own first page with `stubFathom({connected: true, items})`), lists two
  pages (`fathomCalls()`, then `fathomOlderCalls()` for cursor `page2`), answers `access` with 'team' for a share token
  containing TeamOnly, and takes connect (a key starting "bad" is turned away) and disconnect. Slack, HubSpot sync
  and post-call actions answer as their workflows do; a test writes the `call_outputs` row the workflow would save.
  A test can give its own older page too (`stubFathom({connected: true, items, older})`).
- Catalyst · Meeting Prep's stand-in (`catalyst-meeting-prep`) answers a recap request (`kind` recap, Make a deliverable)
  as the workflow does: 400 without a lead or a stage, for the anonymizer's placeholder email, or with no notes; else
  started. It writes nothing: a test seeds the `agent_outputs` row (agent deliverable) the workflow would save.
- The Notion stand-in (`notion-proxy`) shares two databases (Clients, Team tasks) and keeps the entries added;
  `/__notion` (GET what it keeps, POST `{dbs, stopAfter}`: other databases, or a stop after so many entries, once, so
  Send the rest goes on). Dashboard · HubSpot Contact Proxy's stand-in (`catalyst-hubspot-contact`) answers what HubSpot
  has for Pat Example (`hubspotLive()` in `fixtures.mjs`) and found false for anyone else. dashboard_comments rows get a
  uuid and resolved false, as in the project. `STUB_PORT` moves the stand-in (the helpers read it too), so a second copy
  of the suite can run beside another (build with NEXT_PUBLIC_SUPABASE_URL on that port).
- A test makes the data stand-in refuse some writes (a database turning them away) by seeding `__refuse` with
  [{table, col, value}]: a PATCH or POST on that table whose row has that value answers 500 ("stub: refused").
- Playwright is pinned to 1.56.1: cloud sessions have its Chromium preinstalled. CI runs on `ubuntu-24.04`, since
  `ubuntu-latest` is 26.04, where Playwright 1.56 cannot install Chromium. A newer Playwright would fix that but
  no longer match the sessions' Chromium (launch it with `executablePath: '/opt/pw-browsers/chromium'` then).
  Chromium's system packages are a CI step of their own that may fail without failing CI: they come from Ubuntu's
  mirror, which the runner could not reach for hours on Nov 11, and the runner image already has what Chromium needs.

## Gotchas
- Tasks opens on All tasks (v166); By call (the to-dos by call, Team tasks, the Asana card) is mounted but hidden until
  picked. A suite about the calls' to-dos opens By call with `byCall(page)` in its `beforeEach` (`helpers.ts`: it sets
  `ap.next.tk.view` before the page loads); a test that ticks a row off a list clicks the box (the row leaves the list,
  so Playwright's check() never sees it checked).
- The data stand-in (`rest.mjs`) reads a selected column by its last name only: `stage:data->>stage` comes back null, as
  it reads a column called `data->>stage`. New reads select the whole `data` and parse it in code, so the tests see what
  the project sends (Approvals' deliverables do; Today's documents still use the paths, so their stage and names are
  null in the tests).
- The Send to Asana window (`AsanaDialog`) is shared by Tasks and the client workspace, like the Notion one: run
  `asana.spec.ts` with it. Asana's token lives only in the browser (`src/lib/asana-browser.ts`): never pass it to a
  server action or n8n. The proxy stand-in (`asana-proxy`, GET/POST `/__asana`: connected, workspace, projects, users,
  the tasks made, stopAfter) follows Integrations · Asana Proxy's contract as told on Nov 26; the real workflow was
  being upgraded then and is not checked against it yet. Connect with Asana's stand-in (`asana-oauth`, GET/POST
  `/__asanaOwn`: connected, name, token, its life, setUp, off, and the starts, tokens and disconnects asked) answers
  `start` with a page the tests serve as Asana's sign-in; a test drives the window with `pop.evaluate(u =>
  location.href = u)`, since Playwright's `pop.goto` cuts the window's link to the page that opened it.
- Connect with Asana's return page lives in krever1/aiparagon (`oauth-done.html`), and n8n only sends Asana back to it
  on aiparagon.vercel.app or a kaesers-projects preview of it: moving or renaming it breaks Connect with Asana in both
  apps. The app's client id and secret are in n8n (`dashboard_integrations`, key asana_oauth_app), never here. The same
  holds for Connect with Notion (key notion_oauth_app). The stub's `notion-oauth` (GET/POST `/__notionOwn`: connected,
  name, since, setUp, off, reconnect, the teammate's own `dbs`, the starts and disconnects) makes `notion-proxy` answer
  from the teammate's own databases while connected, as the real proxy does.
- The Send to Notion window (`NotionDialog`) is shared by Tasks and the client workspace: Tasks' own words live in
  `NotionSend`, the workspace's in `workspace.tsx`. A change to the window reaches both, so run `notion.spec.ts` and
  `ws-send.spec.ts` together. The window reads its `load` once per try (kept in state), so a caller may pass a new
  function on every draw.
- A git worktree needs its own `node_modules` (a copy, `cp -al` from the main checkout, works): Turbopack refuses a
  symlinked one ("Could not find the Next.js package").
- A server action started as a page loads (on mount) holds up the page's own navigations until it answers: with the
  top bar's Feedback reading its notes by a server action, a run picked on the Intel Tracker or a version on the briefs
  right after a page load kept its old address. Reads that every page makes on load go through a Route Handler
  (GET /api/feedback) with fetch instead.
- Feedback mode takes every click on the page in the capture phase. Its own parts carry `data-fb-ui`, the top bar
  `data-topbar` (page headers are `<header>` too, so the rule cannot be the tag), and windows (`dialog`) and the
  messages are left alone; anything new that should stay clickable in the mode needs one of those.
- The team's names for the call types and buttons (call_type_names) reach labels through `TypeNamesProvider` (Calls and
  Tasks wrap their pages in it) and the pure functions' `names` argument; a new place that prints a type or a button
  name takes them, or a renamed type shows its usual name there.
- pdf.js runs on the page: `content-read.ts` imports `pdfjs-dist/legacy/build/pdf.worker.mjs` with the library, which
  sets `globalThis.pdfjsWorker`, so pdf.js works without a worker of its own (no worker file to serve, no
  `workerSrc`); `src/types/pdfjs-worker.d.ts` types the import. pdfjs-dist 6 takes no `isEvalSupported`. Its optional
  `@napi-rs/canvas` packages in the lock file are for Node and never load in the browser. mammoth is imported in the
  browser as is: its package's browser field swaps in its browser unzip.
- React's lint (`react-hooks/purity`) refuses `Date.now()` in a function declared in a component's body, even one
  only a click calls: use the page's clock (`now`, by the minute) there, or call it inside a promise's callback.
- Content Transformation's New draft stays mounted (hidden) while Drafts or Ideas is open, and it has a tablist of its
  own (Your material): tests find the page's tabs inside `getByRole('tablist', { name: 'Content Transformation' })`,
  and a container's `toContainText` reads the hidden form's text too.
- Content Transformation and Marketing Generation share content_requests and the content drafts: a draft made from the
  briefs (source_type brief, on the draft or its request) is Marketing Generation's. Anything that lists drafts or links
  to one picks by origin (`draftOrigin` in `src/lib/pipeline/content.ts`, `approvalItems` in Approvals).
- With Cache Components, reading `cookies()` outside `<Suspense>` fails the build, `dynamicParams` is not supported,
  and `generateStaticParams` must return at least one param.
- A dynamic route (`/lead-pipeline/[lead]`) prerenders a shell without knowing its address, so `usePathname()` or
  `useSearchParams()` outside `<Suspense>` fails the build. The shell's sidebar and top bar read the address inside
  `<Suspense>` (`app-shell.tsx`); the sidebar's fallback has nothing open.
- An absolutely placed element (Tailwind's `sr-only`) inside a sideways-scrolling box escapes it, and the whole page
  scrolls sideways on a phone, unless the box is `relative`.
- Chromium reads a `<th>` as a plain cell unless it has `scope="col"`; tests find column headers by role.
- Chromium starts no native drag from a `<button>` inside a draggable card, and Playwright's `dragTo` starts at the
  centre (often the card's Run button): the tests start drags on the card's name (`sourcePosition`) and use a 1440
  window, where the board's six columns sit in one row.
- The old dashboard does not read `catalyst_runs`: a run started here shows "Writing …" here only, and the other way
  round, until the cutover.
- The old dashboard does not read `deliverable_runs` either: a meeting recap started here shows Writing… here only, and
  one started there (kept in that browser, `ap.v148.runs`) only there. Both list the recap once it lands.
- A Supabase session check reads the clock (token expiry). Call `connection()` before it, as `getCurrentUser()` does,
  or prerendering logs "encountered the unstable value Date.now()".
- Next.js adds a hidden `role="alert"` route announcer to every page: in tests, scope alert checks (for example to the
  form).
- Sign out ends this browser's session only; the current dashboard keeps its own session.
- Password reset (Nov 17): both dashboards send the reset email's link to /auth/reset here, the only Set a new
  password page (one Supabase account, so the password works in both). The link goes to the `redirect_to` the request
  names only when that address is in the Supabase project's Redirect URLs (Authentication, URL Configuration); any other
  falls back to the Site URL. On Nov 16 the Site URL was http://localhost:3000 and no page read the link, so a reset
  never worked. Keep this app's addresses (production, previews, localhost) in the Redirect URLs, and the Site URL on the
  current dashboard (https://aiparagon.vercel.app/dashboard), which forwards a reset link that lands there to /auth/reset.
  The request goes straight to Supabase Auth (`/auth/v1/recover`), not through `resetPasswordForEmail`: the server
  client would ask for a PKCE link, which only works in the browser that asked for it (a phone would fail).
  Creating an account stays in the current dashboard for now.
- The logo is on www.aiparagonconsulting.com, which cloud sessions cannot reach: the mark shows the P until it loads,
  and the tests serve a stand-in picture.
- The Vercel project was imported while `main` held only the README, so Vercel picked the framework Other and the
  first `dev` build failed after compiling ("No Output Directory named public"). It is set to Next.js now; keep it so.
- Twice on Nov 9 a push that changed `.github/workflows/ci.yml` started a CI run with no jobs (failed in under a
  minute); Re-run started it. Other pushes start CI normally.
- React's lint (`react-hooks`) refuses a ref written during render and a setState called straight from an effect: keep
  refs in step inside an effect, and read data in an effect with a `live` flag and `.then` (as `stage-question.tsx`
  and the lead page's Calls tab do).
- A card drawn on the server is on screen before the page's timers are set: a test that moves the clock waits for the
  page to say it is checking back (`html[data-check-back="on"]`, set by `useCheckBack`).
- An `apAgo`-style "3h ago" changes with the clock, so it is drawn only once the page has hydrated (`Ago`); the server
  draws the date.
- Storage's lead-files bucket has rules for the public key (the current dashboard uploads with it) and, since Nov 10
  (migration lead_files_storage_team_rules), for signed-in team accounts: insert, select and delete, checked on the
  email's domain as catalyst_sources' rules are. Here an upload address is signed, and a file removed, as the teammate,
  so without those rules an upload says "Storage turned the upload away" and a delete leaves the stored file behind.
  Checked with a rolled-back insert as a team account (allowed) and an outsider (refused).
- Storage's guide-files bucket had rules only for the public key until Dec 1 (the current dashboard's Templates
  uploads with it). Here an input's example file and a template document are uploaded at an address signed as the
  teammate, so on Dec 1 the bucket got the same team rules as lead-files (migration guide_files_storage_team_rules:
  insert, select and delete for signed-in @aiparagonconsulting.com accounts). Without them Attach an example and
  Upload one say "Storage turned the upload away".
- A stage move goes through `moveLead` (`move-lead.ts`), never `setStage` alone, or Today's move list misses it.
- Since v159 a stage's setup has more labels with the same words: `getByLabel('Output template')` also finds "Upload
  the output template document", and `getByLabel('Name')` the inputs' "Input name" boxes. Tests use `exact: true` or
  the role and name.
- React's `autoFocus` does nothing inside the dialog (it focuses before the dialog's own effect opens it): focus in an
  effect of the dialog's content instead (`change-ask.tsx`).
- The proposal is drawn once and left alone while it is edited in place (React never redraws text a teammate is
  changing); a new version or Cancel draws it afresh under a new key (`proposal-doc.tsx`). Keep anything that changes
  while editing outside the memoized document.
- A `'use server'` file exports async functions only: constants the browser shares with it go in a plain module
  (`src/lib/catalyst/files.ts`).
- The old dashboard does not read `catalyst_proposal_runs` either: a proposal started here shows "Writing…" here only.
- Approvals' Skipped lives in the browser (`ap.nw.skip`), read with `useSyncExternalStore`: while the page hydrates it
  is empty, so anything that acts on Skipped being empty waits for `useHydrated()` (the tab falling back to All does,
  or a reload on `?tab=skipped` would lose the tab).
- Several live jsonb columns hold JSON as a string: a brief's agent_outputs.data and snapshot, runs.stats, intel_items
  themes, observed_engagement and score_parts. Read them through `json()` and `arr()` in `src/lib/pipeline/intel.ts`,
  which also undo a double encoding.
- The old dashboard does not read `intel_runs`: a run started here says "A run started" here only, and one started
  there only there (it keeps them in the browser, `ap.intelPending`).
- A required field's mark (`*`) is hidden from screen readers and the input says it is required, so the field's name
  is its label alone: tests find it with `getByRole('textbox', { name, exact: true })` (`getByLabel` matches the
  label's whole text, mark included).
- A grid with no column template sizes its one column to its widest child: a line that does not wrap (`truncate`) or
  a table that scrolls sideways (`min-w-[640px]`) widens every card in it, and the page scrolls sideways on a phone.
  Grids that hold such things get `grid-cols-[minmax(0,1fr)]` (the briefs page's, Today's lists).
- Next.js 16 with Cache Components keeps the last three pages alive (React Activity, hidden with `display: none`): a
  link back to one of them shows it with the state it had, and only its address changes. A view that copies the
  address into state must adopt an address that asks for something else, or a link to a tab lands on the old one. The
  Ad Strategist, the Intel Tracker and Runs & uploads compare the address with what their state would write, during
  render (a bare address keeps the page as it was, as the old dashboard kept tabs for the session); Approvals'
  `?review=`, the proposal card's `?read=proposal` and New run's `?run=new` open again when the address newly asks
  (New run reads it through `useSearchParams` in a Suspense of its own: the header is drawn before the address is
  known, and a static page is not drawn again on a link). Views that read the address on every render (the Catalyst
  pages, Calls, Tasks, Approvals' tab) or get it from the server (the briefs) need nothing. `bfcacheId` keys would
  reset on every link instead. Tests that query by test id can match a hidden page's copy: use `getByRole` or
  `.filter({ visible: true })`.
- A view that writes its own address calls `window.history.replaceState(null, '', url)`. Passing Next's own history
  state (`window.history.state`) makes Next skip syncing its router, so the next refresh from a server action puts the
  old address back (found in 2b: Follow on the upload window lost `?tab=uploads&ad=`). The Pipeline views also write
  the address again whenever it drifts from their state (the search params are in the effect's list).
- Storage's creatives bucket has rules for uploads under `uploads/` and for reading, none for removing a file: the
  pictures of an ad whose row could not be saved stay in Storage, as with the current dashboard.
- The clock (`useNow`) is to the minute, so something exactly two days old can read "yesterday" for up to a minute:
  test rows that a "days ago" line reads are dated a little past the whole day (`RUN1_AT` in `ads-fixtures.ts`).
- A client component imports only types from a loader (`*-load.ts`, `server-only`): a value, even a constant, pulls
  the loader and the server's Supabase client into the browser bundle and the build fails. Constants the page and its
  loader share go in the rules module (the briefs' tabs are in `briefs.ts`).
- A tab title set in an effect (`document.title`) is overwritten by Next's metadata, which streams in after a page's
  deferred content. A page whose title comes from its data sets it in `generateMetadata`, with the read wrapped in
  React's `cache` so the page and its title share one read per request (`loadPreview`).
- The landing page preview (`/preview/landing/[id]`) sits outside the `(app)` group, so it has no sidebar or top bar;
  the proxy still sends anyone signed out to sign-in, and the page checks the teammate again.
- The briefs page draws one `BriefsView` for every tab and brief (no key), so a brief being edited stays open while
  another tab is looked at, as in the old page. State that belongs to one brief goes in `OrgBrief` or `AdsBrief`,
  which are keyed by run; the view only resets Brief or Structure when the tab changes.
- A test that acts at once on a page it just opened with `page.goto` can act before React has hydrated it: a select's
  change then reaches no handler and is lost (the Intel Tracker's run picker failed about one run in ten on Nov 26).
  Wait first with `untilHydrated(locator)` in `helpers.ts` (React's `__reactProps$` key on the node); `signIn` and
  anything already waiting on a client-drawn result need nothing.
- A label that wraps a select holds the select's options in its text, so a test that filters labels by their text
  matches every column whose select lists that header: find the select by its place, or by the label's own span
  (`testing-import.spec.ts`). Playwright names such a select by the label's words and its chosen option together.
- The board's stages are the team's (v145): never loop over `STAGES` for something a lead sits in or a run writes;
  take the list `readCatalyst` builds (`read.stages`, `PipelineData.stages`, `LeadPageData.stages`), and look a stage
  up by key (`stageIn`). `STAGES` and `stageOfKey` are for what only a built-in stage has (its agent's setup, the custom
  run's entry, the client proposal's documents).
- A label that wraps a textarea can take the textarea's text into its name once it is typed in, so a test finds it by
  role and exact name (`getByRole('textbox', { name, exact: true })`), not `getByLabel` (`workspace.spec.ts`).
- A controlled checkbox or select whose value comes from the server snaps back until the page's data comes again, and
  Playwright's check() then says the click changed nothing: keep the value in the row's own state and save it
  (`FollowReplies` in `intel-following.tsx`).
- Playwright matches a role's name as a substring, ignoring case, unless `exact: true`: "Star X" also finds the "Unstar
  X" button, so a check that the star flipped passes before the save has landed (found in v153's port). Name a
  toggled button with `exact: true`.
- Today's own state for each person (v154: what they have read, their quick start) is in ap_prefs `prefs.rd.v154`,
  where the current dashboard keeps it (RD.v154, saved through apPrefsPush). This app reads the row fresh and replaces
  only that part, but the current dashboard saves its whole prefs object from what it loaded, so its next save puts
  back the v154 it had: read marks and a quick start saved here can be lost while a person uses both apps. The stand-in
  keeps ap_prefs per person (`OWN` in `rest.mjs`), as the project's row rules do.
- The statuses' marks (ai_settings `review_seen`) are shared by both apps through their keys: a new kind of thing that
  waits for a person needs the current dashboard's key (its Approvals item key, or `brief:<agent>:<run>`), or a thing
  opened in one app is New in the other. `/api/seen` takes only the keys Approvals uses (`KEY` in the route).
- Today's tests set the browser's clock but cannot move the server's: rows count back from noon yesterday (UTC), and
  anything the server saves with its own time (Mark all read's base, a read mark) is later than everything shown.
- A team task ticked done moves under its fold (a closed `<details>`), so a test clicks its box rather than check():
  Playwright's check() looks for the box again afterwards and finds it hidden.
- Tailwind's arbitrary `min-[1640px]:` comes before `sm:` in the CSS, so `sm:inline min-[1640px]:hidden` stays inline
  on a wide screen; Back's word uses `min-[1640px]:hidden!`.
- The team's name for a call is `call_meta.title` (v157): anything new that lists calls shows it, else Fathom's title,
  as `callRow`, `callsOfLead`, `callItems`, `clientItems` and `recentCalls` do.
- `PostPanel` takes a `trail` and `saved` (v158): a new place that opens a post builds the steps with `postTrail`,
  whose steps are links to the tracker and the briefs page; pass `href: undefined` with an onClick for a step that
  stays on the page, and close the page's own panel in the onClick of a step that leaves it (React Activity keeps the
  page alive, panel and all, so Back would find it open).
- A column header's accessible name takes in its info button's label ("Brief copy" holds "Captured in brief
  version"), so a test that checks a header's words reads its text (`filter({ hasText })`), not its name.
- Each person's time zone is `ap_profiles.time_zone`, added by migration `ap_profiles_time_zone` (applied on Dec 1:
  `alter table public.ap_profiles add column if not exists time_zone text check (time_zone is null or length(time_zone)
  between 1 and 64);`). A database without the column reads as Automatic, quietly, and saving says "Could not save your
  time zone: …".
- Anything that shows a date or a time takes `useTz()` (a component) or the zone passed down, never `hydrated ?
  undefined : 'UTC'` and never the Date's own local methods (`getHours`, `getDate`): with a zone saved, the browser's
  own zone is the wrong one. `useTz()` reads a promise from the (app) layout with `use()`, so it suspends while the
  server draws the static shell: call it only inside a page's `<Suspense>` (every page's data part is), never in the
  shell's static parts. A day to compare against ("today") is `ymdOf(now, tz)`; `hourIn` and `partsIn` give an hour or
  a calendar day in the zone.
- Next keeps the last pages alive, so Today and Updates can both be in the page: their feed card has no fixed ids (the
  heading's is `useId`), and tests find the one on screen (`getByTestId('feed').filter({ visible: true })`).
- The sidebar asks GET /api/nav on every page that does not say its counts, which reads what Today reads (Fathom's first
  page too). A test that checks every read a page makes answers that route itself (`page.route('**/api/nav', …)`), as
  catalyst.spec's does, and leaves ap_profiles out (the layout reads it on every page).
- The full sidebar and the icon rail are both in the page, one hidden by CSS (v163). `getByRole` skips the hidden one,
  so `getByRole('navigation', { name: 'Main' })` is the full sidebar from 1200px and the rail from 900 to 1199px, but
  `getByTestId` does not: the rail has test ids of its own (`rail`, `rail-count-*`, `rail-avatar`, `rail-bar`,
  `rail-tip`) and leaves the sidebar's (`nav-count-*`, `user-card`) alone. A test at 900 to 1199px wide sees the rail,
  not the sidebar. The rail's flyouts and tooltips are `position: fixed`, so its sticky box has `z-40`, above the top
  bar (z-30) and the page; something new in the sidebar that should also be in the rail goes in `rail.tsx` (the
  products and their pages come from `nav.ts` on their own).
- The Live line's time comes from each page's `<ReadTime />` (see How it is put together): a page ported without it
  shows when it arrived, which looks right but never moves on with the page's own reads. Its tests compare the
  `<time>`'s `datetime`, not the minute shown: the server's clock is the real one, whatever the page's clock says.
- A chip that means something takes a tone from `src/components/ui/tone.tsx` (and `data-tone`, which colour.spec
  reads); a stage's name is a `StageChip`. colour.spec measures every `[data-tone]`, `[data-stage-color]` and status pill
  on the pages it opens, so a new tone colour that reads under 4.5:1 fails it.
