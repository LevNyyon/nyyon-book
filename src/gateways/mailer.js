// GATEWAY mailer: Cloudflare Email Sending. One plain card in the company's name, with a calendar file when there is one.
import { esc } from '../lib/util.js';
const FONT = "Inter,-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif";
const enc = new TextEncoder();

export default {
  slug: 'mailer', service: 'Cloudflare Email Sending',
  // from, to: { email, name }; paras: text; button, links: { label, url }; calendar: { method, text }; pixel: tells us it was opened
  async call(env, { from, to, replyTo, subject, heading, paras = [], button, links = [], calendar, pixel }) {
    const html = `<div style="background:#FAFAF9;padding:32px 16px"><div style="max-width:520px;margin:0 auto">
<div style="font:600 14px/1.1 ${FONT};color:#0A0A0A;margin:0 4px 16px">${esc(env.S.company || env.S.name)}</div>
<div style="background:#FFFFFF;border:1px solid #E7E5E4;border-radius:12px;padding:32px 28px">
<h1 style="margin:0 0 16px;font:600 22px/1.3 ${FONT};color:#0A0A0A">${esc(heading)}</h1>
${paras.map(t => `<p style="margin:0 0 16px;font:15px/1.6 ${FONT};color:#3F3F46">${esc(t).replace(/\n/g, '<br>')}</p>`).join('')}
${button ? `<a href="${esc(button.url)}" style="display:inline-block;background:#0A0A0A;border-radius:8px;padding:13px 24px;font:600 14px/1 ${FONT};color:#FFFFFF;text-decoration:none">${esc(button.label)}</a>` : ''}
</div>${links.length ? `<div style="padding:18px 4px 0;font:13px/1.7 ${FONT};color:#78716C">${links.map(l => `<a href="${esc(l.url)}" style="color:#78716C">${esc(l.label)}</a>`).join(' &nbsp; ')}</div>` : ''}</div>${pixel ? `<img src="${esc(pixel)}" width="1" height="1" alt="" style="display:block">` : ''}</div>`;
    const text = [heading, ...paras, ...[button, ...links].filter(Boolean).map(l => `${l.label}: ${l.url}`)].join('\n\n');
    const send = type => env.EMAIL.send({ from, to: to.email, subject, html, text, ...(replyTo ? { replyTo } : {}),
      ...(calendar ? { attachments: [{ content: enc.encode(calendar.text), filename: calendar.method === 'CANCEL' ? 'cancel.ics' : 'invite.ics', type, disposition: 'attachment' }] } : {}) });
    try {
      // Outlook wants the method on the part; if Email Sending refuses a type with parameters, send it plain (Gmail reads METHOD inside the file)
      await send(`text/calendar; method=${calendar?.method}`).catch(e => calendar && /type|valid/i.test(e.message) ? send('text/calendar') : Promise.reject(e));
      return { ok: true };
    } catch (e) { return { error: e.message, code: e.code }; }
  },
};
