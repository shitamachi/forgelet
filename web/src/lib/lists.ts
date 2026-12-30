import { useNavigate, useSearch } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { request } from './api'
import type { Run, Delivery } from './types'

export interface ListSearch {
  q?: string
  page?: number
  size?: number
  repo?: string
  state?: string
  target?: string
  workflow?: string
  owner?: string
  mode?: string
  days?: number
  until?: string
}
export function listSearch(s: Record<string, unknown>): ListSearch {
  const text = (key: string) => (typeof s[key] === 'string' && s[key] ? s[key] : undefined)
  const positive = (v: unknown) =>
    Number.isSafeInteger(Number(v)) && Number(v) > 0 ? Number(v) : undefined
  return {
    q: typeof s.q === 'number' ? String(s.q) : text('q'),
    repo: text('repo'),
    state: text('state'),
    target: text('target'),
    workflow: text('workflow'),
    owner: text('owner'),
    mode: text('mode'),
    page: positive(s.page),
    size: [10, 20, 50, 100].includes(Number(s.size)) ? Number(s.size) : undefined,
    days: [1, 7, 30, 90].includes(Number(s.days)) ? Number(s.days) : undefined,
    until: text('until'),
  }
}
export type ListPath = '/runs' | '/deployments' | '/connections' | '/targets' | '/workflows'
export function useList(path: ListPath) {
  const filters = useSearch({ from: path })
  const navigate = useNavigate({ from: path })
  const size = filters.size ?? 20
  const page = filters.page ?? 1
  const change = (values: ListSearch, reset = false) => {
    void navigate({
      to: path,
      search: reset
        ? { size: filters.size }
        : { ...filters, page: undefined, until: undefined, ...values },
      replace: !values.page,
      resetScroll: !!values.page,
    })
  }
  return { filters, page, size, change, clear: () => change({}, true) }
}
export function slicePage<T>(items: T[], page: number, size: number) {
  const total = items.length
  const current = Math.min(page, Math.max(1, Math.ceil(total / size)))
  return { items: items.slice((current - 1) * size, current * size), total, page: current, size }
}
export type HistoryPage<T> = {
  items: T[]
  page: number
  size: number
  total: number
  until: string
  choices: string[]
}
export function useHistoryPage<P extends 'runs' | 'deployments'>(
  kind: P,
  filters: ListSearch,
  runID?: string,
) {
  const [term, setTerm] = useState(filters.q)
  useEffect(() => {
    const timer = setTimeout(() => setTerm(filters.q), 220)
    return () => clearTimeout(timer)
  }, [filters.q])
  const params = new URLSearchParams({
    page: String(filters.page ?? 1),
    size: String(filters.size ?? 20),
  })
  const { state, repo, workflow, days, target, until } = filters
  for (const [key, value] of Object.entries({
    state,
    repo,
    days,
    until,
    q: term?.trim(),
    target: kind === 'deployments' ? target : undefined,
    workflow: kind === 'runs' ? workflow : undefined,
    run_id: runID,
  })) {
    if (value !== undefined && value !== '') params.set(key, String(value))
  }
  const path = '/' + kind + '?' + params
  return useQuery({
    queryKey: [kind, 'history', path],
    queryFn: ({ signal }) =>
      request<HistoryPage<P extends 'runs' ? Run : Delivery>>(path, { signal }),
    enabled: term === filters.q,
    refetchInterval: (filters.page ?? 1) > 1 ? 15000 : 5000,
  })
}

declare module '@tanstack/react-router' {
  interface HistoryState {
    runList?: ListSearch
    releaseList?: ListSearch
  }
}
