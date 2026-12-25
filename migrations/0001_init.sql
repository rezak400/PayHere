CREATE TABLE pages (
  handle TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  locale TEXT NOT NULL,
  methods TEXT NOT NULL,
  key_hash TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
) WITHOUT ROWID;

CREATE TABLE cards (
  handle TEXT PRIMARY KEY REFERENCES pages(handle) ON DELETE CASCADE,
  png BLOB NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE reports (
  id INTEGER PRIMARY KEY,
  handle TEXT NOT NULL,
  reason TEXT NOT NULL,
  details TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
