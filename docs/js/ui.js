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
  let lang = read('lang', navigator.language).startsWith('zh') ? 'zh' : 'en';
  const t = (key, ...args) => window.LensCopy(lang, key, ...args);
  function translate() {
    document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en';
    document.title = t('page');
    $$('[data-t]').forEach(el => { el.textContent = t(el.dataset.t); });
    $$('[data-label]').forEach(el => label(el, t(el.dataset.label)));
    $('language').querySelector('span').textContent = lang === 'zh' ? 'EN' : '中文';
    label($('language'), t('language'));
    $('filter').placeholder = t('search');
    $('tag-query').placeholder = t('searchTags');
    $('readme').href = 'https://github.com/Lance-Gan/ReleaseLens' +
      (lang === 'zh' ? '/blob/main/README.zh-CN.md' : '#readme');
    $('guide-data').textContent = t(document.documentElement.dataset.service ? 'localPrivacy' : 'privacy');
    $('keylist').replaceChildren();
    for (const [key, desc] of [['⌘ / Ctrl ↵', 'run'], ['/', 'focus'], ['J / K', 'step'], ['Esc', 'collapse'], ['?', 'guide']]) {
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
    $('theme').replaceChildren(icon(dark ? 'sun' : 'moon'));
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
    $('toast').textContent = text;
    $('toast').hidden = false;
    timer = setTimeout(() => { $('toast').hidden = true; }, 2500);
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
    const trigger = document.querySelector('button[aria-expanded="true"][aria-controls$="-list"]');
    if (!trigger) return false;
    trigger.setAttribute('aria-expanded', 'false');
    $(trigger.getAttribute('aria-controls')).hidden = true;
    if (focus) trigger.focus();
    return true;
  }
  for (const id of ['refine', 'export']) {
    const trigger = $(id);
    const panel = $(trigger.getAttribute('aria-controls'));
    trigger.addEventListener('click', () => {
      const open = panel.hidden;
      closeMenus();
      if (open) {
        panel.hidden = false;
        trigger.setAttribute('aria-expanded', 'true');
        panel.querySelector('button,select').focus({ preventScroll: true });
      }
    });
    panel.addEventListener('click', e => { if (e.target.closest('button')) closeMenus(true); });
  }
  document.addEventListener('click', e => { if (!e.target.closest('.pop-anchor')) closeMenus(); });
  document.addEventListener('focusin', e => {
    const active = document.querySelector('.popup:not([hidden])');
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

  const narrow = matchMedia('(max-width: 960px)');
  function nav(open = false) {
    document.body.classList.toggle('drawer', open && narrow.matches);
    $('scrim').hidden = !open || !narrow.matches;
    $('workspace').inert = open && narrow.matches;
    $('sidebar').inert = narrow.matches && !open;
    if (open && narrow.matches) $('close-nav').focus();
  }
  $('toggle-nav').addEventListener('click', () => {
    if (narrow.matches) nav(true);
    else document.body.classList.toggle('collapsed');
  });
  for (const id of ['close-nav', 'scrim']) $(id).addEventListener('click', () => { nav(); $('toggle-nav').focus(); });
  narrow.addEventListener('change', () => nav());
  nav();

  return Object.freeze({
    $, $$, t, node, icon, button, label, anchor, read, write, copy, toast, download, bytes, date, nav,
    translate, switchLanguage, closeMenus, get lang() { return lang; },
  });
})();
