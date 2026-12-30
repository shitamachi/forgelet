# 开发、部署与恢复

当前版本提供 shell、needs/matrix/并发组、真实 Node/Composite Actions、push/同仓库 PR、filters/manual inputs、
仓库 secrets/vars、日志与历史保留，以及 PVC artifact/cache、按需 BuildKit、GitOps/Flux 部署与 digest 回滚。
executor 镜像含 bash、git、Node 20/24 与解压工具；已验证的 setup-go/setup-node 可按需安装工具链，精确范围见 [compatibility.md](compatibility.md)。

以下命令供管理员在自己的环境执行；普通单测和 Testcontainers 测试不读取用户 kubeconfig。

## 本地开发与隔离集成测试

需要 Go 1.27+、Node 24（验证版本 24.14.0）与 npm；lint 使用仓库 CI 指定的 golangci-lint。镜像与容器测试需要可用的 Docker 服务。
Node 用于前端构建、Vitest/Playwright 和真实 Action 单测，生产 server 不运行 Node。Testcontainers 中 Node 20/24 Action 测试必须执行。

```sh
make build              # 静态 Web + bin/forgelet、bin/forgelet-executor
make test               # race + 单测、真实 SQLite、HTTP 集成测试
make lint
make web-test           # TypeScript、格式、Vitest
make web-e2e            # Chromium + 确定性测试 API 的页面交互
make verify            # 上述构建/测试，加 generate
make test-integration   # Testcontainers 新建临时 k3s，运行后清理
```

首次运行会用 `npm ci` 安装锁定依赖，浏览器测试会下载 Playwright Chromium。Linux 首次需在 `web/` 运行
`npx playwright install --with-deps chromium`；CI 已包含这一步。无前端改动时可单独 `make test` 运行 Go 测试。
直接 `go build` 不生成页面，正式二进制请用 `make build`；Dockerfile 自动在 Node 构建阶段生成并嵌入页面。

开发 UI 时，启动一个自己的开发控制面（`admin_access: open`），再执行：

```sh
make web-install
FORGELET_API_URL=http://127.0.0.1:8080 npm --prefix web run dev
```

浏览器打开 `http://127.0.0.1:5173`；Vite 将 `/api` 代理到指定开发控制面。
只想预览 UI 可执行 `make web-build && npm --prefix web run preview:test`，打开 `http://127.0.0.1:4173`；
这是确定性测试数据，操作仅作用于预览内存，不连接 GitHub 或集群。测试/预览 API 不会编入产品。

容器测试使用 `rancher/k3s:v1.34.4-k3s1`，自行构建 Linux 测试镜像、创建集群并从该容器获取 kubeconfig。
它使用正式 Dockerfile 的 executor 环境和实际 server 二进制，验证调度/身份/恢复/清理、签名 webhook、matrix/并发组、
Node/Composite、加密 secrets/typed inputs，以及公开固定 SHA 的 setup-go/setup-node 实际下载工具并运行程序，**不会连接当前 kubectl context**。
Web 用例启动 Chromium 访问该集群的正式嵌入页面，验证手动运行、needs、日志/产物下载、重跑、运行中取消、仓库设置、备份和重启持久化；浏览器不拦截 API。
GitHub App API 使用测试 HTTPS sidecar；不会创建真实 GitHub Check。公开 Actions/工具链下载仍访问真实外部服务，Go 命令超时上限 95 分钟；临时 k3s 场景默认 context 为 55 分钟，显式启用 10.6c 原业务构建专项时为 90 分钟。
10.6b 可设置 `FORGELET_TEST_BUSINESS_DIR` 验证两个固定提交的原业务 workflow；快照准备、隔离发布和 skip 边界见 [原业务测试说明](../test/fixtures/steam-business/README.md)。
上述 Docker 用于开发测试；native 执行 Pod 不挂载 Docker socket。10.5b 可选 profile 见本文末尾。容器测试结果以实际运行输出为准。

## macOS 桌面 Runner

在装有 Go 1.27+、Rust 和 Xcode Command Line Tools 的 Apple Silicon Mac 上构建。生成的本机试点包使用 ad hoc 签名，运行要求 macOS 14+。

```sh
make runner-macos
open 'bin/Forgelet Runner.app'
```

一台机器就是一个 Runner，不再需要在配置文件中登记。打开应用只填控制面地址，点「开始」后应用显示一个配对码；在 Web 的 **Runners → 等待批准** 里核对主机名并点「批准」，设备随即取得凭据并开始领取任务。凭据由执行器保存在本机缓存目录，无需手写配置；管理员移除或轮换凭据后，设备会重新显示配对码。

在 Forgelet 中启用仓库及对应工作流。工作流使用 `runs-on: macos-arm64` 进入共享队列，符合环境与仓库策略的空闲设备可执行。受信分支 push 和管理端手动触发支持 shell、原生 checkout 和 artifact。内网入口将 `/runner/v1/` 转发到 Forgelet，并使用设备信任的 HTTPS 证书。外部 Runner 的 loopback HTTP 仅用于本机开发。

在专用 macOS 账号下打开应用，点「开始」。同一窗口内可反复开始和暂停，`⌘R` 执行当前操作。点「暂停」、关闭窗口或退出会取消本机当前任务。App 每次重新打开默认暂停。

桌面执行器的 Go 构建缓存和模块缓存默认位于 `~/Library/Caches/io.forgelet.runner`，方便从 Finder 启动时直接使用本机可访问的路径。

右侧切换「日志」和「状态」。点「复制记录」将两类记录复制到系统剪贴板，点「导出…」或按 `⇧⌘S` 可通过系统保存面板输出 `.txt`。窗口保留最近 1 MiB 构建日志，超出保留范围会标出省略。用「查看运行」打开控制面查看完整日志和产物。

Windows 与 macOS 的「状态」记录按桌面系统的本地时区显示事件到达时间，例如 `2026-11-17 23:24:18 +08:00`，包含日期和 UTC 偏移。复制、导出沿用记录时的时间，不会按导出时的时区重算；构建日志仍保留执行器的原文。两端应用升级后生效。

### 从 Mac 发布集群镜像

在控制面 YAML 的 `external_builds` 为来源仓库、workflow 和分支配置镜像仓库及目标平台。平台可选 `linux/amd64` 或 `linux/arm64`。状态栏及导出记录显示当前任务的目标平台。

```yaml
external_builds:
  - repository: owner/project
    workflow: .github/workflows/mac-build.yml
    ref: refs/heads/main
    build:
      image: registry.example.com/owner/project
      platform: linux/amd64
```

同一 macOS 账号须能使用 `docker buildx`。加入共享队列的构建设备需要支持任务使用的 Linux 平台，Docker 凭据需要覆盖该设备要推送的镜像路径。同一 registry 可用一个身份为多个获准路径授予推送权限。控制面使用 HTTPS 读取 registry，私有仓库需给控制面单独的只读凭据，例如挂载 Docker `config.json` 并设置 `DOCKER_CONFIG` 为其目录。Kubernetes 工作负载使用部署侧的拉取凭据。临时匿名 HTTP registry 可显式设置 `insecure_registry: true`，并选用支持 BuildKit exporter 直接推送的 builder，例如 `docker-container` driver。

升级时原 SQLite 登记里的设备凭据仍可使用，原来绑定的 workflow 标签和镜像策略也可继续使用。迁移工作流时先添加对应的 `external_builds`，再将 `runs-on` 改为 `macos-arm64`。旧的 `external_runners` 配置文件登记已移除；控制面启动时不会再读取该字段。

```yaml
on: push
jobs:
  image:
    runs-on: macos-arm64
    steps:
      - uses: actions/checkout@v4
      - id: publish
        uses: forgelet/build@v1
        with:
          image: registry.example.com/owner/project
```

Forgelet 随任务下发目标平台，Mac 通过 Buildx 的 `--platform` 构建并推送。多阶段 Dockerfile 可用 `FROM --platform=$BUILDPLATFORM` 运行编译阶段，并使用 `TARGETOS` 和 `TARGETARCH` 交叉编译。步骤提供 `image`（`repository@sha256:…`）和 `digest`，任务结果保留 `forgelet_image_digest`。控制面按 digest 读取 registry 的 manifest 和 image config，核对系统与架构后才接受成功。

自动部署沿用 [GitOps、Flux 观测和回滚](#gitopsflux-观测和回滚)。部署目标的 `image` 须与该 workflow 的构建策略一致，`on_success` 指定此 workflow、`job: image` 和集群内 native profile。匹配的 push 会生成等待原工作流成功的部署任务，使用核验后的 digest 更新 GitOps。Flux 应用 revision 并确认健康后，交付记录显示 `deployed`。镜像层由 registry 交付给集群，SQLite 保存构建状态、digest 和日志。

### 优先 Runner 与集群回退

控制面配置 `prefer_runner` 默认开启。`runner_fallbacks` 将可以在 macOS 和 Linux 执行的 `runs-on` 标签映射到集群内的 native profile。下面的配置将 `portable-build` 映射到 `builder`。

```yaml
prefer_runner: true
runner_fallbacks:
  portable-build: builder
external_builds:
  - repository: owner/project
    workflow: .github/workflows/image.yml
    ref: refs/heads/main
    build:
      image: registry.example.com/owner/project
      platform: linux/amd64
```

对于镜像任务，`builder` 的 `build.images` 须包含同一镜像仓库，Pod 构建凭据须有对应的推送权限。已有发布工作流也可把现用的可移植标签加入映射，例如 `macos-admin-web: builder`。切换前先升级控制面、提供回退的 Pod executor 镜像和 Mac Runner，回退映射随新任务计划生效。

Runner 必须近期轮询、空闲且未暂停，镜像任务还要求其 Buildx 报告支持配置的目标平台。找不到合适 Runner 时使用映射的 Pod。设为 `prefer_runner: false` 时，配置了回退的任务直接进入 Pod。显式的 `macos-arm64` 用于依赖 macOS 的任务；原集群 profile 也可继续独立使用。两种执行路径共用全局并发额度，已经领取的任务保留原执行身份。

发布镜像的目标是工作负载运行节点所需的平台。例如 amd64 节点部署 `linux/amd64`，即使 Mac Runner 本机是 Apple Silicon。回退 Pod 的构建节点按目标 OS 和架构选择，BuildKit 同样显式收到目标。控制面校验两条路径返回的镜像 digest 和平台。本机 `go test` 或未交叉编译的 `go build` 仍报告 Darwin arm64。

### Mac OrbStack、Windows WSL2 Docker 与 Pod 共用 Linux 环境

在 macOS 先启动 OrbStack，在 Windows 桌面应用选择 **WSL2 发行版**，填专用发行版和 Linux 用户。安装 Docker Engine 与 Buildx 到该发行版，同一用户执行 `docker version`、`docker context inspect` 和 `docker buildx inspect --bootstrap`，确认引擎可达且 builder 报告 `linux/amd64`。Windows 应用用 `pwsh -File desktop/windows/package.ps1 -SkipImage` 打包。连接控制面并完成一次配对。普通容器 CI 沿用设备身份，应用侧无需配置仓库或镜像列表。

用工作区源码构建并推送试点 CI 镜像。使用有权推送该路径的 registry 账号，并让 Runner 的 Docker 和 Pod 执行账号能读取同一镜像。Mac 的镜像拉取使用 `orbstack` context，Windows 使用指定 WSL2 用户的 `~/.docker` 和 daemon endpoint。

```sh
docker buildx build --platform linux/amd64 --target executor-ci-python-go \
  --provenance=false --sbom=false --push \
  -t zot.k.mygo.rocks/forgelet/executor-ci-python-go:pilot .
docker buildx imagetools inspect zot.k.mygo.rocks/forgelet/executor-ci-python-go:pilot
```

构建镜像时可用 `--build-arg GOPROXY=...` 复用已有 Go 模块镜像。业务检查如需指定 Go 模块镜像，在三端的试点计划中使用相同配置。

将以下字段合并进控制面配置。`image` 填上一条命令确认的单平台 manifest digest。

```yaml
pod_schedule_timeout: 5m
prefer_runner: true
runner_fallbacks:
  linux-ci: ci-python-go
profiles:
  ci-python-go:
    image: zot.k.mygo.rocks/forgelet/executor-ci-python-go@sha256:<digest>
    runner_platform: linux/amd64
    node_selector: {forgelet.dev/execution: 'true'}
    cpu_request: 100m
    memory_request: 256Mi
```

`pod_schedule_timeout` 默认 5 分钟。从未绑定 Pod 的创建时间开始计时，重启沿用原时间。超时记录调度器原因并释放并发额度。已绑定且仍在拉镜像的 Pod 沿用执行期限。

用 `steam-lake-ingest` 做同一 SHA、同一计划的试点。管理端手动提交以下 workflow，使用 `refs/heads/main` 和同一个完整提交 SHA。提交每次测试前，只恢复目标 Runner 的调度并等待它上线、完成镜像探测。两台都暂停后再提交第三次，从运行详情确认是 Pod，且执行节点为 amd64。分别保存三个 run 的执行落点、SHA、计划的镜像 digest 和完整测试结果。

```yaml
name: Lake Linux runner parity
on: workflow_dispatch
permissions:
  contents: read
jobs:
  check:
    runs-on: linux-ci
    steps:
      - uses: actions/checkout@v4
      - run: |
          test "$(git rev-parse HEAD)" = "$GITHUB_SHA"
          test "$(uname -m)" = x86_64
          python --version
          go version
      - run: uv sync --frozen
      - run: uv run pytest -q -m "not integration"
      - run: cd clients/go && go test ./...
```

Windows 发布试点沿用 `steam-admin-web` 的现有发布 workflow 路径和 `admin-web` 的自动部署绑定。把发布 job 路由到 `linux-amd64-wsl2`，保留 checkout、所有原检查和 `forgelet/build@v1` 输入。保持 `external_builds` 的仓库、workflow 路径、`refs/heads/main` 和目标镜像一致，平台为 `linux/amd64`。用 WSL2 专用账号登录 Zot，凭据仅授权该应用镜像路径。经一次真实 main push 触发，核对 job 落在 Windows 设备、Zot 中的 OCI config 为 `linux/amd64`、Flux Ready 的 GitOps revision 和 Deployment 使用同一 digest、服务 `/healthz` 返回 200。手动任务可先验证构建和推送，自动部署绑定由 push 触发。回滚按 [现有 Admin Web 操作](#steam-admin-web-日常发布与回滚)。

### 设备上的仓库 secrets

仓库的执行范围和密钥权限可以在 **Runners → 仓库策略 → 配置策略** 编辑，无需修改 ConfigMap 或重启。部署配置中的 `runner_secrets` 继续提供默认值。

```yaml
runner_secrets:
  - owner/project
```

仅给可信的个人设备开放。桌面进程可能读取该账号可访问的文件并访问网络，日志脱敏不能防止恶意代码主动外传。修改权限不能收回已发放的凭据。

### Web 管理 Runner

在 `/runners` 核对主机名与配对码，批准后到“设备管理”检查后端和最近上报的执行环境。设备名可能沿用旧名称。例如，名称含 `wslc` 的 Windows 设备可能实际使用 WSL2。空闲设备最近 30 秒内联系过控制面即可显示在线，调度还要求有效的空闲轮询及相应的执行能力。

**检查任务为什么能运行或被排除**

1. 打开“调度预览”，选设备、工作流的 `runs-on`、触发方式和任务需要的权限。按仓库搜索或点击“可运行”“暂不可用”“不匹配”筛选。检查具体原因及所选环境能否转到集群。预览不会运行工作流，也不保证设备最终获分配或步骤能通过。未手动选择执行环境时，默认采用所选设备最近上报的兼容环境（例如 Mac 的 `macos-arm64`、Windows 的 `linux-amd64-wsl2`）；没有可用设备或设备未上报兼容环境时才回退到 `ubuntu-latest`。
2. 打开“近期任务”，对比实际执行位置和当前设备的判断。最近 100 次运行按相同条件去重，最多展示 100 条。点击刷新重新检查，点击任务名查看原运行。当前状态无法还原当时的设备负载。
3. 需要修改时，在“仓库策略”或预览结果里选择“配置策略”。修改作用于该仓库所有匹配设备，包括未来符合条件的设备。侧栏按最近上报的环境和标签估算范围，含离线设备。

| 界面选择 | 对 Runner 的影响 | API 模式 |
|---|---|---|
| 使用系统默认 | 删除覆盖。列入 `runner_secrets` 的仓库可用所有兼容环境和任务引用的凭据。其余仓库只允许无需密钥或包写权限的原生任务，完整 act 任务使用集群 | `inherit` |
| 仅在集群执行 | 支持集群的任务使用 Pod，必须由专用 Runner 执行的任务被拒绝 | `pod` |
| 自定义 Runner 策略，关闭密钥与包发布 | 可在选择的环境运行普通构建和测试，含完整 act。仍可能提供只读源码、已授权的依赖仓库和工具镜像拉取凭据 | `limited` |
| 自定义 Runner 策略，开启密钥与包发布 | 匹配设备可以使用工作流引用的密钥和已授权的包写入凭据。不会自动创建凭据或替代 GitHub App、Packages 和构建授权 | `trusted` |

选择“指定环境”时，工作流须命中其中一项。选择“按标签筛选”时，设备须具备全部指定标签。两项各最多 16 个值，开启筛选后至少选择一个。要取消限制，请明确选择“所有兼容环境”或“所有兼容设备”。点“核对变更”对比变更前后，再点“确认保存”。授予密钥权限或恢复允许密钥的系统默认均须确认信任范围。保存后会影响任务分配、续租和凭据请求，不能撤回已发出的凭据。遇到版本冲突，请重新打开并比对最新配置。

**为普通 Ubuntu 测试限定 Windows 设备**

在“设备管理 → 编辑标签”给已核实硬件的设备添加 `windows-lab` 和 `avx2`，先检查哪些仓库会新增或失去标签匹配。标签长 1–64 个字符，以小写字母或数字开头，可含小写字母、数字、点和连字符。重新配对同名设备会清空标签。然后在该仓库的“自定义 Runner 策略”中指定 `ubuntu-latest`，按这两个标签筛选，保持密钥与包发布关闭。别忘了检查该仓库是否还需要其他执行环境。

设备标签不能验证 CPU 或替代 `runs-on`，也不限制集群节点。没有可用设备时，支持回退的任务仍可转到 Pod。需要 AVX2 的 Pod 须另行安排兼容节点和容量。PR 与 Git 标签推送不使用设备。显式原生任务无可用设备时可等待或由管理员取消。

“暂停调度”会阻止分配新任务。取消任务请在运行详情操作。轮换凭据前等待任务结束，恢复旧备份后重新核对策略、标签和设备凭据。回退到不支持策略的版本前，应先确保旧 YAML 与设备状态不会意外扩大授权。

管理 API 与页面使用相同的管理员认证。先读取 `GET /api/runners` 的 `tag_version` 和 `GET /api/runner-routing?runner=DEVICE&profile=ubuntu-latest&event=push&secrets=false&recent=1` 的管理版本。返回的 `environments` 列出环境名称、是否使用 act 和是否支持回退到集群。事件参数还支持 `workflow_dispatch`、`pull_request` 和 `tag`。写入示例如下，使用实际读取的版本替换示例值。

```http
PUT /api/runners/DEVICE/tags
Content-Type: application/json

{"version":"TAG_VERSION","tags":["windows-lab","avx2"]}

PUT /api/runner-policy
Content-Type: application/json

{"version":38,"repository":"owner/project","policy":{"mode":"limited","profiles":["ubuntu-latest"],"tags":["windows-lab","avx2"]}}
```

`mode` 可取 `inherit`、`pod`、`limited`、`trusted`。选择 `trusted` 或恢复到允许密钥的默认值时，请求顶层需要 `confirm_trust: true`。版本冲突返回 409，刷新核对后再提交。保存会影响后续领取、续租和凭据读取。已创建的纯 Pod 计划不会转到桌面。不要在普通 `PUT /api/management` 中改写 Runner 授权。

### steam-admin-web 日常发布与回滚

主分支 push 使用 `.github/workflows/image-mac.yml`，`runs-on` 为共享 macOS 队列标签 `macos-arm64`。控制面 `external_builds` 须为来源仓库 `shitamachi/steam-admin-web`、该 workflow 和 `refs/heads/main` 配置 `image: zot.k.mygo.rocks/forgelet/apps/steam-admin-web` 及 `platform: linux/amd64`。本机通过用户 LaunchAgent `dev.forgelet.runner-worker` 常驻运行安装版 `forgelet-runner`（保留原设备凭据、`forgelet-admin-web-mac` builder 和有权推送该镜像路径的专用 Docker 配置）；worker 环境须包含 `/usr/local/bin` 以便探测 `docker buildx` 平台，builder 启动后配置 Docker Hub 镜像 `docker.m.daocloud.io` 并保持运行。若控制台暂停了该设备，从“设备管理”恢复调度。轮换凭据后，将新凭据写入原私有文件并保持 `0600`，然后重启 worker。

合并或推送到 `main` 后，在 Forgelet 的运行记录中查看「Mac daily release」。Mac 在镜像构建阶段执行类型检查、单测、前端构建和生成文件一致性检查。Forgelet 核验 Zot digest 后创建 GitOps 提交。发布页显示「已部署」后，核对 Flux revision 和 `https://steam-admin.k.mygo.rocks/`。Mac 离线时，已触发的任务留在队列。PR 检查沿用 `ci.yml`，版本标签和手动构建沿用 `image.yml`。

```sh
kubectl -n flux-system get kustomization forgelet-admin-web
kubectl -n steam rollout status deployment/steam-admin-web
kubectl -n steam get deployment steam-admin-web -o jsonpath='{.spec.template.spec.containers[0].image}{"\n"}'
curl -fsS https://steam-admin.k.mygo.rocks/healthz
```

回滚服务镜像时，先停用 `.github/workflows/image-mac.yml` 的触发并处理该工作流中仍在排队或执行的运行，确认没有同目标的发布仍在推进。打开 **发布** 中当前 `admin-web` 的部署记录，核对「上一 digest」，再点「回滚到上一版本」。Forgelet 创建新的 GitOps 提交。等待该回滚记录显示「已部署」，确认 `forgelet-admin-web` 已应用回滚 revision，并核对 `steam/steam-admin-web` 的镜像、就绪副本与站点 HTTP。若页面报告冲突，先打开最新发布记录，核对其 digest 与当前 GitOps HEAD 后再选择回滚。

若需要恢复由集群构建的主分支发布，在 Forgelet 停用 `.github/workflows/image-mac.yml` 并处理该工作流中仍在排队或执行的运行，再把 `admin-web` 的自动部署来源改回 `.github/workflows/image.yml` 的 `build-push`。在业务仓库用 `git restore --source=94f9fc6 -- .github/workflows/ci.yml .github/workflows/image.yml` 恢复原触发配置，提交并推送到 `main`。该 push 由集群 workflow 构建并提交 GitOps。仅需恢复服务时，优先按上一 digest 回滚。

## Windows 桌面 Runner（WSLC / WSL2）

Windows 设备不直接在 Windows 账户执行 job：桌面端把每次 attempt 交给 Linux 环境执行，执行器完成领取后的 checkout、步骤、日志和产物。有两种后端，在应用「执行后端」中切换：

- **WSLC 容器**（默认）：调用 `wslc.exe`，每次 attempt 启动一个干净容器，环境由镜像固定。要求 WSL 2.9.3+。
- **WSL2 发行版**：在已安装的 WSL2 发行版里原生运行，直接使用该发行版自己的 Docker（`docker`、`docker buildx`）、语言运行时和工具链，适合构建镜像或需要容器的任务。要求该发行版已安装并能启动。

两种后端都要求 Windows 10 1809+ 或 Windows 11、到控制面的私网 HTTPS；构建机另需 Go 1.27+ 和 Rust（MSVC 工具链及 Windows SDK 资源编译器）。

在 Windows 构建机生成应用和 Linux 执行镜像：

```powershell
pwsh -File desktop/windows/package.ps1
```

产物是单个 `dist\Forgelet Runner.exe`（Windows 执行器与 WSL2 用的 Linux 执行器都由构建脚本编译并内嵌，首次启动写入 `%LOCALAPPDATA%\io.forgelet.runner\bin`，无需安装其他文件），同目录的 `SHA256SUMS.txt` 可用于校验；若未加 `-SkipImage`，还会用 `wslc build` 生成 `forgelet-runner-wslc:dev`。只重建执行镜像时可执行 `make runner-windows-image`；镜像来自 `desktop/windows/image/Dockerfile`，以非 root 用户运行，内含 bash、git、CA 和常用解压工具。

Windows 应用图标由 `build.rs` 通过构建期依赖 `winresource` 写入 exe 的图标组资源 `1`，供 NSH 窗口、任务栏及 Explorer 使用，无需旁置图标文件。`desktop/windows/assets/runner.ico` 包含 16–256 像素的九档图像，沿用 macOS 的 F 与状态点标记；修改图标后可用 `pwsh -File desktop/windows/icon.ps1` 重新生成。此依赖仅在构建时调用 Windows SDK 资源编译器，不增加常驻组件。

把镜像推送到 Windows 设备可拉取的 registry，并固定 digest：

```powershell
wslc login zot.k.mygo.rocks -u <用户> --password-stdin
wslc push zot.k.mygo.rocks/forgelet/runner-wslc:20261109
wslc inspect --type image zot.k.mygo.rocks/forgelet/runner-wslc:20261109
```

基础镜像为 `node:24-bookworm`（已含 git、bash、curl 与构建工具），以非 root 的 `node` 用户在 `/workspace` 运行；需要其他工具链时在 `desktop/windows/image/Dockerfile` 中扩展。2026-11-09 的 homelab 验收使用 `zot.k.mygo.rocks/forgelet/runner-wslc@sha256:92be4aa92d382007d205bf835c6994dd7adfa65375d3eccff6b44dc199a1dbfa` 完成了 `steam-admin-web` 的 `npm ci`/类型检查/单测。

设备接入与 macOS 相同：打开应用填控制面地址，选择执行后端并填好对应设置，点「开始」，在 Web 的 **Runners → 等待批准** 批准配对码；工作流分别使用 `runs-on: linux-amd64-wslc` 或 `runs-on: linux-amd64-wsl2`。控制面只把这些内建标签的 job 发给 Windows 设备，`macos-arm64` 与可移植标签的路由保持不变。切换后端即改变设备自报的标签：同一台机器不会同时占用两个队列。

WSL2 后端的接入方式：应用用 `wsl --list --quiet` 校验发行版（留空表示默认发行版），通过 `wsl --distribution … --exec` 读取 `$HOME`，把内嵌的 Linux 执行器以流的方式写到 `<home>/.local/share/forgelet/forgelet-runner`（同尺寸则复用），之后每次 attempt 都在该发行版内启动，控制面地址、租约和日志仍走同一条 stdin/stdout 协议。任务的工作目录是发行版内的临时目录，运行结束即删除。

Docker：执行器会给每个 job 单独的 `HOME`，发行版的 Docker context 不会被继承，因此服务端在启动时读取一次 `docker context inspect` 的 endpoint 并作为 `DOCKER_HOST` 传给执行器；rootless Docker（`unix:///run/user/<uid>/docker.sock`）和 rootful Docker 都适用。发行版内没装 Docker 时后端照常工作，只是 job 里没有 `docker` 命令。

应用把控制面地址、执行后端与各自设置保存在自己管理的 `%APPDATA%\io.forgelet.runner\settings.json`，配对成功后执行器把凭据写进 `%LOCALAPPDATA%\io.forgelet.runner\credential`；两者都不需要手工编辑。私网 CA 仍可用可选的 `ca_file` 指定 PEM：桌面进程用它作为信任根，同一 PEM 也经容器 stdin 传入并在容器内设置 `SSL_CERT_FILE`。注意 Go 在设置 `SSL_CERT_FILE` 后不再合并系统根证书，该文件需要包含控制面的完整信任链。

如果 `url` 只在 Windows 本机可解析（例如本地端口转发），用可选的 `control_url` 指定容器内可解析的同一控制面地址；未配置时容器沿用 `url`。两个地址都应由同一证书覆盖。Windows 上 `host.wslc.internal` 是容器访问宿主的名称，宿主机一侧不能直接用它连接本机监听端口。

边界与排查：

- WSLC 容器内是 Linux 环境和镜像自带工具；需要 Docker API 或 Buildx 的 job 请切到 WSL2 后端（或继续用集群、Mac Runner）。WSL2 后端使用发行版自己的 Docker，可在 job 中 `docker build`、`docker buildx build` 和 `docker run`。
- 点击停止、关闭窗口或退出应用会先关闭执行器 stdin，按原有有界流程取消；WSLC 超过宽限期再 `wslc stop`，WSL2 则先关闭 stdin、再按需结束 `wsl.exe` 子进程。进程被强退后，WSLC 下次启动按 `forgelet.owner` 标签清理遗留容器。
- 容器会话的资源上限、磁盘位置和空闲关停由 `%LOCALAPPDATA%\wslc\settings.yaml` 管理（`wslc settings`），默认空闲 30 秒关停会话。修改 `session.*` 后先用 `wslc system session terminate` 结束当前会话。
- 睡眠或断网超过租期时，控制面把 attempt 记为 `interrupted`；恢复后显式重跑，不会把同一 attempt 重放到其他设备。

### Runners 页面与空闲设备分配

Runners 的“设备管理”按设备展示：空闲/运行中/离线/已暂停、最近在线、队列标签、设备自述（系统、执行后端与引擎版本、核数、内存）以及正在运行的任务标题、仓库和已运行时长。执行中的时长在页面本地每秒递增，列表每 5 秒刷新；离线设备保留最近一次的系统与内存信息，不显示瞬时负载。每行可预览调度、暂停或恢复调度、编辑标签，也可从三点菜单轮换凭据或移除设备。

设备在轮询时每 30 秒附带一次自述；采样只读少量系统计数，不启动子进程，也不会限制任务执行。多台空闲设备时，控制面优先让余量更多的设备（按负载/核数与内存压力计算，内存仅在已用超过 25% 后计入）执行任务。其余设备在那一轮直接返回，等对端忙碌或离线后再接手，最坏多等一个轮询周期。可用「暂停调度」停止向某台设备分配任务。

设备可以「移除」：凭据立即失效，历史运行记录保留；持有有效租约的设备要先等任务结束。配对码在 **等待批准** 面板中显示，10 分钟内有效，批准时可直接采用主机名或另取名。

## 镜像与安装文件

在构建机执行；镜像架构必须与目标节点相符。默认构建的是构建机架构，不会自动生成多架构镜像。

```sh
make images
docker save forgelet-server:dev forgelet-executor:dev -o /tmp/forgelet-images.tar
cp deploy/install.yaml deploy/install.local.yaml
```

把镜像归档复制到**每个可能调度到的 k3s 节点**，在各节点执行：

```sh
sudo k3s ctr images import /tmp/forgelet-images.tar
sudo k3s ctr images list
```

也可推送到已有 registry：`make images IMAGE_REGISTRY=ghcr.io/OWNER/forgelet IMAGE_TAG=YOUR_TAG`，
然后推送生成的 `ghcr.io/OWNER/forgelet-server:YOUR_TAG` 和 `.../forgelet-executor:YOUR_TAG`。
同步修改本地安装文件中的 server image 和 profile image；私有 registry 的节点拉取凭证需要自行配置。
同一 `dev` 标签配合 `IfNotPresent` 可能使用旧镜像，日常更新建议使用新标签或 digest。
镜像导入机制见 [k3s 文档](https://docs.k3s.io/add-ons/import-images)。

先检查 `kubectl config current-context`，下面的安装命令会修改该 context 对应的集群。
安装文件包含一个 namespace、两个 ServiceAccount、Pod 操作 Role、TokenReview 权限、10 GiB PVC、
单副本 Recreate Deployment 和 ClusterIP Service；需要默认 StorageClass，不创建 Ingress。

## TLS 与凭证

安装清单默认 `admin_access: session`：首次启动初始化 admin，先用初始密码登录，再在账号页面关联 GitHub。完整配置见本页“管理员与 GitHub 登录”。显式 open 继续作为开发/已有内网部署的兼容模式。
管理入口面向自己的内网/VPN；公网 Ingress 仍只转发 `/webhooks/github`。session/open 模式的管理写请求需要 `Content-Type: application/json`，浏览器必须同源。旧 token 模式需要显式 Bearer；只读 Basic 不能授权写入。
反向代理应保留 Host，`public_url` 填入实际内部管理域名（用于同源判断和 Checks 详情链接）。
已有部署省略此项时仍使用 token 模式；正式 Web 可显式切换 session 并配置正确 public_url，初次启动再初始化 admin。
需要继续 token API 的部署可设 `admin_access: token`，保留至少 16 字符的 `FORGELET_ADMIN_TOKEN`；前端不提供 token 输入；账号登录使用 session 模式。

默认内部地址为 `https://forgelet.forgelet.svc:8443`。以下生成内部 CA 和包含 Service DNS 的服务证书，
还包含 localhost/127.0.0.1，方便安全地使用 port-forward。已有内部 PKI 时可使用其签发的证书替换。

```sh
umask 077
FORGELET_SECRETS_DIR="$HOME/.config/forgelet"
mkdir -p "$FORGELET_SECRETS_DIR"
cat > "$FORGELET_SECRETS_DIR/ca.cnf" <<'EOF'
[req]
distinguished_name=dn
x509_extensions=ca
prompt=no
[dn]
CN=forgelet internal CA
[ca]
basicConstraints=critical,CA:TRUE
keyUsage=critical,keyCertSign,cRLSign
subjectKeyIdentifier=hash
EOF
openssl req -x509 -newkey rsa:2048 -nodes -days 3650 \
  -config "$FORGELET_SECRETS_DIR/ca.cnf" \
  -keyout "$FORGELET_SECRETS_DIR/ca.key" -out "$FORGELET_SECRETS_DIR/ca.crt"
openssl req -new -newkey rsa:2048 -nodes -subj '/CN=forgelet.forgelet.svc' \
  -keyout "$FORGELET_SECRETS_DIR/tls.key" -out "$FORGELET_SECRETS_DIR/tls.csr"
cat > "$FORGELET_SECRETS_DIR/server.ext" <<'EOF'
basicConstraints=critical,CA:FALSE
keyUsage=critical,digitalSignature,keyEncipherment
extendedKeyUsage=serverAuth
subjectAltName=DNS:forgelet,DNS:forgelet.forgelet,DNS:forgelet.forgelet.svc,DNS:forgelet.forgelet.svc.cluster.local,DNS:localhost,IP:127.0.0.1
EOF
openssl x509 -req -in "$FORGELET_SECRETS_DIR/tls.csr" \
  -CA "$FORGELET_SECRETS_DIR/ca.crt" -CAkey "$FORGELET_SECRETS_DIR/ca.key" \
  -CAcreateserial -days 365 -extfile "$FORGELET_SECRETS_DIR/server.ext" \
  -out "$FORGELET_SECRETS_DIR/tls.crt"
openssl rand -hex 32 | tr -d '\n' > "$FORGELET_SECRETS_DIR/webhook-secret"

kubectl create namespace forgelet --dry-run=client -o yaml | kubectl apply -f -
kubectl -n forgelet create secret tls forgelet-api-tls \
  --cert="$FORGELET_SECRETS_DIR/tls.crt" --key="$FORGELET_SECRETS_DIR/tls.key" \
  --dry-run=client -o yaml | kubectl apply -f -
kubectl -n forgelet create secret generic forgelet-api-ca \
  --from-file=ca.crt="$FORGELET_SECRETS_DIR/ca.crt" \
  --dry-run=client -o yaml | kubectl apply -f -
kubectl -n forgelet create secret generic forgelet-auth \
  --from-file=webhook-secret="$FORGELET_SECRETS_DIR/webhook-secret" \
  --dry-run=client -o yaml | kubectl apply -f -
```

保管 CA 私钥和 token 文件，不放进 Git。已有部署不要再次运行随机 token 生成命令，除非正在进行密钥轮换。
更换 namespace/Service DNS 时同步修改 SAN、`internal_url` 和清单；证书到期前替换 Secret 并重启控制面。
`runtime_ca_secret: forgelet-api-ca` 把 `ca.crt` 挂载到执行 Pod，执行器验证内部 HTTPS。
`tls_cert_file` 和 `tls_key_file` 必须同时配置；HTTP 仅在显式设置 `allow_insecure_runtime: true` 时允许。

## 配置与 GitHub App

编辑 `deploy/install.local.yaml` 中 ConfigMap 的 `forgelet.yaml`：

| 配置 | 设置 |
|---|---|
| `repositories` | 允许执行的 `owner/repo`，大小写与 GitHub payload 一致 |
| `profiles.homelab.control_plane_timeout` | 临时控制面中断容忍窗口，例如 `5m`；默认 5 分钟，最大 1 小时 |
| `profiles.homelab.image` | 已导入或可以拉取的执行镜像；workflow 使用 `runs-on: homelab` |
| `max_parallel` | 默认 4，按集群余量调整；starting/running 都占额度 |
| `runner_secrets` | 设备使用仓库密钥和完整 act 的默认授权列表，默认空。后台仓库策略可覆盖 |
| `public_url` | 用户打开 Checks 详情时访问的地址；token/open 可省略，此时 Checks 不带详情链接；session 必填 |
| `internal_url` / TLS / CA | 与上节 Service 和证书一致 |
| `github_app_id` / `github_app_key_file` | 手动模式都设为 `''`；接 GitHub 时同时填写 |
| `secret_key_file` | 不启用 secrets 时留空；启用后填 `/encryption/key`，密钥只挂 server |

配置只接受一个 YAML 文档和已知字段。单控制面、单数据目录；不要增加 Deployment 副本数。

接入 GitHub 时：

1. 注册 GitHub App，仓库权限选择 **Contents: Read-only、Checks: Read & write**，保留自动授予的
   Metadata 读取权限；订阅 **Push**。需要 PR 时增加 **Pull requests: Read-only** 并订阅 **Pull request**，只安装到可信仓库。
2. Webhook URL 为 `https://你的公开域名/webhooks/github`，Secret 使用上面 `webhook-secret` 文件的值。
   公开入口需要 GitHub 信任的 TLS 证书；内部 CA 证书不直接作为公网证书。使用现有反向代理接入，
   代理回源到 HTTPS Service 时信任内部 CA。外部通常只开放 webhook，管理界面/API 通过内网或 VPN 访问。
3. 下载 App RSA private key，然后创建 Secret：

```sh
kubectl -n forgelet create secret generic forgelet-github \
  --from-file=private-key.pem=/你的安全路径/github-app-private-key.pem \
  --dry-run=client -o yaml | kubectl apply -f -
```


在配置中写入数值 App ID，例如 `github_app_id: '123456'`，并设置
`github_app_key_file: /github/private-key.pem`。App ID 与 installation ID 是不同的值：
Webhook 自动取得 installation ID，手动调用需要该仓库的 installation ID 才能使用私有 checkout 和回写 Checks。
forgelet 使用短期安装 token，给执行器的 clone token 限定单个仓库、Contents 只读。

被 forgelet 接管的 workflow 应在 GitHub 原生 Actions 中禁用；不要先双跑再假设系统会自动去重。
当前接收 push 与同仓库 PR，fork PR 忽略；PR 必须提供可用 merge SHA，详见兼容文档。
[GitHub PR webhook 权限](https://docs.github.com/en/webhooks/webhook-events-and-payloads#pull_request)。
参考 [注册 GitHub App](https://docs.github.com/en/apps/creating-github-apps/registering-a-github-app/registering-a-github-app)
和 [Checks API 权限](https://docs.github.com/en/rest/checks/runs)。

应用配置并等待启动：

```sh
kubectl apply -f deploy/install.local.yaml
kubectl -n forgelet rollout status deployment/forgelet --timeout=180s
kubectl -n forgelet logs deployment/forgelet
```

基础设施配置文件不是热加载；修改并 apply 后运行 `kubectl -n forgelet rollout restart deployment/forgelet`。
执行 Pod 的 SA 没有 Kubernetes API 权限；当前只运行可信代码，安装文件尚不包含 NetworkPolicy。
使用公开 Actions/工具链需允许 executor 访问 codeload.github.com、GitHub release 下载和工具供应商下载域名；不会自动转发 clone token。

## 页面管理仓库、workflow 与发布目标

session 模式登录后可打开 `/connections`、`/workflows`、`/targets`；已有 open 模式仍可直接打开。这些操作即时生效，无需修改 ConfigMap 或重启。

1. **仓库接入**。已有 GitHub 连接时，在「添加仓库」中搜索并启用仓库，按提示完成 App 授权。使用「手动登记（高级）」时填写 `owner/repository` 和 installation ID。纯手动 shell 可用 0。仓库行的管理菜单可检查接入、查看该仓库的运行记录或管理变量与密钥。
2. **工作流**。登记仓库与 `.github/workflows/*.yml` 或 `.yaml` 路径。默认按事件 SHA 读取 Git 文件。选择「在 Forgelet 中保存 YAML」可独立编辑，也可先用固定 SHA 导入文件。保存不会修改 Git。删除仓库最后一条工作流规则后，会恢复从 Git 自动发现。要阻止执行请停用规则。点击「运行」填写固定 SHA、ref、事件和参数。
3. **发布目标**。依次填写构建来源、GitOps 交付、镜像映射、集群与应用。来源分支使用完整引用（例如 `refs/heads/main`），GitOps 分支使用短名称（例如 `main`）。必须已配置 GitHub App、Flux controller 和必要 RBAC。默认由工作流中的 forgelet/deploy 请求使用目标。勾选「工作流成功后自动发布」时填写工作流路径、镜像任务 ID 和原生执行环境。只匹配指定仓库、分支和路径的后续 push，保存操作本身不发布。
4. **变量与密钥**。在 `/repositories` 先核对仓库，再按名称搜索。复制按钮生成 `${{ vars.NAME }}` 或 `${{ secrets.NAME }}` 工作流表达式。后台只返回密钥名称，替换值后无法回看。

自动发布目标的 `on_success` 配置例如：

```yaml
on_success:
  workflow_path: .github/workflows/check.yml
  job: image
  profile: homelab
```

镜像任务必须是单个非 matrix 任务，且只有一个 docker/build-push-action 或 forgelet/build 步骤。
控制面从该步骤输出声明 digest，追加等待所有原始任务成功的原生发布任务；原 workflow 文件不修改。
PR、workflow_dispatch、其他分支/文件不会自动追加；已有计划和重跑保留原图，不追溯应用新绑定。
发布任务成功表示投递意图已持久化，实际部署结果仍需查看 Flux revision、Deployment 健康和发布状态。

首次打开显示安装文件的初始配置，**第一次保存后 repositories/workflows/targets 以 SQLite 为准**，覆盖这三项的安装文件默认值；其他设置仍来自安装文件。
修改失败不会应用部分配置。若有其他页面先保存，当前保存返回 409，保留未提交表单；关闭表单并点“重新加载”后再编辑。
每仓库没有 workflow 登记规则时继续发现 Git 文件；登记后只执行启用的路径，全部停用时不执行该仓库 workflow。
移除仓库会同时移除其 workflow/target 登记；历史和 vars/secrets 保留。删除 target 后，运行中任务若尚未请求投递，该请求将失败；已创建发布记录不改变。

管理 API 可通过同源 JSON 客户端使用：`GET /api/management` 读取当前完整文档，修改后以原 version `PUT /api/management`；成功返回递增 version。不要把安装文件中的密钥或 token 写入该文档。
数据库备份包括这些设置，跨环境恢复前核对安装授权和目标资源；完整验证结果见 status。

## 手动运行、查看与取消

先在单独终端保持端口转发：

```sh
kubectl -n forgelet port-forward service/forgelet 8443:8443
```

另一个终端准备 curl 包装函数和示例工作流（需要 jq）。`FORGELET_SHA` 应是目标仓库的完整 commit SHA，
`example/project` 必须在 allowlist 中。本例不 checkout，便于先验证执行链路：

```sh
FORGELET_SECRETS_DIR="$HOME/.config/forgelet"
FORGELET_WORK_DIR="$(mktemp -d)"
FORGELET_SHA="$(git rev-parse HEAD)"
forgelet_api() {
  curl --fail-with-body --silent --show-error \
    --cacert "$FORGELET_SECRETS_DIR/ca.crt" \
    -H 'Content-Type: application/json' "$@"
}
cat > "$FORGELET_WORK_DIR/smoke.yml" <<'EOF'
on: push
jobs:
  smoke:
    runs-on: homelab
    steps:
      - id: first
        run: |
          echo hello > greeting.txt
          echo answer=42 >> "$GITHUB_OUTPUT"
      - run: |
          cat greeting.txt
          test '${{ steps.first.outputs.answer }}' = 42
EOF
jq -n --arg sha "$FORGELET_SHA" --rawfile workflow "$FORGELET_WORK_DIR/smoke.yml" \
  '{repository:"example/project",sha:$sha,ref:"refs/heads/main",workflow:$workflow}' |
  forgelet_api -X POST https://localhost:8443/api/runs \
    -H 'Content-Type: application/json' --data-binary @- > "$FORGELET_WORK_DIR/run.json"
FORGELET_RUN_ID="$(jq -r .id "$FORGELET_WORK_DIR/run.json")"
FORGELET_JOB_ID="$(jq -r '.jobs[0].id' "$FORGELET_WORK_DIR/run.json")"

forgelet_api https://localhost:8443/api/runs
forgelet_api "https://localhost:8443/api/runs/$FORGELET_RUN_ID"
forgelet_api "https://localhost:8443/api/jobs/$FORGELET_JOB_ID/logs?after=0"
forgelet_api -N -H 'Accept: text/event-stream' "https://localhost:8443/api/jobs/$FORGELET_JOB_ID/logs?after=0"
forgelet_api -X POST "https://localhost:8443/api/runs/$FORGELET_RUN_ID/cancel"
forgelet_api -X POST "https://localhost:8443/api/runs/$FORGELET_RUN_ID/rerun"
```

重跑只接受终态 run，重新检查仓库启用状态、当前 profile/BuildKit 能力，创建新 run/job ID 并保留固定 SHA。GET /api/runs 为轻量列表，省略执行 payload、steps、变量和详细结果；完整计划与结果通过 GET /api/runs/{id} 获取。日志 JSON 每页最多 256 条，下一页的 `after`
使用上页最后的 `seq`；SSE 也支持该游标。Web 工作台在 `/`，运行详情在 `/runs/<id>`，支持操作与完整日志。
`GET /api/jobs/<id>/logs/download` 下载全部日志，日志过期返回 410。`GET /api/events` 查看 webhook/编译诊断。
以上 curl 示例用于 open 模式；旧 token 模式另加 `Authorization: Bearer <token>`。
私有仓库的手动请求需再填写 `installation_id`；不提供时不会回写 Checks。

## 查询历史与管理项目

- **运行记录**。输入运行 ID、工作流名称、路径、仓库、分支或提交，结合仓库、状态与创建时间筛选。点击「异常」会同时查找失败、超时和中断。工作台的统计覆盖最近 100 次运行，运行记录页覆盖所有仍保留的运行。
- **发布管理**。在「发布记录」按目标、状态和时间查询。选「需要处理」可集中查看冲突与健康异常，选「等待合并」可找到待合并的 GitOps 请求。点击运行编号回看来源，点击详情查看部署进度。在「发布目标」按构建仓库、触发方式和交付方式筛选，核对镜像与集群应用，展开查看 GitOps 分支、文件和 Flux 同步对象。目标上的「发布记录」直接带入该目标。
- **仓库与工作流**。在「仓库接入」按账号、CI 状态或授权状态查找项目。「添加仓库」弹窗支持按账号、接入情况、公开或私有筛选。只滚动候选列表，底部可以翻页或跳页。选择仓库后返回列表会保留筛选和页码。点击仓库行的工作流链接会带入当前项目。自动发现的仓库只显示一行，点击「检查与运行」检查默认分支。添加第一条规则后，只有显式登记且启用的文件会参与触发。
- **翻页**。结果区上方可快速翻页，底部可以输入页码按回车，或选择每页 10、20、50、100 条。列表默认 20 条，添加仓库默认 10 条。修改筛选后回到第一页。主列表的条件和页码保存在 URL 内，刷新或从详情返回时可以继续浏览。

### 分页查询 API

```sh
forgelet_api 'https://localhost:8443/api/runs?page=1&size=20&state=issues&days=7'
forgelet_api 'https://localhost:8443/api/deployments?page=1&size=20&target=homelab'
```

`page` 从 1 开始，`size` 默认 20，最大 100。响应包含 `items`、`total`、`page`、`size`、`until` 和 `choices`（保留记录中的仓库或目标，包含已移除的项目）。超过末页时返回最后一页。继续翻页应将首次响应中的 `until` 按 URL 参数编码后带回，它固定记录创建时间的上界，不冻结运行状态。清理历史后总数仍可变化。

Web 的「手动运行」在配置 GitHub App 后会从所选仓库读取分支列表、当前 ref 的最近提交（带日期）以及该提交 `.github/workflows/` 下的 YAML：选择分支后自动载入最新提交，选择提交后载入工作流列表，选择工作流后将其源码放入编辑区（仍可修改后运行）。触发类型会按工作流 `on:` 声明和当前 ref 的 push 过滤条件自动选择 `workflow_dispatch` 或 `push`；没有匹配的手动事件时页面显示提示并暂时禁用创建，可切换分支/工作流或修改 YAML 后继续。默认优先选择支持 `workflow_dispatch` 的工作流。「填入最近一次运行的提交」按所选仓库的最新运行记录填入 SHA、ref 与工作流路径，即使该提交已不在当前分支的近期提交中也会按 SHA 补齐日期。读取失败或未配置 GitHub App 时保留手动输入 ref、完整 SHA、路径与 YAML。

通用参数包括 `q`（关键词）、`state`（具体状态或 `active`、`issues`）、`repo`（来源仓库全名）、`days`（最近 1 到 3650 天）。运行可用 `workflow` 指定完整相对路径。发布可用 `target` 或 `run_id` 精确筛选。不带 `page` 时沿用旧的列表响应和最近 100 条上限，筛选需要带上 `page`。保留期外已清理的记录无法检索。

## 查看步骤与日志

1. 在「工作台」点击「失败、超时或中断」，进入「运行记录」后点「查看异常任务」。多任务运行会优先展示指定任务，其次是异常任务、运行中任务。若工作流根本没有启动，先通过「查看事件」进入「系统」的事件诊断。
2. 左侧「执行步骤」列出状态和耗时。选择步骤只看对应日志，选择「全部日志」恢复完整范围。复制地址栏中的 `/runs/<id>?job=<job-id>&step=<step-id>` 可以分享该步骤。点击步骤提示会切换到关联步骤，有唯一匹配的日志时直接定位到该行。
3. 右侧按执行顺序分组。用「错误与警告」和关键词缩小范围，点筛选后的行号返回前后文。行号沿用完整日志编号。文本识别可能有遗漏，请同时查看步骤状态和任务结论。
4. 「精简显示」隐藏空行并简化执行器标记。关闭它可检查空行和原始标记。复制本页会包含该页已折叠的行。「下载完整日志」不受步骤、搜索和分页影响。实时查看时向上滚动暂停跟随，点击「跟随输出」回到最新位置。

## 仓库 secrets、vars 与 manual inputs

启用 secrets 时生成一次 32 bytes **原始二进制**密钥，单独安全备份；已有部署不要覆盖原密钥：

```sh
openssl rand 32 > "$FORGELET_SECRETS_DIR/encryption-key"
kubectl -n forgelet create secret generic forgelet-encryption \
  --from-file=key="$FORGELET_SECRETS_DIR/encryption-key" \
  --dry-run=client -o yaml | kubectl apply -f -
```

安装清单已有 optional Secret volume；将 `secret_key_file` 改为 `/encryption/key` 后 apply 并重启 server。
不配置密钥时 vars 可用，secrets 写入返回 503。换一个随机密钥不能解密已有数据；当前没有在线轮换 API。

```sh
# Secret 文件中只放该值，避免把凭证写入 shell 历史。
jq -n --rawfile value /你的安全路径/deploy-token '{value:$value}' |
  forgelet_api -X PUT https://localhost:8443/api/repositories/example/project/secrets/DEPLOY_TOKEN \
    -H 'Content-Type: application/json' --data-binary @-
forgelet_api -X PUT https://localhost:8443/api/repositories/example/project/vars/TARGET \
  -H 'Content-Type: application/json' --data '{"value":"homelab"}'
forgelet_api https://localhost:8443/api/repositories/example/project/secrets
forgelet_api https://localhost:8443/api/repositories/example/project/vars
# 删除指定项使用 DELETE /api/repositories/example/project/{secrets|vars}/NAME。
```

Secret 列表仅返回 names；vars 返回明文值。每类每仓库最多 100 项，secret 最多 4 KiB、var 最多 16 KiB。
在 workflow 中通过 `${{ secrets.DEPLOY_TOKEN }}`、`${{ vars.TARGET }}` 引用；secrets 不可直接用于 if，
需要条件时先放入 step env。不要把明文凭证直接写进 workflow 或 inputs，后两者会保存在历史中。

声明 `on: workflow_dispatch` 和 inputs 的 workflow 可用同一 POST `/api/runs` 提交：

```json
{
  "repository": "example/project",
  "sha": "目标仓库的40位commit SHA",
  "ref": "refs/heads/main",
  "event_name": "workflow_dispatch",
  "inputs": {"enabled": true, "count": 2, "target": "dev"},
  "workflow": "已声明上述inputs的workflow源码"
}
```

布尔和 number 必须使用 JSON 原生类型；未知 inputs 或不匹配的 choice 会拒绝。
`changed_files` 数组用于手动 push 的 path filters，需要提供完整变更列表。重跑保留 vars 快照，执行时读取最新 secrets。

## 备份与显式恢复

日志目前也在 SQLite 中，备份 API 生成包含事件、计划、记录、CD 投递和日志的一致性快照。
artifact/cache 在 `/data/blobs/`，不包含在这个数据库快照中；需要保留 artifact 时另做 PVC 文件备份，cache 可以重建。
ConfigMap、Kubernetes Secrets、secrets 加密主密钥和 CA 私钥另行备份；同 PVC 上的副本不能代替节点外备份。

```sh
forgelet_api -X POST https://localhost:8443/api/backup > "$FORGELET_WORK_DIR/backup.json"
FORGELET_BACKUP_FILE="$(jq -r .file "$FORGELET_WORK_DIR/backup.json")"
FORGELET_SERVER_POD="$(kubectl -n forgelet get pods -l app=forgelet -o jsonpath='{.items[0].metadata.name}')"
kubectl -n forgelet cp --no-preserve \
  "$FORGELET_SERVER_POD:/data/$FORGELET_BACKUP_FILE" "$FORGELET_WORK_DIR/$FORGELET_BACKUP_FILE"
```

把快照复制到自己的长期备份位置并核对校验值。备份带 `restore_required` 标记，直接作为数据库启动会被拒绝。
恢复时先停止旧控制面和旧执行 Pod；如果节点失联，应先隔离或停止那个节点，不能仅凭 API 对象已删除推断进程停止。
下面用维护 Pod 挂原 PVC，保留旧数据库后再替换：

```sh
kubectl -n forgelet scale deployment/forgelet --replicas=0
kubectl -n forgelet wait --for=delete pod -l app=forgelet --timeout=120s
kubectl -n forgelet delete pods -l forgelet.dev/job --wait=true
kubectl apply -f - <<'EOF'
apiVersion: v1
kind: Pod
metadata:
  name: forgelet-restore
  namespace: forgelet
spec:
  automountServiceAccountToken: false
  restartPolicy: Never
  securityContext: {runAsUser: 1000, runAsGroup: 1000, fsGroup: 1000}
  containers:
    - name: restore
      image: forgelet-server:dev
      imagePullPolicy: IfNotPresent
      command: [sleep, '3600']
      volumeMounts: [{name: data, mountPath: /data}]
  volumes:
    - name: data
      persistentVolumeClaim: {claimName: forgelet-data}
EOF
kubectl -n forgelet wait --for=condition=Ready pod/forgelet-restore --timeout=120s
kubectl -n forgelet cp --no-preserve \
  "$FORGELET_WORK_DIR/$FORGELET_BACKUP_FILE" forgelet-restore:/data/restore-candidate.db
kubectl -n forgelet exec forgelet-restore -- \
  /usr/local/bin/forgelet --prepare-restore /data/restore-candidate.db
kubectl -n forgelet exec forgelet-restore -- sh -ec '
  saved="/data/before-restore-$(date +%s)"
  mkdir "$saved"
  for suffix in "" "-wal" "-shm"; do
    if [ -f "/data/forgelet.db$suffix" ]; then mv "/data/forgelet.db$suffix" "$saved/"; fi
  done
  mv /data/restore-candidate.db /data/forgelet.db
'
kubectl -n forgelet delete pod forgelet-restore --wait=true
kubectl -n forgelet scale deployment/forgelet --replicas=1
kubectl -n forgelet rollout status deployment/forgelet --timeout=180s
```

维护 Pod 的 image 也应替换成当前使用的 server 镜像。`--prepare-restore` 不启动服务，它把快照中未完成的
job 标为 interrupted、隔离待处理事件及活跃 CD 投递，再解除恢复标记。已创建的远端 PR 不会自动关闭；核对 Git/Flux 后再发新投递。
确认外部副作用后再人工重跑；备份时间之后的数据
和去重记录可能丢失。运行中的数据库不要直接复制、替换或只恢复 `.db` 却保留旧 WAL。

## 历史、日志和备份保留

安装清单已设置自动清理，修改 ConfigMap 后重启 server 生效：

```yaml
retention:
  history: 720h   # 全部 job 完成满 30 天后清理 run/job/计划/结果
  logs: 168h      # 完成满 7 天后先清理日志
  events: 720h    # 已处理事件的原始 payload；delivery 身份仍保留
  backups: 168h   # 本程序在 data_dir 生成的备份快照
  interval: 10m
```

所有值都是正的 Go duration，例如 `24h`，不接受 `7d`；logs 不得大于 history。每次最多处理 100 个历史 run、
100 个日志 job、100 个事件和 100 个备份，后续周期继续。无需常驻额外清理服务，也不创建 CronJob。

```sh
forgelet_api -X POST https://localhost:8443/api/maintenance
```

该管理员接口立即运行同一策略，返回 `runs/jobs/logs/events/backups/blobs/deployments` 清理计数（logs 是日志块数）。
自动与手动清理都保护整个未完成 run、仍有 Pod 的 run；历史还会等待 GitHub Check 回写完成。
手动运行没有 installation ID 时不需要等待 GitHub。日志过期返回 HTTP 410 和 `logs_expired: true`，历史仍可查看；
历史过期返回 404，不能再重跑该记录。旧 delivery/工作流唯一键保留为精简去重记录，重投不会重新执行。

备份清理只匹配 `backup-<32位小写hex>.db` 的过期普通文件，保留正在写的临时文件和无关文件。
需要长期保留的快照应导出到节点外；本地自动清理不处理外部备份。
新数据库可增量回收空闲页，旧数据库可复用已删除页，升级不会自动 full VACUUM。
约 20 MiB 的单 job 日志配额和年龄清理与下面的磁盘保护共同生效。

## 磁盘低水位保护

安装清单和省略配置时均使用以下默认值；修改 ConfigMap 后重启 server 生效：

```yaml
disk_space:
  pause_below_bytes: 536870912  # 可用空间 < 512 MiB 时暂停新 Pod
  resume_at_bytes: 1073741824  # 可用空间 >= 1 GiB 时恢复
```

两个字段必须是整数且 `0 < pause_below_bytes < resume_at_bytes`。每个调度 tick（正常每秒一次）和新 Pod 创建前检查
`data_dir` 所在文件系统的非特权可用空间。两个阈值之间保留当前暂停/运行状态；初次启动、重启和探测失败均先暂停，
直到成功测得空间达到恢复阈值。因此，重启不会绕过暂停，首次安装也需满足恢复阈值。

暂停时新任务继续 queued，已经预留但还没创建 Pod 的 starting attempt 等待；现有 Pod 继续，完成结果和日志照常接收。
取消、条件/失败传播、GitHub Checks、Pod 回收、CD 协调和自动/手动保留清理照常运行；不会为了恢复而提前删除未到期数据。
释放空间、扩容文件系统或正常保留清理回收空间后自动恢复，无需手动重跑任务，原并发上限继续生效。

```sh
forgelet_api https://localhost:8443/api/status
```

管理员 API 返回 `disk.paused`、`reason`、`available_bytes`、两个阈值、`checked_at` 和探测失败时的 `error`。
`reason` 分别是 `disk_not_checked`（启动后尚未检查）、`disk_low`（尚未达到恢复条件）、`disk_check_failed`；
健康时省略 reason，失败/尚未检查时 available_bytes 为 null，避免误读旧数据。只读首页同步显示暂停提示。
状态反映最近一次调度探测，清理后在下一次检查更新；`/healthz` 保持 200，避免低水位引发重启循环。

测量的是整个文件系统的可用空间，包括 SQLite、blob、备份及同一文件系统上其他程序的占用。
local-path 的 `10Gi` PVC request 通常不是硬容量限制；实际隔离/配额由存储后端提供。
这是新任务调度保护，正在运行的日志/上传、事件接收、备份仍可能继续占用空间；不预留磁盘，也不覆盖其他挂载点或 inode 耗尽。
阈值应为实际并发任务留下余量；到达暂停状态后可先查看状态、执行正常保留清理，再按实际占用释放空间或扩容。

Testcontainers 用独立 256 MiB 文件系统承载实际 local-path PVC，将阈值调为 32/64 MiB，真实写入/截断/删除填充文件，
验证低水位、运行中重启、取消/日志/回收、保留清理、恢复区间再重启和自动并发恢复；不填满宿主磁盘、不访问用户集群。

## Artifact 与 cache 存储

安装清单默认 `blobs: {object_bytes: 268435456, total_bytes: 2147483648, objects: 4096}`。
总量包含并发上传的临时预留量；超过限制返回明确错误，不挤占无限磁盘。artifact 按输入保留 1–90 天（默认 7），cache 固定 7 天。
维护周期清理到期对象；服务重启丢弃未完成上传，不发布半成品。配额独立于 SQLite/日志，仍需监控整个 PVC。

```sh
forgelet_api "https://localhost:8443/api/runs/$FORGELET_RUN_ID/artifacts"
forgelet_api "https://localhost:8443/api/runs/$FORGELET_RUN_ID/artifacts/reports" -o reports.tar
```

这是 forgelet tar 格式；兼容输入、路径、cache 作用域与 GitHub 的差异见 compatibility。

## 按需 BuildKit 与 registry

执行镜像已包含 buildctl v0.20.2。新增 build profile（保留原 homelab profile），将 image repository 改成自己的地址：

```yaml
profiles:
  builder:
    image: forgelet-executor:dev
    build:
      images: [ghcr.io/example/demo]
      registry_secret: forgelet-registry
      insecure_registry: false
      cpu_request: 100m
      memory_request: 256Mi
      cpu_limit: '2'
      memory_limit: 2Gi
```

使用可信 registry 的标准 Docker config JSON 文件创建凭证；该文件只包含所需 registry 的认证，不提交仓库：

```sh
kubectl -n forgelet create secret generic forgelet-registry \
  --type=kubernetes.io/dockerconfigjson \
  --from-file=.dockerconfigjson=/你的安全路径/registry-config.json \
  --dry-run=client -o yaml | kubectl apply -f -
```

build job 才挂载这个 Secret；普通 executor 不挂载。使用内建 `auth`/token，不依赖外部 Docker credential helper。
这份凭证用于构建拉取/推送，不会自动变成应用或 Flux 的拉取凭证；私有应用镜像要在应用 namespace 单独配置 imagePullSecrets。

集群需要原生 sidecar 和节点 user namespace。临时 k3s v1.34.4（arm64）与 homelab k3s v1.33.9（amd64）已实测 rootless；其他节点环境需对应验证。
builder 非 privileged、无 Docker socket/hostPath，但 rootlesskit 要求允许 SETUID/SETGID、提权、Unconfined seccomp/AppArmor；
只在这个按需 sidecar 设置，executor 保持原限制。仅用于可信仓库，restricted Pod Security 策略下需管理员配置相应 namespace 策略。
单 builder 默认 request 100m/256Mi、limit 2 CPU/2Gi，构建 emptyDir 8Gi；多个构建会叠加，不计入常驻控制面资源。
没有持久化层缓存；构建失败、取消后随 job Pod 清理。`insecure_registry` 仅用于显式配置的测试 HTTP registry，正式 registry 使用 TLS。

## GitOps、Flux 观测和回滚

环境先自行准备 Flux GitRepository/Kustomization、应用 Deployment 和就绪探针；forgelet 不自动安装 Flux。
GitRepository 的 URL/branch 必须和 target 相同，Kustomization 包含该 Deployment，建议 `wait: true`。
应用声明使用 Kustomize `images` 的不可变 digest，例如 `name: demo, newName: ghcr.io/example/demo, digest: sha256:...`。
该前置 digest 也是首次回滚的目标；只有 tag、没有前一个 digest 时不能回滚该次交付。

GitHub App 增加 **Contents: Read & write、Pull requests: Read & write**，安装到所需源码和 GitOps 仓库。
控制面为 GitOps 单独申请仅目标仓库的写 token；checkout 仍是源码仓库只读 token，executor 拿不到 GitOps 写权限。
direct 模式要求该 App 能更新目标分支；需要审核的分支使用 pr 模式，由正常 PR 流程合并。

```yaml
targets:
  demo:
    source_repository: example/demo
    source_ref: refs/heads/main
    repository: example/homelab-gitops
    installation_id: 123456
    branch: main
    path: apps/demo/kustomization.yaml
    mode: pr                  # 或 direct；不强推、不绕过分支保护
    image: ghcr.io/example/demo
    image_name: demo
    flux_namespace: flux-system
    kustomization: demo
    namespace: apps
    deployment: demo
    container: demo
```

Flux 默认应使用 `https://github.com/example/homelab-gitops.git`；SSH clone 时在 target 填对应 `git_url: ssh://git@github.com/example/homelab-gitops.git`。
不在 URL 内放凭证。target 的 name 取 map key，最多 32 个；source_repository 也必须在执行仓库 allowlist 内。
不为配置了 target 的 server 提供 GitHub App 时会拒绝启动。修改配置后需重启。

按实际名称调整并应用 [cd-rbac.example.yaml](../deploy/cd-rbac.example.yaml)：仅允许 server GET 指定 GitRepository、Kustomization 和 Deployment，
不授予写权限，executor 的 RBAC 不变。Flux 私有 Git 凭证由 Flux 自己管理。

完整 workflow 见 [cicd.yml](../test/fixtures/cicd.yml)：测试 → artifact → build digest → deploy target。
deploy step 仅提交意图，run 全部成功后异步发布。`awaiting_merge` 表示 PR 未合并，`delivered` 表示已经写入目标分支但尚未确认健康，
`deployed` 表示 revision/digest/健康全部吻合；后续退化可退回 delivered，新投递取代时为 superseded。
等待合并/部署及失败重试的远端轮询间隔为 30 秒，健康部署为 2 分钟；应用实际变化到 API 状态更新之间会有对应观测延迟。
待合并 PR 会阻塞同 target 新投递；关闭后进入 cancelled，head/base 被改动或 direct 分支冲突进入 conflict，需要新 run。

```sh
forgelet_api https://localhost:8443/api/deployments
forgelet_api "https://localhost:8443/api/deployments/$FORGELET_DEPLOYMENT_ID"
forgelet_api -X POST "https://localhost:8443/api/deployments/$FORGELET_DEPLOYMENT_ID/rollback"
```

不带 `page` 的旧请求只列出最近 100 条，更多记录见[分页查询 API](#分页查询-api)。API 包含实际 commit、merge revision、Flux observed_revision、digest 和错误。
回滚按 target 的 direct/pr 模式生成新 commit/PR，仅还原 image digest，保护其他配置；当前 image 已变化时拒绝覆盖。
同一个回滚请求重试返回原记录，不重复创建回滚；没有自动多次回滚或自动合并 PR。
queued 投递保护源 run；终态投递按 history 保留期清理，每 target 最新 delivered/deployed 持续观测并保留。


## GitHub 自助接入

升级 server 后打开 `/connections`：

1. 在「连接设置」中选择现有账号的授权设置，或选择「安装到其他账号」。在 GitHub 保持 Selected repositories，只添加所需的可信仓库。
2. 回到 Forgelet，点击「重新加载」。在「添加仓库」中搜索并选择仓库，点击「启用仓库」。等待授权时按提示操作，再点击「检查授权并启用」。服务端保存 repository ID 和 installation ID。
3. 在已启用仓库上选择「检查与运行」，选择 push 或 workflow_dispatch。后者可填写 Inputs JSON。点击「检查默认分支工作流」，核对固定 SHA、源码和逐文件诊断。未知 runs-on 要改成已配置的执行环境，未知 Actions 能力按兼容性文档调整。
4. 对通过检查的文件点击「运行此工作流」，进入运行详情查看依赖、日志与产物。没有工作流时可在 GitHub 添加 `.github/workflows/*.yml` 或在「工作流」页保存托管 YAML 后再检查。控制面不会自动改写远端文件，也不申请新的 Workflows 写权限。

基础 App 私钥、webhook secret 和 profile 仍由安装配置/Secret 管理。App 需要 Contents 至少读、Checks 写；已有 GitOps 使用 Contents/PR 写不变。GitHub 的 sudo/Mobile 验证需账号 owner 自行完成，与 forgelet auth 无关。

第一批使用新标签授权后手动返回刷新，不要求把管理 API 暴露到公网，也不依赖 GitHub Setup URL 回调。公网保持只暴露 `/webhooks/github`。GitHub 待批准的组织安装在授权通过前不会出现在本 App 权威安装列表中。


2026-10-24 homelab 已部署本流程，第三个私有仓库页面首跑与重启后的真实 push 均成功；运行链接与镜像 digest 见 [status](status.md)。现有安装文件中的 repos/workflows/targets 已由首次页面保存后的 SQLite management 接管，升级时不要通过 ConfigMap 覆盖页面配置。


## 管理员与 GitHub 登录

新安装选用 `admin_access: session`，正确设置 `public_url`（HTTPS；本地开发允许 loopback HTTP）。初次启动初始化用户名 `admin`：

- 若 `auth.bootstrap_password_file` 指向挂载的 Secret 文件，使用其内容作为初始密码（16–72 bytes）。
- 否则随机生成密码，保存至数据目录 `initial-admin-password`，权限 0600。管理员可在自己环境用 `kubectl exec -n forgelet deployment/forgelet -c server -- cat /data/initial-admin-password` 读取；服务日志和 API 不输出密码。
- 登录后到 `/account` 修改密码。修改会撤销其他会话；后续重启不再读取或应用 bootstrap 密码，编辑初始文件不会重置账号。
- 工作台当前只初始化一个管理员，其 GitHub ID 关联到该管理员；没有公开注册或团队系统。首次关联必须先用 admin 密码登录，以后可直接点击“使用 GitHub 登录”。

配置 GitHub 代码源需要现有 GitHub App（执行/集中 webhook/Checks）和一个 GitHub OAuth App（用户登录与账号仓库授权）：

1. 在 GitHub Developer settings → OAuth Apps 创建 OAuth App，Homepage 填工作台地址；Authorization callback URL 填 `https://你的工作台域名/api/auth/github/callback`。
2. 将 Client Secret 存入 Kubernetes Secret 并只挂给 server；ConfigMap 只保存 Client ID 和 Secret 文件路径，不能放 Secret 值。例如：

```yaml
admin_access: session
public_url: https://forgelet.example.com
auth:
  bootstrap_password_file: /auth/initial-password # 可选；只初始化时使用
  github_client_id: YOUR_OAUTH_CLIENT_ID
  github_client_secret_file: /auth/github-client-secret
```

OAuth Secret 使用独立名称，例如 `forgelet-oauth`；已有 `forgelet-auth` 保存 admin-token / webhook-secret，不能用仅含 OAuth 键的新对象覆盖它。Deployment 示例：

```yaml
# spec.template.spec
volumes:
  - name: oauth
    secret:
      secretName: forgelet-oauth
      defaultMode: 0440
# server 容器的 volumeMounts
volumeMounts:
  - name: oauth
    mountPath: /auth
    readOnly: true
```

`/auth` 为管理员在 Deployment 添加的只读 Secret 卷；安装清单保留空值，未配置 OAuth 时本地管理员登录仍可用。`github_web_url` / 原 `github_api_url` 可为受控 Enterprise/测试端点配置，默认 GitHub.com；不跟随外站重定向。

3. 用 admin 登录 → 账号 → 连接 GitHub，确认 `read:user repo` 授权。`repo` 包含私有仓库以及代码、状态、仓库 webhook 等写权限；页面明确显示该范围，不申请组织全局管理权限。
4. 登录授权后回到「仓库接入」；主视图为已接入仓库。点“添加仓库”，输入名称并选择仓库，再点“启用仓库”。若 App 已获该仓库授权，复核后立即启用；若显示“等待 GitHub 授权”，按弹窗链接在 GitHub 为 App 选择该仓库，返回点“检查授权并启用”。刷新页面会保留待接入选择，未完成授权不会登记可信仓库或启动任务。安装缺失、暂停和权限不足有对应指引。

独立 OAuth App 的 `repo` 授权用于仓库发现，不能调用安装仓库管理接口代替 GitHub App 授权。旧版曾错误尝试此调用并导致 HTTP 403；本批修复后不再发出该请求。App 的集中 webhook、短期执行凭据和 Checks 继续使用原链路，不创建重复 webhook，不向执行 Pod 下发用户 OAuth token。

App 第一次进入新账号/组织仍需安装；组织审批/策略不允许时界面会给出诊断，OAuth 不会绕过 GitHub 的组织限制。授权撤销或 refresh token 失效时，用本地 admin 登录，在账号页面重新授权 GitHub。当前不提供公开注册或自助改绑到另一 GitHub ID。

会话通过 Secure/HttpOnly/SameSite Cookie 保存，7 天绝对到期；管理写请求仍要求同源 JSON。旧 `FORGELET_ADMIN_TOKEN` 在 session 模式不能绕过登录；脚本客户端可使用 Cookie jar 登录，不能把 OAuth token 或密码放进 URL。执行器 workload identity 和 GitHub webhook HMAC 始终独立。

认证功能引入 SQLite schema v5（管理员哈希、会话摘要、一次性 flow），当前版本已追加 v6 重试元数据。OAuth token/refresh token 使用主密钥加密；没有配置 `secret_key_file` 时，server 在 PVC 创建 `auth-encryption.key`（0600）。备份 SQLite 之外，需备份该 key 或已配置的 Kubernetes Secret。显式备份恢复会撤销恢复出的所有登录 session 和 OAuth flow。升级前保留当前运行库备份；旧版本 server 不能读取更新的 schema，回退需使用对应的升级前备份。

认证验证命令仍为 `make verify` / `make test-integration`，并可用 `go test -tags=integration ./test/integration -run 'TestK3sConcurrentExecution/administrator' -count=1 -v -timeout 15m` 只跑临时 k3s 的认证专项。测试使用受控 GitHub OAuth/API fixture，真实账号配置与实际集群部署另行记录。

2026-10-24 的 homelab 已按 session 模式部署，真实 OAuth 关联、GitHub 再登录、50 仓库发现和重启后真实 push 通过，镜像/快照/操作证据见 [status.md](status.md)。初始化 admin 密码保存在 `/data/initial-admin-password`，可按本节命令在自己的终端读取；已关联的 shitamachi 账号可直接 GitHub 登录。


## 阶段 9：重试、收尾与升级

本次 schema 升级为 v6，增加事件/Checks 重试元数据。部署前保存升级前 SQLite 备份与原加密主密钥；旧 v5 程序不能直接打开 v6 数据库，回退需使用升级前备份并按原恢复隔离流程处理，不能只回退镜像。已有 GitHub 凭据时丢失或换错 auth-encryption.key 将阻止启动；恢复原密钥后再启动。

2026-10-25 已按此流程部署 homelab：server `sha256:fbc91710...`、executor `sha256:cc230abb...`（linux/amd64）。升级前 v5 快照为 16 runs/34 jobs/1 admin；先在本地副本执行 `PrepareRestore` + `Open` 验证 v6 迁移，再启动线上迁移。部署后 1/1 Ready、0 restarts，v6 快照 integrity ok 且数据计数保持；`/healthz`、session、匿名 401 和嵌入 UI 验证通过。未登录管理界面、未触发真实 CI。

事件拉取/workflow admission、Checks 回写使用 2 秒起步、最多 5 分钟的指数退避，连续失败 12 次后暂停，重启保留退避时间。事件在 GET /api/events 保留最终 error，Checks 在 job.check_error 保留诊断，运行详情页可点击“重新回写 Checks”。管理员可用已登录同源 JSON 客户端请求：

- POST /api/runs/{runID}/checks/retry：重置该 run 的回写预算，不重跑执行。
- POST /api/events/{deliveryID}/retry：重新处理仍保留 payload 的失败事件；已有 run 的 delivery/workflow 唯一键继续防止重复执行。

运行时永久拒绝/所有权冲突立即结束对应 attempt；临时创建、观测或取消删除失败最多重试 12 次，释放并发并留下诊断，不自动重跑 shell。外来 Pod 不删除，需要管理员处理冲突。profile.control_plane_timeout 默认 5m，配置为时长字符串；控制面中断超过该窗口仍会停止执行。最终 flush 只有 20 秒，Pod grace 为 45 秒，不能把 5 分钟中断容忍误读成任务结束后的无限等待。

登录限速按直接连接的 RemoteAddr，每分钟最多 6 次。代理共用源地址时同一地址共享限额；当前不信任转发头，尚无 trusted-proxy 配置。blob 数据目录由程序独占；未知文件会使启动失败，不要在其中写入 Finder 元数据或其他文件。

## 生产形态应用实验（10.5c）

`test/productionlike` 是显式操作真实 homelab 的开发工具，不能替代 `make test-integration`。
后者继续只用 Testcontainers 临时 k3s，不读取用户 kubeconfig。工具只允许专用测试仓库，
执行 namespace 为 `forgelet-lab`，每轮使用 Pod 自有的 privileged Docker/overlay2；
不改正式 server/executor 清单、不接管产品调度，也不向 CI 下发 Kubernetes 或 operator 管理凭据。

先在 `forgelet-demo` 部署 PostgreSQL/任务 API 基线，再验证真实 Actions 和 GitOps/Flux。
PostgreSQL 是被测应用的依赖，控制面继续使用 SQLite；应用数据库 Secret/PVC 独立创建，
其余 Deployment/Service 由测试 GitOps 仓库管理。应用新镜像先执行幂等迁移，再等待 readiness。
发布 target 仍为 `demo`，只投递不可变 digest；故障镜像通过原 rollback API 恢复前一个 digest。

每轮采集结果后删除对应实验 Job/Secret；确认 engine 已退出才允许发布。取消使用 foreground
删除并检查没有剩余 Pod。仅保留单个 local-path cache PVC，不保留空闲 Docker daemon。
该 provisioner 的 PVC 容量不是硬配额；实验 cache 不等同于生产缓存的配额、隔离和清理协议。
命令、凭据路径要求及兼容边界见 [实验说明](../test/productionlike/README.md)，实际结果见 status。


## 显式 act job profile（10.5b）

构建 `server`、`executor` 与可选 `executor-act` 三个 Dockerfile target，部署时固定 digest。
原 native profiles 使用 executor；需要原版 Actions/Docker 的可信仓库使用 executor-act。
示例中的 digest 必须替换为实际构建结果：

```yaml
profiles:
  ubuntu-latest:
    image: registry.example/forgelet/executor-act@sha256:REPLACE
    act:
      registry_secret: forgelet-registry
      data_limit: 12Gi
    cpu_request: 100m
    memory_request: 192Mi
    cpu_limit: '2'
    memory_limit: 1Gi
repository_tokens:
  owner/application:
    PRIVATE_MODULE_TOKEN: owner/private-sdk
```

`act` 存在才启用；engine_image 默认 docker:28.5.1-dind，也允许固定 SHA256 的镜像，启动探针必须确认实际引擎版本 28.5.1。
runner_image 默认等于 profile.image，仅当测试/内部 registry 路径不同时才覆盖。
insecure_registry 默认 false，仅供明确使用 HTTP 的临时测试 registry。
依赖仓库必须属于源 GitHub App installation 授权范围；每个领取 job 动态换取单仓库只读 token，
不存储 PAT，不把 registry pull Secret 挂进 job 容器。普通 workflow secrets 仍通过管理员 API 加密保存。

该 profile 为按需 privileged Docker，有独立 emptyDir/socket，不挂宿主路径/Kubernetes identity。
native sidecar 在主进程结束后退出；空闲时只有原 Go 控制面，无 Docker/cache 服务常驻。
引擎内存/CPU 和 data_limit 见 architecture；不能用于不可信或多租户代码。
CD 使用 native profile 的 forgelet/deploy@v1，通过 needs 的 digest 接续，继续使用既有 Flux 目标。

本批沿用 schema v6，但新 Plan 增加 kernel/call 节点；降级旧二进制前必须恢复升级前的原子 SQLite
快照和匹配的数据/config，不要仅回滚 image。升级前执行 POST /api/backup，并单独备份整个 PVC、
ConfigMap 和 Deployment；快照不包含 artifact/cache 文件。

本批 homelab/test 构建使用 `GOPROXY=https://goproxy.cn` 和
`DEBIAN_MIRROR=https://mirrors.aliyun.com` build args；默认仍为官方源。
act 镜像也使用对应 GOPROXY 环境默认值，workflow 可以覆盖。未关闭 go.sum、CA 或 Debian 签名校验。
容器测试可用 FORGELET_TEST_IMAGES 预载相同版本的 k3s 系统镜像、docker:28.5.1-dind；
预载后重建仍在等待外部拉取的临时系统 Pod，不改变安装清单或跳过功能检查。
真实SDK用例可用 `FORGELET_TEST_TOOLCHAINS_DIR` 指向已下载的官方归档目录，仍逐个按
`test/fixtures/toolchains.sha256` 校验并运行原 setup Action 和真实二进制，不计公网 SDK 下载。
完整 Rust 用例需 `FORGELET_TEST_RUST_IMAGE` 指向本机已载入的生产 Rust profile；未设置时明确 SKIP。
包含1120MiB随机层的完整套件总context为80分钟，单个功能等待和业务job期限保持，Go test外层95分钟。
在homelab复验时应完整记录以上参数与SKIP项，不能把缺少预载导致的准备失败计作功能通过。

公开 Actions 源码采用三次有界下载重试、完整临时目录原子发布，失败不会留下可被误认成完整源码的缓存。

10.6b 的新 act 运行在控制面解析公共 Action tag/branch 到 commit，保存完整依赖锁再调度；
因此控制面需访问 `codeload.github.com` 和 `raw.githubusercontent.com`，executor 仍以固定 SHA 访问 codeload。
默认读取 Git 归档的完整 commit 标识再按 SHA 获取 metadata，不消耗 REST core 的匿名配额，也不携带安装/OAuth token。
限流/网络故障保留事件并退避重试，手动 API 返回可诊断的 503。
管理员可用顶层 `action_api_url` 显式选择受控 REST 公共源代理或测试替身（受对应上游配额约束），默认无需配置；workflow 不能设置该地址。
重复首次运行请求、重跑和重启恢复不会重新解析已保存运行的 tag；新运行重新解析。
普通原生 profile 保留原固定版本限制，未承诺私有 Actions、workspace-local Composite 的新远程依赖扫描或全部 Marketplace 行为。

act job 的 workspace 由 UID 1000 的 supervisor 创建，内层工具以 root 运行；执行镜像仅将
`/workspace/repository` 登记为 Git system safe.directory，使 Go VCS stamping 正常工作。
没有信任任意路径，也没有关闭 Go 的 VCS 校验。Testcontainers 覆盖真实 Git 初始化与状态读取。

每个 attempt 的 Docker 镜像存储为空；节点 containerd 缓存不等于 job 引擎缓存。
若需预加载，必须加载到该 attempt 自有引擎。对固定 manifest digest 的 runner 镜像，supervisor
校验远端原始 manifest 的 SHA 与本地完整 config digest 后可复用；tag、index 或校验失败走标准 pull。
这不提供共享 Docker data 或常驻镜像缓存。真实验证中的手工预加载需在状态文档单独记录。
`act.image_mirrors` 当前在每个attempt中逐项拉取并登记别名，并非按实际Docker请求惰性加载；配置候选越多，冷启动的网络、解包和临时磁盘开销越大。只登记当前workflow实际需要的镜像，仍计入该Pod预算。

homelab 后续已将 `ubuntu-latest` 的 image 改用 `zot.k.mygo.rocks/forgelet/executor-act`，
沿用相同 manifest digest，act.registry_secret 使用现有 `forgelet/zot-registry`。
Secret 同时用于主 Pod imagePullSecrets 和 supervisor 拉取内层 runner，不挂入内层任务容器。
实际空引擎自动拉取探针通过，细节见 status；没有关闭 HTTPS 校验或增加常驻 Docker。
新版本必须先把不可变镜像同步到 Zot，再切换 profile。此配置仅改变 runner 镜像来源，
不会自动替换 workflow 的 Docker Hub 依赖、应用镜像构建 registry 或 GitOps image 名称。

10.5d 可为显式 act profile 增加管理员镜像目录，先把所需公开镜像按执行节点架构复制到现有 registry，
再填写原 manifest digest；示例不能直接部署：

```yaml
profiles:
  ubuntu-latest:
    image: zot.example/forgelet/executor-act@sha256:REPLACE
    act:
      registry_secret: zot-registry
      engine_image: zot.example/mirrors/docker-engine@sha256:REPLACE
      image_mirrors:
        postgres:18-alpine: zot.example/mirrors/postgres@sha256:REPLACE
        testcontainers/ryuk:0.14.0: zot.example/mirrors/ryuk@sha256:REPLACE
        golang:1.26.4-bookworm: zot.example/mirrors/golang@sha256:REPLACE
        alpine:3.22: zot.example/mirrors/alpine@sha256:REPLACE
        docker/dockerfile:1.7: zot.example/mirrors/dockerfile@sha256:REPLACE
```

mirror 源必须与 runner 同 registry、固定 SHA256；alias 必须是唯一的 Docker Hub 显式 tag，最多 16 项。
失败阻断步骤，无公网回退。引擎仍必须为 Docker 28.5.1，startup probe 检查实际版本。
目录只供 supervisor，先自动拉取并核对完整 config identity，再在该 job 的空引擎登记原名；
不挂共享 Docker data，不将 pull Secret 挂给 engine/内层任务。更换 registry 时使用对应 Secret，
不要将管理员 registry 密码复制到 workflow。强制 `--pull` 或独立 BuildKit 引擎需自行配置对应 registry。

日志不需要新服务或安装参数：同 step 小写入合并，8 KiB/200ms 刷新，保留原 seq/ACK/SQLite 协议。
10.5d 回退到本批 10.5b 时恢复匹配的 profile 配置与镜像即可；没有 SQLite schema 变更，
不要为该回退用旧备份覆盖新增运行。回退到不认识 kernel/call 计划的更早版本仍遵守前述恢复边界。

10.6b 新计划会将已有 `github_api_url` 配置快照到 job 的 REST API 上下文及 GITHUB_API_URL，
供 metadata 等原版 Actions 使用。默认无需配置，仍访问 GitHub.com；若配置内部代理，地址必须能从执行 job 访问，
对应 CA 也应在管理员执行镜像中受信任。公开 Action ref 的 `action_api_url` 与此独立，不接收 job token。

## 独立 BuildKit 缓存与包发布（10.6c）

act job 启动时 supervisor 在 Pod IP 的随机端口提供 job-local cache v1/v2，端点/能力不进入持久计划。
Pod 内 bridge BuildKit 必须可访问该 Pod IP；不要把端点改成 localhost，也不需要开放公网 ingress。
服务随 attempt 关闭，持久内容复用现有数据 PVC、blob 配额和保留期，不增加空闲 cache/BuildKit 服务。
每 attempt 保留 payload 上限 512 MiB；临时 envelope/assembly 和下载归档可额外占用空间，详见 architecture。
对象超过现有 blob 配额时明确报错；不承诺大型仓库所有层都能放进默认 256 MiB/对象配额。

管理员可给原始 setup-buildx workflow 配置执行环境默认值，例如：

```yaml
profiles:
  ubuntu-latest:
    image: zot.example/forgelet/executor-act@sha256:REPLACE
    act:
      runner_image: zot.example/forgelet/executor-act@sha256:REPLACE
      registry_secret: zot-registry
      image_mirrors:
        moby/buildkit:buildx-stable-1: zot.example/forgelet/mirrors/buildkit@sha256:REPLACE
      buildkit_config: |
        [registry."docker.io"]
          mirrors = ["public-read-mirror.example"]
```

占位符必须替换为真实完整 digest。镜像目录的固定 BuildKit 先由 supervisor 拉取并验证；
顶层 docker/setup-buildx-action 在未显式指定 driver image 时使用该固定源。已有 workflow 的显式 driver/image/config
优先；buildkit_config 是默认 TOML，不是 shell 脚本，不要在其中写账号凭据。
这里没有把 supervisor 的 Zot Secret 交给 job；内层 BuildKit 的 Dockerfile FROM 拉取仍需要可达的 upstream，
或独立配置可读取的 registry mirror/认证。Docker engine 中预加载成功不代表独立 builder 已有该基础镜像。
生产 HTTPS/CA 与测试隔离 registry 的 insecure/http 配置分别管理；测试示例不要求生产关闭 TLS 验证。

原始 `cache-from: type=gha` / `cache-to: type=gha,mode=max` 可使用 job 注入的 ACTIONS_RESULTS_URL、
ACTIONS_RUNTIME_TOKEN 与 ACTIONS_CACHE_SERVICE_V2。固定验证的 BuildKit 版本与实际结果见 status。
CacheService/Azure 风格协议来自 [BuildKit cache 客户端](https://github.com/tonistiigi/go-actions-cache) 与
[Actions toolkit](https://github.com/actions/toolkit/tree/main/packages/cache)，不连接 GitHub 托管的缓存账户。
Build record/artifact v4 不属于这个 cache API；build-push 的非阻断记录上传警告不能算 artifact 上传成功。

GHCR 原始 workflow 的 packages:write 需先登记独立 Secret 引用：

```yaml
package_tokens:
  shitamachi/steam-login: GHCR_TOKEN
```

再通过「变量与密钥」页面保存 `GHCR_TOKEN`，不要填写源仓库只读 installation token。
若使用 GitHub 经典 PAT，`write:packages` 包含读取包；它无法限定为单个仓库，会覆盖该账号有权访问的包。
Forgelet 的仓库绑定只限制产品内发放位置，不缩小 GitHub 凭据本身的权限。创建时显式核对 scopes 和到期日，避免额外勾选 repo/delete；
续期通过同一仓库 Secret 更新值，并以一次真实包发布确认，不将凭据写入 YAML、计划或构建参数。
Secret 仍加密保存在现有 SQLite；配置和计划只保存名称。运行时由 `secrets.GITHUB_TOKEN` 提供该 job 显式要求的包凭据，
隐式 checkout 继续用独立的源只读 token。只有 act 的 push/manual job 可以要求 packages:write，PR 拒绝；
packages:read 暂不提供可降权 token，其他未实现权限继续诊断。填写 YAML 不等于已获得 GitHub registry 授权。
绑定删除/变更会停止旧计划继续领取包凭据；需要恢复原绑定或创建新运行，不能让旧重跑悄悄换一个授权引用。

原业务构建专项的固定源码、隔离 GHCR/registry 路由、完整运行与子集边界见
[test/fixtures/steam-build](../test/fixtures/steam-build/README.md)。默认 make test-integration 总是运行独立 BuildKit
冷热缓存/恢复/失败/取消场景；原始私有源码专项仍需显式准备 Git 快照目录。


### 可选 Web 工具 profile（10.6c）

Dockerfile 的 `executor-act-web` target 在正式 act executor 上预装官方 Node24.14.0 完整
hosted toolcache 与 Playwright1.63.0 Chromium，浏览器位于 `/opt/forgelet/browsers`。
按目标集群架构构建；Node toolcache 使用 Node 的 x64/arm64 名称，不直接使用 OCI amd64 名称。
用于需要真实 Chromium 的可信 Web 仓库；原 `executor-act` 和 native target 保持独立。
这增加按需执行镜像体积与首次拉取成本，不增加空闲常驻服务；pnpm 和 BuildKit 缓存继续由
Forgelet 管理，预装工具不能算作应用热缓存或在线下载验收。

构建时可用 `PLAYWRIGHT_DOWNLOAD_HOST` build arg 指向受控下载镜像；默认仍为官方 CDN。
该参数仅影响构建命令，不保存在执行容器环境。离线/暂存构建需先校验官方归档来源、
完整文件摘要与 ZIP 完整性，再由原版 Playwright installer 安装，并记录实际来源。

Web target 的 `DEBIAN_BUILD_MIRROR` 仅在浏览器系统依赖安装期间临时替换软件源主机，
完成后恢复原地址；APT 签名与包摘要校验不关闭。可用于本机构建转发官方 HTTPS 内容，
避免交叉构建时的慢下载；运行环境不依赖本机转发进程。

### 2026-10-27 homelab 实际版本

| 组件 | 固定镜像 |
|---|---|
| server | `zot.k.mygo.rocks/forgelet/server@sha256:b7db174758a5b5f318acc1fae98f3482f55153aa00fa871c499b679197e3d9b4` |
| native executor | `zot.k.mygo.rocks/forgelet/executor@sha256:ef6a469815533f59101ad4cf3624582bb6e5d2adb3fa171f36196b82e99ce716` |
| ubuntu-latest Web/Go act | `zot.k.mygo.rocks/forgelet/executor-act-web-tools@sha256:3a55eef2f5748cb3e6320d2d8df656491b34b6c7a73eba49bc9a9fc8a17a794c` |
| ubuntu-24.04 Rust act | `zot.k.mygo.rocks/forgelet/executor-act-rust-cn@sha256:54eab3ec053cf8ba14a0b9546001e473e72a7c675348d921a3e79c6e1afea6ac` |

server Deployment 与执行 ServiceAccount 的 imagePullSecrets 保留 forgelet-registry 并加入 zot-registry；
act profile 的 registry_secret 另用于 supervisor 读取内层 runner/公共镜像，不能替代 native Pod 的拉取授权。
切换私有镜像 registry 时同步核对这两层配置。kubelet 使用拉取 Secret，执行 Pod 仍不挂载 Kubernetes API 身份。
本批 native 首次拉取缺少 Zot 认证，保留原 Pod 并补齐其已引用 Secret，恢复结果单独记录在 status。

Web/Go 工具 profile 提供官方 Node24.14.0、Go1.26.0/1.26.4 toolcache 与 Playwright1.63.0 Chromium；
Rust profile 提供 Rust1.97.0、rustfmt/clippy、Python3 与真实 PowerShell7.6.9。
工具均属于按需镜像，原 setup/安装与业务命令仍运行，预装工具不计作应用冷/热缓存或在线下载验证。
公开基础镜像在 `forgelet/dockerhub/` 保存上游原 amd64 manifest，逐层核对 digest；该保留路径仅允许匿名读取，
匿名上传和其他私有路径读取仍拒绝。它用于独立 BuildKit 的显式镜像源，示例：

```toml
[registry."docker.io"]
  mirrors = ["zot.k.mygo.rocks/forgelet/dockerhub"]
```

配置依据 [BuildKit registry mirror 路径支持](https://docs.docker.com/build/buildkit/toml-configuration/) 与
[Zot 精确路径授权](https://zotregistry.dev/v2.1.22/articles/authn-authz/)。未知基础镜像仍可能访问上游，
engine 的镜像别名与独立 BuildKit 镜像源分别配置；原 workflow 显式 builder 配置优先。
镜像源命名空间只保存已验证的公开内容，不复制应用、执行器私有镜像或 registry 凭据。

Rust 执行镜像可通过 `CARGO_REGISTRY_MIRROR=sparse+https://rsproxy.cn/index/` 构建参数显式选择
[Cargo source replacement](https://doc.rust-lang.org/cargo/reference/source-replacement.html)。默认使用原源；
参数仅接受无凭据的 HTTPS sparse URL，不进入工作流计划。下载继续遵守 Cargo.lock 的版本与 checksum，
不使用 patch 替换库代码。[RsProxy 配置说明](https://rsproxy.cn/) 提供该公开服务的地址与格式。
实际节点已核对 protoc-bin-vendored-linux-x86_64 3.3.0 的镜像内容与原 lock SHA256 一致。

`executor-rust-build` target 使用同一固定 Debian/Rust1.97 工具链，提供 Cargo 镜像配置和
`CARGO_BUILD_JOBS=2`，用于原 Dockerfile 的 Rust 编译环境。homelab 显式将对应 engine 别名绑定到
`zot.k.mygo.rocks/forgelet/executor-rust-build@sha256:e628a2fa2bac96a75644174a70173f1c7d62467f1a91fdb9b6004c2a7a662152`。
它是管理员选择的工具镜像变体，分别记录来源与验证，不把它称为上游镜像的原样复制。
这些配置增加按需镜像与下载缓存，不增加常驻进程。

升级前保存原子 SQLite、PVC、ConfigMap 与 Deployment，管理 API 中的仓库/workflow/target 继续由 SQLite 保存。
实际 push、Checks、缓存、发布 digest 与 Flux/回滚的验收结果分别见 status。
验证时临时关闭相应仓库的 GitHub 托管 Actions，完成后恢复原配置；常规使用需决定是否同时保留两边执行，
避免重复消耗构建资源及覆盖同名发布标签。业务 platform-web 自动目标已完成真实 push、失败阻断、Flux 健康、回滚与恢复验收。


### 共享 homelab 的执行节点保护

不要将重型 act profile 固定到唯一的 etcd/control-plane 节点。管理员可仅给允许执行 CI 的 worker
加 `forgelet.dev/execution=true` 标签，并在所有执行 profile 设置
`node_selector: {forgelet.dev/execution: 'true'}`。没有匹配节点或资源不足时 Pod Pending，不能回退到控制面。
标签是管理员配置，不能由 workflow 选择任意节点；更改不迁移已有 Pod。

act 的 job 容器、Docker Actions 和嵌套构建进程位于引擎容器的 cgroup 中，
profile 顶层资源只限制 supervisor。为 `act` 独立配置引擎资源，例如：

```yaml
profiles:
  ubuntu-latest:
    # image / act.runner_image / engine_image 等沿用实际固定 digest
    image: example.invalid/forgelet/executor-act@sha256:aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa
    node_selector: {forgelet.dev/execution: 'true'}
    cpu_request: 100m
    cpu_limit: 250m
    memory_request: 256Mi
    memory_limit: 512Mi
    act:
      cpu_request: '1'
      cpu_limit: '1'
      memory_request: 4Gi
      memory_limit: 4Gi
      data_limit: 12Gi
```

2026-10-28恢复真实业务时，homelab将上述act引擎CPU limit先调为2、02:19再调为3，request保留1；内存4Gi、worker隔离与并发2保持，用于原20分钟Tasks冷编译。此前已创建的Pod保留各自1或2 CPU预算；此调整不保证争用时持续获得3核，也不隔离磁盘I/O。最终原workflow与集群验证结果见status。

2026-10-28 02:54，原Tasks检查因act-data超过12Gi被kubelet驱逐后，homelab将后续act引擎data_limit提高为24Gi；workspace原预算和其他资源约束保留。调整前node2/node3文件系统分别余约67/341GiB，均无DiskPressure。此上限不是磁盘预留；运行中超限仍可能被驱逐。

新增引擎字段省略时保持旧默认（100m / 256Mi request、3 CPU / 4Gi limit）；
共享小集群应显式设置真实预算，不能将此旧默认视作安全容量。
负数、无效量及高于最终 limit（含默认值）的 request 在访问 Kubernetes 前拒绝。
全局并发是任务数量上限，Kubernetes 根据各容器 request 决定实际可执行数量；
资源紧张时保留 Pending，现有 attempt 超时仍生效，不承诺无限等待。
CPU/内存限制不提供磁盘 IOPS 隔离；镜像 registry 和 Longhorn 的跨节点写入仍可能影响 etcd 所在磁盘。
后续若需更高构建吞吐，优先增加具有独立磁盘的执行节点，再调整并发，不能仅调大任务数。


### 嵌套 Docker 资源与较大构建缓存

act 现在要求 Linux cgroup v2。Pod 增加一次性 act-bootstrap（与 supervisor 使用同一镜像，只挂 socket emptyDir，不挂 API/registry 凭据），
然后引擎启动器建立私有 cgroup 视图。仅更新 server 而仍引用旧 supervisor 镜像无法启动，两个镜像必须配套升级。
引擎仍使用管理员固定的 Docker28.5.1镜像，启动器最终 exec dockerd；无新增常驻服务或额外引擎镜像。
应检查真实嵌套 PID 的 cgroup 祖先和 cpu.stat/cpu.max/memory.max；Docker stats 可显示宿主总内存，不能据其单独判断祖先限额。
配套升级后，新 job 同时获得引擎 CPU limit 向上取整的内层 `--cpus`，用于 Node 等工具的并发发现；
精确的总配额仍在引擎祖先。现存 Pod 不回写，需新 attempt 才采用这个值。

当原始 BuildKit workflow 的缓存层超过默认256MiB，可显式设置以下预算；不删除 cache-to 或忽略导出失败：

```yaml
blobs:
  object_bytes: 268435456       # artifact/default 仍256MiB
  cache_object_bytes: 1073741824 # cache 最大1GiB，省略则沿用 object_bytes
  total_bytes: 6442450944       # 全局保留+上传预留共6GiB，需结合 PVC 容量
  objects: 4096
profiles:
  ubuntu-latest:
    # 其余 image/worker/resources 配置继续保留
    act:
      cache_object_bytes: 1073741824
```

act 省略该项时仍256MiB；其暂存预算为对象预算两倍，可能同时存在分块/封装文件，应为节点临时磁盘预留容量。
控制面的磁盘低水位仅检测 data_dir，不能代替执行节点临时磁盘容量管理。真实部署结果与自动测试范围分别见 status。

## 原 YAML 的私有依赖授权（2026-11-11）

原 workflow 用 `secrets.GITHUB_TOKEN` 下载其他私有仓库时，默认来源仓库 token 无法读取依赖。可在控制面配置中列出实际依赖，不改业务 YAML：

```yaml
repository_dependencies:
  shitamachi/steam-tasks:
    - shitamachi/steam-lake-ingest
    - shitamachi/steam-proto-go
    - shitamachi/task-engine-go
```

来源和依赖必须属于同一 GitHub App installation 所在组织，且 App 仍有授权。每个来源最多配置 16 个依赖；签发的短期 token 只含来源及依赖集合的 `contents: read`，没有写权限。未配置的仓库保持仅来源仓库权限。计划保存名称快照，取凭据前后检查授权；修改集合后应创建新运行，旧计划不能自动扩大权限。依赖库无需开启自己的 CI。

跨架构 act 试跑可在对应管理员 profile 的 `act` 下配置 `platform: linux/amd64`；它同时选择任务容器平台和 Docker 默认构建平台。镜像验收以 registry 的实际 `os/architecture` 和 revision label 为准。此配置代码需随新版控制面、executor 和 act worker 一起发布；本机原型验证不代表已安装桌面应用完成接入。

### Mac 与 Windows WSL2 完整 act 调度（2026-11-16）

Mac 应用须包含 Linux arm64 Runner/act worker，OrbStack 必须可用；Windows 应用须包含 Linux amd64 双内核并选用可用 Docker 的 WSL2 发行版。控制面配置示意：

```yaml
runner_act_image: docker.io/library/docker@sha256:ea9d20492ca1caaaba78e68453433895d256173c79281756e88b745647fcbcfd
runner_registry_config: /runner-registry
runner_fallbacks:
  ubuntu-latest: ubuntu-latest
runner_secrets:
  - shitamachi/steam-tasks
repository_dependencies:
  shitamachi/steam-tasks:
    - shitamachi/steam-proto-go
    - shitamachi/task-engine-go
    - shitamachi/steam-lake-ingest
```

`runner_registry_config/config.json` 由只读工具镜像 reader Secret 挂载到控制面；不得使用管理员或业务 publisher Docker 配置。现有 ubuntu-latest.act 指定固定 runner_image、platform: linux/amd64、CPU/内存、镜像目录与 BuildKit 设置。引擎镜像必须写完整 registry/repository 名称。应用只配置控制面 URL 并复用设备认证；原生 `forgelet/build@v1` 的可选 Docker 配置不参与此 act 路径，publisher 用原 YAML 的仓库 secrets。

无匹配的就绪设备则走原 Pod。Tasks main 的原 image.yml 先执行 reusable reliability，通过后构建/推送；自动 CD 仅按当前发布绑定执行。设备停止或关窗会取消当前任务。安装或升级应用请在空闲时进行，并保留旧应用、ConfigMap、Deployment 和 SQLite 备份。Windows 已在真实 WSL2 完成 Tasks 的 PG18 测试与镜像发布；不等于取消/失联专项或所有业务部署均通过，具体范围见 status。

Rust 的原 `runs-on: ubuntu-24.04` 可使用相同路径，额外加入 `runner_fallbacks: {ubuntu-24.04: ubuntu-24.04}` 并在 Runners 中授权 `shitamachi/steam-cm` 或沿用 YAML 授权。profile 标签允许小写字母、数字、连字符与点号，首字符必须为字母或数字；设备登记名继续使用原来的严格校验。对应 act profile 仍须提供固定 Rust/PowerShell 工作镜像与自己的资源预算，不把它替换成 ubuntu-latest 的工具环境。

CM 原 rust-ci.yml 仅在 `workflow_dispatch` 且 `inputs.publish=true` 时推送经过 smoke 和 managed lifecycle 测试的 `registry.shitamchi.com/steam-cm:rust-<完整SHA>`，不部署生产池。仓库 secrets `STEAM_CM_REGISTRY_USERNAME` 与 `STEAM_CM_REGISTRY_PASSWORD` 通过现有加密 secrets API 配置，计划只保存名称；不可把值放进 inputs、源码或命令行参数。普通 push 保留 publish=false 行为。

2026-11-16 的 CM 验收为慢速 Debian 下载调整了 `ubuntu-24.04.act.image_mirrors`：`debian:bookworm-slim` 固定到 `zot.k.mygo.rocks/forgelet/mirrors/debian-bookworm@sha256:f5b3a2dc9f35248456d0ca2945603d78001a9b225cb33db19a6e8f0732a91bef`。该变体以原固定 digest `ec31d744f83f4a73447ba045aaab9409997efe5cc706eca4890c1be36cc1606a` 为基底，只将 debian.sources 的 `http://deb.debian.org` 替换成 `http://mirrors.aliyun.com`；suites、组件和 Signed-By 保留，未关闭 apt 签名校验。参考 [Debian 镜像机制](https://www.debian.org/mirror/list) 与 [镜像提供方说明](https://developer.aliyun.com/mirror/debian)。这是管理员提供的固定基础镜像变体，不代表上游 Debian 镜像字节一致；原业务 Dockerfile 的 apt 安装与全部测试仍实际运行。成本为现有 registry 中一个额外 tag/digest 和一个小配置层，无新增常驻服务。原 digest 保留供回退，旧运行的镜像快照不追溯修改，新运行重新编译计划后使用此变体。

#### Windows 在线但没接到任务时

1. 在 Runners 页核对执行后端、最近轮询和实际标签。设备名可以保留旧的 `wslc` 字样。当前后端是 WSL2 时，`linux-amd64-wsl2` 表示发行版内的原生执行。完整 act 还要看到对应的 Ubuntu 标签。若缺少标签，先看桌面状态里的引擎、镜像和 Docker 文件系统可用空间，默认每个 act 环境要求 24 GiB。
2. 检查仓库已启用、GitHub App 已授权、工作流路径及触发条件匹配。先查 Runners 的仓库策略。使用系统默认时，act 自映射要求仓库在 `runner_secrets` 中，即使步骤没有使用密钥。未授权仓库、同仓库 PR 和标签推送使用原 act Pod。显式 `linux-amd64-wsl2` 只接受分支推送和分支手动运行，没有同名 Pod 时不会自动切换为 Ubuntu 工作镜像。
3. `prefer_runner` 默认开启。设备须未暂停、空闲、近期轮询并报告与计划完全一致的环境。通常轮询后 10 秒内可被优先选择，页面在线窗口为 30 秒。act 任务结束到下一次空闲轮询之间，控制面只短暂保留刚用过的环境。若此时从 `ubuntu-latest` 切到不同镜像的 `ubuntu-24.04`，后者仍可能交给 Pod。全局并发额度由设备和 Pod 共享。已分配的 Pod 不会在设备上线后迁移。
4. 在运行详情核对实际 `runner_id` 或 `pod_uid`。只有 `fallback_profile` 说明该计划允许回退，不能证明设备执行过。检查事件错误可区分未创建运行、调度失败和步骤失败。

### steam-tasks 的日常 Mac 发布与回滚（2026-11-15实测）

`/Applications/Forgelet Runner.app` 保持开启并连接现有homelab；Runner页面应显示 `guodemac-mini-lan` 在线且具备ubuntu-latest。业务main push执行 `.github/workflows/image.yml` 的reusable reliability与build-push，目标环境linux/amd64。`.github/workflows/reliability.yml` 的job预算本地已由20改为60分钟，需随业务仓库下一次提交推送；2026-11-15验收以同SHA显式bundle使用60，并未覆盖远端文件。原Go单包15分钟测试超时与步骤保留。

确认测试job和build-push的实际Runner ID都为Mac，publisher输出的digest已在Zot存在，随后看Forgelet自动生成的Deploy tasks与deployment记录达到deployed。只看到run success不足以判断业务上线。Flux forgelet-tasks的observed revision须与delivery commit相同，Controller和所有Worker的镜像须为同digest，/ready、重启数及新消息ACK/Writer commit需正常。本次全链run为b17eb0aca7007c29349aae80，delivery为36de3c77b17008f11fe14d17caa6c093。

日常在Forgelet该deployment详情点击回滚；对应API：

```http
POST /api/deployments/36de3c77b17008f11fe14d17caa6c093/rollback
Content-Type: application/json

{}
```

API使用既有管理员会话/认证。此次previous_digest为 `sha256:e61f2a99fd307acb0504208e6d5d8857ab36a3009bc507cecc41d8c15b32c830`，同内容已保存在Zot apps/steam-task（rollback-e61f2a99-20261115）；正常回滚仍通过GitOps与Flux，映射同时覆盖Controller和Worker。操作前确认当前delivery仍是该新版本；后续若又发布了新版本，应在最新deployment选择其上一版，不复用旧记录盲目覆盖。

### 发布目标改为直接管理workload镜像（2026-11-18）

当镜像直接写在Deployment文件而非Kustomization.images时，保留target的`path`为Kustomization路径，并设置`workload_path`，例如`apps/steam-admin/deployment.json`或`apps/steam-tasks/split/workloads.json`。文件必须在该Kustomize目录内；使用已登记namespace、Deployment和container精确选择一个容器。`image`是发布仓库，`image_name`在此模式下是允许迁移的原镜像仓库；两者之外的仓库报配置冲突。Deployment必须显式写出namespace。其他workload、容器、配置和独立版本不受该target影响。旧images模式不填workload_path。

配置更新不追溯修改旧delivery快照。旧发布因映射缺失进入冲突后，在发布详情点击「使用当前配置重新投递」，或调用`POST /api/deployments/{id}/redeliver`。这会从同一已成功run及不可变digest创建新记录，验证自动来源仍为当前分支；重复提交返回同一条记录。已被应用的精确镜像确认现有revision，未应用的通过正常GitOps/Flux投递，原错误历史保留。跨registry迁移前仍需核对上一digest在新仓库存在，确保所选容器可回滚。

发布详情和API的`observation`说明当前revision、image与等待/退化条件。期望0副本并确认全部停止时显示已部署及「已应用 · 保持0副本」；已部署后的非暂态健康故障显示「部署健康异常」并30秒复查。短暂Flux协调保留已部署状态并显示观测更新中，不当作首次等待部署。degraded也可发起已有digest保护的回滚，仍需实际Flux健康确认。
