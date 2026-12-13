'use strict';
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { once } = require('node:events');
const server = require('../scripts/serve.js');
const examples = require('../docs/js/examples.js');

function fixture(release) {
  return { tag_name: release.tag, assets: release.files.map(name => ({ name, state: 'uploaded' })) };
}

async function accessibility(page) {
  await page.addScriptTag({ path: require.resolve('axe-core/axe.min.js') });
  return page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.allSettled(document.getAnimations().map(a => a.finished));
    const result = await window.axe.run(document, {
      runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] },
    });
    return result.violations.map(v => [v.id, v.nodes.map(n => [n.target.join(' '), n.failureSummary])]);
  });
}

async function main() {
  const app = server();
  const browser = await chromium.launch();
  const errors = [];
  const attach = page => {
    page.setDefaultTimeout(5000);
    page.on('pageerror', error => errors.push(String(error)));
  };
  try {
    app.listen(0, '127.0.0.1');
    await once(app, 'listening');
    const base = 'http://127.0.0.1:' + app.address().port + '/';
    const page = await browser.newPage({ viewport: { width: 1280, height: 920 }, locale: 'en-US', colorScheme: 'light' });
    attach(page);
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
    const calls = [];
    let behavior = 'ok';
    let delayed;
    await page.route('https://api.github.com/**', async route => {
      const endpoint = route.request().url();
      calls.push(endpoint);
      const release = endpoint.endsWith('/v0.26.1') ? examples.bat.before : examples.bat.after;
      if (behavior === 'missing') return route.fulfill({ status: 404, json: {} });
      if (behavior === 'rate') return route.fulfill({ status: 429, json: {} });
      if (behavior === 'wait') await new Promise(resolve => { delayed = resolve; });
      return route.fulfill({ json: fixture(release) });
    });
    await page.goto(base);
    await page.waitForSelector('#result:not([hidden])');
    const ids = await page.locator('[id]').evaluateAll(els => els.map(el => el.id));
    assert.equal(new Set(ids).size, ids.length, 'Page IDs must be unique');
    assert.equal(await page.textContent('#verdict-heading'), 'Possible rename');
    assert.equal(await page.textContent('#highlight .gain mark'), 'i386');
    assert.equal(await page.textContent('#highlight .lost mark'), 'i686');
    assert.ok(await page.locator('img').evaluateAll(imgs => imgs.every(img => img.complete && img.naturalWidth)));
    assert.deepEqual(await accessibility(page), []);
    console.log('✓ Desktop loading, inline diffs, artwork and WCAG checks');

    await page.click('#help');
    assert.ok(await page.isVisible('#guide'));
    await page.keyboard.press('Escape');
    await page.click('#release-mode');
    assert.equal(await page.inputValue('#repo'), 'sharkdp/bat');
    assert.equal(await page.locator('#names li').count(), 3);
    await page.click('#filters button:nth-child(3)');
    assert.equal(await page.locator('#names li').count(), 8);
    await page.click('#next');
    assert.match(await page.textContent('#count'), /9–16/);
    await page.click('#prev');
    await page.fill('#filter', 'amd64.deb');
    assert.ok((await page.locator('#names li').count()) > 0);
    await page.click('#names li:first-child button');
    assert.equal(await page.textContent('#verdict-heading'), 'Filename matches');
    const chosen = await page.inputValue('#url');
    await page.click('#release-mode');
    await page.click('#asset-mode');
    assert.equal(await page.inputValue('#url'), chosen);
    assert.equal(await page.textContent('#verdict-heading'), 'Filename matches');
    await page.click('#share');
    const link = await page.evaluate(() => navigator.clipboard.readText());
    assert.ok(link.startsWith(base + '#demo=bat&mode=asset&file='));
    await page.goto(link);
    await page.waitForSelector('.verdict.match');
    await page.click('#report');
    const markdown = await page.evaluate(() => navigator.clipboard.readText());
    assert.match(markdown, /Offline example/);
    const downloaded = page.waitForEvent('download');
    await page.click('#export');
    const download = await downloaded;
    const data = JSON.parse(fs.readFileSync(await download.path(), 'utf8'));
    assert.equal(data.offline, true);
    assert.equal(data.status, 'match');
    await page.fill('#filter', 'ZZZ-not-present');
    assert.ok(await page.isVisible('.no-items'));
    await page.click('[data-demo=localsend]');
    assert.match(await page.textContent('#overlap'), /8 original names map to 4/);
    assert.equal(calls.length, 0);
    console.log('✓ Offline examples, modes, filtering, pagination, reuse, clipboard and JSON');

    await page.click('[data-demo=bat]');
    await page.click('#run');
    await page.waitForSelector('#where.live');
    assert.equal(calls.length, 2);
    await page.click('#release-mode');
    assert.equal(calls.length, 2);
    await page.fill('#to', 'latest');
    await page.click('#run');
    await page.waitForSelector('#where.live');
    assert.ok(calls.at(-1).endsWith('/releases/latest'));
    await page.click('#share');
    const shared = await page.evaluate(() => navigator.clipboard.readText());
    assert.match(shared, /to=v0.27.0/);
    await page.goto(shared);
    await page.waitForSelector('#notice:not([hidden])');
    assert.equal(calls.length, 4);
    assert.ok(await page.isHidden('#result'));
    await page.click('#asset-mode');
    await page.fill('#url', 'https://example.com/file');
    await page.click('#run');
    await page.waitForSelector('#notice.error');
    assert.equal(calls.length, 4);
    await page.click('#clear');
    await page.fill('#url', 'https://github.com/sharkdp/bat/releases/download/v0.26.1/bat_0.26.1_i686.deb');
    behavior = 'missing';
    await page.click('#run');
    await page.waitForSelector('#notice.error');
    assert.match(await page.textContent('#notice'), /Release not found/);
    behavior = 'rate';
    await page.click('#run');
    await page.waitForSelector('#notice.error');
    assert.match(await page.textContent('#notice'), /rate limit/);
    behavior = 'wait';
    const pending = page.waitForRequest('https://api.github.com/**');
    await page.click('#run');
    await pending;
    await page.click('#notice button');
    assert.ok(await page.isEnabled('#run'));
    await page.click('[data-demo=llama]');
    delayed();
    await page.waitForSelector('.verdict.missing');
    assert.match(await page.textContent('#project'), /llama/);
    console.log('✓ Live request simulation, latest, shared-link consent, invalid input, 404, 429 and cancellation');

    await page.click('#language');
    await page.click('#theme');
    await page.goto(base);
    await page.reload();
    await page.waitForSelector('#result:not([hidden])');
    assert.equal(await page.getAttribute('html', 'lang'), 'zh-CN');
    assert.equal(await page.getAttribute('html', 'data-theme'), 'dark');
    assert.equal(await page.textContent('#verdict-heading'), '文件可能改名了');
    assert.deepEqual(await accessibility(page), []);
    await page.close();
    console.log('✓ Locale and theme persistence, Chinese dark mode WCAG checks');

    const portablePath = path.resolve(__dirname, '../dist/ReleaseLens.html');
    assert.ok(fs.readFileSync(portablePath, 'utf8').includes(fs.readFileSync(path.resolve(__dirname, '../LICENSE'), 'utf8').trim()));
    const portable = pathToFileURL(portablePath).href;
    for (const [width, locale] of [[320, 'en-US'], [390, 'zh-CN'], [768, 'en-US'], [1440, 'zh-CN']]) {
      const view = await browser.newPage({ viewport: { width, height: 850 }, locale });
      attach(view);
      const external = [];
      view.on('request', request => { if (/^https?:/.test(request.url())) external.push(request.url()); });
      await view.goto(portable);
      await view.waitForSelector('#result:not([hidden])');
      for (const mode of ['asset', 'release']) {
        await view.click('#' + mode + '-mode');
        for (const name of Object.keys(examples)) {
          await view.click('[data-demo=' + name + ']');
          const overflow = await view.evaluate(() => document.documentElement.scrollWidth - innerWidth);
          assert.ok(overflow <= 1, `${width}px ${mode} ${name} horizontal overflow ${overflow}`);
        }
      }
      assert.deepEqual(external, []);
      await view.close();
    }
    console.log('✓ Portable file runs offline, 40 viewport/mode/demo combinations');
    assert.deepEqual(errors, []);
  } finally {
    app.close();
    await browser.close();
  }
}
main().catch(err => { console.error(err); process.exitCode = 1; });
