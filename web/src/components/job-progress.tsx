import { useLayoutEffect, useRef } from 'react'
import type { Job } from '../lib/types'
import { elapsed, isActive, jobStage, stepState } from '../lib/model'
import { stepName } from '../lib/logs'
import { Status } from './ui'
import { ChevronRight, Clock3, ListTree, TriangleAlert, Terminal } from 'lucide-react'

const phases: Record<string, string> = {
  preparing: '镜像与工具准备',
  executing: '步骤执行',
  cleanup: '收尾',
}
export default function JobProgress({
  job,
  now,
  step,
  select,
  hasSystem,
}: {
  job: Job
  now: number
  step?: string
  select: (id?: string, message?: string, level?: string) => void
  hasSystem: boolean
}) {
  const active = isActive(job.state)
  const end = active ? undefined : job.updated_at
  const steps = job.plan.steps ?? []
  const aside = useRef<HTMLElement>(null)
  useLayoutEffect(() => {
    const selected = aside.current?.querySelector<HTMLElement>('.step-choice[aria-pressed=true]')
    const list = aside.current?.querySelector<HTMLElement>('.step-list')
    if (!selected || !list || !aside.current) return
    // Keep the selection visible without scrolling the whole document on deep links.
    const area = list.scrollHeight > list.clientHeight ? list : aside.current
    const bounds = area.getBoundingClientRect()
    const row = selected.getBoundingClientRect()
    if (row.bottom > bounds.bottom) area.scrollTop += row.bottom - bounds.bottom + 6
    if (row.top < bounds.top) area.scrollTop -= bounds.top - row.top + 6
  }, [step, steps.length])
  const annotations = job.progress?.annotations ?? []
  const warnings = annotations.filter((a) => a.level === 'warning').length
  const errors = annotations.filter((a) => a.level === 'error').length
  const finished = steps.filter(
    (s) => !['pending', 'running', 'queued', 'starting'].includes(stepState(job, s.id)),
  ).length
  return (
    <aside ref={aside} className="panel task-steps">
      <header>
        <div>
          <h2>{job.name}</h2>
          <Status small state={job.state} />
        </div>
        <p>
          {job.profile}
          {job.runner_id ? ' · ' + job.runner_id : job.pod_uid ? ' · 集群 Pod' : ''}
        </p>
      </header>
      {job.result?.error && (
        <div role="alert" className="task-error">
          {job.result.error}
        </div>
      )}
      {job.cancel_reason && (
        <p role="status" className="task-note">
          取消原因　{job.cancel_reason}
        </p>
      )}
      <div className="step-heading">
        <h3>执行步骤</h3>
        <span>
          {finished} / {steps.length} 已结束
        </span>
      </div>
      <div className="step-list">
        <button className="step-choice" aria-pressed={step === undefined} onClick={() => select()}>
          <ListTree size={16} />
          全部日志
        </button>
        <ol className="steps">
          {steps.map((s, i) => {
            const state = stepState(job, s.id)
            const progress = job.progress?.steps?.find((p) => p.id === s.id)
            const result = job.result?.steps?.find((p) => p.id === s.id)
            const ignored = result?.outcome === 'failure' && result.state === 'success'
            return (
              <li key={s.id}>
                <button
                  className="step-choice"
                  aria-pressed={step === s.id}
                  onClick={() => select(s.id)}
                >
                  <span className="step-index">{i + 1}</span>
                  <span className="step-title">
                    {stepName(s, i)}
                    {ignored && <small>失败后继续执行</small>}
                  </span>
                  {progress?.started_at && (
                    <span className="step-elapsed">
                      {elapsed(progress.started_at, progress.finished_at ?? end, now)}
                    </span>
                  )}
                  <Status
                    state={state}
                    label={state === 'pending' && !active ? '未记录' : undefined}
                    small
                  />
                </button>
              </li>
            )
          })}
        </ol>
        {hasSystem && (
          <button className="step-choice" aria-pressed={step === ''} onClick={() => select('')}>
            <Terminal size={15} />
            系统日志
          </button>
        )}
      </div>
      {job.plan.control ? (
        <p className="task-note">此任务负责调度工作流，无独立执行环境。</p>
      ) : (
        <details className="execution-progress" aria-label="执行时间线" open={active}>
          <summary>
            <Clock3 size={15} />
            阶段耗时 <span>{jobStage(job)}</span>
            <ChevronRight size={14} />
          </summary>
          <dl>
            <div>
              <dt>等待调度</dt>
              <dd>
                {job.reserved_at || job.state === 'queued'
                  ? elapsed(job.created_at, job.reserved_at, now)
                  : '—'}
              </dd>
            </div>
            {job.reserved_at && (
              <div>
                <dt>
                  {job.runner_id ? 'Runner 启动' : job.pod_uid ? 'Kubernetes 启动' : '启动执行环境'}
                </dt>
                <dd>{elapsed(job.reserved_at, job.claimed_at ?? end, now)}</dd>
              </div>
            )}
            {job.progress?.phases?.map((p) => (
              <div key={p.name} aria-current={!p.finished_at && active ? 'step' : undefined}>
                <dt>{phases[p.name] ?? p.name}</dt>
                <dd>{elapsed(p.started_at, p.finished_at ?? end, now)}</dd>
              </div>
            ))}
            {job.plan.timeout_seconds > 0 && (
              <div>
                <dt>任务超时上限</dt>
                <dd>{job.plan.timeout_seconds / 60} 分钟</dd>
              </div>
            )}
          </dl>
          {!job.progress && (
            <p className="task-note">{active ? '尚未收到步骤进度。' : '此记录没有分阶段计时。'}</p>
          )}
        </details>
      )}
      {!!annotations.length && (
        <details className="execution-annotations" open>
          <summary>
            <TriangleAlert size={15} />
            {[
              errors && errors + ' 个错误',
              warnings && warnings + ' 个警告',
              annotations.length - errors - warnings > 0 &&
                annotations.length - errors - warnings + ' 条提示',
            ]
              .filter(Boolean)
              .join(' · ')}
            <ChevronRight size={14} />
          </summary>
          <ul>
            {annotations.map((a, i) => {
              const index = steps.findIndex((s) => s.id === a.step_id)
              const level = { error: '错误', warning: '警告', notice: '提示' }[a.level]
              return (
                <li key={i} className={'annotation-' + a.level}>
                  {index >= 0 ? (
                    <button onClick={() => select(a.step_id, a.message, a.level)}>
                      {level} · {stepName(steps[index], index)} <ChevronRight size={13} />
                    </button>
                  ) : (
                    <strong>{level}</strong>
                  )}
                  <p>{a.message}</p>
                </li>
              )
            })}
          </ul>
        </details>
      )}
      {job.result?.outputs && Object.keys(job.result.outputs).length > 0 && (
        <details className="task-outputs">
          <summary>
            任务输出
            <ChevronRight size={14} />
          </summary>
          <pre>{JSON.stringify(job.result.outputs, null, 2)}</pre>
        </details>
      )}
    </aside>
  )
}
