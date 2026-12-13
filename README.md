<p align="center">
  <img src="docs/img/mark.svg" alt="" width="58" height="58">
</p>
<h1 align="center">ReleaseLens</h1>
<p align="center">Check GitHub release assets before a version bump breaks an install script.</p>
<p align="center">
  <a href="https://lance-gan.github.io/ReleaseLens/"><strong>Try it in your browser</strong></a> ·
  <a href="https://github.com/Lance-Gan/ReleaseLens/releases/latest/download/ReleaseLens.html">Download portable HTML</a> ·
  <a href="#cli">CLI</a> · <a href="#github-action">GitHub Action</a> ·
  <a href="api/README.md">Self-host</a> ·
  <a href="README.zh-CN.md">简体中文</a>
</p>

An install script used `bat_0.26.1_i686.deb`. Updating just the version produces `bat_0.27.0_i686.deb`, but [bat v0.27.0](https://github.com/sharkdp/bat/releases/tag/v0.27.0) changed the Debian architecture name to `i386`. ReleaseLens flags the mismatch and points to the new filename for review.

[![ReleaseLens comparing the expected i686 package with the newly named i386 package](media/preview.png)](https://lance-gan.github.io/ReleaseLens/#demo=bat)

## Try a real case

The five examples use local snapshots of public release metadata from December 13, 2026. The examples run offline. Browsing tags or starting a live check contacts GitHub.

| Example | What changed | Source |
| --- | --- | --- |
| [bat](https://lance-gan.github.io/ReleaseLens/#demo=bat) | A Debian package changed names. | [v0.27.0](https://github.com/sharkdp/bat/releases/tag/v0.27.0) |
| [llama.cpp](https://lance-gan.github.io/ReleaseLens/#demo=llama) | Windows CUDA libraries were present, but the CPU build was absent. | [Issue #23771](https://github.com/ggml-org/llama.cpp/issues/23771) |
| [LocalSend](https://lance-gan.github.io/ReleaseLens/#demo=localsend) | A mobile-only hotfix skipped Windows. | [v1.18.1](https://github.com/localsend/localsend/releases/tag/v1.18.1) |
| [Ollama](https://lance-gan.github.io/ReleaseLens/#demo=ollama) | JetPack 5 support ended. | [v0.40.18](https://github.com/ollama/ollama/releases/tag/v0.40.18) |
| [lazygit](https://lance-gan.github.io/ReleaseLens/#demo=lazygit) | The macOS ARM64 archive kept its naming pattern. | [v0.68.0](https://github.com/jesseduffield/lazygit/releases/tag/v0.68.0) |

## Review a release

1. [Open the workspace](https://lance-gan.github.io/ReleaseLens/). Enter a GitHub repository like `sharkdp/bat`. Browse release tags or enter them directly. Leave the target blank for GitHub's latest release.
2. Choose **Asset URL** to check a single install link. Use `https://github.com/owner/repo/releases/download/tag/filename` without a query or fragment.
3. Filter by status, platform, architecture or file type. Search for multiple words. Expand a row to see the expected and actual names. Only a confirmed target or a newly listed asset has a copyable download link. Review candidates manually.
4. **Export** gives you a Markdown summary, JSON, CSV and a ready-to-copy CLI command or GitHub Actions step. Select rows across pages to export a subset as CSV. Changing filters or sort clears selection.
5. Use **Open JSON report** to re-evaluate a saved result offline, including a CLI batch report. The app rebuilds the comparison from the supplied inventory. It cannot verify the provenance of the file. Shared links contain the pinned inputs and never trigger an automatic live query.

The sidebar keeps saved checks on this device. History is off by default. If enabled it retains the inputs from your last 20 successful individual live checks. Calendar dates use UTC. Preferences, saved checks and history depend on browser storage.

Press `/` to search, `J` or `K` to inspect adjacent files, `Esc` to collapse, `Ctrl/⌘ + Enter` to run and `?` for the guide.

## CLI

Use Node.js 22 or later. There are no runtime npm dependencies.

```sh
git clone https://github.com/Lance-Gan/ReleaseLens.git
cd ReleaseLens
node bin/releaselens.js demo lazygit
node bin/releaselens.js diff sharkdp/bat --from v0.26.1 --to v0.27.0 --format md
```

The following URL check is expected to return `1` because the projected i686 filename is missing.

```sh
node bin/releaselens.js check https://github.com/sharkdp/bat/releases/download/v0.26.1/bat_0.26.1_i686.deb --to v0.27.0
```

For [batch checks](https://lance-gan.github.io/ReleaseLens/#batch), put one check per line, as in [examples/checks.txt](examples/checks.txt). The formats are `owner/repo base [target]` and `asset-url [target]`. Comments start with `#`. You can also use the JSON array downloaded via **Save list**. Each batch accepts 1–25 checks. Inputs are validated before any network request.

```sh
node bin/releaselens.js batch examples/checks.txt --format json > review.json
node bin/releaselens.js batch - --fail-on-missing < examples/checks.txt
node bin/releaselens.js demo llama --all --format json
```

Use `--format text|json|md`. Live CLI checks can read an optional `GITHUB_TOKEN` environment variable. The batch runner shares release reads within one run. A rate limit or rejected credentials stop subsequent calls. Skipped checks count as incomplete.

| Exit | Meaning |
| --- | --- |
| `0` | Selected URL matched, or an advisory diff or batch completed |
| `1` | Unmatched selected asset, or an affected diff or batch with `--fail-on-missing` |
| `2` | Invalid input, network failure or one or more incomplete checks |

## GitHub Action

Add this step before installing a tool. Select **Export → Use in CI or CLI** to generate a step for the comparison you are viewing.

```yaml
- name: Check the upstream archive name
  uses: Lance-Gan/ReleaseLens@v0.2.0
  with:
    url: https://github.com/jesseduffield/lazygit/releases/download/v0.67.0/lazygit_0.67.0_darwin_arm64.tar.gz
    to: v0.68.0
    token: ${{ github.token }}
```

To compare a full release, use `repository: owner/repo` and `from: v1.0.0` in place of `url`. The target defaults to `latest`. To check several dependencies in one step, use `checks` alone with the same text format as the CLI.

```yaml
- name: Report release changes
  uses: Lance-Gan/ReleaseLens@v0.2.0
  with:
    checks: |
      sharkdp/bat v0.26.1 v0.27.0
      jesseduffield/lazygit v0.67.0 v0.68.0
    fail-on-missing: 'false'
    token: ${{ github.token }}
```

The Action fails on unmatched filenames by default. Advisory mode still fails on incomplete checks. The optional token needs read access to the target repository. Review the code and [pin a full commit SHA](https://docs.github.com/en/actions/reference/security/secure-use) when deploying into a controlled workflow.

All checks write a job summary and a `status` output. A single comparison also sets `resolved-tag`, `missing-count` and `added-count`. A batch sets `affected-checks` and `incomplete-checks`. See [action.yml](action.yml) for details.

## Run locally or self-host

| Edition | Start | Data path |
| --- | --- | --- |
| [GitHub Pages](https://lance-gan.github.io/ReleaseLens/) | Open the website | Direct requests to GitHub from the browser |
| [Portable HTML](https://github.com/Lance-Gan/ReleaseLens/releases/latest/download/ReleaseLens.html) | Open the downloaded file or `docs/index.html` | Same as Pages. Examples and JSON reports work offline |
| Node service | Run `npm start` and open [127.0.0.1:4173](http://127.0.0.1:4173) | Same-origin API with 60-second metadata cache |
| Docker | See the [deployment guide](api/README.md) | Non-root container running the same service |

The self-hosted service provides [OpenAPI 3.1](api/openapi.json), health checks, request IDs, a repository allowlist and optional structured logs. For team use, put authentication and TLS at your private ingress. It has one shared repository policy and no user accounts. A server token requires an explicit allowlist. Keep credentials out of reports and URLs.

## What a match means

- ReleaseLens reads [GitHub release metadata](https://docs.github.com/en/rest/releases/releases), checks that the original file exists and substitutes recognizable tag or version tokens in the filename. Names without a recognizable version are kept unchanged.
- The result concerns uploaded filenames only. It does not establish download availability, integrity or runtime compatibility. Sizes and SHA-256 values are reported by GitHub. No binary is fetched or executed.
- Candidate suggestions are constrained by common platform, architecture, accelerator and packaging markers. Names can be misleading. Verify the upstream release notes before changing an install command.
- The table includes one entry per original file plus new names. Multiple old names can map to the same target. GitHub-generated source archives are excluded.
- The app has no analytics. Share links contain repository, tags and sometimes filenames. Only share public inputs. [GitHub rate limits](https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api) apply.

## Development

`npm test` covers comparison rules, metadata, reports, CLI, Action and HTTP behavior. `npm run build` creates `dist/ReleaseLens.html`. See [Contributing](CONTRIBUTING.md) for the three browser engines and the container smoke test.

[Report a reproducible case](https://github.com/Lance-Gan/ReleaseLens/issues/new/choose) · [CI](https://github.com/Lance-Gan/ReleaseLens/actions/workflows/ci.yml) · [MIT license](LICENSE)
