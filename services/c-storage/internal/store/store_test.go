package store

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"sync"
	"testing"
	"time"

	"credo/c-storage/internal/sqlitedb"

	"github.com/oklog/ulid/v2"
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

// put writes key's data whatever is there, and returns the record's new tag.
func put(t *testing.T, s *Store, code, key, data string) string {
	t.Helper()
	tag, err := s.Put(context.Background(), code, key, json.RawMessage(data), nil)
	if err != nil {
		t.Fatalf("put %s: %v", key, err)
	}
	return tag
}

// tagNamed is the tag of one name: a record's key, or a list's prefix.
func tagNamed(t *testing.T, s *Store, code, name string) string {
	t.Helper()
	tags, err := s.Tags(context.Background(), code, []string{name})
	if err != nil || len(tags) != 1 {
		t.Fatalf("tags of %q = %v, %v; want one", name, tags, err)
	}
	return tags[0]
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
			_, err := s.Put(context.Background(), "svc", "k", json.RawMessage(fmt.Sprintf(`{"by":%d}`, i)), &Precondition{Absent: true})
			errs <- err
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

// Writers who read one tag all write over it: one lands, and the record is under the tag its put
// returned; each other is refused, and may read again.
func TestOfWritesNamingOneTagOneLands(t *testing.T) {
	s := open(t)
	read := put(t, s, "svc", "k", `{}`)
	const n = 16
	var wg sync.WaitGroup
	landed := make(chan string, n)
	for i := range n {
		wg.Go(func() {
			tag, err := s.Put(context.Background(), "svc", "k", json.RawMessage(fmt.Sprintf(`{"by":%d}`, i)), &Precondition{Tag: read})
			if err == nil {
				landed <- tag
			} else if !errors.Is(err, ErrMoved) {
				t.Errorf("put: %v", err)
			}
		})
	}
	wg.Wait()
	close(landed)
	if len(landed) != 1 {
		t.Fatalf("%d of %d writes over one tag landed, want 1", len(landed), n)
	}
	if tag := <-landed; tag != tagNamed(t, s, "svc", "k") {
		t.Errorf("the record is at %q, its put returned %q", tagNamed(t, s, "svc", "k"), tag)
	}
}

// A conditional write that cannot begin, cannot read the tag or cannot write leaves the record as
// it was, and is never read as "moved".
func TestAConditionalWriteThatFailsChangesNothing(t *testing.T) {
	s := open(t)
	ctx := context.Background()
	tag := put(t, s, "svc", "k", `{}`)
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
	if _, now, err := s.Get(ctx, "svc", "k"); err != nil || now != tag {
		t.Fatalf("after it, the record reads at %q, %v; want %q", now, err, tag)
	}
	if _, err := s.db.Exec(`DROP TABLE records`); err != nil {
		t.Fatalf("drop: %v", err)
	}
	if err := s.Remove(ctx, "svc", "k", &Precondition{Tag: tag}); err == nil || errors.Is(err, ErrMoved) {
		t.Fatalf("a delete with no tag to read = %v, want the store's error", err)
	}
}

// A put returns the tag every read then gives, a ulid; the same data written again has another.
func TestAPutReturnsTheTagAReadGivesAndEachWriteItsOwn(t *testing.T) {
	s := open(t)
	ctx := context.Background()
	first := put(t, s, "svc", "a.1", `{"n":1}`)
	if _, err := ulid.ParseStrict(first); err != nil {
		t.Errorf("the tag %q is no ulid: %v", first, err)
	}
	data, read, err := s.Get(ctx, "svc", "a.1")
	if err != nil || read != first || string(data) != `{"n":1}` {
		t.Errorf("a read = %s at %q, %v; want the data at %q", data, read, err, first)
	}
	listed, _, err := s.List(ctx, "svc", "a.", "")
	if err != nil || len(listed) != 1 || listed[0].Tag != first {
		t.Errorf("a list = %+v, %v; want one record at %q", listed, err, first)
	}
	if named := tagNamed(t, s, "svc", "a.1"); named != first {
		t.Errorf("its tag by name = %q, want %q", named, first)
	}
	if again := put(t, s, "svc", "a.1", `{"n":1}`); again == first {
		t.Errorf("the same data written again kept the tag %q", first)
	}
}

// Many tags are read at once, in the order asked: a record's by its key, a list's by its prefix,
// "" where there is none, and none of another service's.
func TestTagsAreReadInTheOrderAsked(t *testing.T) {
	s := open(t)
	one, two := put(t, s, "svc", "a.1", `{}`), put(t, s, "svc", "b", `{}`)
	put(t, s, "other", "c.1", `{}`)
	tags, err := s.Tags(context.Background(), "svc", []string{"b", "nobody", "a.", "a.1", "c.1", "c.", "b"})
	if err != nil {
		t.Fatalf("tags: %v", err)
	}
	list := tagNamed(t, s, "svc", "a.")
	if want := []string{two, "", list, one, "", "", two}; !slices.Equal(tags, want) || list == "" || list == one {
		t.Errorf("tags = %q, want %q", tags, want)
	}
}

// A prefix is exact at the edges of the text's order: its last character may be the highest
// there is, or the one before the surrogates, which no text holds.
func TestAListHoldsExactlyTheKeysThatStartWithThePrefix(t *testing.T) {
	s := open(t)
	ctx := context.Background()
	keys := []string{"a", "ab", "ab\U0010FFFF", "ab\U0010FFFFz", "ac", "\uD7FF", "\uD7FFx", "\uE000", "\U0010FFFF", "\U0010FFFFa"}
	for _, key := range keys {
		put(t, s, "svc", key, `{}`)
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
	sized := func(key string, size int) {
		t.Helper()
		put(t, s, "svc", key, `{"p":"`+strings.Repeat("x", size)+`"}`)
	}
	keysOf := func(listed []Listed) string {
		var keys []string
		for _, l := range listed {
			keys = append(keys, l.Key)
		}
		return strings.Join(keys, "|")
	}
	for _, key := range []string{"a.1", "a.2", "a.3"} {
		sized(key, 3<<19) // 1.5 MiB each
	}
	listed, more, err := s.List(ctx, "svc", "a.", "")
	if err != nil || !more || keysOf(listed) != "a.1|a.2" {
		t.Fatalf("three of 1.5 MiB: %q, more %v, %v; want a.1|a.2 and more", keysOf(listed), more, err)
	}
	listed, more, err = s.List(ctx, "svc", "a.", "a.2")
	if err != nil || more || keysOf(listed) != "a.3" {
		t.Fatalf("the page after: %q, more %v, %v; want a.3 and no more", keysOf(listed), more, err)
	}
	sized("b.1", MaxListBytes+1)
	sized("b.2", 10)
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

func TestTheDisksOfAClosedStoreAreAnError(t *testing.T) {
	db, err := sqlitedb.Open(filepath.Join(t.TempDir(), "c-storage.db"), Schema, Version, Steps)
	if err != nil {
		t.Fatalf("open: %v", err)
	}
	s := New(db)
	if records, system, err := s.Disks(context.Background()); err != nil || records == 0 || system == 0 {
		t.Fatalf("disks of an open store = %d, %d, %v, want two numbers", records, system, err)
	}
	db.Close()
	if _, _, err := s.Disks(context.Background()); err == nil {
		t.Fatal("disks of a closed store succeeded")
	}
}

func TestADiskThatIsNotThereIsAnError(t *testing.T) {
	if _, err := freeUnder(filepath.Join(t.TempDir(), "no-such-folder")); err == nil {
		t.Fatal("free bytes under a folder that is not there succeeded")
	}
}

// A write renews its list's tag, with a fresh random one each time, and a read does not; a list
// no write has touched has none.
func TestAWriteRenewsItsListsTagAndAReadDoesNot(t *testing.T) {
	s := open(t)
	ctx := context.Background()
	const list = "t.1.employee."
	if got := tagNamed(t, s, "svc", list); got != "" {
		t.Fatalf("a list never written = %q, want an empty tag", got)
	}
	put(t, s, "svc", "t.1.employee.a", `{}`)
	first := tagNamed(t, s, "svc", list)
	if _, err := ulid.ParseStrict(first); err != nil {
		t.Fatalf("the tag %q is no ulid: %v", first, err)
	}
	_, _, _ = s.Get(ctx, "svc", "t.1.employee.a")
	_, _, _ = s.List(ctx, "svc", list, "")
	if got := tagNamed(t, s, "svc", list); got != first {
		t.Errorf("a read moved the tag: %q then %q", first, got)
	}
	// The same data again is still a write: the tag moves.
	put(t, s, "svc", "t.1.employee.a", `{}`)
	second := tagNamed(t, s, "svc", list)
	if second == first {
		t.Errorf("a write left the tag at %q", first)
	}
	if err := s.Remove(ctx, "svc", "t.1.employee.a", nil); err != nil {
		t.Fatalf("remove: %v", err)
	}
	if got := tagNamed(t, s, "svc", list); got == second || got == "" {
		t.Errorf("a removal left the tag %q, was %q", got, second)
	}
}

// A write refused for a moved tag, a removal of nothing, a write under another list, a write to a
// service of another code and a key with no dot leave the list's tag where it was.
func TestOnlyAChangeUnderTheListMovesItsTag(t *testing.T) {
	s := open(t)
	ctx := context.Background()
	stale := put(t, s, "svc", "t.1.employee.a", `{}`)
	put(t, s, "svc", "t.1.employee.a", `{}`)
	was := tagNamed(t, s, "svc", "t.1.employee.")
	if _, err := s.Put(ctx, "svc", "t.1.employee.a", json.RawMessage(`{"n":1}`), &Precondition{Tag: stale}); !errors.Is(err, ErrMoved) {
		t.Fatalf("a stale write = %v, want ErrMoved", err)
	}
	if err := s.Remove(ctx, "svc", "t.1.employee.nobody", nil); err != nil {
		t.Fatalf("remove of nothing: %v", err)
	}
	for _, other := range []struct{ code, key string }{
		{"svc", "t.1.employee-photo.a"}, {"svc", "t.1.user.a"}, {"other", "t.1.employee.a"}, {"svc", "nodot"},
	} {
		put(t, s, other.code, other.key, `{}`)
	}
	if got := tagNamed(t, s, "svc", "t.1.employee."); got != was {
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
	if _, err := s.Put(ctx, "svc", "t.a", json.RawMessage(`{}`), nil); err == nil {
		t.Error("a write that could not renew its tag succeeded")
	}
	if _, _, err := s.Get(ctx, "svc", "t.a"); !errors.Is(err, ErrNotFound) {
		t.Errorf("after it the record reads %v, want ErrNotFound", err)
	}
	if _, err := s.Tags(ctx, "svc", []string{"t."}); err == nil {
		t.Error("a tag read without its table succeeded")
	}
}

// schemaOne and schemaTwo are the files' shapes before today's, as the binaries of the time made them.
const (
	schemaOne = `CREATE TABLE services (code TEXT NOT NULL PRIMARY KEY, hashed_access_key TEXT NOT NULL) STRICT;
CREATE TABLE records (
  service_code TEXT NOT NULL, key TEXT NOT NULL, data TEXT NOT NULL, PRIMARY KEY (service_code, key)
) STRICT;`
	schemaTwo = schemaOne + `
CREATE TABLE list_tags (
  service_code TEXT NOT NULL, prefix TEXT NOT NULL, tag TEXT NOT NULL, PRIMARY KEY (service_code, prefix)
) STRICT;`
)

// older makes a file of an older version holding rows, and returns its path.
func older(t *testing.T, version int, schema, rows string) string {
	t.Helper()
	path := filepath.Join(t.TempDir(), "c-storage.db")
	db, err := sqlitedb.Open(path, schema, version, nil)
	if err != nil {
		t.Fatalf("open v%d: %v", version, err)
	}
	defer db.Close()
	if _, err := db.Exec(rows); err != nil {
		t.Fatalf("seed: %v", err)
	}
	return path
}

// carried opens path as this binary does, and closes it with the test.
func carried(t *testing.T, path string) *Store {
	t.Helper()
	db, err := sqlitedb.Open(path, Schema, Version, Steps)
	if err != nil {
		t.Fatalf("carry up: %v", err)
	}
	t.Cleanup(func() { db.Close() })
	return New(db)
}

// A file at each older version, carried up by Steps, holds the tables a new file holds, column for
// column, and its records, each at a tag a write can name.
func TestAnOlderFileOpensWithItsRecordsInTodaysShape(t *testing.T) {
	ctx := context.Background()
	shape := func(s *Store, table string) (columns string) {
		t.Helper()
		if err := s.db.QueryRow(`SELECT coalesce(group_concat(name || ' ' || type || ' ' || pk, ','), '')
			FROM (SELECT * FROM pragma_table_info(?) ORDER BY cid)`, table).Scan(&columns); err != nil || columns == "" {
			t.Fatalf("the columns of %s = %q, %v", table, columns, err)
		}
		return columns
	}
	fresh := open(t)
	const rows = `INSERT INTO records (service_code, key, data) VALUES ('svc', 'a.1', '{"n":1}'), ('svc', 'a.2', '{"n":1}');`
	for version, path := range map[int]string{
		1: older(t, 1, schemaOne, rows),
		2: older(t, 2, schemaTwo, rows+`INSERT INTO list_tags VALUES ('svc', 'a.', 'the-list-tag-of-version-2');`),
	} {
		s := carried(t, path)
		for _, table := range []string{"services", "records", "list_tags"} {
			if got, want := shape(s, table), shape(fresh, table); got != want {
				t.Errorf("from version %d, %s = %q, a new file's = %q", version, table, got, want)
			}
		}
		data, one, err := s.Get(ctx, "svc", "a.1")
		if err != nil || string(data) != `{"n":1}` {
			t.Errorf("from version %d, the record reads %s, %v", version, data, err)
		}
		two, list := tagNamed(t, s, "svc", "a.2"), tagNamed(t, s, "svc", "a.")
		for _, tag := range []string{one, two, list} {
			if _, err := ulid.ParseStrict(tag); err != nil {
				t.Errorf("from version %d, the tag %q is no ulid: %v", version, tag, err)
			}
		}
		if one == two {
			t.Errorf("from version %d, two records share the tag %q", version, one)
		}
		if _, err := s.Put(ctx, "svc", "a.1", json.RawMessage(`{"n":2}`), &Precondition{Tag: one}); err != nil {
			t.Errorf("from version %d, a write over the step's tag: %v", version, err)
		}
	}
}

// A file a later binary stamped is refused by this one.
func TestAFileOfALaterVersionIsRefused(t *testing.T) {
	path := older(t, Version, Schema, fmt.Sprintf(`PRAGMA user_version = %d`, Version+1))
	if db, err := sqlitedb.Open(path, Schema, Version, Steps); err == nil {
		db.Close()
		t.Errorf("a file at version %d opened", Version+1)
	}
}

// A file carried up from version 1 gives each list that holds a record a fresh tag, so a copy held
// at "" cannot answer "no change" over its records: a key's list is up to its last dot, a key
// with no dot has none, and two step-ups of one file give different tags.
func TestAVersionOneFileStepsUpWithAFreshTagForEachListItHolds(t *testing.T) {
	seed := older(t, 1, schemaOne, `INSERT INTO records (service_code, key, data) VALUES
		('svc', 'a.b.c', '{}'), ('svc', 'a.b.d', '{}'), ('svc', 'x.y', '{}'), ('svc', 'nodot', '{}'), ('other', 'a.b.c', '{}')`)
	bytes, err := os.ReadFile(seed)
	if err != nil {
		t.Fatalf("read the seed: %v", err)
	}
	tags := func() map[string]string {
		path := filepath.Join(t.TempDir(), "copy.db")
		if err := os.WriteFile(path, bytes, 0o600); err != nil {
			t.Fatalf("copy: %v", err)
		}
		s := carried(t, path)
		got := map[string]string{}
		for _, list := range [][2]string{{"svc", "a.b."}, {"svc", "x."}, {"svc", "a."}, {"other", "a.b."}} {
			got[list[0]+"/"+list[1]] = tagNamed(t, s, list[0], list[1])
		}
		return got
	}
	first, second := tags(), tags()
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
	if first["svc/a."] != "" {
		t.Errorf("list svc/a. holds no record but has tag %q", first["svc/a."])
	}
}

func twoWrites(oIf, dIf *Precondition) []Write {
	return []Write{
		{Key: "o.1", Data: json.RawMessage(`{"n":2}`), If: oIf},
		{Key: "d.1", Data: json.RawMessage(`{"n":2}`), If: dIf},
	}
}

// C1: every record lands under its own tag, each list's tag is renewed, and the tags come in the
// order of the writes.
func TestPutManyWritesEveryRecordAndRenewsEachListsTag(t *testing.T) {
	s := open(t)
	ctx := context.Background()
	read := put(t, s, "svc", "o.1", `{"n":1}`)
	oList, dList := tagNamed(t, s, "svc", "o."), tagNamed(t, s, "svc", "d.")
	tags, err := s.PutMany(ctx, "svc", twoWrites(&Precondition{Tag: read}, &Precondition{Absent: true}))
	if err != nil || len(tags) != 2 {
		t.Fatalf("PutMany = %v, %v; want two tags", tags, err)
	}
	for i, key := range []string{"o.1", "d.1"} {
		data, tag, err := s.Get(ctx, "svc", key)
		if err != nil || tag != tags[i] || string(data) != `{"n":2}` {
			t.Errorf("%s reads %s at %q, %v; want {\"n\":2} at %q", key, data, tag, err, tags[i])
		}
	}
	if tagNamed(t, s, "svc", "o.") == oList || tagNamed(t, s, "svc", "d.") == dList {
		t.Error("a list's tag was not renewed")
	}
	if _, ok := s.LastWrite(); !ok {
		t.Error("the commit was not noted")
	}
	// A write with no precondition lands over whatever is there.
	if _, err := s.PutMany(ctx, "svc", twoWrites(nil, nil)); err != nil {
		t.Errorf("PutMany with no preconditions = %v", err)
	}
}

// C1: one record moved since its read, whichever it is, writes none of them.
func TestPutManyWithOneRecordMovedWritesNone(t *testing.T) {
	ctx := context.Background()
	cases := map[string]func(t *testing.T, s *Store) []Write{
		"the first is stale": func(t *testing.T, s *Store) []Write {
			put(t, s, "svc", "o.1", `{"n":1}`)
			return twoWrites(&Precondition{Tag: "0000000000ABCDEFGHJKMNPQRS"}, &Precondition{Absent: true})
		},
		"the last is there when none was": func(t *testing.T, s *Store) []Write {
			read := put(t, s, "svc", "o.1", `{"n":1}`)
			put(t, s, "svc", "d.1", `{"n":1}`)
			return twoWrites(&Precondition{Tag: read}, &Precondition{Absent: true})
		},
		"a tag meets an absent record": func(t *testing.T, s *Store) []Write {
			return twoWrites(&Precondition{Tag: "0000000000ABCDEFGHJKMNPQRS"}, nil)
		},
	}
	for name, setup := range cases {
		t.Run(name, func(t *testing.T) {
			s := open(t)
			writes := setup(t, s)
			before := map[string]string{}
			for _, name := range []string{"o.1", "d.1", "o.", "d."} {
				before[name] = tagNamed(t, s, "svc", name)
			}
			if _, err := s.PutMany(ctx, "svc", writes); !errors.Is(err, ErrMoved) {
				t.Fatalf("PutMany = %v, want ErrMoved", err)
			}
			for name, tag := range before {
				if got := tagNamed(t, s, "svc", name); got != tag {
					t.Errorf("%s moved from %q to %q though nothing was written", name, tag, got)
				}
			}
		})
	}
}

// A call that cannot begin, or whose write the file refuses, is the store's error, never "moved",
// and leaves the first record as it was.
func TestPutManyThatFailsChangesNothing(t *testing.T) {
	s := open(t)
	ctx := context.Background()
	gone, cancel := context.WithCancel(ctx)
	cancel()
	if _, err := s.PutMany(gone, "svc", twoWrites(nil, nil)); err == nil {
		t.Fatal("a call under a cancelled context succeeded")
	}
	if _, err := s.db.Exec(`CREATE TRIGGER refuse BEFORE INSERT ON records WHEN NEW.key = 'd.1' BEGIN SELECT RAISE(ABORT, 'refused'); END`); err != nil {
		t.Fatalf("trigger: %v", err)
	}
	if _, err := s.PutMany(ctx, "svc", twoWrites(nil, nil)); err == nil || errors.Is(err, ErrMoved) {
		t.Fatalf("a refused write = %v, want the store's error", err)
	}
	if _, _, err := s.Get(ctx, "svc", "o.1"); !errors.Is(err, ErrNotFound) {
		t.Errorf("the first record of a failed call reads %v, want none", err)
	}
	if _, err := s.db.Exec(`DROP TRIGGER refuse; DROP TABLE list_tags`); err != nil {
		t.Fatalf("drop: %v", err)
	}
	if _, err := s.PutMany(ctx, "svc", twoWrites(nil, nil)); err == nil {
		t.Error("a call whose list tag cannot be stored succeeded")
	}
	if _, err := s.db.Exec(`DROP TABLE records`); err != nil {
		t.Fatalf("drop: %v", err)
	}
	if _, err := s.PutMany(ctx, "svc", twoWrites(&Precondition{Absent: true}, nil)); err == nil || errors.Is(err, ErrMoved) {
		t.Errorf("a call with no tag to read = %v, want the store's error", err)
	}
}

// The heartbeat is one row of a table of its own, rewritten at each beat, and a commit the status
// names; no record and no list shows it.
func TestBeatWritesOneRowEachTimeAndNotesTheCommit(t *testing.T) {
	s := open(t)
	ctx := context.Background()
	if _, ok := s.LastWrite(); ok {
		t.Fatal("a new store names a last write before any commit")
	}
	day := time.Date(2026, 12, 22, 7, 0, 0, 0, time.UTC)
	for i := range 3 {
		at := day.Add(time.Duration(i) * 24 * time.Hour)
		if err := s.Beat(ctx, at); err != nil {
			t.Fatalf("Beat %d: %v", i, err)
		}
		var rows int
		var got string
		if err := s.db.QueryRow(`SELECT count(*), max(at) FROM heartbeat`).Scan(&rows, &got); err != nil || rows != 1 || got != at.Format(time.RFC3339Nano) {
			t.Errorf("after beat %d: %d rows, at %q, %v; want one row at %s", i, rows, got, err, at.Format(time.RFC3339Nano))
		}
		if _, ok := s.LastWrite(); !ok {
			t.Errorf("beat %d was not noted as a commit", i)
		}
	}
	var records int
	if err := s.db.QueryRow(`SELECT (SELECT count(*) FROM records) + (SELECT count(*) FROM list_tags)`).Scan(&records); err != nil || records != 0 {
		t.Errorf("the heartbeat left %d records or lists, %v; want none", records, err)
	}
	if _, _, err := s.Get(ctx, "svc", "heartbeat"); !errors.Is(err, ErrNotFound) {
		t.Errorf("a record named heartbeat reads %v, want ErrNotFound", err)
	}
}

func TestBeatFailsWhereItsTableIsGone(t *testing.T) {
	s := open(t)
	if _, err := s.db.Exec(`DROP TABLE heartbeat`); err != nil {
		t.Fatalf("drop: %v", err)
	}
	if err := s.Beat(context.Background(), time.Now()); err == nil {
		t.Error("Beat without its table succeeded")
	}
	if _, ok := s.LastWrite(); ok {
		t.Error("a failed beat was noted as a commit")
	}
}

// A file at version 3, the records' own, is carried to 4 with the heartbeat's table, its records kept.
func TestAVersionThreeFileStepsUpWithTheHeartbeatTable(t *testing.T) {
	path := older(t, 3, `CREATE TABLE services (code TEXT NOT NULL PRIMARY KEY, hashed_access_key TEXT NOT NULL) STRICT;
CREATE TABLE records (service_code TEXT NOT NULL, key TEXT NOT NULL, tag TEXT NOT NULL, data TEXT NOT NULL, PRIMARY KEY (service_code, key)) STRICT;
CREATE TABLE list_tags (service_code TEXT NOT NULL, prefix TEXT NOT NULL, tag TEXT NOT NULL, PRIMARY KEY (service_code, prefix)) STRICT;`,
		`INSERT INTO records VALUES ('svc', 'a.1', '01ARZ3NDEKTSV4RRFFQ69G5FAV', '{"n":1}');`)
	s := carried(t, path)
	data, _, err := s.Get(context.Background(), "svc", "a.1")
	if err != nil || string(data) != `{"n":1}` {
		t.Errorf("the record reads %s, %v", data, err)
	}
	if err := s.Beat(context.Background(), time.Now()); err != nil {
		t.Errorf("Beat on a carried file: %v", err)
	}
}
