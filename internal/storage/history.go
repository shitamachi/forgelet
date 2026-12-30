package storage

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/shitamachi/forgelet/internal/delivery"
	"github.com/shitamachi/forgelet/internal/run"
)

// HistoryFilter applies to retained history, independently of the short lists
// used by the dashboard and the scheduler.
type HistoryFilter struct {
	Page, Size                                        int
	Until, Since                                      time.Time
	Query, State, Repository, Target, Workflow, RunID string
}

type HistoryPage[T any] struct {
	Items   []T       `json:"items"`
	Total   int       `json:"total"`
	Page    int       `json:"page"`
	Size    int       `json:"size"`
	Until   time.Time `json:"until"`
	Choices []string  `json:"choices"`
}

type historyWhere struct {
	clauses []string
	args    []any
}

func (w *historyWhere) add(condition string, args ...any) {
	w.clauses = append(w.clauses, condition)
	w.args = append(w.args, args...)
}
func historyRange(f HistoryFilter) historyWhere {
	var w historyWhere
	w.add("created_at <= ?", f.Until.UnixNano())
	if !f.Since.IsZero() {
		w.add("created_at >= ?", f.Since.UnixNano())
	}
	return w
}

// Keep the same precedence as aggregate. runs.body contains only the initial
// state. A run with both queued and finished jobs is still running.
const historyRunState = `(SELECT CASE
 WHEN min(state='queued') THEN 'queued'
 WHEN max(state IN ('queued','starting','running')) THEN 'running'
 WHEN max(state='failure') THEN 'failure'
 WHEN max(state='timed_out') THEN 'timed_out'
 WHEN max(state='interrupted') THEN 'interrupted'
 WHEN max(state='cancelled') THEN 'cancelled'
 WHEN min(state='skipped') THEN 'skipped'
 ELSE 'success' END FROM jobs WHERE jobs.run_id=runs.id)`

func (s *Store) RunHistory(ctx context.Context, f HistoryFilter) (HistoryPage[run.Run], error) {
	w := historyRange(f)
	if f.Repository != "" {
		w.add("json_extract(body,'$.repository')=?", f.Repository)
	}
	if f.Workflow != "" {
		w.add("workflow_path=?", f.Workflow)
	}
	switch f.State {
	case "":
	case "active":
		w.add(historyRunState + " IN ('queued','running')")
	case "issues":
		w.add(historyRunState + " IN ('failure','timed_out','interrupted')")
	default:
		w.add(historyRunState+"=?", f.State)
	}
	if f.Query != "" {
		w.add(`(instr(lower(id || char(10) || workflow_path || char(10) || json_extract(body,'$.repository') ||
      char(10) || json_extract(body,'$.ref') || char(10) || json_extract(body,'$.sha')),lower(?))>0
   OR EXISTS (SELECT 1 FROM jobs WHERE run_id=runs.id AND
      instr(lower(json_extract(body,'$.plan.workflow_name')),lower(?))>0))`, f.Query, f.Query)
	}
	return readHistory(ctx, s, f, w, "runs", "json_extract(body,'$.repository')", func(tx *sql.Tx, id string) (run.Run, error) {
		return getRun(ctx, tx, id, true)
	})
}

func (s *Store) DeploymentHistory(ctx context.Context, f HistoryFilter) (HistoryPage[delivery.Record], error) {
	w := historyRange(f)
	if f.Target != "" {
		w.add("target=?", f.Target)
	}
	if f.RunID != "" {
		w.add("run_id=?", f.RunID)
	}
	if f.Repository != "" {
		w.add("json_extract(body,'$.target.source_repository')=?", f.Repository)
	}
	switch f.State {
	case "":
	case "issues":
		w.add("state IN ('degraded','conflict')")
	case "active":
		w.add("state IN ('queued','preparing','awaiting_merge','delivered')")
	default:
		w.add("state=?", f.State)
	}
	if f.Query != "" {
		w.add(`instr(lower(id || char(10) || run_id || char(10) || target || char(10) ||
     json_extract(body,'$.target.repository','$.target.source_repository','$.target.deployment',
       '$.target.namespace','$.target.image','$.digest','$.commit','$.source_sha')),lower(?))>0`, f.Query)
	}
	return readHistory(ctx, s, f, w, "deliveries", "target", func(tx *sql.Tx, id string) (delivery.Record, error) {
		var d delivery.Record
		var b []byte
		if err := tx.QueryRowContext(ctx, "SELECT json_remove(body,'$.content') FROM deliveries WHERE id=?", id).Scan(&b); err != nil {
			return d, fmt.Errorf("read deployment summary: %w", err)
		}
		if err := json.Unmarshal(b, &d); err != nil {
			return d, fmt.Errorf("decode deployment summary: %w", err)
		}
		return d, nil
	})
}

// Count and page in one read snapshot. Only the selected IDs need decoding.
// Table, choice expression and conditions are fixed SQL, all inputs are bound.
func readHistory[T any](ctx context.Context, s *Store, f HistoryFilter, w historyWhere, table, choice string, load func(*sql.Tx, string) (T, error)) (HistoryPage[T], error) {
	out := HistoryPage[T]{Page: f.Page, Size: f.Size, Until: f.Until, Items: []T{}, Choices: []string{}}
	if f.Page < 1 || f.Size < 1 || f.Size > 100 {
		return out, fmt.Errorf("invalid history page: %w", ErrLimit)
	}
	err := s.transaction(ctx, func(tx *sql.Tx) error {
		from := " FROM " + table + " WHERE " + strings.Join(w.clauses, " AND ")
		if err := tx.QueryRowContext(ctx, "SELECT count(*)"+from, w.args...).Scan(&out.Total); err != nil {
			return fmt.Errorf("count history: %w", err)
		}
		out.Page = min(out.Page, max(1, (out.Total+out.Size-1)/out.Size))
		values := func(query string, args ...any) ([]string, error) {
			rows, err := tx.QueryContext(ctx, query, args...)
			if err != nil {
				return nil, fmt.Errorf("query history: %w", err)
			}
			var vals []string
			for rows.Next() {
				var v string
				if err := rows.Scan(&v); err != nil {
					_ = rows.Close()
					return nil, fmt.Errorf("read history: %w", err)
				}
				vals = append(vals, v)
			}
			return vals, errors.Join(rows.Err(), rows.Close())
		}
		choices, err := values("SELECT DISTINCT " + choice + " FROM " + table + " ORDER BY 1")
		if err != nil {
			return err
		}
		out.Choices = append(out.Choices, choices...)
		args := append(w.args, out.Size, (out.Page-1)*out.Size)
		ids, err := values("SELECT id"+from+" ORDER BY created_at DESC,id DESC LIMIT ? OFFSET ?", args...)
		if err != nil {
			return err
		}
		for _, id := range ids {
			item, err := load(tx, id)
			if err != nil {
				return err
			}
			out.Items = append(out.Items, item)
		}
		return nil
	})
	return out, err
}
