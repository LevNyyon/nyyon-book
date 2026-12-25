// The setup page: every step is one form. Saving a step comes back with the next one open.
const tz = document.querySelector('[data-step=you] [name=tz]'), here = Intl.DateTimeFormat().resolvedOptions().timeZone;
if (!window.DATA.tz && [...tz.options].some(o => o.value === here)) tz.value = here;
const video = document.querySelector('[data-step=video]'), pick = () => { const v = new FormData(video).get('video'); for (const e of video.querySelectorAll('[data-for]')) e.hidden = e.dataset.for !== v; };
video.addEventListener('change', pick); pick();
const BUSY = { calendar: 'Reading your calendar...', mail: 'Sending...', video: 'Checking...', hook: 'Sending a test...' };
for (const f of document.querySelectorAll('[data-step]')) f.addEventListener('submit', async e => {
  e.preventDefault();
  const err = f.querySelector('.err'), btn = f.querySelector('button.btn'), was = btn.textContent, body = { step: f.dataset.step };
  for (const [k, v] of new FormData(f)) (body[k] ||= []).push(v);
  err.textContent = ''; btn.disabled = true; btn.textContent = BUSY[f.dataset.step] || 'Saving...';
  const r = await fetch('/admin/setup', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).catch(() => null), j = await r?.json().catch(() => null);
  if (r?.ok) { history.replaceState(null, '', '/admin/setup'); return location.reload(); }
  err.textContent = j?.msg || 'That did not work. Try again.'; btn.disabled = false; btn.textContent = was;
});
for (const b of document.querySelectorAll('[data-copy]')) b.onclick = async () => { await navigator.clipboard.writeText(b.dataset.copy); b.textContent = 'Copied'; };
if (location.hash) { const s = document.getElementById(location.hash.slice(1)); if (s?.matches('.step')) s.open = true; }
