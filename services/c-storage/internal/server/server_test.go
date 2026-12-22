package server

import (
	"context"
	"database/sql"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"net/url"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"testing"
	"time"

	"credo/c-storage/internal/auth"
	"credo/c-storage/internal/sqlitedb"
	"credo/c-storage/internal/store"
)

const (
	internalKey = "internal-key"
	adminKey    = "admin-key"
	accessKey   = "svc-access-key"
	wrongKey    = "not-the-key"
)

// keys is what a request carries: none in the zero value, every one valid in
// allKeys.
type keys struct{ internal, admin, access string }

var allKeys = keys{internalKey, adminKey, accessKey}

// build is the real wiring over a fresh file holding one service, "svc".
func build(t *testing.T) (*Server, *sql.DB) {
	t.Helper()
	db, err := sqlitedb.Open(filepath.Join(t.TempDir(), "c-storage.db"), store.Schema, store.Version, store.Steps)
	if err != nil {
		t.Fatalf("open: %v", err)
	}
	t.Cleanup(func() { db.Close() })
	st := store.New(db)
	if err := st.Register(context.Background(), "svc", accessKey); err != nil {
		t.Fatalf("register: %v", err)
	}
	return Build(internalKey, adminKey, st), db
}

func request(method, path, body string, k keys) *http.Request {
	var r *http.Request
	if body == "" {
		r = httptest.NewRequest(method, path, nil)
	} else {
		r = httptest.NewRequest(method, path, strings.NewReader(body))
		r.Header.Set("Content-Type", "application/json")
	}
	for name, v := range map[string]string{auth.InternalHeader: k.internal, auth.SuperAdminHeader: k.admin, AccessKeyHeader: k.access} {
		if v != "" {
			r.Header.Set(name, v)
		}
	}
	return r
}

func serve(s *Server, r *http.Request) *httptest.ResponseRecorder {
	w := httptest.NewRecorder()
	s.Handler().ServeHTTP(w, r)
	return w
}

// call sends one request with every key and fails unless it answers want.
func call(t *testing.T, s *Server, method, path, body string, want int) string {
	t.Helper()
	res := serve(s, request(method, path, body, allKeys))
	if res.Code != want {
		t.Fatalf("%s %s = %d %s, want %d", method, path, res.Code, res.Body, want)
	}
	return strings.TrimSpace(res.Body.String())
}

// route is one request a caller sends. everyRoute is every route the process
// serves: TestEveryRegisteredRouteIsListed fails when Build registers a
// pattern no entry reaches, so the gate tests cannot silently miss one.
type route struct {
	method, path, body string
	record             bool
}

var everyRoute = []route{
	{"GET", "/api/records/svc/k", "", true},
	{"POST", "/api/records/svc", `{"key":"k","data":{}}`, true},
	{"DELETE", "/api/records/svc/k", "", true},
	{"GET", "/api/records/svc?prefix=k", "", true},
	{"GET", "/api/tags/svc?of=k&of=k.", "", true},
	{"POST", "/api/writes/svc", `{"writes":[{"key":"w","data":{},"ifTag":null}]}`, true},
	{"POST", "/api/services/register", `{"code":"new","accessKey":"k"}`, false},
	{"POST", "/api/services/rekey", `{"code":"new","accessKey":"k2"}`, false},
	{"GET", statusPath, "", false},
}

const statusPath = "/api/status"

func (rt route) String() string { return rt.method + " " + rt.path }

func (rt route) send(s *Server, k keys) int {
	return serve(s, request(rt.method, rt.path, rt.body, k)).Code
}

// The gate for "only the consumed crosses": a pattern Build registers that no
// route above reaches is a route no gate test covers.
func TestEveryRegisteredRouteIsListed(t *testing.T) {
	s, _ := build(t)
	var reached []string
	for _, rt := range everyRoute {
		_, pattern := s.mux.Handler(request(rt.method, rt.path, rt.body, allKeys))
		reached = append(reached, pattern)
	}
	for _, p := range s.patterns {
		if !slices.Contains(reached, p) {
			t.Errorf("Build registers %q, which no route in everyRoute reaches — list it, or it is unconsumed", p)
		}
	}
}

func TestEveryRouteAnswersWithItsKeys(t *testing.T) {
	s, _ := build(t)
	for _, rt := range everyRoute {
		// A read of a key nothing pushed yet answers 404 past every gate: the
		// handler's own answer.
		if got := rt.send(s, allKeys); got >= 300 && got != http.StatusNotFound {
			t.Errorf("%s with its keys = %d — the route is not wired", rt, got)
		}
	}
}

func TestEveryRouteRefusesAMissingOrWrongInternalKey(t *testing.T) {
	s, _ := build(t)
	for _, rt := range everyRoute {
		for name, key := range map[string]string{"missing": "", "wrong": wrongKey} {
			if got := rt.send(s, keys{key, adminKey, accessKey}); got != http.StatusUnauthorized {
				t.Errorf("%s with a %s internal key = %d, want 401", rt, name, got)
			}
		}
	}
}

// Every record route needs the service's key, and an unknown service is
// refused alike: no record is public, and an absent one is no 404 to a caller
// without the key.
func TestEveryRecordRouteRefusesAMissingOrWrongAccessKeyOrAnUnknownService(t *testing.T) {
	s, _ := build(t)
	for _, rt := range everyRoute {
		if !rt.record {
			continue
		}
		for name, k := range map[string]keys{
			"a missing access key": {internalKey, adminKey, ""},
			"a wrong access key":   {internalKey, adminKey, wrongKey},
		} {
			if got := rt.send(s, k); got != http.StatusForbidden {
				t.Errorf("%s with %s = %d, want 403", rt, name, got)
			}
		}
		unknown := route{rt.method, strings.Replace(rt.path, "/svc", "/nobody", 1), rt.body, true}
		if got := unknown.send(s, allKeys); got != http.StatusForbidden {
			t.Errorf("%s = %d, want 403", unknown, got)
		}
	}
}

func TestEveryServiceRouteRefusesAMissingOrWrongAdminKey(t *testing.T) {
	s, _ := build(t)
	for _, rt := range everyRoute {
		if rt.record || rt.path == statusPath {
			continue
		}
		for name, key := range map[string]string{"missing": "", "wrong": wrongKey} {
			if got := rt.send(s, keys{internalKey, key, accessKey}); got != http.StatusUnauthorized {
				t.Errorf("%s with a %s admin key = %d, want 401", rt, name, got)
			}
		}
	}
}

// Without the internal key, every path answers the same way: a 404 for an
// unknown path beside a 401 for a real one lets a caller map the surface.
func TestUnknownPathsRevealNothingWithoutTheInternalKey(t *testing.T) {
	s, _ := build(t)
	for _, path := range []string{"/api/nothing-here", "/", "/healthz", "/health/"} {
		if got := serve(s, request("GET", path, "", keys{})).Code; got != http.StatusUnauthorized {
			t.Errorf("GET %s without a key = %d, want 401", path, got)
		}
		if got := serve(s, request("GET", path, "", allKeys)).Code; got != http.StatusNotFound {
			t.Errorf("GET %s with every key = %d, want 404", path, got)
		}
	}
	if got := serve(s, request("POST", "/health", "", keys{})).Code; got != http.StatusUnauthorized {
		t.Errorf("POST /health without a key = %d, want 401", got)
	}
}

// /health is the one answer without a key, and it carries two fields: status
// and the build it runs, a commit's sha when `make box` stamped it, "dev" when
// not. An unauthenticated body is where an environment leaks, so no third.
func TestHealthNamesTheBuild(t *testing.T) {
	s, _ := build(t)
	get := func() string {
		res := serve(s, request("GET", "/health", "", keys{}))
		if res.Code != http.StatusOK {
			t.Fatalf("GET /health = %d %s", res.Code, res.Body)
		}
		return strings.TrimSpace(res.Body.String())
	}
	if got, want := get(), `{"status":"OK","buildVersion":"dev"}`; got != want {
		t.Errorf("unstamped: GET /health = %s, want %s", got, want)
	}
	stamped := BuildVersion
	t.Cleanup(func() { BuildVersion = stamped })
	BuildVersion = "0123456789abcdef0123456789abcdef01234567"
	if got, want := get(), `{"status":"OK","buildVersion":"0123456789abcdef0123456789abcdef01234567"}`; got != want {
		t.Errorf("stamped: GET /health = %s, want %s", got, want)
	}
}

// This service answers no 405: it would confirm that a route exists. The cost,
// priced and accepted: a wrong verb on a real route reads as 404.
func TestThisServiceNeverAnswers405(t *testing.T) {
	s, _ := build(t)
	for _, rt := range everyRoute {
		for _, method := range []string{"PUT", "PATCH", "HEAD", "OPTIONS"} {
			if got := serve(s, request(method, rt.path, "", allKeys)).Code; got == http.StatusMethodNotAllowed {
				t.Errorf("%s %s = 405 — it tells a caller the route exists", method, rt.path)
			}
		}
	}
}

// push writes one record and returns the tag its answer holds, and nothing beside.
func push(t *testing.T, s *Server, body string) string {
	t.Helper()
	answer := call(t, s, "POST", "/api/records/svc", body, http.StatusCreated)
	var got struct{ Tag string }
	if err := json.Unmarshal([]byte(answer), &got); err != nil || got.Tag == "" || answer != `{"tag":"`+got.Tag+`"}` {
		t.Fatalf("a push answers %s, want its tag alone (%v)", answer, err)
	}
	return got.Tag
}

// read is a record's answer: its data as stored, then its tag.
func read(data, tag string) string {
	return `{"record":{"data":` + data + `,"tag":"` + tag + `"}}`
}

func TestARecordReadsBackAsPushedAtTheTagThePushAnswered(t *testing.T) {
	s, _ := build(t)
	call(t, s, "GET", "/api/records/svc/k", "", http.StatusNotFound)
	// A field no rule reads decodes into nothing.
	tag := push(t, s, `{"key":"k","data":{"a":[1,"x"]},"isPrivate":false,"description":"d"}`)
	if got := call(t, s, "GET", "/api/records/svc/k", "", http.StatusOK); got != read(`{"a":[1,"x"]}`, tag) {
		t.Fatalf("read = %s", got)
	}
	tag = push(t, s, `{"key":"k"}`)
	if got := call(t, s, "GET", "/api/records/svc/k", "", http.StatusOK); got != read(`{}`, tag) {
		t.Fatalf("a push without data reads %s, want {} as its data", got)
	}
	call(t, s, "DELETE", "/api/records/svc/k", "", http.StatusNoContent)
	call(t, s, "DELETE", "/api/records/svc/k", "", http.StatusNoContent)
	call(t, s, "GET", "/api/records/svc/k", "", http.StatusNotFound)
}

// staleTag is a tag no write here makes: its time is the first millisecond of 1970.
const staleTag = "0000000000ABCDEFGHJKMNPQRS"

// with sends a request that carries a precondition, and answers its status.
func with(s *Server, method, path, body string, headers ...[2]string) int {
	r := request(method, path, body, allKeys)
	for _, h := range headers {
		r.Header.Add(h[0], h[1])
	}
	return serve(s, r).Code
}

// A write honours its precondition or refuses it, on every write route: one
// ignored would run unconditional, the lost write the tag exists to stop. A tag of another shape,
// the 64 hex digits of before included, can be no record's.
func TestNoWriteIgnoresAPrecondition(t *testing.T) {
	stale := [2]string{"If-Match", staleTag}
	unreadable := [][][2]string{
		{{"If-None-Match", "abc"}},
		{{"If-Match", "*"}},
		{{"If-Match", "abc"}},
		{{"If-Match", strings.Repeat("0", 64)}},
		{{"If-Match", strings.ToLower(staleTag)}},
		{stale, {"If-None-Match", "*"}},
		{{"If-Match", ""}},
		{{"If-None-Match", ""}},
		{stale, stale},
		{{"If-None-Match", "*"}, {"If-None-Match", "*"}},
	}
	readable := [][][2]string{{stale}, {{"If-None-Match", "*"}}}
	for _, rt := range everyRoute {
		if rt.method == "GET" {
			continue
		}
		honours := rt.method == "DELETE" || rt.path == "/api/records/svc"
		cases := unreadable
		if !honours {
			cases = append(slices.Clone(unreadable), readable...)
		}
		for _, headers := range cases {
			s, _ := build(t)
			tag := push(t, s, `{"key":"k","data":{"n":1}}`)
			if got := with(s, rt.method, rt.path, rt.body, headers...); got != http.StatusBadRequest {
				t.Errorf("%s with %v = %d, want 400", rt, headers, got)
			}
			if got := call(t, s, "GET", "/api/records/svc/k", "", http.StatusOK); got != read(`{"n":1}`, tag) {
				t.Errorf("%s with %v changed the record: %s", rt, headers, got)
			}
		}
	}
}

// Two callers who read the same record each write what they saw: the later
// write must be refused, or the earlier one is lost without a word.
func TestAWriteNamingAMovedRecordIsRefused(t *testing.T) {
	s, _ := build(t)
	tag := push(t, s, `{"key":"k","data":{"n":1}}`)
	put := `{"key":"k","data":{"n":2}}`
	stale := [2]string{"If-Match", staleTag}

	if got := with(s, "POST", "/api/records/svc", put, stale); got != http.StatusPreconditionFailed {
		t.Errorf("a push naming a stale tag = %d, want 412", got)
	}
	if got := with(s, "POST", "/api/records/svc", put, [2]string{"If-None-Match", "*"}); got != http.StatusPreconditionFailed {
		t.Errorf("a push naming no record, over one = %d, want 412", got)
	}
	if got := with(s, "DELETE", "/api/records/svc/k", "", stale); got != http.StatusPreconditionFailed {
		t.Errorf("a remove naming a stale tag = %d, want 412", got)
	}
	if got := call(t, s, "GET", "/api/records/svc/k", "", http.StatusOK); !strings.Contains(got, `"n":1`) {
		t.Errorf("a refused write changed the record: %s", got)
	}
	if got := with(s, "POST", "/api/records/svc", put, [2]string{"If-Match", tag}); got != http.StatusCreated {
		t.Errorf("a push naming the current tag = %d, want 201", got)
	}
	if got := with(s, "POST", "/api/records/svc", `{"key":"new","data":{}}`, [2]string{"If-None-Match", "*"}); got != http.StatusCreated {
		t.Errorf("a push naming no record, over none = %d, want 201", got)
	}

	// A tag never meets an absent record: the one the push answered, and the
	// record gone since.
	call(t, s, "DELETE", "/api/records/svc/k", "", http.StatusNoContent)
	earlier := [2]string{"If-Match", tag}
	if got := with(s, "POST", "/api/records/svc", put, earlier); got != http.StatusPreconditionFailed {
		t.Errorf("a push naming a tag, over no record = %d, want 412", got)
	}
	if got := with(s, "DELETE", "/api/records/svc/k", "", earlier); got != http.StatusPreconditionFailed {
		t.Errorf("a remove naming a tag, over no record = %d, want 412", got)
	}
	call(t, s, "GET", "/api/records/svc/k", "", http.StatusNotFound)
}

// seed writes records straight into the file, as the keys name them, under one service.
func seed(t *testing.T, db *sql.DB, service string, keys ...string) {
	t.Helper()
	for _, key := range keys {
		if _, err := db.Exec(`INSERT INTO records (service_code, key, tag, data) VALUES (?, ?, ?, ?)`, service, key, "tag of "+key, `{"key":"`+key+`"}`); err != nil {
			t.Fatalf("seed %s: %v", key, err)
		}
	}
}

type listAnswer struct {
	Records []struct {
		Key  string
		Data map[string]string
		Tag  string
	}
	More bool
}

func list(t *testing.T, s *Server, prefix string, want int, after ...string) listAnswer {
	t.Helper()
	var got listAnswer
	query := "?prefix=" + url.QueryEscape(prefix)
	if len(after) == 1 && after[0] != "" {
		query += "&after=" + url.QueryEscape(after[0])
	}
	body := call(t, s, "GET", "/api/records/svc"+query, "", want)
	if want == http.StatusOK {
		if err := json.Unmarshal([]byte(body), &got); err != nil {
			t.Fatalf("a list answers %s: %v", body, err)
		}
	}
	return got
}

func keysOf(a listAnswer) []string {
	out := []string{}
	for _, r := range a.Records {
		out = append(out, r.Key)
	}
	return out
}

// A list reads one service's records whose key starts with the prefix, as a literal and in key
// order, each with the data and tag a read of that key gives.
func TestAListHoldsTheRecordsUnderThePrefixInKeyOrder(t *testing.T) {
	s, db := build(t)
	seed(t, db, "svc", "a.2", "a.1", "ab", "a_1", "a%1", "b.1", "A.1")
	seed(t, db, "other", "a.0")
	for prefix, want := range map[string][]string{
		"a.":  {"a.1", "a.2"},
		"a":   {"a%1", "a.1", "a.2", "a_1", "ab"},
		"a_":  {"a_1"},
		"a%":  {"a%1"},
		"b.1": {"b.1"},
		"c":   {},
	} {
		if got := keysOf(list(t, s, prefix, http.StatusOK)); !slices.Equal(got, want) {
			t.Errorf("a list under %q = %v, want %v", prefix, got, want)
		}
	}
	got := list(t, s, "a.", http.StatusOK)
	var one struct{ Record struct{ Tag string } }
	if err := json.Unmarshal([]byte(call(t, s, "GET", "/api/records/svc/a.1", "", http.StatusOK)), &one); err != nil {
		t.Fatalf("read: %v", err)
	}
	if got.Records[0].Tag != one.Record.Tag || got.Records[0].Data["key"] != "a.1" {
		t.Errorf("a listed record = %+v, want the data and tag of a read of it (%s)", got.Records[0], one.Record.Tag)
	}
	if body := call(t, s, "GET", "/api/records/svc?prefix=c", "", http.StatusOK); body != `{"records":[],"more":false}` {
		t.Errorf("an empty list = %s, want records [] and more false", body)
	}
}

// A list holds at most 1,000 records and says when there are more, so a caller never takes a
// short list for the whole.
func TestAListHoldsAtMostAThousandAndSaysWhenThereAreMore(t *testing.T) {
	s, db := build(t)
	var keys []string
	for i := range 1000 {
		keys = append(keys, fmt.Sprintf("n.%04d", i))
	}
	seed(t, db, "svc", keys...)
	if got := list(t, s, "n.", http.StatusOK); len(got.Records) != 1000 || got.More {
		t.Errorf("1,000 records: %d listed, more %v; want 1000 and false", len(got.Records), got.More)
	}
	seed(t, db, "svc", "n.1000")
	got := list(t, s, "n.", http.StatusOK)
	if len(got.Records) != 1000 || !got.More || got.Records[999].Key != "n.0999" {
		t.Errorf("1,001 records: %d listed, more %v, last %q; want 1000, true and n.0999", len(got.Records), got.More, got.Records[999].Key)
	}
}

// A page holds the prefix's keys after `after`, in key order and at most 1,000, and says if more
// are left: reading page after page, each after the last key read, gives every key once.
func TestAListAfterAKeyHoldsTheKeysPastItInKeyOrder(t *testing.T) {
	s, db := build(t)
	var keys []string
	for i := range 2500 {
		keys = append(keys, fmt.Sprintf("n.%04d", i))
	}
	seed(t, db, "svc", keys...)
	seed(t, db, "svc", "m.9999", "o.0000")
	var read []string
	after, pages := "", 0
	for {
		got := list(t, s, "n.", http.StatusOK, after)
		pages++
		read = append(read, keysOf(got)...)
		if !got.More {
			break
		}
		if len(got.Records) != 1000 {
			t.Fatalf("page %d holds %d records with more left, want 1000", pages, len(got.Records))
		}
		after = got.Records[len(got.Records)-1].Key
	}
	if pages != 3 || !slices.Equal(read, keys) {
		t.Errorf("read in %d pages, %d keys (first %q); want 3 pages and the %d keys in order", pages, len(read), read[0], len(keys))
	}
	if got := list(t, s, "n.", http.StatusOK, "n.9999"); len(got.Records) != 0 || got.More {
		t.Errorf("an after past the last key: %d records, more %v; want none", len(got.Records), got.More)
	}
}

// An after outside the prefix is a cursor of another list: refused, whether it sorts below the
// prefix, above it, or is the prefix cut short.
func TestAListAfterOutsideThePrefixIsRefused(t *testing.T) {
	s, db := build(t)
	seed(t, db, "svc", "m.9999", "n.0001", "o.0000")
	for _, after := range []string{"a", "m.9999", "n", "o.0000"} {
		list(t, s, "n.", http.StatusBadRequest, after)
	}
	if got := list(t, s, "n.", http.StatusOK, "n."); len(got.Records) != 1 {
		t.Errorf("an after that is the prefix itself: %d records, want 1", len(got.Records))
	}
}

// An after that is not one text is refused, as a prefix is.
func TestAListAfterNeedsOneText(t *testing.T) {
	s, db := build(t)
	seed(t, db, "svc", "a")
	for _, query := range []string{"?prefix=a&after=a&after=b", "?prefix=a&after=%ff"} {
		call(t, s, "GET", "/api/records/svc"+query, "", http.StatusBadRequest)
	}
}

// A list with no prefix, or an empty one, would read the whole service: refused.
func TestAListNeedsOneNonEmptyPrefix(t *testing.T) {
	s, db := build(t)
	seed(t, db, "svc", "a")
	for _, query := range []string{"", "?prefix=", "?prefix=a&prefix=b", "?prefix=%ff", "?other=a"} {
		call(t, s, "GET", "/api/records/svc"+query, "", http.StatusBadRequest)
	}
}

func TestAPushNeedsAKeyAndObjectData(t *testing.T) {
	s, _ := build(t)
	for _, body := range []string{`{}`, `{"key":""}`, `{"key":"k","data":null}`, `{"key":"k","data":[]}`, `{"key":"k","data":"x"}`, `null`} {
		call(t, s, "POST", "/api/records/svc", body, http.StatusBadRequest)
	}
}

// A malformed body is 400, and a body past 10 MiB is 413.
func TestAMalformedOrOversizedBodyIsRefused(t *testing.T) {
	s, _ := build(t)
	for _, body := range []string{`{"key":`, `[]`, `{"key":5}`, `{"key":"k"}}`, `{"key":"k"} {}`} {
		call(t, s, "POST", "/api/records/svc", body, http.StatusBadRequest)
	}
	big := `{"key":"k","data":{"pad":"` + strings.Repeat("x", 10<<20) + `"}}`
	call(t, s, "POST", "/api/records/svc", big, http.StatusRequestEntityTooLarge)
}

// A code already registered is a 409, which a caller that only needs the
// service to exist reads as registered.
func TestRegisteringACodeTwiceIsAConflict(t *testing.T) {
	s, _ := build(t)
	body := `{"name":"Acme","code":"acme","description":"","accessKey":"acme-key","memo":{}}`
	if got := call(t, s, "POST", "/api/services/register", body, http.StatusCreated); got != `{"code":"acme"}` {
		t.Fatalf("register = %s", got)
	}
	call(t, s, "POST", "/api/services/register", strings.Replace(body, "acme-key", "other-key", 1), http.StatusConflict)
	// The key the first registration set is the one that opens its records.
	for key, want := range map[string]int{"acme-key": http.StatusCreated, "other-key": http.StatusForbidden} {
		if res := serve(s, request("POST", "/api/records/acme", `{"key":"k"}`, keys{internalKey, "", key})); res.Code != want {
			t.Fatalf("a push with %s = %d, want %d", key, res.Code, want)
		}
	}
	for _, bad := range []string{`{"code":"x"}`, `{"accessKey":"k"}`, `{"code":"","accessKey":"k"}`, `[`} {
		call(t, s, "POST", "/api/services/register", bad, http.StatusBadRequest)
	}
}

// A rekey replaces the key: the old one is refused, the new one opens the records that were there;
// an unknown code is a 404 and a body without both strings a 400. The admin key is refused when
// missing or wrong by TestEveryServiceRouteRefusesAMissingOrWrongAdminKey.
func TestARekeyReplacesTheKeyAndKeepsTheRecords(t *testing.T) {
	s, _ := build(t)
	call(t, s, "POST", "/api/records/svc", `{"key":"k","data":{"a":1}}`, http.StatusCreated)
	if got := call(t, s, "POST", "/api/services/rekey", `{"code":"svc","accessKey":"fresh-key"}`, http.StatusOK); got != `{"code":"svc"}` {
		t.Fatalf("rekey = %s", got)
	}
	for key, want := range map[string]int{accessKey: http.StatusForbidden, "fresh-key": http.StatusOK} {
		if res := serve(s, request("GET", "/api/records/svc/k", "", keys{internalKey, "", key})); res.Code != want {
			t.Fatalf("a read with %s = %d, want %d", key, res.Code, want)
		}
	}
	call(t, s, "POST", "/api/services/rekey", `{"code":"nobody","accessKey":"x"}`, http.StatusNotFound)
	for _, bad := range []string{`{"code":"svc"}`, `{"accessKey":"k"}`, `{"code":"","accessKey":"k"}`, `[`} {
		call(t, s, "POST", "/api/services/rekey", bad, http.StatusBadRequest)
	}
}

// A store that fails answers 500 with a generic body: a SQLite error text
// names files on disk.
func TestAStoreFailureIsAGeneric500(t *testing.T) {
	s, db := build(t)
	for _, table := range []string{"records", "list_tags"} {
		if _, err := db.Exec(`DROP TABLE ` + table); err != nil {
			t.Fatalf("drop: %v", err)
		}
	}
	for _, rt := range everyRoute {
		if !rt.record {
			continue // the routes that read or write records; the register route and the status route do not
		}
		res := serve(s, request(rt.method, rt.path, rt.body, allKeys))
		var body map[string]any
		_ = json.Unmarshal(res.Body.Bytes(), &body)
		if res.Code != http.StatusInternalServerError || len(body) != 1 || body["error"] != "Internal server error" {
			t.Errorf("%s over a broken store = %d %s, want 500 and a generic body", rt, res.Code, res.Body)
		}
	}
	if _, err := db.Exec(`DROP TABLE services`); err != nil {
		t.Fatalf("drop: %v", err)
	}
	for _, rt := range everyRoute {
		if rt.path == statusPath {
			continue // the status route reads the store's memory, not a table
		}
		if got := rt.send(s, allKeys); got != http.StatusInternalServerError {
			t.Errorf("%s with no services table = %d, want 500", rt, got)
		}
	}
}

func TestBuildPanicsRatherThanRunningWithoutAKey(t *testing.T) {
	for name, k := range map[string][2]string{"internal": {"", adminKey}, "super-admin": {internalKey, ""}} {
		func() {
			defer func() {
				if recover() == nil {
					t.Errorf("Build accepted an empty %s key — every route it gates would be open", name)
				}
			}()
			Build(k[0], k[1], nil)
		}()
	}
}

// statusOf is GET /api/status with every key, decoded.
func statusOf(t *testing.T, s *Server) (free uint64, at *time.Time) {
	t.Helper()
	var body struct {
		FreeBytes       uint64     `json:"freeBytes"`
		SystemFreeBytes uint64     `json:"systemFreeBytes"`
		LastWriteAt     *time.Time `json:"lastWriteAt"`
	}
	if err := json.Unmarshal([]byte(call(t, s, "GET", statusPath, "", http.StatusOK)), &body); err != nil {
		t.Fatalf("status body: %v", err)
	}
	if body.SystemFreeBytes == 0 {
		t.Errorf("status holds no free bytes of the system disk")
	}
	return body.FreeBytes, body.LastWriteAt
}

// buildBare is the real wiring over a fresh file with nothing written to it.
func buildBare(t *testing.T) (*Server, string) {
	t.Helper()
	dir := t.TempDir()
	db, err := sqlitedb.Open(filepath.Join(dir, "c-storage.db"), store.Schema, store.Version, store.Steps)
	if err != nil {
		t.Fatalf("open: %v", err)
	}
	t.Cleanup(func() { db.Close() })
	return Build(internalKey, adminKey, store.New(db)), dir
}

func TestTheStatusHoldsTheFreeBytesAndNoWriteTimeBeforeTheFirstWrite(t *testing.T) {
	s, _ := buildBare(t)
	res := call(t, s, "GET", statusPath, "", http.StatusOK)
	var body map[string]any
	_ = json.Unmarshal([]byte(res), &body)
	if len(body) != 3 || body["lastWriteAt"] != nil {
		t.Errorf("status before any write = %s, want freeBytes, systemFreeBytes and a null lastWriteAt, no more", res)
	}
	if free, _ := statusOf(t, s); free == 0 {
		t.Errorf("status = %s, want the free bytes of a disk with room", res)
	}
}

func TestTheStatusNamesTheLastCommittedWriteAndNoRefusedOne(t *testing.T) {
	s, _ := buildBare(t)
	before := time.Now()
	call(t, s, "POST", "/api/services/register", `{"code":"svc","accessKey":"`+accessKey+`"}`, http.StatusCreated)
	_, registered := statusOf(t, s)
	if registered == nil || registered.Before(before.Add(-time.Second)) || registered.After(time.Now()) {
		t.Fatalf("lastWriteAt after a registration = %v, want a time since %v", registered, before)
	}
	call(t, s, "POST", "/api/services/register", `{"code":"svc","accessKey":"x"}`, http.StatusConflict)
	time.Sleep(2 * time.Millisecond)
	call(t, s, "POST", "/api/records/svc", `{"key":"k","data":{}}`, http.StatusCreated)
	_, pushed := statusOf(t, s)
	if pushed == nil || !pushed.After(*registered) {
		t.Fatalf("lastWriteAt after a push = %v, want later than the registration's %v", pushed, registered)
	}
	time.Sleep(2 * time.Millisecond)
	if got := with(s, "DELETE", "/api/records/svc/k", "", [2]string{"If-Match", staleTag}); got != http.StatusPreconditionFailed {
		t.Fatalf("a stale delete = %d, want 412", got)
	}
	if _, after := statusOf(t, s); after == nil || !after.Equal(*pushed) {
		t.Fatalf("lastWriteAt after a refused write = %v, want it unchanged at %v", after, pushed)
	}
	time.Sleep(2 * time.Millisecond)
	call(t, s, "POST", "/api/services/rekey", `{"code":"svc","accessKey":"`+accessKey+`"}`, http.StatusOK)
	_, rekeyed := statusOf(t, s)
	if rekeyed == nil || !rekeyed.After(*pushed) {
		t.Fatalf("lastWriteAt after a rekey = %v, want later than the push's %v", rekeyed, pushed)
	}
	time.Sleep(2 * time.Millisecond)
	call(t, s, "DELETE", "/api/records/svc/k", "", http.StatusNoContent)
	if _, removed := statusOf(t, s); removed == nil || !removed.After(*rekeyed) {
		t.Errorf("lastWriteAt after a remove = %v, want later than the rekey's %v", removed, rekeyed)
	}
}

func TestTheStatusOfADiskThatCannotBeReadIsAGeneric500(t *testing.T) {
	s, dir := buildBare(t)
	if err := os.RemoveAll(dir); err != nil {
		t.Fatalf("remove: %v", err)
	}
	res := serve(s, request("GET", statusPath, "", allKeys))
	if res.Code != http.StatusInternalServerError || strings.TrimSpace(res.Body.String()) != `{"error":"Internal server error"}` {
		t.Errorf("status over a missing directory = %d %s, want a generic 500", res.Code, res.Body)
	}
}

// tagsOf reads the tags of names in one call.
func tagsOf(t *testing.T, s *Server, names ...string) []string {
	t.Helper()
	var body struct{ Tags []string }
	path := "/api/tags/svc?" + url.Values{"of": names}.Encode()
	if err := json.Unmarshal([]byte(call(t, s, "GET", path, "", http.StatusOK)), &body); err != nil || len(body.Tags) != len(names) {
		t.Fatalf("the tags of %q = %q (%v)", names, body.Tags, err)
	}
	return body.Tags
}

// One call answers the tag of every record and list it names, in their order, "" where there is none.
func TestOneCallAnswersEveryTagItNames(t *testing.T) {
	s, _ := build(t)
	if got := tagsOf(t, s, "a.1", "a."); !slices.Equal(got, []string{"", ""}) {
		t.Fatalf("the tags of a record and a list never written = %q, want two empty ones", got)
	}
	one, other := push(t, s, `{"key":"a.1","data":{}}`), push(t, s, `{"key":"b&of=c","data":{}}`)
	got := tagsOf(t, s, "b&of=c", "a.", "nobody", "a.1")
	if got[0] != other || got[1] == "" || got[2] != "" || got[3] != one {
		t.Errorf("the tags = %q, want %q, the list's, none, %q", got, other, one)
	}
}

// A list's tag changes with each write or removal under the list and with nothing else.
func TestAListTagMovesWithWritesUnderItsList(t *testing.T) {
	s, _ := build(t)
	push(t, s, `{"key":"a.1","data":{}}`)
	first := tagsOf(t, s, "a.")[0]
	push(t, s, `{"key":"a-photo.1","data":{}}`)
	if got := tagsOf(t, s, "a.")[0]; first == "" || got != first {
		t.Errorf("a write under another list moved the tag: %q then %q", first, got)
	}
	call(t, s, "GET", "/api/records/svc/a.1", "", http.StatusOK)
	call(t, s, "GET", "/api/records/svc?prefix=a.", "", http.StatusOK)
	if got := tagsOf(t, s, "a.")[0]; got != first {
		t.Errorf("a read moved the tag: %q then %q", first, got)
	}
	call(t, s, "DELETE", "/api/records/svc/a.1", "", http.StatusNoContent)
	if got := tagsOf(t, s, "a.")[0]; got == "" || got == first {
		t.Errorf("a removal left the tag %q, was %q", got, first)
	}
}

// A read of tags names 1 to store.MaxTags, each a text with something in it.
func TestAReadOfTagsNamesOneToMaxTags(t *testing.T) {
	s, _ := build(t)
	names := strings.Split(strings.Repeat("a", store.MaxTags+1), "")
	if got := tagsOf(t, s, names[:store.MaxTags]...); len(got) != store.MaxTags {
		t.Errorf("%d names answer %d tags", store.MaxTags, len(got))
	}
	for name, query := range map[string]string{
		"no name":                 "",
		"an empty name":           "?of=",
		"an empty name after one": "?of=a&of=",
		"a name of no text":       "?of=%ff",
		"no of, a prefix":         "?prefix=a.",
		"one name past the most":  "?" + url.Values{"of": names}.Encode(),
	} {
		t.Run(name, func(t *testing.T) {
			call(t, s, "GET", "/api/tags/svc"+query, "", http.StatusBadRequest)
		})
	}
}

// C1 over the wire: several records land in one call, each answered with its own tag, the list's
// tag renewed; one record moved since its read writes none of them, and says 412.
func TestSeveralRecordsAreWrittenInOneCallOrNoneIs(t *testing.T) {
	s, _ := build(t)
	tag := push(t, s, `{"key":"o.1","data":{"n":1}}`)
	listBefore := strings.TrimSpace(call(t, s, "GET", "/api/tags/svc?of=o.", "", http.StatusOK))

	moved := `{"writes":[{"key":"d.1","data":{"n":9},"ifTag":null},{"key":"o.1","data":{"n":9},"ifTag":"` + staleTag + `"}]}`
	call(t, s, "POST", "/api/writes/svc", moved, http.StatusPreconditionFailed)
	call(t, s, "GET", "/api/records/svc/d.1", "", http.StatusNotFound)
	if got := call(t, s, "GET", "/api/records/svc/o.1", "", http.StatusOK); got != read(`{"n":1}`, tag) {
		t.Errorf("a refused call changed a record: %s", got)
	}
	if got := strings.TrimSpace(call(t, s, "GET", "/api/tags/svc?of=o.", "", http.StatusOK)); got != listBefore {
		t.Errorf("a refused call renewed a list's tag: %s, was %s", got, listBefore)
	}

	ok := `{"writes":[{"key":"d.1","data":{"n":2},"ifTag":null},{"key":"o.1","data":{"n":2},"ifTag":"` + tag + `"}]}`
	var answer struct{ Tags []string }
	if err := json.Unmarshal([]byte(call(t, s, "POST", "/api/writes/svc", ok, http.StatusCreated)), &answer); err != nil || len(answer.Tags) != 2 {
		t.Fatalf("the answer holds %v, %v; want two tags", answer.Tags, err)
	}
	if got := call(t, s, "GET", "/api/records/svc/d.1", "", http.StatusOK); got != read(`{"n":2}`, answer.Tags[0]) {
		t.Errorf("the first record reads %s", got)
	}
	if got := call(t, s, "GET", "/api/records/svc/o.1", "", http.StatusOK); got != read(`{"n":2}`, answer.Tags[1]) {
		t.Errorf("the second record reads %s", got)
	}
	if got := strings.TrimSpace(call(t, s, "GET", "/api/tags/svc?of=o.", "", http.StatusOK)); got == listBefore {
		t.Errorf("the list's tag was not renewed: %s", got)
	}
}

// C2: a key twice, no record, 65 records, data that is no object, a precondition left out or
// unreadable is 400 and writes nothing; a body past 10 MiB is 413.
func TestACallOfManyWritesNeedsDistinctKeysObjectDataAndAPrecondition(t *testing.T) {
	s, _ := build(t)
	one := func(key, data, ifTag string) string {
		return `{"key":"` + key + `","data":` + data + `,"ifTag":` + ifTag + `}`
	}
	many := make([]string, 65)
	for i := range many {
		many[i] = one(fmt.Sprintf("k%d", i), `{}`, `null`)
	}
	for name, body := range map[string]string{
		"a key twice":        `{"writes":[` + one("a", `{}`, `null`) + `,` + one("a", `{}`, `null`) + `]}`,
		"no record":          `{"writes":[]}`,
		"no writes field":    `{}`,
		"65 records":         `{"writes":[` + strings.Join(many, ",") + `]}`,
		"an empty key":       `{"writes":[` + one("", `{}`, `null`) + `]}`,
		"data null":          `{"writes":[` + one("a", `null`, `null`) + `]}`,
		"data an array":      `{"writes":[` + one("a", `[]`, `null`) + `]}`,
		"no data":            `{"writes":[{"key":"a","ifTag":null}]}`,
		"no precondition":    `{"writes":[{"key":"a","data":{}}]}`,
		"a tag of no shape":  `{"writes":[` + one("a", `{}`, `"x"`) + `]}`,
		"a precondition 5":   `{"writes":[` + one("a", `{}`, `5`) + `]}`,
		"a malformed body":   `{"writes":`,
		"bytes after a body": `{"writes":[` + one("a", `{}`, `null`) + `]}}`,
	} {
		t.Run(name, func(t *testing.T) {
			call(t, s, "POST", "/api/writes/svc", body, http.StatusBadRequest)
			call(t, s, "GET", "/api/records/svc/a", "", http.StatusNotFound)
		})
	}
	big := `{"writes":[` + one("a", `{"pad":"`+strings.Repeat("x", 10<<20)+`"}`, `null`) + `]}`
	call(t, s, "POST", "/api/writes/svc", big, http.StatusRequestEntityTooLarge)
}

// A call that cannot be stored is a 500 and writes nothing.
func TestACallOfManyWritesThatTheStoreFailsIsA500(t *testing.T) {
	s, db := build(t)
	if _, err := db.Exec(`DROP TABLE records`); err != nil {
		t.Fatalf("drop: %v", err)
	}
	call(t, s, "POST", "/api/writes/svc", `{"writes":[{"key":"a","data":{},"ifTag":null}]}`, http.StatusInternalServerError)
}
