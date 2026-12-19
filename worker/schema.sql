-- All timestamps are Unix milliseconds. No client coordinates or raw addresses.
CREATE TABLE IF NOT EXISTS votes (
  id TEXT PRIMARY KEY,
  region_code TEXT NOT NULL,
  mood TEXT NOT NULL CHECK(mood IN ('ok','hold','home','burn')),
  reason_tag TEXT CHECK(reason_tag IN ('work','commute','people','tired')),
  location_verified INTEGER NOT NULL CHECK(location_verified IN (0,1)),
  voter_hash TEXT NOT NULL,
  anon_token TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS vote_time ON votes(created_at DESC);
CREATE INDEX IF NOT EXISTS vote_owner ON votes(anon_token, created_at DESC);

-- Retain the last choice across midnight, reset the counter lazily.
CREATE TABLE IF NOT EXISTS region_changes (
  anon_token TEXT PRIMARY KEY,
  region_code TEXT NOT NULL,
  kst_date TEXT NOT NULL,
  changes_today INTEGER NOT NULL CHECK(changes_today BETWEEN 0 AND 2),
  request_id TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS rate_limits (
  voter_hash TEXT PRIMARY KEY,
  minute INTEGER NOT NULL,
  hits INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS rate_expiry ON rate_limits(minute);
