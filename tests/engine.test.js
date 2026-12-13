'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const engine = require('../docs/js/engine.js');
const examples = require('../docs/js/examples.js');
const report = require('../docs/js/report.js');
const { normalize, makePredictor, compare, suggestions, assetURL, parseAssetURL } = engine;

test('canonicalizes a release request and defaults to latest', () => {
  assert.deepEqual(normalize({ mode: 'release', repo: ' https://github.com/owner/proj.js/ ', from: ' v2 ' }),
    { mode: 'release', repo: 'owner/proj.js', from: 'v2', to: 'latest' });
});

test('asset URL round trip, encoded tag, literal plus and unicode', () => {
  const url = assetURL('Team/Good-name', 'cli/v1.2+3', 'Example Mac+中文.zip');
  assert.deepEqual(parseAssetURL(url), { repo: 'Team/Good-name', from: 'cli/v1.2+3', file: 'Example Mac+中文.zip' });
  assert.equal(parseAssetURL(url.replace('cli%2F', 'cli/')).from, 'cli/v1.2+3');
});

test('floating downloads cannot be a baseline', () => {
  assert.throws(() => parseAssetURL('https://github.com/a/b/releases/latest/download/app.zip'), { code: 'FLOATING_URL' });
});

test('rejects unsupported URL shapes, path segments and query strings', () => {
  for (const url of [
    'http://github.com/a/b/releases/download/v1/file', 'https://example.com/a/b/releases/download/v1/file',
    'https://github.com/a/b/releases/tag/v1', 'https://github.com/../b/releases/download/v1/name',
    'https://github.com/a/b/releases/download/v1/..', 'https://github.com/a/b/releases/download/v1/name?token=test',
    'https://github.com/a/b/releases/download/v1/%2F', 'https://github.com/a/b/releases/download/v1/name#fragment',
    'https://github.com/a/b/releases/download/v1/%GG', 'https://github.com/a/b/releases/download/v1/%0Afile',
  ]) assert.throws(() => parseAssetURL(url), engine.CheckError, url);
});

test('validates tag and repository separately', () => {
  for (const tag of ['', 'a b', 'a/../b', '.bad', 'bad^ref', 'a//b', 'foo.lock', 'x\\y', 'a\nb', 'tag-1?']) {
    assert.throws(() => engine.tag(tag), { code: 'INVALID_TAG' }, tag);
  }
  for (const repo of ['foo', 'a/b/c', 'a/..', 'a/b.git?x', 'https://example.org/owner/repo']) {
    assert.throws(() => engine.repository(repo), { code: 'INVALID_REPO' });
  }
});

test('handles tags with and without a v, slashed tags and build metadata', () => {
  const cases = [
    ['v1.2.3', 'v2.0.0', 'app-v1.2.3.zip', 'app-v2.0.0.zip'],
    ['v1.2.3', 'v2.0.0', 'app_1.2.3_x64.zip', 'app_2.0.0_x64.zip'],
    ['1.2.3', '2.0.0', 'app-v1.2.3-linux.zip', 'app-v2.0.0-linux.zip'],
    ['b9351', 'b9352', 'llama-b9351-cpu-x64.zip', 'llama-b9352-cpu-x64.zip'],
    ['tool/v1.0.0', 'tool/v1.0.1', 'tool-v1.0.0.tgz', 'tool-v1.0.1.tgz'],
    ['@pack/cli@0.2.1', '@pack/cli@0.2.2', 'cli-0.2.1.zip', 'cli-0.2.2.zip'],
    ['v1.0-rc.1', 'v1.0', 'cli_1.0-rc.1.zip', 'cli_1.0.zip'],
    ['v1.2+test', 'v1.3', 'cli-v1.2+test.zip', 'cli-v1.3.zip'],
    ['v1.2', 'v1.3', 'cli-1.2_v1.2.zip', 'cli-1.3_v1.3.zip'],
  ];
  for (const [from, to, name, expected] of cases) assert.equal(makePredictor(from, to)(name), expected);
});

test('leaves near matches, architectures and unversioned names unchanged', () => {
  const predict = makePredictor('v1.2', 'v2.0');
  for (const name of ['app_11.2.zip', 'tool_1.2.3.tgz', 'a-1.20-arm64', 'app-3.1.2.tar', 'tool-jetpack5.tar.zst']) {
    assert.equal(predict(name), name);
  }
  assert.equal(makePredictor('v1', 'v2')('arm-v1-1.bin'), 'arm-v2-1.bin');
  assert.equal(makePredictor('stable', 'v2')('stable-linux.tar'), 'stable-linux.tar');
});

test('recognizes common architecture aliases and filters different families', () => {
  assert.deepEqual(suggestions('pkg-1.2-amd64.zip', [
    'pkg-1.2-x86_64.zip', 'pkg-1.2-arm64.zip', 'pkg-1.2-x86.zip', 'pkg-1.2-amd64.zip.sha256',
    'pkg-1.2-x64.tar.gz', 'pkg-1.2-setup-x64.zip',
  ]), ['pkg-1.2-x86_64.zip']);
  assert.deepEqual(suggestions('app-i686.deb', ['app-i386.deb', 'app-armhf.deb']), ['app-i386.deb']);
});

test('no substitutions across runtime, OS or accelerator boundaries', () => {
  const cases = [
    ['ollama-linux-arm64-jetpack5.tar.zst', 'ollama-linux-arm64-jetpack6.tar.zst'],
    ['tool-linux-cuda-12.1.zip', 'tool-linux-cuda-12.2.zip'],
    ['tool-arm64-macos-1.1.tar.gz', 'tool-arm64-linux-1.1.tar.gz'],
    ['tool-win-x64.zip', 'tool-win-x64.zip.sig'],
    ['tool-arm64.zip', 'tool-arm64-unsigned.zip'],
    ['package-x64.zip.sha256', 'package-amd64.zip.sha256'],
  ];
  for (const [from, to] of cases) assert.deepEqual(suggestions(from, [to]), []);
});

const expectedDemos = {
  bat: ['review', 18, 3, 3], llama: ['missing', 8, 14, 0], localsend: ['missing', 8, 16, 0],
  ollama: ['missing', 16, 1, 0], lazygit: ['match', 14, 0, 0],
};
for (const [id, [status, matched, missing, added]] of Object.entries(expectedDemos)) {
  test('real release snapshot · ' + id, () => {
    const result = report.demo(id);
    const full = report.demo(id, 'release');
    assert.equal(result.status, status);
    assert.deepEqual(result.counts, { matched, missing, added });
    assert.deepEqual(full.counts, result.counts);
    assert.equal(full.selection, null);
    assert.equal(full.status, missing ? 'changed' : 'match');
    assert.equal(full.after.url, examples[id].after.url);
    assert.equal(full.before.count, matched + missing);
    assert.equal(full.after.count, full.matchedTargets + added);
    assert.equal(full.matchedTargets, id === 'localsend' ? 4 : matched);
    assert.deepEqual(result.candidates, id === 'bat' ? ['bat_0.27.0_i386.deb'] : []);
  });
}

const input = normalize({ mode: 'asset', url: 'https://github.com/org/repo/releases/download/v1.0/tool-v1.0.zip', to: 'v2.0' });
const before = { tag: 'v1.0', files: ['tool-v1.0.zip', 'extra.txt'] };
const after = { tag: 'v2.0', files: ['tool-v2.0.zip', 'new.txt'] };

test('one snapshot can be inspected by row without changing the initial result', () => {
  const full = report.demo('bat', 'release');
  const match = engine.select(full, 'bat_0.26.1_amd64.deb');
  assert.equal(match.status, 'match');
  assert.equal(full.status, 'changed');
  assert.deepEqual(engine.select(match), full);
  assert.throws(() => engine.select(match, 'not-a-file'), { code: 'SOURCE_MISSING' });
});

test('one selected file can match even when a separate asset is gone', () => {
  const a = compare(input, before, after);
  assert.equal(a.status, 'match');
  assert.equal(a.counts.missing, 1);
  assert.deepEqual(a.added, ['new.txt']);
});

test('an empty target release is explicit, and an empty source is inconclusive', () => {
  assert.equal(compare(input, before, { tag: 'v2.0', files: [] }).status, 'missing');
  assert.throws(() => compare({ ...input, mode: 'release' }, { tag: 'v1.0', files: [] }, after), { code: 'EMPTY_SOURCE' });
});

test('a typo in the baseline cannot produce a false missing-file alert', () => {
  assert.throws(() => compare({ ...input, file: 'typo.zip' }, before, after), { code: 'SOURCE_MISSING' });
  assert.throws(() => compare(input, before, { ...after, tag: 'wrong' }), { code: 'WRONG_RELEASE' });
  assert.throws(() => compare(input, before, { ...after, files: ['a', 'a'] }), { code: 'INVALID_RESPONSE' });
});

test('Markdown reports describe which names are inferred and escape untrusted code delimiters', () => {
  const md = report.markdown(report.demo('bat'), { offline: true });
  assert.match(md, /Offline example/);
  assert.match(md, /Review manually/);
  assert.match(md, /bat_0\.27\.0_i386/);
  const data = compare({ ...input, mode: 'release' }, before, { ...after, files: ['`[demo](link)`'] });
  assert.ok(report.markdown(data).includes('%60[demo](link)%60'));
  assert.match(report.markdown(data, { lang: 'zh' }), /未匹配/);
});

test('unknown demos are rejected, including inherited keys', () => {
  for (const id of ['unknown', '__proto__', 'toString']) assert.throws(() => report.demo(id), { code: 'INVALID_DEMO' });
});

test('bounded suggestion ranking agrees with a full distance matrix on varied edits', () => {
  let seed = 214739;
  const random = (n) => { seed = Math.imul(seed, 1664525) + 1013904223 >>> 0; return seed % n; };
  const letter = () => 'abcdefg'[random(7)];
  const distance = (a, b) => {
    const score = Array.from({ length: a.length + 1 }, (_, i) =>
      Array.from({ length: b.length + 1 }, (_, j) => i + j));
    for (let i = 1; i <= a.length; i++) {
      for (let j = 1; j <= b.length; j++) {
        score[i][j] = Math.min(score[i - 1][j] + 1, score[i][j - 1] + 1,
          score[i - 1][j - 1] + Number(a[i - 1] !== b[j - 1]));
      }
    }
    return score[a.length][b.length];
  };
  for (let trial = 0; trial < 40; trial++) {
    const prefix = Array.from({ length: 9 + random(40) }, letter);
    const name = prefix.join('') + '.zip';
    const alternatives = new Set();
    for (let r = 0; r < 12; r++) {
      const variant = [...prefix];
      const edits = random(12);
      for (let i = 0; i < edits; i++) {
        const offset = random(variant.length + 1);
        if (random(3) === 0) variant.splice(offset, 1);
        else variant.splice(offset, random(2), letter());
      }
      alternatives.add(variant.join('') + '.zip');
    }
    alternatives.delete(name);
    const expected = [...alternatives].map(item => ({ item, cost: distance(name, item) }))
      .filter(row => row.cost <= Math.max(name.length, row.item.length) * 0.16)
      .sort((a, b) => a.cost - b.cost || a.item.localeCompare(b.item)).slice(0, 3).map(row => row.item);
    assert.deepEqual(suggestions(name, alternatives), expected);
  }
});

test('candidate variants keep compute backends, symbols and embedded archive formats separate', () => {
  for (const [a, b] of [['opencl', 'openmp'], ['7z', 'zip'], ['pdb', 'bin'], ['tar.gz', 'tar.xz']]) {
    const build = part => 'large-application-package-v0.5.0-win64-' + part + '.bundle';
    assert.deepEqual(suggestions(build(a), [build(b)]), []);
  }
});
