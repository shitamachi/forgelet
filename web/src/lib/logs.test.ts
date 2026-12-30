import { describe, expect, it } from 'vitest'
import { stepName, logBlocks, logKind, compactLine, filterLogs, logPage } from './logs'
import { parseInputs } from './model'

describe('step and log presentation', () => {
  it('prefers workflow names and suppresses shell arguments and generated IDs', () => {
    expect(stepName({ id: '__step_2', name: 'Build', run: 'make build' }, 1)).toEqual('Build')
    expect(stepName({ id: '__step_2', checkout: {} }, 1)).toEqual('检出代码')
    expect(stepName({ id: '__step_2', run: 'make check TOKEN=private' }, 1)).toEqual(
      '执行检查 · make check',
    )
    expect(stepName({ id: '__step_2', run: 'echo private' }, 1)).toEqual('运行脚本 2')
    expect(stepName({ id: '__step_2', run: 'constructor' }, 1)).toEqual('运行脚本 2')
  })
  it('joins split control sequences and lines before grouping adjacent writes', () => {
    const blocks = logBlocks([
      { seq: 1, step_id: '', data: 'boot\n' },
      { seq: 2, step_id: 'a', data: '\x1b[3' },
      { seq: 3, step_id: 'a', data: '2mPASS\x1b[0m\r\n\n' },
      { seq: 4, step_id: 'b', data: '[command]git diff' },
      { seq: 5, step_id: 'a', data: '⭐ Run Post actions/checkout\n🚧  ::warning::retry\n' },
    ])
    expect(blocks.map((b) => b.phase)).toEqual(['系统', '执行', '执行', '清理'])
    expect(blocks[1].lines[0]).toEqual({ number: 2, text: 'PASS', kind: 'success' })
    expect(filterLogs(blocks, 'a', '', true, false)).toMatchObject({
      hidden: 1,
      issues: 1,
      count: 3,
    })
    const found = filterLogs(blocks, undefined, 'RETRY', true, true)
    expect(found.results[0].lines[0].number).toBe(6)
    expect(filterLogs(blocks, '', '', false, false).count).toBe(1)
    expect(compactLine('  ❓  add-matcher config.json')).toBe('add-matcher config.json')
    expect(compactLine('[command]git diff')).toBe('$ git diff')
  })
  it.each([
    ['  🚧  ::warning::rate limited', 'warning'],
    ['❓  ::group::compile', 'notice'],
    ['--- FAIL: TestX', 'error'],
    ['❌ Failure', 'error'],
    ['  [command]git', 'command'],
    ['0 errors', 'plain'],
    ['ok  tests', 'success'],
  ])('classifies %s as %s', (line, kind) => expect(logKind(line)).toBe(kind))
  it('paginates across step boundaries without duplicating or renumbering', () => {
    const blocks = logBlocks([
      { seq: 1, step_id: 'a', data: 'row\n'.repeat(998) },
      { seq: 2, step_id: 'b', data: '\nrow\nrow\nrow\n' },
    ])
    const result = filterLogs(blocks, undefined, '', true, false)
    expect(result.count).toBe(1001)
    expect(logPage(result.results, 0)[1].lines.at(-1)?.number).toBe(1001)
    expect(logPage(result.results, 1)[0].lines.map((l) => l.number)).toEqual([1002])
  })
  it('validates manual inputs before requesting a run', () => {
    expect(parseInputs(' ')).toEqual({})
    expect(parseInputs('{"deploy":false}')).toEqual({ deploy: false })
    expect(() => parseInputs('bad')).toThrow('JSON')
    expect(() => parseInputs('[]')).toThrow('JSON')
  })
})
