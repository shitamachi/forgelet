import { expect, test } from '@playwright/test'
import { readFile } from 'node:fs/promises'

test.beforeEach(async ({ request }) => {
  await request.post('/__test/reset')
})

test('runner inventory shows live jobs and manages credentials and intake', async ({ page }) => {
  let registered = false
  let paused = false
  const token = 'frr_' + 'a'.repeat(64)
  await page.route('**/api/runner-pairings**', async (route) => {
    if (route.request().method() === 'GET') {
      await route.fulfill({
        json: registered
          ? []
          : [
              {
                id: 'test-pair',
                code: 'ABCD-1234',
                hostname: 'new-mac',
                expires_at: '2099-01-01T00:00:00Z',
              },
            ],
      })
    } else {
      expect(route.request().url()).toMatch(/test-pair\/approve$/)
      expect(route.request().postDataJSON()).toEqual({ name: 'new-mac' })
      registered = true
      await route.fulfill({ json: { name: 'new-mac' } })
    }
  })
  await page.route('**/api/runners**', async (route) => {
    const request = route.request()
    if (request.method() === 'GET') {
      await route.fulfill({
        json: [
          {
            name: 'lab-mac',
            status: 'busy',
            paused: false,
            run_id: 'run-success',
          },
          ...(registered
            ? [
                {
                  name: 'new-mac',
                  status: paused ? 'paused' : 'offline',
                  paused,
                },
              ]
            : []),
        ],
      })
    } else if (request.method() === 'PUT') {
      paused = request.postDataJSON().paused
      await route.fulfill({ json: { paused } })
    } else {
      expect(request.url()).toMatch(/new-mac\/rotate$/)
      await route.fulfill({ json: { name: 'new-mac', token } })
    }
  })
  await page.goto('/runners')
  await page.getByRole('button', { name: '设备管理' }).click()
  const busy = page.getByRole('article', { name: 'lab-mac' })
  await expect(busy.getByText('运行中')).toBeVisible()
  await expect(busy.getByRole('link', { name: '查看任务' })).toHaveAttribute(
    'href',
    '/runs/run-success',
  )
  await busy.getByRole('button', { name: '更多操作' }).click()
  await expect(busy.getByRole('menuitem', { name: '轮换凭据' })).toBeDisabled()
  await busy.getByRole('button', { name: '更多操作' }).click()
  await page.getByRole('button', { name: '批准', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('设备名称').fill('new-mac')
  await dialog.getByRole('button', { name: '批准', exact: true }).click()
  await expect(page.getByText('ABCD-1234')).toHaveCount(0)
  const row = page.getByRole('article', { name: 'new-mac' })
  await expect(row.getByText('离线')).toBeVisible()
  await row.getByRole('button', { name: '暂停调度', exact: true }).click()
  await dialog.getByRole('button', { name: '暂停调度', exact: true }).click()
  await expect(row.getByRole('button', { name: '恢复调度', exact: true })).toBeVisible()
  await row.getByRole('button', { name: '更多操作' }).click()
  await row.getByRole('menuitem', { name: '轮换凭据' }).click()
  await dialog.getByRole('button', { name: '轮换凭据' }).click()
  await expect(dialog.getByLabel('仅显示一次')).toHaveValue(token)
  await dialog.getByRole('button', { name: '关闭', exact: true }).click()
  await expect(page.getByLabel('仅显示一次')).toHaveCount(0)
  await page.setViewportSize({ width: 390, height: 844 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})

test('overview, URL filters, deep-link refresh and responsive navigation', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/')
  await expect(page.getByRole('heading', { name: '工作台', exact: true })).toBeVisible()
  await page.getByRole('navigation').getByRole('link', { name: '运行记录' }).click()
  await page.getByLabel('筛选状态').selectOption('failure')
  await page.getByLabel('搜索运行').fill('health-check')
  await expect(page.locator('tbody tr')).toHaveCount(1)
  await expect(page).toHaveURL(/state=failure/)
  await page.reload()
  await expect(page.getByLabel('搜索运行')).toHaveValue('health-check')
  await expect(page.locator('tbody tr')).toHaveCount(1)
  await page.getByLabel('搜索运行').fill('nonexistent')
  await expect(page.getByText('没有匹配的运行')).toBeVisible()
  await page.getByRole('button', { name: '清除筛选' }).click()
  await expect(page.locator('tbody tr')).toHaveCount(6)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.getByRole('button', { name: '打开导航' }).click()
  await page.getByRole('navigation').getByRole('link', { name: '系统', exact: true }).click()
  await expect(page.getByRole('heading', { name: '数据盘保护' })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  expect(errors).toEqual([])
})

test('job graph, cursor log pages, text safety, filtering, downloads and expiration', async ({
  page,
}) => {
  await page.goto('/runs/run-success?job=run-success-test')
  await expect(page.getByRole('button', { name: /^test 成功/ })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  await expect(page.getByLabel('日志内容')).toContainText('PASS · 260 chunks persisted')
  await expect(page.getByLabel('日志内容')).toContainText(
    '<svg onload=alert(1)>literal log text</svg>',
  )
  expect(await page.getByLabel('日志内容').locator('svg').count()).toBe(0)
  await page.getByLabel('搜索日志').fill('package_255')
  await expect(page.locator('.log-line')).toHaveCount(1)
  await page.getByLabel('搜索日志').fill('')
  await page.getByLabel('筛选日志步骤').selectOption('checkout')
  await expect(page.getByLabel('日志内容')).not.toContainText('PASS')
  const downloadPromise = page.waitForEvent('download')
  await page.getByRole('link', { name: '下载完整日志' }).click()
  const download = await downloadPromise
  expect(await readFile((await download.path())!, 'utf8')).toContain('260 chunks persisted')
  const artifactPromise = page.waitForEvent('download')
  await page.getByRole('link', { name: /test-report/ }).click()
  expect((await artifactPromise).suggestedFilename()).toBe('test-report.tar')
  await page.goto('/runs/run-expired')
  await expect(page.getByText('日志已根据保留策略清理，任务结果仍保留。')).toBeVisible()
})

test('cancel, rerun and validated manual dispatch have durable visible outcomes', async ({
  page,
  request,
}) => {
  await page.goto('/runs/run-live')
  await page.getByRole('button', { name: '取消运行', exact: true }).click()
  await page.getByRole('dialog').getByRole('button', { name: '确认取消运行' }).click()
  await expect(page.getByRole('button', { name: '重新运行', exact: true })).toBeVisible()
  await page.getByRole('button', { name: '重新运行', exact: true }).click()
  await page.getByRole('button', { name: '确认重新运行' }).click()
  await expect(page).toHaveURL(/\/runs\/rerun-/)
  await page.goto('/runs/new')
  await expect(page.getByLabel('Commit')).toHaveValue('f83d205c4141b9d3a514677bf103d81f5ec192f1')
  await page.getByLabel('Inputs（JSON）').fill('[]')
  await page.getByRole('button', { name: '创建运行', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('Inputs 必须是 JSON 对象')
  await page.getByLabel('Inputs（JSON）').fill('{"environment":"test"}')
  await page.getByRole('button', { name: '创建运行', exact: true }).click()
  await expect(page).toHaveURL(/\/runs\/manual-/)
  const state = await (await request.get('/__test/state')).json()
  expect(
    state.calls.filter(
      (c: { method: string; path: string }) => c.method === 'POST' && c.path === '/api/runs',
    ),
  ).toHaveLength(1)
  expect(
    state.calls.find(
      (c: { method: string; path: string }) => c.method === 'POST' && c.path === '/api/runs',
    ).body.inputs,
  ).toEqual({ environment: 'test' })
})

test('manual run reads branches, dated commits and workflows from the repository', async ({
  page,
}) => {
  await page.goto('/runs/new')
  const mainSHA = 'f83d205c4141b9d3a514677bf103d81f5ec192f1'
  await expect(page.getByLabel('Git ref')).toHaveValue('refs/heads/main')
  await expect(page.getByLabel('Commit')).toHaveValue(mainSHA)
  await expect(page.getByLabel('Commit').locator('option:checked')).toContainText(
    /\d{2}\/\d{2} \d{2}:\d{2} · f83d205c/,
  )
  await expect(page.getByLabel('工作流路径')).toHaveValue('.github/workflows/ci.yml')
  await expect(page.getByLabel('工作流 YAML', { exact: true })).toHaveValue(/git-verified/)
  await page.getByLabel('Git ref').selectOption('refs/heads/feat/health-check')
  await expect(page.getByLabel('Commit')).toHaveValue('e'.repeat(40))
  await expect(page.getByLabel('Commit').locator('option:checked')).toContainText(
    /\d{2}\/\d{2} \d{2}:\d{2} · eeeeeeee/,
  )
  await expect(page.getByLabel('工作流路径')).toHaveValue('.github/workflows/health.yml')
  await expect(page.getByLabel('工作流 YAML', { exact: true })).toHaveValue(/health-verified/)
  await expect(page.getByLabel('触发类型')).toHaveValue('push')
  await page.getByRole('button', { name: /填入最近一次/ }).click()
  await expect(page.getByLabel('Git ref')).toHaveValue('refs/heads/main')
  await expect(page.getByLabel('Commit')).toHaveValue(mainSHA)
  await expect(page.getByLabel('工作流路径')).toHaveValue('.github/workflows/ci.yml')
  await expect(page.getByLabel('工作流 YAML', { exact: true })).toHaveValue(/git-verified/)
})

test('manual run warns when workflow triggers exclude the selected ref', async ({ page }) => {
  await page.goto('/runs/new')
  await expect(page.getByLabel('工作流路径')).toHaveValue('.github/workflows/ci.yml')
  await expect(page.getByLabel('触发类型')).toHaveValue('workflow_dispatch')
  await page.getByLabel('工作流路径').selectOption('.github/workflows/main-excluded.yml')
  await expect(
    page.getByRole('status').filter({ hasText: '当前工作流与触发条件不匹配' }),
  ).toBeVisible()
  const create = page.getByRole('button', { name: '创建运行', exact: true })
  await expect(create).toBeDisabled()
  await page
    .getByLabel('工作流 YAML', { exact: true })
    .fill(
      'name: Manual override\non: workflow_dispatch\njobs:\n  check:\n    runs-on: homelab\n    steps:\n      - run: echo edited\n',
    )
  await expect(create).toBeEnabled()
})

test('variables and write-only secrets can be added, edited and removed', async ({ page }) => {
  await page.goto('/repositories')
  await page.getByRole('button', { name: '新增变量' }).click()
  await page.getByRole('dialog').getByLabel('名称').fill('WEB_TEST')
  await page.getByRole('dialog').getByLabel('值', { exact: true }).fill('first')
  await page.getByRole('dialog').getByRole('button', { name: '保存', exact: true }).click()
  await expect(page.getByRole('row', { name: /WEB_TEST first/ })).toBeVisible()
  await page.getByLabel('编辑变量 WEB_TEST').click()
  await page.getByRole('dialog').getByLabel('值', { exact: true }).fill('updated')
  await page.getByRole('dialog').getByRole('button', { name: '保存', exact: true }).click()
  await expect(page.getByRole('row', { name: /WEB_TEST updated/ })).toBeVisible()
  await page.getByLabel('删除变量 WEB_TEST').click()
  await page.getByRole('button', { name: '确认删除' }).click()
  await expect(page.getByText('WEB_TEST', { exact: true })).toHaveCount(0)
  await page.getByRole('button', { name: '新增密钥', exact: true }).click()
  await page.getByRole('dialog').getByLabel('名称').fill('TEST_SECRET')
  await page.getByLabel('新密钥值').fill('never-return-this-secret')
  await page.getByRole('dialog').getByRole('button', { name: '保存', exact: true }).click()
  await expect(page.getByRole('row', { name: /TEST_SECRET 已加密/ })).toBeVisible()
  await expect(page.getByText('never-return-this-secret')).toHaveCount(0)
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.getByLabel('复制引用 TEST_SECRET').click()
  await expect
    .poll(() => page.evaluate(() => navigator.clipboard.readText()))
    .toBe('${{ secrets.TEST_SECRET }}')
  await page.getByLabel('删除密钥 TEST_SECRET').click()
  await page.getByRole('button', { name: '确认删除' }).click()
  await expect(page.getByText('TEST_SECRET', { exact: true })).toHaveCount(0)
})

test('artifacts refresh when a fast running job becomes terminal', async ({ page, request }) => {
  await page.goto('/runs/run-live')
  await expect(page.getByText('没有可下载的产物，或产物已过期。')).toBeVisible()
  const state = await (await request.get('/__test/state')).json()
  const run = state.runs.find((r: { id: string }) => r.id === 'run-live')
  run.state = 'success'
  for (const job of run.jobs) job.state = 'success'
  await request.post('/__test/state', { data: { runs: state.runs } })
  await expect(page.getByRole('link', { name: /test-report/ })).toBeVisible()
})

test('rollback conflicts stay in the dialog, successful retry links to the new delivery', async ({
  page,
  request,
}) => {
  await request.post('/__test/state', {
    data: {
      errors: {
        'POST /api/deployments/delivery-current/rollback': {
          status: 409,
          body: 'GitOps branch changed',
        },
      },
    },
  })
  await page.goto('/deployments/delivery-current')
  await expect(page.getByText('应用就绪', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: '回滚到上一版本' }).click()
  await page.getByRole('button', { name: '创建回滚发布', exact: true }).click()
  await expect(page.getByRole('dialog').getByRole('alert')).toContainText('GitOps branch changed')
  await expect(page).toHaveURL(/delivery-current$/)
  await request.post('/__test/state', { data: { errors: {} } })
  await page.getByRole('button', { name: '创建回滚发布', exact: true }).click()
  await expect(page).toHaveURL(/rollback-1$/)
  await expect(page.getByRole('heading', { name: 'homelab / 回滚' })).toBeVisible()
})

test('disk pause, maintenance, backup and missing-record errors', async ({ page, request }) => {
  const state = await (await request.get('/__test/state')).json()
  state.status.disk.paused = true
  state.status.disk.available_bytes = 100 * 1024 ** 2
  state.status.disk.reason = 'low_space'
  await request.post('/__test/state', { data: { status: state.status } })
  await page.goto('/system')
  await expect(page.locator('.disk-banner')).toBeVisible()
  await page.getByRole('button', { name: '创建数据库备份', exact: true }).click()
  await page.getByRole('button', { name: '创建备份', exact: true }).click()
  await expect(page.getByText('/data/backups/backup-fixture.db')).toBeVisible()
  await page.getByRole('button', { name: '清理过期数据', exact: true }).click()
  await page.getByRole('button', { name: '执行清理', exact: true }).click()
  await expect(page.getByText('清理完成', { exact: true })).toBeVisible()
  await page.goto('/runs/missing')
  await expect(page.getByRole('alert').filter({ hasText: '记录不存在' })).toBeVisible()
  await request.post('/__test/state', {
    data: { errors: { 'GET /api/runs': { status: 503, body: 'SQLite unavailable' } } },
  })
  await page.goto('/runs')
  await expect(page.getByRole('alert').filter({ hasText: 'SQLite unavailable' })).toBeVisible()
  await request.post('/__test/state', { data: { errors: {} } })
  await page.getByRole('button', { name: '重试' }).click()
  await expect(page.locator('tbody tr')).toHaveCount(6)
})

test('repository onboarding, workflow editing/dispatch and target forms persist their changes', async ({
  page,
  request,
}) => {
  await page.goto('/connections')
  await page.getByRole('button', { name: '手动登记（高级）' }).click()
  await page.getByLabel('仓库全名').fill('test/new-repo')
  await page.getByRole('dialog').getByLabel('Installation ID', { exact: true }).fill('42')
  await page.getByRole('button', { name: '保存配置', exact: true }).click()
  await expect(page.getByRole('article', { name: 'test/new-repo', exact: true })).toBeVisible()
  await page
    .getByRole('article', { name: 'test/new-repo', exact: true })
    .getByLabel('管理 test/new-repo')
    .click()
  await page.getByRole('button', { name: '检查接入', exact: true }).click()
  await page.getByRole('dialog').getByLabel('Commit SHA').fill('a'.repeat(40))
  await page.getByRole('button', { name: '检查访问', exact: true }).click()
  await expect(page.getByRole('status').filter({ hasText: '接入检查通过' })).toBeVisible()
  await page.getByRole('button', { name: '关闭对话框' }).click()
  await page.goto('/workflows')
  await page.getByRole('button', { name: '新增工作流' }).click()
  await page.getByRole('dialog').getByLabel('仓库', { exact: true }).selectOption('test/new-repo')
  await page.getByRole('dialog').getByLabel('工作流来源', { exact: true }).selectOption('managed')
  await page.getByRole('button', { name: '填入示例' }).click()
  await page.getByLabel('镜像分组', { exact: true }).fill('node, build')
  await page.getByRole('button', { name: '保存配置', exact: true }).click()
  await expect(page.getByRole('row', { name: /test\/new-repo.*Forgelet 托管 YAML/ })).toBeVisible()
  await page.reload()
  await page
    .getByRole('row', { name: /test\/new-repo/ })
    .getByRole('button', { name: '运行', exact: true })
    .click()
  await page.getByRole('dialog').getByLabel('Commit SHA').fill('a'.repeat(40))
  await page.getByRole('dialog').getByRole('button', { name: '创建运行', exact: true }).click()
  await expect(page).toHaveURL(/\/runs\/manual-/)
  await page.goto('/targets')
  await page.getByLabel('编辑 homelab', { exact: true }).click()
  await page.getByLabel('目标名称', { exact: true }).fill('edited-target')
  await page.getByLabel('工作流成功后自动发布', { exact: true }).check()
  await page.getByLabel('发布工作流路径', { exact: true }).fill('.github/workflows/ci.yml')
  await page.getByLabel('镜像任务 ID', { exact: true }).fill('publish')
  await page.getByLabel('发布执行环境', { exact: true }).fill('homelab')
  await page.getByRole('button', { name: '保存配置', exact: true }).click()
  await expect(page.getByText('edited-target', { exact: true })).toBeVisible()
  await page.reload()
  await page.getByLabel('编辑 edited-target', { exact: true }).click()
  await expect(page.getByLabel('工作流成功后自动发布', { exact: true })).toBeChecked()
  await expect(page.getByLabel('镜像任务 ID', { exact: true })).toHaveValue('publish')
  await page.getByLabel('目标名称', { exact: true }).fill('edited-target')
  await page.getByRole('button', { name: '保存配置', exact: true }).click()
  const savedTarget = (await (await request.get('/__test/state')).json()).management.targets[0]
  expect(savedTarget.on_success).toEqual({
    workflow_path: '.github/workflows/ci.yml',
    job: 'publish',
    profile: 'homelab',
  })
  await page.getByLabel('删除 edited-target', { exact: true }).click()
  await page.getByRole('button', { name: '确认删除配置' }).click()
  await expect(page.getByText('edited-target', { exact: true })).toHaveCount(0)
  const state = await (await request.get('/__test/state')).json()
  expect(state.management.workflows[0].source).toContain('workflow-ready')
  expect(state.management.targets).toEqual([])
})

test('configuration conflict keeps unsaved edits visible until explicitly reloaded', async ({
  page,
  request,
}) => {
  await page.goto('/connections')
  await page.getByLabel('管理 homelab/gateway', { exact: true }).click()
  await page.getByRole('button', { name: '编辑仓库配置', exact: true }).click()
  await page.getByLabel('仓库全名').fill('homelab/changed')
  await request.post('/__test/state', {
    data: {
      errors: {
        'PUT /api/management': { status: 409, body: 'configuration changed; reload before saving' },
      },
    },
  })
  await page.getByRole('button', { name: '保存配置', exact: true }).click()
  await expect(page.getByRole('dialog').getByRole('alert')).toContainText('configuration changed')
  await expect(page.getByLabel('仓库全名')).toHaveValue('homelab/changed')
  await page.getByRole('button', { name: '返回', exact: true }).click()
  await page.getByRole('button', { name: '重新加载', exact: true }).click()
  await expect(page.getByText('homelab/gateway', { exact: true })).toBeVisible()
})

test('GitHub authorization discovery enables a selected repository and runs its checked SHA', async ({
  page,
  request,
}) => {
  await page.goto('/connections?installation_id=999&setup_action=install')
  await page.getByRole('button', { name: '添加仓库', exact: true }).first().click()
  const onboarding = page.getByRole('dialog', { name: '添加 GitHub 仓库' })
  await page.getByLabel('搜索 GitHub 仓库').fill('missing')
  await expect(onboarding.getByText('team/new-project', { exact: true })).toHaveCount(0)
  await page.getByLabel('搜索 GitHub 仓库').fill('new-project')
  await onboarding.getByRole('button', { name: '选择仓库', exact: true }).click()
  await onboarding.getByRole('button', { name: '启用仓库', exact: true }).click()
  await page.getByRole('button', { name: '检查默认分支工作流', exact: true }).click()
  await expect(page.getByRole('dialog')).toContainText('b'.repeat(40))
  const bad = page.locator('article').filter({ hasText: '.github/workflows/unsupported.yml' })
  await expect(bad).toContainText('unknown execution profile')
  await expect(bad.getByRole('button')).toBeDisabled()
  await page
    .locator('article')
    .filter({ hasText: '.github/workflows/ci.yml' })
    .getByRole('button')
    .click()
  await expect(page).toHaveURL(/\/runs\/onboarding-run$/)
  const state = await (await request.get('/__test/state')).json()
  const call = state.calls.find((c: { path: string }) => c.path === '/api/github/run')
  expect(call.body).toMatchObject({
    repository_id: 123,
    sha: 'b'.repeat(40),
    ref: 'refs/heads/main',
  })
  expect(
    state.calls.find((c: { path: string }) => c.path === '/api/github/enable').body,
  ).not.toHaveProperty('installation_id')
})

test('administrator login, account security and GitHub account repositories', async ({
  page,
  request,
}) => {
  await request.post('/__test/state', {
    data: {
      auth: { mode: 'session', github_enabled: true, user: null },
      linkedGitHub: { github_id: 1234, github_login: 'owner' },
    },
  })
  await page.goto('/connections')
  await expect(page.getByRole('heading', { name: '登录你的 Homelab', exact: true })).toBeVisible()
  await expect(page.getByRole('navigation', { name: '主导航' })).toHaveCount(0)
  await page.getByLabel('密码', { exact: true }).fill('wrong')
  await page.getByRole('button', { name: '登录', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('用户名或密码不正确')
  await page.getByLabel('密码', { exact: true }).fill('fixture-admin-password')
  await page.getByRole('button', { name: '登录', exact: true }).click()
  await expect(page.getByRole('heading', { name: '仓库接入', exact: true })).toBeVisible()
  await page.getByRole('button', { name: '添加仓库', exact: true }).first().click()
  await page.getByLabel('搜索 GitHub 仓库').fill('new-project')
  await page.getByRole('button', { name: '选择仓库', exact: true }).click()
  await page
    .getByRole('dialog', { name: '添加 GitHub 仓库' })
    .getByRole('button', { name: '启用仓库', exact: true })
    .click()
  await expect(page.getByRole('dialog', { name: '检查并运行工作流' })).toBeVisible()
  await page.getByRole('button', { name: '关闭对话框' }).click()
  const calls = (await (await request.get('/__test/state')).json()).calls
  expect(calls.some((call: { path: string }) => call.path === '/api/github/user/enable')).toBe(true)
  await page
    .getByRole('navigation', { name: '主导航' })
    .getByRole('link', { name: '账号', exact: true })
    .click()
  await expect(page.getByText('已关联 @owner')).toBeVisible()
  await page.getByLabel('当前密码', { exact: true }).fill('fixture-admin-password')
  await page.getByLabel('新密码', { exact: true }).fill('updated-fixture-password')
  await page.getByLabel('确认新密码', { exact: true }).fill('updated-fixture-password')
  await page.getByRole('button', { name: '更新密码', exact: true }).click()
  await expect(page.getByRole('status').filter({ hasText: '密码已更新' })).toBeVisible()
  await page.getByRole('button', { name: '退出登录', exact: true }).click()
  await expect(page.getByRole('heading', { name: '登录你的 Homelab', exact: true })).toBeVisible()
  expect(await page.evaluate(() => Object.keys(localStorage))).toEqual([])
})

test('adding a repository lists the account by default, filters and preserves GitHub consent across reload', async ({
  page,
  request,
}) => {
  await request.post('/__test/state', {
    data: {
      auth: {
        mode: 'session',
        github_enabled: true,
        user: { id: 1, username: 'admin', github_id: 1234, github_login: 'owner' },
      },
      githubNeedsAuthorization: true,
    },
  })
  await page.goto('/connections')
  await expect(page.getByRole('region', { name: '已接入仓库' })).toBeVisible()
  await expect(page.getByText('team/new-project', { exact: true })).toHaveCount(0)
  let state = await (await request.get('/__test/state')).json()
  expect(
    state.calls.some((c: { path: string }) => c.path === '/api/github/user/repositories'),
  ).toBe(false)
  await page.getByRole('button', { name: '添加仓库', exact: true }).click()
  const picker = page.getByRole('dialog', { name: '添加 GitHub 仓库' })
  await expect(picker.getByRole('listitem')).toHaveCount(1)
  await expect(picker.getByText('team/new-project', { exact: true })).toBeVisible()
  await page.getByLabel('搜索 GitHub 仓库').fill('new-project')
  await page.getByRole('button', { name: '选择仓库', exact: true }).click()
  await page.getByRole('button', { name: '启用仓库', exact: true }).click()
  await expect(page.getByRole('status').filter({ hasText: '等待 GitHub 授权' })).toBeVisible()
  await expect(page.getByRole('link', { name: '前往 GitHub 授权' })).toHaveAttribute(
    'href',
    'https://github.com/organizations/team/settings/installations/12',
  )
  state = await (await request.get('/__test/state')).json()
  expect(
    state.management.repositories.some((r: { name: string }) => r.name === 'team/new-project'),
  ).toBe(false)
  await page.reload()
  await expect(page.getByRole('dialog', { name: '添加 GitHub 仓库' })).toContainText(
    'team/new-project',
  )
  await page.getByRole('button', { name: '启用仓库', exact: true }).click()
  await expect(page.getByRole('status').filter({ hasText: '等待 GitHub 授权' })).toBeVisible()
  await request.post('/__test/state', { data: { githubConsent: true } })
  await page.getByRole('button', { name: '检查授权并启用', exact: true }).click()
  await expect(page.getByRole('dialog', { name: '检查并运行工作流' })).toBeVisible()
  await page.getByRole('button', { name: '关闭对话框', exact: true }).click()
  const row = page.getByRole('article', { name: 'team/new-project', exact: true })
  await expect(row).toContainText('CI 已启用')
  await expect(row).toContainText('授权正常')
  await page.getByLabel('管理 team/new-project').click()
  await page.getByRole('button', { name: '停用 CI', exact: true }).click()
  await expect(row).toContainText('CI 已停用')
  await page.getByLabel('筛选接入状态').selectOption('paused')
  await expect(page.getByRole('article')).toHaveCount(1)
  await page.getByRole('button', { name: '添加仓库', exact: true }).click()
  await page.getByRole('button', { name: '关闭对话框', exact: true }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

test('repository picker pages through a large account and handles missing access without misleading CI status', async ({
  page,
  request,
}) => {
  const repositories = Array.from({ length: 50 }, (_, i) => ({
    id: 500 + i,
    full_name: `owner/app-${String(i).padStart(2, '0')}`,
    installation_id: 0,
    default_branch: 'main',
    private: true,
    archived: false,
    disabled: false,
    owner: { login: 'owner' },
    permissions: { admin: i !== 0 },
  }))
  await request.post('/__test/state', {
    data: {
      auth: {
        mode: 'session',
        github_enabled: true,
        user: { id: 1, username: 'admin', github_id: 1234, github_login: 'owner' },
      },
      githubUserRepositories: repositories,
    },
  })
  await page.goto('/connections')
  await page.getByRole('button', { name: '添加仓库', exact: true }).click()
  const picker = page.getByRole('dialog', { name: '添加 GitHub 仓库' })
  const results = picker.getByRole('list')
  await expect(results.getByRole('listitem')).toHaveCount(10)
  await expect(picker.getByRole('button', { name: '需要管理员权限', exact: true })).toBeDisabled()
  for (const [width, height] of [
    [1280, 720],
    [390, 844],
    [844, 390],
  ]) {
    await page.setViewportSize({ width, height })
    expect(
      await picker.evaluate(
        (el) =>
          [el, ...el.querySelectorAll('*')].filter(
            (n) =>
              ['auto', 'scroll'].includes(getComputedStyle(n).overflowY) &&
              n.scrollHeight > n.clientHeight + 1,
          ).length,
      ),
    ).toBe(1)
    await expect(picker.getByLabel('GitHub 仓库下一页')).toBeInViewport()
  }
  await page.setViewportSize({ width: 1280, height: 820 })
  await picker.getByLabel('GitHub 仓库下一页').click()
  await expect(results.getByText('owner/app-10')).toBeVisible()
  await picker.getByLabel('GitHub 仓库跳转页码').fill('5')
  await picker.getByLabel('GitHub 仓库跳转页码').press('Enter')
  await expect(results.getByText('owner/app-49')).toBeVisible()
  await results.getByRole('button', { name: '选择仓库' }).first().click()
  await picker.getByRole('button', { name: '重新选择仓库' }).click()
  await expect(results.getByText('owner/app-40')).toBeVisible()
  await picker.getByLabel('筛选仓库可见性').selectOption('public')
  await expect(picker.getByText('没有找到匹配仓库')).toBeVisible()
  await picker.getByRole('button', { name: '清除筛选' }).click()
  await page.getByLabel('搜索 GitHub 仓库').fill('app-49')
  await expect(results.getByRole('listitem')).toHaveCount(1)
  await expect(picker.getByText('owner/app-49', { exact: true })).toBeVisible()
  await expect(picker.getByLabel('GitHub 仓库下一页')).toBeDisabled()
  await page.getByRole('button', { name: '关闭对话框', exact: true }).click()
  await request.post('/__test/state', {
    data: {
      errors: { 'GET /api/github/connection': { status: 502, body: 'unavailable' } },
      githubAuthorization: {
        snapshot: {
          checked_at: '2026-10-29T04:00:00Z',
          pending: true,
          error: '同步失败，保留最近成功结果。',
        },
        repositories: { 'homelab/gateway': { state: 'authorized' } },
      },
    },
  })
  await page.getByRole('button', { name: '重新加载', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('已保存的仓库和启用设置保留')
  await expect(page.getByRole('article', { name: 'homelab/gateway', exact: true })).toContainText(
    '授权正常',
  )
  await expect(page.getByText(/最近成功同步/)).toContainText('同步失败')
  await page.setViewportSize({ width: 390, height: 844 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})

test('failed Checks delivery remains distinct from execution and can be retried', async ({
  page,
  request,
}) => {
  await page.route('**/api/runs/run-success', async (route) => {
    const response = await route.fetch()
    const record = await response.json()
    const state = await (await request.get('/__test/state')).json()
    if (
      !state.calls.some((c: { path: string }) => c.path === '/api/runs/run-success/checks/retry')
    ) {
      record.jobs[0].check_error = 'retry limit reached; GitHub Checks delivery paused: offline'
    }
    await route.fulfill({ response, json: record })
  })
  await page.goto('/runs/run-success')
  await expect(
    page.getByRole('status').filter({ hasText: 'GitHub 尚未收到检查结果' }),
  ).toBeVisible()
  await page.getByRole('button', { name: '重新同步检查结果' }).click()
  await expect(page.getByRole('button', { name: '重新同步检查结果' })).toHaveCount(0)
  const state = await (await request.get('/__test/state')).json()
  expect(state.runs.find((r: { id: string }) => r.id === 'run-success').state).toBe('success')
})

test('live phases, ticking step time, safe annotations and final authority', async ({
  page,
  request,
}) => {
  const state = await (await request.get('/__test/state')).json()
  const run = state.runs.find((r: { id: string }) => r.id === 'run-live')
  const job = run.jobs.find((j: { plan: { key: string } }) => j.plan.key === 'test')
  const now = Date.now(),
    at = (seconds: number) => new Date(now - seconds * 1000).toISOString()
  run.created_at = at(240)
  job.created_at = at(240)
  job.reserved_at = at(210)
  job.claimed_at = at(180)
  job.progress = {
    seq: 7,
    phase: 'executing',
    last_at: at(1),
    phases: [
      { name: 'preparing', started_at: at(180), finished_at: at(170) },
      { name: 'executing', started_at: at(170) },
    ],
    steps: [
      { id: 'checkout', state: 'success', started_at: at(170), finished_at: at(150) },
      { id: 'test', state: 'running', started_at: at(150) },
    ],
    annotations: [
      {
        step_id: 'test',
        level: 'warning',
        at: at(100),
        message: '<img src=x onerror=alert(1)> 上传没有被远端接受',
      },
    ],
  }
  await request.post('/__test/state', { data: state })
  await page.goto('/runs/run-live?job=' + job.id)
  await expect(page.getByLabel('执行时间线')).toContainText('正在执行步骤')
  await expect(page.getByLabel('执行时间线')).toContainText('镜像与工具准备')
  const step = page.locator('.steps li').filter({ hasText: 'Run tests' })
  await expect(step).toContainText('运行中')
  const initial = await step.locator('.step-elapsed').innerText()
  await expect.poll(() => step.locator('.step-elapsed').innerText()).not.toBe(initial)
  await expect(page.locator('.execution-annotations')).toContainText(
    job.progress.annotations[0].message,
  )
  expect(await page.locator('.execution-annotations img').count()).toBe(0)
  await page.screenshot({ path: '/tmp/forgelet-progress-desktop.png', fullPage: true })
  await page.setViewportSize({ width: 390, height: 844 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await page.screenshot({ path: '/tmp/forgelet-progress-mobile.png', fullPage: true })
  run.state = 'failure'
  job.state = 'failure'
  job.updated_at = at(0)
  job.result = {
    state: 'failure',
    last_log_seq: 0,
    steps: [
      { id: 'checkout', state: 'success', exit_code: 0 },
      { id: 'test', state: 'failure', exit_code: 1 },
    ],
  }
  await request.post('/__test/state', { data: state })
  await page.reload()
  await expect(page.getByLabel('执行时间线')).toContainText('执行已结束')
  await expect(page.locator('.steps li').filter({ hasText: 'Run tests' })).toContainText('失败')
})

test('repository authorization keeps local enable state and recovers after refresh', async ({
  page,
  request,
}) => {
  const checked = '2026-10-29T04:00:00Z'
  await request.post('/__test/state', {
    data: {
      githubAuthorization: {
        snapshot: {
          checked_at: checked,
          pending: true,
          error: 'GitHub 授权同步失败；保留最近成功结果，请稍后刷新。',
        },
        repositories: { 'homelab/gateway': { state: 'pending' } },
      },
    },
  })
  await page.goto('/connections')
  const row = page.getByRole('article', { name: 'homelab/gateway', exact: true })
  await expect(row.getByText('授权变更确认中', { exact: true })).toBeVisible()
  await expect(row.getByText('CI 已启用', { exact: true })).toBeVisible()
  await expect(page.getByText(/最近成功同步/)).toContainText('GitHub 授权同步失败')
  await request.post('/__test/state', {
    data: {
      githubAuthorization: {
        snapshot: { checked_at: checked, pending: false },
        repositories: { 'homelab/gateway': { state: 'not_authorized' } },
      },
    },
  })
  await page.getByRole('button', { name: '重新加载', exact: true }).click()
  await expect(row.getByText('GitHub 授权已移除', { exact: true })).toBeVisible()
  await expect(row.getByText('CI 已启用', { exact: true })).toBeVisible()
  await request.post('/__test/state', {
    data: {
      githubAuthorization: {
        snapshot: { checked_at: checked, pending: false },
        repositories: { 'homelab/gateway': { state: 'authorized' } },
      },
    },
  })
  await page.getByRole('button', { name: '重新加载', exact: true }).click()
  await expect(row.getByText('授权正常', { exact: true })).toBeVisible()
})

test('manual admission waits for confirmed authorization and keeps edited installation', async ({
  page,
  request,
}) => {
  await request.post('/__test/state', {
    data: {
      githubAuthorization: {
        snapshot: { pending: true },
        repositories: { 'homelab/gateway': { state: 'pending' } },
      },
    },
  })
  await page.goto('/runs/new')
  await expect(page.getByLabel('Commit')).toHaveValue('f83d205c4141b9d3a514677bf103d81f5ec192f1')
  await page.getByLabel('GitHub installation ID', { exact: true }).fill('0')
  await expect(page.getByRole('button', { name: '创建运行', exact: true })).toBeDisabled()
  await expect(page.getByRole('status').filter({ hasText: '授权变更确认中' })).toBeVisible()
  await request.post('/__test/state', {
    data: {
      githubAuthorization: {
        snapshot: { pending: false },
        repositories: { 'homelab/gateway': { state: 'authorized' } },
      },
    },
  })
  await expect(page.getByRole('button', { name: '创建运行', exact: true })).toBeEnabled()
  await expect(page.getByLabel('GitHub installation ID', { exact: true })).toHaveValue('0')
  await page.getByRole('button', { name: '创建运行', exact: true }).click()
  await expect(page).toHaveURL(/\/runs\/manual-/)
  const state = await (await request.get('/__test/state')).json()
  expect(
    state.calls.filter(
      (c: { method: string; path: string }) => c.method === 'POST' && c.path === '/api/runs',
    ),
  ).toHaveLength(1)
})

test('runner policy editor separates reported environments, administrative tags and recent placements', async ({
  page,
}) => {
  const name = 'windows-wslc-01'
  const profiles = ['linux-amd64-wsl2', 'ubuntu-latest', 'ubuntu-24.04', 'macos-arm64']
  let tags: string[] = []
  let version = 38
  let policy: { mode: string; tags: string[]; profiles: string[] } | undefined
  await page.route('**/api/runner-pairings', (route) => route.fulfill({ json: [] }))
  await page.route('**/api/runners', (route) =>
    route.fulfill({
      json: [
        {
          name,
          status: 'online',
          paused: false,
          tag_version: 'abc',
          tags,
          labels: profiles.slice(0, 3),
          info: { os: 'windows', backend: 'wsl2', arch: 'amd64', engine: 'Docker 29.10.1' },
        },
      ],
    }),
  )
  await page.route('**/api/runners/*/tags', (route) => {
    expect(route.request().postDataJSON()).toEqual({
      version: 'abc',
      tags: ['windows-lab', 'avx2'],
    })
    tags = ['windows-lab', 'avx2']
    return route.fulfill({ json: { tag_version: 'def' } })
  })
  await page.route('**/api/runner-policy', (route) => {
    const data = route.request().postDataJSON()
    expect(data).toEqual({
      repository: 'lab/ingest',
      version: 38,
      confirm_trust: false,
      policy: { mode: 'limited', tags: ['avx2'], profiles: ['ubuntu-latest'] },
    })
    policy = data.policy
    return route.fulfill({ json: { version: ++version } })
  })
  await page.route('**/api/runner-routing?*', (route) => {
    const q = new URL(route.request().url()).searchParams
    expect(q.get('runner')).toBe(name)
    const ready = { state: 'ready', reason: '', fallback: true }
    const denied = (reason: string) => ({ ...ready, state: 'blocked', reason })
    const match =
      q.get('event') === 'tag'
        ? denied('event')
        : !policy
          ? denied('act_denied')
          : !tags.length
            ? { ...denied('tags'), missing: ['avx2'] }
            : q.get('secrets') === 'true'
              ? denied('secrets_denied')
              : ready
    return route.fulfill({
      json: {
        version,
        profile: q.get('profile') || 'ubuntu-latest',
        profiles,
        environments: profiles.map((name) => ({
          name,
          act: name.startsWith('ubuntu'),
          fallback: name.startsWith('ubuntu'),
        })),
        checked_at: '2026-12-30T02:15:00Z',
        repositories: [
          { repository: 'lab/ingest', installed_trust: false, policy, match },
          { repository: 'lab/tasks', installed_trust: true, match: ready },
        ],
        jobs: [
          {
            repository: 'lab/ingest',
            id: 'job-t',
            run_id: 'run-success',
            workflow: '.github/workflows/ci.yml',
            job: 'pytest',
            ref: 'refs/heads/main',
            event: 'push',
            profile: 'ubuntu-latest',
            secrets: false,
            actual: 'Pod',
            match,
          },
        ],
      },
    })
  })
  await page.goto('/runners')
  const row = page.getByRole('row').filter({ hasText: 'lab/ingest' })
  await expect(row).toContainText('默认策略不允许')
  await page.getByRole('button', { name: /^可运行/ }).click()
  await expect(row).toHaveCount(0)
  await page.getByRole('button', { name: /^全部/ }).click()
  await row.getByRole('button', { name: '配置策略' }).click()
  const dialog = page.getByRole('dialog')
  const review = dialog.getByRole('button', { name: '核对变更' })
  await expect(dialog.getByLabel('使用系统默认')).toBeChecked()
  await expect(review).toBeDisabled()
  await dialog.getByLabel('自定义 Runner 策略').check()
  await dialog.getByLabel('指定环境').check()
  await expect(review).toBeDisabled()
  await dialog.getByRole('checkbox', { name: 'ubuntu-latest' }).check()
  await expect(dialog.locator('.policy-device')).toContainText(name)
  await dialog.getByLabel('按标签筛选').check()
  await expect(review).toBeDisabled()
  const required = dialog.getByLabel('必须同时具备的标签')
  await required.fill('bad!')
  await expect(review).toBeDisabled()
  await required.fill('avx2')
  await expect(dialog.getByText(/当前没有设备/)).toBeVisible()
  await review.click()
  await expect(dialog.getByRole('table')).toContainText('ubuntu-latest')
  await expect(dialog.getByRole('table')).toContainText('同时具备 avx2')
  expect(policy).toBeUndefined()
  await dialog.getByRole('button', { name: '确认保存' }).click()
  await expect(row).toContainText('设备缺少标签')
  await page.getByRole('button', { name: '设备管理' }).click()
  await page.getByRole('button', { name: '编辑标签' }).click()
  await dialog.getByLabel('设备标签').fill('windows-lab，avx2')
  await expect(dialog.locator('.policy-impact')).toContainText('lab/ingest')
  await dialog.getByRole('button', { name: '保存标签' }).click()
  await expect(dialog).toHaveCount(0)
  await page.getByRole('button', { name: '预览调度' }).click()
  await expect(row).toContainText('可运行')
  await page.getByLabel('触发方式').selectOption('tag')
  await expect(row).toContainText('由集群执行')
  await page.getByLabel('触发方式').selectOption('push')
  await page.getByLabel('任务需要的权限').selectOption('true')
  await expect(row).toContainText('仓库未允许 Runner 使用密钥或发布包')
  await page.getByLabel('任务需要的权限').selectOption('false')
  await page.getByRole('button', { name: '近期任务' }).click()
  await expect(page.getByRole('link', { name: 'pytest' })).toHaveAttribute(
    'href',
    '/runs/run-success?job=job-t',
  )
  await expect(row).toContainText('集群 Pod')
  await expect(row).toContainText('可运行')
  await page.setViewportSize({ width: 390, height: 844 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})

test('runner policy reviews inherited credentials, clears consent after edits and prevents stale writes', async ({
  page,
}) => {
  const writes: unknown[] = []
  const repo = 'lab/trusted'
  const name = 'ubuntu-latest'
  const ready = { state: 'ready', reason: '', fallback: true }
  const devices = [
    { name: 'win', labels: [name], tags: ['avx2', 'lab'], status: 'online' },
    { name: 'mac', labels: ['macos-arm64'], tags: ['lab'], status: 'offline' },
  ]
  await page.route('**/api/runner-pairings', (route) => route.fulfill({ json: [] }))
  await page.route('**/api/runners', (route) => route.fulfill({ json: devices }))
  await page.route('**/api/runner-routing?*', (route) =>
    route.fulfill({
      json: {
        version: 42,
        profile: name,
        profiles: [name, 'macos-arm64'],
        environments: [
          { name, act: true, fallback: true },
          { name: 'macos-arm64', act: false, fallback: false },
        ],
        checked_at: '2026-12-30T02:15:00Z',
        repositories: [
          {
            repository: repo,
            match: ready,
            installed_trust: true,
            policy: { mode: 'limited', tags: ['lab'], profiles: [name] },
          },
        ],
        jobs: [],
      },
    }),
  )
  await page.route('**/api/runner-policy', (route) => {
    writes.push(route.request().postDataJSON())
    return route.fulfill({ status: 409, body: 'configuration changed' })
  })
  await page.goto('/runners')
  await page.getByRole('button', { name: '仓库策略' }).click()
  await expect(page.getByLabel('检查设备')).toHaveCount(0)
  const configure = page.getByRole('button', { name: '配置策略' })
  await configure.click()
  const dialog = page.getByRole('dialog')
  const review = dialog.getByRole('button', { name: '核对变更' })
  const save = dialog.getByRole('button', { name: '确认保存' })
  const trust = dialog.getByLabel(/我信任/)
  await expect(dialog.locator('.policy-device')).toHaveCount(1)
  await dialog.getByLabel('所有兼容环境', { exact: true }).check()
  await expect(dialog.locator('.policy-device')).toHaveCount(2)
  await dialog.getByRole('button', { name: 'avx2' }).click()
  await expect(dialog.locator('.policy-device')).toHaveCount(1)
  await dialog.getByLabel('允许 Runner 使用仓库密钥和发布包').check()
  await review.click()
  await expect(save).toBeDisabled()
  await trust.check()
  await expect(save).toBeEnabled()
  await dialog.getByRole('button', { name: '返回修改' }).click()
  await dialog.getByLabel('仅在集群执行').check()
  await review.click()
  await expect(trust).toHaveCount(0)
  await expect(dialog.getByRole('table')).toContainText('不使用 Runner')
  await dialog.getByRole('button', { name: '返回修改' }).click()
  await dialog.getByLabel('使用系统默认').check()
  await page.setViewportSize({ width: 375, height: 765 })
  await review.click()
  await expect(dialog.locator('.policy-device')).toHaveCount(2)
  await expect(save).toBeDisabled()
  await expect(dialog.getByRole('table')).toContainText('不限设备标签')
  expect(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true)
  expect(writes).toHaveLength(0)
  await trust.check()
  await save.click()
  await expect(dialog.getByRole('alert')).toContainText('未覆盖现有设置')
  await expect(save).toBeDisabled()
  expect(writes).toEqual([
    { repository: repo, version: 42, policy: { mode: 'inherit' }, confirm_trust: true },
  ])
})

test('step navigation keeps global line numbers and reveals the context of warnings across pages', async ({
  page,
  request,
}) => {
  const state = await (await request.get('/__test/state')).json()
  const id = 'run-success-test'
  const job = state.runs
    .find((r: { id: string }) => r.id === 'run-success')
    .jobs.find((j: { id: string }) => j.id === id)
  job.plan.steps[1] = { id: '__step_2', run: 'make check PRIVATE_ARG=hidden' }
  job.progress = { annotations: [{ step_id: '__step_2', level: 'warning', message: 'limited' }] }
  state.logs[id] = [
    { seq: 1, step_id: '', data: 'system setup\n' },
    { seq: 2, step_id: 'checkout', data: 'fetch\n' },
    {
      seq: 3,
      step_id: '__step_2',
      data:
        '[command]make check\n\n' +
        'building\n'.repeat(1000) +
        '🚧  ::warning::limited\ncomplete\n',
    },
    { seq: 4, step_id: 'checkout', data: '⭐ Run Post checkout\n' },
  ]
  await request.post('/__test/state', { data: state })
  await page.goto('/runs/run-success?job=' + id)
  await expect(page.locator('.task-steps')).not.toContainText('PRIVATE_ARG')
  await expect(page.locator('.task-steps')).not.toContainText('__step_2')
  await page.locator('.execution-annotations button').click()
  await expect(page).toHaveURL(/step=__step_2/)
  await expect(page.locator('.log-line[data-focus=true]')).toContainText('limited')
  await page.reload()
  await expect(page.locator('.steps button[aria-pressed=true]')).toContainText('执行检查')
  await expect(page.getByLabel('日志内容')).toContainText('$ make check')
  await page.getByRole('button', { name: /错误与警告 1/ }).click()
  await expect(page.locator('.log-line')).toHaveCount(1)
  await page.getByLabel('搜索日志').fill('LIMITED')
  await expect(page.locator('.log-line mark')).toHaveText('limited')
  await page.getByRole('button', { name: '查看第 1005 行上下文' }).click()
  await expect(page.locator('.log-line[data-focus=true]')).toContainText('limited')
  await expect(page.getByLabel('日志内容')).toContainText('complete')
  await page.getByRole('button', { name: '上一页日志' }).click()
  await page.getByRole('button', { name: '折叠本页' }).click()
  await expect(page.locator('.log-line')).toHaveCount(0)
  await page.getByRole('button', { name: '展开本页' }).click()
  await page.getByLabel('精简显示').uncheck()
  await expect(page.getByLabel('日志内容')).toContainText('[command]make check')
  await page.getByRole('button', { name: '全部日志', exact: true }).click()
  await expect(page.getByLabel('日志内容')).toContainText('system setup')
  await page.getByRole('button', { name: '自动换行' }).click()
  await expect(page.locator('.log-viewer')).toHaveClass(/no-wrap/)
  await page.setViewportSize({ width: 390, height: 844 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})

test('overview shortcuts, event diagnostics and target filtering lead to the relevant records', async ({
  page,
  request,
}) => {
  const state = await (await request.get('/__test/state')).json()
  state.events.push({ ...state.events[0], delivery_id: 'unique-id', error: 'invalid revision' })
  await request.post('/__test/state', { data: state })
  await page.goto('/')
  await page.getByRole('link', { name: /失败、超时或中断/ }).click()
  await expect(page).toHaveURL(/state=issues/)
  await expect(page.locator('tbody tr')).toHaveCount(1)
  await page.getByRole('link', { name: '查看异常任务 →' }).click()
  await expect(page).toHaveURL(/job=run-failure-test/)
  await page.goto('/')
  await page.getByRole('link', { name: '查看事件' }).click()
  await expect(page.locator('.events-panel tbody tr')).toHaveCount(1)
  await page.getByLabel('搜索事件').fill('missing value')
  await expect(page.getByText('没有符合条件的事件')).toBeVisible()
  await page.getByRole('button', { name: '清除筛选' }).click()
  await expect(page.locator('.events-panel tbody tr')).toHaveCount(2)
  await page.goto('/deployments')
  await page.getByLabel('筛选发布目标').selectOption('homelab')
  await page.reload()
  await expect(page.getByLabel('筛选发布目标')).toHaveValue('homelab')
  await page.getByLabel('搜索发布').fill('nonexistent')
  await expect(page.getByText('没有匹配的发布')).toBeVisible()
  await page.getByRole('button', { name: '清除筛选' }).click()
  await expect(page.locator('tbody tr')).toHaveCount(1)
})

test('manual push ignores stale dispatch inputs and repository shortcuts preserve scope', async ({
  page,
  request,
}) => {
  await page.goto('/runs/new')
  await expect(page.getByLabel('Commit')).toHaveValue('f83d205c4141b9d3a514677bf103d81f5ec192f1')
  await page.getByRole('button', { name: /填入最近一次/ }).click()
  await expect(page.getByLabel('Commit')).toHaveValue('f83d205c4141b9d3a514677bf103d81f5ec192f1')
  await expect(page.getByLabel('Git ref')).toHaveValue('refs/heads/main')
  await page.getByLabel('Inputs（JSON）').fill('not JSON')
  await page.getByLabel('触发类型').selectOption('push')
  await expect(page.getByLabel('Inputs（JSON）')).toBeHidden()
  await page.getByRole('button', { name: '创建运行' }).click()
  await expect(page).toHaveURL(/manual-/)
  const state = await (await request.get('/__test/state')).json()
  const payload = state.calls.find(
    (c: { path: string; method: string }) => c.method === 'POST' && c.path === '/api/runs',
  ).body
  expect(payload.event_name).toBe('push')
  expect(payload.inputs).toBeUndefined()
  await page.goto('/connections')
  const row = page.getByRole('article', { name: 'homelab/gateway', exact: true })
  await row.getByLabel('管理 homelab/gateway').click()
  await row.getByRole('link', { name: '变量与密钥' }).click()
  await expect(page.getByLabel('选择仓库')).toHaveValue('homelab/gateway')
  await page.getByLabel('搜索变量或密钥名称').fill('bad_name')
  await expect(page.getByText('没有匹配的变量')).toBeVisible()
  await page.getByLabel('搜索变量或密钥名称').fill('DEPLOY')
  await expect(page.getByLabel('复制引用 DEPLOY_ENV')).toHaveAttribute(
    'title',
    '复制 ${{ vars.DEPLOY_ENV }}',
  )
})

test('retained history keeps the selected window on deep pages and when returning from details', async ({
  page,
  request,
}) => {
  const state = await (await request.get('/__test/state')).json()
  const created = (i: number) => new Date(Date.now() - (i + 1) * 3600000).toISOString()
  const runs = Array.from({ length: 126 }, (_, i) => ({
    ...state.runs[1],
    id: 'record-' + i,
    repository: i === 125 ? 'test/archived' : 'test/busy',
    created_at: created(i),
  }))
  const deliveries = runs.map((r, i) => ({
    ...state.deliveries[0],
    id: 'delivery-' + i,
    run_id: r.id,
    created_at: created(i),
    target: { ...state.deliveries[0].target, name: i === 125 ? 'old-target' : 'new-target' },
  }))
  await request.post('/__test/state', { data: { runs, deliveries } })
  await page.goto('/runs')
  await expect(page.getByText('共 126 条')).toBeVisible()
  await expect(page.locator('tbody tr')).toHaveCount(20)
  await page.getByLabel('运行记录跳转页码').fill('7')
  await page.getByLabel('运行记录跳转页码').press('Enter')
  await expect(page).toHaveURL(/page=7/)
  await expect(page).toHaveURL(/until=/)
  await expect(page.locator('tbody tr')).toHaveCount(6)
  await request.post('/__test/state', {
    data: { runs: [{ ...runs[0], id: 'new', created_at: new Date().toISOString() }, ...runs] },
  })
  await page.reload()
  await expect(page.locator('tbody tr')).toHaveCount(6)
  await page.locator('tbody tr').last().locator('a.row-title').click()
  await page.getByRole('link', { name: '运行记录', exact: true }).last().click()
  await expect(page).toHaveURL(/page=7/)
  await expect(page.locator('tbody tr')).toHaveCount(6)
  await page.getByLabel('筛选仓库').selectOption('test/archived')
  await expect(page).not.toHaveURL(/until=/)
  await expect(page.locator('tbody tr')).toHaveCount(1)
  await page.getByLabel('筛选时间范围').selectOption('1')
  await expect(page.getByText('没有匹配的运行')).toBeVisible()
  await page.getByRole('button', { name: '清除筛选' }).click()
  await expect(page.getByText('共 127 条')).toBeVisible()
  await page.goto('/deployments')
  await page.getByLabel('发布记录每页条数').selectOption('100')
  await expect(page.locator('tbody tr')).toHaveCount(100)
  await page.getByLabel('发布记录下一页').click()
  await expect(page.locator('tbody tr')).toHaveCount(26)
  await page.getByLabel('筛选发布目标').selectOption('old-target')
  await expect(page.locator('tbody tr')).toHaveCount(1)
  await page.getByLabel('查看发布详情 delivery-125').click()
  await page.locator('a.back-link').click()
  await expect(page.getByLabel('筛选发布目标')).toHaveValue('old-target')
  await expect(page.locator('tbody tr')).toHaveCount(1)
})

test('project filters, direct links and pagination preserve the identity of edited rows', async ({
  page,
  request,
}) => {
  const s = await (await request.get('/__test/state')).json()
  const repositories = Array.from({ length: 25 }, (_, i) => ({
    name: (i === 24 ? 'other' : 'group') + '/app-' + i,
    installation_id: 12,
    enabled: true,
    runner_policy: { mode: 'trusted' },
  }))
  const targets = repositories.map((r, i) => ({
    ...s.config.targets[0],
    source_repository: r.name,
    name: 'target-' + i,
    mode: i === 24 ? 'pr' : 'direct',
  }))
  const workflows = [
    {
      repository: repositories[24].name,
      enabled: false,
      path: '.github/workflows/saved.yml',
      source: 'on: push',
    },
  ]
  await request.post('/__test/state', {
    data: { management: { version: 1, repositories, targets, workflows } },
  })
  await page.goto('/connections')
  await page.getByLabel('已接入仓库下一页').click()
  await expect(page.getByRole('article')).toHaveCount(5)
  await page.getByLabel('筛选已接入账号').selectOption('other')
  await expect(page.getByRole('article')).toHaveCount(1)
  await page.getByLabel('管理 other/app-24').click()
  await page.getByRole('button', { name: '编辑仓库配置' }).click()
  await page.getByRole('button', { name: '保存配置' }).click()
  const doc = await (await request.get('/api/management')).json()
  expect(doc.repositories).toEqual(repositories)
  await page.getByRole('link', { name: '1 条工作流规则' }).click()
  await expect(page.getByLabel('筛选工作流仓库')).toHaveValue('other/app-24')
  await expect(page.getByRole('button', { name: '运行', exact: true })).toBeDisabled()
  await page.getByRole('button', { name: '清除筛选' }).click()
  await page.getByLabel('筛选工作流来源').selectOption('auto')
  await page.getByLabel('工作流下一页').click()
  await expect(page.locator('tbody tr')).toHaveCount(4)
  await page.locator('tbody tr').last().getByText('添加规则').click()
  await expect(page.getByRole('dialog').getByLabel('仓库', { exact: true })).toHaveValue(
    'group/app-23',
  )
  await expect(page.getByText(/这是该仓库的第一条规则/)).toBeVisible()
  await page.keyboard.press('Escape')
  await page.goto('/targets')
  await page.getByLabel('发布目标下一页').click()
  await expect(page.locator('.target-route')).toHaveCount(5)
  await page.getByLabel('筛选交付方式').selectOption('pr')
  await expect(page.locator('.target-route')).toHaveCount(1)
  await page.getByLabel('编辑 target-24').click()
  await expect(page.getByLabel('目标名称', { exact: true })).toHaveValue('target-24')
  await page.keyboard.press('Escape')
  await page.locator('.target-route').getByRole('link', { name: '发布记录' }).click()
  await expect(page.getByLabel('筛选发布目标')).toHaveValue('target-24')
})
