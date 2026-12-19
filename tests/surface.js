'use strict';
// Check the rendered coordinates. Matching row counts cannot catch a line
// drawn against the wrong file after a scroll, drag or density change.
const assert = require('node:assert/strict');
const examples = require('../docs/js/examples.js');

async function aligned(page) {
  const report = await page.evaluate(async () => {
    await document.fonts.ready;
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const failures = [];
    const traces = document.querySelectorAll('#traces .trace');
    const get = id => document.getElementById(id);
    for (const trace of traces) {
      const row = get('file-' + trace.dataset.id);
      const circles = [...trace.querySelectorAll('circle')];
      if (!row) { failures.push('Missing source for ' + trace.dataset.id); continue; }
      for (const side of ['before', 'after']) {
        const end = row.querySelector('.' + side);
        if (!end) continue;
        const circle = side === 'before' ? circles[0] : circles.at(-1);
        const button = end.getBoundingClientRect(), point = circle.getBoundingClientRect();
        const dy = point.y + point.height / 2 - button.y - button.height / 2;
        const dx = side === 'before' ? point.x + point.width / 2 - button.right : button.left - point.x - point.width / 2;
        if (Math.abs(dy) > 1.1 || Math.abs(dx - 7) > 1.1) failures.push({ id: row.id, side, dx, dy });
      }
    }
    return { paths: traces.length, failures: failures.slice(0, 4) };
  });
  assert.ok(report.paths > 0);
  assert.deepEqual(report.failures, []);
}

async function viewOption(page, id, value) {
  await page.click('#view-options');
  await page.selectOption('#' + id, value);
  await page.keyboard.press('Escape');
}

async function verifyBoard(page, accessibility) {
  await page.waitForSelector('#map');
  assert.equal(await page.locator('.end.before').count(), 21);
  assert.equal(await page.locator('.end.after').count(), 21);
  assert.equal(await page.locator('.band').count(), 3);
  assert.equal(await page.locator('.suggestion').count(), 1);
  assert.equal(await page.textContent('.candidate-end .filename'), 'bat_0.27.0_i386.deb');
  assert.equal(await page.textContent('.open .number'), 'A01');
  assert.equal(await page.textContent('.candidate-end .number'), 'B08');
  assert.equal(await page.textContent('#target-total'), '73.5 MiB');
  assert.match(await page.textContent('.size-change td'), /\+325.6 KiB.*10.8%/);
  const size = page.locator('.measured .bytes').first();
  await size.click();
  assert.equal(await size.textContent(), examples.bat.before.info[examples.bat.file].size + ' B');
  await size.click();
  assert.equal(await size.textContent(), '2.9 MiB');
  await aligned(page);

  // Hit the actual stroke near its source, away from the candidate crossover.
  // A test that calls click() on an SVG group can silently hit another path.
  const segment = await page.locator('#traces .matched .wire').first().evaluate(path => {
    const point = path.getPointAtLength(path.getTotalLength() * .08).matrixTransform(path.getScreenCTM());
    return { x: point.x, y: point.y, id: path.parentElement.dataset.id };
  });
  await page.mouse.move(segment.x, segment.y);
  assert.ok(await page.isVisible('#map-cursor'));
  await page.mouse.click(segment.x, segment.y);
  assert.equal(await page.getAttribute('.asset-row.open', 'id'), 'file-' + segment.id);
  assert.equal(await page.locator('.suggestion').count(), 0);
  await page.locator('.asset-row.unmatched .before').first().click();
  assert.equal(await page.textContent('.open .number'), 'A01');
  assert.equal(await page.locator('.suggestion').count(), 1);

  await page.locator('.fold').first().click();
  assert.equal(await page.locator('.end.before').count(), 13);
  assert.equal(await page.locator('.end.after').count(), 13);
  assert.equal(await page.locator('.suggestion').count(), 0);
  assert.equal(await page.locator('.number').first().textContent(), 'A09');
  await page.click('#position');
  assert.equal(await page.locator('.end.before').count(), 21);
  assert.ok(await page.isVisible('.open .expand'));
  await page.locator('.fold').nth(1).click();
  await page.click('#unfold');
  await page.keyboard.press(']');
  assert.equal(await page.textContent('.open .number'), 'A02');
  await page.keyboard.press('[');
  assert.equal(await page.textContent('.open .number'), 'A01');

  // Inspecting a candidate through a filter must preserve the source check,
  // its selection and the fact that the suggestion is unconfirmed.
  await page.click('[data-group=unmatched]');
  await page.check('#select-page');
  await page.click('.trace-link');
  assert.equal(await page.textContent('.detail-title'), 'New in this release');
  assert.equal(await page.textContent('.open .filename'), 'bat_0.27.0_i386.deb');
  await page.click('.trace-link');
  assert.equal(await page.textContent('.detail-title'), 'Possible rename');
  assert.equal(await page.getAttribute('[data-group=unmatched]', 'aria-pressed'), 'true');
  assert.equal(await page.textContent('#selected'), '3 selected');
  await page.click('#clear-selection');
  await page.click('#all-group');
  await page.keyboard.press('v');
  await page.check('.open .tick input');
  await viewOption(page, 'pitch', '30');
  await viewOption(page, 'group-by', 'platform');
  assert.equal(await page.locator('.fold strong').first().textContent(), 'Linux');
  assert.equal(await page.locator('.open .expand').evaluate(el => el.clientHeight), 30);
  assert.ok(await page.isVisible('.open.viewed.selected .expand'));
  await aligned(page);
  await page.click('#layout-toggle');
  assert.ok(await page.isHidden('#map'));
  assert.ok(await page.isVisible('.linear .open .after .absent'));
  await page.click('#layout-toggle');
  await viewOption(page, 'pitch', '46');
  await viewOption(page, 'group-by', 'none');
  assert.equal(await page.locator('.band').count(), 0);
  assert.ok(await page.isVisible('.open.viewed.selected .expand'));
  await page.locator('#scroller').evaluate(el => { el.scrollTop = 277; });
  await aligned(page);
  await page.click('#position');
  assert.equal(await page.locator('#scroller').evaluate(el => el.scrollTop), 0);
  await page.click('#clear-selection');
  await page.click('#view-options');
  await accessibility(page);
  await page.click('#reset-layout');
  assert.equal(await page.inputValue('#pitch'), '38');
  assert.equal(await page.locator('.band').count(), 3);
  const initial = await page.locator('#splitter').boundingBox();
  await page.mouse.move(initial.x + 4, initial.y + 120);
  await page.mouse.down();
  await page.mouse.move(initial.x - 96, initial.y + 120, { steps: 4 });
  await page.mouse.up();
  const end = await page.locator('#splitter').boundingBox();
  assert.ok(end.x < initial.x - 90);
  await aligned(page);
  await page.focus('#splitter');
  await page.keyboard.press('ArrowRight');
  const shifted = await page.locator('#splitter').boundingBox();
  assert.equal(Math.round(shifted.x - end.x), 12);
  await page.keyboard.press('Home');
  assert.equal((await page.locator('#splitter').boundingBox()).x, initial.x);
  await aligned(page);
  console.log('✓ Endpoint geometry, candidate navigation, metadata, grouped views, selection and panel resizing');
}

async function commands(page, accessibility) {
  await page.focus('#to');
  await page.keyboard.press('Control+k');
  await page.waitForSelector('#palette[open]');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'command-search');
  await page.keyboard.press('ArrowDown');
  assert.equal(await page.getAttribute('#command-search', 'aria-activedescendant'), 'action-1');
  await page.keyboard.press('Escape');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'to');
  await page.click('#command');
  await page.fill('#command-search', 'unrelated-no-match');
  assert.ok(await page.isVisible('#command-empty'));
  assert.equal(await page.getAttribute('#command-search', 'aria-activedescendant'), null);
  await page.fill('#command-search', 'i386.deb');
  assert.equal(await page.locator('#actions .file').count(), 1);
  await accessibility(page);
  await page.keyboard.press('Enter');
  assert.equal(await page.textContent('.open .filename'), 'bat_0.27.0_i386.deb');
  assert.equal(await page.textContent('.detail-title'), 'New in this release');
  await page.keyboard.press('Control+k');
  await page.fill('#command-search', 'batch');
  await page.keyboard.press('Enter');
  await page.waitForSelector('#batch-guide');
  await page.fill('#manifest', '\n# release checks\n\norg/tool v1 v2\n\norg/next v1 v2\n');
  assert.equal(await page.locator('#queue-rows .record-index').last().textContent(), '06');
  await page.locator('#queue-rows .record-index').last().click();
  assert.equal(await page.locator('#manifest').evaluate(el => el.value.slice(el.selectionStart, el.selectionEnd)), 'org/next v1 v2');
  assert.equal(await page.locator('.record.editing .record-index').textContent(), '06');
  await accessibility(page);
  await page.click('#back-to-work');
  assert.equal(await page.textContent('.open .filename'), 'bat_0.27.0_i386.deb');
  await page.click('#language');
  await page.keyboard.press('Control+k');
  await page.fill('#command-search', '编辑仓库');
  await page.keyboard.press('Enter');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'repo');
  // This is an editor action, including for a pasted URL. It must never
  // trigger an automatic request, even on Enter or after dismissing it.
  await page.keyboard.press('Control+k');
  await page.fill('#command-search', 'sharkdp/bat v0.25.0 v0.26.1');
  assert.match(await page.locator('#actions .option').first().textContent(), /填入对比参数/);
  await page.keyboard.press('Enter');
  assert.equal(await page.inputValue('#repo'), 'sharkdp/bat');
  assert.equal(await page.inputValue('#from'), 'v0.25.0');
  assert.equal(await page.inputValue('#to'), 'v0.26.1');
  assert.ok(await page.isHidden('#tools'));
  assert.match(await page.textContent('#previous-tags'), /v0\.26\.1 → v0\.27\.0/);
  await page.keyboard.press('Escape');
  assert.equal(await page.inputValue('#to'), 'v0.27.0');
  await page.keyboard.press('Control+k');
  const link = 'https://github.com/sharkdp/bat/releases/download/v0.26.1/bat_0.26.1_i686.deb';
  await page.fill('#command-search', link + '?secret=invalid');
  assert.ok(await page.isVisible('#command-empty'));
  await page.fill('#command-search', link + ' v0.27.0');
  await page.keyboard.press('Enter');
  assert.equal(await page.inputValue('#url'), link);
  assert.equal(await page.getAttribute('#asset-mode', 'aria-pressed'), 'true');
  assert.ok(!page.url().includes('i686'));
  await page.keyboard.press('Escape');
  assert.equal(await page.getAttribute('#release-mode', 'aria-pressed'), 'true');
  console.log('✓ Command search, keyboard activation, focus return, bilingual lookup and manifest line navigation');
}

module.exports = async function surface(browser, base, { view, accessibility }) {
  const page = await view(browser);
  const external = [];
  page.on('request', r => { if (r.url().startsWith('https://')) external.push(r.url()); });
  try {
    await page.goto(base);
    await verifyBoard(page, accessibility);
    await commands(page, accessibility);
    assert.deepEqual(external, []);
  } finally { await page.close(); }
};
