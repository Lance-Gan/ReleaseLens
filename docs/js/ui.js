'use strict';
window.LensUI = (() => {
  const $ = id => document.getElementById(id);
  const $$ = selector => [...document.querySelectorAll(selector)];
  function node(tag, className = '', text) {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (text !== undefined) el.textContent = text;
    return el;
  }
  function icon(name) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    const use = document.createElementNS(svg.namespaceURI, 'use');
    use.setAttribute('href', '#ic-' + name);
    svg.setAttribute('aria-hidden', 'true');
    svg.append(use);
    return svg;
  }
  function label(el, title) {
    el.title = title;
    el.setAttribute('aria-label', title);
  }
  function button(style, title, glyph, click) {
    const el = node('button', style);
    el.type = 'button';
    if (glyph) el.append(icon(glyph));
    if (style.split(' ').includes('icon')) label(el, title);
    else if (title) el.append(title);
    el.addEventListener('click', click);
    return el;
  }
  function anchor(href, title, css = '') {
    const el = node('a', css, title);
    el.href = href;
    el.target = '_blank';
    el.rel = 'noopener noreferrer';
    return el;
  }

  const storage = key => 'releaselens.' + key;
  function read(key, fallback) {
    try { return localStorage.getItem(storage(key)) ?? fallback; }
    catch { return fallback; }
  }
  function write(key, value) {
    try {
      if (value === null) localStorage.removeItem(storage(key));
      else localStorage.setItem(storage(key), value);
      return true;
    } catch { return false; }
  }
  // Only a language the user chose should override the English first run.
  let lang = ['zh', 'zh-CN'].includes(read('lang', 'en')) ? 'zh' : 'en';
  const t = (key, ...args) => window.LensCopy(lang, key, ...args);
  function translate() {
    document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en';
    document.title = t('page');
    $$('[data-t]').forEach(el => { el.textContent = t(el.dataset.t); });
    $$('[data-label]').forEach(el => label(el, t(el.dataset.label)));
    label($('toggle-nav'), 'ReleaseLens · ' + t('toggleNav'));
    label($('command'), t('commands') + ' · ' + $('mod-key').textContent);
    $('language').querySelector('span').textContent = lang === 'zh' ? 'EN' : '中文';
    label($('language'), t('language'));
    $('command-search').placeholder = t('lookupAction');
    $('filter').placeholder = t('search');
    $('tag-query').placeholder = t('searchTags');
    $('films').href = 'https://lance-gan.github.io/ReleaseLens/watch/?film=demo&lang=' + lang;
    $('readme').href = 'https://github.com/Lance-Gan/ReleaseLens' +
      (lang === 'zh' ? '/blob/main/README.zh-CN.md' : '#readme');
    $('guide-data').textContent = t(document.documentElement.dataset.service ? 'localPrivacy' : 'privacy');
    $('keylist').replaceChildren();
    for (const [key, desc] of [['⌘ / Ctrl K', 'commands'], ['⌘ / Ctrl ↵', 'run'], ['[ / ]', 'changes'], ['/', 'focus'], ['J / K', 'step'], ['V', 'reviewToggle'], ['Esc', 'collapse'], ['?', 'guide']]) {
      const row = node('div');
      row.append(node('kbd', '', key), t(desc));
      $('keylist').append(row);
    }
    paintTheme();
  }
  function switchLanguage() {
    lang = lang === 'zh' ? 'en' : 'zh';
    write('lang', lang);
    translate();
  }
  function paintTheme() {
    const dark = document.documentElement.dataset.theme === 'dark';
    $('theme').replaceChildren(icon(dark ? 'sun' : 'moon'), node('span', 'sr-only', t(dark ? 'themeLight' : 'themeDark')));
    label($('theme'), t(dark ? 'themeLight' : 'themeDark'));
  }
  $('theme').addEventListener('click', () => {
    const value = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = value;
    write('theme', value);
    paintTheme();
  });

  function date(value) {
    if (!value || !Number.isFinite(Date.parse(value))) return '';
    return new Intl.DateTimeFormat(lang === 'zh' ? 'zh-CN' : 'en-US',
      { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }).format(new Date(value));
  }
  function bytes(value) {
    if (!Number.isFinite(value)) return '—';
    const i = value <= 0 ? 0 : Math.min(4, Math.floor(Math.log(value) / Math.log(1024)));
    return Number((value / (1024 ** i)).toFixed(1)) + ' ' + ['B', 'KiB', 'MiB', 'GiB', 'TiB'][i];
  }

  let timer;
  function toast(text) {
    clearTimeout(timer);
    const view = document.querySelector('dialog[open]') || document.body;
    view.append($('toast'));
    $('toast').textContent = text;
    $('toast').hidden = false;
    timer = setTimeout(() => { $('toast').hidden = true; document.body.append($('toast')); }, 2500);
  }
  async function copy(value, note = 'copyDone') {
    try { await navigator.clipboard.writeText(value); toast(t(note)); }
    catch {
      $('manual-value').value = value;
      $('manual').showModal();
      $('manual-value').select();
    }
  }
  function download(filename, content, mime = 'application/json') {
    const href = URL.createObjectURL(new Blob([content], { type: mime + ';charset=utf-8' }));
    const a = node('a');
    a.href = href;
    a.download = filename;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(href), 30000);
  }

  function closeMenus(focus = false) {
    const trigger = document.querySelector('.pop-anchor > button[aria-expanded="true"]');
    if (!trigger) return false;
    $('main').inert = false;
    trigger.setAttribute('aria-expanded', 'false');
    $(trigger.getAttribute('aria-controls')).hidden = true;
    if (focus) trigger.focus();
    return true;
  }
  for (const id of ['refine', 'view-options', 'export', 'choose-demo', 'toggle-nav']) {
    const trigger = $(id);
    const panel = $(trigger.getAttribute('aria-controls'));
    trigger.addEventListener('click', () => {
      const open = panel.hidden;
      closeMenus();
      if (open) {
        // A compact rail menu covers the controls below it. Close it with
        // Escape or a tap outside before those obscured controls can fire.
        if (phone.matches && trigger.closest('.masthead')) $('main').inert = true;
        panel.hidden = false;
        trigger.setAttribute('aria-expanded', 'true');
        (panel.querySelector('[aria-current="page"],[aria-pressed="true"]') ||
          panel.querySelector('button,select')).focus({ preventScroll: true });
      }
    });
    panel.addEventListener('click', e => { if (e.target.closest('button')) closeMenus(true); });
    panel.addEventListener('keydown', e => {
      if (e.target.tagName !== 'BUTTON' || !['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return;
      const items = [...panel.querySelectorAll('button:enabled')];
      const index = items.indexOf(e.target);
      const dir = e.key === 'ArrowDown' ? 1 : -1;
      const target = e.key === 'Home' ? 0 : e.key === 'End' ? items.length - 1 : (index + dir + items.length) % items.length;
      e.preventDefault();
      items[target].focus();
    });
  }
  // WebKit can focus a tabindex ancestor between pointerdown and click.
  // Keep the popup open until the requested button has actually run.
  document.addEventListener('mousedown', e => {
    const control = e.target.closest('.pop-anchor button:enabled');
    if (control && e.button === 0) {
      e.preventDefault();
      control.focus({ preventScroll: true });
    }
  });
  document.addEventListener('click', e => { if (!e.target.closest('.pop-anchor')) closeMenus(); });
  document.addEventListener('focusin', e => {
    const active = document.querySelector('.pop-anchor > button[aria-expanded="true"]');
    if (active && !active.parentElement.contains(e.target)) closeMenus();
  });
  $$('[data-dismiss]').forEach(el => el.addEventListener('click', () => el.closest('dialog').close()));
  $$('dialog').forEach(modal => modal.addEventListener('click', e => {
    const r = modal.getBoundingClientRect();
    if (e.target === modal && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)) {
      modal.close();
    }
  }));
  $('skip').addEventListener('click', e => { e.preventDefault(); $('main').focus(); });


  // Retain one set of controls (and one tab stop per action). On a phone
  // the low-frequency controls travel into the two existing menus.
  const phone = matchMedia('(max-width: 540px)');
  function fitRail() {
    closeMenus();
    const before = phone.matches ? $('open-report') : $('language');
    before.before($('help'), $('theme'));
    if (phone.matches) $('export-list').prepend($('bookmark'), $('share'));
    else $('tools').prepend($('bookmark'), $('share'));
  }
  phone.addEventListener('change', fitRail);
  fitRail();

  return Object.freeze({
    $, $$, t, node, icon, button, label, anchor, read, write, copy, toast, download, bytes, date,
    translate, switchLanguage, closeMenus, get lang() { return lang; },
  });
})();
