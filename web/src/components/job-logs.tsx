import './job-logs.css'
import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowDownToLine,
  ArrowUpToLine,
  ChevronLeft,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  Copy,
  Download,
  Search,
  Terminal,
  WrapText,
  X,
  Maximize2,
  Minimize2,
  TriangleAlert,
} from 'lucide-react'
import { api, APIError } from '../lib/api'
import { isActive, mergeLogs } from '../lib/model'
import {
  compactLine,
  filterLogs,
  logBlocks,
  logPage,
  logPageSize,
  stepName,
  type LogBlock,
} from '../lib/logs'
import type { Job, LogChunk } from '../lib/types'
import { ErrorPanel, useToast } from './ui'
import JobProgress from './job-progress'

function useJobLogs(job: Job) {
  const [chunks, setChunks] = useState<LogChunk[]>([])
  const [error, setError] = useState<unknown>()
  const [expired, setExpired] = useState(Boolean(job.logs_expired))
  const [loading, setLoading] = useState(true)
  const current = useRef(job)
  useEffect(() => {
    current.current = job
  }, [job])
  useEffect(() => {
    if (job.logs_expired) return
    const controller = new AbortController()
    let accumulated: LogChunk[] = []
    let timer: ReturnType<typeof setTimeout> | undefined
    const pause = (ms: number) =>
      new Promise<void>((resolve) => {
        const finish = () => {
          clearTimeout(timer)
          controller.signal.removeEventListener('abort', finish)
          resolve()
        }
        timer = setTimeout(finish, ms)
        controller.signal.addEventListener('abort', finish, { once: true })
        if (controller.signal.aborted) finish()
      })
    async function read() {
      while (!controller.signal.aborted) {
        try {
          const batch = await api.logs(job.id, accumulated.at(-1)?.seq ?? 0, controller.signal)
          if (controller.signal.aborted) return
          if (batch.length) {
            accumulated = mergeLogs(accumulated, batch)
            setChunks(accumulated)
          }
          setLoading(false)
          setError(undefined)
          if (batch.length >= 256) continue
          if (!isActive(current.current.state) && batch.length === 0) return
        } catch (e) {
          if (controller.signal.aborted) return
          setLoading(false)
          if (e instanceof APIError && e.status === 410) {
            setExpired(true)
            return
          }
          setError(e)
          if (e instanceof APIError && e.status < 500) return
        }
        await pause(document.visibilityState === 'hidden' ? 10_000 : 1500)
      }
    }
    void read()
    return () => {
      controller.abort()
      clearTimeout(timer)
    }
  }, [job.id, job.logs_expired])
  return { chunks, loading, error, expired: expired || job.logs_expired }
}

function Highlight({ text, search }: { text: string; search: string }) {
  if (!search) return text
  const needle = search.toLowerCase(),
    haystack = text.toLowerCase()
  let start = 0
  const parts = []
  for (let at = haystack.indexOf(needle); at >= 0; at = haystack.indexOf(needle, start)) {
    parts.push(
      <Fragment key={at}>
        {text.slice(start, at)}
        <mark>{text.slice(at, at + needle.length)}</mark>
      </Fragment>,
    )
    start = at + needle.length
  }
  return (
    <>
      {parts}
      {text.slice(start)}
    </>
  )
}

export default function JobLogs({
  job,
  now,
  step,
  select,
}: {
  job: Job
  now: number
  step?: string
  select: (step?: string) => void
}) {
  const { chunks, error, loading, expired } = useJobLogs(job)
  const [search, setSearch] = useState('')
  const [problems, setProblems] = useState(false)
  const [compact, setCompact] = useState(true)
  const [wrap, setWrap] = useState(true)
  const [page, setPage] = useState(0)
  const [follow, setFollow] = useState(isActive(job.state) && step === undefined)
  const [folds, setFolds] = useState<Record<number, boolean>>({})
  const [focus, setFocus] = useState<number>()
  const [full, setFull] = useState(false)
  const toast = useToast()
  const panel = useRef<HTMLElement>(null)
  const viewer = useRef<HTMLDivElement>(null)
  const active = isActive(job.state)
  const blocks = useMemo(() => logBlocks(chunks), [chunks])
  const { count, results, issues, hidden } = useMemo(
    () => filterLogs(blocks, step, search, compact, problems),
    [blocks, step, search, compact, problems],
  )
  const hasSystem = blocks.some((b) => !b.step)
  const steps = job.plan.steps ?? []
  const names = new Map(steps.map((s, i) => [s.id, stepName(s, i)]))
  const label = (id: string) => (id === '' ? '系统日志' : (names.get(id) ?? '其他步骤'))
  const pages = Math.max(1, Math.ceil(count / logPageSize))
  const current = follow ? pages - 1 : Math.min(page, pages - 1)
  const visible = useMemo(() => logPage(results, current), [results, current])
  const filtering = !!search || problems
  const folded = (b: LogBlock) =>
    folds[b.id] ??
    (!active &&
      compact &&
      !filtering &&
      step === undefined &&
      (b.phase === '准备' ||
        b.phase === '清理' ||
        (!b.step && b.id === blocks[0]?.id && blocks.some((other) => !!other.step))) &&
      !b.lines.some((l) => l.kind === 'error' || l.kind === 'warning'))
  const allFolded = visible.length > 0 && visible.every(folded)
  const canRead = !expired && !loading && blocks.length > 0

  function stop() {
    if (follow) {
      setFollow(false)
      setPage(current)
    }
  }
  function reset() {
    setPage(0)
    setFocus(undefined)
    setFolds({})
    setFollow(false)
    if (viewer.current) viewer.current.scrollTop = 0
  }
  function choose(id?: string, message?: string, level?: string) {
    if (window.matchMedia('(max-width:1000px)').matches && !full)
      panel.current?.scrollIntoView({ block: 'start' })
    reset()
    select(id)
    setSearch('')
    setProblems(false)
    if (message && id) {
      const hits = blocks
        .filter((b) => b.step === id)
        .flatMap((b) => b.lines.filter((l) => l.kind === level && l.text.includes(message)))
      if (hits.length === 1) reveal(hits[0].number, id)
    }
  }
  function move(to: number) {
    reset()
    setPage(to)
  }
  function reveal(line: number, scope = step) {
    const unfiltered = filterLogs(blocks, scope, '', compact, false)
    let offset = 0
    for (const b of unfiltered.results) {
      const at = b.lines.findIndex((l) => l.number === line)
      if (at >= 0) {
        reset()
        setSearch('')
        setProblems(false)
        setFocus(line)
        setPage(Math.floor((offset + at) / logPageSize))
        setFolds({ [b.id]: false })
        return
      }
      offset += b.lines.length
    }
  }
  function bottom() {
    setPage(pages - 1)
    setFollow(active)
    setFocus(undefined)
    const last = results.at(-1)
    if (last) setFolds((prev) => ({ ...prev, [last.id]: false }))
    requestAnimationFrame(() => {
      if (viewer.current) viewer.current.scrollTop = viewer.current.scrollHeight
    })
  }
  useLayoutEffect(() => {
    const v = viewer.current
    if (!v) return
    if (follow) v.scrollTop = v.scrollHeight
    else if (focus) {
      const el = v.querySelector<HTMLElement>('[data-focus="true"]')
      if (el)
        v.scrollTop +=
          el.getBoundingClientRect().top - v.getBoundingClientRect().top - v.clientHeight / 3
    }
  }, [follow ? chunks : null, follow, focus, step, current])
  useEffect(() => {
    const change = () => setFull(document.fullscreenElement === panel.current)
    document.addEventListener('fullscreenchange', change)
    return () => document.removeEventListener('fullscreenchange', change)
  }, [])
  async function copy() {
    try {
      await navigator.clipboard.writeText(
        visible.flatMap((b) => b.lines.map((l) => l.text)).join('\n'),
      )
      toast('本页日志已复制，包含已折叠的内容')
    } catch {
      toast('无法访问剪贴板，请选择日志文本后复制')
    }
  }
  const empty = expired
    ? '日志已根据保留策略清理，任务结果仍保留。'
    : loading
      ? '正在读取日志…'
      : !blocks.length
        ? active
          ? '等待任务输出…'
          : '这个任务没有日志。'
        : filtering
          ? '没有匹配的日志'
          : hidden
            ? '此范围内只有空行。'
            : '该步骤没有记录日志。'
  return (
    <div className="job-detail-grid">
      <JobProgress job={job} now={now} step={step} select={choose} hasSystem={hasSystem} />
      <section className="log-section" ref={panel} aria-label="任务日志">
        <div className="log-toolbar">
          <div className="log-title">
            <Terminal size={17} />
            <strong>{step === undefined ? '执行日志' : label(step)}</strong>
            {active && <span className="log-live">实时</span>}
          </div>
          <div className="log-actions">
            <button
              aria-label="自动换行"
              title="自动换行"
              aria-pressed={wrap}
              onClick={() => setWrap(!wrap)}
            >
              <WrapText size={16} />
            </button>
            <button
              aria-label="复制本页日志"
              title="复制本页日志（含折叠内容）"
              onClick={() => void copy()}
              disabled={!canRead || !count}
            >
              <Copy size={15} />
            </button>
            {!expired && (
              <a
                href={'/api/jobs/' + encodeURIComponent(job.id) + '/logs/download'}
                download
                aria-label="下载完整日志"
                title="下载完整日志"
              >
                <Download size={15} />
                <span>下载</span>
              </a>
            )}
            {document.fullscreenEnabled && (
              <button
                aria-label={full ? '退出全屏' : '全屏查看日志'}
                title={full ? '退出全屏' : '全屏查看日志'}
                onClick={() =>
                  void (
                    full ? document.exitFullscreen() : panel.current?.requestFullscreen()
                  )?.catch(() => toast('浏览器暂时无法切换全屏'))
                }
              >
                {full ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
              </button>
            )}
          </div>
        </div>
        {!expired && (
          <div className="log-filters">
            <label className="log-search">
              <Search size={14} />
              <input
                aria-label="搜索日志"
                placeholder="搜索当前范围"
                value={search}
                onChange={(e) => {
                  reset()
                  setSearch(e.target.value)
                }}
              />
              {search && (
                <button
                  aria-label="清除日志搜索"
                  onClick={() => {
                    reset()
                    setSearch('')
                  }}
                >
                  <X size={14} />
                </button>
              )}
            </label>
            <select
              aria-label="筛选日志步骤"
              value={step ?? '*'}
              onChange={(e) => choose(e.target.value === '*' ? undefined : e.target.value)}
            >
              <option value="*">全部步骤</option>
              {steps.map((s, i) => (
                <option key={s.id} value={s.id}>
                  {i + 1}. {names.get(s.id)}
                </option>
              ))}
              {hasSystem && <option value="">系统日志</option>}
            </select>
            <button
              className="log-issues"
              aria-pressed={problems}
              title="仅按日志文本识别，不影响任务结果"
              onClick={() => {
                reset()
                setProblems(!problems)
              }}
            >
              <TriangleAlert size={14} />
              错误与警告 {issues}
            </button>
            <button
              aria-label={allFolded ? '展开本页' : '折叠本页'}
              title={allFolded ? '展开本页' : '折叠本页'}
              disabled={!count}
              onClick={() => {
                stop()
                setFolds({
                  ...folds,
                  ...Object.fromEntries(visible.map((b) => [b.id, !allFolded])),
                })
              }}
            >
              {allFolded ? <ChevronsUpDown size={16} /> : <ChevronsDownUp size={16} />}
            </button>
          </div>
        )}
        {error != null && <ErrorPanel error={error} />}
        {!canRead || !count ? (
          <div className="log-empty" role="status">
            <p>{empty}</p>
            {canRead && filtering ? (
              <button onClick={() => choose(step)}>清除日志筛选</button>
            ) : (
              step !== undefined &&
              !expired &&
              !loading && <button onClick={() => choose()}>查看全部日志</button>
            )}
          </div>
        ) : (
          <div
            ref={viewer}
            className={'log-viewer' + (wrap ? '' : ' no-wrap')}
            tabIndex={0}
            role="region"
            aria-label="日志内容"
            onScroll={(e) => {
              const el = e.currentTarget
              if (el.scrollTop + el.clientHeight < el.scrollHeight - 8) stop()
            }}
          >
            {visible.map((b) => {
              const closed = folded(b)
              return (
                <section className="log-block" key={b.id}>
                  <button
                    className="log-block-head"
                    aria-expanded={!closed}
                    onClick={() => {
                      stop()
                      setFolds({ ...folds, [b.id]: !closed })
                    }}
                  >
                    <span className="log-caret" aria-hidden="true" />
                    {b.phase !== '系统' && <span className="log-phase">{b.phase}</span>}
                    <strong>{label(b.step)}</strong>
                    <span>{b.lines.length} 行</span>
                  </button>
                  {!closed && (
                    <div className="log-body">
                      {b.lines.map((line) => (
                        <div
                          className={'log-line log-' + line.kind}
                          key={line.number}
                          data-focus={line.number === focus}
                        >
                          {filtering ? (
                            <button
                              className="line-number"
                              aria-label={'查看第 ' + line.number + ' 行上下文'}
                              title="查看上下文"
                              onClick={() => reveal(line.number)}
                            >
                              {line.number}
                            </button>
                          ) : (
                            <span className="line-number" aria-hidden="true">
                              {line.number}
                            </span>
                          )}
                          <span className="line-content">
                            {compact && !search ? (
                              compactLine(line.text)
                            ) : (
                              <Highlight text={line.text || ' '} search={search} />
                            )}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              )
            })}
          </div>
        )}
        {canRead && (
          <div className="log-footer">
            <span>
              {count.toLocaleString()} 行{filtering ? '匹配' : ''}
            </span>
            <label title="隐藏空行，简化执行器标记。关闭后显示原始文本。">
              <input
                type="checkbox"
                checked={compact}
                onChange={() => {
                  reset()
                  setCompact(!compact)
                }}
              />
              精简显示{compact && hidden > 0 ? ' · 省略 ' + hidden + ' 空行' : ''}
            </label>
            {filtering && <span className="log-tip">点击行号查看上下文</span>}
            <div className="log-actions">
              {pages > 1 && (
                <>
                  <button
                    aria-label="上一页日志"
                    disabled={current === 0}
                    onClick={() => move(current - 1)}
                  >
                    <ChevronLeft size={15} />
                  </button>
                  <span>
                    {current + 1} / {pages}
                  </span>
                  <button
                    aria-label="下一页日志"
                    disabled={current >= pages - 1}
                    onClick={() => move(current + 1)}
                  >
                    <ChevronRight size={15} />
                  </button>
                </>
              )}
              <button title="回到开头" aria-label="回到开头" onClick={() => move(0)}>
                <ArrowUpToLine size={14} />
              </button>
              <button
                aria-label={active ? '跟随输出' : '跳到末尾'}
                title={active ? '跟随输出' : '跳到末尾'}
                aria-pressed={active && follow}
                onClick={() => (active && follow ? stop() : bottom())}
              >
                <ArrowDownToLine size={14} />
                {active ? '跟随输出' : '末尾'}
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  )
}
