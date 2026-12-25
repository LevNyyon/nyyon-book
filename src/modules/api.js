// MODULE api: the door for other tools (/api/v1, Bearer key made on /admin), its guide for people (/api) and for machines
// (/api/openapi.json). A tool sees and changes only what it booked itself; the install key
// (your own computer, your AI agent) sees everything. Every booking runs the same workflow as the page.
import { page, top } from '../lib/ui.js';
import { esc, sha, now, isTz } from '../lib/util.js';
import { readSlots } from '../tools/read_slots.js';
import { makeBooking, moveBooking, cancelBooking, down } from '../workflows/booking.js';
import { spec } from '../lib/openapi.js';
import { same } from '../lib/auth.js';
import { LIMITS, lengthOf } from '../lib/knowledge.js';

const no = (error, status = 400) => Response.json({ error }, { status });
// a moment needs its zone in it: "2026-12-29T17:00" alone could be anywhere
export const moment = v => typeof v === 'string' && /T\d\d:\d\d.*(Z|[+-]\d\d:?\d\d)$/i.test(v) ? Date.parse(v) : NaN;
const START = 'start must be a time with its zone, like 2026-12-29T15:00:00Z. Take one from /api/v1/slots.';
const show = (env, m) => ({ id: m.id, status: m.status, start: m.start_at, end: m.end_at, tz: m.tz, name: m.name, email: m.email, company: m.company, about: m.about, ref: m.ref, meeting_url: m.room_url, manage_url: `${env.BASE_URL}/m/${m.id}?k=${m.manage_key}`, created_at: m.created_at });

async function v1(req, env, ctx, url) {
  const LENGTHS = env.S.lengths, DEFAULT_LENGTH = lengthOf(env.S);
  const given = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  const key = await same(env.KEY, given) ? { id: 'owner', all: 1 } : given && await env.DB.prepare('UPDATE api_keys SET used_at = ? WHERE hash = ? AND off_at IS NULL RETURNING id, name').bind(now(), await sha(given)).first();
  if (!key) return no('Wrong or missing key. Send it as "Authorization: Bearer <key>".', 401);
  if (!env.S.ready) return no('This booking page is not set up yet. Its owner finishes that on /admin/setup.', 503);
  const p = url.pathname.slice(7), q = k => url.searchParams.get(k), body = async () => { const b = await req.json().catch(() => null); return b && typeof b === 'object' && !Array.isArray(b) ? b : null; };
  if (p === '/slots' && req.method === 'GET') {
    const minutes = +(q('minutes') || DEFAULT_LENGTH), tz = q('tz') || 'UTC';
    if (!LENGTHS.includes(minutes)) return no(`minutes must be one of: ${LENGTHS.join(', ')}.`);
    if (!isTz(tz)) return no('tz must be a time zone name, like America/New_York.');
    try { return Response.json({ minutes, tz, slots: (await readSlots(env, { minutes })).map(t => ({ start: new Date(t).toISOString(), end: new Date(t + minutes * 60000).toISOString(), label: new Date(t).toLocaleString('en-US', { timeZone: tz, weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) })) }); }
    catch (e) { console.log('slots failed', e.message); return no(down(env), 503); }
  }
  if (p === '/bookings' && req.method === 'POST') {
    const b = await body(); if (!b) return no('Send JSON.');
    const start = moment(b.start); if (isNaN(start)) return no(START);
    if (!isTz(b.tz)) return no("tz is needed: the guest's time zone, like America/New_York. Their invite is written in it.");
    if (b.minutes !== undefined && !LENGTHS.includes(+b.minutes)) return no(`minutes must be one of: ${LENGTHS.join(', ')}.`);
    const r = await makeBooking(env, ctx, { ...b, start, minutes: b.minutes ?? DEFAULT_LENGTH }, { key });
    return r.error ? no(r.error, r.status) : Response.json(show(env, r.m), { status: r.already ? 200 : 201 });
  }
  if (p === '/bookings' && req.method === 'GET') {
    // ponytail: the newest 100; add paging when a tool has more
    const { results } = await env.DB.prepare('SELECT * FROM meetings WHERE (key_id = ?1 OR ?4) AND (?2 IS NULL OR ref = ?2) AND (?3 IS NULL OR email = ?3) ORDER BY created_at DESC LIMIT 100').bind(key.id, q('ref'), q('email')?.toLowerCase() ?? null, key.all || 0).all();
    return Response.json({ bookings: results.map(m => show(env, m)) });
  }
  const r = p.match(/^\/bookings\/([\w-]{16})(\/move|\/cancel)?$/);
  if (!r) return no('No such address. The guide is at /api.', 404);
  const m = await env.DB.prepare('SELECT * FROM meetings WHERE id = ? AND (key_id = ? OR ?)').bind(r[1], key.id, key.all || 0).first();
  if (!m) return no('No such booking.', 404);
  if (!r[2]) return req.method === 'GET' ? Response.json(show(env, m)) : no('Use GET.', 405);
  if (req.method !== 'POST') return no('Use POST.', 405);
  const b = await body() || {};
  if (r[2] === '/move') {
    const start = moment(b.start); if (isNaN(start)) return no(START);
    const v = await moveBooking(env, ctx, m, { start, tz: b.tz }, key.name || env.S.name);
    return v.error ? no(v.error, v.status) : Response.json(show(env, v.m));
  }
  const c = await cancelBooking(env, ctx, m, { note: b.note, by: key.name || env.S.name });
  return c.error ? no(c.error, c.status) : Response.json(show(env, c.m));
}

const code = s => `<pre><code>${esc(s)}</code></pre>`;
const guide = env => page({ title: 'Booking API', cls: 'docs', body: `${top(env.S, '<a class="quiet" href="/">Booking page</a>')}<main><h1>Booking API</h1>
<p>Any tool can read the open times and book a call. The guest gets the calendar invite with the video link, exactly as if they had booked on the page.</p>
<h2>Key</h2><p>Send your key with every request. Each tool gets its own, on the bookings page.</p>${code('Authorization: Bearer nb_...')}
<h2>1. Read the open times</h2>${code(`curl "${env.BASE_URL}/api/v1/slots?minutes=${lengthOf(env.S)}&tz=America/New_York" \\\n  -H "Authorization: Bearer $KEY"`)}
<p>Calls are ${env.S.lengths.join(' or ')} minutes, at least ${env.S.notice} hours from now, up to ${env.S.days} days ahead.</p>
<h2>2. Book one</h2>${code(`curl -X POST ${env.BASE_URL}/api/v1/bookings \\\n  -H "Authorization: Bearer $KEY" -H "Content-Type: application/json" \\\n  -d '{
    "start": "2026-12-29T15:00:00Z",
    "minutes": ${lengthOf(env.S)},
    "tz": "America/New_York",
    "name": "Dana Reyes",
    "email": "dana@example.com",
    "company": "Bright Smile Dental",
    "about": "Moving to a new system",
    "ref": "your-own-id-123"
  }'`)}
<p><b>start</b>, <b>tz</b>, <b>name</b> and <b>email</b> are needed. <b>tz</b> is the guest's time zone. With a <b>ref</b>, sending the same booking twice gives you the first one back instead of a second call.</p>
<p>The answer has the booking's <b>id</b>, <b>meeting_url</b> (the video room) and <b>manage_url</b> (where the guest moves or cancels).</p>
<h2>3. Change it later</h2>${code(`GET  /api/v1/bookings            yours, newest first (?ref= or ?email=)
GET  /api/v1/bookings/<id>
POST /api/v1/bookings/<id>/move    { "start": "2026-12-30T15:00:00Z" }
POST /api/v1/bookings/<id>/cancel  { "note": "Optional line for the guest" }`)}
<p>A tool sees only what it booked itself. The guest is emailed about every change.</p>
<h2>When it says no</h2><p>Errors look like <code>{ "error": "..." }</code>. 400 something is missing, 401 wrong key, 409 somebody just took that time (read the open times again), 429 too many (${LIMITS.perKeyDay} bookings a day per key, ${LIMITS.perEmailAhead} upcoming calls per guest), 503 try again in a minute.</p>
<h2>For no-code tools and AI agents</h2><p>The same thing as an OpenAPI file: <a href="/api/openapi.json">${env.BASE_URL}/api/openapi.json</a></p></main>` });

export default { slug: 'api', async handle(req, env, ctx, url) {
  const p = url.pathname;
  if (p.startsWith('/api/v1/')) return v1(req, env, ctx, url);
  if (p === '/api' && req.method === 'GET') return guide(env);
  if (p === '/api/openapi.json') return Response.json(spec(env), { headers: { 'access-control-allow-origin': '*' } });
  return null;
} };
