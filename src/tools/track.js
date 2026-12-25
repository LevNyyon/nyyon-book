// TOOL track: writes down one thing that happened (booked, email sent, opened, clicked, came to the call). The same ref again counts
// up instead of adding a line. tools/tell.js takes it to your webhook.
import { now } from '../lib/util.js';
import { TRACK } from '../lib/knowledge.js';

// e: { event (its name for your webhook), ref, title, body, actor, at, email }. m is null for somebody who has not booked
export async function track(env, m, e) {
  const at = e.at || now();
  await env.DB.prepare(`INSERT INTO trail (ref, meeting_id, email, at, last_at, event, title, body, actor) VALUES (?1, ?2, ?3, ?4, ?4, ?5, ?6, ?7, ?8)
    ON CONFLICT(ref) DO UPDATE SET n = n + 1, last_at = ?4, sent_at = NULL, tries = 0 WHERE n < ?9 AND julianday(?4) - julianday(last_at) > ?10 / 86400.0`)
    .bind(e.ref, m?.id || null, m?.email || e.email || null, at, e.event, e.title, e.body || null, e.actor || null, TRACK.most, TRACK.again).run();
}
// a mail scanner loads pictures and follows links the moment an email lands; that is nobody opening it
export const human = (req, m) => req.method === 'GET' && !/bot|crawl|spider|scan|preview|curl|wget|python/i.test(req.headers.get('user-agent') || 'bot') && !(m.mailed_at && Date.now() - Date.parse(m.mailed_at) < TRACK.scanner * 1000);
