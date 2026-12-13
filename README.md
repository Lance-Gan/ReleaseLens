<p align="center">
  <img src="docs/img/mark.svg" alt="" width="58" height="58">
</p>
<h1 align="center">ReleaseLens</h1>
<p align="center">Check a GitHub download URL before you bump the version in your install script.</p>
<p align="center">
  <a href="https://lance-gan.github.io/ReleaseLens/"><strong>Try it in your browser</strong></a> ·
  <a href="https://github.com/Lance-Gan/ReleaseLens/releases/latest/download/ReleaseLens.html">Download portable HTML</a> ·
  <a href="#cli">CLI</a> · <a href="#github-action">GitHub Action</a> ·
  <a href="README.zh-CN.md">简体中文</a>
</p>

An install script used `bat_0.26.1_i686.deb`. Updating just the version produces `bat_0.27.0_i686.deb`, but [bat v0.27.0](https://github.com/sharkdp/bat/releases/tag/v0.27.0) changed the Debian architecture name to `i386`. ReleaseLens flags the mismatch and points to the new filename for review.

[![ReleaseLens comparing the expected i686 package with the newly named i386 package](media/preview.png)](https://lance-gan.github.io/ReleaseLens/#demo=bat)

## Try a real case

The five examples use local snapshots of public release metadata from December 13, 2026. No GitHub request is made until you run a live check.

| Example | What changed | Source |
| --- | --- | --- |
| [bat](https://lance-gan.github.io/ReleaseLens/#demo=bat) | A Debian package changed names. | [v0.27.0](https://github.com/sharkdp/bat/releases/tag/v0.27.0) |
| [llama.cpp](https://lance-gan.github.io/ReleaseLens/#demo=llama) | Windows CUDA libraries were present, but the CPU build was absent. | [Issue #23771](https://github.com/ggml-org/llama.cpp/issues/23771) |
| [LocalSend](https://lance-gan.github.io/ReleaseLens/#demo=localsend) | A mobile-only hotfix skipped Windows. | [v1.18.1](https://github.com/localsend/localsend/releases/tag/v1.18.1) |
| [Ollama](https://lance-gan.github.io/ReleaseLens/#demo=ollama) | JetPack 5 support ended. | [v0.40.18](https://github.com/ollama/ollama/releases/tag/v0.40.18) |
| [lazygit](https://lance-gan.github.io/ReleaseLens/#demo=lazygit) | The macOS ARM64 archive kept its naming pattern. | [v0.68.0](https://github.com/jesseduffield/lazygit/releases/tag/v0.68.0) |

## Check your own release

1. Copy the URL of an uploaded asset from a fixed GitHub release. Use `https://github.com/owner/repo/releases/download/tag/filename` without a query or fragment.
2. Enter a target tag, including the `v` prefix if present. Leave it blank for GitHub’s `latest` release.
3. Run the check. Review the target release before changing your script. The copy button on a confirmed name gives you its pinned URL.

**Compare releases** checks every filename at once. Filter by unmatched, added or matched names, then inspect an individual row without another API call. Copy Markdown for a pull request, save JSON for automation or share a link with both tags resolved.

The web app is static. Open [the hosted version](https://lance-gan.github.io/ReleaseLens/), double-click `docs/index.html` from your checkout, or download the [single HTML file](https://github.com/Lance-Gan/ReleaseLens/releases/latest/download/ReleaseLens.html). It has no backend, analytics or runtime dependencies.

## CLI

Node.js 22 or newer is sufficient. The CLI runs directly from a checkout.

```sh
git clone https://github.com/Lance-Gan/ReleaseLens.git
cd ReleaseLens
node bin/releaselens.js demo lazygit
```

Check one asset. This example should exit with code `1` and suggest a filename for manual review.

```sh
node bin/releaselens.js check https://github.com/sharkdp/bat/releases/download/v0.26.1/bat_0.26.1_i686.deb --to v0.27.0
```

Compare all filenames, preview a historical gap offline, or check the latest release.

```sh
node bin/releaselens.js diff sharkdp/bat --from v0.26.1 --to v0.27.0 --format md
node bin/releaselens.js demo llama --all --format json
node bin/releaselens.js diff cli/cli --from v2.60.0 --fail-on-missing
```

| Exit | Meaning |
| --- | --- |
| `0` | The file matched, or a whole-release comparison completed in advisory mode. |
| `1` | The selected file did not match. For `diff`, use `--fail-on-missing` to enable this behavior. |
| `2` | The result is inconclusive. Check the input, repository access, API limits or network. |

Output formats are `text`, `json` and `md`. The optional `GITHUB_TOKEN` environment variable is used only for live CLI checks. Run `node bin/releaselens.js --help` for details.

## GitHub Action

Add a step before an install or build job. The JavaScript Action runs directly from the repository, without an install step.

```yaml
- name: Check upstream archive name
  uses: Lance-Gan/ReleaseLens@v0.1.0
  with:
    url: https://github.com/jesseduffield/lazygit/releases/download/v0.67.0/lazygit_0.67.0_darwin_arm64.tar.gz
    to: v0.68.0
    token: ${{ github.token }}
```

To inspect every old filename, replace `url` with `repository: owner/repo` and `from: v1.0.0`. The target defaults to `latest`. The Action fails on an unmatched filename by default. Set `fail-on-missing: 'false'` for an advisory check. API and input errors always fail. The optional token needs read access to repository contents.

The job summary contains a Markdown report. Outputs are `status` (`match`, `review`, `missing` or `changed`), `resolved-tag`, `missing-count` and `added-count`. Counts cover the entire release. In URL mode, only the selected filename determines the verdict.

## What the check establishes

- ReleaseLens reads the original and target asset lists from the [GitHub REST API](https://docs.github.com/en/rest/releases/releases). It confirms the original name first, then substitutes the tag or a recognizable version segment, preserving common versionless names.
- A positive result means an exact filename appears in the target metadata. The tool does not download binaries, validate checksums, test HTTP delivery or establish runtime compatibility.
- Similar new names are heuristic suggestions. The tool checks common OS, CPU, accelerator and packaging markers. It never silently substitutes a candidate. An absent name can be intentional.
- Counts track the original filenames. If several old names resolve to the same target file, the report also shows the distinct target count. GitHub’s automatic source archives are excluded.
- Live browser checks send the repository and tags to GitHub. Public requests are subject to [GitHub rate limits](https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api). Share links include the input in their URL fragment. Only share public examples. The page stores language and appearance preferences locally.

## Development

`npm test` runs the core, API, CLI and Action tests. `npm run build` produces `dist/ReleaseLens.html`. See [CONTRIBUTING.md](CONTRIBUTING.md) for the browser tests and architecture.

Found a naming pattern the checker misses? [Submit a reproducible example](https://github.com/Lance-Gan/ReleaseLens/issues/new/choose).

[MIT](LICENSE) · [Continuous integration](https://github.com/Lance-Gan/ReleaseLens/actions/workflows/ci.yml)
