'use strict';
const playwright = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { once } = require('node:events');
const server = require('../scripts/serve.js');
const examples = require('../docs/js/examples.js');
const report = require('../docs/js/report.js');
const engine = process.env.BROWSER || 'chromium';
const errors = [];
const portable = path.resolve(__dirname, '../dist/ReleaseLens.html');
const example = report.demoInput('bat');

function fixture(release) {
  return {
    tag_name: release.tag, published_at: release.publishedAt,
    assets: release.files.map(name => ({ name, state: 'uploaded', ...release.info?.[name] })),
  };
}

async function accessibility(page) {
  if (engine !== 'chromium') return;
  await page.evaluate(fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8'));
  const violations = await page.evaluate(async () => {
    await document.fonts.ready;
    const result = await window.axe.run(document, {
      runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] },
    });
    return result.violations.map(v => [v.id, v.nodes.map(n => [n.target.join(' '), n.failureSummary])]);
  });
  assert.deepEqual(violations, []);
}

async function view(browser, config = {}) {
  const page = await browser.newPage({
    viewport: { width: 1320, height: 960 }, locale: 'en-US', colorScheme: 'light', reducedMotion: 'reduce', ...config,
  });
  page.setDefaultTimeout(7000);
  page.on('pageerror', error => {
    console.error('Page error in ' + engine, error.message);
    errors.push(String(error.stack || error));
  });
  // Isolate test clipboard data from the desktop and support engines without clipboard permissions.
  await page.addInitScript(() => Object.defineProperty(navigator, 'clipboard', {
    configurable: true, value: { writeText: async text => { window.testCopy = text; } },
  }));
  return page;
}

async function download(page, selector) {
  const pending = page.waitForEvent('download');
  await page.click(selector);
  return fs.readFileSync(await (await pending).path(), 'utf8');
}

async function listen(app) {
  app.listen(0, '127.0.0.1');
  await once(app, 'listening');
  return 'http://127.0.0.1:' + app.address().port + '/';
}

async function checkWidth(page, id) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  assert.ok(overflow <= 1, id + ' overflow ' + overflow);
}

async function chooseDemo(page, id) {
  await page.click('#choose-demo');
  await page.click('[data-demo=' + id + ']');
  assert.ok(await page.isHidden('#demo-list'));
}

async function workspaceMenu(page, name) {
  await page.click('#toggle-nav');
  await page.click('[data-page=' + name + ']');
}

async function pageSize(page, size) {
  await page.click('#view-options');
  await page.selectOption('#page-size', size);
  await page.keyboard.press('Escape');
}

async function compare(page, base, calls) {
  await page.goto(base);
  await page.waitForSelector('#result:not([hidden])');
  const ids = await page.locator('[id]').evaluateAll(els => els.map(el => el.id));
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(await page.textContent('#project'), 'sharkdp/bat');
  assert.equal(await page.textContent('.detail-title'), 'Possible rename');
  assert.equal(await page.textContent('.gain mark'), 'i386');
  assert.equal(await page.textContent('.lost mark'), 'i686');
  assert.equal(await page.locator('.asset-row').count(), 24);
  assert.equal(await page.locator('.detail .gain button[aria-label="Copy target URL"]').count(), 0);
  assert.ok(await page.locator('img').evaluateAll(imgs => imgs.every(img => img.complete && img.naturalWidth)));
  await page.click('.detail .fact-digest td:last-child .hash');
  assert.equal(await page.evaluate(() => window.testCopy), examples.bat.after.info['bat_0.27.0_i386.deb'].digest.slice(7));
  await accessibility(page);
  await page.click('#help');
  await page.waitForSelector('#guide[open]');
  await accessibility(page);
  await page.keyboard.press('Escape');
  await page.click('[data-group=unmatched]');
  assert.equal(await page.locator('.asset-row').count(), 3);
  await page.click('[data-group=added]');
  await page.click('#refine');
  await page.selectOption('#cpu', 'x86');
  assert.equal(await page.locator('.asset-row').count(), 1);
  assert.match(await page.textContent('#names'), /i386.deb/);
  await page.keyboard.press('Escape');
  await page.click('[data-facet=cpu]');
  await pageSize(page, '10');
  await page.click('[data-group=matched]');
  await page.click('#next');
  assert.match(await page.textContent('#count'), /11–18/);
  await page.click('#prev');
  const inspected = await page.getAttribute('.open', 'id');
  const natural = new Intl.Collator('en', { numeric: true, sensitivity: 'base' });
  const names = () => page.locator('#names .before code').allTextContents();
  await page.selectOption('#sort', 'name:1');
  const asc = await names();
  assert.deepEqual(asc, asc.slice().sort(natural.compare));
  await page.selectOption('#sort', 'name:-1');
  const desc = await names();
  assert.deepEqual(desc, desc.slice().sort(natural.compare).reverse());
  assert.notEqual(asc[0], desc[0]);
  assert.equal(await page.getAttribute('.open', 'id'), inspected);
  if (await page.isEnabled('#prev')) await page.click('#prev');
  await page.check('#select-page');
  await page.click('#next');
  await page.check('#names .asset-row:first-child input');
  assert.equal(await page.textContent('#selected'), '11 selected');
  await page.click('#copy-selection');
  assert.equal((await page.evaluate(() => window.testCopy)).split('\n').length, 11);
  const csv = await download(page, '#save-selection');
  assert.equal(csv.trim().split('\n').length, 12);
  await page.click('#clear-selection');
  assert.ok(await page.isHidden('#bulk'));
  await pageSize(page, '25');
  assert.equal(await page.locator('.asset-row').count(), 18);
  await page.keyboard.press('/');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'filter');
  await page.fill('#filter', 'amd64.deb');
  assert.equal(await page.locator('.asset-row').count(), 2);
  await page.locator('#names .expand').last().click();
  await page.click('#expanded-file .inspect-url');
  assert.equal(await page.textContent('#verdict .detail-title'), 'Filename matches');
  await page.click('#verdict .gain .copy-url');
  assert.match(await page.evaluate(() => window.testCopy), /releases\/download\/v0.27.0\/.*amd64.deb/);
  const chosen = await page.inputValue('#url');
  await page.click('#release-mode');
  assert.equal(await page.inputValue('#filter'), 'amd64.deb');
  await page.click('#asset-mode');
  assert.equal(await page.inputValue('#url'), chosen);
  await page.click('#share');
  const shared = await page.evaluate(() => window.testCopy);
  assert.ok(shared.startsWith(base + '#demo=bat&mode=asset&file='));
  await page.goto(shared);
  await page.waitForSelector('#verdict .match');
  assert.equal(await page.inputValue('#url'), chosen);
  await page.click('#export');
  await page.click('#report');
  assert.match(await page.evaluate(() => window.testCopy), /Offline example/);
  await page.click('#export');
  const data = JSON.parse(await download(page, '#export-json'));
  assert.equal(data.offline, true);
  assert.equal(data.status, 'match');
  await page.click('#export');
  assert.match(await download(page, '#export-csv'), /base_name.*target_name/);
  await page.click('#export');
  assert.match(await download(page, '#export-md'), /^### ReleaseLens/);
  await page.click('#export');
  await page.click('#integrate');
  await page.waitForSelector('#snippets[open]');
  assert.match(await page.textContent('#snippet-yaml'), /Lance-Gan\/ReleaseLens@v0\.4\.0/);
  await page.click('#copy-cli');
  assert.ok((await page.evaluate(() => window.testCopy)).includes(chosen));
  await page.keyboard.press('Escape');
  await page.setInputFiles('#report-file', {
    name: 'replay.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(data)),
  });
  await page.waitForFunction(() => document.querySelector('#where').textContent === 'Imported');
  assert.equal(await page.inputValue('#url'), chosen);
  await page.click('#share');
  assert.ok(!(await page.evaluate(() => window.testCopy)).includes('demo='));
  await page.fill('#filter', 'nothing-matches');
  assert.ok(await page.isVisible('#no-files'));
  await page.click('#reset-search');
  assert.equal(await page.inputValue('#filter'), '');
  await chooseDemo(page, 'localsend');
  assert.match(await page.textContent('#overlap'), /8 original filenames point to 4 distinct target files/);
  await chooseDemo(page, 'bat');
  await page.click('#release-mode');
  await page.keyboard.press('j');
  await page.waitForSelector('#expanded-file');
  await page.keyboard.press('k');
  await page.keyboard.press('Escape');
  assert.ok(await page.isHidden('#expanded-file'));
  assert.equal(calls.length, 0);
  console.log('✓ Offline comparisons, sorting, filtering, size, selection, keyboard, hashes, URL safety and exports');
}

async function live(page, base, calls, stub) {
  const liveResult = '#where.live';
  await page.click('#swap');
  assert.equal(await page.inputValue('#from'), 'v0.27.0');
  await page.click('#swap');
  await page.click('[data-pick=to]');
  await page.waitForSelector('.tag-option:nth-child(3)');
  await page.fill('#tag-query', 'v0.27');
  assert.equal(await page.locator('.tag-option').count(), 1);
  await page.click('.tag-option');
  assert.equal(await page.inputValue('#to'), 'v0.27.0');
  assert.ok(calls[0].includes('releases?per_page=30'));
  await page.click('#run');
  await page.waitForSelector(liveResult);
  assert.equal(calls.length, 3);
  assert.equal(await page.evaluate(() => localStorage.getItem('releaselens.history')), null);
  await page.click('#asset-mode');
  await page.click('#release-mode');
  assert.equal(calls.length, 3);
  await page.fill('#to', 'latest');
  await page.keyboard.press('Control+Enter');
  await page.waitForSelector(liveResult);
  assert.ok(calls.at(-1).endsWith('/releases/latest'));
  await page.click('#share');
  const shared = await page.evaluate(() => window.testCopy);
  assert.match(shared, /to=v0.27.0/);
  await page.goto(shared);
  await page.waitForSelector('#notice:not([hidden])');
  assert.equal(calls.length, 5);
  assert.ok(await page.isHidden('#result'));
  await page.click('#asset-mode');
  await page.fill('#url', 'https://example.com/file');
  await page.click('#run');
  await page.waitForSelector('#notice.error');
  assert.equal(calls.length, 5);
  assert.equal(await page.getAttribute('#url', 'aria-invalid'), 'true');
  await page.click('#clear');
  await page.fill('#url', example.url);
  for (const [mode, pattern] of [['missing', /Release not found/], ['rate', /rate limit/]]) {
    stub.mode = mode;
    await page.click('#run');
    await page.waitForSelector('#notice.error');
    assert.match(await page.textContent('#notice'), pattern);
  }
  stub.mode = 'wait';
  const pending = page.waitForRequest('https://api.github.com/**');
  await page.click('#run');
  await pending;
  await page.click('#notice button');
  assert.ok(await page.isEnabled('#run'));
  await chooseDemo(page, 'llama');
  stub.resume();
  stub.mode = 'ok';
  await page.waitForSelector('#verdict .missing');
  assert.match(await page.textContent('#project'), /llama/);
  await page.goto(base + '#demo=__proto__');
  await page.waitForSelector('#notice:not([hidden])');
  assert.ok(await page.isHidden('#result'));
  await page.click('#try-example');
  console.log('✓ Tag search, swaps, latest, pinned links, input errors, 404, 429 and stale-request cancellation');
}

async function workspace(page, base, calls, stub) {
  const previous = calls.length;
  await page.click('#bookmark');
  assert.equal(await page.getAttribute('#bookmark', 'aria-pressed'), 'true');
  await workspaceMenu(page, 'saved');
  assert.ok(page.url().endsWith('#saved'));
  await page.goBack();
  await page.waitForSelector('#compare-page:not([hidden])');
  await page.goForward();
  await page.waitForSelector('#library-page:not([hidden])');
  assert.equal(await page.locator('#records .record').count(), 1);
  await page.click('#records .record-open');
  assert.ok(await page.isHidden('#source-tag'));
  assert.ok(await page.isHidden('#target-tag'));
  assert.ok(await page.isHidden('#result'));
  assert.equal(calls.length, previous);
  await workspaceMenu(page, 'history');
  await page.check('#remember-history');
  await workspaceMenu(page, 'compare');
  await page.click('#run');
  await page.waitForSelector('#where.live');
  await workspaceMenu(page, 'history');
  assert.equal(await page.locator('#records .record').count(), 1);
  await page.click('#clear-history');
  await page.click('#confirm-clear');
  assert.equal(await page.locator('#records .record').count(), 0);
  await workspaceMenu(page, 'saved');
  await page.click('#run-saved');
  assert.match(await page.inputValue('#manifest'), /v0\.27/);
  await page.fill('#manifest', 'sharkdp/bat v0.26.1 v0.27.0\ninvalid');
  await page.click('#batch-run');
  await page.waitForSelector('#batch-notice.error');
  assert.match(await page.textContent('#batch-notice'), /Line 2/);
  assert.equal(calls.length, previous + 2);
  await page.setInputFiles('#batch-file', {
    name: 'checks.txt', mimeType: 'text/plain',
    buffer: Buffer.from('sharkdp/bat v0.26.1 v0.27.0\n' + example.url + ' v0.27.0'),
  });
  await page.waitForFunction(() => document.querySelector('#manifest').value.includes('https://'));
  const manifest = JSON.parse(await download(page, '#manifest-export'));
  assert.equal(manifest.length, 2);
  const before = calls.length;
  await page.click('#batch-run');
  await page.waitForSelector('#batch-results:not([hidden])');
  assert.equal(calls.length, before + 2);
  assert.match(await page.textContent('#batch-summary'), /2 affected/);
  const artifact = await download(page, '#batch-json');
  assert.equal(JSON.parse(artifact).items.length, 2);
  await page.setInputFiles('#report-file', {
    name: 'batch.json', mimeType: 'application/json', buffer: Buffer.from(artifact),
  });
  await page.waitForFunction(() => document.querySelector('#batch-summary').textContent.includes('Imported report'));
  assert.equal(calls.length, before + 2);
  await page.click('#batch-copy');
  assert.match(await page.evaluate(() => window.testCopy), /Batch checks/);
  await accessibility(page);
  await page.locator('#batch-rows .record-open').last().click();
  await page.waitForSelector('#verdict .review');
  assert.equal(await page.textContent('#where'), 'Imported');
  assert.equal(calls.length, before + 2);
  await workspaceMenu(page, 'batch');
  stub.mode = 'rate';
  await page.click('#batch-run');
  await page.waitForSelector('#batch-results:not([hidden])');
  assert.equal(calls.length, before + 3);
  assert.match(await page.textContent('#batch-summary'), /2 incomplete/);
  assert.match(await page.textContent('#batch-rows'), /Skipped/);
  stub.mode = 'ok';
  await chooseDemo(page, 'bat');
  await page.click('#language');
  assert.equal(await page.textContent('#verdict .detail-title'), '可能改名');
  assert.match(await page.locator('.asset-row .before').first().textContent(), /原文件/);
  await page.click('#theme');
  await page.goto(base);
  await page.reload();
  await page.waitForSelector('#result:not([hidden])');
  assert.equal(await page.getAttribute('html', 'lang'), 'zh-CN');
  assert.equal(await page.getAttribute('html', 'data-theme'), 'dark');
  assert.equal(await page.textContent('#expanded-file .detail-title'), '可能改名');
  await accessibility(page);
  await page.click('#export');
  await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', { value: undefined }));
  await page.click('#report');
  await page.waitForSelector('#manual[open]');
  assert.match(await page.inputValue('#manual-value'), /离线示例/);
  await page.keyboard.press('Escape');
  console.log('✓ Saved inputs, opt-in history, batch import, de-duplication, partial errors, clipboard fallback and Chinese dark mode');
}

async function languageChecks(browser, base) {
  const page = await view(browser, { locale: 'zh-CN' });
  const check = async (lang, title, next) => {
    await page.waitForSelector('#expanded-file .detail-title');
    assert.equal(await page.getAttribute('html', 'lang'), lang);
    assert.equal(await page.textContent('#expanded-file .detail-title'), title);
    assert.equal(await page.textContent('#language span'), next);
    assert.equal(await page.getAttribute('#films', 'href'),
      'https://lance-gan.github.io/ReleaseLens/watch/?film=demo&lang=' + (lang === 'en' ? 'en' : 'zh'));
    assert.ok((await page.getAttribute('#readme', 'href')).endsWith(lang === 'en' ? '#readme' : '/README.zh-CN.md'));
  };
  try {
    await page.goto(base);
    assert.match(await page.evaluate(() => navigator.language), /^zh/);
    await check('en', 'Possible rename', '中文');
    assert.equal(await page.evaluate(() => localStorage.getItem('releaselens.lang')), null);
    await page.click('#language');
    await page.reload();
    await check('zh-CN', '可能改名', 'EN');
    await page.click('#language');
    await page.reload();
    await check('en', 'Possible rename', '中文');
    await page.evaluate(() => localStorage.setItem('releaselens.lang', 'unexpected'));
    await page.reload();
    await check('en', 'Possible rename', '中文');
    await page.addInitScript(() => Object.defineProperty(window, 'localStorage', {
      get() { throw new DOMException('Storage disabled', 'SecurityError'); },
    }));
    await page.reload();
    await check('en', 'Possible rename', '中文');
    await page.click('#language');
    await check('zh-CN', '可能改名', 'EN');
    await page.reload();
    await check('en', 'Possible rename', '中文');
  } finally { await page.close(); }
  console.log('✓ English first run, explicit language choices, invalid or unavailable storage');
}

async function portableChecks(browser) {
  const html = fs.readFileSync(portable, 'utf8');
  for (const file of ['LICENSE', 'docs/fonts/OFL-Mono.txt', 'docs/fonts/OFL-Sans.txt']) {
    assert.ok(html.includes(fs.readFileSync(path.resolve(__dirname, '..', file), 'utf8').trim()));
  }
  let count = 0;
  for (const [width, locale] of [[320, 'en-US'], [390, 'zh-CN'], [768, 'en-US'], [1024, 'zh-CN'], [1440, 'en-US']]) {
    const page = await view(browser, { viewport: { width, height: 850 }, locale });
    const external = [];
    page.on('request', r => { if (/^https?:/.test(r.url())) external.push(r.url()); });
    await page.goto(pathToFileURL(portable).href);
    await page.waitForSelector('#result:not([hidden])');
    assert.equal(await page.getAttribute('html', 'lang'), 'en');
    if (locale === 'zh-CN') {
      await page.click('#language');
      assert.equal(await page.getAttribute('html', 'lang'), 'zh-CN');
    }
    if (width === 320) {
      const fonts = await page.evaluate(async () => {
        const styles = ['400 13px "Plex Mono"', '600 13px "Plex Mono"', '500 14px "Plex Sans"'];
        return Promise.all(styles.map(async style => (await document.fonts.load(style))[0]?.status));
      });
      assert.deepEqual(fonts, ['loaded', 'loaded', 'loaded']);
    }
    if (width < 600) {
      await accessibility(page);
      await page.click('#toggle-nav');
      assert.ok(await page.isVisible('#nav-list'));
      await page.keyboard.press('Escape');
      assert.ok(await page.isHidden('#nav-list'));
      await page.check('#select-page');
      assert.equal(await page.locator('.asset-row.selected').count(), 24);
      await page.click('#clear-selection');
      await page.selectOption('#sort', 'name:-1');
      await checkWidth(page, 'mobile controls');
    }
    for (const mode of ['asset', 'release']) {
      await page.click('#' + mode + '-mode');
      for (const id of Object.keys(examples)) {
        await chooseDemo(page, id);
        await checkWidth(page, width + ' ' + mode + ' ' + id);
        assert.equal(await page.textContent('#project'), examples[id].repo);
        assert.equal(await page.locator('#verdict .detail').count(), Number(mode === 'asset'));
        count++;
      }
    }
    assert.deepEqual(external, []);
    await page.close();
  }
  console.log('✓ Portable HTML, no external requests, ' + count + ' layout/mode/example combinations');
}

async function hostedChecks(browser) {
  const api = [];
  const app = server({ api: true, token: 'unit-test-only', repositories: ['sharkdp/bat'], fetcher(url, opts) {
    assert.equal(opts.headers.Authorization, 'Bearer unit-test-only');
    api.push(url);
    if (url.includes('?per_page')) return Response.json([fixture(examples.bat.before), fixture(examples.bat.after)]);
    return Response.json(fixture(url.endsWith('/v0.26.1') ? examples.bat.before : examples.bat.after));
  } });
  try {
    const base = await listen(app);
    const page = await view(browser);
    const external = [];
    page.on('request', req => { if (!req.url().startsWith(base)) external.push(req.url()); });
    await page.goto(base);
    await page.click('[data-pick=from]');
    await page.waitForSelector('.tag-option:nth-child(2)');
    await page.click('.tag-option:first-child');
    await page.click('#run');
    await page.waitForSelector('#where.live');
    assert.equal(await page.textContent('#where'), 'Self-hosted');
    await page.click('#run');
    await page.waitForSelector('#where.live');
    assert.equal(api.length, 3);
    await page.fill('#repo', 'denied/repo');
    await page.click('#run');
    await page.waitForSelector('#notice.error');
    assert.match(await page.textContent('#notice'), /allowlist/);
    assert.equal(api.length, 3);
    assert.deepEqual(external, []);
    assert.doesNotMatch(await page.content(), /unit-test-only/);
    await page.close();
    console.log('✓ End-to-end self-hosted API, cache, picker, restricted repositories and browser isolation');
  } finally { app.close(); }
}

async function main() {
  const app = server();
  const browser = await playwright[engine].launch();
  try {
    console.log(engine, browser.version());
    const base = await listen(app);
    const page = await view(browser);
    const calls = [], stub = { mode: 'ok' };
    await page.route('https://api.github.com/**', async route => {
      const endpoint = route.request().url();
      calls.push(endpoint);
      if (stub.mode === 'missing') return route.fulfill({ status: 404, json: {} });
      if (stub.mode === 'rate') return route.fulfill({ status: 429, json: {} });
      if (stub.mode === 'wait') await new Promise(resolve => { stub.resume = resolve; });
      if (endpoint.includes('?per_page')) {
        return route.fulfill({ json: [fixture(examples.bat.before), fixture(examples.bat.after)] });
      }
      const release = endpoint.endsWith('/v0.26.1') ? examples.bat.before : examples.bat.after;
      return route.fulfill({ json: fixture(release) });
    });
    await compare(page, base, calls);
    await live(page, base, calls, stub);
    await workspace(page, base, calls, stub);
    await page.close();
    await languageChecks(browser, base);
    await portableChecks(browser);
    await hostedChecks(browser);
    await require('./films.js')(browser, { view, checkWidth });
    await require('./surface.js')(browser, base, { view, accessibility });
    await require('./review.js')(browser, base, { view, accessibility, checkWidth, fixture });
    assert.deepEqual(errors, []);
    if (engine === 'chromium') console.log('✓ Automated WCAG 2.0, 2.1 and 2.2 A/AA rule checks');
  } finally {
    app.close();
    await browser.close();
  }
}
main().catch(err => { console.error(err); process.exitCode = 1; });
