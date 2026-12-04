package store

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"testing"

	"credo/c-storage/internal/sqlitedb"
)

func open(t *testing.T) *Store {
	t.Helper()
	db, err := sqlitedb.Open(filepath.Join(t.TempDir(), "c-storage.db"), Schema, Version, Steps)
	if err != nil {
		t.Fatalf("open: %v", err)
	}
	t.Cleanup(func() { db.Close() })
	return New(db)
}

// The file holds a hash of each key, never the key.
func TestAccessKeysAreStoredHashed(t *testing.T) {
	s := open(t)
	ctx := context.Background()
	if err := s.Register(ctx, "svc", "the-access-key"); err != nil {
		t.Fatalf("register: %v", err)
	}
	var stored string
	if err := s.db.QueryRow(`SELECT hashed_access_key FROM services`).Scan(&stored); err != nil {
		t.Fatalf("read: %v", err)
	}
	if stored != hash("the-access-key") || len(stored) != 64 {
		t.Fatalf("stored %q, want the key's hex SHA-256", stored)
	}
	for key, want := range map[string]bool{"the-access-key": true, "the-access-ke": false, "": false} {
		if ok, err := s.Admits(ctx, "svc", key); err != nil || ok != want {
			t.Errorf("Admits(%q) = %v, %v; want %v", key, ok, err, want)
		}
	}
	if ok, err := s.Admits(ctx, "nobody", "the-access-key"); err != nil || ok {
		t.Errorf("Admits for an unknown service = %v, %v; want false", ok, err)
	}
}

// A rekey stores the new key's hash and refuses the old at once; an unknown code is ErrNoService.
func TestARekeyStoresTheNewHashAndAnUnknownCodeIsNamed(t *testing.T) {
	s := open(t)
	ctx := context.Background()
	if err := s.Register(ctx, "svc", "old-key"); err != nil {
		t.Fatalf("register: %v", err)
	}
	if err := s.Rekey(ctx, "svc", "new-key"); err != nil {
		t.Fatalf("rekey: %v", err)
	}
	for key, want := range map[string]bool{"old-key": false, "new-key": true} {
		if ok, err := s.Admits(ctx, "svc", key); err != nil || ok != want {
			t.Errorf("Admits(%q) = %v, %v; want %v", key, ok, err, want)
		}
	}
	if err := s.Rekey(ctx, "nobody", "x"); !errors.Is(err, ErrNoService) {
		t.Errorf("rekey of an unknown code = %v, want ErrNoService", err)
	}
}

// Callers who read the record as absent all write; the check and the write
// are one transaction, so exactly one lands.
func TestOfWritesNamingNoRecordOneLands(t *testing.T) {
	s := open(t)
	const n = 16
	var wg sync.WaitGroup
	errs := make(chan error, n)
	for i := range n {
		wg.Go(func() {
			errs <- s.Put(context.Background(), "svc", "k", json.RawMessage(fmt.Sprintf(`{"by":%d}`, i)), &Precondition{Absent: true})
		})
	}
	wg.Wait()
	close(errs)
	landed := 0
	for err := range errs {
		if err == nil {
			landed++
		} else if !errors.Is(err, ErrMoved) {
			t.Fatalf("put: %v", err)
		}
	}
	if landed != 1 {
		t.Fatalf("%d of %d writes naming no record landed, want 1", landed, n)
	}
}

// A conditional write that cannot begin or cannot write leaves the record as it was.
func TestAConditionalWriteThatFailsChangesNothing(t *testing.T) {
	s := open(t)
	ctx := context.Background()
	if err := s.Put(ctx, "svc", "k", json.RawMessage(`{}`), nil); err != nil {
		t.Fatalf("put: %v", err)
	}
	tag := Tag([]byte(`{}`))
	gone, cancel := context.WithCancel(ctx)
	cancel()
	if err := s.Remove(gone, "svc", "k", &Precondition{Tag: tag}); err == nil {
		t.Fatal("a remove under a cancelled context succeeded")
	}
	if _, err := s.db.Exec(`CREATE TRIGGER refuse BEFORE DELETE ON records BEGIN SELECT RAISE(ABORT, 'refused'); END`); err != nil {
		t.Fatalf("trigger: %v", err)
	}
	if err := s.Remove(ctx, "svc", "k", &Precondition{Tag: tag}); err == nil || errors.Is(err, ErrMoved) {
		t.Fatalf("a refused delete = %v, want the store's error", err)
	}
	if _, err := s.Get(ctx, "svc", "k"); err != nil {
		t.Fatalf("after it, the record reads %v", err)
	}
}

// A prefix is exact at the edges of the text's order: its last character may be the highest
// there is, or the one before the surrogates, which no text holds.
func TestAListHoldsExactlyTheKeysThatStartWithThePrefix(t *testing.T) {
	s := open(t)
	ctx := context.Background()
	keys := []string{"a", "ab", "ab\U0010FFFF", "ab\U0010FFFFz", "ac", "\uD7FF", "\uD7FFx", "\uE000", "\U0010FFFF", "\U0010FFFFa"}
	for _, key := range keys {
		if err := s.Put(ctx, "svc", key, json.RawMessage(`{}`), nil); err != nil {
			t.Fatalf("put: %v", err)
		}
	}
	for _, prefix := range append(keys, "\U0010FFFF\U0010FFFF", "ab\U0010FFFF\U0010FFFF", "b") {
		var want []string
		for _, key := range keys {
			if strings.HasPrefix(key, prefix) {
				want = append(want, key)
			}
		}
		listed, more, err := s.List(ctx, "svc", prefix, "")
		if err != nil || more {
			t.Fatalf("list %q: more %v, %v", prefix, more, err)
		}
		var got []string
		for _, l := range listed {
			got = append(got, l.Key)
		}
		if strings.Join(got, "|") != strings.Join(want, "|") {
			t.Errorf("list under %q = %q, want %q", prefix, got, want)
		}
	}
}

// A page ends at about MaxListBytes of data with more left, and holds one record however large.
func TestAListEndsAtAboutFourMebibytesAndHoldsOneRecordHoweverLarge(t *testing.T) {
	s := open(t)
	ctx := context.Background()
	put := func(key string, size int) {
		t.Helper()
		data := json.RawMessage(`{"p":"` + strings.Repeat("x", size) + `"}`)
		if err := s.Put(ctx, "svc", key, data, nil); err != nil {
			t.Fatalf("put: %v", err)
		}
	}
	keysOf := func(listed []Listed) string {
		var keys []string
		for _, l := range listed {
			keys = append(keys, l.Key)
		}
		return strings.Join(keys, "|")
	}
	for _, key := range []string{"a.1", "a.2", "a.3"} {
		put(key, 3<<19) // 1.5 MiB each
	}
	listed, more, err := s.List(ctx, "svc", "a.", "")
	if err != nil || !more || keysOf(listed) != "a.1|a.2" {
		t.Fatalf("three of 1.5 MiB: %q, more %v, %v; want a.1|a.2 and more", keysOf(listed), more, err)
	}
	listed, more, err = s.List(ctx, "svc", "a.", "a.2")
	if err != nil || more || keysOf(listed) != "a.3" {
		t.Fatalf("the page after: %q, more %v, %v; want a.3 and no more", keysOf(listed), more, err)
	}
	put("b.1", MaxListBytes+1)
	put("b.2", 10)
	listed, more, err = s.List(ctx, "svc", "b.", "")
	if err != nil || !more || keysOf(listed) != "b.1" {
		t.Fatalf("one record past the bound: %q, more %v, %v; want b.1 alone and more", keysOf(listed), more, err)
	}
}

// A list that cannot read is an error, never a short list.
func TestAListThatFailsIsAnError(t *testing.T) {
	s := open(t)
	ctx := context.Background()
	gone, cancel := context.WithCancel(ctx)
	cancel()
	if _, _, err := s.List(gone, "svc", "k", ""); err == nil {
		t.Fatal("a list under a cancelled context succeeded")
	}
}

func TestTheFreeBytesOfAClosedStoreAreAnError(t *testing.T) {
	db, err := sqlitedb.Open(filepath.Join(t.TempDir(), "c-storage.db"), Schema, Version, Steps)
	if err != nil {
		t.Fatalf("open: %v", err)
	}
	s := New(db)
	if free, err := s.FreeBytes(context.Background()); err != nil || free == 0 {
		t.Fatalf("free bytes of an open store = %d, %v, want a number", free, err)
	}
	db.Close()
	if _, err := s.FreeBytes(context.Background()); err == nil {
		t.Fatal("free bytes of a closed store succeeded")
	}
}

// A write renews its list's tag, with a fresh random one each time, and a read does not; a list
// no write has touched has none.
func TestAWriteRenewsItsListsTagAndAReadDoesNot(t *testing.T) {
	s := open(t)
	ctx := context.Background()
	tag := func(prefix string) string {
		t.Helper()
		got, err := s.ListTag(ctx, "svc", prefix)
		if err != nil {
			t.Fatalf("list tag: %v", err)
		}
		return got
	}
	if got := tag("t.1.employee."); got != "" {
		t.Fatalf("a list never written = %q, want an empty tag", got)
	}
	if err := s.Put(ctx, "svc", "t.1.employee.a", json.RawMessage(`{}`), nil); err != nil {
		t.Fatalf("put: %v", err)
	}
	first := tag("t.1.employee.")
	if len(first) < 20 {
		t.Fatalf("the tag = %q, want fresh random text", first)
	}
	_, _ = s.Get(ctx, "svc", "t.1.employee.a")
	_, _, _ = s.List(ctx, "svc", "t.1.employee.", "")
	if got := tag("t.1.employee."); got != first {
		t.Errorf("a read moved the tag: %q then %q", first, got)
	}
	// The same data again is still a write: the tag moves.
	if err := s.Put(ctx, "svc", "t.1.employee.a", json.RawMessage(`{}`), nil); err != nil {
		t.Fatalf("put: %v", err)
	}
	second := tag("t.1.employee.")
	if second == first {
		t.Errorf("a write left the tag at %q", first)
	}
	if err := s.Remove(ctx, "svc", "t.1.employee.a", nil); err != nil {
		t.Fatalf("remove: %v", err)
	}
	if got := tag("t.1.employee."); got == second || got == "" {
		t.Errorf("a removal left the tag %q, was %q", got, second)
	}
}

// A write refused for a moved tag, a removal of nothing, a write under another list, a write to a
// service of another code and a key with no dot leave the list's tag where it was.
func TestOnlyAChangeUnderTheListMovesItsTag(t *testing.T) {
	s := open(t)
	ctx := context.Background()
	if err := s.Put(ctx, "svc", "t.1.employee.a", json.RawMessage(`{}`), nil); err != nil {
		t.Fatalf("put: %v", err)
	}
	was, _ := s.ListTag(ctx, "svc", "t.1.employee.")
	if err := s.Put(ctx, "svc", "t.1.employee.a", json.RawMessage(`{"n":1}`), &Precondition{Tag: Tag([]byte(`{"n":2}`))}); !errors.Is(err, ErrMoved) {
		t.Fatalf("a stale write = %v, want ErrMoved", err)
	}
	if err := s.Remove(ctx, "svc", "t.1.employee.nobody", nil); err != nil {
		t.Fatalf("remove of nothing: %v", err)
	}
	for _, other := range []struct{ code, key string }{
		{"svc", "t.1.employee-photo.a"}, {"svc", "t.1.user.a"}, {"other", "t.1.employee.a"}, {"svc", "nodot"},
	} {
		if err := s.Put(ctx, other.code, other.key, json.RawMessage(`{}`), nil); err != nil {
			t.Fatalf("put %v: %v", other, err)
		}
	}
	if got, _ := s.ListTag(ctx, "svc", "t.1.employee."); got != was {
		t.Errorf("the tag moved from %q to %q without a change under its list", was, got)
	}
	var rows int
	if err := s.db.QueryRow(`SELECT count(*) FROM list_tags`).Scan(&rows); err != nil || rows != 4 {
		t.Errorf("%d list tags, %v; want 4: the key with no dot belongs to no list", rows, err)
	}
}

// A write whose tag cannot be stored is not committed, and a tag that cannot be read is an error.
func TestAListTagThatCannotBeStoredOrReadIsAnError(t *testing.T) {
	s := open(t)
	ctx := context.Background()
	if _, err := s.db.Exec(`DROP TABLE list_tags`); err != nil {
		t.Fatalf("drop: %v", err)
	}
	if err := s.Put(ctx, "svc", "t.a", json.RawMessage(`{}`), nil); err == nil {
		t.Error("a write that could not renew its tag succeeded")
	}
	if _, err := s.Get(ctx, "svc", "t.a"); !errors.Is(err, ErrNotFound) {
		t.Errorf("after it the record reads %v, want ErrNotFound", err)
	}
	if _, err := s.ListTag(ctx, "svc", "t."); err == nil {
		t.Error("a tag read without its table succeeded")
	}
}

// A version-1 file carried up by Steps holds the table a new file holds, and its records.
func TestAVersionOneFileOpensAtTwoWithItsRecords(t *testing.T) {
	path := filepath.Join(t.TempDir(), "c-storage.db")
	oldSchema, _, _ := strings.Cut(Schema, "-- One row a list")
	old, err := sqlitedb.Open(path, oldSchema, 1, nil)
	if err != nil {
		t.Fatalf("open v1: %v", err)
	}
	if _, err := old.Exec(`INSERT INTO records (service_code, key, data) VALUES ('svc', 'k', '{}')`); err != nil {
		t.Fatalf("seed: %v", err)
	}
	old.Close()

	db, err := sqlitedb.Open(path, Schema, Version, Steps)
	if err != nil {
		t.Fatalf("carry up: %v", err)
	}
	defer db.Close()
	s := New(db)
	if _, err := s.Get(context.Background(), "svc", "k"); err != nil {
		t.Errorf("the record after the step: %v", err)
	}
	fresh := open(t)
	shape := `SELECT group_concat(name || ' ' || type || ' ' || pk, ',') FROM pragma_table_info('list_tags')`
	var carried, made string
	if err := db.QueryRow(shape).Scan(&carried); err != nil {
		t.Fatalf("read: %v", err)
	}
	if err := fresh.db.QueryRow(shape).Scan(&made); err != nil || carried != made || carried == "" {
		t.Errorf("list_tags from the step = %q, from the schema = %q (%v)", carried, made, err)
	}
	if err := s.Put(context.Background(), "svc", "a.b", json.RawMessage(`{}`), nil); err != nil {
		t.Errorf("a write after the step: %v", err)
	}

	// A file at 3 is refused by this binary.
	if _, err := db.Exec(`PRAGMA user_version = 3`); err != nil {
		t.Fatalf("stamp: %v", err)
	}
	db.Close()
	if again, err := sqlitedb.Open(path, Schema, Version, Steps); err == nil {
		again.Close()
		t.Error("a file at version 3 opened")
	}
}

// A file carried up by Steps[1] gives each list that holds a record a fresh tag, so a copy held
// at "" cannot answer "no change" over its records: a key's list is up to its last dot, a key
// with no dot has none, and two step-ups of one file give different tags.
func TestAVersionOneFileStepsUpWithAFreshTagForEachListItHolds(t *testing.T) {
	dir := t.TempDir()
	seed := filepath.Join(dir, "seed.db")
	oldSchema, _, _ := strings.Cut(Schema, "-- One row a list")
	old, err := sqlitedb.Open(seed, oldSchema, 1, nil)
	if err != nil {
		t.Fatalf("open v1: %v", err)
	}
	for _, row := range [][2]string{{"svc", "a.b.c"}, {"svc", "a.b.d"}, {"svc", "x.y"}, {"svc", "nodot"}, {"other", "a.b.c"}} {
		if _, err := old.Exec(`INSERT INTO records (service_code, key, data) VALUES (?, ?, '{}')`, row[0], row[1]); err != nil {
			t.Fatalf("seed: %v", err)
		}
	}
	old.Close()
	bytes, err := os.ReadFile(seed)
	if err != nil {
		t.Fatalf("read the seed: %v", err)
	}

	tags := func(name string) map[string]string {
		path := filepath.Join(dir, name)
		if err := os.WriteFile(path, bytes, 0o600); err != nil {
			t.Fatalf("copy: %v", err)
		}
		db, err := sqlitedb.Open(path, Schema, Version, Steps)
		if err != nil {
			t.Fatalf("carry up: %v", err)
		}
		defer db.Close()
		s := New(db)
		got := map[string]string{}
		for _, list := range [][2]string{{"svc", "a.b."}, {"svc", "x."}, {"svc", "a."}, {"svc", ""}, {"other", "a.b."}} {
			tag, err := s.ListTag(context.Background(), list[0], list[1])
			if err != nil {
				t.Fatalf("ListTag %v: %v", list, err)
			}
			got[list[0]+"/"+list[1]] = tag
		}
		return got
	}
	first, second := tags("one.db"), tags("two.db")
	for _, held := range []string{"svc/a.b.", "svc/x.", "other/a.b."} {
		if first[held] == "" {
			t.Errorf("list %s has no tag after the step", held)
		}
		if first[held] == second[held] {
			t.Errorf("list %s has the same tag after two step-ups: %q", held, first[held])
		}
	}
	if first["svc/a.b."] == first["other/a.b."] || first["svc/a.b."] == first["svc/x."] {
		t.Errorf("two lists share a tag: %v", first)
	}
	for _, none := range []string{"svc/a.", "svc/"} {
		if first[none] != "" {
			t.Errorf("list %s holds no record but has tag %q", none, first[none])
		}
	}
}
