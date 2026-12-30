import { useState, type ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ArrowRight, KeyRound, Monitor, Plus, ShieldCheck } from 'lucide-react'
import { Dialog, ErrorPanel, Loading, useToast } from '../components/ui'
import { api, APIError } from '../lib/api'
import { queryClient } from '../lib/queries'
import type { Runner, RunnerEnvironment, RunnerPolicy, RoutingRepository } from '../lib/types'

function parseTags(value: string) {
  return [...new Set(value.split(/[,，\s]+/).filter(Boolean))]
}
function invalidTags(tags: string[]) {
  return tags.length > 16 || tags.some((t) => !/^[a-z0-9][a-z0-9.-]{0,63}$/.test(t))
}
function same(a: string[] = [], b: string[] = []) {
  return a.length === b.length && a.every((t) => b.includes(t))
}
function toggle(list: string[], value: string) {
  return list.includes(value) ? list.filter((t) => t !== value) : [...list, value]
}
function covers(tags: string[], required: string[]) {
  return required.every((t) => tags.includes(t))
}

export function describePolicy(
  repo: RoutingRepository,
  rule: RunnerPolicy = repo.policy ?? { mode: 'inherit' },
) {
  const pod = rule.mode === 'pod'
  const inherited = rule.mode === 'inherit'
  const trusted = rule.mode === 'trusted' || (inherited && repo.installed_trust)
  const native = inherited && !trusted
  return {
    pod,
    trusted,
    native,
    source: inherited ? '系统默认' : pod ? '仅集群' : '自定义',
    environments: pod
      ? '不使用 Runner'
      : native
        ? '仅原生环境'
        : rule.profiles?.length
          ? rule.profiles.join('、')
          : '所有兼容环境',
    tags: pod ? '不适用' : rule.tags?.length ? '同时具备 ' + rule.tags.join('、') : '不限设备标签',
    credentials: trusted ? '允许使用' : pod ? '不适用' : '不允许',
  }
}

function EditDialog({
  title,
  save,
  close,
  children,
  disabled,
  review,
  back,
  success,
}: {
  title: string
  save: () => Promise<unknown>
  close: () => void
  children: ReactNode
  disabled: boolean
  review?: () => void
  back?: () => void
  success: string
}) {
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<unknown>()
  const toast = useToast()
  const conflict = error instanceof APIError && error.status === 409
  return (
    <Dialog title={title} onClose={() => !pending && close()}>
      <form
        onSubmit={async (e) => {
          e.preventDefault()
          if (pending || disabled || conflict) return
          if (review) {
            review()
            return
          }
          setPending(true)
          try {
            await save()
            void queryClient.invalidateQueries({ queryKey: ['runner-routing'] })
            void queryClient.invalidateQueries({ queryKey: ['management'] })
            toast(success)
            close()
          } catch (err) {
            setError(err)
            setPending(false)
            if (err instanceof APIError && err.status === 409) {
              void queryClient.invalidateQueries({ queryKey: ['runner-routing'] })
              void queryClient.invalidateQueries({ queryKey: ['runners'] })
            }
          }
        }}
      >
        <div key={back ? 'review' : 'draft'} className="dialog-body route-editor">
          {children}
          {error != null && (
            <ErrorPanel
              error={
                conflict
                  ? new Error('配置已被其他人修改。未覆盖现有设置，请关闭窗口后重新编辑。')
                  : error
              }
            />
          )}
        </div>
        <div className="dialog-footer">
          <button type="button" className="button" disabled={pending} onClick={close}>
            取消
          </button>
          {back && (
            <button
              type="button"
              className="button"
              disabled={pending}
              onClick={() => {
                setError(undefined)
                back()
              }}
            >
              返回修改
            </button>
          )}
          <button className="button button-primary" disabled={pending || disabled || conflict}>
            {pending ? (
              '正在保存…'
            ) : review ? (
              <>
                核对变更 <ArrowRight size={14} />
              </>
            ) : back ? (
              '确认保存'
            ) : (
              '保存标签'
            )}
          </button>
        </div>
      </form>
    </Dialog>
  )
}

function TagField({
  label,
  value,
  change,
  suggestions,
}: {
  label: string
  value: string
  change: (text: string) => void
  suggestions: string[]
}) {
  const tags = parseTags(value)
  const available = [...new Set(suggestions)].filter((t) => !tags.includes(t))
  return (
    <div className="tag-field">
      <label>
        {label}
        <input
          value={value}
          onChange={(e) => change(e.target.value)}
          placeholder="例如 windows-lab, build"
          aria-invalid={invalidTags(tags)}
        />
      </label>
      {available.length > 0 && (
        <div className="runner-chips">
          可选标签{' '}
          {available.map((t) => (
            <button
              className="chip runner-tag"
              type="button"
              key={t}
              onClick={() => change([...tags, t].join(', '))}
            >
              <Plus size={11} />
              {t}
            </button>
          ))}
        </div>
      )}
      {invalidTags(tags) ? (
        <p role="alert">
          最多 16 个标签。每个标签以小写字母或数字开头，只能含小写字母、数字、点和连字符，最长 64
          个字符。
        </p>
      ) : (
        <p>用逗号或空格分隔。设备必须同时具备所有指定标签。</p>
      )}
    </div>
  )
}

export function TagEditor({
  devices,
  runner,
  close,
  refresh,
}: {
  devices: Runner[]
  runner: Runner
  close: () => void
  refresh: () => void
}) {
  const [value, setValue] = useState(runner.tags?.join(', ') ?? '')
  const tags = parseTags(value)
  const before = runner.tags ?? []
  const params = new URLSearchParams({
    runner: runner.name,
    profile: '',
    event: 'push',
    secrets: 'false',
    recent: '0',
  })
  const query = useQuery({
    queryKey: ['runner-routing', params.toString()],
    queryFn: ({ signal }) => api.runnerRouting(params, signal),
    retry: false,
  })
  const repos = query.data?.repositories ?? []
  const changed = repos.filter(
    (r) => r.policy?.tags?.length && covers(before, r.policy.tags) !== covers(tags, r.policy.tags),
  )
  return (
    <EditDialog
      title="编辑设备标签"
      success="设备标签已更新"
      close={close}
      disabled={invalidTags(tags) || same(tags, before) || !query.data || query.isError}
      save={async () => {
        await api.saveRunnerTags(runner, tags)
        refresh()
      }}
    >
      <strong>{runner.name}</strong>
      <p>标签用于筛选设备。添加标签不会安装工具、增加执行环境或验证硬件能力。</p>
      <TagField
        label="设备标签"
        value={value}
        change={setValue}
        suggestions={[
          ...devices.flatMap((d) => d.tags ?? []),
          ...repos.flatMap((r) => r.policy?.tags ?? []),
        ]}
      />
      {query.isPending ? (
        <Loading />
      ) : query.isError ? (
        <ErrorPanel error={query.error} retry={() => void query.refetch()} />
      ) : (
        !invalidTags(tags) &&
        !same(tags, before) && (
          <aside className="policy-impact">
            <h3>仓库标签匹配变化</h3>
            {changed.length ? (
              changed.map((r) => (
                <p key={r.repository}>
                  <strong>{r.repository}</strong> ·{' '}
                  {covers(tags, r.policy!.tags!)
                    ? describePolicy(r).trusted
                      ? '新增匹配，可使用任务引用的密钥和包写入凭据'
                      : '新增匹配'
                    : '不再匹配'}
                </p>
              ))
            ) : (
              <p>没有仓库因这次修改而改变标签匹配结果。</p>
            )}
            <p>执行环境仍需匹配。移除标签可能中断运行中任务的续租。</p>
          </aside>
        )
      )}
    </EditDialog>
  )
}

function Scope({
  legend,
  name,
  options,
  restricted,
  change,
  children,
}: {
  legend: string
  name: string
  options: [string, string]
  restricted: boolean
  change: (value: boolean) => void
  children: ReactNode
}) {
  return (
    <fieldset className="policy-scope">
      <legend>{legend}</legend>
      <div className="scope-options">
        {options.map((option, i) => (
          <label key={option}>
            <input
              type="radio"
              name={name}
              checked={restricted === !!i}
              onChange={() => change(!!i)}
            />
            {option}
          </label>
        ))}
      </div>
      {restricted && children}
    </fieldset>
  )
}

export function PolicyEditor({
  repo,
  version,
  environments,
  devices,
  close,
}: {
  repo: RoutingRepository
  version: number
  environments: RunnerEnvironment[]
  devices: Runner[]
  close: () => void
}) {
  const current = describePolicy(repo)
  const [source, setSource] = useState<'inherit' | 'pod' | 'custom'>(
    !repo.policy ? 'inherit' : current.pod ? 'pod' : 'custom',
  )
  const [restrictEnvs, setRestrictEnvs] = useState(!!repo.policy?.profiles?.length)
  const [restrictDevices, setRestrictDevices] = useState(!!repo.policy?.tags?.length)
  const [profiles, setProfiles] = useState(repo.policy?.profiles ?? [])
  const [tags, setTags] = useState(repo.policy?.tags?.join(', ') ?? '')
  const [grant, setGrant] = useState(repo.policy?.mode === 'trusted')
  const [review, setReview] = useState(false)
  const [confirm, setConfirm] = useState(false)
  const custom = source === 'custom'
  const required = custom && restrictDevices ? parseTags(tags) : []
  const selected = custom && restrictEnvs ? profiles : []
  const next: RunnerPolicy = custom
    ? { mode: grant ? 'trusted' : 'limited', profiles: selected, tags: required }
    : { mode: source }
  const result = describePolicy(repo, next)
  const unchanged =
    (repo.policy?.mode ?? 'inherit') === next.mode &&
    same(repo.policy?.tags, required) &&
    same(repo.policy?.profiles, selected)
  const names = environments.map((e) => e.name)
  const orphaned = profiles.filter((p) => !names.includes(p))
  const invalidEnvs =
    custom && restrictEnvs && (!selected.length || selected.length > 16 || orphaned.length > 0)
  const invalidDevices = custom && restrictDevices && (!required.length || invalidTags(required))
  const allowed = environments.filter(
    (e) =>
      !result.pod && !(result.native && e.act) && (!selected.length || selected.includes(e.name)),
  )
  const matches = devices.filter(
    (d) => covers(d.tags ?? [], required) && allowed.some((e) => d.labels?.includes(e.name)),
  )
  const act = environments.filter((e) => e.act).map((e) => e.name)
  const choices = [
    [
      'inherit',
      '使用系统默认',
      repo.installed_trust
        ? '此仓库可用所有兼容环境，允许使用仓库密钥和发布包。'
        : `此仓库只能在 Runner 上运行无需密钥和包写入权限的原生任务。${act.length ? act.join('、') + ' 由集群执行。' : ''}`,
    ],
    ['pod', '仅在集群执行', '不向 Runner 分配任务。只能在专用 Runner 上执行的任务会被拒绝。'],
    [
      'custom',
      '自定义 Runner 策略',
      '可让 Runner 执行普通构建和测试，单独设置环境、设备和密钥权限。',
    ],
  ] as const
  const nativeNames =
    environments
      .filter((e) => !e.act)
      .map((e) => e.name)
      .join('、') || '暂无原生环境'
  const comparison = [
    ['策略来源', current.source, result.source],
    [
      '执行环境',
      current.native ? nativeNames : current.environments,
      result.native ? nativeNames : result.environments,
    ],
    ['设备范围', current.tags, result.tags],
    ['密钥与包发布', current.credentials, result.credentials],
  ]
  return (
    <EditDialog
      title={review ? '核对策略变更' : '配置仓库策略'}
      success={repo.repository + ' 的执行策略已更新'}
      close={close}
      disabled={
        unchanged || invalidEnvs || invalidDevices || (review && result.trusted && !confirm)
      }
      review={review ? undefined : () => setReview(true)}
      back={
        review
          ? () => {
              setReview(false)
              setConfirm(false)
            }
          : undefined
      }
      save={() => api.saveRunnerPolicy(version, repo.repository, next, result.trusted && confirm)}
    >
      <div className="policy-identity">
        <ShieldCheck size={17} />
        <strong>{repo.repository}</strong>
      </div>
      <div className="policy-layout">
        <div className="policy-choices">
          {review ? (
            <div className="policy-compare">
              <table aria-label="变更前后对比">
                <thead>
                  <tr>
                    <th>设置项</th>
                    <th>当前配置</th>
                    <th>保存后</th>
                  </tr>
                </thead>
                <tbody>
                  {comparison.map(([key, from, to]) => (
                    <tr key={key}>
                      <td>{key}</td>
                      <td>{from}</td>
                      <td className={from !== to ? 'changed' : ''}>{to}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p>
                保存后，系统会在分配任务、续租和请求凭据时检查新策略。收紧范围可能中断正在执行的任务，已发出的凭据无法收回。
              </p>
            </div>
          ) : (
            <>
              <fieldset className="policy-source">
                <legend>这个仓库的任务可以在哪里执行？</legend>
                {choices.map(([key, title, description]) => (
                  <label key={key}>
                    <input
                      type="radio"
                      name="source"
                      checked={source === key}
                      onChange={() => setSource(key)}
                    />
                    <span>
                      <strong>{title}</strong>
                      <span>{description}</span>
                    </span>
                  </label>
                ))}
              </fieldset>
              {custom && (
                <>
                  <Scope
                    legend="允许哪些工作流环境？"
                    name="environments"
                    options={['所有兼容环境', '指定环境']}
                    restricted={restrictEnvs}
                    change={setRestrictEnvs}
                  >
                    <p>
                      工作流的 <code>runs-on</code> 匹配任意一项即可。
                    </p>
                    <div className="environment-list">
                      {[...names, ...orphaned].map((p) => (
                        <label key={p}>
                          <input
                            type="checkbox"
                            checked={profiles.includes(p)}
                            onChange={() => setProfiles(toggle(profiles, p))}
                          />
                          <code>{p}</code>
                          <span>
                            {orphaned.includes(p)
                              ? '已停用'
                              : environments.find((e) => e.name === p)?.fallback
                                ? '可转至集群'
                                : '仅 Runner'}
                          </span>
                        </label>
                      ))}
                    </div>
                    {invalidEnvs && (
                      <p role="alert">请选择 1 至 16 个可用环境，并取消已停用的环境。</p>
                    )}
                  </Scope>
                  <Scope
                    legend="允许哪些设备？"
                    name="devices"
                    options={['所有兼容设备', '按标签筛选']}
                    restricted={restrictDevices}
                    change={setRestrictDevices}
                  >
                    <TagField
                      label="必须同时具备的标签"
                      value={tags}
                      change={setTags}
                      suggestions={devices.flatMap((d) => d.tags ?? [])}
                    />
                    {!required.length && <p role="alert">请至少指定一个设备标签。</p>}
                  </Scope>
                  <fieldset className="policy-grant">
                    <legend>需要使用敏感凭据吗？</legend>
                    <label>
                      <input
                        type="checkbox"
                        checked={grant}
                        onChange={(e) => setGrant(e.target.checked)}
                      />
                      允许 Runner 使用仓库密钥和发布包
                    </label>
                    <p>
                      {grant
                        ? '只提供工作流引用的密钥和已授权的包写入凭据。此设置不会创建凭据。'
                        : '适合普通构建和测试。需要这些权限的任务只能在支持该环境的集群中执行。'}
                    </p>
                  </fieldset>
                </>
              )}
            </>
          )}
        </div>
        <aside className="policy-impact" aria-live="polite">
          <h3>
            <Monitor size={16} /> {result.pod ? '执行位置' : '匹配的设备'}
          </h3>
          {result.pod ? (
            <p>仅使用集群，不再使用任何 Runner。</p>
          ) : invalidDevices || invalidEnvs ? (
            <p>请先补全筛选条件。</p>
          ) : (
            <>
              {matches.length ? (
                matches.map((d) => (
                  <div key={d.name} className="policy-device">
                    <strong>{d.name}</strong>
                    <span>
                      {
                        { online: '空闲', busy: '运行中', paused: '已暂停', offline: '离线' }[
                          d.status
                        ]
                      }
                    </span>
                    <div>
                      {allowed
                        .filter((e) => d.labels?.includes(e.name))
                        .map((e) => (
                          <code key={e.name}>{e.name}</code>
                        ))}
                    </div>
                  </div>
                ))
              ) : (
                <p className="policy-warning">当前没有设备同时满足环境和标签要求。</p>
              )}
              <p>
                按设备上次报告的环境和管理员标签估算，含离线设备。新配对的设备符合条件时也适用。
              </p>
              <h3>
                <KeyRound size={16} /> 密钥与包发布
              </h3>
              <p>
                {result.trusted
                  ? '允许匹配设备使用任务引用的仓库密钥和已授权的包写入凭据。'
                  : '不允许。设备仍可能使用只读源码、依赖仓库和工具镜像的拉取凭据。'}
              </p>
            </>
          )}
          <h3>触发限制</h3>
          <p>Runner 仅适用于分支推送和手动运行分支。PR 和 Git 标签推送需要集群支持。</p>
        </aside>
      </div>
      {review && result.trusted && (
        <label className="trust-check">
          <input type="checkbox" checked={confirm} onChange={(e) => setConfirm(e.target.checked)} />
          我信任当前和未来符合策略的所有设备，允许它们使用任务引用的仓库密钥和已授权的包写入凭据。
        </label>
      )}
    </EditDialog>
  )
}
