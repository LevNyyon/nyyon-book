// GATEWAY hook: your own system's door, a webhook. One POST with JSON for every thing that happens to a booking. Optional.
export default {
  slug: 'hook', service: 'Your webhook',
  async call({ S }, body) {
    try {
      const r = await fetch(S.hook_url, { method: 'POST', headers: { 'content-type': 'application/json', ...(S.hook_secret ? { authorization: `Bearer ${S.hook_secret}` } : {}) }, body: JSON.stringify(body), signal: AbortSignal.timeout(15000) });
      return r.ok ? { ok: true } : { error: `The webhook answered ${r.status}` };
    } catch (e) { return { error: e.message }; }
  },
};
