# Self-hosting ReleaseLens

The same JS comparison engine runs in all editions. GitHub Pages and the portable HTML query GitHub directly. The Node service serves the UI and uses a same-origin API. It holds a bounded, short-lived metadata cache in memory. No database or runtime npm packages are needed.

## Start locally

From a checkout with Node.js 22 or later, run `npm start`. Open [127.0.0.1:4173](http://127.0.0.1:4173). A live result says **Self-hosted**. Examples and imported reports still work without GitHub access.

For a container, build from the repository root and bind only to loopback for local use.

```sh
docker build -t releaselens:0.4.0 .
docker run --rm --read-only --cap-drop ALL --security-opt no-new-privileges \
  -p 127.0.0.1:4173:4173 releaselens:0.4.0
```

## Deployment boundary

Use a private network. Put a TLS reverse proxy and the team's authentication and authorization layer in front of **all** routes before serving other users. Preserve the external Host header. No built-in user accounts, tenant isolation, SSO or durable audit log are provided. The origin checks protect the browser boundary. A non-browser client can send its own Host or omit Origin.

The service uses one fixed GitHub access policy for every caller. **Anyone with access to this instance can read release metadata for all allowed repositories.** Use separate deployments for distinct access groups. Restrict direct access to the backend port. For a trusted deployment, set the exact HTTPS origin and bind interface. Add proxy request limits. The process only needs outbound HTTPS access to api.github.com and does not follow redirects.

| Environment variable | Default | Use |
| --- | --- | --- |
| `PORT` | `4173` | HTTP listen port |
| `RELEASELENS_BIND` | `127.0.0.1` in Node, `0.0.0.0` inside Docker | Set an explicit origin for a non-loopback bind |
| `RELEASELENS_ORIGIN` | Loopback hosts in Node, `http://127.0.0.1:4173` in Docker | Exact public origin including scheme and non-default port. Omit the trailing slash. Mount at the origin root |
| `RELEASELENS_REPOS` | Empty | Comma-separated `owner/repo` names, e.g. `sharkdp/bat,cli/cli`. Empty allows public repositories with unauthenticated GitHub access |
| `RELEASELENS_TOKEN` | Unset | Optional server secret. A non-empty allowlist is mandatory when set. Use minimum read permissions for the selected repositories |
| `RELEASELENS_LOG` | Unset | `1` writes request ID, route name, response status and duration as JSON on stdout |

Inject the optional token at runtime via your secret manager. Never add it to the HTML, a request body, a URL, a container image or a shared report. The server ignores the generic `GITHUB_TOKEN` variable. The CLI reads it separately. See [GitHub access requirements](https://docs.github.com/en/rest/releases/releases) and [REST best practices](https://docs.github.com/en/rest/using-the-rest-api/best-practices-for-using-the-rest-api).

## HTTP API

[OpenAPI 3.1 contract](openapi.json). A running server also publishes it at `GET /api/v1/openapi.json`. Each response carries an `X-Request-Id` header. Send JSON bodies of at most 8 KiB. Browser clients must be same-origin. There is no cross-origin API on GitHub Pages.

```sh
curl -fsS http://127.0.0.1:4173/healthz

curl -fsS http://127.0.0.1:4173/api/v1/tags \
  -H 'Content-Type: application/json' \
  -d '{"repo":"sharkdp/bat","page":1}'

curl -fsS http://127.0.0.1:4173/api/v1/compare \
  -H 'Content-Type: application/json' \
  -d '{"mode":"release","repo":"sharkdp/bat","from":"v0.26.1","to":"v0.27.0"}'

curl -fsS http://127.0.0.1:4173/api/v1/compare \
  -H 'Content-Type: application/json' \
  -d '{"mode":"asset","url":"https://github.com/sharkdp/bat/releases/download/v0.26.1/bat_0.26.1_i686.deb","to":"v0.27.0"}'
```

- `GET /healthz` checks process liveness. It makes no upstream call.
- `POST /api/v1/tags` returns `items` and `next`. Request the next page explicitly. Each upstream page has up to 30 rows. Drafts are omitted.
- `POST /api/v1/compare` returns HTTP 200 for a completed comparison, including an unmatched file. Omit `to` for GitHub's latest release.
- `match` means all projected filenames exist for a whole release, or the selected filename exists for a URL. `changed` indicates at least one unmatched original filename in whole-release mode. `review` and `missing` indicate a selected file without an exact match, with and without suggestions respectively.
- Counts apply to the whole release. `rows` maps each source filename to an expected name and a presence flag. `matchedTargets` counts distinct target files. `added` lists names with no source mapping.
- `before.info` and `after.info` map names to bytes and GitHub-reported digests. Either value can be null. Results never certify availability or binary integrity.
- For batches, the browser calls this endpoint sequentially. It can open JSON reports locally without uploading them.

## Failure handling and operations

| Status | Meaning | Handling |
| --- | --- | --- |
| 400, 405, 413, 415 | Invalid input, method, size or type | Check the input contract |
| 403 | Unaccepted origin, Host or repository | Verify proxy and allowlist settings |
| 404, 422 | Release, source filename or source inventory unavailable | Check the exact tag, asset and visibility |
| 409 | Release upload in progress | Wait for publication to finish |
| 429 | GitHub rate limit | Respect `Retry-After` when provided |
| 502, 503, 504 | Upstream error, queue full or timeout | Retry later. Keep unknown outcomes separate from missing files |

Cache TTL is 60 seconds. Each process stores up to 96 entries or 12 MiB of serialized metadata. Requests for the same release share one fetch. Distinct reads queue serially with a limit of eight outstanding keys. Disconnecting the last subscriber cancels its upstream job. A single request has a 45-second deadline. GitHub pagination stops after 20 pages of 100 assets and an incomplete inventory yields an error. The service retries a 502, 503 or 504 once when GitHub has not supplied a retry delay.

Use the health endpoint for a process probe and a known, allowlisted comparison for a separate upstream check. Results are cached per process. Restarting clears the cache. Logs are optional and omit repository names, URLs and tokens. Monitor status codes, latency and rate-limit responses externally. There is no request telemetry service.

For upgrades, keep the previous image available, build from a reviewed tag, run `npm run test:container`, then test a known comparison before switching traffic. To roll back, point the proxy at the previous image and restore its configuration. No database migration is required.
