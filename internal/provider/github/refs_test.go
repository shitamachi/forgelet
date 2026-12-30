package github

import (
	"net/http"
	"strings"
	"testing"
	"time"
)

func TestBranchesPaginationAndValidation(t *testing.T) {
	requested := map[string]int{}
	client, _, _ := testClient(t, func(w http.ResponseWriter, r *http.Request) {
		if strings.HasSuffix(r.URL.Path, "/access_tokens") {
			writeToken(t, w)
			return
		}
		if r.URL.Path != "/repos/owner/repo/branches" || r.Header.Get("Authorization") != "Bearer installation-secret" {
			t.Errorf("unexpected request %s", r.URL)
		}
		requested[r.URL.Query().Get("page")]++
		if r.URL.Query().Get("per_page") != "100" {
			t.Errorf("per_page=%q", r.URL.Query().Get("per_page"))
		}
		count := 100
		if r.URL.Query().Get("page") == "2" {
			count = 2
		}
		batch := make([]map[string]any, 0, count)
		for i := range count {
			name := "a" + string(rune('0'+i/10)) + string(rune('0'+i%10))
			if r.URL.Query().Get("page") == "2" {
				name = "zeta"
				if i == 1 {
					name = "dev"
				}
			}
			sha := strings.Repeat("a", 40)
			if i%100 == 99 {
				sha = strings.Repeat("b", 40)
			}
			batch = append(batch, map[string]any{"name": name, "commit": map[string]string{"sha": sha}})
		}
		writeJSON(t, w, batch)
	})
	branches, err := client.Branches(t.Context(), 7, "owner/repo")
	if err != nil {
		t.Fatal(err)
	}
	if len(branches) != 102 || requested["1"] != 1 || requested["2"] != 1 {
		t.Fatalf("branches=%d requests=%v", len(branches), requested)
	}
	if branches[0].Name != "a00" || branches[100].Name != "dev" || branches[101].Name != "zeta" {
		t.Fatalf("unsorted branches: %+v", branches)
	}
}

func TestBranchesRejectsMalformedAndOversizedResponses(t *testing.T) {
	for _, tc := range []struct {
		name string
		body any
	}{
		{"invalid name", []map[string]any{{"name": "bad name", "commit": map[string]string{"sha": testSHA}}}},
		{"invalid sha", []map[string]any{{"name": "main", "commit": map[string]string{"sha": "main"}}}},
		{"duplicate", []map[string]any{{"name": "main", "commit": map[string]string{"sha": testSHA}}, {"name": "main", "commit": map[string]string{"sha": testSHA}}}},
	} {
		t.Run(tc.name, func(t *testing.T) {
			client, _, _ := testClient(t, func(w http.ResponseWriter, r *http.Request) {
				if strings.HasSuffix(r.URL.Path, "/access_tokens") {
					writeToken(t, w)
					return
				}
				writeJSON(t, w, tc.body)
			})
			if _, err := client.Branches(t.Context(), 7, "owner/repo"); err == nil {
				t.Fatal("malformed response accepted")
			}
		})
	}
	client, _, _ := testClient(t, func(w http.ResponseWriter, r *http.Request) { t.Error("invalid input reached HTTP") })
	for _, tc := range []struct {
		installation int64
		repository   string
	}{{0, "owner/repo"}, {7, "../repo"}} {
		if _, err := client.Branches(t.Context(), tc.installation, tc.repository); err == nil {
			t.Fatal("invalid branch input accepted")
		}
	}
}

func TestCommitsUsesRefDateAndBounds(t *testing.T) {
	dates := []time.Time{
		time.Date(2026, 12, 30, 2, 20, 0, 0, time.FixedZone("CST", 8*3600)),
		time.Date(2026, 12, 29, 18, 0, 0, 0, time.UTC),
	}
	var requestedRef, requestedLimit string
	client, _, _ := testClient(t, func(w http.ResponseWriter, r *http.Request) {
		if strings.HasSuffix(r.URL.Path, "/access_tokens") {
			writeToken(t, w)
			return
		}
		if r.URL.Path != "/repos/owner/repo/commits" || r.Header.Get("Authorization") != "Bearer installation-secret" {
			t.Errorf("unexpected request %s", r.URL)
		}
		requestedRef = r.URL.Query().Get("sha")
		requestedLimit = r.URL.Query().Get("per_page")
		writeJSON(t, w, []map[string]any{
			{
				"sha": strings.Repeat("a", 40),
				"commit": map[string]any{
					"author":    map[string]any{"name": "Alice", "date": dates[0]},
					"committer": map[string]any{"name": "CI", "date": dates[0]},
					"message":   "Add manual pickers\n\nMore detail",
				},
			},
			{
				"sha": strings.Repeat("b", 40),
				"commit": map[string]any{
					"author":  map[string]any{"name": "Bob", "date": dates[1]},
					"message": strings.Repeat("x", maxMessageLength+20),
				},
			},
		})
	})
	commits, err := client.Commits(t.Context(), 7, "owner/repo", "refs/heads/feature/x", 2)
	if err != nil {
		t.Fatal(err)
	}
	if requestedRef != "feature/x" || requestedLimit != "2" || len(commits) != 2 {
		t.Fatalf("ref=%q limit=%q commits=%+v", requestedRef, requestedLimit, commits)
	}
	if commits[0].SHA != strings.Repeat("a", 40) || commits[0].Date != dates[0].UTC() || commits[0].Author != "Alice" || commits[0].Message != "Add manual pickers" {
		t.Fatalf("first commit %+v", commits[0])
	}
	if commits[1].Author != "Bob" || commits[1].Date != dates[1] || len([]rune(commits[1].Message)) != maxMessageLength {
		t.Fatalf("fallback commit %+v", commits[1])
	}
	for _, ref := range []string{"refs/heads/", "refs/remotes/origin/main", "refs/heads/bad ref", "main"} {
		if _, err := client.Commits(t.Context(), 7, "owner/repo", ref, 30); err == nil {
			t.Fatalf("invalid ref %q accepted", ref)
		}
	}
	client, _, _ = testClient(t, func(w http.ResponseWriter, r *http.Request) { t.Error("invalid limit reached HTTP") })
	for _, limit := range []int{-1, 101} {
		if _, err := client.Commits(t.Context(), 7, "owner/repo", "refs/heads/main", limit); err == nil {
			t.Fatalf("invalid limit %d accepted", limit)
		}
	}
}

func TestCommitExactSHA(t *testing.T) {
	when := time.Date(2026, 12, 30, 2, 20, 0, 0, time.UTC)
	client, _, _ := testClient(t, func(w http.ResponseWriter, r *http.Request) {
		if strings.HasSuffix(r.URL.Path, "/access_tokens") {
			writeToken(t, w)
			return
		}
		if r.URL.Path != "/repos/owner/repo/commits/"+testSHA {
			t.Errorf("unexpected request %s", r.URL)
		}
		writeJSON(t, w, map[string]any{
			"sha": testSHA,
			"commit": map[string]any{
				"author":  map[string]any{"name": "Alice", "date": when},
				"message": "Exact commit",
			},
		})
	})
	commit, err := client.Commit(t.Context(), 7, "owner/repo", testSHA)
	if err != nil {
		t.Fatal(err)
	}
	if commit.SHA != testSHA || !commit.Date.Equal(when) || commit.Message != "Exact commit" {
		t.Fatalf("commit=%+v", commit)
	}
	if _, err := client.Commit(t.Context(), 7, "owner/repo", "main"); err == nil {
		t.Fatal("invalid SHA accepted")
	}
	client, _, _ = testClient(t, func(w http.ResponseWriter, r *http.Request) {
		if strings.HasSuffix(r.URL.Path, "/access_tokens") {
			writeToken(t, w)
			return
		}
		writeJSON(t, w, map[string]any{"sha": strings.Repeat("b", 40), "commit": map[string]any{"author": map[string]any{"name": "Alice", "date": when}, "message": "Wrong"}})
	})
	if _, err := client.Commit(t.Context(), 7, "owner/repo", testSHA); err == nil {
		t.Fatal("mismatched commit response accepted")
	}
}
