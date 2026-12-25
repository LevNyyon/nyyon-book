// TOOL check_call: asks Nyyon Meet what became of a call and writes it down: somebody joined, then how it went. Only for rooms
// Nyyon Meet made: what happens on another video service is not known here.
import { GATEWAYS } from '../gateways/index.js';
import { track } from './track.js';
import { log, now } from '../lib/util.js';
import { LATE_HOURS } from '../lib/knowledge.js';

// from: the planned start, for a room that was tried out before
export const resultOf = (s, from) => {
  if (!s.started_at) return 'Nobody came to the call';
  if (!s.recorded) return 'Only one side came to the call';
  return `The call took place${s.ended_at ? `, ${Math.max(1, Math.round((Date.parse(s.ended_at) - Math.max(Date.parse(s.started_at), Date.parse(from) - 15 * 60000)) / 60000))} minutes` : ''}`;
};
export async function checkCall(env, m, t = Date.now()) {
  const s = await GATEWAYS.meet.call(env, { op: 'state', id: m.meet_id }), end = Date.parse(m.end_at);
  if (s.error) { await log(env, 'meet.failed', m.id, { error: s.error }); return false; }
  // the room can be tried out days before; only what happens around the planned time is the call
  const came = s.started_at && (!s.ended_at || Date.parse(s.ended_at) > Date.parse(m.start_at) - 15 * 60000);
  if (came && !await env.DB.prepare('SELECT 1 FROM trail WHERE ref = ?').bind(`room:${m.id}`).first()) await track(env, m, { event: 'joined', ref: `room:${m.id}`, at: new Date(Math.max(Date.parse(s.started_at), Date.parse(m.start_at) - 15 * 60000)).toISOString(), title: 'Somebody joined the call' });
  if (t < end + 10 * 60000 || (came && !s.ended_at && t < end + LATE_HOURS * 36e5)) return true;
  await track(env, m, { event: 'ended', ref: `result:${m.id}`, title: resultOf(came ? s : {}, m.start_at), body: came ? `Recording: ${m.admin_url}` : '' });
  await env.DB.prepare('UPDATE meetings SET result_at = ? WHERE id = ?').bind(now(), m.id).run();
  return true;
}
