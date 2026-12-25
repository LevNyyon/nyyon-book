// WORKFLOW chores, every 5 minutes: reminders, how the calls went, and whatever your webhook did not get yet. Ordered tools; each step
// stands on its own, one failing leaves the others running.
import { sendInvite } from '../tools/send_invite.js';
import { checkCall } from '../tools/check_call.js';
import { tell } from '../tools/tell.js';
import { REMIND_MINUTES } from '../lib/knowledge.js';
import { now } from '../lib/util.js';

const iso = t => new Date(t).toISOString();
export async function chores(env, t = Date.now()) {
  const all = async (sql, ...a) => (await env.DB.prepare(sql).bind(...a).all()).results;
  const step = async (name, f) => { try { await f(); } catch (e) { console.log('chore failed', name, e.stack || e.message); } };
  await step('remind', async () => {
    // booked less than two hours ahead: the confirmation is reminder enough
    for (const m of await all("SELECT * FROM meetings WHERE status = 'booked' AND reminded_at IS NULL AND start_at > ? AND start_at <= ? AND julianday(start_at) - julianday(changed_at) > 2.0 / 24", iso(t), iso(t + REMIND_MINUTES * 60000)))
      // claimed before sending, so two runs never send it twice
      if ((await env.DB.prepare('UPDATE meetings SET reminded_at = ? WHERE id = ? AND reminded_at IS NULL').bind(now(), m.id).run()).meta.changes) await sendInvite(env, m, 'reminder');
  });
  await step('calls', async () => { for (const m of await all("SELECT * FROM meetings WHERE status = 'booked' AND result_at IS NULL AND meet_id IS NOT NULL AND start_at < ? AND end_at > ? LIMIT 20", iso(t + 10 * 60000), iso(t - 2 * 864e5))) await checkCall(env, m, t); });
  await step('tell', async () => {
    // a minute old, so it does not run into the request that is filing the same thing right now
    for (const x of await all('SELECT meeting_id, min(ref) ref FROM trail WHERE sent_at IS NULL AND tries < 300 AND last_at < ? GROUP BY coalesce(meeting_id, ref) LIMIT 40', iso(t - 60000))) await tell(env, x.meeting_id, x.ref);
  });
}
