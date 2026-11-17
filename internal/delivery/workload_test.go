package delivery

import (
	"context"
	"encoding/json"
	"errors"
	"strings"
	"testing"
	"time"

	"github.com/shitamachi/forgelet/internal/run"
)

func workloadTarget() Target {
	target := testTarget()
	target.WorkloadPath = "apps/workloads.json"
	target.ImageName = target.Image
	return target
}
func workloadManifest(image string) string {
	return `{"apiVersion":"v1","kind":"List","items":[{"apiVersion":"apps/v1","kind":"Deployment","metadata":{"name":"app","namespace":"apps"},"spec":{"replicas":0,"template":{"spec":{"containers":[{"name":"app","image":"` + image + `","env":[{"name":"KEEP","value":"preserved"}]},{"name":"sidecar","image":"ghcr.io/other/sidecar:stable"}]}}}},{"apiVersion":"apps/v1","kind":"Deployment","metadata":{"name":"worker","namespace":"apps"},"spec":{"template":{"spec":{"containers":[{"name":"app","image":"ghcr.io/test/app@sha256:` + strings.Repeat("c", 64) + `"}]}}}},{"apiVersion":"v1","kind":"ConfigMap","metadata":{"name":"config"},"data":{"number":9007199254740993,"decimal":1.234567890123456789}}]}`
}

func TestWorkloadRewriteSelectsOneContainerAndPreservesJSON(t *testing.T) {
	target := workloadTarget()
	old := "sha256:" + strings.Repeat("a", 64)
	digest := "sha256:" + strings.Repeat("b", 64)
	source := workloadManifest(target.Image + "@" + old)
	output, previous, err := Rewrite([]byte(source), target, digest)
	if err != nil || previous != old || !json.Valid(output) {
		t.Fatal(previous, err, string(output))
	}
	current, err := CurrentImage(output, target)
	if err != nil || current != target.Image+"@"+digest {
		t.Fatal(current, err)
	}
	// An immutable update is the only semantic change, including all unrelated
	// workloads, sidecars, runtime settings and exact JSON numeric values.
	compact := func(source []byte) any {
		dec := json.NewDecoder(strings.NewReader(string(source)))
		dec.UseNumber()
		var v any
		if err := dec.Decode(&v); err != nil {
			t.Fatal(err)
		}
		return v
	}
	got, _ := json.Marshal(compact(output))
	want, _ := json.Marshal(compact([]byte(strings.Replace(source, target.Image+"@"+old, target.Image+"@"+digest, 1))))
	if string(got) != string(want) {
		t.Fatal("unrelated workload fields changed", string(output))
	}
	if !strings.Contains(string(output), "9007199254740993") || !strings.Contains(string(output), "1.234567890123456789") {
		t.Fatal("JSON precision lost")
	}
	target.Image = "ghcr.io/new/app"
	migrated, previous, err := Rewrite([]byte(source), target, digest)
	if err != nil || previous != old || !strings.Contains(string(migrated), target.Image+"@"+digest) {
		t.Fatal("explicit repository migration", err)
	}
	target.ImageName = "ghcr.io/unrelated/app"
	if _, _, err := Rewrite([]byte(source), target, digest); err == nil {
		t.Fatal("accepted unregistered source image repository")
	}
}

func TestWorkloadRewriteYAMLSelectionAndValidation(t *testing.T) {
	target := workloadTarget()
	digest := "sha256:" + strings.Repeat("b", 64)
	source := "apiVersion: apps/v1\nkind: Deployment\nmetadata: {name: app, namespace: apps}\nspec:\n  template:\n    spec:\n      containers:\n        - name: app\n          image: ghcr.io/test/app@sha256:" + strings.Repeat("a", 64) + " # retained\n"
	for _, body := range []string{source, source + "---\napiVersion: v1\nkind: ConfigMap\nmetadata: {name: other}\ndata: {key: value}\n", "- " + strings.ReplaceAll(strings.TrimSuffix(source, "\n"), "\n", "\n  ") + "\n"} {
		out, _, err := Rewrite([]byte(body), target, digest)
		if err != nil || !strings.Contains(string(out), "# retained") {
			t.Fatal(err, string(out))
		}
	}
	for name, body := range map[string]string{
		"wrong namespace":     strings.Replace(source, "namespace: apps", "namespace: other", 1),
		"missing container":   strings.Replace(source, "- name: app", "- name: another", 1),
		"duplicate workload":  source + "---\n" + source,
		"duplicate container": source + "        - name: app\n          image: ghcr.io/test/app\n",
		"duplicate key":       strings.Replace(source, "name: app, namespace", "name: app, name: app, namespace", 1),
		"alias":               strings.Replace(source, "metadata: {", "metadata: &meta {", 1),
	} {
		t.Run(name, func(t *testing.T) {
			if _, _, err := Rewrite([]byte(body), target, digest); err == nil {
				t.Fatal("accepted invalid workload")
			}
		})
	}
}

func TestWorkloadTargetPathCannotEscapeRegisteredDirectory(t *testing.T) {
	for _, path := range []string{"other/deployment.json", "apps/../other/deployment.json", "/apps/deployment.json", ".github/workflows/publish.yml", "apps/manifest.txt"} {
		target := workloadTarget()
		target.WorkloadPath = path
		if target.Validate() == nil {
			t.Fatal("accepted", path)
		}
	}
	for _, paths := range [][2]string{{"apps/kustomization.yaml", "apps/split/workloads.json"}, {"kustomization.yaml", "deployment.yaml"}} {
		target := workloadTarget()
		target.Path, target.WorkloadPath = paths[0], paths[1]
		if err := target.Validate(); err != nil {
			t.Fatal(err)
		}
	}
}

func TestPermanentManifestConflictUnblocksCorrectedTargetSnapshot(t *testing.T) {
	c, s, r, _ := setup(t)
	s.state = run.Succeeded
	later := s.records[0]
	later.ID = "corrected"
	later.Target = workloadTarget()
	s.records = append(s.records, later)
	r.snap.Content = []byte(workloadManifest(later.Target.Image + "@sha256:" + strings.Repeat("a", 64)))
	tick(t, c, 1)
	if s.records[0].State != Conflict || s.records[0].Error == "" || s.records[1].State != Preparing || r.reads != 2 {
		t.Fatal(s.records, r.reads)
	}
	tick(t, c, 2)
	if s.records[1].State != Delivered || r.published != 1 {
		t.Fatal(s.records)
	}
}

func TestQueuedSourceSupersededBeforeReadingBrokenManifest(t *testing.T) {
	c, s, r, _ := setup(t)
	s.state = run.Succeeded
	r.sourceErr = ErrSuperseded
	r.snap.Content = []byte("kind: Kustomization\n")
	tick(t, c, 1)
	if s.records[0].State != Superseded || r.reads != 0 || r.published != 0 {
		t.Fatal(s.records, r.reads)
	}
	tick(t, c, 3)
	if r.reads != 0 {
		t.Fatal("replayed obsolete delivery")
	}
}

func TestPublishedMappingDriftAndImageChangeConverge(t *testing.T) {
	for _, state := range []State{Delivered, Deployed, Degraded} {
		t.Run(string(state), func(t *testing.T) {
			c, s, r, _ := setup(t)
			s.records[0].State = state
			s.records[0].Revision = r.snap.SHA
			r.snap.Content = []byte("kind: Kustomization\n")
			tick(t, c, 1)
			if s.records[0].State != Conflict {
				t.Fatal(s.records)
			}
			reads := r.reads
			tick(t, c, 5)
			if r.reads != reads {
				t.Fatal("permanent drift retried")
			}
		})
	}
	c, s, r, _ := setup(t)
	s.records[0].State = Deployed
	s.records[0].Revision = r.snap.SHA
	r.snap.Content = []byte(strings.Replace(string(manifest(s.records[0].Digest)), testTarget().Image, "ghcr.io/another/app", 1))
	tick(t, c, 1)
	if s.records[0].State != Superseded {
		t.Fatal(s.records)
	}
}

func TestTransientObservationDoesNotUndoDeploymentAndRepollsPromptly(t *testing.T) {
	c, s, _, o := setup(t)
	s.state = run.Succeeded
	tick(t, c, 3)
	o.observation = Observation{Ready: true, Revision: s.records[0].Revision, Image: s.records[0].Target.Image + "@" + s.records[0].Digest}
	tick(t, c, 1)
	now := c.Now()
	c.Now = func() time.Time { return now }
	c.PollInterval = 30 * time.Second
	o.observation.Ready = false
	o.observation.Pending = true
	o.observation.Reason = "Flux is reconciling"
	tick(t, c, 1)
	if s.records[0].State != Deployed || !s.records[0].Observation.Pending {
		t.Fatal(s.records)
	}
	now = now.Add(30 * time.Second)
	o.observation.Pending = false
	o.observation.Reason = "Deployment ready replicas: 0/1"
	tick(t, c, 1)
	if s.records[0].State != Degraded || s.records[0].Observation.Reason != o.observation.Reason {
		t.Fatal(s.records)
	}
	now = now.Add(30 * time.Second)
	o.observation.Ready = true
	o.observation.Reason = ""
	tick(t, c, 1)
	if s.records[0].State != Deployed || !s.records[0].Observation.Ready {
		t.Fatal("recovery inherited healthy two-minute delay", s.records)
	}
}

func TestRedeliveryUsesCurrentTargetWithoutMutatingHistory(t *testing.T) {
	c, s, r, o := setup(t)
	s.state = run.Succeeded
	s.records[0].State = Conflict
	s.records[0].Error = "target image mapping is missing"
	target := workloadTarget()
	original := s.records[0]
	retry, err := c.Redeliver(t.Context(), original.ID, target)
	if err != nil || retry.RetryOf != original.ID || retry.Target.WorkloadPath != target.WorkloadPath || retry.Digest != original.Digest {
		t.Fatal(retry, err)
	}
	again, err := c.Redeliver(t.Context(), original.ID, target)
	if err != nil || again.ID != retry.ID || len(s.records) != 2 || s.records[0].Error != original.Error || s.records[0].Target.WorkloadPath != "" {
		t.Fatal("history or idempotence", s.records, err)
	}
	r.snap.Content = []byte(workloadManifest(target.Image + "@" + retry.Digest))
	tick(t, c, 1)
	if s.records[1].State != Delivered || s.records[1].Revision != r.snap.SHA || r.published != 0 {
		t.Fatal("same image was republished", s.records)
	}
	o.observation = Observation{Ready: true, Revision: r.snap.SHA, Image: target.Image + "@" + retry.Digest}
	tick(t, c, 1)
	if s.records[1].State != Deployed {
		t.Fatal(s.records)
	}
	for _, change := range []func(*Target){func(t *Target) { t.Image = "ghcr.io/another/app" }, func(t *Target) { t.SourceRepository = "another/source" }, func(t *Target) { t.Name = "another" }} {
		candidate := target
		change(&candidate)
		if _, err := c.Redeliver(t.Context(), original.ID, candidate); err == nil {
			t.Fatal("accepted changed artifact identity")
		}
	}
	target.WorkloadPath = "apps/another.json"
	r.sourceErr = ErrSuperseded
	if _, err := c.Redeliver(t.Context(), original.ID, target); err == nil {
		t.Fatal("accepted obsolete source")
	}
}

type lostPreparationRead struct {
	*memoryStore
	lost bool
}

func (s *lostPreparationRead) GetDelivery(ctx context.Context, id string) (Record, error) {
	if id == "one" && !s.lost && s.records[0].State == Preparing {
		s.lost = true
		return Record{}, errors.New("transient read failure after preparation")
	}
	return s.memoryStore.GetDelivery(ctx, id)
}
func TestLostPreparationReadRetainsGitOpsBranchReservation(t *testing.T) {
	c, s, r, _ := setup(t)
	s.state = run.Succeeded
	c.Store = &lostPreparationRead{memoryStore: s}
	second := s.records[0]
	second.ID = "second"
	second.Target.Name = "another"
	s.records = append(s.records, second)
	if c.Tick(t.Context()) == nil {
		t.Fatal("missing simulated read failure")
	}
	if s.records[0].State != Preparing || s.records[1].State != Queued || r.reads != 1 {
		t.Fatal("lost preparation read released branch", s.records, r.reads)
	}
	tick(t, c, 3)
	if s.records[0].State != Delivered || s.records[1].State != Preparing || s.records[1].Parent != s.records[0].Commit {
		t.Fatal("later writer used stale snapshot", s.records)
	}
}
