import type { LogChunk, Step } from './types'
import { logText } from './model'

// Only use known command names for unnamed scripts. Arguments, environment
// assignments and arbitrary shell contents must not become UI labels.
const scripts: Record<string, string> = {
  'make generate': '生成代码',
  'make check': '执行检查',
  'make build': '构建项目',
  'make test': '运行测试',
  'make lint': '检查代码规范',
  'git diff': '检查文件差异',
  'go test': '运行 Go 测试',
  'go build': '构建 Go 项目',
  'go vet': '静态检查',
  'go mod': '管理 Go 依赖',
  'cargo test': '运行 Rust 测试',
  'cargo build': '构建 Rust 项目',
  'cargo check': '检查 Rust 代码',
  'npm ci': '安装依赖',
  'npm install': '安装依赖',
  'npm test': '运行测试',
  'npm run build': '构建项目',
  'pnpm install': '安装依赖',
  'pnpm build': '构建项目',
  'pnpm test': '运行测试',
  'docker build': '构建镜像',
  'docker push': '推送镜像',
  pytest: '运行 Python 测试',
  'uv sync': '同步依赖',
}
export function stepName(step: Step, index: number) {
  if (step.name && !/^__step_\d+$/.test(step.name)) return step.name
  if (step.checkout) return '检出代码'
  if (step.action?.uses) return step.action.uses
  if (step.id && !/^__step_\d+$/.test(step.id)) return step.id
  const command = step.run?.trim().split(/\s+/, 3) ?? []
  for (let n = command.length; n > 0; n--) {
    const key = command.slice(0, n).join(' ')
    if (Object.hasOwn(scripts, key)) return scripts[key] + ' · ' + key
  }
  return step.run ? '运行脚本 ' + (index + 1) : '步骤 ' + (index + 1)
}
export type LogKind = 'error' | 'warning' | 'command' | 'success' | 'notice' | 'plain'
export function logKind(line: string): LogKind {
  const text = line.trimStart().replace(/^(?:❓|🚧|⚙️?)\s*(?=::)/u, '')
  if (
    /^(?:❌|✖|##\[error\]|::error\b|--- FAIL:|error(?:\[|:|\s|$)|fail(?:ed|ure)?(?:\s|:|$)|fatal:|panic:|\[error\]|exitcode '\d+')/i.test(
      text,
    )
  )
    return 'error'
  if (/^(?:🚧|⚠|##\[warning\]|::warning\b|\[warn(?:ing)?\]|warn(?:ing)?\b|npm warn\b)/i.test(text))
    return 'warning'
  if (/^(?:\[command\]|\$ |\+ |⭐\s*Run\b)/.test(text)) return 'command'
  if (/^(?:✅|✓|🏁\s+Job succeeded|PASS\b|ok\s|success\b|--- PASS:)/i.test(text)) return 'success'
  if (/^(?:ℹ|::notice\b|##\[group\]|::group::|\[info\])/i.test(text)) return 'notice'
  return 'plain'
}
// The text retained for copying and searching always keeps the original prefix.
export function compactLine(text: string) {
  return text
    .replace(/^\s*(?:❓|🚧|⚙️?)\s*(?=::)/u, '')
    .replace(/^\s*❓\s+(?=(?:add|remove)-matcher\b)/u, '')
    .replace(/^\s*\[command\]\s*/, '$ ')
    .replace(/^\s*⭐\s*Run\s+/, '› ')
    .replace(/^\s*🐳\s+/, '')
    .replace(/^\s*✅\s*Success\s*-\s*/, '✓ ')
    .replace(/^\s*❌\s*Failure\s*-\s*/, '✗ ')
    .replace(/^::group::/, '▸ ')
    .replace(/^::endgroup::$/, '└ 分组结束')
    .replace(/^::warning::/, '警告  ')
    .replace(/^::error::/, '错误  ')
}
export type LogLine = { number: number; text: string; kind: LogKind }
export type LogBlock = { id: number; step: string; phase: string; lines: LogLine[] }

export function logBlocks(chunks: LogChunk[]): LogBlock[] {
  // A single write may straddle several 8 KiB chunks. Keep distinct visits
  // to a step separate so post actions don't move ahead of later steps.
  const blocks: LogBlock[] = []
  let number = 0
  for (let start = 0; start < chunks.length;) {
    const first = chunks[start]
    const step = first.step_id ?? ''
    let end = start + 1
    while (end < chunks.length && (chunks[end].step_id ?? '') === step) end++
    const text = logText(chunks.slice(start, end)).replace(/\r\n?/g, '\n')
    start = end
    if (!text) continue
    const rows = text.split('\n')
    if (rows.at(-1) === '') rows.pop()
    const lines = rows.map((text) => ({ number: ++number, text, kind: logKind(text) }))
    const lead = rows.find((row) => row.trim())?.trim() ?? ''
    const phase = /^⭐\s*Run (Post |Complete job)/.test(lead)
      ? '清理'
      : /^(?:Action source |Using verified preloaded Action |⭐\s*Run Pre )/.test(lead)
        ? '准备'
        : step
          ? '执行'
          : '系统'
    blocks.push({ id: first.seq, step, phase, lines })
  }
  return blocks
}
export const logPageSize = 1000
export function filterLogs(
  blocks: LogBlock[],
  step: string | undefined,
  query: string,
  compact: boolean,
  problems: boolean,
) {
  const needle = query.toLowerCase()
  const results: LogBlock[] = []
  let count = 0,
    hidden = 0,
    issues = 0
  for (const block of blocks) {
    if (step !== undefined && block.step !== step) continue
    const lines = block.lines.filter((l) => {
      if (compact && !l.text.trim()) {
        hidden++
        return false
      }
      if (needle && !l.text.toLowerCase().includes(needle)) return false
      const problem = l.kind === 'error' || l.kind === 'warning'
      if (problem) issues++
      return !problems || problem
    })
    if (lines.length) {
      results.push({ ...block, lines })
      count += lines.length
    }
  }
  return { results, count, hidden, issues }
}
export function logPage(results: LogBlock[], page: number) {
  const visible: LogBlock[] = []
  let offset = page * logPageSize,
    remaining = logPageSize
  for (const block of results) {
    if (offset >= block.lines.length) {
      offset -= block.lines.length
      continue
    }
    const lines = block.lines.slice(offset, offset + remaining)
    visible.push({ ...block, lines })
    offset = 0
    remaining -= lines.length
    if (!remaining) break
  }
  return visible
}
