'use strict';
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const core = require('../docs/js/engine.js');
const examples = require('../docs/js/examples.js');

async function replay(page, result) {
  await page.setInputFiles('#report-file', {
    name: 'local.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(result)),
  });
  await page.waitForFunction(repo => document.querySelector('#project').textContent === repo, result.repo);
  assert.equal(await page.textContent('#where'), 'Imported');
}

function comparison(repo, oldFiles, newFiles, info) {
  return core.compare({ mode: 'release', repo, from: 'v1.0', to: 'v2.0' },
    { tag: 'v1.0', files: oldFiles }, { tag: 'v2.0', files: newFiles, info });
}

async function inspect(page, accessibility) {
  assert.deepEqual(await page.locator('.metric .value').allTextContents(), ['3', '3', '18']);
  assert.equal(await page.locator('#traces .matched').count(), 18);
  assert.equal(await page.locator('#traces .added').count(), 3);
  assert.equal(await page.locator('#traces .unmatched').count(), 3);
  assert.equal(await page.locator('#traces .trace circle').count(), 42);
  await page.click('#help');
  await page.uncheck('#single-keys');
  await page.keyboard.press('Escape');
  await page.reload();
  await page.waitForSelector('#expanded-file .review');
  await page.keyboard.press('j');
  await page.keyboard.press('/');
  await page.keyboard.press('?');
  assert.equal(await page.textContent('#position'), '1 / 24');
  assert.equal(await page.locator('#filter:focus, #guide[open]').count(), 0);
  await page.click('#help');
  await page.check('#single-keys');
  await page.keyboard.press('Escape');
  const second = page.locator('.asset-row .expand').nth(1);
  await second.hover();
  assert.ok(await page.isVisible('#traces .trace:nth-child(2).highlight'));
  await page.hover('#traces .trace:nth-child(2)');
  assert.ok(await page.isVisible('.asset-row.highlight .expand'));
  await page.hover('#help');
  assert.equal(await page.locator('#traces .highlight, .asset-row.highlight').count(), 0);
  await page.focus('#map');
  await page.keyboard.press('End');
  assert.match(await page.textContent('#map-cursor'), /Matched/);
  await page.keyboard.press('Enter');
  assert.ok(await page.isVisible('.open.matched .expand'));
  await page.focus('#map');
  await page.keyboard.press('Home');
  await page.keyboard.press('Enter');
  assert.ok(await page.isVisible('.open.unmatched .expand'));
  assert.equal(await page.textContent('.detail .gain mark'), 'i386');
  assert.equal(await page.textContent('.detail .lost mark'), 'i686');
  const first = await page.getAttribute('.asset-row.open', 'id');
  await page.keyboard.press('v');
  assert.ok(await page.isVisible('.open.viewed .expand'));
  await page.keyboard.press('j');
  assert.notEqual(await page.getAttribute('.asset-row.open', 'id'), first);
  assert.equal(await page.textContent('.detail-title'), 'No matching filename');
  await page.keyboard.press('k');
  assert.equal(await page.getAttribute('.asset-row.open', 'id'), first);
  await page.click('#refine');
  await page.selectOption('#seen', 'read');
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('.asset-row').count(), 1);
  assert.equal(await page.getAttribute('.read-state', 'aria-pressed'), 'true');
  await page.click('.read-state');
  assert.ok(await page.isVisible('#no-files'));
  await page.click('#reset-search');
  await page.click('#pair-view');
  assert.ok(await page.isHidden('#inspector'));
  assert.ok(await page.isVisible('.asset-row.unmatched .before'));
  assert.equal(await page.locator('.asset-row.unmatched .after').count(), 0);
  await page.click('#layout-toggle');
  assert.ok(await page.isVisible('.asset-row:first-child .before'));
  assert.ok(await page.isVisible('.asset-row:first-child .after .absent'));
  await accessibility(page);
  await page.click('#layout-toggle');
  await page.click('#pair-view');
  assert.ok(await page.isVisible('#expanded-file .review'));
  await page.click('.gain .copy-file');
  assert.equal(await page.evaluate(() => window.testCopy), 'bat_0.27.0_i386.deb');
  assert.equal(await page.locator('.review .copy-url').count(), 0);

  const digest = examples.bat.after.info['bat_0.27.0_i386.deb'].digest.slice(7);
  await page.click('.fact-digest td:last-child .digest-link');
  assert.equal(await page.textContent('#digest-value'), digest);
  assert.equal(await page.evaluate(() => document.activeElement.id), 'digest-input');
  await page.fill('#digest-input', 'unknown');
  assert.match(await page.textContent('#digest-status'), /64 hexadecimal/);
  await page.fill('#digest-input', 'sha256:' + digest.toUpperCase());
  assert.ok(await page.isVisible('#digest-status.added'));
  await page.fill('#digest-input', (digest[0] === '0' ? '1' : '0') + digest.slice(1));
  assert.equal(await page.locator('#digest-value .differs').count(), 1);
  await page.click('#copy-digest');
  assert.equal(await page.evaluate(() => window.testCopy), digest);
  await accessibility(page);
  await page.keyboard.press('Escape');
  await page.waitForSelector('.fact-digest td:last-child .digest-link:focus');
  assert.equal(await page.inputValue('#digest-input'), '');
  console.log('✓ Release paths, paired reading, viewed filter, diff tokens and hash comparison');
}

async function extremes(page, { checkWidth, accessibility }) {
  const long = 'tool-1.0-' + '架构_'.repeat(120) + '-x86_64-apple-darwin.tar.gz';
  const expected = long.replace('-1.0-', '-2.0-');
  const buffer = Buffer.from('ReleaseLens test file');
  const digest = createHash('sha256').update(buffer).digest('hex');
  const result = comparison('long/files', [long], [expected], { [expected]: { digest: 'sha256:' + digest, size: buffer.length } });
  await replay(page, result);
  assert.equal(await page.textContent('#source-count'), '1 asset');
  assert.equal(await page.textContent('#count'), '1 entry');
  // A path hint must not create its own scroll range or cover the file list.
  const normal = page.viewportSize();
  await page.setViewportSize({ width: 1030, height: 500 });
  await page.focus('#map');
  await page.keyboard.press('Home');
  await page.waitForSelector('#map-cursor');
  assert.deepEqual(await page.locator('#map-cursor code').allTextContents(), [long, expected]);
  assert.ok(await page.locator('#map-cursor').evaluate(tip => {
    const scroller = document.getElementById('scroller');
    const label = tip.querySelector('strong');
    return tip.offsetHeight <= 60 && tip.scrollWidth <= tip.clientWidth + 1 &&
      scroller.scrollHeight === scroller.clientHeight &&
      getComputedStyle(label).color !== getComputedStyle(tip).backgroundColor;
  }));
  await page.keyboard.press('Escape');
  await page.setViewportSize(normal);
  assert.equal(await page.textContent('.detail .old code'), long);
  assert.equal(await page.textContent('.detail .gain code'), expected);
  await page.click('.gain .copy-file');
  assert.equal(await page.evaluate(() => window.testCopy), expected);
  await page.click('.digest-link');
  assert.match(await page.textContent('#digest-source'), /imported/);
  await page.setInputFiles('#digest-local', { name: 'sample.bin', mimeType: 'application/octet-stream', buffer });
  await page.waitForSelector('#digest-status.added');
  assert.equal(await page.inputValue('#digest-input'), digest);
  await page.setInputFiles('#digest-local', { name: 'changed.bin', mimeType: 'application/octet-stream', buffer: Buffer.from('changed') });
  await page.waitForSelector('#digest-status.unmatched');
  assert.match(await page.textContent('#digest-status'), /changed.bin/);
  // Exercise the guard without allocating or transmitting a 64 MiB test file.
  const read = await page.evaluate(async () => {
    const picker = document.querySelector('#digest-local');
    let opened = false;
    Object.defineProperty(picker, 'files', {
      value: [{ size: 64 * 1024 * 1024 + 1, arrayBuffer() { opened = true; } }], configurable: true,
    });
    try { await picker.onchange(); }
    finally { delete picker.files; }
    return opened;
  });
  assert.equal(read, false);
  assert.match(await page.textContent('#digest-status'), /over 64 MiB/);
  assert.equal(await page.inputValue('#digest-input'), '');
  await page.keyboard.press('Escape');
  await page.setViewportSize({ width: 320, height: 680 });
  await page.waitForSelector('.asset-row.open #inspector');
  await checkWidth(page, 'complete filename in mobile inspector');
  assert.equal(await page.textContent('.gain code'), expected);

  const many = comparison('multiple/candidates', ['tool_1.0_i686.deb'], ['tool_2.0_i386.deb', 'tool_2.0_i586.deb']);
  await replay(page, many);
  assert.equal(await page.locator('.candidate-choice option').count(), 2);
  const initial = await page.textContent('.gain code');
  await page.selectOption('.candidate-choice', '1');
  assert.notEqual(await page.textContent('.gain code'), initial);
  assert.equal(await page.locator('.detail .copy-url').count(), 0);
  await checkWidth(page, 'multiple candidates');
  await page.click('#language');
  assert.equal(await page.inputValue('.candidate-choice'), '1');
  await page.click('#language');
  await replay(page, comparison('no/assets', ['old.zip'], []));
  assert.ok(await page.isHidden('#map'));
  assert.equal(await page.locator('#names .asset-row.unmatched').count(), 1);
  assert.equal(await page.locator('.detail .copy-url').count(), 0);
  assert.match(await page.textContent('.link-health'), /absent/);
  await page.click('[data-group=added]');
  assert.ok(await page.isVisible('#no-files'));
  await page.click('#reset-search');

  const files = Array.from({ length: 2000 }, (_, i) => 'tool-1.0-linux-' + i + '.zip');
  await replay(page, comparison('big/list', files, files.map(n => n.replace('linux', 'macos'))));
  assert.equal(await page.textContent('#all-count'), '4000');
  assert.equal(await page.locator('.asset-row').count(), 25);
  await checkWidth(page, '4000 items');
  await page.click('#next');
  assert.match(await page.textContent('#count'), /26–50/);
  await page.setViewportSize({ width: 1320, height: 800 });
  await page.waitForSelector('#map');
  assert.ok(await page.locator('#traces .trace').count() < 150);
  await page.focus('#map');
  await page.keyboard.press('End');
  await page.keyboard.press('Enter');
  assert.match(await page.textContent('#position'), /4000 \/ 4000/);
  assert.ok(await page.isVisible('.open.added .expand'));
  assert.ok(await page.locator('.asset-row').count() < 150);
  await page.fill('#filter', 'macos-1999');
  assert.equal(await page.locator('.asset-row').count(), 1);
  await page.click('#pair-view');
  await page.setViewportSize({ width: 320, height: 680 });
  await page.waitForSelector('.linear .expand');
  await checkWidth(page, 'mobile paired view');
  await page.setViewportSize({ width: 1320, height: 800 });
  await page.click('#pair-view');
  await page.waitForSelector('#dock .detail');
  assert.match(await page.textContent('#expanded-file'), /macos-1999/);
  await accessibility(page);
  console.log('✓ Local file SHA-256, long Unicode names, multiple candidates, empty targets and 4,000 rows');
}

async function drafts(page, base, calls, stub) {
  await page.goto(base);
  await page.waitForSelector('.detail.review');
  await page.click('[data-group=matched]');
  await page.fill('#filter', 'amd64.deb');
  await page.check('#select-page');
  const previous = await page.textContent('#selected');
  const file = await page.textContent('.open .before code');
  await page.fill('#to', 'v2.0');
  assert.ok(await page.isVisible('#result'));
  assert.match(await page.textContent('#where'), /Previous result/);
  assert.match(await page.textContent('#previous-tags'), /v0\.26\.1 → v0\.27\.0/);
  assert.ok(await page.isHidden('#target-tag'));
  assert.ok(await page.isHidden('.inspect-url'));
  assert.ok(await page.isHidden('#export'));
  assert.ok(await page.isHidden('#share'));
  stub.mode = 'rate';
  await page.click('#run');
  await page.waitForSelector('#notice.error');
  assert.match(await page.textContent('#notice'), /rate limit/);
  assert.equal(await page.textContent('#selected'), previous);
  assert.equal(await page.textContent('.open .before code'), file);
  stub.mode = 'wait';
  const wait = page.waitForRequest('https://api.github.com/**');
  await page.click('#notice .secondary');
  await wait;
  await page.waitForSelector('#notice.pending');
  await page.keyboard.press('Escape');
  assert.equal(await page.getAttribute('#lookup', 'aria-busy'), 'false');
  assert.match(await page.textContent('#notice'), /cancelled/);
  stub.resume();
  await page.click('#notice .subtle');
  assert.equal(await page.inputValue('#to'), 'v0.27.0');
  assert.equal(await page.inputValue('#filter'), 'amd64.deb');
  assert.equal(await page.textContent('#selected'), previous);
  assert.equal(await page.textContent('#where'), 'Example');
  assert.ok(await page.isVisible('#export'));
  assert.ok(await page.isVisible('#share'));
  const previousCalls = calls.length;
  await page.click('#toggle-nav');
  await page.click('[data-page=batch]');
  await page.fill('#manifest', '\n# releases\n\na/b v1 v2\nwrong');
  assert.match(await page.textContent('#manifest-status'), /Line 5/);
  await page.click('#jump');
  assert.equal(await page.evaluate(() => {
    const e = document.querySelector('#manifest');
    return e.value.slice(e.selectionStart, e.selectionEnd);
  }), 'wrong');
  await page.click('#populate');
  assert.equal(await page.locator('#queue .record').count(), 3);
  assert.equal(calls.length, previousCalls);
  await page.fill('#manifest', 'sharkdp/bat v0.26.1 v0.27.0\ntest/other v1 v2');
  stub.mode = 'partial';
  await page.click('#batch-run');
  await page.waitForFunction(() => document.querySelector('#queue-state-1')?.textContent.includes('Checking'));
  await page.click('#batch-run');
  assert.match(await page.textContent('#queue-state-0'), /Unmatched files/);
  assert.match(await page.textContent('#queue-state-1'), /Not run/);
  assert.ok(await page.isHidden('#batch-results'));
  stub.resume?.();
  stub.mode = 'ok';
  await page.locator('#queue .record-open').first().click();
  assert.equal(await page.textContent('#where'), 'GitHub API');
  console.log('✓ Previous comparison and selection survive failure, retry, cancel and revert. Batch preview and partial cancel verified');
}

module.exports = async function review(browser, base, tools) {
  const page = await tools.view(browser);
  const calls = [];
  const stub = { mode: 'ok' };
  await page.route('https://**/*', async route => {
    const target = route.request().url();
    calls.push(target);
    if (stub.mode === 'rate') return route.fulfill({ status: 429, json: {} });
    if (stub.mode === 'wait' || (stub.mode === 'partial' && target.includes('test/other'))) {
      await new Promise(resolve => { stub.resume = resolve; });
    }
    const release = target.endsWith('/v0.26.1') ? examples.bat.before : examples.bat.after;
    return route.fulfill({ json: tools.fixture(release) });
  });
  try {
    await page.goto(base);
    await inspect(page, tools.accessibility);
    await extremes(page, tools);
    assert.deepEqual(calls, []);
    await drafts(page, base, calls, stub);
  } finally {
    stub.resume?.();
    await page.close();
  }
};
