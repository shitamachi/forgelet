package server

import (
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/shitamachi/forgelet/internal/storage"
)

// A request without page keeps the original array contract for existing clients.
func (s *Server) historyFilter(w http.ResponseWriter, r *http.Request) (storage.HistoryFilter, bool) {
	q := r.URL.Query()
	f := storage.HistoryFilter{Until: s.now().UTC(), Size: 20, Query: strings.TrimSpace(q.Get("q")), State: q.Get("state"), Repository: q.Get("repo"), Target: q.Get("target"), Workflow: q.Get("workflow"), RunID: q.Get("run_id")}
	invalid := func() (storage.HistoryFilter, bool) {
		http.Error(w, "invalid history query", http.StatusBadRequest)
		return storage.HistoryFilter{}, false
	}
	var err error
	f.Page, err = strconv.Atoi(q.Get("page"))
	if err != nil || f.Page < 1 {
		return invalid()
	}
	if q.Has("size") {
		f.Size, err = strconv.Atoi(q.Get("size"))
		if err != nil || f.Size < 1 || f.Size > 100 {
			return invalid()
		}
	}
	if q.Has("until") {
		t, err := time.Parse(time.RFC3339Nano, q.Get("until"))
		if err != nil || t.Year() < 1970 || t.Year() > 2261 {
			return invalid()
		}
		if t.Before(f.Until) {
			f.Until = t.UTC()
		}
	}
	if q.Has("days") {
		days, err := strconv.Atoi(q.Get("days"))
		if err != nil || days < 1 || days > 3650 {
			return invalid()
		}
		f.Since = f.Until.AddDate(0, 0, -days)
	}
	if len(f.Query) > 1024 {
		return invalid()
	}
	if f.State == "all" {
		f.State = ""
	}
	if f.Repository == "all" {
		f.Repository = ""
	}
	return f, true
}

func (s *Server) listRuns(w http.ResponseWriter, r *http.Request) {
	if !r.URL.Query().Has("page") {
		items, err := s.store.ListRunSummaries(r.Context())
		respond(w, items, err)
		return
	}
	f, ok := s.historyFilter(w, r)
	if !ok {
		return
	}
	page, err := s.store.RunHistory(r.Context(), f)
	respond(w, page, err)
}
