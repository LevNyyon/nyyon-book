# Nyyon Book: notes for agents

A booking page for one person, on their own Cloudflare account and domain: one Worker and D1. No build step, two dependencies (wrangler and
ical.js). Keep it small.

**If the person says "set me up"**
1. Node 22 or newer. `npm run setup` installs the rest.
2. Ask them one thing: the address they want, like `book.theircompany.com`. The domain has to be on their Cloudflare account, because the
   invites go out from it. Tell them before you start that emailing guests needs the Workers Paid plan, 5 dollars a month.
3. `npm run setup -- --domain <address>`. With several Cloudflare accounts it lists them: ask, then add `--account <id>`. It opens a
   Cloudflare login in their browser when needed. It says so when something is theirs to do (adding the domain): then run it again, it goes
   on where it stopped.
4. The setup page opens in their browser, five steps they fill in themselves: who they are, their calendar, hours, video link, a test email. The
   calendar's address is a secret and so is the install key: never ask for them in the chat, and never print `.key`.
5. At the end suggest they book a call with a second email address of theirs, see it on their calendar, and cancel it from the invite.

**Working for them afterwards**: `node scripts/book.mjs slots | list | get <id> | new ... | move <id> --start | cancel <id>` (usage at the top of the
file). `new`, `move` and `cancel` email a real person: that is the owner's word, not yours.

| Page | What |
|---|---|
| `/` | Book a call. `?name=&email=&company=` fills it in, `?via=` says where they came from |
| `/m/<id>?k=<key>` | The guest's own page: move or cancel |
| `/j/<id>`, `/o/<id>/<which>.gif` | In the guest's emails: Join (counts the click, goes on to the call), and the picture that says it was opened |
| `/admin` | Every call with what happened to it, and the keys of other tools. `/admin/setup`: the five steps, and the settings afterwards |
| `/start` | Login with the install key (`npm run setup -- --login` opens it with the key after the #) |
| `/api`, `/api/v1/...`, `/api/openapi.json` | The API: guide, calls, OpenAPI file. A tool sees only what it booked; the install key sees everything |

**Layers**: `src/gateways` (calendar, mailer, meet, hook: one outside service each, no reasoning), `src/tools` (one job each), `src/workflows`
(booking, and chores every 5 minutes), `src/modules` (book, setup, admin, api), `src/lib/knowledge.js` (the rules). `src/lib/slots.js`, `ics.js` and
`openapi.js` are pure.

**How it works**
- Settings are rows in D1, read once per request into `env.S` (`src/tools/settings.js`). The calendar addresses and keys are encrypted with the
  install key. Until all five steps are done the page says it is not ready.
- Busy times: the calendars' iCal addresses, kept one minute, read fresh right before a booking. Own bookings count from the database. No
  calendar answer = no times shown, never a double booking.
- One workflow, `src/workflows/booking.js`, for the page, the guest's link, the API and /admin: hold the time, get the video link, send the
  invites, write it down. No invite to the guest = no booking.
- Into the calendars: emailed invites. The guest's comes from the owner's own address when the install may send for it (`MAIL_DOMAIN`), else from
  `booking@` with the answers going to the owner. The owner's own copy comes from `calendar@`: Google keeps an invite you sent yourself out
  of your calendar.
- The `trail` table has one row per thing that happened; the same thing again counts up. `src/tools/tell.js` takes it to the webhook, the cron
  tries again what did not arrive.
- `wrangler.json` is the template. `deploy.json` is this install, written by `scripts/setup.mjs`, never in git.
- The installer waits until the domain's own name server knows the new address before it opens it. Do not simplify that away: a computer that
  asks too early remembers "not found" for half an hour.

**Run it here**: copy `.dev.vars.example` to `.dev.vars`, `npm install`, `npm run dev`, open http://localhost:8824/start#key=local-key. Emails are written
under `.wrangler/tmp`. **The one check**: `npm run check` (time zones, repeating events, invites, the API's times). Ship with `npm run setup`.
