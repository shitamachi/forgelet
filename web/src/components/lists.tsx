import './lists.css'
import { Link } from '@tanstack/react-router'
import {
  ChevronLeft,
  ChevronRight,
  Search,
  X,
  Boxes,
  Workflow,
  Rocket,
  Network,
} from 'lucide-react'
import type { ReactNode } from 'react'
import type { ListSearch } from '../lib/lists'

export function AreaTabs({ area }: { area: 'release' | 'project' }) {
  return (
    <div
      className="area-tabs"
      role="group"
      aria-label={area === 'release' ? '发布管理' : '仓库与工作流'}
    >
      {area === 'release' ? (
        <>
          <Link to="/deployments">
            <Rocket size={16} />
            发布记录
          </Link>
          <Link to="/targets">
            <Network size={16} />
            发布目标
          </Link>
        </>
      ) : (
        <>
          <Link to="/connections">
            <Boxes size={16} />
            仓库接入
          </Link>
          <Link to="/workflows">
            <Workflow size={16} />
            工作流
          </Link>
        </>
      )}
    </div>
  )
}

export function SearchBox({
  name,
  hint,
  value = '',
  change,
}: {
  name: string
  hint: string
  value?: string
  change: (q?: string) => void
}) {
  return (
    <label className="list-input">
      <span>{name}</span>
      <span className="search-field">
        <Search size={16} />
        <input
          aria-label={name}
          maxLength={240}
          value={value}
          placeholder={hint}
          onChange={(e) => change(e.target.value || undefined)}
        />
        {value && (
          <button type="button" aria-label="清空搜索" onClick={() => change()}>
            <X size={14} />
          </button>
        )}
      </span>
    </label>
  )
}
export function Filter({
  label,
  aria,
  all,
  options,
  value,
  change,
}: {
  label: string
  aria: string
  all: string
  options: Record<string, string> | string[]
  value?: string
  change: (value?: string) => void
}) {
  const entries = Array.isArray(options) ? options.map((v) => [v, v]) : Object.entries(options)
  if (value && value !== 'all' && !entries.some(([v]) => v === value))
    entries.unshift([value, value])
  return (
    <label className="list-input">
      <span>{label}</span>
      <select
        aria-label={aria}
        value={value ?? 'all'}
        onChange={(e) => change(e.target.value === 'all' ? undefined : e.target.value)}
      >
        <option value="all">{all}</option>
        {entries.map(([k, v]) => (
          <option key={k} value={k}>
            {v}
          </option>
        ))}
      </select>
    </label>
  )
}
export function TimeFilter({
  filters,
  change,
}: {
  filters: ListSearch
  change: (s: ListSearch) => void
}) {
  return (
    <Filter
      label="创建时间"
      aria="筛选时间范围"
      all="全部时间"
      options={{ 1: '最近 24 小时', 7: '最近 7 天', 30: '最近 30 天', 90: '最近 90 天' }}
      value={filters.days?.toString()}
      change={(days) => change({ days: days ? Number(days) : undefined })}
    />
  )
}
export function QuickFilters({
  options,
  value,
  change,
}: {
  options: Record<string, string>
  value?: string
  change: (s?: string) => void
}) {
  return (
    <div className="status-choices" role="group" aria-label="快捷筛选">
      {Object.entries(options).map(([key, label]) => (
        <button
          key={key}
          aria-pressed={(value || 'all') === key}
          onClick={() => change(key === 'all' ? undefined : key)}
        >
          {label}
        </button>
      ))}
    </div>
  )
}
type Paging = { page: number; size: number; total: number; until?: string }
type PagerProps = { data: Paging; change: (s: ListSearch) => void; scope: string }
function pages({ page, size, total, until }: Paging, change: PagerProps['change']) {
  const count = Math.max(1, Math.ceil(total / size))
  function go(value: number) {
    const next = Math.min(count, Math.max(1, Math.trunc(value)))
    if (Number.isFinite(next) && next !== page)
      change({ page: next, until: next === 1 ? undefined : until })
  }
  return { count, go }
}
export function Results({
  data,
  change,
  scope,
  children,
}: { data?: Paging; children?: ReactNode } & Omit<PagerProps, 'data'>) {
  const current = data ?? { page: 1, size: 20, total: 0 }
  const { count, go } = pages(current, change)
  return (
    <div className="list-results">
      <div>{children}</div>
      <span aria-live="polite">
        {data ? '共 ' + data.total.toLocaleString() + ' 条' : '查询中…'}
      </span>
      {data && count > 1 && (
        <div className="top-paging">
          <button
            title="上一页"
            aria-label={scope + '向前翻页'}
            disabled={data.page <= 1}
            onClick={() => go(data.page - 1)}
          >
            <ChevronLeft size={16} />
          </button>
          <span>
            {data.page} / {count}
          </span>
          <button
            title="下一页"
            aria-label={scope + '向后翻页'}
            disabled={data.page >= count}
            onClick={() => go(data.page + 1)}
          >
            <ChevronRight size={16} />
          </button>
        </div>
      )}
    </div>
  )
}
export function Pager({ data, change, scope }: { data?: Paging } & Omit<PagerProps, 'data'>) {
  if (!data?.total) return null
  const { size, page, total } = data
  const { count, go } = pages(data, change)
  return (
    <div className="list-pages" role="group" aria-label={scope + '分页'}>
      <span>
        {(page - 1) * size + 1}–{Math.min(total, page * size)} / {total} 条
      </span>
      <select
        aria-label={scope + '每页条数'}
        value={size}
        onChange={(e) => change({ page: 1, size: Number(e.target.value) })}
      >
        {[10, 20, 50, 100].map((n) => (
          <option key={n} value={n}>
            每页 {n} 条
          </option>
        ))}
      </select>
      <div className="page-turn">
        <button aria-label={scope + '上一页'} disabled={page <= 1} onClick={() => go(page - 1)}>
          <ChevronLeft size={15} />
        </button>
        <label>
          第{' '}
          <input
            key={page}
            aria-label={scope + '跳转页码'}
            type="number"
            min="1"
            max={count}
            defaultValue={page}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                e.currentTarget.blur()
              }
            }}
            onBlur={(e) => {
              const value = e.currentTarget.valueAsNumber
              e.currentTarget.value = String(page)
              go(value)
            }}
          />{' '}
          / {count} 页
        </label>
        <button aria-label={scope + '下一页'} disabled={page >= count} onClick={() => go(page + 1)}>
          <ChevronRight size={15} />
        </button>
      </div>
    </div>
  )
}
