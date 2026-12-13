'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync, spawnSync } = require('node:child_process');
const { mkdtempSync, readFileSync, rmSync } = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const github = require('../docs/js/github.js');
const report = require('../docs/js/report.js');
const { action, inputs } = require('../lib/action.js');
const { parse } = require('../bin/releaselens.js');
const cli = path.resolve(__dirname, '../bin/releaselens.js');
const ok = data => Response.json(data);
const url = 'https://github.com/team/tool/releases/download/v1.0/tool-1.0.zip';
const input = { mode: 'asset', url, to: 'v2.0' };
const mock = (tag, name) => ({ tag_name: tag, assets: [{ name, state: 'uploaded' }] });

test('the CLI has a useful help screen without sign-in or setup', () => {
  const result = execFileSync(process.execPath, [cli, '--help'], { encoding: 'utf8' });
  assert.match(result, /releaselens check/);
  assert.match(result, /releaselens diff/);
});

test('CLI explanations, JSON, Markdown and exit codes agree', () => {
  for (const [args, status] of [
    [['demo', 'bat', '--format', 'json'], 1],
    [['demo', 'lazygit', '--format', 'md'], 0],
    [['demo', 'llama', '--all'], 0],
    [['demo', 'llama', '--all', '--fail-on-missing'], 1],
    [['check', 'https://example.org/file', '--format', 'json'], 2],
    [['diff', 'demo/test'], 2], [['demo', 'missing-demo'], 2], [['--unknown'], 2],
  ]) {
    const proc = spawnSync(process.execPath, [cli, ...args], { encoding: 'utf8' });
    assert.equal(proc.status, status, proc.stderr);
    if (args.includes('json')) {
      const result = JSON.parse(proc.stdout);
      if (status === 1) assert.equal(result.status, 'review');
      if (status === 2) assert.equal(result.error, 'INVALID_URL');
    }
    if (args.includes('md')) assert.match(proc.stdout, /### ReleaseLens/);
  }
});

test('bad flag combinations are rejected', () => {
  for (const args of [['check', url, '--all'], ['demo', 'bat', '--to', 'x'], ['demo', '--format', 'other'],
    ['check', url, '--from', 'v2'], ['diff', 'team/tool', '--to', ''], ['demo', 'bat', 'extra']]) {
    assert.throws(() => parse(args));
  }
});

test('latest resolves to the API tag and only metadata is fetched', async () => {
  const calls = [];
  const result = await github.run({ ...input, to: 'latest' }, { fetcher: async (endpoint, init) => {
    calls.push(endpoint);
    assert.equal(init.redirect, 'error');
    assert.equal(init.credentials, 'omit');
    assert.ok(!init.headers.Authorization);
    assert.equal(init.method, 'GET');
    return ok(endpoint.endsWith('latest') ? mock('v2.0', 'tool-2.0.zip') : mock('v1.0', 'tool-1.0.zip'));
  } });
  assert.deepEqual(calls, [
    'https://api.github.com/repos/team/tool/releases/tags/v1.0',
    'https://api.github.com/repos/team/tool/releases/latest',
  ]);
  assert.equal(result.after.tag, 'v2.0');
  assert.equal(result.status, 'match');
});

test('slash tags are encoded and a same-tag check only reads once', async () => {
  let calls = 0;
  const response = await github.run({ mode: 'release', repo: 'team/tool', from: 'cli/v1', to: 'cli/v1' },
    { token: 'test-value', fetcher: async (endpoint, options) => {
      assert.ok(endpoint.endsWith('/tags/cli%2Fv1'));
      assert.equal(options.headers.Authorization, 'Bearer test-value');
      calls++;
      return ok(mock('cli/v1', 'tool.tgz'));
    } });
  assert.equal(calls, 1);
  assert.equal(response.status, 'match');
  assert.ok(!JSON.stringify(response).includes('test-value'));
});

test('bad URL is rejected before any request, source typo before the second', async () => {
  let count = 0;
  const fetcher = async () => { count++; return ok(mock('v1.0', 'actual-file')); };
  await assert.rejects(github.run({ ...input, url: 'https://example.org/a' }, { fetcher }), { code: 'INVALID_URL' });
  assert.equal(count, 0);
  await assert.rejects(github.run(input, { fetcher }), { code: 'SOURCE_MISSING' });
  assert.equal(count, 1);
});

for (const [status, headers, code] of [
  [401, {}, 'UNAUTHORIZED'], [403, {}, 'FORBIDDEN'], [404, {}, 'NOT_FOUND'],
  [403, { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': '1900000000' }, 'RATE_LIMIT'],
  [429, {}, 'RATE_LIMIT'], [503, {}, 'HTTP_ERROR'],
]) {
  test(`API ${status} → ${code}, never a missing-file verdict`, async () => {
    await assert.rejects(github.run(input, { fetcher: async () => new Response('', { status, headers }) }),
      error => {
        assert.equal(error.code, code);
        assert.ok(report.errorMessage(error, 'zh'));
        if (status === 404) assert.match(report.errorMessage(error), /team\/tool @ v1\.0/);
        return true;
      });
  });
}

test('aborted, timed-out and unavailable requests are distinguishable', async () => {
  const fetcher = (_, { signal }) => new Promise((_, reject) => {
    if (signal.aborted) reject(signal.reason);
    else signal.addEventListener('abort', () => reject(signal.reason), { once: true });
  });
  await assert.rejects(github.run(input, { fetcher, timeout: 5 }), { code: 'TIMEOUT' });
  await assert.rejects(github.run(input, { fetcher, signal: AbortSignal.abort() }), { code: 'CANCELLED' });
  await assert.rejects(github.run(input, { fetcher: async () => { throw new Error('offline'); } }), { code: 'NETWORK' });
});

test('invalid, incomplete or in-progress releases do not generate false mismatches', async () => {
  for (const [data, code] of [
    [null, 'INVALID_RESPONSE'], [{ tag_name: 'v1.0' }, 'INVALID_RESPONSE'],
    [mock('v2.0', 'file.zip'), 'WRONG_RELEASE'],
    [{ tag_name: 'v1.0', assets: [{ state: 'starter' }] }, 'IN_PROGRESS'],
    [{ tag_name: 'v1.0', assets: [null] }, 'INVALID_RESPONSE'],
    [{ ...mock('v1.0', 'file'), draft: true }, 'INVALID_RESPONSE'],
  ]) await assert.rejects(github.run(input, { fetcher: async () => ok(data) }), { code });
  await assert.rejects(github.run(input, { fetcher: async () => new Response('<html>') }), { code: 'INVALID_RESPONSE' });
});

test('paginates large releases and checks the last page before deciding', async () => {
  const page = Array.from({ length: 100 }, (_, i) => ({ name: `file-${i}`, state: 'uploaded' }));
  const fetcher = async endpoint => {
    if (endpoint.endsWith('/tags/v1.0')) return ok(mock('v1.0', 'tool-1.0.zip'));
    if (endpoint.endsWith('/tags/v2.0')) return ok({ id: 42, tag_name: 'v2.0', assets: page });
    if (endpoint.endsWith('/42/assets?per_page=100&page=1')) return ok(page);
    if (endpoint.endsWith('/42/assets?per_page=100&page=2')) return ok(mock('v2.0', 'tool-2.0.zip').assets);
    throw new Error('Unexpected API request');
  };
  const result = await github.run(input, { fetcher });
  assert.equal(result.after.count, 101);
  assert.equal(result.status, 'match');
});

test('Action writes stable outputs, a summary and configurable failure status', async t => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'releaselens-test-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const env = {
    INPUT_URL: url, INPUT_TO: 'v2.0', INPUT_TOKEN: 'dummy',
    GITHUB_OUTPUT: path.join(dir, 'outputs'), GITHUB_STEP_SUMMARY: path.join(dir, 'summary'),
  };
  assert.equal(await action(env, async (parsed, opts) => {
    assert.deepEqual(parsed, input);
    assert.equal(opts.token, 'dummy');
    return report.demo('bat');
  }), 1);
  assert.match(readFileSync(env.GITHUB_OUTPUT, 'utf8'), /status=review\nresolved-tag=v0.27.0\nmissing-count=3\nadded-count=3/);
  assert.match(readFileSync(env.GITHUB_STEP_SUMMARY, 'utf8'), /Possible rename/);
  assert.equal(await action({ INPUT_URL: url, 'INPUT_FAIL-ON-MISSING': 'false' }, () => report.demo('bat')), 0);
  assert.equal(await action({ INPUT_REPOSITORY: 'a/b', INPUT_FROM: 'v2' }, () => report.demo('llama', 'release')), 1);
  assert.throws(() => inputs({}));
  assert.throws(() => inputs({ INPUT_URL: url, INPUT_FROM: 'v1' }));
  assert.throws(() => inputs({ INPUT_URL: url, 'INPUT_FAIL-ON-MISSING': 'maybe' }));
});
