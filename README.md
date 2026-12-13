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

An install script uses `bat_0.26.1_i686.deb`. Change the version and you get `bat_0.27.0_i686.deb`, a name absent from [bat v0.27.0](https://github.com/sharkdp/bat/releases/tag/v0.27.0). The release lists `bat_0.27.0_i386.deb`. ReleaseLens highlights the two CPU labels for review. The filenames alone cannot tell you whether these packages are interchangeable.

[![ReleaseLens comparing the expected i686 package with the unconfirmed i386 candidate](media/preview.png)](https://lance-gan.github.io/ReleaseLens/#demo=bat&mode=release)

## Try a real case

The five examples use local snapshots of public release metadata from December 13, 2026. The examples run offline. Browsing tags or starting a live check contacts GitHub.

| Example | What changed | Source |
| --- | --- | --- |
| [bat](https://lance-gan.github.io/ReleaseLens/#demo=bat&mode=release) | An expected `i686` package is absent. An `i386` package is listed. | [v0.27.0](https://github.com/sharkdp/bat/releases/tag/v0.27.0) |
| [llama.cpp](https://lance-gan.github.io/ReleaseLens/#demo=llama) | Windows CUDA libraries were present, but the CPU build was absent. | [Issue #23771](https://github.com/ggml-org/llama.cpp/issues/23771) |
| [LocalSend](https://lance-gan.github.io/ReleaseLens/#demo=localsend) | A mobile-only hotfix skipped Windows. | [v1.18.1](https://github.com/localsend/localsend/releases/tag/v1.18.1) |
| [Ollama](https://lance-gan.github.io/ReleaseLens/#demo=ollama) | JetPack 5 support ended. | [v0.40.18](https://github.com/ollama/ollama/releases/tag/v0.40.18) |
| [lazygit](https://lance-gan.github.io/ReleaseLens/#demo=lazygit) | The macOS ARM64 archive kept its naming pattern. | [v0.68.0](https://github.com/jesseduffield/lazygit/releases/tag/v0.68.0) |

## Review a release

1. [Open a comparison](https://lance-gan.github.io/ReleaseLens/#demo=bat&mode=release). Edit the repository and two tags, or select **URL** and enter a GitHub release download URL without a query or fragment. An empty target resolves to GitHub's latest release. Start a live check when ready.
2. **Read the paths.** Top endpoints are original files, bottom endpoints are targets. A line means the projected name exists. A cross marks an absent name and a plus marks an addition. Select a count to filter or a path to locate a file. On large releases, selecting a group filters by status.
3. **Inspect a file.** Compare the original, projected and candidate names. Copy a target URL from an exact match or an added file. Select a SHA-256 value to compare it with a pasted hash or a local file up to 64 MiB. Supported browsers compute the digest locally. Nothing is uploaded.
4. **Track the review.** Search, filter, or switch to paired filenames. Press `V` to mark a file viewed for this comparison. The viewed flag has no effect on the result. Select rows across pages for a CSV subset. Changing the filters or sort clears the selection.
5. **Export** a report or copy the CLI command or GitHub Actions step. **Open JSON report** recalculates a saved comparison or batch from the supplied inventory offline. Verify its source separately. Share links contain pinned inputs and never trigger an automatic query.

In **Batch checks**, preview the parsed list and fix invalid lines before starting. If you cancel a running batch, completed checks stay available for review.

Saved inputs live in this browser. History is off by default. If enabled it retains the inputs from the last 20 successful individual live checks. Calendar dates use UTC.

Press `/` to search, `J` or `K` to inspect adjacent files, `Esc` to collapse, `Ctrl/⌘ + Enter` to run and `?` for the guide. On the diagram, use `←` or `→` to move and `Enter` to select. To disable single-key shortcuts, open the guide.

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
  uses: Lance-Gan/ReleaseLens@v0.3.0
  with:
    url: https://github.com/jesseduffield/lazygit/releases/download/v0.67.0/lazygit_0.67.0_darwin_arm64.tar.gz
    to: v0.68.0
    token: ${{ github.token }}
```

To compare a full release, use `repository: owner/repo` and `from: v1.0.0` in place of `url`. The target defaults to `latest`. To check several dependencies in one step, use `checks` alone with the same text format as the CLI.

```yaml
- name: Report release changes
  uses: Lance-Gan/ReleaseLens@v0.3.0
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
- The result concerns uploaded filenames only. It does not establish download availability, integrity or runtime compatibility. GitHub supplies sizes and SHA-256 values where available. A local hash match establishes agreement with the displayed digest only. No binary is fetched or executed.
- Candidate suggestions are constrained by common platform, architecture, accelerator and packaging markers. Names can be misleading. Verify the upstream release notes before changing an install command.
- The list includes one entry per original file plus new names. Multiple old names can map to the same target. GitHub-generated source archives are excluded.
- The app has no analytics. Share links contain repository, tags and sometimes filenames. Only share public inputs. [GitHub rate limits](https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api) apply.

## Development

`npm run typecheck` checks the comparison engine, filename tokens and connection model. `npm test` covers comparison rules, metadata, reports, CLI, Action and HTTP behavior. `npm run build` creates `dist/ReleaseLens.html`. See [Contributing](CONTRIBUTING.md) for the three browser engines and the container smoke test.

See [the design notes](DESIGN.md) for the visual rules and interaction model. [IBM Plex fonts](docs/fonts/README.md) are bundled under the SIL Open Font License 1.1.

[Report a reproducible case](https://github.com/Lance-Gan/ReleaseLens/issues/new/choose) · [CI](https://github.com/Lance-Gan/ReleaseLens/actions/workflows/ci.yml) · [MIT license](LICENSE)
