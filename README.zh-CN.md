<p align="center">
  <img src="docs/img/mark.svg" alt="" width="58" height="58">
</p>
<h1 align="center">ReleaseLens</h1>
<p align="center">更新安装脚本前，先查一查旧链接换上新版本号后还能否找到文件。</p>
<p align="center">
  <a href="https://lance-gan.github.io/ReleaseLens/"><strong>在线体验</strong></a> ·
  <a href="https://github.com/Lance-Gan/ReleaseLens/releases/latest/download/ReleaseLens.html">下载单文件版</a> ·
  <a href="#命令行">命令行</a> · <a href="#github-action">GitHub Action</a> ·
  <a href="README.md">English</a>
</p>

脚本里原先写着 `bat_0.26.1_i686.deb`。如果只把版本号改成 `0.27.0`，下载地址就会指向一个不存在的文件。[bat v0.27.0](https://github.com/sharkdp/bat/releases/tag/v0.27.0) 把 Debian 的架构名改成了 `i386`。ReleaseLens 会标出不匹配的名称，并列出相似的新文件供人工核对。

[![ReleaseLens 对比 bat 的 i686 预期文件和 i386 候选文件](media/preview.zh-CN.png)](https://lance-gan.github.io/ReleaseLens/#demo=bat)

## 用真实案例试一下

以下示例使用 2026 年 12 月 13 日保存的公开发布清单。点击示例即可离线查看，主动运行检查时才会向 GitHub 查询新数据。

| 示例 | 变化 | 核对依据 |
| --- | --- | --- |
| [bat](https://lance-gan.github.io/ReleaseLens/#demo=bat) | Debian 包更名 | [v0.27.0](https://github.com/sharkdp/bat/releases/tag/v0.27.0) |
| [llama.cpp](https://lance-gan.github.io/ReleaseLens/#demo=llama) | 有 Windows CUDA 运行库，但缺少 CPU 主程序包 | [问题记录 #23771](https://github.com/ggml-org/llama.cpp/issues/23771) |
| [LocalSend](https://lance-gan.github.io/ReleaseLens/#demo=localsend) | 移动端专属修复版没有 Windows 安装包 | [v1.18.1](https://github.com/localsend/localsend/releases/tag/v1.18.1) |
| [Ollama](https://lance-gan.github.io/ReleaseLens/#demo=ollama) | 移除 JetPack 5 支持 | [v0.40.18](https://github.com/ollama/ollama/releases/tag/v0.40.18) |
| [lazygit](https://lance-gan.github.io/ReleaseLens/#demo=lazygit) | macOS ARM64 包沿用原命名规则 | [v0.68.0](https://github.com/jesseduffield/lazygit/releases/tag/v0.68.0) |

## 检查自己的链接

1. 在 GitHub 的旧版本发布页复制一个附件链接，格式为 `https://github.com/owner/repo/releases/download/版本标签/文件名`。请去掉查询参数和片段。
2. 填写新版本的完整标签，保留原有的 `v` 前缀。留空或填 `latest` 时会查询 GitHub 指定的最新正式版。
3. 点击「检查升级」。匹配时可以复制固定版本的目标地址。有疑似改名时请先对照发布说明，确认用途、系统和架构。

选择「对比两个版本」可以一次核对整版附件。按匹配情况筛选、搜索文件，再点某行右侧的放大镜即可单独检查该文件，无需重新联网。结果可复制为 Markdown 或导出为 JSON。分享链接会固定目标标签，方便别人复查。

网页版无后端、无统计脚本、无需安装依赖。可[在线使用](https://lance-gan.github.io/ReleaseLens/)，也可以双击项目中的 `docs/index.html`，或打开[便携版 HTML](https://github.com/Lance-Gan/ReleaseLens/releases/latest/download/ReleaseLens.html)。

## 命令行

安装 Node.js 22 或更高版本后，在项目目录中直接运行。无需安装第三方运行库。

```sh
git clone https://github.com/Lance-Gan/ReleaseLens.git
cd ReleaseLens
node bin/releaselens.js demo lazygit
```

下面的命令会触发一个可复现的改名案例，预期退出码为 `1`。

```sh
node bin/releaselens.js check https://github.com/sharkdp/bat/releases/download/v0.26.1/bat_0.26.1_i686.deb --to v0.27.0
```

还可以对比完整版本、离线复查缺失的文件，或在检查最新正式版时启用严格模式。

```sh
node bin/releaselens.js diff sharkdp/bat --from v0.26.1 --to v0.27.0 --format md
node bin/releaselens.js demo llama --all --format json
node bin/releaselens.js diff cli/cli --from v2.60.0 --fail-on-missing
```

| 退出码 | 含义 |
| --- | --- |
| `0` | 所选文件匹配，或整版对比已完成且未触发严格模式 |
| `1` | 所选文件未匹配。整版对比需要带上 `--fail-on-missing` 才会因未匹配而退出 |
| `2` | 无法判断。请检查输入、仓库权限、网络或 API 限流 |

输出格式有 `text`、`json` 和 `md`。命令行联网检查支持可选的 `GITHUB_TOKEN` 环境变量。运行 `node bin/releaselens.js --help` 查看完整选项。

## GitHub Action

把以下步骤放在安装工具或构建之前。Action 直接运行仓库里的 JavaScript，无需安装依赖。

```yaml
- name: 检查上游安装包文件名
  uses: Lance-Gan/ReleaseLens@v0.1.0
  with:
    url: https://github.com/jesseduffield/lazygit/releases/download/v0.67.0/lazygit_0.67.0_darwin_arm64.tar.gz
    to: v0.68.0
    token: ${{ github.token }}
```

如需对比全部附件，把 `url` 换成 `repository: owner/repo` 和 `from: v1.0.0`。目标版本默认为 `latest`。默认情况下，附件未匹配会导致该步骤失败。若只需报告，设置 `fail-on-missing: 'false'`。输入和 API 错误始终会导致失败。可选的令牌需要对目标仓库内容有读取权限。

执行摘要里有 Markdown 报告，输出字段为 `status`、`resolved-tag`、`missing-count` 和 `added-count`。状态值包括 `match`、`review`、`missing` 和 `changed`。计数针对整版，单链接的判定只看所选文件。

## 能力边界

- 工具通过 [GitHub REST API](https://docs.github.com/en/rest/releases/releases) 获取两个版本的附件清单。先确认原文件确实存在，再替换文件名中的标签或可识别的版本段。没有版本号的文件名会保留原样。
- 匹配只表示清单中存在同名文件。工具不会下载、运行或校验安装包，也不保证下载服务可用或运行兼容。
- 工具会检查常见系统、架构、加速器和打包格式标记。相似名称只作为线索，不会自动替换。未匹配也可能是上游有意调整。
- 匹配数按原文件名统计。多个旧文件指向同一个新文件时，会另列不同目标文件的数量。GitHub 自动生成的源码压缩包不在统计范围内。
- 网页只向 GitHub 查询仓库名和版本标签，受 [GitHub API 频率限制](https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api)约束。分享链接的片段里带有输入参数，请只分享公开内容。页面只在本机保存语言和配色偏好。

## 开发与反馈

`npm test` 验证核心规则、API、命令行和 Action。`npm run build` 生成 `dist/ReleaseLens.html`。浏览器测试和代码结构见 [贡献指南](CONTRIBUTING.md)。

遇到误判可以[提交可复现的公开案例](https://github.com/Lance-Gan/ReleaseLens/issues/new/choose)。

[MIT 许可证](LICENSE) · [持续集成](https://github.com/Lance-Gan/ReleaseLens/actions/workflows/ci.yml)
