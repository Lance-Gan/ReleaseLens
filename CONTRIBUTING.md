# Contributing

A useful bug report includes a public GitHub release, the original asset name, a target tag and what you expected. The [issue form](https://github.com/Lance-Gan/ReleaseLens/issues/new/choose) asks for those details. Remove credentials, private URLs and personal paths.

## Local checks

Use Node.js 22 or later. Run these commands from the project root.

```sh
npm ci --ignore-scripts
npm run typecheck
npm test
npm run build
npx playwright install chromium firefox webkit
npm run test:browser
BROWSER=firefox npm run test:browser
BROWSER=webkit npm run test:browser
npm run test:container
```

The type check covers the comparison engine, filename tokens, release paths and their shared contracts. It also runs automatically before `npm run test:browser`.

The browser suite uses fixtures and loopback servers. Build the portable file first. Chromium also runs automated accessibility checks. Check focus order, screen-reader announcements and zoom manually when changing an interaction. The container smoke test needs Docker and a Node 24 base image. The test starts an isolated container on a read-only filesystem without an external network.

`npm start` serves the UI and the metadata API at [127.0.0.1:4173](http://127.0.0.1:4173). To check the static mode, open `docs/index.html` without a server. The UI must keep working in both modes. The build output in `dist` stays out of Git.

## Code map

| Location | Responsibility |
| --- | --- |
| `docs/js/engine.js` | URL and tag parsing, projection, exact matches and review suggestions |
| `docs/js/github.js` | Fixed GitHub API endpoints, authentication, timeouts and complete inventories |
| `docs/js/checks.js` | Validation, pinning, batch execution and release reuse |
| `docs/js/artifacts.js`, `docs/js/report.js` | Validated JSON replay, workflow snippets, Markdown, CSV and errors |
| `docs/js/inventory.js`, `docs/js/table.js` | File queries, sorting, selection and review navigation |
| `docs/js/evidence.js`, `docs/js/map.js`, `docs/js/inspector.js` | Token comparison, release paths, file evidence and local SHA-256 checks |
| `types/model.d.ts`, `tsconfig.json` | Shared comparison types and static checks |
| `docs/js/ui.js`, `docs/js/workflow.js`, `docs/js/app.js` | Shared controls, local storage, navigation and async UI state |
| `lib/service.js`, `scripts/serve.js`, `api/` | Bounded self-hosted service, HTTP contract and deployment instructions |
| `bin/releaselens.js`, `lib/action.js`, `action.yml` | CLI and GitHub Action |

## Making a change

Read [the review workflow and visual rules](DESIGN.md) before changing the workspace.

- Cover each comparison rule with a regression test. Never substitute a heuristic candidate for an exact filename.
- Keep API reads restricted to GitHub metadata. Validate malformed and partial inputs before producing a verdict.
- Change both languages in `docs/js/i18n.js` and report messages in `docs/js/report.js`. Preserve the old share-link format and offline workflow.
- For new examples, include only public release tags, timestamps, asset names, sizes, digests and URLs. Document the snapshot date and link to the release.
- Keep the OpenAPI contract, examples and response tests in sync. Avoid live credentials in test fixtures and screenshots.
- For a release, align the package version, contract, UI, asset query strings in `docs/index.html`, snippets, docs and tests. Build twice, check the portable file and verify the published artifact SHA-256.

Pull requests should describe the user-visible problem, a minimal reproduction and the checks you ran.
