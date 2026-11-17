package kube

import (
	"context"
	"fmt"
	"path"
	"strings"

	metav1 "k8s.io/apimachinery/pkg/apis/meta/v1"
	"k8s.io/apimachinery/pkg/apis/meta/v1/unstructured"
	"k8s.io/apimachinery/pkg/runtime/schema"
	"k8s.io/client-go/dynamic"
	"k8s.io/client-go/kubernetes"

	"github.com/shitamachi/forgelet/internal/delivery"
)

type FluxObserver struct {
	Dynamic dynamic.Interface
	Client  kubernetes.Interface
}

var kustomizations = schema.GroupVersionResource{Group: "kustomize.toolkit.fluxcd.io", Version: "v1", Resource: "kustomizations"}
var gitRepositories = schema.GroupVersionResource{Group: "source.toolkit.fluxcd.io", Version: "v1", Resource: "gitrepositories"}

func (f *FluxObserver) Observe(ctx context.Context, t delivery.Target) (delivery.Observation, error) {
	var result delivery.Observation
	k, err := f.Dynamic.Resource(kustomizations).Namespace(t.FluxNamespace).Get(ctx, t.Kustomization, metav1.GetOptions{})
	if err != nil {
		return result, fmt.Errorf("observe Flux Kustomization: %w", err)
	}
	result.Revision, _, _ = unstructured.NestedString(k.Object, "status", "lastAppliedRevision")
	fluxPath, _, _ := unstructured.NestedString(k.Object, "spec", "path")
	if path.Clean(fluxPath) != path.Dir(t.Path) {
		return result, fmt.Errorf("flux Kustomization path differs from registered GitOps directory")
	}
	sourceKind, _, _ := unstructured.NestedString(k.Object, "spec", "sourceRef", "kind")
	sourceName, _, _ := unstructured.NestedString(k.Object, "spec", "sourceRef", "name")
	sourceNS, _, _ := unstructured.NestedString(k.Object, "spec", "sourceRef", "namespace")
	if sourceNS == "" {
		sourceNS = t.FluxNamespace
	}
	if sourceKind != "GitRepository" || sourceName == "" {
		return result, fmt.Errorf("flux source must be a GitRepository")
	}
	source, err := f.Dynamic.Resource(gitRepositories).Namespace(sourceNS).Get(ctx, sourceName, metav1.GetOptions{})
	if err != nil {
		return result, err
	}
	sourceURL, _, _ := unstructured.NestedString(source.Object, "spec", "url")
	branch, _, _ := unstructured.NestedString(source.Object, "spec", "ref", "branch")
	if strings.TrimSuffix(sourceURL, ".git") != strings.TrimSuffix(t.SourceURL(), ".git") || branch != t.Branch {
		return result, fmt.Errorf("flux source differs from registered GitOps repository/branch")
	}
	artifact, _, _ := unstructured.NestedString(source.Object, "status", "artifact", "revision")
	if artifact != result.Revision {
		result.Pending, result.Reason = true, "Flux source and Kustomization revisions have not converged"
		return result, nil
	}
	for _, object := range []*unstructured.Unstructured{source, k} {
		if !fluxReady(object) {
			result.Pending, result.Reason = fluxObservationReason(object)
			return result, nil
		}
	}
	d, err := f.Client.AppsV1().Deployments(t.Namespace).Get(ctx, t.Deployment, metav1.GetOptions{})
	if err != nil {
		return result, err
	}
	for _, container := range d.Spec.Template.Spec.Containers {
		if container.Name == t.Container {
			result.Image = container.Image
		}
	}
	if result.Image == "" {
		return result, fmt.Errorf("registered application container is missing")
	}
	replicas := int32(1)
	if d.Spec.Replicas != nil {
		replicas = *d.Spec.Replicas
	}
	if d.Status.ObservedGeneration < d.Generation {
		result.Pending, result.Reason = true, "waiting for the Deployment controller to observe its current generation"
		return result, nil
	}
	if d.Status.TerminatingReplicas != nil && *d.Status.TerminatingReplicas > 0 {
		result.Reason = "waiting for terminating Deployment replicas to stop"
		return result, nil
	}
	if d.Status.UpdatedReplicas != replicas || d.Status.Replicas != replicas || d.Status.AvailableReplicas != replicas || d.Status.ReadyReplicas != replicas || d.Status.UnavailableReplicas != 0 {
		result.Reason = fmt.Sprintf("Deployment replicas: desired=%d updated=%d total=%d ready=%d available=%d unavailable=%d", replicas, d.Status.UpdatedReplicas, d.Status.Replicas, d.Status.ReadyReplicas, d.Status.AvailableReplicas, d.Status.UnavailableReplicas)
		return result, nil
	}
	// Ensure Flux actually inventories this Deployment, rather than accepting
	// unrelated healthy workloads with the same image.
	entries, _, _ := unstructured.NestedSlice(k.Object, "status", "inventory", "entries")
	for _, entry := range entries {
		if m, ok := entry.(map[string]any); ok && m["id"] == t.Namespace+"_"+t.Deployment+"_apps_Deployment" {
			result.Ready = true
			if replicas == 0 {
				result.ScaledToZero = true
				result.Reason = "desired replicas are zero; image applied and workload remains stopped"
			}
			break
		}
	}
	if !result.Ready {
		result.Reason = "registered Deployment is absent from the Flux inventory"
	}
	return result, nil
}

func fluxObservationReason(object *unstructured.Unstructured) (bool, string) {
	name := object.GetKind() + " " + object.GetName()
	if suspended, _, _ := unstructured.NestedBool(object.Object, "spec", "suspend"); suspended {
		return false, name + " is suspended"
	}
	observed, _, _ := unstructured.NestedInt64(object.Object, "status", "observedGeneration")
	if observed != object.GetGeneration() {
		return true, "waiting for " + name + " to observe its current generation"
	}
	conditions, _, _ := unstructured.NestedSlice(object.Object, "status", "conditions")
	for _, raw := range conditions {
		c, ok := raw.(map[string]any)
		if !ok {
			continue
		}
		if c["type"] == "Stalled" && c["status"] == "True" {
			return false, name + " is stalled"
		}
	}
	var notReady string
	for _, raw := range conditions {
		c, ok := raw.(map[string]any)
		if !ok {
			continue
		}
		if c["type"] == "Reconciling" && c["status"] == "True" {
			return true, name + " is reconciling"
		}
		if c["type"] == "Ready" && c["status"] == "False" {
			notReady = fmt.Sprintf("%s is not ready: %v", name, c["reason"])
		}
	}
	if notReady != "" {
		return false, notReady
	}
	return true, "waiting for " + name + " readiness"
}
func fluxReady(object *unstructured.Unstructured) bool {
	if suspended, _, _ := unstructured.NestedBool(object.Object, "spec", "suspend"); suspended {
		return false
	}
	observed, _, _ := unstructured.NestedInt64(object.Object, "status", "observedGeneration")
	if observed != object.GetGeneration() {
		return false
	}
	conditions, _, _ := unstructured.NestedSlice(object.Object, "status", "conditions")
	ready := false
	for _, raw := range conditions {
		c, ok := raw.(map[string]any)
		if !ok {
			continue
		}
		if c["type"] == "Ready" && c["status"] == "True" {
			ready = true
		}
		if (c["type"] == "Reconciling" || c["type"] == "Stalled") && c["status"] == "True" {
			return false
		}
	}
	return ready
}
