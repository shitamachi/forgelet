import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { useMutation, useQuery } from '@tanstack/react-query'
import { ArrowLeft, LoaderCircle, Play, TriangleAlert } from 'lucide-react'
import { queries, queryClient } from '../lib/queries'
import { api } from '../lib/api'
import { repositoryState } from '../lib/repository-state'
import { ErrorPanel, PageHeader, useToast } from '../components/ui'
import { branch, date, parseInputs, shortSHA } from '../lib/model'
import type { InspectedWorkflow, ManualRun, RepositoryCommit } from '../lib/types'
const template = `name: Manual check\non: workflow_dispatch\njobs:\n  check:\n    runs-on: homelab\n    steps:\n      - name: Check workspace\n        run: |\n          echo "Hello from forgelet"\n          pwd\n`
const defaultPath = '.github/workflows/manual.yml'
const commitPattern = /^[a-f0-9]{40}$/

function commitLabel(commit: RepositoryCommit) {
  const when = commit.date && Number.isFinite(Date.parse(commit.date)) ? date(commit.date) : ''
  return [when, shortSHA(commit.sha), commit.message || '最近一次运行的提交']
    .filter(Boolean)
    .join(' · ')
}

function compatibleTrigger(workflow: InspectedWorkflow | undefined, current: string) {
  if (!workflow || workflow.manual_checked !== true) return current
  const events = workflow.manual_events ?? []
  if (events.includes(current)) return current
  if (events.includes('workflow_dispatch')) return 'workflow_dispatch'
  if (events.includes('push')) return 'push'
  return current
}

export default function NewRun() {
  const config = useQuery(queries.config)
  const navigate = useNavigate()
  const toast = useToast()
  const [repository, setRepository] = useState('')
  const [editedInstallations, setInstallations] = useState<Record<string, string>>({})
  const authorization = useQuery({
    queryKey: ['github-authorization'],
    queryFn: ({ signal }) => api.githubAuthorization(signal),
    enabled: config.data?.features.github === true,
    refetchInterval: 3000,
    retry: false,
  })
  const [trigger, setTrigger] = useState('workflow_dispatch')
  const [sha, setSha] = useState('')
  const [ref, setRef] = useState('refs/heads/main')
  const [path, setPath] = useState(defaultPath)
  const [editedWorkflow, setWorkflow] = useState<string>()
  const [pinnedSHA, setPinnedSHA] = useState('')
  const [error, setError] = useState<unknown>()
  const github = config.data?.features.github === true
  const repo = repository || config.data?.repositories[0] || ''
  const profile =
    config.data?.profiles.find((p) => p.name === 'homelab')?.name ||
    config.data?.profiles[0]?.name ||
    'homelab'
  const workflow =
    editedWorkflow ?? template.replace('runs-on: homelab', `runs-on: ${JSON.stringify(profile)}`)
  const branchesQuery = useQuery({
    queryKey: ['repo-branches', repo],
    queryFn: ({ signal }) => api.repositoryBranches(repo, signal),
    enabled: github && !!repo,
    retry: false,
    staleTime: 30_000,
  })
  const commitsQuery = useQuery({
    queryKey: ['repo-commits', repo, ref],
    queryFn: ({ signal }) => api.repositoryCommits(repo, ref, signal),
    enabled: github && !!repo && ref !== '',
    retry: false,
    staleTime: 30_000,
  })
  const workflowsQuery = useQuery({
    queryKey: ['repo-workflows', repo, sha, ref],
    queryFn: ({ signal }) => api.inspect(repo, sha, ref, signal),
    enabled: github && !!repo && commitPattern.test(sha),
    retry: false,
    staleTime: 30_000,
  })
  const latestQuery = useQuery({
    queryKey: ['latest-run', repo],
    queryFn: ({ signal }) => api.latestRun(repo, signal),
    enabled: !!repo,
    retry: false,
    staleTime: 5000,
  })
  const latestRun =
    latestQuery.data && commitPattern.test(latestQuery.data.sha) ? latestQuery.data : undefined
  const commits = commitsQuery.data ?? []
  const pinnedQuery = useQuery({
    queryKey: ['repo-commit', repo, pinnedSHA],
    queryFn: ({ signal }) => api.repositoryCommit(repo, pinnedSHA, signal),
    enabled:
      github &&
      !!repo &&
      !!pinnedSHA &&
      commitsQuery.isSuccess &&
      !commits.some((commit) => commit.sha === pinnedSHA),
    retry: false,
    staleTime: 60_000,
  })
  const commitOptions = [...commits]
  if (pinnedSHA && !commitOptions.some((commit) => commit.sha === pinnedSHA)) {
    commitOptions.unshift(
      pinnedQuery.data ?? {
        sha: pinnedSHA,
        date: latestRun?.created_at ?? '',
        author: '',
        message: '最近一次运行的提交',
      },
    )
  }
  const branchOptions = (branchesQuery.data?.branches ?? []).map((item) => ({
    ref: `refs/heads/${item.name}`,
    name: item.name,
  }))
  if (ref && !branchOptions.some((item) => item.ref === ref)) {
    branchOptions.unshift({ ref, name: branch(ref) })
  }
  const workflowFiles = workflowsQuery.data ?? []
  const workflowPaths = workflowFiles.map((item) => item.path)
  if (path && !workflowPaths.includes(path) && workflowPaths.length) {
    workflowPaths.unshift(path)
  }
  const selectedWorkflow = workflowFiles.find((file) => file.path === path)
  const selectedEvents = selectedWorkflow?.events ?? []
  const selectedManualEvents = selectedWorkflow?.manual_events ?? []
  const triggerUnsupported =
    selectedWorkflow?.manual_checked === true && !selectedManualEvents.includes(trigger)
  const workflowEdited =
    selectedWorkflow !== undefined &&
    editedWorkflow !== undefined &&
    editedWorkflow !== selectedWorkflow.source
  const triggerWarning = !triggerUnsupported
    ? ''
    : selectedManualEvents.length > 0
      ? `当前触发类型 ${trigger} 不匹配该工作流在当前 ref 可用的事件：${selectedManualEvents.join(', ')}。`
      : `该工作流声明的事件：${selectedEvents.join(', ') || '无'}；当前 ref（${branch(ref)}）不满足手动触发条件。请切换分支、选择其他工作流，或在 YAML 中补充 on: workflow_dispatch / push。`
  const catalogRepo = authorization.data?.snapshot?.catalog?.repositories.find(
    (item) => item.full_name.toLowerCase() === repo.toLowerCase(),
  )
  const installation = catalogRepo?.installation_id || latestRun?.installation_id || 0
  const access = repositoryState(
    { name: repo, enabled: true, installation_id: installation },
    authorization.data?.snapshot?.catalog,
    authorization.isError,
    authorization.data?.repositories[repo],
  )
  const requiresAuthorization = github
  const authorized = !requiresAuthorization || access.key === 'ready'
  const lastRepo = useRef('')
  const loadedWorkflowKey = useRef('')
  const create = useMutation({
    mutationFn: api.create,
    onSuccess: async (run) => {
      await queryClient.invalidateQueries({ queryKey: ['runs'] })
      toast('运行已加入队列')
      await navigate({ to: '/runs/$runId', params: { runId: run.id } })
    },
  })
  useEffect(() => {
    if (!repo || repo === lastRepo.current) return
    lastRepo.current = repo
    loadedWorkflowKey.current = ''
    setSha('')
    setRef(github ? '' : 'refs/heads/main')
    setPinnedSHA('')
    setPath(defaultPath)
    setWorkflow(undefined)
    setError(undefined)
  }, [repo, github])
  useEffect(() => {
    if (!github || !branchesQuery.data || ref !== '') return
    const names = branchesQuery.data.branches.map((item) => `refs/heads/${item.name}`)
    const preferred = branchesQuery.data.default_branch
      ? `refs/heads/${branchesQuery.data.default_branch}`
      : ''
    setRef(names.includes(preferred) ? preferred : names[0] || 'refs/heads/main')
  }, [github, branchesQuery.data, ref])
  useEffect(() => {
    if (github && branchesQuery.isError && ref === '') setRef('refs/heads/main')
  }, [github, branchesQuery.isError, ref])
  useEffect(() => {
    if (!github || commitsQuery.data === undefined) return
    if (sha && (sha === pinnedSHA || commitsQuery.data.some((commit) => commit.sha === sha))) return
    setSha(commitsQuery.data[0]?.sha ?? '')
  }, [github, commitsQuery.data, sha, pinnedSHA])
  useEffect(() => {
    setWorkflow(undefined)
  }, [repo, sha])
  useEffect(() => {
    const files = workflowsQuery.data
    const key = repo + '\0' + sha + '\0' + ref
    if (!files || !sha || loadedWorkflowKey.current === key) return
    loadedWorkflowKey.current = key
    if (!files.length) return
    const manual = files.find((file) => (file.manual_events?.length ?? 0) > 0)
    const preferred =
      files.find((file) => file.path === path) ||
      files.find((file) => file.manual_events?.includes('workflow_dispatch')) ||
      manual ||
      files.find((file) => file.manual_checked !== true) ||
      files.find((file) => file.path === defaultPath) ||
      files[0]
    setPath(preferred.path)
    setWorkflow(preferred.source)
    setTrigger((current) => compatibleTrigger(preferred, current))
    // path is intentionally read when a new commit's file list arrives.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workflowsQuery.data, repo, sha, ref])
  function chooseRef(next: string) {
    setRef(next)
    setSha('')
    setPinnedSHA('')
    setWorkflow(undefined)
    setError(undefined)
  }
  function useLatest() {
    if (!latestRun) return
    setRef(latestRun.ref)
    setSha(latestRun.sha)
    setPinnedSHA(latestRun.sha)
    if (latestRun.workflow_path) setPath(latestRun.workflow_path)
    const cached =
      sha === latestRun.sha && workflowFiles.find((file) => file.path === latestRun.workflow_path)
    if (cached) setWorkflow(cached.source)
    setError(undefined)
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(undefined)
    if (!authorized) return
    const data = new FormData(event.currentTarget)
    try {
      const inputs =
        trigger === 'workflow_dispatch'
          ? parseInputs(String(data.get('inputs') || '{}'))
          : undefined
      const input: ManualRun = {
        repository: repo.trim(),
        sha: sha.trim(),
        ref: ref.trim(),
        workflow,
        workflow_path: path.trim(),
        installation_id: Number(data.get('installation')),
        event_name: String(data.get('event')),
      }
      if (input.event_name === 'workflow_dispatch') input.inputs = inputs
      await create.mutateAsync(input)
    } catch (e) {
      setError(e)
    }
  }
  const showBranchSelect = github && (branchesQuery.isLoading || branchOptions.length > 0)
  const showCommitSelect =
    github && ref !== '' && (commitsQuery.isLoading || commitOptions.length > 0)
  const showWorkflowSelect = github && commitPattern.test(sha) && workflowPaths.length > 0
  return (
    <>
      <Link to="/runs" search={{ q: '', state: 'all', repo: 'all' }} className="back-link">
        <ArrowLeft size={15} />
        运行记录
      </Link>
      <PageHeader
        title="手动运行"
        description="按指定分支与提交执行工作流 YAML。只创建一次运行，不会修改仓库文件或已保存的工作流。"
      />
      {config.isError && <ErrorPanel error={config.error} />}
      <form onSubmit={(event) => void submit(event)} className="manual-form">
        <section className="panel form-panel">
          <div className="manual-source">
            <h2>选择仓库与提交</h2>
            {latestRun && (
              <button className="button button-small" type="button" onClick={useLatest}>
                填入最近一次运行的提交 · {latestRun.sha.slice(0, 8)}
              </button>
            )}
          </div>
          <div className="form-grid">
            <label>
              仓库
              {config.data?.repositories.length ? (
                <select
                  value={repo}
                  onChange={(e) => {
                    setRepository(e.target.value)
                    setError(undefined)
                  }}
                  required
                >
                  {config.data.repositories.map((r) => (
                    <option key={r}>{r}</option>
                  ))}
                </select>
              ) : (
                <input
                  value={repo}
                  onChange={(e) => setRepository(e.target.value)}
                  placeholder="owner/repository"
                  required
                  pattern="[^/]+/[^/]+"
                />
              )}
            </label>
            <label>
              Commit
              {showCommitSelect ? (
                <select
                  name="sha"
                  value={sha}
                  onChange={(e) => {
                    const next = e.target.value
                    setSha(next)
                    if (next !== pinnedSHA) setPinnedSHA('')
                    setError(undefined)
                  }}
                  required
                  disabled={commitsQuery.isLoading && !commitOptions.length}
                >
                  {!sha && (
                    <option value="" disabled>
                      {commitsQuery.isLoading ? '读取提交中…' : '选择提交'}
                    </option>
                  )}
                  {commitOptions.map((commit) => (
                    <option key={commit.sha} value={commit.sha}>
                      {commitLabel(commit)}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  name="sha"
                  value={sha}
                  onChange={(e) => setSha(e.target.value)}
                  required
                  pattern="[a-f0-9]{40}"
                  minLength={40}
                  maxLength={40}
                  placeholder="完整的 40 位 commit SHA"
                  className="mono"
                />
              )}
              {github && commitsQuery.isError && (
                <span className="field-hint">无法读取提交列表，可手动输入完整 commit SHA。</span>
              )}
            </label>
            <label>
              Git ref
              {showBranchSelect ? (
                <select
                  name="ref"
                  value={ref}
                  onChange={(e) => chooseRef(e.target.value)}
                  required
                  disabled={branchesQuery.isLoading && !branchOptions.length}
                >
                  {!ref && (
                    <option value="" disabled>
                      {branchesQuery.isLoading ? '读取分支中…' : '选择分支'}
                    </option>
                  )}
                  {branchOptions.map((item) => (
                    <option key={item.ref} value={item.ref}>
                      {item.name}
                    </option>
                  ))}
                </select>
              ) : (
                <input name="ref" value={ref} onChange={(e) => setRef(e.target.value)} required />
              )}
              {github && branchesQuery.isError && (
                <span className="field-hint">无法读取分支列表，可手动输入 Git ref。</span>
              )}
            </label>
            <label>
              工作流路径
              {showWorkflowSelect ? (
                <select
                  name="path"
                  value={path}
                  onChange={(e) => {
                    const next = e.target.value
                    setPath(next)
                    const file = workflowFiles.find((item) => item.path === next)
                    if (file) {
                      setWorkflow(file.source)
                      setTrigger((current) => compatibleTrigger(file, current))
                    }
                    setError(undefined)
                  }}
                  required
                  disabled={workflowsQuery.isLoading && !workflowFiles.length}
                >
                  {workflowPaths.map((item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  name="path"
                  value={path}
                  onChange={(e) => setPath(e.target.value)}
                  required
                />
              )}
              {github && workflowsQuery.isFetching && (
                <span className="field-hint">正在读取该提交的工作流文件…</span>
              )}
              {github && workflowsQuery.isError && (
                <span className="field-hint">
                  无法读取该提交的工作流文件，可手动填写路径和 YAML。
                </span>
              )}
            </label>
            <label>
              触发类型
              <select
                name="event"
                value={trigger}
                onChange={(e) => {
                  setTrigger(e.target.value)
                  setError(undefined)
                }}
              >
                <option value="workflow_dispatch">手动触发 (workflow_dispatch)</option>
                <option value="push">分支推送 (push)</option>
              </select>
              {selectedEvents.length > 0 && (
                <span className="field-hint">声明事件：{selectedEvents.join(', ')}</span>
              )}
            </label>
            <label>
              GitHub installation ID
              <input
                aria-label="GitHub installation ID"
                name="installation"
                type="number"
                min="0"
                step="1"
                value={editedInstallations[repo] ?? String(installation)}
                onChange={(e) => setInstallations((old) => ({ ...old, [repo]: e.target.value }))}
                required
              />
              <span className="field-hint">
                用于读取私有代码和同步检查结果。填写 0 仍会验证仓库授权。
              </span>
            </label>
          </div>
          {triggerUnsupported && !workflowEdited && (
            <div className="alert alert-warning" role="status">
              <TriangleAlert size={18} />
              <div>
                <strong>当前工作流与触发条件不匹配</strong>
                <p>{triggerWarning}</p>
              </div>
            </div>
          )}
          {triggerUnsupported && workflowEdited && (
            <p className="section-note" role="status">
              YAML 已编辑；当前触发条件以创建运行时的源码校验为准。
            </p>
          )}
          <label className="field-label" hidden={trigger !== 'workflow_dispatch'}>
            运行参数 · Inputs（JSON）
            <textarea
              name="inputs"
              disabled={trigger !== 'workflow_dispatch'}
              rows={3}
              defaultValue="{}"
              spellCheck={false}
              className="code-input"
            />
          </label>
        </section>
        <section className="panel form-panel">
          <div className="section-header">
            <h2>工作流 YAML</h2>
            <span className="muted">
              可用执行环境　{config.data?.profiles.map((p) => p.name).join(', ') || '加载中'}
            </span>
          </div>
          <label className="sr-only" htmlFor="workflow">
            工作流 YAML
          </label>
          <textarea
            id="workflow"
            value={workflow}
            onChange={(e) => setWorkflow(e.target.value)}
            required
            spellCheck={false}
            className="code-input workflow-editor"
          />
        </section>
        {requiresAuthorization && !authorized && (
          <p className="section-note" role="status">
            {access.label} · {access.detail} 检查授权时请保留此页面。
            <Link to="/connections" target="_blank" rel="noreferrer">
              在新标签页检查仓库接入
            </Link>
          </p>
        )}
        {error != null && <ErrorPanel error={error} />}
        <div className="form-actions">
          <Link to="/runs" search={{ q: '', state: 'all', repo: 'all' }} className="button">
            返回
          </Link>
          <button
            type="submit"
            className="button button-primary"
            disabled={
              create.isPending ||
              config.isPending ||
              !authorized ||
              (triggerUnsupported && !workflowEdited)
            }
          >
            {create.isPending ? <LoaderCircle size={16} className="spin" /> : <Play size={16} />}
            创建运行
          </button>
        </div>
      </form>
    </>
  )
}
