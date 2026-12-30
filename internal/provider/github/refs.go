package github

import (
	"context"
	"errors"
	"fmt"
	"net/http"
	"net/url"
	"slices"
	"strconv"
	"strings"
	"time"
)

const (
	maxBranchPages   = 10
	maxBranches      = 1000
	maxMessageLength = 200
)

// Branch identifies a branch head available for a manual run picker.
type Branch struct {
	Name string `json:"name"`
	SHA  string `json:"sha"`
}

// Commit is the bounded commit metadata shown by the manual run picker.
type Commit struct {
	SHA     string    `json:"sha"`
	Date    time.Time `json:"date"`
	Author  string    `json:"author"`
	Message string    `json:"message"`
}

type remoteCommit struct {
	SHA    string `json:"sha"`
	Commit struct {
		Author struct {
			Name string    `json:"name"`
			Date time.Time `json:"date"`
		} `json:"author"`
		Committer struct {
			Name string    `json:"name"`
			Date time.Time `json:"date"`
		} `json:"committer"`
		Message string `json:"message"`
	} `json:"commit"`
}

func validBranchName(name string) bool {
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

func refName(ref string) (string, bool) {
	for _, prefix := range []string{"refs/heads/", "refs/tags/"} {
		if strings.HasPrefix(ref, prefix) {
			name := strings.TrimPrefix(ref, prefix)
			return name, validBranchName(name)
		}
	}
	return "", false
}

func parseRemoteCommit(remote remoteCommit) (Commit, error) {
	if !validSHA(remote.SHA) {
		return Commit{}, errors.New("github: invalid commit metadata")
	}
	date := remote.Commit.Committer.Date
	if date.IsZero() {
		date = remote.Commit.Author.Date
	}
	if date.IsZero() || date.Year() < 1970 || date.Year() > 2261 {
		return Commit{}, errors.New("github: invalid commit date")
	}
	author := strings.TrimSpace(remote.Commit.Author.Name)
	if author == "" {
		author = strings.TrimSpace(remote.Commit.Committer.Name)
	}
	message := strings.TrimSpace(remote.Commit.Message)
	if i := strings.IndexByte(message, '\n'); i >= 0 {
		message = strings.TrimSpace(message[:i])
	}
	if runes := []rune(message); len(runes) > maxMessageLength {
		message = string(runes[:maxMessageLength])
	}
	return Commit{SHA: strings.ToLower(remote.SHA), Date: date.UTC(), Author: author, Message: message}, nil
}

// Branches reads bounded branch metadata using contents-only repository
// access. The caller resolves authorization and the installation itself.
func (c *Client) Branches(ctx context.Context, installationID int64, repository string) ([]Branch, error) {
	if installationID <= 0 || !validRepository(repository) {
		return nil, errors.New("github: invalid repository or installation")
	}
	token, err := c.RepositoryToken(ctx, installationID, repository)
	if err != nil {
		return nil, err
	}
	out := []Branch{}
	seen := map[string]bool{}
	for page := 1; ; page++ {
		if page > maxBranchPages {
			return nil, errors.New("github: branch listing limit exceeded")
		}
		var batch []struct {
			Name   string `json:"name"`
			Commit struct {
				SHA string `json:"sha"`
			} `json:"commit"`
		}
		if err := c.request(ctx, http.MethodGet, "/repos/"+repository+"/branches", url.Values{"per_page": {"100"}, "page": {strconv.Itoa(page)}}, token, nil, &batch); err != nil {
			return nil, fmt.Errorf("github: list branches: %w", err)
		}
		for _, branch := range batch {
			if !validBranchName(branch.Name) || !validSHA(branch.Commit.SHA) || seen[branch.Name] {
				return nil, errors.New("github: invalid or duplicate branch metadata")
			}
			seen[branch.Name] = true
			out = append(out, Branch{Name: branch.Name, SHA: strings.ToLower(branch.Commit.SHA)})
			if len(out) > maxBranches {
				return nil, errors.New("github: branch listing limit exceeded")
			}
		}
		if len(batch) < 100 {
			break
		}
	}
	slices.SortFunc(out, func(a, b Branch) int { return strings.Compare(a.Name, b.Name) })
	return out, nil
}

// Commits reads the newest commits reachable from a branch or tag ref.
func (c *Client) Commits(ctx context.Context, installationID int64, repository, ref string, limit int) ([]Commit, error) {
	if installationID <= 0 || !validRepository(repository) {
		return nil, errors.New("github: invalid repository or installation")
	}
	name, ok := refName(ref)
	if !ok {
		return nil, errors.New("github: invalid branch or tag ref")
	}
	if limit == 0 {
		limit = 30
	}
	if limit < 1 || limit > 100 {
		return nil, errors.New("github: invalid commit limit")
	}
	token, err := c.RepositoryToken(ctx, installationID, repository)
	if err != nil {
		return nil, err
	}
	var remote []remoteCommit
	query := url.Values{"sha": {name}, "per_page": {strconv.Itoa(limit)}}
	if err := c.request(ctx, http.MethodGet, "/repos/"+repository+"/commits", query, token, nil, &remote); err != nil {
		return nil, fmt.Errorf("github: list commits: %w", err)
	}
	if len(remote) > limit {
		return nil, errors.New("github: commit listing exceeds limit")
	}
	out := make([]Commit, 0, len(remote))
	for _, item := range remote {
		commit, err := parseRemoteCommit(item)
		if err != nil {
			return nil, err
		}
		out = append(out, commit)
	}
	return out, nil
}

// Commit resolves one exact commit so a previous run's SHA can stay selectable
// even when its branch has moved beyond the recent commit window.
func (c *Client) Commit(ctx context.Context, installationID int64, repository, sha string) (Commit, error) {
	if installationID <= 0 || !validRepository(repository) || !validSHA(sha) {
		return Commit{}, errors.New("github: invalid repository, installation or commit SHA")
	}
	token, err := c.RepositoryToken(ctx, installationID, repository)
	if err != nil {
		return Commit{}, err
	}
	var remote remoteCommit
	if err := c.request(ctx, http.MethodGet, "/repos/"+repository+"/commits/"+sha, nil, token, nil, &remote); err != nil {
		return Commit{}, fmt.Errorf("github: read commit: %w", err)
	}
	commit, err := parseRemoteCommit(remote)
	if err != nil {
		return Commit{}, err
	}
	if !strings.EqualFold(commit.SHA, sha) {
		return Commit{}, errors.New("github: commit response does not match requested SHA")
	}
	return commit, nil
}
