// The repo's check: the calendar maths, the invite file, the API's times, how a call went. node scripts/check.mjs
import assert from 'node:assert/strict';
import { openSlots, busyFrom, zoned } from '../src/lib/slots.js';
import { ics } from '../src/lib/ics.js';
import { moment } from '../src/modules/api.js';
import { resultOf } from '../src/tools/check_call.js';
import { human } from '../src/tools/track.js';
import { DEFAULTS } from '../src/lib/knowledge.js';
import { sender, system } from '../src/tools/send_invite.js';
import { lock, unlock } from '../src/lib/util.js';
import { spec } from '../src/lib/openapi.js';
const HOST = { tz: 'Asia/Jerusalem', email: 'ann@acme.com', name: 'Ann Lee' }, HOURS = { 0: ['16:00', '21:00'], 1: ['16:00', '20:00'], 2: ['15:00', '19:30'], 3: ['17:00', '20:00'], 4: ['17:00', '20:30'], 5: ['14:00', '16:30'] };
const U = s => Date.parse(s), iso = t => new Date(t).toISOString();

assert.equal(iso(zoned(2027, 1, 5, 16, 0, 'Asia/Jerusalem')), '2027-01-05T14:00:00.000Z');
assert.equal(iso(zoned(2027, 7, 5, 16, 0, 'Asia/Jerusalem')), '2027-07-05T13:00:00.000Z');
assert.equal(iso(zoned(2027, 3, 14, 3, 30, 'America/New_York')), '2027-03-14T07:30:00.000Z'); // the day the clocks change

const cal = body => `BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:x\r\nBEGIN:VTIMEZONE\r\nTZID:America/New_York\r\nBEGIN:DAYLIGHT\r\nTZOFFSETFROM:-0500\r\nTZOFFSETTO:-0400\r\nTZNAME:EDT\r\nDTSTART:19700308T020000\r\nRRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=2SU\r\nEND:DAYLIGHT\r\nBEGIN:STANDARD\r\nTZOFFSETFROM:-0400\r\nTZOFFSETTO:-0500\r\nTZNAME:EST\r\nDTSTART:19701101T020000\r\nRRULE:FREQ=YEARLY;BYMONTH=11;BYDAY=1SU\r\nEND:STANDARD\r\nEND:VTIMEZONE\r\n${body.trim().split('\n').map(l => l.trim()).join('\r\n')}\r\nEND:VCALENDAR\r\n`;
const text = cal(`BEGIN:VEVENT
UID:daily
DTSTART;TZID=America/New_York:20261101T093000
DTEND;TZID=America/New_York:20261101T100000
RRULE:FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR
EXDATE;TZID=America/New_York:20270106T093000
END:VEVENT
BEGIN:VEVENT
UID:daily
RECURRENCE-ID;TZID=America/New_York:20270105T093000
DTSTART;TZID=America/New_York:20270105T110000
DTEND;TZID=America/New_York:20270105T113000
END:VEVENT
BEGIN:VEVENT
UID:free
DTSTART:20270104T150000Z
DTEND:20270104T170000Z
TRANSP:TRANSPARENT
END:VEVENT
BEGIN:VEVENT
UID:declined
DTSTART:20270104T150000Z
DTEND:20270104T170000Z
ATTENDEE;PARTSTAT=DECLINED:mailto:ann@acme.com
END:VEVENT
BEGIN:VEVENT
UID:gone
DTSTART:20270104T150000Z
DTEND:20270104T170000Z
STATUS:CANCELLED
END:VEVENT
BEGIN:VEVENT
UID:allday
DTSTART;VALUE=DATE:20270107
DTEND;VALUE=DATE:20270108
END:VEVENT`);
const busy = busyFrom(text, { from: U('2027-01-04T00:00Z'), to: U('2027-01-08T12:00Z'), tz: HOST.tz, me: HOST.email });
assert.deepEqual(busy.map(b => [b.uid, iso(b.start)]).sort(), [['allday', '2027-01-06T22:00:00.000Z'], ['daily', '2027-01-04T14:30:00.000Z'], ['daily', '2027-01-05T16:00:00.000Z'], ['daily', '2027-01-07T14:30:00.000Z']]);

const open = (o = {}) => openSlots({ hours: HOURS, tz: HOST.tz, step: 30, minutes: 30, notice: 2, days: 4, busy, now: U('2027-01-04T08:00Z'), ...o }).map(iso);
const s = open();
assert(s.includes('2027-01-04T14:00:00.000Z') && !s.includes('2027-01-04T14:30:00.000Z') && s.includes('2027-01-04T15:00:00.000Z')); // around the daily call
assert(!s.some(t => t.startsWith('2027-01-07')) && s.includes('2027-01-08T12:00:00.000Z')); // the all day event closes Thursday, Friday opens
assert.equal(s.filter(t => t.startsWith('2027-01-04')).at(-1), '2027-01-04T17:30:00.000Z'); // the last call ends when the window does
assert(!open({ now: U('2027-01-04T13:30Z') }).includes('2027-01-04T15:00:00.000Z')); // too soon
assert(!open({ minutes: 60, busy: [{ start: U('2027-01-04T15:00Z'), end: U('2027-01-04T15:30Z') }] }).includes('2027-01-04T14:30:00.000Z')); // a longer call would run into it
assert.deepEqual([...new Set(open({ away: [['2027-01-05', '2027-01-07']] }).map(t => t.slice(0, 10)))], ['2027-01-04', '2027-01-08']); // away, both ends included

const f = ics({ method: 'REQUEST', uid: 'u', seq: 1, start: '2027-01-04T14:00:00Z', end: '2027-01-04T14:30:00Z', title: 'A, B; "C"\nEND:VCALENDAR', about: 'שלום '.repeat(40), place: 'https://x', organizer: HOST, people: [{ email: 'a@b.co', name: 'Eve"\r\nX-BAD:1', ask: true }] });
assert(f.split('\r\n').every(l => new TextEncoder().encode(l).length <= 75) && !/^X-BAD/m.test(f) && f.match(/^END:VCALENDAR/gm).length === 1);

// the API takes a time only with its zone
assert.equal(iso(moment('2026-12-29T17:00:00+02:00')), '2026-12-29T15:00:00.000Z'); assert.equal(iso(moment('2026-12-29T15:00Z')), '2026-12-29T15:00:00.000Z');
for (const v of ['2026-12-29T17:00', '2026-12-29', 1798556400000, null, 'soon']) assert(Number.isNaN(moment(v)), String(v));
// how a call went; a room tried out days before does not make it a three day call
const R = (...a) => resultOf({ started_at: a[0], ended_at: a[1], recorded: a[2] }, '2027-01-04T14:00:00Z');
assert.equal(R(null, null, false), 'Nobody came to the call'); assert.equal(R('2027-01-04T14:00:00Z', '2027-01-04T14:09:00Z', false), 'Only one side came to the call');
assert.equal(R('2027-01-04T14:01:00Z', '2027-01-04T14:29:00Z', true), 'The call took place, 28 minutes'); assert.equal(R('2027-01-01T10:00:00Z', '2027-01-04T14:30:00Z', true), 'The call took place, 45 minutes');
// opens: a person counts, a scanner or the first seconds after the email do not
const Q = (ua, ago = 60, method = 'GET') => human(new Request('https://x', { method, headers: { 'user-agent': ua } }), { mailed_at: new Date(Date.now() - ago * 1000).toISOString() });
assert(Q('Mozilla/5.0 (via ggpht.com GoogleImageProxy)') && !Q('Mozilla/5.0', 2) && !Q('SafeLinksScanner') && !Q('Mozilla/5.0', 60, 'HEAD'));
// who the emails come from: your own address only when the install may send for it; the host's copy always from another one
const E = (email, d) => ({ S: { name: 'Ann Lee', company: 'Acme', email }, MAIL_DOMAIN: d });
assert.deepEqual(sender(E('ann@acme.com', 'acme.com')), { from: { email: 'ann@acme.com', name: 'Ann Lee' } });
assert.deepEqual(sender(E('ann@acme.com', 'book.acme.com')), { from: { email: 'booking@book.acme.com', name: 'Ann Lee' }, replyTo: 'ann@acme.com' });
assert.notEqual(system(E('calendar@acme.com', 'acme.com')).email, sender(E('calendar@acme.com', 'acme.com')).from.email);
// secrets are locked with the install key, and another key does not open them
const box = await lock('k1', 'https://secret'); assert(!box.includes('secret') && await unlock('k1', box) === 'https://secret'); await assert.rejects(unlock('k2', box));
assert(Object.keys(spec({ BASE_URL: 'https://x', S: { ...DEFAULTS, name: 'Ann' } }).paths).length === 5);
console.log('ok');
