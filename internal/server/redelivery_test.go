package server

import (
	"context"
	"encoding/json"
	"errors"
	"strings"
	"testing"
	"time"

	"github.com/shitamachi/forgelet/internal/delivery"
)

type redeliveryRepository struct{ sourceErr error }

func (r *redeliveryRepository) CheckSource(context.Context, delivery.Record) error {
	return r.sourceErr
}
func (*redeliveryRepository) Snapshot(context.Context, delivery.Target, string) (delivery.Snapshot, error) {
	return delivery.Snapshot{}, errors.New("unexpected snapshot")
}
func (*redeliveryRepository) Prepare(context.Context, delivery.Record) (string, error) {
	return "", errors.New("unexpected prepare")
}
func (*redeliveryRepository) Publish(context.Context, delivery.Record) (delivery.Publication, error) {
	return delivery.Publication{}, errors.New("unexpected publish")
}
func (*redeliveryRepository) PullRequest(context.Context, delivery.Record) (delivery.PullRequest, error) {
	return delivery.PullRequest{}, errors.New("unexpected PR")
}
func (*redeliveryRepository) Contains(context.Context, delivery.Target, string, string) (bool, error) {
	return false, errors.New("unexpected comparison")
}

func TestRedeliveryHTTPUsesCurrentConfigurationAndPreservesOriginal(t *testing.T) {
	h := newHarness(t, 2)
	h.http.Close()
	target := delivery.Target{Name: "app", SourceRepository: "me/repo", SourceRef: "refs/heads/main", Repository: "me/gitops", InstallationID: 42, Branch: "main", Path: "apps/kustomization.yaml", Mode: "direct", Image: "ghcr.io/me/app", ImageName: "ghcr.io/me/app", WorkloadPath: "apps/deployment.json", FluxNamespace: "flux-system", Kustomization: "app", Namespace: "apps", Deployment: "app", Container: "app"}
	repo := &redeliveryRepository{}
	h.cfg.Targets = map[string]delivery.Target{"app": target}
	h.cfg.Delivery = &delivery.Coordinator{Store: h.store, Repository: repo, Now: time.Now}
	h.start()
	item := h.manual(testWorkflow)
	h.tick()
	h.complete(item.Jobs[0])
	originalTarget := target
	originalTarget.WorkloadPath = ""
	original, err := h.store.EnqueueDelivery(t.Context(), delivery.Record{ID: "original", RunID: item.ID, JobID: item.Jobs[0].ID, Target: originalTarget, Digest: "sha256:" + strings.Repeat("a", 64), State: delivery.Conflict, Error: "target image mapping is missing", CreatedAt: time.Now(), UpdatedAt: time.Now()})
	if err != nil {
		t.Fatal(err)
	}
	var saved delivery.Record
	for i := 0; i < 2; i++ {
		code, body := h.admin("POST", "/api/deployments/"+original.ID+"/redeliver", nil)
		if code != 200 {
			t.Fatal(code, string(body))
		}
		var retry delivery.Record
		if err := json.Unmarshal(body, &retry); err != nil {
			t.Fatal(err)
		}
		if retry.ID == original.ID || retry.RetryOf != original.ID || retry.Target.WorkloadPath != target.WorkloadPath || (saved.ID != "" && saved.ID != retry.ID) {
			t.Fatal(retry)
		}
		saved = retry
	}
	records, err := h.store.Deliveries(t.Context(), false)
	if err != nil || len(records) != 2 {
		t.Fatal(records, err)
	}
	old, err := h.store.GetDelivery(t.Context(), original.ID)
	if err != nil || old.Target.WorkloadPath != "" || old.State != delivery.Conflict || old.Error != original.Error {
		t.Fatal(old, err)
	}
	target.WorkloadPath = "apps/changed.json"
	h.server.cfg.Targets["app"] = target
	repo.sourceErr = delivery.ErrSuperseded
	if code, body := h.admin("POST", "/api/deployments/original/redeliver", nil); code != 409 {
		t.Fatal("obsolete source accepted", code, string(body))
	}
	delete(h.server.cfg.Targets, "app")
	if code, _ := h.admin("POST", "/api/deployments/original/redeliver", nil); code != 409 {
		t.Fatal("removed target accepted", code)
	}
}
