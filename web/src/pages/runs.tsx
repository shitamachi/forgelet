import { Link } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { Plus, X } from 'lucide-react'
import { queries } from '../lib/queries'
import { useHistoryPage, useList } from '../lib/lists'
import { Filter, SearchBox, QuickFilters, TimeFilter, Results, Pager } from '../components/lists'
import { RunTable } from '../components/run-table'
import { Empty, ErrorPanel, Loading, PageHeader } from '../components/ui'

const status = {
  active: '排队或执行中',
  issues: '失败、超时或中断',
  queued: '排队中',
  running: '运行中',
  success: '成功',
  failure: '失败',
  cancelled: '已取消',
  timed_out: '已超时',
  interrupted: '已中断',
  skipped: '已跳过',
}

export default function Runs() {
  const { filters, change, clear } = useList('/runs')
  const runs = useHistoryPage('runs', filters)
  const config = useQuery(queries.config)
  const { q, state, repo, days, workflow } = filters
  const filtered = !!(
    q ||
    days ||
    workflow ||
    (repo && repo !== 'all') ||
    (state && state !== 'all')
  )
  const repositories = [
    ...new Set([...(config.data?.repositories ?? []), ...(runs.data?.choices ?? [])]),
  ].sort()
  const paging = { scope: '运行记录', data: runs.data, change }
  return (
    <>
      <PageHeader
        title="运行记录"
        description="查看保留期内的所有运行。选择工作流查看任务、日志和构建产物。"
        actions={
          <Link to="/runs/new" className="button button-primary">
            <Plus size={16} />
            手动运行
          </Link>
        }
      />
      <section className="panel list-panel">
        <div className="list-filters">
          <SearchBox
            name="搜索运行"
            hint="工作流、仓库、分支、提交或运行 ID"
            value={q}
            change={(q) => change({ q })}
          />
          <Filter
            label="仓库"
            aria="筛选仓库"
            value={repo}
            options={repositories}
            all="全部仓库"
            change={(repo) => change({ repo })}
          />
          <Filter
            label="运行状态"
            aria="筛选状态"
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
              active: '进行中',
              issues: '异常',
              success: '成功',
              cancelled: '已取消',
            }}
            value={state}
            change={(state) => change({ state })}
          />
          {workflow && (
            <button className="tag" onClick={() => change({ workflow: undefined })}>
              {workflow}
              <X size={13} />
            </button>
          )}
          {filtered && (
            <button className="text-link" onClick={clear}>
              清除筛选
            </button>
          )}
        </Results>
        {runs.isPending ? (
          <Loading />
        ) : runs.isError ? (
          <ErrorPanel error={runs.error} retry={() => void runs.refetch()} />
        ) : !runs.data.total && filtered ? (
          <Empty title="没有匹配的运行">请调整时间范围、仓库或关键词。</Empty>
        ) : (
          <RunTable runs={runs.data.items} list={filters} />
        )}
        <Pager {...paging} />
      </section>
    </>
  )
}
