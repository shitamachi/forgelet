package server

import (
	"net/http"
	"slices"
	"strings"
	"time"

	"github.com/shitamachi/forgelet/internal/run"
)

type routeMatch struct {
	State    string   `json:"state"`
	Reason   string   `json:"reason"`
	Missing  []string `json:"missing,omitempty"`
	Fallback bool     `json:"fallback"`
}

type routeRepository struct {
	Repository     string        `json:"repository"`
	Policy         *RunnerPolicy `json:"policy,omitempty"`
	InstalledTrust bool          `json:"installed_trust"`
	Match          routeMatch    `json:"match"`
}

type routeJob struct {
	Repository string     `json:"repository"`
	Workflow   string     `json:"workflow"`
	Job        string     `json:"job"`
	ID         string     `json:"id"`
	RunID      string     `json:"run_id"`
	Ref        string     `json:"ref"`
	Event      string     `json:"event"`
	Profile    string     `json:"profile"`
	Secrets    bool       `json:"secrets"`
	Actual     string     `json:"actual"`
	Match      routeMatch `json:"match"`
}

type routeEnvironment struct {
	Name     string `json:"name"`
	Act      bool   `json:"act"`
	Fallback bool   `json:"fallback"`
}

type routingView struct {
	Environments []routeEnvironment `json:"environments"`
	Version      int                `json:"version"`
	CheckedAt    time.Time          `json:"checked_at"`
	Profiles     []string           `json:"profiles"`
	Profile      string             `json:"profile"`
	Repositories []routeRepository  `json:"repositories"`
	Jobs         []routeJob         `json:"jobs"`
}

type routingDevice struct {
	id                 string
	tags               []string
	ready              runnerAvailability
	now                time.Time
	paused, busy, full bool
}

func (s *Server) routeEnvironment(label string) routeEnvironment {
	fallback := s.cfg.RunnerFallbacks[label]
	return routeEnvironment{Name: label, Act: s.cfg.Profiles[fallback].Act != nil && s.cfg.RunnerActImage != "", Fallback: fallback != ""}
}

// This is a fresh routing decision, not reconstruction of historical capacity.
// Replay only the routing inputs. No checkout, workflow execution or secret reads.
func (s *Server) explainRoute(d routingDevice, repo RepositoryConfig, plan run.Plan, secrets bool) routeMatch {
	label := plan.Profile
	fallback := s.cfg.RunnerFallbacks[label]
	profile := s.cfg.Profiles[fallback]
	environment := s.routeEnvironment(label)
	out := routeMatch{State: "blocked", Fallback: environment.Fallback}
	deny := func(reason string) routeMatch { out.Reason = reason; return out }
	if !repo.Enabled {
		return deny("disabled")
	}
	if s.requireRepositoryAccess(repo.Name, 0) != nil {
		return deny("github")
	}
	_, pod := s.cfg.Profiles[label]
	if plan.AutomaticDeployment != "" || plan.Control != "" || fallback == "" && (pod || !run.ExternalRunnerLabel(label)) {
		return deny("cluster_profile")
	}
	if (plan.EventName != "push" && plan.EventName != "workflow_dispatch") || !strings.HasPrefix(plan.Ref, "refs/heads/") {
		return deny("event")
	}
	rule := s.runnerPolicy(repo)
	if why := rule.restriction(label, environment.Act, secrets); why != "" {
		return deny(why)
	}
	if fallback != "" && !s.preferRunner() {
		return deny("prefer_pod")
	}
	if d.id == "" {
		return deny("no_device")
	}
	for _, tag := range rule.Tags {
		if !slices.Contains(d.tags, tag) {
			out.Missing = append(out.Missing, tag)
		}
	}
	if len(out.Missing) > 0 {
		return deny("tags")
	}
	out.State = "waiting"
	switch {
	case d.paused:
		return deny("paused")
	case d.busy:
		return deny("busy")
	case !d.now.Before(d.ready.expiresAt):
		return deny("no_poll")
	}
	capacity := d.ready.capacity
	if environment.Act {
		c, err := actRunnerContainer(s.cfg, profile)
		if err != nil || !slices.Contains(capacity.Containers, c) {
			return deny("environment")
		}
	} else if profile.RunnerPlatform != "" && !slices.Contains(capacity.Containers, run.RunnerContainer{Image: profile.Image, Platform: profile.RunnerPlatform}) {
		return deny("environment")
	}
	if run.DeviceLabelMismatch(label, capacity.Labels) {
		out.State = "blocked"
		return deny("backend")
	}
	if plan.ExternalBuild != nil && capacity.Platforms != nil && !slices.Contains(capacity.Platforms, plan.ExternalBuild.Platform) {
		return deny("platform")
	}
	if s.disk.snapshot().Paused {
		return deny("disk")
	}
	if d.full {
		return deny("capacity")
	}
	out.State = "ready"
	return out
}

func (s *Server) defaultRoutingProfile(profiles []string, runnerID string) string {
	if runnerID != "" {
		s.runnerMu.Lock()
		labels := append([]string(nil), s.runnerLabels[runnerID]...)
		if len(labels) == 0 {
			labels = append(labels, s.runners[runnerID].Labels...)
		}
		s.runnerMu.Unlock()
		for _, label := range labels {
			if slices.Contains(profiles, label) {
				return label
			}
		}
	}
	if len(profiles) == 0 {
		return ""
	}
	if slices.Contains(profiles, "ubuntu-latest") {
		return "ubuntu-latest"
	}
	return profiles[0]
}

func (s *Server) runnerRouting(w http.ResponseWriter, r *http.Request) {
	q := r.URL.Query()
	profiles := s.runnerProfiles()
	label := q.Get("profile")
	if label == "" {
		label = s.defaultRoutingProfile(profiles, q.Get("runner"))
	}
	if !slices.Contains(profiles, label) || s.external == nil {
		http.Error(w, "runner profile unavailable", http.StatusUnprocessableEntity)
		return
	}
	example := run.Plan{Profile: label, EventName: "push", Ref: "refs/heads/main"}
	switch q.Get("event") {
	case "", "push":
	case "workflow_dispatch":
		example.EventName = "workflow_dispatch"
	case "tag":
		example.Ref = "refs/tags/v1"
	case "pull_request":
		example.EventName = "pull_request"
		example.Ref = "refs/pull/1/merge"
	default:
		http.Error(w, "invalid event", http.StatusUnprocessableEntity)
		return
	}
	var history []run.Run
	if q.Get("recent") == "1" {
		var err error
		history, err = s.store.ListRunSummaries(r.Context())
		if err != nil {
			serverError(w, err)
			return
		}
	}
	s.runnerMu.Lock()
	id := q.Get("runner")
	entry, exists := s.runners[id]
	if id != "" && !exists {
		s.runnerMu.Unlock()
		http.NotFound(w, r)
		return
	}
	active, err := s.store.Active(r.Context())
	if err != nil {
		s.runnerMu.Unlock()
		serverError(w, err)
		return
	}
	d := routingDevice{id: id, now: s.now().UTC(), ready: s.runnerReady[id], paused: entry.Paused, tags: entry.Tags, full: len(active) >= s.cfg.MaxParallel}
	for _, job := range active {
		if id != "" && job.ExternalRunnerID() == id {
			d.busy = true
		}
	}
	m := s.management()
	s.runnerMu.Unlock()
	view := routingView{Version: m.Version, CheckedAt: d.now, Profiles: profiles, Profile: label, Repositories: []routeRepository{}, Jobs: []routeJob{}}
	for _, name := range profiles {
		view.Environments = append(view.Environments, s.routeEnvironment(name))
	}
	repos := map[string]RepositoryConfig{}
	for _, repo := range m.Repositories {
		repos[repo.Name] = repo
		view.Repositories = append(view.Repositories, routeRepository{Repository: repo.Name, Policy: repo.RunnerPolicy, InstalledTrust: s.installedRunnerTrust(repo.Name), Match: s.explainRoute(d, repo, example, q.Get("secrets") == "true")})
	}
	// Keep the latest job for each workflow, event, profile and ref.
	seen := map[[6]string]bool{}
	for _, record := range history {
		for _, job := range record.Jobs {
			p := job.Plan
			if p.Control != "" || p.Profile == "" {
				continue
			}
			secrets := usesRunnerSecrets(p)
			key := [6]string{record.Repository, record.WorkflowPath, job.Name, p.EventName, p.Profile, p.Ref}
			if seen[key] {
				continue
			}
			seen[key] = true
			actual := job.RunnerID
			if job.PodUID != "" {
				actual = "Pod"
			}
			view.Jobs = append(view.Jobs, routeJob{Repository: record.Repository, Workflow: record.WorkflowPath, Job: job.Name, ID: job.ID, RunID: record.ID, Ref: p.Ref, Event: p.EventName, Profile: p.Profile, Secrets: secrets, Actual: actual, Match: s.explainRoute(d, repos[record.Repository], p, secrets)})
			if len(view.Jobs) >= 100 {
				break
			}
		}
		if len(view.Jobs) >= 100 {
			break
		}
	}
	writeJSON(w, http.StatusOK, view)
}
