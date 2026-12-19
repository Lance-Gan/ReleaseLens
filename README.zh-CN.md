<p align="center"><img alt="" src="docs/img/mark.svg" width="48" height="48"></p>
<h1 align="center">ReleaseLens</h1>
<p align="center"><strong>升级脚本里的版本号之前，先看看 GitHub 新版还提供哪些安装包。</strong></p>
<p align="center">
  <a href="https://lance-gan.github.io/ReleaseLens/#demo=bat&amp;mode=release"><strong>在线试用</strong></a> ·
  <a href="https://github.com/Lance-Gan/ReleaseLens/releases/latest/download/ReleaseLens.html">下载单文件版</a> ·
  <a href="#命令行">命令行</a> · <a href="#github-action">GitHub Action</a> · <a href="api/README.md">自托管</a> ·
  <a href="README.md">English</a>
</p>

新版本已经发布。你的脚本拼出来的那个文件名，还在附件清单里吗？

ReleaseLens 可以对比同一 GitHub 仓库的两个发布版本，也可以直接检查一条固定版本的下载链接。它会列出脚本替换版本号后要找的文件名，连到新版实际发布的附件，并标出需要人工复核的差异。

<p align="center">
  <a href="https://lance-gan.github.io/ReleaseLens/watch/?film=trailer&amp;lang=zh"><img src="docs/watch/trailer-zh.jpg" width="49%" alt="播放 30 秒宣传片，看看 i686 安装包去了哪里"></a>
  <a href="https://lance-gan.github.io/ReleaseLens/watch/?film=demo&amp;lang=zh"><img src="docs/watch/demo-zh.jpg" width="49%" alt="播放 1 分 45 秒操作演示，分八章学习完整核对流程"></a>
</p>
<p align="center">
  <a href="https://lance-gan.github.io/ReleaseLens/watch/?film=trailer&amp;lang=zh"><strong>宣传片 · 0:30</strong></a> ·
  <a href="https://github.com/Lance-Gan/ReleaseLens/releases/download/v0.4.0/ReleaseLens-Trailer.zh-CN.mp4">下载 1080p MP4</a> &nbsp; &nbsp;
  <a href="https://lance-gan.github.io/ReleaseLens/watch/?film=demo&amp;lang=zh"><strong>操作演示 · 1:45</strong></a> ·
  <a href="https://github.com/Lance-Gan/ReleaseLens/releases/download/v0.4.0/ReleaseLens-Demo.zh-CN.mp4">下载 1080p MP4</a>
</p>

两支视频都提供中英文版，关掉声音也能跟着画面操作。点击封面即可观看，播放器里的文字稿也可以点击跳转。想直接跟练，可以从[联网对比](https://lance-gan.github.io/ReleaseLens/watch/?film=demo&lang=zh&t=8)、[核对 SHA-256](https://lance-gan.github.io/ReleaseLens/watch/?film=demo&lang=zh&t=59)、[导出和重开报告](https://lance-gan.github.io/ReleaseLens/watch/?film=demo&lang=zh&t=69)或[批量检查](https://lance-gan.github.io/ReleaseLens/watch/?film=demo&lang=zh&t=84)开始。

## 第一次核对

[打开 bat 示例](https://lance-gan.github.io/ReleaseLens/#demo=bat&mode=release)，或双击下载好的 `ReleaseLens.html`。示例可以离线运行，无需注册或填写令牌。首次打开时界面为英文，点击 **中文** 即可切换。浏览器允许本地存储时会记住选择。

假设安装脚本原本要下载 `bat_0.26.1_i686.deb`。如果只改版本号，拼出来的文件名在 [bat v0.27.0](https://github.com/sharkdp/bat/releases/tag/v0.27.0) 中找不到。

| 要核对的对象 | 文件名 | 发布清单中的证据 |
| --- | --- | --- |
| 原文件 | `bat_0.26.1_i686.deb` | v0.26.1 中存在 |
| 升级后的预期名称 | `bat_0.27.0_i686.deb` | v0.27.0 中缺失 |
| 候选文件 | `bat_0.27.0_i386.deb` | 名称存在，但处理器标记不同 |

[![bat 版本对比。A 侧为原版附件，B 侧为新版实际发布的文件，右侧检查器标出 i686 和 i386 的差别。](media/preview.zh-CN.png)](https://lance-gan.github.io/ReleaseLens/#demo=bat&mode=release)

1. **沿着连线读 A、B 两侧。** 两个版本各有 21 个文件。18 个预期名称匹配，3 个缺失，另有 3 个新增。两侧各自编号，连线显示文件的对应关系。
2. **沿问号查候选文件。** 示例里 A01 的线终止于叉号，带问号的虚线指向 B08。点击 **定位候选文件** 查看新版附件，再点 **返回原文件**。只有实线表示预期文件名精确命中，加号标出新增名称。
3. **决定脚本该怎么改。** 先查发布说明和 CPU 要求，再判断能否换用 `i386`。想看一个匹配的例子，按 `Ctrl K` 或 `⌘ K`，输入 `amd64.deb`，选择 `bat_0.26.1_amd64.deb`。对应的目标文件是 `bat_0.27.0_amd64.deb`。

**如何解读结果**　匹配只说明目标发布清单里存在预期名称。ReleaseLens 读取发布元数据，不会下载或运行上游二进制文件，也不测试实际下载能否成功或程序能否在你的环境中运行。

## 检查自己的版本

### 对比两个标签

1. 切到 **版本** 模式，填写 `owner/repo`，在 A、B 两侧分别输入原版本和目标版本。也可以按 `Ctrl K` 或 `⌘ K` 打开 **命令面板**，粘贴下面这一行。

   ```text
   sharkdp/bat v0.26.1 v0.27.0
   ```

2. 按 **Enter** 填入参数。核对后点击 **对比**，或按 `Ctrl Enter` / `⌘ Enter` 执行。已有结果可用 **联网检查** 刷新。展开版本选择器也会请求 GitHub。目标留空时使用 GitHub 返回的最新正式版，想复现结果请填固定标签。
3. 点 **未匹配** 筛出要复核的名称。按 `V` 标为已查看，再按 `]` 跳到下一处变化。选 **全部** 恢复完整清单。联网结果与示例的排序可能不同，建议按文件名定位。

[![命令面板把一行输入拆解为仓库名、原版本和目标版本](media/commands.zh-CN.png)](https://lance-gan.github.io/ReleaseLens/watch/?film=demo&lang=zh&t=8)

### 检查一条下载链接

维护安装脚本、Dockerfile 或环境初始化脚本时，可以直接检查其中一条链接。切到 **链接**，粘贴 GitHub 发布附件的**原始链接**，把目标版本填成 `v0.27.0`。

```text
https://github.com/sharkdp/bat/releases/download/v0.26.1/bat_0.26.1_i686.deb
```

点击 **检查链接**。本例应显示 **可能改名**。原链接必须包含固定标签，不带查询参数或片段。发布介绍页、`latest/download` 浮动链接和临时重定向地址都不适用。

如果已经做过版本对比，选中原文件后点击检查器里的 **单独检查链接** 即可复用这条输入。[观看文件核对片段](https://lance-gan.github.io/ReleaseLens/watch/?film=demo&lang=zh&t=22)。

### 核对大小和 SHA-256

点击简写的文件大小查看精确字节数。发布方提供 SHA-256 时，先选中要核对的文件对应的摘要，再粘贴待核对的值，或选择不超过 **64 MiB** 的本地文件。浏览器在本机计算，文件不会上传。更大的文件可以先用本地工具计算，再粘贴结果。

<p align="center"><a href="https://lance-gan.github.io/ReleaseLens/watch/?film=demo&amp;lang=zh&amp;t=59"><img src="media/checksum.zh-CN.png" width="530" alt="手动改动摘要中的一位后，检查器高亮第一处不一致的分组"></a></p>

演示里特意改动了一位数字，方便看清差异提示。如果自己的结果不同，使用文件前请核对下载对象和摘要来源。摘要相同只说明计算结果与显示的值相符。

## 留存或分享结果

| 任务 | 操作 | 保存的内容 |
| --- | --- | --- |
| 在议题或拉取请求中讨论 | **导出 → 复制 Markdown** | 适合粘贴的核对摘要 |
| 离线重看同一批文件 | **导出 → 下载 JSON** | 发布清单快照，可从 **ReleaseLens → 打开 JSON 报告** 载入 |
| 下次重新查询 | 点击 **分享** 或星标 | 固定版本的输入参数。打开分享链接后要手动运行检查 |
| 逐项审计 | 跨页勾选文件后点 **CSV** | 选中的行。切换筛选条件会清空选择 |
| 接入自动化 | **导出 → 接入 CI 或命令行** | 使用已解析标签的工作流步骤和命令 |

**离线练习**　打开 [bat 对比报告](examples/bat-review.json) 或[三项批量报告](examples/batch-review.json)，用 GitHub 的 **Download raw file** 下载原始文件。再从 ReleaseLens 菜单载入。应用会根据文件清单重算结果，标记为 **本地报告**。请只使用来源可信的报告。每份 JSON 报告最大 16 MiB。

## 批量检查

从 ReleaseLens 菜单进入[批量检查](https://lance-gan.github.io/ReleaseLens/#batch)，点击 **载入示例清单**。每批可填 1 至 25 项，每行一项。点预览中的行号即可选中对应原文。核对标签后点击 **运行检查**。

[![批量检查编辑器选中第 2 行，预览高亮对应的检查项](media/batch.zh-CN.png)](https://lance-gan.github.io/ReleaseLens/watch/?film=demo&lang=zh&t=84)

```text
https://github.com/sharkdp/bat/releases/download/v0.26.1/bat_0.26.1_i686.deb v0.27.0
https://github.com/jesseduffield/lazygit/releases/download/v0.67.0/lazygit_0.67.0_darwin_arm64.tar.gz v0.68.0
localsend/localsend v1.18.0 v1.18.1
```

录制时的结果是 **1 项通过、2 项受影响、0 项未完成**。lazygit 的压缩包名称匹配，bat 的链接和 LocalSend 的整版清单需要复核。点击单项可打开对比。中途取消会保留已完成的结果。

- 支持 `owner/repo 原标签 [目标标签]` 和 `附件链接 [目标标签]`。空行及以 `#` 开头的行会被忽略。
- **下载清单** 保存下次要跑的输入，结果区的 **下载 JSON** 保存可离线重看的报告。也可导入 [checks.txt](examples/checks.txt) 这样的 UTF-8 文本或之前保存的 JSON 清单数组，清单文件最大 256 KiB。
- 运行前会先校验输入，同一批次会复用相同的发布清单。遇到限流或凭据被拒时会停止后续请求，尚未执行的项目计为未完成。

## 键盘操作

| 按键 | 作用 |
| --- | --- |
| `Ctrl K` / `⌘ K` | 查找命令、跳转到文件，或填入一次对比 |
| `Ctrl Enter` / `⌘ Enter` | 执行检查 |
| `/` | 聚焦文件搜索 |
| `J` / `K` | 查看下一项或上一项 |
| `]` / `[` | 跳到下一处或上一处变化 |
| `V` | 切换本次对比中的已查看状态 |
| 方向键，然后按 `Enter` | 焦点位于连线区域时，浏览并选中路径 |
| `Esc` | 关闭面板、还原输入或取消正在执行的检查 |
| `?` | 打开帮助，可观看演示或关闭单键快捷操作 |

在 **视图设置** 中可以调整分组、行距和分页。手动排序会暂停分组。拖动检查器分隔线调整宽度，或将焦点移到分隔线上用方向键微调，按 `Home` 复位。查看长文件名时可切换到换行列表。窄屏下，检查器会在选中文件下方展开。

## 命令行

使用 Node.js 22 或更高版本。命令行工具无需额外安装 npm 运行时依赖。

```sh
git clone https://github.com/Lance-Gan/ReleaseLens.git
cd ReleaseLens
node bin/releaselens.js demo lazygit
```

离线示例应显示 `MATCH`，14 个文件名全部匹配。接下来可以联网对比、生成批量报告，或从标准输入读取清单并启用严格检查。

```sh
node bin/releaselens.js diff sharkdp/bat --from v0.26.1 --to v0.27.0 --format md
node bin/releaselens.js batch examples/checks.txt --format json > review.json
node bin/releaselens.js batch - --fail-on-missing < examples/checks.txt
```

上面最后一条命令用 `--fail-on-missing` 开启严格模式，示例清单中有两项需要复核，因此会返回 `1`。下面的单文件检查也会返回退出码 `1`，因为目标清单里没有预期的 i686 安装包。

```sh
node bin/releaselens.js check https://github.com/sharkdp/bat/releases/download/v0.26.1/bat_0.26.1_i686.deb --to v0.27.0
```

用 `--format text`、`--format md` 或 `--format json` 选择输出。命令行支持从环境变量读取 `GITHUB_TOKEN`。用 `--help` 查看全部选项，或用 `demo llama --all` 展开另一组离线示例。

| 退出码 | 含义 |
| --- | --- |
| `0` | 单文件匹配，或完成了仅汇报差异的对比或批量检查 |
| `1` | 单文件未匹配，或严格模式发现预期名称缺失 |
| `2` | 输入有误、请求失败或检查未完成 |

## GitHub Action

将下面的工作流保存到 `.github/workflows/check-release.yml`。在 Actions 页手动运行 **Check release**，先验证一个名称匹配的压缩包。要在安装前把关，可把同一步骤放到下载步骤之前。

```yaml
name: Check release
on: workflow_dispatch
permissions:
  contents: read
jobs:
  check:
    runs-on: ubuntu-latest
    steps:
      - name: Check the upstream archive name
        uses: Lance-Gan/ReleaseLens@v0.4.0
        with:
          url: https://github.com/jesseduffield/lazygit/releases/download/v0.67.0/lazygit_0.67.0_darwin_arm64.tar.gz
          to: v0.68.0
          token: ${{ github.token }}
```

检查整个发布版本时，把 `url` 换成 `repository` 和 `from`。省略 `to` 时检查最新正式版。需要批量检查时，在同一任务中改用下面的步骤。`checks` 要单独使用，请移除单项链接和标签字段。

```yaml
- name: Report release changes
  uses: Lance-Gan/ReleaseLens@v0.4.0
  with:
    checks: |
      sharkdp/bat v0.26.1 v0.27.0
      jesseduffield/lazygit v0.67.0 v0.68.0
    fail-on-missing: 'false'
    token: ${{ github.token }}
```

Action 默认在预期名称缺失时失败。将 `fail-on-missing` 设为 `false` 后只汇报差异，但检查未完成仍会失败。任务会写入摘要和 `status` 输出。单项另有 `resolved-tag`、`missing-count` 和 `added-count`，批量另有 `affected-checks` 和 `incomplete-checks`。详见 [action.yml](action.yml)。有变更管控要求时，建议先审查代码，再[固定完整提交 SHA](https://docs.github.com/en/actions/reference/security/secure-use)。

## 本地运行与自托管

| 方式 | 启动方法 | 联网请求路径 |
| --- | --- | --- |
| [在线版](https://lance-gan.github.io/ReleaseLens/) | 浏览器打开 | 浏览器直连 GitHub |
| [单文件版](https://github.com/Lance-Gan/ReleaseLens/releases/latest/download/ReleaseLens.html) | 双击下载好的 HTML | 浏览器直连 GitHub，示例和报告回放可离线使用 |
| Node 服务 | 运行 `npm start` 后打开 [127.0.0.1:4173](http://127.0.0.1:4173) | 同源 API，发布元数据缓存 60 秒 |
| Docker | 按[部署指南](api/README.md)启动 | 非 root 容器中的同一套 API |

本地服务启动后，在另一个终端执行下面的请求。

```sh
curl -fsS http://127.0.0.1:4173/api/v1/compare \
  -H 'Content-Type: application/json' \
  -d '{"mode":"release","repo":"sharkdp/bat","from":"v0.26.1","to":"v0.27.0"}'
```

对比完成时即使有缺失名称，接口也会返回 HTTP 200。请查看 JSON 中的 `counts.missing`。所有接口见 [OpenAPI 3.1](api/openapi.json)。配置服务端令牌时必须显式指定允许访问的仓库。服务采用共享策略，没有用户账号体系。团队部署请在私有入口配置身份认证和 TLS。

## 离线案例与使用边界

| 离线案例 | 重点观察 | 上游资料 |
| --- | --- | --- |
| [bat](https://lance-gan.github.io/ReleaseLens/#demo=bat&mode=release) | 找不到预期的 `i686` 名称 | [v0.27.0](https://github.com/sharkdp/bat/releases/tag/v0.27.0) |
| [llama.cpp](https://lance-gan.github.io/ReleaseLens/#demo=llama) | Windows CUDA 库仍在，CPU 构建缺失 | [议题 #23771](https://github.com/ggml-org/llama.cpp/issues/23771) |
| [LocalSend](https://lance-gan.github.io/ReleaseLens/#demo=localsend) | 移动端热修复版本未附 Windows 安装包 | [v1.18.1](https://github.com/localsend/localsend/releases/tag/v1.18.1) |
| [Ollama](https://lance-gan.github.io/ReleaseLens/#demo=ollama) | 停止支持 JetPack 5 | [v0.40.18](https://github.com/ollama/ollama/releases/tag/v0.40.18) |
| [lazygit](https://lance-gan.github.io/ReleaseLens/#demo=lazygit) | macOS ARM64 延续原有命名方式 | [v0.68.0](https://github.com/jesseduffield/lazygit/releases/tag/v0.68.0) |

- 内置示例取自 2026 年 12 月 13 日保存的公开清单。两份可下载的 JSON 报告录制于 2026 年 12 月 14 日。界面日期使用 UTC，重新联网检查的结果可能变化。
- ReleaseLens 读取[发布元数据](https://docs.github.com/en/rest/releases/releases)，替换可识别的标签或版本片段。未带版本号的名称保持原样。多个原名称可能对应同一个目标。GitHub 自动生成的源码压缩包不参与对比。
- 找不到标签时，先核对拼写以及发布版本是否公开。遇到 [API 限流](https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api)时，等额度恢复再试，或先打开已有报告。
- 应用不含访问统计。收藏仅保存在当前浏览器。历史记录默认关闭，启用后最多保留 20 次成功的单项联网查询。分享链接可能包含仓库名、标签和文件名，请只分享公开信息。

## 开发与反馈

依次运行 `npm ci --ignore-scripts`、`npm run typecheck`、`npm test` 和 `npm run build`，生成 `dist/ReleaseLens.html`。[贡献指南](CONTRIBUTING.md) 介绍了浏览器测试、媒体核验和容器检查。

[设计说明](DESIGN.md) · [提交问题](https://github.com/Lance-Gan/ReleaseLens/issues/new/choose) · [持续集成](https://github.com/Lance-Gan/ReleaseLens/actions/workflows/ci.yml) · [MIT 许可证](LICENSE)
