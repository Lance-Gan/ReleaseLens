'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const core = require('../docs/js/engine.js');
const report = require('../docs/js/report.js');
const examples = require('../docs/js/examples.js');
const inventory = require('../docs/js/inventory.js');
const { tokens, difference, architectureText, map } = require('../docs/js/evidence.js');
const literal = parts => parts.map(p => p.text).join('');
const changed = parts => literal(parts.filter(p => p.changed));

test('syntax exactly preserves all example filenames and the engine version boundaries', () => {
  for (const { before, after } of Object.values(examples)) {
    for (const release of [before, after]) {
      for (const name of release.files) {
        const parts = tokens(name, release.tag);
        assert.equal(literal(parts), name);
        assert.equal(literal(parts.filter(p => p.type === 'version')),
          core.versionTokens(name, release.tag).filter((_, i) => i % 2).join(''));
      }
    }
  }
  const name = '工具🚀_v1.2_11.2_1.2.3_1.2-x86_64.tar.gz';
  const parts = tokens(name, 'v1.2');
  assert.equal(literal(parts), name);
  assert.equal(architectureText(parts), 'x86_64');
  assert.deepEqual(parts.filter(p => p.type === 'version').map(p => p.text), ['v1.2', '1.2']);
  assert.deepEqual(parts.at(-1), { type: 'extension', text: '.tar.gz' });
  assert.equal(architectureText(tokens('win32-unknown-b9351.zip', 'b9351')), '');
});

test('token comparison isolates a candidate architecture label and separate edits', () => {
  const parse = name => tokens(name, 'v0.27.0');
  const result = report.demo('bat');
  const [expected, candidate] = difference(parse(result.selection.expected), parse(result.candidates[0]));
  assert.equal(changed(expected), 'i686');
  assert.equal(changed(candidate), 'i386');
  const a = parse('old_0.27.0_linux-x86_64-cli.zip');
  const b = parse('new_0.27.0_linux-amd64-cli.zip');
  const [left, right] = difference(a, b);
  assert.equal(changed(left), 'oldx86_64');
  assert.equal(changed(right), 'newamd64');
  assert.equal(changed(difference(a, a)[0]), '');
  assert.equal(changed(difference(parse('工具-📦.zip'), parse('工具-🚀.zip'))[1]), '🚀');
  assert.ok(!Object.hasOwn(a[0], 'changed'));
});

test('connections reconcile both releases including many-to-one projections and unconnected candidates', () => {
  for (const id of Object.keys(examples)) {
    const result = report.demo(id);
    const rows = inventory.entries(result);
    const model = map(rows);
    assert.equal(model.before, result.before.count);
    assert.equal(model.after, result.after.count);
    assert.equal(model.traces.length, rows.length);
    assert.equal(new Set(model.traces.map(t => t.end).filter(x => x !== null)).size, result.after.count);
    for (const { status, start, end } of model.traces) {
      assert.equal(start === null, status === 'added');
      assert.equal(end === null, status === 'unmatched');
    }
  }
  const traces = map(inventory.entries(report.demo('bat'))).traces;
  assert.equal(traces.find(t => t.rows[0].name === examples.bat.file).end, null);
  assert.equal(traces.find(t => t.rows[0].expected === 'bat_0.27.0_i386.deb').start, null);
});

test('large maps have a bounded number of traces with no dropped rows, even with empty targets', () => {
  const before = { tag: 'a', files: Array.from({ length: 2000 }, (_, i) => 'tool-' + i) };
  for (const files of [[], before.files.slice(0, 1200), before.files.map(n => n + '.new')]) {
    const rows = inventory.entries(core.compare({ repo: 'a/b', from: 'a', to: 'b' }, before, { tag: 'b', files }));
    const model = map(rows, 32);
    assert.ok(model.dense);
    assert.ok(model.traces.length <= 32 * 4);
    assert.equal(new Set(model.traces.flatMap(t => t.rows.map(r => r.id))).size, rows.length);
    assert.ok(model.traces.every(t => [t.start, t.end].every(n => n === null || (n >= 0 && n <= 1))));
  }
});

test('dense paths always reserve separate stops for isolated changes', () => {
  const files = Array.from({ length: 1999 }, (_, i) => 'tool-' + i);
  const rows = inventory.entries(core.compare({ repo: 'a/b', from: 'a', to: 'b' },
    { tag: 'a', files: ['removed', ...files] }, { tag: 'b', files: [...files, 'new'] }));
  for (const limit of [2, 12, 55, 60, 2000]) {
    const { traces } = map(rows, limit);
    const missing = traces.find(t => t.status === 'unmatched');
    const extra = traces.find(t => t.status === 'added');
    assert.ok(traces.filter(t => t.status === 'matched').every(t =>
      t.start > missing.start && t.end < extra.end));
  }
});

test('terminal CPU and OS labels are not package extensions', () => {
  for (const name of ['tool.v1.5.linux.amd64', 'tool.v1.5.i686', 'app.linux', 'app-1.5']) {
    assert.equal(inventory.describe(name).format, 'other');
    assert.equal(tokens(name, 'v1.5').some(p => p.type === 'extension'), false);
  }
  assert.equal(architectureText(tokens('tool.v1.5.linux.amd64', 'v1.5')), 'amd64');
  assert.equal(inventory.describe('tool.linux.amd64.tar.gz').format, '.tar.gz');
});
