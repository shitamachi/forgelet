import { Targets, Workflows } from './configuration-lists'
import { useState } from 'react'
import type { FormEvent } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { parseInputs } from '../lib/model'
import { api } from '../lib/api'
import { queries, queryClient } from '../lib/queries'
import type { Management, RepositoryConfig, WorkflowConfig, Target } from '../lib/types'
import { Confirm, Dialog, ErrorPanel, Loading, useToast } from '../components/ui'

import RepositoryConnections from './repository-connections'

type Section = 'connections' | 'workflows' | 'targets'
type Edit = { section: Section; index: number; repo?: string }
const titles = { connections: '仓库接入', workflows: '工作流', targets: '发布目标' }
const template =
  'name: Managed check\non: push\njobs:\n  check:\n    runs-on: homelab\n    steps:\n      - run: echo workflow-ready\n'
export default function Configuration({ section }: { section: Section }) {
  const [edit, setEdit] = useState<Edit | null>(null)
  const [remove, setRemove] = useState<Edit | null>(null)
  const query = useQuery({
    queryKey: ['management'],
    // Keep row indexes tied to the version that opened the dialog.
    enabled: !edit && !remove,
    queryFn: ({ signal }) => api.management(signal),
  })
  const [inspect, setInspect] = useState<string | null>(null)
  const [dispatch, setDispatch] = useState<WorkflowConfig | null>(null)
  const toast = useToast()
  async function save(next: Management) {
    const result = await api.saveManagement(next)
    queryClient.setQueryData(['management'], result)
    await queryClient.invalidateQueries({ queryKey: ['config'] })
    toast('配置已保存并生效')
  }
  if (query.isPending) return <Loading />
  if (query.isError) return <ErrorPanel error={query.error} retry={() => void query.refetch()} />
  const doc = query.data
  async function deleteEntry() {
    if (!remove) return
    const next = structuredClone(doc)
    if (remove.section === 'connections') {
      const name = next.repositories[remove.index].name
      next.repositories.splice(remove.index, 1)
      next.workflows = next.workflows.filter((w) => w.repository !== name)
      next.targets = next.targets.filter((t) => t.source_repository !== name)
    } else if (remove.section === 'workflows') next.workflows.splice(remove.index, 1)
    else next.targets.splice(remove.index, 1)
    await save(next)
  }
  const listProps = {
    doc,
    reload: () => void query.refetch(),
    edit: (index: number, repo?: string) => setEdit({ section, index, repo }),
    remove: (index: number) => setRemove({ section, index }),
  }
  return (
    <>
      {section === 'connections' ? (
        <RepositoryConnections
          doc={doc}
          reload={() => void query.refetch()}
          edit={(index) => setEdit({ section, index })}
          remove={(index) => setRemove({ section, index })}
          inspect={setInspect}
          save={save}
        />
      ) : section === 'workflows' ? (
        <Workflows {...listProps} run={setDispatch} />
      ) : (
        <Targets {...listProps} />
      )}
      {edit && (
        <Editor
          key={edit.section + edit.index}
          edit={edit}
          doc={doc}
          close={() => setEdit(null)}
          save={async (next) => {
            await save(next)
            setEdit(null)
          }}
        />
      )}
      {remove && (
        <Confirm
          title={
            remove.section === 'connections'
              ? '移除仓库？'
              : remove.section === 'targets'
                ? '删除发布目标？'
                : '删除工作流规则？'
          }
          label="确认删除配置"
          onClose={() => setRemove(null)}
          onConfirm={deleteEntry}
        >
          <strong>
            {remove.section === 'connections'
              ? doc.repositories[remove.index].name
              : remove.section === 'targets'
                ? doc.targets[remove.index].name
                : doc.workflows[remove.index].repository + ' / ' + doc.workflows[remove.index].path}
          </strong>
          <p>
            {remove.section === 'connections'
              ? '同时移除该仓库的工作流规则、Runner 策略与发布目标。'
              : remove.section === 'targets'
                ? '尚未发起发布的任务将无法使用该目标。'
                : doc.workflows.filter(
                      (w) => w.repository === doc.workflows[remove.index].repository,
                    ).length === 1
                  ? '这是该仓库的最后一条规则。删除后将恢复自动发现 Git 中的工作流。'
                  : '后续事件将不再使用这条工作流规则。'}
            原运行和发布记录保留。
          </p>
        </Confirm>
      )}
      {inspect && <Inspect repo={inspect} close={() => setInspect(null)} />}
      {dispatch && (
        <Dispatch
          workflow={dispatch}
          repository={doc.repositories.find((r) => r.name === dispatch.repository)!}
          close={() => setDispatch(null)}
        />
      )}
    </>
  )
}
function Editor({
  edit,
  doc,
  close,
  save,
}: {
  edit: Edit
  doc: Management
  close: () => void
  save: (m: Management) => Promise<void>
}) {
  const config = useQuery(queries.config)
  const imageGroups = [
    ...new Set(config.data?.profiles.flatMap((p) => p.image_groups || []) || []),
  ].sort()
  const repository = doc.repositories[edit.index],
    workflow = doc.workflows[edit.index],
    target = doc.targets[edit.index]
  const [ruleRepo, setRuleRepo] = useState(
    workflow?.repository ?? edit.repo ?? doc.repositories[0]?.name,
  )
  const [source, setSource] = useState(edit.section === 'workflows' ? workflow?.source || '' : '')
  const [automatic, setAutomatic] = useState(Boolean(target?.on_success))
  const [mode, setMode] = useState(workflow?.source ? 'managed' : 'git')
  const [error, setError] = useState<unknown>()
  const [pending, setPending] = useState(false)
  const [preview, setPreview] = useState('')
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setPending(true)
    setError(undefined)
    const data = new FormData(e.currentTarget)
    const value = (k: string) => String(data.get(k) || '').trim()
    const next = structuredClone(doc)
    try {
      if (edit.section === 'connections') {
        const r: RepositoryConfig = {
          ...repository,
          repository_id: repository?.name === value('name') ? repository.repository_id : undefined,
          name: value('name'),
          installation_id: Number(value('installation_id')),
          enabled: data.has('enabled'),
        }
        if (!Number.isSafeInteger(r.installation_id))
          throw new Error('Installation ID 必须是安全整数')
        if (edit.index < 0) next.repositories.push(r)
        else {
          const old = next.repositories[edit.index].name
          next.repositories[edit.index] = r
          for (const w of next.workflows) if (w.repository === old) w.repository = r.name
          for (const t of next.targets)
            if (t.source_repository === old) t.source_repository = r.name
        }
      } else if (edit.section === 'workflows') {
        const w: WorkflowConfig = {
          repository: value('repository'),
          path: value('path'),
          enabled: data.has('enabled'),
          source: mode === 'managed' ? source : '',
          image_groups: value('image_groups')
            .split(',')
            .map((g) => g.trim())
            .filter(Boolean),
        }
        if (edit.index < 0) next.workflows.push(w)
        else next.workflows[edit.index] = w
      } else {
        const t = Object.fromEntries(
          targetFields.map(([key]) => [key, value(key)]),
        ) as unknown as Target
        t.installation_id = Number(value('installation_id'))
        if (automatic)
          t.on_success = {
            workflow_path: value('automatic_workflow'),
            job: value('automatic_job'),
            profile: value('automatic_profile'),
          }
        if (!Number.isSafeInteger(t.installation_id))
          throw new Error('Installation ID 必须是安全整数')
        if (edit.index < 0) next.targets.push(t)
        else next.targets[edit.index] = t
      }
      await save(next)
    } catch (e) {
      setError(e)
    } finally {
      setPending(false)
    }
  }
  return (
    <Dialog
      title={`${edit.index < 0 ? '新增' : '编辑'}${titles[edit.section]}`}
      onClose={() => {
        if (!pending) close()
      }}
    >
      <form onSubmit={(e) => void submit(e)}>
        <div className="dialog-body form-stack">
          {edit.section === 'connections' ? (
            <>
              <label>
                仓库全名
                <input
                  name="name"
                  required
                  pattern="[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+"
                  defaultValue={repository?.name}
                  placeholder="owner/repository"
                />
              </label>
              <label>
                Installation ID
                <input
                  name="installation_id"
                  required
                  type="number"
                  min="0"
                  step="1"
                  defaultValue={repository?.installation_id || 0}
                />
              </label>
              <label className="check-label">
                <input
                  name="enabled"
                  type="checkbox"
                  defaultChecked={repository?.enabled ?? true}
                />
                启用仓库
              </label>
            </>
          ) : edit.section === 'workflows' ? (
            <>
              <label>
                仓库
                <select
                  aria-label="仓库"
                  name="repository"
                  required
                  value={ruleRepo}
                  onChange={(e) => setRuleRepo(e.target.value)}
                >
                  {doc.repositories.map((r) => (
                    <option key={r.name}>{r.name}</option>
                  ))}
                </select>
              </label>
              {!doc.workflows.some((w) => w.repository === ruleRepo) && (
                <p className="rule-notice">
                  这是该仓库的第一条规则。保存后将停止自动发现，未登记的工作流将不再触发。
                </p>
              )}
              <label>
                工作流路径
                <input
                  name="path"
                  required
                  defaultValue={workflow?.path || '.github/workflows/ci.yml'}
                />
              </label>
              <label>
                来源
                <select
                  aria-label="工作流来源"
                  value={mode}
                  onChange={(e) => setMode(e.target.value)}
                >
                  <option value="git">从触发事件对应的 Git 提交读取</option>
                  <option value="managed">在 Forgelet 中保存 YAML</option>
                </select>
              </label>
              <p className="field-explanation">
                {mode === 'git'
                  ? '每次运行都从触发事件对应的提交读取 YAML。'
                  : '使用在这里保存的 YAML。修改不会写回 Git 仓库。'}
              </p>
              <label>
                镜像分组
                <input
                  aria-label="镜像分组"
                  list="workflow-image-groups"
                  name="image_groups"
                  defaultValue={workflow?.image_groups?.join(', ') || ''}
                  placeholder="例如 node, build"
                />
                <datalist id="workflow-image-groups">
                  {imageGroups.map((group) => (
                    <option key={group} value={group} />
                  ))}
                </datalist>
                <span className="field-hint">
                  填写执行环境中已配置的分组，用逗号分隔。留空会准备所有已有镜像。
                </span>
              </label>
              {mode === 'managed' && (
                <label>
                  工作流 YAML
                  <textarea
                    aria-label="工作流 YAML"
                    rows={12}
                    className="code-input"
                    required
                    value={source || ''}
                    onChange={(e) => setSource(e.target.value)}
                  />
                  <button type="button" className="button" onClick={() => setSource(template)}>
                    填入示例
                  </button>
                </label>
              )}
              <label className="check-label">
                <input name="enabled" type="checkbox" defaultChecked={workflow?.enabled ?? true} />
                启用工作流
              </label>
              <details className="workflow-import">
                <summary>从 Git 提交导入 YAML（可选）</summary>
                <p>读取上方工作流路径，导入成功后会替换编辑区内容。保存前不会生效。</p>
                <label>
                  提交 SHA
                  <input
                    aria-label="从指定提交导入 YAML（可选）"
                    placeholder="40 位 commit SHA"
                    onChange={(e) => setPreview(e.target.value)}
                  />
                </label>
                <button
                  className="button"
                  type="button"
                  disabled={pending || !/^[a-fA-F0-9]{40}$/.test(preview)}
                  onClick={async (e) => {
                    const form = e.currentTarget.form!
                    setPending(true)
                    setError(undefined)
                    try {
                      const files = await api.inspect(
                        String(new FormData(form).get('repository')),
                        preview,
                      )
                      const found = files.find(
                        (w) => w.path === String(new FormData(form).get('path')),
                      )
                      if (!found) throw new Error('该提交没有这个工作流')
                      setSource(found.source)
                      setMode('managed')
                    } catch (e) {
                      setError(e)
                    } finally {
                      setPending(false)
                    }
                  }}
                >
                  导入并切换为托管 YAML
                </button>
              </details>
            </>
          ) : (
            <>
              <div className="target-editor">
                <datalist id="source-repos">
                  {doc.repositories.map((r) => (
                    <option key={r.name} value={r.name} />
                  ))}
                </datalist>
                <p className="target-intro">
                  保存不会立即发布。填写以下四组信息，最后选择由工作流发起发布，或在成功后自动发布。
                </p>
                {targetSections.map(([title, hint, keys]) => (
                  <fieldset key={title}>
                    <legend>{title}</legend>
                    <p>{hint}</p>
                    <div className="target-grid">
                      {keys.map((key) => {
                        const label = targetFields.find(([id]) => id === key)![1]
                        return (
                          <label key={key}>
                            {label}
                            {key === 'mode' ? (
                              <select name={key} defaultValue={target?.mode || 'direct'}>
                                <option value="direct">直接提交到 GitOps 分支</option>
                                <option value="pr">创建拉取请求，等待合并</option>
                              </select>
                            ) : (
                              <input
                                name={key}
                                required={key !== 'git_url' && key !== 'workload_path'}
                                defaultValue={
                                  target?.[key] ??
                                  (key === 'source_repository' ? edit.repo : targetDefaults[key]) ??
                                  ''
                                }
                                list={key === 'source_repository' ? 'source-repos' : undefined}
                                placeholder={targetExamples[key]}
                                type={key === 'installation_id' ? 'number' : 'text'}
                                min={key === 'installation_id' ? 1 : undefined}
                              />
                            )}
                          </label>
                        )
                      })}
                    </div>
                  </fieldset>
                ))}
              </div>
              <label className="check-label">
                <input
                  type="checkbox"
                  checked={automatic}
                  onChange={(e) => setAutomatic(e.target.checked)}
                />
                工作流成功后自动发布
              </label>
              <p className="field-explanation">
                {automatic
                  ? '仅处理来源分支上的推送。工作流全部成功后，使用下方任务输出的镜像摘要发布。'
                  : '当前由工作流通过 forgelet/deploy@v1 指定此目标。仅构建镜像不会触发发布。'}
              </p>
              {automatic && (
                <>
                  <label>
                    发布工作流路径
                    <input
                      name="automatic_workflow"
                      required
                      defaultValue={
                        target?.on_success?.workflow_path || '.github/workflows/check.yml'
                      }
                    />
                  </label>
                  <label>
                    镜像任务 ID
                    <input
                      name="automatic_job"
                      required
                      defaultValue={target?.on_success?.job || 'image'}
                    />
                  </label>
                  <label>
                    发布执行环境
                    <input
                      name="automatic_profile"
                      required
                      defaultValue={target?.on_success?.profile || 'homelab'}
                    />
                  </label>
                </>
              )}
            </>
          )}
          {error != null && <ErrorPanel error={error} />}
        </div>
        <div className="dialog-footer">
          <button type="button" className="button" disabled={pending} onClick={close}>
            返回
          </button>
          <button className="button button-primary" disabled={pending}>
            {pending ? '保存中…' : '保存配置'}
          </button>
        </div>
      </form>
    </Dialog>
  )
}
const targetFields = [
  ['name', '目标名称'],
  ['source_repository', '来源仓库'],
  ['source_ref', '来源分支（完整 ref）'],
  ['repository', 'GitOps 仓库'],
  ['installation_id', 'GitOps 仓库的 App 安装 ID'],
  ['branch', 'GitOps 分支'],
  ['path', 'Kustomize 文件'],
  ['workload_path', 'Deployment 文件（可选）'],
  ['mode', '交付方式'],
  ['image', '镜像地址'],
  ['image_name', '镜像映射名称 / 原镜像仓库'],
  ['git_url', 'Git URL（可选）'],
  ['flux_namespace', 'Flux 命名空间'],
  ['kustomization', 'Kustomization 名称'],
  ['namespace', '应用命名空间'],
  ['deployment', 'Deployment 名称'],
  ['container', '容器名称'],
] as const
const targetSections = [
  [
    '构建来源',
    '指定可发布的仓库和完整分支引用，例如 refs/heads/main。',
    ['name', 'source_repository', 'source_ref'],
  ],
  [
    'GitOps 交付',
    '填写保存部署文件的仓库及其 GitHub App 安装编号。选择直接更新分支，或合并后生效。',
    ['repository', 'installation_id', 'branch', 'mode', 'path', 'workload_path', 'git_url'],
  ],
  [
    '镜像映射',
    '镜像地址是构建产物的仓库地址。映射名称对应 Kustomize 中被替换的原镜像。',
    ['image', 'image_name'],
  ],
  [
    '集群与应用',
    'Forgelet 通过 Flux 同步状态和应用副本判断发布结果。',
    ['flux_namespace', 'kustomization', 'namespace', 'deployment', 'container'],
  ],
] as const
const targetExamples: Partial<Record<keyof Target, string>> = {
  name: '例如 api-production',
  path: 'apps/api/kustomization.yaml',
  source_repository: 'owner/api',
  repository: 'owner/gitops',
  installation_id: 'GitHub App 安装编号',
  image: 'registry.example.com/owner/api',
  image_name: 'Kustomize images 中的 name',
  deployment: '例如 api',
  kustomization: '例如 apps',
  namespace: '例如 production',
  workload_path: 'apps/api/deployment.yaml',
  git_url: 'https://github.com/owner/gitops',
}
const targetDefaults: Partial<Record<keyof Target, string>> = {
  source_ref: 'refs/heads/main',
  branch: 'main',

  flux_namespace: 'flux-system',
  container: 'app',
}
function Inspect({ repo, close }: { repo: string; close: () => void }) {
  const [sha, setSHA] = useState('')
  const [files, setFiles] = useState<WorkflowConfig[]>()
  const [error, setError] = useState<unknown>()
  const [pending, setPending] = useState(false)
  return (
    <Dialog title="检查仓库接入" onClose={close}>
      <form
        onSubmit={async (e) => {
          e.preventDefault()
          setPending(true)
          setError(undefined)
          setFiles(undefined)
          try {
            setFiles(await api.inspect(repo, sha))
          } catch (e) {
            setError(e)
          } finally {
            setPending(false)
          }
        }}
      >
        <div className="dialog-body form-stack">
          <p>{repo}：使用 GitHub App 读取指定提交，验证仓库访问权限。</p>
          <label>
            Commit SHA
            <input
              required
              pattern="[a-fA-F0-9]{40}"
              value={sha}
              onChange={(e) => setSHA(e.target.value)}
            />
          </label>
          {files && (
            <div role="status">
              接入检查通过，发现 {files.length} 个工作流。
              {files.map((f) => (
                <div key={f.path}>
                  <code>{f.path}</code>
                </div>
              ))}
            </div>
          )}
          {error != null && <ErrorPanel error={error} />}
        </div>
        <div className="dialog-footer">
          <button className="button button-primary" disabled={pending}>
            检查访问
          </button>
        </div>
      </form>
    </Dialog>
  )
}
function Dispatch({
  workflow,
  repository,
  close,
}: {
  workflow: WorkflowConfig
  repository: RepositoryConfig
  close: () => void
}) {
  const navigate = useNavigate()
  const [event, setEvent] = useState('push')
  const [error, setError] = useState<unknown>()
  const [pending, setPending] = useState(false)
  return (
    <Dialog
      title="运行工作流"
      onClose={() => {
        if (!pending) close()
      }}
    >
      <form
        onSubmit={async (e) => {
          e.preventDefault()
          setPending(true)
          setError(undefined)
          const data = new FormData(e.currentTarget)
          try {
            const sha = String(data.get('sha'))
            const source =
              workflow.source ||
              (await api.inspect(workflow.repository, sha)).find((w) => w.path === workflow.path)
                ?.source
            if (!source) throw new Error('指定提交没有该工作流')
            const inputs =
              event === 'workflow_dispatch' ? parseInputs(String(data.get('inputs'))) : undefined
            const r = await api.create({
              repository: workflow.repository,
              sha,
              ref: String(data.get('ref')),
              workflow_path: workflow.path,
              workflow: source,
              installation_id: repository.installation_id,
              event_name: String(data.get('event')),
              inputs,
            })
            await queryClient.invalidateQueries({ queryKey: ['runs'] })
            await navigate({ to: '/runs/$runId', params: { runId: r.id } })
          } catch (e) {
            setError(e)
          } finally {
            setPending(false)
          }
        }}
      >
        <div className="dialog-body form-stack">
          <p>
            {workflow.repository} / {workflow.path}
          </p>
          <label>
            Commit SHA
            <input name="sha" required pattern="[a-fA-F0-9]{40}" />
          </label>
          <label>
            Git ref
            <input name="ref" required defaultValue="refs/heads/main" />
          </label>
          <label>
            事件
            <select name="event" value={event} onChange={(e) => setEvent(e.target.value)}>
              <option value="push">分支推送 (push)</option>
              <option value="workflow_dispatch">手动触发 (workflow_dispatch)</option>
            </select>
          </label>
          <label hidden={event !== 'workflow_dispatch'}>
            运行参数 · Inputs JSON
            <textarea name="inputs" disabled={event !== 'workflow_dispatch'} defaultValue="{}" />
          </label>
          {error != null && <ErrorPanel error={error} />}
        </div>
        <div className="dialog-footer">
          <button className="button button-primary" disabled={pending}>
            创建运行
          </button>
        </div>
      </form>
    </Dialog>
  )
}
