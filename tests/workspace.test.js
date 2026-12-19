'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const checks = require('../docs/js/checks.js');
const core = require('../docs/js/engine.js');
const report = require('../docs/js/report.js');
const inventory = require('../docs/js/inventory.js');
const examples = require('../docs/js/examples.js');
const { action } = require('../lib/action.js');
const { spawnSync } = require('node:child_process');
const { mkdtempSync, readFileSync, rmSync } = require('node:fs');
const path = require('node:path'), os = require('node:os');

const url = 'https://github.com/a/b/releases/download/v1/app-v1';
const text = '# Test\n\na/b v1 v2\n' + url + ' v2\na/b v1\n';
const expected = [
  { mode: 'release', repo: 'a/b', from: 'v1', to: 'v2' },
  { mode: 'asset', url, to: 'v2' },
  { mode: 'release', repo: 'a/b', from: 'v1', to: 'latest' },
];

test('batch input accepts text, UTF-8 BOM, extra spaces and JSON round trips', () => {
  assert.deepEqual(checks.parse('\uFEFF' + text.replaceAll(' ', '   ')), expected);
  assert.deepEqual(checks.parse(JSON.stringify(expected)), expected);
  for (const [key, { file }] of Object.entries(examples)) {
    const input = checks.pinned(report.demo(key));
    assert.equal(core.normalize(input).file, file);
    assert.equal(input.to, examples[key].after.tag);
  }
});

test('validate the whole manifest before any live checks and localize line numbers', async () => {
  let count = 0;
  await assert.rejects(checks.execute([...expected, { mode: 'bad' }], { run: () => count++ }), { code: 'INVALID_MODE' });
  assert.equal(count, 0);
  for (const bad of ['# blank', '[]', '[no', 'a/b', 'a/b 1 2 3', 'a/b v1\n'.repeat(26), 'x'.repeat(65537)]) {
    assert.throws(() => checks.parse(bad), core.CheckError);
  }
  assert.throws(() => checks.parse('a/b v1\n# comment\nbroken'), err =>
    err.line === 3 && report.errorMessage(err, 'zh').startsWith('第 3 行'));
});

test('batch deduplicates a release within the same run and distinguishes latest from the literal tag', async () => {
  const calls = [];
  const options = { fetcher(url) {
    calls.push(url);
    const tag = url.split('/').pop();
    return Response.json({ tag_name: tag, assets: [{ name: 'app-' + tag, state: 'uploaded' }] });
  } };
  const res = await checks.execute(expected, options);
  assert.equal(res.total, 3);
  assert.equal(calls.length, 3);
  assert.equal(res.errors, 0);
  await checks.execute(expected.slice(0, 1), options);
  assert.equal(calls.length, 5);
  const same = checks.parse('a/b latest latest');
  await checks.execute(same, options);
  assert.ok(calls.at(-2).endsWith('/tags/latest') && calls.at(-1).endsWith('/releases/latest'));
});

test('invalid credentials and rate limiting stop new requests without turning skipped entries green', async () => {
  for (const code of ['RATE_LIMIT', 'UNAUTHORIZED']) {
    let calls = 0;
    const r = await checks.execute(expected, { run() {
      calls++; throw new core.CheckError(code);
    } });
    assert.equal(calls, 1);
    assert.deepEqual(r.items.map(i => i.error.code), [code, 'SKIPPED', 'SKIPPED']);
    assert.equal(r.errors, 3);
    assert.match(report.batch(r), /3 incomplete/);
    assert.match(report.batch(r, 'zh'), /3 项未完成/);
  }
});
test('isolated errors keep later rows runnable and never expose exception text', async () => {
  let calls = 0;
  const result = await checks.execute(expected, { run() {
    if (++calls === 1) throw new Error('test secret');
    return report.demo(calls === 2 ? 'bat' : 'lazygit');
  } });
  assert.deepEqual([result.errors, result.unmatched, result.passed], [1, 1, 1]);
  assert.doesNotMatch(JSON.stringify(result), /test secret/);
  await assert.rejects(checks.execute(expected, { signal: AbortSignal.abort() }), { code: 'CANCELLED' });
});

test('batch CLI validates stdin and returns a structured error with no API request', () => {
  const run = spawnSync(process.execPath, [path.resolve(__dirname, '../bin/releaselens.js'), 'batch', '-', '--format', 'json'],
    { input: 'a/b v1\nbad', encoding: 'utf8' });
  assert.equal(run.status, 2);
  assert.match(JSON.parse(run.stdout).message, /Line 2/);
});

test('batch Action emits a summary and distinguishes incomplete from advisory outcomes', async t => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'lens-batch-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const env = {
    INPUT_CHECKS: text, GITHUB_OUTPUT: path.join(dir, 'out'), GITHUB_STEP_SUMMARY: path.join(dir, 'summary'),
  };
  assert.equal(await action(env, () => report.demo('bat')), 1);
  const advisory = { ...env, 'INPUT_FAIL-ON-MISSING': 'false' };
  assert.equal(await action(advisory, () => report.demo('bat')), 0);
  assert.equal(await action(advisory, () => { throw new core.CheckError('NOT_FOUND'); }), 2);
  assert.match(readFileSync(env.GITHUB_OUTPUT, 'utf8'), /status=incomplete\naffected-checks=0\nincomplete-checks=3/);
  assert.match(readFileSync(env.GITHUB_STEP_SUMMARY, 'utf8'), /3 affected/);
  await assert.rejects(action({ ...env, INPUT_URL: url }), /Use checks by itself/);
});

test('table facets, numeric sizes and status filters agree with the real bat release', () => {
  const result = report.demo('bat');
  const rows = inventory.entries(result);
  assert.equal(rows.length, 24);
  assert.equal(inventory.filtered(rows, { group: 'unmatched' }).length, 3);
  assert.equal(inventory.filtered(rows, { group: 'added', search: 'bat i386' }).length, 1);
  assert.equal(inventory.filtered(rows, { platform: 'Linux', cpu: 'x86', format: '.deb', group: 'added' }).length, 1);
  assert.equal(inventory.describe('app-windows-x86-64.zip').cpu, 'x64');
  assert.equal(inventory.describe('tool-darwin-aarch64.tar.gz').format, '.tar.gz');
  assert.equal(inventory.describe('tool-darwin-aarch64.tar.gz').platform, 'macOS');
  const sorted = inventory.filtered(rows, { sort: 'size', dir: -1 });
  assert.ok(sorted[0].size > sorted[10].size);
  assert.equal(sorted.at(-1).size, null);
  assert.equal(rows[0].name, result.rows[0].name);
});

test('CSV distinguishes expected and actual, escapes formulas, commas and quotes', () => {
  const result = report.demo('bat');
  const rows = inventory.entries(result);
  const csv = inventory.csv(result, rows);
  assert.ok(csv.includes('"bat_0.26.1_i686.deb","bat_0.27.0_i686.deb",""'));
  assert.match(csv, /""[,\s]+""[,\s]+"bat_0.27.0_i386.deb"/);
  assert.equal(csv.split('\r\n').length, 26);
  assert.equal(report.csv([['=1', ' @a', '"quoted"', 'a,b']]), '\ufeff"\'=1","\' @a","""quoted""","a,b"\r\n');
});

test('stress inventory of 1,500 old and 1,500 added assets stays deterministic', () => {
  const before = { tag: 'v1', files: Array.from({ length: 1500 }, (_, i) => 'tool-v1-linux-' + i + '.zip') };
  const after = { tag: 'v2', files: Array.from({ length: 1500 }, (_, i) => 'tool-v2-macos-' + i + '.zip') };
  const result = core.compare({ ...expected[0] }, before, after);
  const rows = inventory.entries(result);
  assert.equal(rows.length, 3000);
  assert.equal(inventory.filtered(rows, { format: '.zip', platform: 'Linux', sort: 'name', dir: -1 })[0].name,
    'tool-v1-linux-1499.zip');
  assert.equal(core.select(result, before.files[1022]).status, 'missing');
});

test('the manifest editor and parser count leading blank lines, comments and different line endings', () => {
  for (const newline of ['\n', '\r\n', '\r']) {
    const invalid = ['', '# releases', '', 'a/b v1 v2', 'no-repository'].join(newline);
    assert.throws(() => checks.parse(invalid), { code: 'INVALID_MANIFEST', line: 5 });
  }
});

test('release totals count published files exactly once and do not impute missing bytes', () => {
  const { totalSize } = inventory;
  const bat = report.demo('bat');
  assert.equal(totalSize(bat.before), 68648450);
  assert.equal(totalSize(bat.after), 77039362);
  assert.equal(totalSize({ count: 0 }), 0);
  assert.equal(totalSize({ count: 1 }), null);
  assert.equal(totalSize({ count: 1, info: { a: { size: 0 } } }), 0);
  for (const size of [null, undefined, -1, 0.1, '12', NaN, Infinity, Number.MAX_SAFE_INTEGER]) {
    assert.equal(totalSize({ count: 2, info: { a: { size }, b: { size: 1 } } }), null);
  }
  const many = report.demo('localsend');
  const sizes = Object.values(many.after.info).map(i => i.size);
  assert.equal(many.matchedTargets, 4);
  assert.equal(totalSize(many.after), sizes.reduce((a, b) => a + b, 0));
});
