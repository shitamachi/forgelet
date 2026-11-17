//go:build integration

package integration_test

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"reflect"
	"strings"
	"testing"
	"time"

	"github.com/testcontainers/testcontainers-go"
	corev1 "k8s.io/api/core/v1"
	rbacv1 "k8s.io/api/rbac/v1"
	metav1 "k8s.io/apimachinery/pkg/apis/meta/v1"
	"k8s.io/apimachinery/pkg/util/intstr"
	"k8s.io/apimachinery/pkg/util/yaml"
	"k8s.io/client-go/kubernetes"

	"github.com/shitamachi/forgelet/internal/delivery"
	"github.com/shitamachi/forgelet/internal/run"
	serverapi "github.com/shitamachi/forgelet/internal/server"
)

func clusterCommand(t *testing.T, ctx context.Context, cluster testcontainers.Container, args ...string) string {
	t.Helper()
	code, output, err := cluster.Exec(ctx, args)
	must(t, err)
	data, err := io.ReadAll(output)
	must(t, err)
	if code != 0 {
		t.Fatalf("cluster command %v exit %d: %s", args, code, data)
	}
	return string(data)
}
func applyInCluster(t *testing.T, ctx context.Context, cluster testcontainers.Container, data []byte) {
	t.Helper()
	must(t, cluster.CopyToContainer(ctx, data, "/tmp/forgelet-test-apply.yaml", 0600))
	clusterCommand(t, ctx, cluster, "kubectl", "apply", "--server-side", "--field-manager=forgelet-test", "-f", "/tmp/forgelet-test-apply.yaml")
}

// Retry only manifest transport and transient HTTP failures; never turn an
// unavailable or truncated Flux install into a successful delivery test.
func downloadFluxManifest(ctx context.Context, client *http.Client, url string) ([]byte, error) {
	var last error
	for attempt := range 3 {
		if attempt > 0 {
			timer := time.NewTimer(time.Duration(attempt) * 100 * time.Millisecond)
			select {
			case <-ctx.Done():
				timer.Stop()
				return nil, ctx.Err()
			case <-timer.C:
			}
		}
		request, err := http.NewRequestWithContext(ctx, http.MethodGet, url, nil)
		if err != nil {
			return nil, err
		}
		response, err := client.Do(request)
		if err != nil {
			last = err
			continue
		}
		data, err := io.ReadAll(io.LimitReader(response.Body, (4<<20)+1))
		_ = response.Body.Close()
		if err != nil {
			last = err
			continue
		}
		if len(data) > 4<<20 {
			return nil, fmt.Errorf("Flux manifest exceeds 4 MiB")
		}
		if response.StatusCode == http.StatusOK {
			return data, nil
		}
		last = fmt.Errorf("download Flux: HTTP %d", response.StatusCode)
		if response.StatusCode != http.StatusTooManyRequests && response.StatusCode < 500 {
			return nil, last
		}
	}
	return nil, fmt.Errorf("download Flux after retries: %w", last)
}

func installFlux(t *testing.T, ctx context.Context, cluster testcontainers.Container) {
	t.Helper()
	var data []byte
	var err error
	if cached := os.Getenv("FORGELET_TEST_FLUX_MANIFEST"); cached != "" {
		data, err = cachedFluxManifest(cached)
	} else {
		data, err = downloadFluxManifest(ctx, &http.Client{Timeout: time.Minute}, "https://github.com/fluxcd/flux2/releases/download/v2.6.4/install.yaml")
	}
	must(t, err)
	decoder := yaml.NewYAMLOrJSONDecoder(bytes.NewReader(data), 4096)
	var manifest bytes.Buffer
	for {
		var object map[string]any
		err := decoder.Decode(&object)
		if errors.Is(err, io.EOF) {
			break
		}
		must(t, err)
		if len(object) == 0 {
			continue
		}
		kind, _ := object["kind"].(string)
		metadata := object["metadata"].(map[string]any)
		name, _ := metadata["name"].(string)
		if kind == "Deployment" && (name != "source-controller" && name != "kustomize-controller") {
			continue
		}
		if kind == "Deployment" {
			containers := object["spec"].(map[string]any)["template"].(map[string]any)["spec"].(map[string]any)["containers"].([]any)
			containers[0].(map[string]any)["resources"] = map[string]any{"requests": map[string]string{"cpu": "50m", "memory": "64Mi"}, "limits": map[string]string{"cpu": "1", "memory": "512Mi"}}
		}
		data, err := json.Marshal(object)
		must(t, err)
		manifest.WriteString("---\n")
		manifest.Write(data)
		manifest.WriteByte('\n')
	}
	applyInCluster(t, ctx, cluster, manifest.Bytes())
	clusterCommand(t, ctx, cluster, "kubectl", "-n", "flux-system", "rollout", "status", "deployment/source-controller", "--timeout=180s")
	clusterCommand(t, ctx, cluster, "kubectl", "-n", "flux-system", "rollout", "status", "deployment/kustomize-controller", "--timeout=180s")
}

// The optional preload is the unmodified v2.6.4 release asset. Its digest is
// published by GitHub's release API; never accept an edited installation file.
func cachedFluxManifest(path string) ([]byte, error) {
	f, err := os.Open(path)
	if err != nil {
		return nil, fmt.Errorf("open cached Flux manifest: %w", err)
	}
	defer func() { _ = f.Close() }()
	data, err := io.ReadAll(io.LimitReader(f, (4<<20)+1))
	if err != nil {
		return nil, fmt.Errorf("read cached Flux manifest: %w", err)
	}
	if len(data) > 4<<20 {
		return nil, fmt.Errorf("cached Flux manifest exceeds 4 MiB")
	}
	if fmt.Sprintf("%x", sha256.Sum256(data)) != "7cd043a823666727b4b9de408346148b28741b47eb0b3e4237ab7259d4ad3ab8" {
		return nil, fmt.Errorf("cached Flux manifest checksum differs from official v2.6.4 asset")
	}
	return data, nil
}

func testFluxDelivery(t *testing.T, ctx context.Context, cluster testcontainers.Container, client *kubernetes.Clientset, httpClient *http.Client, endpoint, root, image, goodDigest, source string, request func(*testing.T, string, string, any, int) []byte, create func(*testing.T, string) run.Run, get func(*testing.T, string) run.Run) {
	t.Helper()
	installFlux(t, ctx, cluster)
	server, err := client.AppsV1().Deployments("forgelet").Get(ctx, "forgelet", metav1.GetOptions{})
	must(t, err)
	executorImage := server.Spec.Template.Spec.Containers[0].Image
	script, err := os.ReadFile(filepath.Join(root, "test/fixtures/gitops.js"))
	must(t, err)
	_, err = client.CoreV1().ConfigMaps("forgelet").Create(ctx, &corev1.ConfigMap{ObjectMeta: metav1.ObjectMeta{Name: "git-fixture"}, Data: map[string]string{"gitops.js": string(script)}}, metav1.CreateOptions{})
	must(t, err)
	_, err = client.CoreV1().Pods("forgelet").Create(ctx, &corev1.Pod{ObjectMeta: metav1.ObjectMeta{Name: "git-fixture", Labels: map[string]string{"app": "git-fixture"}}, Spec: corev1.PodSpec{Containers: []corev1.Container{{Name: "git", Image: executorImage, ReadinessProbe: &corev1.Probe{ProbeHandler: corev1.ProbeHandler{HTTPGet: &corev1.HTTPGetAction{Path: "/healthz", Port: intstr.FromInt32(9443), Scheme: corev1.URISchemeHTTPS}}, PeriodSeconds: 1}, Command: []string{"node", "/fixture/gitops.js"}, VolumeMounts: []corev1.VolumeMount{{Name: "script", MountPath: "/fixture", ReadOnly: true}, {Name: "tls", MountPath: "/tls", ReadOnly: true}}}}, Volumes: []corev1.Volume{{Name: "script", VolumeSource: corev1.VolumeSource{ConfigMap: &corev1.ConfigMapVolumeSource{LocalObjectReference: corev1.LocalObjectReference{Name: "git-fixture"}}}}, {Name: "tls", VolumeSource: corev1.VolumeSource{Secret: &corev1.SecretVolumeSource{SecretName: "forgelet-api-tls"}}}}}}, metav1.CreateOptions{})
	must(t, err)
	_, err = client.CoreV1().Services("forgelet").Create(ctx, &corev1.Service{ObjectMeta: metav1.ObjectMeta{Name: "git"}, Spec: corev1.ServiceSpec{Selector: map[string]string{"app": "git-fixture"}, Ports: []corev1.ServicePort{{Port: 9443, TargetPort: intstr.FromInt32(9443)}}}}, metav1.CreateOptions{})
	must(t, err)
	clusterCommand(t, ctx, cluster, "kubectl", "wait", "-n", "forgelet", "pod/git-fixture", "--for=condition=Ready", "--timeout=90s")
	seed, _ := json.Marshal(map[string]string{"image": image, "digest": goodDigest})
	js := `const https=require('https'),fs=require('fs');const body=process.argv[1];const r=https.request({hostname:'localhost',port:9443,path:'/seed',method:'POST',ca:fs.readFileSync('/tls/tls.crt')},s=>{s.pipe(process.stdout);s.on('end',()=>process.exit(s.statusCode===200?0:1));});r.on('error',e=>{console.error(e.message);process.exit(1)});r.end(body);`
	clusterCommand(t, ctx, cluster, "kubectl", "exec", "-n", "forgelet", "git-fixture", "--", "node", "-e", js, string(seed))
	// containerd reads per-registry hosts dynamically; HTTP is confined to this
	// disposable registry. The production profile defaults to registry TLS.
	registry := strings.SplitN(image, "/", 2)[0]
	clusterCommand(t, ctx, cluster, "mkdir", "-p", "/var/lib/rancher/k3s/agent/etc/containerd/certs.d/"+registry)
	hosts := fmt.Sprintf("server = \"http://%s\"\n[host.\"http://%s\"]\n  capabilities = [\"pull\", \"resolve\"]\n", registry, registry)
	must(t, cluster.CopyToContainer(ctx, []byte(hosts), "/var/lib/rancher/k3s/agent/etc/containerd/certs.d/"+registry+"/hosts.toml", 0600))
	ca, err := client.CoreV1().Secrets("forgelet").Get(ctx, "forgelet-api-ca", metav1.GetOptions{})
	must(t, err)
	_, err = client.CoreV1().Secrets("forgelet").Create(ctx, &corev1.Secret{ObjectMeta: metav1.ObjectMeta{Name: "git-ca"}, Data: map[string][]byte{"ca.crt": ca.Data["ca.crt"]}}, metav1.CreateOptions{})
	must(t, err)
	applyInCluster(t, ctx, cluster, []byte(`apiVersion: source.toolkit.fluxcd.io/v1
kind: GitRepository
metadata: {name: phase3, namespace: forgelet}
spec:
  interval: 2s
  url: https://git.forgelet.svc:9443/test/gitops.git
  ref: {branch: main}
  secretRef: {name: git-ca}
---
apiVersion: kustomize.toolkit.fluxcd.io/v1
kind: Kustomization
metadata: {name: phase3, namespace: forgelet}
spec:
  interval: 2s
  retryInterval: 2s
  timeout: 10s
  path: ./apps
  prune: true
  wait: true
  sourceRef: {kind: GitRepository, name: phase3}
`))
	_, err = client.RbacV1().Roles("forgelet").Create(ctx, &rbacv1.Role{ObjectMeta: metav1.ObjectMeta{Name: "delivery-observer"}, Rules: []rbacv1.PolicyRule{{APIGroups: []string{"apps"}, Resources: []string{"deployments"}, Verbs: []string{"get"}}, {APIGroups: []string{"kustomize.toolkit.fluxcd.io"}, Resources: []string{"kustomizations"}, Verbs: []string{"get"}}, {APIGroups: []string{"source.toolkit.fluxcd.io"}, Resources: []string{"gitrepositories"}, Verbs: []string{"get"}}}}, metav1.CreateOptions{})
	must(t, err)
	_, err = client.RbacV1().RoleBindings("forgelet").Create(ctx, &rbacv1.RoleBinding{ObjectMeta: metav1.ObjectMeta{Name: "delivery-observer"}, Subjects: []rbacv1.Subject{{Kind: "ServiceAccount", Name: "forgelet-server", Namespace: "forgelet"}}, RoleRef: rbacv1.RoleRef{APIGroup: "rbac.authorization.k8s.io", Kind: "Role", Name: "delivery-observer"}}, metav1.CreateOptions{})
	must(t, err)
	cm, err := client.CoreV1().ConfigMaps("forgelet").Get(ctx, "forgelet-config", metav1.GetOptions{})
	must(t, err)
	cm.Data["forgelet.yaml"] += fmt.Sprintf("\ntargets:\n  app:\n    source_repository: test/project\n    source_ref: refs/heads/main\n    repository: test/gitops\n    installation_id: 7\n    branch: main\n    path: apps/kustomization.yaml\n    mode: direct\n    image: %s\n    image_name: app\n    git_url: https://git.forgelet.svc:9443/test/gitops.git\n    flux_namespace: forgelet\n    kustomization: phase3\n    namespace: forgelet\n    deployment: phase3-app\n    container: app\n", image)
	_, err = client.CoreV1().ConfigMaps("forgelet").Update(ctx, cm, metav1.UpdateOptions{})
	must(t, err)
	restartServer(t, ctx, client, httpClient, endpoint)
	deliver := func(digest string) delivery.Record {
		item := create(t, fmt.Sprintf("on: push\njobs:\n  deliver:\n    runs-on: homelab\n    steps:\n      - uses: forgelet/deploy@v1\n        with: {target: app, digest: '%s'}\n", digest))
		if finished := finishRun(t, ctx, get, item.ID); finished.State != run.Succeeded {
			t.Fatalf("submit delivery: %+v", finished)
		}
		var record delivery.Record
		must(t, json.Unmarshal(request(t, "GET", "/api/deployments/"+delivery.ID(item.ID, "app"), nil, 200), &record))
		return record
	}
	read := func(id string) delivery.Record {
		var record delivery.Record
		must(t, json.Unmarshal(request(t, "GET", "/api/deployments/"+id, nil, 200), &record))
		return record
	}
	good := deliver(goodDigest)
	waitFor(t, ctx, "Flux applies actual Git revision and healthy digest", func() bool { return read(good.ID).State == delivery.Deployed })
	confirmed := read(good.ID)
	if confirmed.Commit == "" || confirmed.ObservedRevision != confirmed.Revision {
		t.Fatal(confirmed)
	}
	t.Run("image-only adoption preserves runtime configuration", func(t *testing.T) {
		app, err := client.AppsV1().Deployments("forgelet").Get(ctx, "phase3-app", metav1.GetOptions{})
		must(t, err)
		app.Spec.Template.Spec.Containers[0].Env = append(app.Spec.Template.Spec.Containers[0].Env, corev1.EnvVar{Name: "ADOPTION_SENTINEL", Value: "preserved"})
		app, err = client.AppsV1().Deployments("forgelet").Update(ctx, app, metav1.UpdateOptions{})
		must(t, err)
		runtime, err := json.Marshal(map[string]any{"apiVersion": "apps/v1", "kind": "Deployment", "metadata": map[string]string{"name": "phase3-app", "namespace": "forgelet"}, "spec": app.Spec})
		must(t, err)
		must(t, cluster.CopyToContainer(ctx, runtime, "/tmp/adoption-runtime.json", 0600))
		clusterCommand(t, ctx, cluster, "kubectl", "apply", "--server-side", "--field-manager=forgelet-runtime-config", "-f", "/tmp/adoption-runtime.json")
		body, err := json.Marshal(map[string]any{"apiVersion": "apps/v1", "kind": "Deployment", "metadata": map[string]any{"name": "phase3-app", "namespace": "forgelet", "annotations": map[string]string{"kustomize.toolkit.fluxcd.io/ssa": "Merge"}}, "spec": map[string]any{"selector": app.Spec.Selector, "template": map[string]any{"metadata": map[string]any{"labels": app.Spec.Template.Labels}, "spec": map[string]any{"containers": []map[string]string{{"name": "app", "image": "app"}}}}}})
		must(t, err)
		js := `const https=require('https'),fs=require('fs');const r=https.request({hostname:'localhost',port:9443,path:'/image-only',method:'POST',ca:fs.readFileSync('/tls/tls.crt')},s=>{s.pipe(process.stdout);s.on('end',()=>process.exit(s.statusCode===200?0:1));});r.on('error',()=>process.exit(1));r.end(process.argv[1]);`
		clusterCommand(t, ctx, cluster, "kubectl", "exec", "-n", "forgelet", "git-fixture", "--", "node", "-e", js, string(body))
		waitFor(t, ctx, "image-only GitOps revision applied and healthy", func() bool {
			raw, err := client.RESTClient().Get().AbsPath("/apis/kustomize.toolkit.fluxcd.io/v1/namespaces/forgelet/kustomizations/phase3").DoRaw(ctx)
			if err != nil {
				return false
			}
			var applied struct {
				Status struct {
					Revision   string             `json:"lastAppliedRevision"`
					Conditions []metav1.Condition `json:"conditions"`
				} `json:"status"`
			}
			if json.Unmarshal(raw, &applied) != nil || delivery.RevisionSHA(applied.Status.Revision) == confirmed.ObservedRevision {
				return false
			}
			for _, condition := range applied.Status.Conditions {
				if condition.Type == "Ready" && condition.Status == metav1.ConditionTrue {
					return true
				}
			}
			return false
		})
		adopted, err := client.AppsV1().Deployments("forgelet").Get(ctx, "phase3-app", metav1.GetOptions{})
		must(t, err)
		if !reflect.DeepEqual(adopted.Spec, app.Spec) {
			t.Fatal("image-only adoption changed existing runtime configuration")
		}
	})
	t.Run("workload target redelivery adopts an applied digest and preserves an independent worker", func(t *testing.T) {
		app, err := client.AppsV1().Deployments("forgelet").Get(ctx, "phase3-app", metav1.GetOptions{})
		must(t, err)
		worker := app.DeepCopy()
		worker.Name = "phase3-worker"
		worker.Spec.Selector.MatchLabels["app"] = "phase3-worker"
		worker.Spec.Template.Labels["app"] = "phase3-worker"
		workload := func(name string, spec any) map[string]any {
			return map[string]any{"apiVersion": "apps/v1", "kind": "Deployment", "metadata": map[string]string{"name": name, "namespace": "forgelet"}, "spec": spec}
		}
		// The old mapping used the alias "app". Direct workload files contain actual
		// immutable image references, including a separately managed worker.
		app.Spec.Template.Spec.Containers[0].Image = image + "@" + goodDigest
		worker.Spec.Template.Spec.Containers[0].Image = image + "@" + goodDigest
		body, err := json.Marshal(map[string]any{"apiVersion": "v1", "kind": "List", "items": []any{workload("phase3-app", app.Spec), workload("phase3-worker", worker.Spec)}})
		must(t, err)
		js := `const https=require('https'),fs=require('fs');const r=https.request({hostname:'localhost',port:9443,path:process.argv[1],method:'POST',ca:fs.readFileSync('/tls/tls.crt')},s=>{s.pipe(process.stdout);s.on('end',()=>process.exit(s.statusCode===200?0:1));});r.on('error',()=>process.exit(1));r.end(process.argv[2]);`
		clusterCommand(t, ctx, cluster, "kubectl", "exec", "-n", "forgelet", "git-fixture", "--", "node", "-e", js, "/workload-only", string(body))
		restartServer(t, ctx, client, httpClient, endpoint)
		waitFor(t, ctx, "old mapping becomes a terminal configuration conflict", func() bool { return read(good.ID).State == delivery.Conflict })
		var config serverapi.Management
		must(t, json.Unmarshal(request(t, "GET", "/api/management", nil, 200), &config))
		config.Targets[0].WorkloadPath = "apps/workloads.json"
		config.Targets[0].ImageName = image
		request(t, "PUT", "/api/management", config, 200)
		var retry delivery.Record
		must(t, json.Unmarshal(request(t, "POST", "/api/deployments/"+good.ID+"/redeliver", nil, 200), &retry))
		restartServer(t, ctx, client, httpClient, endpoint)
		waitFor(t, ctx, "redelivery survives restart and observes the actual applied digest", func() bool { return read(retry.ID).State == delivery.Deployed })
		var again delivery.Record
		must(t, json.Unmarshal(request(t, "POST", "/api/deployments/"+good.ID+"/redeliver", nil, 200), &again))
		if again.ID != retry.ID || again.RetryOf != good.ID || read(good.ID).State != delivery.Conflict {
			t.Fatal("redelivery rewrote history or lost idempotence", again)
		}
		actual, err := client.AppsV1().Deployments("forgelet").Get(ctx, "phase3-app", metav1.GetOptions{})
		must(t, err)
		if !reflect.DeepEqual(actual.Spec, app.Spec) {
			t.Fatal("redelivery changed runtime configuration")
		}
		other, err := client.AppsV1().Deployments("forgelet").Get(ctx, "phase3-worker", metav1.GetOptions{})
		must(t, err)
		if !reflect.DeepEqual(other.Spec, worker.Spec) {
			t.Fatal("redelivery changed the independently managed worker")
		}
		clusterCommand(t, ctx, cluster, "kubectl", "exec", "-n", "forgelet", "git-fixture", "--", "node", "-e", js, "/workload-scale", `{"replicas":0}`)
		restartServer(t, ctx, client, httpClient, endpoint)
		waitFor(t, ctx, "zero desired replicas are confirmed applied without starting the application", func() bool {
			r := read(retry.ID)
			return r.State == delivery.Deployed && r.Observation != nil && r.Observation.ScaledToZero
		})
		stopped, err := client.AppsV1().Deployments("forgelet").Get(ctx, "phase3-app", metav1.GetOptions{})
		must(t, err)
		if stopped.Spec.Replicas == nil || *stopped.Spec.Replicas != 0 || stopped.Status.Replicas != 0 {
			t.Fatal("zero-replica delivery started the application")
		}
		clusterCommand(t, ctx, cluster, "kubectl", "exec", "-n", "forgelet", "git-fixture", "--", "node", "-e", js, "/workload-scale", `{"replicas":1}`)
		restartServer(t, ctx, client, httpClient, endpoint)
		waitFor(t, ctx, "explicitly restored application remains deployed", func() bool {
			r := read(retry.ID)
			return r.State == delivery.Deployed && r.Observation != nil && r.Observation.Ready && !r.Observation.ScaledToZero
		})
	})

	// Build a valid image whose application fails. CI success must not imply CD health.
	badSource := strings.Replace(source, `CMD ["httpd", "-f", "-p", "8080", "-h", "/www"]`, `CMD ["false"]`, 1)
	badBuild := create(t, badSource)
	badResult := finishRun(t, ctx, get, badBuild.ID)
	if badResult.State != run.Succeeded {
		t.Fatal(badResult)
	}
	bad := deliver(badResult.Jobs[0].Result.Outputs["digest"])
	waitFor(t, ctx, "unhealthy image is actually rolled out", func() bool {
		d, err := client.AppsV1().Deployments("forgelet").Get(ctx, "phase3-app", metav1.GetOptions{})
		if err != nil || d.Spec.Template.Spec.Containers[0].Image != image+"@"+bad.Digest || d.Status.ObservedGeneration != d.Generation {
			return false
		}
		pods, err := client.CoreV1().Pods("forgelet").List(ctx, metav1.ListOptions{LabelSelector: "app=phase3-app"})
		if err != nil {
			return false
		}
		for _, pod := range pods.Items {
			if pod.Spec.Containers[0].Image != image+"@"+bad.Digest {
				continue
			}
			for _, status := range pod.Status.ContainerStatuses {
				if status.LastTerminationState.Terminated != nil && status.LastTerminationState.Terminated.ExitCode != 0 {
					return true
				}
			}
		}
		return false
	})
	if got := read(bad.ID); got.State != delivery.Delivered {
		t.Fatalf("unhealthy release falsely deployed: %+v", got)
	}
	restartServer(t, ctx, client, httpClient, endpoint)
	var rollback delivery.Record
	must(t, json.Unmarshal(request(t, "POST", "/api/deployments/"+bad.ID+"/rollback", nil, 200), &rollback))
	waitFor(t, ctx, "rollback commit restored healthy application", func() bool { return read(rollback.ID).State == delivery.Deployed })
	if got := read(rollback.ID); got.Digest != goodDigest || got.Commit == bad.Commit || got.RollbackOf != bad.ID {
		t.Fatal(got)
	}
	waitFor(t, ctx, "failed deployment superseded", func() bool { return read(bad.ID).State == delivery.Superseded })
	worker, err := client.AppsV1().Deployments("forgelet").Get(ctx, "phase3-worker", metav1.GetOptions{})
	must(t, err)
	if worker.Spec.Template.Spec.Containers[0].Image != image+"@"+goodDigest {
		t.Fatal("publish or rollback changed independent worker")
	}

	var prConfig serverapi.Management
	must(t, json.Unmarshal(request(t, "GET", "/api/management", nil, 200), &prConfig))
	prConfig.Targets[0].Mode = "pr"
	request(t, "PUT", "/api/management", prConfig, 200)
	restartServer(t, ctx, client, httpClient, endpoint)
	prDelivery := deliver(goodDigest)
	waitFor(t, ctx, "PR waits for merge", func() bool { return read(prDelivery.ID).State == delivery.AwaitingMerge })
	pending := read(prDelivery.ID)
	if pending.PR <= 0 || pending.Revision != "" {
		t.Fatal(pending)
	}
	restartServer(t, ctx, client, httpClient, endpoint)
	mergeJS := `const https=require('https'),fs=require('fs');const r=https.request({hostname:'localhost',port:9443,path:'/merge/'+process.argv[1],method:'POST',ca:fs.readFileSync('/tls/tls.crt')},s=>{s.pipe(process.stdout);s.on('end',()=>process.exit(s.statusCode===200?0:1));});r.on('error',()=>process.exit(1));r.end('{}');`
	clusterCommand(t, ctx, cluster, "kubectl", "exec", "-n", "forgelet", "git-fixture", "--", "node", "-e", mergeJS, fmt.Sprint(pending.PR))
	waitFor(t, ctx, "Flux reports actual merged PR revision", func() bool { return read(prDelivery.ID).State == delivery.Deployed })
	merged := read(prDelivery.ID)
	if merged.Commit == merged.Revision || merged.Revision != merged.ObservedRevision {
		t.Fatalf("PR head mistaken for merged revision: %+v", merged)
	}

	t.Run("automatic publisher dependency survives restart and blocks failed CI", func(t *testing.T) {
		// Exercise the same durable management update used by the Web UI.
		var config serverapi.Management
		must(t, json.Unmarshal(request(t, "GET", "/api/management", nil, 200), &config))
		if len(config.Targets) != 1 {
			t.Fatalf("unexpected active targets: %+v", config.Targets)
		}
		config.Targets[0].Mode = "direct"
		config.Targets[0].OnSuccess = &delivery.OnSuccess{WorkflowPath: ".github/workflows/auto.yml", Job: "image", Profile: "homelab"}
		request(t, "PUT", "/api/management", config, 200)
		restartServer(t, ctx, client, httpClient, endpoint)
		must(t, json.Unmarshal(request(t, "GET", "/api/management", nil, 200), &config))
		if config.Targets[0].OnSuccess == nil || config.Targets[0].OnSuccess.Job != "image" {
			t.Fatalf("automatic policy lost after restart: %+v", config.Targets)
		}
		launch := func(yaml string) run.Run {
			var item run.Run
			must(t, json.Unmarshal(request(t, "POST", "/api/runs", map[string]any{"repository": "test/project", "sha": strings.Repeat("a", 40), "ref": "refs/heads/main", "workflow_path": ".github/workflows/auto.yml", "workflow": yaml, "installation_id": 7}, 201), &item))
			if len(item.Jobs) != 2 {
				t.Fatalf("automatic graph missing: %+v", item)
			}
			return item
		}
		auto := launch(source)
		waitFor(t, ctx, "publisher starts before control-plane restart", func() bool { return jobByKey(t, get(t, auto.ID), "image").State == run.Running })
		before := jobByKey(t, get(t, auto.ID), "image")
		restartServer(t, ctx, client, httpClient, endpoint)
		finished := finishRun(t, ctx, get, auto.ID)
		publisher := jobByKey(t, finished, "image")
		deploy := jobByKey(t, finished, "forgelet_deploy_app")
		if finished.State != run.Succeeded || publisher.PodUID != before.PodUID || deploy.State != run.Succeeded || deploy.Plan.Kernel != "" {
			t.Fatal(finished)
		}
		waitFor(t, ctx, "automatic digest reaches Flux and healthy Deployment", func() bool { return read(delivery.ID(auto.ID, "app")).State == delivery.Deployed })
		published := publisher.Result.Outputs["forgelet_deploy_app_digest"]
		if !run.ValidDigest(published) || read(delivery.ID(auto.ID, "app")).Digest != published {
			t.Fatal("publisher digest lost")
		}
		// A previously successful source rerun must not roll back a branch
		// that advanced while the old publisher was executing. Restart with
		// that newer head persisted, and require no GitOps write.
		clusterCommand(t, ctx, cluster, "kubectl", "-n", "forgelet", "exec", "deployment/forgelet", "-c", "github-test-api", "--", "/opt/forgelet/node24/bin/node", "-e", `require('fs').writeFileSync('/fixture-state/source-head','b'.repeat(40))`)
		stale := launch(source)
		restartServer(t, ctx, client, httpClient, endpoint)
		if finished := finishRun(t, ctx, get, stale.ID); finished.State != run.Succeeded {
			t.Fatal(finished)
		}
		waitFor(t, ctx, "old automatic source rejected after restart", func() bool { return read(delivery.ID(stale.ID, "app")).State == delivery.Superseded })
		if current := read(delivery.ID(auto.ID, "app")); current.State != delivery.Deployed {
			t.Fatal("old run changed current deployment", current)
		}
		clusterCommand(t, ctx, cluster, "kubectl", "-n", "forgelet", "exec", "deployment/forgelet", "-c", "github-test-api", "--", "rm", "/fixture-state/source-head")

		bad := launch(strings.Replace(source, "RUN mkdir -p /www && echo healthy > /www/index.html", "RUN exit 7", 1))
		failed := finishRun(t, ctx, get, bad.ID)
		if failed.State != run.Failed || jobByKey(t, failed, "forgelet_deploy_app").State != run.Skipped {
			t.Fatal("failed CI was deployed", failed)
		}
		request(t, "GET", "/api/deployments/"+delivery.ID(bad.ID, "app"), nil, 404)
	})

}
