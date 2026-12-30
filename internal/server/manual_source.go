package server

import (
	"context"
	"net/http"
	"strconv"
	"strings"

	"github.com/go-chi/chi/v5"

	gh "github.com/shitamachi/forgelet/internal/provider/github"
)

type repositorySourceProvider interface {
	Branches(context.Context, int64, string) ([]gh.Branch, error)
	Commits(context.Context, int64, string, string, int) ([]gh.Commit, error)
	Commit(context.Context, int64, string, string) (gh.Commit, error)
}

type repositoryBranchesResponse struct {
	DefaultBranch string      `json:"default_branch"`
	Branches      []gh.Branch `json:"branches"`
}

// repositorySource resolves an enabled repository, its GitHub App
// installation and the source browser without trusting UI-supplied IDs.
func (s *Server) repositorySource(w http.ResponseWriter, r *http.Request) (RepositoryConfig, int64, repositorySourceProvider, bool) {
	name := chi.URLParam(r, "owner") + "/" + chi.URLParam(r, "repo")
	if !s.allowed(name) {
		http.Error(w, "enabled repository required", http.StatusBadRequest)
		return RepositoryConfig{}, 0, nil, false
	}
	var repo RepositoryConfig
	found := false
	for _, item := range s.management().Repositories {
		if item.Name == name {
			repo, found = item, true
			break
		}
	}
	if !found {
		http.Error(w, "enabled repository required", http.StatusBadRequest)
		return RepositoryConfig{}, 0, nil, false
	}
	provider, ok := s.provider.(repositorySourceProvider)
	if !ok {
		http.Error(w, "GitHub App repository browsing is not configured", http.StatusServiceUnavailable)
		return RepositoryConfig{}, 0, nil, false
	}
	installation := installationForRepository(repo, s.authorization.Load())
	if _, discovery := s.provider.(onboardingProvider); discovery {
		if err := s.requireRepositoryAccess(repo.Name, installation); err != nil {
			http.Error(w, err.Error(), http.StatusUnprocessableEntity)
			return RepositoryConfig{}, 0, nil, false
		}
	}
	if installation <= 0 {
		http.Error(w, "repository installation ID is required", http.StatusBadRequest)
		return RepositoryConfig{}, 0, nil, false
	}
	return repo, installation, provider, true
}

func (s *Server) repositoryDefaultBranch(name string) string {
	snapshot := s.authorization.Load()
	if snapshot == nil || snapshot.Catalog == nil {
		return ""
	}
	for _, repo := range snapshot.Catalog.Repositories {
		if strings.EqualFold(repo.Name, name) {
			return repo.DefaultBranch
		}
	}
	return ""
}

func validSourceRef(ref string) bool {
	for _, prefix := range []string{"refs/heads/", "refs/tags/"} {
		if !strings.HasPrefix(ref, prefix) {
			continue
		}
		name := strings.TrimPrefix(ref, prefix)
		if name == "" || len(name) > 255 || strings.HasPrefix(name, "/") || strings.HasSuffix(name, "/") || strings.Contains(name, "..") {
			return false
		}
		for _, r := range name {
			if r < 0x20 || r == 0x7f || r == ' ' {
				return false
			}
		}
		return true
	}
	return false
}

func (s *Server) repositoryBranches(w http.ResponseWriter, r *http.Request) {
	repo, installation, provider, ok := s.repositorySource(w, r)
	if !ok {
		return
	}
	branches, err := provider.Branches(r.Context(), installation, repo.Name)
	if err != nil {
		http.Error(w, "cannot read repository branches with this GitHub App installation", http.StatusBadGateway)
		return
	}
	if branches == nil {
		branches = []gh.Branch{}
	}
	writeJSON(w, http.StatusOK, repositoryBranchesResponse{DefaultBranch: s.repositoryDefaultBranch(repo.Name), Branches: branches})
}

func (s *Server) repositoryCommits(w http.ResponseWriter, r *http.Request) {
	repo, installation, provider, ok := s.repositorySource(w, r)
	if !ok {
		return
	}
	ref := r.URL.Query().Get("ref")
	if !validSourceRef(ref) {
		http.Error(w, "valid branch or tag ref required", http.StatusBadRequest)
		return
	}
	limit := 30
	if raw := r.URL.Query().Get("limit"); raw != "" {
		parsed, err := strconv.Atoi(raw)
		if err != nil || parsed < 1 || parsed > 100 {
			http.Error(w, "limit must be between 1 and 100", http.StatusBadRequest)
			return
		}
		limit = parsed
	}
	commits, err := provider.Commits(r.Context(), installation, repo.Name, ref, limit)
	if err != nil {
		http.Error(w, "cannot read repository commits with this GitHub App installation", http.StatusBadGateway)
		return
	}
	if commits == nil {
		commits = []gh.Commit{}
	}
	writeJSON(w, http.StatusOK, commits)
}

func (s *Server) repositoryCommit(w http.ResponseWriter, r *http.Request) {
	repo, installation, provider, ok := s.repositorySource(w, r)
	if !ok {
		return
	}
	sha := chi.URLParam(r, "sha")
	if !shaPattern.MatchString(sha) {
		http.Error(w, "full commit SHA required", http.StatusBadRequest)
		return
	}
	commit, err := provider.Commit(r.Context(), installation, repo.Name, strings.ToLower(sha))
	if err != nil {
		http.Error(w, "cannot read commit with this GitHub App installation", http.StatusBadGateway)
		return
	}
	writeJSON(w, http.StatusOK, commit)
}
