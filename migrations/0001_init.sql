-- id = the call's address, so it is random and long. Two keys: the guest's own changes (manage_key), and the room's host link when Nyyon Meet makes the rooms.
CREATE TABLE meetings (
  id TEXT PRIMARY KEY, manage_key TEXT NOT NULL, uid TEXT NOT NULL, seq INTEGER NOT NULL DEFAULT 0,
  start_at TEXT NOT NULL, end_at TEXT NOT NULL, tz TEXT NOT NULL, name TEXT NOT NULL, email TEXT NOT NULL, company TEXT, about TEXT,
  status TEXT NOT NULL DEFAULT 'booked', created_at TEXT NOT NULL, changed_at TEXT NOT NULL, ip TEXT,
  meet_id TEXT, room_url TEXT, host_url TEXT, admin_url TEXT,
  -- mailed_at: the last email to the guest. result_at: how the call went is known. via: where they came from. key_id + ref: the tool that booked and its own number
  reminded_at TEXT, mailed_at TEXT, result_at TEXT, via TEXT, key_id TEXT, ref TEXT
);
CREATE INDEX meetings_start ON meetings (status, start_at);
CREATE UNIQUE INDEX meetings_ref ON meetings (key_id, ref) WHERE ref IS NOT NULL AND status = 'booked';
-- everything that happened to a booking, one row each. n = how many times (opens, clicks). sent_at NULL = your webhook has not got it yet
CREATE TABLE trail (ref TEXT PRIMARY KEY, meeting_id TEXT, email TEXT, at TEXT NOT NULL, last_at TEXT NOT NULL, event TEXT NOT NULL, title TEXT NOT NULL, body TEXT, actor TEXT, n INTEGER NOT NULL DEFAULT 1, tries INTEGER NOT NULL DEFAULT 0, sent_at TEXT);
CREATE INDEX trail_meeting ON trail (meeting_id, at);
CREATE INDEX trail_unsent ON trail (at) WHERE sent_at IS NULL;
-- what the setup page saves, one JSON value per name. The secret ones are encrypted with the install key
CREATE TABLE settings (k TEXT PRIMARY KEY, v TEXT NOT NULL);
-- keys for other tools, and your login. Only fingerprints are kept
CREATE TABLE api_keys (id TEXT PRIMARY KEY, name TEXT NOT NULL, hash TEXT NOT NULL UNIQUE, created_at TEXT NOT NULL, used_at TEXT, off_at TEXT);
CREATE TABLE logins (hash TEXT PRIMARY KEY, kind TEXT NOT NULL, email TEXT NOT NULL, expires_at TEXT NOT NULL);
CREATE TABLE activity (id INTEGER PRIMARY KEY, at TEXT NOT NULL, kind TEXT NOT NULL, meeting_id TEXT, payload TEXT);
