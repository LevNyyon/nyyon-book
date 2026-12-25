// TOOL save_meeting: the only writes that make, move or cancel a meeting. One statement each that refuses an overlap, so two
// people clicking the same time at once can never both get it. Every one returns the row as it is now, or null.
import { rand, now, log } from '../lib/util.js';

const FREE = "NOT EXISTS (SELECT 1 FROM meetings x WHERE x.status = 'booked' AND x.id <> ?1 AND x.start_at < ?3 AND x.end_at > ?2)";
const end = (start, minutes) => new Date(Date.parse(start) + minutes * 60000).toISOString();

export async function book(env, { start, minutes, tz, name, email, company, about, ip, via, key_id, ref, at }) {
  const id = rand(12), t = now();
  const m = await env.DB.prepare(`INSERT OR IGNORE INTO meetings (id, start_at, end_at, manage_key, uid, tz, name, email, company, about, ip, created_at, changed_at, via, key_id, ref)
    SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?12, ?13, ?14, ?15 WHERE ${FREE} RETURNING *`)
    .bind(id, start, end(start, minutes), rand(), `${crypto.randomUUID()}@${at}`, tz, name, email, company || null, about || null, ip || null, t, via || null, key_id || null, ref || null).first();
  if (m) await log(env, 'booked', id, { start });
  return m;
}
export async function move(env, m, { start, tz }) {
  const minutes = (Date.parse(m.end_at) - Date.parse(m.start_at)) / 60000;
  const r = await env.DB.prepare(`UPDATE meetings SET start_at = ?2, end_at = ?3, tz = ?4, seq = seq + 1, changed_at = ?5, reminded_at = NULL, result_at = NULL WHERE id = ?1 AND status = 'booked' AND seq = ?6 AND ${FREE} RETURNING *`)
    .bind(m.id, start, end(start, minutes), tz, now(), m.seq).first();
  if (r) await log(env, 'moved', m.id, { from: m.start_at, to: start });
  return r;
}
export async function cancel(env, m, by) {
  const r = await env.DB.prepare("UPDATE meetings SET status = 'canceled', seq = seq + 1, changed_at = ?2 WHERE id = ?1 AND status = 'booked' RETURNING *").bind(m.id, now()).first();
  if (r) await log(env, 'canceled', m.id, { by });
  return r;
}
