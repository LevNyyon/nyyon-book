// TOOL tell: takes what track.js wrote down to your own system (a CRM, a chat channel, a spreadsheet) through the webhook, oldest
// first, one POST per event. The same `ref` comes again when something counts up, so store by ref. No webhook = nothing to tell.
import { GATEWAYS } from '../gateways/index.js';
import { now, log } from '../lib/util.js';

export async function tell(env, id, ref) {
  const { results: rows } = await env.DB.prepare(`SELECT * FROM trail WHERE sent_at IS NULL AND ${id ? 'meeting_id' : 'ref'} = ? ORDER BY at, rowid LIMIT 100`).bind(id || ref).all();
  if (!rows.length) return true;
  const m = id && await env.DB.prepare('SELECT * FROM meetings WHERE id = ?').bind(id).first();
  const booking = m ? { id: m.id, status: m.status, start: m.start_at, end: m.end_at, tz: m.tz, name: m.name, email: m.email, company: m.company, about: m.about, via: m.via, ref: m.ref, meeting_url: m.room_url, page: `${env.BASE_URL}/admin?m=${m.id}#m-${m.id}` } : null;
  for (const r of rows) {
    const out = env.S.hook_url ? await GATEWAYS.hook.call(env, { event: r.event, ref: r.ref, at: r.at, last_at: r.last_at, count: r.n, title: r.title, text: r.body, email: r.email, booking }) : {};
    if (out.error) { await log(env, 'hook.failed', id, { ref: r.ref, error: out.error }); await env.DB.prepare('UPDATE trail SET tries = tries + 1 WHERE ref = ?').bind(r.ref).run(); return false; }
    // only what did not count up while it was on its way
    await env.DB.prepare('UPDATE trail SET sent_at = ? WHERE ref = ? AND n = ?').bind(now(), r.ref, r.n).run();
  }
  return true;
}
