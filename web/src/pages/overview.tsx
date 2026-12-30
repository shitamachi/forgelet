import { Link } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import {
  ArrowRight,
  CheckCheck,
  CirclePlay,
  GitBranch,
  Plus,
  Rocket,
  TriangleAlert,
} from 'lucide-react'
import { queries } from '../lib/queries'
import { isActive, date, shortSHA } from '../lib/model'
import { RunTable } from '../components/run-table'
import { Empty, ErrorPanel, Loading, PageHeader, Status } from '../components/ui'

export default function Overview() {
  const runs = useQuery(queries.runs)
  const deployments = useQuery(queries.deliveries)
  const events = useQuery(queries.events)
  const config = useQuery(queries.config)
  if (runs.isPending) return <Loading />
  if (runs.isError) return <ErrorPanel error={runs.error} retry={() => void runs.refetch()} />
  const active = runs.data.filter((r) => isActive(r.state))
  const complete = runs.data.filter((r) => !isActive(r.state))
  const success = complete.filter((r) => r.state === 'success').length
  const latest = [
    ...new Map(
      [...(deployments.data ?? [])]
        .sort((a, b) => b.created_at.localeCompare(a.created_at))
        .map((d) => [d.target.name, d] as const)
        .reverse(),
    ).values(),
  ]
  const problems = events.data?.filter((e) => e.error) ?? []
  return (
    <>
      <PageHeader
        title="工作台"
        description="统计最近 100 次运行。点击状态可在全部保留记录中查看详情。"
        actions={
          <Link to="/runs/new" className="button button-primary">
            <Plus size={16} />
            手动运行
          </Link>
        }
      />
      <section className="summary-strip" aria-label="运行概况">
        <Link to="/runs" search={{ q: '', state: 'active', repo: 'all' }}>
          <span className="summary-icon">
            <CirclePlay size={20} />
          </span>
          <div>
            <span className="summary-value">{active.length}</span>
            <span className="summary-label">排队或执行中</span>
          </div>
        </Link>
        <Link to="/runs" search={{ q: '', state: 'issues', repo: 'all' }} className="issue-stat">
          <span className="summary-icon">
            <TriangleAlert size={20} />
          </span>
          <div>
            <span className="summary-value">
              {
                complete.filter((r) => ['failure', 'timed_out', 'interrupted'].includes(r.state))
                  .length
              }
            </span>
            <span className="summary-label">失败、超时或中断</span>
          </div>
        </Link>
        <Link to="/runs" search={{ q: '', state: 'all', repo: 'all' }}>
          <span className="summary-icon">
            <CheckCheck size={20} />
          </span>
          <div>
            <span className="summary-value">
              {complete.length ? `${Math.round((success / complete.length) * 100)}%` : '—'}
            </span>
            <span className="summary-label">已结束 {complete.length} 次 · 成功率</span>
          </div>
        </Link>
        <Link to="/connections">
          <span className="summary-icon">
            <GitBranch size={20} />
          </span>
          <div>
            <span className="summary-value">{config.data?.repositories.length ?? '—'}</span>
            <span className="summary-label">已接入仓库</span>
          </div>
        </Link>
      </section>
      {problems.length > 0 && (
        <div role="status" className="alert alert-warning">
          <TriangleAlert size={18} />
          <div>
            <strong>{problems.length} 个事件需要处理</strong>
            <p>
              {problems[0].repository}：{problems[0].error}
            </p>
          </div>
          <Link to="/system" search={{ errors: true }} hash="events" className="text-link">
            查看事件
          </Link>
        </div>
      )}
      <div className="overview-grid">
        <section className="panel">
          <div className="section-header">
            <h2>最近运行</h2>
            <Link to="/runs" search={{ q: '', state: 'all', repo: 'all' }} className="text-link">
              全部运行
              <ArrowRight size={15} />
            </Link>
          </div>
          <RunTable runs={runs.data.slice(0, 8)} />
        </section>
        <section className="panel deployment-summary">
          <div className="section-header">
            <h2>最近发布</h2>
            <Rocket size={18} />
          </div>
          {deployments.isError ? (
            <ErrorPanel error={deployments.error} retry={() => void deployments.refetch()} />
          ) : latest.length ? (
            latest.map((d) => (
              <Link
                key={d.id}
                to="/deployments/$deploymentId"
                params={{ deploymentId: d.id }}
                className="target-summary"
              >
                <div className="split">
                  <strong>{d.target.name}</strong>
                  <Status state={d.state} small />
                </div>
                <p>
                  {d.target.namespace} / {d.target.deployment}
                </p>
                <code>{shortSHA(d.digest)}</code>
                <time>{date(d.updated_at)}</time>
              </Link>
            ))
          ) : (
            <Empty title="还没有发布">配置发布目标后，可从工作流发起部署。</Empty>
          )}
          <div className="panel-bottom">
            <Link to="/deployments" className="text-link">
              查看发布记录
              <ArrowRight size={15} />
            </Link>
          </div>
        </section>
      </div>
    </>
  )
}
