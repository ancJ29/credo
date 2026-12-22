package server

import (
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"regexp"
	"slices"
	"strings"
	"time"
	"unicode/utf8"

	"credo/c-storage/internal/httpx"
	"credo/c-storage/internal/store"
)

// Each answer carries what a caller reads and no more. A field no rule reads
// decodes into nothing, and encoding/json matches a field's name in any case: no
// caller sends `KEY`.

type recordBody struct {
	Record struct {
		Data json.RawMessage `json:"data"`
		Tag  string          `json:"tag"`
	} `json:"record"`
}

type codeBody struct {
	Code string `json:"code"`
}

// tagShape is a ulid's: 26 characters of Crockford's base 32.
var tagShape = regexp.MustCompile(`^[0-7][0-9A-HJKMNP-TV-Z]{25}$`)

const preconditionRule = "a write names at most one of If-Match, a record's tag, and If-None-Match: *"

// precondition is If-Match, the tag the caller read, or If-None-Match: *, that
// none exists. One it cannot read is refused, never ignored, or a conditional
// write would run unconditional. Presence is read from the header map, never
// Header.Get: an empty value, or a second line, would read as no precondition.
func precondition(r *http.Request) (p *store.Precondition, ok bool) {
	match, noneMatch := r.Header["If-Match"], r.Header["If-None-Match"]
	switch {
	case len(match) > 1 || len(noneMatch) > 1 || (len(match) > 0 && len(noneMatch) > 0):
		return nil, false
	case len(noneMatch) == 1:
		return &store.Precondition{Absent: true}, noneMatch[0] == "*"
	case len(match) == 1:
		return &store.Precondition{Tag: match[0]}, tagShape.MatchString(match[0])
	}
	return nil, true
}

// unconditional refuses a precondition on a write that cannot honour one.
func unconditional(h http.HandlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if len(r.Header["If-Match"]) > 0 || len(r.Header["If-None-Match"]) > 0 {
			httpx.BadRequest(w, "this write takes no If-Match or If-None-Match")
			return
		}
		h(w, r)
	}
}

func (s *Server) getRecord(w http.ResponseWriter, r *http.Request) {
	data, tag, err := s.store.Get(r.Context(), r.PathValue("serviceCode"), r.PathValue("key"))
	switch {
	case errors.Is(err, store.ErrNotFound):
		httpx.NotFound(w)
	case err != nil:
		httpx.Internal(w, err)
	default:
		var body recordBody
		body.Record.Data = data
		body.Record.Tag = tag
		httpx.JSON(w, http.StatusOK, body)
	}
}

type listBody struct {
	Records []listedRecord `json:"records"`
	More    bool           `json:"more"`
}

type listedRecord struct {
	Key  string          `json:"key"`
	Data json.RawMessage `json:"data"`
	Tag  string          `json:"tag"`
}

type tagBody struct {
	Tag string `json:"tag"`
}

type tagsBody struct {
	Tags []string `json:"tags"`
}

// getTags answers the tag of each `of` the request names, in their order, "" where there is none:
// a record's, or a list's where the name ends with a dot. A copy of a record or of a list kept with
// its tag is whole while the tag stands.
func (s *Server) getTags(w http.ResponseWriter, r *http.Request) {
	names := r.URL.Query()["of"]
	unreadable := func(name string) bool { return name == "" || !utf8.ValidString(name) }
	if len(names) == 0 || len(names) > store.MaxTags || slices.ContainsFunc(names, unreadable) {
		httpx.BadRequest(w, fmt.Sprintf("of is 1 to %d non-empty strings, each a record's key or a list's prefix", store.MaxTags))
		return
	}
	tags, err := s.store.Tags(r.Context(), r.PathValue("serviceCode"), names)
	if err != nil {
		httpx.Internal(w, err)
		return
	}
	httpx.JSON(w, http.StatusOK, tagsBody{Tags: tags})
}

// listRecords answers the records under one prefix, never a short list that looks whole: more
// than store.MaxList is `more`, the next page being the same request with `after` the last key
// read, and a missing or empty prefix is refused, since it would read the
// whole service.
func (s *Server) listRecords(w http.ResponseWriter, r *http.Request) {
	prefixes := r.URL.Query()["prefix"]
	if len(prefixes) != 1 || prefixes[0] == "" || !utf8.ValidString(prefixes[0]) {
		httpx.BadRequest(w, "prefix is one non-empty string")
		return
	}
	prefix := prefixes[0]
	afters := r.URL.Query()["after"]
	if len(afters) > 1 || (len(afters) == 1 && !utf8.ValidString(afters[0])) {
		httpx.BadRequest(w, "after is one string")
		return
	}
	after := ""
	if len(afters) == 1 {
		after = afters[0]
	}
	if !strings.HasPrefix(after, prefix) && after != "" {
		httpx.BadRequest(w, "after is a key under the prefix")
		return
	}
	found, more, err := s.store.List(r.Context(), r.PathValue("serviceCode"), prefix, after)
	if err != nil {
		httpx.Internal(w, err)
		return
	}
	body := listBody{Records: make([]listedRecord, len(found)), More: more}
	for i, f := range found {
		body.Records[i] = listedRecord{Key: f.Key, Data: f.Data, Tag: f.Tag}
	}
	httpx.JSON(w, http.StatusOK, body)
}

func (s *Server) pushRecord(w http.ResponseWriter, r *http.Request) {
	p, ok := precondition(r)
	if !ok {
		httpx.BadRequest(w, preconditionRule)
		return
	}
	var body struct {
		Key  string          `json:"key"`
		Data json.RawMessage `json:"data"`
	}
	if !httpx.Decode(w, r, &body) {
		return
	}
	if body.Data == nil {
		body.Data = json.RawMessage(`{}`)
	}
	if body.Key == "" || body.Data[0] != '{' {
		httpx.BadRequest(w, "key is a non-empty string, and data, when sent, an object")
		return
	}
	tag, err := s.store.Put(r.Context(), r.PathValue("serviceCode"), body.Key, body.Data, p)
	switch {
	case errors.Is(err, store.ErrMoved):
		httpx.PreconditionFailed(w)
	case err != nil:
		httpx.Internal(w, err)
	default:
		httpx.JSON(w, http.StatusCreated, tagBody{Tag: tag})
	}
}

// putManyBody is one press's writes: each record with the tag its caller read, or null for none
// there. A write with no ifTag is refused, since a press never writes over what it did not read.
type putManyBody struct {
	Writes []struct {
		Key   string          `json:"key"`
		Data  json.RawMessage `json:"data"`
		IfTag json.RawMessage `json:"ifTag"`
	} `json:"writes"`
}

var putManyRule = fmt.Sprintf("writes is 1 to %d records, each with a distinct non-empty key, data an object and ifTag a record's tag or null", store.MaxWrites)

// putMany writes 1 to MaxWrites records in one transaction: every precondition holds and every
// record lands, or the answer is 412 and none does.
func (s *Server) putMany(w http.ResponseWriter, r *http.Request) {
	var body putManyBody
	if !httpx.Decode(w, r, &body) {
		return
	}
	if len(body.Writes) == 0 || len(body.Writes) > store.MaxWrites {
		httpx.BadRequest(w, putManyRule)
		return
	}
	seen := map[string]bool{}
	writes := make([]store.Write, len(body.Writes))
	for i, in := range body.Writes {
		p, ok := manyPrecondition(in.IfTag)
		if in.Key == "" || seen[in.Key] || !utf8.ValidString(in.Key) || len(in.Data) == 0 || in.Data[0] != '{' || !ok {
			httpx.BadRequest(w, putManyRule)
			return
		}
		seen[in.Key] = true
		writes[i] = store.Write{Key: in.Key, Data: in.Data, If: p}
	}
	tags, err := s.store.PutMany(r.Context(), r.PathValue("serviceCode"), writes)
	switch {
	case errors.Is(err, store.ErrMoved):
		httpx.PreconditionFailed(w)
	case err != nil:
		httpx.Internal(w, err)
	default:
		httpx.JSON(w, http.StatusCreated, tagsBody{Tags: tags})
	}
}

// manyPrecondition reads a write's ifTag: a ulid-shaped string is the tag read, null is none there,
// and anything else, or no field at all, is no precondition it can honour.
func manyPrecondition(raw json.RawMessage) (*store.Precondition, bool) {
	if len(raw) == 0 {
		return nil, false
	}
	if string(raw) == "null" {
		return &store.Precondition{Absent: true}, true
	}
	var tag string
	if json.Unmarshal(raw, &tag) != nil || !tagShape.MatchString(tag) {
		return nil, false
	}
	return &store.Precondition{Tag: tag}, true
}

func (s *Server) removeRecord(w http.ResponseWriter, r *http.Request) {
	p, ok := precondition(r)
	if !ok {
		httpx.BadRequest(w, preconditionRule)
		return
	}
	err := s.store.Remove(r.Context(), r.PathValue("serviceCode"), r.PathValue("key"), p)
	switch {
	case errors.Is(err, store.ErrMoved):
		httpx.PreconditionFailed(w)
	case err != nil:
		httpx.Internal(w, err)
	default:
		httpx.NoContent(w)
	}
}

// serviceBody is what register and rekey both take.
type serviceBody struct {
	Code      string `json:"code"`
	AccessKey string `json:"accessKey"`
}

// decodeService reads a serviceBody whose code and key are both set, and answers the refusal
// itself when it cannot: false means the response is already written.
func decodeService(w http.ResponseWriter, r *http.Request) (serviceBody, bool) {
	var body serviceBody
	if !httpx.Decode(w, r, &body) {
		return body, false
	}
	if body.Code == "" || body.AccessKey == "" {
		httpx.BadRequest(w, "code and accessKey are non-empty strings")
		return body, false
	}
	return body, true
}

// registerService answers a taken code 409, which a caller that only needs the
// service to exist reads as registered.
func (s *Server) registerService(w http.ResponseWriter, r *http.Request) {
	body, ok := decodeService(w, r)
	if !ok {
		return
	}
	err := s.store.Register(r.Context(), body.Code, body.AccessKey)
	switch {
	case errors.Is(err, store.ErrExists):
		httpx.Conflict(w, "the service code already exists")
	case err != nil:
		httpx.Internal(w, err)
	default:
		httpx.JSON(w, http.StatusCreated, codeBody{Code: body.Code})
	}
}

// rekeyService replaces a registered service's key, 404 for a code that is not registered. The
// records stay; the old key is refused from the answer on.
func (s *Server) rekeyService(w http.ResponseWriter, r *http.Request) {
	body, ok := decodeService(w, r)
	if !ok {
		return
	}
	err := s.store.Rekey(r.Context(), body.Code, body.AccessKey)
	switch {
	case errors.Is(err, store.ErrNoService):
		httpx.NotFound(w)
	case err != nil:
		httpx.Internal(w, err)
	default:
		httpx.JSON(w, http.StatusOK, codeBody{Code: body.Code})
	}
}

type statusBody struct {
	FreeBytes uint64 `json:"freeBytes"`
	// SystemFreeBytes is the system disk's, which the box's programs and logs fill.
	SystemFreeBytes uint64 `json:"systemFreeBytes"`
	// LastWriteAt is the last commit this process made, null before its first since it started.
	LastWriteAt *time.Time `json:"lastWriteAt"`
}

// status answers what the copy's check and the watch read from outside the box: the free bytes of
// the disk under the file and of the system disk, and when the last write committed.
func (s *Server) status(w http.ResponseWriter, r *http.Request) {
	free, system, err := s.store.Disks(r.Context())
	if err != nil {
		httpx.Internal(w, err)
		return
	}
	body := statusBody{FreeBytes: free, SystemFreeBytes: system}
	if at, ok := s.store.LastWrite(); ok {
		at = at.UTC()
		body.LastWriteAt = &at
	}
	httpx.JSON(w, http.StatusOK, body)
}
