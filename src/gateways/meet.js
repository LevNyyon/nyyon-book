// GATEWAY meet: Nyyon Meet (https://meet.nyyon.com, open source too), when the owner chose it for the video. op room: make the room of
// a booking, or bring it up to date (the same source + ref keeps its link). op state: did anybody come, was it recorded. op check: is the
// key right.
export default {
  slug: 'meet', service: 'Nyyon Meet',
  async call({ S }, { op, ...b }) {
    try {
      const r = await fetch(`${S.meet_url}/api/meetings${op === 'state' ? `/${b.id}` : ''}`, { method: op === 'room' ? 'POST' : 'GET', headers: { authorization: `Bearer ${S.meet_key}`, 'content-type': 'application/json' }, ...(op === 'room' ? { body: JSON.stringify(b) } : {}), signal: AbortSignal.timeout(8000) });
      const out = await r.json().catch(() => ({}));
      return r.ok && (out.url || op === 'check') ? out : { error: r.status === 401 ? 'Nyyon Meet did not accept this key.' : out.error || `Nyyon Meet answered ${r.status}.` };
    } catch (e) { return { error: e.message }; }
  },
};
