// TOOL set_room: the video link of a booking. With Nyyon Meet every call gets its own room, and asked again for the same booking it
// keeps its link and learns the new time. Otherwise it is the host's one link (Google Meet, Zoom, any other).
import { GATEWAYS } from '../gateways/index.js';
import { log } from '../lib/util.js';
import { titleFor } from '../lib/knowledge.js';

export async function setRoom(env, m) {
  const { S } = env, page = `${env.BASE_URL}/admin?m=${m.id}#m-${m.id}`;
  const r = S.video === 'meet' ? await GATEWAYS.meet.call(env, { op: 'room', title: titleFor(S, m), start_at: m.start_at, source: 'nyyon-book', ref: m.id, email: m.email, name: m.name, company: m.company, lead_url: page }) : { url: S.link, host_url: S.link };
  if (r.error) { await log(env, 'meet.failed', m.id, { error: r.error }); return r; }
  return { m: await env.DB.prepare('UPDATE meetings SET meet_id = ?, room_url = ?, host_url = ?, admin_url = ? WHERE id = ? RETURNING *').bind(r.id || null, r.url, r.host_url, r.admin_url || null, m.id).first() };
}
