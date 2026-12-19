<p align="center"><img alt="" src="docs/img/mark.svg" width="48" height="48"></p>
<h1 align="center">ReleaseLens</h1>
<p align="center"><strong>Find missing GitHub release files before a version bump breaks your install script.</strong></p>
<p align="center">
  <a href="https://lance-gan.github.io/ReleaseLens/#demo=bat&amp;mode=release"><strong>Try the live app</strong></a> ·
  <a href="https://github.com/Lance-Gan/ReleaseLens/releases/latest/download/ReleaseLens.html">Download portable HTML</a> ·
  <a href="#cli">CLI</a> · <a href="#github-action">GitHub Action</a> · <a href="api/README.md">Self-host</a> ·
  <a href="README.zh-CN.md">简体中文</a>
</p>

The new release exists. Does the file your script requests still exist?

ReleaseLens compares the assets attached to two GitHub releases. Give it a repository and two tags, or paste one versioned download URL. It shows the exact names your script would request, where they appear in the new release and which ones need a closer look.

<p align="center">
  <a href="https://lance-gan.github.io/ReleaseLens/watch/?film=trailer&amp;lang=en"><img src="docs/watch/trailer-en.jpg" width="49%" alt="Play the 30-second product film showing the change from i686 to a possible i386 replacement"></a>
  <a href="https://lance-gan.github.io/ReleaseLens/watch/?film=demo&amp;lang=en"><img src="docs/watch/demo-en.jpg" width="49%" alt="Play the 1 minute 45 second walkthrough with eight chapters"></a>
</p>
<p align="center">
  <a href="https://lance-gan.github.io/ReleaseLens/watch/?film=trailer&amp;lang=en"><strong>Product film · 0:30</strong></a> ·
  <a href="https://github.com/Lance-Gan/ReleaseLens/releases/download/v0.4.0/ReleaseLens-Trailer.mp4">MP4 1080p</a> &nbsp; &nbsp;
  <a href="https://lance-gan.github.io/ReleaseLens/watch/?film=demo&amp;lang=en"><strong>Walkthrough · 1:45</strong></a> ·
  <a href="https://github.com/Lance-Gan/ReleaseLens/releases/download/v0.4.0/ReleaseLens-Demo.mp4">MP4 1080p</a>
</p>

Both videos have English and Chinese editions, on-screen instructions and a clickable transcript. Choose a cover to watch or jump to [a live comparison](https://lance-gan.github.io/ReleaseLens/watch/?film=demo&lang=en&t=8), [SHA-256](https://lance-gan.github.io/ReleaseLens/watch/?film=demo&lang=en&t=59), [reports](https://lance-gan.github.io/ReleaseLens/watch/?film=demo&lang=en&t=69) or [batch checks](https://lance-gan.github.io/ReleaseLens/watch/?film=demo&lang=en&t=84).

## Your first review

[Open the bat example](https://lance-gan.github.io/ReleaseLens/#demo=bat&mode=release). You can also open the downloaded `ReleaseLens.html` directly. The example works offline, without an account or token. The app starts in English. Choose **中文** to switch languages. Your choice is remembered when browser storage is available.

An install script uses `bat_0.26.1_i686.deb`. Updating only the version in the script would request a file absent from [bat v0.27.0](https://github.com/sharkdp/bat/releases/tag/v0.27.0).

| What to check | Filename | What the release lists |
| --- | --- | --- |
| Original | `bat_0.26.1_i686.deb` | Present in v0.26.1 |
| Expected after the bump | `bat_0.27.0_i686.deb` | Missing from v0.27.0 |
| Candidate | `bat_0.27.0_i386.deb` | Present with a different CPU label |

[![The bat example. Column A contains the original files, column B contains the target files, and the inspector compares i686 and i386.](media/preview.png)](https://lance-gan.github.io/ReleaseLens/#demo=bat&mode=release)

1. **Read A and B.** Each release contains 21 files. Eighteen projected names match, three are absent and three are new. A and B have independent numbering. Follow the paths between them.
2. **Inspect the change.** In the example, A01 ends in a cross. The dotted line with a question mark leads to B08. Click **Locate candidate** to inspect it, then **Back to original** to return. Only a solid line confirms the expected filename. A plus marks a new target.
3. **Decide what to change.** Check the release notes and CPU requirements before substituting `i386`. A similar name is only a lead. To see an exact match, press `Ctrl K` or `⌘ K`, type `amd64.deb` and select `bat_0.26.1_amd64.deb`. Its expected target is `bat_0.27.0_amd64.deb`.

**Scope.** ReleaseLens reads release metadata. It does not download or run upstream binaries, test HTTP availability of a download, or establish compatibility. A match confirms that the projected filename appears in the selected target inventory.

## Check your own release

### Compare two tags

1. Select **Releases**. Enter an `owner/repo`, a base tag in A and a target tag in B. You can also open **Commands** with `Ctrl K` or `⌘ K` and paste this line.

   ```text
   sharkdp/bat v0.26.1 v0.27.0
   ```

2. Press **Enter** to fill the fields. Select **Compare** or press `Ctrl Enter` / `⌘ Enter` to run. **Check live** refreshes an existing result. Opening a tag picker also contacts GitHub. A blank target uses GitHub’s latest release. Use an explicit tag to reproduce a result.
3. Filter by **Unmatched** to see which original names need attention. Press `V` to mark a file viewed, then `]` to move to the next change. Select **All** to restore the full list. The live ordering can differ from the example, so locate a file by its name.

[![One line in the command panel fills the repository and both tags](media/commands.png)](https://lance-gan.github.io/ReleaseLens/watch/?film=demo&lang=en&t=8)

### Check a single download URL

Use this when maintaining an installer, Dockerfile or bootstrap script. Select **URL**, paste the **original** GitHub release asset URL and set the target to `v0.27.0`.

```text
https://github.com/sharkdp/bat/releases/download/v0.26.1/bat_0.26.1_i686.deb
```

Select **Check URL**. You should get **Possible rename**. The original must belong to a fixed release tag. Use the GitHub asset link without a query string or fragment. The link to a release page, a moving `latest/download` URL and temporary redirect URLs are unsuitable inputs.

To reuse a comparison you already ran, select an original file and choose **Check this URL** in the inspector. [Watch the file review](https://lance-gan.github.io/ReleaseLens/watch/?film=demo&lang=en&t=22).

### Inspect sizes and SHA-256

Click a rounded size to see its exact byte count. When the release supplies a SHA-256 digest, select the digest for the file you intend to verify. Paste a value or choose a local file up to **64 MiB**. Hashing stays in the browser. For a larger file, calculate its digest separately and paste the result.

<p align="center"><a href="https://lance-gan.github.io/ReleaseLens/watch/?film=demo&amp;lang=en&amp;t=59"><img src="media/checksum.png" width="530" alt="The digest comparison highlights the first group after one digit was deliberately changed"></a></p>

The walkthrough changes one digit on purpose. If your own result differs, check the selected file and the digest source before using it. Agreement only establishes a match with the displayed value.

## Keep or share a review

| Goal | Where to go | What you get |
| --- | --- | --- |
| Discuss a change | **Export → Copy Markdown** | A review summary for an issue or pull request |
| Reopen the same inventory offline | **Export → Download JSON** | A snapshot you can load from **ReleaseLens → Open JSON report** |
| Run the check again | **Share** or the star | Pinned inputs. Opening a shared link waits for you to start the request |
| Audit selected files | Tick files across pages and choose **CSV** | The selected rows. Changing filters clears the selection |
| Automate it | **Export → Use in CI or CLI** | A workflow step and command with the resolved tags |

**Try it offline.** Download [the bat JSON report](examples/bat-review.json) or [the three-check report](examples/batch-review.json) using GitHub’s **Download raw file** button. Open it from the ReleaseLens menu. The app reconstructs the comparison from the file inventories and labels the result **Imported**. Imported data is only as trustworthy as its source. JSON reports can be up to 16 MiB.

## Batch checks

[Open Batch checks](https://lance-gan.github.io/ReleaseLens/#batch) from the ReleaseLens menu and select **Use sample list**. The editor accepts 1–25 checks, one per line. Click a line number in the preview to select the corresponding text. Review the tags, then choose **Run checks**.

[![The batch editor with the second source line selected and its corresponding check highlighted](media/batch.png)](https://lance-gan.github.io/ReleaseLens/watch/?film=demo&lang=en&t=84)

```text
https://github.com/sharkdp/bat/releases/download/v0.26.1/bat_0.26.1_i686.deb v0.27.0
https://github.com/jesseduffield/lazygit/releases/download/v0.67.0/lazygit_0.67.0_darwin_arm64.tar.gz v0.68.0
localsend/localsend v1.18.0 v1.18.1
```

The recorded run returned **1 passed, 2 affected, 0 incomplete**. The lazygit archive matched. The bat URL and LocalSend release need review. Open an individual result to inspect it. If you cancel, completed results remain available.

- Use `owner/repo base [target]` or `asset-url [target]`. Blank lines and lines beginning with `#` are ignored.
- **Save list** exports inputs for another run. **Download JSON** in the results saves the report for offline review. You can also import a UTF-8 text file such as [checks.txt](examples/checks.txt) or the saved JSON array, up to 256 KiB.
- The runner validates inputs first and reuses release data within a run. Rate limits or rejected credentials stop subsequent requests. Skipped checks count as incomplete.

## Keyboard shortcuts

| Key | Action |
| --- | --- |
| `Ctrl K` / `⌘ K` | Find a command, jump to a filename or fill in one comparison |
| `Ctrl Enter` / `⌘ Enter` | Run a check |
| `/` | Focus file search |
| `J` / `K` | Inspect the next or previous item |
| `]` / `[` | Jump to the next or previous change |
| `V` | Toggle viewed status in this comparison |
| Arrow keys, then `Enter` | Navigate and select a path when the connections have focus |
| `Esc` | Close a panel, restore edited inputs or cancel an active check |
| `?` | Open the guide, watch the walkthrough or disable single-key shortcuts |

**View settings** control grouping, spacing and pagination. Sorting manually pauses grouping. Drag the inspector divider, or focus it and use the arrow keys. `Home` resets its width. Switch to the wrapping list for long names. On narrow screens the inspector opens under the selected file.

## CLI

Use Node.js 22 or later. The CLI has no runtime npm dependencies.

```sh
git clone https://github.com/Lance-Gan/ReleaseLens.git
cd ReleaseLens
node bin/releaselens.js demo lazygit
```

The offline demo should show `MATCH` and 14 matching names. Run a live diff or save a batch report next.

```sh
node bin/releaselens.js diff sharkdp/bat --from v0.26.1 --to v0.27.0 --format md
node bin/releaselens.js batch examples/checks.txt --format json > review.json
node bin/releaselens.js batch - --fail-on-missing < examples/checks.txt
```

The last batch command uses `--fail-on-missing`. With the sample list it exits with `1` because two checks need review. The following single-file check also returns `1` because the expected i686 package is absent.

```sh
node bin/releaselens.js check https://github.com/sharkdp/bat/releases/download/v0.26.1/bat_0.26.1_i686.deb --to v0.27.0
```

Choose `--format text`, `--format md` or `--format json`. The CLI can read `GITHUB_TOKEN` from the environment. Use `--help` for all flags or `demo llama --all` to inspect another offline release.

| Exit | Meaning |
| --- | --- |
| `0` | The selected filename matched, or an advisory diff or batch completed |
| `1` | The selected file is unmatched, or a strict diff or batch found missing names |
| `2` | Invalid input, a failed request or an incomplete check |

## GitHub Action

Save this workflow as `.github/workflows/check-release.yml`. Run **Check release** manually from the Actions tab to check a known matching archive. To guard an installation job, place the same step before the download.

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

To compare a complete release, replace `url` with `repository` and `from`. Omit `to` for the latest release. For several checks, use the following step in the same job. Supply `checks` alone instead of the individual URL and tag fields.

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

The Action fails on missing names by default. Advisory mode still fails on incomplete checks. It writes a job summary and a `status` output. A single check also sets `resolved-tag`, `missing-count` and `added-count`. Batches set `affected-checks` and `incomplete-checks`. See [action.yml](action.yml). For controlled workflows, review the code and [pin a full commit SHA](https://docs.github.com/en/actions/reference/security/secure-use).

## Run locally or self-host

| Edition | How to start | Where live requests go |
| --- | --- | --- |
| [Web app](https://lance-gan.github.io/ReleaseLens/) | Open the site | Browser to GitHub |
| [Portable HTML](https://github.com/Lance-Gan/ReleaseLens/releases/latest/download/ReleaseLens.html) | Open the downloaded file | Browser to GitHub. Examples and report replay work offline |
| Node service | Run `npm start`, then open [127.0.0.1:4173](http://127.0.0.1:4173) | Same-origin API with a 60-second metadata cache |
| Docker | Follow the [deployment guide](api/README.md) | The same API in a non-root container |

With the local service running, try a comparison from a second terminal.

```sh
curl -fsS http://127.0.0.1:4173/api/v1/compare \
  -H 'Content-Type: application/json' \
  -d '{"mode":"release","repo":"sharkdp/bat","from":"v0.26.1","to":"v0.27.0"}'
```

A completed comparison returns HTTP 200 even when names are missing. Check `counts.missing` in the JSON. [OpenAPI 3.1](api/openapi.json) describes the endpoints. A server token requires an explicit repository allowlist. The service has a shared policy and no user accounts. For team deployments, put authentication and TLS at your private ingress.

## Examples and limits

| Offline example | What to look for | Upstream |
| --- | --- | --- |
| [bat](https://lance-gan.github.io/ReleaseLens/#demo=bat&mode=release) | An expected `i686` name is missing | [v0.27.0](https://github.com/sharkdp/bat/releases/tag/v0.27.0) |
| [llama.cpp](https://lance-gan.github.io/ReleaseLens/#demo=llama) | Windows CUDA libraries without the CPU build | [Issue #23771](https://github.com/ggml-org/llama.cpp/issues/23771) |
| [LocalSend](https://lance-gan.github.io/ReleaseLens/#demo=localsend) | A mobile hotfix omitted the Windows installer | [v1.18.1](https://github.com/localsend/localsend/releases/tag/v1.18.1) |
| [Ollama](https://lance-gan.github.io/ReleaseLens/#demo=ollama) | JetPack 5 support ended | [v0.40.18](https://github.com/ollama/ollama/releases/tag/v0.40.18) |
| [lazygit](https://lance-gan.github.io/ReleaseLens/#demo=lazygit) | The macOS ARM64 naming pattern held | [v0.68.0](https://github.com/jesseduffield/lazygit/releases/tag/v0.68.0) |

- Examples use public inventories saved on December 13, 2026. The two downloadable JSON reports were captured on December 14, 2026. Dates in the app use UTC. A new live check can return different results.
- ReleaseLens reads [release metadata](https://docs.github.com/en/rest/releases/releases). It substitutes recognizable tag or version tokens and keeps unversioned names unchanged. Multiple base names can point to one target. GitHub-generated source archives are excluded.
- If a tag is missing, check the spelling and whether the release is public. For [rate limits](https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api), retry after the reset or use a saved report.
- There are no analytics. Saved inputs stay in your browser. Optional history is off by default and retains up to 20 successful single live checks. Shared URLs can contain repository names, tags and filenames. Only share public inputs.

## Development

Run `npm ci --ignore-scripts`, `npm run typecheck`, `npm test` and `npm run build` to create `dist/ReleaseLens.html`. The [contributor guide](CONTRIBUTING.md) covers browser tests, media checks and containers.

[Design notes](DESIGN.md) · [Report a problem](https://github.com/Lance-Gan/ReleaseLens/issues/new/choose) · [CI](https://github.com/Lance-Gan/ReleaseLens/actions/workflows/ci.yml) · [MIT license](LICENSE)
