// TOOL send_invite: the emails about a meeting. kind: booked | moved | canceled | reminder. The guest's comes from the host, with a
// calendar invite; the host's own copy comes from another address (Google keeps an invite you sent yourself out of your calendar). A failed host copy is logged, a failed
// guest email is returned: a booking nobody was told about must not stand. The guest's email says when it is opened.
import { GATEWAYS } from '../gateways/index.js';
import { track } from './track.js';
import { ics } from '../lib/ics.js';
import { whenOf, log, now } from '../lib/util.js';
import { titleFor } from '../lib/knowledge.js';

// who the emails come from: the host's own address when the install may send for it, else booking@ with the answers going to the host
export const sender = ({ S, MAIL_DOMAIN: d }) => S.email.endsWith(`@${d}`) ? { from: { email: S.email, name: S.name } } : { from: { email: `booking@${d}`, name: S.name }, replyTo: S.email };
export const system = ({ S, MAIL_DOMAIN: d }) => ({ email: S.email === `calendar@${d}` ? `booking@${d}` : `calendar@${d}`, name: `${S.company || S.name} bookings` });
export const MAILS = { booked: 'invite', moved: 'new time', canceled: 'cancellation', reminder: 'reminder' };
export async function sendInvite(env, m, kind, { note, was } = {}) {
  const { S } = env, HOST = { email: S.email, name: S.name, tz: S.tz }, SYSTEM = system(env);
  const how = S.video === 'meet' ? 'It is a video call in your browser, nothing to install. The call is recorded and transcribed.' : 'It is a video call. The link is in this email and in the calendar invite.';
  const change = `${env.BASE_URL}/m/${m.id}?k=${m.manage_key}`;
  const first = m.name.trim().split(/\s+/)[0], theirs = whenOf(m.start_at, m.tz), his = whenOf(m.start_at, HOST.tz), title = titleFor(S, m), off = kind === 'canceled', method = off ? 'CANCEL' : 'REQUEST';
  const file = (organizer, people, place, about) => ({ method, text: ics({ method, uid: m.uid, seq: m.seq, start: m.start_at, end: m.end_at, title, about, place, organizer, people }) });
  const G = {
    booked: { subject: `Confirmed: ${title}, ${theirs}`, heading: `${first}, we're on`, paras: [theirs, how] },
    moved: { subject: `New time: ${title}, ${theirs}`, heading: 'New time for our call', paras: [`${theirs}${was ? `\nIt replaces ${whenOf(was, m.tz)}.` : ''}`, how] },
    canceled: { subject: `Canceled: ${title}, ${theirs}`, heading: 'Our call is canceled', paras: [`It was set for ${theirs}.`, ...(note ? [note] : [])] },
    reminder: { subject: `Our call is in about an hour: ${title}`, heading: 'Talk soon', paras: [theirs, how] },
  }[kind];
  const guest = await GATEWAYS.mailer.call(env, { ...sender(env), to: { email: m.email, name: m.name }, ...G,
    button: off ? { label: 'Pick another time', url: env.BASE_URL } : { label: 'Join the call', url: `${env.BASE_URL}/j/${m.id}` },
    links: off ? [] : [{ label: 'Move or cancel', url: change }], pixel: `${env.BASE_URL}/o/${m.id}/${kind}-${m.seq}.gif`,
    calendar: kind === 'reminder' ? null : file(HOST, [{ email: m.email, name: m.name, ask: true }], m.room_url, `Join: ${m.room_url}\n\n${how}\n\nMove or cancel: ${change}`) });
  await track(env, m, { event: guest.error ? 'email_failed' : 'email_sent', ref: `mail:${m.id}:${kind}-${m.seq}`, title: guest.error ? `The ${MAILS[kind]} email did not go out` : `Emailed the ${MAILS[kind]} to ${m.email}`, body: guest.error });
  if (guest.error) { await log(env, 'mail.failed', m.id, { kind, to: 'guest', error: guest.error }); return guest; }
  await env.DB.prepare('UPDATE meetings SET mailed_at = ? WHERE id = ?').bind(now(), m.id).run();
  if (kind === 'reminder') return guest;
  const facts = [m.name, m.company, m.email].filter(Boolean).join('\n');
  const own = await GATEWAYS.mailer.call(env, { from: SYSTEM, to: HOST, subject: `${{ booked: 'Booked', moved: 'Moved', canceled: 'Canceled' }[kind]}: ${title}, ${his}`,
    heading: `${{ booked: 'New call', moved: 'Moved call', canceled: 'Canceled call' }[kind]}: ${m.company || m.name}`, paras: [his, facts, ...(m.about ? [m.about] : []), ...(m.via ? [`Came through: ${m.via}`] : []), ...(note ? [`Note: ${note}`] : [])],
    button: off ? null : { label: S.video === 'meet' ? 'Open the room as host' : 'Join the call', url: m.host_url }, links: [{ label: 'All calls', url: `${env.BASE_URL}/admin` }],
    calendar: file(SYSTEM, [{ email: HOST.email, name: HOST.name }, { email: m.email, name: m.name }], off ? m.room_url : m.host_url, `${facts}\n\n${m.about || ''}\n\nJoin: ${m.host_url}`) });
  if (own.error) await log(env, 'mail.failed', m.id, { kind, to: 'host', error: own.error });
  return guest;
}
