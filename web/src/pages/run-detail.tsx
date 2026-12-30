import { useHistoryPage } from '../lib/lists'
import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams, useRouterState, useSearch } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import {
  ArrowLeft,
  ArrowRight,
  Clock3,
  Download,
  GitBranch,
  GitCommitHorizontal,
  Package,
  RotateCcw,
  Square,
} from 'lucide-react'
import { queries, queryClient } from '../lib/queries'
import { api } from '../lib/api'
import {
  branch,
  bytes,
  date,
  duration,
  isActive,
  jobLayers,
  shortSHA,
  workflowName,
} from '../lib/model'
import { Confirm, Empty, ErrorPanel, Loading, PageHeader, Status, useToast } from '../components/ui'
import JobLogs from '../components/job-logs'
export default function RunDetail() {
  const { runId } = useParams({ from: '/runs/$runId' })
  const back = useRouterState({ select: (s) => s.location.state.runList })
  const search = useSearch({ from: '/runs/$runId' })
  const navigate = useNavigate({ from: '/runs/$runId' })
  const record = useQuery(queries.run(runId))
  const config = useQuery(queries.config)
  const [now, setNow] = useState(() => Date.now())
  const active = !!record.data && isActive(record.data.state)
  useEffect(() => {
    if (!active) return
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [active])
  const artifacts = useQuery({
    // A fast job may finish before the first poll: fetch once more at terminal state.
    queryKey: ['artifacts', runId, record.data?.state],
    queryFn: ({ signal }) => api.artifacts(runId, signal),
    enabled: config.data?.features.artifacts === true,
    refetchInterval: record.data && isActive(record.data.state) ? 5000 : false,
  })
  const deliveries = useHistoryPage('deployments', { size: 100 }, runId)
  const [checkError, setCheckError] = useState<unknown>()
  const [retryingChecks, setRetryingChecks] = useState(false)
  const [confirm, setConfirm] = useState<'cancel' | 'rerun' | null>(null)
  const toast = useToast()
  if (record.isPending) return <Loading />
  if (record.isError) return <ErrorPanel error={record.error} retry={() => void record.refetch()} />
  const run = record.data
  const jobs = run.jobs ?? []
  const layers = jobLayers(jobs)
  const selected =
    jobs.find((j) => j.id === search.job) ??
    jobs.find((j) => ['failure', 'timed_out', 'interrupted'].includes(j.state)) ??
    jobs.find((j) => j.state === 'running') ??
    layers[0]?.[0]
  async function action() {
    if (confirm === 'cancel') {
      await api.cancel(runId)
      toast('已请求取消，正在终止任务')
      await queryClient.invalidateQueries({ queryKey: ['run', runId] })
    } else {
      const next = await api.rerun(runId)
      toast('已创建新的运行')
      await navigate({ to: '/runs/$runId', params: { runId: next.id }, search: { job: undefined } })
    }
    await queryClient.invalidateQueries({ queryKey: ['runs'] })
  }
  return (
    <>
      <Link to="/runs" search={back} className="back-link">
        <ArrowLeft size={15} />
        运行记录
      </Link>
      <PageHeader
        title={workflowName(run)}
        description={
          <>
            {run.repository}
            <span className="inline-id">#{run.id.slice(0, 8)}</span>
          </>
        }
        actions={
          <>
            {isActive(run.state) ? (
              <button
                className="button"
                disabled={jobs.some((j) => j.cancel_requested)}
                onClick={() => setConfirm('cancel')}
              >
                <Square size={15} />
                {jobs.some((j) => j.cancel_requested) ? '正在取消…' : '取消运行'}
              </button>
            ) : (
              <button className="button button-primary" onClick={() => setConfirm('rerun')}>
                <RotateCcw size={16} />
                重新运行
              </button>
            )}
          </>
        }
      />
      {jobs.some((j) => j.check_error) && (
        <section className="alert" role="status">
          <div>
            <strong>GitHub 尚未收到检查结果</strong>
            <p>执行结果已保存。{jobs.find((j) => j.check_error)?.check_error}</p>
          </div>
          <button
            className="button button-small"
            disabled={retryingChecks}
            onClick={async () => {
              setRetryingChecks(true)
              setCheckError(undefined)
              try {
                await api.retryChecks(runId)
                await record.refetch()
                toast('已请求重新同步检查结果')
              } catch (error) {
                setCheckError(error)
              } finally {
                setRetryingChecks(false)
              }
            }}
          >
            重新同步检查结果
          </button>
        </section>
      )}
      {checkError != null && <ErrorPanel error={checkError} />}
      <div className="run-meta">
        <Status state={run.state} />
        <span>
          <GitBranch size={15} />
          {branch(run.ref)}
        </span>
        <a
          href={`https://github.com/${run.repository}/commit/${run.sha}`}
          target="_blank"
          rel="noreferrer"
        >
          <GitCommitHorizontal size={16} />
          <code>{shortSHA(run.sha)}</code>
        </a>
        <span>
          <Clock3 size={15} />
          {duration(run, now)}
        </span>
        <time>{date(run.created_at)}</time>
      </div>
      {jobs.length > 1 && (
        <section className="panel graph-panel">
          <div className="section-header">
            <h2>任务依赖</h2>
            <span className="muted">
              {jobs.filter((j) => j.state === 'success').length} / {jobs.length} 成功
            </span>
          </div>
          <div className="job-graph">
            {layers.map((layer, i) => (
              <div className="graph-group" key={i}>
                {i > 0 && <ArrowRight className="graph-arrow" size={18} aria-hidden="true" />}
                <div className="graph-layer">
                  {layer.map((job) => (
                    <button
                      key={job.id}
                      className={`graph-job ${selected?.id === job.id ? 'graph-job-selected' : ''}`}
                      aria-pressed={selected?.id === job.id}
                      onClick={() =>
                        void navigate({
                          state: { runList: back },
                          search: { job: job.id, step: undefined },
                          replace: true,
                          resetScroll: false,
                        })
                      }
                    >
                      <strong>{job.name}</strong>
                      <Status state={job.state} small />
                      <span>
                        {job.profile}
                        {job.runner_id ? ` · ${job.runner_id}` : ''}
                        {job.plan.external_build
                          ? ` · 镜像 ${job.plan.external_build.platform}`
                          : ''}
                        {job.plan.needs?.length ? ` · 依赖 ${job.plan.needs.join(', ')}` : ''}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
      {selected ? (
        <JobLogs
          key={selected.id}
          job={selected}
          now={now}
          step={search.step}
          select={(step) =>
            void navigate({
              state: (prev) => ({ ...prev, runList: back }),
              search: { job: selected.id, step },
              replace: true,
              resetScroll: false,
            })
          }
        />
      ) : (
        <Empty title="此次运行没有任务" />
      )}
      <section className="panel artifacts-panel">
        <div className="section-header">
          <h2>
            <Package size={18} />
            构建产物
          </h2>
        </div>
        {artifacts.isError ? (
          <ErrorPanel error={artifacts.error} retry={() => void artifacts.refetch()} />
        ) : artifacts.data?.length ? (
          <div className="artifact-list">
            {artifacts.data.map((a) => (
              <a key={a.id} href={api.artifactURL(run.id, a.key)} download className="artifact">
                <Package size={21} />
                <div>
                  <strong>{a.key}</strong>
                  <span>
                    {bytes(a.size)} · 到期 {date(a.expires_at)}
                  </span>
                </div>
                <Download size={17} />
              </a>
            ))}
          </div>
        ) : (
          <p className="section-note">
            {config.data?.features.artifacts === false
              ? '此部署尚未启用产物存储。'
              : '没有可下载的产物，或产物已过期。'}
          </p>
        )}
      </section>
      {deliveries.data?.items
        ?.filter((d) => d.run_id === run.id)
        .map((d) => (
          <Link
            key={d.id}
            to="/deployments/$deploymentId"
            params={{ deploymentId: d.id }}
            className="delivery-link"
          >
            <strong>发布到 {d.target.name}</strong>
            <Status state={d.state} />
            <ArrowRight size={17} />
          </Link>
        ))}
      {confirm && (
        <Confirm
          title={confirm === 'cancel' ? '取消这次运行？' : '重新运行此工作流？'}
          label={confirm === 'cancel' ? '确认取消运行' : '确认重新运行'}
          onConfirm={action}
          onClose={() => setConfirm(null)}
        >
          <p>
            {confirm === 'cancel'
              ? '排队的任务将取消，运行中的任务会停止。已经产生的外部副作用不会自动撤销。'
              : '将按原提交和执行计划创建新运行，使用仓库当前的密钥。原运行记录保留。'}
          </p>
          <code className="confirm-id">{run.id}</code>
        </Confirm>
      )}
    </>
  )
}
