package server

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"strings"
	"testing"
	"time"

	gh "github.com/shitamachi/forgelet/internal/provider/github"
)

type sourceFake struct {
	*onboardingFake
	branches  []gh.Branch
	commits   []gh.Commit
	commit    gh.Commit
	branchErr error
	commitErr error
	errorErr  error

	installation int64
	repository   string
	ref          string
	limit        int
}

func (f *sourceFake) Branches(_ context.Context, installation int64, repository string) ([]gh.Branch, error) {
	f.installation, f.repository = installation, repository
	return f.branches, f.branchErr
}

func (f *sourceFake) Commits(_ context.Context, installation int64, repository, ref string, limit int) ([]gh.Commit, error) {
	f.installation, f.repository, f.ref, f.limit = installation, repository, ref, limit
	return f.commits, f.commitErr
}

func (f *sourceFake) Commit(_ context.Context, installation int64, repository, sha string) (gh.Commit, error) {
	f.installation, f.repository, f.ref = installation, repository, sha
	return f.commit, f.errorErr
}

func sourceHarness(t *testing.T) (*harness, *sourceFake) {
	t.Helper()
	h, onboarding := onboardingHarness(t)
	when := time.Date(2026, 12, 30, 2, 20, 0, 0, time.UTC)
	branchSHA := strings.Repeat("b", 40)
	fake := &sourceFake{
		onboardingFake: onboarding,
		branches:       []gh.Branch{{Name: "main", SHA: testSHA}, {Name: "feature/manual", SHA: branchSHA}},
		commits: []gh.Commit{
			{SHA: testSHA, Date: when, Author: "Alice", Message: "Add manual pickers"},
			{SHA: branchSHA, Date: when.Add(-time.Hour), Author: "Bob", Message: "Older commit"},
		},
		commit: gh.Commit{SHA: testSHA, Date: when, Author: "Alice", Message: "Add manual pickers"},
	}
	h.server.provider = fake
	code, body := h.admin("POST", "/api/github/enable", onboardingInput{RepositoryID: 123, Version: 0})
	if code != 200 {
		t.Fatalf("enable: %d %s", code, body)
	}
	return h, fake
}

func TestRepositorySourceEndpoints(t *testing.T) {
	h, fake := sourceHarness(t)
	code, body := h.admin("GET", "/api/repositories/me/repo/branches", nil)
	if code != 200 {
		t.Fatalf("branches: %d %s", code, body)
	}
	var branches repositoryBranchesResponse
	if err := json.Unmarshal(body, &branches); err != nil || branches.DefaultBranch != "main" || len(branches.Branches) != 2 || branches.Branches[0].Name != "main" {
		t.Fatalf("branches response: %s %v", body, err)
	}
	if fake.installation != 42 || fake.repository != "me/repo" {
		t.Fatalf("installation/repo: %d %s", fake.installation, fake.repository)
	}

	code, body = h.admin("GET", "/api/repositories/me/repo/commits?ref=refs/heads/main&limit=10", nil)
	if code != 200 {
		t.Fatalf("commits: %d %s", code, body)
	}
	var commits []gh.Commit
	if err := json.Unmarshal(body, &commits); err != nil || len(commits) != 2 || commits[0].SHA != testSHA || commits[0].Message != "Add manual pickers" || commits[0].Date.IsZero() {
		t.Fatalf("commits response: %s %v", body, err)
	}
	if fake.ref != "refs/heads/main" || fake.limit != 10 {
		t.Fatalf("commits params: ref=%q limit=%d", fake.ref, fake.limit)
	}

	code, body = h.admin("GET", "/api/repositories/me/repo/commits/"+testSHA, nil)
	if code != 200 {
		t.Fatalf("commit: %d %s", code, body)
	}
	var commit gh.Commit
	if err := json.Unmarshal(body, &commit); err != nil || commit.SHA != testSHA || commit.Author != "Alice" {
		t.Fatalf("commit response: %s %v", body, err)
	}
	if fake.ref != testSHA {
		t.Fatalf("requested commit sha: %q", fake.ref)
	}

	// The catalog supplies the installation when an older registered repository
	// does not persist one itself.
	m := getManagement(t, h)
	for i := range m.Repositories {
		if m.Repositories[i].Name == "me/repo" {
			m.Repositories[i].InstallationID = 0
		}
	}
	putManagement(t, h, m, 200)
	code, body = h.admin("POST", "/api/management/inspect", map[string]string{"repository": "me/repo", "sha": testSHA})
	if code != 200 || !strings.Contains(string(body), ".github/workflows/ci.yml") {
		t.Fatalf("inspect with catalog installation: %d %s", code, body)
	}
}

func TestInspectWorkflowsReportsDeclaredAndMatchingManualEvents(t *testing.T) {
	h, fake := sourceHarness(t)
	ci := "on:\n  push:\n    branches-ignore: [main]\n  pull_request:\n  workflow_call:\njobs:\n  check:\n    runs-on: homelab\n    steps:\n      - run: echo ok\n"
	dispatch := "on:\n  workflow_dispatch:\njobs:\n  check:\n    runs-on: homelab\n    steps:\n      - run: echo ok\n"
	paths := "on:\n  push:\n    paths: ['src/**']\njobs:\n  check:\n    runs-on: homelab\n    steps:\n      - run: echo ok\n"
	fake.files = map[string][]byte{
		".github/workflows/ci.yml":       []byte(ci),
		".github/workflows/dispatch.yml": []byte(dispatch),
		".github/workflows/paths.yml":    []byte(paths),
	}
	for _, tc := range []struct {
		ref  string
		ci   []string
		want bool
	}{
		{ref: "refs/heads/main", ci: nil, want: true},
		{ref: "refs/heads/feature/x", ci: []string{"push"}, want: true},
		{ref: "", ci: nil, want: false},
	} {
		code, body := h.admin("POST", "/api/management/inspect", map[string]string{"repository": "me/repo", "sha": testSHA, "ref": tc.ref})
		if code != 200 {
			t.Fatalf("inspect ref=%q: %d %s", tc.ref, code, body)
		}
		var workflows []InspectedWorkflow
		if err := json.Unmarshal(body, &workflows); err != nil {
			t.Fatal(err)
		}
		if len(workflows) != 3 {
			t.Fatalf("inspect ref=%q: %s", tc.ref, body)
		}
		byPath := map[string]InspectedWorkflow{}
		for _, item := range workflows {
			byPath[item.Path] = item
		}
		ciItem := byPath[".github/workflows/ci.yml"]
		if strings.Join(ciItem.Events, ",") != "push,pull_request,workflow_call" || ciItem.ManualChecked != tc.want || strings.Join(ciItem.ManualEvents, ",") != strings.Join(tc.ci, ",") {
			t.Fatalf("ci ref=%q: %+v", tc.ref, ciItem)
		}
		dispatchItem := byPath[".github/workflows/dispatch.yml"]
		if tc.want && strings.Join(dispatchItem.ManualEvents, ",") != "workflow_dispatch" {
			t.Fatalf("dispatch ref=%q: %+v", tc.ref, dispatchItem)
		}
		if pathsItem := byPath[".github/workflows/paths.yml"]; tc.want && len(pathsItem.ManualEvents) != 0 {
			t.Fatalf("path filter without changed files became manual event: %+v", pathsItem)
		}
	}
}

func TestRepositorySourceValidationAuthorizationAndErrors(t *testing.T) {
	h, fake := sourceHarness(t)
	for _, path := range []string{
		"/api/repositories/me/repo/commits",
		"/api/repositories/me/repo/commits?ref=refs/remotes/main",
		"/api/repositories/me/repo/commits?ref=refs/heads/bad%20name",
		"/api/repositories/me/repo/commits?ref=refs/heads/main&limit=0",
		"/api/repositories/me/repo/commits?ref=refs/heads/main&limit=101",
		"/api/repositories/me/repo/commits?ref=refs/heads/main&limit=bad",
		"/api/repositories/me/repo/commits/main",
	} {
		if code, body := h.admin("GET", path, nil); code != http.StatusBadRequest {
			t.Errorf("%s: %d %s", path, code, body)
		}
	}
	if code, _ := h.admin("GET", "/api/repositories/me/missing/branches", nil); code != http.StatusBadRequest {
		t.Fatalf("missing repository accepted: %d", code)
	}

	fake.branchErr = errors.New("github unavailable")
	fake.commitErr = errors.New("github unavailable")
	fake.errorErr = errors.New("github unavailable")
	for _, path := range []string{
		"/api/repositories/me/repo/branches",
		"/api/repositories/me/repo/commits?ref=refs/heads/main",
		"/api/repositories/me/repo/commits/" + testSHA,
	} {
		if code, _ := h.admin("GET", path, nil); code != http.StatusBadGateway {
			t.Errorf("%s after provider failure: %d", path, code)
		}
	}

	if _, err := h.server.mutateAuthorization(t.Context(), func(state *GitHubAuthorization) error {
		state.Quarantined = []int64{42}
		return nil
	}); err != nil {
		t.Fatal(err)
	}
	if code, _ := h.admin("GET", "/api/repositories/me/repo/branches", nil); code != http.StatusUnprocessableEntity {
		t.Fatalf("quarantined installation readable: %d", code)
	}

	h2, _ := onboardingHarness(t)
	if code, _ := h2.admin("POST", "/api/github/enable", onboardingInput{RepositoryID: 123, Version: 0}); code != 200 {
		t.Fatalf("enable without browser: %d", code)
	}
	if code, _ := h2.admin("GET", "/api/repositories/me/repo/branches", nil); code != http.StatusServiceUnavailable {
		t.Fatalf("missing source provider: %d", code)
	}
}
