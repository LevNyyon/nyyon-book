// Pure: the calendar file in an invite. A calendar finds its event by uid + organizer and takes a change only with a higher
// seq. The same shape the sales desks send (desk-template/src/meet.js), which Gmail and Outlook are known to take.
const enc = new TextEncoder();
const txt = s => String(s ?? '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
const utc = d => new Date(d).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
const fold = l => { const out = []; let cur = ''; for (const ch of l) { if (enc.encode(cur + ch).length > 74) { out.push(cur); cur = ' ' + ch; } else cur += ch; } return [...out, cur].join('\r\n'); };
const who = s => String(s).replace(/["\r\n]/g, '');

export const ics = ({ method, uid, seq, start, end, title, about, place, organizer, people }) => ['BEGIN:VCALENDAR', 'PRODID:-//nyyon//book//EN', 'VERSION:2.0', 'CALSCALE:GREGORIAN', `METHOD:${method}`, 'BEGIN:VEVENT',
  `UID:${uid}`, `SEQUENCE:${seq}`, `DTSTAMP:${utc(Date.now())}`, `DTSTART:${utc(start)}`, `DTEND:${utc(end)}`, `SUMMARY:${txt(title)}`, `LOCATION:${txt(place)}`, `DESCRIPTION:${txt(about)}`,
  `ORGANIZER;CN="${who(organizer.name)}":mailto:${organizer.email}`,
  ...people.map(p => `ATTENDEE;CN="${who(p.name)}";ROLE=REQ-PARTICIPANT;PARTSTAT=${p.ask ? 'NEEDS-ACTION;RSVP=TRUE' : 'ACCEPTED;RSVP=FALSE'}:mailto:${p.email}`),
  `STATUS:${method === 'CANCEL' ? 'CANCELLED' : 'CONFIRMED'}`, `TRANSP:${method === 'CANCEL' ? 'TRANSPARENT' : 'OPAQUE'}`, 'END:VEVENT', 'END:VCALENDAR'].map(fold).join('\r\n') + '\r\n';
