// TOOL read_slots: the start times still open for a length. The host's calendars plus our own bookings (a calendar's feed can be
// behind, so for our own meetings the database is what counts). No calendar = no times: better none than a double booking.
import { GATEWAYS } from '../gateways/index.js';
import { openSlots, busyFrom } from '../lib/slots.js';
import { STEP } from '../lib/knowledge.js';

const KEY = 'https://book.internal/busy', DAY = 864e5;
async function calendars(env, fresh, now) {
  const hit = !fresh && await caches.default.match(KEY);
  if (hit) return hit.json();
  const { S } = env, busy = (await Promise.all(S.calendars.map(async url => { const r = await GATEWAYS.calendar.call(env, url); if (r.error) throw new Error(r.error); return busyFrom(r.text, { from: now - DAY, to: now + (S.days + 2) * DAY, tz: S.tz, me: S.email }); }))).flat();
  await caches.default.put(KEY, Response.json(busy, { headers: { 'cache-control': 'max-age=60' } }));
  return busy;
}

// except: a meeting being moved, which must not block its own new time. fresh: right before booking, skip the one minute copy
export async function readSlots(env, { minutes, except, fresh = false, now = Date.now() }) {
  const { results: own } = await env.DB.prepare("SELECT id, uid, status, start_at, end_at FROM meetings WHERE end_at > ? OR changed_at > ?").bind(new Date(now - DAY).toISOString(), new Date(now - 30 * DAY).toISOString()).all();
  const ours = new Set(own.map(m => m.uid));
  const busy = [...(await calendars(env, fresh, now)).filter(b => !ours.has(b.uid)),
    ...own.filter(m => m.status === 'booked' && m.id !== except).map(m => ({ start: Date.parse(m.start_at), end: Date.parse(m.end_at) }))];
  return openSlots({ hours: env.S.hours, tz: env.S.tz, step: STEP, minutes, notice: env.S.notice, days: env.S.days, busy, now, away: env.S.away });
}
