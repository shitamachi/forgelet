package delivery

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"time"

	"github.com/shitamachi/forgelet/internal/run"
)

type Coordinator struct {
	Store      Store
	Repository Repository
	Observer   Observer
	Now        func() time.Time
	// PollInterval bounds remote reads and retries. Tick is serialized by the
	// control plane; the timer map may reset on restart without replaying writes.
	PollInterval time.Duration
	nextPoll     map[string]time.Time
}

func (c *Coordinator) Tick(ctx context.Context) error {
	records, err := c.Store.Deliveries(ctx, true)
	if err != nil {
		return err
	}
	blocked := map[string]bool{}
	branches := map[string]string{}
	latest := map[string]string{}
	active := map[string]bool{}
	for _, r := range records {
		active[r.ID] = true
		branch := r.Target.Repository + "\x00" + r.Target.Branch
		if r.State == Preparing && branches[branch] == "" {
			branches[branch] = r.ID
		}
		if r.State == Delivered || r.State == Deployed || r.State == Degraded {
			latest[r.Target.Name] = r.ID
		}
	}
	if c.nextPoll == nil {
		c.nextPoll = map[string]time.Time{}
	}
	for id := range c.nextPoll {
		if !active[id] {
			delete(c.nextPoll, id)
		}
	}
	var problems []error
	for _, r := range records {
		if (r.State == Delivered || r.State == Deployed || r.State == Degraded) && latest[r.Target.Name] != r.ID {
			r.State, r.Error = Superseded, ""
			if err := c.save(ctx, r); err != nil {
				problems = append(problems, err)
			}
			continue
		}
		branch := r.Target.Repository + "\x00" + r.Target.Branch
		if (blocked[r.Target.Name] || branches[branch] != "" && branches[branch] != r.ID) && (r.State == Queued || r.State == Preparing) {
			continue
		}
		if r.State == Preparing {
			branches[branch] = r.ID
		}
		if r.State == Queued || r.State == Preparing || r.State == AwaitingMerge {
			blocked[r.Target.Name] = true
		}
		if c.Now().Before(c.nextPoll[r.ID]) {
			continue
		}
		advanceErr := c.advance(ctx, r)
		current, readErr := c.Store.GetDelivery(ctx, r.ID)
		if readErr != nil {
			// A successful preparation may have lost its read acknowledgement.
			// Keep this branch reserved until durable state can be reread.
			if r.State == Queued || r.State == Preparing {
				branches[branch] = r.ID
			}
			problems = append(problems, readErr)
			continue
		}
		if advanceErr != nil {
			c.nextPoll[r.ID] = c.Now().Add(c.PollInterval)
			problems = append(problems, fmt.Errorf("delivery %s: %w", r.ID, advanceErr))
			if current.Error != advanceErr.Error() {
				current.Error = advanceErr.Error()
				if err := c.save(ctx, current); err != nil {
					problems = append(problems, err)
				}
			}
		} else {
			// Compute the next poll AFTER the transition. A degraded or pending
			// observation must never inherit the healthy deployment's slower timer.
			switch current.State {
			case AwaitingMerge, Delivered, Degraded:
				c.nextPoll[r.ID] = c.Now().Add(c.PollInterval)
			case Deployed:
				interval := c.PollInterval * 4
				if current.Observation != nil && current.Observation.Pending {
					interval = c.PollInterval
				}
				c.nextPoll[r.ID] = c.Now().Add(interval)
			default:
				delete(c.nextPoll, r.ID)
			}
		}
		if current.State == Preparing {
			branches[branch] = r.ID
		} else if !current.Active() && branches[branch] == r.ID {
			delete(branches, branch)
		}
		if current.State != Queued && current.State != Preparing && current.State != AwaitingMerge {
			delete(blocked, r.Target.Name)
		}
	}
	return errors.Join(problems...)
}
func (c *Coordinator) save(ctx context.Context, r Record) error {
	r.UpdatedAt = c.Now().UTC()
	return c.Store.SaveDelivery(ctx, r)
}
func (c *Coordinator) advance(ctx context.Context, r Record) error {
	previousError := r.Error
	r.Error = ""
	switch r.State {
	case Queued:
		if r.RollbackOf == "" {
			item, err := c.Store.GetRun(ctx, r.RunID)
			if err != nil {
				return err
			}
			if !item.State.Terminal() {
				return nil
			}
			r.SourceSHA, r.SourceInstallationID = item.SHA, item.InstallationID
			if item.State != run.Succeeded {
				r.State = Cancelled
				r.Error = "source run did not succeed"
				return c.save(ctx, r)
			}
		}
		// Reject obsolete queued builds before parsing a changed manifest. The
		// final Publish check still runs after lost-ACK recovery.
		if err := c.Repository.CheckSource(ctx, r); err != nil {
			if errors.Is(err, ErrSuperseded) {
				r.State, r.Error = Superseded, err.Error()
				return c.save(ctx, r)
			}
			return err
		}
		snap, err := c.Repository.Snapshot(ctx, r.Target, "")
		if err != nil {
			return err
		}
		content, previous, err := Rewrite(snap.Content, r.Target, r.Digest)
		if err != nil {
			return c.manifestConflict(ctx, r, err)
		}
		if r.ExpectedDigest != "" && previous != r.ExpectedDigest {
			r.State = Conflict
			r.Error = "rollback would overwrite a newer image"
			return c.save(ctx, r)
		}
		current, err := CurrentImage(snap.Content, r.Target)
		if err != nil {
			return c.manifestConflict(ctx, r, err)
		}
		if r.RetryOf != "" && r.Target.Mode == "direct" && current == r.Target.Image+"@"+r.Digest {
			// An operator may already have applied this exact immutable image.
			// Adopt its actual GitOps revision without another write or rollout.
			r.State, r.Revision, r.Commit = Delivered, snap.SHA, snap.SHA
			return c.save(ctx, r)
		}
		r.Parent = snap.SHA
		r.PreviousDigest = previous
		r.Content = content
		r.State = Preparing
		return c.save(ctx, r)
	case Preparing:
		// Derive source identity from the persisted run, including deliveries
		// queued before this upgrade. Never accept it from the executor.
		if r.RollbackOf == "" && r.Target.OnSuccess != nil {
			source, err := c.Store.GetRun(ctx, r.RunID)
			if err != nil {
				return err
			}
			r.SourceSHA, r.SourceInstallationID = source.SHA, source.InstallationID
		}
		if r.Commit == "" {
			sha, err := c.Repository.Prepare(ctx, r)
			if err != nil {
				return err
			}
			if !shaPattern.MatchString(sha) {
				return fmt.Errorf("invalid GitOps commit")
			}
			r.Commit = sha
			return c.save(ctx, r)
		}
		pub, err := c.Repository.Publish(ctx, r)
		if errors.Is(err, ErrSuperseded) {
			r.State, r.Error = Superseded, ErrSuperseded.Error()
			return c.save(ctx, r)
		}
		if errors.Is(err, ErrConflict) {
			r.State = Conflict
			r.Error = "GitOps branch changed; retry with a new run"
			return c.save(ctx, r)
		}
		if err != nil {
			return err
		}
		r.PR = pub.PR
		r.URL = pub.URL
		r.Revision = pub.Revision
		if r.PR > 0 {
			r.State = AwaitingMerge
		} else {
			if !shaPattern.MatchString(r.Revision) {
				return fmt.Errorf("invalid published revision")
			}
			r.State = Delivered
		}
		return c.save(ctx, r)
	case AwaitingMerge:
		pr, err := c.Repository.PullRequest(ctx, r)
		if errors.Is(err, ErrConflict) {
			r.State = Conflict
			r.Error = "delivery PR head or base changed"
			return c.save(ctx, r)
		}
		if err != nil {
			return err
		}
		if pr.Merged {
			if !shaPattern.MatchString(pr.Revision) {
				return fmt.Errorf("merged PR has no valid revision")
			}
			r.Revision = pr.Revision
			r.State = Delivered
			return c.save(ctx, r)
		}
		if pr.Closed {
			r.State = Cancelled
			r.Error = "delivery PR closed without merge"
			return c.save(ctx, r)
		}
	case Delivered, Deployed, Degraded:
		head, err := c.Repository.Snapshot(ctx, r.Target, "")
		if err != nil {
			return err
		}
		contains, err := c.Repository.Contains(ctx, r.Target, r.Revision, head.SHA)
		if err != nil {
			return err
		}
		if !contains {
			r.State = Superseded
			return c.save(ctx, r)
		}
		current, err := CurrentImage(head.Content, r.Target)
		if err != nil {
			// A moved mapping is permanent configuration drift. If Flux has applied
			// the new head and serves another image, this old delivery is superseded.
			observation, observeErr := c.Observer.Observe(ctx, r.Target)
			if observeErr == nil && observation.Ready && RevisionSHA(observation.Revision) == head.SHA && observation.Image != r.Target.Image+"@"+r.Digest {
				r.State = Superseded
				r.Observation = &observation
				return c.save(ctx, r)
			}
			return c.manifestConflict(ctx, r, err)
		}
		if current != r.Target.Image+"@"+r.Digest {
			r.State = Superseded
			return c.save(ctx, r)
		}
		observation, err := c.Observer.Observe(ctx, r.Target)
		if err != nil {
			return err
		}
		observed := RevisionSHA(observation.Revision)
		if observed != head.SHA {
			observation.Ready, observation.Pending = false, true
			observation.Reason = "waiting for Flux to apply the current GitOps revision"
		} else if observation.Ready && observation.Image != r.Target.Image+"@"+r.Digest {
			observation.Ready = false
			observation.Reason = "application image differs from the delivered digest"
		}
		next := r.State
		if observation.Ready {
			next = Deployed
		} else if r.State != Delivered && !observation.Pending {
			next = Degraded
		}
		if r.Observation == nil || *r.Observation != observation || next != r.State || observed != r.ObservedRevision || previousError != "" {
			r.State, r.ObservedRevision, r.Observation = next, observed, &observation
			return c.save(ctx, r)
		}
	}

	if previousError != "" {
		return c.save(ctx, r)
	}
	return nil
}

func (c *Coordinator) Rollback(ctx context.Context, id string) (Record, error) {
	// An acknowledged or in-flight rollback remains the same operation even
	// after it has superseded the original deployment.
	prior, err := c.Store.GetDelivery(ctx, ID("rollback", id))
	if err == nil {
		return prior, nil
	}
	if !errors.Is(err, ErrNotFound) {
		return Record{}, err
	}
	original, err := c.Store.GetDelivery(ctx, id)
	if err != nil {
		return Record{}, err
	}
	if (original.State != Delivered && original.State != Deployed && original.State != Degraded) || !run.ValidDigest(original.PreviousDigest) {
		return Record{}, fmt.Errorf("rollback requires a delivered image with a recorded previous digest: %w", ErrConflict)
	}
	now := c.Now().UTC()
	r := Record{ID: ID("rollback", id), Target: original.Target, RunID: original.RunID, JobID: original.JobID, Digest: original.PreviousDigest, ExpectedDigest: original.Digest, RollbackOf: original.ID, State: Queued, CreatedAt: now, UpdatedAt: now}
	return c.Store.EnqueueDelivery(ctx, r)
}

func (c *Coordinator) manifestConflict(ctx context.Context, r Record, err error) error {
	r.State, r.Error = Conflict, err.Error()
	return c.save(ctx, r)
}

// Redeliver creates a new immutable target snapshot after an administrator has
// repaired configuration. Repeated requests for the same snapshot are idempotent.
func (c *Coordinator) Redeliver(ctx context.Context, id string, target Target) (Record, error) {
	original, err := c.Store.GetDelivery(ctx, id)
	if err != nil {
		return Record{}, err
	}
	if err := target.Validate(); err != nil {
		return Record{}, fmt.Errorf("invalid redelivery target: %w", err)
	}
	if original.RollbackOf != "" || (original.State != Conflict && original.State != Cancelled && original.State != Superseded) || target.Name != original.Target.Name || target.SourceRepository != original.Target.SourceRepository || target.SourceRef != original.Target.SourceRef || target.Image != original.Target.Image {
		return Record{}, fmt.Errorf("redelivery requires a terminal source and the same target, source and image repository: %w", ErrConflict)
	}
	source, err := c.Store.GetRun(ctx, original.RunID)
	if err != nil {
		return Record{}, err
	}
	if source.State != run.Succeeded {
		return Record{}, fmt.Errorf("redelivery requires a successful source run: %w", ErrConflict)
	}
	encoded, err := json.Marshal(target)
	if err != nil {
		return Record{}, err
	}
	now := c.Now().UTC()
	r := Record{ID: ID("redeliver:"+original.ID, string(encoded)), Target: target, RunID: original.RunID, JobID: original.JobID, Digest: original.Digest, RetryOf: original.ID, SourceSHA: source.SHA, SourceInstallationID: source.InstallationID, State: Queued, CreatedAt: now, UpdatedAt: now}
	if prior, err := c.Store.GetDelivery(ctx, r.ID); err == nil {
		return prior, nil
	} else if !errors.Is(err, ErrNotFound) {
		return Record{}, err
	}
	if err := c.Repository.CheckSource(ctx, r); err != nil {
		return Record{}, fmt.Errorf("check redelivery source: %w", err)
	}
	return c.Store.EnqueueDelivery(ctx, r)
}
