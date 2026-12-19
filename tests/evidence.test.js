'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const core = require('../docs/js/engine.js');
const report = require('../docs/js/report.js');
const examples = require('../docs/js/examples.js');
const inventory = require('../docs/js/inventory.js');
const { arrange, windowed } = require('../docs/js/layout.js');
const { tokens, difference, architectureText } = require('../docs/js/evidence.js');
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

test('each projected name has the correct endpoints and each target appears exactly once', () => {
  for (const id of Object.keys(examples)) {
    const result = report.demo(id);
    const rows = inventory.entries(result);
    for (const groupBy of ['format', 'platform', 'none']) for (const height of [30, 38, 46]) {
      const model = arrange(rows, { groupBy, height });
      assert.equal(model.bands.reduce((n, g) => n + g.count.before, 0), result.before.count);
      assert.equal(model.bands.reduce((n, g) => n + g.count.after, 0), result.after.count);
      assert.equal(model.targets.size, result.after.count);
      assert.equal(model.routes.length, rows.length);
      assert.equal(new Set(model.routes.map(t => t.right).filter(x => x !== null)).size, result.after.count);
      const sequence = (key, size) => assert.deepEqual(
        [...new Set(model.routes.map(r => r[key]).filter(n => n !== null))].sort((a, b) => a - b),
        Array.from({ length: size }, (_, i) => i + 1));
      sequence('sourceNo', result.before.count);
      sequence('targetNo', result.after.count);
      for (const { row, left, right, group, ownsRight, index } of model.routes) {
        assert.equal(left === null, row.status === 'added');
        assert.equal(right === null, row.status === 'unmatched');
        assert.equal(model.byId.get(row.id), model.routes[index]);
        assert.equal(ownsRight, model.targets.get(row.expected)?.row === row);
        if (right !== null) assert.equal(model.targets.get(row.expected).right, right);
        for (const y of [left, right]) if (y !== null) {
          assert.ok(y >= group.y && y < group.bottom);
          assert.equal((y - group.y) % height, height / 2);
        }
      }
    }
  }
  const model = arrange(inventory.entries(report.demo('bat')));
  const deb = model.bands.find(b => b.title === '.deb');
  assert.deepEqual(deb.count, { before: 8, after: 8, missing: 3, added: 3 });
  assert.equal(model.routes.find(t => t.row.name === examples.bat.file).right, null);
  assert.equal(model.targets.get('bat_0.27.0_i386.deb').left, null);
});

test('large comparisons window the paths without dropping rows even with an empty target', () => {
  const before = { tag: 'a', files: Array.from({ length: 2000 }, (_, i) => 'tool-' + i) };
  for (const files of [[], before.files.slice(0, 1200), before.files.map(n => n + '.new')]) {
    const rows = inventory.entries(core.compare({ repo: 'a/b', from: 'a', to: 'b' }, before, { tag: 'b', files }));
    const model = arrange(rows, { groupBy: 'none' });
    // A complete replacement uses both inventories at once.
    assert.equal(model.height, before.files.length * model.pitch);
    assert.equal(new Set(model.routes.map(t => t.row.id)).size, rows.length);
    assert.ok(model.routes.every(t => [t.left, t.right].every(n => n === null || (n >= 0 && n < model.height))));
    const seen = new Set();
    for (let offset = 0; offset < model.height; offset += 740) {
      const view = windowed(model, offset, 740);
      assert.ok(view.routes.length < 128);
      for (const route of view.routes) seen.add(route.row.id);
    }
    assert.equal(seen.size, rows.length);
  }
});

test('isolated additions and missing names never get a solid path on any block size', () => {
  const files = Array.from({ length: 1999 }, (_, i) => 'tool-' + i);
  const rows = inventory.entries(core.compare({ repo: 'a/b', from: 'a', to: 'b' },
    { tag: 'a', files: ['removed', ...files] }, { tag: 'b', files: [...files, 'new'] }));
  for (const cap of [2, 12, 55, 60, 2000]) {
    const { routes } = arrange(rows, { cap });
    const missing = routes.find(t => t.row.status === 'unmatched');
    const extra = routes.find(t => t.row.status === 'added');
    assert.equal(extra.left, null);
    assert.equal(missing.right, null);
    assert.ok(routes.filter(t => t.row.status === 'matched').every(t =>
      t.left !== missing.left && t.right !== extra.right));
  }
});

test('a folded group preserves its counts and file ordinals on both sides', () => {
  const rows = inventory.entries(report.demo('bat'));
  const full = arrange(rows);
  const [first] = full.bands;
  const folded = arrange(rows, { folded: new Set([first.key]) });
  assert.equal(folded.height, full.height - (first.bottom - first.y));
  assert.deepEqual(folded.bands[0].count, first.count);
  for (const route of full.routes) {
    const after = folded.byId.get(route.row.id);
    if (route.group === first) assert.equal(after, undefined);
    else {
      assert.equal(route.sourceNo, after.sourceNo);
      assert.equal(route.targetNo, after.targetNo);
    }
  }
});

test('shared targets are not duplicated at group or window boundaries', () => {
  const rows = Array.from({ length: 66 }, (_, id) => ({
    id, name: 'source-' + id, expected: 'one', status: 'matched', present: true,
    format: id % 2 ? '.zip' : '.deb', platform: id % 2 ? 'Linux' : 'Windows',
  }));
  for (const groupBy of ['format', 'platform', 'none']) {
    const model = arrange(rows, { groupBy, cap: 2 });
    assert.equal(model.targets.size, 1);
    assert.equal(model.routes.filter(r => r.ownsRight).length, 1);
    assert.ok(model.routes.every(r => r.shared === rows.length && r.right === model.routes[0].right));
    const view = windowed(model, model.height / 2, 30);
    assert.ok(view.routes.includes(model.routes.at(-1)));
    assert.equal(model.routes[0].targetNo, 1);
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
