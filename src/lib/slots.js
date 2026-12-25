// Pure: which times are open. Times are ms since 1970, busy is [{ uid, start, end }].
import ICAL from 'ical.js';

const MIN = 60000, fmts = {};
const wall = (t, tz) => {
  const f = fmts[tz] ||= new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' });
  const p = Object.fromEntries(f.formatToParts(t).map(x => [x.type, +x.value]));
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
};
// a wall clock time in a zone, as a real moment (asked twice, so a clock change that day lands right)
export const zoned = (y, mo, d, h, mi, tz) => { const g = Date.UTC(y, mo - 1, d, h, mi); let t = g - (wall(g, tz) - g); t = g - (wall(t, tz) - t); return t; };

export function openSlots({ hours, tz, step, minutes, notice, days, busy, now, away = [] }) {
  const out = [], first = now + notice * 60 * MIN, today = new Date(wall(now, tz));
  for (let i = 0; i <= days; i++) {
    const d = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() + i)), win = hours[d.getUTCDay()];
    if (!win || away.some(([a, b]) => { const day = d.toISOString().slice(0, 10); return day >= a && day <= b; })) continue;
    const at = hm => zoned(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate(), ...hm.split(':').map(Number), tz), end = at(win[1]);
    for (let s = at(win[0]); s + minutes * MIN <= end; s += step * MIN)
      if (s >= first && !busy.some(b => b.start < s + minutes * MIN && b.end > s)) out.push(s);
  }
  return out;
}

// A calendar file (iCal) to its busy times between two moments: repeating events opened up, moved and removed dates
// respected; events marked free, canceled or declined by `me` left out.
export function busyFrom(text, { from, to, tz, me }) {
  const root = new ICAL.Component(ICAL.parse(text)), out = [], by = new Map();
  for (const z of root.getAllSubcomponents('vtimezone')) ICAL.TimezoneService.register(z);
  for (const c of root.getAllSubcomponents('vevent')) { const u = c.getFirstPropertyValue('uid'); by.set(u, [...by.get(u) || [], c]); }
  const ms = t => t.isDate || t.zone === ICAL.Timezone.localTimezone ? zoned(t.year, t.month, t.day, t.hour || 0, t.minute || 0, tz) : t.toUnixTime() * 1000;
  const free = c => /cancelled/i.test(c.getFirstPropertyValue('status') || '') || /transparent/i.test(c.getFirstPropertyValue('transp') || '')
    || c.getAllProperties('attendee').some(a => String(a.getFirstValue()).toLowerCase() === `mailto:${me}` && /declined/i.test(a.getParameter('partstat') || ''));
  const add = (uid, c, s, e) => { const start = ms(s), end = ms(e); if (!free(c) && end > from && start < to) out.push({ uid, start, end }); };
  for (const [uid, list] of by) {
    const master = list.find(c => !c.hasProperty('recurrence-id')), moved = list.filter(c => c !== master);
    if (!master) { for (const c of moved) { const e = new ICAL.Event(c); add(uid, c, e.startDate, e.endDate); } continue; }
    const ev = new ICAL.Event(master, { exceptions: moved });
    if (!ev.isRecurring()) { add(uid, master, ev.startDate, ev.endDate); continue; }
    const it = ev.iterator();
    for (let n; (n = it.next()) && ms(n) < to;) { const o = ev.getOccurrenceDetails(n); add(uid, o.item.component, o.startDate, o.endDate); }
  }
  return out;
}
