# 实施计划

更新：2026-11-08。按 owner 要求分阶段快速实现，多个任务并发从首版支持。
不使用 spec/accepted 审批，不安排独立基线、资源测量或审核阶段。
用单测、集成测试、Testcontainers 随实现验证，完成后更新本页和 [status.md](status.md)。

## 本轮执行顺序（2026-10-27）

- [x] **1. Go/Node 实际接入验收**：platform-server 与 admin-web 的真实 push、原 workflow、缓存冷/热及原流程的镜像发布通过。Go 的 64 MiB 缓存分块问题完成单测、临时 k3s 和部署后真实 false→true 验证；两个仓库托管 Actions 恢复原配置。
- [x] **2. platform-web 业务 CD**：原 YAML 绑定自动 native CD，限定 GitOps/Flux 权限；真实 push baa4b54 / 2e2d793b 的 digest 部署、健康、回滚与恢复通过。显式管理 API 失败探针 c257c949 验证 CI 失败不产生发布；托管 Actions 恢复原配置。中间 registry EOF 与 native 镜像拉取配置修复分别保留，不混称首轮通过。
- [x] **3. Rust 与其余原始 workflows**：显式Ubuntu24.04/Rust1.97/PowerShell及逐库CI/发布语义已验收；最终Tasks22b8b32完整PG18、同源CI/Zot发布/Checks与断网smoke通过。保持CM默认不发布、ETL手动触发及专用GHCR Packages凭据；固定提交/实际CD范围见status，不代表所有仓库都新增生产部署。

## 阶段 0：重新开始

- [x] 仓库外保留旧文件、未提交改动、未跟踪文件及 Git 历史。
- [x] 移除旧实现、CRD、多服务部署与 specs，改用轻量设计、计划和状态文档。
- [x] 确定单控制面、SQLite/PVC、原生 Pod、外部 Git 与逐步 Actions 兼容方向。

## 阶段 1：并发 CI 核心

目标：GitHub push → 固定 SHA 的 workflow → 多个独立 job → shell/checkout → 日志 → Check。
先把自己的 k3s 跑起来，不等完整 Actions 平台。

- [x] **1.1 进程与存储**：配置、HTTP、SQLite 事务与目录锁、事件去重、计划、运行状态、Checks 待发送记录、一致性备份与安全恢复准备。
- [x] **1.2 执行器**：真实 bash/sh/git、共享 workspace、file commands、最小插值、超时取消、进程组清理、跨块脱敏与日志重试。
- [x] **1.3 并发与 k3s**：默认并发 4、超额排队、按需 Pod、资源 profile、短时身份、固定 UID、Pod GC、server 重启恢复。
- [x] **1.4 Workflow 子集**：push、多独立 job、steps.run/env/工作目录/超时、受限 checkout@v4，未知能力明确拒绝。
- [x] **1.5 GitHub 适配**：App 验签、固定 SHA 读文件、限权 clone token、Checks 创建与更新、响应丢失恢复；通过模拟 API 验证。
- [x] **1.6 最小管理**：认证手动运行、取消、重跑、事件错误查询、run 列表/详情、日志分页/SSE、备份 API。
- [x] **1.7 交付资产与自动测试**：两个镜像目标、最小安装清单、开发部署说明、race 单测与进程内集成、Testcontainers k3s 测试。
- [x] **1.8 实际接入**：自己的 GitHub App、HTTPS 入口和工具链镜像已接入；私有 Go 测试仓库的 push → checkout → setup-go → go test → Check 已在 homelab 通过。
- [x] **1.9 日常存储管理**：历史、日志、事件 payload、备份分批清理；保护活跃任务/Pod/待回写 Checks，保留去重记录。
- [x] **1.10 磁盘低水位**：暂停/恢复双阈值、探测失败暂停、重启保守恢复、状态 API/首页；单测、HTTP/SQLite 集成和 Testcontainers 验证通过。已部署 homelab，实测暂停、低水位/恢复区间重启、原 Pod 接管、结果/取消/清理及自动恢复；默认阈值已恢复，真实 push → CI → GitOps → Flux 健康发布复验通过，证据见 status。

本地核心、自动测试与真实接入分别记录在 status。1.8 已由真实 GitHub push 和 Checks 验证，不依赖模拟 API 声明完成。

## 阶段 2：日常 workflow 与真实 Actions

按使用频率逐批实现，每批可运行、可测试。先用仓库内样例验证，自己的 workflow 提供后补入用例。

- [x] **2.1 needs 与条件**：依赖 DAG、失败/跳过传播、job/step if、状态函数、step/job outputs、step continue-on-error。
- [x] **2.2 matrix 与并发组**：静态 matrix、include/exclude、max-parallel、fail-fast、job continue-on-error、concurrency/cancel-in-progress。
- [x] **2.3 表达式**：通用插值、typed inputs/matrix、常用字符串/JSON 函数；固定早期、调度与执行求值阶段，未支持语义明确拒绝。
- [x] **2.4 Action resolver 与执行**：固定 SHA、action.yml、路径与大小限制、真实 Node、pre/main/post、Composite、inputs/state/output。
- [x] **2.5 常用 Actions**：固定版本的 setup-go、setup-node 和自己的 Composite；先关闭缓存，通过真实文件与工具版本验证结果。
- [x] **2.6 使用场景**：同仓库 PR merge SHA、branch/path filters、manual inputs、加密 secrets/vars；继续拒绝不可信 fork PR。

每批检查成功、失败、取消和资源清理；不以 YAML 可解析或 mock 返回成功当作 Action 兼容。
完整版本与输入边界维护在 [compatibility.md](compatibility.md)。

## 阶段 3：CI 到 CD

- [x] **3.1 artifact/cache**：PVC 本地有界存储、保留期、仓库/run/ref 隔离、原子上传与 GC；适配 upload/download-artifact@v4、cache@v4 及 restore/save。
- [x] **3.2 镜像构建**：按需 rootless BuildKit sidecar、registry 凭证、不可变 digest、失败/取消清理；没有产品 Docker socket。
- [x] **3.3 GitOps 交付代码**：预登记 target、成功 run 门禁、SQLite 持久化投递、GitHub App 固定对象与非强推、direct/PR、冲突与重试恢复。
- [x] **3.4 部署结果代码**：关联实际 PR merge SHA、Flux GitRepository/Kustomization revision、应用 digest 与 Deployment 健康；成功后继续观测退化和 superseded。
- [x] **3.5 回滚代码与自动验证**：生成 revert 意图的新 commit，仅恢复该 target 的前一个 image digest，保护其他字段与后续镜像；临时 k3s 注入故障镜像并验证恢复。
- [x] **3.6 实际环境交付**：自己的 GitHub App 与两个私有测试仓库已接通；真实 push → CI → BuildKit/registry → GitOps → Flux 健康部署、故障发布和 API digest 回滚均已验证，run/commit/HTTP 证据见 status。

尚未观察到真实应用健康时不能标记 CD 完成。常驻占用和构建峰值随实际使用再优化，不额外设性能审核流程。

## 阶段 4：Web 工作台（无登录）

- [x] **4.1 技术栈与交付**：React 19.3、TypeScript 7、Vite 8.3、TanStack Router/Query、Tailwind 4.3；页面按路由拆包并嵌入原 Go 二进制，生产环境不增加常驻 Node。
- [x] **4.2 CI 操作**：工作台、最近 100 条运行筛选、needs 分层、job/step 结果、固定 SHA 手动运行、取消/重跑、产物下载。
- [x] **4.3 日志体验**：游标排空全部分页、step/文本筛选、跟随输出、每页 1000 行、完整下载、过期状态。
- [x] **4.4 CD 与运维**：发布列表/详情、真实 revision/digest/Flux 状态、回滚；vars/只写 secrets；磁盘保护、保留、备份/清理、事件诊断。
- [x] **4.5 无登录接入**：安装清单显式 open 管理模式，同源 JSON 写请求；旧 token 部署兼容，webhook/Pod 身份保持独立。未新增用户、角色、会话系统。
- [x] **4.6 自动测试代码**：Go/SQLite/HTTP、Vitest、Chromium 交互/移动布局、Testcontainers 真实页面 → API → Pod 及重启用例；`make verify`/CI/Dockerfile 接入 Web 构建。
- [x] **4.7 最终自动验证**：make verify 通过，18 个 Testcontainers 场景全部通过（765.511 秒），含真实 Chromium。
- [x] **4.8 homelab 部署**：无登录 Web 已部署；页面手动运行/needs、321 块日志/下载、取消/重跑、新版发布及回滚均通过，真实 Flux/revision/digest/HTTP 证据见 status。

## 阶段 5：可操作的接入与配置

- [x] **5.1 持久化配置**：SQLite metadata 单文档、版本冲突保护、先提交再原子切换运行快照；重启加载，首次保存前以安装配置为默认值。
- [x] **5.2 仓库接入页**：登记/修改/启停/删除可信仓库和 installation ID，固定 SHA 检查真实 App 读取权限；移除仓库时明确同时移除关联 workflow/target 配置。
- [x] **5.3 Workflow 页**：路径登记、启停、Git 固定提交源码读取、控制面 YAML 编辑与校验、固定 SHA/ref/事件/inputs 手动运行；签名 push 使用已保存规则，缺失 Git 文件有事件诊断。
- [x] **5.4 发布目标页**：GitOps direct/PR、来源 ref、镜像映射、Flux/Deployment 字段的新增/编辑/删除；新投递使用新配置，已持久化投递保留原目标快照。
- [x] **5.5 自动验证实现**：Go/SQLite/HTTP 与 workflow 校验回归、Vitest、九组浏览器交互；独立 k3s 三组真实 Chromium、配置保存后重启及签名 push → 真实 Pod 通过。
- [x] **5.6 最终全量回归**：18 个 Testcontainers 场景全部通过（765.561 秒），含三组真实 Chromium、配置重启与签名 push → Pod；结果记录在 status。本批配置页面未部署 homelab。

## 阶段 6（第一批已交付）：GitHub 仓库自助接入

2026-10-24 只读诊断确认：当前 App `forgelet-shitamachi-homelab` 仅安装于 shitamachi，selected repositories 仅含两个测试仓库，未暂停；当前仅处理 push/PR。登记安装 ID 无法扩大 GitHub 授权，阶段 5 页面也尚未部署 homelab。
上述为实施前诊断。第一批代码、自动测试和实际 homelab 部署/第三仓库首跑与 push 均已完成，记录见 status；各项独立勾选，不把后续生命周期能力计入本批。

- [x] **6.1 连接与发现**：使用 App JWT 获取本 App 安装，分页列出安装可访问仓库；显示账号/组织、权限、暂停状态、最近同步结果。installation ID 后端解析绑定，普通表单不再手填。
- [x] **6.2 自助授权**：“连接 GitHub / 调整仓库授权”跳转当前 App 的 GitHub 安装配置页；用户选择仓库后手动返回内网 forgelet 并刷新。组织授权待批准显示操作提示（未批准记录 API 不可见）；新 installation 必须通过本 App 服务端 API 验证，不信任回调参数，不引入 forgelet 登录/用户/OAuth 体系。
- [x] **6.3a 单仓库启用**：搜索、选择并启用已授权仓库；发现与启用分离，授权新增仓库不自动运行，GitOps 仓库也不自动启用 CI。用 GitHub repository ID 追踪重命名，Installation ID 与展示 full_name 独立；rename 检出后明确要求手动迁移。
- [ ] **6.3b 批量与 rename**：批量启用、自动迁移名称及关联配置，保留历史关联。
- [x] **6.4 首次运行引导**：自动读取默认分支并解析固定 SHA，发现 workflow，检查兼容字段和 profile；保留修改建议/模板，不自动改写远端 workflow。确认后触发首个固定 SHA 运行，展示 Check、日志与产物结果；CD 目标选填，不阻塞首次 CI。
- [x] **6.5 同步与失效**：签名 installation/installation_repositories 事件触发权威列表同步；提供手动刷新及低频、可取消的后台校正。失败同步不视为仓库移除；只有完成的权威快照才确认失权。撤权/暂停后阻止新任务及新授权凭证，不伪装为“未启用”，保留历史。
- [x] **6.6a 第一批自动验证**：分页/metadata scope/权限/伪造 ID/撤权/rename/部分失败单测与 HTTP/SQLite；浏览器授权返回参数、仓库搜索/启用/固定 SHA 首跑；全量 Testcontainers 配置重启/签名事件/真实 Pod 与 CI/CD 回归通过。
- [x] **6.6b 第一批实际验证**：部署 homelab，用第三个真实仓库跑通页面接入、首次运行、GitHub push → CI → Check、日志/产物和重启。
- [x] **6.6c 后续同步验证**：跨账号、签名安装生命周期事件/重复事件、后台校正和撤权队列/凭证处理的真实 k3s 回归，随 6.5 交付。

产品参考：[Buildkite GitHub provider](https://buildkite.com/docs/pipelines/source-control/github)、[Woodpecker 仓库激活](https://woodpecker-ci.org/docs/usage/intro)。
GitHub 接口与边界：[App installations](https://docs.github.com/en/rest/apps/apps#list-installations-for-the-authenticated-app)、[installation repositories](https://docs.github.com/en/rest/apps/installations#list-repositories-accessible-to-the-app-installation)、[Setup URL 的参数不可直接信任](https://docs.github.com/en/apps/creating-github-apps/registering-a-github-app/about-the-setup-url)。

## 阶段 7：管理员登录与 GitHub 账号授权（代码、自动验证与 homelab 部署完成）

2026-10-24 owner 决定开始加入账号系统，替代此前“暂不添加 auth”的限制。本批只实现单个 homelab 管理员与其 GitHub 关联，不开放外部自助注册、团队或多租户。

- [x] **7.1 初始化与凭据**：初次启动初始化 admin；安装 Secret 可指定密码，或生成随机初始密码到数据目录 0600 文件；bcrypt 哈希入库，重启不重置。认证密钥复用已配置主密钥，或在数据 PVC 单独生成。
- [x] **7.2 登录会话**：数据库中保存随机 session 的 SHA-256 摘要，HttpOnly/Secure/SameSite Cookie、7 天绝对到期、登录限速、退出与密码修改/其他会话撤销。同源 JSON 写入，webhook/执行器身份继续独立。
- [x] **7.3 GitHub 登录**：本地管理员先关联；OAuth state、浏览器 Cookie、PKCE、一次性回调和管理员会话绑定；以 GitHub 不变 ID 关联，后续可直接 GitHub 登录。token 加密保存与过期刷新，不自动创建外部管理员。
- [x] **7.4 账号仓库接入**：OAuth `read:user repo` 列出账号仓库，服务端重新核对仓库管理权限；启用前验证本 App installation；未获授权时引导 GitHub 确认，再复核保存绑定（旧版错误的 OAuth 自动加入假设由阶段 8 修正）。沿用 App 集中 webhook、短期 clone 凭据和 Checks，不为同一仓库重复建立另一条事件链。
- [x] **7.5 页面**：登录、密码更新、退出、GitHub 关联与重新授权；Connections 使用 GitHub 账号仓库列表。登录成功与退出立即切换页面并清理私有查询缓存。
- [x] **7.6 自动验证**：单测/HTTP/SQLite、浏览器与临时 k3s：会话/令牌/配置重启、改密撤销、回调重放/跨浏览器、App 授权复核与真实执行 Pod（旧 fixture 的自动授权错误由阶段 8 修正）；原 CI/CD 完整回归。
- [x] **7.7 实际环境配置与部署**：经 owner 授权创建真实 OAuth App 和 Secret，部署 homelab session 模式。管理员/GitHub 登录、50 个账号仓库发现、重启保留与真实 push → 两级 CI/Checks/日志/产物通过；现有 CD 健康保持，实际证据与部署修复见 status。新真实仓库自动扩展 App 授权及组织批准未在本轮操作。

## 阶段 8：仓库接入授权修复与页面重写（代码、自动验证与 homelab 部署完成）

- [x] **8.1 真实原因诊断**：只读 GitHub API 确认 yuki-project 为 admin、OAuth scopes 为 read:user/repo；独立 OAuth token 访问 App 安装接口被拒，不误报为仓库管理员权限不足。
- [x] **8.2 授权流程修复**：移除不支持的 OAuth 安装授权调用，结构化返回待 GitHub 授权/安装/恢复/权限更新；复核前不改可信配置，拒绝过期版本、伪造仓库与错误绑定。
- [x] **8.3 页面重写**：已接入仓库主视图、独立 CI/授权/最近运行状态；搜索筛选、停用、检查运行、管理与高级登记。添加弹窗按搜索展示并分页，账号过滤、权限提示、局部错误、刷新恢复待授权选择。
- [x] **8.4 单测和浏览器**：Go race、真实 HTTP/SQLite、35 个 Vitest、13 组 Chromium、make verify 通过；fixture 不再假装支持错误令牌类型。
- [x] **8.5 Testcontainers 回归**：全量 19 个场景通过，1020.446 秒；真实 k3s 验证待授权不启用、外部确认后实际 Pod、session/配置重启和原 CI/CD。工作台 4 组浏览器 26.0 秒、认证 1 组 8.0 秒，认证专项 86.19 秒；临时容器已清理。
- [x] **8.6 实际 homelab 更新**：2026-10-25 部署含 review #1/#2 修复的 server/executor（amd64 digest 见 status）；健康、session、匿名 401、嵌入 UI 与备份/数据计数通过。该次部署未登录管理界面、未触发真实 CI，也未改变 GitHub App 授权范围。

## 阶段 9：Review 正确性与可靠性修正（代码、自动验证与 homelab 部署完成）

- [x] **9.1 结果可信度与大小限制**：确认已有 #1/#2 修复并补齐 needs 输出合入后的大小检查；增加 executor → HTTP → SQLite 的 COE 基础设施失败回归，沿用计划 900 KiB / run 16 MiB 限制。
- [x] **9.2 Checks 与事件投递**：空详情 URL、远端 Check 404 重新对账与 CAS；持久化退避/12 次预算/最终诊断/管理员重试，失败项不阻塞后续记录，详情页可独立重试 Checks。
- [x] **9.3 调度与取消**：永久/临时错误分类、重试耗尽释放并发、45 秒 grace、终止 Pod 有界收尾、5 分钟默认可配置控制面中断容忍。
- [x] **9.4 配置与身份**：rerun 校验启用/profile/build、同名新仓库 ID 冲突、Flux path；工作负载 JobID 比较、旧计划默认 deadline、内部环境过滤、加密密钥丢失/替换启动失败。
- [x] **9.5 列表开销**：运行列表从 SQL 移除重复执行 payload/步骤/变量/详细结果；详情/claim 保持完整。
- [x] **9.6 自动验证**：单测/HTTP/SQLite/race、make verify、35 个 Vitest、14 组 Chromium；全量 Testcontainers 20 个场景通过（1046.235 秒），覆盖 70 秒停机后同 UID 恢复、真实 Pod 所有权漂移与取消收尾。全量启动后追加的 needs 大小检查另用最新镜像专项通过（104.174 秒）；全量中的工作台 4 组和认证 1 组真实浏览器亦通过。
- [x] **9.7 homelab 部署**：2026-10-25 部署 server `sha256:fbc91710...`、executor `sha256:cc230abb...`（amd64 digest 见 status）；schema v5→v6 迁移先在本地生产快照副本上验证，再升级线上库。健康/session/匿名 401/UI 与部署前后数据计数通过；未登录管理界面、未触发真实 CI。v5 备份和旧镜像记录保留，旧程序不能直接打开 v6。

## 阶段 10：以完整 Workflow 运行驱动兼容层（首批真实仓库交付完成，兼容扩展待办保留）

owner 要求先做 GitHub Actions YAML 解析与运行，以整个 workflow 能执行完为目标。2026-10-29已完成首批9仓库固定提交的CI/原发布语义、Tasks完整PG18和platform-web实际CD；后续提交仍需重新验证。下面10.3b/10.4b/10.5剩余扩展保持未完成，不将首批交付等同完整GitHub Actions兼容。不创建spec或审批门禁。

- [x] **10.1 库与实现调研**：检查 actionlint v1.7.12、act v0.2.89、GitHub 官方 languageservices/runner；三份 steam-tasks 原始 workflow 的 parser PoC、7 个表达式对照、本机 act host 成功/失败运行试验完成。来源、依赖、限制见 architecture；调研阶段没有修改产品依赖或宣称真实 CI 通过。
- [x] **10.2 标准 AST 与诊断（第一批）**：引入 actionlint 解析适配；识别 permissions/defaults/run-name 等标准字段，区分语法和执行能力错误；保留完整语义到中间计划，清除基于少数字段的误拒绝。
- [x] **10.3a 同仓库可复用 Workflow**：固定提交文件快照、workflow_call、typed inputs/default/required/模板、显式 secrets/inherit、outputs、嵌套作用域与循环/深度限制；持久化 gate/子图/result，继续使用现有并发/日志/重启协议，保留 rerun 原始触发参数。
- [ ] **10.3b 调用能力扩展**：远程 ref 解析并固定 SHA；调用 job 的 matrix/concurrency、callee workflow concurrency、运行期输入驱动的提前执行设置；第一批明确诊断。
- [x] **10.4a 表达式引擎**：actionlint AST + act v0.2.89 MIT 局部适配（无 runner/model/Docker 依赖），事件对象、索引/过滤、转换、比较优先级、有界求值、状态回调和分阶段上下文；语义小样例与前置官方 PoC 对照。
- [ ] **10.4b 运行期规划扩展**：动态 matrix、workspace hashFiles 等按实际需求补齐；不允许控制面隐式扫描本机文件。
- [ ] **10.5 通用 Actions 剩余执行能力**：显式act的通用ref→SHA、真实Node/Composite/Docker Actions、setup/cache及受限凭据核心已经在10.5b/10.6b/10.6c完成；native继续使用明确受限的适配器。未完成项主要为act原版artifact v4协议、可靠的逐step timeout、workspace-local Action pre等，私有远程Actions仍不支持。按真实workflow需要逐项交付，不把整个调度外包给act。
- [x] **10.5a 执行内核对比工具与选型**：固定 act v0.2.89 / Gitea act v0.262.0、独立锁定模块、真实单 job/依赖快照、Node/Composite/post、调用与缓存、临时 k3s/按需 Docker。优先上游 act；记录 Gitea 强制 /api/v1、空结果、共同 PTY race 与完整 workflow always 缺口，不能将负向探针称为完整兼容。真实 steam-tasks 原 CI 已在两者执行到业务依赖失败，详见 status。
- [x] **10.5b job worker 产品接入**：正式独立 act 单 job worker，使用 Docker Exec 避开 stock host PTY，不替换 SQLite 图和全局调度；接续 claim/日志 ACK/result/取消/重启协议，真实 Node20/24、受限 token、PVC cache facade 和显式按需 Docker profile。单测、HTTP/SQLite、Testcontainers 和 homelab 部署完成；专用仓库真实 push → CI/build → 原生 CD → GitOps → Flux 健康应用通过。全量外网失败项及专项补跑结果分列于 status，不混称全量整体 PASS。
- [x] **10.5c 生产形态测试仓库与 homelab 实验**：按 owner 最新要求暂停用业务库试验；复用三个专用测试仓库，增加 Go/PostgreSQL 应用、固定版本私有 SDK、近似 steam-tasks 的 ci/reliability/image workflows；先部署基线，再验证真实 Actions、冷/热缓存、必跑数据库验收、镜像发布、CI 失败阻断、故障健康检查和 GitOps/Flux 回滚。单测、集成、Testcontainers 与实际操作分开记录，不将 operator 桥接当产品内核接入。
- [x] **10.5d 执行准备与日志效率**：管理员固定 digest 公共镜像目录、自动拉取/原名登记、Zot Docker 28.5.1 引擎、失败阻断；8 KiB/200ms 同 step 日志合并，保留脱敏、不可变序号重试、ACK、背压、取消及重启恢复。make verify、HTTP/SQLite 与最终 25 个 Testcontainers 场景完整通过；部署 homelab，原测试 workflow 真实 push → CI/build → GitOps → Flux、回滚/恢复和两种取消阶段验证完成，无手工预热。不增加资源基线门禁；强制拉取/独立构建引擎的源配置仍为明确边界。
- [x] **10.6 steam-* 实际仓库交付**：以账号中已有 Actions 的 9 个仓库为验收对象，按以下批次交付；完整清单、固定提交与当前阻塞见 compatibility 的业务仓库盘点。不删除原测试、不以跳过 cache/publish 或空实现冒充兼容。
  - [x] **10.6a 只读盘点与当前编译检查**：使用 gh 扫描 15 个 steam-* 仓库，9 个包含 13 份 workflow；按各默认分支固定 SHA 下载并调用当前 ValidateFiles，6 份规划检查通过、7 份诊断拒绝。读取 Dockerfile、模块/脚本、近期 GitHub 运行记录；这不是 Forgelet 实际 CI/CD 成功。
  - [x] **10.6b Go/Node 首批原始 workflow 接入**：公共 Action tag/branch/full SHA 与远程 Composite 依赖在新运行保存前固定，重跑/重启/重复 delivery 不重新追踪 tag；编译保持纯逻辑。补齐可重试源故障和 job API provider 上下文。steam-platform-server 原 check 与 steam-admin-web 原 ci/image 在临时 k3s 完成 5 次运行、28 个原步骤：Go/race、Node24/npm、冷热缓存和原 login/metadata/build-push 的 manifest digest 核对通过。make verify、追加 race/lint、HTTP/SQLite 与最终全量 Testcontainers 25 场景通过；本批不部署 homelab，不算真实账号 push/Checks/CD 接入。通用解析支持账号盘点中的合法 tag，但 setup-go@v6、pnpm、Buf、setup-buildx 等仍需在后续对应仓库验证真实 metadata/运行行为；解析成功不等于执行完成。
  - [x] **10.6c 镜像构建与缓存协议**：代码、单测/集成和临时 k3s 专项验收完成；包括实际大层分块、重复查询复用和原始业务两轮发布。已部署 homelab，并以 steam-platform-web 两次真实 push 验证原 workflow、pnpm false→true、独立 builder 依赖层 CACHED、镜像发布和 GitHub Checks。
    - [x] CacheService v2、独立 BuildKit 可达端点/能力 token/有界分块、type=gha 冷热缓存；真实控制面重启保留执行、失败不覆盖发布、取消清理。单测/HTTP/SQLite、make verify、全量 Testcontainers 26 个必选场景及最终修改后的独立 BuildKit 专项通过；完整命令与最后小修复验证范围分别见 status。
    - [x] 管理员 builder image/TOML 默认配置，显式 workflow 输入优先；明确独立 builder 不自动继承 engine 镜像目录，拉取失败保留诊断。
    - [x] packages:write 显式 Secret 引用、领取时权限复核、源只读 token 分离，拒绝 PR/native；原始 steam-admin image 与 steam-login 的自有 registry/GHCR 两次隔离发布及 digest 验证通过。
    - [x] steam-platform-web 原 check 冷热两次与各自 needs:image 完整通过：在 Forgelet 外确认并修复业务 hydration 竞态，保留原 workflow/E2E/Dockerfile 字节；显式源码补丁与标准工具 profile 下，共 28 个原主步骤、56 Playwright、pnpm false→true、新 builder RUN 层 CACHED 及 latest/SHA 标签 digest 核对通过。默认 129 MiB 实际 SDK 分块、重启/失败/取消专项及 make verify 通过；单对象与暂存字节预算不变。steam-api 本批仍为原 YAML 编译样本，真实业务测试问题留在 10.6e。
  - [x] **10.6d Rust 执行环境**：steam-cm 原 rust-ci.yml 使用 ubuntu-24.04、Rust 1.97/rustup、pwsh、Python3 和 Docker smoke/managed tests；补齐显式 profile、shell 行为及取消/退出码测试。保持 publish=false 默认，不把普通 push 改成发布，更不绕过容器安全/生命周期验收。工具与引擎均随 job 按需运行，不新增常驻服务。
  - [x] **10.6e 业务修正与 CD 接续**：Tasks SDK priceregion/独立Docker context及实际测试阻塞已修正；22b8b32在homelab完成CI、原手动入口完整PG18（保留原测试/断言与20分钟）、Zot发布/双标签/Action摘要/Checks及断网迁移smoke。steam-api b8f4702/8ca9acc3原测试/镜像/Checks和标签摘要已验收；platform-web原workflow冷热、镜像及实际GitOps→Flux健康、失败阻断、回滚/恢复已通过。业务失败、平台失败和显式workflow优化分别记录，旧失败保留。实际部署目标为platform-web；其余仓库按原发布语义验证，不新增生产部署。SDK当前公开，跨仓库短期token仅在实际私有依赖需要时显式扩权。
- [x] **10.6f 执行镜像内公共 Action 源码缓存**：完整 SHA/归档校验和与commit header验证、未预置回退/损坏拒绝、原Node/act行为保持。单测/HTTP、实际七份归档断网镜像Testcontainers、完整临时k3s回归1830.233秒通过；Ubuntu d7已部署，Tasks f6原始快照重跑eb0完成Zot发布、双标签/Action摘要/Checks和非root只读断网smoke。完整PG18及10.6e/10.7b已在后续22b8b32验收完成，见10.6g/status。
- [x] **10.6g PG18 完整 workflow 限时优化**：每workflow一个真实Testcontainers PG18、每测试独立数据库；原172个测试文件/断言、race/coverage、迁移及20分钟不变。业务22b8b32单测/集成/真实Testcontainers生命周期及53包完整PG通过；homelab手动98b5完整success、精确job Check成功、终态/ACK和Pod清理确认。PG步骤4分26秒、全部步骤9分30秒、含镜像准备11分43秒，均保留原1200秒预算；Go缓存true、Codecov仍保持原缺token非阻断语义。
- [x] **10.7a 第一批自动验证**：make verify、单测/真实 HTTP/SQLite/执行器、23 个全量 Testcontainers 叶子场景通过（1117.652 秒）；最新整对象诊断追加 2 场景专项通过（217.507 秒）。覆盖嵌套/括号 typed inputs/secret 作用域/outputs、失败/跳过/取消、rerun、并发、真实重启和原 CI/CD；workflow 88.2%，调度/调用核心细项见 status。修复真实 Pod 发现的领取→凭据阶段取消竞态。
- [x] **10.7b 完整业务与实际环境验证**：单测/集成/Testcontainers、九仓库固定提交的实际CI/发布及Tasks22b8b32完整PG workflow均已通过；本轮make verify与真实PG夹具/生命周期验证、当前Forgelet源码全量临时k3s1830.233秒分别记录。现有homelab控制面/执行镜像及业务Web的实际GitOps/Flux健康、失败阻断/回滚/恢复已验收；解析样本或独立fixture未代替业务运行，其他仓库未新增生产部署。

2026-10-28 18:47追加：Tasks cfd原CI成功，原镜像自动发布最终latest PUT EOF失败，操作员补写成功与自动workflow失败分开记录。PG18时间精度fixture修复已生效，但原手动0b52遇Ryuk等待并最终超时。新增Ryuk跨包生命周期真实Testcontainers对照PASS80.757秒，make verify与集成lint通过；仅ENV变化的Ubuntu工具镜像90ad已部署，原PG18 eec5重跑中。按owner要求继续将下载依赖缓存在Zot，Atlas已完成，私有业务镜像本机分段下载待完成后校验上传；不因此改变原发布目标或勾选10.6e/10.7b。

10.6 后续每批随功能验证：单测覆盖 ref 固定/错误诊断、权限与 shell 退出/取消；HTTP/SQLite 覆盖持久化与重跑不漂移；Testcontainers 使用临时 k3s 验证真实 Go/Node/Buf/pnpm/Chromium/Rust、缓存冷/热与失败隔离、BuildKit 发布和取消/重启。随后独立记录真实仓库固定 SHA 的运行、Checks、镜像 digest 及需要部署时的 Flux/健康/回滚。保持低常驻资源，不引入 spec、独立审核或性能基线门禁。

## 接下来：阶段 11（日常使用与运行效率，11.1–11.4已验收）

阶段10首批交付已完成。下一步按11.1→11.2→11.3→11.4推进，每一批随功能运行单测、HTTP/SQLite集成、Testcontainers及独立homelab验收；不建立spec审批或资源基线门禁。owner已授权完成11.1–11.4；11.1–11.4的代码、make verify、完整Testcontainers及各项homelab实测已完成；Admin Web正向发布、CI失败阻断、健康失败与回滚/恢复、重启幂等均已验证。11.3保留明确边界：Tasks独立ref冷缓存的原测试/PG18成功，但完整workflow在coverage步骤达到原20分钟而超时；相同固定源码和Action的main热缓存完整流程成功，不将冷运行改记成功。具体计时与证据见status。

- [x] **11.1 运行进度、计时与警告**（第一批）：执行器上报结构化准备/step开始/结束事件，持久化有界、幂等进度；API/UI区分排队、Kubernetes等待、镜像准备、实际执行及收尾，显示步骤实时状态和耗时。继续以最终result/日志ACK确认终态，不用日志正则猜测成功，也不把重连当重跑。标准Action annotations/显式诊断展示为警告，不能从任意stdout判断第三方上传成功。兼容旧历史的缺省时间；取消/乱序/重复事件/控制面重启有回归。临时k3s验证运行中UI、日志与进度恢复；homelab分别复验Go、Node、Tasks PG18。完成条件：用户无需下载日志或人工脚本即可看出任务在等什么、耗时在哪里、是否有警告。
- [x] **11.2 GitHub接入状态同步**（承接6.5/6.6c）：处理签名installation/installation_repositories生命周期事件、幂等同步和有界后台校正；区分仓库未启用、未授权、安装暂停、同步失败。失败刷新保留最后成功快照；只有完整权威快照才确认失权。撤权/暂停阻止新的调度和凭据领取，明确排队/运行中任务处置；保留历史，恢复授权可重新启用。单测/HTTP/SQLite与真实k3s覆盖重复事件、部分失败、撤权/恢复、重启和凭据边界；homelab用测试仓库完成授权新增/移除/恢复，不扩大业务权限。
- [x] **11.3 按需准备执行依赖**：原prepareActMirrors遍历全部配置镜像，每个新引擎重拉；现已实现管理员显式镜像分组/选择及诊断，减少无关Go/Node/Rust/数据库镜像准备。动态shell/Testcontainers依赖不能仅靠扫描YAML准确推断，保留显式依赖配置和旧完整目录兼容。保持固定digest验证、独立BuildKit的镜像配置、取消/清理、Pod自有引擎；不共享Docker data或宿主socket、不新增空闲Docker服务、不靠扩大并发解决等待。Go大缓存恢复与公共Action归档按实际计时再优化。测试选组、缺失/损坏镜像、取消/重启和Docker Action/BuildKit/Testcontainers；homelab重跑相同固定源码，分别记录冷/热缓存及准备/执行时间。Tasks已通过的20分钟结果是Go缓存命中场景，不预先承诺任意冷缓存/公网故障都在20分钟内。
- [x] **11.4 下一批业务CD**：已在原platform-web之外交付配置/依赖明确的无状态应用steam-admin-web（已核对其环境变量、API地址、Ingress与健康检查），复用现有target/native CD/独立GitOps路径，关联通过CI的固定SHA及镜像digest。先完成清单、测试和可检查的配置，再进行真实部署。验收成功发布、CI失败不投递、健康失败不视为部署成功、digest回滚/恢复及重启幂等；其他仓库按需求接续，不把镜像push当作已经部署。

已知业务/外部问题单列处理：Tasks的Codecov仍缺token，需显式配置对应secret引用并验证远端接收，不能把原非阻断step成功当成上传成功；Admin Web历史1CPU按钮断言失败尚未确认唯一根因，3CPU重跑通过不等于根因修复，保留原断言做受限CPU复现与同步修正。它们不通过扩展YAML解析能力解决。

兼容扩展仍保留10.3b/10.4b/10.5，后续出现真实workflow需求时逐项排期。优先考虑逐step timeout与跨job artifact的具体使用场景，再做远程reusable/调用matrix与动态matrix；schedule、job.container/services、OIDC和私有远程Actions同样不提前宣称支持。act执行期hashFiles已有上游workspace求值能力；native/控制面规划缺少对应能力，两者分开描述。

阶段 1–3 已完成当前清单；1.8 / 3.6 有真实 homelab 部署/回滚记录，1.10 的代码、独立 k3s 和实际 homelab 磁盘验证均已通过。
1.10 实现批次的 `make verify`、17 个 Testcontainers 场景全部通过；本批完成实际部署和真实 GitHub → CI → GitOps → Flux 复验，应用 HTTP 200 且版本/digest/revision 相符，完整结果见 status。
Web 工作台已完成自动验证与 homelab 实际部署，镜像和运行/发布/回滚证据见 status。
后续按实际使用扩展 workflow/Actions；homelab 已使用磁盘保护的默认阈值和新 server 镜像。
继续按阶段实现并更新进度，不引入 spec 审批、独立基线审核或额外管理平台。


## 2026-10-27：etcd 告警后的执行资源保护

- [x] 历史告警/延迟、节点负载与 k3s 重启时间核对，保留现场指标；不将相关性当作唯一根因证明。
- [x] 临时 homelab 配置：所有执行 profile 使用显式 worker 标签，暂时并发 1，保持控制面服务。
- [x] 引擎 CPU/内存独立配置与有效资源校验；race 单测及实际 Pod 配置回归用例。
- [x] homelab 轻量调度探针：一个 worker Pod 准入，另一个资源不足 Pending，node1 不匹配；探针已删除。
- [x] Testcontainers 真实 act/restart/cancel 回归及受限资源断言通过（首轮公共 Action 源 EOF 失败，独立重跑 PASS 468.427 秒；不是全量回归）。
- [x] 保护版本部署：引擎 1 CPU / 4Gi 真实预算、worker 限定；恢复最多 2 个 starting/running，容量不足继续等待。
- [x] 部署后健康与 etcd 告警复查、状态文档同步；事故处置阶段未恢复重型业务全链路。
- [x] 修复嵌套Docker/Buildx绕过祖先配额、job CPU发现失真与大缓存256MiB限制；make verify、完整回归与最新CPU专项分别记录于status，已配套部署；包含CPU发现修正的新完整回归也已PASS1522.854秒（27必选叶场景，2可选fixture SKIP）。
- [x] 修复大对象分块清单XML仍限32KiB的协议缺口；最大长度ID/分块额度回归、make verify、384MiB真实BuildKit专项及完整Testcontainers PASS1654.999秒（27必选、2可选SKIP），新supervisor已部署；具体业务结果仍单列。
- [x] Tasks保留原20分钟：旧1/2CPU冷编译超时、12Gi驱逐及中间3CPU对照分别留证；最终Ubuntu request500m/limit4CPU、4Gi/24Gi、node2 worker与并发2下，22b8b32完整PG/CI/Zot发布/Checks验收成功，含准备11分43秒。owner已移除MongoDB；收尾etcd无告警，详情见status。
- [x] 在受限预算下恢复首批9仓库固定提交的真实CI/发布语义及Tasks完整PG，Rust及Web CD另有完整验收；实际Pod已回收、业务Web/Flux健康、etcd无告警。保持既有预算，未增加任务槽位；不代表未来任意并发负载已验收。

2026-10-28 03:50追加：Tasks f495原race阶段最终缺失终态ACK，保留interrupted；停止确认由等待容器文件系统删除改为杀停并复查运行状态，新增回归及含后台容器/256MiB层的真实k3s超时验证，自动测试中，尚未部署。homelab公共Go标准库编译缓存层构建中，仅优化冷启动；API/Tasks/PG/Mongo/Rust仍按原条件逐项验收，不提前勾选10.7b。

2026-10-28 04:17追加：停止确认修正8220b7c的make verify及全量Testcontainers PASS1575.496秒（27必选叶场景、2可选私有fixture跳过），实际API b8/8ca9原测试、镜像、缓存导出、Checks及标签digest验收成功；Tasks/PG/Mongo/Rust继续待验收，10.7b尚不勾选。

2026-10-28 04:45追加：API实际原workflow与镜像已通过。Tasks e352证实kill后Docker状态延迟导致缺ACK；新增有界准备15分钟/原workflow预算分离、停止状态轮询，make verify及专项race通过，新的真实k3s/全量/部署与业务重跑仍待完成。Rust新真实push 8e265947已启动，尚不勾选验收。

2026-10-28 04:56追加：c1d1929准备预算/停止轮询真实k3s专项PASS507.893秒，已部署server724e776d/supervisor083b2a4d并保留活跃任务。全量仍进行；Tasks原fe3两入口7f025d00/86901c7e入队，Rust原test九步成功/image进行中，仍按实际结果逐项勾选。

2026-10-28 05:02追加：10.6d实际8e265947/50d91035原test/image、GitHub Checks、原smoke及release内两项managed生命周期测试全部通过；普通push publish=false保持且托管Actions恢复。10.6e/10.7b仍待Tasks两个原入口与手动PG18/Mongo7，不因Rust成功提前勾选。

2026-10-28 05:24追加：c1d1929全量Testcontainers PASS1653.055秒（27必选叶场景、2可选私有fixture跳过，临时资源已清理），make verify/专项/全量齐备；真实Rust已通过，Tasks两入口和手动PG/Mongo仍待结果，10.7b继续未完成。

2026-10-28 05:30追加：3CPU原冷CI 7f025d00仍20分钟timed_out，但已正确ACK/清理。只将homelab Ubuntu引擎突发limit调整为4核、request1/内存4Gi/并发2/worker隔离不变，Rust仍3；原固定计划7d1b8239/54637ffc新运行待验收。保留原20分钟和真实失败，Tasks/PG验收继续未完成。

2026-10-28 06:12追加：Ubuntu4CPU实际可见性通过，原Tasks CI7d1b8239在原20分钟内返回failure，race暴露DuckDB2.0原生库SIGILL和fence测试异步时序；3CPU旧日志也包含SIGILL。fence测试本地修复/race重复验证通过但未推送；固定版本的CPU兼容共享库正在本机限额交叉编译，尚未部署。image54637ffc独立遇到Atlas下载TLS失败，发布skipped。保持原workflow/断言、worker隔离/内存准入，不把CPU调整或本地回归视为Tasks完整验收，10.6e/10.7b继续待完成。

2026-10-28 06:24追加：DuckDB同2.0.0/x86-64-v2可选工具镜像已构建，make verify和真实Go驱动Testcontainers PASS35.310秒；物理N5105原生SQL探针通过并清理。固定镜像6ace4272已只替换Ubuntu runner，资源/隔离策略保持；测试同步修复7c5d09a已真实push，原YAML的CI1b17a3c4/image221882fe正在运行，随后验收手动PG18/Mongo7，清单尚不勾选。

2026-10-28 07:00追加：Tasks真实7c/1b原20分钟终态timed_out，但lake PASS1.073秒证实该原生初始化不再SIGILL；另有engine transcript事件处理时序失败。修复c836ca1保留golden/原YAML，race目标500轮与全包30轮通过，已推送独立分支，尚未推送remote main。自主旧image221明确cancelled，托管Actions恢复。Mongo7官方需要AVX；node2具备、node3缺少。已准备并dry-run将无状态windmill-app从node2迁到node3、再以500m/4CPU及4Gi完整预留在AVX2 worker运行Ubuntu CI的方案，涉及其他服务，等待owner确认，未部署。10.6e/10.7b保持未完成，不能把额外迁移方案或本地通过算成CI/PG-Mongo真实验收。


2026-10-28 10:16追加：owner新main04f3dec/40af05d已移除MongoDB运行时代码、依赖和测试，本轮10.6e/10.7b的数据库验收改为原workflow的手动PG18输入，不再需要Mongo7/AVX或Windmill迁移。旧迁移方案未执行且已撤销；原Ubuntu worker/资源配置保持。最新owner原CI因queue测试取消时序失败，正在合并保留原断言的同步修复；原image继续运行，不取消owner push。原CI/镜像/Checks/PG18未全部验收，清单保持未完成。


2026-10-28 11:33追加：bd3原node3 CI完整测试/race通过，setup-go缓存tar阶段到原20分钟timed_out，整个CI仍failure；Codecov上传无token并非成功上传。为解决已实测的冷路径预算，执行owner已批准的Windmill原镜像/资源不变滚动迁移（node3 Ready/HTTP/version与imageID核对通过），Ubuntu按原批准500m/4CPU、完整4Gi及24Gi临时空间安排node2；不新增AVX标签、并发2与Rust不变。同原push快照CI5865/image7aaf重跑中，失败历史保留，PG18继续按原workflow显式输入验收，10.6e/10.7b仍未完成。


2026-10-28 12:37追加：Tasks bd3在node2原CI5865和image7aaf、GitHub Checks及registry f557摘要全部验收成功，原YAML/20分钟保留；实际Go缓存包超过旧1Gi，保存只有警告，因此热缓存/PG18尚不算通过。显式对象上限2Gi与跨worker缓存5分钟有界传输已实现，artifact256Mi/2分钟、默认缓存256Mi、全局总预算不变，补齐父Context/取消/认证回归；make verify通过，真实1120MiB BuildKit大对象专项653.769秒通过并清理，当前源码全量Testcontainers进行中。待部署后保存/恢复真实Go大缓存，再运行原手动PG18；10.6e/10.7b继续未勾选。


2026-10-28 13:12追加：2Gi对象/5分钟缓存传输策略已部署，当前源码3bb6814全量Testcontainers PASS2360.406秒（27必选叶场景、2可选私有fixture SKIP），含1120MiB缓存冷/热/重启/失败/取消；临时资源清理完成。真实Tasks bd3原CI/镜像已验收，大缓存补验a588受原Atlas latest公网下载约80KB/s影响，仍在原20分钟预算内等待；PG18按原输入尚待执行，10.6e/10.7b不提前勾选。已移除不再需要的mongo:7.0预取映射，将随计划重启生效，不改实际数据库。


2026-10-28 13:16追加：a588真实缓存补验在原Atlas下载阶段到20分钟timed_out，Pod已清理，setup-go post未执行；验收脚本停止，未启动PG18，也未重启server。多个地址/现有代理有界对照未找到足够快的下载路径；不改原超时、不跳过检查。已询问owner是否接受固定Atlas版本/校验和与工具缓存，业务YAML尚未修改；真实热缓存与PG18保持未完成。

13:18：空闲时正常重启已应用Mongo预取清理，rollout/API就绪；不将此重启算作大Go缓存持久性通过。


2026-10-28 15:04追加：owner授权Atlas切换Zot，官方v1.3.0完整SHA验证后已发布只读工具artifact，无新常驻服务。Tasks f5cff55仅修改安装与工具cache，迁移/全部测试/20分钟保留；行为race20轮、make verify及真实Linux安装/两套迁移/断网缓存/损坏修复Testcontainers11.170秒通过。真实push CI c619/image d1ea均已接收、托管Actions恢复；先运行image的reliability，后续按实际缓存owner验证大Go缓存，再重启/手动PG18，不能提前勾选。


2026-10-28 16:20追加：f5冷reliability保存实际Go cache1,592,818,688B，CI c619新Pod的Go/Atlas均true且成功，server重启后同一cache元数据保持。镜像build因旧应用base 0f79不存在而失败；按同一Zot授权将Atlas Dockerfile stage改为scratch+固定摘要ADD/checksum/755，真实BuildKit及Testcontainers正/负例通过，安装器+Dockerfile最终15.207秒，lint0。新72bd3ba真实push继续原入口、镜像与PG18验收，尚不勾选最终完成。


2026-10-28 17:02追加：72bdCI及原image的reliability/两类cache/迁移/race通过，实际Dockerfile Atlas ADD仅1.8秒，应用四个程序构建通过；原image2d237在已发布sha标签后，最终latest manifest PUT发生EOF，仍记failure，不以已构建或单tag冒充成功。固定原计划重跑451a713e，同时独立创建原PG18手动f7460c7e，等待node2容量；最终发布/PG18未完成，清单仍不勾选。


2026-10-28 17:31追加：旧72原PG18完整执行13m1.231s，唯一失败是时间ns与PG微秒精度的严格断言不匹配，实际观测154个PG18容器；生产upsert未改first_seen。微秒对齐测试输入、保留原严格断言并新增observed_at前进断言，真实PG18/race5轮48.989s通过；测试-only cfd已真实push。只取消自己的旧72待构建重跑451，旧PG完整失败证据保留；新CI354/image617与原PG18手动0b52继续验收，20分钟与全部测试保持，清单不提前勾选。


2026-10-28 19:38追加：owner授权应用镜像发布迁Zot，Tasks f6f4105已真实push，目标forgelet/apps/steam-task及专用exact-path账号完成部署；真实Zot ACL正/负验证、可选Testcontainers9.513秒和make verify通过。缓存cfd镜像OCI全hash/长度核对及非root只读断网Atlas/迁移smoke通过。CI6a95/imagea142仍在运行，等待完整自动发布及标签/Action/Checks核对。Ryuk2m原PG18 eec5仍interrupted，原失败保留，不能将独立生命周期用例当成完整手动workflow验收；10.6e/10.7b/第三批保持未完成。


2026-10-29 09:00收尾：包含当前源码与七份Action实际镜像的完整Testcontainers PASS1830.233秒，Rust/SDK/Web/登录/保留清理均已实际执行通过；私有业务目录的两项可选fixture未配置，真实仓库验收另列。今日make verify通过（35前端、14浏览器29.6秒）。Tasks新Zot发布与隔离smoke已完成，10.6f完成；6752原PG18二十分钟timed_out且最终ACK正常，10.6e/10.7b/第三批保持未完成，后续需优化完整PG流程开销并再验收。


2026-10-29 10:20追加：Tasks22b8b32真实CI06db20fc/image39fb828f及手动PG98b5a9fa全部成功；原172测试文件/断言和job1200秒保留，PG步骤4分26秒、步骤合计9分30秒、含Zot准备11分43秒，实际1个PG18、53包race通过。新发布f683f162的双标签/Action摘要/7个push Checks、独立PG Check及非root只读断网Atlas/迁移smoke通过。make verify、53包原short/race/coverage、完整PG及真实夹具隔离/成功/失败/取消Testcontainers通过；未修改Forgelet生产Go，当前完整k3s1830.233秒沿用本日09:00结果，不冒称重复执行。10.6e/10.6g/10.7b及本轮第三批完成，现有实际CD目标仍为platform-web；阶段10远程reusable/动态matrix/完整artifact v4等保留未完成。


## 用于日常开发（2026-10-29，12.1/12.2完成）

先以Admin Web形成实际开发闭环，不把更多通用Actions能力、多租户或HA作为使用前置条件。下列代码、自动测试、配置变更和真实验收分别完成后再勾选；不新增spec审批或基线门禁。

- [x] **12.1 开发分支缓存复用**：可信同仓库当前ref→PR base→默认分支回退读取；默认分支由服务端可信元数据确定。写入保持当前ref，禁止兄弟/子分支反向污染，保持repo/version/平台隔离。补单测、HTTP/SQLite集成和Testcontainers分支/PR回归，用实际新分支验证默认分支缓存命中。
- [x] **12.2 单一发布来源与普通PR闭环**：先把platform-web GitOps对齐现网digest，再移除Flux镜像覆盖，验证发布/回滚。以Admin Web做真实功能分支→PR Checks→合并→CI→Zot→GitOps→Flux；选择Forgelet作为试用仓库唯一日常CI/镜像发布来源，保留重新启用GitHub workflow的应急说明。两个试用仓库对应托管workflow已明确停用；其他仓库不冒称已切换。
- [ ] **12.3 覆盖率与自身CI收口**：确认Codecov能识别两个私有仓库后，合并已准备的token/slug引用，验证实际上传回执，不能依赖非阻断步骤绿色。阶段11形成可追溯Git提交；Forgelet自身接入时，拆分verify/全量集成预算并验证Go1.27及嵌套Testcontainers的按需资源。不要求先接入全部业务CD。

12.1/12.2实现、提交推送、自动验证及homelab实测已完成；12.3已完成token保护/加密配置和Git提交检查点，但Codecov上传仍返回Repository not found，业务YAML补丁未推送，自身CI预算/执行环境仍待验证。

12.1推进：已实现服务端跨ref读取回退，增加顺序/去重单测和HTTP+SQLite回归（PR base、lookup、前缀优先级、读写隔离、版本/仓库隔离、不可读对象不回退）。原native与act共用runtime blob端点；新增临时k3s多Pod+重启专项PASS324.970秒（两项叶场景，非全量），make verify完整通过（42前端单测、17浏览器）。业务分支0bde91ea与PR befc785a均完整成功且cache-hit=true；12.1完成。12.2已按owner本轮授权完成托管workflow切换、Flux覆盖修正及实际发布/回滚；12.3保留未完成。

12.2收尾：Admin PR#1合并945431dc的普通CI通过，旧默认builder发布明确取消；标准Buildx/cache优化94f9fc6的真实push完成CI→Zot→GitOps→Flux5568a75a。platform原workflow的两次失败保留，da701f5同固定计划198edac8最终48/28测试、cache导出、发布与部署665a0484成功；真实回滚6ee9e663并恢复665a0484、同ID重放不产生重复GitOps提交。首轮cache导出发现“6GiB总量/已存4.044GiB/每次误预留2GiB”阻断，已用实际buffer预留修复并通过单测/HTTP/SQLite/真实k3s超额与重启验证，未增预算或忽略错误。精确时间、失败边界和源提交对应见status收尾段。


## 阶段13：现有业务可靠性收口（2026-10-30，优先三项已交付）

本批不增加新产品功能。owner授权修复阻断、测试、部署homelab及真实仓库验证。

- [x] 13.1 自动发布防倒退：来源身份取自持久化run，发布前核对当前来源分支；旧构建/旧计划重跑不得推进GitOps。保持写入丢ACK恢复、取消/重启与显式回滚语义。
- [x] 13.2 凭据恢复：消除跨仓库token请求的全局网络锁；同scope合并、等待可取消，令牌请求预算小于执行器单次请求；区分永久授权拒绝与暂态失败，保留授权复核与脱敏诊断。
- [x] 13.3 缓存满额：按访问顺序淘汰可重建cache，保留artifact、读流、当前producer与在途字节额度；LRU重启恢复，真实超限仍明确失败。
- [x] 单测/race、HTTP/SQLite集成、Testcontainers完整回归、最终发布补丁专项、部署后真实仓库与GitOps/Flux验收分别记录。完整回归2642.225秒、最终发布专项677.700秒；7项外部可选夹具SKIP单列。Admin Web/steam-cm原固定workflow重跑成功，旧来源拒绝、缓存满额/重启和实际Flux健康已核对。

- [x] 13.4 Tasks 分支冷缓存 20 分钟收口：不新增产品代码，使用 12.1 的当前 ref→PR base→默认分支回退；真实 `workflow_dispatch`+PG18 在无自身缓存的独立 ref 上 hit 默认分支 setup-go/Atlas 缓存，executing 793.5 秒完成，原 1200 秒/测试/断言不变。补 workflow_dispatch 冷 ref 单测、HTTP/SQLite 集成和 Testcontainers 1 分钟超时回归（专项 PASS 801.518 秒，叶场景 45.00 秒）。默认分支也未缓存的新依赖集仍按 miss 保留边界。

阶段13当时遗留的其他仓库单一CI来源与业务CD接管已在阶段14完成；Codecov与自身CI仍见12.3。Rust公网依赖本次CM完整运行未复现原下载超时，外部可用性仍需跟进。不将本批三项及Tasks冷缓存通过算作全部业务接管完成。


## 阶段14：其余业务日常接入（2026-10-31，完成）

Owner授权对齐并推送本地已提交业务代码；未提交改动保留原项目。CM只统一CI，生产池沿用受控发布，不接自动CD。

- [x] 核对Tasks已有13.4验收，保留20分钟和真实miss边界。
- [x] 其余7仓库唯一CI来源配置：Forgelet入口/授权保持，10个GitHub hosted workflow已停用，原状态和恢复命令保存；新源码完整CI结果单独验收。
- [x] Server/ETL/Admin/API/Tasks/Login的现网GitOps镜像接管：原digest等价迁Zot、完整运行配置保留，最小权限Flux身份、prune=false；ETL原0副本保持。
- [x] 对齐并推送已提交业务代码，补Server/ETL发布入口、Admin CI门禁、Login明确publisher；Tasks发布依赖完整PG18。
- [x] 六仓库新源码真实CI→镜像→GitOps→Flux：五个运行应用新digest/HTTP200通过，ETL保持0副本并完成投递、暂停下回滚/恢复；Tasks完整检查754.285秒、含准备约14分54秒，原20分钟/断言保留。
- [x] 配置、代码、单测/集成/Testcontainers和实际验收分别记录；最终make verify、相关专项通过。CM维持受控发布，不把取消的额外image验收计为通过。

## 阶段15：集群外 runner（拟实施）

从本机 Mac、Linux/WSL2、Windows WSLC 卸载编译与测试。首轮让一台机器只执行一个可信 job。执行路由、身份、租约和能力边界见 [architecture.md](architecture.md#阶段15拟议设计集群外-runner2026-11-08)。

- [ ] **15.1 控制面和本机 Mac。** 先交付 NSH 原生 macOS 桌面端、单设备 profile 和事务化租约。用专用账号运行固定 SHA 的编译/测试 fixture，页面显示本机状态和执行落点，日志、Check 与产物关联同一 attempt。覆盖 Pod 与 runner 竞争全局额度、离线 runner 不占额度、重复领任务、掉线取消、撤权、正常重启与备份恢复。一次性登记、设备管理及控制面排队诊断随试点完善。交互、打包和实施细节见 [macOS 桌面端](architecture.md#macos-桌面端首批)。
- [ ] **15.2 Linux 和 WSL2。** 复用协议和原生 executor。实测 Linux/WSL2 编译、同 job workspace、取消清理、连接中断、distro 重启和磁盘压力。试点 Linux amd64；按实际 `GOOS/GOARCH` 和工具版本报告能力，再登记其他组合。
- [ ] **15.3 Windows WSLC。** 在有目标版本的 Windows 机器上尽早验证同一专用账号的 CLI 调用、固定 digest、私网 DNS/TLS、启动凭据传递、退出码、超时、stop/remove、进程强退后的容器核对，以及空闲 VM 关停。确认后用 NSH Windows 桌面端接入公共租约协议，验证启停、关窗清理和睡眠唤醒，记录 WSL、`wslc.exe` 和 Windows 版本。外部 HTTP/SQLite 和临时 k3s 自动测试覆盖协议，WSLC 生命周期用真实 Windows 验收。
- [ ] **15.4 按实际构建需求扩展。** 在专用 Linux/WSL2 验收按需 BuildKit、目标平台、固定输出 digest、跨设备缓存隔离和受限测试 registry，再评估 OCI 发布。为 Windows WSLC 的 OCI 构建与需要 Docker API 的业务 job 分别做能力验证。生产发布资格与测试 runner 分开配置。

15.1 首批实现了 Apple Silicon 桌面端、预配设备凭据与单槽位外部调度。设备登记、控制面排队诊断和 homelab 试点继续待办，验证见 [status.md](status.md)。

- [x] **15.1 桌面日常版**。交付 macOS 分栏 UI、原生菜单和保存面板、状态与日志导出。使用 `golang/sync` 固定提交完成本机 checkout、race 测试、编译、产物回传和文件导出，随后构建 0.2.0 release `.app`。
- [x] **15.4 Mac 镜像构建与 GitOps 闭环**。控制面下发单平台 Linux 镜像计划并独立核验 registry digest 和平台。用真实公开仓库的固定提交和签名测试 webhook 验证 Mac 推送 `linux/amd64`、`linux/arm64`，并在临时 `linux/arm64` k3s 完成 GitOps、Flux 和应用健康验证。交付 0.3.0 release `.app`。
- [x] **15.4 homelab 试点**。以专用测试仓库独立分支接入 Mac profile 和现有私有 Zot，真实 GitHub push 后完成镜像推送、digest 核验、GitOps 更新和 Flux 部署。真实 `linux/amd64` 节点 `node3` 运行同一 digest，Service 健康检查通过。试点保留独立 GitOps 分支及命名空间。[实测记录](status.md#2026-11-08-homelab-mac-到-amd64-试点)
- [x] **15.5 Web 管理与日常发布**。控制台支持 Runner 登记、状态、当前任务、暂停接单、恢复和轮换凭据。通过真实 k3s 验证登记、重启、暂停和轮换。将无状态业务 `steam-admin-web` 的主分支发布接入 Mac，实际核对 Zot、Flux 和业务服务，并完成一次旧 digest 回滚。[日常操作](deployment.md#steam-admin-web-日常发布与回滚)
- [x] **macOS 日常安装包**。使用 Forgelet 品牌图形生成应用图标，构建 Apple Silicon release 并在本机「应用程序」目录验证签名和启动。
- [x] **从 Finder 接单**。安装 0.3.1，复用 `macos-admin-web` 已登记设备及专用 Docker 配置，验证从「应用程序」开启后在 homelab 显示在线。
- [x] **Mac Runner 共享队列**。设备仅凭凭据接单，`macos-arm64` 任务跨仓库调度，镜像策略独立配置。兼容原登记和任务标签。控制面发布单独记录。
- [x] **共享队列 homelab 验收**。部署新版控制面并安装 Mac 0.4.1，使用原设备凭据和无 Profile 的连接配置，从 Finder 启动后完成另一个私有仓库的真实任务，核对 Go 测试、产物和 GitHub Check。
- [x] **Runner 优先与集群回退**。为可移植任务提供默认开启的 Runner 优先策略和 native Pod 回退。两端使用同一控制面镜像平台，核对 registry 后放行自动部署。真实临时 k3s 验证双路径，实际 homelab 发布另行记录。
- [x] **设备视图与按余量分配**。Runners 页按设备展示状态、上次在线、队列标签、系统与执行后端、内存与负载，以及运行中任务的标题和时长。设备每 30 秒以少量系统调用自述，离线保留上次报告；多台空闲设备时余量更多者优先接单，其余让行一轮后重试。真实 homelab 用两台 Windows 设备验证展示、并行分配与离线保留；跨主机负载差异下的让行目前只有单测覆盖（本机两台设备共享宿主指标）。设备可在 Web 移除，配置文件登记与持有租约的设备受保护。
- [x] **配对码接入与去 profile**。桌面端显示一次性配对码，Web 批准后自动取得凭据；删除 `external_runners` 配置文件登记与 per-device policy，一台机器一个 runner。Runners 页改为暂停/开始加三点菜单，状态文案统一为空闲/运行中/离线/已暂停。真实 homelab 重配 Windows 设备并完成 `steam-admin-web` 任务；Windows 应用配对界面已逐屏核对。macOS 源码已同步改造，但本机无 macOS 工具链，待 Mac 上构建验证。
- [x] **15.3 Windows WSLC 桌面端**。NSH Windows 应用、Go WSLC 监督进程、Linux 容器执行器和 `wslc build` 镜像配方已交付。轮询声明 `linux-<arch>-wslc` 能力标签，控制面按标签路由，不再由 Mac 领走 Linux 容器任务。容器按 attempt 命名并带所有权标签，配置和 CA 经 stdin 传入，取消先关 stdin 再 stop，强退遗留容器下次启动清理。已通过：三目标 `go build`、`wslc` 与标签单测、NSH 应用编译与 Rust 单测、`wslc build` 实际镜像、真实容器成功/取消专项（`go test -tags=wslc`），以及 Linux 容器内 `go test ./internal/storage ./internal/server`；真实 homelab 上用 `steam-admin-web` 完成 `npm ci`/检查/单测，应用内配对与启停已逐屏核对。
- [x] **Windows WSL2 后端**。应用「执行后端」可在 WSLC 容器与 WSL2 发行版间切换，后者用 `wsl --distribution --user --exec` 在发行版内原生执行，执行器经 stdin 安装到 `~/.local/share/forgelet/`，`DOCKER_HOST` 由发行版的 `docker context inspect` 取得并注入，设备标签为 `linux-amd64-wsl2`。单文件同时内嵌 Windows 与 Linux 执行器。真实 Windows + `archlinux`（rootless Docker 29.9.2）验证：docker 版本、`docker run`、job 内 `docker buildx build --load` 构建并运行镜像均成功，切回 WSLC 后标签与执行恢复正常。
- [ ] **WSL2 专用发行版验收**。当前验证用的是日常开发发行版（`archlinux`，用户 `guo`）：还差专用非管理员 Windows 账号 + 专用发行版的私网 DNS/TLS、重启后自动启动、睡眠唤醒，以及 k3s 临时集群里的外部 Runner 协议场景。
- [x] **设备上的仓库 secrets**。只加一个开关：`runner_secrets` 列出允许在设备上使用仓库 secrets 的 `owner/repo`，未列入的 external 计划在准入阶段拒绝并给出诊断。沿用现有加密存储、attempt 租约取值和日志脱敏，不建策略表、不改编排格式、不加文件投递或审计表。自动测试覆盖拒绝、Pod 路径不变和 poll→claim→credentials 取到值；真实 k3s 与 WSL2 验收待做。

- [x] **WSL2 Buildx 探测及 Pod 调度期限代码**。从实际 WSL2 发行版探测构建平台，Pending 未绑定 Pod 到期释放额度，事务防止覆盖并发领取。
- [x] **统一 Linux 容器执行代码**。Mac OrbStack、Windows WSL2 Docker 共用容器执行协议与镜像就绪检查；Pod 回退沿用计划冻结的镜像与架构。
- [ ] **真实三端试点**。用 `steam-lake-ingest` 的同一 SHA 与 CI 镜像 digest 在 Mac、Windows 和 homelab amd64 Pod 上通过原测试。
- [ ] **Windows 发布与 WSLC 退役**。用 `steam-admin-web` 完成真实 Windows 构建、Zot 推送、Flux 部署及服务健康；三端与发布均通过且旧队列排空后移除 WSLC 执行入口。

各项随实现运行 `make verify` 及相关 `make test-integration` 场景。真实临时 k3s 同时运行 Pod 和外部 agent，覆盖控制面重启、网络故障、取消和失效凭据。Mac、WSL2 和 WSLC 的平台验收分别记录。

### 15.6 原 YAML 的完整内核快速验证（2026-11-11）

- [x] 明确 act 任务容器/默认构建平台，并实现只读私有依赖授权；单测、HTTP/SQLite/race 和 make verify 通过。
- [x] 在 Mac/OrbStack 用固定远端提交执行两份原 YAML，不修改步骤和超时；记录成功和真实失败。
- [ ] Tasks 原 YAML 全绿：main 的 PG 业务合同和 lifecycle 测试阻塞待同步，未产生 Tasks 镜像；owner 已要求本轮先跳过。
- [x] Admin Web 原 YAML 通过，最终候选镜像经 Mac 容器 smoke、真实 Forgelet/Flux 发布和业务健康验证；已实际回滚失败发布并修正 readiness。固定工具版本及缓存隔离边界见 status。
- [x] 将完整 act 内核接入桌面 Runner 的共享调度/租约，交付日常安装包；2026-11-15 正式安装版与 homelab 共享队列的 amd64/Docker 短测试通过，业务验收单列如下。
- [ ] Windows WSL2 Docker 验收；保留 WSLC 至真实验收完成。

### 15.7 steam-tasks 正式 Mac 接单试点（2026-11-15）

- [x] 原 `ubuntu-latest` act profile 可选择完整桌面执行环境；无就绪设备则回退同平台 Pod，reusable 控制节点仍由控制面处理。
- [x] 正式 `.app` 打包 Linux arm64 监督/act 内核，独立 job Docker 引擎、Linux amd64 工作容器、私有镜像只读凭据和 scoped cache 接入现有协议。
- [x] homelab 备份、控制面/执行镜像升级、Tasks 私有依赖授权，正式应用安装与启动；真实队列短测试成功，容器已回收。
- [x] 原提交340ca424在正式 Mac 跑到 unit/race；发现并修复低磁盘仍声明就绪的问题，实机验证容量不足拦截及恢复，保留首轮 ENOSPC 失败。
- [x] 同一提交原 image/reliability YAML 真实重试至终态：原20分钟预算在unit/race耗尽，51包返回ok，CI辅助包未返回；沙箱清理、终态回传和恢复接单已核对。
- [x] Tasks全绿与日常发布验收：owner授权60分钟后在15.8完成；51业务包和两个CI辅助包均通过，实际PG、Mac linux/amd64镜像、GitOps/Flux及controller/worker业务进展均已核对。原20分钟失败保留。
- [ ] Windows 完整 act 内核打包/真实接单与取消、失联专项；WSLC 保留。

### 15.8 Tasks 60分钟完整发布验收（2026-11-15）

- [x] owner授权20→60分钟，固定340ca424启动正式Mac完整流程；本地业务workflow单行更新，未自动推送。
- [x] 保留同digest Zot回滚基线；补齐GitOps images映射，渲染前后37对象相同、Flux Ready。
- [x] unit/race、真实PG18、Mac镜像构建推送、linux/amd64验证、Flux controller/worker发布与服务/业务健康；b17eb0ac所有job成功，delivery36de3c77为deployed，详见status最终记录。

- [x] 60分钟首轮Mac static/unit/race/真实PG全部通过，缓存保存；错误落Pod的publisher在准备阶段取消，未发布。
- [x] 修复portable环境连续任务交接窗口；HTTP/SQLite边界回归和完整make verify通过。
- [x] b17eb0ac真实链验证CI→同Mac构建交接、Zot镜像平台与Flux/业务健康：同设备两job、三个amd64生产Pod同digest、Ready/零重启及ACK增量。

### 15.9 Windows WSL2 完整测试与镜像发布（2026-11-16）

- [x] 固定 Tasks `340ca424`，原 image.yml 调用 reliability（postgres=true）；沿用 owner 已授权的 60 分钟测试预算，其余步骤与断言保留。
- [x] Windows 正式桌面应用在真实 homelab 队列完成 static、unit/race、Testcontainers PG18；同设备连续领取 build-push，使用原 Docker Actions 构建并推送 Zot。
- [x] 独立读取 registry 核对 OCI digest、linux/amd64 与源码 revision；按 digest 拉取镜像，在非 root、无网络容器中验证五个二进制、Atlas 与两套迁移文件。
- [ ] 本次镜像的 GitOps/Flux 部署与业务健康：当前现网已改为 controller/worker 独立镜像且移除了旧 images 映射；owner 随后决定转用 steam-cm 测试，Tasks 部署验证停止。本轮 workflow_dispatch 未追加自动 CD，未覆盖现网。
- [ ] Windows 取消、失联与专用发行版专项；本轮成功路径不替代这些验收，也不代表 forgelet/build@v1 的跨架构构建通过。

### 15.10 Windows WSL2 steam-cm 原工作流发布验收（2026-11-16，完成）

- [x] owner 改用 steam-cm；固定 master `490ddd455687bf652f4f87e7aa9a5936c0d32b8a`，保留原 rust-ci.yml 的测试/镜像步骤与 30/45 分钟预算，以 publish=true 手动发布 tested image，不接生产部署。
- [x] 修复 `ubuntu-24.04` 中点号被 Runner profile 校验拒绝的问题；label 解析、HTTP/SQLite 桌面领取/Pod 回退回归及全量 Go race、lint 通过，已部署控制面。
- [x] `make -o web-browsers verify` 使用已有系统 Chromium 156 通过：真实构建、全量 race、lint、generate、42 项前端单测、18 项浏览器用例（41.1s）。默认 make verify 的浏览器下载过慢而中止；临时验证目录恢复 LF，仓库 fixture/前端文件未改。
- [x] 正式 Windows 应用完成原 Rust test→release image→容器安全 smoke→精确镜像 managed lifecycle→registry 推送；独立核验 digest、linux/amd64、受测 image config ID，并从 registry 按 digest 拉取后重跑原 smoke。
- [x] 记录首轮取消结果、配置/凭据变化和清理；不连接真实 Steam，CM 三个生产池的镜像、generation 和副本前后相同。owner 已明确要求继续重跑。

首轮 `47c2ea873681c0facfc9fb11` 由 Windows 执行，Rust fmt/架构/Clippy 与 cargo test（147 passed、3 ignored、0 failed）通过，benchmark 编译阶段在桌面切换为暂停后 cancelled；image skipped，未发布。已询问 owner 是否继续，未自行恢复暂停的设备。

owner 确认后以原计划重跑 `c3923ef42544c4cbfed1d75e2f59a526`，test 九步全部成功；image 在慢速 Debian apt 下载时桌面再次进入暂停，取消且未发布。保留两次取消记录，不归因为测试断言失败。

固定原 Debian digest 的派生基础镜像仅替换 apt 源 URL，签名校验保留；实际 apt 更新/安装通过后，将新 digest 冻结到全新运行 `f93b038c7b1eda46cc2aeb0b`。该运行 **success**，北京时间21:31:59→21:45:36，13分36秒；两个 job 均在 Windows。Rust 147 passed/3 ignored、15项Python测试、mock rollout、两项精确 release 镜像 managed 测试通过，发布 `registry.shitamchi.com/steam-cm:rust-490ddd455687bf652f4f87e7aa9a5936c0d32b8a`，digest `sha256:b40329fb0ce7c3e5806810d08ff5382672b71364c1991f17d66eeb55fe7e7362`。原 YAML、Dockerfile、publish=true 和1800/2700秒预算保持；基础镜像变体与上游字节差异单列于 status/deployment。发布后独立 smoke 通过，生产池未变，Runner 留在在线空闲/最小化状态。

### 15.11 Windows Runner 图标与 release exe（2026-11-17）

- [x] 修复 exe 缺少图标资源：沿用现有品牌标记，内嵌九档 ICO 为 NSH 使用的图标组资源 `1`，记录可复现生成方式及构建依赖。
- [x] 桌面 6 项单测、修改文件 rustfmt 检查通过；Clippy 放行原有 `worker.rs` 的 `large_enum_variant` 一项后通过，其余警告仍作为错误。
- [x] 从当前工作树构建 release 单文件 exe 和 SHA256 校验文件；检查 PE 的九个图像、图标组 `1` 和版本资源，启动新版确认标题栏图标显示，保持暂停。
- [ ] 任务栏图标直接目视确认：当前桌面工具仅返回应用窗口截图，已验证 NSH 读取的同一窗口图标资源，未把标题栏截图记为任务栏截图。未操作实际集群，未提交/推送。

### 15.12 桌面状态记录使用本地时区（2026-11-17）

- [x] Windows/macOS 接入同一个本地时间格式模块，替换窗口启动后的相对计时；包括日期、秒及 UTC 偏移，复制/导出复用同一记录。
- [x] 替换旧相对时间测试，覆盖 UTC、正负偏移、跨日期和非整小时时区；Windows 6 项桌面测试与带原有枚举警告例外的 Clippy 通过，macOS locked 依赖解析通过。
- [x] Windows release 写入 `dist/local-time`，保留原 exe；实机「状态」显示 `2026-11-17 23:24:18 +08:00`，只关闭本次暂停的验证窗口。
- [x] 在 Apple Silicon Mac 从 `ae7275f` 构建并安装 release。10 项桌面单测通过，两个 Linux ARM64 内核通过 OrbStack 启动检查，安装版「状态」显示本地日期和 `+08:00` 偏移。详见 status 11-19 记录。

### 15.13 发布队列与部署观测收敛（2026-11-17排查，11-18实施）

- [x] 只读核对发布API、来源run、GitOps历史、实际workload镜像与Flux；复现缺失映射、同target队首阻塞和非就绪后的两分钟复查延迟。现场结果与自动验证见status对应日期，尚未修改投递实现或线上状态。
- [x] 代码支持明确登记的workload/container投递与观测，保留独立版本和回滚边界；JSON/YAML、多文档/List及精确字段保护有回归，线上配置迁移另列。
- [x] 代码修复永久配置错误无限queued与旧自动发布阻塞新发布：在改写前识别已过期的queued来源，区分配置冲突与可重试故障；保留已发布但ACK丢失的恢复语义、固定目标快照和原始历史。
- [x] 代码修复历史发布在映射或registry配置变化后无法收敛的问题；实际已应用、被替代、配置冲突与健康退化须有明确诊断，不能继续用旧deployed/无原因delivered表示。
- [x] 代码明确期望0副本的已应用状态，并记录部署等待的具体条件；区分首次等待应用与已部署后的观测波动，修正降级后仍等待约120秒才复查的行为。
- [x] 回归与完整make verify通过（42项Web单测、20项浏览器）；相关Testcontainers CI/CD子树通过1120.141s，覆盖workload重新投递、独立worker、0副本/重启及原失败镜像回滚/PR/自动来源。不是完整Testcontainers套件；真实现场验收单列如下。

- [x] 完成控制面c43bb25升级、管理配置v37两目标迁移与重新投递；9条旧queued已收敛、两个新delivery已deployed。Admin确认已应用镜像；Tasks只更新Controller，Worker完整template和独立版本不变。连续300秒/11次采样待处理0、控制面零重启，ETL保持0副本、Login稳定；业务ACK新增55,323且error无增长。详见status 11-18最终结果。

### 15.14 线上执行诊断与 act 事件分流（2026-12-29 至 12-30）

- [x] 核对控制面、设备能力、仓库授权、事件拒绝、Pod 调度及业务失败，区分在线、获得租约、步骤通过与发布完成。证据见 status 同期记录。
- [x] 修复 act 自映射挡住同仓库 PR 与标签推送的问题，保留显式设备限制。补充 HTTP、SQLite 回归和 Windows 路由说明，定向 race、现网配置离线模拟与 make verify 通过。
- [x] 临时 k3s 定向验证通过。签名事件、PR 合并 SHA、设备共享容量和控制面重启已测，测试镜像构建替代方案与覆盖范围见 status。
- [x] 备份后升级线上控制面，确认仓库授权恢复。测试仓库用手动 API 模拟标签推送，原 act Pod 在 node3 成功执行，未发布镜像。
- [x] 实机确认 Windows WSL2 完成原生、ubuntu-latest 和 ubuntu-24.04 三类无发布任务。核对切换环境时的 Pod 回退和恢复轮询后重新领取。
- [x] 定位 Lake 的 DuckDB 指令集要求，核对历史执行节点、现场 CPU 与内存请求。保留现有设备授权。Tasks 和 CM 的独立补丁已在副本定向验证。
- [ ] 后续在真实同仓库 PR 事件核对 act Pod 与 Check。为 Lake 提供有容量的 AVX2 执行节点或验证兼容现有节点的依赖构建，重新验证业务 CI。业务补丁尚未应用。

### 15.15 Runner 仓库授权、管理标签与接单判断（2026-12-30）

- [x] 管理员可在 Runners 按仓库编辑执行环境、所需标签及密钥使用范围，原部署配置作为默认。分支来源与真实设备能力继续独立校验，保留同名 act Pod 路径。
- [x] 在授予任务、Pod 预约、重复领取、claim、续租和获取凭据时实施规则。对照近期任务实际位置与按现状重评的结果，提供缺失标签、策略限制、环境与容量诊断。
- [x] 验证规则写入权限与并发冲突、密钥限制、设备上报不能自行加管理标签、重启、Pod 回退和浏览器操作。完整 make verify、定向 Testcontainers 与业务工作流离线验证结果见 status。项目文档与本机 Forgelet 技能已同步。
- [x] 线上控制面已升级，实测管理配置 v38 和 ConfigMap 未变，未新增设备标签或授权。正式页面与管理 API 已核对 13 个仓库和 15 条近期任务，未在生产保存演示规则。

### 15.16 Runner 调度预览与仓库策略交互（2026-12-30）

- [x] 分开调度预览、近期任务、仓库策略和设备管理。按设备、工作流环境、触发方式、凭据需求检查调度结果，区分当前判断和历史执行位置。
- [x] 编辑时说明系统默认对当前仓库的实际效果，分别选择环境、设备与密钥权限。核对前后差异，显示涉及的设备和标签匹配变化。限制条件为空时阻止保存，恢复受信默认须确认。
- [x] 同步操作手册、概览、架构、兼容说明与本机 Forgelet 技能。补充环境元数据、变更确认、冲突保护和窄屏的回归测试。
- [x] 完整 make verify、定向 Testcontainers 及线上只读验证通过。升级前确认已有的两项仓库自定义策略，升级后复核 v43 管理配置、设备状态和 ConfigMap 保持一致。

### 15.17 管理工作台与步骤日志（2026-12-30）

- [x] 运行详情联动任务、步骤、提示与日志。用可读名称展示匿名步骤，支持步骤链接、分组、搜索、错误与警告筛选、行号定位、折叠、精简显示、全屏与完整下载。
- [x] 从工作台直达异常任务和事件。调整发布筛选与回滚核对、仓库快捷入口、托管工作流、手动运行、发布目标表单、变量与密钥、系统维护和账号指引。沿用现有 Runner 策略与接口。
- [x] 更新使用手册、架构、总览与本机 Forgelet 技能。完成 make verify 和只读数据预览，覆盖浏览器窄屏、跨页定位与引用复制。
- [x] 临时 k3s 的嵌入页面、登录授权、会话重启与连续日志重连三项通过。详见 status 中的定向测试范围。
- [x] 生产完成备份与控制面镜像替换。复核 v46 管理配置、设备授权及实际日志。按授权中断并按原提交重启 steam-tasks，已确认 Windows Runner 开始执行。

### 15.18 历史记录检索与项目管理（2026-12-30）

- [x] 对保留期内的运行和发布提供服务端分页、时间、状态与关键字筛选。保留原有接口响应，验证跨越第 100 条的历史查询、新记录插入和返回详情前的列表位置。
- [x] 合并相关导航为「仓库与工作流」和「发布管理」，保留四个原有地址。展示工作流来源和生效范围、发布进展与下一步、构建仓库到集群应用的路径。
- [x] 已接入仓库与添加仓库弹窗均可筛选、翻页和跳页。弹窗只滚动候选列表。检查窄屏、筛选后编辑的对象和已有设备策略。
- [x] 更新操作手册、架构、总览、README 和本机 Forgelet 技能。运行 make verify 与定向 Testcontainers。线上核实最早的运行、发布筛选与 64 个候选仓库，切换前后核对管理版本 v46 和全部权限。切换之后的配置变化见 status。

### 15.19 分支对齐 main 与线上部署（2026-12-30）

- [x] 从远端拉取并快进 `main`；把 `fix/delivery-reconciliation` 的既有提交与 15.15–15.18 的未提交工作提交后快进 `main`，推送 `origin/main`。
- [x] 干净提交上运行 `GOFLAGS=-p=2 make verify` 通过（构建、Go race、lint、generate、Web 单测与 27 项浏览器测试）。
- [x] 从干净提交构建 linux/amd64 server 并发布镜像，备份 SQLite 后仅更新线上 Deployment；核对健康、二进制摘要、管理配置、授权、设备和路由预览未变化。

### 15.20 手动运行读取仓库分支、提交与工作流（2026-12-30）

- [x] GitHub 适配器与控制面提供有界的分支、提交（带日期）和单提交读取接口；安装与授权沿用现有快照，不新增持久化字段。
- [x] 手动运行页从仓库选择分支、带日期的提交和提交内工作流 YAML；保留最近一次运行提交回填，并按仓库查询最新运行记录。
- [x] 增加适配器、服务端和 Chromium 行为测试；Go race、lint、generate、Web 类型/格式、Vitest 与浏览器测试通过。未跑完整 Testcontainers。
- [x] 已合并并推送 `main`（`6de388f`），部署到 homelab；`make verify` 通过，线上手动运行读取 `forgelet-e2e-app` 分支、提交与工作流 smoke 成功。
- [x] 修复工作流自动载入后的触发类型不匹配：按工作流 `on:` 声明与当前 ref 计算可用手动事件，自动选择/提示并支持编辑 YAML 后继续。

### 15.21 手动运行触发修复与 Mac Runner 调度预览（2026-12-30）

- [x] 修复自动载入工作流后的触发类型不匹配：按 `on:` 声明与当前 ref 计算可用手动事件，自动选择/提示并支持编辑 YAML 后继续。
- [x] 调度预览未指定环境时默认采用所选设备最近上报的兼容环境；Mac 默认 `macos-arm64`，无设备才回退 `ubuntu-latest`。
- [x] 恢复 Mac Runner 常驻运行并修正 act 容器镜像引用；线上核实 Mac 在线、13 个仓库在默认环境可运行、Windows 标签与策略不变。

### 15.22 steam-admin-web main 发布链路（2026-12-30）

- [x] `image-mac.yml` 改用共享 `macos-arm64` 队列标签，并推送 `main` 验证真实 webhook 触发。
- [x] 控制面补齐 `external_builds`，恢复 Mac worker 构建平台探测、Buildx 镜像与运行状态。
- [x] 对齐 GitOps `admin-web` 镜像仓库并验证 Forgelet 发布记录、Flux、Deployment 与 `/healthz` 全部通过。
