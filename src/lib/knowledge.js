// The rules, all in one place. What belongs to one person or company (name, hours, calendar, video link) is on the setup page instead.
// Change a value here, run npm run check, then npm run setup.

// what the setup page starts from. hours: when people may book, in the host's time zone, one window a day. Sunday is 0
export const DEFAULTS = {
  name: '', email: '', company: '', tz: '', headline: '', intro: '',
  hours: { 1: ['09:00', '17:00'], 2: ['09:00', '17:00'], 3: ['09:00', '17:00'], 4: ['09:00', '17:00'], 5: ['09:00', '17:00'] },
  lengths: [15, 30], notice: 2, days: 21, away: [], // away: days off, [first, last]
  calendars: [], video: '', link: '', meet_url: '', meet_key: '', hook_url: '', hook_secret: '', mail_ok: '', hours_ok: '',
};
export const SECRET = ['calendars', 'meet_key', 'hook_secret'];
export const LENGTHS = [15, 30, 45, 60];
export const STEP = 30;          // minutes between start times
export const REMIND_MINUTES = 60;
export const LATE_HOURS = 3;     // a call still running this long after its planned end is looked at as it is

// one network and one address can only book so much: every booking sends an email in your name. perKeyDay: one API key
// ponytail: plain counters; add Turnstile if a bot ever shows up
export const LIMITS = { perNetworkDay: 6, perEmailAhead: 3, perKeyDay: 100, looksDay: 500 };

// opens and clicks: scanner = seconds after an email in which nobody human opened it yet, again = seconds before the same thing counts
// once more, most = where counting stops
export const TRACK = { scanner: 10, again: 60, most: 50 };
export const titleFor = (S, m) => `${m.company || m.name} and ${S.company || S.name}`;
export const lengthOf = S => S.lengths.includes(30) ? 30 : S.lengths[0]; // the one that is chosen when the page opens
