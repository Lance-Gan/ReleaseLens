'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { version } = require('../package.json');

module.exports = async function films(browser, { view, checkWidth }) {
  const base = pathToFileURL(path.resolve(__dirname, '../docs/watch/index.html')).href;
  const page = await view(browser, { locale: 'zh-CN' });
  const external = [];
  page.on('request', request => {
    if (/^https?:/.test(request.url())) external.push(request.url());
  });
  try {
    for (const [query, film, lang, chapterCount, lineCount, download] of [
      ['', 'trailer', 'en', 7, 7, 'Trailer.mp4'],
      ['?film=demo&lang=zh&t=11.4', 'demo', 'zh', 8, 24, 'Demo.zh-CN.mp4'],
    ]) {
      await page.goto(base + query, { waitUntil: 'domcontentloaded' });
      await page.waitForSelector('#entries button');
      assert.equal(await page.getAttribute('html', 'lang'), lang === 'zh' ? 'zh-CN' : 'en');
      assert.equal(await page.getAttribute('nav a[aria-current]', 'id'), film);
      assert.equal(await page.getAttribute('#video', 'src'), film + '-' + lang + '.mp4');
      assert.equal(await page.getAttribute('#captions', 'href'), film + '-' + lang + '.vtt');
      assert.ok((await page.getAttribute('#hd', 'href')).endsWith('/v' + version + '/ReleaseLens-' + download));
      assert.equal(await page.locator('#entries li').count(), chapterCount);
      assert.ok(await page.locator('#video').evaluate(v => v.paused));
      await page.click('#transcript');
      assert.equal(await page.locator('#entries li').count(), lineCount);
      // Text navigation must work even on runners without a platform H.264 decoder.
      if (film === 'demo') {
        assert.equal(await page.getAttribute('#entries [aria-current] time', 'datetime'), 'PT11.4S');
        await page.click('#share');
        const copy = new URL(await page.evaluate(() => window.testCopy));
        assert.equal(copy.searchParams.get('lang'), 'zh');
        assert.ok(Math.abs(Number(copy.searchParams.get('t')) - 11.4) < 0.05);
        assert.match(await page.getAttribute('#language', 'href'), /lang=en&t=11/);
      }
      await page.click('#chapters');
      assert.equal(await page.locator('#entries li').count(), chapterCount);
      for (const width of [360, 1300]) {
        await page.setViewportSize({ width, height: 800 });
        await checkWidth(page, film + ' at ' + width);
      }
    }
    assert.deepEqual(external, []);
    console.log('✓ Offline film navigation, bilingual transcripts, chapter links and narrow screens');
  } finally { await page.close(); }
};
