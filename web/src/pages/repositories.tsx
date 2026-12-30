import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useNavigate, useSearch } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import {
  ArrowUpRight,
  Braces,
  Copy,
  Search,
  GitBranch,
  KeyRound,
  LoaderCircle,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react'
import { api } from '../lib/api'
import { queries, queryClient } from '../lib/queries'
import { Confirm, Dialog, Empty, ErrorPanel, Loading, PageHeader, useToast } from '../components/ui'
type Setting = { kind: 'vars' | 'secrets'; name: string; value: string; editing?: boolean }
export default function Repositories() {
  const config = useQuery(queries.config)
  const search = useSearch({ from: '/repositories' })
  const navigate = useNavigate({ from: '/repositories' })
  const repo = config.data?.repositories.includes(search.repo || '')
    ? search.repo!
    : config.data?.repositories[0] || ''
  const variables = useQuery({
    queryKey: ['settings', repo, 'vars'],
    queryFn: ({ signal }) => api.vars(repo, signal),
    enabled: Boolean(repo),
  })
  const secrets = useQuery({
    queryKey: ['settings', repo, 'secrets'],
    queryFn: ({ signal }) => api.secrets(repo, signal),
    enabled: Boolean(repo),
  })
  const [term, setTerm] = useState('')
  const includes = (key: string) => key.toLowerCase().includes(term.trim().toLowerCase())
  const entries = Object.entries(variables.data ?? {}).filter(([key]) => includes(key))
  const secretNames = (secrets.data?.names ?? []).filter(includes)
  const [editing, setEditing] = useState<Setting | null>(null)
  const [removing, setRemoving] = useState<Setting | null>(null)
  const toast = useToast()
  function reference(kind: string, name: string) {
    const text = '${{ ' + kind + '.' + name + ' }}'
    return (
      <button
        className="icon-button"
        aria-label={'复制引用 ' + name}
        title={'复制 ' + text}
        onClick={() => {
          if (!navigator.clipboard) return toast('请手动复制 ' + text)
          void navigator.clipboard.writeText(text).then(
            () => toast('已复制工作流引用'),
            () => toast('请手动复制 ' + text),
          )
        }}
      >
        <Copy size={14} />
      </button>
    )
  }
  if (config.isPending) return <Loading />
  if (config.isError) return <ErrorPanel error={config.error} retry={() => void config.refetch()} />
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['settings', repo] })
  return (
    <>
      <PageHeader
        title="变量与密钥"
        description="先选择仓库。普通参数使用变量，令牌和密码请存为加密密钥。"
      />
      {!repo ? (
        <Empty
          title="尚未接入仓库"
          action={
            <Link className="button" to="/connections">
              接入仓库
            </Link>
          }
        >
          接入仓库后即可管理工作流使用的变量和密钥。
        </Empty>
      ) : (
        <>
          <div className="repository-picker">
            <GitBranch size={20} />
            <label className="sr-only" htmlFor="repository">
              选择仓库
            </label>
            <select
              id="repository"
              value={repo}
              onChange={(e) => {
                setTerm('')
                setEditing(null)
                setRemoving(null)
                void navigate({ search: { repo: e.target.value } })
              }}
            >
              {config.data.repositories.map((r) => (
                <option key={r}>{r}</option>
              ))}
            </select>
            <label className="search-field settings-search">
              <Search size={15} />
              <input
                type="search"
                aria-label="搜索变量或密钥名称"
                placeholder="按名称搜索变量或密钥"
                value={term}
                onChange={(e) => setTerm(e.target.value)}
              />
            </label>
            <a
              href={`https://github.com/${repo}`}
              target="_blank"
              rel="noreferrer"
              className="quiet-link"
            >
              GitHub
              <ArrowUpRight size={15} />
            </a>
          </div>
          <section className="panel settings-panel">
            <div className="section-header">
              <h2>
                <Braces size={18} />
                变量
              </h2>
              <button
                className="button button-small"
                onClick={() => setEditing({ kind: 'vars', name: '', value: '' })}
              >
                <Plus size={15} />
                新增变量
              </button>
            </div>
            <p className="section-note">
              变量以明文保存。新运行使用创建时的变量值。在工作流中通过 <code>vars.NAME</code> 引用。
            </p>
            {variables.isPending ? (
              <Loading />
            ) : variables.isError ? (
              <ErrorPanel error={variables.error} retry={() => void variables.refetch()} />
            ) : entries.length ? (
              <div className="table-scroll">
                <table>
                  <thead>
                    <tr>
                      <th>名称</th>
                      <th>值</th>
                      <th>
                        <span className="sr-only">操作</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {entries.map(([name, value]) => (
                      <tr key={name}>
                        <td>
                          <code>{name}</code>
                          {reference('vars', name)}
                        </td>
                        <td>
                          <span className="setting-value">{value}</span>
                        </td>
                        <td>
                          <div className="row-actions">
                            <button
                              className="icon-button"
                              aria-label={`编辑变量 ${name}`}
                              onClick={() =>
                                setEditing({ kind: 'vars', name, value, editing: true })
                              }
                            >
                              <Pencil size={15} />
                            </button>
                            <button
                              className="icon-button danger-text"
                              aria-label={`删除变量 ${name}`}
                              onClick={() => setRemoving({ kind: 'vars', name, value })}
                            >
                              <Trash2 size={15} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : term ? (
              <Empty title="没有匹配的变量" />
            ) : (
              <Empty title="还没有变量">可添加构建参数、环境名称等非敏感值。</Empty>
            )}
          </section>
          <section className="panel settings-panel">
            <div className="section-header">
              <h2>
                <KeyRound size={18} />
                密钥
              </h2>
              <button
                className="button button-small"
                disabled={!config.data.features.secrets}
                onClick={() => setEditing({ kind: 'secrets', name: '', value: '' })}
              >
                <Plus size={15} />
                新增密钥
              </button>
            </div>
            <p className="section-note">
              使用 <code>secrets.NAME</code> 引用。密钥加密保存，保存后只能替换，不能查看原值。
            </p>
            {!config.data.features.secrets && (
              <div className="alert alert-warning">
                <p>控制面尚未配置加密密钥，暂时无法保存密钥。</p>
              </div>
            )}
            {secrets.isPending ? (
              <Loading />
            ) : secrets.isError ? (
              <ErrorPanel error={secrets.error} retry={() => void secrets.refetch()} />
            ) : secretNames.length ? (
              <div className="table-scroll">
                <table>
                  <thead>
                    <tr>
                      <th>名称</th>
                      <th>值</th>
                      <th>
                        <span className="sr-only">操作</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {secretNames.map((name) => (
                      <tr key={name}>
                        <td>
                          <code>{name}</code>
                          {reference('secrets', name)}
                        </td>
                        <td className="muted">已加密</td>
                        <td>
                          <div className="row-actions">
                            <button
                              className="button button-small"
                              disabled={!config.data.features.secrets}
                              onClick={() =>
                                setEditing({ kind: 'secrets', name, value: '', editing: true })
                              }
                            >
                              替换值
                            </button>
                            <button
                              className="icon-button danger-text"
                              aria-label={`删除密钥 ${name}`}
                              onClick={() => setRemoving({ kind: 'secrets', name, value: '' })}
                            >
                              <Trash2 size={15} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : term ? (
              <Empty title="没有匹配的密钥" />
            ) : (
              <Empty title="还没有密钥">可添加镜像仓库或外部服务所需的凭证。</Empty>
            )}
          </section>
          {editing && (
            <SettingEditor
              key={repo + editing.kind + editing.name}
              setting={editing}
              repo={repo}
              onClose={() => setEditing(null)}
              onSaved={async () => {
                await refresh()
                setEditing(null)
                toast(editing.kind === 'vars' ? '变量已保存' : '密钥已保存')
              }}
            />
          )}
          {removing && (
            <Confirm
              title={`删除 ${removing.name}？`}
              label="确认删除"
              onClose={() => setRemoving(null)}
              onConfirm={async () => {
                await api.deleteSetting(repo, removing.kind, removing.name)
                await refresh()
                toast(removing.kind === 'vars' ? '变量已删除' : '密钥已删除')
              }}
            >
              <p>
                所属仓库　<strong>{repo}</strong>
              </p>
              <p>
                后续任务将无法读取这个{removing.kind === 'secrets' ? '密钥' : '变量'}。请确认相关
                工作流已完成调整。
              </p>
            </Confirm>
          )}
        </>
      )}
    </>
  )
}
function SettingEditor({
  setting,
  repo,
  onClose,
  onSaved,
}: {
  setting: Setting
  repo: string
  onClose: () => void
  onSaved: () => Promise<void>
}) {
  const [error, setError] = useState<unknown>()
  const [pending, setPending] = useState(false)
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const data = new FormData(e.currentTarget)
    setPending(true)
    setError(undefined)
    try {
      await api.saveSetting(repo, setting.kind, String(data.get('name')), String(data.get('value')))
      await onSaved()
    } catch (err) {
      setError(err)
    } finally {
      setPending(false)
    }
  }
  return (
    <Dialog
      title={`${setting.editing ? '编辑' : '新增'}${setting.kind === 'vars' ? '变量' : '密钥'}`}
      onClose={() => {
        if (!pending) onClose()
      }}
    >
      <form onSubmit={(e) => void submit(e)}>
        <div className="dialog-body form-stack">
          <p>
            所属仓库　<strong>{repo}</strong>
          </p>
          <label>
            名称
            <input
              name="name"
              defaultValue={setting.name}
              readOnly={setting.editing}
              required
              pattern="[A-Za-z_][A-Za-z0-9_]{0,63}"
              maxLength={64}
              autoComplete="off"
              placeholder="DEPLOY_ENV"
            />
          </label>
          <label>
            {setting.kind === 'secrets' ? '新密钥值' : '值'}
            {setting.kind === 'secrets' ? (
              <textarea
                name="value"
                aria-label="新密钥值"
                required
                rows={4}
                autoComplete="off"
                spellCheck={false}
                placeholder="输入新的值，保存后不可读取"
              />
            ) : (
              <textarea name="value" aria-label="值" defaultValue={setting.value} rows={4} />
            )}
          </label>
          {error != null && <ErrorPanel error={error} />}
        </div>
        <div className="dialog-footer">
          <button className="button" type="button" disabled={pending} onClick={onClose}>
            取消
          </button>
          <button className="button button-primary" disabled={pending}>
            {pending && <LoaderCircle className="spin" size={15} />}保存
          </button>
        </div>
      </form>
    </Dialog>
  )
}
