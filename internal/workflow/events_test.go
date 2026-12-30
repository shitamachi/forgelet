package workflow

import (
	"strings"
	"testing"

	"github.com/shitamachi/forgelet/internal/run"
)

func TestTriggerEventsCanonicalOrder(t *testing.T) {
	for _, tc := range []struct {
		name   string
		source string
		want   []string
	}{
		{"scalar", "on: workflow_dispatch\njobs: {a: {runs-on: homelab, steps: [{run: echo ok}]}}", []string{"workflow_dispatch"}},
		{"sequence", "on: [workflow_call, push]\njobs: {a: {runs-on: homelab, steps: [{run: echo ok}]}}", []string{"push", "workflow_call"}},
		{"mapping", "on:\n  workflow_call:\n  push:\n    branches: [main]\n  pull_request:\njobs: {a: {runs-on: homelab, steps: [{run: echo ok}]}}", []string{"push", "pull_request", "workflow_call"}},
	} {
		t.Run(tc.name, func(t *testing.T) {
			events, err := TriggerEvents([]byte(tc.source))
			if err != nil {
				t.Fatal(err)
			}
			if strings.Join(events, ",") != strings.Join(tc.want, ",") {
				t.Fatalf("events=%v want=%v", events, tc.want)
			}
		})
	}
	for _, source := range []string{
		"jobs: {a: {runs-on: homelab, steps: [{run: echo ok}]}}",
		"on: [push, push]\njobs: {a: {runs-on: homelab, steps: [{run: echo ok}]}}",
		"on: unknown\njobs: {a: {runs-on: homelab, steps: [{run: echo ok}]}}",
		"on:\n  push:\n    unknown: true\njobs: {a: {runs-on: homelab, steps: [{run: echo ok}]}}",
	} {
		if _, err := TriggerEvents([]byte(source)); err == nil {
			t.Fatalf("invalid workflow triggers accepted: %s", source)
		}
	}
}

func TestEventMatchesFilters(t *testing.T) {
	source := []byte("on:\n  push:\n    branches-ignore: [main]\n  workflow_dispatch:\njobs: {a: {runs-on: homelab, steps: [{run: echo ok}]}}\n")
	for _, tc := range []struct {
		name  string
		event run.Event
		want  bool
	}{
		{"feature branch", run.Event{Name: "push", Ref: "refs/heads/feat/check"}, true},
		{"main excluded", run.Event{Name: "push", Ref: "refs/heads/main"}, false},
		{"tag with branch-only filter", run.Event{Name: "push", Ref: "refs/tags/v1"}, false},
		{"dispatch", run.Event{Name: "workflow_dispatch", Ref: "refs/heads/main"}, true},
	} {
		t.Run(tc.name, func(t *testing.T) {
			got, err := EventMatches(source, tc.event)
			if err != nil || got != tc.want {
				t.Fatalf("matches=%v err=%v want=%v", got, err, tc.want)
			}
		})
	}
	paths := []byte("on:\n  push:\n    paths: ['src/**']\njobs: {a: {runs-on: homelab, steps: [{run: echo ok}]}}\n")
	if matched, err := EventMatches(paths, run.Event{Name: "push", Ref: "refs/heads/main"}); err != nil || matched {
		t.Fatalf("path filter without changed files matched=%v err=%v", matched, err)
	}
}
