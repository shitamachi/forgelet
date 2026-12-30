import { Link } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { ArrowUpRight, ChevronRight, ExternalLink } from 'lucide-react'
import { queries } from '../lib/queries'
import { date, shortSHA } from '../lib/model'
import { deploymentHint } from '../lib/delivery'
import { useHistoryPage, useList } from '../lib/lists'
import {
  AreaTabs,
  Filter,
  SearchBox,
  QuickFilters,
  TimeFilter,
  Results,
  Pager,
} from '../components/lists'
import { Empty, ErrorPanel, Loading, PageHeader, Status } from '../components/ui'

const status = {
  active: '进行中',
  issues: '需要处理',
  queued: '排队中',
  preparing: '准备发布',
  awaiting_merge: '等待合并',
  delivered: '等待部署',
  deployed: '已部署',
  degraded: '部署健康异常',
  superseded: '已被替代',
  conflict: '发布冲突',
  cancelled: '已取消',
}
export default function Deployments() {
  const config = useQuery(queries.config)
  const { filters, change, clear } = useList('/deployments')
  const records = useHistoryPage('deployments', filters)
  const { q, state, target, days, repo } = filters
  const filtered = !!(q || days || repo || target || (state && state !== 'all'))
  const targets = [
    ...new Set([
      ...(config.data?.targets ?? []).map((t) => t.name),
      ...(records.data?.choices ?? []),
    ]),
  ].sort()
  const paging = { scope: '发布记录', data: records.data, change }
  return (
    <>
      <PageHeader title="发布记录" description="查看镜像发往哪个应用、发布进度和需要处理的问题。" />
      <AreaTabs area="release" />
      <section className="panel list-panel">
        <div className="list-filters">
          <SearchBox
            name="搜索发布"
            hint="应用、仓库、镜像、提交或运行 ID"
            value={q}
            change={(q) => change({ q })}
          />
          <Filter
            label="发布目标"
            aria="筛选发布目标"
            all="全部目标"
            options={targets}
            value={target}
            change={(target) => change({ target })}
          />
          <Filter
            label="发布状态"
            aria="筛选发布状态"
            all="全部状态"
            options={status}
            value={state}
            change={(state) => change({ state })}
          />
          <TimeFilter filters={filters} change={change} />
        </div>
        <Results {...paging}>
          <QuickFilters
            options={{
              all: '全部',
              issues: '需要处理',
              awaiting_merge: '等待合并',
              active: '进行中',
              deployed: '已部署',
            }}
            value={state}
            change={(state) => change({ state })}
          />
          {repo && <span className="tag">{repo}</span>}
          {filtered && (
            <button className="text-link" onClick={clear}>
              清除筛选
            </button>
          )}
        </Results>
        {records.isPending ? (
          <Loading />
        ) : records.isError ? (
          <ErrorPanel error={records.error} retry={() => void records.refetch()} />
        ) : !records.data.total ? (
          filtered ? (
            <Empty title="没有匹配的发布">请调整目标、状态或时间范围。</Empty>
          ) : (
            <Empty
              title="还没有发布记录"
              action={
                <Link to="/targets" className="button">
                  管理发布目标
                </Link>
              }
            >
              设置发布目标后，通过工作流发布镜像，进度会显示在这里。
            </Empty>
          )
        ) : (
          <div className="table-scroll">
            <table className="history-table release-table">
              <thead>
                <tr>
                  <th>目标与应用</th>
                  <th>发布状态与下一步</th>
                  <th>镜像与来源</th>
                  <th>创建时间</th>
                  <th>
                    <span className="sr-only">详情</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {records.data.items.map((d) => (
                  <tr key={d.id}>
                    <td>
                      <Link
                        to="/deployments/$deploymentId"
                        params={{ deploymentId: d.id }}
                        state={{ releaseList: filters }}
                        className="row-title"
                      >
                        {d.target.name}
                      </Link>
                      {d.rollback_of ? (
                        <span className="tag">回滚</span>
                      ) : d.retry_of ? (
                        <span className="tag">重新投递</span>
                      ) : null}
                      <div className="row-secondary">
                        {d.target.namespace} / {d.target.deployment}
                      </div>
                    </td>
                    <td>
                      <Status state={d.state} />
                      <div className="row-secondary">{deploymentHint(d)}</div>
                      {d.error && (
                        <details className="release-error">
                          <summary>查看原因</summary>
                          <p>{d.error}</p>
                        </details>
                      )}
                      {d.state === 'awaiting_merge' && d.url && /^https:\/\//i.test(d.url) && (
                        <a className="text-link" href={d.url} target="_blank" rel="noreferrer">
                          查看拉取请求 <ExternalLink size={12} />
                        </a>
                      )}
                    </td>
                    <td>
                      <code title={d.digest}>
                        {d.target.image.split('/').pop()}@{shortSHA(d.digest)}
                      </code>
                      <Link
                        className="list-sub-link"
                        to="/runs/$runId"
                        params={{ runId: d.run_id }}
                      >
                        运行 #{d.run_id.slice(0, 8)}
                        <ArrowUpRight size={12} />
                      </Link>
                    </td>
                    <td>
                      <time title={d.created_at}>{date(d.created_at)}</time>
                      <div className="row-secondary">
                        {d.commit ? 'GitOps · ' + shortSHA(d.commit) : '#' + d.id.slice(0, 8)}
                      </div>
                    </td>
                    <td>
                      <Link
                        className="list-open"
                        to="/deployments/$deploymentId"
                        state={{ releaseList: filters }}
                        params={{ deploymentId: d.id }}
                        aria-label={'查看发布详情 ' + d.id}
                      >
                        详情
                        <ChevronRight size={14} />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pager {...paging} />
      </section>
    </>
  )
}
