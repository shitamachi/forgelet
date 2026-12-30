//go:build integration

package integration_test

import (
	"context"
	"encoding/json"
	"net/http"
	"os"
	"path/filepath"
	"runtime"
	"strings"
	"testing"
	"time"

	corev1 "k8s.io/api/core/v1"
	apierrors "k8s.io/apimachinery/pkg/api/errors"
	metav1 "k8s.io/apimachinery/pkg/apis/meta/v1"
	"k8s.io/client-go/kubernetes"

	"github.com/shitamachi/forgelet/internal/executor"
	"github.com/shitamachi/forgelet/internal/run"
)

func configureExternalFixture(config *corev1.ConfigMap) {
	config.Data["forgelet.yaml"] = strings.Replace(config.Data["forgelet.yaml"], "  - test/project\n", "  - test/project\n  - test/runner-other\n", 1)
	config.Data["forgelet.yaml"] += `
runner_fallbacks:
  portable: homelab
`
}

func testExternalRunner(t *testing.T, ctx context.Context, client *kubernetes.Clientset, httpClient *http.Client, endpoint string,
	create func(*testing.T, string) run.Run, get func(*testing.T, string) run.Run) {
	t.Run("external desktop runner shares capacity and survives control plane restart", func(t *testing.T) {
		const profile = "web-macos-arm64"
		var pairing struct{ ID, Secret string }
		must(t, json.Unmarshal(api(t, ctx, httpClient, endpoint, "POST", "/runner/v1/pair", map[string]string{
			"hostname": profile, "os": "darwin", "arch": "arm64",
		}, "", 200), &pairing))
		api(t, ctx, httpClient, endpoint, "POST", "/api/runner-pairings/"+pairing.ID+"/approve", map[string]string{"name": profile}, token, 200)
		var registration struct{ Token string }
		must(t, json.Unmarshal(api(t, ctx, httpClient, endpoint, "GET", "/runner/v1/pair/"+pairing.ID, nil, pairing.Secret, 200), &registration))
		mac := create(t, `on: push
jobs:
  native:
    runs-on: macos-arm64
    steps:
      - run: |
          uname -s > platform.txt
          echo external-before
          while [ ! -f resume ]; do sleep 0.1; done
          echo external-after
      - uses: actions/upload-artifact@v4
        with: {name: native-platform, path: platform.txt}
`)
		macJob := mac.Jobs[0]
		poll := map[string]string{"attempt": "frja_" + strings.Repeat("b", 64)}
		pod := create(t, `on: push
jobs:
  occupy:
    strategy:
      matrix:
        index: [1, 2]
    runs-on: homelab
    steps:
      - run: sleep 180
`)
		waitFor(t, ctx, "both slots occupied by Pod jobs", func() bool {
			jobs := get(t, pod.ID).Jobs
			return jobs[0].State == run.Running && jobs[1].State == run.Running
		})
		api(t, ctx, httpClient, endpoint, "POST", "/runner/v1/poll", poll, registration.Token, 204)
		if job := get(t, mac.ID).Jobs[0]; job.State != run.Queued || job.PodUID != "" {
			t.Fatalf("offline desktop job should remain queued: %+v", job)
		}
		api(t, ctx, httpClient, endpoint, "POST", "/api/runs/"+pod.ID+"/cancel", nil, token, 200)
		waitFor(t, ctx, "Pod slots released", func() bool { return get(t, pod.ID).State == run.Cancelled })
		api(t, ctx, httpClient, endpoint, "PUT", "/api/runners/"+profile+"/pause", map[string]bool{"paused": true}, token, 200)
		api(t, ctx, httpClient, endpoint, "POST", "/runner/v1/poll", poll, registration.Token, 204)
		api(t, ctx, httpClient, endpoint, "PUT", "/api/runners/"+profile+"/pause", map[string]bool{"paused": false}, token, 200)
		// No tag from the client can satisfy an operator restriction. Test it
		// before the grant and check both sides of the binding after restart.
		var management struct{ Version int }
		must(t, json.Unmarshal(api(t, ctx, httpClient, endpoint, "GET", "/api/management", nil, token, 200), &management))
		saveRule := func(mode string, tags []string) {
			must(t, json.Unmarshal(api(t, ctx, httpClient, endpoint, "PUT", "/api/runner-policy", map[string]any{
				"version": management.Version, "repository": "test/project", "policy": map[string]any{"mode": mode, "tags": tags},
			}, token, 200), &management))
		}
		saveRule("limited", []string{"lab"})
		api(t, ctx, httpClient, endpoint, "POST", "/runner/v1/poll", poll, registration.Token, 204)
		setTags := func(tags []string) {
			var devices []struct {
				Name    string
				Version string `json:"tag_version"`
			}
			must(t, json.Unmarshal(api(t, ctx, httpClient, endpoint, "GET", "/api/runners", nil, token, 200), &devices))
			for _, d := range devices {
				if d.Name == profile {
					api(t, ctx, httpClient, endpoint, "PUT", "/api/runners/"+profile+"/tags", map[string]any{"version": d.Version, "tags": tags}, token, 200)
					return
				}
			}
			t.Fatal("paired runner missing")
		}
		setTags([]string{"lab"})
		var grant run.ExternalGrant
		must(t, json.Unmarshal(api(t, ctx, httpClient, endpoint, "POST", "/runner/v1/poll", poll, registration.Token, 200), &grant))
		if grant.JobID != macJob.ID || grant.RunID != mac.ID {
			t.Fatalf("wrong grant: %+v", grant)
		}
		api(t, ctx, httpClient, endpoint, "POST", "/runner/v1/poll", poll, registration.Token, 200)
		api(t, ctx, httpClient, endpoint, "POST", "/internal/jobs/"+macJob.ID+"/claim", nil, poll["attempt"], 401)
		dir := t.TempDir()
		localCtx, cancel := context.WithCancel(ctx)
		done := make(chan struct{})
		var executionErr error
		go func() {
			defer close(done)
			executionErr = executor.RunRemote(localCtx, executor.RemoteOptions{URL: endpoint, JobID: macJob.ID,
				AttemptToken: poll["attempt"], Workspace: dir, Client: httpClient, RetryTimeout: 45 * time.Second})
		}()
		t.Cleanup(func() {
			cancel()
			// A failing assertion must also stop the local process.
			select {
			case <-done:
			case <-time.After(time.Second):
			}
		})
		platformPath := filepath.Join(dir, "platform.txt")
		waitFor(t, ctx, "external executor wrote local workspace", func() bool {
			data, err := os.ReadFile(platformPath)
			want := "Linux"
			if runtime.GOOS == "darwin" {
				want = "Darwin"
			}
			return err == nil && strings.TrimSpace(string(data)) == want
		})
		restartServer(t, ctx, client, httpClient, endpoint)
		waitFor(t, ctx, "runner repository authorization revalidated", func() bool {
			var view struct {
				Repositories map[string]struct {
					State string `json:"state"`
				} `json:"repositories"`
			}
			must(t, json.Unmarshal(api(t, ctx, httpClient, endpoint, "GET", "/api/github/authorization", nil, token, 200), &view))
			return view.Repositories["test/project"].State == "authorized"
		})
		routing := api(t, ctx, httpClient, endpoint, "GET", "/api/runner-routing?runner="+profile+"&profile=macos-arm64", nil, token, 200)
		if !strings.Contains(string(routing), `"tags":["lab"]`) || !strings.Contains(string(routing), `"reason":"busy"`) {
			t.Fatalf("routing after restart: %s", routing)
		}
		poll["job_id"] = macJob.ID
		api(t, ctx, httpClient, endpoint, "POST", "/runner/v1/renew", poll, registration.Token, 200)
		if job := get(t, mac.ID).Jobs[0]; job.State != run.Running || job.RunnerID != profile || job.AttemptID == "" || job.PodUID != "" {
			t.Fatalf("external attempt changed on server restart: %+v", job)
		}
		_, err := client.CoreV1().Pods("forgelet").Get(ctx, macJob.PodName, metav1.GetOptions{})
		if !apierrors.IsNotFound(err) {
			t.Fatalf("external attempt unexpectedly has a Pod: %v", err)
		}
		must(t, os.WriteFile(filepath.Join(dir, "resume"), nil, 0600))
		select {
		case <-done:
			must(t, executionErr)
		case <-time.After(20 * time.Second):
			t.Fatal("external runner did not report completion")
		}
		final := get(t, mac.ID)
		if final.State != run.Succeeded || final.Jobs[0].Result.LastLogSeq == 0 {
			t.Fatalf("external run did not succeed with logs: %+v", final)
		}
		artifacts := api(t, ctx, httpClient, endpoint, "GET", "/api/runs/"+mac.ID+"/artifacts", nil, token, 200)
		if !strings.Contains(string(artifacts), "native-platform") {
			t.Fatalf("missing desktop artifact: %s", artifacts)
		}
		second := createPublicWorkflow(t, ctx, httpClient, endpoint, map[string]any{
			"repository": "test/runner-other", "sha": strings.Repeat("a", 40), "ref": "refs/heads/main",
			"workflow": "on: push\njobs:\n  native:\n    runs-on: macos-arm64\n    steps:\n      - run: echo second-repository\n",
		})
		poll["attempt"] = "frja_" + strings.Repeat("c", 64)
		delete(poll, "job_id")
		must(t, json.Unmarshal(api(t, ctx, httpClient, endpoint, "POST", "/runner/v1/poll", poll, registration.Token, 200), &grant))
		if grant.Repository != second.Repository || grant.JobID != second.Jobs[0].ID {
			t.Fatalf("same credential did not receive the other repository: %+v", grant)
		}
		must(t, executor.RunRemote(ctx, executor.RemoteOptions{URL: endpoint, JobID: grant.JobID,
			AttemptToken: poll["attempt"], Workspace: t.TempDir(), Client: httpClient}))
		if job := get(t, second.ID).Jobs[0]; job.State != run.Succeeded || job.RunnerID != profile || job.PodUID != "" {
			t.Fatalf("other repository was not executed by the same runner: %+v", job)
		}
		var replacement struct{ Token string }
		must(t, json.Unmarshal(api(t, ctx, httpClient, endpoint, "POST", "/api/runners/"+profile+"/rotate", nil, token, 200), &replacement))
		poll["attempt"] = "frja_" + strings.Repeat("d", 64)
		api(t, ctx, httpClient, endpoint, "POST", "/runner/v1/poll", poll, registration.Token, 401)
		api(t, ctx, httpClient, endpoint, "POST", "/runner/v1/poll", poll, replacement.Token, 204)

		const portable = `on: push
jobs:
  native:
    runs-on: portable
    steps:
      - run: uname -sm
`
		preferred := create(t, portable)
		must(t, json.Unmarshal(api(t, ctx, httpClient, endpoint, "POST", "/runner/v1/poll", poll, replacement.Token, 200), &grant))
		if grant.JobID != preferred.Jobs[0].ID {
			t.Fatalf("wrong portable Runner grant: %+v", grant)
		}
		must(t, executor.RunRemote(ctx, executor.RemoteOptions{URL: endpoint, JobID: grant.JobID,
			AttemptToken: poll["attempt"], Workspace: t.TempDir(), Client: httpClient}))
		if job := get(t, preferred.ID).Jobs[0]; job.State != run.Succeeded || job.RunnerID != profile || job.PodUID != "" {
			t.Fatalf("portable job should run on the available Runner: %+v", job)
		}

		// A ready but untagged runner must not hold up the Pod fallback.
		setTags([]string{})
		api(t, ctx, httpClient, endpoint, "POST", "/runner/v1/poll", map[string]string{"attempt": "frja_" + strings.Repeat("e", 64)}, replacement.Token, 204)
		fallback := create(t, portable)
		waitFor(t, ctx, "portable job executed in a real fallback Pod", func() bool {
			job := get(t, fallback.ID).Jobs[0]
			if job.State.Terminal() && job.State != run.Succeeded {
				t.Fatalf("Pod fallback failed: %+v", job.Result)
			}
			return job.State == run.Succeeded && job.PodUID != "" && job.Profile == "homelab" && job.RunnerID == ""
		})
		saveRule("inherit", nil)
	})
}
