package server

import (
	"fmt"
	"log/slog"
	"net/http"
	"slices"
	"strings"

	"github.com/go-chi/chi/v5"

	"github.com/shitamachi/forgelet/internal/run"
)

// An absent rule retains the installed policy, including native jobs without
// repository secrets. Administrative tags can only narrow device eligibility.
type RunnerPolicy struct {
	Mode     string   `json:"mode"`
	Tags     []string `json:"tags,omitempty"`
	Profiles []string `json:"profiles,omitempty"`
}

func validSelectors(values []string) bool {
	if len(values) > 16 {
		return false
	}
	for i, v := range values {
		if !run.ValidRunnerLabel(v) || slices.Contains(values[:i], v) {
			return false
		}
	}
	return true
}

func (p RunnerPolicy) valid() bool {
	switch p.Mode {
	case "pod":
		return len(p.Tags) == 0 && len(p.Profiles) == 0
	case "limited", "trusted":
		return validSelectors(p.Tags) && validSelectors(p.Profiles)
	}
	return false
}

func (s *Server) installedRunnerTrust(repo string) bool {
	for _, name := range s.cfg.RunnerSecrets {
		if strings.EqualFold(name, repo) {
			return true
		}
	}
	return false
}

func (s *Server) runnerPolicy(repo RepositoryConfig) RunnerPolicy {
	if repo.RunnerPolicy != nil {
		return *repo.RunnerPolicy
	}
	if s.installedRunnerTrust(repo.Name) {
		return RunnerPolicy{Mode: "trusted"}
	}
	return RunnerPolicy{Mode: "native"}
}

func (s *Server) policyFor(repository string) RunnerPolicy {
	for _, r := range s.management().Repositories {
		if r.Name == repository {
			return s.runnerPolicy(r)
		}
	}
	return RunnerPolicy{Mode: "pod"}
}

func usesRunnerSecrets(p run.Plan) bool {
	return len(p.SecretNames) > 0 || len(p.SecretBindings) > 0 || len(p.RequiredSecrets) > 0 || p.PackageTokenSecret != "" || p.Permissions["packages"] == "write"
}

func (p RunnerPolicy) restriction(profile string, act, secrets bool) string {
	switch {
	case p.Mode == "pod":
		return "pod_only"
	case len(p.Profiles) > 0 && !slices.Contains(p.Profiles, profile):
		return "profile_denied"
	case act && p.Mode == "native":
		return "act_denied"
	case secrets && p.Mode != "trusted":
		return "secrets_denied"
	}
	return ""
}

func (p RunnerPolicy) permits(plan run.Plan, tags []string) bool {
	act := plan.RunnerContainer != nil && plan.RunnerContainer.Kernel == "act"
	return p.restriction(plan.Profile, act, usesRunnerSecrets(plan)) == "" && covers(tags, p.Tags)
}

// Called with runnerMu held. Keep SQLite selection pure and independent of the
// management lock. Both polling and Pod reservations use the same snapshot.
func (s *Server) runnerFilter(id string) func(run.Plan) bool {
	tags := s.runners[id].Tags
	rules := map[string]RunnerPolicy{}
	for _, repo := range s.management().Repositories {
		if repo.Enabled {
			rules[repo.Name] = s.runnerPolicy(repo)
		}
	}
	return func(p run.Plan) bool {
		rule, ok := rules[p.Repository]
		return ok && rule.permits(p, tags)
	}
}

func (s *Server) runnerStillAllowed(job run.Job) bool {
	if !job.Plan.External {
		return true
	}
	s.runnerMu.Lock()
	defer s.runnerMu.Unlock()
	entry, ok := s.runners[job.ExternalRunnerID()]
	return ok && s.allowed(job.Plan.Repository) && s.policyFor(job.Plan.Repository).permits(job.Plan, entry.Tags)
}

func (s *Server) runnerProfiles() []string {
	var profiles []string
	for _, name := range run.ExternalRunnerLabels() {
		if _, pod := s.cfg.Profiles[name]; !pod {
			profiles = append(profiles, name)
		}
	}
	for name := range s.cfg.RunnerFallbacks {
		profiles = append(profiles, name)
	}
	slices.Sort(profiles)
	return slices.Compact(profiles)
}

func (s *Server) setRunnerPolicy(w http.ResponseWriter, r *http.Request) {
	var input struct {
		Version      *int         `json:"version"`
		Repository   string       `json:"repository"`
		Policy       RunnerPolicy `json:"policy"`
		ConfirmTrust bool         `json:"confirm_trust"`
	}
	if err := decode(w, r, &input, 8192); err != nil || input.Version == nil {
		http.Error(w, "invalid runner policy request", http.StatusBadRequest)
		return
	}
	policy := input.Policy
	reset := policy.Mode == "inherit" && len(policy.Tags) == 0 && len(policy.Profiles) == 0
	if !reset && (!policy.valid() || !covers(s.runnerProfiles(), policy.Profiles)) {
		http.Error(w, "invalid runner access mode, tags or execution profiles", http.StatusUnprocessableEntity)
		return
	}
	if (policy.Mode == "trusted" || reset && s.installedRunnerTrust(input.Repository)) && !input.ConfirmTrust {
		http.Error(w, "confirm access to referenced repository secrets", http.StatusUnprocessableEntity)
		return
	}
	s.tickMu.Lock()
	defer s.tickMu.Unlock()
	next := s.management()
	if *input.Version != next.Version {
		http.Error(w, "configuration changed; refresh before saving", http.StatusConflict)
		return
	}
	idx := slices.IndexFunc(next.Repositories, func(repo RepositoryConfig) bool { return repo.Name == input.Repository })
	if idx < 0 {
		http.Error(w, "repository is not registered", http.StatusNotFound)
		return
	}
	next.Repositories = slices.Clone(next.Repositories)
	if reset {
		next.Repositories[idx].RunnerPolicy = nil
	} else {
		next.Repositories[idx].RunnerPolicy = &policy
	}
	s.runnerMu.Lock()
	defer s.runnerMu.Unlock()
	if err := s.persistManagement(r.Context(), &next); err != nil {
		serverError(w, err)
		return
	}
	slog.Info("runner policy updated", "repository", input.Repository, "mode", policy.Mode, "tags", policy.Tags, "profiles", policy.Profiles, "version", next.Version)
	writeJSON(w, http.StatusOK, map[string]int{"version": next.Version})
}

func (entry runnerRegistration) tagVersion() string {
	return stableID(entry.Digest, strings.Join(entry.Tags, ","))
}

func (s *Server) setRunnerTags(w http.ResponseWriter, r *http.Request) {
	var input struct {
		Version string   `json:"version"`
		Tags    []string `json:"tags"`
	}
	if err := decode(w, r, &input, 4096); err != nil || input.Tags == nil || !validSelectors(input.Tags) {
		http.Error(w, "expected up to 16 distinct lowercase runner tags", http.StatusUnprocessableEntity)
		return
	}
	id := chi.URLParam(r, "runnerID")
	s.runnerMu.Lock()
	defer s.runnerMu.Unlock()
	entry, ok := s.runners[id]
	if !ok {
		http.NotFound(w, r)
		return
	}
	if entry.tagVersion() != input.Version {
		http.Error(w, "runner changed; refresh before editing tags", http.StatusConflict)
		return
	}
	entry.Tags = input.Tags
	if err := s.saveRunnerLocked(r.Context(), id, entry); err != nil {
		serverError(w, err)
		return
	}
	slog.Info("runner tags updated", "runner", id, "tags", entry.Tags)
	writeJSON(w, http.StatusOK, map[string]string{"tag_version": entry.tagVersion()})
}

func validatePolicyUpdate(current, next Management) error {
	// A general repository edit cannot grant or silently remove a restriction.
	for i, r := range next.Repositories {
		var saved *RunnerPolicy
		for _, old := range current.Repositories {
			if strings.EqualFold(old.Name, r.Name) && old.RunnerPolicy != nil {
				if old.RepositoryID != 0 && old.RepositoryID != r.RepositoryID {
					return fmt.Errorf("clear runner policy before replacing repository identity")
				}
				saved = old.RunnerPolicy
			}
		}
		if in := r.RunnerPolicy; in != nil && (saved == nil || in.Mode != saved.Mode || !slices.Equal(in.Profiles, saved.Profiles) || !slices.Equal(in.Tags, saved.Tags)) {
			return fmt.Errorf("edit runner access on the Runners page")
		}
		next.Repositories[i].RunnerPolicy = saved
	}
	return nil
}
