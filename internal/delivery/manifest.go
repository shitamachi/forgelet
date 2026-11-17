package delivery

import (
	"bytes"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"strings"

	"gopkg.in/yaml.v3"

	"github.com/shitamachi/forgelet/internal/run"
)

// Rewrite updates one registered image mapping or one explicitly selected
// Deployment container. Other workloads, containers and fields are preserved.
func Rewrite(source []byte, target Target, digest string) ([]byte, string, error) {
	if !run.ValidDigest(digest) {
		return nil, "", fmt.Errorf("invalid manifest size or digest")
	}
	docs, err := readManifest(source, target.WorkloadPath != "")
	if err != nil {
		return nil, "", err
	}
	selected, current, err := manifestImage(docs, target)
	if err != nil {
		return nil, "", err
	}
	repository, previous, _ := strings.Cut(current, "@")
	if !run.ValidDigest(previous) {
		previous = ""
	}
	if target.WorkloadPath != "" {
		if colon := strings.LastIndex(repository, ":"); colon > strings.LastIndex(repository, "/") {
			repository = repository[:colon]
		}
		if repository != target.Image && repository != target.ImageName {
			return nil, "", fmt.Errorf("manifest image repository differs from registered target")
		}
		selected.Value = target.Image + "@" + digest
	} else {
		if old := field(selected, "newName"); old != nil && old.Value != target.Image {
			return nil, "", fmt.Errorf("manifest image repository differs from registered target")
		}
		setField(selected, "newName", target.Image)
		setField(selected, "digest", digest)
		for i := 0; i < len(selected.Content); i += 2 {
			if selected.Content[i].Value == "newTag" {
				selected.Content = append(selected.Content[:i], selected.Content[i+2:]...)
				break
			}
		}
	}
	var out bytes.Buffer
	if json.Valid(source) {
		var compact bytes.Buffer
		if err := writeJSONNode(&compact, docs[0].Content[0]); err != nil {
			return nil, "", err
		}
		if err := json.Indent(&out, compact.Bytes(), "", "  "); err != nil {
			return nil, "", err
		}
		out.WriteByte('\n')
	} else {
		enc := yaml.NewEncoder(&out)
		enc.SetIndent(2)
		for _, doc := range docs {
			if err := enc.Encode(doc); err != nil {
				return nil, "", err
			}
		}
		if err := enc.Close(); err != nil {
			return nil, "", err
		}
	}
	return out.Bytes(), previous, nil
}

// CurrentImage inspects the manifest independently of the registered destination
// repository, so a manual image change can retire an old observation.
func CurrentImage(source []byte, target Target) (string, error) {
	docs, err := readManifest(source, target.WorkloadPath != "")
	if err != nil {
		return "", err
	}
	_, current, err := manifestImage(docs, target)
	return current, err
}

func readManifest(source []byte, multiple bool) ([]*yaml.Node, error) {
	if len(source) > 256<<10 {
		return nil, fmt.Errorf("invalid manifest size or digest")
	}
	dec := yaml.NewDecoder(bytes.NewReader(source))
	var docs []*yaml.Node
	count := 0
	var validate func(*yaml.Node, int) error
	validate = func(n *yaml.Node, depth int) error {
		count++
		if depth > 32 || count > 10000 || n.Kind == yaml.AliasNode || n.Anchor != "" {
			return fmt.Errorf("unsupported manifest structure")
		}
		if n.Kind == yaml.MappingNode {
			seen := map[string]bool{}
			for i := 0; i < len(n.Content); i += 2 {
				k := n.Content[i]
				if k.Kind != yaml.ScalarNode || k.Tag != "!!str" || seen[k.Value] {
					return fmt.Errorf("invalid or duplicate manifest key")
				}
				seen[k.Value] = true
			}
		}
		for _, child := range n.Content {
			if err := validate(child, depth+1); err != nil {
				return err
			}
		}
		return nil
	}
	for {
		var doc yaml.Node
		err := dec.Decode(&doc)
		if errors.Is(err, io.EOF) {
			break
		}
		if err != nil {
			return nil, err
		}
		if len(docs) > 0 && !multiple {
			return nil, fmt.Errorf("expected one manifest document")
		}
		if err := validate(&doc, 0); err != nil {
			return nil, err
		}
		if len(doc.Content) != 1 || (doc.Content[0].Kind != yaml.MappingNode && (!multiple || doc.Content[0].Kind != yaml.SequenceNode)) {
			return nil, fmt.Errorf("manifest must be a mapping")
		}
		docs = append(docs, &doc)
	}
	if len(docs) == 0 {
		return nil, fmt.Errorf("manifest must be a mapping")
	}
	return docs, nil
}

func manifestImage(docs []*yaml.Node, target Target) (*yaml.Node, string, error) {
	if target.WorkloadPath != "" {
		return workloadImage(docs, target)
	}
	root := docs[0].Content[0]
	if scalar(root, "kind") != "Kustomization" {
		return nil, "", fmt.Errorf("target file must be a Kustomization")
	}
	images := field(root, "images")
	if images == nil || images.Kind != yaml.SequenceNode {
		return nil, "", fmt.Errorf("target image mapping is missing")
	}
	var selected *yaml.Node
	for _, entry := range images.Content {
		if scalar(entry, "name") == target.ImageName {
			if selected != nil {
				return nil, "", fmt.Errorf("duplicate target image")
			}
			selected = entry
		}
	}
	if selected == nil {
		return nil, "", fmt.Errorf("registered image name is missing")
	}
	name := scalar(selected, "newName")
	if name == "" {
		name = target.ImageName
	}
	if digest := scalar(selected, "digest"); digest != "" {
		return selected, name + "@" + digest, nil
	}
	if tag := scalar(selected, "newTag"); tag != "" {
		return selected, name + ":" + tag, nil
	}
	return selected, name, nil
}

func workloadImage(docs []*yaml.Node, target Target) (*yaml.Node, string, error) {
	var selected *yaml.Node
	matches := 0
	var visit func(*yaml.Node) error
	visit = func(n *yaml.Node) error {
		if n.Kind == yaml.SequenceNode {
			for _, child := range n.Content {
				if err := visit(child); err != nil {
					return err
				}
			}
			return nil
		}
		if scalar(n, "kind") == "List" {
			items := field(n, "items")
			if items == nil || items.Kind != yaml.SequenceNode {
				return fmt.Errorf("workload List requires items")
			}
			return visit(items)
		}
		metadata := field(n, "metadata")
		if scalar(n, "kind") != "Deployment" || scalar(n, "apiVersion") != "apps/v1" || scalar(metadata, "name") != target.Deployment || scalar(metadata, "namespace") != target.Namespace {
			return nil
		}
		matches++
		containers := field(field(field(field(n, "spec"), "template"), "spec"), "containers")
		if containers == nil || containers.Kind != yaml.SequenceNode {
			return fmt.Errorf("registered workload containers are missing")
		}
		for _, container := range containers.Content {
			if scalar(container, "name") != target.Container {
				continue
			}
			if selected != nil {
				return fmt.Errorf("duplicate registered workload or container")
			}
			selected = field(container, "image")
			if selected == nil || selected.Kind != yaml.ScalarNode || selected.Tag != "!!str" {
				return fmt.Errorf("registered workload image is missing")
			}
		}
		return nil
	}
	for _, doc := range docs {
		if err := visit(doc.Content[0]); err != nil {
			return nil, "", err
		}
	}
	if matches != 1 || selected == nil {
		return nil, "", fmt.Errorf("expected exactly one registered Deployment/container")
	}
	return selected, selected.Value, nil
}

// JSON manifests stay JSON, including field order and numeric precision. The
// nodes came from valid JSON; only the selected string image has been changed.
func writeJSONNode(out *bytes.Buffer, n *yaml.Node) error {
	switch n.Kind {
	case yaml.MappingNode:
		out.WriteByte('{')
		for i := 0; i < len(n.Content); i += 2 {
			if i > 0 {
				out.WriteByte(',')
			}
			key, _ := json.Marshal(n.Content[i].Value)
			out.Write(key)
			out.WriteByte(':')
			if err := writeJSONNode(out, n.Content[i+1]); err != nil {
				return err
			}
		}
		out.WriteByte('}')
	case yaml.SequenceNode:
		out.WriteByte('[')
		for i, child := range n.Content {
			if i > 0 {
				out.WriteByte(',')
			}
			if err := writeJSONNode(out, child); err != nil {
				return err
			}
		}
		out.WriteByte(']')
	case yaml.ScalarNode:
		switch n.Tag {
		case "!!str":
			value, _ := json.Marshal(n.Value)
			out.Write(value)
		case "!!null":
			out.WriteString("null")
		default:
			out.WriteString(n.Value)
		}
	default:
		return fmt.Errorf("unsupported JSON manifest structure")
	}
	return nil
}

func field(n *yaml.Node, key string) *yaml.Node {
	if n == nil || n.Kind != yaml.MappingNode {
		return nil
	}
	for i := 0; i < len(n.Content); i += 2 {
		if n.Content[i].Value == key {
			return n.Content[i+1]
		}
	}
	return nil
}
func scalar(n *yaml.Node, key string) string {
	v := field(n, key)
	if v != nil && v.Kind == yaml.ScalarNode && v.Tag == "!!str" {
		return v.Value
	}
	return ""
}
func setField(n *yaml.Node, key, value string) {
	if old := field(n, key); old != nil {
		old.Kind = yaml.ScalarNode
		old.Tag = "!!str"
		old.Value = value
		old.Content = nil
		return
	}
	n.Content = append(n.Content, &yaml.Node{Kind: yaml.ScalarNode, Tag: "!!str", Value: key}, &yaml.Node{Kind: yaml.ScalarNode, Tag: "!!str", Value: value})
}
func RevisionSHA(revision string) string {
	_, sha, ok := strings.Cut(revision, "@sha1:")
	if ok && shaPattern.MatchString(sha) {
		return sha
	}
	if shaPattern.MatchString(revision) {
		return revision
	}
	return ""
}
