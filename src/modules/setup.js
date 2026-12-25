// MODULE setup: /admin/setup. The first five minutes, and the settings afterwards. Every step is tried for real before it is saved: the
// calendar is read, the video link's key is used, the email goes out.
import { page, top, zones } from '../lib/ui.js';
import { esc, go, isEmail, isTz, line, now } from '../lib/util.js';
import { who } from '../lib/auth.js';
import { GATEWAYS } from '../gateways/index.js';
import { save } from '../tools/settings.js';
import { sender } from '../tools/send_invite.js';
import { busyFrom } from '../lib/slots.js';
import { LENGTHS } from '../lib/knowledge.js';

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'], HM = /^([01]\d|2[0-3]):[0-5]\d$/, DATE = /^\d{4}-\d\d-\d\d$/;
const need = (ok, msg) => { if (!ok) throw Object.assign(new Error(msg), { say: true }); };
const web = v => { try { const u = new URL(String(v || '').trim().replace(/^webcals?:/i, 'https:')); return u.protocol === 'https:' ? u.href : ''; } catch { return ''; } };
const PAID = 'https://dash.cloudflare.com/?to=/:account/workers/plans';

// b[k] is a list, the way a form sends it; g gives the first one
const SAVE = {
  async you(env, b, g) {
    const o = { name: line(g('name'), 80), email: line(g('email'), 160).toLowerCase(), company: line(g('company'), 80), tz: g('tz'), headline: line(g('headline'), 120), intro: String(g('intro') || '').trim().slice(0, 600) };
    need(o.name, 'Write your name.'); need(isEmail(o.email), 'Check the email address.'); need(isTz(o.tz), 'Choose a time zone.');
    await save(env, { ...o, ...(o.email === env.S.email ? {} : { mail_ok: '' }) }); // another address has to be tried again
  },
  async calendar(env, b, g) {
    const { S } = env, urls = String(g('urls') || '').split(/\s+/).filter(Boolean).map(u => [u, web(u)]);
    need(S.steps.you, 'Fill in your name and email first.'); need(urls.length, 'Paste the address of your calendar.'); need(urls.length <= 6, 'Six calendars at most.');
    const from = Date.now(), all = [];
    for (const [given, url] of urls) {
      need(url, `This is not an address: ${given.slice(0, 60)}`);
      need(!/calendar\.google\.com\/calendar\/(embed|u\/|r\b)|[?&]cid=/.test(url), 'This is the page of your calendar, not its address for other programs. Copy the one called "Secret address in iCal format".');
      const r = await GATEWAYS.calendar.call(env, url); need(!r.error, `${new URL(url).hostname}: ${r.error}`);
      try { all.push(...busyFrom(r.text, { from, to: from + 21 * 864e5, tz: S.tz, me: S.email })); } catch (e) { need(false, `This calendar could not be read: ${e.message}`); }
    }
    const next = all.sort((x, y) => x.start - y.start)[0], at = (t, o) => new Date(t).toLocaleString('en-US', { timeZone: S.tz, ...o });
    await save(env, { calendars: urls.map(u => u[1]), calendar_note: all.length ? `It works. ${all.length} busy ${all.length > 1 ? 'times' : 'time'} in the next three weeks, the first on ${at(next.start, { weekday: 'long', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' })}.` : 'It works, and it is empty for the next three weeks. If that is not right, it is the address of another calendar.' });
  },
  async hours(env, b, g) {
    const hours = {}, on = b.on || [];
    for (let d = 0; d < 7; d++) if (on.includes(String(d))) { const f = g(`from${d}`), t = g(`to${d}`); need(HM.test(f) && HM.test(t) && f < t, `${DAYS[d]}: the end has to be after the start.`); hours[d] = [f, t]; }
    const lengths = LENGTHS.filter(n => (b.lengths || []).includes(String(n))), notice = Math.round(+g('notice')), days = Math.round(+g('days'));
    need(Object.keys(hours).length, 'Choose at least one day.'); need(lengths.length, 'Choose at least one length.'); need(notice >= 0 && notice <= 240, 'Notice: 0 to 240 hours.'); need(days >= 1 && days <= 90, 'Days ahead: 1 to 90.');
    const away = (b.away_from || []).map((a, i) => [a, b.away_to[i] || a]).filter(([a]) => a); need(away.every(([a, z]) => DATE.test(a) && DATE.test(z) && a <= z), 'Days off: the last day has to be after the first.');
    await save(env, { hours, lengths, notice, days, away, hours_ok: now() });
  },
  async video(env, b, g) {
    if (g('video') === 'meet') {
      const meet_url = web(/^https?:/.test(g('meet_url')) ? g('meet_url') : `https://${g('meet_url')}`), at = meet_url && new URL(meet_url).origin, meet_key = String(g('meet_key') || '').trim() || env.S.meet_key;
      need(at && meet_key, 'Fill in the address of your Nyyon Meet and its key.');
      const r = await GATEWAYS.meet.call({ S: { meet_url: at, meet_key } }, { op: 'check' }); need(!r.error, r.error);
      return save(env, { video: 'meet', meet_url: at, meet_key });
    }
    const link = web(g('link')); need(link, 'Paste the link people join on. It starts with https://');
    await save(env, { video: 'link', link });
  },
  async mail(env) {
    const { S } = env; need(S.steps.you, 'Fill in your name and email first.');
    const from = sender(env), r = await GATEWAYS.mailer.call(env, { from: from.from, replyTo: from.replyTo, to: { email: S.email, name: S.name }, subject: 'Your booking page can send email', heading: 'It works', paras: ['Invites and reminders to your guests go out from this address.'], button: { label: 'Back to the setup', url: `${env.BASE_URL}/admin/setup` } });
    need(!/PLAN_RESTRICTED|NOT_ALLOWED|verified/i.test(`${r.code} ${r.error}`), 'Cloudflare only lets the Workers Paid plan (5 dollars a month) email other people. Switch it on with the button above, then try again.');
    need(!/SENDER|DOMAIN/i.test(`${r.code}`), `Cloudflare is still switching on email for ${env.MAIL_DOMAIN}. It usually takes 5 to 15 minutes. Then try again.`);
    need(!r.error, `The test email did not go out: ${r.error}`);
    await save(env, { mail_ok: now() });
  },
  async hook(env, b, g) {
    const hook_url = g('hook_url') ? web(g('hook_url')) : '', hook_secret = String(g('hook_secret') || '').trim() || env.S.hook_secret;
    need(!g('hook_url') || hook_url, 'The address has to start with https://');
    if (hook_url) { const r = await GATEWAYS.hook.call({ S: { hook_url, hook_secret } }, { event: 'test', ref: 'test', at: now(), last_at: now(), count: 1, title: 'A test from your booking page', text: null, email: null, booking: null }); need(!r.error, r.error); }
    // what happened before the webhook was there stays where it is
    await env.DB.prepare('UPDATE trail SET sent_at = ? WHERE sent_at IS NULL').bind(now()).run();
    await save(env, { hook_url, hook_secret: hook_url ? hook_secret : '' });
  },
};

const step = (id, name, done, open, note, html) => `<details class="step" id="${id}"${open ? ' open' : ''}><summary><i class="tick${done ? ' yes' : ''}" role="img" aria-label="${done ? 'Done' : 'To do'}"></i><b>${name}</b><span class="t">${esc(note)}</span></summary><form class="in" data-step="${id}" novalidate>${html}<p class="err" role="alert"></p></form></details>`;
const guides = `<div class="guides"><details open><summary>Google Calendar</summary><ol><li>Open <a href="https://calendar.google.com/calendar/r/settings" target="_blank" rel="noopener">your calendar settings</a> on a computer.</li><li>On the left, under "Settings for my calendars", click your calendar.</li><li>Scroll down to "Integrate calendar" and copy the <b>Secret address in iCal format</b>.</li></ol><p class="small">No secret address there? Your Google Workspace admin has hidden it. If your calendar is shared publicly as "free/busy", its Public address in iCal format works too.</p></details>
<details><summary>Outlook or Microsoft 365</summary><ol><li>Open <a href="https://outlook.live.com/calendar/0/options/calendar/SharedCalendars" target="_blank" rel="noopener">Outlook on the web</a>, then Settings, Calendar, Shared calendars.</li><li>Under "Publish a calendar" choose your calendar and "Can view when I'm busy", and press Publish.</li><li>Copy the <b>ICS</b> link.</li></ol><p class="small">Microsoft can take a while to put a change into this address.</p></details>
<details><summary>Apple iCloud</summary><ol><li>In Calendar on a Mac or on icloud.com, open the sharing settings of your calendar.</li><li>Switch on <b>Public Calendar</b> and copy the link.</li></ol></details></div>`;

export default { slug: 'setup', async handle(req, env, ctx, url) {
  if (url.pathname !== '/admin/setup') return null;
  if (!await who(req, env)) return go('/admin');
  const { S } = env, D = S.steps;
  if (req.method === 'POST') {
    const b = await req.json().catch(() => ({})), f = Object.hasOwn(SAVE, b.step) && SAVE[b.step];
    if (!f) return Response.json({ msg: 'Unknown step.', error: 'Unknown step.' }, { status: 400 });
    try { await f(env, b, k => b[k]?.[0]); } catch (e) { if (!e.say) throw e; return Response.json({ msg: e.message, error: e.message }, { status: 400 }); }
    return Response.json({ ok: true });
  }
  const next = Object.keys(D).find(k => !D[k]), left = Object.values(D).filter(x => !x).length, is = k => k === next, from = S.email && sender(env).from.email, days = Object.keys(S.hours).map(d => DAYS[d].slice(0, 3)).join(', ');
  return page({ title: S.ready ? 'Settings' : 'Set up your booking page', cls: 'team', script: 'setup.js', data: { tz: D.you ? S.tz : null }, body: `${top(S, S.ready ? '<span class="links"><a class="quiet" href="/">Booking page</a><a class="quiet" href="/admin">Calls</a></span>' : '')}<main><h1>${S.ready ? 'Settings' : 'Set up your booking page'}</h1>
${S.ready ? `<div class="ready"><p><b>Your page is live.</b> Send people this link. Try it first: book a call with another email address of yours, see it land on your calendar, then cancel it from the invite.</p><div class="link"><input readonly value="${esc(env.BASE_URL)}" aria-label="Your booking page" onfocus="this.select()"><button type="button" class="btn ghost" data-copy="${esc(env.BASE_URL)}">Copy</button><a class="btn" href="/">Open it</a></div></div>` : `<p class="mute">${left === 5 ? 'Five steps, about five minutes. Your page goes live after the last one.' : `${left} ${left > 1 ? 'steps' : 'step'} to go. Your page goes live after the last one.`}</p>`}
<div class="steps">${step('you', 'You', D.you, is('you'), D.you ? [S.name, S.company].filter(Boolean).join(', ') : 'Who people book', `<div class="two"><label>Your name<input name="name" value="${esc(S.name)}" maxlength="80" autocomplete="name"></label><label><span>Company <span class="opt">Optional</span></span><input name="company" value="${esc(S.company)}" maxlength="80" autocomplete="organization"></label></div>
<div class="two"><label>Your email, the one your calendar belongs to<input name="email" type="email" value="${esc(S.email)}" autocomplete="email"></label><label>Your time zone<select name="tz">${zones(S.tz)}</select></label></div>
<label><span>Headline on the page <span class="opt">Optional</span></span><input name="headline" value="${esc(S.headline)}" maxlength="120" placeholder="Book a call with ${esc(S.name || 'Ann Lee')}"></label><label><span>A few words under it <span class="opt">Optional</span></span><textarea name="intro" rows="2" maxlength="600" placeholder="What the call is for, and what they get out of it.">${esc(S.intro)}</textarea></label><button class="btn">Save</button>`)}
${step('calendar', 'Your calendar', D.calendar, is('calendar'), D.calendar ? `${S.calendars.length > 1 ? `${S.calendars.length} calendars` : 'Connected'}` : 'So nobody books over something', `${D.calendar ? `<p class="good">${esc(S.calendar_note)}</p><p class="small">To change it, paste all the addresses again. The old ones are replaced.</p>` : ''}<p class="small">Your calendar has an address that other programs can read. Your page reads your busy times there. It is kept encrypted, and people only see which times are open.</p>${guides}
<label>Paste it here<textarea name="urls" rows="2" class="code" spellcheck="false" autocomplete="off" placeholder="https://calendar.google.com/calendar/ical/.../basic.ics"></textarea></label><p class="small">More than one calendar, like work and private? One address per line.</p><button class="btn">Check and save</button>`)}
${step('hours', 'Your hours', D.hours, is('hours'), D.hours ? `${days}, ${S.lengths.join(' or ')} minutes` : 'When people may book', `<div class="hours">${[1, 2, 3, 4, 5, 6, 0].map(d => `<div><label class="tickbox"><input type="checkbox" name="on" value="${d}"${S.hours[d] ? ' checked' : ''}>${DAYS[d]}</label><input type="time" name="from${d}" value="${S.hours[d]?.[0] || '09:00'}" aria-label="${DAYS[d]} from"><span>to</span><input type="time" name="to${d}" value="${S.hours[d]?.[1] || '17:00'}" aria-label="${DAYS[d]} to"></div>`).join('')}</div>
<fieldset><legend>How long is a call?</legend>${LENGTHS.map(n => `<label class="tickbox"><input type="checkbox" name="lengths" value="${n}"${S.lengths.includes(n) ? ' checked' : ''}>${n} minutes</label>`).join('')}</fieldset>
<div class="two"><label>Hours of notice you need<input name="notice" type="number" min="0" max="240" value="${S.notice}"></label><label>Days ahead people can book<input name="days" type="number" min="1" max="90" value="${S.days}"></label></div>
<fieldset class="away"><legend>Days off <span class="opt">Optional, first and last day</span></legend>${[...S.away, ['', '']].map(([a, z]) => `<div><input type="date" name="away_from" value="${esc(a)}" aria-label="First day off"><span>to</span><input type="date" name="away_to" value="${esc(z)}" aria-label="Last day off"></div>`).join('')}</fieldset><button class="btn">Save</button>`)}
${step('video', 'Your video link', D.video, is('video'), S.video === 'meet' ? `Nyyon Meet, ${new URL(S.meet_url).hostname}` : S.link || 'Where the call happens', `<label class="pick1"><input type="radio" name="video" value="link"${S.video === 'meet' ? '' : ' checked'}><span><b>A link of your own</b><span class="small">Your personal room on Google Meet, Zoom or anything else. Every call uses the same one.</span></span></label><label data-for="link">Your link<input name="link" type="url" value="${esc(S.link)}" placeholder="https://meet.google.com/abc-defg-hij"></label>
<label class="pick1"><input type="radio" name="video" value="meet"${S.video === 'meet' ? ' checked' : ''}><span><b>Nyyon Meet</b><span class="small">Our other open source tool, also on your own Cloudflare. Every call gets its own room, is recorded and transcribed, and you see who came. <a href="https://meet.nyyon.com/" target="_blank" rel="noopener">Install it</a> first.</span></span></label><div class="two" data-for="meet"><label>Its address<input name="meet_url" value="${esc(S.meet_url)}" placeholder="meet.yourcompany.com"></label><label>Its key, from the file .key<input name="meet_key" type="password" autocomplete="off" placeholder="${S.meet_key ? 'Saved. Leave empty to keep it' : ''}"></label></div><button class="btn">${D.video ? 'Save' : 'Check and save'}</button>`)}
${step('mail', 'Your emails', D.mail, is('mail'), D.mail ? `From ${from}` : 'Invites and reminders to your guests', `<p>${from ? `Your guests get their invite from <b>${esc(from)}</b>${from === S.email ? '' : ', and their answers go to your own address'}.` : 'Fill in the first step, then come back here.'}</p><p class="small">Cloudflare sends them. To email people outside your account it needs the Workers Paid plan, 5 dollars a month for the whole account.</p><a class="btn ghost" href="${PAID}" target="_blank" rel="noopener">Look at your plan</a><button class="btn">Send me a test email</button>`)}
${step('hook', 'Your other systems', !!S.hook_url, false, S.hook_url ? new URL(S.hook_url).hostname : 'Optional', `<p>A webhook hears everything that happens to a booking: booked, moved, canceled, emails sent and opened, Join clicked, who came. Your CRM, Zapier, Make or n8n can take it from there.</p><label>Webhook address<input name="hook_url" type="url" value="${esc(S.hook_url)}" placeholder="https://"></label><label><span>Secret <span class="opt">Optional, sent as a Bearer header</span></span><input name="hook_secret" type="password" autocomplete="off" placeholder="${S.hook_secret ? 'Saved. Leave empty to keep it' : ''}"></label><p class="small">Other tools can also book on your page: make them a key under <a href="/admin#tools">Tools that can book</a>.</p><button class="btn">Send a test and save</button>`)}</div></main>` });
} };
