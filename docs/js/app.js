(() => {
  'use strict';
  const core = window.ReleaseLens;
  const github = window.LensGitHub;
  const reports = window.LensReport;
  const $ = id => document.getElementById(id);
  const $$ = selector => [...document.querySelectorAll(selector)];
  const make = (tag, className, content) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (content !== undefined) node.textContent = content;
    return node;
  };
  const icon = name => {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    const use = document.createElementNS(svg.namespaceURI, 'use');
    use.setAttribute('href', '#' + name);
    svg.setAttribute('aria-hidden', 'true');
    svg.append(use);
    return svg;
  };
  const setLabel = (element, text) => {
    element.title = text;
    element.setAttribute('aria-label', text);
  };

  function setting(key, fallback) {
    try { return localStorage.getItem('releaselens.' + key) || fallback; }
    catch { return fallback; }
  }
  function remember(key, value) {
    try { localStorage.setItem('releaselens.' + key, value); }
    catch { /* Local files and private browsing may disable storage. */ }
  }
  const PAGE_SIZE = 8;
  const state = {
    lang: setting('lang', navigator.language.startsWith('zh') ? 'zh' : 'en') === 'zh' ? 'zh' : 'en',
    theme: document.documentElement.dataset.theme || 'light',
    mode: 'asset', demo: null, result: null, task: null, message: null, filter: 'missing', page: 0,
    selectedFile: null,
  };
  let t = window.LensCopy[state.lang];
  let toastTimer;

  function toast(message) {
    $('toast').textContent = message;
    $('toast').hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { $('toast').hidden = true; }, 2400);
  }

  async function copyText(value, message = t.copied) {
    try {
      await navigator.clipboard.writeText(value);
      toast(message);
    } catch {
      $('manual-value').value = value;
      $('manual').showModal();
      $('manual-value').select();
    }
  }

  function applyTheme() {
    const dark = state.theme === 'dark';
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    $('theme').querySelector('use').setAttribute('href', dark ? '#sun' : '#moon');
    setLabel($('theme'), dark ? t.themeLight : t.themeDark);
  }

  function localize() {
    t = window.LensCopy[state.lang];
    document.documentElement.lang = state.lang === 'zh' ? 'zh-CN' : 'en';
    document.title = t.title;
    $$('[data-t]').forEach(node => { node.textContent = t[node.dataset.t]; });
    $('language').querySelector('span').textContent = state.lang === 'zh' ? 'EN' : '中文';
    const labels = {
      help: 'guide', language: 'language', clear: 'clear', report: 'reportHelp', export: 'export',
      share: 'share', filter: 'search', dismiss: 'close', 'dismiss-manual': 'close', filters: 'status',
    };
    for (const [id, name] of Object.entries(labels)) setLabel($(id), t[name]);
    $('filter').placeholder = t.search;
    document.querySelector('.tabs').setAttribute('aria-label', t.mode);
    document.querySelector('.examples').setAttribute('aria-label', t.try);
    $('readme').href = 'https://github.com/Lance-Gan/ReleaseLens' +
      (state.lang === 'zh' ? '/blob/main/README.zh-CN.md' : '#readme');
    applyTheme();
    updateMessage();
    if (state.result) renderResult();
  }

  function updateMessage() {
    const message = state.message;
    const notice = $('notice');
    notice.hidden = !message;
    notice.replaceChildren();
    if (!message) return;
    notice.classList.toggle('error', Boolean(message.error));
    notice.append(make('span', '', message.error ? reports.errorMessage(message.error, state.lang) : t[message.key]));
    if (message.key === 'liveCheck' || message.retry) {
      const button = make('button', 'mini', message.retry ? t.retry : t.cancel);
      button.type = 'button';
      button.addEventListener('click', () => message.retry ? submit() : reset('ready'));
      notice.append(button);
    }
  }

  function reset(key = '') {
    if (state.task) state.task.abort();
    state.task = null;
    state.message = key ? { key } : null;
    state.demo = null;
    state.result = null;
    state.selectedFile = null;
    $('result').hidden = $('inventory').hidden = true;
    $('run').disabled = false;
    $('run').classList.remove('busy');
    $('lookup').setAttribute('aria-busy', 'false');
    $('clear').hidden = !$('url').value;
    $$('[data-demo]').forEach(el => el.setAttribute('aria-pressed', 'false'));
    $$('#lookup input').forEach(el => el.removeAttribute('aria-invalid'));
    updateMessage();
  }

  function setMode(mode) {
    const one = mode === 'asset';
    state.mode = mode;
    $('asset-mode').setAttribute('aria-pressed', String(one));
    $('release-mode').setAttribute('aria-pressed', String(!one));
    $('url-field').hidden = !one;
    $('repo-field').hidden = $('from-field').hidden = one;
    $('lookup').classList.toggle('compare', !one);
  }

  function fill(input) {
    setMode(input.mode);
    $('url').value = input.url || '';
    $('repo').value = input.repo || '';
    $('from').value = input.from || '';
    $('to').value = input.to || '';
    $('clear').hidden = !$('url').value;
  }

  function read() {
    return state.mode === 'asset'
      ? { mode: 'asset', url: $('url').value.trim(), to: $('to').value.trim() }
      : { mode: 'release', repo: $('repo').value.trim(), from: $('from').value.trim(), to: $('to').value.trim() };
  }

  function show(result, demo = null) {
    reset();
    state.result = result;
    state.demo = demo;
    state.selectedFile = result.selection?.name || null;
    state.filter = result.counts.missing ? 'missing' : result.counts.added ? 'added' : 'matched';
    $('filter').value = '';
    state.page = 0;
    $$('[data-demo]').forEach(el => el.setAttribute('aria-pressed', String(el.dataset.demo === demo)));
    renderResult();
  }

  function loadDemo(id, mode = state.mode) {
    fill(reports.demoInput(id, mode));
    show(reports.demo(id, mode), id);
  }

  function inspect(file, focus = true) {
    const result = core.select(state.result, file);
    if (file) state.selectedFile = file;
    fill(file === null
      ? { mode: 'release', repo: result.repo, from: result.before.tag, to: result.after.tag }
      : { mode: 'asset', url: core.assetURL(result.repo, result.before.tag, file), to: result.after.tag });
    state.result = result;
    renderResult();
    if (focus) {
      $('verdict-heading').setAttribute('tabindex', '-1');
      $('verdict-heading').focus({ preventScroll: true });
      $('result').scrollIntoView({ block: 'center' });
    }
  }

  function switchMode(mode) {
    if (mode === state.mode) return;
    if (state.result) {
      if (mode === 'release') return inspect(null, false);
      if (state.selectedFile) return inspect(state.selectedFile, false);
      if (!state.demo) {
        const rows = state.result.rows;
        return inspect((rows.find(row => !row.present) || rows[0]).name, false);
      }
    }
    if (state.demo) return loadDemo(state.demo, mode);
    if (mode === 'release') {
      try {
        const source = core.parseAssetURL($('url').value);
        $('repo').value = source.repo;
        $('from').value = source.from;
      } catch { $('repo').value = $('from').value = ''; }
    }
    setMode(mode);
    reset('ready');
  }

  function indicateInvalid(code) {
    let field;
    if (code === 'INVALID_TAG') {
      field = 'to';
      if (state.mode === 'release') {
        try { core.tag($('from').value.trim()); } catch { field = 'from'; }
      } else {
        try { core.parseAssetURL($('url').value); } catch { field = 'url'; }
      }
    }
    if (['INVALID_URL', 'FLOATING_URL', 'INVALID_NAME', 'SOURCE_MISSING'].includes(code)) field = 'url';
    if (code === 'INVALID_REPO') field = state.mode === 'release' ? 'repo' : 'url';
    if (field) {
      $(field).setAttribute('aria-invalid', 'true');
      $(field).focus();
    }
  }

  async function submit() {
    const input = read();
    reset('liveCheck');
    const controller = new AbortController();
    state.task = controller;
    $('run').disabled = true;
    $('run').classList.add('busy');
    $('lookup').setAttribute('aria-busy', 'true');
    try {
      const result = await github.run(input, { signal: controller.signal });
      if (state.task === controller) show(result);
    } catch (error) {
      if (state.task !== controller) return;
      reset();
      state.message = { error, retry: ['NETWORK', 'TIMEOUT', 'HTTP_ERROR', 'IN_PROGRESS'].includes(error.code) };
      indicateInvalid(error.code);
      updateMessage();
    }
  }

  // Highlight the changed token. Avoid HTML strings for every remote value.
  function diffText(name, other) {
    const el = make('code');
    if (!other || other === name) { el.textContent = name; return el; }
    let start = 0;
    const max = Math.min(name.length, other.length);
    while (start < max && name[start] === other[start]) start++;
    let end = 0;
    while (end < max - start && name[name.length - 1 - end] === other[other.length - 1 - end]) end++;
    while (start && /[A-Za-z0-9]/.test(name[start - 1])) start--;
    while (end && /[A-Za-z0-9]/.test(name[name.length - end])) end--;
    el.append(name.slice(0, start), make('mark', '', name.slice(start, name.length - end)), name.slice(name.length - end));
    return el;
  }

  function fileLine(kind, label, name, other, targetURL) {
    const el = make('div', 'file-line ' + kind);
    const sign = make('span', 'sign', { lost: '−', gain: '+', okay: '✓', old: '·' }[kind]);
    const copy = make('button', 'mini');
    const direct = Boolean(targetURL);
    setLabel(copy, direct ? t.copyURL : t.copyName);
    copy.append(icon(direct ? 'link' : 'copy'));
    copy.addEventListener('click', () => copyText(targetURL || name, direct ? t.urlOK : t.copied));
    el.append(sign, make('span', 'caption', label), diffText(name, other), copy);
    return el;
  }

  function renderResult() {
    const { repo, before, after, selection, candidates, counts, status } = state.result;
    $('result').hidden = $('inventory').hidden = false;
    $('project').textContent = repo;
    for (const [key, release] of [['source-tag', before], ['target-tag', after]]) {
      $(key).textContent = release.tag;
      $(key).href = release.url;
    }
    $('where').textContent = (state.demo ? t.example : t.live) + (after.prerelease ? ' · ' + t.prerelease : '');
    $('where').classList.toggle('live', !state.demo);
    $('upstream').href = after.url;
    $('verdict').className = 'verdict ' + status;
    const symbol = { review: 'swap', missing: 'alert', match: 'check', changed: 'layers' }[status];
    $('verdict').querySelector('use').setAttribute('href', '#' + symbol);
    const highlight = $('highlight');
    highlight.replaceChildren();
    if (selection) {
      const key = status === 'missing' ? 'absent' : status;
      $('verdict-heading').textContent = t[key];
      const explained = state.demo && selection.name === window.LensExamples[state.demo].file;
      $('reason').textContent = explained ? t.cases[state.demo] : before.tag === after.tag ? t.same : t[key + 'Hint'];
      if (selection.present) {
        highlight.append(fileLine('old', t.original, selection.name),
          fileLine('okay', t.actual, selection.expected, null, core.assetURL(repo, after.tag, selection.expected)));
      } else {
        if (!candidates.length) highlight.append(fileLine('old', t.original, selection.name));
        highlight.append(fileLine('lost', t.expected, selection.expected, candidates[0]));
        for (const candidate of candidates) highlight.append(fileLine('gain', t.candidate, candidate, selection.expected));
      }
    } else {
      $('verdict-heading').textContent = counts.missing ? t.diffChanged : t.diffOK;
      $('reason').textContent = (before.tag === after.tag ? t.same + ' ' : '') +
        t.summary(counts.matched, counts.missing, counts.added);
    }
    $('overlap').hidden = counts.matched === state.result.matchedTargets;
    $('overlap').textContent = t.overlap(counts.matched, state.result.matchedTargets);
    drawFilters();
    listFiles();
  }

  function drawFilters() {
    const buttons = ['missing', 'added', 'matched'].map(key => {
      const tab = make('button', '', t[key]);
      tab.append(make('span', 'tally', String(state.result.counts[key])));
      tab.setAttribute('aria-pressed', String(state.filter === key));
      tab.addEventListener('click', () => {
        state.filter = key;
        state.page = 0;
        for (const el of $('filters').children) el.setAttribute('aria-pressed', String(el === tab));
        listFiles();
      });
      return tab;
    });
    $('filters').replaceChildren(...buttons);
  }

  function listFiles() {
    if (!state.result) return;
    const { rows, added, before, after } = state.result;
    const isAdded = state.filter === 'added';
    const isMissing = state.filter === 'missing';
    const source = isAdded ? added.map(name => ({ name: '', expected: name })) :
      rows.filter(row => row.present === !isMissing);
    const query = $('filter').value.trim().toLowerCase();
    const filtered = source.filter(row => [row.name, row.expected].some(text => text.toLowerCase().includes(query)));
    const start = state.page * PAGE_SIZE;
    const stop = Math.min(start + PAGE_SIZE, filtered.length);
    const leftTitle = t.original + ' · ' + before.tag;
    const rightTitle = (isMissing ? t.expected : t.actual) + ' · ' + after.tag;
    $('table-head').replaceChildren(make('span', '', leftTitle), make('span', '', rightTitle));
    const nodes = filtered.slice(start, stop).map(row => {
      const li = make('li', 'file-pair');
      const left = make('code', isAdded ? 'muted' : '', row.name || '—');
      const right = make('code', isAdded ? 'new' : isMissing ? 'absent' : '', row.expected);
      left.dataset.label = leftTitle;
      right.dataset.label = rightTitle;
      const button = make('button', 'plain square');
      setLabel(button, (isAdded ? t.copyURL : t.inspect) + ' · ' + (row.name || row.expected));
      button.append(icon(isAdded ? 'link' : 'search'));
      button.addEventListener('click', () => {
        if (isAdded) copyText(core.assetURL(state.result.repo, after.tag, row.expected), t.urlOK);
        else inspect(row.name);
      });
      li.append(left, right, button);
      return li;
    });
    if (!nodes.length) nodes.push(make('li', 'no-items', query ? t.noResults : t.empty));
    $('names').replaceChildren(...nodes);
    $('count').textContent = t.pages(filtered.length ? start + 1 : 0, stop, filtered.length);
    $('next').disabled = stop >= filtered.length;
    $('prev').disabled = !start;
  }

  function shareURL() {
    const base = /^https?:$/.test(location.protocol)
      ? location.origin + location.pathname : 'https://lance-gan.github.io/ReleaseLens/';
    const params = new URLSearchParams(state.demo ? { demo: state.demo, mode: state.mode } : read());
    // Resolve "latest" for a reproducible link, without persisting live inputs on the device.
    if (!state.demo) params.set('to', state.result.after.tag);
    else if (state.result.selection && state.result.selection.name !== window.LensExamples[state.demo].file) {
      params.set('file', state.result.selection.name);
    }
    return base + '#' + params.toString();
  }

  function loadFragment() {
    if (!location.hash) return loadDemo('bat', 'asset');
    try {
      const values = new URLSearchParams(location.hash.slice(1));
      const mode = values.get('mode') === 'release' ? 'release' : 'asset';
      if (values.has('demo')) {
        loadDemo(values.get('demo'), mode);
        if (mode === 'asset' && values.has('file')) inspect(values.get('file'), false);
        return;
      }
      const input = { mode, url: values.get('url'), repo: values.get('repo'), from: values.get('from'), to: values.get('to') };
      core.normalize(input);
      fill(input);
      reset('shared');
    } catch {
      fill({ mode: 'asset' });
      reset('badShare');
    }
  }

  $('lookup').addEventListener('submit', event => { event.preventDefault(); submit(); });
  $('lookup').addEventListener('input', event => {
    if (state.demo && ['url', 'repo'].includes(event.target.id)) $('to').value = '';
    if (state.demo && event.target.id === 'repo') $('from').value = '';
    reset('ready');
  });
  $('clear').addEventListener('click', () => {
    $('url').value = '';
    if (state.demo) $('to').value = '';
    reset('ready');
    $('url').focus();
  });
  $('asset-mode').addEventListener('click', () => switchMode('asset'));
  $('release-mode').addEventListener('click', () => switchMode('release'));
  $$('[data-demo]').forEach(button => button.addEventListener('click', () => loadDemo(button.dataset.demo)));
  $('filter').addEventListener('input', () => { state.page = 0; listFiles(); });
  $('prev').addEventListener('click', () => { state.page--; listFiles(); });
  $('next').addEventListener('click', () => { state.page++; listFiles(); });
  $('language').addEventListener('click', () => {
    state.lang = state.lang === 'en' ? 'zh' : 'en';
    remember('lang', state.lang);
    localize();
  });
  $('theme').addEventListener('click', () => {
    state.theme = state.theme === 'light' ? 'dark' : 'light';
    remember('theme', state.theme);
    applyTheme();
  });
  $('help').addEventListener('click', () => $('guide').showModal());
  $('dismiss').addEventListener('click', () => $('guide').close());
  $('dismiss-manual').addEventListener('click', () => $('manual').close());
  $('report').addEventListener('click', () => copyText(
    reports.markdown(state.result, { lang: state.lang, offline: Boolean(state.demo) }), t.reportOK));
  $('share').addEventListener('click', () => copyText(shareURL(), t.shareOK));
  $('export').addEventListener('click', () => {
    const json = JSON.stringify({ offline: Boolean(state.demo), ...state.result }, null, 2);
    const href = URL.createObjectURL(new Blob([json + '\n'], { type: 'application/json' }));
    const a = make('a');
    a.href = href;
    a.download = 'releaselens-' + state.result.repo.replace('/', '-') + '.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(href), 1500);
  });
  window.addEventListener('hashchange', loadFragment);
  localize();
  loadFragment();
})();
