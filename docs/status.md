# 项目状态

## 2026-11-17：Windows/macOS 状态记录显示本地时间

- **实现**。截图中的 `+02:28` 原为窗口启动后的相对时长。两端 `add_status` 现在调用共享 `desktop/status_time.rs`，在状态到达时读取系统本地时间，输出 `YYYY-MM-DD HH:mm:ss ±HH:mm`，包含日期与当时的 UTC 偏移；不固定为北京时间。复制与导出直接复用已存文本，时间不会在导出时重新解释。构建日志保留原文。两端 Cargo 清单显式引用 lock 中已有的 `chrono 0.4.45`（仅 clock 功能），没有增加新的依赖包或常驻组件。
- **自动验证与平台边界**。Windows `cargo test --locked` 6 项通过，旧相对时间测试替换为共享本地时间测试，覆盖 UTC、+08:00、-07:00/-08:00、+05:45 和日期跨越；共享模块 rustfmt 检查、差异空白检查通过。Clippy 使用前轮已记录的 `-D warnings -A clippy::large_enum_variant` 通过。macOS `cargo metadata --locked --no-deps` 与 `cargo tree --locked --offline` 通过，接入相同共享模块；当前 Windows 环境未执行 Mac 原生构建/单测/实机验收，Mac 应用需重新打包后生效。
- **release 与实机**。为保留当时打开的旧 exe，使用 `package.ps1 -SkipImage -OutputDir dist/local-time` 输出 `dist/local-time/Forgelet Runner.exe`，89,771,008 bytes，SHA256 `603dae7d4098136dbfba57f98e699e64dea823f95650c975e0d904b703a81680`，校验文件在同目录。独立启动新版并保持暂停，窗口「状态」实际显示 `2026-11-17 23:24:18 +08:00 已暂停`，与 Windows 的 China Standard Time（+08:00）一致；随后关闭本次验证窗口，没有点击开始或替换原路径的 exe。日志和依赖解析证据保存在 `G:/tmp/forgelet-proofs/local-status-time-20261117`。
- **范围**。只修改两端桌面状态时间显示；未提交/推送、未操作实际集群，保留前轮未提交改动。未将共享逻辑通过记为 Mac 原生打包完成。

## 2026-11-17：Windows Runner 图标与 release exe

- **原因与实现**。Windows 构建此前未写入图标资源，NSH 窗口类加载 exe 内资源 `1` 时得到空图标。`build.rs` 现在用构建期依赖 `winresource 0.1.34` 将多尺寸 ICO 写入图标组 `1`，同时写入产品名/文件说明；窗口与 Shell 共用此内嵌资源。图标沿用 `desktop/macos/icon.swift` 的 F/状态点，新增 `desktop/windows/icon.ps1` 可重建九档 16–256 像素 ICO。只增加构建期资源编译步骤，需要 Windows SDK，不增加运行时服务或旁置文件。
- **自动验证**。`cargo test --manifest-path desktop/windows/Cargo.toml --locked` 的 6 项测试通过；`rustfmt --edition 2024 --check desktop/windows/build.rs` 通过。严格 Clippy 的原有 `worker.rs:71` `large_enum_variant` 警告仍存在，未改业务枚举；使用 `-- -D warnings -A clippy::large_enum_variant` 后其余检查通过。本轮不涉及 Go 行为变化，未重复全量 Go/k3s 测试。
- **产物与实机**。`pwsh -File desktop/windows/package.ps1 -SkipImage` 成功生成 release `dist/Forgelet Runner.exe`，89,756,160 bytes（85.6 MiB），SHA256 `891a3736bc36d8c654d66733eee8f5fca285a4ef36b8eb77ee0179ed9d285420`，同时生成 `dist/SHA256SUMS.txt`。从当前含前轮未提交改动的工作树构建，不声称为干净提交发布。PE 检查确认九个 ICON、GROUP_ICON `1` 和 VERSIONINFO；启动该 exe 后标题栏显示紫色 F 图标，应用保持「已暂停」，未开始接单。工具不能直接截取任务栏，故任务栏显示未作目视验收；其窗口类所加载资源已核对。
- **留痕与范围**。旧 exe/校验文件已备份至仓库外 `G:/tmp/forgelet-proofs/windows-icon-20261117`，同目录保留最终构建、测试、Clippy、PE 资源日志及图标预览。前轮未提交代码保留；本轮未提交/推送、未操作实际集群或更新 registry 镜像。

更新：2026-10-31（Asia/Shanghai）。当前：**阶段14已完成当前自有业务日常接入收口**：其余7仓库10个托管workflow停用，Forgelet为唯一日常CI来源；六个业务新源码真实CI/镜像/原生CD通过。Server/Admin/API/Login/Tasks实际deployed并HTTP200，ETL保持0副本且投递/暂停回滚恢复通过，CM保留受控发布。Tasks完整PG18检查executing754.285秒，含准备约14分54秒，原20分钟/测试断言保留。最终make verify及相关Testcontainers通过；具体源码、失败保留、回滚和边界见文末阶段14。控制面仍a05d530e，无新常驻组件；Codecov/自身CI按12.3另列待办。
按阶段快速实现，暂停 spec 审批，不设独立基线或性能审核；计划、代码、自动测试与实际环境接入分别记录。

## 阶段10首批逐仓库验收（历史固定提交，后续交付见文末）

以下固定提交代表已经核对的结果，不将后续业务新提交自动视为通过。镜像发布与实际部署分别记录。

| 仓库 | 已核对源码/运行 | 原 CI / workflow | 镜像 | 实际 CD |
|---|---|---|---|---|
| steam-platform-server | 冷e4b90b1 / 热ac3f90d；1ace135 / 9fe77a46 | 五步通过，Go缓存false→true | 原workflow未发布镜像 | 非本批部署目标 |
| steam-admin-web | 冷1c0ebb6 / 热b9061de；a81b/4209 / fbc8/a25c | 原CI/镜像workflow通过，npm false→true | digest302929e…，标签/Action一致 | 非本批部署目标 |
| steam-platform-web | baa4b54 / 2e2d793b | 48单测、28 Playwright、缓存与Checks通过 | digestc85afdd… | GitOps→Flux健康、失败阻断、回滚/恢复通过；当前revision564223da |
| steam-login | a177934 / a212d600 | 原六步全部通过；原流程没有单测步骤 | GHCR6f3b286… / 自定义registry3384791…，latest/完整SHA一致 | 非本批部署目标 |
| steam-admin | aeca6d4；保护版本下新d2bf88f / 4e9a8016+60a17111 | 新提交原CI/Checks通过 | 新digest97d5b404…，latest/sha-d2bf88f/Action一致 | 非本批部署目标 |
| steam-platform-etl | 6e57692 / 1ad78435 | 原手动workflow通过，SDK公开版本修正已提交 | 原workflow未发布镜像 | 非本批部署目标 |
| steam-api | b8f4702；修复后重跑8ca9acc3成功，原失败留存 | 原test/镜像workflow及Checks成功，Go缓存true，缓存导出400未再发生 | digest5da83526…，latest/提交标签/Action一致 | 非本批部署目标 |
| steam-tasks | 22b8b32；CI06db20fc / image39fb828f / PG98b5a9fa；旧失败保留 | CI/reliability/构建与精确7个Checks成功；完整PG53包通过4分26秒、含镜像准备11分43秒，独立Check成功；Go缓存保存/重启热命中已验证，MongoDB已移除 | Zot forgelet/apps/steam-task digestf683f162…，latest/sha-22b8b32/Action一致；非root只读断网Atlas/迁移smoke通过 | 非本批部署目标 |
| steam-cm | 新8e265947 / 50d91035；旧失败保留 | 原test/image及Checks完整成功，托管Actions恢复 | 本地release镜像004cbb45…，smoke与两个managed测试成功；普通push原publish=false跳过远程发布 | 不连接真实Steam，不自动部署 |

验证期间收到的额外业务新提交单列：Admin Web `4d5cd9d02d…` / run `3267d26c5adb97cff86de1a7` 的32个单测中31通过，`src/features/games/api.test.tsx:72` 找不到“提交补采”按钮；实际1 CPU失败尚未精确复现归因，保留原失败，不覆盖上表b906验收结果，也不改测试门禁。其CI与镜像原本是两个独立workflow，镜像任务继续按原定义运行，未接生产CD。 03:10追加结果：同一4d5提交/原快照重跑3178ee3a在3CPU新Pod成功，原14文件/32测试全部通过17.25秒，类型检查/构建/生成文件检查、npm缓存true及GitHub Check完成success；原失败留存，业务代码/测试断言未修改。该对照确认新运行通过，不证明原1CPU失败的唯一根因。

实现与资源/缓存修复已提交并推送 `c2aa4fa`。完整回归第一轮（默认超时修正之前）PASS2582.609秒，27个必选叶场景、2个需外部私有业务目录的可选SKIP；包含默认超时修正的最新完整回归也已PASS2066.079秒：27个必选叶场景、2个可选SKIP，真实SDK Actions35.05秒、浏览器33.61秒、登录/授权重启106.74秒、保留清理16.26秒；公共Action元数据首次读取失败后，在未持久化运行前有界重试成功。SDK预载仅使用官方SHA验证归档，不计公网SDK下载。实际仓库证据与可选fixture是否执行分别记录，不能互相替代。

## 2026-10-28 01:10：job CPU 可见性修正（验证中）

真实 worker 的引擎祖先 `cpu.max=100000 100000` 已约束1 CPU，但内层 Node24 `availableParallelism()` 返回4，Vitest默认由此启动3个worker。新实现把管理员引擎CPU limit向上取整，通过supervisor/临时act请求设置job `--cpus`；精确聚合预算、并发2和worker隔离保持不变，现有Pod不回写。

资源配置/协议回归race通过，`make verify`通过（Go race/HTTP/SQLite、35前端单测、14浏览器31.5秒、构建/lint/generate）；临时k3s专项PASS478.430秒（执行子场景249.40秒），直接断言job内Node可见CPU=1，重启/缓存/失败/超时/取消/清理继续通过；临时资源已清理。包含此修正的全量Testcontainers回归PASS1522.854秒：27个必选叶场景通过，2个需私有业务目录的可选fixture跳过；act241.35秒、Rust99.25秒、300MiB缓存168.90秒、真实SDK15.82秒、浏览器34.91秒、登录授权/重启106.15秒、GC17.06秒。临时k3s已清理；源码b10fa93，实际业务仓库验证另行记录。

Admin Web `4d5cd9d` 的原32个测试在独立Node24.14容器中，1 CPU和2 CPU各三轮通过；强制3worker时1 CPU和2 CPU也各三轮通过。极限0.2 CPU/3worker的三轮均失败，其中复现同一补采按钮断言；这说明资源压力可造成该症状，但不是实际1 CPU环境的精确复现，不能据此宣布唯一根因或已修复。业务代码、断言和workflow未修改。追加0.2 CPU/1worker对照32项通过54.60秒；尚不将其等同实际集群根因证明。

01:14已部署 server `749b0bc62b7aa43a7b916684c1c3212304bf7e23efa80f6bd2ff13a1d84f09f7` + supervisor `949b3b5f3d4162becde64b266b39d0cbc6b4dd5cd6a31b793d4703aaada688f6`，保留全部活跃Pod UID和配置预算、工具runner、镜像别名。原Admin Web失败计划重跑 `3178ee3aa00a1c6f77ed287d62216c91`已入队，使用同一4d5提交和固定Action快照；尚未运行，原失败历史保留。

01:08实际集群etcd无当前告警、leader=1，P99 fsync约39ms/commit约61ms；Tasks已进入原版Go构建，API仍在队列。额外Admin Web镜像workflow已成功，独立CI失败仍保留。

## 2026-10-28 01:24：Tasks 冷编译与 worker CPU 预算调整

旧业务提交a69da5a的CI `3710b197a7dabb9108b417f8` 最终failure：reusable子任务 `check/reliability` timed_out，模块校验通过，尚在静态检查/编译，未到Atlas/业务测试。原20分钟和失败结果保留；这个attempt使用CPU可见性升级前的Pod，不回写。

观察时node3 CPU1182m/29%、内存39%，其中执行Pod约1 CPU；node2 CPU749m/18%。为验证原workflow在有界预算内能否完成，将后续act引擎CPU request保留1、limit从1调为2，内存request=limit=4Gi、并发2与worker-only selector保留。调度仍按request准入，CPU有争用时不保证持续2核；不是增加常驻执行器，也没有放宽业务timeout或减少检查。现有1 CPU Pod不变，新attempt才获得2 CPU祖先限额与内层可见CPU。01:24配置rollout成功，原活跃Pod UID保留；新2 CPU任务的实际限额/流程结果仍待核对。原API344及旧Tasks继续正常排队，不取消其他业务push。

## 2026-10-28 01:46：完整回归与线上配额核对

CPU可见性修正后的完整Testcontainers PASS1522.854秒（27必选叶场景，2可选私有fixture SKIP），全部临时集群/registry已清理，无新增代码修正。实际API旧Pod `f-316f23ed5e1b780a0fa8479a` 仍为1 CPU/4Gi：祖先cpu.max=100000/100000、memory.max=4294967296，内层NanoCpus=1000000000，Node24实际availableParallelism=1（宿主4核）；证明升级保留已有配额且修正可见性，不计作该workflow已通过。新Tasks Pod `f-b728251526edc9398fde1b26` 的spec为request1/limit2 CPU、4Gi、CPU_COUNT=2，尚Pending，内核配额待运行核对。

旧Tasks a69的CI及镜像入口均因reliability子任务20分钟超时而failure；镜像构建正确skipped，非业务测试失败。最新fe3两个入口仍待验收。01:40现有Web HTTP200、Flux Ready/revision564223da、Deployment digestc85afdd保持。node2预留CPU3300m/4、内存7214Mi/~9.8Gi，不能接纳4Gi引擎加256Mi supervisor；node3当前只能准入一个重任务，并发上限2不等于同时可运行两个重任务。本轮保留这些预留与现有业务任务，不以降低内存预留制造吞吐。若需稳定两重任务并行，需要额外worker余量。

## 2026-10-28 02:19：Tasks 原超时保留与后续 CPU 预算

最新fe3普通CI `c984f955` 的原20分钟任务 timed_out：模块/静态检查/构建通过（11分3.87秒），Atlas安装通过（1分1.89秒）、迁移校验通过，进入原short/race检查后达到总超时；不能记作测试失败或整库验收通过。其2CPU祖先限额与内层Node可见CPU=2已实测，内存4Gi保留。

后续act引擎CPU limit由2调整到3，request保留1、内存request/limit4Gi、worker-only与并发2不变；02:19配置rollout通过，已有Pod UID及预算保留。争用时仍不保证持续3核，不提供磁盘I/O隔离。原fe3 CI固定快照重跑 `f495f8ff5a85b462d30d16cd057d3c43` 已入队，业务源码、Actions固定SHA与显式20分钟原值保持，旧失败记录保留。相同提交多attempt验收按每个原workflow的最新attempt核对，同时记录历史attempt，不将失败覆盖成成功。

额外API344提交的原test任务已success，Go缓存已保存；Codecov因缺少token拒绝上传，原fail_ci_if_error=false允许Action成功，因此仅确认覆盖率生成，不能声称外部上传成功。原image仍运行中；目标APIb8、Tasks发布/PG/Mongo及Rust仍未完成。本次只调整运行配置和验收记录，无新增代码改动，沿用已通过的完整自动回归。

## 2026-10-28 02:34：真实 API 缓存导出暴露分块清单边界

额外344提交的镜像已推送b4d11d54…，但原build-push因缓存PUT HTTP400而failure，不能计作完整发布验收。代码检查与回归复现发现：允许512MiB/1GiB对象及更多分块后，提交XML清单仍固定32KiB；合法的最大长度block ID列表会被拒绝。该缺口已修正为按block额度有界预留XML空间，未调整对象/payload/块数/单块额度，尚待真实API验证确认其是否为本次400的全部原因。

新增256/512/1024分块和最长64字节ID的HTTP handler回归：修复前512/1024失败400，修复后race通过，包含完整组装、幂等重试、超数量及超XML字节拒绝。真实独立BuildKit Testcontainers随机层由300MiB增到384MiB，跨过旧XML边界；make verify已通过（Go race/进程内集成、构建/lint/generate、35前端单测、14浏览器32.2秒），缓存专项Testcontainers已PASS349.282秒（真实BuildKit场景209.62秒，cold3090dfe0/warm e43ae36f、digest3dfd40e8…，包含重启/失败/取消/清理），临时集群已清理；完整Testcontainers仍在运行。02:42已部署supervisor c021018d1899befc3460ab1876320c3355838408255572531e9d01dcfd50fd73，server仍为749b0bc6；只更新后续执行器镜像，已有Pod UID/配额和全部镜像别名/工具runner/worker selector保留。原API目标b8的test已success：Go缓存true，普通测试22.54秒、覆盖率25.96秒；Codecov上传缺token仍为原定义软失败。实际Pod f-079a44a6 位于node3、祖先cpu.max=300000/100000、memory.max=4Gi、内层NanoCpus=3e9/Node24 availableParallelism=3（宿主4核）；Tasks和Rust仍待后续原workflow验收，不覆盖本次失败记录。

## 2026-10-28 02:54：Tasks 临时引擎空间修正

fe3镜像入口 `f7c385c7` 的reliability子任务为interrupted：Kubernetes事件明确记录act-data emptyDir超过12Gi被Evicted，cancel_requested=false，镜像正确skipped。该attempt尚未完成原检查，不能称业务测试失败或沿用前次超时结论。根因范围为本Pod磁盘额度；预加载公共镜像与Go编译缓存叠加需要更多临时空间，不是SQLite/PVC低水位触发。

调整前实际worker文件系统余量：node2约66.7GiB、node3约341.4GiB，Memory/Disk/PIDPressure均False。将两个act profile的data_limit由12Gi提高至24Gi；保留workspace原预算、CPU request1/limit3、内存4Gi、并发2、worker-only、所有镜像别名与工具runner。24Gi是每attempt emptyDir上限，并非磁盘预留或瞬时强制写入限速；kubelet可在观测到超限后驱逐。执行完成清理随Pod回收，无新常驻引擎。配置rollout通过，现有Pod UID/原额度保留；新原快照重跑已入队，仍使用显式20分钟，不删除检查。本次只调整配置，自动测试代码版本未变，完整回归仍运行中。

02:44现有Web HTTP200、Flux Ready/revision564223da、digestc85afdd保持；etcd当前告警为空、leader=1、P99 fsync约12ms/commit约15ms。Rust仓库已有新业务提交d3d62cd，后续验收前按原计划fetch/fast-forward并保留业务变更。

## 2026-10-28 03:01：分块清单修正后的完整自动回归通过

源码1842d17的完整Testcontainers已PASS1654.999秒：27个必选叶场景通过，2个依赖私有业务fixture目录的可选场景SKIP，另有工具链归档校验拒绝测试通过。临时k3s 2c3cbbd3945e及registry0776253e05cc均已清理；384MiB BuildKit冷热/重启/失败/取消场景199.64秒（cold63fa1c44/warmcceb5295，digest979c1596…），act250.35秒、Rust101.26秒、自动发布依赖/失败阻断94.89秒、真实SDK14.40秒、浏览器34.68秒、登录/授权重启104.03秒、保留清理17.66秒。公共Action元数据首次读取临时失败后，在未持久化运行前有界重试成功。此前make verify与缓存专项已通过，无新代码变更或自动测试待重跑。

这不代表全部真实业务仓库已验收：APIb8原test成功/Go缓存true，但原image仍使用更新前创建的执行器；Tasks原失败/驱逐历史保留，3CPU/24Gi的新原快照重跑仍待执行；PG18/Mongo7手动原workflow和Rust真实push尚未完成。进度清单保持相应待办，不以可选fixture跳过或模拟API替代homelab证据。

## 2026-10-28 03:04：旧 API 执行器结果保留，启动修复后重跑

b8原run2af5b0f8最终failure：test及Go缓存命中成功，镜像9b324d69…已push，但旧supervisor949b3b5f中的缓存分块清单提交HTTP400。现场只读取文件名/大小：24.upload已接受363个分块、共379721285字节，未超过1GiB对象预算；合法大清单超过旧32KiB上限，与回归重现一致。该Pod创建于缓存修复前，未回写运行中镜像或旧额度。

同一b8固定原计划重跑8ca9acc34a41e8a89d433427d451ebce已入队，后续采用supervisorc021018d、CPU1/3、内存4Gi、act-data24Gi；源码、原Steps/Actions SHA和默认360分钟快照不变。旧校验进程在原失败后退出，已启动唯一可恢复验收流程，后续复用已有Tasks push、手动集成run和Rust验证push，避免重复写入。真实验收仍未完成，不把镜像push单独记作workflow成功。

## 2026-10-27：homelab etcd 告警排查与资源保护

owner 反馈集群 etcd 告警后，停止推进新的真实 push、构建与部署；排查时 Forgelet 命名空间已无执行 Pod，保留控制面服务。
Prometheus 最近两小时记录确认 node1 的 etcdHighCommitDurations / etcdHighFsyncDurations warning 曾 firing；
22:10 左右 5 分钟窗口 P99 commit 约 1.963 秒、WAL fsync 约 1.924 秒，node1 load1 峰值约 61.57。
同一时间段 Forgelet act 任务集中在唯一的 control-plane/etcd 节点 node1，重型构建与控制面共享节点和磁盘，存在明显资源争用风险；尚未量化各工作负载贡献，不能称已完成唯一根因定位。
k3s 于 22:13:42 exit-code=1 退出、22:14:01 恢复 active，实际 API 短时 connection refused；本次窗口未检索到内核 OOM 记录。
22:23 左右 etcd 告警已不在当前告警列表，has_leader=1、proposals_failed_total=0、数据库约 75.4 MiB / 配额 2 GiB；
WAL fsync P99 约 31 ms、commit 约 59 ms，节点 Ready、API readyz 包含 etcd 检查全部通过，但 k3s 仍有慢请求，不能称风险已消除。
当前仍有 Longhorn 卷故障/用量、业务健康与资源超配等告警，单独保留，不在本次排查中删除数据或重启存储服务。
已落地保护配置并于约 22:45 部署，不恢复重型业务验证作为本轮负载探针：
- 所有 profile 改为 `node_selector: {forgelet.dev/execution: 'true'}`；仅 node2/node3 获此标签，node1 不参与执行。
- 新增 `act.cpu_request/memory_request/cpu_limit/memory_limit`，校验正数及 request 不超过包含默认值的最终 limit；错误在 Kubernetes 调用前拒绝。保留未配置时的旧默认，实际 homelab 显式覆盖。
- ubuntu-latest / ubuntu-24.04 引擎 request=limit=1 CPU / 4Gi；supervisor request=100m / 256Mi、limit=250m / 1Gi。native builder 单独 request=limit=1 CPU / 2Gi；其余 native supervisor 同预算。
- 全局并发临时降到 1，部署保护版本后设为 2。节点余量只容一个重任务时，其余等待，不回退到 node1；Pending 仍受现有 starting 额度和超时机制约束，不承诺无限等待。
- 真实集群只运行两个休眠调度探针：一个准入 node3，另一个 Insufficient cpu / Unschedulable，node1 selector 不匹配；探针全部删除。
- `make verify` PASS（Go race / HTTP / SQLite、构建、lint/generate、35 Vitest、14 Chromium）；追加无效量/有效预算单测 race PASS。
- Testcontainers act 专项 PASS 468.427 秒，实际子场景 359.52 秒：实际 Pod 资源与 selector、真实 Node/Docker Actions、65MiB 缓存冷热恢复、原 UID 重启接管、失败和取消清理。首轮在固定 SHA 的 actions/cache 元数据 HTTPS 请求 EOF 时失败，尚未进入执行；保留失败记录与独立成功重跑，不混称全量 Testcontainers 回归。
- 已部署 server `zot.k.mygo.rocks/forgelet/server@sha256:f5289644b6abb8a79e6378e48134bbe270a59dc7e85a9b07da41a467a7385219`；控制面 Ready，启动日志 max_parallel=2。rollout 后首个外部健康探针短暂 503，后续 HTTP200、Service endpoint 与 API readyz 正常。
- 部署后复查 etcd 当前告警为空、has_leader=1；WAL fsync P99 约 36ms、commit P99 约 55ms。此时没有重型构建，不能将此结果当作高负载验证或唯一根因已修复。

保护措施沿用 Kubernetes 原生准入，不引入额外常驻组件。CPU/内存限制不提供 IOPS 隔离，
Zot/Longhorn 共享后端仍可能影响 node1；下一步按受限预算逐个恢复真实 workflow，观察后再增加并发。
如需要更高吞吐，优先增加独立磁盘 worker，并核对共享 registry/存储的负载，再扩充任务槽位。
历史指标证据保存在本机私有目录 stage10-delivery-20261027/etcd-incident-20261027/，无凭据写入仓库。

## 2026-10-27 23:50：恢复验证发现的两个实际缺口（代码已修复，验收继续）

- **资源约束不能只看 Pod spec**：真实 API 构建中嵌套 BuildKit 超过2核，而 act-engine Kubernetes 指标只有数 millicores；其 PID 位于根 /docker/buildx，绕过引擎 cgroup。前述1CPU/4Gi请求/限额解决准入，但尚未约束该嵌套进程，原判断已修正。
- **正式处理**：一次性 act-bootstrap 从 supervisor 镜像复制同版本执行器到 Pod 自有 emptyDir；引擎启动器建立私有 cgroup/mount namespace，重新挂载以本引擎为根的 cgroup v2，委派 cpu/memory/pids 后 exec dockerd；缺失能力立即失败。普通 Docker 与显式 Buildx 父组均留在资源祖先下。不新增常驻组件/引擎镜像，不挂宿主路径/身份。
- **真实探针**：node2 的250m/512Mi有界独立 Pod，两个普通/显式 Buildx 父组忙循环共5秒消耗1785035µs CPU，读取父 cpu.max=25000/100000、memory.max=536870912，保存两条完整 PID 祖先；探针已清理。Docker stats 显示宿主总内存不代表内核祖先限额失效，检查实际 cgroup。
- **API 缓存失败**：`c2ee4cb` / run `571ceefe8f6aff98b73e8556` 的测试成功，原镜像及latest/short-SHA manifest已推送 `6df02765f6cea27f7bfec5e6255877e9cd221486d4eeb04bd697b093952614e9`，但 BuildKit cache-to 超过256MiB对象上限返回413，任务整体 failure，不能计作验收通过。
- **显式缓存预算**：新增 blobs.cache_object_bytes 与 act.cache_object_bytes，最大1GiB；默认256MiB、artifact最大256MiB不变。Store 按种类预留，HTTP/下载/envelope/v1/v2一致限额；每attempt逻辑payload预算2倍、SDK单块64MiB，BuildKit1MiB blocks数按预算有界扩展；磁盘流式传输，仍拒绝超限。封装/组装会有额外临时副本，需要节点临时空间，不能将逻辑额度等同物理占用。
- **自动测试**：新资源/缓存代码 make verify PASS（Go race/HTTP/SQLite、35 Vitest、14 Chromium31.9秒、lint/generate/build）。前次全量 `testcontainers-resumed-full.log` 整体 FAIL2654.463秒：其余必选场景通过，BuildKit冷/热/负向构建已成功，取消探针在到达实际构建前因公共 setup-buildx 下载两次超时及EOF失败。保留失败，不记全量PASS。新版本专项已通过 act 内核限流/私有临时元数据隔离/重启/失败/取消，Rust与300MiB构建缓存冷热/重启/失败/取消仍在运行；最新完整命令另已启动，结果待收尾。
- **配套部署**：server `15264fa2b167ef0c44c1d99d1bb72db8474a4fbc3ef9700dadd5dcdf731c9e2a`、act supervisor `855544c3cc3d9f61e6c207411b6c071d646a64138b3caa75e8df966a376bdcac`，保留 worker/并发2/1CPU4Gi和现有工具runner；ubuntu-latest显式cache对象1GiB、全局blob6GiB（现有PVC声明10GiB）。真实API新执行Pod读到1CPU/4GiB内核祖先预算。
- **实际恢复**：API新真实push `a02aa7b99927fa5f07d6c105b73624a410ea1e86` / run `1ed6df7b9e8b1e152a07af5e`，原workflow运行中；旧README重复验证文案合并为CI说明。Tasks/手动PG/Rust依次等待，不删步骤、不放宽原job timeout/断言。检测到额外steam-admin真实push d2bf88f，保留其正常排队，不取消业务触发。
- **现有CD**：Flux forgelet-platform-web Ready，仍为回滚恢复后的revision564223da；没有将其他仓库的镜像push写作Flux部署完成。

## 2026-10-28 00:12：专项通过与默认超时修正

- 新嵌套引擎/大缓存专项 Testcontainers **PASS 1836.080秒**：act协议/CPU祖先限额/私有临时目录隔离383.74秒、Rust/PowerShell130.45秒、真实300MiB随机层的独立BuildKit冷/热缓存、重启保留UID、失败/取消清理1150.63秒。临时k3s已清理；完整回归仍在运行，结果分别记录。
- API `a02aa7b` / `1ed6df7b9e8b1e152a07af5e` 最终 **timed_out**：两轮业务测试及覆盖率测试成功，Codecov Action外部下载未完成时触及Forgelet旧20分钟默认值，image skipped；不是业务测试失败，也不是镜像验收成功。
- 对照 [GitHub workflow timeout默认360分钟](https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax#jobsjob_idtimeout-minutes)，新编译计划修正为360分钟，显式timeout-minutes原值不变；旧计划、重跑快照和零值运行时兜底不回写。新增默认/显式20/45分钟单测和HTTP持久化断言，race单测/集成与make verify通过（35 Vitest、14 Chromium30.4秒）。部署与新实际push待完成。
- Mongo7.0原版镜像已完整SHA校验并同步Zot，供Tasks原版集成流程使用；PG/Mongo真实运行尚未完成，不能将普通unit模式跳过Mongo计作集成通过。
- 00:13已部署默认超时修正 server `afa361e14261a9c2afa44f952412086896dfa4ac506a49c843d67bdd8190a0c2`，保留 supervisor `855544c3` 与全部worker/资源/缓存预算；仅新增Mongo7.0精确上游镜像别名。原执行Pod UID保留。API新真实push `b8f4702df72a5548b346f36ccc6ed75705d57853` / `2af5b0f85e41d382d4586ee4`已入队，两job计划均为21600秒；同步保留新业务提交，原workflow不变。包含默认超时的新完整Testcontainers回归另已启动，尚无最终结果。
- Tasks复用最新业务提交已经触发的原始workflow，不额外制造重复构建；随后手动启用原版PG/Mongo集成，最后验证Rust。00:18复查现有Web HTTP200、Flux Ready、digest c85afdd/GitOps564223da保持；00:19 etcd无当前告警、leader=1、fsync约54ms/commit约63ms。

## 进行中：Go/Node 实际接入 → 业务 CD → Rust 与其余仓库

owner 已授权按上述顺序完成三批工作。2026-10-27 已重新读取 9 个仓库的默认分支 SHA 与原 workflows；
GitHub App 经确认新增 8 个业务仓库，加上后续单独授权的业务 GitOps 仓库，当前共 13 个限定仓库。
首批从 GitHub 当前版本独立检出，接入提交仅增加 CI 说明，原始源码与 workflow 保持。
验证期间临时暂停托管 Actions 并保存原配置，两仓库验收完成后均已恢复。
admin-web 冷 1c0ebb6、热 b9061de 的原 CI/镜像 workflow 已通过，npm cache false→true，Action/tag/registry digest 一致；托管 Actions 已恢复原配置。
中间 8dada0ad 镜像任务因 registry 登录网络超时失败，保留独立失败记录。
platform-server 原先两次 CI 成功但 Go 缓存保存失败的问题已修复：64 MiB 块边界、413 与默认 256 MiB/对象、512 MiB/attempt 预算保留。
缓存专项 Testcontainers PASS（1534.701 秒，实际场景 558.76 秒，65 MiB 随机数据、重启/热恢复/失败/取消）。
部署后真实冷 e4b90b1 / run 1ace135202cdfe4918bc5bf0 保存 181338460 bytes；热 ac3f90d / run 9fe77a46b5d9ee3cf43d834c cache-hit=true。
原五步、GitHub Checks 全部成功，Pod UID 不同；两仓库托管 Actions 均已按保存配置恢复。
自动 CD 补齐默认事件归一化：省略 event_name 的管理 API 与原编译器同为 push；新回归修复前失败、修复后 race 通过。
自动发布/Flux 专项 Testcontainers PASS（633.030 秒；新增自动图场景 96.10 秒），覆盖持久化配置、重启保留 UID、digest 投递和 CI 失败不产生发布。
业务 GitOps 仓库经授权加入 App，独立只读 deploy key、限定 Deployment 写权限及健康检查所需 ReplicaSet 只读权限已就绪，Flux 基线 Ready。
业务原 workflow 真实 push → 自动 CD / Flux 健康 → 回滚/恢复已通过，具体记录见下。
首轮 247a5d6 / f897af27 的原 CI 与镜像发布成功，native CD 在 node3 拉取外部旧 executor 时卡住。取消后 Pod 仍 Terminating；核对 UID、取消意图、未启动容器且无 containerID 后，仅强制清理该验证 Pod。保留人工恢复证据，不将此情形记作自动取消通过。
native homelab/builder 已切换本批 Zot executor ef6a469，控制面成功重启；真实 push da2ec10 / 44844cf722f4ea74cbc877db 的 48 单测、28 Playwright、pnpm cache-hit=true 通过；镜像任务登录外部 registry 时 GET /v2/ EOF，native CD 正确 skipped，无发布记录。
同节点独立 Pod 连续 6 次无凭据 /v2/ 探测：5 次预期 401、1 次 ECONNRESET，复现偶发连接故障，未改业务 YAML 或放宽 TLS。新真实 push baa4b54 / 2e2d793b86c11a33a8cae62e 三个 job 与 GitHub Checks 全部成功，48 单测、28 Playwright，pnpm cache-hit=true。
镜像 Action、latest 与完整 SHA 标签 digest 均为 c85afddacd8f6d1b024692b7489200c91894856faf8931ee88020ba1d75418ce；GitOps/Flux revision 4f6695e98b498821cd60c35830c58de352838b27，实际 Deployment ready 且 HTTP200。
原 native Pod 首次拉取缺 Zot 凭据，补齐其引用 Secret/执行 SA 后同一 UID a8d2149a-7c7c-47b3-b2a9-57900d684695 恢复成功，未重建 attempt。
显式管理 API 失败探针 c257c94983053b8d30eb63b4 使用旧源 SHA 与故意修改的 workflow，build 失败，image/native skipped，无 Pod/新发布，线上 digest/revision 不变；不把它记作原始 GitHub push。
实际回滚 e08720b9 → 基线 25e02b1 / GitOps ae647ceb，再恢复 1f4811bf → c85afdd / GitOps 564223da，均核对 Flux Ready、Deployment 与 HTTP200。Web 托管 Actions 已按保存配置恢复。
完整 Testcontainers 首轮在并发组场景超时：大缓存场景结束后将共享 tmpfs 从512缩回256MiB，保留数据令 available=59314176 低于64MiB恢复阈值，产品正确暂停。夹具现保留容量至容器清理，磁盘压力场景仍用原256MiB；首轮不记 PASS。后一次全量因公网 SDK 下载耗时耗尽测试总 context，亦保留失败记录。当前重跑显式预装经过官方固定 SHA256 校验的 Go1.25.0/Node24.14.0 SDK，真实 setup Actions/版本断言仍运行，公网 SDK 下载不计入该次兼容验收。

第三批进展（2026-10-27 23:15，尚未全部完成）：

- steam-login：真实 push `a1779349f75b0ced28068761cafbcd4ec927c940` / run `a212d60035016b2ddec78fbf`，原六步成功。GHCR latest/full-SHA digest `6f3b286beb9c9ec3cf1de316d9a26d4854e49060c61876a2150141d5a56306e6`；原业务 registry latest/full-SHA digest `33847916197b338a6918178b9748278357bf185cfed748062f35215d57becfa2`，均与 Action 输出相同，Checks 成功、托管 Actions 已恢复。原 workflow 没有单测，不能称该仓库单测通过。
- steam-admin：真实 push `aeca6d405f73b181d204229c63ffc90c85e84ccd`，原 CI `31f170f5` 与 image `77e621bf` 均成功；Go1.26/Buf1.72/生成差异检查实际执行，latest/sha-aeca6d4 digest `502de2aaee7ad693ffbe987b72cec245c6a69633c96f8cd33777abac9bece01a`，Checks 成功、托管 Actions 已恢复。两份原 workflow 仍独立触发。
- steam-platform-etl：修正过旧 SDK 缺少 priceregion 的业务依赖，固定公开 `v0.6.1-0.20261023131147-712898751565`；业务提交 `6e57692518448b715158631dd759d37689b83961`。原手动 workflow run `1ad7843522bb27c33002e83d` 成功，本地 make check 亦通过；保持手动触发，不修改生产 CDC/数据库。前一轮代理404保留失败，工具镜像 GOPROXY 增加 direct 回退后成功。
- steam-api：本地原 SHA Go1.26 测试成功；首次真实运行因 Redis 拉取超时失败，增加精确 Redis 公共镜像映射，未放宽测试超时或断言。事故后的真实 push `c2ee4cb1a129d45173a784f9b53e1194b83b701a` / run `571ceefe8f6aff98b73e8556` 测试任务成功，RedisAdmissionAndParentSnapshotIntegration 两次实际执行，镜像任务尚在运行。可选业务 fixtures 的 skip 不计入实际执行。
- steam-tasks：已修正 SDK 固定及 standalone Docker context，业务提交 `ec7e7667bea44b6987901e316516ad9caff5fd36`，本地 short/race 通过。此前真实任务被集群事故中断，原 workflow 尚未验收；接下来重跑原两份 push workflow，再显式手动 postgres=true 验证真实 Testcontainers PostgreSQL。
- steam-cm：原 Rust 测试任务成功，但最后一次 image 任务在 managed lifecycle 的临时目录 bind 失败。原因是 job 私有 /tmp 不在同 Pod Docker 引擎命名空间；已实现有界共享 /tmp，supervisor 元数据继续私有。专项 Testcontainers PASS 581.050 秒（实际 act 场景423.63秒），最新更强私有文件断言已随正在运行的全量通过 act 场景；真实 Rust 完整 workflow 待重跑，不记完成。

GHCR 经典 PAT 经 owner 确认后生成：write:packages（含 read，不含 repo/delete），2026-11-26 到期；本机0600，服务端加密保存，仅 steam-login 的 package_tokens 引用，source clone token 分离。
Rust 工具环境使用显式 Rust1.97/PowerShell7.6.9/Cargo mirror，workspace12Gi；自定义 compiler 镜像不是上游镜像逐字节副本。普通 push 保留 publish=false，不做实际 Steam 登录或生产部署。

恢复验证使用所有 profile worker selector、max_parallel=2、act engine request=limit 1CPU/4Gi，逐库执行重型任务；控制面 node1 不接收执行 Pod。
当前 server `zot.k.mygo.rocks/forgelet/server@sha256:53f5a7c3bcb9323dac0e16d3b996c24730ca067f38e2853c190a8f4bf0af6676`；act supervisor `zot.k.mygo.rocks/forgelet/executor-act@sha256:0ebfea0bf604225d612c9b89c1c56015265deb9824ef3c3583c0e69fca310053`。显式工具 runner_image 不变；部署从实时配置保留全部资源保护，活跃 API 测试 Pod UID 未更换。
最新 make verify 通过（Go race/HTTP/SQLite、35 Vitest、14 Chromium、lint/generate/build）；全量 Testcontainers 已通过 act 临时目录/私有元数据隔离、缓存、重启与取消场景，整条命令仍运行中，不能提前记 PASS。
恢复 API 重负载时复查 etcd 当前告警为空、leader=1，fsync P99约31ms/commit59ms；这不证明共享存储 I/O 已完全隔离。
本轮证据目录：/Users/guo/.config/forgelet/stage10-delivery-20261027/。

## 已交付

- 单 Go 控制面、SQLite + 一个数据 PVC、按需原生 Pod；默认并发 4，可配置，多任务超额排队。
- GitHub App adapter、HMAC/幂等、固定 SHA 文件与 checkout、Checks 回写、日志/历史、管理 API 和 Web 工作台。
- needs DAG、条件、失败/跳过传播、job/step outputs、超时/取消、重启恢复、历史/日志/事件/备份保留清理。
- 数据磁盘低水位暂停新调度、恢复后自动继续；可配置双阈值、探测失败保护、状态 API 与首页提示。
- 正式 server/executor Dockerfile、最小 k3s 安装清单、race 单测、进程内集成与 Testcontainers 临时 k3s。
- artifact/cache PVC 存储、按需 rootless BuildKit、GitOps direct/PR、Flux 健康观测、限定 image digest 回滚。
- 旧实现已清理并保留仓库外完整快照；恢复位置见本页末尾。
- 2026-10-25 阶段 8 server/executor 已部署 homelab；review #1/#2 已修复并验证。
- 2026-10-25 阶段 9 可靠性修正（review #3–#10 及 UI 仓库列表）已提交并部署；schema v6，详见本轮记录。

## 本轮：提交、homelab 部署与真实 push 验收（完成）

- Forgelet 的阶段 10 依赖实现与缓存修复已提交/推送：2504478；Web 工具镜像构建选项为 2970d8b，分支 chore/homelab-reset-20261023。业务修复 aff95ca 与验证说明 c6ac5b5 已推送 main，包含此前本机的价格修复 1b5dfad。两次 push 的 workflow、Dockerfile、pnpm lockfile 与原 75ed696 字节一致。
- 经 owner 确认，GitHub App 仅新增 steam-platform-web，保留原三个仓库；原 check.yml 已启用，发布凭据经管理 API 加密保存。实际接收 GitHub push，读取对应提交源码，执行原始公开 Actions；每轮 14 个主步骤全部成功、48 单测与 28 Playwright，通过生产构建及 SSR smoke。

| 运行 | 实际源码 | Forgelet | pnpm cache-hit | 单测 / Playwright |
|---|---|---|---|---|
| 冷 | [aff95ca](https://github.com/shitamachi/steam-platform-web/commit/aff95caaa8a75ad149eab293128e8a06a47d01a1) | [47c54f11](https://forgelet.k.mygo.rocks/runs/47c54f11751abcb1ff782a7d) | false | 48 / 28 |
| 热 | [c6ac5b5](https://github.com/shitamachi/steam-platform-web/commit/c6ac5b56ac14759f6813df7d6bc07dbc3d46b7e4) | [c5313da9](https://forgelet.k.mygo.rocks/runs/c5313da9aff6f2592720df87) | true | 48 / 28 |

- 冷发布 latest / sha-aff95caaa8a75ad149eab293128e8a06a47d01a1 / Action 输出均为 `sha256:72f7bd00a5ca2c9c9057ff506f8de99127110bc6cb6ff5d2b519b2f926ab8ce8`。
- 热发布 latest / sha-c6ac5b56ac14759f6813df7d6bc07dbc3d46b7e4 / Action 输出均为 `sha256:3dd0eedeeb7b395d18fdebe366a1cd447d6be385a8b68f0c07583bb5cecdfcba`。新 image Pod UID 为 `6c8e053e-abaa-4f54-9cf8-6f657166a598`；冷轮为 `306004e6-d9da-479e-9012-22803ce7a6a6`。热轮实际导入 GHA manifest，原 RUN pnpm install --frozen-lockfile 层 CACHED。两轮共 4 个执行 Pod、28 个主步骤、96 单测与 56 Playwright。
- 两次提交各有 2 个 GitHub App Checks，全部 completed/success。验证期间临时暂停该仓库的 GitHub 托管 Actions，避免并发覆盖相同标签；验证结束恢复原 enabled=true / allowed_actions=all。后续 push 会按原配置触发 GitHub 托管 Actions。
- 最终 server：`zot.k.mygo.rocks/forgelet/server@sha256:b0285b7105c3d51b45f8d5a7c2c25b538cc737f7c9cebe943037190cda272521`；native：`registry.shitamchi.com/forgelet/executor@sha256:9b407caad70711c8112fa0e704640a2bdc76ec3455dcd779da8f7bf5f4ee723e`；ubuntu-latest Web act：`zot.k.mygo.rocks/forgelet/executor-act-web@sha256:e6bbad13b83f13e3cf8ba34b72516a11dec2138777cc6a46eb8d4fd3a2e7a9df`。BuildKit 固定源为 Zot 的 98cc6a3fc462；引擎继续使用既有 Pod 自有 Docker28.5.1，不挂宿主 socket 或 Kubernetes 身份。Web 工具 target 增加镜像体积，不增加空闲常驻服务。
- server 最初从外部 registry 拉取，rollout 成功后的首个会话探针遇到短暂 503，随后独立 health/session 检查通过。已将同一 amd64 manifest 从原构建 index 49dd15d469a4 同步到 Zot b0285b7105c3，并在冷/热之间切换；无代码或 schema 变化，冷轮历史与应用缓存跨控制面重启保留。升级前保存原子 SQLite、PVC、Deployment 和 ConfigMap，最终服务 Ready。
- Web 镜像提供官方 Node24.14.0 完整 toolcache 与 Playwright1.63.0 / Chromium153。原 setup/浏览器安装命令仍执行；冷/热指 pnpm 和 BuildKit 应用缓存，预装工具不计作在线下载验收。官方浏览器归档经官方 MD5 及 ZIP CRC 校验，并记录完整 SHA256，构建转发保持官方 HTTPS 上游及 APT 签名校验，软件源安装后恢复；node1 的 Node20/24/Chromium 实际启动检查通过。临时镜像站与端口转发已关闭，真实任务使用集群中的镜像与服务。
- 自动验证：本轮复跑 make verify（Go race/HTTP/SQLite、实际构建、lint/generate、35 Vitest、14 Chromium）与业务 48 单测、tsc、28 Playwright 均通过。同一 Go 修复的默认 129 MiB 和原 workflow Testcontainers 专项见下方前批记录；本轮没有重跑全量 26 场景。实际 push 验收与 Testcontainers 证据分别保存；原 workflow 的终点为镜像发布，业务 Flux CD 接续仍属于 10.6e。
- 备份、两轮分页日志/结果、Checks、registry 对照与构建来源位于 `/Users/guo/.config/forgelet/homelab-web-20261027`。真实运行没有注入 fixture 源码补丁，任务启动与缓存恢复不依赖本机代理。

## 前批：steam-platform-web 比较竞态与完整 workflow（临时 k3s 专项验收记录）

- **归因已确认**：原提交 `75ed69647af3c5aa4a44c416b5b60d1c491def48` 的失败用例在 Forgelet 外、相同 Node24/pnpm9.15.9/Chromium 下，普通单 worker 两次通过；仅增加 CDP 6 倍 CPU slowdown、桌面/移动端各重复三次后 6/6 失败，均等待“开始比较”，页面只剩 1 款。应用修复后同一条件 6/6 通过（24.5 秒）。这是业务 hydration 竞态，环境时序使它暴露。
- **业务修复**：本机 `steam-platform-web` HEAD `1b5dfadd791a205fdec2a8a74768fcc32c4ef77c` 的相关逻辑与原提交一致；修改 `src/shared/state.tsx`、`src/shared/components.tsx`，增加 `src/shared/state.test.tsx`。状态恢复前禁用比较按钮，操作同时检查 hydration/ID，保留选择/移除/三款上限。新回归在修复前 2 failed/1 passed，修复后 3/3 通过；工作区 48 单测、tsc、28 Playwright（14.2 秒）通过。
- **真实构建发现并修复缓存协议边界**：实际 BuildKit 客户端使用 1 MiB blocks，旧 128 blocks 限制导致合法大层失败；现为最多 256 blocks，保留原 32 MiB/block、256 MiB/对象、512 MiB/attempt 及对象数量限制，分别诊断块数/对象/暂存超限。热运行导出还会重复查询大层；现对同 attempt 已恢复的精确不可变 key/version 复用 URL/文件，fallback 仍查后端，避免遮蔽新 primary。无新依赖、常驻服务或 schema 迁移。
- **单测/集成**：256 blocks/257 拒绝、字节限额分类、重复查询不增加文件/字节、fallback 后新 primary 优先均有回归。最终 `make verify` 通过：Go race/真实 HTTP/SQLite、lint/generate、35 Vitest、14 Chromium（31.1 秒，`verify-cache-reuse.log`）；独立缓存回归 `cache-reuse-unit.log` 通过。
- **默认大层 Testcontainers 完整命令通过**：`buildcache-large-reuse.log` PASS（720.983 秒，场景 519.35 秒）。真实 129 MiB 不可压缩层覆盖 SDK 超过旧 128 块上限的行为，继续验证冷/热、重启保留 Pod、失败不覆盖发布、运行中取消清理。冷/热 `9c3e071d891578cba795c200` / `27e7289eba301b13d3d3704f`，失败 `f504723f0511770257680169`、取消 `35cbfdba70e6fec10a4eac38`。tmpfs 仅该场景临时扩到 512 MiB 后恢复，磁盘压力用例仍为原 256 MiB；不设性能门禁，不依赖私有源码。
- **原始 workflow 验证来源**：`hydration.patch` SHA256 `f75a19ea428ea581d88af7c7de1730513266136315399dc43a7cec1bbb796917` 显式应用到临时 clone，生成固定测试对象 `17ea226bfde9179845fbfeb745bcb6ed5670a8ed`。原 YAML/Dockerfile/E2E 断言字节不变；源码带修复，不把它宣称为 GitHub 原 SHA 的全部原字节。未更新输入快照或 owner 的 HEAD/index，业务修复留为未提交改动。
- **最终业务专项**：`platform-workflow-reuse-final.log`。冷运行 `0072294bf20fda672b4e5e61` 的 14 个原主步骤全部成功（47 单测、28 Playwright、build、smoke、原 setup-buildx/login/build-push 与 cache export）；pnpm cache-hit=false。latest/SHA 标签与 Action digest 核对一致：`sha256:da3a3e05ba99777c3d87dffe4fdeb77746477ce06fef8b0b81c66d975677a7b5`。热运行 `779b52250521d030a504343b` 也完整通过：pnpm cache-hit=true，47 单测、28 Playwright（17.0 秒），新 builder UID `52732faa-6464-4394-9968-2cef3f10afa0` 的 `RUN pnpm install --frozen-lockfile` 实际 CACHED；latest/SHA 标签与 Action digest 均为 `sha256:dd003f342fd89bbeaf5c3325873ce176d8ed6c0af7ad6b632ea139e16e57ec42`。完整专项命令 PASS（1550.930 秒，业务场景 1348.72 秒）；共 4 个执行 Pod、28 个原主步骤、94 项单测与 56 项 Playwright，原 source workflow/YAML 不变。
- **执行环境边界**：显式 `FORGELET_TEST_TOOL_CACHE_IMAGE` 提供官方 Node24.14.0 toolcache 与 Playwright1.63.0 / Chromium153；浏览器归档经 HTTPS、官方 MD5/ZIP CRC 校验，Node 来源和 digest 记录于证据目录。setup Actions、浏览器安装命令仍执行；pnpm/GHA 数据缓存从空开始。原始在线工具安装曾在前述排查运行成功，最终预装工具 profile 不算新的在线下载验收，也不改变 formal executor 默认镜像。
- **保留失败证据**：`platform-workflow.log` / `platform-workflow-retry.log` 的 413 最初误判为总额度；实测约 195 MiB、128 个 1 MiB blocks 后确认块数限制，已撤回非必要额度配置。`platform-workflow-tools-final.log` 冷运行完整通过，热运行虽然依赖 RUN 层 CACHED 仍因重复恢复超限而整体 FAIL（1642.832 秒），促成查询复用修正。其他 TLS/下载失败、主动取消的环境排查与最终通过分开，不吞错或跳过测试。
- **范围与证据**：`/Users/guo/.config/forgelet/platform-web-fix-20261027/` 保存本批前快照、失败 trace/截图、固定来源、完整运行与日志。本批运行 make verify、单测/HTTP/SQLite、默认大层与原业务 Testcontainers 专项；未重跑上批全量 26 场景，不冒充本批全量。仅临时 k3s/隔离 registry，不写真实 Checks/业务 registry，不提交/推送业务仓库，不部署 homelab。

## 上批：10.6c 镜像构建、缓存与包发布凭据（历史记录，platform-web 阻塞现已解除）

- 复用原控制面/PVC 与按需引擎，在 supervisor 中接入 CacheService v2 JSON、Azure 风格 block/single PUT、block list、finalize、HEAD/range 下载；旧 v1 路径保留。新 runtime token 为每 attempt 的短时 JWT 兼容能力标识，服务端仍按精确随机能力校验，不信任客户端 claims。
- 缓存监听 Pod IP，供同 Pod 引擎内的 bridge BuildKit 访问；native 不新增 Docker 依赖。临时服务随 attempt 退出，持久隔离/不可变 key/配额/保留继续由原 blob 服务负责。
- 管理员可用 act.buildkit_config 设置 builder 默认 registry/TLS 配置；现有镜像目录中的 moby/buildkit:buildx-stable-1 固定源作为 setup-buildx 的默认 image。显式 workflow 输入优先，不把引擎预加载扩称独立 BuildKit 自动继承镜像目录。
- packages:write 需要 act profile、push/manual 事件与管理员 package_tokens → 加密 Secret 名绑定；计划只存引用。运行时 package credential 与 source clone token 分开；隐式 checkout 继续只读源 token。禁止 PR 获取包发布凭据，缺绑定/缺 Secret/撤销时明确失败。
- 原始 workflow 暴露的 github.ref_type 与显式 GITHUB_TOKEN Secret 环境绑定已补齐，保留其他 runner 身份变量和 file-command 写保护。原始样本位于 test/fixtures/steam-build；源码固定提交的仓库外快照通过 gh 只读获取。
- 公共 Action 归档读取补上 HTTP/2 早关流回归：只为读取 Git PAX commit 标识的归档请求使用独立连接，避免下一次请求卡在已取消的大流；metadata 完整读取继续复用连接，不携带用户凭据。真实临时 Pod 连续请求两次成功，HTTP/2 回归单测通过。
- **单测/进程内集成**：最终 `make verify` 通过（`verify-last.log`）：构建、Go race、真实 HTTP/SQLite、lint/generate、35 Vitest、14 Chromium（32.0 秒）；workflow 覆盖率 88.1%。覆盖 v2 分块/整对象/重试/限额/版本隔离、Put Blob 替换未提交 blocks 后的磁盘清理与计数、凭据引用/加密/重启/轮换/撤销、PR 拒绝、源 token 分离、默认 builder 与显式输入优先。
- **独立 BuildKit Testcontainers 已通过**：使用真实 BuildKit v0.20.2、原版 setup-buildx@v3/login@v3/build-push@v6；冷运行 `efc2df4d289d3ef3c7324d24`、热运行 `a78857db45c2f5f3e18deef0`，实际 RUN secret mount 层恢复后显示 CACHED。冷运行期间重启控制面保留 Pod UID `24e238f0-f2f3-44dd-8b24-3f1e58187e80`；失败运行 `2a925c58b954e307180f76c4` 不改变镜像 digest，取消运行 `3acf9d66f9f53df392911cdf` 清理按需引擎/Pod。
- **原始 steam-admin image 已通过**：固定提交 `2d6d2f5eb0f7236ff68bec49b3db1aa09a38e07d`，运行 `ee279133c662c5c86e9d39a6`，隔离 registry digest `sha256:98c203cfaf30ccc5b4a4ac1c012950ecaf9462fb9f4c26c16cb559b152f57a4b`。原 YAML、源码、Dockerfile 不改字节。
- **原始 steam-login docker 已通过**：固定提交 `0a5ce9753cf4b6f429cf273eea000353a9a19106`，专项命令 PASS（335.048 秒），运行 `97d46b224f59e593edc53f7d`。原 checkout/buildx/login/build-push@v5 和 packages:write 六个主步骤成功；自有 registry digest `sha256:692bbf076be8de170978ddac847c80e1094d018e72d0f6595ad97b16fc43e8f6`，隔离 GHCR namespace digest `sha256:10aff2802ccaf9718a47aa81ac9dba10e9d77fc275b2e63b6e53a962aea7c6e6`。两处均核对 Action 输出与实际 manifest；GHCR 代理单独校验测试 package token，不连接真实 GHCR（`login-original.log`）。
- **原始 steam-platform-web 仍受阻**：固定提交 `75ed69647af3c5aa4a44c416b5b60d1c491def48`，运行 `384e5eb6db2dafdd19234d37`。Node24、pnpm9.15.9、安装、单测与 Chromium 安装成功；真实 Playwright 26 passed、1 flaky、1 failed。桌面 `tests/e2e/catalog-search.spec.ts:52` 切换搜索页后找不到“开始比较”链接，重试也失败；镜像 job 按 needs 正确 skipped。源码中 CompareButton 未等 hydration，toggleCompare 可能覆盖 sessionStorage 恢复值，是待独立复现的线索，不能直接认定根因。未改业务代码、删测试或把跳过发布记为成功；冷热两次完整 workflow 尚未完成。
- **最终缓存修正复验**：Put Blob 替换旧 blocks 的磁盘清理/计数回归通过（`cache-replacement.log`）；最终产品代码的独立 BuildKit 专项 PASS（702.191 秒，`buildcache-last.log`），包括冷热、重启、失败和取消。该次发现取消触发所依赖的 Buildx 日志可能延迟刷新，测试现改为观察本 job 独立 builder 中的真实 RUN 进程，避免日志时序影响。最终专项 PASS（339.990 秒，场景 216.29 秒；`buildcache-process-signal.log`），冷/热运行 `f48636c67969f3a87b48c780` / `824845023363eeaa7a177b3e`，失败 `63559e864603e4e4cea159c4`、取消 `c6c7b4c1d5714a3e2081e37e`；日志/ACK 本身继续由独立日志场景验证。最终 integration 编译与 lint（0 issues）通过。
- **组合全量结果**：`testcontainers-combined-final.log` 用时 2138.808 秒，26 个必选产品叶子场景均通过，但命令整体 FAIL（上述可选 platform-web 业务 E2E）。包括实际 BuildKit/GitOps/Flux、低水位、取消/恢复、日志、原生 Go/Node、Web 与认证；不能把这个命令报告成全量 PASS。默认 `make test-integration` 独立完整命令 PASS（1763.748 秒，`testcontainers-product-final.log`）：26 个必选叶子场景通过，两项需私有源码目录的可选业务测试显式 skip。真实 Go/Node 工具链 71.61 秒，集群 Web 4 项 27.1 秒、认证浏览器 1 项 8.3 秒，保留清理通过。该全量命令在最后的 Put Blob 旧分块清理修正前已启动；修正后的最终代码另经上述 make verify、缓存回归和 BuildKit 专项验证，最终取消测试改进也经专项验证，不将其称为重新执行全部场景。
- 本批证据和工作区修改前快照：`/Users/guo/.config/forgelet/stage106c-20261026/`；未提交/推送任何仓库，未部署 homelab 或写真实 GHCR/业务 registry。

## 上批：10.6b 公共 Action 引用与原始业务 workflow

- **实现**：纯 workflow 编译器接受公共 tag/branch/full SHA 的合法语法；控制面在新 act 运行保存前解析精确引用与远程 Composite 依赖，保存 Action.SHA / ActionPins。默认从 GitHub Git 归档的 global PAX commit 标识固定 SHA，再读取该 SHA 的 metadata；精确 tag 优先于 branch，避免匿名 REST core 配额。可选受控 REST 源保留 annotated tag 解引用。重跑、重复 delivery 与恢复沿用已保存值；旧原生版本限制和无锁旧计划恢复保留。不新增依赖、常驻服务或数据库迁移。
- **运行上下文修正**：原 metadata-action 的 repoData 调用暴露了 provider 地址未传入 job 的问题；新计划保存既有 github_api_url，并传入 act/native 的 github.api_url 与 GITHUB_API_URL。重跑沿用原地址；公共 Action 源解析仍无账号 token，不与 job API 凭据混用。
- **单测与进程内集成**：最终 `verify-accepted.log` 的 make verify 通过：构建、Go race/HTTP/SQLite、lint/generate、35 Vitest、14 Chromium（30.7 秒）。覆盖 mutable tag 更新、新运行刷新而重跑/重启/重复请求不漂移、远程 Composite/循环/子目录、上下文取消、非法 metadata/源地址、临时限流返回 503 与事件退避、不保存半份计划和首次运行只解析一次。追加的归档 404/限流/中断回归另经 action 包 race 验证通过；workflow 包覆盖率 88.1%。
- **原始业务 Testcontainers 验收已通过**：一次完整专项命令 PASS（728.470 秒；业务场景 615.60 秒）。steam-platform-server 固定提交 `e37944b787fc89cc4e96c327e377dab09a09a940` 的 check.yml 两次、steam-admin-web 固定提交 `40140fc9e3281467d4199586f2f5f988fad0731f` 的 ci.yml 两次和 image.yml 一次，共 5 个运行、28 个原始主步骤全部成功。Go/npm 均验证 cache-hit=false → true；3 份 YAML、源码与 Dockerfile 保留原字节。
- **原始运行记录**：Go 冷/热为 `c3db1faed139aaec5e677a7b` / `0edb0235ce88c995e30df60f`；Node 冷/热为 `4fb0647e58c360c8f5c07025` / `5536a4c237a004f2692bf1ee`；image 为 `c2bffa8dcc2166d7cc715c4e`。实际执行原版 checkout、setup-go、setup-node、login、metadata、build-push；其中 setup-node@v4 固定到 `49933ea5288caeca8642d1e84afbd3f7d6820020`。临时 registry 的 manifest 与 Action 输出相同：`sha256:b102ce41a284135eb66c4d45b4c569ff772d169ed4ac35c8ad37262ab26abdda`。
- **全量回归**：最终 `make test-integration` 一次完整命令 PASS（1344.762 秒，`testcontainers-accepted.log`），25 个既有叶子场景全部通过。包括真实 BuildKit/GitOps/Flux、重启恢复/取消/身份隔离、低水位、Unicode 日志 ACK、act 缓存/运行时（217.45 秒）、matrix/并发组、真实 Go/Node 和保留清理；集群 Web 4 项（27.7 秒）及认证 1 项（8.0 秒）通过。默认命令未设置业务目录，显式 skip 可选原业务场景；该场景已由上述单独的最终 5 次运行验证。追加测试后的最终 lint 也通过（lint-last.log）。
- **实验中发现的问题**：修正测试引擎 ctr 入口、重复 insecure-registry 配置、内层 registry 域名路由/TLS 与 API fixture 的 token scheme；随后真实源解析遇到 REST 匿名限流，改用 Git 归档 commit 标识并加回归。初轮失败、仅 image 专项和最终 5 次运行分别保存，只有最终命令计入完整业务验收。
- **范围**：这是临时 k3s 中的真实执行；源码 checkout 经同 SHA Git 对象镜像，API/发布使用隔离测试替身，公共 Actions 与 Go/npm 依赖真实下载。不携带宿主 gh 凭据，不写真实 GitHub Checks 或业务 registry，不等于账号 push 接入或 homelab 部署。build-push 的 build record 上传仍有 artifact 协议警告，不记为 artifact v4 兼容；现有原始 ci/image 独立触发，没有隐含的跨 workflow 发布门禁或 Flux CD。
- 证据与工作区变更前快照：`/Users/guo/.config/forgelet/stage106b-20261026/`，最终业务证据 `business-final.log`，最终全量 `testcontainers-accepted.log`，最终单测 `verify-accepted.log` / `archive-final-unit.log`。未提交、推送本项目或业务仓库，未部署 homelab。

## 上批：10.6a 业务仓库盘点与后续实施顺序（仅检查和文档）

- **读取范围**：使用当前 gh 登录的 shitamachi 账号，扫描全部 15 个 steam-* 仓库的默认分支固定 SHA；9 个包含 Actions，获取 13 份原始 workflow，以及关联 Dockerfile、go.mod/package.json、Makefile 和 Buf 配置。未执行仓库脚本、触发业务 workflow、提交或推送业务改动。
- **当前代码检查**：临时 Go 探针直接调用当前 `workflow.ValidateFiles`，加载同 SHA 的全部辅助 workflow。13 份中 6 份规划通过、7 份拒绝；另逐条检查 Action 引用。主要拒绝点是 6 个未支持的 tag 别名与 pwsh；源文件、完整 SHA、诊断 JSON 和 GitHub 记录保存在 `/Users/guo/.config/forgelet/steam-inventory-20261026/`。探针已移除。此结果不包含 profile admission、真实步骤或外部发布验证。
- **实际仓库差异**：Go/race/Buf/rg、Node24/npm/pnpm/真实 Playwright、Rust1.97/pwsh/Python3，以及 Buildx/type=gha/双 registry 发布均有真实需求。当前源码未引用远程 reusable、动态 matrix、artifact v4 或 OIDC，暂不优先扩展这些能力。
- **业务问题已重新核对**：steam-tasks 默认分支仍是 `8265ad9772c5`；GitHub run `39965363438` 失败于 `steam-proto-go/priceregion` 缺包，v0.6.0 的树也没有该目录。Dockerfile 必需的 steam_proto_go context 仍未由 image workflow 提供。steam-api 当前 run `39959378343` 失败于 `TestRedisAdmissionAndParentSnapshotIntegration`，尚未进一步诊断该业务测试的原因，不能归类为 Forgelet 执行失败。SDK steam-proto-go 当前公开，不能把它列为已确认的私有授权阻塞。
- **优先顺序**：先 steam-platform-server（当前 GitHub 同提交 CI 成功）与 steam-admin-web（当前 GitHub 同提交 CI/image 成功），交付通用 Action ref 固定、真实 Go/Node 与镜像发布；再覆盖 Buf、pnpm/Chromium、独立 BuildKit 缓存、GHCR 与 Rust profile；随后逐库接续所需 GitOps/Flux、健康检查与回滚。全部 13 份原 workflow 均无 Flux 部署步骤，镜像发布不等于 CD。详情见 [compatibility.md](compatibility.md) 业务仓库表和 [plan.md](plan.md) 10.6b–10.6e。
- **验证与完成范围**：本批只有 gh 只读盘点、当前编译器探针和文档修改，未修改产品行为，未重跑 make verify、单测/集成或 Testcontainers，未部署 homelab。下文 10.5d 的最终 25 场景 PASS 仍是该实现批次的历史结果，不冒充本批业务验收。

## 上批：10.5d（代码、自动验证与 homelab 全链路完成）

- **公共镜像目录**：管理员将 Docker Hub tag 映射到 runner 同 registry 的固定 SHA256，最多 16 项，拒绝重复别名、未固定的源及其他 credential host。supervisor 自动拉取、登记原名并核对完整 config identity，再启动 worker；失败阻断步骤，无公网回退。Secret 仍只供 supervisor/Kubelet，不进入 engine/内层任务。Docker 引擎也使用镜像 digest，startup probe 检查实际 28.5.1；不增加常驻缓存或共享 Docker data。
- **Zot 实际目录**：按 amd64 原 manifest/blob 同步 PostgreSQL 18-alpine、Ryuk 0.14.0、Go 1.26.4-bookworm、Alpine 3.22、Dockerfile frontend 1.7 与 Docker 28.5.1-dind；在 `zot.k.mygo.rocks/forgelet/mirrors/` 保存固定源。上传采用本机 OCI 暂存后经临时 SSH 隧道写入现有 Zot Service，避免慢速上游流式上传中断；执行仍用正常 HTTPS。没有改动 Zot 服务配置，原 workflow/Dockerfile 镜像名均未修改。
- **日志**：同 step 小写入合并为最多 8 KiB、每 200ms 刷新的块，保留原 seq/SQLite/ACK 协议、1 MiB 待确认上限、大写入背压。首次尝试后内容不可再合并；ACK 丢失以相同字节重试。网络 I/O 不持队列锁，上传串行、等待可取消，避免上传挂起阻塞 job/step 超时；终态前以独立有界 context 排空并上报已确认序号。Unicode 与动态秘密跨块边界保持完整。控制面独立复制 profile 的目录 map，避免调用者修改运行配置。
- **构建**：Dockerfile 分离不随 Go 代码变动的系统工具层，native/act 继续各自交付，单 module 和四个真实二进制不变。`distribution/reference` 仅将已有依赖转为直接使用，负责镜像引用校验；没有新增 registry 客户端 Go 运行时依赖。

| 自动验证 | 最终结果 |
|---|---|
| `make verify` | 通过：真实构建、Go race/进程内集成、lint/generate、35 Vitest、14 Chromium（31.7 秒）；最后格式检查通过 |
| 日志/配置单测 | Unicode/动态脱敏、同 step 合并、ACK 丢失且尾部继续到达、永久上传失败停止代码、上传挂起时本地 job 超时、源/tag identity、目录/版本/credential host 校验与 profile 深拷贝通过 |
| HTTP/SQLite | 真实 executor → HTTP → SQLite 验证连续 ACK、精确文本、脱敏、步骤归属和最终 LastLogSeq，通过 |
| 最终 `make test-integration` | **25 个叶子场景全部通过，1746.332 秒**；一次完整命令 PASS，不用专项结果替代 |
| 新核心 k3s 场景 | 持续 Unicode/脱敏输出时重启控制面，原 Pod UID、完整行计数及顺序、唯一 seq 均保持（最终场景 3.82 秒）；act 场景 207.05 秒，包含私有 registry 自动准备、原名 Docker Action FROM、不可用 mirror 阻断、cache/调用/超时/取消/引擎退出 |
| 既有链路回归 | 真实 BuildKit/GitOps/Flux、故障/回滚、身份隔离、磁盘保护、多任务/并发组、Go/Node、浏览器/认证、保留清理通过 |

首轮 24 场景 23 个通过（1674.686 秒），唯一失败为浏览器点击保存后立即 GET，未等待异步 PUT 完成。
测试改为等待真实 200 响应再检查持久化结果，未放松断言；最终全量已包含修正。
上传锁问题另以挂起请求/秘密尾部/本地超时回归复现和修正，修正后的执行器用于最终全量和部署。

### 10.5d 实际部署与原 workflow

- 最终 server `registry.shitamchi.com/forgelet/server@sha256:99c01b9ace81809850a9f2e418b3869390299fc499c5995b14073da1d3cc2981`；native executor `registry.shitamchi.com/forgelet/executor@sha256:c0783df3e13e4219c79fad964705cfb28edbb8c7acac83463f4885ac917d3e5d`；act executor `zot.k.mygo.rocks/forgelet/executor-act@sha256:68189ab98e304637ca70532c05bdf98618c0b06b3ad44ddc61720b593497fe9e`。升级前已保存 ConfigMap/Deployment/原子 SQLite；会话保留，无 schema 变化。
- 仅提交专用测试应用 README，提交 `7f31a49360bbe55f42d2eff83f107b14775b804a`；workflow、Dockerfile、应用逻辑和 SDK tag 保持原样。run `e73fb60d516157d9c6df5a8f` 的 reliability/call gate/build-push/native deploy 全成功。原版公开 Actions、私有 SDK、Atlas、race、必跑 PostgreSQL 验收、cache-hit=true、BuildKit secret/命名 context 和真实 registry push 通过；Codecov 沿用非阻断策略，不记为外部覆盖率上传成功。
- 两个 act job 各自动准备全部 5 个公共别名，使用新的空引擎，无手工预热。控制面运行中重启，reliability 以原 Pod UID `3a595bff-7bd5-4309-87fe-9942741623bc` 完成，没有重放；Pod 完成后已 GC，以持久记录和重启前快照核对 UID。build-push 保存 109 个已 ACK 块、56,535 bytes；10.5b 同结构流程为 1624 块、51,477 bytes，这是两次实际运行的观察值，不作为性能基线或普遍速度保证。
- 三个本次 push 的 [GitHub Checks](https://github.com/shitamachi/forgelet-e2e-app/commit/7f31a49360bbe55f42d2eff83f107b14775b804a/checks) 均 completed/success。release digest `sha256:8ed01d4b12c9e8235e5e8dd90328c5599c801acf2b8b6405642fb38db60627d0`；delivery `21a38fd52ae5436aec42e4d0e8dbc643`，GitOps `385e2e04ec347150633cec9e963b119097e9203c`，实际 deployed / Flux Ready / Deployment image / HTTP 新 SHA 均相符。
- 回滚记录 `f3cf3c14149ec19cd5a25e09e1482a05`、GitOps `68cddb6cc66b207ffec874bdea05205cdf86c965` 恢复上一 digest `sha256:303ec3408f323cab25ddc01456f95887766829dded75c0707c63517677eccf42`，应用健康；随后记录 `d9cdb2c92af96ce52f91c80daf679c13`、GitOps `dc3a148ddbc3043d62aab4bbd95e125fc2b0244c` 恢复新镜像，最终 deployed / Flux Ready / HTTP SHA=7f31a493。三次观测中任务 id=1 均为 completed、worker=homelab-worker、version=3，内容完全相同；历史被替代的记录转为 superseded。
- 实际取消探针使用旧测试 SHA，避免影响本次三个成功 Checks。`b0e9ae87a6b2a426163eb0da` 在准备/执行交界发出取消，日志显示 step 已开始 sleep，按运行中取消记录，后续命令未执行；`86b879c5ca4a55129d2978d3` 在 runner 拉取阶段取消，尚未准备目录/启动用户 step。两者均 cancelled，原 Pod 与 engine 移除。取消是轮询后的停止，不把请求前快照冒充“用户代码从未启动”。

证据与升级前备份保存在私有目录 `/Users/guo/.config/forgelet/live-20261023/stage10d/`：
`verify-complete.log`、`testcontainers-final.log`、`public-images.json`、`images-release.json`、各 run/分页日志、
GitHub Checks、重启快照、三次 Flux/HTTP/Deployment 快照及取消记录。未修改或运行业务仓库，本项目没有自动提交或推送。

**范围**：这是管理员镜像目录，不是所有 Docker Hub tag 的透明代理；强制拉取/独立 BuildKit 引擎仍需配置源。
归档与版本维护方式见 deployment/compatibility；执行器仍只适用于显式 opt-in 的可信仓库/profile。

收尾复核：forgelet namespace 仅保留一个健康控制面 Pod，执行 Pod 数为 0，forgelet-lab 无 Pod。
停止本轮临时 SSH 隧道，移除本轮 builder、Testcontainers 镜像 tag 和可重建的 OCI 暂存；
用户的 lg-multiarch builder、Zot 镜像/Secret、控制面数据、应用与数据库 PVC 均保留。
最终三个成功 Checks、三次发布/回滚/恢复的 digest/revision/HTTP/任务数据、两次取消及日志秘密扫描均已复核。

## 本批：10.5b 正式单 job worker（已部署，真实链路通过）

- 已接入独立 act worker 子进程、显式 act profile/Pod 自有按需 Docker、Node20/24 分派；控制面继续 SQLite 图调度，原 executor 保留 claim/日志 ACK/control/result 协议。取消由父进程终止 worker 并停止自有引擎容器，避免 stock 的取消后 post 行为；不走有已知 PTY race 的 host backend。
- 已实现 job 本地缓存协议 facade，归档仍进入原控制面 blob 服务，保持仓库/ref/version、配额和保留语义；短期依赖仓库 token 引用由管理员显式配置，按领取身份临时签发，不持久化 token。
- `make verify` 最终一轮已通过：真实构建、Go race/进程内集成、lint/generate、35 Vitest、14 Chromium（31.0 秒）。workflow 单测覆盖率 88.1%；reserveGraph 89.6%、dependencyContext 100%、调用状态处理 88.6%。
- 实际 k3s 的 act 专项最新通过（829.803 秒，act 场景 679.02 秒）：Node20/24/post、Docker Action workspace/outputs、typed workflow_call/inherit/outputs、冷/热缓存、同 Pod UID 重启恢复、真实 exit 7/失败与 always 下游、job 超时、取消后全部引擎清理；新增真实 Git workspace 信任回归。测试日志按游标拼接，检查点输出越过脱敏尾部缓冲，避免匹配命令回显或漏读 post。
- 最终全量回归实际结果：24 个叶子场景中 23 个通过（整轮 1355.210 秒），包含 act（680.45 秒）、工具链（98.21 秒）、真实浏览器、认证和保留清理。唯一未通过项为 GitHub 下载固定 Flux v2.6.4 清单时连接重置，CD 场景中止；为测试夹具添加三次有界重试、4 MiB 限制，永久 HTTP 错误不重试。race 回归通过（2.228 秒），真实 BuildKit/GitOps/Flux 发布、故障、回滚和构建取消专项补跑通过（492.600 秒）。24 个行为场景已跨全量与补跑验证，不能将全量命令写成整体 PASS。
- 较早整轮曾因真实 Node 下载超过 6 分钟 fixture 窗口失败；仅将该下载 fixture 的 job/测试等待改为 12/13 分钟，未改变产品默认 deadline 或测试断言。工具链专项通过（514.473 秒），最终全量中的该项也通过。
- 新增不可变镜像预加载快路：校验 registry manifest SHA 和本地完整 config digest 后复用已加载镜像；任何校验失败回退标准 pull。单测/race/make verify 与真实 Docker Testcontainers 通过（4.111 秒）。不写 Docker 内部元数据，不信任 tag 或未经验证的缓存。
- 权限回归额外发现空 permissions map 被 omitempty 省略，恢复成默认能力；HTTP/SQLite 已复现并修复，保留 null/{} 区别。最终镜像专项和全量中的 act 场景包含无权限 job 不获得 token。
- act v0.2.89 只链接独立 worker；单产品 Go module 保留。go-archive 固定兼容 v0.1.0（v0.2.0 移除 act 所用弃用别名，上游 diff 已核对）；完整产品和 Testcontainers 一起验证，待上游迁移后移除此兼容 pin。

### 10.5b 实际 homelab 验证

- 正式镜像固定为 server `sha256:c362fd59b22ed212c28ee67f72fdb42c8fbdc0a7151c101c773e0c88549db312`、native executor `sha256:3d204029bf622689f4e190c29a69c929370c5e1e451b05c84ed65019d8767434`、act executor `sha256:480bc4a1aa5ff07662b83884290f3957ded3cc35dd1336bcc522f981f96db33a`，对应 `registry.shitamchi.com/forgelet/{server,executor,executor-act}`。单控制面位于 node3，act 任务在 node1 按需运行。
- 只在三个专用测试仓库操作，未修改/运行业务仓库。启用测试应用原 `image.yml` 的 push 规则，调用 reliability，再通过 needs.digest 接续 native `forgelet/deploy@v1`；GitHub 原生 Actions 仍关闭。registry secrets 由原加密设置服务保存，依赖 SDK token 按管理员的单仓库引用临时签发。
- 成功源码 `6777baadefac3574ed1899a68a586f556877fc8a`，run `77f821bf3dcf0c8514ad5d19`。原版 checkout/setup-go/Codecov/login/metadata/build-push 均实际执行；私有模块校验、vet/build、Atlas、race、必跑 PostgreSQL Testcontainers（3.45 秒）、私有 SDK v0.1.0 checkout、BuildKit secret 和命名 context 通过。Codecov 有网络/无上传 token 警告，非阻断，未计为上传成功。
- 运行中实际重启控制面，reliability Pod UID `01070288-51b1-4bba-9b85-b675d67f9832` 保持不变，executor 重启数为 0；原任务继续完成。三个实际 [GitHub Checks](https://github.com/shitamachi/forgelet-e2e-app/commit/6777baadefac3574ed1899a68a586f556877fc8a/checks) 均 completed/success。
- 构建 digest `sha256:303ec3408f323cab25ddc01456f95887766829dded75c0707c63517677eccf42`；delivery `6426676552d79ab2ded88852b57acbb0` 为 deployed；产品提交 GitOps `d17859cf10454486557072ae0d2517ae1a7b5c2f`，Flux Ready/Healthy=True、实际 Deployment digest 相符。HTTP 返回 healthy=true / production-like / 上述源码 SHA；原任务 id=1 仍为 completed、worker=homelab-worker、version=3。没有 operator 传递构建 digest 或代替产品提交 GitOps。
- 实际调用原 rollback API：记录 `45854256cbc6688f73381f6d83d1a539`、GitOps `2f75f7993fbe61ce9cf2e633b9ee8d3f910b62ce`，恢复前一个 v2 digest，deployed / Flux Ready / HTTP healthy。回滚 commit 只修改 `apps/demo/kustomization.yaml` 的一行 digest。随后回滚该回滚记录以恢复新版：记录 `c4f4bd6795a671fff96325651b770af4`、GitOps `3df5af133477d61efb886ccbb88a1a50927f81c2`，最终 deployed、应用为本次源码 SHA。三次发布/回滚/恢复均核对实际 Deployment digest，任务 id=1 内容完全相同；原发布记录随后为 superseded，历史快照保留。
- 环境准备边界：节点到 Docker Hub 曾返回 EOF，私有 runner 镜像冷拉取也较慢。本轮 operator 向相应 job 自有引擎预加载了相同版本的 runner/PostgreSQL/Ryuk/Go/Alpine/Dockerfile 镜像，保留了日志；没有共享 Docker data、跳过步骤或以预建应用镜像替代构建。细粒度日志逐条 ACK 也使终态可见性延迟；镜像分发和日志批量效率留待后续优化，本批不宣称无预热冷启动已优化。
- 失败记录保留：`7763c989c7a653be86c55a75` 在冷拉取中 interrupted；`45002450931a28b84b98bfcc` timed_out；`e6a53245d04200cd208672e5` 在 Go VCS 状态检查失败，修复精确 workspace Git 信任；`d3bb4a8e78c71e1f4cff3707` 在 Docker Hub 拉取 PostgreSQL 时 EOF。各次构建/发布均被依赖门禁阻断，没有错误交付。

证据保存于本机私有目录 `/Users/guo/.config/forgelet/live-20261023/stage10b/`：最终 `verify-release-final.log`、`testcontainers-complete-final.log`、`testcontainers-flux-retry-final.log`、`testcontainers-git-workspace-act-final.log`、`testcontainers-preloaded-image-final.log`，以及 run/日志/Checks/Flux/HTTP/重启快照。升级前的 patch、未跟踪文件、原子 SQLite、PVC/config/Deployment 备份均保留；本项目未自动提交或推送。

收尾：forgelet namespace 仅一个控制面 Pod，执行 Pod 数为 0，forgelet-lab 也无 Pod；临时 Testcontainers 容器全部清理。删除本轮 18 个本机 integration 镜像 tag、私有 builder 和可重建的镜像归档/节点临时脚本，停止预热 watcher 与 Zot 端口转发，保留原 `lg-multiarch` builder。未改变 Zot 配置、用户业务部署或数据库 PVC。最终作业日志未发现实际 registry 密码或 GitHub token 模式泄露。

### 后续配置：Zot 内网执行镜像（2026-10-26）

- owner 提供现有 `forgelet/zot-registry`（kubernetes.io/dockerconfigjson）；实际认证 `https://zot.k.mygo.rocks/v2/` 返回 200。未读取 README 中的密码，也未回显凭据。
- 将已验证 act 镜像原样同步到 `zot.k.mygo.rocks/forgelet/executor-act`，manifest digest 仍为 `sha256:480bc4a1aa5ff07662b83884290f3957ded3cc35dd1336bcc522f981f96db33a`。只修改 `ubuntu-latest` profile 的 image 和 act.registry_secret 为该镜像及 `zot-registry`，重启原控制面；server/native 镜像、应用构建 registry 和 GitOps 目标保持原配置。配置与数据库先备份。
- HTTPS 入口的大层上传曾返回 404 upload unknown / 503 reset；最终通过临时 Kubernetes 端口转发直接同步到 Zot Service，完成后关闭转发。执行器仍使用正常 HTTPS/证书验证，无 insecure registry、Zot 服务配置变更或额外常驻服务。
- 实际手动探针 run `ffb52f11c898aa4a4426afa4` 成功：新 Pod、自有空 Docker data，无手工镜像预热，自动从 Zot 拉取 runner，运行 Docker 28.5.1、真实 Node20.20.0/24.14.0。内层任务确认不可读取 registry config、workload token 和 Kubernetes token，空 permissions 下无 GITHUB_TOKEN；日志包含 ZOT_COLD_PULL_OK，未发现 Zot 密码或 auth 值泄露。节点 containerd 已缓存相同 digest 的层，主 Pod 拉取引用为 261ms；这不代表节点全冷启动耗时，内层空引擎拉取确实执行。
- 本次只有部署配置/相同镜像分发和实际探针，没有修改产品代码，也未重复 make verify 或 Testcontainers。此前 CI/CD 发布与回滚记录仍有效；workflow 自行拉取的 Docker Hub 镜像未切换到 Zot，日志逐条 ACK 的效率也尚未改变，10.5d 保持未完成。

本批证据与配置备份位于私有目录 `/Users/guo/.config/forgelet/live-20261023/zot-20261026/`。后续升级 act 镜像时须先同步新 digest 到 Zot，再更新 profile；原 registry 镜像保留可用于配置回退。

## 上批：10.5c 生产形态测试应用与实际 homelab 实验

按 owner 最新要求，不再用现有业务仓库试验。本轮只修改、提交并推送三个已有专用测试仓库；forgelet 工作区保留未提交变更，没有提交或推送本项目，也没有升级线上控制面。

- **应用与私有依赖**：`forgelet-e2e-app` 当前固定实验提交 `1941631595363a2e2c67e9baf1d1c3ee09008168`。Go/PostgreSQL 任务 API 包含幂等创建、请求冲突、乐观锁领取、归属校验、完成和持久化；迁移有事务、版本记录和 advisory lock。`forgelet-onboarding-e2e` 新增 contracts SDK，提交 `67ce93e`、发布专用 `v0.1.0`；20 个并发领取者只能有一个成功，迁移重入、重新连接和严格 HTTP 输入均有测试。未修改业务 SDK 或业务 tag。
- **接近实际的 workflow**：ci/image → reliability，typed inputs、secrets inherit、step/job/workflow outputs；原版 checkout@v4、setup-go@v5、Codecov@v4、login@v3、metadata@v5、build-push@v6。实际执行私有模块下载/校验、vet/build/race、Atlas、PostgreSQL Testcontainers、私有 SDK checkout、BuildKit secret/命名 context、真实 GitHub API 与 registry push。公开 Actions 固定 SHA，版本见 `test/actkernel/actions.json`。Codecov GPG 签名验证在最终 profile 通过；未配置该私有仓库上传 token，不能记为覆盖率上传成功。
- **先部署再实验**：`forgelet-e2e-gitops` 提交 `d8dc972` 增加应用迁移 initContainer、PostgreSQL Deployment/Service；数据库 Secret 和 1 GiB PVC 独立创建。先以基线 digest `sha256:da919d55470f4d87c72a1b710d1641442ed27b0dced1b73da7a864d5d911e5d9` 部署健康任务 API，再开始新内核 workflow。数据库属于被测应用，控制面仍是 SQLite。真实创建/重复请求/领取/完成任务 id=1；数据库 Pod 重启后仍为 completed、version=3。
- **真实运行与缓存**：修正事件输入后，`clean-ci-v2` 的 setup-go cache-hit=false、必跑 PostgreSQL 步骤通过；`verified-image` 在新 job 目录实际恢复 cache-hit=true，`TestPostgresAcceptance` 通过（47.03 秒，整步 51.29 秒），两个 workflow job 成功、SDK output=v0.1.0。源码和 SDK 分别使用只读单仓库 installation token，operator session/App 私钥/Kube 凭据不进入 CI。
- **失败与取消**：`ci-failure` 确实执行注入失败点，reliability=failure，构建未执行、无 digest，实际调用发布工具被拒绝；不把 stock 引擎留下的空 job 结果冒充 skipped。取消探针记录运行中 Pod/engine，foreground 删除后 Pod 数为 0，同名凭据 Secret 删除。所有最终 CI Pod 均确认 engine 已退出，采集结果后清理 Job/Secret。
- **发现并修复的实验问题**：vfs 超过 12 GiB emptyDir 被驱逐，改 overlay2；初始 dispatch 把 boolean 直接放进 event 导致条件步骤跳过，改为事件字符串并增加必跑步骤验收和回归测试。初始 `cold-overlay` 的镜像成功不计为完整 PostgreSQL 验收；上述 v2 运行才计入。补齐 GPG；执行镜像分开 apt 层，采用 gzip 通过 registry 入口，最终验证 profile 为 `sha256:39211b7e2e1946e5afe06eb35c7b92b03bfa3ccc5645f3711065a11887df4e18`，保留 `production-like-20261025-verified` tag。失败、取消和准备日志保留，不混称全部尝试都成功。

| 验证 | 本轮结果 |
|---|---|
| 产品 `make verify` | 最终通过：真实构建、Go race/进程内集成、lint/generate、35 Vitest、14 Chromium（31.3 秒） |
| `make test-kernels` | 最终通过，319.571 秒；16 个 k3s 叶子探针（含既有 3 项缺口观测）+ 新 Docker backend race Testcontainers（29.62 秒），两个候选各 9 项行为测试；私有业务探针明确 SKIP |
| 应用单测/集成 | SDK race、应用 HTTP/领域 race、真实 PostgreSQL Testcontainers 通过；本机应用最终整包 9.624 秒；线上另实际运行必跑数据库验收 |
| operator 工具 | 8 个行为测试通过：事件类型、条件误跳过、发布门禁、被驱逐记录、凭据范围、私有文件权限、取消归属 |
| 全量产品 k3s 23 场景 | 本轮未重复；上批最终 1072.166 秒记录保留，不能混称本轮再次通过 |

实际发布记录：

| 阶段 | 结果与证据 |
|---|---|
| 正常发布 v2 | CI digest `sha256:3c5780c83251125b2f453ada865d38ed510b50d274c1f81b0e2fe0c2dd70b188`；CD run `23caa78a929660316af4b2f6`，delivery `20ac3c2247f6d31c442c9b3994473983`，GitOps `d69c4c6834a009980c2c5319a378c10c596757fd`；deployed、HTTP healthy/version/SHA/digest 相符，任务 id=1 保留 |
| 故障发布 | digest `sha256:44e974af332ef29ac65321b8411db705796fcaa383b7cbedc8b7bd40f9136321`；CD run `f1f7c1b19ac0b3e2a33e89cf`；CI 成功，应用 readiness 故意失败；Flux Ready=False/HealthCheckFailed，delivery 保持 delivered，坏 Pod 不进入 Ready endpoints，旧 v2 继续服务，任务数据不变 |
| 回滚 | 原 rollback API record `580da273b9d01a4af3c0c9fb76dc3465` 恢复前一个 v2 digest；GitOps `475d734e933795760094e92e9ef1c549cf5dd4bb`；deployed、Flux Ready=True、HTTP healthy/version/SHA/digest 相符，坏 Pod 消失，原任务仍为 completed/version=3 |

证据保存在本机私有目录 `/Users/guo/.config/forgelet/live-20261023/production-like/`：`forgelet-verify-final.log`、`kernels-final.log`、`app-tests-final.log`、`operator-tests-final.log`、各轮脱敏日志/结果，以及 `verified-image-live.json`、`database-restart-http.json`、`unhealthy-image-live.json`、`rollback-live.json`、`cancel-probe-cancel.json`。顶层证据/凭据文件权限 0600、私有根目录 0700，不提交凭据或原始请求 Secret。

收尾确认：`forgelet-lab` 无 Pod、无实验 Job，仅保留 registry Secret 与单个 5 GiB local-path cache PVC；所有短时请求 Secret 已删除。本机只移除本次 `forgelet-lab-20261025` builder 和测试镜像，原 `lg-multiarch` builder 保留；临时端口转发停止。被测应用/PostgreSQL 保持健康，数据库 PVC/Secret 保留供后续使用，没有空闲 Docker 引擎。

**边界**：这是独立 homelab sandbox 的完整 workflow 实验，再由 operator 把固定 SHA/digest 送入现有手动 homelab workflow → GitOps → Flux。产品 allowlist 仅保留该手动 CD 路径，GitHub 原生 Actions 继续关闭；产品自动 push 调度、claim/result/日志协议与新内核整合仍属 10.5b，不能称为已接管。执行器是 privileged/rootful Docker Exec 实验配置，无宿主 socket/hostPath/Kube token；没有宣称 stock host PTY race 修复或生产隔离完成。工具与重现方法见 [test/productionlike](../test/productionlike/README.md)。

## 上批：10.5a 执行内核对比（历史，未生产接入）

- **代码与选型**：新增 `test/actkernel` / `make test-kernels`，分别构建固定 nektos/act v0.2.89、Gitea act v0.262.0；依赖 mod/sum 隔离在临时模块，产品 go.mod 未引入这两个执行库。用导出的单 RunContext、stdin JSON/结果、job logger 和 ActionCache 做窄接入，验证单 job 选择、外部 needs 快照、outputs、skipped 与秘密边界。**优先上游 act**：Gitea 的平台特化导致额外 GitHub API/结果适配，详细取舍见 architecture。
- **真实公开 Actions / 按需形态**：两者都验证 Node/Composite/post、失败清理、取消、workflow_call/typed inputs/inherit/outputs、实际缓存冷→热命中和 Docker Action。上游 act 跑完真实 login@v3 → metadata@v5 → build-push@v6 → BuildKit secret/命名 context → Pod 内临时 Registry push → pull/run。四个公开 Action 固定 SHA，源码归档通过库现有 ActionCache 接口提供，未改脚本。metadata 通过带 token 校验的只读 GitHub HTTP fixture；这不是实际 GitHub token/CD 成功。
- **明确复现的兼容缺口**：Gitea withGithubEnv 强制把 GITHUB_API_URL 写成 instance + `/api/v1`，使真实 metadata-action 调错端点失败；已改为确定性的 `build-push_github_api_gap` 负向回归，不能称 Gitea 构建通过。两者完整 workflow 模式遇子 workflow 失败都会提前结束，后续 always job 未执行；保留 forgelet 的 SQLite 图/调度，不委托完整 workflow。Gitea disabled/父调用还可能留下空结果，probe 显式转换，禁止发布未求值 outputs。
- **单测与竞争检查**：两套候选各 **9 个行为叶子用例**通过；输入拒绝与日志边界另跑 race 通过，覆盖并发/分片脱敏、固定 Action 归档路径/前缀、needs 输出和失败跳过、不重跑依赖、取消。**两套 stock host 的完整 race 均失败**，定位 PTY AutoStop 读写竞争；原失败日志保留，未打补丁或关闭检查后宣称 stock host 无竞争。生产接入前还须修复/替换该路径、保持严格 Node runtime 与现有可靠取消/日志协议。
- **新 Testcontainers**：临时 k3s 的 **16 个叶子探针完成，TestKernelPods 184.98 秒**；连同候选单测整个命令 **196.192 秒通过**。其中两项完整 workflow always 与一项 Gitea GitHub API 是明确的缺口观测，其余为行为回归，不能将 16 项写成两套库全面兼容。Docker 只对相关 Pod 添加 native sidecar，数据/socket/cache/workspace 都是本 Pod 的 emptyDir，无宿主 socket、hostPath 或 Kube token；测试确认主任务完成时 engine 已退出。PoC 是 privileged/rootful/vfs，**不是生产/rootless 隔离完成**，普通 job 无引擎，未增加常驻服务。
- **真实业务运行（失败，不记为通过）**：使用 steam-tasks 提交 `8265ad9772c5c92d3724a0372f17c31a4a8e498d` 的干净 archive，并校验 ci/image/reliability 三份原文件一致，运行原 ci → reliability；Linux amd64 匹配 Atlas 下载架构。两者实际完成 setup-go@v5（版本文件 → Go 1.26.4 / cache restore）、私有依赖下载与 go mod verify，随后报 `no required module provides package github.com/shitamachi/steam-proto-go/priceregion`。本地只读核对也证实 SDK v0.6.0 无该目录、当前 SDK 提交有。没有用本机 SDK 替换固定依赖，没有删步骤；Atlas、业务 race/Codecov 与 image push 尚未执行成功。另确认原 image workflow 未传 Dockerfile 必需的 steam_proto_go 命名 context，后续需业务仓库明确修正。
- **产品回归**：本轮 `make verify` 通过（构建、Go race/进程内集成、lint/generate、35 Vitest、14 Chromium）；新增工具最终另跑 race/lint 0 issues 和候选单测。现有全量临时 k3s **23 个叶子场景通过，1072.166 秒**，包括调用、取消/重启/磁盘、Node/工具链、artifact/cache、BuildKit → GitOps → Flux 发布/回滚、真实浏览器和登录授权；与上面的内核探针分别统计。
- **操作与资源**：没有修改 GitHub 仓库、SDK tag、生产镜像或实际 homelab；没有提交/推送。开发业务探针临时使用本机已登录账号读取私有依赖，不代表产品最小权限 job token 已接入；临时凭据文件已删除，容器/临时集群全部清理，公开测试镜像在收尾清理。在线产品兼容范围不变。

证据：`/tmp/forgelet-kernel-comparison-final.log`、`/tmp/forgelet-kernel-candidate-unit-final.log`、
`/tmp/forgelet-kernel-product-testcontainers.log`、`/tmp/forgelet-kernel-verify-final.log`；
真实业务失败为 `/tmp/forgelet-kernel-evidence/{upstream,gitea}-steam-ci.log` 与 `/tmp/forgelet-kernel-business.log`；
stock host race 为 `/tmp/forgelet-kernel-{upstream,gitea}-native-final.log`。
早期镜像准备、默认 Git 克隆超时、API 地址及测试 fixture 修正前的失败保留在其他 kernel 日志，不计为最终通过。

## 上批：阶段 10 第一批（代码与自动验证完成，未部署 homelab）

- **解析与表达式**：固定 actionlint v1.7.12 和其 YAML v4.0.0-rc.3，workflow 使用标准语法前端与有界 lowering；系统配置仍用 YAML v3。删除旧手写表达式 parser，以固定 act v0.2.89 的 MIT evaluator 源码作局部适配，保留 LICENSE/NOTICE。移除 act runner/model/Git/Docker 依赖与隐式文件访问，控制面仍为 Go；修正递归字符串转数字、null 比较、比较优先级、JSON 数组索引、format 大小/非法占位符和状态函数语义。增加事件对象、索引、对象过滤与格式化 JSON；仍保留上下文和大小限制。
- **可复用 workflow**：从一次固定提交快照读取同仓库 `./.github/workflows/*.yml/.yaml`，即使辅助 workflow 未被选为顶层触发入口也可被调用。持久化 call_gate → 子 job → call_result；支持嵌套、循环/深度限制、typed inputs/default/required、普通字符串模板、needs 完成后的参数求值、workflow outputs → needs。实际 job 继续使用独立 Pod 和既有 matrix/全局并发；控制节点不占执行额度、不创建 Pod。gate 保留原始触发 inputs，解析出的调用参数单独保存，避免重跑丢失原始参数。
- **权限与秘密**：支持 contents read/none 的受限声明，调用不能提权；不自动生成 GITHUB_TOKEN。支持显式 `secrets.NAME` 引用映射及 inherit，未传递时为空作用域，嵌套不能恢复已隐藏的 root secret。required 在 admission/rerun 检查配置名称，值仍按执行身份解密领取并脱敏，不持久化明文。
- **实际业务样本**：收录 steam-tasks 固定提交 8265ad9772c5c92d3724a0372f17c31a4a8e498d 的三份原始 workflow。标准解析通过，产品检查会给出 setup-go@v5/docker Actions 等真实执行能力阻断。没有删减业务步骤，也没有宣称整个应用 CI/image workflow 已成功运行。
- **本批边界**：远程 reusable ref、调用 job 的 matrix/concurrency、被调用 workflow 的 concurrency、依赖运行期 inputs 的提前执行设置、dynamic matrix、隐式 token/cache 与更多 Actions 后续实现，当前明确诊断。调用内部静态 matrix 已接入逻辑 job 聚合；新 API `workflow_files` 仅用于管理员提供的源码快照，GitHub 正常接入自动加载辅助文件。
- **修正真实回归发现的问题**：领取后、获取凭据前收到取消时，凭据接口继续拒绝发放，执行器通过原 UID 的 control 状态确认取消并正确上报 cancelled；不能把未确认的权限错误伪装成取消。补齐确定性单测、真实 HTTP/SQLite/执行器集成与真实 Pod 回归。参数求值用 AST 判断 needs/inputs 依赖（包含括号、整对象和动态索引），不再猜测表达式文本；禁止占位值决定早期 profile/name。没有 job output 时 workflow output 返回空值。
- **自动测试**：最终 `make verify` 通过（真实构建、race 单测/进程内集成、lint/generate、35 个 Vitest、14 组 Chromium）。workflow 覆盖率 **88.2%**；调度核心 reserveGraph **89.6%**、dependencyContext **100%**、调用状态处理 **88.6%**；storage 全包 **77.6%**，不将其混称为核心覆盖率。
- **Testcontainers**：全量临时 k3s **23 个叶子场景通过，1117.652 秒**，含两个新增调用场景、既有 needs/matrix/COE/fail-fast、70 秒停机恢复、磁盘保护、真实 Node/Composite/setup 工具链、artifact/cache、BuildKit → GitOps → Flux 发布/回滚、4 组真实工作台浏览器与登录授权回归。全量启动后补充的整对象早期设置诊断，另用最新代码/镜像专项 **2 场景通过，217.507 秒**，包含真实 API 拒绝该输入、嵌套调用、secret 脱敏、outputs、同 UID 重启恢复、rerun 参数保留、取消、失败/跳过与无 Pod 控制节点。
- **测试准备与重现**：早期冷构建/外网镜像拉取导致的准备失败没有计为通过；曾暴露取消竞态和未完成 builder 占用并发的连带失败，均在最终回归重验。提供可选 FORGELET_TEST_GOPROXY / FORGELET_TEST_DEBIAN_MIRROR；本轮 Go 构建用 https://goproxy.cn，Debian 使用官方 HTTPS 源，未关闭 go.sum、校验数据库、CA 或 Debian 签名。FORGELET_TEST_IMAGES 可导入本机缓存的官方 k3s/Registry/BuildKit/Flux 镜像，FORGELET_TEST_KEEP_IMAGE=1 用于调试重试；普通任务仍不使用 Docker。临时集群总 context 40 分钟、Go test 45 分钟，只有集群启动等待放宽至 10 分钟，功能等待/断言保持原值；失败时记录节点/系统 Pod/事件。临时公共依赖缓存代理已停止并清理。

验证日志：`/tmp/forgelet-stage10-verify.log`、`/tmp/forgelet-stage10-testcontainers.log`、`/tmp/forgelet-stage10-calls-testcontainers.log`；覆盖率为 `/tmp/forgelet-stage10-final-coverage.out`。初次全量失败记录保留在 `/tmp/forgelet-stage10-testcontainers-before-fixes.log`，不将旧失败版本的结果当作最终验证。

- **部署与仓库操作**：本批没有修改实际集群、GitHub 仓库、授权或远端提交。沿用 schema v6；新增调用数据在持久化 Plan JSON 内，不需要迁移。

## 阶段 10 前置调研记录（历史）

以下记录为第一批实现前的调研和本机 PoC；本轮产品变更与验证以本页上节为准。目标为完整 GitHub workflow 可运行，尚未运行真实 steam-tasks CI。

- **源码与选型**：首选 actionlint v1.7.12 的 Go Workflow/表达式 AST；表达式优先薄适配 act v0.2.89 pkg/exprparser，执行生命周期借鉴 act host；官方 @actions/workflow-parser/@actions/expressions 0.3.61 作为语义与测试对照。完整 act runner 不接管 SQLite/全局调度，官方 runner 不部署。候选均为 MIT；固定版本与上游限制见 architecture。
- **实际 PoC**：actionlint、act model、官方 parser 都接受 steam-tasks 三份原始 YAML；官方读取同仓库被调用 workflow 成功。act 与官方的 7 个共享表达式例子一致，另验证 act 对事件对象过滤的求值。act 的表达式包与 actionlint v1.7.12 组合通过这些试验；另运行 act pkg/exprparser 上游测试通过（1.418 秒）。不把小样例当作完整兼容证明。
- **执行试验**：act host 在 Docker 地址不存在的情况下跑完独立 fixture 的 workflow_call → Composite → 真实 Node 24/main/post → workflow output → needs 下游；另一个用例失败后跳过普通下游、执行 always 清理。首次 fixture 未 checkout 导致本地 Action 不存在，补齐正常 checkout 后通过；不是修改 steam-tasks 来绕过不支持能力。
- **边界与进度**：生产仍有 permissions/workflow_call/setup-go 等已知阻断；cache/凭据、构建 secret/命名上下文、工具链和 Docker 相关 Actions 运行环境仍需实作。未运行本批 make verify/Testcontainers，未修改 go.mod/产品代码、未部署、未提交或推送；阶段 10 实施顺序已写入 plan，不设审批或基线门禁。

临时试验位于 /tmp/forgelet-workflow-research.TgaxYz，包含各候选的固定依赖、程序与 result.txt，以及 host-runtime.log/host-failure.log。完整设计和来源见 [architecture.md](architecture.md) 阶段 10。

## 本轮：评估并修正外部 Review（阶段 9）

附件评审基于更早的重写版本。开始本轮时工作区干净，#1 COE 错误与 #2 序列化大小限制已经由 089f3d8 / 93d5d42 修复；保留已有实现，同时补上调度时合入 needs 输出后的大小复查：超限在创建 Pod 前明确失败，不能被 COE 吞掉，也不阻塞后续任务。当前保留单 Plan 900 KiB、创建时 run 合计 16 MiB 的限制，并增加真实 executor → HTTP → SQLite 的基础设施失败回归。

- **已实现 #3/#7**：空 public_url 不生成相对详情链接；已存 Check ID 的 GET 404 后按本 App/SHA/external_id 重新查找/创建并 CAS 替换。事件/Checks 持久化重试计数与到期时间，2 秒起指数退避至 5 分钟，连续 12 次后暂停并保留诊断，后续正常项可推进；新增受保护的管理员重试 API 与详情页 Checks 重试入口，不重跑 job。
- **已实现 #4/#5/#6**：运行时永久错误立即 interrupted，临时错误有持久化退避和 12 次预算，释放并发；取消删除失败保留独立预算。Pod grace 改 45 秒、最终 flush 保持 20 秒；修正终止 Pod 的身份校验，允许原 UID 收尾，禁止再 claim/取凭据。控制面中断容忍默认 5 分钟，可按 profile 配置，最大 1 小时。
- **已实现 #8/#9/#10**：rerun 检查仓库启用和当前 profile/BuildKit 能力；同名新 repository ID 返回冲突；Flux spec.path 必须匹配目标目录。
- **其他采纳**：旧零 timeout 计划 deadline 1320 秒、身份比较 JobID、普通步骤过滤内部传输环境变量、缺失/错误加密主密钥阻止启动、运行列表在 SQL 移除执行大字段、token/open/session 请求规则文档对齐。
- **明确暂缓/保留**：run 级共享 event/vars 存储改造、GHE clone 配置、可信代理与登录限速模型后续按实际需要实现；blob 目录未知文件继续 fail-closed。没有新增产品依赖、服务或审批流程。
- **提交与远端**：`32e3916`（添加仓库弹窗默认展示全部仓库、滚动加载）、`4ac1ca4`（阶段 9 可靠性批次，含 schema v6）、`4f626da`（阶段 9 文档）。分支 `chore/homelab-reset-20261023` 已推送 `origin`，`main` 尚未合并。
- **自动验证**：批次记录中的 make verify 已通过：Go 构建/race、HTTP/SQLite、lint 0 issues、generate、TypeScript/格式检查、35 个 Vitest、14 组 Chromium（最终 32.6 秒）；另补的 YAML 时长配置 race 回归通过。全量 Testcontainers **20 个叶子场景通过，1046.235 秒**；真实工作台 Chromium 4 组 48.4 秒、认证 Chromium 1 组 8.0 秒。部署前复核了 `go test -race ./...`、lint 0 issues、`tsc -b`、35 个 Vitest 和 14 组 Chromium；本机 `make verify` 在 Playwright 浏览器安装阶段因沙箱无法写 `~/Library/Caches/ms-playwright` 失败，浏览器测试已单独通过，不把该安装失败计为代码失败。全量测试启动后追加的 needs 大小 guard 使用最新镜像另跑专项，不混称该次全量已包含此新增场景；临时 k3s 新增 70 秒控制面离线后原 UID 恢复、真实 Pod 标签漂移不接管/删除、取消结果收尾断言。schema v5 → v6 迁移与待处理工作保留有独立回归。
- **实际部署**：2026-10-25 部署 server `sha256:fbc91710a659b85b17650f39115472b4ac992de578e01d62f005eaefadaaf885`、executor `sha256:cc230abba6a212797beccf88cb792b2e8c9faaf7ecba6d945961059af786d59c`（linux/amd64）；ConfigMap 2 处 executor digest 已更新。rollout 1/1 Ready、0 restarts。升级前保存 Deployment/ConfigMap 与 v5 SQLite 快照；本地副本上先执行 `PrepareRestore` + `Open` 迁移验证（`user_version=6`、`integrity_check=ok`、16 runs/34 jobs/1 admin），再在生产库启动迁移。部署后 v6 快照为 16 runs/34 jobs/1 admin/8 events、`integrity_check=ok`。旧 stage 8 server/executor digest 分别为 `sha256:fbbd4fd1...`、`sha256:751bd3c6...`；旧程序不能直接打开 v6，回退需使用部署前 v5 快照和原密钥。
- **实际验证**：从集群内访问公网入口，`/healthz` 200；`/api/auth/session` 返回 `mode=session`、`github_enabled=true`；首页为当前嵌入 bundle；匿名 `/api/runs` 401。未用管理员密码登录，未触发新的 GitHub push/manual CI 运行。仓库添加弹窗默认展示全部仓库，首屏 20 条、滚动/按钮加载更多；14 组 Chromium 覆盖默认列表、50 仓库增量加载、搜索过滤和无权限项。

验证日志：`/tmp/forgelet-review-verify-latest.log`、`/tmp/forgelet-review-integration-final.log`、`/tmp/forgelet-review-integration-size.log`；升级/重试行为见 architecture 和 deployment。

## 上批：阶段 8 部署与 review #1/#2 修复（2026-10-25）

- **提交与远端**：`2d808da`（单进程实现）、`9a79c4d`（文档重写）、`089f3d8`（continue-on-error 不再隐藏执行器错误）、`93d5d42`（Plan 大小上限）。分支 `chore/homelab-reset-20261023` 已推送 `origin`；`main` 尚未合并。
- **review 修复**：所有 `Execute` 错误路径现在都携带非空 `Result.Error`，job `continue-on-error` 不再把执行器/协议错误转换为成功；创建和重跑 run 时校验 Plan 序列化大小（单 Plan 900 KiB、单 run 16 MiB），避免创建无法被 executor claim 的任务和 SQLite 无界增长。新增 executor、storage 和 server admission 回归。
- **自动验证**：`go test -race ./...` 通过；`golangci-lint run --build-tags integration` 0 issues；当前前端 `tsc -b` 与 35 个 Vitest 通过。本批未重跑 `make verify`、Playwright 或 Testcontainers；本页第 8 阶段此前的 `make verify`/19 场景结果仍是其记录范围，不混称为本次运行。
- **部署**：server `registry.shitamchi.com/forgelet/server@sha256:fbbd4fd1d3d5579eac306f807f7127829ca6fbc22a57323b37239801939893bf`，executor `registry.shitamchi.com/forgelet/executor@sha256:751bd3c6e346e4e58a4eba1123b57fb336af6fb4885d1da52f1901026ed2c373`，均构建为 linux/amd64。ConfigMap 中 2 处 executor digest 已更新；Deployment server digest 已更新；rollout 1/1 Ready、0 restarts，无遗留执行 Pod。旧 server digest 为 `sha256:27d3bf56eff5aa1320269fd2f5ef91daf49f9c12b6de13a3c3ff0161fc77b75d`，旧 executor 为 `sha256:e571477be78896227359587d6e218452eb5d66e9ea61ffb83b314a274114114f`，部署前 Deployment/ConfigMap 已保存。
- **备份**：部署前保存 Deployment/ConfigMap，并生成带 `restore_required` 标记、`integrity_check=ok` 的 SQLite 快照（640 KiB；16 runs、34 jobs、1 admin）。PVC 上为 `/data/backup-manual-20261024T180905Z.db`，部署后另生成 `/data/backup-manual-post-20261024T183231Z.db`（同样 16/34/1）；本地证据目录 `/tmp/forgelet-deploy-20261024T180612Z/`。没有复制或输出 Secret 明文。
- **实际验证**：从集群内访问公网入口，`/healthz` 返回 200，`/api/auth/session` 返回 `mode=session`、`github_enabled=true`，首页标题与嵌入 bundle 为当前构建；匿名 `/api/runs` 仍返回 401。未用管理员密码登录，未触发新的 GitHub push/manual CI 运行。
- **当时剩余边界（本轮修正见阶段 9）**：review #3–#10（Checks 空 public_url/404、永久 reconciliation 卡住、cancel grace、executor 1 分钟容忍、outbox 重试、rerun 禁用检查、同名新 ID 重绑、Flux path 校验等）尚未修复；GitHub App 授权范围未扩大。

## 上批：修复仓库启用 403 与重写接入页（阶段 8 代码与自动验证）

- **根因**：截图中的仓库管理员权限并未缺失。使用已有加密凭据做只读诊断：`GET /user` 为 200、scopes=`read:user, repo`；`GET /repos/shitamachi/yuki-project` 为 200 且 permissions.admin=true；`GET /user/installations` 明确拒绝独立 OAuth App token。旧实现把 OAuth token 用于 GitHub App 安装授权管理，fixture 却错误返回成功，导致真实新仓库启用时 403。此处是实现与测试假设错误，不能归因于用户权限。
- **代码修复**：移除 OAuth 的安装授权调用；未授权时返回 HTTP 202 `authorization_required`，区分仓库待授权、未安装、暂停和权限更新，附服务端确定的操作链接；用户在 GitHub 确认后返回复核，验证通过再启用。待授权/失败/版本冲突不改变可信配置，不创建运行，不扩大 OAuth/App 范围。
- **页面重写**：主视图只保留已接入仓库，CI 开关、授权和最近运行分别显示；搜索与状态筛选、停用/恢复、检查运行及管理菜单。新增仓库在独立弹窗搜索、选择、确认，每页最多 6 个结果，支持账号筛选和无权限/无结果/请求失败状态；打开弹窗才请求账号目录，不再在主页铺开全部仓库。刷新恢复待授权选择，错误就近显示。
- **当前验证**：make verify 通过，Go race/HTTP/SQLite、35 个 Vitest、13 组 Chromium（最终 29.6 秒），包含旧工作台回归和新增授权等待/复核、刷新、50 仓库分页、无权限与移动布局。发现并修复新弹窗与旧 CSS 同名导致搜索框不可见的问题。全量 Testcontainers **19 个叶子场景通过，1020.446 秒**；工作台真实 Chromium 4 组 26.0 秒，认证真实 Chromium 1 组 8.0 秒，认证/重启专项 86.19 秒。授权前两次复核仍保持待接入；测试中单独模拟用户在 GitHub 确认后，真实 Go → SQLite 保存绑定 → 执行 Pod 成功；改密、session/OAuth 凭据与配置重启、原 Actions/BuildKit/GitOps/Flux/磁盘/清理回归全部通过。测试 OAuth 安装修改接口明确返回 403，外部确认通过仅存在于测试进程的本机桥接完成，产品未增加绕过授权的 API。临时容器和本机预览进程已清理。该代码验证批次当时真实集群尚未更新；实际部署见本轮，不将本机预览或受控 GitHub fixture 计为线上新仓库授权成功。

验证日志：`/tmp/forgelet-repositories-verify-current.log`、`/tmp/forgelet-repositories-k3s.log`；本机预览截图：`/tmp/forgelet-repositories-overview.png`、`/tmp/forgelet-repositories-picker.png`、`/tmp/forgelet-repositories-mobile.png`。本批不新增功能依赖，不自动提交或推送项目 Git。

历史阶段 7 文档中的“OAuth 自动加入 App installation”和其 fixture 成功结论在此撤回；实际阶段 7 上线只验证了已有授权的三个仓库，本批修正 architecture/deployment/plan 的相应承诺。没有添加 PAT、自动授权所有仓库、直接向执行 Pod 下发 OAuth token 或额外常驻服务。

## 上批：管理员账号与 GitHub 登录

- 新安装清单显式 `admin_access: session`。初始化单个 admin，Secret 指定或生成随机密码，bcrypt 哈希、SQLite 会话摘要、Cookie、退出与改密；重启不从 bootstrap 文件重置密码。旧 open/token 显式配置保留兼容，新会话模式不允许旧 admin token 绕过登录。
- 首次关联 GitHub 需要本地管理员会话，后续可以 GitHub 登录；不开放匿名 GitHub 自助注册。OAuth state/PKCE/浏览器和管理员会话绑定，一次性消费；GitHub 不变 ID 防止账号错绑。token 与 refresh token 使用 AES-GCM 加密，浏览器只收到 session Cookie。
- GitHub OAuth 请求 `read:user repo`，列出账号可访问的仓库，按实际管理权限决定可接入项；当时尝试用 OAuth token 将仓库加入 App installation；此调用不受支持，已在阶段 8 移除并改为用户在 GitHub 确认后复核。已有 App 的 webhook、clone 和 Checks 链路继续使用；没有重复创建每仓库 webhook。新账号/组织首次仍需安装 App，组织策略拒绝时给出诊断，不假报接入成功。
- Go 专项 race、构建/lint/generate、21 个 Vitest 和 11 组 Chromium 已通过；首轮浏览器发现登录后 Query 缓存清理导致页面停留在登录页，已修复并加入回归。首次容器回归暴露旧测试对同名仓库两个表格的定位不唯一，已改为明确选择登记表格行；重跑 19 个场景全部通过（951.913 秒）。

### 阶段 7 验证结果与边界

| 层次 | 结果 |
|---|---|
| Go / HTTP / SQLite / race | 初始化幂等、密码哈希/文件权限、session 摘要/数量/到期、跨源拒绝、退出/改密撤销、重启、备份恢复撤销、OAuth state/PKCE/浏览器/管理员会话绑定、回调重放、GitHub ID 防错绑、授权范围不足/重定向拒绝、其余认证验证通过；当时的 OAuth 自动授权/HTTP 304 fixture 不能证明真实 GitHub 支持，该错误假设由阶段 8 撤回 |
| 浏览器 | 21 个 Vitest、11 组 Chromium；首次登录、失败后重试、立即切换、账号/改密/退出、GitHub 用户仓库启用、清理私有查询与不使用 localStorage 保存凭据，原工作台回归通过 |
| 全量 Testcontainers | 19 个场景全部通过，951.913 秒；原工作台 4 组真实 Chromium 27.6 秒，认证 Chromium 1 组 7.8 秒；App 授权后新仓库实际创建执行 Pod，原 Actions/BuildKit/GitOps/Flux/磁盘/保留回归通过 |
| 认证真实 k3s 专项 | 104.19 秒；正确 Cookie 属性、session/加密 GitHub token/绑定重启保留、退出拒绝旧 Cookie、改密撤销另一个会话、再次重启后新密码仍有效而 bootstrap 旧密码被拒、无浏览器 Cookie 的回调与重放被拒，webhook/Pod 身份校验不被登录替代 |
| 实际 GitHub / homelab | 已配置 OAuth App/Secret 并部署 session 模式；真实浏览器关联与 GitHub 再登录、50 个仓库发现、重启保留、真实 push 的两级 CI/Checks/日志/产物通过。详细证据见下文 7.7；不将 fixture 测试计为实际账号验证 |

认证继续内置于一个 Go 控制面与 SQLite/PVC，复用已有 x/crypto；没有新增常驻服务或依赖。新安装清单默认 session，已有显式 open/token 不会升级后被隐式改变。首次 admin 密码为随机值或 Secret 指定，不提供固定默认密码；GitHub Client Secret 和真实授权 token 未写入项目。
部署步骤、凭据/密钥备份和 schema v5 回退边界已更新 deployment/architecture；本批未自动提交或推送 Git。

## 7.7 真实 OAuth App 与 homelab 部署（2026-10-24）

owner 明确授权配置和上线，并确认 `read:user repo` 授权；已在 shitamachi 创建 [Forgelet Homelab OAuth App](https://github.com/settings/applications/3960356)，回调为 `https://forgelet.k.mygo.rocks/api/auth/github/callback`，不启用通配回调或 Device Flow。生成 Secret 的过程中，GitHub 确认页最终返回 404，设置页显示五个 Never used 的 Secret；经 owner 逐项范围确认后全部撤销，重新生成并保留唯一一个。Client Secret 仅保存在本机私有文件及集群 `forgelet-oauth` Secret；GitHub 登录 token 由服务端加密保存，没有写入项目或输出明文。

- **备份和升级**：升级前保存 ConfigMap/Deployment、完整 management version 2，以及 SQLite v4 一致性快照 `backup-ce8e827c9db32251e5b2d3e0008eb3d7.db`；本机副本完整性及 schema=4 检查通过。升级后 v5 快照为 `backup-18c8edbd08cb91c1c6de77eeb2e59e61.db`，完整性、bcrypt、GitHub ID、token 密文与 session 摘要验证通过；旧 server 回退须还原 v4 快照。
- **正式部署**：amd64 server 为 `registry.shitamchi.com/forgelet/server@sha256:27d3bf56eff5aa1320269fd2f5ef91daf49f9c12b6de13a3c3ff0161fc77b75d`，镜像上传重试后成功，远端 digest 与本机 archive 一致。`admin_access: session`，OAuth Secret 只读挂载 server 的 `/auth`；继续使用原加密主密钥，executor digest、并发和磁盘阈值保持原配置。最终 Deployment 1/1 Ready，私有安装清单已同步。
- **部署修复**：首次将 OAuth Secret 命名为现有 `forgelet-auth`，覆盖了该对象声明中的旧键，导致新 Pod `CreateContainerConfigError`。已从原本机私有凭据恢复 `admin-token` / `webhook-secret`，OAuth 改为独立 `forgelet-oauth`；随后启动、重启及真实签名 push 均通过。最终原 Secret 仅保留原两个键，新 Secret 仅保留 OAuth Secret，避免后续配置再次相互覆盖。
- **真实登录**：Edge 使用初始化 admin 登录后关联 GitHub ID `46468521 / shitamachi`；退出立即返回登录页，再点击 GitHub 登录无需管理员密码即可返回 Connections。新匿名 Chromium 只显示登录页；管理 API 匿名和旧 Bearer token 均 401。实际 Set-Cookie 检查 Secure、HttpOnly、SameSite=Lax 和 7 天到期通过；未修改管理员初始密码。
- **仓库与页面运行**：OAuth `/user/repos` 返回 **50 个仓库**，App 仍仅 selected 3 个；页面可搜索账号仓库。用现有 `shitamachi/forgelet-onboarding-e2e` 预检固定 `bde29de9266dfc9812e20efd82a15b7cbf316101`，从已登录页面创建 [e9adf54c82be6880ff446f96](https://forgelet.k.mygo.rocks/runs/e9adf54c82be6880ff446f96)，verify → follow、两个本 App Checks、完整日志和 `onboarding-report` 产物均成功。
- **重启与真实 push**：真实重启控制面后，原 Cookie、GitHub 绑定、加密凭据读取及 50 仓库发现继续有效，完整 management/version 与升级前相同。向专用测试仓库 README 写入 [真实 push 0f50f962](https://github.com/shitamachi/forgelet-onboarding-e2e/commit/0f50f962e64a9ceeef0617b7f99cdaba291a60b2)，签名 webhook 自动创建 [9c9d935f8aa67558297cfdca](https://forgelet.k.mygo.rocks/runs/9c9d935f8aa67558297cfdca)，两级 job、两个 Checks、日志 SHA/标记、下载产物内容均通过。
- **现有 CD 与范围**：既有发布 `5087c75cb5493271b25e301a1e5b0501` 仍 deployed，demo HTTP 返回健康 `v1.10-disk-guard`，磁盘未暂停，最终仅保留控制面 Pod；公网 `/api/runs`、`/api/auth/session` 均 403。本批没有新建发布/回滚或授权其他组织，也没有向 App 新增第四个仓库；当时 fixture 曾错误允许 OAuth token 扩展安装授权；此结论已由阶段 8 诊断撤回，不能当作真实新仓库接入成功。

本批只做正式构建、凭据配置与线上验证，没有修改功能代码；沿用阶段 7 已通过的 make verify / 19 场景 Testcontainers，不重复记为新测试运行。本机私有证据位于 `~/.config/forgelet/live-20261023/auth/`，包含前后数据库、配置、登录与重启状态、运行/Checks/日志/产物和 `final-status.json`。Edge 保留已登录账号页，用户现在可直接使用 GitHub 登录；初始化密码保存在数据 PVC 和本机私有文件，不粘贴到对话。项目未自动提交或推送。

## 上批：GitHub 自助接入第一批

- App JWT 验证本 App、分页读取安装与仓库，metadata-only token；只有完整快照成功才返回，不因失败改变已登记配置。
- `/connections` 提供 GitHub 安装/仓库授权入口、授权后刷新、账号/组织/暂停/权限提示、仓库搜索与逐仓库启用。绑定由后端按 repository ID 权威解析，不依赖用户填写 installation ID 或回调参数。
- 启用后从默认分支解析完整 SHA，逐 workflow 检查兼容语法、profile、触发条件；支持 push、workflow_dispatch 与 inputs。运行重新读取该固定 SHA，创建原有 run/Pod/Checks，网络重试保持幂等。
- 不增加 auth、OAuth、用户、常驻服务或依赖。批量启用、自动 rename 迁移、生命周期 webhook/定期校正及撤权后的排队/凭证清理属于后续批次。
- `make verify` 已通过：Go 构建/race、lint 0 issues、generate、21 个 Vitest、10 组 Chromium；workflow 覆盖率仍为 90.3%。新增 Go 测试覆盖分页、metadata scope、错误 App/仓库/重复列表、部分失败、权限/撤权、固定 SHA、幂等和 SQLite 重启。
- 已用新增 adapter 实际读取本 App，权威目录包含原有两仓库和新建私有 `shitamachi/forgelet-onboarding-e2e`（ID 1431908513）；保持 Selected repositories，仅新增该仓库。真实 App 权限未增加，测试仓库的原生 GitHub Actions 已关闭。
- homelab 部署前已保存 ConfigMap/Deployment 和 SQLite `backup-e0b934494134169cca1243fa6246de66.db`；原应用 `v1.10-disk-guard / healthy=true`。全量 Testcontainers 已通过 18 个场景，1061.235 秒；4 组真实 Chromium 用例 26.6 秒，新向导通过真实 Go/SQLite 创建执行 Pod。镜像上传后按 digest 部署，实际页面与真实 push 结果如下。

### homelab 实际部署与第三仓库验证

- **部署**：正式 amd64 server 固定为 `registry.shitamchi.com/forgelet/server@sha256:e1b79f1d75c361ec2daf8c40ba95c26526c671c485f547160d23c9e6ebd0752f`；Deployment 1/1 Ready，私有安装清单已同步。executor 保持原 digest，本批没有改变执行器。Recreate 切换后首次入口探测短暂 503，等待 ingress 更新后恢复 200。
- **接入页面**：[仓库接入](https://forgelet.k.mygo.rocks/connections) 使用匿名新浏览器验证；实际显示 App 安装和三个 selected 授权仓库。通过页面启用 `shitamachi/forgelet-onboarding-e2e`，后端绑定 repository ID `1431908513` / installation `174462839`；没有手填 installation。随后为原 `forgelet-e2e-app` 补齐稳定 ID 绑定，management 当前 version 2；`forgelet-e2e-gitops` 没有启用 CI，原 target 保留。
- **真实首跑**：[commit 9c52d616](https://github.com/shitamachi/forgelet-onboarding-e2e/commit/9c52d616e160a98a55a589bf6fb310504c273790) 经默认分支预检，点击页面运行生成 [ea9ca03ecafcc71dc6d1d82d](https://forgelet.k.mygo.rocks/runs/ea9ca03ecafcc71dc6d1d82d)。实际 checkout 私有仓库，verify → follow 两级 needs 全 success，两个本 App GitHub Checks 均 completed/success；完整日志包含固定 SHA 与两级标记，下载 `onboarding-report` 后核对 report.txt 中的 SHA。
- **重启与自动事件**：首跑完成后真实重启 Deployment，完整 management 文档/version/仓库 ID 绑定保持一致，匿名入口恢复。随后通过 GitHub 写入测试 README 产生 [真实 push bde29de9](https://github.com/shitamachi/forgelet-onboarding-e2e/commit/bde29de9266dfc9812e20efd82a15b7cbf316101)，签名 webhook 自动创建 [c5189386a3b6085ac95a7baf](https://forgelet.k.mygo.rocks/runs/c5189386a3b6085ac95a7baf)，两级任务、两个 GitHub Checks、完整日志与产物再次成功；未伪造 GitHub 事件或用手动运行替代 push。
- **现有环境**：原 demo HTTP 返回 `healthy=true / v1.10-disk-guard`，磁盘默认保护正常且未暂停；最终没有遗留执行 Pod。工作台/API 仍显式 open，无 auth/用户/OAuth；匿名公网 `/api/runs` 本轮返回 403，未开放公网管理路由。webhook 和 workload 身份校验保持原规则。
- **GitHub 与证据**：App 权限和事件仍保持原值，只新增第三仓库的 selected 授权。新测试仓库为私有，原生 GitHub Actions 已关闭；创建 workflow 时遗留的一条原生排队任务已请求取消。私有证据保存在 `/Users/guo/.config/forgelet/live-20261023/onboarding/`，含配置/Deployment 备份、目录/绑定/运行/Checks/日志/产物、重启前后文档和页面截图；未向项目写入凭证。

本批没有自动提交或推送 forgelet 项目 Git。后续：批量启用、自动 rename 迁移和 installation 生命周期/后台同步，详见 plan 6.3b / 6.5；第一批的实时授权检查只覆盖启用/预检/首跑，不能代替后续撤权队列与凭证处理。

## 接入诊断（本轮实现前）

2026-10-24 使用本 App API 只读核对：账号 shitamachi 的 installation `174462839` 未暂停，repository_selection=selected，可访问仓库仅 `forgelet-e2e-app` / `forgelet-e2e-gitops`；App 权限为 Contents/Checks/Pull requests 写、Metadata 读，事件为 push/PR。
因此其他仓库当前不在 App 授权范围，手填仓库和 installation ID 不能解决权限问题；代码尚缺安装/仓库自动发现与授权导航，且阶段 5 配置页尚未部署。
拟按 Buildkite 的连接入口与 Woodpecker 的选择/激活仓库模式补齐接入引导，详见 plan 阶段 6。上述为实现前的诊断；后续第一批实施和部署结果另记。

## 上批：仓库、workflow 与发布目标配置

- **可操作页面**：新增 `/connections`、`/workflows`、`/targets`。仓库登记 installation、启停、移除及固定 SHA 的 GitHub App 接入检查；workflow 路径、启停、Git 源码读取/控制面 YAML 编辑、固定 SHA/ref/事件/inputs 运行；target 的来源、GitOps、镜像与 Flux/应用字段编辑。
- **持久化与一致性**：配置为 SQLite metadata 单行有界文档，version/CAS 拒绝过期编辑；数据库提交后原子切换运行快照，并与调度 tick 串行。首次保存前从安装配置生成初始值，保存后这三类配置以数据库为准，重启不丢失；数据库快照包含配置。
- **执行语义**：关闭仓库会阻止新事件和已接收待处理事件创建运行；不取消现有执行。每仓库有登记规则时仅执行已启用路径；控制面 YAML 不写回 Git，纯控制面规则无需读取 Git workflow 目录。缺失 Git 文件记录事件错误。已有 run 计划与 delivery 的 target 快照保持原样。
- **校验与边界**：受支持 YAML 字段、依赖/表达式、输入定义和 profile 校验不会被分支/path 不匹配掩盖；实际执行仍按触发规则。路径、重复配置、来源仓库、target、installation/数量/体积均校验。GitHub App 授权和 Secret/profile/基础设施仍由原安装流程管理，页面不回显私钥或 token。

| 验证 | 结果与范围 |
|---|---|
| `make verify` | 通过：构建、Go race、lint 0 issues、generate、TypeScript/格式、20 个 Vitest、9 组 Chromium |
| Go / SQLite / HTTP | 保存与 CAS、重启、关闭仓库前后事件、inline/Git workflow 启停、Git 缺失诊断、非法配置、跨源请求、target 请求使用新配置而已存记录不变 |
| Workflow 单测 | 核心覆盖率 90.3%；Validate 与实际 Compile 分离，非匹配分支/path 仍发现 job 错误，dispatch 必填与错误输入类型检查，实际执行不绕过 filters |
| 浏览器 | 仓库接入检查、workflow 编辑/运行、target 编辑删除/刷新持久化、409 保留未提交内容；原有工作台操作回归通过 |
| 独立 k3s 专项 | 通过，133.519 秒；真实 Chromium 三组用例 26.1 秒，页面 → Go/SQLite → Pod；配置保存后重启，再以签名 push 执行持久化 YAML，深链接与身份边界仍正常 |
| 全量 Testcontainers | 18 个场景全部通过，765.561 秒；三组真实 Chromium、配置重启/签名 push → Pod，及原 Actions、BuildKit、GitOps/Flux、磁盘和保留清理回归通过，临时集群/测试容器已清理 |
| 实际 homelab | 当批未部署；本批已随阶段 6 第一批部署，真实接入结果见上文；原 UI 发布/回滚证据保留于下文 |

没有新增 auth/用户体系、常驻服务或依赖。设计、配置优先级、API 和操作说明已同步 architecture/deployment/compatibility；未自动提交或推送项目 Git。

## 上批：Web 工作台

- **技术选型**：React 19.3.1、TypeScript 7.0.2、Vite 8.3.5、TanStack Router 1.170.46 / Query 5.104.5、Tailwind CSS 4.3.3、Lucide；Vitest 5.0.5、Playwright 1.64.1。版本锁定，Node 24 仅用于开发/构建。
- **页面与操作**：工作台、运行筛选/深链接、needs 分层图、job/step 结果、手动提交 YAML/inputs、取消/重跑、完整日志/产物下载、发布/Flux/GitOps 详情与回滚、vars/secrets、系统水位/保留/备份/清理/事件诊断。
- **低常驻成本**：静态资源嵌入现有 Go server，页面按路由拆包、字体本地提供，无额外服务、数据库或存储组件。
- **无登录模式**：新安装清单显式 `admin_access: open`，同源 JSON 写入；不创建用户、角色或会话。省略该项的旧部署仍要求 token，升级不会自动开放管理 API；webhook 与 workload identity 没有放宽。
- **新增后端**：脱敏配置摘要 API、逐页流式日志下载、SPA fallback/资源缓存/CSP；未知 API 和内部路径不会误返回入口 HTML。
- **实际修正**：真实 k3s 首轮暴露快速任务完成后产物列表未刷新的问题，已在终态转换时刷新并加入浏览器回归；默认选中依赖图起点，避免依赖 API 的任务排序。变量编辑表单补明确可访问名称；小字号文本与状态颜色对比度、移动导航隐藏行为已调整。

| 验证 | 当前结果与范围 |
|---|---|
| Go 单测 / SQLite / HTTP | 通过：显式访问模式、同源/跨源/表单请求、无登录创建/取消/重跑、secret 名称只读、独立 webhook/Pod 身份、600 块日志完整下载与过期、静态路由与缓存 |
| Vitest | 19 个通过：运行过滤、耗时、matrix/循环依赖图、step 结果、日志游标/转义、API 错误与写请求 |
| Playwright 交互 | 7 个通过：桌面/移动导航、URL 筛选与刷新、全部日志分页/文本安全/下载/过期、取消/重跑/manual inputs、vars/secrets、回滚冲突/成功、磁盘/维护/错误重试、终态产物刷新 |
| 正式镜像 + Testcontainers | 18 个场景全部通过，765.511 秒；包含两组真实 Chromium 用例（18.7 秒）、API/Pod、下载、取消、仓库设置及重启，以及原 CI/CD 全量回归 |
| 实际 homelab | 已部署：无登录访问、手动运行/needs、321 块日志搜索/下载、运行中取消/重跑、新版发布及 Web 回滚全部通过 |

自动验证、预览数据与真实环境明确区分。项目变更未自动提交或推送；开发入口、open 模式与兼容边界见 deployment/architecture。

## Web UI：homelab 部署与实际验证

- 内网工作台：[https://forgelet.k.mygo.rocks](https://forgelet.k.mygo.rocks)。显式 `admin_access: open`，匿名页面与 config/status/runs API 为 200，没有新增 auth、用户或会话。公网 `/api/runs` 仍为 404，GitHub webhook 和执行器身份继续独立校验。
- 正式 amd64 server 固定为 `registry.shitamchi.com/forgelet/server@sha256:7b925fdec3329b2ef55143aea4701fc0ad3c3f91c152ab2c3f732714ccd4688c`。Deployment 1/1 Ready；私有安装清单同步镜像和 open 模式。部署前保留 ConfigMap、Deployment 和 SQLite 备份。
- **页面运行与日志**：从手动运行表单创建 `6200e5b4e5e9428cd2e2f76b`，verify → follow 的 needs 执行成功。日志搜索、任务切换、持续读取超过 256 块均正常；点击完整下载得到全部 321 个 chunk，核对首行标记及最后 `320`，没有截断到第一页。
- **页面取消/重跑**：`2be98a4da46da4fa7034ed12` 在 running 时通过确认框取消；页面重新运行创建 `f5a57d2e8fe9fefb2ded0b741433553a`，再次确认 running 后取消。两个记录均 cancelled，原历史保留，无遗留执行 Pod。
- **实际新版发布**：[测试源码 commit 4fd3f5c9](https://github.com/shitamachi/forgelet-e2e-app/commit/4fd3f5c977195fc92272423074286436fab3aee4) 自动触发 run `9ccb08f3b41eba1a35f13eac`，test/build/deliver 全 success。发布记录 `135d78786530fa7b606605305350122d` 在页面显示 deployed；[GitOps commit 0c4f5a14](https://github.com/shitamachi/forgelet-e2e-gitops/commit/0c4f5a14f6dd52ea44ff15b42e77dc6772624aec)，应用返回 `v-web-ui-20261024 / healthy=true`。
- **页面回滚**：在该发布详情点击“回滚到上一版本”并确认，页面跳转新记录 `5087c75cb5493271b25e301a1e5b0501`，最终显示 deployed、Flux 已应用、应用就绪。[回滚提交 4a8225e2](https://github.com/shitamachi/forgelet-e2e-gitops/commit/4a8225e281071b043d0b82b9f8202026ac3f95f9) 与目标/观测 revision 相符；实际 image 恢复为 `sha256:4e3571b3d47ab34e66280ffb293491ab4c138ac2574d1fd4ffd66a105bb9aa9c`，Deployment 1/1 Ready，HTTP 返回健康 `v1.10-disk-guard`。
- **收尾与证据**：调度正常、默认磁盘阈值保留、执行 Pod 全部回收。配置、备份信息、浏览器截图、完整日志、实际状态和 Flux/应用结果保存在本机私有目录 `/Users/guo/.config/forgelet/live-20261023/web-ui/`，主要文件 `final-state.json`、`rollback-final.json`、`full.log`。本批外部源码变更仅发生在专用测试仓库，forgelet 项目未自动提交或推送。

## 上批：1.10 homelab 部署验证

- **部署**：正式 Dockerfile 构建 amd64 server，推送并固定为
  `registry.shitamchi.com/forgelet/server@sha256:8986d4ce612a67ee3108b2a594e8fc2d7090453413f851d73a9c483bba88d230`。
  部署前保存配置、Deployment 和 SQLite 备份，备份完整性检查为 `ok`；升级后控制面和状态 API 健康。
- **压力方法**：在真实数据 PVC 上写入最多 1 GiB 的测试文件，截断为 512 MiB 后再删除。
  暂时将暂停/恢复阈值设为 `515358965760` / `515895836672` 字节；实际可用空间始终超过 479 GiB，验证时没有填满节点磁盘。
- **暂停与重启**：真实 push 接收后，三个 job 在多个调度 tick 内保持 queued 且没有 Pod；低水位重启仍暂停。
  原运行任务的 Pod UID `31aa1f44-f2ed-46aa-a8d4-c6bffaf2624a` 被接管并继续完成；暂停期间日志、运行中/排队取消、Pod GC 和 1 个到期测试备份的清理通过。
- **滞回与恢复**：释放一半文件后，可用空间介于两阈值之间；连续 tick 和再次重启都没有恢复调度。
  删除剩余文件后，同一个控制面 Pod 自动恢复；原 job ID 保持不变，依赖任务成功，真实 GitHub workflow 开始执行。
- **配置收尾**：已恢复默认低于 512 MiB 暂停、达到 1 GiB 恢复，并重启确认；测试文件已删除。
  私有安装清单同步为新 server digest 和默认阈值，旧安装清单与数据库备份可用于恢复。
- **CI/CD 复验**：[源码 push `17bfd096`](https://github.com/shitamachi/forgelet-e2e-app/commit/17bfd09653b8e727d48b4d6e4e8734c3b7fd8e00)，run `fb40be6df24b7f2d3cc774b0` 仅创建一次，test/build/deliver 和三个 GitHub Checks 全部 success；下载的 tests artifact 含 Go 测试 PASS。
  CD `f24955f56d72fe5ed05e8a2e58d5028c` 为 deployed；[GitOps commit `6c903e8c`](https://github.com/shitamachi/forgelet-e2e-gitops/commit/6c903e8cdaf35fe0e97d32deabf2c5752da23884) 与 Flux source / lastAppliedRevision 一致。
  应用实际 image digest 为 `sha256:4e3571b3d47ab34e66280ffb293491ab4c138ac2574d1fd4ffd66a105bb9aa9c`，Deployment 1/1 Ready，HTTP 200 返回 `v1.10-disk-guard / healthy=true`，`/healthz` 也为 200。
- **最终状态**：forgelet 单控制面健康，调度未暂停，执行 Pod 全部回收；三个手工验证 run 分别为 success / cancelled / cancelled。
  本批验证了新版本的健康发布；故障发布与回滚的真实记录继续保留在“上批：真实 GitHub / homelab 接入”。
- **验证记录**：配置/备份、分阶段磁盘/任务/Pod 快照及验证脚本保存在
  `/Users/guo/.config/forgelet/live-20261023/disk-1.10/`（私有目录），完整结果见 `pressure-result.json` 与 `10-final.json`。
  本批构建并部署 server、运行实际集群验证，未修改产品代码或重跑自动测试；1.10 的单测、集成测试和 Testcontainers 结果见下一节。

## 上批：1.10 磁盘低水位保护实现

- **实现**：使用 data_dir 文件系统的非特权可用字节，默认低于 512 MiB 暂停、达到 1 GiB 恢复，可配置。
  中间区间保持状态；探测错误暂停新任务，初次启动/重启须达到恢复阈值。水位状态不额外写入数据库，也没有增加常驻组件。
- **调度**：queued 不预留，新创建 Pod 前再次检查；已预留无 Pod 的 attempt 同样受保护，恢复后使用原身份继续。
  已有 Pod 的接管、结果/日志、取消、失败传播、Checks、GC、CD 和保留清理继续执行。
- **运维**：认证 `GET /api/status` 和首页显示暂停原因/阈值/最新容量；健康检查不因低水位失败。
  安装清单、架构、部署说明同步更新，不将 PVC request 当成硬配额，也不声称覆盖所有写入或其他文件系统。
- **单测与进程内集成**：阈值边界/滞回、探测失败、状态并发读、严格配置、SQLite 零调度额度下失败传播、
  HTTP 结果/日志/取消、Checks、到期备份清理、重启接管/预留恢复、预留后空间骤降通过。
- **完整验证**：`make verify` 通过（构建、race、lint 0 issues、generate）；调度核心（scheduler.go + concurrency.go）覆盖率 89.6%，workflow 89.9%。
  `make test-integration` **17 个场景全部通过，873.615 秒**；涵盖原有 CI、真实 Actions/工具链、BuildKit、GitOps/Flux 部署与回滚，临时集群和测试容器已清理。
- **磁盘 Testcontainers**：实际安装清单的数据 PVC 位于独立 256 MiB 文件系统，测试阈值 32/64 MiB；真实写入、截断、删除填充文件。
  低水位暂停、运行中重启保留原 Pod UID、日志/结果/取消/GC、到期备份清理、恢复区间内再次重启、恢复后并发 2 且无重复执行全部通过（专项 25.04 秒）。
  夹具修正了 k3s 模块覆盖普通 tmpfs 配置的问题，维护验证改为访问容器内实际数据目录，避免假定 PV 必须使用 HostPath；不填满宿主磁盘。
- **当时的集群范围**：该批代码交付使用 Testcontainers 独立 k3s，不读取用户 kubeconfig；后续实际 homelab 升级与验证见上一节。

## 上批：真实 GitHub / homelab 接入

- Edge 创建私有仓库 `shitamachi/forgelet-e2e-app` / `shitamachi/forgelet-e2e-gitops`，关闭这两个测试仓库的原生 Actions。
- GitHub App `forgelet-shitamachi-homelab`（App ID `5441016`，installation `174462839`）仅安装到两个测试仓库；Contents/Checks/Pull requests 读写、Metadata 只读、push/PR 事件。
- 三节点 amd64 k3s v1.33.9；forgelet 单副本与 local-path 10 GiB PVC 在 `forgelet`，应用在 `forgelet-demo`。
- Flux v2.6.4 仅部署 source/kustomize controllers；只读 deploy key 拉取 GitOps，namespace RBAC 限定应用部署范围，没有给 Flux cluster-admin。
- 内网 `https://forgelet.k.mygo.rocks/healthz` 返回 200；公网 `https://forgelet.mygo.rocks/webhooks/github` 无签名 POST 返回 401，公网 `/api/runs` 返回 404。
- Cloudflare Tunnel → Cilium → HTTPS forgelet；Cilium 使用 BackendTLSPolicy 验证内部 CA，执行器仍使用内部 HTTPS。
- amd64 正式镜像推送至现有 `registry.shitamchi.com/forgelet/`，server/executor 配置均固定 digest。
  首次 Docker 上传中断，随后完成重试与 crane 上传；修复后的 server 镜像已实际部署。
- 私有配置及凭证保存在 `/Users/guo/.config/forgelet/live-20261023/`（目录 0700），凭证仅进入 Kubernetes Secret，不写入 Git。
- 首轮真实 push `700ed85` 暴露了默认 checkout 到 root 所有的 emptyDir 根目录会被 Git 拒绝的问题。
  改为执行器创建自己所有的 workspace 子目录；补充默认/嵌套 checkout 单测及真实 k3s 所有权/Git 回归用例。
  原失败 run `fcb489b677741fa84df3496d` 保留，GitHub Checks 正确显示 test 失败、build/deliver skipped。
- 构建中重启真实控制面，原 Pod `7fd2df83-77c0-47c1-a656-81f7bf0cb36d` 继续完成，没有重放构建。
- GitHub 重投 delivery `3b830de0-cedc-11f1-9712-d4023cf649fd` 返回 202；相同 commit 仍只有一个 run 和三个 Checks。
- 此次真实环境使用 direct GitOps；PR/实际 merge SHA 路径仍属于 Testcontainers 验证范围，不混称已在该 GitHub App 上验证。

### 真实链路结果

| 场景 | 源码 / forgelet run | GitOps 与应用观测 |
|---|---|---|
| 健康发布 | 源码 `eeb848d`；run `b5d91300b4ac0d56440dcd72`，test/build/deliver 全部 success | GitOps `def8526`；CD `0437a09ebd0d2d6adbb8f9352b68dd79` 为 deployed，Flux revision 相符，应用 HTTP 返回 `v1 / healthy=true` |
| 故障发布 | 源码 `004e39e`；run `41635b5b2e111015a87945e4`，CI 全部 success，故意让 readiness 返回 503 | GitOps `933b323`；新 Pod 不就绪，Deployment 为 ProgressDeadlineExceeded、Flux Not Ready，CD `153e0492a72ccd83fba5bb44057666d8` 保持 delivered；旧 v1 继续提供服务 |
| API 回滚 | 连续两次 POST 故障 CD 的 rollback API，均返回 `739c5f215d20e184fedc9e7fe369b6a1` | 新 GitOps commit `fc298be` 仅恢复上一 digest，Flux Ready，CD deployed，应用 HTTP 返回健康 v1 |
| 收尾恢复 | 源码 `a5dd050` 恢复健康配置；run `22829178dd435cc84a2ccf66`，三个 Checks 全部 success | GitOps `2d8ba43`；CD `e5cce3aff707be2472a465cc02f4dd4a` deployed，Flux revision/digest/就绪副本一致，应用 HTTP 返回健康 v1 |

表中状态为相应阶段的实际观测；后续投递替代旧记录后，旧记录转为 superseded，历史结果仍可核对。
首次健康与回滚镜像为 `sha256:9b34fc704be244a0f69766dd848d6a030d3b1d5adb43ce2f08a74a4b3b26aadc`，
故障镜像为 `sha256:35cfcb3d6d943ce0b7a04da3581fe84ba48fdf289661eca80f7fa98b90460248`。
恢复源码后重新构建的最终健康镜像为 `sha256:b9728964f76e257abbbe7a9c2f5a919883791215f15801913a9ff3969d9d97cd`。
[最终 GitHub Checks](https://github.com/shitamachi/forgelet-e2e-app/runs/120417659389) 与
[回滚 commit](https://github.com/shitamachi/forgelet-e2e-gitops/commit/fc298bee5359b6769c7483f723bda69f92b33907) 可直接核对。
正常、故障、回滚的 API/Flux/Deployment/HTTP 快照以及 rollback diff 保存在私有配置目录的 `evidence/`。
收尾时应用 1/1 Ready、Flux 两个 controller 各 1/1 Ready，forgelet 仅保留单个控制面 Pod，执行 Pod 全部回收。

### 实际接入批次自动验证

- `make verify` 通过：两个二进制构建、race 单测与进程内集成、lint 0 issues、generate。
- 默认/嵌套 checkout 与 fetch-depth 0/1 的固定 SHA 单测通过；新增 Testcontainers workspace 所有权与实际 Git 操作回归通过。
- `make test-integration` 最终全量通过：**16 个场景，727.420 秒**，包括 BuildKit、artifact/cache、真实 Git/Flux、重启、故障/回滚、真实 Node/Go 工具链和清理。
- 首次全量运行的工具链外网下载超过通用 150 秒等待，并因活跃任务未结束影响后续 retention 用例。
  工具链用例改为单独等待最多 7 分钟，仍保留 workflow 的 6 分钟超时；失败时记录任务日志并取消遗留任务，完整重跑通过。
- 本轮构建并推送了 amd64 正式 server/executor 镜像；Testcontainers 仍使用自己创建的 arm64 临时 k3s，不读取用户 kubeconfig。

## 上批：阶段 3 CI 到 CD

- **artifact/cache**：同 PVC 文件存储，默认 256 MiB/对象、2 GiB 总量、4096 对象；临时上传计入限额，原子发布、重启清理、到期 GC。
  仓库/run/ref/版本隔离，校验 digest、tar 路径和链接；适配 upload/download-artifact@v4、cache@v4/restore/save 的明确输入子集。
- **镜像构建**：`forgelet/build@v1` 调真实 buildctl，job 按需启动 BuildKit v0.20.2 rootless 原生 sidecar；
  registry repository allowlist、Secret 认证和日志脱敏、不可变 digest 输出，失败/取消随 job 清理。没有 Docker socket、hostPath 或 privileged 容器。
  rootlesskit 所需 SETUID/SETGID、提权和 Unconfined 设置仅给 builder，限制与节点前提见 architecture/deployment。
- **GitOps**：`forgelet/deploy@v1` 仅提交预登记 target/digest；整个 run 成功后，控制面以目标仓库 App token 修改固定 Kustomize images 条目。
  SQLite v4 持久化意图与 CAS 版本；固定 base/commit、非强推 direct、固定分支 PR、响应丢失重试、每 target 串行及冲突诊断。
- **部署状态与回滚**：PR 等实际 merge SHA；核对 Git 分支、Flux 来源/revision/generation/inventory、Deployment image 和实际就绪副本。
  区分 awaiting_merge/delivered/deployed/superseded，成功后仍可观测退化。回滚生成新 commit/PR，只恢复先前 digest，保护其他字段和新镜像；重复回滚幂等。
  等待/失败重试每 30 秒轮询，已部署状态每 2 分钟观测，降低空闲时 GitHub/API 请求；新意图立即随 tick 处理。
- **运维与恢复**：增加 artifact 下载、CD 查询/回滚 API，终态 CD 历史清理；queued 投递保护源 run，数据库显式恢复隔离活跃 CD 意图。
  SQLite 备份不包含 blob 文件，PVC/配置/Secret 备份边界已记录。新增可调整的 Flux 只读 RBAC 与 CI/CD workflow 示例。

没有增加 Go 运行时依赖、常驻服务或产品 Docker API；executor 增加 buildctl 二进制，builder/registry/Flux 的资源独立计算。
`golang.org/x/crypto` 因容器测试使用 bcrypt 从间接依赖改为直接依赖；Flux 仅复用 client-go dynamic client。

## 阶段 3 上一批自动验证

| 验证 | 结果与范围 |
|---|---|
| `make verify` | 通过：真实构建、race 单测/进程内集成、integration tag lint 0 issues、generate；包含本批最终回归测试 |
| blob/executor 单测 | 原子发布/重启、配额下重试、TTL 替换/GC、并发首写、隔离、路径/链接攻击、builtin 产物/缓存恢复、成功后保存、build 参数/digest |
| SQLite/HTTP 集成 | 投递持久化、CAS、请求身份/来源/不可变数据、幂等、恢复隔离；queued run 保护和终态 CD 保留清理 |
| GitHub/状态机单测 | Git 对象/限权 token、非强推、响应丢失恢复、PR merge SHA、run 成功门禁、闭合/改动 PR、冲突、回滚及重复请求；远端轮询/失败重试节流不延迟新意图 |
| Flux observer 单测 | 来源/分支不符、旧 generation、revision 不一致、缺失 inventory、旧副本、未就绪、缩容至零、缺失容器均不误报健康 |
| 核心覆盖率 | workflow 89.9%；表达式 91.5%；调度核心（scheduler.go + concurrency.go）89.3%；delivery 84.4%；storage 整包 76.8%，不混称全部包达到 85% |
| Testcontainers CD 验证 | 真实 rootless BuildKit 构建并推送到认证 registry，日志凭证脱敏、失败与运行中取消、Pod 清理；真实 Git + Flux direct/PR、实际 merge SHA、控制面重启、故障镜像及健康回滚全部通过 |
| `make test-integration` 全量 | 通过：15 个场景，710.964 秒；包含最终轮询间隔与取消用例，阶段 1/2 回归全部通过，临时 k3s 和测试容器已清理 |
| `make images` | 通过：正式 server/executor 构建；executor 含真实 buildctl，仅保存在本机，不推送 |

临时 k3s v1.34.4（Linux arm64）安装实际 forgelet 清单，运行真实 BuildKit、认证 registry、Git 仓库、Flux v2.6.4 source/kustomize controllers 和应用 HTTP 就绪探针。
GitHub API 使用测试 HTTPS fixture，其 Git Data/PR 操作落到真实 Git 对象与分支；没有用 API 返回成功冒充 Flux 已部署。
这轮修正了重复重启测试误把 terminating Pod 算成当前控制面的问题，并使测试 Checks API 返回并保存完整身份，避免无效模拟响应。
构建取消测试拼接分块日志，并在长任务输出足够数据后识别执行标记，避免被跨块脱敏尾缓冲影响；确认任务仍在运行后才发取消。
测试程序只访问 Testcontainers 创建的集群，不读取用户 kubeconfig。

以上阶段 3 自动测试交付时，仅对实际环境做过只读确认；真实接入结果见本页“上批：真实 GitHub / homelab 接入”部分。
forgelet 项目代码仍在 `chore/homelab-reset-20261023`，没有自动提交或推送项目 Git；本轮外部提交仅用于两个专用测试仓库。

## 上批：阶段 2.2–2.6

- **Matrix 与并发组**：静态笛卡尔积、include/exclude、max-parallel、fail-fast、job continue-on-error；
  logical needs 等待全部 matrix 变体并聚合结果/输出；workflow/job concurrency 与 cancel-in-progress，SQLite 恢复组约束。
  活跃任务确认停止后释放额度，排队变体取消不创建 Pod，容错后的失败保留原始 result。
- **表达式**：通用插值、typed inputs/matrix、常用字符串/JSON 函数，按接收、调度、执行阶段限制上下文；
  Action 输入作用域独立，明确拒绝未支持语法、字段、引用和能力。
- **真实 Actions**：公开固定 SHA 源码、有界解包和路径检查、action.yml/action.yaml、真实 Node 20/24、
  pre/main/post、inputs/state/outputs、逆序 post、嵌套 Composite、共享 workspace/file commands。
- **工具安装**：固定 setup-go v6.5.0 与 setup-node v6.5.0 SHA，关闭缓存；真实下载 Go 1.25.0、Node 24.14.0，
  检查工具版本、Action outputs、PATH，并运行生成的 Go/JS 程序。executor 改为 Debian/glibc，server 仍为 Go/Alpine。
- **日常触发**：同仓库 PR 使用 merge SHA；push branch/tag/path filters、PR base branch/path filters、typed manual inputs；
  fork PR 忽略，缺失 merge SHA 或无法取得完整变更文件明确诊断。GitHub API 临时故障仍可重试。
- **仓库设置**：管理员 secrets/vars API；secrets 使用 AES-256-GCM，主密钥单独挂 server，SQLite 仅存密文，
  计划仅存引用；按任务身份下发引用值并预注册 mask。vars 在创建 run 时快照，重跑读取最新 secrets。
- **数据迁移与交付**：SQLite v1/v2→v3 事务迁移；安装清单支持可选加密主密钥；部署和兼容文档同步更新。

没有增加 CRD、常驻 Node 服务、外部数据库或队列。公开源码与工具下载会使用外网，工具缓存仅在单个 job 生命周期内存在。
版本、输入、取消/pre/post 差异等精确边界见 [compatibility.md](compatibility.md)。

## 阶段 2 历史验证

| 验证 | 结果与范围 |
|---|---|
| `make verify` | 通过：两个二进制构建、`go test -race ./...`、integration build tag lint（0 issues）、generate |
| 编译/表达式单测 | matrix 展开/边界、早期值、活动类型/filters/inputs、metadata/路径/输入诊断、短路与类型、Action 上下文隔离 |
| 执行器单测 | 真实 Node/Composite、pre/main/state/outputs/post 顺序、普通失败后清理、post 失败、取消/超时、未知输入/路径逃逸/递归限额 |
| SQLite/HTTP 集成 | matrix 额度/fail-fast/COE、两级并发组、pending 替换、跨依赖阶段组占用、密文绑定/篡改、远程执行器领取/脱敏与输出保护 |
| GitHub adapter 测试 | PR merge SHA、fork 忽略、固定 before/head 比较/重命名、300 文件截断诊断、永久错误与临时重试区别 |
| 核心覆盖率 | workflow 89.9%；表达式 91.5%；调度核心（scheduler.go + concurrency.go）89.3%；storage 整包 78.3%，不混称全部包达到 85% |
| `make test-integration` | 通过：13 个场景，约 292 秒；包含 Action 整体 inputs/pre-if、matrix 排队/活跃取消的最终回归；测试集群已清理 |
| 临时 k3s 范围 | 并发/DAG、身份/取消、重启恢复/Pod 丢失、签名 push/PR/filters、matrix 活跃/排队取消、并发组重启、Node 20/24/Composite/post、secrets/vars/dispatch、真实 setup 工具链、保留清理 |
| `make images` | 通过：正式 `forgelet-server:dev` / `forgelet-executor:dev` 构建；仅保存在本机，不推送 |

容器测试使用 `rancher/k3s:v1.34.4-k3s1`（Linux arm64）、正式 Dockerfile 环境及实际安装清单。
GitHub App API 由测试 HTTPS sidecar 模拟；公开 Action 源码、工具链下载与执行是真实的。
本批测试发现并修复了 GitHub 归档全局 PAX 记录解析、macOS 临时目录符号链接、跨依赖阶段并发组占用、matrix 全活跃且无排队任务时的 fail-fast、
Action 输入作用域、整体 inputs/matrix 表达式及 pre-if 状态、PR 默认 activity types 与永久比较错误重试等问题，并保留回归用例。
原有日志重试、进程组取消、动态脱敏、幂等和清理测试继续通过。

阶段 2 的所有集群操作仅发生在 Testcontainers 创建的临时 k3s，没有读取用户 kubeconfig。
当时没有创建真实 GitHub Check、部署到 homelab、推送镜像、提交或推送 Git；该批变更保留在 `chore/homelab-reset-20261023`。

## 仍未完成

- 磁盘保护只控制新任务调度，运行中写入及去重身份仍会占用空间；其他文件系统不在 data_dir 水位检测范围内。
- 完整 Marketplace Actions、远程 reusable、动态 matrix、artifact v4、OIDC、fork PR、多租户和 HA 尚未承诺；正式 act profile 已支持 Docker Actions，同仓库 reusable 已实现，具体边界见 compatibility。
- 尚未测量常驻资源；requests/limits 是起始配置，本轮不安排资源基线门禁。

## 下一阶段

Web 工作台的独立 k3s 验证与 homelab 实际部署均已完成；真实环境使用含 Web 的 server，保留默认磁盘阈值。
按 [plan.md](plan.md) 和实际使用需求继续扩展 workflow/Actions。
真实测试仓库与集群部署可继续复用；保持单测、集成测试、Testcontainers 和进度文档，不引入 spec 审批或资源基线流程。

## 旧实现恢复信息

清理前 HEAD：`1b41037e386708d3595680f9d661415fa318c538`。
Git 历史仍在，没有重写 main 历史。

本机仓库外备份目录：

```text
/Volumes/Dev/codes/go/forgelet-backups/20261022T174154Z-before-homelab-reset/
```

目录名用 UTC，对应本地 2026-10-23。包含 `working-tree.tar.gz`、`history.bundle`、
`staged.patch`、`unstaged.patch`、`status.txt`、`sha256.json` 和恢复说明。
归档包括本地配置，保持私有，不提交进仓库。需要恢复时先解到另一个空目录核对，避免覆盖新工作。
原 .idea 等本地编辑器设置保留；清理的是旧产品与开发部署实现。

## 2026-10-28 03:29：Tasks 模块下载连接阻塞诊断

fe3镜像入口的自主重跑5cbd3fb3在go mod download阶段等待三个公共模块，持续约7分钟没有写入ZIP；此时Go RSS约23MiB、引擎CPU空闲，不能沿用冷编译资源不足的归因。采集到三个下载goroutine均等待同一个net/http HTTP/2连接的roundTrip；未发现这三个请求等待文件锁。同容器新进程分别使用原代理、HTTP/1.1与官方代理下载能够成功，未改实际业务模块缓存或关闭sumdb。

采栈对我们自主重跑内的go mod download发送SIGQUIT，因此5cbd3fb3最终failure属于明确的诊断中断，不能称原workflow自然失败或业务断言失败；原外部push及其他任务没有取消。对照随后在同Pod自有引擎内以独立0.5 CPU/256Mi临时容器，三组空缓存分别下载三个模块，共9次通过模块校验、耗时19.9秒，容器已自动清理。

03:30已仅为homelab ubuntu-latest工具镜像设置GODEBUG=http2client=0，保留原goproxy.cn与全部镜像层，digest3d9cc8dc…；这是连接复用问题的运行环境绕行，尚未证明代理或Go实现的唯一根因，也不更改项目默认网络配置、业务workflow、模块校验或显式20分钟超时。后续实际原workflow结果另行记录。API8ca9已进入starting，Tasks原快照CIf495正在运行；剩余PG/Mongo及Rust验收继续待完成。

该工具镜像配置已rollout，核对原活跃Pod UID未改变，CPU1/3、内存4Gi、data24Gi、并发2、worker-only、镜像别名与supervisor c021保持。新的原固定计划镜像重跑c43538a7已入队，仍为fe3提交；不把入队视为通过。当前CIf495已通过模块下载，进入go mod verify，使用其启动时的原网络设置。

## 2026-10-28 03:50：超时后的停止确认与冷编译优化（实现/验证中）

Tasks CIf495在原race步骤期间最终interrupted，server记录executor stopped without an acknowledged result；原检查/构建成功9分50.97秒、Atlas59.52秒、迁移1.64秒，未获得race断言结果。事件无Evicted/DeadlineExceeded，监控采样的引擎/执行器OOM计数均0、引擎峰值working set约3.2GiB；executor于03:25:08启动，engine于03:45:20被正常停止。这与20分钟执行预算和10秒清理窗口相符，但终态没有ACK，仍按interrupted保留，不能改写为确认的timed_out或唯一根因已证明。

代码发现停止确认使用docker rm --force，会把大overlay文件系统删除也计入10秒窗口。新增修正只列出运行中容器、SIGKILL后再次确认无运行容器，再允许终态回传；整个私有引擎及磁盘随Pod回收。退出竞态以最终观测为准；kill失败且仍运行、最终观测失败均继续fail closed。新增空引擎、运行容器、退出竞态、列举/kill/确认失败、仍运行及context取消回归，race专项PASS2.904秒。真实临时k3s超时场景增加独立后台容器及256MiB可写层，要求保留timed_out ACK及清理；make verify已PASS（Go race/进程内集成、构建/lint/generate、35前端单测与14浏览器31.4秒），新一轮完整Testcontainers正在运行。尚未部署这段新源码，之前PASS1654.999秒对应1842d17，不能代替本次结果。

同时准备仅含Go1.26.4公共标准库普通/race编译缓存的homelab工具层，在本机有界Go并行度构建，不装业务模块、不保存任何业务token或私有源码、不更改原workflow的20分钟限制。该优化仍需实际完整运行验证，不能预先视为解决冷启动预算。API8ca9原test已开始执行，HTTP/1.1工具镜像的Tasks image重跑c43538a7排队中，业务验收未完成。

03:59追加：make verify已完整PASS。新执行器06162882…（Go1.27.3从8220b7c原生交叉编译executor，act-worker与c021基础镜像层保持）及工具镜像1f8ecd0f…已rollout，活跃Pod UID/全部预算和别名保留；server仍为749b0bc6。公共标准库额外压缩层84.4MiB；3核设置下普通/race net/http均复用缓存，合计1.2秒，无重新编译。仅自主旧工具重跑c43538a7明确cancelled留存，非原业务push；新同fe3/固定原计划CI e35240de及image e4bf1c97已入队，原20分钟不变。原API镜像任务已先分配node3，原test已success；现有任务保留其创建时镜像，不回写。完整临时k3s仍进行，尚不把新源码的完整集成验证记为通过。

## 2026-10-28 04:13：API 原 workflow 完整验收通过

b8f4702原固定计划重跑8ca9acc3最终success：test与build-and-push均成功，原检查/coverage与Go缓存true保留，Codecov无token的上传仍为原软失败，不声称外部上传成功。镜像digest5da8352665c7607968f39582b67ef6636ea8a7456573322736ba5583018916f9，latest与b8f4702d标签及Action输出一致，GitHub Checks核对完成。旧2af5的test成功/镜像缓存400失败历史保留，不能把旧attempt改为成功。此次实际镜像Pod仍是先前c021执行器快照，确认XML清单修复在原业务流程中成功；新0616停止确认另由临时k3s与后续业务任务验证。API托管Actions已恢复。Tasks两原入口、手动PG/Mongo及Rust仍待验收；新源码全量Testcontainers仍进行。

## 2026-10-28 04:17：停止确认修正后的完整自动回归通过

8220b7c完整Testcontainers PASS1575.496秒：27个必选叶场景通过，2个需外部私有业务目录的可选fixture跳过，独立SDK归档checksum拒绝场景通过；act251.19秒（含后台helper/256MiB写层后的真实超时终态ACK、重启、取消、失败和缓存）、Rust102.47秒、384MiB缓存185.66秒、自动CD96.50秒、真实SDK12.18秒、浏览器35.48秒、GitHub登录/授权/重启103.78秒、GC16.30秒。临时k3s7d0ee39dfec5已清理。此前make verify与race专项通过，现有源码自动回归齐备；homelab公共标准库层属于另行构建/复用验证的实际环境优化，未将其算作临时集群SDK外网下载成功。

真实API验收已通过并恢复托管Actions；Tasks e352/e4仍在运行/排队，原20分钟不变，手动PG/Mongo和Rust原业务workflow尚未结束。自动测试成功不能替代这些实际业务结果。

## 2026-10-28 04:45：准备预算与停止状态延迟修正（验证中）

Tasks原固定fe3计划的CI e35240de最终interrupted，实际supervisor stderr明确记录owned act containers are still running；静态检查/编译9分21.33秒、Atlas59.90秒、迁移1.41秒，已进入race，尚未获得断言结果。原20分钟包含此前约7分钟runner及镜像目录准备。公共标准库层有所复用，但不足以单独解决总预算；保留失败历史，不改写为已确认的业务断言失败。自主排队image e4bf1c97已明确cancelled以便换新策略重跑，不取消外部push。

新实现将管理员镜像准备独立限制15分钟，之后完整保留原workflow预算；Pod deadline同步增加有界准备额度。杀停改为5秒信号请求加20秒总窗口内轮询确认状态，继续fail closed，不等待overlay删除。专项race PASS15.389秒（executor）/1.574秒（kube）；make verify完整通过，含35前端单测与14浏览器31.3秒。新的真实临时k3s增加同Pod准备时冻结executor65秒、超过原workflow一分钟后恢复，以及busy Node/2000小文件/256MiB后台helper的超时ACK回归；专项与全量尚待完成，尚未部署新源码。

Rust原workflow已由真实push 8e265947触发run50d91035，正在编译；原publish=false保持，不能把触发视为验收成功。API完整原workflow已通过，Tasks两个入口及手动PG18/Mongo7仍待完成。

## 2026-10-28 04:56：新准备策略专项通过并部署

c1d1929已提交/推送；真实临时k3s专项PASS507.893秒，act子场景342.68秒，包含准备时冻结executor65秒后同Pod成功执行原一分钟workflow，以及busy Node/2000小文件/256MiB helper超时ACK、缓存、取消、重启及失败；临时k3s30b53a078448和registry19d383bba192均已清理。全量Testcontainers另行进行，不能将专项称全量通过。

已rollout server724e776d…与supervisor083b2a4d…，保留ubuntu工具1f8ecd0f/Rust工具、worker selector、CPU1/3、内存4Gi、data24Gi、并发2及原活跃Pod UID。Tasks原fe3/固定计划CI新7f025d00、image86901c7e已入队，仍为原20分钟；既有失败/取消attempt完整保留。Rust50d91035原test九步成功，image构建进行中。etcd当前无告警、leader=1，P99 fsync约30.6ms/commit50.3ms；该现场健康检查不替代剩余实际业务验收。

## 2026-10-28 05:02：Rust 原始 workflow 完整通过

真实push8e265947/run50d91035的原test九步及image五个执行步骤均success，手动publish条件在普通push下按原定义skipped。release镜像本地ID004cbb4536dafdb8ee804fed992b54134f18df31ac6b269a8e497ae7096e6f83；原smoke明确PASS容器UID、只读root、health/HTTP/metrics、SIGTERM及脱敏。managed-test-artifacts以原Dockerfile target构建3分23.82秒，随后在同release镜像内原两项managed测试全通过20.14秒，涉及双transport drain/retry与SIGTERM真实pending job关闭ACK；没有连接真实Steam、执行生产operator或发布/部署。GitHub Checks已核对success，托管Actions恢复。

环境使用显式Rust/PowerShell profile及已记录的homelab自定义Rust1.97 Debian builder alias，不声称该alias与上游官方镜像字节相同。该实际任务启动于本次准备预算部署前，保留当时supervisor快照；新source c1d1929由专项及仍在执行的全量回归另证。Tasks原两入口与手动PG/Mongo仍待完成。

## 2026-10-28 05:24：新准备策略完整自动回归通过

c1d1929全量Testcontainers PASS1653.055秒：27个必选叶场景通过，2个依赖外部私有业务目录的可选fixture跳过，独立SDK checksum拒绝场景通过。act339.39秒（含65秒准备冻结/原一分钟执行预算、busy Node与大写层超时ACK/取消/重启）、Rust98.68秒、大缓存217.61秒、自动CD97.90秒、真实setup SDK11.96秒、浏览器56.18秒、GitHub登录授权/重启83.05秒、GC17.27秒。公共Action源在持久化前两次503，第三次有界重试成功，不跳过原Action或运行断言；SDK为校验后官方归档预载，不计公网下载。临时k3s3a08cb3cbb1a与registrya7168f1f8692均已清理。与本次make verify及专项组成完整自动验证；真实Tasks的CI/镜像/手动PG-Mongo仍需独立收尾，不能以自动测试替代。

## 2026-10-28 05:30：Tasks 冷路径预算仍不足，限定 worker CPU 突发上限

3CPU原固定计划7f025d00明确timed_out；静态检查/构建9分39.10秒、Atlas59.52秒、迁移0.95秒，race已有多个handlers与internal包通过，但原20分钟内尚未全部结束。supervisor实际stderr记录job finished with state timed_out，终态ACK/杀停确认成功，之前interrupted问题本轮未重现。不能因此宣称冷workflow通过，也未延长原20分钟或删减测试。

核对节点及现有准入后，只将homelab ubuntu-latest引擎CPU limit由3改为worker物理4核边界，request仍1；Rust保持3。内存request=limit4Gi、act-data24Gi、worker-only及并发2保留，仍依赖节点准入/真实余量，不保证繁忙worker能持续提供4核。当前Pod不回写；自主旧3CPU image重跑86901c7e明确cancelled留证，新同fe3/固定计划CI7d1b8239、image54637ffc已入队。只替换本次自主诊断运行，不取消外部push。

变更前etcd无告警/leader1、P99 fsync39.35ms/commit53.74ms，Web HTTP200/Deployment ready1/Flux revision564223da和原镜像digest保持。本次仅部署配置调整，源码自动回归仍为c1d1929的make verify、专项及完整Testcontainers通过；4CPU实际可见性、原workflow成功与后续PG/Mongo仍需另证。

## 2026-10-28 06:12：Tasks 原始 workflow 的两处失败已定位

4CPU可见性已在真实Pod验证（内核quota=400000/100000、Docker NanoCpus=4e9、Node availableParallelism=4，内存4Gi），原固定fe3计划CI 7d1b8239最终failure而非timeout：静态检查/构建9分25.02秒、Atlas60.23秒、迁移1.10秒、race8分32.73秒返回exit1，checkout post及终态ACK正常。race暴露internal/lake初始化SIGILL和online/engine的TestEngineStopsWritingWhenFenced时序断言。回查此前3CPU 7f025d00日志也已有lake SIGILL；其最终超时属实，但不能将全部问题归因为CPU预算。

engine生产实现会先取消并join旧worker，再报告OwnerLost；原测试在异步提交尚未确认fence时就记录读计数，可能把合法的fence前读取误判。业务库本地测试修复7c5d09a等待这个现有quiescence信号，不改生产逻辑或删除断言：整个engine包race重复30次PASS38.826秒，目标回归race重复200次PASS26.550秒；尚未推送，原Linux/Go1.26.4 workflow待重新验收。

node3是无AVX/AVX2的Intel N5105；校验官方发布SHA256后，DuckDB2.0.0独立CLI在同worker的限额临时容器中同样SIGILL，ptrace记录故障指令字节c5f81005…（AVX VEX编码）。[上游2.0构建参数](https://github.com/duckdb/duckdb/blob/v2.0.0/scripts/architecture_flags.cmake)默认Linux amd64 CLI采用x86-64-v3，而EXTENSION profile采用x86-64-v2；该硬件与原生依赖二进制不兼容，不能通过调整Go并发修复。正在本机限额交叉编译同版本/固定源提交的兼容共享库（初始2CPU/4Gi，后改4CPU/6Gi与3个编译任务；集群未参与编译），拟通过[官方duckdb_use_lib机制](https://github.com/duckdb/duckdb-go-bindings/tree/v0.20000.0#dynamic-libraries)显式配置可选执行镜像；尚未完成或部署，不提前称成功，不替换模块缓存或降级依赖。

另一个原fe3镜像入口54637ffc在静态检查/构建8分19.92秒成功后，下载Atlas遇到curl TLS错误35，按原定义failure、镜像任务skipped，未进入race；这是独立外部下载失败，不能冒称重现同一业务断言或镜像发布成功。上述自主诊断历史保留。当前etcd无告警/leader1、P99 fsync26.6ms/commit49.4ms，Web HTTP200/ready1、Flux564223da及部署digest保持。源码c1d1929自动验证已齐备；Tasks原CI、镜像和手动PG18/Mongo7仍未完成。

## 2026-10-28 06:24：DuckDB CPU 兼容工具镜像验证并部署

新增可选`tools/duckdb`构建脚本/镜像配方、原生C API探针及独立Go驱动Testcontainers回归，不增加控制面依赖或常驻服务。DuckDB仍为2.0.0/固定源d54cbbe3df17e8e5ce68312f483b4155836112aa，源归档SHA256 e2b89ce6…；Debian12 GCC12跨编译的EXTENSION/x86-64-v2共享库SHA256 9b758e8a960213b19e3b653848a27b4717351bdcec96d3dc33c49d977a507b73，包含core/json/parquet/icu。管理员显式选择的镜像设置官方duckdb_use_lib链接tag/搜索路径，原workflow和Go模块校验不改；不承诺其他DuckDB API版本或默认预编译包的所有可选扩展。

自动验证：本批make verify完整PASS（Go race/进程内集成、构建/lint/generate、35前端单测、14浏览器32.8秒）；独立Testcontainers PASS35.310秒，真实Go1.26.4驱动race重复两轮，版本/聚合/JSON/ICU时区/Parquet写读均通过，先执行原生C API聚合探针。该amd64容器在本机arm64环境运行，不单独作为物理CPU证明。此前c1d1929核心完整临时k3s回归PASS1653.055秒仍对应当时源码；本次没有改控制面或执行协议，不将新增可选工具镜像专项称为全量k3s重跑。

实际集群验证：候选固定镜像在node3/N5105以独立非root、只读root、无Kubernetes token、0.5CPU/256Mi Pod执行原生SQL，明确PASS sum=4950；现场flags确认无AVX/AVX2，probe Pod已删除。镜像zot.k.mygo.rocks/forgelet/executor-act-web-tools@sha256:6ace4272df85694d4c9addd94eed64e3ce7c8d69fa04bc414c8706a6c8edc01f新增压缩层47,178,231字节，固定基础1f8ecd0f及公共Go标准库缓存保留，没有业务源码/模块/token预热。兼容库在本机4CPU/6Gi上以3个编译任务完成，未占用集群编译。

已只替换homelab Ubuntu runner镜像并rollout，server724e776d/supervisor083b2a4d、Rust镜像及CPU1/4与1/3、内存4Gi、data24Gi、并发2/worker隔离/所有镜像别名保持。业务测试同步修复7c5d09a已真实push；三个workflow YAML与原fe3字节一致，GitHub原CI1b17a3c4和image221882fe已接收并进入运行/等待。该触发不是成功验收，原CI/镜像、Checks及手动PG18/Mongo7待实际结果；10.6e/10.7b继续未完成。

06:33追加：实际CI Pod804eb421的job容器镜像ID6659fec9与候选工具一致，直接读取Go环境确认duckdb_use_lib、固定库搜索路径及HTTP/1.1设置生效；setup-go原cache-hit=false，正在原静态检查/构建阶段。独立配方增加显式amd64 runtime平台（源码仍用build-platform交叉编译），Dockerfile frontend检查无告警；不改变已部署产物。仅本次自建的本机交叉编译容器已清理，owner的lg-multiarch builder保持。

## 2026-10-28 07:00：真实 Tasks 结果与 AVX worker 调度方案（等待额外部署授权）

7c5d09a真实冷CI1b17a3c4的静态检查/构建9分28.06秒、Atlas60.92秒、迁移1.43秒成功；race明确`internal/lake` PASS1.073秒，原DuckDB初始化SIGILL没有重现。原fencing测试未再报告失败，但同包`TestTranscriptUnclassifiedBacksOffWithoutCharging`暴露独立时序问题：第四条CM记录在fetch goroutine返回前生成，测试立即stop，可能取消尚未处理该结果的event loop，导致原golden四条attempt paused实际只有三条。最终workflow仍到原20分钟timed_out，race部分失败和超时同时留证；不能称原workflow成功或只有CPU不足。旧原image221882fe属于我们自己的7c验证push，因已知需要下一测试修复而明确cancelled，未取消owner额外push。

业务修复c836ca1等待第四个已处理的attempt paused事件后停止；保留原超时、零commit断言和golden字节，不改生产逻辑。目标race重复500次PASS30.111秒，整个engine race重复30次PASS38.625秒。已推送[独立修复分支](https://github.com/shitamachi/steam-tasks/tree/codex/tasks-transcript-quiescence)，尚未推送remote main，以免在未准备好的环境重复触发已知失败；原三个workflow YAML保持。等待确认期间已恢复Tasks原GitHub托管Actions设置enabled=true，其他已验收仓库不改，未创建手动PG run。

完整数据库验收还有硬件前提：[MongoDB官方说明](https://www.mongodb.com/docs/manual/administration/production-notes/)要求现代amd64的mongod使用AVX，换DuckDB库并不能让Mongo7获得该CPU能力。实际只读检查node2现有系统Pod中的/proc/cpuinfo，确认i5-4210H具备avx/avx2/fma/bmi1/bmi2；node3/N5105缺AVX。node2现有预留为3300mCPU/7214Mi内存，allocatable为4CPU/10032660Ki，不能承接原1100m/4352Mi执行Pod。没有降低任何已有服务或CI的内存预留来制造容量，也没有向控制面安排重任务。

已准备未执行的方案：Windmill app无数据卷、单replica，现有限制2Gi（Pod默认request同为2Gi）、RollingUpdate maxUnavailable=0/maxSurge=1且Ready。只新增nodeSelector使它从node2滚动到node3，所有image/env/资源/数据库与worker配置保持；服务端dry-run通过。然后Ubuntu CI只选择已确认AVX2的worker，CPU request500m/limit4、内存request=limit4Gi、supervisor100m/256Mi，合计600m/4352Mi；node2预期总预留3900m/9518Mi，在当前allocatable内，仍需执行前重查容量与业务健康，不能保证CPU突发吞吐。Rust和并发2保持。迁移涉及Forgelet之外的Windmill服务，因此已单独向owner请求确认，未修改Windmill、节点标签或该CI配置；等待时间不作为授权。proposal/dry-run与容量计算保存在本机私有证据目录，未提交潜在配置凭据。

当前所有本批执行/诊断Pod和本机临时编译/Testcontainers容器已清理，owner的lg-multiarch builder保持。最终etcd无告警、leader1、P99 fsync12.0ms/commit15.3ms，Web HTTP200/ready1、Flux564223da和部署digest保持。10.6e/10.7b仍未完成，剩余为准备AVX容量、合入测试修复后原CI/镜像/Checks/缓存及手动PG18/Mongo7；不以本地回归或计划替代实际运行。


## 2026-10-28 10:16：跟随 Tasks 移除 MongoDB，撤销额外迁移方案

owner确认已移除MongoDB，已fetch并核对main最新04f3dec（移除提交40af05d）。当前运行代码、Go依赖与容器测试不再使用MongoDB；少量历史说明及拒绝旧backend的配置测试不构成MongoDB运行依赖。原reliability.yml仍保留20分钟、完整short/race、手动PostgreSQL输入与postgres:18-alpine。因此本轮不再要求Mongo7/AVX，不执行Windmill迁移、不改node标签或CPU request；旧方案标记superseded，业务代码更新优先于此前迁移授权。

owner04f3dec的原CI dfe66cb8已完成但failure：queue容量取消测试在worker尚未claim时取消，断言期望1个已执行任务、实际0；不是MongoDB或DuckDB非法指令。原image050d1da4仍运行，保持原任务，不取消owner push。候选只修测试同步：transcript等待已处理事件、queue先等执行回调开始，再保留原取消/claimed/pending断言；workflow与golden字节不变。目标queue race500轮PASS7.536秒；相关两包short/race30轮PASS（queue4.244秒、engine36.605秒）。真实PG18回归尚在运行，候选尚未push main，不将局部测试称完整原workflow验收。


## 2026-10-28 10:38：统一 transcript 结束条件与匹配 CGO 的标准库缓存

owner04f原image050d1da4最终timed_out且原image构建skipped；race还记录TestTranscriptExplicitNoPlayerCountSleeps缺少dormant事件，不能只归因为冷CPU耗时。该用例与此前unclassified一样，在worker记录commit后、event loop处理结果前就stop。候选业务修复bd3cdc3统一相关场景，要求原commit条件和最后attempt语义事件同时满足，resource fault等待已处理pause；原golden/超时/生产代码不改。全部transcript race重复300轮PASS77.006秒；相关engine/queue short-race30轮PASS39.840/4.270秒。前一候选c942本地全仓库short/race51个有测试包通过（Go1.27.3/darwin arm64），queue真实PG18 Testcontainers回归PASS98.654秒，均与尚待Linux原workflow分别记录。自主c942两入口已明确cancelled并留证，为完整修复/新工具镜像重跑做准备；owner运行未取消，托管Actions已恢复。

独立断网镜像检查确认：工具层设置CGO_LDFLAGS后runtime/cgo出现build ID mismatch，依赖它的部分公共标准库缓存失效。新增tools/duckdb/warm-std.sh，在最终链接参数下只重建Go1.26.4公共std的普通/race缓存，并检查两种模式没有stale项。构建发生在本机2CPU/3Gi、无网络容器，不含应用源码/私有模块/token，也不伪造setup-go仓库缓存命中。只导出新增275个hash缓存文件与脚本，不打包其他容器差异；额外压缩层18,578,348字节。候选固定镜像c1726fc1保留原6ace的DuckDB库和全部运行配置。

自动验证：make verify完整通过（含35前端单测、14浏览器30.3秒）；候选真实驱动Testcontainers PASS35.509秒，新增标准库两模式有效性断言，原native SQL及Go1.26.4/race×2、JSON/ICU/Parquet全部通过，临时容器已清理。该工具层专项不冒称重跑完整k3s；控制面/执行协议未改，此前核心完整回归1653.055秒仍单独留证。尚未部署c172工具、未push业务bd3，原CI/发布/PG18继续待真实结果。


## 2026-10-28 11:33：node3 原测试通过但缓存收尾超时，执行已批准的容量迁移

c172工具镜像已部署（只增加匹配CGO参数的公共std缓存），实际node3 job镜像ID40816453…与候选一致。业务bd3cdc3真实push触发原CI080dbb1d和image9a301746；CI原静态检查/构建8分54.286秒、Atlas68.728秒、迁移0.900秒、完整short/race8分9.962秒全部成功，engine3.120秒/queue5.505秒/lake1.150秒，原golden和测试断言不改。Codecov无私有仓库token，外部上传失败，按原fail_ci_if_error:false返回success13.495秒，不计外部覆盖率上传成功。然而原20分钟在setup-go post的Go缓存tar/zstd打包阶段到期，叶任务timed_out、整个CI failure，不能把测试通过称完整CI通过。自己的同批image9a30已明确cancelled避免再消耗已知紧张的冷路径；owner运行未取消。

MongoDB移除后原AVX理由已撤销，但新实测证实N5105上的冷编译加缓存收尾仍超预算。因此沿用owner已明确批准的同一Windmill滚动迁移/容量方案，目的改为验证较快node2上的原workflow；未再次扩大操作范围、未放宽原20分钟、未减少检查或完整4Gi内存预留。Windmill app仅新增nodeSelector指定node3，保留原2Gi、无数据卷、maxUnavailable0/maxSurge1、镜像/env/其余spec完全相同；新实例拉取外网慢时旧实例一直Ready。经现有SSH管理账号，将node2缓存的同一镜像以15MiB/s上限流式导入node3的containerd，传输1,472,793,600字节，无额外Pod/hostPath/凭据/镜像地址修改。新旧imageID严格相同de85c0d6…，node3 Ready1，旧实例已退出；服务根路径HTTP200、api/version确认1.789.0。

迁移后重新核对node2预留3300mCPU/5166Mi内存，allocatable4CPU/10032660Ki；执行Pod合计600m/4352Mi后3900m/9518Mi，满足当前准入。Ubuntu engine CPU request500m/limit4、内存request=limit4Gi、data24Gi，仅选择execution=true且hostname=node2；supervisor100m/256Mi、并发2保持。Rust、server/supervisor镜像、runner c172、镜像目录和其余配置逐项对比不变，没有新增AVX节点标签。node2 root空闲约67Gi，未把工作转移到控制面。Windmill只迁移已有常驻服务，没有新增空闲执行服务。

同一bd3真实push的不可变计划已通过管理API重跑CI5865abfb/image7aaf3b92，保留原失败/取消及固定Action SHA；不是重新解析tag或伪造首轮通过。CI Pod ef5f66fc已实际调度node2并进入原workflow，最终CI、缓存、镜像、Checks和手动PG18仍待结果，10.6e/10.7b继续未完成。当前etcd无告警/leader1，P99 fsync30.4ms/commit53.2ms；Web HTTP200、Flux564223da及业务部署digest保持。所有本机镜像缓存准备容器已清理，owner lg-multiarch builder保留。


## 2026-10-28 12:37：原始 CI/镜像已验收，大 Go 缓存需要提升有界对象上限

同一bd3提交在node2重跑CI5865abfb/image7aaf3b92均success；静态检查6分13.901秒、Atlas59.774秒、迁移0.708秒、完整short/race6分26.866秒，缓存post1分14.364秒正常返回并收到终态ACK，首次明确完成原20分钟冷CI。原image callee及build-push全部成功，GitHub Checks completed/success；registry.shitamchi.com/steam-task的latest和sha-bd3cdc3与Action输出digest f557195fc3b0e28b8906b80515d148d121c378ca5dbef63b7f0ee406ff8a6a38一致。可复用调用的call_gate/call_result只有控制结果、没有shell step，验收脚本据此分别检查gate成功与叶任务完整真实step结果，不将其误判为缺失执行。

仍未验收热缓存：实际Go归档超过当前1Gi对象上限，setup-go cache-save警告cache object size exceeded后按原定义成功返回。不能把这次CI成功当作缓存保存成功。原仓库YAML不改，正在把显式缓存对象上限改为2Gi，默认256Mi、artifact256Mi及全局总存储预算保持；v2 block上限按对象预算有界到2048，暂存主预算仍对象两倍。跨worker缓存传输与认证后读取期限使用5分钟，artifact保持2分钟、传输总体重试预算仍5分钟，父Context/原workflow deadline优先，取消仍立即生效；没有放宽原20分钟。此次暂停的仅是自己的验收读取脚本，避免在缓存修复前自动启动PG手动流程，没有取消已成功的原CI/镜像。

自动验证：相关blob/kube/executor race通过1.805/1.997/33.016秒；加入HTTP期限、较短父Context、真实HTTP等待响应取消与认证前不延长期限的回归后，executor/server/blob race分别28.772/35.532/1.518秒通过。最新make verify完整PASS，35前端单测和14浏览器32.5秒。

真实临时k3s扩大原BuildKit缓存用例为1120MiB不可压缩层，显式2Gi对象/4Gi全局测试预算，冷/热、实际RUN CACHED、原UID恢复、持久缓存重启、发布digest、失败阻断、取消/清理和脱敏均PASS；专项653.769秒，叶场景532.22秒。初次使用扩大的tmpfs PVC出现EOF并保留失败349.558秒：tmpfs数据计入写入容器的cgroup内存，与生产磁盘PVC不同。修正只将临时集群存储复制到其自身可回收磁盘后重启，保留安装清单的server512Mi上限；没有修改生产内存或跳过大数据断言。测试容器已清理。大数据专项对应上限/流式路径；后加入的5分钟策略由独立HTTP行为单测验证，包含二者的当前源码全量Testcontainers正在执行，不混称已经全量通过。缓存2Gi/新传输策略尚未部署，热缓存与PG18继续待实际结果，10.6e/10.7b仍未完成。


## 2026-10-28 13:09：2Gi 缓存策略已部署，完整回归与实际缓存验收中

源码3bb6814已推送，server a28ffec4、supervisor ff812b00已部署；Ubuntu工具镜像c1726fc1、node2选择、引擎500m/4CPU与4Gi、并发2及6Gi总blob预算保持。原bd3快照重跑a5888f0a正在执行，待确认真实Go归档超过1Gi且成功保存，再自动重启控制面核对元数据持久性并运行原手动PG18 workflow，要求setup-go实际cache-hit=true。尚未把这些结果标为通过。

完整Testcontainers已通过1120MiB不可压缩层的冷/热、重启、发布digest、失败与取消场景，其余场景仍在执行。核对九个业务源码的Go/Rust/JS/TS/workflow与执行脚本没有Mongo7引用后，只从Ubuntu公共镜像预取映射移除mongo:7.0；registry对象、其他镜像、运行中任务及实际数据库不改。配置随上述已计划的server重启生效，不再为已移除的依赖预拉取镜像。Windmill已完成授权迁移至node3，原因与健康证据见前文，不再等待迁移授权。


## 2026-10-28 13:12：当前源码完整 Testcontainers 回归通过

3bb6814完整回归PASS2360.406秒，27个必选叶场景通过，2个需外部私有业务目录的可选fixture SKIP；独立1120MiB BuildKit大缓存场景777.28秒、act382.68秒、Rust102.60秒、真实SDK71.94秒、浏览器34.92秒、登录授权/重启115.28秒、保留清理17.33秒。实际Cold/Warm缓存与原UID/重启恢复、失败阻断、取消/清理、脱敏均通过，临时k3s/registry容器已回收；本机仅保留owner原lg-multiarch builder。35前端单测与14浏览器的make verify结果见前文。

真实a588缓存验收当前被原Atlas latest公网下载拖慢，非Go静态检查失败：约137.8MB下载只有约80KB/s，HTTP/1.1与默认协议对照相近，本机相同URL约88KB/s。原20分钟不改，不用其他二进制替换或跳过迁移检查。此下载未完成，原大Go缓存保存/重启命中及PG18仍不能宣布完成。13:09复查业务Web HTTP200、ready1、Flux564223da；etcd无告警、leader1、P99 fsync11.1ms/commit15.3ms。


## 2026-10-28 13:16：实际缓存补验因公网依赖超时，未启动手动 PG18

a5888f0a最终failure，执行叶10764894明确timed_out：静态检查/构建6分25.14秒成功，随后原Atlas latest下载到原20分钟期限，未进入迁移/race，setup-go post未执行，不能记作缓存保存成功。控制面收到明确终态并回收Pod，原失败日志完整保留；验收脚本按失败停止，未重启server或创建手动PG18，前述mongo预取CM改动尚待下次正常重启生效。旧5865/7aaf原CI/镜像成功证据保持，但大缓存与PG18仍未完成。

有界下载对照：原URL默认/HTTP1.1、本机、三个官方DNS A地址及集群已有mihomo代理均约54–143KB/s；flybit代理TLS握手失败。没有更改代理规则、节点网络或workflow，没有反复启动已知慢路径。诊断只读取公开文件小范围数据，临时port-forward均已关闭。已向owner询问是否接受将Tasks的Atlas安装改为固定版本/校验和及工具缓存，保留迁移校验、所有原测试与20分钟；尚未修改业务YAML，也不将未回复当作同意。

13:16最终健康复查：业务Web HTTP200、Deployment ready1、Flux仍564223da；etcd无告警、leader1，P99 fsync15.4ms/commit26.5ms。已无本批executor Pod或Testcontainers容器；Windmill app Ready1/1，原镜像和2Gi预算保持。

13:18在所有业务attempt已终态、无executor Pod时，正常重启控制面以应用Mongo预取清理；rollout成功，管理API可读，仍为a28ffec4/ff812b00与原预算。这次空闲重启只确认配置生效/控制面就绪，不作为尚未保存的大Go缓存重启验收。Atlas优化选项仍待owner选择，原业务workflow保持。


## 2026-10-28 15:04：按 owner 授权，将 Atlas 固定工具迁至内网 Zot

owner明确接受改用内网Zot。一次性获取官方标准版Atlas v1.3.0/Linux amd64，125,569,080字节，核对官方SHA256 cfc773e5b4e845bc01d680390c174648938a7f88bf30e5a2c83ae85217c21587；作为OCI artifact原始二进制层发布到已有公开上游命名空间forgelet/dockerhub/arigaio/atlas-cli，manifest 9f00de5842f4ce5be9a8d3f9700c79045442fb7d10b149a2adb09c54de6836d1。匿名流式下载后再次校验完整SHA，匿名写入401；不扩展ACL或给workflow写凭据，不新增服务/PVC。官方公网首次分片下载曾有TLS错误，仅在校验最终官方完整SHA后才发布；不以半成品替代。发布脚本、固定source与说明保存在tools/atlas。

Tasks业务提交f5cff55已真实push到main：明确授权修改的是Atlas安装及新增actions/cache@v4工具缓存，其他原CI/镜像入口、迁移校验、全部业务测试和20分钟不变；不再声称reliability.yml与旧版字节完全相同。安装从固定Zot blob摘要获取且独立SHA校验，损坏缓存重新获取，下载失败/错误hash/截断均不覆盖已有安装，临时文件回收，成功原子替换，无公网回退。新增脚本HTTP行为/race20轮PASS10.322秒；root make verify PASS（35前端、14浏览器31.5秒）。新Testcontainers专项PASS11.170秒，使用与生产相同的c172工具image配置40816453，在真实Linux二进制下验证两套业务迁移、断网热缓存、损坏缓存重取以及修改迁移后的真实checksum拒绝，容器已清理。控制面/执行器代码未变，既有完整2360.406秒回归与本次新增专项分别记录。

真实push初期GitHub installation token发生临时transport错误，事件持久化后自动重试，随后CI c6198848与image d1ea2769均创建；原托管Actions已恢复enabled=true。同一server的无凭据网络探针随后默认HTTP2 GET200/POST401正常，HTTP1出现EOF；没有把HTTP1强加给控制面或改网络/代理规则，临时探针已删除。image的reliability先获得node2，CI等待容量；验收脚本据真实成功叶任务核对>1Gi缓存归属，不假设两个workflow的执行顺序，也不取消任务。完整CI/镜像、真实Go缓存保存/重启命中、手动PG18仍待终态，10.6e/10.7b保持未完成。


## 2026-10-28 16:20：真实 1.48GiB 缓存与重启通过，修复 runtime Atlas 的失效镜像依赖

f5原image入口的reliability/c9bcc842成功，Atlas冷安装4.141秒、迁移0.351秒；实际Go cache存储对象1,592,818,688字节（约1.48GiB）由该成功叶任务保存，没有size exceeded/Failed to save警告。CI c6198848在独立新Pod上setup-go和Atlas cache均true，完整成功；之后server实际重启并Ready，缓存id/digest/size保持一致。完整元数据及cold owner证明已保存，不将工具cache-hit误报为Go cache-hit。

同一f5镜像build-push/f589812d失败原因独立：Dockerfile的atlas-runtime引用registry.shitamchi.com/steam-task@0f79b128…，registry返回not found。该失败留存，PG18尚未启动；不伪造完整镜像验收。按本次owner将Atlas改用Zot的授权，同步将runtime工具stage改为scratch + ADD --checksum --chmod=755，使用与CI相同的固定Zot二进制；其余builder/runtime配置、业务代码及原workflow测试/20分钟不改。

实际BuildKit导出目标stage通过（原CLI SHA、mode755一致）；新增Testcontainers构建实际Dockerfile的target并读回SHA，故意错误digest必须明确拒绝。初次fixture错误使用classic build API、以及负例错误文本匹配过窄的失败均保留；改为明确BuildKit模式及要求digest mismatch同时含实际/预期hash后，安装器+Dockerfile两个专项最终PASS15.207秒，临时容器/fixture镜像已清理。最后lint0 issues；运行时Go代码仍不变，既有make verify/完整回归保持适用，不混称新版fixture曾在早前完整回归运行。

业务新72bd3ba已提交并真实push，原两个入口重跑后再验收镜像/Checks及原手动PG18；cached Go和Atlas可跨此Dockerfile-only提交复用，完整任务仍待终态。f5失败、bd3成功与新提交结果分别保留，不覆盖历史。


## 2026-10-28 17:02：Zot 两处安装均通过，原镜像发布遭遇 registry manifest EOF

72bd新CI3891c1dd完整success，控制面重启后的新Pod实际恢复Go归档约1519MB（metadata对象1,592,818,688B）、Go与Atlas cache-hit均true；静态检查/构建40.008秒、short/race52.865秒、Atlas安装2.448秒。镜像入口2d237的reliability同样全部成功（race52.228秒、Atlas缓存安装2.725秒）。

build-push50264714完成真实构建：Atlas固定Zot ADD/checksum约1.8秒，主程序194.3秒、其他三个二进制3.3/1.0/0.9秒；APT下载曾慢但随后正常完成，没有变更源或跳过运行层步骤。sha-72bd3ba已经发布，registry实际digest5a6c8ecce45f7a927ff275e7a8e03c7ce3bf60b68fe8f40eea21a41aa1e2af5a；随后PUT /v2/steam-task/manifests/latest返回EOF，整个原workflow仍failure，latest仍旧f557，不计完整发布成功。这不是Atlas镜像/应用编译失败，也未手工改写失败状态或latest掩盖结果。

同一不可变原始计划重跑451a713e，保留72bd源码/Action SHA及完整门禁；原失败留存，没有为这次网络EOF改源码、预算或公共代理规则。数据库验收与远端发布独立：已按原workflow_dispatch、postgres:true创建唯一手动f7460c7e，真实PG容器observer已启动；当前先运行重跑的reliability，手动任务等node2容量。尚未宣布PG18或完整发布成功，10.6e/10.7b保持未完成。最终release只读/断网/非root的Atlas smoke将在实际成功发布后按digest运行。


## 2026-10-28 17:31：真实 PG18 找到严格时间断言精度错误，保留断言后修复

72bd原手动f7460c7e最终普通failure、非timed_out；Optional PostgreSQL integration完整执行13分1.231秒，实际观测154个postgres:18-alpine实例及Ryuk，唯一失败为TestRecordShortfallsUpsertsAndSchedulesRecheck，first_seen_at必须保留的严格相等断言。其余包继续执行完成，无第二个失败。没有在失败后改状态或将其称数据库验收通过。

生产upsert明确不更新first_seen_at。真实本机PG18复现用带额外123ns的输入，读回时间恰少123ns，证明差异来自PostgreSQL timestamptz的微秒分辨率（[官方PG18类型说明](https://www.postgresql.org/docs/18/datatype-datetime.html)），不是upsert覆盖。测试输入改为Truncate(time.Microsecond)，原first_seen_at严格相等/attempts/重查安排/成功清除断言保留，新增observed_at严格前进一分钟断言；生产逻辑、SQL、workflow、timeout均不改。真实PG18/race重复5轮PASS48.989秒，复现前失败8.868秒也完整留证。业务测试修复cfd1ca0已push main。

只取消了我们自己尚未开始构建、等待容量的72旧镜像验收重跑451a713e，保留已通过的reliability与原registry EOF失败，没有取消owner任务或正在收集完整PG结果的f746。cfd真实push CI35423f4b/image6178be2b已接收，托管Actions恢复true；旧PG运行/终态/服务容器证据单独归档后，按同一原workflow、postgres:true创建新0b52b754，不复用旧失败为成功。新CI/镜像/PG18及最终发布镜像Atlas smoke继续待终态，10.6e/10.7b仍未提前勾选。


## 2026-10-28 18:47：Zot 镜像缓存与 Ryuk 生命周期对照

owner补充授权：需要下载的镜像可直接缓存在集群现有Zot。继续使用固定digest及显式profile镜像映射；公共上游镜像与私有业务镜像分开命名空间，复用现有权限，不新增常驻代理或Docker服务。Atlas固定二进制已通过Zot获取，现有引擎/Ubuntu工具及Alpine等依赖也使用Zot。此次Ubuntu工具镜像只变更ENV，直接复用Zot中所有现存layers，避免重新下载/上传大工具层。

最新cfd原CI35423f4b完整success；镜像6178be2b的reliability及实际构建通过，但最终PUT latest仍EOF，sha-cfd1ca0已发布，digest5c2b000e03dbd2ee22d74bba2d1f2bbc4a632fbdc41a5a204ab291067031bdf1。使用相同凭据的独立小镜像crane、Docker29、Docker28.5.1以及集群内Docker28.5.1多标签对照全部通过；不能认定Docker版本或基础权限是唯一原因。18:22操作员仅重试该已存在digest的最终manifest写入成功，latest与sha标签一致；原workflow仍failure，不计自动发布通过，也不据此勾选阶段。尚未擅自将业务发布目标从外部registry改成Zot。

将该私有业务镜像缓存进Zot时，远端到Zot的流式copy遇到Zot现有60秒请求读取超时，日志证明请求体读取过慢，Zot无重启/告警；改为先本机完整下载和校验，再通过内网上传，保留Zot超时/预算。下载尚在执行，不宣称已缓存成功。集群诊断Pod、临时Docker引擎与port-forward已回收。

cfd原手动PG18 0b52b754的时间精度修复已验证：原失败包handlers/steam_detail成功20.776秒。但另一个包出现复用Ryuk时等待端口60秒超时，后续容器重新创建成功；整体最终到原20分钟timed_out，保持失败。独立Go Testcontainers v0.44.0双进程/同父session对照：间隔15秒，默认10秒宽限创建新Ryuk，工具镜像2分钟宽限复用同一Ryuk，真实Testcontainers PASS80.757秒，容器与跟踪到的Ryuk均回收；这验证生命周期策略，不冒称已精确重现所有业务失败时序。新增tools/reaper配方与可选回归，Ryuk保持启用，fixture显式清理及Pod结束/取消清理保持；异常断连自动清理可能多等待至2分钟，无额外常驻进程。

make verify通过（35前端单测、14浏览器32.1秒，Go race/集成、构建/lint/generate），之后集成build-tag lint单独执行0 issues；首次与make verify并发时embed dist被生成过程暂时清空导致typecheck失败，生成完成后重新检查通过，不改源代码掩盖错误。Ubuntu新镜像90ad0dc507bf64c1e3bc81b3ea09512dfcd41fe9047e71ff0671c2dcee5f761e已经部署：与c172逐项核对rootfs相同，只有RYUK_RECONNECTION_TIMEOUT=2m ENV变化；配置只改Ubuntu act.runner_image，server/supervisor/资源/并发/Rust/镜像映射保持。空闲时rollout成功，原cfd/固定计划及postgres:true重跑eec5d4f46055b163faef1480c467aa27，真实PG18验收继续。核心Go运行时代码未变，完整2360.406秒回归、新Atlas15.207秒与新Ryuk80.757秒分别记录，不能混称后两者参加过早前全量回归。


## 2026-10-28 19:38：按 owner 授权，将 Tasks 应用镜像发布迁至 Zot

owner明确选择应用镜像发布也迁到Zot。本次先迁正在排查的Tasks原镜像workflow；其他已验收仓库和现有业务Web CD的地址不批量替换。业务提交f6f4105734acfe848907bbdca2f7ba99dd1f9f31已push main：docker/login-action目标改为zot.k.mygo.rocks，metadata镜像路径forgelet/apps/steam-task，改用ZOT_USERNAME/ZOT_PASSWORD仓库Secrets；原reliability依赖、Action版本、tags规则、构建/迁移/测试步骤与20分钟保持。生产和回滚清单继续保留各自历史digest，未自动部署Tasks生产服务。

新增专用forgelet-steam-tasks-push账号，仅exact image repository read/create/update，无delete或其他私有仓库权限；公共上游只读、业务镜像匿名拒绝。密码只写本机私有文件、Zot bcrypt Secret以及Forgelet加密/GitHub仓库Secrets，workflow不接收管理员凭据。Zot现有镜像/资源/PVC不变，Recreate rollout成功，旧admin权限保留。最初候选ACL的空用户actions会回退宽泛defaultPolicy，被真实Testcontainers负例发现（其他仓库写入202），未应用到集群；修正为catch-all默认空、显式保留已有唯一admin用户权限、目标exact path单独授权后才上线。

新增可选TestZotScopedPublisher使用真实Zot v2.1.22与隔离测试环境的专用fixture密码，不读取生产凭据；候选实际ACL版本PASS8.162秒，仓库中无密码/哈希的同等policy版本PASS9.513秒，均验证创建/更新latest与digest、读取、admin保留、上游匿名读、跨仓库写/删除/业务匿名读拒绝。早期用仅TCP端口等待过早请求EOF、以及只等/v2/401的错误就绪假设失败保留，改为实际HTTP200/401就绪再验证授权。真实集群重复ACL正/负验证也通过；测试registry容器已清理。make verify最终通过（Go race/集成、构建/lint/generate、35前端单测、14浏览器28.3秒）；首次新fixture未检查Close错误被lint阻断，修正后通过。核心Go运行时代码未变，完整2360.406秒核心Testcontainers与新增专项分别记录。

此前cfd实际业务镜像已完整下载，所有OCI config/layer长度和SHA逐项通过，缓存到私有forgelet/mirrors/steam-task-cfd，保持原digest5c2b000e03dbd2ee22d74bba2d1f2bbc4a632fbdc41a5a204ab291067031bdf1；本机先完整校验再LAN上传通过，未提高Zot超时/资源。对该实际发布镜像以原appuser、read-only、network=none、256Mi/1CPU smoke通过：Atlas完整SHA及v1.3.0，两套迁移校验全部通过。该镜像的外部latest来源仍是操作员补写，不能把旧image617失败改称自动成功。

Ryuk2m原PG18 eec5重跑最终interrupted，缺少最终ACK，不能记作修复通过；观察到136个实际PG18容器及同一个Ryuk，原精度修复和生命周期专项不等于完整PG验收。最后日志停在short/race完成之后；Pod最终回收，需继续收集完整终止原因，不推断为已确认的新业务错误或OOM。10.6e/10.7b与第三批仍未完成。新Zot真实push CI6a95126d/imagea142a862目前执行中，需完整终态/实际registry与Action摘要及精确job Checks核对后才记自动发布成功。


## 2026-10-28 21:28：Zot 自动发布及固定 SHA Action 源码缓存验收

首轮Zot image a142a862失败发生在任何checkout/login/build之前：下载docker/metadata-action@c299e40c65443455700f0fdfc63efafe5b349051的原始公开源码归档，三次均触发既有2分钟HTTP上限；不是Zot权限或推送错误。失败保留，不盲目重试相同慢路径。

新增通用可选镜像预载：管理员将公开Action的原始tar.gz及独立SHA256清单放进supervisor镜像，worker按repository/完整commit查找、验证SHA256与GitHub全局PAX commit header，再用既有32MiB压缩/128MiB展开/10,000文件和路径安全规则提取并原子接纳。新SHA未预置时仍走原下载；声明的包损坏时失败且不走公网。没有改upstream JS、Node执行、workflow/Action输入、取消/ACK/重启语义或timeout，没有新增配置字段、服务、数据库或PVC。源码目录固定为镜像内/opt/forgelet/action-sources，业务不能选择目录/校验表；数据和构建配方在tools/actions，七份公开源码约15MiB，不将大归档提交到Git。

七份源码从官方codeload固定URL获取，逐项核对长度、SHA256及GitHub commit标识。单测/HTTP覆盖精确固定SHA匹配、预载命中零网络、坏hash/缺文件/坏commit/超限manifest与archive/不安全路径拒绝、取消和临时目录清理；make verify通过，Go race/HTTP/SQLite等、build/lint/generate、35前端单测与14浏览器29.4秒。首次lint的大小写错误文本与error比较被阻断后修正，通过结果不覆盖初次失败。实际最终镜像的七份原始归档在非root、read-only、network=none、1CPU/512Mi Testcontainers中全部通过，专项3.36秒（首次专项3.865秒），容器已回收。

Ubuntu supervisor镜像d7ae262a4c6e61885eb6e88bdb0625ae234b1e272606ed99c9a450fd6e9c4153已发布到Zot并部署。逐项核对原ff812的runtime image config相同、base layers为相同前缀；只加新act-worker及公开源码资产。server仍a28ffec4、runner仍90ad0dc5，Rust/其他profiles、镜像目录、500m/4CPU与4Gi、并发2保持。空闲rollout后对同一f6源码/原workflow/完全相同ActionPins重跑eb0e06f3854898dd28b1d8f6bf9fbb76，真实日志确认使用预载源码；原CI6a95与新image的reliability/build全部成功。

实际docker/login-action使用专用Zot账号，docker/metadata和build-push保持原执行行为。registry latest、sha-f6f4105及Action输出全部为sha256:4e9f5830e101409eecc7106b8538c3993fa8e7bdf913fd7f4130256e5c21052c；精确匹配两个workflow的7个新job external_id，GitHub Checks均completed/success，旧失败Checks未覆盖。该新Zot镜像用专用只读访问能力（发布账号本身含read）、原appuser、只读根、断网、256Mi/1CPU运行smoke通过：Atlas SHA/v1.3.0及两套迁移校验均成功。源仓库checkout和Action内部外部请求仍保留原网络要求，不把归档缓存称为完全离线Actions。

当前源码完整Testcontainers回归仍在执行：初始两个启动因默认公网Go/apt准备过慢在构建阶段中止，使用既有GOPROXY/DEBIAN_MIRROR参数重启；随后第一次真正进入k3s的完整运行因系统DNS/存储未就绪在准备阶段失败400.204秒，未运行产品用例。补齐项目已有FORGELET_TEST_IMAGES、导入本机同版本官方k3s/Docker/Registry/BuildKit/Flux镜像后重新完整执行；不跳过系统部署或修改功能等待条件，不关闭go.sum、CA、Debian签名。将原失败诊断cleanup提前注册到系统就绪检查之前，避免该阶段失败时缺少节点/Pod/事件日志。初次两个自有legacy build容器fac01/b397已回收，owner builder未改。当前已通过并发/取消/重启、低水位及原UID保护，正在CI/CD与act场景，尚不宣称全量通过。

Zot迁移本身已验收，未启动Tasks生产应用。利用全量回归等待时间，以同一f6的原workflow_dispatch、postgres:true新建6752ce401d72e2700684beba补验PG18，保留20分钟/完整测试/严格断言，并持续捕获supervisor日志和Pod终止状态以诊断旧eec missing ACK。该运行尚未终态，10.6e/10.7b及第三批保持未完成。21:24现有Web HTTP200、Deployment ready1、Flux仍564223da；etcd无告警、leader1，P99 fsync约24.3ms/commit49.7ms。


## 2026-10-29 08:27：全量回归准备参数与整套预算修正，保留原失败

昨夜完整运行3309.264秒最终FAIL：前面的并发、恢复、取消、低水位、CI/CD、日志、act与1120MiB独立BuildKit冷/热/重启/失败/取消用例均已通过，其中大缓存场景1428.15秒；随后全局55分钟context耗尽，SDK用例得到context deadline exceeded，浏览器/登录/保留清理尚未执行即连带失败。不是这些后续功能已经验收通过。Rust因未配置既有FORGELET_TEST_RUST_IMAGE明确SKIP，SDK也漏用了已有官方归档预载参数；首次准备阶段漏系统镜像预载的失败与该次全局预算失败分别保留。

完整套件的总context调整为80分钟（Go test外层已有95分钟），只为容纳1.1GiB真实多轮传输及其余用例；单个功能等待、SDK十二分钟job、实际业务workflow二十分钟均不改。使用项目现有Go/apt镜像源、同版本k3s/Docker/Registry/BuildKit/Flux预载、已按官方SHA核对的SDK归档目录及本机生产Rust镜像重新完整执行；不是替换模拟SDK或跳过Rust/大缓存。原失败清理后，临时k3s/Registry容器已回收；本次全量仍在执行，暂不勾选10.6f。

原PG18运行6752最终timed_out：观测138个PostgreSQL/Ryuk实例、读取错误0，日志无明确业务FAIL或reaper错误；supervisor明确输出job finished with state timed_out，控制面已有最终ACK，与旧eec的interrupted分别记录。它仍未完成原二十分钟完整workflow，不能声明PG18通过或提前完成10.6e/10.7b/第三批。已验证的f6完整CI、Zot image重跑eb0、4e9f5830双标签/Action摘要/Checks和实际发布镜像离线smoke结果保持。


## 2026-10-29 09:00：本批完成——Zot 发布、预载源码与当前完整回归

当前源码完整Testcontainers PASS1830.233秒，包含实际bundle镜像断网提取全部七份Action（3.08秒）与全部必需临时k3s用例：act重启/缓存/取消/失败359.99秒，Rust/PowerShell122.52秒，1120MiB独立BuildKit冷/热/重启/失败/取消282.22秒，真实SDK17.02秒，Web浏览器35.17秒，GitHub登录/仓库接入/重启107.13秒，日志/历史保留清理17.08秒。两项需外部私有业务目录的fixture明确SKIP，已单独记录的真实仓库结果不混入该计数；额外可选Atlas/DuckDB/Ryuk/Zot镜像场景本轮未配置，不冒称参加了此全量，它们先前独立专项记录保持。临时k3s、registry与test容器均已清理，仅保留owner原builder；无实际homelab执行Pod，仍只有Go控制面。

make verify今日最终通过：Go race/HTTP/SQLite/解析/执行器等、build/lint/generate、35前端单测、14浏览器29.6秒。f6的CI6a95、同一固定快照image重跑eb0、7个精确job Checks、Zot latest/sha-f6f4105/Action摘要4e9f5830以及实际发布镜像的非root/只读/断网Atlas与两套迁移smoke均通过；专用账号只能read/create/update forgelet/apps/steam-task，跨仓库写入/删除/匿名私有访问均有真实正负验证。再次用专用账号读取latest仍为同一4e9摘要。Tasks业务发布地址迁移完成；现有生产Tasks部署/历史回滚digest保持。

10.6f完成；10.6e、10.7b及第三批继续未完成，因为原PG18完整workflow在6752仍到二十分钟期限，虽然最终ACK已正确持久化，但没有完整测试成功结果。本批不改变该timeout、删减断言或将其误记为通过。阶段10的远程reusable/动态matrix/artifact v4等后续边界仍保持，不称阶段10整体全部结束。

最终homelab业务Web HTTP200、ready1、Flux main@564223da；etcd无告警、leader1，P99 fsync约29.0ms/commit44.5ms。server a28ffec4、Ubuntu supervisor d7ae262a/runner90ad0dc5、Rust旧ff812及全部资源/并发预算保持。Zot及GitHub/Forgelet仓库专用Secrets已配置，托管Actions恢复原enabled=true。源码归档锁/配方、运行库及回归在本批代码中，进度与设计/兼容/重现文档已同步。


## 2026-10-29：PG18 完整 workflow 二十分钟优化（手动完整验收通过）

原6752在20分钟内未完成，并非业务断言失败；更早72bd3ba的PG步骤完整执行13m1.231s，实际观测154个临时PG18服务。旧完整流程另有checkout约3–4分钟、Go缓存恢复约2分36秒、Codecov约4分48秒；网络与重复initdb/停止成本叠加耗尽预算，不以单个测试timeout解释整个job。原失败与最终ACK证据保持。

已实现并推送业务仓库`shitamachi/steam-tasks@22b8b3238b85c2164b248fe88bcf48eddd2f2984`：新增`./scripts/ci/pg18`，只在显式PG步骤启动一个workflow自有的真实Testcontainers PG18，再以既有隔离数据库后备路径执行原命令。每个测试仍创建随机独立数据库并DROP FORCE；子进程DSN强制覆盖为本次临时容器，不使用继承的部署数据库。保留fsync/synchronous_commit/full_page_writes开启及logical WAL、所有172个既有测试文件字节、迁移校验、race/coverage、`go test -p=1 -race -count=1 -timeout=15m ./...`和原20分钟job。开发者直接测试仍默认每测试一个Testcontainer，不增加常驻PG。成功/失败/取消均销毁自有容器；取消杀停整个go-test进程组，保留子命令退出码。

自动验证：新环境覆盖/参数/退出码/孙进程取消race五轮通过；53个包原short/race/coverage通过，go vet通过；真实PG18三库隔离/清理与持久化设置Testcontainers PASS8.961秒；真实wrapper成功/失败/取消生命周期PASS80.517秒（精确核对容器已不存在，退出码0/1/130）。固定源码完整PG18/race原命令53包通过3m58.646s并清理容器。第一次本地全量期间编辑新增测试导致Go import配置失效，保留该失败，不计作成功；固定源码重跑才是上述最终结果。Forgelet本轮make verify通过，含35前端单测和14浏览器32.7秒；本轮未修改Forgelet生产Go，当前源码完整临时k3s回归1830.233秒沿用09:00记录，不冒称本轮重复执行。

真实push的CI`06db20fc97e62fa62d8269b5`成功；手动原入口`postgres=true`运行`98b5a9faf632a54e80258de2`完整success。最终job`547d816a5f2653d7762e7e23`、最后日志序号248与终态已持久化，精确external_id对应GitHub Check123212592746为completed/success；执行Pod已自动清理。53包完整PG/race通过，实际仅1个postgres:18-alpine和1个Ryuk、观测读取错误0。原172个既有测试文件字节未改、条件/全部断言/命令及job1200秒均核对；没有扩容或延长预算。

| 手动完整workflow阶段 | 本轮真实耗时 |
|---|---|
| checkout | 5.858秒 |
| setup-go，实际cache-hit=true | 2分32.500秒 |
| 模块校验、vet、build | 46.160秒 |
| Atlas缓存/安装及两套迁移校验 | 约6.340秒 |
| 原short/race/coverage单测 | 1分8.865秒 |
| PG18完整步骤（含wrapper构建/清理） | **4分25.701秒** |
| Codecov原步骤 | 23.346秒 |
| 所有计时Main/Post步骤合计 | **9分29.943秒** |
| executor启动→最终结果落库，含Zot镜像准备，不含排队 | **11分43.217秒** |

最后一项由Pod内executor startedAt01:58:49Z与最终job updatedAt02:10:32.216931542Z核对；不是将排队/镜像准备并入步骤计时来声称加速。完整PG子命令含fixture启动为4分23.578秒，fixture启动3.291秒；与旧13分1.231秒PG步骤相比主要消除了154次PG初始化/销毁，本轮仍独立建库及保持持久化设置。checkout和Codecov有网络波动，不能把所有跨次时差都归因于PG优化。Codecov本轮仍因protected main缺token拒绝上传，按原fail_ci_if_error=false非阻断；workflow success不表示覆盖率已经上传。

同源image`39fb828f0c3feb09899b9c61`的reliability与build-push均success；原两个push workflows的7个精确job external_id Checks全部completed/success，另有上面的手动PG Check。Zot `latest`、`sha-22b8b32`与原build-push Action输出均为`sha256:f683f162d6bdb3279a75b3c4ecad73299c5c9b8bd50120245eb2e0261a664330`。以专用账号读取该新镜像，在非root/只读根/断网/256Mi/1CPU中验证Atlas SHA/v1.3.0和两套迁移均成功，不连接Tasks生产数据库或启动业务部署。

10:20收尾核对：所有实际executor Pod已自动回收，仅原Go控制面常驻；本机只保留owner的lg-multiarch builder。Web HTTP200、Deployment ready1、Flux仍main@564223da；etcd无告警、leader1，P99 fsync约25.1ms/commit41.3ms。server a28ffec4、Ubuntu supervisor d7ae262a/runner90ad0dc5、节点/CPU/内存/并发预算、授权范围和业务部署保持；托管GitHub Actions已确认enabled=true。

10.6e/10.6g/10.7b及本轮第三批完成：上表九仓库的固定提交CI/发布语义已分别验收，实际业务CD范围为platform-web，先前真实GitOps/Flux健康、失败阻断、回滚/恢复结果保持。不是给其余仓库新增生产部署。旧失败与新成功独立保留。阶段10的远程reusable、动态matrix、完整原版artifact v4等仍未实现，不因本批完成而勾选，具体边界见compatibility。


## 2026-10-29：阶段10交付范围复核与下一步计划

结合当前代码及上述固定提交证据，阶段10的首批9仓库完整CI/原发布语义、Tasks PG18限时与platform-web实际CD目标已完成。原清单所有兼容扩展尚未完成：远程reusable及调用matrix/concurrency、动态matrix、act原版artifact v4/逐step timeout/local pre、私有远程Actions等仍有明确诊断；native与act的hashFiles/artifact能力需分别描述。既有SDK/Atlas/Zot/PG夹具调整属于显式业务修改，不把固定提交验收扩大成任意仓库零修改或完整GitHub云服务兼容。

代码确认的日常使用缺口：StepResult无开始/结束时间、UI仅在终态展示步骤结果，准备阶段与排队/执行耗时未结构化区分；prepareActMirrors遍历全部配置镜像；webhook只处理push/PR，installation生命周期同步仍待6.5实现。Codecov上传缺token，Admin Web历史1CPU失败的唯一根因未确认。Tasks20分钟通过场景Go cache=true，不能视为任意全冷/公网状态的保证。除了platform-web，其余仓库未在本批新增实际业务CD。

已在plan写入阶段11建议顺序：11.1结构化实时进度/计时/警告→11.2 GitHub授权生命周期同步→11.3按需镜像准备及实际缓存开销优化→11.4选择一个无状态应用继续真实CD。每一批随实现做单测/集成/Testcontainers，再独立记录homelab验证；不设spec或独立基线门禁。阶段11仅为计划，本轮未改功能代码、未运行新测试或操作实际集群；没有把计划记作已实现。已修正文档陈旧的阶段10标题、接下来说明和事故恢复待办，历史失败记录保留。


## 2026-10-29：11.1–11.4开始实施，当前11.1自动验证中

owner已授权完整实现11.1至11.4，目标保持不缩减。当前新增结构化进度事件与SQLite v7迁移：事件严格绑定job/Pod UID、连续seq与SHA256去重记录，限制2048条/attempt与64条注解；有界物化进度同job保存，journal随job删除级联清理，列表移除详细steps/annotations。claim协商progress_version，新worker保留未知ACK事件并在取消后独立有界flush，最终result带last_progress_seq核对；最终result/日志ACK继续独立权威，进度不会把任务提前标成功。原生执行器与act已接准备/步骤/收尾事件，act只使用上游结构化stage/stepID/stepResult字段；标准warning/error注解走脱敏与文本展示，不解析任意stdout推断第三方成功。

本轮Go race已通过run/storage/server/executor/actworker，包含HTTP+SQLite运行中观察、乱序/重复/身份/重启/终态不可变与ACK丢失取消后flush；v6→v7迁移保留旧attempt。前端新增时间线、实时step状态与计时、警告、旧历史缺失值处理；37个前端单测、15个浏览器用例通过，桌面/移动截图已检查。最终make verify通过（含Go race/build/lint/generate、37前端、15浏览器35.8秒）；早期import分组lint失败已修正，不算首次全绿。临时k3s act专项PASS718.387秒（用例464.85秒），真实Pod中运行进度/脱敏注解、同UID控制面重启进度保留、冷/热缓存、失败/取消/超时与最终progress/log ACK通过，临时容器已清理；11.1真实仓库复验尚在进行，清单仍未勾选。

原v6快照已私有备份；副本v6→v7迁移保留117 runs/288 jobs/19 settings/20 deliveries/68 events。已将11.1 server及native/两种act supervisor部署homelab，原登录会话/历史可读；入口短暂503后同一新Pod恢复，无重复重启。镜像父层和运行配置精确核对保持，所有runner工具/资源/并发/业务部署不变。源码与二进制摘要和快照保存于本机私有stage11-delivery-20261029目录。11.4只读盘点发现steam-admin-web已有实际部署，upstream为steam-admin-service:8080；后续接GitOps前以当前集群和仓库状态为准，保留现有配置/服务入口，不用旧验收digest覆盖新部署。11.2授权同步、11.3按需准备、11.4实际CD均仍待实现与各自完整验收。


11.1真实仓库复验已创建：platform-server固定ac3f90d/run acd575db577d7de1ee3b3569，admin-web固定4d5cd9d/run5261cc2a10f0f48c46563d7e，Tasks22b8b32/原PG18输入run3becc4bc3e502091c11d5f4a。保持原workflow测试/断言/超时，观测阶段进度及最后progress ACK；三项当前仍在运行/排队，不提前算成功。11.2–11.4目标继续保留，未标记完成。


## 2026-10-29：11.1真实复验完成，11.2/11.3实施中

三项原workflow固定快照均已success：Go ac3f90d/acd575db、Node 4d5cd9d/5261cc2a、Tasks22b8b32/手动PG18 3becc4bc。验收程序实际观察每项执行中的running step，并确认最终result.last_progress_seq等于持久化progress.seq；Tasks原1200秒预算及PG步骤成功保持。最终证据progress-live-complete.json保存于本机私有stage11-delivery-20261029目录；未将本次手动快照复验称为新的真实push或镜像/CD验收。结合先前make verify与718.387秒真实k3s专项，11.1勾选完成。

11.2新增签名安装生命周期提示、持久化幂等/冲突处理、权威快照和可取消后台刷新；接通排队准入、启动/claim及凭据生成前后检查，确认失权走现有取消/ACK/Pod清理，普通同步失败保留最后成功结果。专项race回归通过；完整自动回归、真实k3s及homelab撤权/恢复验收尚未完成，不能称11.2交付。11.3开始增加管理员image_groups和workflow显式选择、固定digest计划快照及旧配置全目录兼容；尚在自动验证，没有部署。11.4仍保持完整目标，未进行新的业务CD操作。


11.2真实k3s首轮暴露旧名称绑定遇installation suspend时丢失安装关联，误显示not_authorized；已增加仅用于身份匹配的持久化关联与race回归。修复后临时k3s授权生命周期9.03秒通过：失败读取保留快照/两个活跃Pod和排队任务、撤权后的凭据403、同UID控制面重启、确认失权全部取消/清理、恢复运行及暂停识别。合并的act场景因重启后尚在确认授权而收到准入503，整轮298.661秒仍记FAIL；测试客户端随后增加仅针对持久化前明确授权pending的有界重试，不重试传输不明结果或已创建任务。最终act分组和全量Testcontainers尚待重跑，11.2/11.3均不勾选。

11.4已本地准备Admin Web image workflow复用同提交CI的needs门禁，并改向Zot；原npm ci/check/32测试/build/生成文件检查全部通过。完整候选YAML的真实SQLite回归确认CI失败时publisher和native CD均skipped、无Pod，CI成功才放行publisher。Zot候选精确路径发布/只读拉取权限Testcontainers通过4.890秒：禁止跨私有路径写入、读取与删除边界保持；新账号/steam命名空间只读pull Secret及Forgelet/GitHub加密仓库secrets已配置，Zot rollout成功，操作前无活跃CI。业务workflow尚未推送，业务Deployment/Service/Gateway与实际GitOps目标尚未修改，不算11.4交付。


11.2/11.3完整回归首轮最终FAIL2835.101秒，不能作为全量通过：自动发布子场景的直接POST夹具未等待重启后的授权确认；真实浏览器手动表单也在确认前允许提交。已分别补齐持久化前503的有界准入等待及UI按钮授权门禁，用户填写的installation不再被历史轮询覆盖；最后成功授权不会因普通刷新失败被降级。新make verify通过42前端单测/17浏览器41秒。新增跨账号真实k3s回归：installation7撤权提示/全量失败不隔离已确认的8，确认7失权取消其任务后8仍能成功执行；重启/权限发放边界继续通过。包含四个真实浏览器场景的专项316.482秒PASS（授权14.73、控制台73.24秒）；更新后的完整回归正在执行，明确加载原Rust工具镜像及Zot权限用例，首轮Rust缺环境SKIP不冒称通过。

11.4真实正向链路已通过：Admin Web业务c5db392仅修改CI复用门禁与Zot发布，原32测试/检查/构建保留。独立GitOps基线eff0719按原digest630820b5完整复制至Zot，Deployment配置仅更换等价registry引用及只读pull Secret；原Service/Gateway/API地址保留。新Flux forgelet-admin-web使用同仓库只读source与限于本Deployment的reconciler/observer权限，Ready/Healthy与HTTP/healthz200通过。实际platform-web由Flux spec.images覆盖的6ee9e663保持，不用其旧GitOps文件c85覆盖当前配置。

真实push的CI b5506506及image内复用CI均通过，但image0049a510的publisher checkout因GitHub TLS/连接超时失败，CD正确skipped，旧失败保留。连接恢复后同SHA/原固定steps/Action pins计划仅重跑一次652df38e，CI/镜像/native CD全部success；投递b604e4a9已deployed，GitOps91715022，实际Zot镜像f29f6ff3，latest/sha-c5db392/Action摘要、OCI revision标签、Deployment和精确Checks一致；此前digest630记录为回滚起点。GitHub托管image workflow在原push期间临时关闭以避免双写标签，已恢复active。后续仍需负向CI、部署健康失败、回滚/恢复和控制面重启幂等，不提前勾选11.4。

## 2026-10-29：11.2/11.3 控制面上线与 11.4 回滚实测

11.2/11.3 控制面镜像 `02ad1e35…` 已部署，配置仅增加显式镜像组，保留资源预算、supervisor、管理设置、登录会话和原任务 UID。真实 GitHub 安装设置仅移除测试仓库 `forgelet-e2e-app`：收到签名生命周期 delivery `61485ba2-d36e-11f1-9045-c8dc4b8dc627` 后，完整权威同步确认 `not_authorized`；探针 `c885cc5f…` 的一个运行中任务及一个排队变体均取消，记录明确失权原因。随后重启控制面，取消历史及本地启用配置保留，新运行 HTTP403；其他12个仓库的授权范围不变。owner操作时确认后已保存恢复该测试仓库，Forgelet自动同步为authorized；核对全部13个仓库ID/安装关联及权限与测试前完全一致。恢复验证新任务 `1c7d5da2…` 已接收，等待现有队列正常调度；旧取消任务未重放，执行成功验收尚未完成。

11.4 的真实 Admin Web 发布 `b604e4a9…` 已完成。回滚 `0a59b6ed…` 提交 `cd007af8…` 在仅暂停新增的 `forgelet-admin-web` Flux Kustomization 时保持 delivered；控制面升级后重复请求返回相同回滚 ID，GitOps HEAD 未变化。已恢复该 Kustomization，baseline digest `630820b5…` 健康；再回滚此回滚得到 `21d228c0…`，GitOps `47fe0142…`，恢复发布 digest `f29f6ff3…`，状态 deployed、HTTP健康检查200。未修改 platform-web 的镜像覆盖设置。CI失败阻断与应用健康失败后的恢复另行验证，未宣称11.4全部完成。

完整 Testcontainers 第二轮最终 FAIL2090.959秒：授权用例通过管理API临时写配置时，意外将空targets持久化成覆盖项，导致之后原native CI→CD目标不可用。已将跨账号测试仓库改为临时 ConfigMap 声明，并在用例结束恢复原配置，避免污染管理覆盖项；这是测试隔离修复，未放宽交付授权。另发现生产边界：claim/credentials 在授权暂待确认时误用永久403，现改为可重试503，确认失权仍403，临时状态不会返回凭据。真实 remote executor + HTTP/SQLite/race 回归验证 claim、claim后领取凭据两个窗口等待确认后，同UID只执行一次并完成进度ACK；make verify通过（42前端单测、17浏览器41.7秒）。包含这两项修复的完整Testcontainers重新运行中，尚未记录为通过；该503修复随后以 server `400978eb…` 上线；资源和管理配置未变，Node冷运行与已创建Pod UID保留，完整回归仍继续。

11.3 管理配置已选择 Go/Node tools空组、构建build组、Tasks postgres组及Rust组，保留未选择工作流的旧完整目录兼容。固定原源码 Go `ac3f90d…`、Node `4d5cd9d…`、Tasks `22b8b32…` 在独立ref缓存范围运行，冷运行完成后重跑相同固定计划；计时、实际缓存命中和完整PG18结果待核对，不提前声明通过。

11.3 实际冷缓存边界：Tasks `8d9933f6…` 在独立ref、Go cache-hit=false 下，原模块/静态检查/构建约6分48秒、原short/race约6分45秒、完整PG18约4分29秒均成功；Atlas安装/迁移校验也通过。后续原Codecov上传步骤运行时触及原20分钟，最终状态timed_out，**不能计作完整workflow成功**，未延长超时或删减步骤。已保留冷运行、最终日志/进度ACK与失效Check，另接收相同22b8源码、步骤、固定Action SHA和PG18输入的main现有缓存对照 `8e6763e1…`；仅ref/cache范围不同，不能宣称它是同一计划的冷→热重跑。Go与Node的冷热对照仍使用完全相同的原计划重跑。与计划既定边界一致，不承诺任意冷缓存都能在20分钟内完成；热对照结果待核对。

补充实际镜像身份验证：独立Testcontainers Docker引擎专项PASS6.354秒（用例5.50秒），验证完整已加载镜像只在固定manifest digest与精确config ID匹配时复用，错误digest被拒绝，临时引擎已清理；原pull/tag/别名身份不符及取消回归也保留。完整k3s回归继续，不用该专项替代全量结论。

最新完整Testcontainers最终 **PASS2466.697秒**，28个k3s必选叶场景通过（包含授权/跨账号/重启14.86秒、act421.08秒、Rust134.62秒、大BuildKit缓存560.33秒、实际SDK51.61秒、Web浏览器78.51秒、登录/授权重启91.21秒、GC18.32秒），另有6个非k3s辅助叶检查通过。共7个环境可选fixture跳过：Action镜像归档、Atlas安装/镜像stage、DuckDB工具、两套私有业务目录综合fixture及工具reaper策略；未将其宣称为本轮执行。真实业务仓库/Atlas/冷热结果另行记录，不替代可选fixture结论。浏览器实际k3s4项51.3秒，官方SHA验证的SDK归档预载不计公网SDK下载性能。所有临时k3s/registry/容器按测试正常清理；首次和第二次失败记录保留，没有改成成功。

授权恢复后新native运行 `1c7d5da2…` 已成功，旧 `c885cc5f…` 两个取消变体未重放；实际线上Connections页面显示CI已启用、授权正常和这次成功运行，最近同步时间正常。再补一次真实GitHub凭据/checkout恢复探针 `6d6d97c0…`，验证相同固定SHA可实际读取，尚待队列执行。Go热缓存 `6bffdc39…` 同计划成功、cache-hit=true，准备70.484秒、实际执行60.454秒；Node热缓存 `a242ebfb…` 也已成功，命中与计时在最终报告汇总。

11.4 真实CI失败负向验收 `b8381832…` 已通过：明确标识的手动快照保留原32个测试、check/build/生成文件校验，全部先成功，再追加exit23失败；publisher与native CD均skipped且未创建delivery，应用HTTP200。该fixture使用旧4d5源码SHA，未伪装为原push或修改业务提交。健康失败fixture `e101d21e…` 保留原CI，仅在独立workspace生成故意退出17的镜像，使用独立测试tag，不写latest或提交tag；已接收，最终健康失败/恢复仍待核对。

11.2额外真实凭据验收已完成：`6d6d97c0…` 成功从恢复授权的GitHub测试仓库领取短期凭据、checkout并核对固定SHA，日志确认restored-private-checkout-ok，完整日志/进度ACK一致；原取消任务的实际Pod已不存在、历史仍取消。本地开关/原13个仓库范围与权限保留，11.2已勾选。


## 阶段11收尾：11.1–11.4完成（2026-10-29）

最终现场核对通过：275个运行源码/测试/前端文件hash与已验证构建一致，server为 `400978eb601091e08c65cdfa42db91f2c78db4dd85c85f35d927aab883bde30c`，SQLite实际快照schema v7；本地私有快照包含两条真实签名授权生命周期delivery及完整13仓库目录。会话、全部管理设置及原执行资源预算保留；配置只增加镜像组及其已记录选择。没有新增常驻执行器或共享Docker数据/宿主socket。

- **11.1**：结构化实时步骤、计时、标准注解、日志/进度/最终结果ACK及历史兼容已验证，Go/Node/完整Tasks PG18真实运行成功；临时k3s覆盖重启、取消与运行中UI，不从任意第三方stdout推断上传成功。
- **11.2**：真实测试仓库签名撤权取消运行中/排队任务，重启后继续拒绝新运行；恢复同一原13仓库授权后，native运行及真实短期凭据checkout均成功，旧取消历史不重放、Pod已回收。UI显示授权正常及最近运行，已核对源码身份/实际固定SHA。
- **11.3**：显式空组/选组/并集、旧完整目录兼容、固定digest及计划快照/重跑检查、缺失与身份不符、取消/重启、Docker Action/BuildKit/Testcontainers均有验证。实际Go/Node不再准备额外镜像，Tasks仅选3个依赖；冷热结果如下，预算和原测试保持。
- **11.4**：Admin Web原CI成功才允许publisher/native CD；真实c5db392 push的原CI及同计划镜像重跑完成GitOps/Flux发布。明确负向fixture保留原全部CI后exit23，正确阻断publisher和CD。另一fixture保留原CI，独立tag发布退出17的坏镜像；delivery `3c308a6d…`、digest `6c538235…` 保持delivered，Flux两次明确HealthCheckFailed、坏Pod退出17，旧副本HTTP200。回滚 `4a555320…` 后恢复健康digest `f29f6ff3…`，最终GitOps `774ef847aa457925b1935bf2de4a20199b0000be`，Flux Ready、Deployment 1/1、HTTP200，坏记录superseded。此前已验证baseline digest回滚/恢复及控制面重启后同ID/同GitOps提交幂等。

健康失败采样说明：Flux报错后立即开始下一次健康检查，Ready=False的瞬时状态被原3秒轮询漏采；改用同一Kustomization UID、当前attempted revision和本次delivery之后的持久HealthCheckFailed事件，另核对真实Pod退出17、目标digest、非deployed状态和HTTP200。原观察器因漏采以exit1退出，日志保留；后续使用同一实际失败运行、上述持久证据和同一个确定性回滚ID完成验证与恢复，没有重跑业务流水线或放松健康要求，未遗留观察器。

| 固定源码/缓存对照 | 准备 | 实际workflow执行 | 实际结果 |
|---|---:|---:|---|
| Server ac3f90d 冷 | 70.317秒 | 197.101秒 | success，Go cache-hit=false |
| Server 同计划热 | 70.484秒 | 60.454秒 | success，Go cache-hit=true |
| Admin Web 4d5cd9d 冷 | 70.224秒 | 283.736秒 | success，14文件/32测试，npm cache-hit=false |
| Admin Web 同计划热 | 71.964秒 | 102.335秒 | success，14文件/32测试，npm cache-hit=true |
| Tasks 22b8b32 独立ref冷 | 82.199秒 | 1200.416秒 | timed_out；原short/race、迁移及完整PG18先成功，coverage步骤达到原20分钟 |
| Tasks 同源码/步骤/Action main热 | 82.508秒 | 789.004秒 | 完整workflow success；Go与Atlas缓存true，完整PG18约4分28秒 |

Tasks的冷热ref不同，热对照复用main原有缓存，不称为同计划重跑或冷超时修复。热流程中的Go安装/缓存恢复约162秒，Codecov步骤约139秒；Codecov依旧因缺token拒绝外部上传，但原fail_ci_if_error=false使Action正常退出。保留这些外部/冷启动边界及计时依据，不保证任意空缓存或公网故障都能在20分钟内完成，也没有删减测试或扩大并发。公共Action固定SHA归档及SDK镜像工具复用继续沿用已验证实现。

最终自动验证：make verify通过（真实构建、Go race/HTTP/SQLite集成、lint/generate、42前端单测、17浏览器41.7秒）；完整Testcontainers PASS2466.697秒（28个k3s核心叶场景、6个辅助叶检查通过，7个额外环境可选fixture跳过，详见上文）；另有真实Docker固定digest/已加载镜像身份专项PASS6.354秒。没有把单测、计划、自动测试和真实部署混为同一结论。

收尾确认 `latest` / `sha-c5db392` 仍为健康 `f29f6ff3…`，负向镜像仅使用专用tag；GitHub托管image workflow处于active，未遗留暂停。platform-web原Kustomization spec及owner镜像覆盖 `6ee9e663…` 精确保留，原应用HTTP200；Admin后端service存在ready endpoint。没有本轮遗留executor Pod，最后etcd无触发告警，5分钟窗口P99 fsync约15ms/commit约38ms（现场时点观察，不是资源基线或未来负载保证）。Forgelet源码改动保留当前工作区，未自动提交；业务workflow与GitOps的已授权提交已实际发布。


## 2026-10-29：日常开发就绪检查与 Codecov 配置

结论：现有能力已足够开始使用，优先以 Admin Web 做普通开发分支→PR→合并→发布的日常试用；不继续把完整 Actions 兼容当作使用前置条件。阶段11的自动测试与真实集群验收保持原结论，本轮配置检查没有重新执行全量 Testcontainers，也没有新的发布/回滚验收。

- **Codecov 配置已完成，上传未成功**：owner提供的 `codecov.token` 是账户 API Token，`codecov-upload.token` 是 `CODECOV_TOKEN=...` 格式的 Global Upload Token。两文件均设为0600，并加入 Git 和 Docker context 排除。安全解析赋值文本，未通过shell执行。仅将上传token作为加密仓库Secret配置到使用Codecov的 `steam-tasks`、`steam-api`；没有全局注入或写入Git。
- **真实配置集成验证**：Tasks固定源码 `22b8b3238b85c2164b248fe88bcf48eddd2f2984`，常规CI入口、原测试/断言/20分钟预算保持，运行 `98b8116fa406cb130ab38770` 最终success。该手动workflow快照只给原coverage Action增加token、slug和关联name，不是新push，也不是原YAML原样验收；本次未打开可选PG18。Codecov create-commit/create-report/do-upload均返回 `Repository not found`，API查询也为404；`fail_ci_if_error: false`使步骤绿色，**不代表上传成功**。需继续确认Codecov侧私有仓库接入/可见性，不能仅凭404判定token错误或缺少某一权限。
- **业务YAML仍需合并引用**：两个远端workflow目前没有 `with.token`，只保存Secret不会自动注入。已在本机私有 `daily-readiness-20261029` 目录准备仅增加token/slug的补丁；未修改/推送业务仓库。证据、完整脱敏日志、配置名称及请求快照也保存在该目录，不含明文token。
- **缓存是真正的日常使用缺口**：缓存命名空间只使用完整ref，没有默认分支/PR base读取回退；新的开发分支可能重复冷编译。此前Tasks独立ref完整冷流程超时不能因main热运行成功而消除。下一批优先实现可信同仓库的回退读取，写入仍限定当前ref。
- **platform-web发布有配置冲突**：Flux `forgelet-platform-web.spec.images`固定外部registry的 `6ee9e663…`，GitOps文件仍为 `c85afdda…`；覆盖项会压过Forgelet的GitOps镜像提交。不能直接删除覆盖项导致回退：应先把GitOps对齐现网digest，再移除覆盖并验证新发布/回滚。本轮未修改该资源。Admin Web没有此覆盖，GitOps/实际运行均为 `f29f6ff3…`，可先使用。
- **CI归属尚未切换**：Admin Web/Tasks的GitHub托管workflow仍active，正常push可能两边执行并重复发布。试用仓库应选定Forgelet为唯一日常CI/镜像发布方，保留可重新启用的GitHub应急路径；本轮没有禁用workflow。当前私有仓库的GitHub合并保护API提示升级套餐，属于外部限制；不阻碍先人工核对Checks后合并。
- **Forgelet自身尚未接入**：App仓库目录和本地启用列表都没有本仓库；本地阶段11变更尚未提交。自身workflow单job预算40分钟，而最新本地完整Testcontainers已用2466.697秒，另有make verify；不能直接声称原预算足够。runner现有预载Go1.26而本项目需Go1.27，嵌套k3s资源也须实测。先形成可追溯提交，再分开快速verify与完整集成预算、验证按需执行环境；不因此阻止业务仓库先使用。

现有业务CD目标仅platform-web和Admin Web；其他仓库已验收CI/镜像不等于已经配置自动CD。历史分页、Pending原因及资源感知排队可随实际使用改进，不作为首个试用仓库的前置工程。


## 2026-10-29：12.1 开发分支缓存阻断修复

**代码和自动验证完成，尚未部署homelab或做业务真实PR验收。** 为解决其他项目每个开发分支重复冷编译，runtime blob GET/lookup现在按当前ref→PR目标分支→目录中的默认分支回退读取；每层保持精确key/restore-keys顺序，只在未命中时回退。目标分支由已验证PR事件持久化计划提供，默认分支来自控制面GitHub安装目录；不从执行器请求取分支、不猜main/master、不添加每请求GitHub I/O。目录缺失时保留当前ref。PUT仍只写当前ref，仓库/版本隔离、原配额和不可变对象约束保持。native和act v1/v2通过原端点共用规则，无新依赖、迁移或常驻服务。

自动验证分别记录：

- 顺序/去重/非main默认分支/PR base/未知目录单测；HTTP+真实SQLite覆盖实际持久化PR计划、lookup、当前ref前缀优先、后备精确/前缀命中、版本/仓库/兄弟分支隔离、默认分支禁止反读开发分支、写入参数不能越界、不可读当前对象不静默回退。
- `make verify` PASS：真实构建、全Go race/HTTP/SQLite、lint 0 issues、generate、42前端单测、17浏览器场景（1.1分钟）。server专项race PASS45.438秒；更新后的完整verify中server race PASS46.707秒。
- **Testcontainers专项 PASS324.970秒**：临时k3s实际安装/执行，原artifact/cache跨Pod与重启26.51秒；新增实际开发分支读取默认分支cache、开发分支保存、两次控制面重启后main仍读原值且不能读开发分支cache43.78秒。只选择这两个叶场景，**不是全量Testcontainers重跑**。临时k3s及构建容器正常清理，未使用用户kubeconfig。

日志保存在本机私有 `daily-readiness-20261029/forgelet-{daily-verify,cache-k3s,cache-race}.log`。12.1整体清单因homelab真实分支/PR验收尚缺保持未勾选；12.2的Flux覆盖与双CI发布归属、12.3的Codecov外部接入和自身CI预算仍未解决。本轮未修改业务仓库、禁用托管workflow、变更实际集群、提交或推送。


12.1交付继续：owner已授权提交/推送本批、部署homelab、真实开发分支与PR缓存验收，以及platform-web镜像覆盖和双CI归属修正。阶段11未提交实现与12.1一起纳入本批可追溯提交；owner自行修改的AGENTS.md保留本地不纳入提交。工作区diff与未跟踪文件已在本机私有stage12-delivery-20261029备份；部署及实际验收结果随后追加，不提前称为完成。


12.1/12.2线上推进：提交fb6e2f4已推送，server69fbb384…上线，SQL备份与管理/资源配置一致性核对通过。Admin Web真实开发分支8b3295f已push并创建PR#1，原setup-node已恢复main的npm缓存（cache-hit=true），全部测试尚未完成；原npm ci正遇npm registry metadata网络重试。原始GitHub签名opened delivery3851030510631419904因merge_commit_sha=null被旧服务400拒绝，不能宣称PR已验收。正在修复异步测试merge解析与先持久化再准入，并补单测/SQLite/重启Testcontainers；不改原PR为head执行。

platform-web GitOps acb5fe1先对齐现网6ee9e663，再移除Flux spec.images覆盖；相同Deployment模板、Ready/Healthy、原digest均确认，尚待新发布/回滚验收。Admin Web两个托管workflow及platform-web check.yml已明确停用，Forgelet入口保留；本轮不声称其他仓库已切换。操作前状态和恢复命令保留在stage12-delivery-20261029。


PR追加实测：f9d2b6d服务器a9a17192…已上线，原运行同Pod UID保留，原opened签名重投成功202并持久化等待。进一步用同一GitHub App比较实际API响应，确认默认旧版本提供merge_commit_sha，而控制面使用的2026-03-10不再返回该字段；原解析实现因此一直not ready，不能计为PR通过。现改为同仓库只读contents+pull_requests令牌，读取merge ref与不可变commit父列表并核对原始base/head；新夹具删除旧字段，补ref不存在与父提交变化回归。之前一次Testcontainers失败是新增夹具误用github容器名，已修正为github-test-api，失败日志保留。修正夹具后的专项825.448秒通过，含真实大BuildKit/自动发布依赖/重启/失败门禁及分支cache；最后只读令牌及旧字段移除专项281.327秒通过，但这两次尚未覆盖新的ref/parents实现，最终版本自动验证继续。


6a52234/merge-ref修复已上线，原事件显式重试后固定2a35cf6（父提交c5db392和8b3295f），PR运行befc785a已创建；原分支0bde91ea最终完整success，npm metadata单次重试约671秒保留实测，不把缓存命中当作网络消除。原始workflow/32测试与构建保持。最新ref/parents实现make verify通过42前端/17浏览器39.8秒，真实k3s签名PR/等待/重启/固定执行专项PASS202.909秒（25.70秒叶场景）。

又发现实际PR展示阻断：gh pr checks只见分支push成功，而PR merge Check写在测试合并SHA上。正在将PR Check关联到持久化事件的原始head，并用PR名称区分，执行计划SHA不变；旧Check需同App/job/精确merge SHA校验后幂等迁移，补单测和真实k3s断言。原PR仍在资源队列，不提前称通过。platform-web真实0d06918 push运行b498a426原48单测、28 Playwright与生产构建/smoke已通过，image/CD尚待结束；两个试用仓库该commit的GitHub hosted run总数均0。


真实PR befc785a已完整success，cache-hit=true、原32测试/check/build/生成文件检查全部通过；GitHub显示独立PR检查SUCCESS，与分支检查区分。核对原始base/head及当前merge ref后，Admin Web PR#1已squash合并为945431dc，等待原main CI/image自动执行与发布，未提前称main CD通过。

platform-web b498a426原build成功（48单测、28浏览器、build/smoke）；image已构建/推送，但GHA cache导出最终503失败，整体failure、CD正确skipped，健康6ee9e663保持。故障实际根因：总cache容量6GiB，现有4342683136B（4.044GiB），旧Store每个PUT无论大小都预留cache对象上限2GiB，因剩余不足2GiB拒绝小layer。现改为有界buffer写入前逐段预留、提交原子转账、失败/取消清理释放；总配额/对象上限/不可变缓存与TTL保持，无需扩大磁盘预算或修改原workflow忽略错误。

配额修复的单测/race/HTTP+SQLite通过，覆盖多个小写满额、并发流、超额失败、取消释放、幂等ACK；make verify PASS（42前端、17浏览器41.5秒，首次新增测试import分组lint失败已修正）。真实Testcontainers专项PASS238.232秒（50.33秒叶场景）：总空闲低于对象上限时两次不同cache保存成功，真实超额任务失败，控制面重启后两份已存cache均可恢复。只执行该专项，非全量重跑。服务器升级及原workflow重跑仍待完成。

公共Node24-alpine与nginx-unprivileged1.27-alpine的实际amd64镜像已缓存到Zot既有公开上游命名空间，未更改ACL或发布业务代码。Node官方根8a32c8cf对应amd64 manifest4eefa1bf，缺失约57MB公共层由本次job自有BuildKit只读提取、SHA256对照官方manifest验证后补齐；初次公网下载约1516秒的成本与早期失败同步日志保留。所有临时port-forward已退出、loopback凭据副本删除；后续构建是否命中镜像源另行实测。


## 阶段12.1/12.2收尾：日常分支、PR与唯一发布来源已验收（2026-10-29）

### 代码与部署

本批源码已提交并推送至 `chore/homelab-reset-20261023`：fb6e2f4（阶段11已验收实现与分支cache）、f9d2b6d/6a52234（PR异步合并SHA、2026 API merge ref和父提交校验）、e392535（PR head Checks与受限幂等迁移）、147129b（按实际流量预留cache配额）；3ff5f92补标准Buildx/cache与原reusable CI门禁夹具。owner本地AGENTS.md修改保留未提交。

实际server为 `zot.k.mygo.rocks/forgelet/server@sha256:ead5fd43a84938d09f73d37402f6db56c5dcd0a8e342a0f339787a28ecde737a`，对应运行代码147129b。每次升级前保存SQL备份，管理设置、安装授权、执行profile、CPU/内存/临时空间与并发预算保持，活跃任务Pod UID未改变。没有新增常驻服务、PVC、CRD或额外controller；缓存总预算仍6GiB，对象上限仍2GiB。最终本批所有执行Pod已回收，现场etcd firing告警为空；这是收尾时点核对，不是独立性能基线或未来负载保证。

### 真实开发分支与PR

Admin Web的真实文档修正分支8b3295f / push运行0bde91ea，从原main npm缓存恢复且原32测试、check/build/生成文件校验全部成功。PR https://github.com/shitamachi/steam-admin-web/pull/1 的初始真实opened事件merge SHA为null，旧400记录保留；修复后原GitHub签名重投202，固定merge `2a35cf6813352a5001166fbf44cbe2536c83656a`，原始base c5db392、head8b3295f均经API/ref父提交核对，运行befc785a完整success、cache-hit=true。执行仍是merge SHA，GitHub `forgelet / PR / admin-web / check`显示原head上的success，与分支push检查区分；旧merge Check经同App/job/精确SHA校验后迁移，未修改别的Check。操作前cache metadata只有main和旧独立验收ref，没有新分支或PR cache，证明不是先自行暖热同ref。

合并前再次核对base/head/当前merge ref及精确PR Check，squash为945431dc；main普通CI683f9369通过。其旧默认builder发布735ea473由操作者明确取消，原因是它不读取profile的BuildKit镜像源，为避免和替代发布交叉写标签；取消ACK与Pod清理已核对，不能把该运行计为发布成功。

### Main发布与GitOps

Admin Web随后提交标准 `docker/setup-buildx-action@v3` 与 `type=gha,scope=admin-web` cache（94f9fc6）；全部原CI命令和 `needs: check` 保留，未设置ignore-error。新真实main CI87dad40a和image6290501b均success，reusable CI原32测试通过，全部精确GitHub Checks成功。镜像 `sha256:5568a75a9bce38952b276e1c087bb4cc9dbf47faef0e385e52d9530154eff479`，latest与sha-94f9fc6一致；delivery `d09b497da28161541eae79794704130b` 已deployed，实际Deployment与GitOps/Flux一致，HTTP /healthz200。这个最终部署来自94f9fc6，**不是声称先前945431dc的已取消发布成功**。

platform-web先以GitOps acb5fe1对齐现网6ee9e663，再移除Kustomization.spec.images覆盖，原Deployment模板不变。真实0d06918/b498a426的48单测、28 Playwright、构建/smoke通过，但image虽推送、cache导出因配额预留错误失败，CD正确skipped；后续真实da701f5/aa52f253在GitHub凭据网络错误时未执行测试即failure，这些失败均保留。确认main仍da701f5后，同一固定源码、原始完整workflow/Action pins计划重跑 `198edac874dc6cd52f86602ef7977f2a`，原48/28测试、构建、镜像、cache导出、native CD全部success。delivery `e5503e10ef7dbb1a38f70130fbc735c1`，GitOps `febab059d92e8aa6e1c8d5cfc59cb965355fad16`，镜像 `sha256:665a04846d4259e2db7a4d44b129bf4553db8aaaf67d5de5646ea922ef45a9f5`，latest/完整提交标签/精确Checks/实际Deployment/Flux均一致，应用HTTP200。**这是原真实push失败后的固定计划重试，不改记第一轮push成功，也没有修改原platform workflow或删减断言。**

对该platform发布执行真实回滚e90fb897，GitOps78e4517恢复原健康6ee9e663；再回滚该回滚2b501322，GitOps `33b330616a1b8d1bc57c69ec8bbb83d59332b46f`恢复665a0484。两次deployed、Deployment可用、Flux Ready、HTTP200；重复原回滚请求返回同ID且GitOps HEAD不变。最终spec.images为空，GitOps文件是唯一镜像来源，Admin Web保持新5568a75a健康版本。

### 唯一CI来源、镜像缓存与边界

只切换两个试用仓库：Admin Web ci.yml/image.yml及platform-web check.yml均为disabled_manually；对应新提交的GitHub hosted run数为0。两个业务README已记录“先停用Forgelet对应workflow，再启用GitHub workflow”的应急步骤，不能两边同时发布。未声称其他7个业务仓库也已切换。Forgelet内部ci.yml与image.yml复用CI仍是原安全门禁，不把它们的多个内部Check冒充第二个发布者。

公共Node/Nginx镜像已存入Zot，匿名只读、平台digest/层校验通过；新增约83.5MB公共层资产，没有业务镜像内容公开。Admin新builder实际解析到Zot对应Node4eefa1bf与Nginx28d91bdc，基础层约5秒完成，原首轮公网约57MB耗时约1516秒的记录保留。标准setup-buildx会采用profile.BuildkitConfig；默认Docker driver不会自动采用该配置，兼容范围明确。浮动上游tag不自动刷新，更新由管理员显式核对。

本轮遇到的GitHub transport故障后来由既有事件退避恢复；容器内探针确认新HTTP/2连接可请求，不足以认定唯一协议根因。未修改生产HTTP/TLS策略，也未保留试验性的连接池代码或增加不明确的写请求重放。所有临时探针、port-forward和临时凭据副本已清理。

### 自动验证与证据

- 最终运行代码与标准Buildx夹具的make verify通过：真实构建、全Go race/HTTP/SQLite、lint/generate、42前端单测、17浏览器38.6秒；后续文档不改变运行代码。
- 本批Testcontainers分别记录：CI/CD/大BuildKit/分支cache/重启失败门禁专项825.448秒；PR merge ref/父提交专项202.909秒；PR head Check专项197.612秒；小cache实际预留、超额失败、重启恢复专项238.232秒。各自对应新增行为，**不是本批重新执行全量**；此前阶段11全量2466.697秒记录保持独立。首轮夹具容器名失败及lint失败日志保留，不改记通过。
- 真实验收与自动测试分开记录：分支/PR原始32测试，两个main CI/镜像，platform原48/28、固定计划重试、实际GitOps/Flux、回滚/恢复、托管CI停用及任务清理均有现场证据。私有 `stage12-delivery-20261029` 保存final-delivery-audit.json、完整脱敏日志、签名delivery、SQL升级备份、镜像/标签/Check匹配及回滚证明，不含明文token回显。

12.1/12.2完成；12.3仍有Codecov私有仓库外部接入（已有上传token但Repository not found）、业务YAML token引用及Forgelet自身CI/完整集成预算/Go1.27环境验证。只把已实际配置的两个业务CD目标计为交付，不扩展为所有仓库已自动部署。


## 阶段13阻断修复（2026-10-29，进行中）

当前在实现自动发布防倒退、凭据签发隔离与缓存容量淘汰。第一轮make verify通过（42前端单测、17浏览器39.7秒）；后续补充限流分类/持久化与终态回归后，blob/delivery/provider/storage race通过。真实k3s尚在验证，未部署，不把代码完成算作线上完成。

测试准备中默认Go代理下载慢，随后TUNA镜像403；已恢复此前验证使用的goproxy.cn与Aliyun构建配置，保留失败日志。未修改业务测试或集群资源额度。owner的AGENTS.md修改保留。


### 阶段13部署与真实验收进展（2026-10-30，完整回归仍在运行）

服务端已更新为 `zot.k.mygo.rocks/forgelet/server@sha256:db32c7c9b16a47dfb16e38b2e12317963c44160d9ed00931ea80bb6d660b077c`，对应本批未提交工作区二进制SHA前缀 `f0645a67c0da`，不是已有Git提交。升级前保存SQLite备份；auth、管理配置、执行profile、并发2与原资源预算保持。未新增常驻服务。owner的AGENTS.md修改原样保留，尚未自动提交/推送本批。

- **旧来源拒绝**：实际Admin Web旧源码945431dc、既有旧digest f29f6ff3，通过明确的诊断native投递运行 `f10cf9813ccb136167b82d8a`，在当前main为94f9fc6时得到 `superseded`。GitOps HEAD和原线上digest均未改变。此项使用真实仓库、提交和镜像，不是新的真实push，也不是重跑整个旧workflow。
- **缓存容量压力/恢复**：测试仓库forgelet-e2e-app用固定源码运行明确诊断workflow；临时将总blob额度设为既有占用+4MiB，写入12MiB cache及小artifact。实际仅淘汰一项cache，artifact保留、使用量未超过临时额度。恢复原6GiB配置并重启后，运行 `a4758de3489c0d86567aded1` 从新Pod恢复成功。测试改变的是配额压力，不冒称新增物理磁盘低水位验收。
- **完整Admin Web发布**：固定原始image workflow和94f9fc6源码重跑 `48b3a3e823b03474168cc7ddea1d5569` 完整success，原32项测试/check/build保持，npm cache-hit=true，Buildx镜像推送和cache导出成功。delivery `de16615f63d102e8b4367c77621b7373` 为deployed，来源身份已持久化；Zot digest `4d8ade69aa62e99acadaf79cb5281a7f917c89c59a410fb2f526a263800ded9d`，GitOps/Flux revision `8c959ceac639613f6dba13042d66563e1bd9f57a`，Deployment可用、healthz HTTP200，精确GitHub Checks成功。此项是原快照重跑，不是新的push。platform-web原digest665a0484保持、无spec.images覆盖、HTTP200。
- **凭据真实复验进行中**：原steam-cm凭据失败运行的同一150a780源码/原固定计划重跑 `a46c97d8a9c8dd887440cdfebb47ce2e` 已取得凭据进入Rust编译；整条test/image workflow尚未完成，不提前记为通过。
- **自动验证**：最终生产代码的 `make verify` PASS（Go race/HTTP/SQLite、构建/lint/generate、42前端单测、17浏览器场景39.0秒）。较早专项Testcontainers PASS1020.956秒，覆盖实际k3s新缓存淘汰/跨Pod/重启、分支隔离、BuildKit/Flux/失败/回滚与凭据暂态恢复/永久拒绝；该次早于最终共享GitOps分支串行及额外对象超限用例，不能代替最终全量回归。最终全量仍在运行。

私有证据目录 `~/.config/forgelet/stage13-reliability-20261029` 保存部署/容量配置恢复、旧来源拒绝、运行/日志、GitOps/Flux/HTTP/Checks与现场etcd告警检查。当前检查etcd firing为空，仅代表现场时点，无额外资源基线门禁。


阶段13追加边界修正：两个target共用GitOps分支时，必须先恢复既有Preparing记录的分支占用，再处理刚完成CI的较早Queued来源；只按创建顺序临时加锁仍可能让后者抢占已有快照。已补尚未生成commit/已生成commit两种重启回归，delivery/storage race通过；更新后make verify完整通过（42前端、17浏览器38.9秒）。最终服务端更新为 `sha256:a05d530e98ff7795998de2f79486fe3d702af10aba34a6008b8beadc336ba5e2`，二进制SHA `18668e5f55705f443b1c2a424d0e25c6763b0709096e404b0c0e5657e60a99c3`，原steam-cm活跃Pod UID `07192b19-a2ad-4146-bf42-b803fea127a8` 保留并继续执行。最终版本重新进行旧来源投递运行 `4bddb678fc07b52c3c4b3a10`，仍superseded，GitOps和现网未变。

steam-cm原test job已完整success，141项通过、0失败、原3项ignored保留；image job继续编译。自动回归安排为已启动完整套件完成后，顺序运行最终代码的BuildKit/Flux发布/重启/失败/回滚Testcontainers专项（最后变动仅涉及发布队列；凭据与缓存由完整套件覆盖），避免同时创建两个临时k3s争用本机资源。两次结果将在完成后分别追加，不把正在运行当作通过。


**真实仓库最终结果（2026-10-30 00:29）**：steam-cm `a46c97d8a9c8dd887440cdfebb47ce2e` /150a780完整success，保留原9步test和原image workflow、原30/45分钟job预算。test合计141通过、0失败、原3 ignored不变；release镜像ID `32935319967b8d27223a0e553b9989d5664361d246fce802199b7b33222d0bd3`，构建6分27.9秒，非root/只读/health/shutdown/redaction smoke成功；managed-test编译3分47.8秒，精确release镜像中两项managed lifecycle测试成功20.6秒。原普通push的publish=false远程发布步骤正确skipped，不连接真实Steam、不部署CM业务。GitHub精确源码的两个Forgelet Checks均success。旧凭据失败 `e45b1bdd8670069a25084539` 保留；本次未复现公网依赖下载超时，但不据此承诺公网依赖永远可用。

收尾现场：Admin仍为4d8ade69、platform-web仍为665a0484，两者Flux Ready/HTTP200；etcd firing为空，forgelet命名空间仅剩控制面Pod，没有遗留本批执行Pod。完整套件和最终补丁专项结果仍待追加。


**完整自动回归通过**：`go test -tags=integration ./test/integration -count=1 -v -timeout=95m` PASS **2642.225秒**。新增缓存满额淘汰/对象超限/重启50.05秒，artifact跨Pod/重启41.17秒，分支缓存隔离41.76秒，真实BuildKit/Flux590.71秒（含旧来源拒绝/自动发布依赖/重启/失败门禁187.04秒），凭据暂态恢复/永久拒绝8.80秒；>1GiB BuildKit cache冷热/重启/失败/取消506.92秒，act435.65秒、Rust156.76秒，真实SDK46.70秒，浏览器71.90秒（4个真实页面场景47.2秒），登录授权/重启83.86秒，日志/历史保留19.08秒均通过。完整命令的7个可选SKIP为：Atlas安装器/构建stage、DuckDB工具、reaper工具、Zot ACL，以及两组需要私有业务clone目录的workflow fixture；没有将它们记为通过，真实业务验收另见上文。SDK通过官方checksum验证的预载归档仍运行真实Action，不把预载计为公网下载验证。

完整套件覆盖最终凭据/缓存代码及首版共享分支串行；它启动后补充的“既有Preparing优先”边界由最终make verify和当前新的BuildKit/Flux专项单独验证，不能声称完整套件已经包含后补代码。首个临时k3s已清理，新专项独立顺序启动。


## 阶段13优先三项交付完成（2026-10-30）

**实现与验证**分别完成：

- GitOps发布前核对持久化run对应的实际来源head；过时来源为superseded，不推进分支。保留丢ACK恢复和显式回滚；同一GitOps分支串行准备/发布，重启先恢复Preparing占用，避免不同应用互相制造旧parent冲突。
- GitHub token网络请求不再持有全局锁；按scope合并、等待可取消、10秒签发预算。永久拒绝明确结束，限流/暂态故障沿原窗口重试，诊断脱敏；没有承诺消除所有外部网络故障。
- 满额时按访问时间淘汰可重建cache，保留artifact、活跃读流、当前producer和在途预留；重启恢复LRU。总额度仍6GiB，没有可回收项或超过单对象限制仍明确失败。

最终代码 `make verify` PASS（Go race/HTTP/SQLite、构建、lint/generate、42前端单测、17浏览器测试38.9秒）。完整Testcontainers **2642.225秒**，k3s **31个通过叶场景**，整个命令7项可选SKIP已逐项列明。最后补充的Preparing优先逻辑另经delivery/storage race、make verify，以及最终代码实际BuildKit/Flux专项 **677.700秒**；CI/CD场景509.14秒，其中自动依赖/重启/旧来源拒绝/失败门禁156.91秒。专项只选择发布相关场景，不冒称第二次全量回归；两个临时k3s顺序执行并正常清理，没有读取用户kubeconfig。

**homelab最终版本**：`zot.k.mygo.rocks/forgelet/server@sha256:a05d530e98ff7795998de2f79486fe3d702af10aba34a6008b8beadc336ba5e2`，二进制18668e5f5570；SQLite已备份，配置/权限/资源预算与并发2保留，升级保留活跃steam-cm Pod UID。Admin Web 48b3a3e8的原workflow完整重跑、缓存恢复/导出及GitOps/Flux部署4d8ade69通过；steam-cm a46c97d8的原workflow完整重跑与GitHub Checks成功。两次都使用原固定源码/计划，不是新增push。最终版本旧来源诊断4bddb678被superseded；测试仓库缓存满额/产物保留/重启恢复通过，临时额度已恢复。真实验证的完整ID、digest、revision、测试结果和边界见上文。

**尚未覆盖的边界**：防倒退针对自动GitOps部署，不为registry的可变latest标签排序；部署继续使用digest。Tasks 分支冷命名空间已通过默认分支缓存回退完成真实 20 分钟验收；默认分支也从未缓存过的新依赖集/新仓库仍按 miss 处理，不承诺任意全新冷构建。其余仓库的唯一CI来源和实际业务CD接管仍未完成。CM本次未复现旧公网下载超时，不能因此将外部依赖可用性视为已根治。Codecov外部接入及Forgelet自身CI仍按12.3推进。

本轮源码已提交并推送 `461b709`（分支 `chore/homelab-reset-20261023`）；owner 的 AGENTS.md 修改未纳入提交，保持原样。最终补丁、新测试文件、镜像与二进制hash、升级备份、自动验证日志及真实验收证据保存在本机私有 `~/.config/forgelet/stage13-reliability-20261029`，不含对外回显的token。


## 阶段13后续：Tasks 分支冷缓存完整 workflow（2026-10-30，已通过）

本批无需新增产品代码：12.1 的“当前 ref→PR base→默认分支”缓存回退已经覆盖此前失败的独立 ref 冷命名空间；本次用真实仓库验证并补齐回归，不延长原 20 分钟、不删除步骤或缩小断言。阶段13修复已提交并推送 `461b709`，冷缓存回归与记录为 `0ea2d1d`。

- **真实运行**：steam-tasks `22b8b3238b85c2164b248fe88bcf48eddd2f2984`，手动 `workflow_dispatch` + `postgres: true`，ref `refs/heads/stage13-cold-20261030`（该 ref 无自身缓存），installation 174462839；原 workflow、原 20 分钟、原测试/断言和 PG18 输入均未修改。run `847c22df2e5f397b9f5ff15199cd34f5` / job `1cb5de20c9f11c0bf7671fb4` **success**：preparing 84.6 秒，executing 793.5 秒（13分13.5秒），cleanup 0.4 秒；原 budget 1200 秒。
- **缓存命中**：setup-go `cache-hit=true`，从默认分支回退恢复 1,592,817,063 字节；Atlas cache-hit=true（34,939,069 字节）。两个主键命中后 post 不重复保存。该 run 在当前 ref 开始前没有任何 cache 对象，证明走的是跨 ref 回退而不是同 ref 热缓存；写入仍留在当前 ref。
- **步骤耗时**：checkout 90.9 秒、setup-go 175.6 秒、modules/static/build 47.7 秒、short/race 73.1 秒、完整 PG18 275.6 秒（wrapper 内部 4分33.2秒）、Codecov 96.5 秒。Codecov 仍缺 token，`fail_ci_if_error:false` 下步骤绿色不代表外部上传成功，保留 12.3 边界。
- **保留失败**：首个同计划 run `fcc4130d9fa5a47d722bc47b` 在 short/race 步骤 failure，仅 `TestEnginePausesWithoutChargingTheBudgetOnResourceFaults`（`internal/online/engine/engine_test.go:662`）在 50ms 观察窗口内只记录 3 次调用；业务测试/断言未修改，PG18 与 Codecov 步骤 skipped。同一固定计划重跑通过，属于业务测试时序抖动，不归因于冷缓存或平台，也不改写原失败。
- **回归与本轮检查**：新增 `cacheReadRefs` 的 `workflow_dispatch` 独立 ref 单测；HTTP/SQLite 集成新增手动冷 ref 读取默认分支；Testcontainers 分支回退场景新增“无自身缓存的 `workflow_dispatch` ref 在 1 分钟 job timeout 内恢复默认分支对象”，并保留重启与写入隔离断言。目标 Testcontainers 专项 **PASS 801.518 秒**（叶场景 45.00 秒，含临时 k3s/镜像准备），临时资源已清理；完整 `go test -race ./...` PASS，`golangci-lint` 0 issues。未修改生产代码，homelab 服务端无需再次部署。
- **边界**：本次证明“分支/手动 ref 冷命名空间”可复用默认分支已有对象；若默认分支也从未缓存过该 key（新依赖集或新仓库），仍按真实 cache miss 处理，不伪造命中，也不保证任意全新冷构建都在 20 分钟内。默认分支缓存仍受阶段13容量淘汰和 6GiB 总预算约束。


## 阶段14：其余业务日常接入完成（2026-10-31）

本轮完成Tasks检查预算收口、其余7仓库唯一日常CI来源及六个业务的GitOps镜像接管。Owner确认CM保留受控生产发布；允许整合并推送本地已提交业务代码，原ETL/Tasks等工作目录的未提交改动未纳入。没有新增常驻服务或修改控制面生产Go代码。

**实际源码与交付**：下表六个新源码的真实push均完成原检查→镜像发布→native CD。五个运行应用已核对新digest、更新副本/代际、Flux最新revision和HTTP健康；ETL原replicas=0保持，不能称为运行中或deployed。

| 仓库 | 最新已验证源码 | 真实 push run | 镜像 digest 前缀 | 最终交付 |
|---|---|---|---|---|
| steam-platform-server | `fefdb541` | `cd8184a83363a0403501d88f` | `8f13edf1254b` | deployed，1/1，HTTP200 |
| steam-platform-etl | `7e2176ca` | `8ddebed6e6b3fc7594203a43` | `042366ee4fb3` | delivered，Flux Ready，保持0副本 |
| steam-admin | `e2667b35` | `8b7c5e03bff97c4356d9fded` | `72debb09acdc` | deployed，1/1，HTTP200 |
| steam-api | `98ccf8b5` | `f7a8a16ee5823aaf807b5bdf` | `82d8e36ed24f` | deployed，1/1，HTTP200 |
| steam-login | `6c017290` | `27ccf1dfc5af849cae9b2e84` | `d892e95b339b` | deployed，1/1，HTTP200 |
| steam-tasks | `9fd729f6` | `e15dcc13972d80674a07f2df` | `5918438a12b1` | deployed，1/1，HTTP200 |

对应delivery：Server `490c6927c8d7e324eeb2e6276d7df5bd`、ETL原投递 `d4304fb2f10aa7014bc86d5f6dbd0193`（回滚恢复后以 `079479fda72229d5313b16c89aeba4e3` 为当前记录）、Admin `ff021d695f5ad83f76209e42b834d0d9`、API `b2a363d399facd813c17a63347a242ac`、Login原投递 `579144841711118cb684f3710dafdbea`（恢复后 `f35fe0951db2239fc70407e263e89390`）、Tasks `7cc5f63e544301a075a4c9beca23a372`。最终共享GitOps HEAD/六个Flux revision均为 `739e4e3096105bcc2c5312657d33f854ba15f57d`；原交付revision保持各自实际commit，不伪造相同发布时间。

**Tasks 20分钟检查**：`9fd729f6` 的reliability子job `eceafa8e3e82a59721fb5796` success，preparing **139.192秒**、executing **754.285秒（12分34秒）**、cleanup0.306秒；含准备约 **14分54秒**。原job1200秒、全部测试/断言、`-race`、`-count=1`、PG包串行`-p=1`与内层15分钟均保留。Go/Atlas cache-hit=true；完整PG18 **53包通过**，测试命令4分57.733秒、整步300.265秒。发布入口显式调用`postgres: true`，失败不放行publisher；开发检查保留快路径。PG新增独立`coverage-pg.out`，与前一步unit使用相同race+coverage编译模式复用构建，原unit coverage.out及上传入口保留。此前a725的PG步594.40秒，新值是本次观测，源码和负载不同，不将差值全部归因于编译参数。

Tasks镜像job `045bec616ecae12b0540ba75` 真实使用Buildx及内网镜像源，原全部应用程序构建通过，`sha-9fd729f`/`latest`/Action输出均为 `sha256:5918438a12b158edef33f44cd0356bd27f010e0fb228fc9e600fe67f1fe73859`；GHA构建缓存首次导出成功323.6秒。Flux按原Recreate策略更新，最终仅一个新Pod、零重启、/ready HTTP200，原运行配置逐字段保留。**20分钟指原reliability检查job，独立镜像构建/缓存导出及CD不计入该job预算**；本次没有额外重跑Tasks镜像热构建。

**唯一CI来源与源码安全**：7个追加仓库的10个GitHub hosted workflow均为disabled_manually，Forgelet入口/授权仍启用；最终逐个复查，恢复命令在私有`ci-switch-proof.json`。此前两个Web试用仓库状态保持。本次六个源码共16个精确SHA的Forgelet Checks均completed/success。CM本轮414e881原test的9步通过；额外image验收曾因资源Pending而主动取消，不将该run记为完整成功。其Rust/image输入相对阶段13完整通过的150a780未变，414的新变动为Go operator/部署文档；本轮不部署CM、不触发生产发布。

在独立checkout合并本地已提交与较新远端源码，普通fast-forward push，无force push。Tasks保留上游managed-scope/DuckLake扩展，冲突的Atlas校验文件由官方CLI重算；原工作目录未执行checkout/reset。接管期间识别其他开发者将Tasks现网从0396推进到32b87bd6，停止旧镜像复制，改按当前32b87bd6等价迁移，未以旧快照倒退。Server/ETL补发布入口，ETL从go.mod解析公开SDK命名build context；Admin image依赖reusable CI，Login保留GHCR并拆分Zot publisher，Tasks main不再重复独立ci入口。

**权限与运行配置**：现网六个镜像逐一复制到Zot且原始/目标raw manifest digest相同；每应用独立publisher/read-only reader，11个新增账户只授权对应路径，既有Tasks publisher保留。GitOps仅存selector/labels、镜像和pull Secret名称，无运行env或凭据。独立Flux SA仅管理指定Deployment、读取ReplicaSet，prune=false/Orphan；完整现网spec先保存独立SSA归属，备份并移除旧client-side apply迁移注解。初次缺selector被Flux dry-run拒绝，没有写入现网。完整运行字段除预期image/pull Secret外均逐字段一致。

**实际回滚/恢复**：Login业务源码未变化，真实回滚至已复制的58935481（b83f08f9）并HTTP200，再恢复d892e95b（f35fe095）并HTTP200；同ID重放未产生重复GitOps写入或回退。ETL在0副本下回滚至92b4f691（a3d5c401），再恢复042366ee（079479fd），两次均delivered/Flux Ready且始终0副本，没有启动CDC。没有对Tasks/其他有数据服务做未经兼容性确认的试验性生产回退。

**本轮阻断修复与失败保留**：

- ETL19a85ec7原make check成功，新增SDK脚本因执行镜像无Python失败；7e2176ca改用Go原生download/list，不再为公开SDK注入额外token，后续完整成功。
- API359661bc原Redis测试被首次公网下载耗尽45秒；改用含Redis的postgres镜像组，后续原测试3.86秒。HTTP/2断言失败来自历史工具镜像全局`GODEBUG=http2client=0`，同Linux/Go1.26原测试在该flag下失败、清空后通过。修正工具镜像配置、保持全部文件系统层digest不变；API98ccf8b仅在go mod download步骤保留代理绕行，原HTTP/2断言通过0.01秒，未修改业务断言。
- Tasks a725391完整失败保留（executing1104.18秒，publisher/CD skipped），唯一失败为月末保留测试：10月31日减25个月归一化到10月1日，导致原本想构造的窗口外历史落入保留窗口，期望1实际2。0746d7c先锚定月初再减月份，保留全部数量/活跃任务/receipt断言，增加31日及闰年二月用例；生产保留逻辑未改。自己的0746中间运行因采用最终编译复用配置取消，未取消其他开发者运行；9fd最终完整成功。

**自动测试**：最终`make verify` PASS（Go race/HTTP/SQLite、构建、lint/generate、42前端单测、17浏览器40.3秒）。新增六仓库YAML夹具验证发布依赖、PG输入、SDK上下文、下载flag作用域和缓存构建入口。实际BuildKit/Flux专项Testcontainers **709.539秒**，含最小镜像清单接管完整spec比较53.88秒、原失败/回滚/重启/旧来源门禁150.01秒；六应用Zot ACL真实Testcontainers均通过。最终实际工具镜像HTTP/2探针Testcontainers **2.340秒**，Docker API复制二进制，不依赖daemon可见宿主临时目录；未覆盖继承环境来掩盖旧问题。Tasks四组真实PG18+race Testcontainers **27.468秒**（当前日期、10月31日、3月31日、闰年2月29日）。此前Flux专项一次因等待旧ledger超时、一次因官方下载网络超时，失败日志保留；最终等待实际Flux健康/revision，官方v2.6.4可选预载限定固定SHA及4MiB上限。**本轮是相应专项，不冒称新全量Testcontainers**；阶段13完整2642.225秒及最终发布专项677.700秒另见上文。

**homelab收尾**：控制面仍为a05d530e二进制，runner改用 `82a96bb59b1a29ea4997104e4ad929c824ae61b52896b57a1792eb0ce4be0147`。为读取profile重启控制面时活跃执行Pod UID全部保持。Ubuntu解除旧node2限定，supervisor request256→128Mi、limit1Gi；engine仍4Gi request/limit及原CPU预算，并发2保持；node2预留仍不足，不冒称恢复双worker容量，没有迁移Windmill等其他服务或把CI放到etcd节点。最终执行Pod全部清理，仅余控制面；五个运行应用HTTP200、ETL0副本、etcd firing为空。临时复制进程、端口转发、合并认证文件及旧部分镜像缓冲已清理，专用凭据仍仅保存在私有目录/对应Secret。证据目录为`~/.config/forgelet/stage14-adoption-20261030`。

**边界**：13.4已证明独立冷ref读取默认分支缓存，本次main检查也命中；默认分支从未缓存的新依赖仍是真实miss，不承诺任意新仓库全冷构建都在20分钟。Codecov17.634秒步骤绿色仍伴随token警告，不代表外部覆盖率上传成功，12.3保持待办。恢复GitHub hosted只恢复CI/镜像发布，不会运行Forgelet注入的native CD；应急部署仍须显式更新GitOps。原工作区AGENTS.md改动保持，Forgelet本仓库本轮测试/文档没有自动提交或推送。

## 2026-11-08：集群外 runner 调研与规划

- **计划**。拉取微软 WSLC CLI/API、配置和教程原文，核对 GA 公告、session/VHD/网络架构与 WSL 安全边界。参考 GitHub Actions、GitLab Runner 和 Buildkite，设计外部 HTTPS 拉取、事务租约、管理员 profile、Mac/Linux 原生执行与 Windows 每 job 一个 Linux 容器。实施顺序见 [plan.md](plan.md)，详细设计和来源见 [architecture.md](architecture.md)。
- **代码实现**。本轮交付设计和任务清单，runner 产品代码待阶段15实现。
- **现有代码验证**。Go 1.27.3 在本机完成 `darwin/arm64` 构建及 `linux/amd64`、`linux/arm64` 交叉构建，覆盖 `./cmd/executor` 和 `./internal/executor`。本机六项既有 executor 用例通过（2.845 秒），覆盖 workspace、固定 SHA checkout、取消及子进程清理、结果 ACK 丢失重试。此结果只验证现有 executor 的可复用基础。
- **集成与平台验证**。外部 runner 的 HTTP/SQLite、真实临时 k3s 和 Windows/WSL2 验证均待实施，WSLC 结论来自微软文档。现有 homelab 未参与本轮验证。

## 2026-11-08：macOS 桌面 Runner 首批实现

- **计划与 UI**。拉取 Native Shell v0.4.0 `e626a8d` 源码和 macOS、Rust、CLI 开发文档，确定原生 AppKit 窗口、单执行槽和用户手动启停。设计及后续见 [architecture.md](architecture.md#macos-桌面端首批) 和 [plan.md](plan.md)。
- **实现**。`make runner-macos` 生成 Apple Silicon `.app`。桌面进程管理 Go runner 的生命周期，连接配置和设备凭据通过私有管道传递。控制面 `external_runners` 绑定单仓库、workflow 和 ref，按 SQLite 事务分配与续租，沿用全局并发与原有日志、结果、artifact 和 Checks。SQLite 升级到 v8，备份恢复会废止旧租约。接入命令见 [deployment.md](deployment.md#macos-桌面-runner)。
- **自动测试**。HTTP/SQLite 及真实 shell 覆盖外部任务、Pod 并发额度、重复领取、租约隔离与过期、停止运行中任务、回传日志与 artifact、能力拒绝、备份恢复。最终 `make verify` 通过，含 Go race、lint、42 个前端单测和 17 个浏览器场景。前一轮现有仓库选择器浏览器用例因一次滚动加载两页失败，专项复验和全量复跑均通过。Rust release 构建、Clippy 和 `.app` 签名核对通过。
- **本机验收**。打开最终 `.app`，连接本机临时 forgelet HTTP/SQLite 实例，领取工作流，在本机编译并运行 Mach-O arm64 程序，控制面收到成功结果、日志及 artifact。原生窗口显示构建中和上次任务已通过。另验默认暂停、凭据遮罩、启停、同一窗口重启和退出后的进程回收。
- **真实临时 k3s**。外部 runner 专项通过（全程 100.101 秒，叶场景 20.29 秒）。使用实际安装清单、临时 HTTPS 证书及从项目 Dockerfile 构建的 server/executor 二进制，装入仅含该专项所需工具的测试镜像。两个真实 Pod 占满并发时 Mac job 留在队列，Pod 取消释放额度后外部执行器领到 job，在本机写入 Darwin 工作区，控制面 Pod 重建后原租约仍可续租并成功上报日志和产物。旧探针因工作区路径写错导致租约到期，修正后通过。标准集成镜像构建因上游依赖下载缓慢结束等待，本轮未跑全量 Testcontainers；临时集群正常清理。
- **待办**。homelab 接入、一次性设备登记、控制面排队诊断、Windows 与 Linux 桌面端仍待实施。Mac 包为本机 ad hoc 签名，当前试点以配置文件中的设备凭据摘要接入。

## 2026-11-08：macOS 桌面 Runner 0.2.0 日常版

- **实现**。按钮改为「开启 / 停止」。NSH AppKit 界面改为系统标题栏、紧凑侧栏、日志与状态分栏、跟随输出和浅深外观，附带原生菜单、Dock 图标、系统剪贴板和保存面板。`⌘R` 启停，`⇧⌘S` 导出。日志从 executor 脱敏且控制面确认的 chunk 镜像，重试只显示一次。保存任务由窗口持有，在后台线程写文件。
- **自动测试**。`make verify` 通过，含 Go race、lint、42 个前端单测和 17 个浏览器场景（40.0 秒）。增加 ACK 丢失时本机日志镜像不重复及 HTTP/SQLite 回传断言，Rust 两项记录缓冲用例和 Clippy 通过。
- **真实仓库与原生 UI**。最终 App 连接本机临时 forgelet，通过真实 HTTPS GitHub checkout 固定的 `golang/sync` 提交 `1f920df1e8fcf601d1aaf0f2ea500e1d2ccce105`。Go 1.27.3 darwin/arm64 上 `go test -race -count=1 ./...` 四个包通过，`go build ./...` 成功，`semaphore.test` 识别为 Mach-O arm64，`build-info` 产物由控制面保存。系统保存面板导出的 `.txt` 已读回校验，含任务通过状态、完整提交及构建日志，设备凭据未进入导出。前两次候选包的 checkout 和构建通过，但菜单导出未完成；将请求与异步任务挂到窗口 owner 后，最终实测通过（含人工交互 151.518 秒）。[验收源码](https://github.com/golang/sync/tree/1f920df1e8fcf601d1aaf0f2ea500e1d2ccce105)
- **发行与接入**。验收后以 `make runner-macos` 生成 `bin/Forgelet Runner.app` v0.2.0，Apple Silicon 双二进制，本机 ad hoc 签名。此次使用本机临时控制面，日常接单需要 homelab 部署支持外部 runner 的控制面并配置设备 profile。[接入步骤](deployment.md#macos-桌面-runner)

## 2026-11-08 Mac 镜像构建和部署现状

- **计划与实现**。管理员在 `external_runners.<profile>.build` 配置镜像仓库和目标平台，控制面将两者固化到任务计划。Mac 上的 `forgelet/build@v1` 通过 Docker Buildx 构建并推送，回传镜像 digest。控制面独立读取 registry 的 manifest 和 config，核对 digest、OS 与架构，之后才允许自动生成的 native 部署任务使用该 digest。镜像层经 registry 交付给 kubelet。原生 App v0.3.0 在任务状态和导出中显示目标平台。[接入配置](deployment.md#从-mac-发布集群镜像)
- **自动测试**。`make verify` 通过，含 Go race、HTTP/SQLite、lint/generate、42 个前端单测和 17 个浏览器场景。新增 registry、HTTP 和 SQLite 联合回归，覆盖架构匹配放行、架构不符拒绝、结果提交后 registry 不可用时重放。Rust Clippy、两项测试、release 构建和本机 ad hoc 签名核验通过。
- **实际触发与构建**。签名测试 GitHub push `mac-image-cd-smoke` 被真实 k3s 中的 Forgelet 接收。GitHub App 与 GitOps API 使用独立测试夹具，Mac 的 release `.app` 内置执行器从公共 GitHub 仓库检出 `traefik/whoami` v1.11.0 的 `7e57190724ca7c0a74aa7f878b6cefe13b11994f`。测试 Dockerfile 以 `TARGETOS` 和 `TARGETARCH` 编译真实应用，检查 registry 中镜像配置和容器内二进制的 ELF 架构。[验收源码](https://github.com/traefik/whoami/tree/7e57190724ca7c0a74aa7f878b6cefe13b11994f)
- **linux/arm64 全链路**。run `82b27e9078cb583b7603b58b` 产出 `sha256:3e14a61375e5c49493142370e5cea91fd6d304feb04de6211aaa71174283a5bd`，二进制为 `EM_AARCH64`。交付 `1a18a83bca0e5e7387637a76875ebe73` 达到 `deployed`，GitOps 提交与 Flux 应用的 revision 同为 `aeb8779ad965d839208dd1adca3464ce705274db`。临时 k3s v1.34.4+k3s1 节点从 registry 按同一 digest 拉取，Deployment 有 1 个可用副本，Pod HTTP 返回 200。
- **linux/amd64 发布**。run `0167082e1cdb7b4d3cce0a84` 产出 `sha256:8593307f4f8f6382ec207f6c1d89735944c7e69817dca36c3b07f354acbaaa3e`，registry config 确认为 `linux/amd64`，镜像内二进制为 `EM_X86_64`。OrbStack 上模拟的 amd64 k3s 因 seccomp 限制无法启动 Pod sandbox，amd64 节点上的部署仍待验收。
- **验收边界**。临时 registry 使用匿名 HTTP。默认 Docker driver 委托 daemon 推送时尝试 HTTPS，最终改用独立的 `docker-container` builder 完成测试。真实 k3s、Distribution registry 与 Flux v2.6.4 专项通过（220.012 秒）。本轮的集群验收限于该专项，homelab 与生产私有 registry 待接入。

## 2026-11-08 homelab Mac 到 amd64 试点

- **试点范围**。使用专用私有仓库 `shitamachi/forgelet-e2e-app` 的无状态应用版本，在 `codex/mac-amd64-pilot` 分支登记专用 workflow。GitOps 使用 `shitamachi/forgelet-e2e-gitops` 的独立同名分支，Flux 将服务部署到 `forgelet-mac-pilot`。原 demo 的 `/healthz` 在收尾复查时仍返回 HTTP 200。
- **控制面升级**。先保存并通过 SQLite v7 快照完整性检查，再部署本地已验证源码构建的 `linux/amd64` 控制面。首个镜像保留了本机 `0700` 的二进制权限，非 root 容器启动被拒绝，Forgelet 入口一度返回 503。重打时显式设为 `0755`，用实际 UID 1000 验证执行后替换。最终镜像为 `zot.k.mygo.rocks/forgelet/server@sha256:6e337ae2864e20352dfb38d66fa018b216c379471e050000eaf110e690a88e04`，Forgelet 入口恢复 HTTP 200，已有管理配置及排队执行 Pod UID 均核对保留。
- **私有 registry**。在现有 Zot 仅为 `forgelet/pilots/mac-amd64` 增加三个 scoped 身份，分别用于 Mac 推送、控制面核验和 Pod 拉取。Zot 重启加载 ACL 后入口返回 HTTP 200。三个身份访问控制面镜像目录均返回 403，两个只读身份尝试推送均返回 403，试点镜像的匿名 manifest 请求亦被拒绝。
- **触发与构建**。真实 GitHub webhook `5f684128-db55-11f1-8c81-95728ab28fc6` 触发 run `36a27a144924fcdca4620e93`。Mac 使用 release `.app` 内置执行器，从 GitHub 以短期凭据 checkout 固定提交，`Darwin arm64` 上原应用 race 测试通过。控制面下发 `linux/amd64`，Mac 推送 `zot.k.mygo.rocks/forgelet/pilots/mac-amd64@sha256:2e3e1d3b712e9ab24e44bc025abb81ac8a037c3f1e327fde1de6f73048058c39`，控制面核验后接受成功。独立读取 registry 确认 OCI 平台为 `linux/amd64`，镜像内应用二进制为 x86-64 ELF。构建与交付两个 GitHub Checks 均成功。[源码提交](https://github.com/shitamachi/forgelet-e2e-app/commit/d8925562c958cbc0663caef1360bc825e85ee48c)
- **部署与健康**。交付 `91a383238f932bccfaadfe09eeb99715` 达到 `deployed`。Flux Source artifact、Kustomization 应用 revision 和 Forgelet 观测 revision 对齐到 `dd03a55f4bb428e418743508879e2d898659e178`。真实 amd64 节点 `node3` 上的 Pod `mac-amd64-pilot-5d97966ccd-67qpq` 实际拉取同一 digest。Deployment 为 1/1，Service 的 `/healthz` 和 `/` 均返回 HTTP 200，后者返回 `healthy: true` 与版本 `mac-amd64-pilot-20261108`。[GitOps 提交](https://github.com/shitamachi/forgelet-e2e-gitops/commit/dd03a55f4bb428e418743508879e2d898659e178)
- **收尾**。试点服务与配套配置保留，Mac 执行器和专用测试 builder 已停止。本轮运行了实际仓库 race 测试和真实 homelab 闭环。控制面构建来源、升级前快照及运行证据保存在本机私有 `~/.config/forgelet/stage15-mac-pilot-20261108`。

## 2026-11-08 Web Runner 管理与业务日常发布

- **实现**。Web **Runners** 显示 YAML 与 Web 登记的设备、在线状态、当前任务、构建范围及最近连接。管理员可登记、暂停和恢复接单、轮换凭据。暂停保留已有租约，凭据轮换等待当前任务结束。SQLite 保存登记与管理状态，设备凭据只在签发时显示。
- **自动验证**。`GOFLAGS=-p=2 make verify` 通过，含 Go race、lint、42 个前端单测和 18 个浏览器用例。首轮既有 OAuth 测试等待响应超时，复验通过。临时 k3s Runner 专项通过（87.722 秒），覆盖 Web 登记、暂停、与 Pod 共享额度、重启后续租以及新旧凭据校验。该次执行限于相关专项。
- **homelab 控制面**。升级前保存并核对 SQLite v8 快照，使用 UID 1000 验证构建产物可执行后发布。实际镜像为 `zot.k.mygo.rocks/forgelet/server@sha256:fb262e95c53e7aaf8c323d4867e3d420bd4768b0c4b6a05806a1b5807e469e11`。原登记与排队 Pod UID 保留。用 Web 管理 API 登记 `macos-admin-web`，现场观察到在线、执行中和当前任务。控制面从已有 Zot 只读身份分别读取试点和业务镜像，Mac 使用已有业务路径专用推送身份。
- **业务切换**。`steam-admin-web` 的 `main` push 使用 Mac workflow，保留原类型检查、单测、前端构建及生成文件检查。PR 与其他分支检查沿用原 workflow，版本标签和手动构建沿用原镜像 workflow。[主分支切换](https://github.com/shitamachi/steam-admin-web/commit/7fafda2efbd38d2d8f1d3daacfb02285dd20519d)
- **实际回滚**。首发 `a3beac6cceed008929ebb43c9f6a71e5` 的 Mac 构建和推送成功，新 Pod 因 Nginx 模板文件权限无法启动，旧健康副本继续服务。Forgelet 回滚记录 `4a194c7c2c61372f95f200998da571a8` 达到 `deployed`，Flux 应用 `a6be7f32ebcfa344a61ad447ff6265f5d0f3c7c0`，恢复已知健康的 `sha256:4d8ade69aa62e99acadaf79cb5281a7f917c89c59a410fb2f526a263800ded9d`。[回滚提交](https://github.com/shitamachi/forgelet-homelab-gitops/commit/a6be7f32ebcfa344a61ad447ff6265f5d0f3c7c0)
- **正式发布**。修正 Nginx 模板为 `0644`，在 Mac 对同一提交运行 32 项单测、构建与 UID 101 的 amd64 容器启动检查。修正后的真实 push 经 Mac Runner 复用已验证构建层并推送 `sha256:aee66e0599e18f00f67231ab68de79aec84ca933ab3fcad8486a04fb84b75c2e`。运行 `2339f1f8bd99e290f5a3e4bb` 的两个 GitHub Checks 成功。交付 `21c425b0e577e7f5ae97b8dd464bccca` 已部署，Flux 应用 `838ec0dbae2bb64ef79b3f442ef46dcda9926973`。真实 `linux/amd64` 节点 `node3` 运行同一 digest，Deployment 1/1。集群 Service、站点首页、主 JS 和 `/healthz` 返回 200，匿名会话 API 经站点代理返回 401。[源码与 Checks](https://github.com/shitamachi/steam-admin-web/commit/d957bd47a25a2cc1218171eadba9fb7155b122e6/checks) · [GitOps 提交](https://github.com/shitamachi/forgelet-homelab-gitops/commit/838ec0dbae2bb64ef79b3f442ef46dcda9926973)
- **日常操作**。最终发布的上一 digest 是实测回滚的健康镜像，Zot 仍可读取。验收执行器已停止。主分支日常发布前启动 Mac Runner，发布与回滚步骤见 [操作手册](deployment.md#steam-admin-web-日常发布与回滚)。控制面备份、启动脚本、发布和健康证据保存在本机私有 `~/.config/forgelet/stage15-daily-runner-20261108`。
- **macOS 安装**。沿用 Web 工作台的 F 和蓝色圆点生成应用图标。通过 `make runner-macos` 构建 0.3.0 Apple Silicon release，并安装到 `/Applications/Forgelet Runner.app`。本机安装包通过 ad hoc 签名校验和图标资源核对，从安装路径启动后保持暂停。

## 2026-11-08：Finder 启动 steam-admin-web Runner

- **实现和安装**。Apple Silicon 0.3.1 从当前账号的私有 profile 加载 `macos-admin-web`。点「开启」时从原 `0600` 文件读取设备凭据，经 stdin 传递；现有专用 Docker 配置、OrbStack socket 和 `forgelet-admin-web-mac` builder 进入内置执行器环境。通过 `make runner-macos` 构建并替换「应用程序」内的 App，安装包通过签名核验。
- **自动验证**。Rust release 三项测试和 Clippy 通过，覆盖私有配置文件权限、符号链接、文件类型和长度检查。原 builder 导出本地 OCI 镜像并验证为 `linux/amd64`，专用 Docker 配置从 Zot 读回现有业务镜像 manifest。
- **实际接入**。从安装路径启动，点击「开启」后窗口显示「等待任务」，真实 homelab 的 `macos-admin-web` 状态为 `online`，心跳更新。核对内置执行器环境后点击「停止」，窗口回到「已暂停」。本次实测范围为接单连接及本机构建配置，业务发布与 Flux 证据见上节。

## 2026-11-08：Mac Runner 共享队列

- **实现**。控制面用凭据识别设备，按 `runs-on: macos-arm64` 将已启用、已授权仓库的外部任务放入共享队列。SQLite v8 的 job JSON 单独保存执行设备，维持每设备一个租约及全局额度。Web 登记只填设备名。镜像仓库和 OCI 平台由控制面的 `external_builds` 按仓库、workflow 和分支配置。旧设备凭据、已分配租约、工作流标签和镜像策略可兼容读取。
- **自动验证**。`GOFLAGS=-p=2 make verify` 通过，含 Go race、lint、42 项前端单测和 18 项浏览器测试。HTTP/SQLite 回归实际执行两个仓库的 shell 任务，覆盖同一设备凭据接单、禁用仓库跳过、不同设备续租隔离，以及旧 SQLite 登记。Rust release 测试和 Clippy 通过。
- **临时 k3s 验证**。Runner 专项通过（118.554 秒，子场景 21.48 秒）。沿用正式安装清单、实际控制面和执行器二进制及 GitHub API 夹具，用精简镜像只装本场景所需工具。同一凭据与真实 Pod 共享容量，控制面重启后成功续租，并在首个仓库完成后领取和执行第二个仓库的任务。暂停及轮换凭据验证通过，临时集群已清理。标准集成镜像构建仍在下载 Debian 依赖时已结束等待，本轮未跑全量 Testcontainers。
- **本机与 homelab**。已构建签名版 `bin/Forgelet Runner.app` 0.4.0，实测加载原私有连接配置，窗口只显示控制面地址和设备凭据。「应用程序」中的 0.3.1 正在接单，本轮保留其运行。跨仓库调度随新版控制面生效，本轮未发布到实际 homelab。

## 2026-11-08：共享队列正式部署与 Mac 0.4.1

- **控制面**。升级前备份 SQLite v8 并通过完整性检查，快照含 230 次运行。将 `linux/amd64` 镜像 `zot.k.mygo.rocks/forgelet/server@sha256:f38a31609f07af8639bf3d7675f1e3e7de29e7bfcca41d5bb634f5565a4a32d1` 部署到真实 homelab，`node3` 上 1/1 就绪。测试期间临时将全局并发由 2 提到 3，为两个已占槽且等待集群资源的 Pod 之外提供一个槽位。结束后恢复为 2，核对 ConfigMap 数据、管理配置和两个 Pod UID。
- **Mac 打包和配置**。重新打包 Apple Silicon 0.4.0 后，首轮任务 `de424549e1fb20c9e4cd9b6c` 领取及 checkout 成功，Go 卡在打开 Finder 继承的外置卷缓存，已取消并保留记录。将 Go 缓存移入 Runner 自己的本机缓存目录，重新签名构建 0.4.1 并安装到 `/Applications/Forgelet Runner.app`。使用权限为 `0600` 的 `connection.json` 引用原设备凭据及 Buildx 配置，Finder 启动后可直接点「开启」。
- **真实跨仓库任务**。从安装版使用 `macos-admin-web` 凭据领取 `shitamachi/forgelet-e2e-app` 的 `macos-arm64` 任务 `623b0c87cae02a9d62440ced4407c10a`，检出固定提交 `d8925562c958cbc0663caef1360bc825e85ee48c`，在 Darwin arm64 上通过 Go 测试并编译 Mach-O arm64。任务记录有实际设备 ID，从控制面下载并核对了证明产物，GitHub Check 为 success。收尾时设备在线、Forgelet 和 Admin Web 的 `/healthz` 均返回 200，Flux `forgelet-admin-web` 为 Ready。[Forgelet 运行](https://forgelet.k.mygo.rocks/runs/623b0c87cae02a9d62440ced4407c10a) · [GitHub Check](https://github.com/shitamachi/forgelet-e2e-app/runs/128712190531)
- **自动验证**。`GOFLAGS=-p=2 make verify` 通过，含 Go race、lint、42 项前端单测及 18 项浏览器测试。备份、部署及实测证据保存在本机私有 `~/.config/forgelet/stage15-shared-runner-20261108.NLR3j0`。

## 2026-11-08：优先 Runner 与集群回退

- **实现**。`prefer_runner` 默认开启，`runner_fallbacks` 为可移植标签指定 native Pod profile。近期轮询、空闲、未暂停且具备所需 Buildx 平台的设备优先领取；找不到适合设备时用集群 Pod。执行身份在预约时固定。两端使用计划指定的同一 OCI 平台，回退 Pod 按该平台选节点，控制面核验 registry 中的镜像。运行页单独显示镜像平台。
- **自动验证**。`GOFLAGS=-p=2 make verify` 通过，含 Go race、lint、42 项前端单测和 18 项浏览器测试。覆盖 Runner 暂停、忙碌、离线、平台不匹配和关闭优先策略。BuildKit 参数回归断言 Pod 收到 `linux/amd64` 并拒绝工作流改写平台。两条路径均验证正确平台可以解锁部署，错误的 `linux/arm64` 镜像会阻断部署。
- **临时 k3s 与打包**。使用正式安装清单、实际二进制和场景精简镜像，Runner 专项通过（118.141 秒）。可移植 shell 任务先由空闲 Runner 执行，暂停设备后由真实 Pod 完成。该专项验证调度及租约，镜像平台由前述参数和 registry 测试验证。Mac Rust release 测试和 0.5.0 签名打包通过。本轮未部署实际 homelab。

## 2026-11-08：Windows 桌面 Runner 与 WSLC 执行后端

- **实现**。新增 `desktop/windows` NSH Win32/Direct2D 应用，沿用同一租约协议、日志/状态分栏和 Windows 菜单；`cmd/runner` 按平台拆分，macOS/Linux 原生执行，Windows 每个 attempt 用 `wslc run --interactive` 启动一个带 `forgelet.owner/job/attempt` 标签的 Linux 容器运行 `forgelet-runner --exec`。控制面 URL、attempt token、容器工作区和可选 CA 只经 stdin 传入，不出现在 argv 或容器元数据；取消先关 stdin，宽限后 `wslc stop`，最后核对归属并 `remove`；启动时按所有权标签清理强退遗留容器。新增 `internal/wslc` 与 `desktop/windows/image/Dockerfile`（非 root、bash/git/CA/解压工具），由 `wslc build` 生成执行镜像。
- **路由**。轮询新增 `X-Forgelet-Runner-Labels`：Mac 声明 `macos-arm64`，Windows 声明 `linux-<arch>-wslc`，控制面只把同内建标签的 job 发给该设备；可移植标签和未声明能力的旧客户端保持原共享队列。存储层与轮询均增加标签过滤/拒绝断言，Web 控制台同时列出两种设备 profile。
- **打包与启动**。`pwsh desktop/windows/package.ps1` 完成 Windows runner、NSH release、Linux 执行器和 `wslc build`（镜像层缓存命中后重建，最终 `sha256:8c60a13597b17ea65773458583ac8495858d86c2de270743811b52d6638e43c4`），输出 `bin\Forgelet Runner\Forgelet Runner.exe` 与 `forgelet-runner.exe`。实际启动应用核对窗口标题、菜单栏（文件/编辑/运行/窗口）、暂停初始状态和分栏布局。
- **WSLC 真实验证**。`go test -tags=wslc ./test/wslc` 通过（13.2 秒，3 个场景）：自签 CA + TLS 假控制面下，Windows 监督进程领取任务，容器内 bash 步骤输出经日志 ACK 回传、结果上报 `success`、容器按标签清理；取消场景在容器 `sleep` 时触发，控制面收到 `cancelled`，容器同样清理；预置带 `forgelet.owner` 标签的遗留容器后启动，监督进程在领任务前清理并报告「已清理 1 个上次遗留的执行容器」。本机 `wslc 3.0.3.0`。容器经 `host.wslc.internal` 回连宿主，宿主侧不能直接解析该名，因此新增 `wslc.control_url` 供只在本机可解析的控制面地址使用。专项同时暴露并修正了 `wslc list` 只命中一个容器时返回对象而非数组的解析差异。
- **自动验证**。三目标 `go build ./cmd/runner`（windows/amd64、linux/amd64、darwin/arm64）通过；`internal/wslc`、`internal/run` 单测通过；桌面端 4 项 Rust 单测与 release 构建通过；Linux 容器内 `go test ./internal/storage ./internal/server` 通过（41.736 秒 / 57.281 秒）。
- **未完成**。真实 Windows 专用账户上的私网 DNS/TLS、固定 digest、启停/关窗/睡眠唤醒，以及临时 k3s 外部 Runner 协议和 homelab 设备试点仍需实际验收；本轮不把本机 WSLC 专项计作真实集群完成。

## 2026-11-09：真实 homelab 与 steam-admin-web 的 Windows WSLC 验收

- **控制面**。按当前源码构建 linux/amd64 server（内嵌重新生成的 Web 静态资源），以已部署镜像 `sha256:f38a3160…` 为基座叠加新二进制，用 `wslc build` 生成并推送 Zot，最终部署 `zot.k.mygo.rocks/forgelet/server@sha256:3fdb7e3d868e59a16eb4cb963b870a13a760d01db5e46ad1cc5762232f55b529`（含 Runners 页面文案修正）。部署后 `/healthz` 200，`/api/config` 首次出现 `linux-amd64-wslc`（描述 Windows WSLC (Linux amd64)）。回滚镜像即原 `sha256:f38a3160…`。测试期间为容纳三只既有 Unschedulable Pod job 临时把 `max_parallel` 提到 4，结束后恢复 2 并重启；ConfigMap 其余字段逐项比对未变。
- **设备与路由**。经管理员会话在 Web 管理 API 登记 `windows-wslc-01`（`POST /api/runners`，凭据只显示一次），设备凭据保存在本机 `%APPDATA%\io.forgelet.runner\token`，`connection.json` 固定执行镜像 `zot.k.mygo.rocks/forgelet/runner-wslc@sha256:3d391b86…`。同一凭据先领取 `linux-amd64-wslc` 的两类真实任务，未出现 Mac 设备误领。
- **成功路径（真实私有仓库）**。对 `shitamachi/steam-admin-web` 固定提交 `d957bd47a25a2cc1218171eadba9fb7155b122e6` 手动触发 `wslc-check`：容器内检出真实私有源码，`npm ci` 232 包、`biome check` 102 文件、`tsc --noEmit`、`vitest` 14 文件/32 测试、`vite build` 全部通过，`runner.os=Linux runner.arch=X64`、Node v24.22.2；run `8de7b31c40fa9ee59c1d2f3a` 与终验 run `c861a414e8a254370088b754` 均为 success，日志 17 段经控制面确认，容器退出后按标签移除。控制面为提交写入的 GitHub Check `forgelet / wslc-check / check` 为 success（02:45:39Z）。
- **取消路径**。run `3576159a1366083b76f42eb5` 在容器内 `sleep` 循环期间经管理 API 取消：控制面 `cancelled`，GitHub Check `forgelet / wslc-cancel / wait` 为 cancelled，桌面端只报告 stopped，容器被停止并移除。此前同一路径暴露两个真实缺陷并已修复：监督进程 renew 返回时未取消本地执行上下文；取消终结状态用了桌面词汇导致被当成非终态而追加一条 failed。另修正 `wslc list` 单命中返回对象而非数组的解析，以及把 CLI 固定的 swap 警告当失败原因的问题。
- **本机回归**。修复后 `internal/runner`、`internal/wslc` 单测与 `go test -tags=wslc ./test/wslc`（3 场景：成功、取消、遗留容器清理）通过；e2e 用独立 `LOCALAPPDATA` 避开本机桌面 runner 的单实例锁。三目标 `go build ./cmd/...` 通过。
- **边界**。本轮未改写 `steam-admin-web` 仓库与其 workflow：手动运行使用管理端提交的源码，仓库仅新增 GitHub Check 记录。设备与 `max_parallel` 已恢复；执行镜像与 server 镜像保留在 Zot 供后续验收，桌面 runner 已停止，临时管理员会话与设备凭据副本已清理。

## 2026-11-09：Runners 页面文案与设备说明

- **问题**。真实 homelab 的 Runners 页面仍写「在线设备从共享的 macOS 队列接单」，登记、轮换和凭据对话框也只提 Mac 应用；Windows WSLC 设备上线后这些说明与实际能力不符。
- **修改**。页面描述改为按 `runs-on` 标签从共享队列接单；空态、轮换确认、凭据对话框改为「桌面应用」；登记对话框补充 macOS 设备接 `macos-arm64`、Windows WSLC 设备接 `linux-amd64-wslc`、两者共用全局并发额度，示例名改为 `wslc-build`。
- **验证**。`tsc -b`、`vitest run`（3 文件 / 42 测试）通过；`prettier --check` 对修改文件通过（Windows 检出为 CRLF，仓库级 format 检查的既有告警不在本轮处理范围）。重新构建 Web 并叠加到控制面镜像，部署 `zot.k.mygo.rocks/forgelet/server@sha256:3fdb7e3d868e59a16eb4cb963b870a13a760d01db5e46ad1cc5762232f55b529` 后 `/healthz` 200；用浏览器会话实际打开 `/runners` 截图核对新文案与三台设备（含 `windows-wslc-01`）。控制面重启后未轮询的设备显示「尚无连接记录」，与该页既有行为一致。

## 2026-11-09：Runner 设备视图与按余量分配任务

- **按设备展示**。Runners 页改为每台设备一块：在线/执行中/离线/暂停、最近连接、`runs-on` 队列标签、设备自述（系统与架构、执行后端与引擎版本、核数、内存、1 分钟负载），以及正在运行任务的标题、仓库和已运行时长（本地每秒递增）。离线设备显示「上次报告」与上次在线时间，不含瞬时内存与负载。
- **设备自述**。轮询请求新增 `info`：每 30 秒采集一次 OS/架构/版本/后端/引擎/核数/物理与可用内存/负载。Linux 读 `/proc/loadavg` 与 `/proc/meminfo`，macOS 用 `sysctl vm.loadavg` 与 `hw.memsize`，Windows 用 `GlobalMemoryStatusEx` 与两次 `GetSystemTimes` 采样换算忙碌核数；均不启动子进程，任务执行不受限制。控制面校验上界，非法报告整份丢弃；最近连接与自述每分钟最多落盘一次，重启后仍能展示上次在线与上次报告。
- **分配**。空闲设备维持拉取模型；当队列里存在本设备可接的外置任务，且 10 秒就绪窗口内另一台空闲设备覆盖本设备的标签与构建平台、分数（`max(负载/核数, 已用内存比例)`）至少好 0.15 时，本设备这一轮返回 204 让行，随后每约 4 秒重试，对端忙碌/暂停/离线后立即接手。跑任务的设备不参与比较，也不产生额外请求；不引入按任务资源需求或常驻采集服务。
- **自动验证**。新增 `run.RunnerInfo.Score/ValidBounds`、`sysinfo.Read`、`storage.HasQueuedExternal` 与四组服务端场景（让行、暂停对端不阻塞、平台不覆盖不阻塞、重启后保留上次报告）单测；Linux 容器内 `go test ./internal/server ./internal/storage ./internal/run` 通过（44.2 / 47.6 秒）；本机 `internal/run`、`internal/sysinfo`、`internal/runner`、`internal/wslc` 通过；Web `tsc -b`、`vitest`（3 文件 / 42 测试）与改动文件 prettier 通过。
- **真实集群**。部署 `zot.k.mygo.rocks/forgelet/server@sha256:cc070d50ebc90eedf3805f5767992562bec96ffeccd1c16b89f6ba0659199ee3`；两台 Windows 设备（`windows-wslc-01`、临时 `windows-wslc-02`）同时在线并各自报告 `Windows amd64 · wslc 3.0.3.0 · 16 核 · 内存 12.2/31.9 GiB · 负载`；同时提交的两个 `steam-admin-web` 任务分别落到两台设备，页面显示任务标题与递增时长；停止其中一台后，其状态转为离线并保留「上次报告」与上次在线时间（11:46），另一台继续接单并成功完成 `wslc-demo`。测试期间 `max_parallel` 临时由 2 提到 5（三只既有 Unschedulable Pod job 占用全部额度），结束后恢复 2 并重启。`windows-wslc-02` 为一次性验证设备，已暂停接单；控制面无删除设备接口，待需要时补充。

## 2026-11-09：设备移除与分配打分细化

- **移除设备**。新增 `DELETE /api/runners/{runnerID}` 与页面「移除」按钮：删除 Web 登记的设备后凭据立即失效、历史运行记录保留；配置文件登记的返回 422，持有有效租约的返回 409（任务结束后再删）。删除同时清空该设备的内存态（最近连接、就绪、自述、标签），持久化集合为空时写 `{}`。
- **打分细化**。内存压力改为已用超过 25% 后才从 0 线性升到 1，避免普通空闲机器因页缓存被判为缺内存；CPU 仍取 1 分钟负载/核数。新增三台空闲设备（0.94 / 0.375 / 0.02）按余量排序接单的回归，验证前两台让行、余量最多者领取。
- **验证**。`internal/run` 单测（含打分边界）、`internal/server` 全量与 `internal/storage` 在 Linux 容器内通过（56.6 / 43.5 秒）；Web `tsc -b`、42 项 vitest、prettier 通过。真实 homelab 部署 `zot.k.mygo.rocks/forgelet/server@sha256:100741d1c1ee2a1dbb53b66cb00ae5ad32186f33a810525a3bb992b75adc43c4`，`/healthz` 200；经管理 API 删除一次性设备 `windows-wslc-02` 成功（200），设备列表仅剩两台 mac 设备与 `windows-wslc-01`；页面「移除」对话框核对通过（配置登记设备不显示该按钮）。
- **指标开销实测**。`internal/sysinfo` 新增 `BenchmarkRead`：Windows 每次约 11.4 微秒（`GlobalMemoryStatusEx` + 两次 `GetSystemTimes`），Linux 约 95.6 微秒（两次 procfs 读取）；设备每 30 秒调用一次，折算占用低于 0.001% CPU，且不启动子进程、不读取业务文件，任务执行不受影响。

## 2026-11-09：Runner 改为配对码接入，移除配置文件登记

- **接入方式**。桌面端只填控制面地址（Windows 另填执行镜像），点「开始」后请求一次性配对码并显示；管理员在 Web 的 Runners 页核对主机名后批准，设备随即取得凭据并开始工作。配对码 8 位、10 分钟有效、同一地址 5 秒内不可重复申请、最多 32 个待批准；凭据由执行器写入本机缓存目录，应用自身只保存设置，不再需要手写 `connection.json`。重新开始、轮换凭据或被移除后设备会自动重新显示配对码。
- **移除 profile/配置文件登记**。控制面配置不再读取 `external_runners`，SQLite 登记不再包含 policy；设备即 runner，一台机器一个身份。`runs-on` 仍使用设备自报的内建平台标签（`macos-arm64`、`linux-amd64-wslc`）。镜像平台仍由控制面按 `external_builds` 指派，runner 只负责构建它被指派的目标架构，允许交叉构建。
- **Runners 页**。右侧改为「暂停/开始」加三点菜单（轮换凭据、移除）；新增「等待批准」面板显示配对码、主机名、系统与有效期。状态文案改为空闲/运行中/离线/已暂停，去掉「接单」「上次报告」等措辞；离线设备仍显示稳定信息与最近在线时间。
- **验证**。新增配对客户端（请求码、等待批准、过期换码、凭据落盘与校验）与服务端（待批准列表、批准、重名冲突、重复领取拒绝、错误 secret、暂停/轮换/重启、删除）单测；Linux 容器内 `go test ./internal/server ./internal/storage ./internal/run` 通过（60.0 / 47.7 秒）；Web `tsc -b`、42 项 vitest、prettier 通过；Windows 端 `cargo build` 通过。真实 homelab 部署 `zot.k.mygo.rocks/forgelet/server@sha256:b0497d341606ff84d16ceeb3da5669036bef96122b2dbf656bfd6fde100cd241`，线上配置删除 `external_runners` 后正常启动；本机重新配对（码 `YJSY-TBW4`）→ Web 批准 → 设备在线并完成 `steam-admin-web` 的真实 `npm ci`/检查/单测任务；页面待批准面板与三点菜单截图核对。
- **Windows 界面核对**。实际启动桌面应用：填控制面与执行镜像 → 点「开始」→ 侧栏显示「等待配对」与大号配对码 → Web 批准 → 转为空闲并显示系统信息；截图核对通过。
- **macOS 桌面端**。源码同步改造：设置由应用写 `~/Library/Application Support/io.forgelet.runner/settings.json`（控制面地址与可选 Docker 配置），旧的 `connection.json` 首次启动自动迁移并把其中的设备凭据写入执行器缓存，旧设备无需重新审批；界面显示配对码，按钮改为开始/暂停。**本机没有 macOS 工具链，`cargo check --target aarch64-apple-darwin` 因缺少 C 交叉编译器失败，因此这部分只做了 rustfmt 语法检查，未编译、未在 Mac 上运行**，需要在 Mac 上 `make runner-macos` 验证。
- **重新配对**。设备丢失凭据后重新显示配对码：批准时若同名设备处于离线且无租约，直接轮换凭据；在线或运行中的设备返回 409，不会被静默接管。

## 2026-11-09：Windows 单文件发行产物

- **单文件**。Windows 应用改为一个可执行文件：`desktop/windows/build.rs` 在构建时用 `go build` 生成 Windows 执行器并内嵌，`Worker` 启动前把它写入 `%LOCALAPPDATA%\io.forgelet.runner\bin\forgelet-runner.exe`（尺寸相同则复用，写入用临时文件替换，运行中的旧副本不受影响）。用户不再需要把 `forgelet-runner.exe` 放在应用旁边，也没有安装程序或额外目录。
- **打包**。`desktop/windows/package.ps1` 输出 `dist\Forgelet Runner.exe` 与 `SHA256SUMS.txt`；`-SkipImage` 只构建应用，默认仍用 `wslc build` 生成 Linux 执行镜像。`make runner-windows` 走同一脚本。
- **验证**。`cargo build --release` 与 3 项 Rust 单测通过；把单文件单独复制到空目录运行，首次启动生成内嵌执行器并显示配对码 `9YJF-7UBS`，Web 批准后设备在线；`dist\Forgelet Runner.exe` 直接启动正常（53.9 MiB，SHA256 `9c1cb040cd6792dac1d65092f330dc40562777257d9c91ccda70810bcb6948f7`）。
- **边界**。构建机仍需 Go 与 Rust；执行镜像不在单文件内，需要单独 `wslc build`/推送并固定 digest 后填进应用。未生成 MSI/Inno 安装包（本机没有对应工具链）。
- **无控制台窗口**。用户反馈从资源管理器打开会出现黑色终端：应用此前是控制台子系统，且启动 Go 执行器时未设置进程创建标志。现在应用声明 `#![windows_subsystem = "windows"]`（PE Subsystem=2），执行器用 `DETACHED_PROCESS` 启动（只用管道通信，不需要控制台）。实测启动后不再产生新的 conhost，窗口截图只有应用本身；重新打包后 `dist` 的 SHA256 为 `ad7af2b324cca9142c3092cde4445d817f314eb16610666023bafb0dc8f7e68d`。
- **启动时的终端闪烁**。点击「开始」仍会闪黑窗，原因是执行器启动时会调用 `wslc --version` 和 `wslc list` 做版本检查与遗留容器清理，这些 CLI 是控制台程序，从无控制台的后台进程启动时会各自弹窗。新增 `internal/proc.Hide`：Windows 上用 `DETACHED_PROCESS` 启动子进程，macOS/Linux 为空操作；`internal/wslc` 的所有 CLI 调用和 `docker buildx inspect` 探测均走它。实测点击「开始」后 8 秒内不再出现新的 conhost，状态正常转为空闲；随后用真实任务验证容器路径仍可用（`wslc run --interactive` 在无控制台下管道通信正常，run/job 均为 success）。`dist` 重新打包，SHA256 `ac884a3bc2d440f967bd26d03f22ee3338d00b7c70cefff884929b2f5d491f9d`。

## 2026-11-10：macOS Runner 编译、配对与窗口外观

- **实现**。macOS 端补齐上一轮的设置迁移：只有旧 `profile.json` 的安装也能读到地址、Docker 设置与设备凭据，旧设备不必重新审批。隐藏系统标题栏、改为应用自绘 38pt 标题栏（`set_title_bar(Hidden)` + `window_drag`），红绿灯落在侧栏同色区域，侧栏与控制台都延伸到窗口顶边。状态时间轴超过一小时后改用 `H:M:SS`，不再输出 `+318:38` 这类三位数分钟。用户点暂停或关窗时执行器把会话结束当作暂停，不再上报 `上下文已取消` 的 error 状态。
- **自动测试**。`cargo test` 10 项通过（含真实抓取消息的解析用例、迁移用例、时间轴 7 组取值），`cargo clippy -D warnings`、`cargo fmt --check` 通过；Go 侧 `go test`（`cmd/runner`、`internal/runner`、`internal/server`、`internal/storage`、`internal/wslc`、`internal/run`、`internal/workflow`）与 `golangci-lint --build-tags integration` 0 issues。
- **本机实测**。用真实控制面二进制与打包后的 runner 完成配对 → 批准 → 空闲 → 领取任务 → 运行 → 通过 → 暂停取消全流程，日志、任务头与最终状态在窗口与控制面两侧一致；拖动标题栏可用，浅色与深色取样与相邻面板同色。安装 `/Applications/Forgelet Runner.app` 0.5.0 (build 7) 并通过签名核验，发行包为 `bin/Forgelet-Runner-0.5.0-macos-arm64.zip`。
- **边界**。以上是本机临时控制面与真实 `.app` 的验证，homelab 上的真实接单仍需在 Web 批准配对码；`Connection refused`/`SSL handshake failure` 一类失败在带 `https_proxy` 的终端里启动会出现，Finder 启动不受影响。

## 2026-11-10：WSL2 原生后端

- **选型**。查了 `wsl.exe` 实现、WSL 启动流程与 `WslLaunch`（`wslapi.h`）：`wsl.exe --exec` 把子进程 stdio 接到管道并原样返回退出码（实测 `exit 7` → 7），`WslLaunch` 面向自行分发发行版的宿主程序，需要 API 生命周期与句柄管理。因此沿用 CLI 通道，现有「stdin 传配置、stdout 逐行 JSON、关 stdin 即取消」协议原样复用；执行器二进制经 stdin 写入发行版内 `~/.local/share/forgelet/`，不依赖 UNC 或 9p。
- **实现**。新增 `internal/wsl`（列发行版、读 `$HOME`、安装执行器、探测 Docker 版本与 context endpoint、拼 `--distribution/--user/--exec`）、`internal/runner/execute_wsl2.go`（原生执行、取消、日志与终态），`runner.Config` 增加 `wsl2` 字段，`newBackend` 按配置在 WSLC 与 WSL2 间分派，设备标签随后端变为 `linux-amd64-wsl2`。Linux 执行器支持由 supervisor 注入环境变量（`DOCKER_HOST`），并在未给 workspace 时自建临时目录。
- **界面**。Windows 应用「执行后端」改为两个可切换按钮：WSLC 容器（执行镜像 + CPU/内存）、WSL2 发行版（发行版与用户，留空为默认）。设置保存在 `settings.json` 的 `backend` 字段，切换后重新开始即生效。单文件仍只有一个 exe：构建脚本同时编译并内嵌 Windows 与 Linux 两个执行器（69.98 MB）。
- **控制面**。新增内建标签 `linux-amd64-wsl2` 与描述「Windows WSL2 (Linux amd64, Docker)」，控制台 profile 列表与 Runners 页系统摘要显示 `WSL2 · Docker <版本>`。
- **验证（真实 Windows + WSL2）**。在 `archlinux` 发行版（rootless Docker 29.9.2）上用应用逐个跑通：`uname` 为 `6.18.58.1-microsoft-standard-WSL2 x86_64`；`docker version` 的 server 29.9.2；`docker run --rm alpine:3.20` 输出 `docker-in-wsl2-from-app`；job 内 `docker buildx build --load` 构建并运行镜像输出 `image-built-in-wsl2`。三个 run（`ca51b8c4ff57fa5c8e4cc8b7`、`a75e880eed6b4a4a8134682e` 等）均为 `success`。切回 WSLC 后端后设备标签恢复 `linux-amd64-wslc`（`wslc 3.0.5.0`）并正常空闲，说明两个后端可来回切换。
- **测试**。`internal/wsl` 单测覆盖 UTF-16LE 解码、`--distribution/--user` 参数拼装与默认发行版显示；`cmd/runner` 覆盖注入环境变量名的校验；`internal/runner`（Windows）覆盖后端选择与标签推导；`internal/server` 与 `internal/run` 在 Linux 容器内全量通过。macOS 端不涉及此改动。
- **边界**。WSL2 后端以发行版当前用户运行，可访问该用户文件，只用于可信仓库；需要 Node/Python 等工具时由设备自行在发行版里维护，应用不安装运行时。`forgelet/build@v1` 的镜像仓库授权规则未变。

## 2026-11-10：设备上的仓库 secrets（一条配置开关）

- **简化决定**。上一版把 secret 给 runner 拆成五层（策略表、准入、文件投递、运行期守卫、审计表）。复审后认为层数本身就是负担：现有机制已经覆盖主要风险——AES-256-GCM 存储、计划只存名称、claim 之后按 attempt 租约取值、日志脱敏、外部 job 只接受分支 push 与手动触发。因此只保留一个开关，不建新表、不加新端点、不改投递格式。
- **实现**。`server.Config` 增加 `RunnerSecrets []string`，构造时按 `owner/repo` 格式校验；`validateExternalPlans` 从「有 secret 就拒」改成「仓库未列入 `runner_secrets` 才拒」，诊断里带上仓库名和字段名；凭据端点对 external job 写一条 `slog`（job、设备、仓库、数量），不记录值。`cmd/forgelet` 增加 `runner_secrets` YAML 字段。
- **自动测试**。新增 `internal/server/external_secrets_test.go`：未列入时 `/api/runs` 返回 422 且诊断含 `runner_secrets` 与仓库名；同一 workflow 换成 Pod profile 仍正常运行；列入后 poll → claim → `/credentials` 取到实际值（大小写不敏感匹配）。`internal/server` 全量、`cmd/forgelet`、`internal/run`、`internal/storage`、`internal/workflow` 通过。
- **边界**。未执行 `make verify`（含 Web 与浏览器用例的完整链），未在真实 k3s 或真实 WSL2 上验证本轮改动；没有 Web 开关，目前只改配置文件；secrets 仍以环境变量进入步骤，没有文件投递或产物守卫。

## 2026-11-10：OrbStack 与 WSL2 Docker 统一执行

- **实现**。WSL2 在指定发行版和用户下探测 Buildx，发布步骤使用同一个 daemon endpoint 和 builder 配置。显式上报缺少目标架构时，外部构建不予分配。新增 `pod_schedule_timeout`，默认 5 分钟，未绑定 Pending Pod 超时后写入 Kubernetes 调度原因、释放槽位并按 UID 清理。SQLite 事务保留并发领取和取消的正确终态。
- **执行环境**。配置 `runner_platform` 的回退 profile 将镜像 digest 和 Linux 平台冻结到计划。Mac OrbStack 和 Windows WSL2 Docker 使用同一个容器执行器；镜像实际通过探测后设备才可领取。Pod 按相同镜像和平台启动。普通 CI 容器以 UID 1000 运行，使用一次性工作区，宿主目录和 Docker socket 都不进入容器。旧控制面可继续解码新版 Runner 的原格式轮询请求。
- **自动验证**。`GOFLAGS=-p=2 make verify` 通过，包含 Go race、lint、42 项 Web 单测和 18 项浏览器用例。新增环境精确匹配、旧轮询格式、显式 Buildx 平台、超时与并发领取、终态保留的回归覆盖。
- **临时 k3s**。`TestK3sPodScheduleTimeout` 通过（22.048 秒）。真实调度器产生 Unschedulable，控制面重开 SQLite 后沿用原期限，清理首个 Pod，下一任务占用释放的槽位。专项用例使用独立集群与临时数据。
- **Mac 业务试点**。`steam-lake-ingest` 固定提交 `bf4acc7d9e4a6e5b19528c9d4fc3b0e172fd3b21` 在 OrbStack 的 `linux/amd64` 容器执行原 `uv sync --frozen`、pytest 和 Go 测试。使用实际 Dockerfile 目标 `executor-ci-python-go`，本地 manifest 为 `sha256:f68de54dedc0de88592ff42e73c3766e47b070edf446302d472bab7e382ee3b2`。Pytest 70 通过、15 项按原 marker 排除，Go 客户端通过，16 段日志已确认。使用本机临时 registry 和测试控制面，输入为 Git 固定提交归档。首轮公网 Go 模块下载到达试点期限，后续用保留 `go.sum` 校验的本机模块缓存重跑成功。
- **交接**。Mac 应用签名验证通过，Windows Go 监督进程与 Windows 专项测试交叉编译通过。Windows 桌面包在实际 Windows 上通过 `desktop/windows/package.ps1 -SkipImage` 构建。homelab 的三端同 digest 验证与 `steam-admin-web` 的 Windows → Zot → Flux → 健康检查待实际验收；现网控制面未升级，WSLC 仍保留。操作步骤见 [统一 Linux 执行环境](deployment.md#mac-orbstackwindows-wsl2-docker-与-pod-共用-linux-环境)。

## 2026-11-11：Mac 原 YAML 快速验证（Admin Web 完成，Tasks 跳过）

- **代码实现**。act profile 新增可选 `platform`，贯穿 executor 请求、任务容器架构及 `DOCKER_DEFAULT_PLATFORM`。新增 `repository_dependencies`：管理员明确授权同组织私有依赖，计划冻结名称，取凭据前后检查 App 授权，只签发来源与依赖集合的短期 contents-read token；未配置保持仅来源权限。没有修改业务 YAML。
- **自动测试**。平台与 token 范围/缓存隔离、授权撤回、冻结策略变更的回归通过；最终 `GOFLAGS=-p=2 make verify` 通过，包含 Go race、lint、42 项前端单测、18 项浏览器测试。本轮未重跑完整 Testcontainers 套件。
- **试跑方式**。Mac 上的临时控制面复用现有完整 workflow compiler/act 内核，OrbStack 每个 job 使用独立 Docker 引擎，实际任务为 Linux amd64；使用固定远端提交和原 YAML。原工作流文件逐字节与 Git 对象核对一致。此验证没有把已安装桌面 Runner 接到完整 act 租约路径，也没有升级现网控制面。
- **Tasks 未通过**。远端 `main@b163d504b62cb6afd078c25e8f25da7a9d7b419e` 已通过 Go 1.26.4、私有模块、mod verify/vet/build、Atlas、完整 unit/race；真实 PG18 启动后在 `internal/app` 等待，原 1200 秒预算超时，publisher 被跳过。Darwin arm64/Go 1.27.3 的独立诊断取得 handler/target 数量、显式 online shard、writer scope 等合同不一致，以及 lifecycle 测试同步等待 RunCallback 的堆栈；诊断不计为原 YAML 验收。业务工作区有 6 个未推送提交和大量改动，本轮保留未动。owner 随后明确要求先跳过 Tasks；本轮不再重跑，也不将其作为 Admin Web 发布门禁。
- **Admin Web 发布发现**。原 `image.yml`（含 reusable CI）曾完整通过并推送实际 linux/amd64 镜像，但当前 BuildKit 0.33.1 对原 Dockerfile `COPY --chmod=0644` 创建的父目录也应用 0644，Nginx 模板未生效。真实发布健康检查捕获 404 和重启，已通过 Forgelet 实际回滚至同 digest 迁入 Zot 的基线，服务恢复。GitOps readiness 改为 `/healthz`，阻止默认静态首页导致假就绪。0.20.2 的同一最小样例生成 0755 目录，正在用该固定工具版本重跑原 YAML；结果在下方收尾记录。

证据位于本机私有 `/Volumes/Dev/forgelet-proofs/mac-original-20261111`，包括原 YAML 哈希、运行/日志、PG 容器、独立诊断、registry 配置、GitOps 提交与回滚记录。日志和报告不包含凭据值。

### Admin Web 收尾结果

- 原提交 `d957bd47a25a2cc1218171eadba9fb7155b122e6`、原 `image.yml` 与 reusable `ci.yml` 通过；最终本机 run `4400c7c87cb362abe4730e52`。固定 4 核亲和性、BuildKit 0.20.2，并隔离本地 Admin 缓存后重新构建；切版本时曾复用旧错误 COPY 层，已有相同 layer digest 证据。所有原步骤、32 项测试和超时均保留。
- 最终镜像 `zot.k.mygo.rocks/forgelet/apps/steam-admin-web@sha256:b7693782c8449756bb8f592f6bebc91113cf5a7dd0c5274d78b8f86b23ea9393`；同一 digest 在 Mac 容器中确认目录 0755、Nginx 模板生效及 healthz 200，发布脚本强制匹配 smoke digest 后才提交。首轮不健康发布已实际回滚；另一次 smoke 失败后误串联发布也已回滚，该串联错误已修正。
- 真实 homelab 发布 run `02231080c87ec1558faaee0d`、delivery `c76097d4abc4bdf0186d3a119d25bfcb`，GitOps/Flux revision `15c7ed4088eb229088cbd908b4973990699a227d`。实际 Pod `steam-admin-web-84c75b4b45-s6mqk` 在 `node1`（amd64）运行同一 digest，复核重启数 0；Service、外网首页、JS、healthz 均 200，匿名 session API 401。
- 原基线镜像等价迁入 Zot（digest `sha256:d73d028af85c2f8bec3466694cc1f4264511b5f19fbeaf1f34e7ef4651c67caf`），readiness 已改 `/healthz`。当前发布可通过 Forgelet 原回滚 API 恢复该基线。仅试跑配置固定旧 BuildKit；业务 Dockerfile 后续应显式保证模板目录权限后再升级工具链。
- 报告与回滚步骤：本机私有 `/Volumes/Dev/forgelet-proofs/mac-original-20261111/REPORT.md`。现网控制面、安装版桌面应用和原 Pending 任务未在本轮升级/取消；完整 act 的设备调度接入与 Windows 验收仍待后续完成。

## 2026-11-15：Windows 端验收与桌面端对齐

- **拉取结果**。`origin/main` 仍是 `2126547`（`git ls-remote` 与本地 HEAD 一致），本次没有可拉取的新提交，工作区干净。homelab 上 Mac 设备自报版本为 `v0.0.0-20261110092451-2126547124d4+dirty` 且声明 `macos-arm64,ubuntu-latest` 两个标签，而仓库里 Darwin 只声明 `macos-<arch>`——说明那台机器上是**未提交的本地改动**，没有推到 main，因此无法从远程取得。
- **桌面端对齐**（Windows 相对 macOS 最近三个提交）：暂停语义来自共享的 `cmd/runner`，已生效；旧安装迁移（`connection.json`/`profile.json`）是 macOS 早期版本的产物，Windows 从未使用，无需移植；窗口外观是平台差异，Windows 保留原生标题栏与 Win32 菜单栏（隐藏标题栏会同时隐藏菜单与快捷键），不照搬 macOS 的自绘标题栏。唯一真正落后的逻辑是状态时间轴：Windows 仍用无上限的分钟数（会出现 `+318:38`），已移植 `stamp()` 并补表驱动测试（`772ea46`）。
- **执行器缓存缺陷**。设备版本号一直停在旧提交：`materialize` 只比较文件长度，重建后大小相同的执行器不会替换缓存。改为构建脚本对两个内嵌执行器取 FNV-1a 指纹，缓存文件按指纹命名并在写入后清理旧副本（`d409e06`）；实测设备版本随即变为 `2126547`，缓存目录只剩当前两份。
- **本机验收（Windows + homelab）**。删掉凭据与设置重来：应用显示配对码 `VLJW-5S2Q` → Web 批准为 `windows-wslc-01` → 设备空闲，自报 `wslc 3.0.5.0`。两个后端各跑一次真实任务：`linux-amd64-wsl2` 的任务 `cb8367a489e893262dcb7da2` 输出 `server=29.9.2` 与 `final-acceptance`（job 内 `docker run alpine` 成功）；切回 `linux-amd64-wslc` 后任务 `dff80ed3721bd4124b53f770` 输出 `node v24.22.2`、`git 2.39.5`、`wslc-final-ok`。暂停测试：任务 `089317d3fcb057984c0d8f06` 运行中点「暂停」，控制面 run/job 均为 `cancelled`，窗口显示「已暂停」与「任务停止」，没有出现 `context canceled` 错误文案。
- **产物**。`dist/Forgelet Runner.exe` 重新打包（SHA256 `aad68e91ee0d134a3c54d6d04536f2cc38f6effb3c0d84f5ee7c8756cd726bfd`）。先在改动未提交时打包过一次，随后 `cargo clean -p forgelet-desktop` 从干净提交重建，设备自报版本因此不带 `+dirty`：`v0.0.0-20261115083145-9654c42e908f`；用该产物再跑一次任务 `6c050e546ea0acaca2bde889` 成功。Rust 测试 5 项通过。
- **待确认**。Mac 上那台设备的 `ubuntu-latest` 标签与新后端语义不在仓库里；是否要让 Windows WSL2 也声明 `ubuntu-latest`（它同样是完整 Linux + Docker）需要先确定语义，未擅自实现。

## 2026-11-15：安装版 Mac Runner 接入完整 act 队列，等待 Tasks 新提交

- **代码**：原 `ubuntu-latest` 可通过管理员 act 自映射优先选就绪 Runner，保留 Pod 回退；reusable 控制节点不发给设备。快照固定引擎、工作镜像、linux/amd64、CPU/内存、BuildKit/缓存设置。正式应用内置 Linux arm64 监督器与 act worker，每个 attempt 的 OrbStack 独立引擎经 stdin 收取短期 attempt，复用 RunRemote/act、日志/终态及 scoped cache。新增只读工具 registry 凭据路径；未授权仓库继续 Pod，撤回 Runner 授权后拒绝再取凭据。清理核对设备所有权，移除沙箱和匿名卷。
- **自动测试**：完整 `make verify` 通过（race、lint、前端 42 单测及浏览器 18 项）；新增完整 act 设备/Pod 选择、原 20 分钟预算、只读凭据、cache、撤权与沙箱安装失败回收测试。最后小改后 `go test -race ./internal/server ./internal/runner` 与 `golangci-lint run --build-tags integration` 通过。初次多项编译并行时登录测试请求超时，编译结束后复跑通过；完整 Testcontainers 套件、失联/取消实机专项本轮未运行。
- **实际部署**：SQLite 备份与旧 CM/Deployment/应用保存在本机私有 `/Volumes/Dev/forgelet-proofs/mac-runner-20261115`。备份 `backup-dff3d13a8f7585616dd2f9b93c76306f.db`；控制面升级为 `zot.k.mygo.rocks/forgelet/server@sha256:de800da0456e6727dd523cac0936fcc537d43959a62d878f7a2a3c1acc168c68`，ubuntu-latest supervisor 为 `zot.k.mygo.rocks/forgelet/executor-act@sha256:62c5074358e70e2b1eed62b01589e2f24a451fa78c7dfa45bf1514a71d812208`。工作镜像仍为原 pinned web-tools。Tasks 加入 runner_secrets 和三项 contents-read 私有依赖授权；源 YAML 未改。
- **正式应用实测**：`/Applications/Forgelet Runner.app` 打包、签名核验并从 UI 启动，复用原配对设备 `guodemac-mini-lan`；在线标签包含 macos-arm64、ubuntu-latest。真实 homelab run `a4de7473d348a6f455ff65ae` / job `ef5eb7aa94cb86659a29800f` 在该设备运行成功：Linux amd64 工作容器内启动私有 Docker，amd64 Alpine 打印 `MAC_RUNNER_AMD64_OK`，日志与 success 回传，任务沙箱实际回收。
- **边界/待验收**：这次成功的是执行链短测试，不能算 Tasks 原 YAML 业务成功。就绪时远端 main 为 `574b4a058a3a5f006fd878c58d360b2c1a072b40`；已通知 owner 可推送，等待新 SHA，随后跟踪原 reliability/image、镜像平台、Flux 与业务健康。Windows 完整 act 路径尚未安装/验收，保留 WSLC；本轮未自动提交或推送源码。

### Tasks 提交准入修正

owner 已推送 main `340ca424f938705dd0ec63e9c9e8ff1882627004`，GitHub delivery `553ef8e2-e0cb-11f1-858e-9d0e5b55e9fc`。首轮在准入阶段遇到私有依赖检查把自动生成的 contents:none 部署 job 也计入，未产生业务执行。现在所有自动部署 job 均携带 AutomaticDeployment 标记，依赖策略只应用实际源码 job；保留原 YAML 权限。补充自动部署+私有依赖回归（含 push/default push/其他分支/manual/PR），workflow/server 定向测试通过。控制面更新后重试同一 event，不要求额外提交。

准入修正后 `GOFLAGS=-p=2 make verify` 全部通过（含 18 项浏览器测试）。同一 webhook 已创建正式 run `3f84e6fde887616154d8ac5d`；job `d7c4d7288834d166bc846356` 由 `guodemac-mini-lan` 领取，环境快照 linux/amd64、4CPU/4Gi。已通过原 checkout、Go1.26.4 与私有模块配置，业务仍在运行；不能提前写成发布成功。控制面 Pod `forgelet-7fc474c47d-wxmwv` / UID `2c8e63ad-f7ad-4625-b5ef-c0890749c4f0`；安装版监督器 SHA256 `a7a1afd5e89d4ece302acacc79db9aa151b2856be55381d2344132855ac42ce6`。

### 首轮业务执行磁盘失败与接单容量修正

原 webhook run `3f84e6fde887616154d8ac5d` 在正式 Mac 上完成前七个原步骤，含模块校验、vet/build（448.54s）、Atlas 和两套迁移验证。原 unit/race 步骤冷编译约 177s 后因 Docker 文件系统 `no space left on device` 失败（Go 编译器随后 SIGBUS，act post hooks 亦因 ENOSPC 无法启动）；PG、publisher 和 Deploy 均跳过，没有产生/部署新业务镜像。失败按 infrastructure 保留，不归因为业务断言或 YAML 不兼容。沙箱和匿名卷已回收。

OrbStack 当时实际仅有约 9.4GiB 可写空间。新增 RunnerContainer.disk_bytes，冻结现有 act.data_limit（默认 24GiB）；应用在声明完整 act 就绪前读取 Docker 文件系统可用空间，低于预算或无法读取就拒绝声明，显示可用/所需空间。此为准入探测，非宿主磁盘预留。真实 UI 已显示需要24.0/当前6.8GiB，控制面仅记录设备 native 标签；释放空间后自动恢复 ubuntu-latest。新增足量/恰好/不足/负值/未知输出回归，`GOFLAGS=-p=2 make verify` 与 Rust 10 项测试通过。

仅清理可再生成的宿主 Go 编译缓存和本项目 Cargo target（8.5GiB），保留模块缓存、所有源码、Docker 镜像、未知卷和其他 builder；宿主 Dev 可用空间恢复72GiB，OrbStack 刷新后实际可写27.5GiB。最新控制面为 `server@sha256:b0f6e58280f2988e64838bdb3aac789e490868b4bc69d2321703b31fcfb91c4a`；新签名应用已安装，监督器 SHA256 `9a71d5398e232dca319d50434babb0f4709c1e1f34c6883ebe74e4dfb3686dc3`。计划使用原固定提交/原 YAML 重试，无额外提交。Tasks observer 登记已由不存在的 steam-tasks/steam-tasks 改为实际 steam-tasks-controller/controller；现网还包括独立 worker，且当前 GitOps 文件没有旧登记需要的 images 映射，真正发布前仍需核对。

### 同提交重试最终结果：原 20 分钟预算耗尽，尚未发布

- 重新按固定 `340ca424f938705dd0ec63e9c9e8ff1882627004` 和原始 image.yml 创建 run `00102cb35acf3528fec81e44`（管理 API 的 push 语义重试，首轮真实 webhook 与失败保留）；原 reusable 从同 SHA 获取，没有修改步骤、测试或超时。中间两次 codeload Action 下载 EOF 在准入前返回503，重试后成功创建此唯一运行。root YAML SHA256 `cd10a64e1a2ce0814ccbcdd19a5ea8307b8be86f2db873e7d5af0ddfac8319c2`，reliability SHA256 `3c7e243d45707cd151c31a64012c55d2c8b43afec0326103e20719aab2170efe`。
- 正式 Mac `guodemac-mini-lan` 执行 job `38f35048910721639ed80e72`。准备 08:35:38Z→08:36:41Z；原1200s工作流预算从08:36:41Z开始。前七步通过，模块/vet/build耗时636.35s，随后 Atlas 与迁移成功。unit/race 从08:47:50Z开始，尚未完成时在原20分钟上限被取消，最终 job `timed_out`，run 聚合 `failure`。
- 日志中51个包返回 `ok`，无已输出的 FAIL/断言失败标记；按固定提交Git tree核对，有测试文件却未返回包级结果的是 `scripts/ci` 与 `scripts/ci/pg18`。不能把这些观察表述为全部unit/race通过，也不能仅凭超时断定两个包阻塞还是编译未完成。已证实的开销为amd64冷环境中的静态检查/编译636s、后续race剩余预算不足；后续应单独定位两个CI辅助包与缓存/跨架构编译开销。
- 本轮无ENOSPC；接近结束时Docker仍有17,540,960KiB（约16.7GiB）可写。unit整步未通过，原PG集成、coverage、publisher与Deploy跳过，未生成新Tasks镜像或delivery，未声称Zot/Flux/服务验收成功。预检查发现GitOps当前已拆controller/worker且根kustomization无旧的images映射；observer已校正controller，映射与多workload发布仍需后续处理，未为此次失败CI变更业务GitOps或部署。
- 超时结果在正式桌面显示为“任务超时”，控制面一致；沙箱实际回收（设备所有权标签下无残留容器），应用保持在线、就绪并继续接单。最新控制面Pod `forgelet-864db47779-dk7hs` / UID `8f37c7e7-1905-4125-b443-e08dc0a559b4`。证据、完整脱敏日志、原YAML、备份和部署/应用哈希见 `/Volumes/Dev/forgelet-proofs/mac-runner-20261115`。本轮代码与文档未自动提交/推送；Windows完整act路径、完整Testcontainers及取消/失联实机专项尚未验收。

## 2026-11-15：按 owner 要求延长 Tasks 超时并重跑完整发布（进行中）

owner 明确授权延长原20分钟 job超时，目标是跑完实际流程。本次固定源码仍为 `340ca424f938705dd0ec63e9c9e8ff1882627004`；手动验收 bundle 仅将 reusable reliability 的 timeout-minutes 20→60，原步骤和 Go测试 -timeout=15m 保留。run `d9645a85dd8af010ed2fe4b6`，Mac实际job `909fda96030f7b1f95d216bb` 持久化3600s，已由 `guodemac-mini-lan` 领取。业务工作区 `.github/workflows/reliability.yml` 同步单行改60，保留未提交状态，其余文件未动；验收不等于远端workflow已经更新。

GitOps补充当前镜像的identity images映射，前后37个渲染对象完全一致，GitOps提交 `281c6aa12d3632106e3e0f012c17ca2621064cc0` 已被Flux Ready应用，未因此变更业务镜像。现网baseline `registry.shitamchi.com/steam-task@sha256:e61f2a99fd307acb0504208e6d5d8857ab36a3009bc507cecc41d8c15b32c830` 已按相同digest复制到 Zot 的 apps/steam-task，标签rollback-e61f2a99-20261115，为后续正常发布的回滚保留。baseline镜像标记源码98a53d3；GitHub compare证实98a53d3→340ca424仅文档/验证记录变化，无协议或业务代码变更。GitHub连接器对此私有GitOps仓库返回404，改用本机已认证CLI完成。证据在前述proof目录的 `timeout-60/`。

### 60分钟首轮测试全通过，修复Mac连续任务交接

run d9645a85 的 Mac reliability 全部测试门禁成功：static 331.42s、unit/race 328.16s、真实PG18 331.06s。原来的两个辅助测试包执行仅约2.2/1.4s，均通过，之前未返回不能被解释为它们业务阻塞。Codecov无token的外部上传失败，原fail_ci_if_error:false使步骤成功；没有冒充覆盖率已上传。Atlas与Go缓存保存成功，Go压缩对象1,512,112,823 bytes，post-save约228.68s。整个原reliability加post处理跨过20分钟，60分钟预算允许正常结束。

发现已完成job的设备清理期间，控制面直接把依赖build-push预约成Pod。该Pod仍在preparing、未发布，已按API取消该run；成功CI历史保留，未把Pod镜像构建记为Mac成功。新增终态/Pod预约互斥及精确环境回接窗口：portable容器job首次成功保存终态后，为该设备的同一环境保留最多一个60s租期，下一次poll覆盖状态；暂停立即失效、到期仍回退Pod，幂等重复result不延长窗口。HTTP+SQLite回归覆盖正常续接/失联/暂停/重复结果；`GOFLAGS=-p=2 make verify`完整通过，Go工具链本机已为1.27.4。升级前快照timeout-60/before-handoff-fix.db，控制面镜像server@sha256:4caaa8378f8f9cd2187709c0ab2e34bb8b700196280f754c432fc67ac64993c8。

新完整run `b17eb0aca7007c29349aae80` 使用相同SHA、相同60分钟bundle；Mac reliability `dd0b547d20e905f8813a8a31` 已命中Go/Atlas缓存，static 34.44s、unit/race 52.25s成功，正在PG。后续build-push `c51a0b934cbe7bd94c6cba51` 的真实设备身份与CD仍待验收。现有cf-registry pull Secret保留原域凭据并合并已有forgelet-steam-tasks-pull中的Zot只读入口；未变更PodTemplate/现网镜像，副本在新发布前可读取两个registry。

## 2026-11-15 晚：接入 29a5835（桌面 act 执行统一）

- **拉取**。`26e1ae3..29a5835`（提交 `feat: unify desktop act execution and gate runner secrets`），没有冲突。
- **Windows 桌面端需要接入的部分**。新的 `dockerExecutor` 会在每次任务前后把 `forgelet-runner-linux-<arch>` 与 `forgelet-act-linux-<arch>` 拷进沙箱，并从 supervisor 自身目录（`%LOCALAPPDATA%\io.forgelet.runner\bin`）查找这两个文件。原应用只内嵌了 Windows supervisor 与 WSL2 用的 Linux 执行器，且按指纹命名，因此启用 WSL2 + Docker 后必然报「桌面应用缺少 Linux 完整执行内核」。补齐：`build.rs` 增加编译 `cmd/act-worker`（linux/amd64）；WSL2 后端启动时把两个 Linux 二进制按**固定文件名**写入缓存目录（名字不能带指纹），内容比较后再替换；指纹副本的清理只删除「stem-16位十六进制」，不会误删固定名文件。
- **测试可移植性**。`execute_docker_test.go` 用 `/bin/sh`、`/usr/bin/printf` 伪造 Docker CLI，在 Windows 上必失败。改成子进程 helper（`os.Args[0] -test.run=^TestDockerCLIFake$` + 环境变量），两种宿主都通过；helper 在打印后立即 `os.Exit(0)`，避免混入测试框架的 `PASS` 行影响解析。
- **真实 Windows 验收**（WSL2 发行版 `archlinux`，rootless Docker 29.9.2）：
  - 设备在线后自报 `linux-amd64-wsl2`，缓存目录自动出现 `forgelet-runner-linux-amd64`、`forgelet-act-linux-amd64`。
  - 为验证统一容器路径，临时在控制面加入 profile `ci-wsl2-test`（`runner_platform: linux/amd64`）与 `runner_fallbacks.linux-ci`，用当次源码构建并推送 `zot.k.mygo.rocks/forgelet/runner-ci@sha256:7212f239…`；提交 `runs-on: linux-ci` 的任务 `53c1d648cd174100a5d8a8b1` 落在 `windows-wslc-01`，在 Docker 容器内以 uid 1000 运行并输出 `container-path-ok`。
  - WSLC 后端回归：`runs-on: linux-amd64-wslc` 的任务 `93c3512b98aa25f82f5f5531` 成功（`node v24.22.2`）。
  - 首次失败与修复过程：旧镜像内的执行器要求显式 workspace（`执行配置缺少任务或工作区`），换成当次源码构建的镜像后通过；镜像缺少 uid 1000 用户时 `id -un` 报 `unknown ID 1000`，补 `adduser -u 1000` 后通过。
- **act 内核（完整 Actions）未在 Windows 验证成功，原因明确**：`ubuntu-latest` 的 `act.data_limit` 是 24 GiB，而本机发行版只剩约 4.7 GiB，`checkAct` 直接报「Docker 可用空间不足」；拉取 `executor-act-web-tools` 还会进一步占满磁盘，已在 4.7 GiB 时中止并让 Docker 自行清理。控制面配置已恢复原样（仅 `ubuntu-latest: ubuntu-latest`），临时 profile 与 fallback 已删除。
- **自动测试**。Windows：`internal/runner`、`internal/wsl`、`internal/wslc`、`cmd/runner`、`internal/run` 通过；Linux 容器内：`internal/server`、`internal/storage`、`internal/run`、`internal/actworker`、`internal/executor` 通过；Rust 端 6 项测试通过（新增固定名替换用例）。
- **产物**。`dist/Forgelet Runner.exe` 89.7 MB（新增 act worker）。从干净提交重建后 SHA256 `350d813b7ec6729ade5aab2c75c349ccbd6ad09c81187e54c5bc4eac3f4a450b`，设备自报版本 `v0.0.0-20261115103653-9f727ae310fa`（不带 `+dirty`）。

## 2026-11-15：WSLC 接入统一容器执行的评估

- **结论**。act 不可行：WSLC 3.0.5 的 `run`/`create` 拒绝 `--privileged`、`--security-opt`、`--platform`、`--cpuset-cpus`；容器内 `CapEff=0xa80425fb`（Docker 默认能力集）+ root。实测把 `docker-engine` 镜像跑进 wslc 容器，`dockerd` 以 `vfs`、`--iptables=false --bridge=none` 能启动并监听 `/var/run/docker.sock`，但创建容器即失败：`failed to register layer: unshare: operation not permitted`（缺 CAP_SYS_ADMIN）。act 要求沙箱内再起一层容器，因此 WSLC 无法承担 act 内核。
- **部分可行**。非 act 容器（控制面选镜像 + 就绪探测 + 便携标签路由）可用 `wslc` 等价命令实现：`run --interactive --rm --pull=never --name --label --user --cap-drop ALL --workdir --entrypoint` 全部可用（实测），`inspect -t image`、`list -a -q -f label=…`、`remove -f -v` 也在。缺口是无 `--security-opt=no-new-privileges`（硬化弱于 Docker 路径）与无 `--platform`（WSLC 只有 amd64，digest 已锁架构）。
- **未实施**。act 是这轮统一执行的主要目标，WSLC 承担不了；实现半套适配层会新增一个 `docker`→`wslc` 翻译层并降低硬化，需先确认是否真有「WSLC 设备接便携标签」的需求。评估细节记在 `docs/architecture.md`，本次未改代码。

## 2026-11-15 晚：WSL2 跑通 steam-tasks 的真实 act 任务

- **前置**。用户把 WSL2 发行版扩到 394 GB（可用 98 GB），`ubuntu-latest` 的 `act.data_limit`（24 GiB）不再卡住 `checkAct`；设备自报标签从 `linux-amd64-wsl2` 扩展为 `linux-amd64-wsl2,ubuntu-latest`，说明 act 环境已就绪。
- **发现的缺陷**。真实 `steam-tasks` 任务在 `docker cp` 阶段失败（桌面显示「无法安装任务执行内核」）：`executeAct` 用分发版里的 Docker CLI 把执行器与 act worker 拷进沙箱，而当时传给它的仍是 **Windows 宿主路径**（`C:\Users\…`），在 WSL 里不存在。修复：supervisor 把 act worker 也安装进发行版（`~/.local/share/forgelet/forgelet-act`），并为 Docker 执行器提供「后端内的路径」；原生 macOS 那种「二进制在 supervisor 旁边」的布局继续走旧查找。应用侧把内嵌 act worker 的宿主路径通过 `wsl2.act_binary` 一起传入。
- **真实验收**。`shitamachi/steam-tasks` 的 `reliability.yml`（`runs-on: ubuntu-latest`，main `340ca424`）以 workflow_dispatch 提交，落在 `windows-wslc-01`，run `fe9e0133b58c4bb65ba00c2f` **success**。日志显示真实 act 链路：`actions/checkout@v4` → `actions/setup-go@v5`（缓存命中）→ `git config insteadOf` 私有模块 → `go mod download/verify`、`go vet`、`go build` → `actions/cache@v4` 恢复 Atlas 缓存 → `scripts/ci/install-atlas.sh` → 两个迁移目录 `atlas migrate validate` → `go test -short -race ./...`（全仓包覆盖）→ 收尾 `Post actions/checkout`，最后 `Job succeeded`。全程约 6 分钟，容器在内层引擎里跑，宿主 Docker socket 未挂入。
- **测试**。新增 `TestActBinariesFollowTheBackendIntoTheDistribution`：后端提供发行版内路径时优先使用，未提供时回落到 supervisor 旁的内置包；`internal/runner` 全部通过（Windows 与 Linux）。
- **产物**。`dist/Forgelet Runner.exe` 89.7 MB，SHA256 `9a2566496795134138a7119c729a9331338d42dcca8f358af319d8cd0ba18e74`，设备自报版本 `v0.0.0-20261115113440-7f361f403a1b`（不带 `+dirty`）。
- **过程说明**。为让任务先落在 Windows，临时暂停了 Mac 设备并在结束后恢复（`paused=false`）；测试后 WSL 内无残留沙箱容器，磁盘 98 GB 可用。

### 最终完整链成功：Mac测试/构建 → Zot → Flux → 实际服务

- **完成结果**。run `b17eb0aca7007c29349aae80` 所有job为success；来源仍为main固定 `340ca424f938705dd0ec63e9c9e8ff1882627004`。60分钟budget覆盖原全部步骤（Go单包测试仍为原15m）；本地业务workflow仅20→60单行变化，未自动提交/推送，本次运行通过显式bundle应用该变化。
- **实际设备**。reliability `dd0b547d20e905f8813a8a31` 和build-push `c51a0b934cbe7bd94c6cba51` 均由正式 `.app` 设备 `guodemac-mini-lan` 领取，两个job均无Pod UID。前者09:37:55Z claim、09:48:06Z结束；后者09:48:14Z claim、10:06:22Z结束，连续交接实测通过。缓存命中后static34.44s、unit/race52.25s、真实PG18 359.92s；完整CI成功，Codecov缺token的非门禁上传仍未成功（按原fail_ci_if_error:false处理），并未声称覆盖率已上传。
- **镜像实物**。`zot.k.mygo.rocks/forgelet/apps/steam-task@sha256:0c81ec98693aa785583f64299392b682ddf590d54f587dd62c02db392c3f46b5`。通过只读账号读取registry manifest/config核对revision340ca424与linux/amd64；index仅一个可运行amd64 manifest `sha256:4d18dc04a73abe6d38beae47a515424af33b95d2b8d10f33d8dfd54ccdfe5eaf`，另一个描述符是attestation，不是arm64镜像。
- **真实发布**。native Deploy job `8df4ed74e06c880dcfdc7252` 成功，delivery `36de3c77b17008f11fe14d17caa6c093` 已为deployed。GitOps/observed revision均为 `08f9a44fa5516ce30be646e8042fec4077e6b8a1`，Flux Ready/Healthy True；10:07:46Z确认部署，从run创建至deployed1796s（约30分钟）。补齐了旧RBAC role forgelet-tasks-observe 的当前Controller/Worker只读get名称；未授予Secret或集群管理权限。
- **实际服务**。Controller `steam-tasks-controller-d947d85b8-zcvmr` 在node1，Worker `steam-tasks-worker-7d47b96df7-jkslw` 在node1、`steam-tasks-worker-7d47b96df7-6587k` 在node3，均真实linux/amd64节点、同新digest、Ready、重启0；3个/ready均返回ready。18:08 CST两个新Worker累计ACK2811+3334，发布error均0，Engine与Lake Writer保持原Pod。后续短时复核另附，不能只用Ready代替业务增量。
- **日常与回滚**。保留应用开启，main push触发原image.yml→reusable reliability→Mac build-push→native GitOps投递→Flux。需把本地60分钟workflow修改随下一提交推送，远端文件目前仍20。回滚入口为上述deployment的rollback API/UI，previous_digest为同内容Zot baseline `sha256:e61f2a99fd307acb0504208e6d5d8857ab36a3009bc507cecc41d8c15b32c830`（rollback-e61f2a99-20261115），映射同时覆盖Controller/Worker；本轮未额外重启健康服务演练回滚。
- **验证与证据**。交接修复的完整make verify已通过（Go1.27.4/race、lint、42 Web单测、18浏览器）；本轮未重跑完整Testcontainers套件，真实集群/正式Mac链如上。报告JSON、完整脱敏日志、OCI实物、GitOps渲染与角色、备份及前后指标在 `/Volumes/Dev/forgelet-proofs/mac-runner-20261115/timeout-60`。Windows完整act未验收、WSLC保留。

发布后短时复核：两个新Worker的ACK由2811/3334增至20895/21451，合计42346（新增36201），publish error均0；三个新Pod仍Ready且重启0。Lake Writer最后commit距取样约3.9秒，DLQ总数75→75未增长。正式桌面显示image/build-push@340ca424“任务通过”，本机状态空闲，设备保持在线。原任务沙箱已清理。

## 2026-11-16：Windows WSL2 完整测试、构建与 Zot 镜像发布

- **计划与输入**。owner 要求继续验证测试→构建→发布。固定 `shitamachi/steam-tasks@340ca424f938705dd0ec63e9c9e8ff1882627004`，通过管理 API 提交原 `.github/workflows/image.yml`，由其以 `postgres: true` 调用原 reliability。沿用此前 owner 已授权的 `timeout-minutes: 20→60` 验收 bundle，原步骤、断言及 Go 测试 `-timeout=15m` 保留，未修改或推送业务源码。root/reliability 原文 SHA256 分别为 `cd10a64e1a2ce0814ccbcdd19a5ea8307b8be86f2db873e7d5af0ddfac8319c2`、`3c7e243d45707cd151c31a64012c55d2c8b43afec0326103e20719aab2170efe`。
- **真实执行**。run `51c39b74c59c273b34157ca7` **success**，北京时间 19:49:58→19:58:55，约 8 分 57 秒。reliability job `f703702be340ed9731b10805` 与 build-push job `58bc8b88f86d0d3f0a3d9173` 均由 `windows-wslc-01` 领取；原 reusable 控制节点也全部成功，没有回退 Pod。控制面仍为 `server@sha256:4caaa8378f8f9cd2187709c0ab2e34bb8b700196280f754c432fc67ac64993c8`。
- **测试**。Go/Atlas 缓存命中；模块校验、vet/build 15.76s，两套 Atlas 迁移校验通过，unit/race 33.79s，真实 PG18 集成 219.70s。Testcontainers 在沙箱自有引擎中启动 Ryuk 与 `postgres:18-alpine`，PG fixture 2.749s 就绪，各测试使用隔离的一次性数据库。已实际验证工作容器访问内层引擎发布的 PG 端口。Codecov 因缺 token 上传失败，原 `fail_ci_if_error: false` 保留，因此工作流成功不代表覆盖率已上传。
- **构建与发布**。原 checkout→setup-buildx→login→metadata→build-push→post 清理全链通过；BuildKit v0.33.1 的 Dockerfile 层命中既有 GHA 缓存，构建步骤 22.84s。已推送 `zot.k.mygo.rocks/forgelet/apps/steam-task:sha-340ca42` 和 `:latest`，OCI index digest `sha256:5371c29c40af8e317d0d8a5eba52e2847cd742a86a8759810ae9ab8d0dafddfb`；独立通过 registry 读取核对 `linux/amd64` manifest `sha256:d17781302beda13a97bac8ea1b7668a0fb2e8c9074b0fe397cbd565e905f1f60` 和源码 revision。index 中另含 provenance attestation。Docker Actions build summary 因 Forgelet 的 runtime token 不含其 backend IDs 所需 JWT claims 给出 warning；镜像和缓存推送成功，不将 summary 记为上传成功。provenance 的 GitHub run URL 含 `NaN`，仅以 Forgelet run、固定源码与 registry digest 作为此次关联证据。
- **镜像独立检查**。从 Zot 按新 index digest 拉取，在 `--network none`、镜像原非 root 用户 `appuser`（uid 1001）下运行：Atlas v1.3.0 正常、五个发布二进制均可执行并取得 SHA256、两套迁移文件 `atlas migrate validate` 通过，输出 `RELEASE_IMAGE_SMOKE_OK`。这是镜像内容/工具检查，未启动业务 controller/worker，不等于服务健康或 GitOps/Flux 部署通过。
- **部署边界**。此次用 `workflow_dispatch`，未追加自动 CD。当前 GitOps 根文件已删除旧 `images` 映射，现网 controller/worker 分别运行 `registry.shitamchi.com/steam-task@sha256:95fd2bae49f1283040cba3bfc1cab29125da556c1d1f971b659ee361d18c6103` 与 `@sha256:547134872449b5bfa2400284bda376db9d35c7fa8fca402324de86a0216aa237`，与交接时的统一镜像不同；本次前后保持相同 digest、Ready 1/1 与 2/2。已询问 owner 选择临时验收环境或对齐当前双 workload 后发布现网，尚未收到选择，故部署仍待办，不能写为完整 CD 成功。
- **实现与复现**。本轮未改 Go/Rust 实现，保留进入任务时已有的 `internal/executor/act_engine.go`、`act_engine_test.go` 未提交修改；没有重跑 `make verify` 或 Forgelet 完整 Testcontainers 套件，以上为真实业务 workflow 的自动测试和实机验收。实际使用现存 `dist/Forgelet Runner.exe`，SHA256 `992dd972a924b3b7ece3ebdc9b6f44a525490a142d29e4b7863c0988ac2d443b`，设备自报 `v0.0.0-20261115113621-535d7a9dfd2f+dirty`，不同于上一条记录的干净提交产物。证据（原 YAML、请求、完整脱敏日志、结果、registry、镜像检查、现网前后快照）在 `G:/tmp/forgelet-proofs/windows-release-20261116`，其中 session-cookies.xml 为私有认证材料，不应分享。
- **收尾**。两次任务各用独立 privileged 引擎沙箱，仅挂自有匿名数据卷，未挂宿主 socket 或工作区；任务结束后设备所有权标签下无残留容器。检查结束 WSL Docker 文件系统可用 `102281500 KiB`（约 97.5 GiB）。Mac 在本轮开始时已为 paused=true，本轮未变更其暂停状态。Windows 应用恢复暂停并退出。Windows 取消/失联专项及 `forgelet/build@v1` 跨架构构建仍未在本轮验收。

## 2026-11-16：steam-cm Windows 测试、构建和镜像发布完成（保留取消历史）

- **计划与边界**。owner 随后决定转用 `steam-cm`，停止 Tasks 的部署验收。固定 `shitamachi/steam-cm` master `490ddd455687bf652f4f87e7aa9a5936c0d32b8a`，原 `.github/workflows/rust-ci.yml`（SHA256 `10900bbdecc258025344e8cdf9f799abb4d4ed412c76e6cd7bf0f7a3db60cc05`）以 `workflow_dispatch`、`inputs.publish=true` 提交；原步骤、30/45 分钟预算、并发组和断言均未修改。发布目标为 `registry.shitamchi.com/steam-cm:rust-<完整SHA>`，原 workflow 明确不部署，不接入 CM 生产池或真实 Steam 登录。
- **发现与修复**。已有 `ubuntu-24.04` act profile 不能直接加入 Runner fallback：服务端误用设备名称的严格正则，`run.ValidRunnerLabel` 也拒绝点号。首次配置因缺少这项检查导致控制面启动校验失败；已立即撤回该 fallback 并恢复服务，之后修复。profile 标签统一使用允许点号的 `run.ValidRunnerLabel`，仅允许小写字母/数字/连字符/点号、首字符非点号/连字符、长度不超过 64；设备登记名继续原严格校验。增加点号标签解析和 HTTP/SQLite 下 `ubuntu-latest`/`ubuntu-24.04` 的设备领取与 Pod 回退回归。另修正已有 Docker CLI 测试 helper 的未显式处理 stdout 写入返回值，以通过 errcheck。
- **自动验证**。Windows `internal/run` 定向测试通过；Linux 全量 Go race（含 server 回归）、lint（golangci-lint v2.15.0，0 issues）、generate、42 项前端单测通过。验证目录从 Windows 复制时包含 CRLF，原 workflow fixture SHA256、gofmt 和 Prettier 因此失败；只在仓库外临时验证目录恢复 LF，并核对七个 fixture 原 SHA256，不改仓库 fixture/前端源码。默认 `make verify` 已走到 Chromium 下载，因下载缓慢主动中止；随后用现有系统 `Chromium 156.0.8078.79`，仅在临时 Playwright 配置指定 executablePath，`GOFLAGS=-p=2 make -o web-browsers verify` 全部通过，18 项浏览器用例 41.1s。未执行完整 Forgelet Testcontainers 临时 k3s 套件，不能混称通过。
- **实际配置与产物**。保留 `backup-95511a19c28afac7c42278b4a9cd117d.db` 和原 ConfigMap/Deployment 快照。控制面二进制 SHA256 `de7a931ff08952815b5d2a9806d16f5e997924123832b1957b3362c5d3acf811`，覆盖同一基底镜像中的 server 二进制后发布 `server@sha256:c7380228e5704a97cd9bfbeea2ad4c0ea6c736946949921594e41d95d7f49a15`；真实启动成功。新增 `runner_fallbacks.ubuntu-24.04: ubuntu-24.04`、`runner_secrets` 中的 CM 授权；将 WSL 当前已有的 registry 登录凭据经加密 secrets API 配置为仓库 `STEAM_CM_REGISTRY_USERNAME` / `STEAM_CM_REGISTRY_PASSWORD`，没有创建新的 registry 账号或 token，计划仅存 secret 名称。Windows 已自报 `linux-amd64-wsl2,ubuntu-latest,ubuntu-24.04`，无需改业务 YAML 或重建桌面应用。
- **真实首轮结果**。run `47c2ea873681c0facfc9fb11`，test job `daa1a4099491fb1991deb007` 由 `windows-wslc-01` 领取，环境为 Linux amd64、3 CPU/4Gi、原固定 Rust 工作镜像。checkout、Rust 1.97、fmt、架构边界、全目标 Clippy（62.93s）通过；cargo test（147.37s）合计 **147 passed、0 failed、3 ignored**。benchmark 正在编译时，桌面状态先变为「正在停止」后「已暂停」，监督进程退出；北京时间 20:54:32 test 终态 `cancelled`，image job `dbf6d1fd90516ae74284e41d` `skipped`，run `cancelled`。没有新提交或并发 run，原 30 分钟预算未耗尽；仅凭现有记录不归因为测试失败或租约超时。已询问 owner 是否手动暂停、是否重跑，尚未收到回复，未自行恢复设备。
- **清理与未完成项**。沙箱只挂本次自有 Docker 数据匿名卷，没有宿主 socket 或源码挂载；取消后按实际 `forgelet.dev/runner-owner` 标签核对无残留容器。WSL Docker 文件系统可用 `98449472 KiB`（约93.9 GiB）。三个 CM StatefulSet 的 UID、generation、镜像、目标/就绪副本前后相同，仍为5/5、5/5、4/4。本轮 release 镜像构建、容器安全 smoke、精确镜像 managed lifecycle 和 registry 推送均**尚未执行**。Windows 应用留在观察到的已暂停状态；Mac 原 paused=true 未变。证据在 `G:/tmp/forgelet-proofs/windows-cm-release-20261116`。修复位于 `fix/runner-versioned-profile-labels`，未自动提交或推送源码；进入任务时已有的两处 cgroup 修改保留。

### owner 确认继续后的完整成功结果

- **取消历史**。owner 明确要求继续重跑并完成构建/发布。原计划重跑 `c3923ef42544c4cbfed1d75e2f59a526` 的 test `586f638ac8f6b01f9ae500b5` 九步全部成功，含 Rust 147 passed/3 ignored、15项Python离线测试、benchmark编译和mock rollout；image `eb61ec834bf19274279e3457` 在21:23:23桌面再次进入「正在停止/已暂停」后 cancelled，仍未发布。原45分钟预算未耗尽，apt 文件持续增长，不能归因为构建失败。源码只发现按钮/菜单 `Ctrl+R` 的暂停入口，未证实后台全局快捷键或自动暂停 bug；之后恢复在线并最小化窗口，本次成功运行未复现暂停。
- **下载瓶颈与环境变化**。第二次 image 中 Debian apt 索引下载数分钟仅约2.65MB/8.79MB，Rust 编译进程已结束，运行时 apt 层仍等待。为后续运行从原固定 Debian digest `ec31d744f83f4a73447ba045aaab9409997efe5cc706eca4890c1be36cc1606a` 派生镜像，仅在 `/etc/apt/sources.list.d/debian.sources` 将 `http://deb.debian.org` 替换为 `http://mirrors.aliyun.com`。suites/组件/Signed-By未变，没有 trusted=yes、关闭校验、跳过安装或预装本次应用。新工具镜像 `zot.k.mygo.rocks/forgelet/mirrors/debian-bookworm@sha256:f5b3a2dc9f35248456d0ca2945603d78001a9b225cb33db19a6e8f0732a91bef` 实际通过 apt update/install；独立检查下载索引9411kB/19s、包3643kB/8s。将 `ubuntu-24.04.act.image_mirrors` 的 Debian alias 改为新 digest 并在无活跃 job 时重启控制面，旧快照不修改；随后新建原 YAML 运行冻结新镜像。此为管理员基础镜像变体，不声称与上游 Debian 字节一致；配方、旧/新 CM、检查日志均保留，说明见 deployment 的对应段落，无新增服务或 Go 依赖。
- **最终运行**。`f93b038c7b1eda46cc2aeb0b` **success**，北京时间21:31:59→21:45:36，约13分36秒。固定源码仍为 `490ddd455687bf652f4f87e7aa9a5936c0d32b8a`，root YAML和业务Dockerfile未改，publish=true及30/45分钟预算保留。test `30aa5ef74594f1c3dcaa8dc3`、image `9fc5b838cdef177481881831` 均由 `windows-wslc-01` 领取，没有回退Pod。Clippy 64.09s、cargo test 153.17s（147 passed/0 failed/3 ignored）、benchmark仅编译115.10s、15项Python测试和PowerShell mock rollout通过。mock日志中的Deploy/Rollback只作用于假kubectl，不是实际集群发布。
- **构建与发布**。原Dockerfile release build 154.98s；实际构建日志的apt索引9411kB/9s、包3643kB/3s，外网瓶颈消除。原非root/只读/health/HTTP/metrics/SIGTERM/脱敏smoke 1.00s通过；managed-test-artifacts编译88.58s，精确release镜像中的两项fake CM/operator、HTTP/gRPC/OTLP、取消与确认关闭测试20.60s通过。之后才执行原publisher：登录成功、push 98.70s，发布唯一tested tag `registry.shitamchi.com/steam-cm:rust-490ddd455687bf652f4f87e7aa9a5936c0d32b8a`。manifest digest `sha256:b40329fb0ce7c3e5806810d08ff5382672b71364c1991f17d66eeb55fe7e7362`；未改latest或生产池。
- **发布后独立核验**。重跑前该tag不存在；发布后从registry按不可变digest读取manifest与config，平台 `linux/amd64`、用户 `1654:1654`、entrypoint `/app/steam-cm`。manifest引用的config digest `sha256:72eef5d6f8c36889f558f928c0b4011b074cfc30472c3c6771bd1fe8383bdbae` 与原release构建日志的image ID完全一致，证明推送的是受测镜像；原Dockerfile没有revision label，不声称核对了不存在的标签。再从registry按该digest真实拉取，Docker image inspect ID一致，运行固定SHA原 `container-smoke.sh` 再次通过（非root、只读、health/HTTP/metrics、SIGTERM退出0、日志不泄漏合成token）。没有真实Steam登录或业务流量验收。
- **最终状态**。`forgelet.dev/runner-owner` 标签下无残留沙箱；发布后smoke容器由原脚本回收。WSL Docker文件系统可用 `98340980 KiB`（约93.8GiB）。CM三个StatefulSet的UID、generation、镜像、目标及就绪副本与本轮开始快照逐行相同（5/5、5/5、4/4）；CM不接自动CD。Windows Runner保持在线空闲并最小化，Mac原paused=true不变。本轮只运行实际业务链与镜像检查，没有新增Go/Rust实现改动或重复前轮已通过的代码验证；此前完整Testcontainers临时k3s未执行的边界仍保留。全部证据追加在同一proof目录（run-final.json、两个job的完整日志、registry manifest/config、pull/smoke、生产池前后快照），代码仍未自动提交/推送。

## 2026-11-17：发布排队、镜像映射错误与等待部署排查（尚未修复）

- **现场结论（23:26–23:34 CST）**。管理 API 共返回67条发布：收尾时9条queued、8条deployed、1条delivered、49条superseded；9条queued的来源run均已success。排队集中在Admin的8条与Tasks的新1条，CD阶段没有推进；磁盘准入正常。控制面镜像为`server@sha256:c7380228e5704a97cd9bfbeea2ad4c0ea6c736946949921594e41d95d7f49a15`。本轮仅进行线上只读核对，没有修改集群、管理配置、GitOps或发布历史。
- **镜像配置已与投递约定脱节**。GitOps提交`f318f0569da69993ec1e0c9198c89f29b30d2b01`（11月9日09:34 CST）删除Admin Kustomization的`images`，镜像直接写入`deployment.json`。Tasks在11月15日的成功发布后，又被提交`b4d8d486a6380ff661229bd68493ba52b3ca6dc4`（当日21:49 CST）明确移除全局`images`，以`split/workloads.json`内各workload的digest为准。Forgelet的`delivery.Rewrite`目前只支持预登记的Kustomization `images`，两份当前文件均精确复现`target image mapping is missing`。Tasks现有Controller/Worker分别使用`95fd2bae…`与`54713487…`，后续投递必须明确各workload/container的发布范围，不能假设仍统一为一个digest。
- **Admin队首失败阻塞后续发布**。最早queued为11月14日的`1a593b84…`（源码`44e66e52…`）；协调器先占用target，再进行镜像改写。缺少映射时仅记录Error并每30秒重试，状态一直queued，后续7条也无法推进。过期来源检查在Publish中，队首到不了该阶段，也无法转为superseded。最新queued `de2c8e12…` / 源码`cf4ad2e9…` / digest`85536542…`其实已经由GitOps提交`a0c6624b…`于当日23:10直接更新上线，现场Deployment为1/1且镜像完全一致；Forgelet记录仍queued。Tasks新run `ac6d0e77…` / 源码`a34afa56…`已成功，但delivery `ac699bbb…`的`60df5343…`没有部署，不能与Admin的已上线但记录未收敛混为一谈。
- **旧发布与registry变更的收敛缺陷**。历史delivered/deployed记录也先调用Rewrite再判断是否已被替代；映射删除或`newName`偏离登记仓库时，记录只追加错误，保留旧状态反复重试。Admin旧`ff021d69…`、Tasks旧`36de3c77…`仍显示deployed并携带映射错误，已经无法代表现网镜像。API/Admin Web此前还存在`registry.shitamchi.com`与登记Zot仓库不一致；23:10的`a0c6624b…`已恢复这两个Kustomization的仓库映射，随后旧记录superseded，最新API `840f9cb8…`已deployed。24小时日志中有7327行包含缺映射错误、6649行包含仓库不一致错误（类别可重叠，单行可含多条投递错误），另有52行deadline错误；未将这些超时全部归因为映射重试。
- **等待部署有两类原因**。ETL `4440db6d…`持续delivered：GitOps/Flux revision均为`eac78aa0…`且Ready/Healthy，实际镜像为期望`76222a4f…`，但原定replicas=0；FluxObserver显式要求replicas>0，因此不会确认deployed。另现场观察Login在23:30:35由deployed退回delivered，23:32:28自动恢复deployed；中间连续采样的Flux/source均Ready、revision一致，Deployment为1/1且镜像正确。代码可复现一次非就绪观测立即降级，且沿用降级前约120秒的轮询间隔；原始非就绪观测的具体门槛没有被持久化，不能据此断言Login服务发生故障或认定唯一触发原因。
- **自动验证**。`go test -p=2 -race ./internal/delivery ./internal/kube`返回通过（缓存结果）。额外临时诊断测试用当前两份GitOps文件复现映射缺失、8条同target队列被队首永久错误阻塞、单次非就绪导致等待约120秒；连同现有Flux观测表驱动测试以`-race -count=1`通过（delivery 1.943s、kube 2.440s）。这些是现状复现，没有实现修复；诊断测试源码和日志保留在私有证据目录，仓库内临时测试文件已清理。本轮没有运行完整make verify或Testcontainers，也没有执行线上修复或业务发布验收。
- **证据与后续**。只读API快照、GitOps文件与历史、workload镜像摘要、Flux/部署观测、24小时日志、诊断测试及原工作区diff保存在`/Volumes/Dev/forgelet-proofs/release-investigation-20261117`。修复待办见plan 15.13；保留原排队、失败和历史，不将调查或现状测试通过记成发布问题已修复。


## 2026-11-18：发布收敛修复实现（验证与部署进行中）

- **代码实现**。新增可选workload_path，只改登记namespace/Deployment/container的image，支持JSON、YAML多文档与List；保留独立worker、其他字段及JSON数值精度。默认Kustomization images模式保留。过期queued来源在读取GitOps前退出，永久清单错误进入conflict；丢失准备后读取响应时保留分支占用，发布丢失ACK恢复仍先核对远端副作用。
- **恢复与观测**。redeliver使用当前配置创建幂等的新快照，来源run/digest及artifact仓库保持，原记录不变；精确镜像已应用时确认现有revision。新增degraded与持久化observation，0副本确认已应用并保持停止；临时Flux协调保留先前部署状态，条件顺序不影响判断，转换后按30秒复查。degraded纳入活跃查询、备份隔离与回滚，未新增schema或常驻服务。
- **自动验证进度**。定向race回归通过，覆盖单容器/独立workload保护、JSON精度、队首错误、来源时效、重新投递、CAS/重启/恢复隔离及观测条件；完整make verify此前通过20项浏览器。远端main已从29a5835快进到线上基线535d7a9，保留其Windows更新和全部本地文档追加；修正新引入测试的硬编码amd64及未检查stdout错误，完整验证重新执行中。Testcontainers实际临时k3s已完成workload重新投递、原配置保持、重启、独立worker及0副本停止/恢复场景，原失败镜像/回滚/PR/自动来源流程仍在执行；尚不记作整组通过。
- **测试构建修正**。Testcontainers使用的构建接口不会注入Dockerfile的BUILDPLATFORM，现显式声明并从实际Docker daemon读取OS/架构；首次构建失败与复查后中止的旧运行保留在证据记录，后续只以当前运行最终结果为准。
- **部署准备**。当前Tasks Controller基线95fd2bae…已按相同digest复制到Zot，供单容器回滚；候选60df5343…核对源码a34afa56与linux/amd64。原Worker保持独立54713487…；已准备Admin/Tasks的精确workload路径，尚未更新线上控制面或目标配置。证据目录为`/Volumes/Dev/forgelet-proofs/release-fix-20261118`。

### 11-18补充：首轮启动回退与版本化Runner标签

首个9044834控制面镜像557da4c0…能以UID1000执行，但上线启动时现网runner_fallbacks的ubuntu-24.04被设备名称正则拒绝，未进入调度。已恢复原c7380228…，原管理配置、数据库schema8与队列保留；未使用失败启动冒充部署成功。根因是portable执行标签与设备登记名称混用：现网允许版本化标签，提交代码的校验却不允许点号。现改用独立的run.ValidRunnerLabel，设备登记名称限制保持；增加ubuntu-24.04标签解析、校验及真实SQLite/HTTP的设备领取/Pod回退两路径回归。

当前完整线上YAML另做静态启动校验：使用同一loadConfig及server.New装配、临时SQLite和未启动的Kubernetes adapter，不启动调度、不访问实际集群或生产数据库，不读取/输出secret值。修正后已通过；新增回归race通过，完整make verify再次通过20项浏览器。下一次升级从包含该兼容修复的干净提交构建，部署及观察结果另附。

### 11-18最终结果：已提交、部署并完成线上观察

- **代码与构建**。本轮提交为 `9044834`（发布收敛）与 `c43bb25`（版本化Runner标签）；包含远端main的Windows更新，原未提交文档保留。从干净的 `c43bb257bdd2e77be441ae1f5ed9ddf352f9df1c` 构建linux/amd64控制面，最终镜像为 `zot.k.mygo.rocks/forgelet/server@sha256:4b59cb6145f87bcdcab718d5f257e4b093de9770a4256f1784ee7b0fb100a7a0`；线上二进制SHA256核对为 `e5f501c57fb65e86bf2c9c11f9caa48260b5643fc321249771e86f3b40916580`。Pod以1000:1000运行，未修改执行profile或其他Deployment字段。
- **自动测试**。最终 `GOFLAGS=-p=2 make verify` 通过，含实际构建、Go race、lint/generate、42项Web单测和20项浏览器测试。相关Testcontainers命令为 `GOFLAGS=-p=2 FORGELET_TEST_FLUX_MANIFEST=<本机固定Flux清单> go test -tags=integration ./test/integration -run 'TestK3sConcurrentExecution/CI_to_CD/rootless_BuildKit' -count=1 -v -timeout45m`，通过（1120.141s）；临时真实k3s覆盖原CI/CD、失败镜像回滚、PR、自动来源/重启，以及新增workload重新投递、已应用镜像确认、独立worker保护和0副本停止/恢复。本轮未运行整个Testcontainers套件。版本化标签另有真实SQLite/HTTP设备领取与Pod回退race回归；最终完整现网YAML的静态启动装配校验通过。
- **真实控制面升级**。首轮因ubuntu-24.04校验失败启动并回退的过程见上，最终使用修正后的镜像成功升级。升级前通过原备份API创建并取回 `backup-96b08155df03e9d6092c7ea4a38cd9b8.db`，SQLite quick_check通过、schema仍为8；保留原ConfigMap/Deployment和旧镜像。最终Pod为 `forgelet-595d957779-544fc`，启动后的观察窗口无重启。没有直接修改生产SQLite或重写历史。
- **目标迁移与重新投递**。管理配置CAS版本37只增加Admin的 `workload_path: apps/steam-admin/deployment.json` 与Tasks的 `workload_path: apps/steam-tasks/split/workloads.json`，其余管理字段逐项保持。原9条queued已收敛；最新Admin/Tasks原记录以conflict保留，通过当前配置重新投递建立新记录并记录retry_of。最终共69条：9 deployed、58 superseded、2历史conflict；queued/preparing/awaiting_merge/delivered/degraded均为0。
- **Admin现场验收**。新delivery `0a34483ee9cbc9ebb6d90e929f9cae0c` 已deployed，确认现场已经应用的 `855365424e80013f7452cf42ee3b2e434cbf8cce81d66cb61901b23a21a45bb1`；采用已有revision `eac78aa052b49a5c3387167fecd1d3f689b35728`，未产生额外GitOps提交或业务rollout。后续观测跟随当前根revision并保持Ready。
- **Tasks现场验收**。新delivery `51b3948f81aae16d757dce2625c62aac` 已deployed，GitOps及observed revision为 `00a2f338510a0366cdb455120084e790b36e34a0`。该提交只有 `apps/steam-tasks/split/workloads.json` 的controller.image一行变化；JSON语义比对确认其他所有字段一致。Controller为Zot `60df534337dbc6ca8df98f52f0b3aafc8afb55056b3071103a6201ad9b001cb3`（来源a34afa56），1/1 Ready；Worker仍为原registry的 `547134872449b5bfa2400284bda376db9d35c7fa8fca402324de86a0216aa237`，完整Pod template未变且2/2 Ready。上一版controller `95fd2bae…`已等digest保存在Zot供回滚，未为演练额外重启健康业务。
- **线上观察**。01:08:27–01:13:27 CST连续300.233秒、每30秒共11次采样：待处理发布始终0，两个新delivery始终deployed且无error，控制面同一Pod且重启0；Admin、Tasks、ETL、Login的Flux均Ready并应用当前GitOps revision。ETL实际保持0副本，observation.scaled_to_zero=true且已deployed；Login始终deployed。01:06与01:13的三个Tasks Pod `/ready` 均成功；两个原Worker的publish ACK分别新增27,640与27,683（合计55,323），历史error计数均未增长，不能把累计错误表述为0。该观察窗口控制面日志为空，没有新增映射错误或其他错误。
- **证据与范围**。构建提交/二进制/OCI配置、备份回执、配置前后快照、GitOps语义对比、make verify与Testcontainers日志、11次观察和业务指标保存在本机私有 `/Volumes/Dev/forgelet-proofs/release-fix-20261118`。本轮完成控制面及两目标恢复，没有推送forgelet源码分支；既有未提交文档内容仍留在工作区。

## 2026-11-19 Mac Runner release 安装

- 已将远端 `fix/runner-versioned-profile-labels` 的两个提交合入本地 `fix/delivery-reconciliation`，构建提交为 `ae7275f`。Mac 直接使用上游的共享本地时间模块和锁定的 `chrono`，合并时保留 ARM64 机器按 `runtime.GOARCH` 查找测试内核的修正。合并前的四份未提交文档修改均已恢复并逐行核对。
- 在 Apple Silicon 上执行 `make runner-macos` 和锁定依赖的 `cargo test --release`，10 项 Mac 测试通过。`go test -race -count=1 ./cmd/runner ./internal/runner ./internal/run ./internal/server` 通过。两个内置 Linux ARM64 二进制均在 OrbStack 的无网络容器中启动并正确处理缺少输入的情况。
- 已安装 `/Applications/Forgelet Runner.app`（0.5.0 build 7），仓库 `bin` 保留同一 release。本机 `codesign --verify --strict --deep` 通过，三个 Go 二进制均对应干净的 `ae7275f`。从安装路径打开应用后，「状态」显示 `2026-11-19 23:29:51 +08:00  已暂停`。已核对现有设置和配对凭据的文件摘要。
- 原签名应用保存在 `/Volumes/Dev/forgelet-proofs/mac-runner-20261119/previous-install`，同级保留构建、测试、安装和窗口核验记录。本次实机验收覆盖本机窗口与 OrbStack 启动。

## 2026-12-29 至 12-30（北京时间）线上排查与 act 事件分流

- **只读现场**。12-29 23:53 至 12-30 00:04，控制面 `forgelet-595d957779-544fc`（镜像 `4b59cb61…`）1/1、重启 0，健康检查 200，磁盘准入开放。管理配置 v38，13 个启用仓库的 GitHub App 授权均正常。Windows `windows-wslc-01` 持续轮询、未暂停，实际为 WSL2，报告 `linux-amd64-wsl2`、`ubuntu-latest`、`ubuntu-24.04`。Mac 离线。全局并发 2、优先设备。完整 act 自映射只对 steam-tasks、steam-cm、forgelet-e2e-app 三个仓库开放。Tasks 和 CM 发布凭据名称已登记，未读取密钥值。
- **历史样本**。最近 100 条 run（12-01 至 12-29）有 79 failure、18 interrupted、3 success。107 个已分配的执行 job 全有 Pod UID，40 次因 CPU 或内存不足在 5 分钟内未调度，含在上层聚合为 failure 的 reusable 子任务。此样本不能还原各次调度时 Windows 是否就绪。另查 100 条事件，Lake 18 个、Tasks 3 个 PR 事件及 Admin 1 个标签推送在创建运行前被设备事件限制拒绝。现存 6 条 deployed，2 条 steam-api 历史 conflict，GitOps 使用 registry.shitamchi.com，登记目标为 Zot，线上 API 两副本就绪，未强制覆盖当前镜像。
- **代码**。act 自映射保留原 Pod profile。同仓库 PR 和标签推送不进入桌面调度，继续普通 Pod 校验。显式设备标签依旧限制分支来源。没有新增权限、配置项或持久化字段。修正操作文档中 Windows 完整 act 尚不可用的旧描述。
- **本地自动验证**。新增 HTTP 轮询和 SQLite 回归在旧代码复现四个事件拒绝，修复后五种场景通过。定向 race 与 `GOFLAGS=-p=2 make verify` 通过，含构建、Go race、lint、generate、42 项 Web 单测和 20 项浏览器测试。现网 YAML 静态装配通过。用本地 Go overlay 读取实际路由配置，针对 Tasks 2f249c7、CM b821e97、Lake 4beac31 的工作流做八种编译、准入与模拟 WSL2 轮询检查，只有 Tasks main/develop 与 CM master 的分支样例领到任务。该模拟未在真实 Windows 执行业务。
- **业务定位**。所查日志中 19 次 Lake pytest 在导入 DuckDB 2.0.0 时 SIGILL，Prometheus 的历史 Pod 记录均对应 node3。该节点此前核实无 AVX。用 4beac31 的 uv.lock 校验 Linux x86_64 CPython 3.12 wheel，离线 QEMU Haswell 导入成功，仅移除 AVX2 即退出 132。node2 当次可分配内存扣除 requests 仅余约 2.5 GiB，低于 ubuntu-latest 所需 4224 MiB。受信分支若改用桌面仍需单独授权并验证实际 CPU，PR 需要兼容且有容量的集群节点。
- **隔离补丁**。Tasks 最近四次可读的单测失败缺少 `ingest.WorkerPublisher`。在 2f249c7 的独立副本中复现并只为 Fx 测试提供依赖，`go test -race -count=1 ./internal/app/modules` 通过。CM b821e97 只调整一行注释缩进，`cargo +1.97.0 fmt --all -- --check` 通过。两个补丁均通过各仓库 `git apply --check`，未修改业务工作区，未验证完整业务 CI 或 CD。私有证据与补丁位于 `/Volumes/Dev/forgelet-proofs/runner-check-20261229`。
- **临时 k3s**。Docker Hub 直连返回 EOF，改用镜像缓存和临时 Go overlay 替换 Testcontainers 构建上下文，用本地交叉构建的四个 Linux ARM64 程序与 Node 24 组装测试镜像。原安装及断言不变。签名 push / 同仓库 PR 合并 SHA、桌面共享容量与控制面重启两项测试通过（286.187 秒）。未执行完整 `make test-integration`，上述 PR 测试未覆盖生产 act 自映射。
- **线上控制面**。本次获准操作实际集群，00:09 在队列空闲时备份 SQLite（quick_check 正常）、ConfigMap、Deployment 和管理配置。仅替换控制面镜像，在原镜像上更新由 `ae7275f` 加工作区修复构建的 linux/amd64 server，固定到 `zot.k.mygo.rocks/forgelet/server@sha256:b83db5de788d4e1d7f4a23459d8c9b9c38758bd99fdd0b93be633a916e54d953`。核对运行中文件摘要、健康与 13 个仓库授权。未提交或推送源码，未给 Lake 扩大设备授权，未重放历史事件或发布业务镜像。
- **线上验证**。在已授权的 forgelet-e2e-app 使用固定 SHA 与无发布、无密钥引用的手动工作流。`windows-wslc-01` 实际完成 `linux-amd64-wsl2`（`c3ca6832295fed7832d12183`）、`ubuntu-latest`（`a5db5f28f9f89c8755573f67`）与 `ubuntu-24.04`（`dcd196ddfd428e2235fe6999`），均为 Linux x86_64、有 AVX2，Docker 分别为 29.10.1、28.5.1、28.5.1。首次切换至 24.04 时 `c34cb9d4c964319483cbe57c` 回落到 Pod，因资源不足 Pending，已主动取消该测试。复测等待下一次空闲轮询后由设备领取。模拟标签 push `8faa3a02e4a99ec93be15fd3` 直接在 node3 Pod 执行成功，实测无 AVX2。node2 现场支持 AVX2，但当时还需腾出约 1.64 GiB 的内存请求额度。未创建真实标签或 PR。00:14:49 复查控制面 1/1、零重启、健康 200、管理配置不变、无活动任务。启动后一次协调超时已恢复。

## 2026-12-30（北京时间）Runner 接单范围与授权管理

- **实施**。Runners 新增设备管理标签、仓库授权编辑、按事件与权限预览、近期任务实际位置及当前判断。设备上报与管理员标签分别保存。仓库默认沿用 `runner_secrets`，可恢复默认、限制到集群、只允许无仓库密钥任务或确认授权密钥。执行环境任选其一，管理标签须全部具备。没有新增运行服务、依赖、工作流语法或 SQLite schema。专用管理接口检查版本，控制面在发放、续租及凭据请求时复查，Pod 预约和多设备让出也考虑标签。
- **自动测试**。新增 HTTP、SQLite 与浏览器测试。定向 race 通过。第一次 make verify 在 lint 报 7 处 HTTP 状态常量，修正后 `GOFLAGS=-p=2 make verify` 成功，含构建、race 单测及进程内集成、lint 0 项、generate、Web 42 项、Chromium 21 项（44.8 秒）。另检查了宽屏与 390px 手机布局。
- **临时 k3s**。复用上一轮镜像缓存和仅替换构建上下文的 Go overlay。第一次临时镜像的程序权限为 0700，非 root 容器未能启动，已终止该次无效测试。将镜像内的二进制调整为 0755 后，设备共享容量、管理标签、管理规则、控制面重启和未匹配时的真实 Pod 回退通过，最终版本 86.960 秒。未运行完整 make test-integration。
- **业务模拟**。用实际部署配置和 Tasks、CM、Lake 的固定版本工作流在隔离 SQLite 中编译和模拟 WSL2 轮询，11 个场景通过（3.407 秒）。仅在本地给 Lake 模拟 limited、ubuntu-latest、windows-lab 和 avx2 两个管理标签，全部命中时分支任务可领取，缺标签或 PR 留给 Pod。未在业务环境执行这些模拟配置。管理标签不能代替 Pod 节点选择或 CPU 能力检测。
- **文档**。README、overview、architecture、compatibility、deployment、plan 与本机 `~/.agents/skills/forgelet` 的 SKILL.md 和三份参考文档已更新。技能头部 YAML 已解析，恢复与降级时要核对旧版不识别新规则带来的权限变化。
- **补充临时 k3s 验证**。在同一版本上另跑签名 push、同仓库 PR 合并 SHA 与执行 Pod 跨控制面重启连续日志测试。两个子测试通过（121.009 秒），验证 UID 保留、日志不丢不重与脱敏。临时集群已清理。
- **线上部署**。本次获准在测试通过后上线并保留现有权限。00:29 预检查发现新业务 Pod，未切换镜像。00:38:03 确认队列和设备空闲后再次备份 SQLite（`backup-b0c5895cf2c0a62af61c5fa788ec85e4.db`，quick_check 正常，schema 8）。仅将 Deployment 的 server 镜像由 `b83db5de…` 更新到 `zot.k.mygo.rocks/forgelet/server@sha256:5debd27540ab388994648b67571c9dfb4560dca33590b0db98a2e279392e98b1`。原镜像加一层含新 Web 的 linux/amd64 server，基于 `ae7275f` 和未提交的修复及新增功能。00:38:19 健康 200，新 Pod `forgelet-86c8444864-wnt9j`，UID `e797b48b-d018-4876-a870-dd0884e32ff3`，零重启。回读镜像层与运行文件 SHA-256 一致，均为 `4c15ede05b410280931b2f2af29985377baa0fc4005520e3bac84e3221ead253`。
- **线上验收**。管理配置仍为 v38，与升级前逐项相同，ConfigMap 不变，没有设置任何设备管理标签。13 个仓库 GitHub 授权均正常。实机在线时，Windows 的两个 Ubuntu 环境对 Tasks、CM 和 e2e-app 可接，其余 10 个未授权。原生 WSL2 普通无密钥分支任务对 13 个仓库可接。PR 与标签推送全部排除设备。正式页面以只读方式核对 13 行仓库、Lake 继承默认授权、PR 筛选与 15 条近期任务。未修改线上权限、未重跑业务或推送代码。上线记录、备份、测试日志与页面截图保存在本机私有 `/Volumes/Dev/forgelet-proofs/policy-20261230-001907`。

## 2026-12-30（北京时间）Runner 管理交互重设计

- **实现**。Runners 默认显示调度预览。按结果筛选仓库，近期任务并列展示实际执行位置与当前判断。设备管理包含标签变更影响、维护操作和预览入口。仓库策略分别说明系统默认、仅集群与自定义策略，可核对受影响的环境、设备、标签和凭据。选择限定范围后不能用空列表保存。恢复受信默认需要确认，版本冲突不覆盖其他修改。只读调度接口增加每个环境的 act 和集群回退标志，授权、调度语义和数据库结构未改动。
- **文档**。更新 README、overview、deployment、architecture、compatibility、plan 以及本机 Forgelet 技能与三份参考文档，技能 YAML 解析通过。补充普通 Windows 构建的配置示例，明确设备标签不约束 Pod。
- **临时 k3s**。重建包含新界面的 arm64 server，使用只替换测试镜像构建上下文的 Go overlay 和本地缓存镜像。定向 Testcontainers 验证设备与 Pod 共享并发、标签约束、权限、重启及真实 Pod 回退通过（128.801 秒）。未跑完整 make test-integration。测试集群已清理，OrbStack 已恢复原有停止状态。
- **自动测试**。为只读接口增加自映射和专用设备环境的分类断言。浏览器覆盖设备操作、筛选与历史链接、编辑标签、限制条件为空、策略对照、返回编辑重置确认、恢复默认、409 与手机布局。首次定向浏览器测试有一处选择器同时匹配说明文字和单选项，改为精确匹配后 3 项通过。`GOFLAGS=-p=2 make verify` 成功，包含构建、Go race 单测和进程内集成、lint 0 项、generate、Web 42 项和 Chromium 22 项（46.5 秒）。另用部署前数据核对宽屏及手机截图。
- **生产配置基线**。升级前线上管理版本已从 v38 变为 v43。对比仅有 `steam-admin` 与 `steam-admin-web` 新增自定义 trusted 策略，均不限制设备标签或环境。以 v43 为准，不回写旧配置。Lake 继续使用系统默认。未添加设备标签或更改仓库权限。
- **生产部署**。01:00:01 确认无排队或运行中任务，备份 `backup-ccb26d4b4f9757e0999061f07bfc1c50.db`，SQLite quick_check 正常，schema 8。仅更新控制面 server 镜像到 `zot.k.mygo.rocks/forgelet/server@sha256:aaa9f33bdcd05e976d5bac27970e7b11b9b43b9f123b0c78276acd0ce473c624`。新镜像在原镜像上追加基于 ae7275f 及当前未提交改动的 linux/amd64 server。镜像层与运行文件 SHA-256 均为 `c386c337ea04a84ea7f09cb48346b494012897d2c45a8fd8ae8e2a2ec22a37ee`。01:00:18 新 Pod `forgelet-5f9bd5945-2lq4d`，UID `e7a2ef7d-c19f-49b2-aae2-42d060a4a8b6`，健康检查正常、零重启。
- **生产验证**。ConfigMap、管理配置、设备标签、暂停状态与凭据版本保持一致，13 个仓库 GitHub 授权正常。在线 Windows 设备对两个 Ubuntu 环境的分支任务可匹配 5 个仓库（Tasks、CM、e2e-app、Admin、Admin Web），原生 WSL2 无密钥分支任务可匹配 13 个，需要密钥或包写入时 5 个。PR 和标签推送均不使用设备。正式页面只读验收覆盖桌面与手机、13 行仓库、Lake 限定环境与标签的草稿核对后取消、已有自定义授权、PR 和近期任务。01:00:48 复查健康 200，15 条近期任务按当时状态重评有 9 条符合条件、6 条不匹配。未保存线上示例、未触发业务运行、未提交或推送 Git。日志、备份、回退补丁和截图保存在本机私有目录 `/Volumes/Dev/forgelet-proofs/runner-ui-20261230`。

## 2026-12-30（北京时间）管理工作台与步骤日志

- **范围**。本轮仅改 Web、测试和说明，沿用上轮服务端与 Runner 管理逻辑。侧栏按运行与发布、项目配置、系统管理分组。工作台可直达异常任务和事件，发布按目标筛选，回滚可核对摘要。仓库菜单带入当前项目，变量与密钥按名称查找、复制工作流引用。工作流删除说明自动发现行为，手动运行可填入近期提交，发布目标分四组填写。系统清理说明影响与保留范围。
- **运行详情**。优先定位异常任务，选中步骤后在地址栏保留任务及步骤。将阶段耗时移到步骤列表下方，提示可定位关联步骤和唯一匹配行。日志按相邻步骤和阶段分组，保留全局行号。支持跨页搜索、错误与警告筛选、上下文、精简显示、折叠、自动换行、实时跟随、全屏、本页复制及完整下载。识别结果不改变任务结论。
- **自动测试**。新增日志分组、控制符处理、匿名脚本标题、原始行号、跨页定位、URL、手动输入、仓库导航与密钥引用等行为测试。修正 fixture ID 和选择器后，最终 `GOFLAGS=-p=2 make verify` 通过（构建、race、lint、generate、前端检查、53 项 Vitest、25 项 Chromium）。更新 README、架构、总览、部署手册和本机 Forgelet 技能及三份参考，技能 YAML 解析通过。
- **上线前浏览器核对**。用候选静态资源和生产只读接口复查 11 个入口及 `admin-api / check` 详情，验证 7 个步骤、警告上下文、步骤链接刷新与 390px 布局。此时线上仍提供旧版资源。
- **临时 k3s**。使用 arm64 server 和缓存镜像，以 Go overlay 仅替换镜像构建上下文。定向 Testcontainers 的嵌入页面和登录授权两项通过（230.932 秒），含 5 个真实 Chromium 用例、执行 Pod、取消、管理配置保存、备份和重启。未跑全量 `make test-integration`。
- **候选镜像**。linux/amd64 二进制在无网络、只读文件系统和非 root 容器中通过启动参数检查。以当前线上镜像为基础替换 server，在私有仓库按 digest 读取新层与本地二进制逐字节比对。部署前发现 steam-api 和 steam-tasks 在运行，等待业务空闲窗口。
- **连续日志**。额外定向运行 `batched_Unicode_logs_survive_restart_without_loss_or_duplicate_sequences` 通过（Testcontainers 共 77.312 秒）。临时 k3s 中控制面重启后执行 Pod UID 不变，Unicode、脱敏与序列号检查通过。临时集群已移除，OrbStack 恢复到测试前的停止状态。
- **部署基线**。线上管理版本从上次 v43 变为 v45（API、Lake 已有 trusted），等待期间又变为 v46（Tasks 也已有自定义 trusted）。保留 v46 的全部策略，以升级前实际读取值逐项核对。steam-api 自行完成。按本次授权取消仍在运行的 steam-tasks `3f55d346193ce1e7bc7e8f46`，保留原记录。01:29 确认无活跃任务，备份 `backup-ed104d28d1a31e702181356041b5afef.db`，SQLite quick_check 通过，schema 8。脚本多次登录触发 HTTP 429，切换前停止，改为复用会话并等待限流窗口结束。
- **上线与核对**。01:30:31 再次确认空闲，仅把 Deployment 的 server 镜像更新为 `zot.k.mygo.rocks/forgelet/server@sha256:b811a24a980fe9e95e931c7053ee6adcec9ecec930c54259f11a9e82ee61620d`。01:30:47 健康检查通过，容器内二进制与本地 SHA-256 一致。配置文件、管理配置 v46、设备标签、暂停状态与凭据版本逐项一致，13 个仓库 GitHub 授权正常。使用正式资源和生产 API 只读复查 11 个入口和示例运行详情，验证窄屏、告警上下文及步骤刷新。未提交或推送 Git。
- **恢复业务**。01:30:50 使用原运行的 rerun 接口重跑一次，确认原提交 `51ea83b1066e15887f582e7b9fc68916dc3807ce`、main 分支和工作流路径一致。新运行 [0fc05459](https://forgelet.k.mygo.rocks/runs/0fc05459e720905efdd0a2bf591ef700) 中，Windows 设备 `windows-wslc-01` 已领取 `image / reliability` 并上报准备进度。此次验证截至启动，不代表业务发布已完成。

## 2026-12-30（北京时间）历史记录检索与项目管理

- **范围与实现**。运行和发布的管理 API 增加服务端分页查询，按创建时间和 ID 倒序读取保留期内的数据。翻页复用创建时间上界，状态继续更新。旧调用仍取最近 100 条。没有增加数据库迁移或常驻组件。五个列表共用筛选、计数、每页条数和跳页操作，保留旧地址与返回位置。
- **管理流程**。「发布管理」从状态和下一步操作追查发布，可从目标查看相应记录和 GitOps 配置。「仓库与工作流」展示自动发现、指定 Git 文件或 Forgelet 托管规则，新增首条规则前提示触发范围变化。添加仓库弹窗的搜索、账号、接入情况和可见性筛选覆盖完整候选列表，只有结果区滚动。已同步 README、部署手册、架构、总览和本机 Forgelet 技能及两份参考，技能 YAML 校验通过。
- **自动测试**。增加 API 参数和鉴权、126 条历史与翻页期间插入新记录、任务状态聚合、筛选后操作对象、配置保留和弹窗滚动回归。初次浏览器测试中两个旧选择器不适用，改为定位新的状态选项和弹窗内部操作。最终 `GOFLAGS=-p=2 make verify` 通过，含构建、race、lint、generate、前端检查、53 项 Vitest、27 项 Chromium。
- **临时 k3s**。用 arm64 候选程序和缓存镜像，通过 Go overlay 替换镜像构建上下文。定向运行嵌入页面、管理员与 GitHub 登录两组 Testcontainers 用例通过（266.474 秒），含 5 个真实浏览器用例，覆盖创建 Pod、按运行 ID 和状态检索、日志、取消、备份及重启。未执行全量 `make test-integration`。临时集群已移除，等待其他 PostgreSQL 测试容器退出，确认无运行容器后将 OrbStack 恢复为测试前的停止状态。
- **生产升级**。linux/amd64 二进制经非 root、无网络和只读容器参数检查，新镜像层从私有仓库回读后逐字节验证。01:55:14 确认无活跃运行或执行 Pod，备份 `backup-ae4ef423049ca9aad99a0287603d3a37.db`，SQLite quick_check 通过，schema 8，无排队、启动中或运行中的任务。01:55:16 仅更新 Deployment 的 server 镜像为 `zot.k.mygo.rocks/forgelet/server@sha256:2d819faadb27f1367bf03ea5a9bfd51684425ee4d98714bbcdb96442db95d831`，01:55:30 健康检查通过，容器内二进制 SHA-256 与候选一致。管理配置 v46、ConfigMap、设备标签及暂停状态、仓库策略不变。Windows 在线，13 个仓库授权正常。没有取消、触发或重跑业务任务，未提交或推送 Git。
- **线上只读复查**。新列表 153 次运行，旧调用仍为 100 次。实际跳到第 8 页共 13 条，打开最早的运行，返回列表保留页码，再按 ID 搜索唯一结果。核对 10 条发布及目标筛选、10 个发布目标、20 条工作流列表项、13 个接入仓库。添加仓库在 64 个候选中翻页并按可见性筛选，1440px 与 390px 均为单一滚动区，五个列表在窄屏无页面横向溢出。
- **上次业务重跑结果**。本次升级前，上轮恢复的 [steam-tasks 运行](https://forgelet.k.mygo.rocks/runs/0fc05459e720905efdd0a2bf591ef700?job=9de80ddc3da9129d5c427357&step=__step_8) 已在 Windows 的第 8 步单元和竞态检查中失败，日志报告 `TestMetadataRolesUseDedicatedValkeyAndCloseIt` 失败。此次只记录结果，未修改业务仓库。
- **切换后另有配置变化**。01:55:34 控制面升级核对时管理配置与 v46 基线逐项一致。01:56 再次读取时已为 v47，唯一配置差异是 `tasks` 目标不再指定 `workload_path`。线上页面验证拦截非 GET 请求，脚本没有提交管理配置。使用本地浏览器和隔离的模拟 API 将 v46 的同一目标打开后直接保存，核对原有字段均保留，含 Deployment 文件路径。未确认 v47 的修改来源，保留该版本。额外复查时短时间多次登录触发一次 HTTP 429，未影响已完成的部署和页面检查。01:58:08 复查登录成功，管理配置仍为上述 v47，设备设置不变，运行总数已增至 154。

## 2026-12-30（北京时间）分支对齐 main 与线上部署

- **对齐与推送**。从远端 fast-forward `main` 至 `535d7a9`，把 `fix/delivery-reconciliation` 上未推送的 6 个提交和 15.15–15.18 的未提交工作（Runner 策略与调度预览、工作台/步骤日志、分页历史与项目管理）提交为 `0043404`，再快进 `main` 并推送 `origin/main`（`535d7a9..0043404`）。
- **自动验证**。在干净提交 `0043404` 执行 `GOFLAGS=-p=2 make verify` 通过：构建、Go race 单测与进程内集成、lint、generate、Web 类型/格式检查、53 项 Vitest 和 27 项 Chromium（1.1 分钟）。本轮未重跑完整 Testcontainers。
- **生产部署**。从干净提交构建 linux/amd64 server，以原运行镜像 `2d819faa…` 为基座追加二进制层，发布 `zot.k.mygo.rocks/forgelet/server@sha256:383386276edddcda689de957df2cad2cc21d91ccac15a8d7e4f685cfaf2cc24a` 并回读层与本地二进制逐字节比对。10:27 确认无活跃运行或执行 Pod，备份 `backup-0463b4c9f48a88fcb0d882352ab220fe.db`（quick_check 正常，schema 8），仅替换 Deployment 镜像。10:27:41 健康检查 200，新 Pod `forgelet-5889d75f57-784fd`（UID `d1bd5bd2-9d19-490c-9c2f-51701d819c49`）零重启，容器内 `/usr/local/bin/forgelet` SHA-256 `bdaa6cf2ab3f9162f2f1a449f14dc83d0814cde422804ae69ff9d544807ff0a2` 与本地一致。
- **部署核对**。管理配置 v48、ConfigMap、设备标签/暂停状态/凭据版本逐项不变；13 个仓库 GitHub 授权正常，`windows-wslc-01` 在线。7 组 Runner 路由预览与升级前一致（策略、环境与分派结果未变）。未触发、取消或重跑业务任务。回滚镜像为 `2d819faa…`；备份、镜像层和日志保存在 `/Volumes/Dev/forgelet-proofs/main-deploy-20261230`。

## 2026-12-30（北京时间）手动运行读取仓库分支、提交与工作流

- **实现**。GitHub 源适配器新增有界的分支列表、按 ref 读取提交（作者/提交者时间、首行消息）和按 SHA 读取单个提交；控制面新增只读接口 `GET /api/repositories/{owner}/{repo}/branches`、`GET .../commits?ref=...&limit=30`、`GET .../commits/{sha}`，安装 ID 与授权仍按管理配置和已发现的 GitHub 授权快照解析，`/api/management/inspect` 同样支持从授权快照解析安装 ID。不新增权限、持久化字段或常驻组件。
- **Web 手动运行**。`Git ref` 从仓库分支读取并默认选中默认分支；`Commit` 从当前 ref 的提交列表选择，选项显示本地日期、短 SHA 和提交消息；`工作流路径` 在选定提交上读取 `.github/workflows/*.y*ml`，选择后自动载入 YAML 编辑区。切换分支会重新读取提交并自动选择最新提交，切换提交会刷新工作流列表。最近一次运行改为按仓库查询最新运行记录（不依赖最近 100 条全局列表），点击后填入该运行的 SHA/ref/工作流路径，并保留不在当前提交窗口内的提交选项（按 SHA 读取日期）。GitHub App 不可用或读取失败时保留手动输入字段与默认 YAML。
- **自动测试**。新增 GitHub 适配器分页/校验/日期/精确提交测试，服务端接口授权、安装快照回退、参数校验与错误分支测试；Web 增加分支切换、带日期提交选择、工作流自动载入及最近运行提交回填的 Chromium 用例。Go race 测试、lint、generate、Web 类型/格式检查、53 项 Vitest 与 28 项 Chromium（1.1 分钟）通过。未运行完整 Testcontainers。

## 2026-12-30（北京时间）手动运行分支、提交与工作流选择上线

- **提交与主分支**。`feat/manual-run-pickers` 提交为 `6de388f`，快进合并到 `main` 并推送 `origin/main`（`6ebba99..6de388f`）。
- **自动验证**。`GOFLAGS=-p=2 make verify` 通过：干净构建、Go race 测试、lint、generate、Web 类型/格式检查、53 项 Vitest 与 28 项 Chromium（1.2 分钟）。未重跑完整 Testcontainers。
- **生产部署**。从干净提交 `6de388f` 构建 linux/amd64 server，以当前镜像为基座追加二进制层发布 `zot.k.mygo.rocks/forgelet/server@sha256:60da8b2c93c8d258dc4173789a502f366e3d55391f88e84fdf749579acb030ee`；层回读逐字节核对。11:54 确认队列空闲，备份 `backup-631b5ca5a0fdb8f89d99174b31c1ec37.db`（quick_check 正常，schema 8）后仅替换 Deployment 镜像；11:54 滚动完成，`/healthz` 返回 `ok`，新 Pod `forgelet-ccc899bb4-gn44n`（UID `f06d74fb-8991-4b57-a1a0-d8589c4e9231`）零重启，容器内 SHA-256 `d6b29a5b66982d87a173e1fa2b2af9b5f79f2cb00abce02c7d17db370d21b5be` 与本地一致。
- **上线后检查**。管理版本 v48、ConfigMap、Runner 标签/暂停状态/凭据版本及 13 个仓库授权不变；windows-wslc-01 在线，路由预览与升级前一致。对 `shitamachi/forgelet-e2e-app` 实际读取分支（`main`、`codex/mac-amd64-pilot`）、提交（最新 `7f31a493`，带日期）和 4 个工作流路径均成功。未触发或取消业务任务。证据在 `/Volumes/Dev/forgelet-proofs/manual-pickers-20261230`，回滚镜像为 `zot.k.mygo.rocks/forgelet/server@sha256:383386276edddcda689de957df2cad2cc21d91ccac15a8d7e4f685cfaf2cc24a`。

## 2026-12-30（北京时间）手动运行触发类型匹配修复

- **问题**。自动载入仓库工作流后，页面默认仍选择 `workflow_dispatch`；当选中工作流只声明 `push`（或被 `push.branches-ignore` 排除当前分支、仅声明 `pull_request`/`workflow_call`）时，创建运行返回 `invalid workflow: workflow does not match event`。`steam-admin-web/.github/workflows/ci.yml` 在 `main` 上只声明 `push`（排除 main）、`pull_request`、`workflow_call`，因此复现。
- **修复**。工作流检查接口返回 `events` 声明事件以及按当前 ref 计算的 `manual_events`（`push` 按工作流分支/tag/path 过滤判定，path 过滤缺少真实变更集时不视为可手动运行）；手动运行页按这些信息自动选择兼容触发类型，默认优先选择支持 `workflow_dispatch` 的工作流；手动选择不匹配的工作流时立即显示警告并禁用创建，切换分支或编辑 YAML 后可继续。新增 `workflow.TriggerEvents`/`EventMatches` 及接口、浏览器回归测试。
- **验证**。`GOFLAGS=-p=2 make verify` 通过：Go race/构建/lint/generate、Web 类型/格式检查、53 项 Vitest 与 29 项 Chromium（1.2 分钟）。后续随 `e0385c9` 合并并部署，见下。


## 2026-12-30（北京时间）手动运行修复上线与 Mac Runner 恢复

- **提交、验证与部署**。`fix/manual-run-trigger-mismatch` 提交为 `e0385c9`（含手动运行触发匹配和调度预览默认环境修复），快进合并 `main` 并推送 `origin/main`（`6821b97..e0385c9`）。`GOFLAGS=-p=2 make verify` 通过：Go race/构建/lint/generate、Web 类型/格式检查、53 项 Vitest 与 29 项 Chromium（1.2 分钟）。从干净提交构建 linux/amd64 server 并发布 `zot.k.mygo.rocks/forgelet/server@sha256:56ca5f628fe9676f6dc453f92255620da25499ff118d2cd728d9a0e2b0a409df`；14:27 确认无活跃任务，备份 `backup-cbc417dcdf91c888ed05177410f3233c.db`（quick_check 正常，schema 8），更新 Deployment 镜像并修补 ConfigMap 的 `runner_act_image`。14:27 滚动完成，`/healthz` 返回 `ok`，新 Pod `forgelet-7dc555ff99-qhww2`（UID `1145fe86-6570-46ff-9031-a0a4da883b4c`）零重启，容器内 SHA-256 `91d210a6bcb8a1ca101491d22a811ecb10e7ec992192902d1df38e75a752449c` 与本地一致。
- **上线后核对**。管理版本 v48、13 个仓库授权、Runner 策略/标签/暂停状态/凭据版本不变；Windows 标签与路由预览不变。线上 `steam-admin-web` 的 `inspect` 返回 `ci.yml` 声明 `push,pull_request,workflow_call` 且当前 ref 无手动事件，`image-mac.yml` 仅 `push`，`image.yml` 仅 `workflow_dispatch`。未触发、取消或重跑业务任务。回滚镜像为 `zot.k.mygo.rocks/forgelet/server@sha256:60da8b2c93c8d258dc4173789a502f366e3d55391f88e84fdf749579acb030ee`，证据在 `/Volumes/Dev/forgelet-proofs/mac-runner-fix-20261230`。
- **Mac Runner 离线与预览原因**。`guodemac-mini-lan` 的桌面 App 进程退出后 worker 停止轮询（`last_seen` 为 02:12 前），页面选中 Mac 设备时服务端原先固定默认 `ubuntu-latest`，因此离线时显示 7 个 `no_poll`、在线时对默认 native 策略的仓库显示 6 个 `act_denied`；`ubuntu-latest` 的 act 容器环境只对 `runner_secrets` 或显式策略仓库开放，其余回退集群。
- **修复与现场处理**。控制面默认执行环境改为按所选设备最近上报的兼容环境选择，无设备或无法匹配时才回退 `ubuntu-latest`。线上默认检查 Mac 设备返回 `macos-arm64`，13 个仓库全部可运行；显式选择 `ubuntu-latest` 时 7 个可信仓库可运行、6 个按默认 native 策略由集群执行。Mac 增加用户 LaunchAgent `dev.forgelet.runner-worker`（`~/Library/LaunchAgents/dev.forgelet.runner-worker.plist`，`RunAtLoad`/`KeepAlive`，脚本 `~/Library/Application Support/io.forgelet.runner/run-worker.sh`），使用已存凭据常驻运行安装版 `forgelet-runner`。因 OrbStack 无法直连 docker.io 且配置的 registry mirror 未生效，将控制面 ConfigMap 的 `runner_act_image` 改为同一 digest 的镜像 `docker.m.daocloud.io/library/docker@sha256:ea9d20492ca1caaaba78e68453433895d256173c79281756e88b745647fcbcfd`；Mac 已在线并上报 `macos-arm64`、`ubuntu-24.04`、`ubuntu-latest`。


## 2026-12-30（北京时间）steam-admin-web 主分支发布恢复

- **问题**。`steam-admin-web` 的 `main` push 到达 Forgelet 后编译 `.github/workflows/image-mac.yml` 失败：`unknown execution profile "macos-admin-web"`；补齐后还发现控制面缺少该 workflow 的 `external_builds` 策略、Mac worker LaunchAgent 的 PATH 找不到 `docker` 导致不报告构建平台、Buildx builder 处于停止状态且无法直连 Docker Hub、GitOps 中 admin-web 镜像仓库仍为 `registry.shitamchi.com/steam-admin-web` 与注册目标 `zot.k.mygo.rocks/...` 不一致。
- **配置与代码改动**。
  - `shitamachi/steam-admin-web` 提交 `e2e9868`：`image-mac.yml` 的 `runs-on` 改为 `macos-arm64`，推送到 `main`。
  - 控制面 ConfigMap 增加 `external_builds`（`shitamachi/steam-admin-web` / `.github/workflows/image-mac.yml` / `refs/heads/main` / `image: zot.k.mygo.rocks/forgelet/apps/steam-admin-web` / `platform: linux/amd64`），重启后 Pod `forgelet-69f84dbc4d-44xjh`（UID `03c43a28-4ef4-458a-8f71-339ab45befa3`）健康，备份 `backup-b0638a41a4192e039d200287324e92e3.db`（quick_check ok，schema 8）。
  - Mac LaunchAgent 脚本补充 `PATH`；重新创建 `forgelet-admin-web-mac` Buildx builder，`buildkitd.toml` 配置 `docker.io` 镜像 `docker.m.daocloud.io`，builder 容器重启策略设为 `unless-stopped`。
  - GitOps 提交 `daa0a66` 将 `apps/steam-admin-web/kustomization.yaml` 的 `newName` 对齐 Zot，随后 `a4c31ca` 部署新 digest；Forgelet delivery `044a9e0d100e3fe0689d91cc70f38df6` 记录 `deployed`，产生 GitOps revision `d4815246c5675f28b1be427d0bda58dd16fc9e2c`。
- **验证**。`e2e9868` 推送到 `main` 产生 webhook delivery `4aee02c4-0435-11f2-8729-c78e96aab3d7` 和运行 `4e11da96d44647c2d6c33f99`（`image-mac.yml` 被调度到 `guodemac-mini-lan`）；修复环境后重跑 `692a43594dbcfaa6690475373a70207b` 成功，镜像 `zot.k.mygo.rocks/forgelet/apps/steam-admin-web@sha256:b1deb311e87691c5a3b7f252384279b7f13a24de475d99ca6d3b734e7a2734d9`，`Deploy admin-web` 成功。Flux `forgelet-admin-web` Ready，应用 revision `d4815246c5675f28b1be427d0bda58dd16fc9e2c`；`steam/steam-admin-web` 1/1，镜像为同一 digest，站点 `/healthz` 返回 HTTP 200。证据目录 `/Volumes/Dev/forgelet-proofs/steam-admin-main-publish-20261230`。
