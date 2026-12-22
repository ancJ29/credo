// Package store is the SQL: services and their hashed keys, and records by key.
package store

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"database/sql"
	_ "embed"
	"encoding/hex"
	"encoding/json"
	"errors"
	"path/filepath"
	"strings"
	"sync/atomic"
	"syscall"
	"time"
	"unicode/utf8"

	"github.com/oklog/ulid/v2"
)

// Schema is the database's one shape; sqlitedb.Open applies it to a new file and stamps it at
// Version. A change to schema.sql raises Version and carries a file at the old one to it.
//
//go:embed schema.sql
var Schema string

// Version is the user_version a file holds once Schema is applied.
const Version = 4

// Steps carries a file one version up: Steps[n] is the SQL that takes a file at version n to n+1,
// applied by sqlitedb.Open in the order of the versions, in one transaction with the stamp.
var Steps = map[int]string{
	1: `CREATE TABLE list_tags (
  service_code TEXT NOT NULL,
  prefix       TEXT NOT NULL,
  tag          TEXT NOT NULL,
  PRIMARY KEY (service_code, prefix)
) STRICT;
-- A list that holds a record gets a fresh random tag, as renewTag gives one: a copy held at ""
-- would otherwise answer "no change" over records the list now holds. A key's list is up to and
-- with its last dot: rtrim strips from the end every character the key has but the dot.
INSERT INTO list_tags (service_code, prefix, tag)
SELECT service_code, prefix, lower(hex(randomblob(16)))
FROM (SELECT DISTINCT service_code, rtrim(key, replace(key, '.', '')) AS prefix FROM records)
WHERE prefix != '';`,
	2: `CREATE TABLE records_tagged (
  service_code TEXT NOT NULL,
  key          TEXT NOT NULL,
  tag          TEXT NOT NULL,
  data         TEXT NOT NULL,
  PRIMARY KEY (service_code, key)
) STRICT;
-- Every tag, a record's and a list's, becomes random text of a ulid's shape, as newTag's are.
INSERT INTO records_tagged (service_code, key, tag, data)
SELECT service_code, key, '0' || substr(hex(randomblob(13)), 2), data FROM records;
DROP TABLE records;
ALTER TABLE records_tagged RENAME TO records;
UPDATE list_tags SET tag = '0' || substr(hex(randomblob(13)), 2);`,
	3: `CREATE TABLE heartbeat (
  id INTEGER NOT NULL PRIMARY KEY CHECK (id = 1),
  at TEXT    NOT NULL
) STRICT;`,
}

var (
	ErrExists    = errors.New("the service code is already registered")
	ErrNoService = errors.New("no service under that code")
	ErrNotFound  = errors.New("no record under that key")
	ErrMoved     = errors.New("the record is not as the caller read it")
)

type Store struct {
	db *sql.DB
	// lastWrite is the unix nanoseconds of the last commit this process made, 0 before the first:
	// no table records when a row was written, so the process keeps it.
	lastWrite atomic.Int64
}

func New(db *sql.DB) *Store {
	return &Store{db: db}
}

func hash(accessKey string) string {
	sum := sha256.Sum256([]byte(accessKey))
	return hex.EncodeToString(sum[:])
}

// Register adds a service under code, or returns ErrExists.
func (s *Store) Register(ctx context.Context, code, accessKey string) error {
	return s.writeService(ctx, ErrExists, `INSERT INTO services (code, hashed_access_key) VALUES (?, ?)
		ON CONFLICT (code) DO NOTHING`, code, hash(accessKey))
}

// Rekey replaces code's key with accessKey, or returns ErrNoService. The old key is refused from
// the commit on; the service's records are untouched.
func (s *Store) Rekey(ctx context.Context, code, accessKey string) error {
	return s.writeService(ctx, ErrNoService, `UPDATE services SET hashed_access_key = ? WHERE code = ?`, hash(accessKey), code)
}

// writeService runs query on one service's row, and returns unchanged when no row changed. It and
// write are the two ways a write commits, and each notes its commit.
func (s *Store) writeService(ctx context.Context, unchanged error, query string, args ...any) error {
	res, err := s.db.ExecContext(ctx, query, args...)
	if err != nil {
		return err
	}
	// The driver's RowsAffected never fails.
	if n, _ := res.RowsAffected(); n == 0 {
		return unchanged
	}
	s.wrote()
	return nil
}

// Beat writes the heartbeat's one row at the time given, in its own commit: an idle file changes
// once a day, so the copy makes its full copy, and the status names a last write from the start.
func (s *Store) Beat(ctx context.Context, at time.Time) error {
	if _, err := s.db.ExecContext(ctx, `INSERT INTO heartbeat (id, at) VALUES (1, ?)
		ON CONFLICT (id) DO UPDATE SET at = excluded.at`, at.UTC().Format(time.RFC3339Nano)); err != nil {
		return err
	}
	s.wrote()
	return nil
}

// wrote notes a commit that has just landed.
func (s *Store) wrote() { s.lastWrite.Store(time.Now().UnixNano()) }

// LastWrite is when this process last committed a write, and false before its first.
func (s *Store) LastWrite() (time.Time, bool) {
	n := s.lastWrite.Load()
	return time.Unix(0, n), n != 0
}

// Disks is what a non-root writer can still use on the disk under the database file and on the
// system disk, the one under "/", which the records' own disk does not share on a box.
func (s *Store) Disks(ctx context.Context) (records, system uint64, err error) {
	var path string
	if err := s.db.QueryRowContext(ctx, `SELECT file FROM pragma_database_list WHERE name = 'main'`).Scan(&path); err != nil {
		return 0, 0, err
	}
	records, recordsErr := freeUnder(filepath.Dir(path))
	system, systemErr := freeUnder("/")
	return records, system, errors.Join(recordsErr, systemErr)
}

// freeUnder is what a non-root writer can still use on the disk holding dir.
func freeUnder(dir string) (uint64, error) {
	var fs syscall.Statfs_t
	if err := syscall.Statfs(dir, &fs); err != nil {
		return 0, err
	}
	return uint64(fs.Bavail) * uint64(fs.Bsize), nil
}

// newTag is the mark a write leaves on its record and on its list: a ulid, which says only that
// they are not as read before. It is random, never a count, so a file copied to another box or
// restored from its copy cannot repeat a tag a caller holds.
func newTag() string {
	return ulid.MustNew(ulid.Now(), rand.Reader).String()
}

// Precondition is what a write needs of the record it replaces: the tag the
// caller read, or Absent for none; nil writes always.
type Precondition struct {
	Tag    string
	Absent bool
}

// write runs query where the record meets p, checked in its transaction.
func (s *Store) write(ctx context.Context, code, key string, p *Precondition, query string, args ...any) error {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()

	if p != nil {
		held, err := tagOf(ctx, tx, recordTag, code, key)
		if err != nil {
			return err
		}
		// No record has an empty tag, so a tag never meets an absent record.
		if p.Absent != (held == "") || p.Tag != held {
			return ErrMoved
		}
	}
	res, err := tx.ExecContext(ctx, query, args...)
	if err != nil {
		return err
	}
	// The driver's RowsAffected never fails. A removal of nothing moves no list.
	if n, _ := res.RowsAffected(); n > 0 {
		if err := renewTag(ctx, tx, code, key); err != nil {
			return err
		}
	}
	err = tx.Commit()
	if err == nil {
		s.wrote()
	}
	return err
}

// listOf is the list a key belongs to: the key up to and with its last dot, or false for a key
// with no dot, which belongs to no list.
func listOf(key string) (string, bool) {
	i := strings.LastIndexByte(key, '.')
	if i < 0 {
		return "", false
	}
	return key[:i+1], true
}

// renewTag gives key's list a new tag in the transaction that changed a record under it.
func renewTag(ctx context.Context, tx *sql.Tx, code, key string) error {
	prefix, ok := listOf(key)
	if !ok {
		return nil
	}
	_, err := tx.ExecContext(ctx, `INSERT INTO list_tags (service_code, prefix, tag) VALUES (?, ?, ?)
		ON CONFLICT (service_code, prefix) DO UPDATE SET tag = excluded.tag`, code, prefix, newTag())
	return err
}

const (
	recordTag = `SELECT tag FROM records WHERE service_code = ? AND key = ?`
	listTag   = `SELECT tag FROM list_tags WHERE service_code = ? AND prefix = ?`
)

// tagOf is the one tag query reads, and "" where it finds no row.
func tagOf(ctx context.Context, in interface {
	QueryRowContext(context.Context, string, ...any) *sql.Row
}, query, code, name string) (string, error) {
	var tag string
	err := in.QueryRowContext(ctx, query, code, name).Scan(&tag)
	if errors.Is(err, sql.ErrNoRows) {
		return "", nil
	}
	return tag, err
}

// MaxTags bounds one read of tags: what one device holds of a company fits under it.
const MaxTags = 64

// Tags is the tag of each name, in the order of the names. A name that ends with a dot is a list,
// whose tag a write to any record whose key is that prefix and one more segment renews; any other
// is a record's key. "" is no such record, or a list no write has touched since the table began.
func (s *Store) Tags(ctx context.Context, code string, names []string) ([]string, error) {
	tags := make([]string, len(names))
	for i, name := range names {
		query := recordTag
		if strings.HasSuffix(name, ".") {
			query = listTag
		}
		tag, err := tagOf(ctx, s.db, query, code, name)
		if err != nil {
			return nil, err
		}
		tags[i] = tag
	}
	return tags, nil
}

// Admits reports whether accessKey is code's key; an unknown code admits
// nothing. The hashes compare in constant time.
func (s *Store) Admits(ctx context.Context, code, accessKey string) (bool, error) {
	var stored string
	err := s.db.QueryRowContext(ctx, `SELECT hashed_access_key FROM services WHERE code = ?`, code).Scan(&stored)
	if errors.Is(err, sql.ErrNoRows) {
		return false, nil
	}
	if err != nil {
		return false, err
	}
	return subtle.ConstantTimeCompare([]byte(hash(accessKey)), []byte(stored)) == 1, nil
}

// Get returns key's data as stored and its tag, or ErrNotFound.
func (s *Store) Get(ctx context.Context, code, key string) (data json.RawMessage, tag string, err error) {
	err = s.db.QueryRowContext(ctx, `SELECT tag, data FROM records WHERE service_code = ? AND key = ?`, code, key).Scan(&tag, (*[]byte)(&data))
	if errors.Is(err, sql.ErrNoRows) {
		return nil, "", ErrNotFound
	}
	return data, tag, err
}

// upsert writes one record whole. data goes in as a string: the column is
// STRICT TEXT, which refuses a BLOB.
const upsert = `INSERT INTO records (service_code, key, tag, data) VALUES (?, ?, ?, ?)
	ON CONFLICT (service_code, key) DO UPDATE SET tag = excluded.tag, data = excluded.data`

// Put writes key's data, replacing what was there, and returns the record's new tag: the same data
// written again has another. On an error the tag is not to be read.
func (s *Store) Put(ctx context.Context, code, key string, data json.RawMessage, p *Precondition) (string, error) {
	tag := newTag()
	return tag, s.write(ctx, code, key, p, upsert, code, key, tag, string(data))
}

// MaxWrites bounds one PutMany: a press writes a handful of records, never a collection.
const MaxWrites = 64

// Write is one record of a PutMany: its key, its data and what it needs of the record it replaces
// (nil writes always).
type Write struct {
	Key  string
	Data json.RawMessage
	If   *Precondition
}

// PutMany writes every record whole, in one transaction, and returns each record's new tag in the
// order of the writes. Every precondition is checked inside the transaction first: where any record
// is not as its write names it the result is ErrMoved and nothing is written, no record and no
// list's tag. Each list a record belongs to gets a new tag. The keys are the caller's to keep
// distinct and the count under MaxWrites. On an error the tags are not to be read.
func (s *Store) PutMany(ctx context.Context, code string, writes []Write) ([]string, error) {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback()

	for _, w := range writes {
		if w.If == nil {
			continue
		}
		held, err := tagOf(ctx, tx, recordTag, code, w.Key)
		if err != nil {
			return nil, err
		}
		if w.If.Absent != (held == "") || w.If.Tag != held {
			return nil, ErrMoved
		}
	}
	tags := make([]string, len(writes))
	for i, w := range writes {
		tags[i] = newTag()
		if _, err := tx.ExecContext(ctx, upsert, code, w.Key, tags[i], string(w.Data)); err != nil {
			return nil, err
		}
		if err := renewTag(ctx, tx, code, w.Key); err != nil {
			return nil, err
		}
	}
	err = tx.Commit()
	if err == nil {
		s.wrote()
	}
	return tags, err
}

// Remove deletes key, present or not.
func (s *Store) Remove(ctx context.Context, code, key string, p *Precondition) error {
	return s.write(ctx, code, key, p, `DELETE FROM records WHERE service_code = ? AND key = ?`, code, key)
}

// MaxList bounds one list: a caller that needs more reads it as `more` and decides, never as a
// short list.
const MaxList = 1000

// MaxListBytes bounds one list by the size of its data too, since a record can be large (a
// delivery's photo): a page ends once the next record would take its data past this, and holds
// at least one record however large.
const MaxListBytes = 4 << 20

// Listed is one record of a list: its key, its tag and its data as stored.
type Listed struct {
	Key  string
	Tag  string
	Data json.RawMessage
}

// prefixEnd is the least string above every string that starts with prefix, or "" when none is:
// the prefix with its last character raised by one. SQLite orders text by bytes, which for UTF-8
// is the order of code points, so keys from the prefix up to this bound are exactly the keys that
// start with it.
func prefixEnd(prefix string) string {
	runes := []rune(prefix)
	for i := len(runes) - 1; i >= 0; i-- {
		switch runes[i] {
		case utf8.MaxRune:
			continue
		case 0xD7FF: // the next code point is a surrogate, which no text holds
			runes[i] = 0xE000
		default:
			runes[i]++
		}
		return string(runes[:i+1])
	}
	return ""
}

// List returns the records whose key starts with prefix and is greater than after (no bound when
// after is empty), in key order, at most MaxList of them and about MaxListBytes of data (one record
// at least), and whether more are left: the next page is the same list with the last key read as its
// after. A prefix is a literal: no character in it is a pattern. On an error the records are not to
// be read.
func (s *Store) List(ctx context.Context, code, prefix, after string) (records []Listed, more bool, err error) {
	query, args := `SELECT key, tag, data FROM records WHERE service_code = ? AND key >= ?`, []any{code, prefix}
	if after != "" {
		query, args = query+` AND key > ?`, append(args, after)
	}
	if end := prefixEnd(prefix); end != "" {
		query, args = query+` AND key < ?`, append(args, end)
	}
	rows, err := s.db.QueryContext(ctx, query+` ORDER BY key LIMIT ?`, append(args, MaxList+1)...)
	if err != nil {
		return nil, false, err
	}
	defer rows.Close()
	records = []Listed{}
	// A TEXT column scanned into a string cannot fail, and rows.Err is the cursor's; both are joined
	// into the one error a caller reads before it reads the records.
	var failed error
	size := 0
	for rows.Next() {
		var key, tag, data string
		failed = errors.Join(failed, rows.Scan(&key, &tag, &data))
		if len(records) == MaxList || (len(records) > 0 && size+len(data) > MaxListBytes) {
			more = true
			break
		}
		size += len(data)
		records = append(records, Listed{Key: key, Tag: tag, Data: json.RawMessage(data)})
	}
	failed = errors.Join(failed, rows.Err())
	return records, more, failed
}
