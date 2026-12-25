// MODULE book: the public booking page (/), its endpoints, a guest's own page to move or cancel (/m/<id>?k=<key>), and the two small
// addresses inside a guest's email: /j/<id> goes on to the call, /o/<id>/<which>.gif says the email was opened.
import { page, top, plain } from '../lib/ui.js';
import { esc, go, isEmail, line, now, sha, whenOf, log } from '../lib/util.js';
import { readSlots } from '../tools/read_slots.js';
import { track, human } from '../tools/track.js';
import { tell } from '../tools/tell.js';
import { MAILS } from '../tools/send_invite.js';
import { makeBooking, moveBooking, cancelBooking, down } from '../workflows/booking.js';
import { LIMITS, lengthOf } from '../lib/knowledge.js';

// the page reads msg, other tools read error, as on /api/v1
const bad = (msg, status = 400) => Response.json({ msg, error: msg }, { status });
const GIF = Uint8Array.from(atob('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7'), c => c.charCodeAt(0));

const picker = S => `<section class="pick" aria-label="Pick a time">
  <div class="soon" id="soon" hidden><span class="micro">Next open</span></div>
  <div class="bar"><div class="month"><button type="button" class="arrow" id="prev" aria-label="Month before">←</button><h2 id="month" aria-live="polite"></h2><button type="button" class="arrow" id="next" aria-label="Month after">→</button></div>
  ${S && S.lengths.length > 1 ? `<div class="len" role="radiogroup" aria-label="Length">${S.lengths.map(n => `<label><input type="radio" name="len" value="${n}"${n === lengthOf(S) ? ' checked' : ''}><span>${n} min</span></label>`).join('')}</div>` : S ? `<span class="micro">${S.lengths[0]} minutes</span><input type="hidden" name="len" value="${S.lengths[0]}">` : ''}</div>
  <div class="cal"><div class="grid" id="grid"></div><div class="times" id="times" aria-live="polite"></div></div>
  <label class="zone"><span class="micro">Times shown in</span><select id="tz"></select></label></section>`;

const intro = S => S.intro.split(/\n+/).filter(Boolean).map(p => `<p class="lead">${esc(p)}</p>`).join('');
const home = (env, url) => { const { S } = env, q = (k, n) => esc(line(url.searchParams.get(k), n)); return page({ title: S.headline || `Book a call with ${S.name}`, index: true, script: 'book.js', data: { mode: 'book', days: S.days },
  description: S.intro.slice(0, 160) || `Pick a time for a call with ${S.name}.`,
  body: `${top(S)}<main class="home">
<section class="say"><h1>${esc(S.headline || `Book a call with ${S.name}`)}</h1>${intro(S)}
<p class="small">${S.video === 'meet' ? 'It is a video call in your browser, nothing to install. It is recorded and transcribed.' : 'It is a video call. The link comes with the invite.'}</p></section>
<div class="stage" id="stage">${picker(S)}
<form class="details" id="details" hidden novalidate><button type="button" class="back" id="back">← Another time</button><h2 id="chosen"></h2>
<label>Your name<input name="name" autocomplete="name" required maxlength="80" value="${q('name', 80)}"></label>
<label>Email<input name="email" type="email" autocomplete="email" required maxlength="160" value="${q('email', 160)}"></label>
<label><span>Company <span class="opt">Optional</span></span><input name="company" autocomplete="organization" maxlength="120" value="${q('company', 120)}"></label>
<label><span>What is it about? <span class="opt">Optional</span></span><textarea name="about" rows="3" maxlength="2000"></textarea></label>
<input class="hp" name="website" tabindex="-1" autocomplete="off" aria-hidden="true">
<p class="err" id="err" role="alert"></p><button class="btn wide" id="go">Book the call</button></form>
<section class="done" id="done" hidden tabindex="-1"></section></div></main>` }); };

const manage = ({ S }, m) => page({ title: `Your call with ${S.name}`, script: 'book.js', data: { mode: 'move', id: m.id, key: m.manage_key, minutes: (Date.parse(m.end_at) - Date.parse(m.start_at)) / 60000, tz: m.tz, days: S.days },
  body: `${top(S)}<main class="home"><section class="say"><h1>${m.status === 'canceled' ? 'This call is canceled' : `Your call with ${esc(S.first)}`}</h1><p class="lead">${esc(whenOf(m.start_at, m.tz))}</p>
${m.status === 'canceled' ? '<a class="btn" href="/">Pick another time</a>' : Date.parse(m.end_at) < Date.now() ? '<p>This call has taken place.</p>' : `<a class="btn" href="/j/${m.id}">Join the call</a>
<details class="cancel"><summary>Cancel the call</summary><label><span>A line for ${esc(S.first)} <span class="opt">Optional</span></span><input id="note" maxlength="400"></label><button type="button" class="btn ghost" id="cancel">Cancel the call</button></details>`}<p class="err" id="err" role="alert"></p></section>
${m.status === 'booked' && Date.parse(m.start_at) > Date.now() ? `<div class="stage" id="stage"><p class="hint">Need another time? Pick it here.</p>${picker()}<section class="done" id="done" hidden tabindex="-1"></section></div>` : ''}</main>` });

const said = m => ({ when: whenOf(m.start_at, m.tz), email: m.email, room: `/j/${m.id}`, manage: `/m/${m.id}?k=${m.manage_key}` });

export default { slug: 'book', async handle(req, env, ctx, url) {
  const p = url.pathname, note = (m, e) => ctx.waitUntil(track(env, m, e).then(() => tell(env, m?.id, e.ref)).catch(x => log(env, 'track.failed', m?.id, { error: x.message })));
  const known = p === '/' || /^\/(m|j|o)\//.test(p) || ['/api/slots', '/api/seen', '/api/book'].includes(p);
  if (known && !env.S.ready) return p.startsWith('/api') ? bad('This booking page is not ready yet.', 503) : plain(env.S, { title: 'Almost ready', text: 'This booking page is still being set up. If it is yours, log in and finish it.', link: { url: '/admin/setup', label: 'Owner login' } });
  if (p === '/' && req.method === 'GET') return home(env, url);
  if (p === '/api/slots') {
    const minutes = +url.searchParams.get('minutes'), id = url.searchParams.get('id');
    if (!env.S.lengths.includes(minutes) && !id) return bad('Unknown length.');
    try { return Response.json({ slots: await readSlots(env, { minutes, except: id }) }); }
    catch (e) { console.log('slots failed', e.stack || e.message); return bad(down(env), 503); }
  }
  // the page was opened from a link that says whose it is (?email=): one line a day, and your webhook hears it
  if (p === '/api/seen' && req.method === 'POST') {
    const b = await req.json().catch(() => ({})), email = line(b.email, 160).toLowerCase(), day = now().slice(0, 10);
    const n = await env.DB.prepare("SELECT count(*) n FROM trail WHERE meeting_id IS NULL AND at > ?").bind(day).first();
    if (isEmail(email) && n.n < LIMITS.looksDay) note(null, { event: 'page_opened', ref: `page:${(await sha(email)).slice(0, 20)}:${day}`, email, title: 'Opened the booking page', body: line(b.via, 60) && `Came through: ${line(b.via, 60)}` });
    return Response.json({ ok: true });
  }
  if (p === '/api/book' && req.method === 'POST') {
    const b = await req.json().catch(() => ({}));
    if (b.website) return bad('Something went wrong. Try again.'); // only a bot fills the hidden field
    const r = await makeBooking(env, ctx, b, { ip: req.headers.get('cf-connecting-ip') || '' });
    return r.error ? bad(r.error, r.status) : Response.json(said(r.m));
  }
  const o = p.match(/^\/o\/([\w-]{16})\/(booked|moved|canceled|reminder)-(\d{1,2})\.gif$/), j = p.match(/^\/j\/([\w-]{16})$/);
  if (o || j) {
    const m = await env.DB.prepare('SELECT * FROM meetings WHERE id = ?').bind((o || j)[1]).first();
    if (o) {
      if (m && +o[3] <= m.seq && human(req, m)) note(m, { event: 'email_opened', ref: `open:${m.id}:${o[2]}-${o[3]}`, actor: m.name, title: `Opened the ${MAILS[o[2]]} email` });
      return new Response(GIF, { headers: { 'content-type': 'image/gif', 'cache-control': 'no-store, private' } });
    }
    if (!m || m.status !== 'booked') return plain(env.S, { title: m ? 'This call was canceled' : 'This call does not exist', text: m ? 'You are welcome to book another time.' : 'Check the link in your invite.', link: { url: '/', label: 'Book a call' }, status: m ? 410 : 404 });
    if (human(req, m)) note(m, { event: 'join_clicked', ref: `join:${m.id}`, actor: m.name, title: 'Clicked Join the call' });
    return go(m.room_url);
  }
  const r = p.match(/^\/m\/([\w-]{16})(\/move|\/cancel)?$/);
  if (!r) return null;
  const m = await env.DB.prepare('SELECT * FROM meetings WHERE id = ? AND manage_key = ?').bind(r[1], url.searchParams.get('k') || '').first();
  if (!m) return r[2] ? bad('This link does not work.', 404) : plain(env.S, { title: 'This link does not work', text: 'Use the link from your invite, or book a new time.', link: { url: '/', label: 'Book a call' }, status: 404 });
  if (!r[2]) { if (human(req, m)) note(m, { event: 'manage_opened', ref: `manage:${m.id}`, actor: m.name, title: 'Opened the move or cancel page' }); return manage(env, m); }
  if (req.method !== 'POST') return null;
  const b = await req.json().catch(() => ({}));
  if (r[2] === '/cancel') {
    const c = await cancelBooking(env, ctx, m, { note: b.note });
    return c.error ? bad(c.error, c.status) : Response.json({ msg: c.unsent ? 'Canceled. The email about it did not go out.' : 'Canceled.' });
  }
  const v = await moveBooking(env, ctx, m, b);
  return v.error ? bad(v.error, v.status) : Response.json({ ...said(v.m), msg: v.unsent ? 'The new invite did not go out by email, but the new time is saved.' : '' });
} };
