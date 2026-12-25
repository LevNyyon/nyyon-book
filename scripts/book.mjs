#!/usr/bin/env node
// Your bookings from the command line, for you or your AI agent. It uses deploy.json and .key of this folder.
//   slots [--minutes 30] [--tz America/New_York]          the times that are open
//   new --start <time from slots> --tz <their zone> --name "Ann Lee" --email ann@acme.com [--minutes 30] [--company "Acme"] [--about "..."]
//       books it: the guest is emailed the invite
//   list | get <id>                                       what is booked
//   move <id> --start <time> | cancel <id> [--note "..."] the guest is emailed
import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
const { positionals: [cmd, x], values: o } = parseArgs({ allowPositionals: true, options: Object.fromEntries(['minutes', 'tz', 'start', 'name', 'email', 'company', 'about', 'note'].map(k => [k, { type: 'string' }])) });
const of = f => JSON.parse(readFileSync(new URL(`../${f}`, import.meta.url), 'utf8')), base = process.env.BOOK_URL || of('deploy.json').vars.BASE_URL, key = process.env.BOOK_KEY || of('.key').KEY;
const call = async (path, body) => { const r = await fetch(`${base}/api/v1${path}`, { method: body ? 'POST' : 'GET', headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' }, ...(body ? { body: JSON.stringify(body) } : {}) }), j = await r.json().catch(() => ({ error: `It answered ${r.status}` })); if (!r.ok) { console.error(j.error); process.exit(1); } return j; };
if (cmd === 'slots') { const r = await call(`/slots?${new URLSearchParams({ ...(o.minutes ? { minutes: o.minutes } : {}), tz: o.tz || Intl.DateTimeFormat().resolvedOptions().timeZone })}`); console.log(`${r.minutes} minutes, times in ${r.tz}`); for (const s of r.slots) console.log(`${s.start}  ${s.label}`); }
else if (cmd === 'new') console.log(await call('/bookings', { ...o, minutes: o.minutes ? +o.minutes : undefined }));
else if (cmd === 'list') console.table((await call('/bookings')).bookings.map(b => ({ id: b.id, start: b.start, status: b.status, with: b.company || b.name, email: b.email })));
else if (cmd === 'get' && x) console.log(await call(`/bookings/${x}`));
else if (cmd === 'move' && x) console.log(await call(`/bookings/${x}/move`, { start: o.start, tz: o.tz }));
else if (cmd === 'cancel' && x) console.log(await call(`/bookings/${x}/cancel`, { note: o.note }));
else { console.error('usage: book.mjs slots | new --start --tz --name --email | list | get <id> | move <id> --start | cancel <id>'); process.exit(2); }
