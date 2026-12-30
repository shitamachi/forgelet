package server

import (
	"encoding/json"
	"strings"
	"testing"
	"time"

	"github.com/shitamachi/forgelet/internal/kube"
	"github.com/shitamachi/forgelet/internal/run"
)

func policyHarness(t *testing.T) *harness {
	t.Helper()
	return externalHarnessWith(t, 2, func(h *harness) {
		h.cfg.Profiles["ubuntu-latest"] = kube.Profile{Image: "executor:act", Act: &kube.ActProfile{RunnerImage: "registry.test/tools@sha256:" + strings.Repeat("a", 64)}}
		h.cfg.RunnerActImage = "registry.test/engine@sha256:" + strings.Repeat("b", 64)
		h.cfg.RunnerRegistryConfig = t.TempDir()
		h.cfg.RunnerFallbacks = map[string]string{"ubuntu-latest": "ubuntu-latest"}
		h.cfg.SecretKey = make([]byte, 32)
	})
}

func (h *harness) policyRequest(method, path string, value any, want int) []byte {
	h.t.Helper()
	code, body := h.admin(method, path, value)
	if code != want {
		h.t.Fatalf("%s %s: got %d want %d: %s", method, path, code, want, body)
	}
	return body
}

func (h *harness) changeRule(rule RunnerPolicy) {
	h.t.Helper()
	h.policyRequest("PUT", "/api/runner-policy", map[string]any{"repository": "me/repo", "version": h.server.management().Version, "policy": rule, "confirm_trust": true}, 200)
}

func (h *harness) tagRunner(tags ...string) map[string]any {
	h.t.Helper()
	var views []runnerView
	if err := json.Unmarshal(h.policyRequest("GET", "/api/runners", nil, 200), &views); err != nil {
		h.t.Fatal(err)
	}
	input := map[string]any{"tags": append([]string{}, tags...), "version": views[0].TagVersion}
	h.policyRequest("PUT", "/api/runners/"+macProfile+"/tags", input, 200)
	return input
}

func (h *harness) routeView(query string) routingView {
	h.t.Helper()
	var view routingView
	data := h.policyRequest("GET", "/api/runner-routing?runner="+macProfile+"&profile=ubuntu-latest"+query, nil, 200)
	if err := json.Unmarshal(data, &view); err != nil || len(view.Repositories) != 1 || strings.Contains(string(data), "digest") || strings.Contains(string(data), "registry.test") {
		h.t.Fatalf("invalid diagnostics: %s %v", data, err)
	}
	return view
}

func (h *harness) actPoll(nonce string, want int) {
	h.t.Helper()
	ready, err := json.Marshal(approvedRunnerContainers(h.cfg))
	if err != nil {
		h.t.Fatal(err)
	}
	// A self-reported label must never pass for an administrative tag.
	headers := map[string]string{"Authorization": "Bearer " + testMachineToken, "Content-Type": "application/json", run.RunnerLabelsHeader: "linux-amd64-wsl2,avx2", run.RunnerContainersHeader: string(ready)}
	code, body := h.request("POST", "/runner/v1/poll", `{"attempt":"frja_`+strings.Repeat(nonce, 64)+`"}`, headers)
	if code != want {
		h.t.Fatalf("poll: %d want %d: %s", code, want, body)
	}
}

const actPolicyWorkflow = "on: push\njobs:\n  check:\n    runs-on: ubuntu-latest\n    steps: [{run: echo ok}]\n"

func TestRunnerPolicyRouting(t *testing.T) {
	h := policyHarness(t)
	h.actPoll("a", 204)
	if why := h.routeView("").Repositories[0].Match.Reason; why != "act_denied" {
		t.Fatal(why)
	}
	h.changeRule(RunnerPolicy{Mode: "limited", Tags: []string{"lab", "avx2"}, Profiles: []string{"ubuntu-latest"}})
	h.tagRunner("lab")
	h.actPoll("b", 204)
	match := h.routeView("").Repositories[0].Match
	if match.Reason != "tags" || strings.Join(match.Missing, ",") != "avx2" {
		t.Fatal(match)
	}
	item := h.manual(actPolicyWorkflow)
	h.actPoll("c", 204)
	h.tick()
	if job := podScheduleRun(h, item.ID).Jobs[0]; job.PodUID == "" || job.RunnerID != "" {
		t.Fatal("tag mismatch held Pod slot")
	}
	h.tagRunner("avx2", "lab")
	h.http.Close()
	h.start()
	if why := h.routeView("").Repositories[0].Match.Reason; why != "no_poll" {
		t.Fatal(why)
	}
	h.actPoll("d", 204)
	view := h.routeView("&recent=1")
	if len(view.Jobs) != 1 || view.Jobs[0].Actual != "Pod" || view.Jobs[0].Match.State != "ready" {
		t.Fatalf("recent route: %+v", view)
	}
	for q, reason := range map[string]string{"&event=tag": "event", "&event=pull_request": "event", "&secrets=true": "secrets_denied", "&event=workflow_dispatch": ""} {
		if got := h.routeView(q).Repositories[0].Match.Reason; got != reason {
			t.Fatalf("query %q: %q", q, got)
		}
	}
	if code, _ := submitWorkflow(t, h, runnerSecretWorkflow); code != 422 {
		t.Fatal(code)
	}
	second := h.manual(actPolicyWorkflow)
	h.tick()
	h.actPoll("e", 200)
	if job := podScheduleRun(h, second.ID).Jobs[0]; job.RunnerID != macProfile || job.PodUID != "" {
		t.Fatal("job did not reach tagged runner")
	}
	h.tagRunner("lab")
	h.actPoll("e", 409)
	if code, _ := h.externalRequest("/jobs/"+second.Jobs[0].ID+"/claim", "frja_"+strings.Repeat("e", 64), nil); code != 403 {
		t.Fatal(code)
	}
}

func TestRunnerPolicyAuthorization(t *testing.T) {
	h := policyHarness(t)
	if code, _ := h.request("PUT", "/api/runner-policy", "{}", nil); code != 401 {
		t.Fatal(code)
	}
	for _, rule := range []RunnerPolicy{{Mode: "trusted"}, {Mode: "other"}, {Mode: "pod", Tags: []string{"ok"}}, {Mode: "limited", Tags: []string{"gpu", "gpu"}}, {Mode: "limited", Profiles: []string{"missing"}}, {Mode: "limited", Tags: []string{"bad tag"}}} {
		h.policyRequest("PUT", "/api/runner-policy", map[string]any{"version": 0, "repository": "me/repo", "policy": rule}, 422)
	}
	old := h.tagRunner("lab")
	h.policyRequest("PUT", "/api/runners/"+macProfile+"/tags", old, 409)
	h.changeRule(RunnerPolicy{Mode: "trusted", Tags: []string{"lab"}})
	h.policyRequest("PUT", "/api/runner-policy", map[string]any{"version": 0, "repository": "me/repo", "policy": RunnerPolicy{Mode: "pod"}}, 409)
	m := h.server.management()
	m.Repositories = []RepositoryConfig{{Name: "me/repo", Enabled: true}}
	h.policyRequest("PUT", "/api/management", m, 200)
	if h.server.management().Repositories[0].RunnerPolicy == nil {
		t.Fatal("older client silently removed access restriction")
	}
	m.Version++
	m.Repositories[0].RunnerPolicy = &RunnerPolicy{Mode: "trusted"}
	h.policyRequest("PUT", "/api/management", m, 400)
	item := h.manual(runnerSecretWorkflow)
	attempt := "frja_" + strings.Repeat("a", 64)
	if code, _ := h.externalRequest("/poll", testMachineToken, runnerRequest{Attempt: attempt}); code != 200 {
		t.Fatal(code)
	}
	jobID := item.Jobs[0].ID
	if code, _ := h.externalRequest("/jobs/"+jobID+"/claim", attempt, nil); code != 200 {
		t.Fatal(code)
	}
	h.changeRule(RunnerPolicy{Mode: "limited"})
	if code, _ := h.request("GET", "/runner/v1/jobs/"+jobID+"/credentials", "", map[string]string{"Authorization": "Bearer " + attempt}); code != 403 {
		t.Fatal(code)
	}
	if code, _ := h.externalRequest("/renew", testMachineToken, runnerRequest{Attempt: attempt, JobID: jobID}); code != 403 {
		t.Fatal(code)
	}
}

func TestRunnerPolicyLimitedAndFallback(t *testing.T) {
	h := policyHarness(t)
	h.server.cfg.RunnerSecrets = []string{"me/repo"}
	h.changeRule(RunnerPolicy{Mode: "limited"})
	secret := strings.Replace(runnerSecretWorkflow, macProfile, "ubuntu-latest", 1)
	if h.manual(secret).Jobs[0].Plan.External {
		t.Fatal("limited rule granted repository secret access")
	}
	for _, p := range []run.Plan{{PackageTokenSecret: "TOKEN"}, {Permissions: map[string]string{"packages": "write"}}, {SecretBindings: map[string]string{"a": "b"}}, {RequiredSecrets: []string{"x"}}} {
		if h.server.policyFor("me/repo").permits(p, nil) {
			t.Fatal("limited rule granted protected input")
		}
	}
	h.changeRule(RunnerPolicy{Mode: "inherit"})
	if !h.manual(secret).Jobs[0].Plan.External {
		t.Fatal("did not restore YAML trust")
	}
	h.changeRule(RunnerPolicy{Mode: "pod"})
	h.actPoll("a", 204)
	h.tick()
	if h.runtime.created != 2 {
		t.Fatal("revoked runner blocked Pod fallback")
	}
	if code, _ := submitWorkflow(t, h, strings.Replace(actPolicyWorkflow, "ubuntu-latest", macProfile, 1)); code != 422 {
		t.Fatal(code)
	}
}

func TestRunnerRoutingReadiness(t *testing.T) {
	h := policyHarness(t)
	view := h.routeView("")
	if len(view.Environments) != len(view.Profiles) {
		t.Fatalf("missing profile details: %+v", view)
	}
	for i, environment := range view.Environments {
		ubuntu := view.Profiles[i] == "ubuntu-latest"
		if environment.Name != view.Profiles[i] || environment.Act != ubuntu || environment.Fallback != ubuntu {
			t.Fatalf("wrong execution environment: %+v", environment)
		}
	}
	h.changeRule(RunnerPolicy{Mode: "limited"})
	if code, _ := h.externalRequest("/poll", testMachineToken, runnerRequest{Attempt: "frja_" + strings.Repeat("a", 64)}); code != 204 {
		t.Fatal(code)
	}
	if why := h.routeView("").Repositories[0].Match.Reason; why != "environment" {
		t.Fatal(why)
	}
	h.actPoll("b", 204)
	now := h.server.now().Add(runnerReadyWindow + time.Second)
	h.server.now = func() time.Time { return now }
	if why := h.routeView("").Repositories[0].Match.Reason; why != "no_poll" {
		t.Fatal(why)
	}
	h.policyRequest("PUT", "/api/runners/"+macProfile+"/pause", map[string]bool{"paused": true}, 200)
	if why := h.routeView("").Repositories[0].Match.Reason; why != "paused" {
		t.Fatal(why)
	}
}

func TestRunnerRoutingDefaultsToDeviceReportedProfile(t *testing.T) {
	h := policyHarness(t)
	h.actPoll("a", 204)
	var view routingView
	data := h.policyRequest("GET", "/api/runner-routing?runner="+macProfile, nil, 200)
	if err := json.Unmarshal(data, &view); err != nil {
		t.Fatal(err)
	}
	if view.Profile != "linux-amd64-wsl2" {
		t.Fatalf("default profile = %q, want device label linux-amd64-wsl2", view.Profile)
	}
	// Without a selected device the legacy default remains ubuntu-latest.
	data = h.policyRequest("GET", "/api/runner-routing", nil, 200)
	if err := json.Unmarshal(data, &view); err != nil || view.Profile != "ubuntu-latest" {
		t.Fatalf("legacy default = %q, %v", view.Profile, err)
	}
}
