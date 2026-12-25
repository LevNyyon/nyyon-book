// The host. It reads the settings, hands a request to the modules in order and runs the chores. No product logic here.
import api from './modules/api.js';
import book from './modules/book.js';
import admin from './modules/admin.js';
import setup from './modules/setup.js';
import { settings } from './tools/settings.js';
import { chores } from './workflows/chores.js';
import { plain } from './lib/ui.js';

const MODULES = [api, book, setup, admin];
export default {
  async fetch(req, env0, ctx) {
    const url = new URL(req.url), from = req.headers.get('origin'), machine = url.pathname.startsWith('/api/v1/');
    if (url.pathname === '/health') return Response.json({ ok: true });
    // another site may not post here in a visitor's name (tools come with a key and no cookies)
    if (!machine && req.method !== 'GET' && from && from !== url.origin) return Response.json({ msg: 'Wrong origin.', error: 'Wrong origin.' }, { status: 403 });
    const env = { ...env0, S: await settings(env0) };
    try { for (const m of MODULES) { const r = await m.handle(req, env, ctx, url); if (r) return r; } }
    catch (e) { console.log('request failed', url.pathname, e.stack || e.message); return url.pathname.startsWith('/api') || req.method !== 'GET' ? Response.json({ msg: 'Something went wrong. Try again.', error: 'Something went wrong. Try again.' }, { status: 500 }) : plain(env.S, { title: 'Something went wrong', text: 'Try again in a minute.', status: 500 }); }
    return plain(env.S, { title: 'Nothing here', text: 'The page you asked for does not exist.', link: { url: '/', label: 'Book a call' }, status: 404 });
  },
  async scheduled(_, env) { const S = await settings(env); if (S.ready) await chores({ ...env, S }); },
};
