import type { Delivery } from './types'

export function deploymentHint(d: Delivery) {
  if (d.observation?.pending && (d.state === 'deployed' || d.state === 'delivered'))
    return '正在重新核对集群状态'
  switch (d.state) {
    case 'queued':
      return '等待调度发布任务'
    case 'preparing':
      return '正在准备部署文件和镜像更新'
    case 'awaiting_merge':
      return '合并 GitOps 拉取请求后继续部署'
    case 'delivered':
      return '已写入 GitOps，等待集群同步'
    case 'deployed':
      return d.observation?.scaled_to_zero ? '已应用 · 保持 0 副本' : '镜像与应用状态已确认'
    case 'degraded':
      return '检查应用副本和集群健康状态'
    case 'conflict':
      return '核对目标配置与 GitOps 文件后重试'
    case 'superseded':
      return '此版本已被后续发布替代'
    case 'cancelled':
      return '本次发布已取消'
  }
}
