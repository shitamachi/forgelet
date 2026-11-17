package runner

import (
	"context"
	"net/url"
	"os"
	"os/exec"
	"path/filepath"
	"reflect"
	"runtime"
	"strings"
	"testing"

	"github.com/shitamachi/forgelet/internal/run"
)

func TestActSandboxCopyFailureRemovesOnlyOwnedSandbox(t *testing.T) {
	dir := t.TempDir()
	// Bundle discovery validates regular files without executing them on the host.
	for _, name := range []string{"forgelet-runner-linux-arm64", "forgelet-act-linux-arm64", "forgelet-runner-linux-amd64", "forgelet-act-linux-amd64"} {
		if err := os.WriteFile(filepath.Join(dir, name), []byte("worker"), 0700); err != nil {
			t.Fatal(err)
		}
	}
	var calls [][]string
	d := &dockerExecutor{binaryDir: dir, owner: "our-device", command: func(ctx context.Context, args ...string) *exec.Cmd {
		calls = append(calls, append([]string(nil), args...))
		switch args[0] {
		case "cp":
			return fakeDocker(ctx, "fail")
		case "ps":
			return fakeDocker(ctx, "print:our-container\n")
		}
		return fakeDocker(ctx, "ok")
	}}
	u, _ := url.Parse("https://control.example")
	env := run.RunnerContainer{Kernel: "act", CPUs: 4, MemoryBytes: 4 << 30, Platform: "linux/amd64", Image: "engine@sha256:" + strings.Repeat("a", 64)}
	token := "frja_" + strings.Repeat("b", 64)
	result := d.executeAct(t.Context(), &client{url: u}, run.ExternalGrant{Container: &env}, token, func(Status) {})
	if result.State != "failed" || len(calls) != 4 {
		t.Fatalf("result=%+v calls=%v", result, calls)
	}
	joined := strings.Join(calls[0], " ")
	if !strings.Contains(joined, "--cpuset-cpus 0-3") || strings.Contains(joined, "--mount") || strings.Contains(joined, "/var/run/docker.sock") || strings.Contains(joined, token) {
		t.Fatal("unsafe sandbox", joined)
	}
	if !strings.Contains(strings.Join(calls[2], " "), "label=forgelet.dev/runner-owner=our-device") || !reflect.DeepEqual(calls[3], []string{"rm", "-f", "-v", "our-container"}) {
		t.Fatal("cleanup did not verify ownership", calls)
	}
}

func TestActReadinessRequiresDiskCapacity(t *testing.T) {
	for _, tc := range []struct {
		name, available string
		ready           bool
	}{
		{"enough", "33554432", true}, {"exact budget", "25165824", true}, {"insufficient", "9437184", false}, {"unknown", "", false}, {"malformed", "overlay failed", false}, {"negative", "-1", false},
	} {
		t.Run(tc.name, func(t *testing.T) {
			dir := t.TempDir()
			for _, arch := range []string{"arm64", "amd64"} {
				for _, prefix := range []string{"forgelet-runner-linux-", "forgelet-act-linux-"} {
					if err := os.WriteFile(filepath.Join(dir, prefix+arch), []byte("worker"), 0700); err != nil {
						t.Fatal(err)
					}
				}
			}
			d := &dockerExecutor{binaryDir: dir, command: func(ctx context.Context, args ...string) *exec.Cmd {
				if args[0] == "image" {
					return fakeDocker(ctx, "ok")
				}
				return fakeDocker(ctx, "print:"+tc.available)
			}}
			var message string
			got := d.checkAct(t.Context(), run.RunnerContainer{DiskBytes: 24 << 30}, func(s Status) { message = s.Message })
			if got != tc.ready {
				t.Fatalf("ready=%v want=%v message=%s", got, tc.ready, message)
			}
			if tc.name == "insufficient" && !strings.Contains(message, "空间不足") {
				t.Fatal("missing capacity diagnostic", message)
			}
		})
	}
}

const fakeDockerEnv = "FORGELET_TEST_DOCKER_FAKE"

// / fakeDocker answers like the Docker CLI without a POSIX shell, so the same
// / tests run on every host: "fail" exits 1, "print:<text>" writes text, and
// / anything else succeeds silently.
func fakeDocker(ctx context.Context, mode string) *exec.Cmd {
	command := exec.CommandContext(ctx, os.Args[0], "-test.run=^TestDockerCLIFake$")
	command.Env = append(os.Environ(), fakeDockerEnv+"="+mode)
	return command
}

func TestDockerCLIFake(t *testing.T) {
	mode := os.Getenv(fakeDockerEnv)
	switch {
	case mode == "":
		return
	case mode == "fail":
		os.Exit(1)
	case strings.HasPrefix(mode, "print:"):
		// Exit before the test framework prints its own summary, so the caller
		// sees exactly what the fake Docker CLI would print.
		if _, err := os.Stdout.WriteString(strings.TrimPrefix(mode, "print:")); err != nil {
			os.Exit(1)
		}
		os.Exit(0)
	}
}

// plainBackend has no distribution binaries, like a native desktop build.
type plainBackend struct{}

func (plainBackend) executeLease(context.Context, *client, string, run.ExternalGrant, string, func(Status)) Status {
	return Status{}
}
func (plainBackend) buildPlatforms(context.Context) string { return "none" }
func (plainBackend) describe() descriptor                  { return descriptor{} }

// distributionBackend stands in for a backend whose binaries live inside a
// distribution: its Docker CLI can only copy paths that exist there.
type distributionBackend struct{ worker, act string }

func (distributionBackend) executeLease(context.Context, *client, string, run.ExternalGrant, string, func(Status)) Status {
	return Status{}
}
func (distributionBackend) buildPlatforms(context.Context) string { return "none" }
func (distributionBackend) describe() descriptor                  { return descriptor{} }
func (b distributionBackend) containerBinaries() (string, string, bool) {
	return b.worker, b.act, true
}

func TestActBinariesFollowTheBackendIntoTheDistribution(t *testing.T) {
	host := t.TempDir()
	for _, name := range []string{"forgelet-runner-linux-" + runtime.GOARCH, "forgelet-act-linux-" + runtime.GOARCH} {
		if err := os.WriteFile(filepath.Join(host, name), []byte("worker"), 0700); err != nil {
			t.Fatal(err)
		}
	}
	// The distribution paths win: copying a host path with the distribution's
	// Docker CLI fails because that path does not exist inside it.
	d := &dockerExecutor{binaryDir: host, execution: distributionBackend{
		worker: "/home/runner/.local/share/forgelet/forgelet-runner",
		act:    "/home/runner/.local/share/forgelet/forgelet-act",
	}}
	worker, act, err := d.actBinaries()
	if err != nil {
		t.Fatal(err)
	}
	if worker != "/home/runner/.local/share/forgelet/forgelet-runner" || act != "/home/runner/.local/share/forgelet/forgelet-act" {
		t.Fatalf("worker=%s act=%s", worker, act)
	}
	// A backend without distribution binaries still falls back to the bundle
	// beside the supervisor, as the native macOS build does.
	plain := &dockerExecutor{binaryDir: host, execution: plainBackend{}}
	if worker, _, err := plain.actBinaries(); err != nil || filepath.Dir(worker) != host {
		t.Fatalf("bundle fallback returned %q, err %v", worker, err)
	}
}
