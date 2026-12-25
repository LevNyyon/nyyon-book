// The booking page: pick a time, say who you are, done. The same picker moves a call that is already booked (DATA.mode 'move').
const D = window.DATA, $ = id => document.getElementById(id), moving = D.mode === 'move';
const mine = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
let tz = mine, slots = [], day = null, chosen = null, month = null, first = true;

const fmt = (t, o) => new Date(t).toLocaleString([], { timeZone: tz, ...o });
const dayOf = t => new Date(t).toLocaleDateString('en-CA', { timeZone: tz }); // 2026-12-22
const time = t => fmt(t, { hour: 'numeric', minute: '2-digit' });
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const minutes = () => moving ? D.minutes : +(document.querySelector('[name=len]:checked') || document.querySelector('[name=len]')).value;
const post = async (url, body) => { let r, out = {}; try { r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }); out = await r.json(); } catch { out.msg = 'No answer. Check your connection and try again.'; } return { ok: !!r?.ok, status: r?.status, ...out }; };

async function load() {
  $('times').replaceChildren(el('p', { className: 'mute', textContent: 'Loading' }));
  let r; try { r = await (await fetch(`/api/slots?minutes=${minutes()}${moving ? `&id=${D.id}` : ''}`)).json(); } catch { r = { msg: 'No answer. Check your connection and reload.' }; }
  slots = r.slots || [];
  if (!slots.some(t => dayOf(t) === day)) day = slots.length ? dayOf(slots[0]) : null;
  if (first || !month) month = (day || dayOf(Date.now())).slice(0, 7);
  first = false;
  draw(r.msg || (slots.length ? '' : `No open times in the next ${D.days} days.`));
}

function draw(msg) {
  const [y, m] = month.split('-').map(Number), lead = new Date(Date.UTC(y, m - 1, 1)).getUTCDay(), days = new Date(Date.UTC(y, m, 0)).getUTCDate(), open = new Set(slots.map(dayOf)), today = dayOf(Date.now());
  $('month').textContent = new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString([], { month: 'long', year: 'numeric', timeZone: 'UTC' });
  $('prev').disabled = month <= today.slice(0, 7);
  $('next').disabled = !slots.length || month >= dayOf(slots.at(-1)).slice(0, 7);
  $('grid').replaceChildren(...[...Array(7)].map((_, i) => el('span', { className: 'dow', textContent: new Date(Date.UTC(2023, 0, 1 + i)).toLocaleDateString([], { weekday: 'short', timeZone: 'UTC' }) })),
    ...[...Array(lead)].map(() => el('span')), ...[...Array(days)].map((_, i) => {
      const id = `${month}-${String(i + 1).padStart(2, '0')}`, on = open.has(id), b = el('button', { type: 'button', textContent: i + 1, disabled: !on, className: `day${id === today ? ' today' : ''}`, onclick: () => { day = id; draw(); } });
      b.setAttribute('aria-pressed', id === day); b.setAttribute('aria-label', new Date(`${id}T12:00Z`).toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC' }) + (on ? '' : ', no open times'));
      return b; }));
  $('times').replaceChildren(...(msg ? [el('p', { className: 'mute', textContent: msg })] : [el('h3', { textContent: fmt(slots.find(t => dayOf(t) === day), { weekday: 'short', month: 'short', day: 'numeric' }) }), ...slots.filter(t => dayOf(t) === day).map(t => el('button', { type: 'button', className: 'time', textContent: time(t), onclick: () => choose(t) }))]));
  // one click for somebody in a hurry: the first open time of each of the next three open days
  const soon = [...new Map(slots.map(t => [dayOf(t), t]).reverse()).values()].reverse().slice(0, 3), in24 = dayOf(Date.now() + 864e5);
  $('soon').hidden = !soon.length;
  $('soon').replaceChildren($('soon').firstElementChild, ...soon.map(t => el('button', { type: 'button', textContent: `${dayOf(t) === today ? 'Today' : dayOf(t) === in24 ? 'Tomorrow' : fmt(t, { weekday: 'long' })} ${time(t)}`, onclick: () => choose(t) })));
}

const long = t => fmt(t, { weekday: 'long', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' });
async function choose(t) {
  chosen = t;
  if (moving) {
    const b = el('button', { type: 'button', className: 'btn', textContent: `Move to ${long(t)}` });
    b.onclick = async () => { b.disabled = true; b.textContent = 'Moving'; const r = await post(`/m/${D.id}/move?k=${D.key}`, { start: t, tz }); if (r.ok) return done(r); $('err').textContent = r.msg; if (r.status === 409) load(); else { b.disabled = false; b.textContent = `Move to ${long(t)}`; } };
    $('times').replaceChildren(el('h3', { textContent: 'New time' }), b, el('button', { type: 'button', className: 'back', textContent: 'Not this one', onclick: () => draw() }));
    return b.focus();
  }
  $('chosen').textContent = `${long(t)}, ${minutes()} minutes`;
  document.querySelector('.pick').hidden = true; $('details').hidden = false; $('err').textContent = '';
  ($('details').elements.name.value ? $('details').elements.about : $('details').elements.name).focus();
}
function done(r) {
  document.querySelector('.pick').hidden = true; if ($('details')) $('details').hidden = true; document.querySelector('.hint')?.remove();
  $('done').replaceChildren(el('h2', { textContent: moving ? 'Your call has moved' : 'You are booked' }), el('p', { className: 'lead', textContent: r.when }), el('p', { textContent: r.msg || `The invite is on its way to ${r.email}, with the video link in it.` }),
    el('a', { className: 'btn', href: r.room, textContent: 'Open the video link' }), el('a', { className: 'quiet', href: r.manage, textContent: 'Move or cancel' }));
  $('done').hidden = false; $('done').focus();
  if (matchMedia('(max-width:900px)').matches) $('done').scrollIntoView({ block: 'center' });
}

if ($('grid')) {
  const zones = Intl.supportedValuesOf?.('timeZone') || [];
  $('tz').append(...[...new Set([mine, ...zones])].map(z => el('option', { value: z, textContent: z.replace(/_/g, ' ') })));
  $('tz').onchange = e => { tz = e.target.value; const t = slots.find(x => dayOf(x) >= day) ?? slots[0]; if (t) { day = dayOf(t); month = day.slice(0, 7); } draw(slots.length ? '' : 'No open times.'); };
  const step = n => { const [y, m] = month.split('-').map(Number); month = new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7); const t = slots.find(x => dayOf(x).startsWith(month)); if (t) day = dayOf(t); draw(); };
  $('prev').onclick = () => step(-1); $('next').onclick = () => step(1);
  document.querySelectorAll('[name=len]').forEach(i => i.onchange = load);
  load();
}
if ($('details')) {
  $('back').onclick = () => { $('details').hidden = true; document.querySelector('.pick').hidden = false; };
  $('details').onsubmit = async e => {
    e.preventDefault();
    const f = e.target, b = $('go'); $('err').textContent = '';
    if (!f.elements.name.value.trim()) { $('err').textContent = 'Add your name.'; return f.elements.name.focus(); }
    if (!f.elements.email.value.trim() || !f.elements.email.checkValidity()) { $('err').textContent = 'Check the email address.'; return f.elements.email.focus(); }
    b.disabled = true; b.textContent = 'Booking';
    const r = await post('/api/book', { ...Object.fromEntries(new FormData(f)), start: chosen, minutes: minutes(), tz, via: new URLSearchParams(location.search).get('via') || '' });
    b.disabled = false; b.textContent = 'Book the call';
    if (r.ok) return done(r);
    $('err').textContent = r.msg;
    if (r.status === 409) { $('back').click(); await load(); $('times').prepend(el('p', { className: 'err', textContent: r.msg })); }
  };
}
if ($('cancel')) $('cancel').onclick = async e => { e.target.disabled = true; const r = await post(`/m/${D.id}/cancel?k=${D.key}`, { note: $('note').value }); if (r.ok) return location.reload(); $('err').textContent = r.msg; e.target.disabled = false; };
// a link made for somebody (?email=) says they looked
const Q = new URLSearchParams(location.search); if (!moving && Q.get('email')) post('/api/seen', { email: Q.get('email'), via: Q.get('via') || '' });
