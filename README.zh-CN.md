<p align="center">
  <img src="docs/img/mark.svg" alt="" width="58" height="58">
</p>
<h1 align="center">ReleaseLens</h1>
<p align="center">更新安装脚本前，先查一查旧链接换上新版本号后还能否找到文件。</p>
<p align="center">
  <a href="https://lance-gan.github.io/ReleaseLens/"><strong>在线体验</strong></a> ·
  <a href="https://github.com/Lance-Gan/ReleaseLens/releases/latest/download/ReleaseLens.html">下载单文件版</a> ·
  <a href="#命令行">命令行</a> · <a href="#github-action">GitHub Action</a> ·
  <a href="#本地运行与自托管">自托管</a> ·
  <a href="README.md">English</a>
</p>

脚本使用了 `bat_0.26.1_i686.deb`。只替换版本号会得到 `bat_0.27.0_i686.deb`，但 [bat v0.27.0](https://github.com/sharkdp/bat/releases/tag/v0.27.0) 的附件清单里没有这个名称。ReleaseLens 会标出另一个文件 `bat_0.27.0_i386.deb`，供你核对两处架构标记。仅凭文件名无法确认两者能否互换。

[![ReleaseLens 对比 bat 的 i686 预期文件和 i386 候选文件](media/preview.zh-CN.png)](https://lance-gan.github.io/ReleaseLens/#demo=bat&mode=release)

## 用真实案例试一下

以下示例使用 2026 年 12 月 13 日保存的公开发布清单。点击示例即可离线查看，浏览可选标签和运行实时检查时会联网。

| 示例 | 变化 | 核对依据 |
| --- | --- | --- |
| [bat](https://lance-gan.github.io/ReleaseLens/#demo=bat&mode=release) | 缺少预期的 `i686` 包，另有 `i386` 包可供核对 | [v0.27.0](https://github.com/sharkdp/bat/releases/tag/v0.27.0) |
| [llama.cpp](https://lance-gan.github.io/ReleaseLens/#demo=llama) | 有 Windows CUDA 运行库，但缺少 CPU 主程序包 | [问题记录 #23771](https://github.com/ggml-org/llama.cpp/issues/23771) |
| [LocalSend](https://lance-gan.github.io/ReleaseLens/#demo=localsend) | 移动端专属修复版没有 Windows 安装包 | [v1.18.1](https://github.com/localsend/localsend/releases/tag/v1.18.1) |
| [Ollama](https://lance-gan.github.io/ReleaseLens/#demo=ollama) | 移除 JetPack 5 支持 | [v0.40.18](https://github.com/ollama/ollama/releases/tag/v0.40.18) |
| [lazygit](https://lance-gan.github.io/ReleaseLens/#demo=lazygit) | macOS ARM64 包沿用原命名规则 | [v0.68.0](https://github.com/jesseduffield/lazygit/releases/tag/v0.68.0) |

## 操作流程

1. 打开[版本对比](https://lance-gan.github.io/ReleaseLens/#demo=bat&mode=release)，直接改写仓库和两个版本标签，或切换到「链接」，输入不带查询参数和片段的 GitHub 发布附件下载地址。目标留空时采用 GitHub 指定的最新正式版。确认后点击「联网检查」。
2. **读图定位**。上排是原版附件，下排是目标版附件。预期文件名精确命中才连线，叉号表示缺失，加号表示新增。点数字可筛选，点连线可定位到文件。清单较大时会合并显示，点击一组连线可按状态筛选。
3. **核对文件**。查看原文件名、预期名称和候选文件的差异。匹配和新增的文件可以复制下载地址。点击 SHA-256，粘贴已有摘要，或在支持本地计算的浏览器里选择不超过 64 MiB 的文件。文件不会上传。
4. **记录进度**。支持多词搜索、组合筛选和并排查看两版文件名。按 `V` 标记已查看，只在当前对比中生效，不改变检查结果。可跨页勾选后导出部分行的 CSV，改变筛选和排序时会清空勾选。
5. **导出与复查**。下载报告，或复制命令行和 GitHub Actions 步骤。通过「打开 JSON 报告」离线复查单次或批量结果，工具会根据提供的清单重新计算，报告来源仍需自行核实。分享地址仅含固定版本的查询参数，打开时不会自动发起检查。

「批量检查」会先预览清单，提示需要修正的行。运行中取消，可以继续查看已完成的结果。

保存的查询留在本机浏览器。历史记录默认关闭，开启后最多保留最近 20 次成功完成的单次联网检查参数。日期按 UTC 显示。

按 `/` 搜索，`J` 或 `K` 查看相邻文件，`Esc` 收起详情，`Ctrl/⌘ + Enter` 开始检查，`?` 打开指南。在关系图上可以用左右方向键移动，按回车确认。可以在指南里关闭单键快捷操作。

## 命令行

安装 Node.js 22 或更高版本即可运行。项目没有第三方运行依赖。

```sh
git clone https://github.com/Lance-Gan/ReleaseLens.git
cd ReleaseLens
node bin/releaselens.js demo lazygit
node bin/releaselens.js diff sharkdp/bat --from v0.26.1 --to v0.27.0 --format md
```

以下命令会命中真实的文件改名案例，预期退出码为 `1`。

```sh
node bin/releaselens.js check https://github.com/sharkdp/bat/releases/download/v0.26.1/bat_0.26.1_i686.deb --to v0.27.0
```

[批量检查](https://lance-gan.github.io/ReleaseLens/#batch)支持每批 1 至 25 项。每行写 `仓库 原标签 [目标标签]` 或 `附件直链 [目标标签]`，以 `#` 开头的行是注释。可以直接使用[示例清单](examples/checks.txt)或网页下载的 JSON 数组。

```sh
node bin/releaselens.js batch examples/checks.txt --format json > review.json
node bin/releaselens.js batch - --fail-on-missing < examples/checks.txt
node bin/releaselens.js demo llama --all --format json
```

输出格式包括 `text`、`json` 和 `md`。命令行可使用 `GITHUB_TOKEN` 环境变量。批量检查会先校验整份输入，再依次查询。同一批内重复的版本清单会复用。遇到限流或无效凭据时，余下任务会标为未完成。

| 退出码 | 含义 |
| --- | --- |
| `0` | 单链接匹配，或整版、批量检查完成且未触发严格模式 |
| `1` | 单链接未匹配，或整版、批量检查在 `--fail-on-missing` 模式下发现未匹配项 |
| `2` | 参数错误、查询失败或至少一项未完成 |

## GitHub Action

在安装工具之前加入以下步骤。网页的「导出 → 接入 CI 或命令行」也能按本次结果生成配置。

```yaml
- name: 检查上游安装包名称
  uses: Lance-Gan/ReleaseLens@v0.3.0
  with:
    url: https://github.com/jesseduffield/lazygit/releases/download/v0.67.0/lazygit_0.67.0_darwin_arm64.tar.gz
    to: v0.68.0
    token: ${{ github.token }}
```

要检查整版，把 `url` 换成 `repository: owner/repo` 和 `from: v1.0.0`。目标默认使用 `latest`。要在同一步骤检查多个依赖，用 `checks` 替代这组参数。

```yaml
- name: 生成多个依赖的升级报告
  uses: Lance-Gan/ReleaseLens@v0.3.0
  with:
    checks: |
      sharkdp/bat v0.26.1 v0.27.0
      jesseduffield/lazygit v0.67.0 v0.68.0
    fail-on-missing: 'false'
    token: ${{ github.token }}
```

默认情况下，文件未匹配会使步骤失败。设置 `fail-on-missing: 'false'` 可只生成报告，未完成的检查仍会导致失败。可选的令牌需要有目标仓库的读取权限。在受控工作流中请审查代码并[固定完整提交 SHA](https://docs.github.com/en/actions/reference/security/secure-use)。

每次运行都会写入任务摘要和 `status`。单次检查还输出 `resolved-tag`、`missing-count` 和 `added-count`，后两项统计整个版本。批量检查输出 `affected-checks` 和 `incomplete-checks`。详情见 [action.yml](action.yml)。

## 本地运行与自托管

在线页面、`docs/index.html` 和[单文件 HTML](https://github.com/Lance-Gan/ReleaseLens/releases/latest/download/ReleaseLens.html)直接从浏览器向 GitHub 查询。内置案例和已保存的 JSON 报告可离线使用。

如需让团队通过自己的后端查询，可在项目根目录运行 `npm start`，然后访问 [127.0.0.1:4173](http://127.0.0.1:4173)。也可以使用 Docker。

```sh
docker build -t releaselens:0.3.0 .
docker run --rm --read-only --cap-drop ALL --security-opt no-new-privileges \
  -p 127.0.0.1:4173:4173 releaselens:0.3.0
```

自托管服务提供[接口规范](api/openapi.json)、健康检查、请求编号、仓库白名单和可选的结构化日志。版本元数据在进程内最多缓存 60 秒。可访问 [OpenAPI 文档](http://127.0.0.1:4173/api/v1/openapi.json) 或直接调用接口。

```sh
curl -fsS http://127.0.0.1:4173/api/v1/compare \
  -H 'Content-Type: application/json' \
  -d '{"mode":"release","repo":"sharkdp/bat","from":"v0.26.1","to":"v0.27.0"}'
```

**部署边界**　服务使用同一套仓库权限，没有内置用户账号、单点登录或租户隔离。团队使用时请在内网入口配置 TLS 和身份认证，限制后端端口的访问，并保留原始 Host。不同权限组应部署独立实例。

| 参数 | 说明 |
| --- | --- |
| `PORT` | 服务端口，默认 4173 |
| `RELEASELENS_BIND` | Node 默认监听 127.0.0.1，容器内部为 0.0.0.0 |
| `RELEASELENS_ORIGIN` | 外部访问来源，包含协议和非默认端口，末尾不要加斜杠。非回环监听时必须提供 |
| `RELEASELENS_REPOS` | 允许访问的仓库，用逗号隔开，例如 `sharkdp/bat,cli/cli` |
| `RELEASELENS_TOKEN` | 可选的服务端令牌。启用后必须配置仓库白名单。通过密钥管理系统在运行时注入 |
| `RELEASELENS_LOG` | 设为 `1` 时记录请求编号、路由、状态码和耗时 |

使用 `GET /healthz` 检查进程状态，另选已授权的仓库验证上游可用性。更多接口、失败处理和回滚步骤见[部署指南](api/README.md)。

## 能力边界

- 工具读取 [GitHub REST API](https://docs.github.com/en/rest/releases/releases) 的上传附件信息，先检查原文件是否存在，再替换可识别的标签或版本段。未识别出版本段时保留原文件名。
- 匹配只代表目标清单里存在同名文件。体积和 SHA-256 由 GitHub 提供。本地摘要相符仅说明它和显示的值一致。工具不会下载或运行附件，无法保证来源可信、下载可用或运行兼容。
- 相似候选项会根据常见的操作系统、架构、加速器和打包格式标记进行筛选。请核对发布说明，平台调整和主动下架也可能导致未匹配。
- 列表中每个旧文件占一行，另列新增名称。多个旧文件名可能映射到同一目标。GitHub 自动生成的源码压缩包不在统计范围内。
- 网页没有统计脚本。分享地址可能包含仓库、标签和文件名，请仅分享公开信息。查询受 [GitHub API 频率限制](https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api)约束。

## 开发与反馈

`npm run typecheck` 检查对比引擎、文件名分段和连线模型的类型。`npm test` 验证核心规则、元数据、报告、命令行、Action 和 HTTP 接口。`npm run build` 生成 `dist/ReleaseLens.html`。浏览器和容器测试见[贡献指南](CONTRIBUTING.md)。

[设计说明](DESIGN.md)记录了视觉规则和交互方式。内置的 [IBM Plex 字体](docs/fonts/README.md)采用 SIL Open Font License 1.1。

[提交可复现案例](https://github.com/Lance-Gan/ReleaseLens/issues/new/choose) · [持续集成](https://github.com/Lance-Gan/ReleaseLens/actions/workflows/ci.yml) · [MIT 许可证](LICENSE)
