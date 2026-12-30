package storage

import (
	"fmt"
	"testing"
	"time"

	"github.com/shitamachi/forgelet/internal/delivery"
	"github.com/shitamachi/forgelet/internal/run"
)

func TestHistoryAcrossPages(t *testing.T) {
	ctx := t.Context()
	s := openTest(t)
	now := time.Now().UTC()
	for i := 0; i < 126; i++ {
		id := fmt.Sprintf("r%03d", i)
		repo := "me/test"
		if i == 0 {
			repo = "me/old"
		}
		created := now.Add(time.Duration(i/2-63) * time.Hour)
		r := run.Run{ID: id, DeliveryID: id, WorkflowPath: ".github/workflows/demo.yml", Repository: repo, CreatedAt: created, Ref: "refs/heads/main"}
		plans := []run.Plan{{RunID: id, JobID: id + "-test", WorkflowName: "Run " + id, Steps: []run.Step{{ID: "hidden"}}}}
		if ok, err := s.CreateRun(ctx, r, plans); err != nil || !ok {
			t.Fatalf("create: %v %v", ok, err)
		}
		if _, err := s.EnqueueDelivery(ctx, delivery.Record{ID: id, RunID: id, Target: delivery.Target{Name: repo, Namespace: "lab", Deployment: "app"}, State: delivery.Deployed, Content: []byte("sensitive"), CreatedAt: created}); err != nil {
			t.Fatal(err)
		}
	}
	f := HistoryFilter{Page: 7, Size: 20, Until: now}
	result, err := s.RunHistory(ctx, f)
	if err != nil || result.Total != 126 || len(result.Items) != 6 || result.Items[5].ID != "r000" || len(result.Choices) != 2 || len(result.Items[0].Jobs[0].Plan.Steps) > 0 {
		t.Fatalf("unexpected history %d %d %v", result.Total, len(result.Items), err)
	}
	for _, q := range []string{"run R000", "me/old", "%", "_", "' OR 1=1 --"} {
		f.Query = q
		rows, err := s.RunHistory(ctx, f)
		expected := 0
		if q == "run R000" || q == "me/old" {
			expected = 1
		}
		if err != nil || rows.Total != expected || rows.Page != 1 {
			t.Errorf("query %q got %d page %d: %v", q, rows.Total, rows.Page, err)
		}
	}
	f.Query = ""
	f.Repository = "me/old"
	f.Workflow = ".github/workflows/demo.yml"
	f.State = "active"
	old, err := s.RunHistory(ctx, f)
	if err != nil || old.Total != 1 {
		t.Fatalf("combined filters: %d %v", old.Total, err)
	}
	f.Since = now.Add(-24 * time.Hour)
	old, err = s.RunHistory(ctx, f)
	if err != nil || old.Total != 0 {
		t.Fatalf("time filter: %d %v", old.Total, err)
	}
	f = HistoryFilter{Page: 7, Size: 20, Until: now}
	ds, err := s.DeploymentHistory(ctx, f)
	if err != nil || ds.Total != 126 || len(ds.Items) != 6 || ds.Items[5].ID != "r000" || ds.Items[5].Content != nil {
		t.Fatalf("unexpected deployment page: %d %v", ds.Total, err)
	}
	f.Page = 1
	f.Target = "me/old"
	f.Query = "LAB"
	f.RunID = "r000"
	f.State = "deployed"
	ds, err = s.DeploymentHistory(ctx, f)
	if err != nil || ds.Total != 1 {
		t.Fatalf("target/namespace query: %d %v", ds.Total, err)
	}
	createTest(t, s, "newer")
	f = HistoryFilter{Page: 1, Size: 20, Until: now}
	result, err = s.RunHistory(ctx, f)
	if err != nil || result.Total != 126 || result.Items[0].ID != "r125" {
		t.Fatalf("unstable snapshot: %d %v", result.Total, err)
	}
}

func TestHistoryMatchesAggregate(t *testing.T) {
	s := openTest(t)
	p := createTest(t, s, "mixed")
	ctx := t.Context()
	if _, err := s.db.ExecContext(ctx, "INSERT INTO jobs(id,run_id,state,body,created_at) SELECT 'second',run_id,state,body,created_at FROM jobs"); err != nil {
		t.Fatal(err)
	}
	states := []run.State{run.Queued, run.Starting, run.Running, run.Failed, run.TimedOut, run.Interrupted, run.Cancelled, run.Skipped, run.Succeeded}
	for _, a := range states {
		for _, b := range states {
			if _, err := s.db.ExecContext(ctx, "UPDATE jobs SET state=CASE WHEN id=? THEN ? ELSE ? END", p.JobID, a, b); err != nil {
				t.Fatal(err)
			}
			var actual run.State
			if err := s.db.QueryRowContext(ctx, "SELECT "+historyRunState+" FROM runs").Scan(&actual); err != nil {
				t.Fatal(err)
			}
			expected := aggregate([]run.Job{{State: a}, {State: b}})
			if actual != expected {
				t.Fatalf("%s + %s: got %s want %s", a, b, actual, expected)
			}
		}
	}
}
