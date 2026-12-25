// WORKFLOW booking: make, move and cancel, the same way for the page, the guest's own link, the API and /admin. Ordered tools: check,
// hold the time, get the video link, send the invites, write it down. Returns { m } or { error, status }.
import { readSlots } from '../tools/read_slots.js';
import { book, move, cancel } from '../tools/save_meeting.js';
import { setRoom } from '../tools/set_room.js';
import { sendInvite } from '../tools/send_invite.js';
import { tell } from '../tools/tell.js';
import { track } from '../tools/track.js';
import { isEmail, isTz, line, whenOf, now, log } from '../lib/util.js';
import { LIMITS } from '../lib/knowledge.js';

export const GONE = 'Someone just took that time. Pick another one.';
export const down = env => `The calendar is not answering right now. Try again in a minute, or write to ${env.S.email}.`;
const no = (error, status = 400) => ({ error, status });
const file = (ctx, env, id) => ctx.waitUntil(tell(env, id).catch(e => log(env, 'hook.failed', id, { error: e.message })));

export async function makeBooking(env, ctx, b, { ip, key } = {}) {
  const name = line(b.name, 80), email = line(b.email, 160).toLowerCase(), start = +b.start, minutes = +b.minutes, ref = key && line(b.ref, 120);
  if (!name) return no('Add your name.');
  if (!isEmail(email)) return no('Check the email address.');
  if (!env.S.lengths.includes(minutes) || !Number.isFinite(start) || !isTz(b.tz)) return no('Pick a time first.');
  const same = () => ref ? env.DB.prepare("SELECT * FROM meetings WHERE key_id = ? AND ref = ? AND status = 'booked'").bind(key.id, ref).first() : null;
  const old = await same();
  if (old) return { m: old, already: true };
  const day = new Date(Date.now() - 864e5).toISOString();
  const n = await env.DB.prepare("SELECT (SELECT count(*) FROM meetings WHERE ip = ?1 AND created_at > ?2) net, (SELECT count(*) FROM meetings WHERE key_id = ?5 AND created_at > ?2) tool, (SELECT count(*) FROM meetings WHERE email = ?3 AND status = 'booked' AND start_at > ?4) mail").bind(ip || '-', day, email, now(), key?.id || '-').first();
  if (n.net >= LIMITS.perNetworkDay || n.tool >= LIMITS.perKeyDay || n.mail >= LIMITS.perEmailAhead) return no(`That is a lot of calls. Write to ${env.S.email} and we will sort it out.`, 429);
  let open; try { open = await readSlots(env, { minutes, fresh: true }); } catch (e) { console.log('slots failed', e.message); return no(down(env), 503); }
  let m = open.includes(start) && await book(env, { start: new Date(start).toISOString(), minutes, tz: b.tz, name, email, company: line(b.company, 120), about: String(b.about || '').trim().slice(0, 2000), ip,
    via: line(b.via, 60) || key?.name, key_id: key?.id, ref, at: new URL(env.BASE_URL).hostname });
  // the same request twice at once: the second one gets what the first one made
  if (!m) { const twin = await same(); return twin ? { m: twin, already: true } : no(GONE, 409); }
  const room = await setRoom(env, m);
  if (room.error) { await cancel(env, m, 'no room'); return no('The video room could not be made. Try again in a minute.', 503); }
  const sent = await sendInvite(env, m = room.m, 'booked');
  if (sent.error) { await cancel(env, m, 'mail failed'); return no('We could not send the invite to that address. Check it and try again.', 502); }
  await track(env, m, { event: 'booked', ref: `booking:${m.id}`, at: m.created_at, actor: m.name, title: `Booked: call on ${whenOf(m.start_at, m.tz)}`, body: [m.about, m.via && `Came through: ${m.via}`].filter(Boolean).join('\n\n') });
  file(ctx, env, m.id);
  return { m };
}

export async function moveBooking(env, ctx, m, b, by) {
  const minutes = (Date.parse(m.end_at) - Date.parse(m.start_at)) / 60000, tz = b.tz || m.tz;
  if (m.status !== 'booked') return no('This call was canceled.', 410);
  if (Date.parse(m.start_at) < Date.now()) return no('This call has already started.');
  if (!isTz(tz) || !Number.isFinite(+b.start)) return no('Pick a time first.');
  if (m.seq >= 10) return no(`This call has moved many times. Write to ${env.S.email}.`, 429);
  let open; try { open = await readSlots(env, { minutes, except: m.id, fresh: true }); } catch { return no(down(env), 503); }
  let v = open.includes(+b.start) && await move(env, m, { start: new Date(+b.start).toISOString(), tz });
  if (!v) return no(GONE, 409);
  v = (await setRoom(env, v)).m || v; // the link stays the same, Nyyon Meet only learns the new time
  const sent = await sendInvite(env, v, 'moved', { was: m.start_at });
  await track(env, v, { event: 'moved', ref: `moved:${v.id}:${v.seq}`, actor: by || v.name, title: `Moved: call on ${whenOf(v.start_at, v.tz)}`, body: `It was ${whenOf(m.start_at, v.tz)}.` });
  file(ctx, env, v.id);
  return { m: v, unsent: !!sent.error };
}

export async function cancelBooking(env, ctx, m, { note, by } = {}) {
  if (m.status === 'booked' && Date.parse(m.start_at) < Date.now()) return no('This call has already started.');
  const c = await cancel(env, m, by || 'guest');
  if (!c) return no('This call was already canceled.', 410);
  note = line(note, 400);
  const sent = await sendInvite(env, c, 'canceled', { note });
  await track(env, c, { event: 'canceled', ref: `canceled:${c.id}`, actor: by || c.name, title: `Canceled: call on ${whenOf(c.start_at, c.tz)}`, body: note });
  file(ctx, env, c.id);
  return { m: c, unsent: !!sent.error };
}
