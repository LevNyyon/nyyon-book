// TOOL settings: what the setup page saves, read once per request into env.S. One host per install.
import { DEFAULTS, SECRET } from '../lib/knowledge.js';
import { lock, unlock } from '../lib/util.js';

export async function settings(env) {
  const S = { ...DEFAULTS };
  for (const { k, v } of (await env.DB.prepare('SELECT k, v FROM settings').all()).results) {
    // a new install key can not read what the old one locked: that setting is empty again and the setup page asks for it
    try { S[k] = JSON.parse(SECRET.includes(k) ? await unlock(env.KEY, v) : v); } catch (e) { console.log('setting not read', k, e.message); }
  }
  S.tz ||= 'UTC'; S.first = S.name.split(/\s+/)[0];
  S.steps = { you: !!(S.name && S.email), calendar: S.calendars.length > 0, hours: !!S.hours_ok, video: !!S.video, mail: !!S.mail_ok };
  S.ready = Object.values(S.steps).every(Boolean);
  return S;
}
export const save = async (env, o) => env.DB.batch(await Promise.all(Object.entries(o).map(async ([k, v]) => env.DB.prepare('INSERT OR REPLACE INTO settings (k, v) VALUES (?, ?)').bind(k, SECRET.includes(k) ? await lock(env.KEY, JSON.stringify(v)) : JSON.stringify(v)))));
