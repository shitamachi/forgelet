import { expect, test } from '@playwright/test'

test.beforeEach(async ({ request }) => {
  await request.post('/__test/reset')
})

test('a repaired target can redeliver the immutable build while keeping the original record', async ({
  page,
  request,
}) => {
  const state = await (await request.get('/__test/state')).json()
  const original = state.deliveries[0]
  original.state = 'conflict'
  original.error = 'target image mapping is missing'
  await request.post('/__test/state', { data: { deliveries: [original] } })
  let calls = 0
  const retry = {
    ...original,
    id: 'redelivery-fixed',
    state: 'queued',
    error: '',
    retry_of: original.id,
    target: { ...original.target, workload_path: 'apps/gateway/deployment.json' },
  }
  await page.route('**/api/deployments/delivery-current/redeliver', async (route) => {
    expect(route.request().method()).toBe('POST')
    calls++
    await route.fulfill({ json: retry })
  })
  await page.route('**/api/deployments/redelivery-fixed', (route) => route.fulfill({ json: retry }))
  await page.goto('/deployments/delivery-current')
  await expect(page.getByRole('alert')).toContainText('target image mapping is missing')
  await expect(page.getByRole('button', { name: '回滚到上一版本' })).toBeDisabled()
  await page.getByRole('button', { name: '使用当前配置重新投递' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toContainText(original.digest)
  await dialog.getByRole('button', { name: '创建重新投递', exact: true }).click()
  await expect(page).toHaveURL(/redelivery-fixed$/)
  await expect(page.getByRole('link', { name: '#delivery' })).toHaveAttribute(
    'href',
    '/deployments/delivery-current',
  )
  await expect(page.getByText('apps/gateway/deployment.json', { exact: true })).toBeVisible()
  expect(calls).toBe(1)
  await page.getByRole('link', { name: '#delivery' }).click()
  await expect(page.getByRole('alert')).toContainText('target image mapping is missing')
})

test('health degradation and intentionally stopped deployments have distinct visible explanations', async ({
  page,
  request,
}) => {
  const state = await (await request.get('/__test/state')).json()
  const current = state.deliveries[0]
  current.state = 'degraded'
  current.observation = {
    ready: false,
    revision: current.revision,
    image: current.target.image + '@' + current.digest,
    reason: 'Deployment replicas: desired=1 ready=0',
  }
  const stopped = {
    ...current,
    id: 'delivery-stopped',
    state: 'deployed',
    target: { ...current.target, name: 'etl' },
    observation: {
      ...current.observation,
      ready: true,
      scaled_to_zero: true,
      reason: 'desired replicas are zero; image applied and workload remains stopped',
    },
  }
  await request.post('/__test/state', { data: { deliveries: [current, stopped] } })
  await page.goto('/deployments')
  await page.getByLabel('筛选发布状态').selectOption('degraded')
  await expect(page.locator('tbody tr')).toHaveCount(1)
  await expect(page.locator('tbody')).toContainText('部署健康异常')
  await page.goto('/deployments/delivery-current')
  await expect(page.locator('.run-meta')).toContainText('部署健康异常')
  await expect(page.locator('.alert[role="status"]')).toContainText('desired=1 ready=0')
  await page.goto('/deployments/delivery-stopped')
  await expect(page.locator('.run-meta')).toContainText('已部署')
  await expect(page.locator('.delivery-progress')).toContainText('已应用 · 保持 0 副本')
  await expect(page.locator('.alert[role="status"]')).toContainText('workload remains stopped')
})
