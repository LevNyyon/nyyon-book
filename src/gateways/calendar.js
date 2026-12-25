// GATEWAY calendar: a calendar's secret address (iCal), from Google, Outlook, Apple or any other. Read only: a booking gets into that
// calendar as an emailed invite. Returns the file as it is.
export default {
  slug: 'calendar', service: 'iCal feed',
  async call(env, url) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(10000), cf: { cacheTtl: 0 } }), text = await r.text();
      return r.ok && text.trimStart().startsWith('BEGIN:VCALENDAR') ? { text } : { error: r.ok ? 'That address opens a page, not a calendar.' : `The calendar answered ${r.status}.` };
    } catch (e) { return { error: e.message }; }
  },
};
