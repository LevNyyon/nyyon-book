// MODULE admin: /admin, for the owner (login with the install key, see lib/auth.js). Every call, opened in place: the link, cancel,
// everything that happened to it; and the keys of the tools that may book.
import { page, top } from '../lib/ui.js';
import { esc, go, now, rand, sha, whenOf } from '../lib/util.js';
import { COOKIE, who, keep, same } from '../lib/auth.js';
import { cancelBooking } from '../workflows/booking.js';

// the key comes in the address after the # (npm run setup -- --login opens it), so it never reaches a server log; or it is pasted
const login = (S, wrong) => page({ title: 'Log in', cls: 'solo', body: `${top(S)}<main class="center"><h1>Owner login</h1><p>${wrong ? 'That key is not right.' : 'Paste your install key. On the computer it was installed from: npm run setup -- --login'}</p>
<form method="post" action="/admin/in"><label>Key<input type="password" name="key" required autocomplete="current-password"></label><button class="btn wide">Log in</button></form></main>
<script>const k = new URLSearchParams(location.hash.slice(1)).get('key'); if (k) { history.replaceState(null, '', location.pathname); document.querySelector('[name=key]').value = k; document.forms[0].submit(); }</script>` });

const row = (env, m, trail) => { const HOST = env.S;
  const over = Date.parse(m.end_at) < Date.now(), off = m.status !== 'booked', how = trail.find(t => t.ref.startsWith('result:'))?.title;
  return `<details class="call${off ? ' off' : ''}" id="m-${m.id}"><summary><span class="w">${esc(whenOf(m.start_at, HOST.tz))}</span><span class="n">${esc(m.company || m.name)}</span><span class="micro">${off ? 'Canceled' : !over ? 'Ahead' : !how ? 'Over' : how.startsWith('The call') ? 'Took place' : 'No show'}</span></summary>
<div class="in"><p>${[m.name, m.company, m.email].filter(Boolean).map(esc).join(' · ')}<br><span class="mute">${esc(whenOf(m.start_at, m.tz))} for them${m.via ? `, came through ${esc(m.via)}` : ''}</span></p>${m.about ? `<p>${esc(m.about)}</p>` : ''}
<div class="acts">${!off && !over ? `<a class="btn" href="${esc(m.host_url)}">${env.S.video === 'meet' ? 'Open the room as host' : 'Join the call'}</a><details class="cancel"><summary>Cancel the call</summary><form method="post" action="/admin/cancel"><input type="hidden" name="id" value="${m.id}"><label><span>A line for them <span class="opt">Optional</span></span><input name="note" maxlength="400"></label><button class="btn ghost">Cancel and email them</button></form></details>` : how?.startsWith('The call') ? `<a class="btn" href="${esc(m.admin_url)}">Recording and transcript</a>` : ''}</div>
<ol class="trail">${trail.map(t => `<li><span class="micro">${esc(new Date(t.at).toLocaleString('en-US', { timeZone: HOST.tz, month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }))}</span><span>${esc(t.title)}${t.n > 1 ? ` <b>${t.n} times</b>` : ''}${!env.S.hook_url || t.sent_at ? '' : ' <span class="mute">not at your webhook yet</span>'}</span></li>`).join('')}</ol></div></details>`;
};
const tools = (HOST, keys, made) => `<h2>Tools that can book</h2>${made ? `<div class="made"><p><b>The key for ${esc(made.name)}.</b> Copy it now, it is shown only once.</p><input readonly value="${esc(made.key)}" aria-label="The new key" onfocus="this.select()"></div>` : ''}
${keys.map(k => `<form method="post" action="/admin/keys/off" class="key"><input type="hidden" name="id" value="${esc(k.id)}"><span>${esc(k.name)}</span><span class="mute">${k.used_at ? `Last used ${esc(whenOf(k.used_at, HOST.tz))}` : 'Not used yet'}</span><button class="btn ghost">Turn off</button></form>`).join('')}
<form method="post" action="/admin/keys" class="key new"><input name="name" required maxlength="60" placeholder="Name of the tool" aria-label="Name of the tool"><button class="btn">Make a key</button></form><p class="mute">Each tool gets its own key. <a href="/api">How a tool books</a></p>`;

export default { slug: 'admin', async handle(req, env, ctx, url) {
  const p = url.pathname, { S } = env;
  if (p === '/start') return login(S);
  if (p !== '/admin' && !p.startsWith('/admin/')) return null;
  if (p === '/admin/in' && req.method === 'POST') {
    if (!await same(env.KEY, String((await req.formData()).get('key') || '').trim())) return login(S, true);
    return go(S.ready ? '/admin' : '/admin/setup', { 'set-cookie': `${COOKIE}=${await keep(env, 60 * 864e5)}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${60 * 86400}` });
  }
  if (!await who(req, env)) return login(S);
  if (!S.ready) return go('/admin/setup');
  if (p === '/admin/cancel' && req.method === 'POST') {
    const f = await req.formData(), m = await env.DB.prepare('SELECT * FROM meetings WHERE id = ?').bind(String(f.get('id'))).first();
    if (m) await cancelBooking(env, ctx, m, { note: f.get('note'), by: S.name });
    return go(`/admin#m-${m?.id || ''}`);
  }
  if (p === '/admin/keys/off' && req.method === 'POST') {
    await env.DB.prepare('UPDATE api_keys SET off_at = ? WHERE id = ? AND off_at IS NULL').bind(now(), String((await req.formData()).get('id'))).run();
    return go('/admin#tools');
  }
  let made;
  if (p === '/admin/keys' && req.method === 'POST') {
    const name = String((await req.formData()).get('name') || '').replace(/\s+/g, ' ').trim().slice(0, 60);
    if (!name) return go('/admin#tools');
    made = { name, key: `nb_${rand(30)}` };
    await env.DB.prepare('INSERT INTO api_keys (id, name, hash, created_at) VALUES (?, ?, ?, ?)').bind(rand(9), name, await sha(made.key), now()).run();
  } else if (p !== '/admin') return null;
  // ponytail: the newest 60 calls and one more by link; add paging when there are more
  const one = url.searchParams.get('m') || '';
  const { results: list } = await env.DB.prepare('SELECT * FROM meetings ORDER BY (id = ?) DESC, start_at DESC LIMIT 60').bind(one).all();
  const { results: trail } = await env.DB.prepare('SELECT * FROM trail WHERE meeting_id IN (SELECT value FROM json_each(?)) ORDER BY at, rowid').bind(JSON.stringify(list.map(m => m.id))).all();
  const { results: keys } = await env.DB.prepare('SELECT * FROM api_keys WHERE off_at IS NULL ORDER BY created_at').all();
  const bad = await env.DB.prepare("SELECT at, payload FROM activity WHERE kind IN ('mail.failed', 'hook.failed', 'meet.failed') AND at > ? ORDER BY id DESC LIMIT 1").bind(new Date(Date.now() - 2 * 864e5).toISOString()).first();
  const show = l => l.map(m => row(env, m, trail.filter(t => t.meeting_id === m.id))).join(''), ahead = list.filter(m => m.status === 'booked' && Date.parse(m.end_at) > Date.now()).sort((a, b) => a.start_at < b.start_at ? -1 : 1), rest = list.filter(m => !ahead.includes(m)).sort((a, b) => a.start_at < b.start_at ? 1 : -1);
  return page({ title: 'Your calls', cls: 'team', script: 'admin.js', body: `${top(S, '<span class="links"><a class="quiet" href="/">Booking page</a><a class="quiet" href="/admin/setup">Settings</a></span>')}<main><h1>Calls</h1><div class="link"><input readonly value="${esc(env.BASE_URL)}" aria-label="Your booking page" onfocus="this.select()"><button type="button" class="btn" data-copy="${esc(env.BASE_URL)}">Copy your link</button></div>${bad ? `<p class="err">Something did not go out on ${esc(whenOf(bad.at, S.tz))}: ${esc(JSON.parse(bad.payload).error)}</p>` : ''}${made ? tools(S, keys, made) : ''}<h2>Ahead</h2>${show(ahead) || '<p class="mute">Nothing booked yet. Send somebody your link.</p>'}<h2>Before</h2>${show(rest) || '<p class="mute">Calls that are over show up here.</p>'}${made ? '' : `<div id="tools">${tools(S, keys)}</div>`}</main>` });
} };
