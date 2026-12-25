export const now = () => new Date().toISOString();
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const js = v => JSON.stringify(v).replace(/</g, '\\u003c');
const b64 = u8 => btoa(String.fromCharCode(...u8)), un64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
export const rand = (n = 18) => b64(crypto.getRandomValues(new Uint8Array(n))).replace(/[+/=]/g, c => ({ '+': '-', '/': '_', '=': '' })[c]);
const digest = s => crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
export const sha = async s => [...new Uint8Array(await digest(s))].map(b => b.toString(16).padStart(2, '0')).join('');
// settings that open something else (the calendar's secret address, keys) are kept encrypted with the install key
const aes = async key => crypto.subtle.importKey('raw', await digest(`settings:${key}`), 'AES-GCM', false, ['encrypt', 'decrypt']);
export async function lock(key, text) { const iv = crypto.getRandomValues(new Uint8Array(12)), out = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await aes(key), new TextEncoder().encode(text))); let s = ''; for (const b of out) s += String.fromCharCode(b); return `${b64(iv)}.${btoa(s)}`; }
export async function unlock(key, box) { const [iv, data] = box.split('.').map(un64); return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, await aes(key), data)); }
export const go = (to, headers = {}) => new Response(null, { status: 303, headers: { location: to, ...headers } });
export const isTz = tz => { try { new Intl.DateTimeFormat('en', { timeZone: tz }); return !!tz; } catch { return false; } };
export const isEmail = s => /^[^@\s,;<>"]+@[^@\s,;<>"]+\.[a-z]{2,}$/i.test(s);
export const line = (v, n) => String(v ?? '').replace(/[\r\n\t]+/g, ' ').trim().slice(0, n);
export const whenOf = (at, tz) => new Date(at).toLocaleString('en-US', { timeZone: tz, weekday: 'long', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short' });
export const log = (env, kind, meeting, payload = {}) => env.DB.prepare('INSERT INTO activity (at, kind, meeting_id, payload) VALUES (?, ?, ?, ?)').bind(now(), kind, meeting || null, JSON.stringify(payload).slice(0, 2000)).run().catch(e => console.log('activity failed', kind, e.message));
