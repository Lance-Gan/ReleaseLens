'use strict';
const assert = require('node:assert/strict');
const test = require('node:test');
const { once } = require('node:events');
const core = require('../docs/js/engine.js');
const github = require('../docs/js/github.js');
const { createService } = require('../lib/service.js');
const server = require('../scripts/serve.js');

const input = { mode: 'release', repo: 'a/b', from: 'v1', to: 'v2' };
const fixed = { ...input, to: 'v1' };
const digest = 'sha256:' + 'a'.repeat(64);
const fixture = (v, name = 'app-' + v) => ({
  tag_name: v, body: 'private text', author: { login: 'author-name' }, published_at: '2026-01-01T00:00:00Z',
  assets: [{ name, size: 65, digest, state: 'uploaded', url: 'unused', uploader: { login: 'alice' } }],
});
const ok = url => Response.json(fixture(url.split('/').pop()));

test('candidate safety for mixed bitness, OS, accelerators and release variants', () => {
  for (const [a, b] of [['win32', 'win64'], ['win32', 'windows'], ['arm64ec', 'arm64'], ['avx2', 'avx'],
    ['sse4', 'sse3'], ['cu118', 'cu121'], ['ubuntu', 'debian'], ['rocm5', 'rocm6'], ['ppc64', 'ppc64le']]) {
    const name = x => 'sample-application-v1.2.3-' + x + '-artifact.tar.gz';
    assert.deepEqual(core.suggestions(name(a), [name(b)]), []);
  }
  assert.deepEqual(core.suggestions('tool-x64.zip', ['tool-x64.zip']), []);
  for (const invalid of [{ ...input, to: {} }, { ...input, from: ['v1'] }, null, { ...input, repo: ['a/b'] },
    { ...input, from: '\uD800' }, { mode: 'asset', url: [] }]) assert.throws(() => core.normalize(invalid), core.CheckError);
});

test('release metadata is allowlisted and safe even for unusual filenames', async () => {
  const release = fixture('v1', '__proto__');
  release.assets.push({ name: 'toString', size: -1, digest: 'not a hash', state: 'uploaded' });
  const result = await github.run(fixed, { fetcher: () => Response.json(release) });
  assert.deepEqual(result.before.info.__proto__, { size: 65, digest });
  assert.deepEqual(result.before.info.toString, { size: null, digest: null });
  assert.equal(result.before.publishedAt, '2026-01-01T00:00:00.000Z');
  assert.doesNotMatch(JSON.stringify(result), /unused|alice|author-name|private text/);
});

test('tag picker omits drafts and bodies, handles pagination and never follows returned URLs', async () => {
  const rows = Array.from({ length: 30 }, (_, i) => ({ ...fixture('tag' + i), draft: i === 3, prerelease: i === 0 }));
  const tags = await github.tags('a/b', 2, { fetcher(url) {
    assert.equal(url, 'https://api.github.com/repos/a/b/releases?per_page=30&page=2');
    return Response.json(rows);
  } });
  assert.equal(tags.next, 3);
  assert.equal(tags.items.length, 29);
  assert.equal(tags.items[0].prerelease, true);
  assert.ok(!JSON.stringify(tags).includes('private text'));
  for (const page of [-1, 0, 1.3, 101, 'x']) await assert.rejects(github.tags('a/b', page), { code: 'INVALID_PAGE' });
});

test('retry is opt-in, once for temporary failures and never on Retry-After', async () => {
  let calls = 0;
  const result = await github.run(fixed, { retry: true, fetcher: url =>
    ++calls === 1 ? new Response('', { status: 503 }) : ok(url) });
  assert.equal(result.status, 'match');
  assert.equal(calls, 2);
  await assert.rejects(github.run(fixed, { retry: true, fetcher: () => {
    calls++; return new Response('', { status: 503, headers: { 'Retry-After': '60' } });
  } }), { code: 'HTTP_ERROR' });
  assert.equal(calls, 3);
});

test('list changes between page requests cannot produce an incorrect verdict', async () => {
  const assets = Array.from({ length: 100 }, (_, i) => fixture('v1', 'x' + i).assets[0]);
  await assert.rejects(github.run(fixed, { fetcher(url) {
    if (url.includes('/tags/')) return Response.json({ tag_name: 'v1', id: 1, assets });
    if (url.endsWith('page=1')) return Response.json(assets.map(asset => ({ ...asset, name: 'new-' + asset.name })));
    return Response.json([]);
  } }), { code: 'INVALID_RESPONSE' });
});

test('cache coalesces duplicate fetches, expires, bounds memory and never holds failed responses', async () => {
  let calls = 0, time = 0;
  const svc = createService({ now: () => time, ttl: 90, maxEntries: 2, fetcher: url => {
    calls++;
    return calls === 1 ? new Response('', { status: 404 }) : ok(url);
  } });
  await assert.rejects(svc.handle('compare', input), { code: 'NOT_FOUND' });
  const checks = await Promise.all(Array.from({ length: 14 }, () => svc.handle('compare', input)));
  assert.ok(checks.every(r => r.status === 'match'));
  assert.equal(calls, 3);
  await svc.handle('compare', fixed);
  time = 91;
  await svc.handle('compare', input);
  assert.equal(calls, 5);
  await svc.handle('compare', { ...fixed, from: 'v3', to: 'v3' });
  await svc.handle('compare', fixed);
  assert.equal(calls, 7);
  const tiny = createService({ maxBytes: 1, fetcher: url => { calls++; return ok(url); } });
  await tiny.handle('compare', fixed);
  await tiny.handle('compare', fixed);
  assert.equal(calls, 9);
});

test('one caller can leave without cancelling another caller sharing the same release', async () => {
  let finish, requests = 0;
  const svc = createService({ capacity: 1, fetcher: url => new Promise(resolve => {
    requests++; finish = () => resolve(ok(url));
  }) });
  const controller = new AbortController();
  const first = svc.handle('compare', fixed, controller.signal);
  const second = svc.handle('compare', fixed);
  await assert.rejects(svc.handle('compare', { ...fixed, repo: 'a/c' }), { code: 'BUSY' });
  controller.abort();
  await assert.rejects(first, { code: 'CANCELLED' });
  finish();
  assert.equal((await second).status, 'match');
  assert.equal(requests, 1);
});

test('request deadline cancels an abandoned upstream operation', async () => {
  let stopped = false;
  const service = createService({ timeout: 20, fetcher: (_, opts) => new Promise((resolve, reject) => {
    opts.signal.addEventListener('abort', () => { stopped = true; reject(opts.signal.reason); }, { once: true });
  }) });
  await assert.rejects(service.handle('compare', fixed), { code: 'TIMEOUT' });
  assert.ok(stopped);
});

test('token requires a repository allowlist and is never accepted from a caller', async () => {
  assert.throws(() => createService({ token: 'demo' }), /RELEASELENS_REPOS/);
  let count = 0;
  const service = createService({ token: 'demo', repositories: ['a/B'], fetcher(url, init) {
    assert.equal(init.headers.Authorization, 'Bearer demo'); count++;
    return ok(url);
  } });
  await assert.rejects(service.handle('compare', { ...fixed, token: 'foo' }), { code: 'INVALID_REQUEST' });
  await assert.rejects(service.handle('compare', { ...input, repo: 'a/c' }), { code: 'REPO_DENIED' });
  await assert.rejects(service.handle('tags', { repo: 'a/c' }), { code: 'REPO_DENIED' });
  assert.equal(count, 0);
  const result = await service.handle('compare', fixed);
  assert.doesNotMatch(JSON.stringify(result), /demo/);
  assert.equal(count, 1);
});

test('rate limit cooldown rejects repeated calls without consuming more requests', async () => {
  let count = 0;
  const svc = createService({ fetcher() {
    count++;
    return new Response('', { status: 429, headers: { 'Retry-After': '60' } });
  } });
  for (let i = 0; i < 3; i++) await assert.rejects(svc.handle('compare', input), { code: 'RATE_LIMIT' });
  assert.equal(count, 1);
});

test('HTTP contract, input limits, origin restrictions and structured logs', async t => {
  const logs = [];
  const app = server({ api: true, log: record => logs.push(record), fetcher(url) {
    if (url.includes('?per_page')) return Response.json([fixture('v2')]);
    return ok(url);
  } });
  t.after(() => app.close());
  app.listen(0, '127.0.0.1');
  await once(app, 'listening');
  const base = 'http://127.0.0.1:' + app.address().port;
  const request = (body, headers, endpoint = 'compare') => fetch(base + '/api/v1/' + endpoint, {
    method: 'POST', body, headers: { 'Content-Type': 'application/json', ...headers },
  });
  assert.equal((await (await fetch(base + '/healthz')).json()).status, 'ok');
  const spec = await (await fetch(base + '/api/v1/openapi.json')).json();
  assert.equal(spec.info.version, require('../package.json').version);
  assert.ok(spec.paths['/api/v1/compare'].post);
  assert.match(await (await fetch(base)).text(), /data-service="local"/);
  const font = await fetch(base + '/fonts/plex-mono-400.woff2');
  assert.equal(font.headers.get('content-type'), 'font/woff2');
  assert.equal(Buffer.from(await font.arrayBuffer()).toString('ascii', 0, 4), 'wOF2');
  assert.match(await (await fetch(base + '/fonts/OFL-Mono.txt')).text(), /SIL Open Font License/i);
  assert.equal((await fetch(base + '/fonts/README.md')).status, 404);
  assert.equal((await fetch(base + '/package.json')).status, 404);
  assert.equal((await fetch(base + '/api/v1/compare')).status, 405);
  assert.equal((await request('{}', { origin: 'https://example.org' })).status, 403);
  assert.equal((await request('{}', { 'Content-Type': 'text/plain' })).status, 415);
  assert.equal((await request('[')).status, 400);
  assert.equal((await request('a'.repeat(8193))).status, 413);
  const tags = await request('{"repo":"a/b"}', {}, 'tags');
  assert.equal((await tags.json()).items[0].tag, 'v2');
  const res = await request(JSON.stringify(input), { origin: base });
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('cache-control'), 'no-store');
  assert.ok(res.headers.get('x-request-id'));
  assert.equal((await res.json()).status, 'match');
  assert.ok(logs.length > 0);
  assert.deepEqual(Object.keys(logs[0]), ['id', 'route', 'status', 'durationMs']);
});
