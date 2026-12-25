# Nyyon Book

**Your own booking page.** Send a link. People pick a time that is free on your calendar, and the invite lands on both sides. It runs on
your own Cloudflare account, on your own domain, in your name. Site: [book.nyyon.com](https://book.nyyon.com/)

![A booking page](docs/img/page.png)

## What you get

- **Only times that are really free.** It reads your busy times from Google Calendar, Outlook or iCloud, more than one if you like, and
  checks again the moment somebody books. When your calendar does not answer, it shows no times instead of wrong ones.
- **Invites from your domain**, for any calendar, with the video link in them, and a reminder an hour before. Everybody gets their own time zone.
- **They move or cancel it themselves**, from a link in the invite. The same event changes on both calendars.
- **You see what happened.** Page opened, booked, invite opened, Join clicked. On your calls page, and at your webhook for your CRM.
- **An API.** Your site, your phone agent or your CRM reads the open times and books one. Each tool gets its own key.
- **Your video link**, or [Nyyon Meet](https://meet.nyyon.com/) for a room per call, recorded and transcribed.

## Install

You need:

1. [Node 22 or newer](https://nodejs.org) on your computer.
2. A [Cloudflare](https://dash.cloudflare.com/sign-up) account with **your domain on it**. The invites go out from your domain. If you bought it
   somewhere else, you can keep it there: add it to Cloudflare (free) and set the two name servers it gives you.
3. The **Workers Paid** plan on that account, 5 dollars a month for everything on it. Without it Cloudflare does not email your guests.

```bash
git clone https://github.com/LevNyyon/nyyon-book
cd nyyon-book
npm run setup
```

It logs you in to Cloudflare and asks for one thing: the address you want, like `book.yourcompany.com`. It installs everything and opens the
setup page. There, about five minutes, and every step is tried on the spot:

1. **You**: name, email, company, time zone.
2. **Your calendar**: paste its address. The page shows where to find it, and tells you what it sees.
3. **Your hours**: days, times, how long a call is, days off.
4. **Your video link**: Google Meet, Zoom, any other, or Nyyon Meet.
5. **Your emails**: it sends you a test.

After the last step your page is live. Try it yourself first: book a call with another email address of yours, see it land on your calendar,
and cancel it from the invite.

![The setup page](docs/img/setup.png)

No git? [Download it](https://github.com/LevNyyon/nyyon-book/archive/refs/heads/main.zip), unzip, and run `npm run setup` in that folder.

**Or let your AI agent do it.** Open the folder in Claude Code, Codex, Cursor or any capable coding agent on your computer and say
"set me up". `AGENTS.md` tells it how. Afterwards it can find times and book for you:

```bash
node scripts/book.mjs slots
node scripts/book.mjs new --start 2027-03-24T14:00:00Z --tz America/New_York --name "Dana Reyes" --email dana@example.com
node scripts/book.mjs list
```

## Use

- **Your link** is your address. `?name=&email=&company=` fills the form in, and `?via=newsletter` tells you where they came from.
- **Your calls** are at `/admin`: who, when, what happened, cancel. The settings are there too.
- **Other tools**: make each one a key at the bottom of `/admin`. The guide is at `/api` on your address, and `/api/openapi.json` is the same
  for no-code tools.
- **Your CRM**: add a webhook under "Your other systems" in the settings. Every event is one POST:

```json
{ "event": "booked", "ref": "booking:4fQ2mB8sLk0aXw9d", "at": "2027-03-22T01:15:00Z", "count": 1, "title": "Booked: call on Wednesday, March 24 at 10:00 AM EDT",
  "booking": { "id": "4fQ2mB8sLk0aXw9d", "status": "booked", "start": "2027-03-24T14:00:00Z", "name": "Dana Reyes", "email": "dana@example.com", "meeting_url": "..." } }
```

  The events: `page_opened`, `booked`, `moved`, `canceled`, `email_sent`, `email_failed`, `email_opened`, `join_clicked`, `manage_opened`, and with
  Nyyon Meet `joined` and `ended`. The same `ref` comes again when something counts up, so store by `ref`.

## Good to know

- **Update**: `git pull`, then `npm run setup`. Your bookings and settings stay.
- **Locked out**: `npm run setup -- --login` opens your settings with your key.
- **Keep `deploy.json` and `.key`.** They belong to your install and are not in git. The key opens everything.
- **Invites do not show up by themselves in Google Calendar?** In its settings, under "Event settings", set "Add invitations to my calendar"
  to "From everyone".
- **Email** is switched on only for the address you chose, so the email of your main domain is not touched. If your domain already sends
  through Cloudflare, that is used, and invites can come from your own address.
- **An opened email is a hint.** Some mail apps load pictures by themselves. A click is a click.
- **One person per install.** A colleague can install their own on another address: `npm run setup -- --name anna-book` in a second folder.
- **Try it on your computer**: copy `.dev.vars.example` to `.dev.vars`, `npm install`, `npm run dev`, open http://localhost:8824/start#key=local-key.
  No email leaves your computer then.
- **Remove it**: delete the Worker and the D1 database, both called `nyyon-book`, in the Cloudflare dashboard, and the address under
  Email Service, Email Sending.

## License

MIT, by [Nyyon](https://nyyon.com).
