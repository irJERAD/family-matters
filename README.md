# Family Matters

Shared household app for two people: Today, Timers, Routines, Lists, Notebook. Built from the "bright" web designs. Plain HTML, CSS and JavaScript, no build step.

## Run it locally
    npm install && node dev-server.mjs     # http://localhost:8123, sync backend runs in memory
(`python3 -m http.server` still works, but then there is no sync, just this-browser storage.)

## Deploy (needed for syncing between devices)
Sync uses a Netlify Function plus Netlify Blobs (`netlify/functions/state.mjs`). Drag-and-drop deploys do not build functions, so use either:
- `npx netlify deploy --prod` from this folder, or
- a Git repo connected to Netlify.
No environment variables needed.

## Sync between you and your partner
1. Open the deployed site. The first time, it asks for a **household code** (6+ characters). Pick something only you two know.
2. On your partner's device, open the same site and enter the same code. They get your data.
3. Changes appear on the other device within about 4 seconds. Two people editing at once both keep their changes.
The code is the only key to the data, so treat it like a password. It is also changeable or removable from Sidebar > Testing tools.

## Test it as two people on one computer
Open two tabs and click the **P** avatar in one. Each tab keeps its own identity.

## What works
- **Timers**: templates or custom, checkpoint alerts for both of you, +5 / +10 min, "We're leaving".
- **Routines**: just me / together / side by side, streaks, month calendar. A solo routine is read-only for the other person.
- **Lists**: add, check off, claim, clear done, reminders. **Notebook**: today's page, pins, earlier this week.
- **Alerts**: checkpoints and reminders show a toast and, if allowed, a browser notification.

## Alerts when the app is closed (web push)
Needs a one-time setup on Netlify, then each device turns alerts on itself.
1. Generate signing keys: `npx web-push generate-vapid-keys`
2. In Netlify > Site configuration > Environment variables, add `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` (mark secret) and `VAPID_SUBJECT` (for example `mailto:you@example.com`). Redeploy.
3. On each device, open the site, turn on sync, then Sidebar > Testing tools > **Turn on alerts**. On iPhone, first Share > Add to Home Screen and open it from there.
A function runs every minute and sends due timer checkpoints, timer ends and reminders to the right person. Alerts can arrive up to a minute late. If the app is open and visible, you get the in-page alert instead.

## Known limits
- No accounts: "who am I" is picked per device with the avatars.
- The "soft glass" designs are not built.

## Tests
    node dev-server.mjs &   # fresh server each run
    node tests/notify.test.mjs              # alert logic, no browser
    npm i playwright && node tests/smoke.mjs
