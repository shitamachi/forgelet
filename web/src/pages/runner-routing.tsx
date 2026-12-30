import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import {
  CheckCircle2,
  Clock3,
  CircleSlash,
  RefreshCw,
  ListChecks,
  Monitor,
  ShieldCheck,
  History,
  Search,
} from 'lucide-react'
import { Empty, ErrorPanel, Loading, Status } from '../components/ui'
import { api } from '../lib/api'
import { date } from '../lib/model'
import type { Runner, RunnerMatch, RunnerEnvironment, RoutingRepository } from '../lib/types'
import { PolicyEditor, describePolicy } from './runner-policy'

const navigation = [
  ['preview', '调度预览', ListChecks],
  ['recent', '近期任务', History],
  ['policies', '仓库策略', ShieldCheck],
  ['devices', '设备管理', Monitor],
] as const
export type RunnerView = (typeof navigation)[number][0]
export function RunnerNavigation({
  view,
  change,
  count,
}: {
  view: RunnerView
  change: (view: RunnerView) => void
  count?: number
}) {
  return (
    <nav aria-label="Runner 管理" className="runner-navigation">
      {navigation.map(([id, title, Icon]) => (
        <button key={id} aria-pressed={view === id} onClick={() => change(id)}>
          <Icon size={16} />
          {title}
          {id === 'devices' && count !== undefined && <span>{count}</span>}
        </button>
      ))}
    </nav>
  )
}

const reasons: Record<string, string> = {
  disabled: '仓库已停用，请检查仓库设置',
  github: '请检查 GitHub App 对仓库的访问权限',
  cluster_profile: '此任务只能在集群运行',
  event: 'Runner 只运行分支推送和分支手动触发的任务',
  pod_only: '仓库策略指定仅在集群执行',
  profile_denied: '仓库策略未包含这个执行环境',
  act_denied: '默认策略不允许此仓库在 Runner 上使用该容器环境',
  secrets_denied: '仓库未允许 Runner 使用密钥或发布包',
  prefer_pod: '系统已设置为优先使用集群',
  no_device: '尚未选择设备',
  tags: '设备缺少标签',
  paused: '此设备已暂停调度',
  busy: '设备正在执行其他任务',
  no_poll: '未收到有效的空闲状态，请检查设备连接',
  environment: '设备尚未就绪，请检查工具镜像和可用空间',
  backend: '设备的执行后端与任务要求不符',
  platform: '设备不支持目标构建平台',
  disk: '控制面磁盘空间不足',
  capacity: '系统已达到并发上限',
}
const eventNames: Record<string, string> = {
  push: '分支推送',
  workflow_dispatch: '手动运行分支',
  pull_request: '同仓库拉取请求 (PR)',
  tag: '推送 Git 标签',
}
const states = { all: '全部', ready: '可运行', waiting: '暂不可用', blocked: '不匹配' }
type Filter = keyof typeof states
const stateOrder = Object.keys(states) as Filter[]

function Decision({ value }: { value: RunnerMatch }) {
  const Icon =
    value.state === 'ready' ? CheckCircle2 : value.state === 'waiting' ? Clock3 : CircleSlash
  return (
    <span className={'route-state ' + value.state}>
      <Icon size={15} />
      {states[value.state]}
    </span>
  )
}

function Explanation({ value, recent = false }: { value: RunnerMatch; recent?: boolean }) {
  const reason = value.reason
  const cluster =
    value.fallback &&
    ['act_denied', 'secrets_denied', 'event', 'pod_only', 'profile_denied', 'prefer_pod'].includes(
      reason,
    )
  const rejected =
    !value.fallback && ['event', 'pod_only', 'secrets_denied', 'profile_denied'].includes(reason)
  return (
    <>
      {value.state === 'ready' ? (
        '仓库策略允许，设备已就绪'
      ) : (
        <>
          {reasons[reason] ?? reason} {value.missing?.join('、')}
          {cluster
            ? '，由集群执行'
            : rejected
              ? '，任务将被拒绝'
              : recent &&
                value.fallback &&
                !['github', 'disabled', 'disk', 'capacity', 'cluster_profile'].includes(reason) && (
                  <div className="route-secondary">无可用设备时由集群执行</div>
                )}
        </>
      )}
    </>
  )
}
type Edit = { repo: RoutingRepository; version: number; environments: RunnerEnvironment[] }

export function Routing({
  devices,
  view,
  selected,
  select,
}: {
  devices: Runner[]
  view: Exclude<RunnerView, 'devices'>
  selected: string
  select: (name: string) => void
}) {
  const [profile, setProfile] = useState('')
  const [event, setEvent] = useState('push')
  const [secrets, setSecrets] = useState(false)
  const [filter, setFilter] = useState<Filter>('all')
  const [search, setSearch] = useState('')
  const [edit, setEdit] = useState<Edit>()
  const [lastView, setLastView] = useState(view)
  if (lastView !== view) {
    setLastView(view)
    setFilter('all')
    setSearch('')
  }
  const recent = view === 'recent'
  const policies = view === 'policies'
  const runner =
    devices.find((d) => d.name === selected) ??
    devices.find((d) => d.status === 'online') ??
    devices.find((d) => d.status === 'busy') ??
    devices[0]
  useEffect(() => {
    // Keep the inspected device stable when another runner becomes idle.
    if (runner && runner.name !== selected) select(runner.name)
  }, [runner, selected, select])
  const params = new URLSearchParams({
    runner: policies ? '' : (runner?.name ?? ''),
    profile: view === 'preview' ? profile : '',
    event: view === 'preview' ? event : 'push',
    secrets: String(view === 'preview' && secrets),
    recent: recent ? '1' : '0',
  })
  const query = useQuery({
    queryKey: ['runner-routing', params.toString()],
    queryFn: ({ signal }) => api.runnerRouting(params, signal),
    refetchInterval: recent ? false : 10000,
    retry: false,
  })
  const data = query.data
  const term = search.trim().toLowerCase()
  const repos = data?.repositories.filter((r) => r.repository.toLowerCase().includes(term)) ?? []
  const jobs =
    data?.jobs.filter((j) =>
      [j.repository, j.workflow, j.job, j.ref, j.profile].join(' ').toLowerCase().includes(term),
    ) ?? []
  const matches = ({ match }: { match: RunnerMatch }) =>
    policies || filter === 'all' || match.state === filter
  const visibleJobs = jobs.filter(matches)
  const visibleRepos = repos.filter(matches)
  if (!policies)
    visibleRepos.sort(
      (a, b) => stateOrder.indexOf(a.match.state) - stateOrder.indexOf(b.match.state),
    )
  const environment = data?.environments?.find((e) => e.name === data.profile)
  const label = recent ? '搜索任务' : '搜索仓库'
  const configure = (repo: RoutingRepository) =>
    data?.environments && (
      <button
        className="button button-small"
        onClick={() => setEdit({ repo, version: data.version, environments: data.environments })}
      >
        配置策略
      </button>
    )
  return (
    <section className="routing" aria-label={navigation.find(([id]) => id === view)?.[1]}>
      <div className="route-top">
        {policies ? (
          <div>
            <h2>仓库执行策略</h2>
            <p>每条策略适用于该仓库的所有匹配设备，包括以后配对的设备。</p>
          </div>
        ) : (
          <div className="runner-picker">
            <label>
              <Monitor size={17} />
              检查设备
              <select
                aria-label="检查设备"
                value={runner?.name ?? ''}
                onChange={(e) => {
                  select(e.target.value)
                  setFilter('all')
                }}
              >
                {devices.map((d) => (
                  <option key={d.name} value={d.name}>
                    {d.name}
                  </option>
                ))}
              </select>
            </label>
            {runner && (
              <Status
                state={runner.status}
                label={
                  { online: '空闲', busy: '运行中', paused: '已暂停', offline: '离线' }[
                    runner.status
                  ]
                }
              />
            )}
            {runner?.info?.backend && <span>{runner.info.backend.toUpperCase()}</span>}
          </div>
        )}
        <div className="route-refresh">
          {data && <span>更新于 {date(data.checked_at)}</span>}
          <button
            className="icon-button"
            aria-label="刷新结果"
            disabled={query.isFetching}
            onClick={() => void query.refetch()}
          >
            <RefreshCw size={15} />
          </button>
        </div>
      </div>
      {!policies && runner && (
        <div className="runner-chips route-capabilities">
          <span>最近上报的环境</span>
          {runner.labels?.length
            ? runner.labels.map((l) => (
                <code className="chip" key={l}>
                  {l}
                </code>
              ))
            : '暂无'}
          <span>设备标签</span>
          {runner.tags?.length
            ? runner.tags.map((t) => (
                <code className="chip runner-tag" key={t}>
                  {t}
                </code>
              ))
            : '未设置'}
        </div>
      )}
      {view === 'preview' && (
        <div className="panel route-scenario">
          <div className="route-tools">
            <label>
              执行环境 (runs-on)
              <select
                value={profile || data?.profile || ''}
                onChange={(e) => {
                  setProfile(e.target.value)
                  setFilter('all')
                }}
              >
                {(data?.profiles ?? [profile]).map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </label>
            <label>
              触发方式
              <select
                value={event}
                onChange={(e) => {
                  setEvent(e.target.value)
                  setFilter('all')
                }}
              >
                {Object.entries(eventNames).map(([v, name]) => (
                  <option key={v} value={v}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              任务需要的权限
              <select
                value={String(secrets)}
                onChange={(e) => {
                  setSecrets(e.target.value === 'true')
                  setFilter('all')
                }}
              >
                <option value="false">无需仓库密钥或包写入权限</option>
                <option value="true">使用仓库密钥或发布包</option>
              </select>
            </label>
          </div>
          <p>
            {environment &&
              (environment.fallback
                ? '没有符合条件的可用设备时，由集群执行。'
                : '此环境需要专用 Runner，无法转到集群执行。')}
            预览不会触发任务，也不保证实际分配结果。
          </p>
        </div>
      )}
      {recent && (
        <p className="route-history">
          使用最近 100 次运行的任务条件重新检查。相同条件只保留最近一条，最多显示 100
          条。实际执行位置来自历史记录。
        </p>
      )}
      <div className="panel route-results">
        <div className="route-toolbar">
          {policies ? (
            <strong>已接入的仓库 · {data ? repos.length : '…'}</strong>
          ) : (
            <div role="group" aria-label="按调度结果筛选" className="route-filters">
              {stateOrder.map((s) => (
                <button key={s} aria-pressed={filter === s} onClick={() => setFilter(s)}>
                  {states[s]}{' '}
                  <span>
                    {
                      (recent ? jobs : repos).filter((r) => s === 'all' || r.match.state === s)
                        .length
                    }
                  </span>
                </button>
              ))}
            </div>
          )}
          <label className="route-search">
            <Search size={15} />
            <input
              type="search"
              aria-label={label}
              placeholder={recent ? '搜索任务、工作流、仓库或分支' : label}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </label>
        </div>
        {query.isPending ? (
          <Loading />
        ) : query.isError ? (
          <ErrorPanel error={query.error} retry={() => void query.refetch()} />
        ) : (recent ? !visibleJobs.length : !visibleRepos.length) ? (
          <Empty title={recent ? '没有匹配的任务' : '没有匹配的仓库'}>
            {search || filter !== 'all' ? (
              <button
                className="button"
                onClick={() => {
                  setFilter('all')
                  setSearch('')
                }}
              >
                清除筛选
              </button>
            ) : recent ? (
              '可以在调度预览中手动选择任务条件。'
            ) : (
              '请先接入仓库。'
            )}
          </Empty>
        ) : recent ? (
          <table aria-label="近期任务的调度结果">
            <thead>
              <tr>
                <th>任务与仓库</th>
                <th>任务条件</th>
                <th>实际执行位置</th>
                <th>当前设备</th>
              </tr>
            </thead>
            <tbody>
              {visibleJobs.map((j) => (
                <tr key={j.id}>
                  <td>
                    <Link
                      className="row-title"
                      to="/runs/$runId"
                      params={{ runId: j.run_id }}
                      search={{ job: j.id }}
                    >
                      {j.job}
                    </Link>
                    <div>{j.repository}</div>
                    <div className="route-secondary">
                      {j.workflow.split('/').pop()} · {j.ref.replace(/^refs\/(heads|tags)\//, '')}
                    </div>
                  </td>
                  <td data-label="任务条件">
                    <code>{j.profile}</code>
                    <div>
                      {eventNames[j.ref.startsWith('refs/tags/') ? 'tag' : j.event] ?? j.event}
                    </div>
                    <div>{j.secrets ? '使用仓库密钥或发布包' : '无需密钥或包写入权限'}</div>
                  </td>
                  <td data-label="实际执行位置">
                    {j.actual === 'Pod' ? '集群 Pod' : j.actual || '未分配'}
                  </td>
                  <td data-label="当前设备">
                    <Decision value={j.match} />
                    <div>
                      <Explanation value={j.match} recent />
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <table aria-label={policies ? '各仓库的执行策略' : '各仓库的调度结果'}>
            <thead>
              <tr>
                <th>仓库</th>
                {policies ? (
                  <>
                    <th>Runner 执行范围</th>
                    <th>密钥与包发布</th>
                  </>
                ) : (
                  <>
                    <th>当前设备</th>
                    <th>判断依据</th>
                  </>
                )}
                <th className="route-action">操作</th>
              </tr>
            </thead>
            <tbody>
              {visibleRepos.map((r) => {
                const policy = describePolicy(r)
                return (
                  <tr key={r.repository}>
                    <td>
                      <strong>{r.repository}</strong>
                      {policies && <div className="route-secondary">{policy.source}</div>}
                    </td>
                    {policies ? (
                      <>
                        <td data-label="Runner 执行范围">
                          {policy.environments}
                          {!policy.pod && <div className="route-secondary">{policy.tags}</div>}
                        </td>
                        <td data-label="密钥与包发布">{policy.credentials}</td>
                      </>
                    ) : (
                      <>
                        <td data-label="当前设备">
                          <Decision value={r.match} />
                        </td>
                        <td data-label="判断依据">
                          <Explanation value={r.match} />
                        </td>
                      </>
                    )}
                    <td>{configure(r)}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </div>
      {edit && <PolicyEditor {...edit} devices={devices} close={() => setEdit(undefined)} />}
    </section>
  )
}
