import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { useMutation, useQuery } from '@tanstack/react-query'
import { ArrowLeft, LoaderCircle, Play } from 'lucide-react'
import { queries, queryClient } from '../lib/queries'
import { api } from '../lib/api'
import { repositoryState } from '../lib/repository-state'
import { ErrorPanel, PageHeader, useToast } from '../components/ui'
import { parseInputs } from '../lib/model'
import type { ManualRun } from '../lib/types'
const template = `name: Manual check\non: workflow_dispatch\njobs:\n  check:\n    runs-on: homelab\n    steps:\n      - name: Check workspace\n        run: |\n          echo "Hello from forgelet"\n          pwd\n`
export default function NewRun() {
  const config = useQuery(queries.config)
  const runs = useQuery(queries.runs)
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
  const [editedWorkflow, setWorkflow] = useState<string>()
  const profile =
    config.data?.profiles.find((p) => p.name === 'homelab')?.name ||
    config.data?.profiles[0]?.name ||
    'homelab'
  const workflow =
    editedWorkflow ?? template.replace('runs-on: homelab', `runs-on: ${JSON.stringify(profile)}`)
  const [error, setError] = useState<unknown>()
  const create = useMutation({
    mutationFn: api.create,
    onSuccess: async (run) => {
      await queryClient.invalidateQueries({ queryKey: ['runs'] })
      toast('运行已加入队列')
      await navigate({ to: '/runs/$runId', params: { runId: run.id } })
    },
  })
  const repo = repository || config.data?.repositories[0] || ''
  const latest = runs.data?.find((r) => r.repository === repo && /^[a-f0-9]{40}$/.test(r.sha))
  const installation =
    runs.data?.find((r) => r.repository === repo && r.installation_id > 0)?.installation_id || 0
  const access = repositoryState(
    { name: repo, enabled: true, installation_id: installation },
    authorization.data?.snapshot?.catalog,
    authorization.isError,
    authorization.data?.repositories[repo],
  )
  const requiresAuthorization = config.data?.features.github === true
  const authorized = !requiresAuthorization || access.key === 'ready'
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
        sha: String(data.get('sha')).trim(),
        ref: String(data.get('ref')).trim(),
        workflow,
        workflow_path: String(data.get('path')).trim(),
        installation_id: Number(data.get('installation')),
        event_name: String(data.get('event')),
      }
      if (input.event_name === 'workflow_dispatch') input.inputs = inputs
      await create.mutateAsync(input)
    } catch (e) {
      setError(e)
    }
  }
  return (
    <>
      <Link to="/runs" search={{ q: '', state: 'all', repo: 'all' }} className="back-link">
        <ArrowLeft size={15} />
        运行记录
      </Link>
      <PageHeader
        title="手动运行"
        description="按指定提交执行下方 YAML。只创建一次运行，不会修改仓库文件或已保存的工作流。"
      />
      {config.isError && <ErrorPanel error={config.error} />}
      <form onSubmit={(event) => void submit(event)} className="manual-form">
        <section className="panel form-panel">
          <div className="manual-source">
            <h2>选择仓库与提交</h2>
            {latest && (
              <button
                className="button button-small"
                type="button"
                onClick={() => {
                  setSha(latest.sha)
                  setRef(latest.ref)
                }}
              >
                填入最近一次运行的提交 · {latest.sha.slice(0, 8)}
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
                    setSha('')
                    setRef('refs/heads/main')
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
              Commit SHA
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
            </label>
            <label>
              Git ref
              <input name="ref" value={ref} onChange={(e) => setRef(e.target.value)} required />
            </label>
            <label>
              工作流路径
              <input name="path" defaultValue=".github/workflows/manual.yml" required />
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
            disabled={create.isPending || config.isPending || !authorized}
          >
            {create.isPending ? <LoaderCircle size={16} className="spin" /> : <Play size={16} />}
            创建运行
          </button>
        </div>
      </form>
    </>
  )
}
