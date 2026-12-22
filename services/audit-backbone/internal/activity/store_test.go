package activity

import (
	"context"
	"database/sql"
	"errors"
	"path/filepath"
	"sync"
	"testing"
	"time"

	"credo/audit-backbone/internal/sqlitedb"
)

func newStore(t *testing.T) (*Store, *sql.DB) {
	t.Helper()
	path := filepath.Join(t.TempDir(), "activities.db")
	db, err := sqlitedb.Open(path, Schema, SchemaVersion)
	if err != nil {
		t.Fatalf("open: %v", err)
	}
	t.Cleanup(func() { db.Close() })
	reads := sqlitedb.OpenReads(path)
	t.Cleanup(func() { reads.Close() })
	return NewStore(db, reads, NewIDFactory()), db
}

func entry(client, actor, action, target string) Input {
	return Input{ClientID: client, ActorID: actor, Action: action, TargetID: target}
}

func mustAppend(t *testing.T, s *Store, now time.Time, in ...Input) []string {
	t.Helper()
	ids, err := s.Append(context.Background(), in, now)
	if err != nil {
		t.Fatalf("Append: %v", err)
	}
	return ids
}

func TestBothFeedsAreNewestFirstAndTenantScoped(t *testing.T) {
	s, _ := newStore(t)
	now := time.Now()

	mustAppend(t, s, now,
		entry("acme", "emp-1", "created", "so-1"),
		entry("acme", "emp-1", "updated", "so-1"))
	// Same actor id and same target id, different tenant. clientId leads every
	// index, so neither feed may see these.
	mustAppend(t, s, now, entry("other", "emp-1", "leaked", "so-1"))

	byActor, err := s.ByActor(context.Background(), "acme", "emp-1", "", 20)
	if err != nil {
		t.Fatalf("ByActor: %v", err)
	}
	if len(byActor.Activities) != 2 {
		t.Fatalf("by-actor returned %d, want 2 — the query crossed tenants", len(byActor.Activities))
	}
	if byActor.Activities[0].Action != "updated" {
		t.Fatalf("by-actor is not newest-first: %q", byActor.Activities[0].Action)
	}

	byTarget, err := s.ByTarget(context.Background(), "acme", "so-1", "", 20)
	if err != nil {
		t.Fatalf("ByTarget: %v", err)
	}
	if len(byTarget.Activities) != 2 {
		t.Fatalf("by-target returned %d, want 2", len(byTarget.Activities))
	}
}

// An entry with no target is in its actor's feed and never in by-target; how
// it reads on the wire is TestAbsenceIsExplicitOnTheWire's.
func TestEntriesWithoutATargetStayOutOfTheTargetFeed(t *testing.T) {
	s, _ := newStore(t)
	now := time.Now()
	mustAppend(t, s, now, entry("acme", "emp-1", "logged in", ""))

	byActor, _ := s.ByActor(context.Background(), "acme", "emp-1", "", 20)
	if len(byActor.Activities) != 1 {
		t.Fatalf("by-actor returned %d, want 1", len(byActor.Activities))
	}
	if byActor.Activities[0].TargetID != nil {
		t.Fatal("a targetless entry came back with a target")
	}

	byTarget, _ := s.ByTarget(context.Background(), "acme", "", "", 20)
	if len(byTarget.Activities) != 0 {
		t.Fatalf("by-target returned %d targetless entries, want 0", len(byTarget.Activities))
	}
}

// The two feeds issue cursors under different scopes (`A#` and `T#`), so one
// cannot be walked with the other's — which would silently page through the
// wrong index.
func TestACursorIsNotAcceptedByTheOtherFeed(t *testing.T) {
	s, _ := newStore(t)
	now := time.Now()
	for range 3 {
		mustAppend(t, s, now, entry("acme", "emp-1", "touched", "so-1"))
	}

	page, err := s.ByActor(context.Background(), "acme", "emp-1", "", 1)
	if err != nil || page.NextCursor == "" {
		t.Fatalf("expected a by-actor cursor: %v", err)
	}
	if _, err := s.ByTarget(context.Background(), "acme", "so-1", page.NextCursor, 20); !errors.Is(err, ErrBadCursor) {
		t.Fatalf("by-target accepted a by-actor cursor: %v", err)
	}
}

// Retention runs from the caller's stamp, so an entry flushed today but stamped
// a year ago is already expired.
func TestSweepDeletesByCreatedAtNotInsertTime(t *testing.T) {
	s, db := newStore(t)
	now := time.Now().UTC()

	old := entry("acme", "emp-1", "ancient", "")
	old.Timestamp = now.AddDate(0, 0, -400).Format(time.RFC3339)
	mustAppend(t, s, now, old)
	mustAppend(t, s, now, entry("acme", "emp-1", "fresh", ""))

	deleted, err := s.Sweep(context.Background(), now)
	if err != nil {
		t.Fatalf("Sweep: %v", err)
	}
	if deleted != 1 {
		t.Fatalf("swept %d rows, want 1", deleted)
	}

	var left string
	if err := db.QueryRow(`SELECT action FROM activities`).Scan(&left); err != nil {
		t.Fatalf("read: %v", err)
	}
	if left != "fresh" {
		t.Fatalf("the wrong row survived: %q", left)
	}
}

// Handlers append at once, and every entry lands: each transaction waits its
// turn for the writer's one connection rather than fail.
func TestAppendsAtOnceAllLand(t *testing.T) {
	s, db := newStore(t)
	const n = 100
	var wg sync.WaitGroup
	for range n {
		wg.Go(func() {
			if _, err := s.Append(context.Background(), []Input{entry("acme", "emp-1", "at once", "")}, time.Now()); err != nil {
				t.Errorf("Append: %v", err)
			}
		})
	}
	wg.Wait()
	var got int
	if err := db.QueryRow(`SELECT count(*) FROM activities`).Scan(&got); err != nil || got != n {
		t.Fatalf("rows = %d, %v; want %d", got, err, n)
	}
}

// A feed answers while a write is in progress: the writer's one connection is
// held, and the read goes on beside it on a connection of its own (WAL).
func TestAFeedReadsWhileAWriteIsHeld(t *testing.T) {
	s, db := newStore(t)
	mustAppend(t, s, time.Now(), entry("acme", "emp-1", "before", ""))
	tx, err := db.Begin()
	if err != nil {
		t.Fatalf("begin: %v", err)
	}
	defer tx.Rollback()
	if _, err := tx.Exec(`DELETE FROM activities`); err != nil {
		t.Fatalf("delete: %v", err)
	}
	ctx, cancel := context.WithTimeout(context.Background(), time.Second)
	defer cancel()
	page, err := s.ByActor(ctx, "acme", "emp-1", "", 20)
	if err != nil || len(page.Activities) != 1 {
		t.Fatalf("ByActor = %d entries, %v; want the committed one, read beside the write", len(page.Activities), err)
	}
}

// A write that cannot begin is an error, never ids for rows that are not there.
func TestAWriteThatCannotBeginIsAnError(t *testing.T) {
	s, db := newStore(t)
	db.Close()
	if ids, err := s.Append(context.Background(), []Input{entry("acme", "emp-1", "lost", "")}, time.Now()); err == nil {
		t.Fatalf("Append on a closed database = %v, want an error", ids)
	}
}

// A sweep that fails says so: (0, nil) would read as "nothing expired", and
// retention would stop with the log quiet. Dropping the table stands in for any
// failure the database reports.
func TestASweepTheDatabaseRefusesIsAnError(t *testing.T) {
	s, db := newStore(t)
	if _, err := db.Exec(`DROP TABLE activities`); err != nil {
		t.Fatalf("drop: %v", err)
	}
	if _, err := s.Sweep(context.Background(), time.Now()); err == nil {
		t.Fatal("a sweep against a broken database reported success")
	}
}

// The heartbeat is one row, rewritten at each beat, in a table of its own that no feed reads, made
// when a file made before it has none.
func TestBeatWritesOneRowAtEachBeatAndShowsInNoFeed(t *testing.T) {
	s, db := newStore(t)
	ctx := context.Background()
	day := time.Date(2026, 12, 22, 7, 0, 0, 0, time.UTC)
	for i := range 3 {
		at := day.Add(time.Duration(i) * 24 * time.Hour)
		if err := s.Beat(ctx, at); err != nil {
			t.Fatalf("Beat %d: %v", i, err)
		}
		var rows int
		var got string
		if err := db.QueryRow(`SELECT count(*), max(at) FROM heartbeat`).Scan(&rows, &got); err != nil || rows != 1 || got != FormatTime(at) {
			t.Errorf("after beat %d: %d rows at %q, %v; want one at %q", i, rows, got, err, FormatTime(at))
		}
	}
	var entries int
	if err := db.QueryRow(`SELECT count(*) FROM activities`).Scan(&entries); err != nil || entries != 0 {
		t.Errorf("the heartbeat left %d entries, %v; want none", entries, err)
	}
	page, err := s.ByActor(ctx, "acme", "emp-1", "", 10)
	if err != nil || len(page.Activities) != 0 {
		t.Errorf("a feed shows %d entries, %v; want none", len(page.Activities), err)
	}
}

// The table's own creation can fail, not only the row's write: an index already holds the name, which
// `CREATE TABLE IF NOT EXISTS` does not skip over.
func TestABeatWhoseTableCannotBeMadeIsAnError(t *testing.T) {
	s, db := newStore(t)
	if _, err := db.Exec(`CREATE INDEX heartbeat ON activities (created_at)`); err != nil {
		t.Fatalf("create: %v", err)
	}
	if err := s.Beat(context.Background(), time.Now()); err == nil {
		t.Fatal("a beat whose table could not be made reported success")
	}
}

func TestABeatTheDatabaseRefusesIsAnError(t *testing.T) {
	s, db := newStore(t)
	if _, err := db.Exec(`CREATE TABLE heartbeat (x TEXT)`); err != nil {
		t.Fatalf("create: %v", err)
	}
	if err := s.Beat(context.Background(), time.Now()); err == nil {
		t.Fatal("a beat against a table of another shape reported success")
	}
	db.Close()
	if err := s.Beat(context.Background(), time.Now()); err == nil {
		t.Fatal("a beat against a closed database reported success")
	}
}

// Two clocks: the feed sorts by insert time and retention runs from the
// caller's stamp. A backdated entry must still be seen by a reader who has
// paged past older ids, and must expire on its own stamp.
func TestBackdatedEntryKeepsInsertOrderButExpiresEarlier(t *testing.T) {
	s, db := newStore(t)
	now := time.Now().UTC()

	old := entry("acme", "emp-1", "backdated", "")
	old.Timestamp = now.AddDate(0, 0, -179).Format(time.RFC3339)

	mustAppend(t, s, now, entry("acme", "emp-1", "fresh", ""))
	ids := mustAppend(t, s, now, old)

	page, err := s.ByActor(context.Background(), "acme", "emp-1", "", 20)
	if err != nil {
		t.Fatalf("ByActor: %v", err)
	}
	if page.Activities[0].Action != "backdated" {
		t.Fatal("the backdated entry did not sort by insert time — it would be stored and never seen")
	}

	var backdated, fresh int64
	if err := db.QueryRow(`SELECT expires_at FROM activities WHERE id = ?`, ids[0]).Scan(&backdated); err != nil {
		t.Fatalf("read expiry: %v", err)
	}
	if err := db.QueryRow(`SELECT min(expires_at) FROM activities WHERE id != ?`, ids[0]).Scan(&fresh); err != nil {
		t.Fatalf("read expiry: %v", err)
	}
	if backdated >= fresh {
		t.Fatalf("backdated expiry %d is not earlier than %d — retention is running from insert time", backdated, fresh)
	}
}
