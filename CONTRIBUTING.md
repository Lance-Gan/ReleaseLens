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

The surface tests check endpoint alignment after resizing and scrolling, visibility of candidate evidence, keyboard navigation and restoration of the original filter. The browser suite uses fixtures and loopback servers. Build the portable file first. Chromium also runs automated accessibility checks. Check focus order, screen-reader announcements and zoom manually when changing an interaction. The container smoke test needs Docker and a Node 24 base image. The test starts an isolated container on a read-only filesystem without an external network.

`npm start` serves the UI and the metadata API at [127.0.0.1:4173](http://127.0.0.1:4173). To check the static mode, open `docs/index.html` without a server. The UI must keep working in both modes. The build output in `dist` stays out of Git.

## Film and guide checks

Both READMEs link to the static player under `docs/watch/`. The API server, container and portable app leave the films out of their payloads. The help dialog links to the hosted walkthrough. The app never needs to fetch a movie to compare files.

- Open `docs/watch/index.html` to check both films, their chapter lists, transcripts and language links. Serve `docs/` with a local static server to check WebVTT captions, which browsers may block on file URLs. Try a narrow viewport and a keyboard-only session.
- Keep `timeline.js`, the English and Chinese cues, artwork and links in sync. Use the real app and public release inventories for captures. Reopen both reports in `examples/` and check the expected counts documented in the guide.
- For a release, decode the full H.264/AAC movies, check the starts of chapters, verify subtitle tracks in the 1080p downloads and test the published timestamp links. Verify every release asset against the checksum file.

## Code map

| Location | Responsibility |
| --- | --- |
| `docs/js/engine.js` | URL and tag parsing, projection, exact matches and review suggestions |
| `docs/js/github.js` | Fixed GitHub API endpoints, authentication, timeouts and complete inventories |
| `docs/js/checks.js` | Validation, pinning, batch execution and release reuse |
| `docs/js/artifacts.js`, `docs/js/report.js` | Validated JSON replay, workflow snippets, Markdown, CSV and errors |
| `docs/js/inventory.js`, `docs/js/table.js` | File queries, sorting, selection and review navigation |
| `docs/js/layout.js`, `docs/js/map.js`, `docs/js/plane.js` | Independent release axes, windowed file controls and interactive SVG paths |
| `docs/js/evidence.js`, `docs/js/inspector.js` | Literal names, token differences, size comparison and local SHA-256 checks |
| `docs/js/commands.js` | Keyboard command search and file navigation |
| `docs/watch/`, `media/` | Player, captions, chapter timings, web movies and guide screenshots |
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
