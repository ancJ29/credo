-- The end state, applied once to a new file (internal/sqlitedb). A record's
-- data is the JSON object a caller pushed.

CREATE TABLE services (
  code              TEXT NOT NULL PRIMARY KEY,
  -- Hex SHA-256 of the access key: a copy of this file holds no key.
  hashed_access_key TEXT NOT NULL
) STRICT;

CREATE TABLE records (
  service_code TEXT NOT NULL,
  key          TEXT NOT NULL,
  -- Before data, so that a write's check and a read of tags never walk a large record's pages.
  tag          TEXT NOT NULL,
  data         TEXT NOT NULL,
  PRIMARY KEY (service_code, key)
) STRICT;

-- One row a list: the tag a write to a record one segment under the prefix renews. A removal leaves no row of
-- its own to carry a mark, so the list carries it. Steps (store.go) makes the same tables from
-- an older version.
CREATE TABLE list_tags (
  service_code TEXT NOT NULL,
  prefix       TEXT NOT NULL,
  tag          TEXT NOT NULL,
  PRIMARY KEY (service_code, prefix)
) STRICT;

-- One row, never a record: the service writes it at start and every day after, so an idle file still
-- changes and the copy makes its full copy for the day. No route reads it.
CREATE TABLE heartbeat (
  id INTEGER NOT NULL PRIMARY KEY CHECK (id = 1),
  at TEXT    NOT NULL
) STRICT;
