export type RunState =
  | 'queued'
  | 'starting'
  | 'running'
  | 'success'
  | 'failure'
  | 'cancelled'
  | 'timed_out'
  | 'interrupted'
  | 'skipped'
export type DeliveryState =
  | 'queued'
  | 'preparing'
  | 'awaiting_merge'
  | 'delivered'
  | 'deployed'
  | 'degraded'
  | 'superseded'
  | 'cancelled'
  | 'conflict'
export interface Step {
  id: string
  name?: string
  run?: string
  action?: { uses: string }
  checkout?: { path?: string }
  if?: string
}
export interface StepResult {
  id: string
  state: RunState
  outcome?: RunState
  exit_code: number
  outputs?: Record<string, string>
}
export interface ExecutionProgress {
  seq: number
  phase: 'preparing' | 'executing' | 'cleanup'
  last_at: string
  phases?: { name: string; started_at: string; finished_at?: string }[]
  steps?: { id: string; state: RunState; started_at?: string; finished_at?: string }[]
  annotations?: {
    step_id?: string
    level: 'notice' | 'warning' | 'error'
    message: string
    at: string
  }[]
}
export interface Job {
  progress?: ExecutionProgress
  reserved_at?: string
  claimed_at?: string
  check_error?: string
  id: string
  run_id: string
  name: string
  profile: string
  pod_name: string
  runner_id?: string
  pod_uid?: string
  state: RunState
  cancel_reason?: string
  cancel_requested: boolean
  created_at: string
  updated_at: string
  logs_expired?: boolean
  plan: {
    control?: string
    external_build?: { platform: string }
    key: string
    group?: string
    workflow_name?: string
    needs?: string[]
    steps: Step[]
    matrix?: Record<string, unknown>
    timeout_seconds: number
  }
  result?: {
    state: RunState
    error?: string
    steps?: StepResult[]
    outputs?: Record<string, string>
    last_log_seq: number
  }
}
export interface Run {
  id: string
  delivery_id: string
  repository: string
  sha: string
  ref: string
  workflow_path: string
  installation_id: number
  state: RunState
  created_at: string
  jobs?: Job[]
}
export interface DiskStatus {
  paused: boolean
  reason?: string
  available_bytes?: number
  pause_below_bytes: number
  resume_at_bytes: number
  checked_at: string
  error?: string
}
export interface Target {
  on_success?: { workflow_path: string; job: string; profile: string }
  image_name: string
  git_url?: string
  name: string
  repository: string
  source_repository: string
  source_ref: string
  branch: string
  path: string
  workload_path?: string
  mode: string
  image: string
  namespace: string
  deployment: string
  container: string
  flux_namespace: string
  kustomization: string
  installation_id: number
}
export interface Delivery {
  id: string
  target: Target
  run_id: string
  job_id: string
  digest: string
  state: DeliveryState
  created_at: string
  updated_at: string
  commit?: string
  revision?: string
  observed_revision?: string
  previous_digest?: string
  error?: string
  url?: string
  rollback_of?: string
  retry_of?: string
  observation?: {
    revision: string
    image: string
    ready: boolean
    pending?: boolean
    scaled_to_zero?: boolean
    reason?: string
  }
}
export interface RunnerInfo {
  os?: string
  hostname?: string
  arch?: string
  version?: string
  backend?: string
  engine?: string
  cpus?: number
  memory_total_bytes?: number
  memory_available_bytes?: number
  load1?: number
  reported_at?: string
}

export type RunnerPolicy = {
  mode: 'inherit' | 'pod' | 'limited' | 'trusted'
  tags?: string[]
  profiles?: string[]
}
export type RunnerMatch = {
  state: 'ready' | 'waiting' | 'blocked'
  reason: string
  missing?: string[]
  fallback: boolean
}
export type RoutingRepository = {
  repository: string
  policy?: RunnerPolicy
  installed_trust: boolean
  match: RunnerMatch
}
export type RunnerEnvironment = { name: string; act: boolean; fallback: boolean }
export type RunnerRouting = {
  environments: RunnerEnvironment[]
  version: number
  checked_at: string
  profiles: string[]
  profile: string
  repositories: RoutingRepository[]
  jobs: {
    repository: string
    workflow: string
    job: string
    id: string
    run_id: string
    ref: string
    event: string
    profile: string
    secrets: boolean
    actual: string
    match: RunnerMatch
  }[]
}
export interface Runner {
  tags?: string[]
  tag_version?: string
  name: string
  status: 'online' | 'offline' | 'busy' | 'paused'
  paused: boolean
  last_seen?: string
  job_id?: string
  run_id?: string
  job_name?: string
  repository?: string
  started_at?: string
  duration_seconds?: number
  labels?: string[]
  info?: RunnerInfo
}

export interface RunnerPairing {
  id: string
  code: string
  hostname: string
  os?: string
  arch?: string
  version?: string
  created_at: string
  expires_at: string
}

export interface RunnerCredential {
  name: string
  token: string
}

export interface Configuration {
  repositories: string[]
  profiles: {
    name: string
    image: string
    build: boolean
    image_groups?: string[]
    fallback_profile?: string
  }[]
  targets: Target[]
  max_parallel: number
  prefer_runner?: boolean
  features: { github: boolean; secrets: boolean; artifacts: boolean; delivery: boolean }
  retention: { history: number; logs: number; events: number; backups: number }
}
export interface LogChunk {
  seq: number
  step_id: string
  data: string
}
export interface Artifact {
  id: string
  key: string
  digest: string
  size: number
  created_at: string
  expires_at: string
}
export interface Event {
  delivery_id: string
  repository: string
  sha: string
  ref: string
  name?: string
  error?: string
}
export interface ManualRun {
  repository: string
  sha: string
  ref: string
  workflow: string
  workflow_path: string
  installation_id: number
  event_name?: string
  inputs?: Record<string, unknown>
}

export interface RepositoryConfig {
  runner_policy?: RunnerPolicy
  repository_id?: number
  name: string
  installation_id: number
  enabled: boolean
}
export interface WorkflowConfig {
  image_groups?: string[]
  repository: string
  path: string
  enabled: boolean
  source: string
}
export interface InspectedWorkflow extends WorkflowConfig {
  events?: string[]
  manual_events?: string[]
  manual_checked?: boolean
}
export interface Management {
  version: number
  repositories: RepositoryConfig[]
  workflows: WorkflowConfig[]
  targets: Target[]
}

export interface GitHubRepository {
  id: number
  full_name: string
  installation_id: number
  default_branch: string
  private: boolean
  archived: boolean
  disabled: boolean
}
export interface GitHubConnection {
  app: string
  install_url: string
  checked_at: string
  installations: {
    id: number
    account: { login: string; type: string }
    repository_selection: string
    suspended_at: string | null
    permissions: Record<string, string>
    manage_url: string
  }[]
  repositories: GitHubRepository[]
}
export interface RepositoryBranch {
  name: string
  sha: string
}
export interface RepositoryBranches {
  default_branch: string
  branches: RepositoryBranch[]
}
export interface RepositoryCommit {
  sha: string
  date: string
  author: string
  message: string
}
export interface GitHubPreview {
  repository: GitHubRepository
  sha: string
  ref: string
  workflows: {
    path: string
    source: string
    diagnostic: string
    runnable: boolean
    jobs: number
  }[]
}

export interface AuthSession {
  mode: 'open' | 'token' | 'session'
  github_enabled: boolean
  user: { id: number; username: string; github_id?: number; github_login?: string } | null
}
export interface GitHubUserRepository extends GitHubRepository {
  owner: { login: string }
  permissions: { admin: boolean }
}

export interface RepositoryAuthorization {
  status: 'authorization_required'
  reason:
    | 'repository_not_granted'
    | 'installation_required'
    | 'installation_suspended'
    | 'installation_permissions'
  repository_id: number
  repository: string
  authorize_url: string
}

export type GitHubRepositoryAccess = {
  state:
    | 'authorized'
    | 'unknown'
    | 'pending'
    | 'not_authorized'
    | 'suspended'
    | 'insufficient_permissions'
    | 'archived'
    | 'disabled'
    | 'renamed'
  remote_name?: string
}
export interface GitHubAuthorizationStatus {
  snapshot?: {
    checked_at?: string
    attempted_at?: string
    pending: boolean
    error?: string
    catalog?: GitHubConnection
  }
  repositories: Record<string, GitHubRepositoryAccess>
}
