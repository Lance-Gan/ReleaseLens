'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { version } = require('../package.json');
const checks = require('../docs/js/checks.js');
const artifacts = require('../docs/js/artifacts.js');

const read = name => fs.readFileSync(path.join(__dirname, '..', name), 'utf8');
const window = {};
vm.runInNewContext(read('docs/watch/timeline.js'), { window });
const seconds = time => time.split(':').reduce((n, part) => n * 60 + Number(part), 0);

for (const [film, title, duration] of [['trailer', 'Trailer', 30], ['demo', 'Demo', 105]]) {
  const data = window.ReleaseLensFilms[film];
  test(film + ' has aligned chapter, transcript and caption times in both languages', () => {
    assert.equal(data.duration, duration);
    for (const list of [data.lines, data.chapters]) {
      assert.equal(list[0][0], 0);
      let previous = -1;
      for (const [at, en, zh] of list) {
        assert.ok(at > previous && at < duration && en.trim() && zh.trim());
        previous = at;
      }
    }
    for (const [at] of data.chapters) assert.ok(data.lines.some(line => line[0] === at));
    for (const lang of ['en', 'zh']) {
      const cues = read('docs/watch/' + film + '-' + lang + '.vtt').trim().split(/\r?\n\r?\n/);
      assert.equal(cues.shift(), 'WEBVTT');
      assert.equal(cues.length, data.lines.length);
      cues.forEach((block, i) => {
        const [time, ...text] = block.split(/\r?\n/);
        const [from, to] = time.split(' --> ').map(seconds);
        assert.equal(from, data.lines[i][0]);
        assert.ok(text.join('').trim() && to > from && to <= (data.lines[i + 1]?.[0] ?? duration));
      });
    }
  });

  for (const [lang, suffix] of [['en', ''], ['zh', '.zh-CN']]) {
    test(film + ' ' + lang + ' has a linked cover, streamable MP4 and versioned download', () => {
      const page = read('README' + suffix + '.md').replaceAll('&amp;', '&');
      const stem = 'docs/watch/' + film + '-' + lang;
      const link = 'https://lance-gan.github.io/ReleaseLens/watch/?film=' + film + '&lang=' + lang;
      assert.ok(page.includes('href="' + link + '"><img src="' + stem + '.jpg"'));
      assert.ok(page.includes('/releases/download/v' + version + '/ReleaseLens-' + title + suffix + '.mp4'));
      const dir = path.join(__dirname, '..', stem);
      assert.equal(fs.readFileSync(dir + '.jpg').readUInt16BE(), 0xffd8);
      // Read only the MP4 box headers. Detect truncation, pointer files and slow-start encodes.
      const fd = fs.openSync(dir + '.mp4', 'r');
      try {
        const size = fs.fstatSync(fd).size;
        const head = Buffer.alloc(8), boxes = [];
        for (let offset = 0; offset < size;) {
          assert.equal(fs.readSync(fd, head, 0, 8, offset), 8);
          const bytes = head.readUInt32BE();
          assert.ok(bytes >= 8 && offset + bytes <= size);
          boxes.push(head.toString('ascii', 4));
          offset += bytes;
        }
        assert.equal(boxes[0], 'ftyp');
        assert.ok(boxes.includes('moov') && boxes.indexOf('moov') < boxes.indexOf('mdat'));
      } finally { fs.closeSync(fd); }
    });
  }
}

test('both downloadable walkthrough reports reproduce the documented results offline', () => {
  const { result } = artifacts.read(read('examples/bat-review.json'));
  assert.deepEqual(result.counts, { matched: 18, missing: 3, added: 3 });
  const { batch } = artifacts.read(read('examples/batch-review.json'));
  assert.deepEqual([batch.total, batch.passed, batch.unmatched, batch.errors], [3, 1, 2, 0]);
  assert.deepEqual(batch.items.map(item => item.result.status), ['review', 'match', 'changed']);
  const inputs = batch.items.map(item => item.input);
  assert.deepEqual(checks.parse(read('examples/checks.txt')), inputs);
  for (const guide of ['README.md', 'README.zh-CN.md']) {
    const block = read(guide).split('```text').map(part => part.split('```')[0]).find(part => part.includes('localsend/localsend v1.18.0'));
    assert.deepEqual(checks.parse(block), inputs);
  }
  const file = batch.items[0].result;
  assert.deepEqual(file.selection, result.rows.find(row => row.name === 'bat_0.26.1_i686.deb'));
  assert.equal(file.selection.expected, 'bat_0.27.0_i686.deb');
  assert.equal(file.selection.present, false);
  assert.deepEqual(file.candidates, ['bat_0.27.0_i386.deb']);
});
