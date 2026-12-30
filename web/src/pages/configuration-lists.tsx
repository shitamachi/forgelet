import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import {
  Pencil,
  Trash2,
  Plus,
  Play,
  RefreshCw,
  GitBranch,
  Box,
  Server,
  ArrowRight,
  FileCode2,
} from 'lucide-react'
import { branch } from '../lib/model'
import type { Management, WorkflowConfig, Target } from '../lib/types'
import { slicePage, useList } from '../lib/lists'
import { AreaTabs, Filter, Results, Pager, SearchBox } from '../components/lists'
import { Empty, PageHeader } from '../components/ui'
import FirstRun from './github-onboarding'

type Props = {
  doc: Management
  reload: () => void
  edit: (index: number, repo?: string) => void
  remove: (index: number) => void
}
function Actions({ name, edit, remove }: { name: string; edit: () => void; remove: () => void }) {
  return (
    <>
      <button className="button button-small" aria-label={'编辑 ' + name} onClick={edit}>
        <Pencil size={13} />
        编辑
      </button>
      <button
        className="icon-button danger-text"
        title={'删除 ' + name}
        aria-label={'删除 ' + name}
        onClick={remove}
      >
        <Trash2 size={15} />
      </button>
    </>
  )
}
function ListHeader({
  title,
  description,
  reload,
  add,
  disabled,
}: {
  title: string
  description: string
  reload: () => void
  add: () => void
  disabled?: boolean
}) {
  return (
    <>
      <PageHeader
        title={title}
        description={description}
        actions={
          <>
            <button className="button" onClick={reload}>
              <RefreshCw size={15} />
              刷新
            </button>
            <button className="button button-primary" disabled={disabled} onClick={add}>
              <Plus size={15} />
              新增{title}
            </button>
          </>
        }
      />
      <AreaTabs area={title === '工作流' ? 'project' : 'release'} />
    </>
  )
}
export function Workflows({
  doc,
  reload,
  edit,
  remove,
  run,
}: Props & { run: (w: WorkflowConfig) => void }) {
  const { filters, clear, change, page, size } = useList('/workflows')
  const [check, setCheck] = useState<{ id: number; full_name: string }>()
  const { q = '', repo, mode, state } = filters
  const list = doc.repositories.flatMap((r) => {
    const entries = doc.workflows
      .map((w, index) => ({ w, index }))
      .filter(({ w }) => w.repository === r.name)
    const rules: { w?: WorkflowConfig; index: number }[] = entries.length
      ? entries
      : [{ index: -1 }]
    return rules.map(({ w, index }) => ({
      r,
      w,
      index,
      active: r.enabled && (!w || w.enabled),
      source: !w ? 'auto' : w.source ? 'managed' : 'git',
    }))
  })
  const matched = list.filter(
    ({ r, w, active, source }) =>
      (!repo || r.name === repo) &&
      (!mode || source === mode) &&
      (!state || active === (state === 'enabled')) &&
      [r.name, w?.path].some((v) => v?.toLowerCase().includes(q.trim().toLowerCase())),
  )
  const data = slicePage(matched, page, size)
  const paging = { scope: '工作流', data, change }
  return (
    <>
      <ListHeader
        title="工作流"
        description="按仓库查看哪些工作流会执行，以及从哪里读取配置。"
        reload={reload}
        add={() => edit(-1, repo)}
        disabled={!doc.repositories.length}
      />
      <section className="panel list-panel config-list">
        <div className="list-filters">
          <SearchBox
            name="搜索工作流"
            hint="输入仓库名或工作流路径"
            value={q}
            change={(q) => change({ q })}
          />
          <Filter
            label="仓库"
            aria="筛选工作流仓库"
            all="全部仓库"
            options={doc.repositories.map((r) => r.name)}
            value={repo}
            change={(repo) => change({ repo })}
          />
          <Filter
            label="工作流来源"
            aria="筛选工作流来源"
            all="全部来源"
            options={{ auto: '自动发现', git: '指定 Git 文件', managed: 'Forgelet 托管' }}
            value={mode}
            change={(mode) => change({ mode })}
          />
          <Filter
            label="启用状态"
            aria="筛选工作流状态"
            all="全部状态"
            options={{ enabled: '已启用', paused: '已停用' }}
            value={state}
            change={(state) => change({ state })}
          />
        </div>
        <Results {...paging}>
          <strong>仓库与工作流</strong>
          {(q || repo || mode || state) && (
            <button className="text-link" onClick={clear}>
              清除筛选
            </button>
          )}
        </Results>
        {!data.total ? (
          list.length ? (
            <Empty title="没有匹配的工作流">请更换仓库、来源或关键词。</Empty>
          ) : (
            <Empty
              title="先接入代码仓库"
              action={
                <Link className="button" to="/connections">
                  接入仓库
                </Link>
              }
            >
              接入后即可自动发现仓库中的工作流。
            </Empty>
          )
        ) : (
          <div className="table-scroll">
            <table className="workflow-table">
              <thead>
                <tr>
                  <th>仓库 / 工作流文件</th>
                  <th>来源</th>
                  <th>状态</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map(({ r, w, index, active, source }) => (
                  <tr key={r.name + ':' + index}>
                    <td>
                      <strong>{r.name}</strong>
                      <div className="row-secondary">
                        {w?.path ?? '.github/workflows/ 下的工作流'}
                      </div>
                      <Link
                        className="list-sub-link"
                        to="/runs"
                        search={{ repo: r.name, workflow: w?.path }}
                      >
                        查看运行记录
                      </Link>
                    </td>
                    <td>
                      <span className="source-badge">
                        <FileCode2 size={14} />
                        {source === 'auto'
                          ? '自动发现'
                          : source === 'managed'
                            ? 'Forgelet 托管 YAML'
                            : '指定 Git 文件'}
                      </span>
                      <div className="row-secondary">
                        {source === 'auto'
                          ? '按目录发现，无需单独登记'
                          : source === 'managed'
                            ? '使用后台保存的版本'
                            : '读取触发提交中的文件'}
                      </div>
                    </td>
                    <td>
                      <span
                        className={'repository-badge ' + (active ? 'tone-ready' : 'tone-neutral')}
                      >
                        {active ? '已启用' : !r.enabled ? '仓库已停用' : '规则已停用'}
                      </span>
                    </td>
                    <td>
                      <div className="row-actions">
                        {w ? (
                          <>
                            <button
                              className="button button-small"
                              disabled={!active}
                              onClick={() => run(w)}
                            >
                              <Play size={14} />
                              运行
                            </button>
                            <Actions
                              name={w.path}
                              edit={() => edit(index)}
                              remove={() => remove(index)}
                            />
                          </>
                        ) : (
                          <>
                            {r.repository_id && r.enabled ? (
                              <button
                                className="button button-small"
                                onClick={() =>
                                  setCheck({ id: r.repository_id!, full_name: r.name })
                                }
                              >
                                检查与运行
                              </button>
                            ) : (
                              <Link className="text-link" to="/connections" search={{ q: r.name }}>
                                查看接入
                              </Link>
                            )}
                            <button
                              className="button button-small"
                              onClick={() => edit(-1, r.name)}
                            >
                              添加规则
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pager {...paging} />
      </section>
      <p className="list-note">
        自动发现的仓库每个显示一行。添加第一条规则后，只有已登记且启用的路径会参与触发。实际运行还取决于工作流的事件条件。
      </p>
      {check && <FirstRun repository={check} close={() => setCheck(undefined)} />}
    </>
  )
}

export function Targets({ doc, reload, edit, remove }: Props) {
  const { filters, change, clear, page, size } = useList('/targets')
  const { repo, q = '', mode, state } = filters
  const data = slicePage(
    doc.targets
      .map((target, index) => ({ target, index }))
      .filter(
        ({ target: t }) =>
          (!repo || t.source_repository === repo) &&
          (!mode || mode === t.mode) &&
          (!state || !!t.on_success === (state === 'auto')) &&
          [
            t.name,
            t.source_repository,
            t.source_ref,
            t.repository,
            t.image,
            t.deployment,
            t.namespace,
            t.kustomization,
          ].some((v) => v?.toLowerCase().includes(q.trim().toLowerCase())),
      ),
    page,
    size,
  )
  const paging = { scope: '发布目标', data, change }
  return (
    <>
      <ListHeader
        title="发布目标"
        description="定义哪个仓库的镜像可以发布到哪个应用。保存配置只影响后续发布。"
        reload={reload}
        add={() => edit(-1, repo)}
      />
      <section className="panel list-panel">
        <div className="list-filters">
          <SearchBox
            name="搜索发布目标"
            hint="目标、应用、镜像或仓库"
            value={q}
            change={(q) => change({ q })}
          />
          <Filter
            label="来源仓库"
            aria="筛选来源仓库"
            all="全部仓库"
            value={repo}
            options={[
              ...new Set([
                ...doc.repositories.map((r) => r.name),
                ...doc.targets.map((t) => t.source_repository),
              ]),
            ].sort()}
            change={(repo) => change({ repo })}
          />
          <Filter
            label="触发方式"
            aria="筛选发布触发方式"
            all="全部方式"
            options={{ auto: '工作流成功后自动发布', explicit: '由工作流发起' }}
            value={state}
            change={(state) => change({ state })}
          />
          <Filter
            label="GitOps 交付"
            aria="筛选交付方式"
            all="全部方式"
            options={{ direct: '直接提交', pr: '拉取请求' }}
            value={mode}
            change={(mode) => change({ mode })}
          />
        </div>
        <Results {...paging}>
          <strong>镜像发布路径</strong>
          {(q || repo || mode || state) && (
            <button className="text-link" onClick={clear}>
              清除筛选
            </button>
          )}
        </Results>
        {!data.total ? (
          doc.targets.length ? (
            <Empty title="没有匹配的发布目标">请调整仓库、交付方式或关键词。</Empty>
          ) : (
            <Empty title="尚未添加发布目标">
              准备来源仓库、镜像地址和 GitOps 部署文件后，点击“新增发布目标”。
            </Empty>
          )
        ) : (
          data.items.map(({ target: t, index }) => (
            <article className="target-route" key={t.name} aria-label={t.name}>
              <header>
                <h2>{t.name}</h2>
                <span className="tag">{t.on_success ? '成功后自动发布' : '由工作流发起'}</span>
                <div className="row-actions">
                  <Link className="text-link" to="/deployments" search={{ target: t.name }}>
                    发布记录
                  </Link>
                  <Actions name={t.name} edit={() => edit(index)} remove={() => remove(index)} />
                </div>
              </header>
              <div className="route-stops">
                <Stop
                  label="构建来源"
                  value={t.source_repository}
                  note={branch(t.source_ref)}
                  icon={GitBranch}
                />
                <ArrowRight size={16} />
                <Stop label="镜像" value={t.image} note={'容器 · ' + t.container} icon={Box} />
                <ArrowRight size={16} />
                <Stop
                  label="集群应用"
                  value={t.deployment}
                  note={'命名空间 · ' + t.namespace}
                  icon={Server}
                />
              </div>
              <TargetDetails target={t} />
            </article>
          ))
        )}
        <Pager {...paging} />
      </section>
    </>
  )
}
function Stop({
  label,
  value,
  note,
  icon: Icon,
}: {
  label: string
  value: string
  note: string
  icon: typeof Box
}) {
  return (
    <div>
      <span>
        <Icon size={14} />
        {label}
      </span>
      <strong>{value}</strong>
      <small>{note}</small>
    </div>
  )
}
function TargetDetails({ target: t }: { target: Target }) {
  return (
    <details>
      <summary>
        {t.mode === 'pr' ? '提交拉取请求，等待合并' : '直接提交'} · {t.repository} / {t.branch}
      </summary>
      <dl>
        <dt>部署文件</dt>
        <dd>{t.path}</dd>
        {t.workload_path && (
          <>
            <dt>应用文件</dt>
            <dd>{t.workload_path}</dd>
          </>
        )}
        <dt>Flux 同步</dt>
        <dd>
          {t.flux_namespace} / {t.kustomization}
        </dd>
        <dt>触发方式</dt>
        <dd>
          {t.on_success
            ? `工作流 ${t.on_success.workflow_path} 成功后，使用任务 ${t.on_success.job} 输出的镜像摘要。`
            : '由工作流调用 forgelet/deploy@v1 时发布。'}
        </dd>
      </dl>
    </details>
  )
}
