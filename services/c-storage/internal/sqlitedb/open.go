// Package sqlitedb opens the database with the pragmas the design rests on, and
// applies its schema to a file this binary creates.
//
// The driver is modernc.org/sqlite, pure Go, so the binary cross-compiles
// static with CGO_ENABLED=0 and shipping never needs a toolchain on either end.
package sqlitedb

import (
	"database/sql"
	"fmt"
	"net/url"
	"os"
	"path/filepath"
	"strings"

	_ "modernc.org/sqlite"
)

// Open creates the parent directory if needed, opens the file, and applies
// schema when the file is new, stamping it at version, the user_version the
// schema's owner gives it. A file at an older version is carried up by steps, where steps[n] is
// the SQL from version n to n+1.
//
// Handlers write concurrently, each on a connection of its own, so every
// transaction begins IMMEDIATE: a read-modify-write takes the write lock at
// BEGIN, and busy_timeout is what makes the others wait their turn rather than
// fail. WAL lets reads go on meanwhile. synchronous is FULL: every commit is
// synced to disk before it returns, so a save the service answered survives a power cut.
func Open(path, schema string, version int, steps map[int]string) (*sql.DB, error) {
	if err := os.MkdirAll(filepath.Dir(path), 0o750); err != nil {
		return nil, fmt.Errorf("create data dir: %w", err)
	}

	dsn := "file:" + url.PathEscape(path) + "?" + url.Values{
		"_pragma": {
			"journal_mode(WAL)",
			"synchronous(FULL)",
			"busy_timeout(5000)",
		},
		"_txlock": {"immediate"},
	}.Encode()

	// sql.Open only looks the driver up, and the import above registers it;
	// apply's first read is what opens the file.
	db, _ := sql.Open("sqlite", dsn)
	if err := apply(db, schema, version, steps); err != nil {
		db.Close()
		return nil, fmt.Errorf("%s: %w", path, err)
	}
	return db, nil
}

// apply runs schema on a file with no table and stamps it at version, in one
// transaction. Any other file is refused: at user_version 0 with a table, it
// is one this binary did not make, and running on its columns would fail
// later, on a caller's request, instead of now. A file at an older version, but not 0, has each
// step from its version up run in the same transaction as the stamp; a step missing from steps
// is refused, naming it, and the file stays as it was; one newer is refused.
func apply(db *sql.DB, schema string, version int, steps map[int]string) error {
	var have, tables int
	if err := db.QueryRow(`SELECT user_version, (SELECT count(*) FROM sqlite_schema WHERE type = 'table')
		FROM pragma_user_version`).Scan(&have, &tables); err != nil {
		return fmt.Errorf("open it: %w", err)
	}
	switch {
	case have == version:
		return nil
	case have > version:
		return fmt.Errorf("user_version %d is not this binary's %d", have, version)
	case have != 0:
		var script strings.Builder
		for n := have; n < version; n++ {
			step, ok := steps[n]
			if !ok {
				return fmt.Errorf("carry it from user_version %d: no step takes a file from %d to %d", have, n, n+1)
			}
			script.WriteString(step + "\n")
		}
		if _, err := db.Exec(fmt.Sprintf("BEGIN IMMEDIATE;\n%sPRAGMA user_version = %d;\nCOMMIT;", script.String(), version)); err != nil {
			return fmt.Errorf("carry it from user_version %d: %w", have, err)
		}
		return nil
	case tables > 0:
		return fmt.Errorf("holds tables at user_version 0: a database this binary did not create")
	}
	if _, err := db.Exec(fmt.Sprintf("BEGIN IMMEDIATE;\n%s\nPRAGMA user_version = %d;\nCOMMIT;", schema, version)); err != nil {
		return fmt.Errorf("apply the schema: %w", err)
	}
	return nil
}
