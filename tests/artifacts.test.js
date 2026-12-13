'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const artifacts = require('../docs/js/artifacts.js');
const report = require('../docs/js/report.js');
const checks = require('../docs/js/checks.js');
const core = require('../docs/js/engine.js');
const demos = require('../docs/js/examples.js');

test('single reports round-trip every offline example in both scopes', () => {
  for (const key of Object.keys(demos)) for (const mode of ['release', 'asset']) {
    const original = report.demo(key, mode);
    const { result } = artifacts.read(JSON.stringify(original));
    for (const field of ['mode', 'status', 'rows', 'added', 'candidates', 'counts', 'selection']) {
      assert.deepEqual(result[field], original[field]);
    }
    assert.equal(result.after.publishedAt, original.after.publishedAt);
    assert.deepEqual({ ...result.after.info }, original.after.info);
    assert.deepEqual(checks.pinned(result), checks.pinned(original));
  }
});

test('import ignores verdicts, links, candidate names and unrelated fields from untrusted reports', () => {
  const raw = JSON.parse(JSON.stringify(report.demo('bat')));
  raw.after.url = 'https://example.org/forged';
  raw.status = 'match';
  raw.candidates = ['unrelated'];
  raw.counts = { matched: 100 };
  raw.after.info[raw.added[0]].digest = 'not a hash';
  raw.before.author = { name: 'not metadata' };
  const restored = artifacts.read(JSON.stringify(raw)).result;
  assert.equal(restored.status, 'review');
  assert.equal(restored.counts.matched, 18);
  assert.deepEqual(restored.candidates, ['bat_0.27.0_i386.deb']);
  assert.equal(restored.after.info[raw.added[0]].digest, null);
  assert.equal(restored.after.url, 'https://github.com/sharkdp/bat/releases/tag/v0.27.0');
  assert.doesNotMatch(JSON.stringify(restored), /not metadata|example\.org|unrelated/);
});

test('rejects partial, malformed or inconsistent artifacts and does not trust extra URLs', () => {
  const data = report.demo('bat');
  for (const input of [
    'not JSON', '[]', '{}', '{"items":[]}', '{"items":[{}]}',
    ...[{ ...data, rows: data.rows.slice(1) }, { ...data, added: [] },
      { ...data, after: { ...data.after, tag: 'v 2' } },
      { ...data, selection: { name: 'bad.txt' } }, { ...data, repo: 'not.valid' },
    ].map(v => JSON.stringify(v)),
  ]) assert.throws(() => artifacts.read(input), { code: 'INVALID_REPORT' });
});

test('batch replay recomputes outcomes and only retains validated retry inputs', () => {
  const raw = { total: 999, passed: 999, items: [
    { input: {}, result: report.demo('bat') },
    { input: report.demoInput('lazygit'), error: { code: 'PRIVATE', detail: 'some detail' } },
  ] };
  const { batch } = artifacts.read(JSON.stringify(raw));
  assert.deepEqual([batch.total, batch.passed, batch.unmatched, batch.errors], [2, 0, 1, 1]);
  assert.equal(batch.items[1].error.code, 'INCOMPLETE_REPORT');
  assert.ok(!JSON.stringify(batch).includes('some detail'));
});

test('handoff snippets pin tags and quote values without interpolating GitHub expressions', () => {
  const release = report.demo('bat', 'release');
  const { cli, workflow } = artifacts.snippets(release);
  assert.match(cli, /--fail-on-missing/);
  assert.ok(workflow.includes("    repository: 'sharkdp/bat'"));
  assert.ok(artifacts.snippets(report.demo('bat')).workflow.includes("    url: 'https://github.com/"));
  const from = "v1'RC";
  const custom = to => core.compare({ mode: 'release', repo: 'org/test', from, to },
    { tag: from, files: ['x'] }, { tag: to, files: ['y'] });
  assert.ok(artifacts.snippets(custom('v2')).workflow.includes("v1''RC"));
  assert.equal(artifacts.snippets(custom('v2-$' + '{{invalid}}')).workflow, null);
  assert.match(report.markdown(release, { imported: true }), /imported report/);
});
