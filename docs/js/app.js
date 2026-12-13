(() => {
  'use strict';
  const ui = window.LensUI;
  const { $, $$, t, button, node, icon, label, toast, copy } = ui;
  const core = window.ReleaseLens;
  const checks = window.LensChecks;
  const report = window.LensReport;
  const flow = window.LensWorkflow;
  const demos = window.LensExamples;
  const state = {
    page: 'compare', mode: 'release', example: null, result: null, file: null, task: null, notice: null,
  };
  const table = new window.LensTable(name => inspect(name));
  const batch = new flow.Batch((input, result, imported) => {
    if (result) show(result, null, imported);
    else prepare(input, 'ready');
    navigate('compare');
  });
  const picker = new flow.Picker((id, tag) => {
    $(id).value = tag;
    edited(id);
    $(id).focus();
  });

  function menu() {
    const compare = state.page === 'compare';
    const active = compare && state.result;
    $('context').textContent = t(state.page);
    for (const el of $$('[data-page]')) {
      if (el.dataset.page === state.page) el.setAttribute('aria-current', 'page');
      else el.removeAttribute('aria-current');
    }
    for (const el of $$('[data-demo]')) el.setAttribute('aria-pressed', String(compare && el.dataset.demo === state.example));
    const count = flow.list('saved').length;
    $('saved-count').textContent = count;
    $('saved-count').hidden = !count;
    $('trail').hidden = $('where').hidden = $('tools').hidden = !active;
    if (active) {
      const { repo } = active;
      $('project').textContent = repo;
      $('project').href = 'https://github.com/' + repo + '/releases';
      $('where').textContent = t(state.imported ? 'imported' : state.example ? 'example' : flow.hosted ? 'service' : 'live');
      $('where').classList.toggle('live', !state.example && !state.imported);
      const marked = flow.has(checks.pinned(active));
      $('bookmark').setAttribute('aria-pressed', String(marked));
      $('bookmark').querySelector('span').textContent = t(marked ? 'saved' : 'save');
      label($('bookmark'), t(marked ? 'removeSaved' : 'save'));
    }
  }

  function library() {
    flow.library(state.page, input => {
      prepare(input, 'libraryReady');
      navigate('compare');
    }, inputs => {
      batch.fill(inputs);
      navigate('batch');
    }, () => { menu(); library(); });
  }

  // Only public examples and section names belong in browser history.
  // A live query is serialized only by the explicit Share action.
  let restoring = false;
  function route(push = false) {
    if (restoring) return;
    const hash = state.page === 'compare' && state.example ? new URL(shareURL()).hash : '#' + state.page;
    if (hash === location.hash || (hash === '#compare' && !location.hash && !push)) return;
    try { history[push ? 'pushState' : 'replaceState'](null, '', hash); }
    catch { /* File browsers may restrict history updates. */ }
  }

  function navigate(page) {
    if (page !== 'compare' && state.task) clear('cancelled');
    if (page !== 'batch' && batch.task) batch.cancel();
    state.page = page;
    route(true);
    ui.closeMenus();
    ui.nav();
    $('compare-page').hidden = page !== 'compare';
    $('batch-page').hidden = page !== 'batch';
    $('library-page').hidden = !['saved', 'history'].includes(page);
    menu();
    if (!$('library-page').hidden) library();
    $('main').focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }

  function setMode(mode) {
    state.mode = mode;
    const single = mode === 'asset';
    for (const id of ['repo-field', 'from-field', 'swap']) $(id).hidden = single;
    $('url-field').hidden = !single;
    $('lookup').classList.toggle('single', single);
    $('release-mode').setAttribute('aria-pressed', String(!single));
    $('asset-mode').setAttribute('aria-pressed', String(single));
    $('heading').textContent = t(single ? 'check' : 'title');
    $('run').querySelector('span').textContent = t(single ? 'check' : 'run');
    $('waiting').querySelector('p').textContent = t(single ? 'linkHint' : 'newHint');
    $('clear').hidden = !$('url').value;
  }

  function read() {
    const to = $('to').value.trim();
    return state.mode === 'asset' ? { mode: 'asset', url: $('url').value.trim(), to } :
      { mode: 'release', repo: $('repo').value.trim(), from: $('from').value.trim(), to };
  }

  function fill(input) {
    for (const id of ['repo', 'url', 'from', 'to']) $(id).value = input[id] || '';
    setMode(input.mode);
  }

  function refreshMessage() {
    const container = $('notice');
    container.replaceChildren();
    const msg = state.notice;
    container.hidden = !msg;
    $('waiting').hidden = Boolean(state.result || state.task);
    if (!msg) return;
    container.classList.toggle('error', !!msg.error);
    const text = msg.error ? report.errorMessage(msg.error, ui.lang) : t(msg.key);
    container.append(icon(msg.error ? 'alert' : 'info'), node('span', '', text));
    if (state.task) container.append(button('secondary push', t('cancel'), null, () => clear('cancelled')));
    if (msg.retry) container.append(button('secondary push', t('retry'), null, submit));
  }

  function clear(key) {
    state.task?.abort();
    state.task = null;
    state.result = null;
    state.imported = false;
    state.example = state.file = null;
    state.notice = key ? { key } : null;
    $('result').hidden = true;
    $('lookup').setAttribute('aria-busy', 'false');
    $('run').disabled = false;
    $('clear').hidden = !$('url').value;
    for (const el of $$('#lookup input')) {
      el.removeAttribute('aria-invalid');
      el.removeAttribute('aria-describedby');
    }
    refreshMessage();
    menu();
  }

  function prepare(input, message) {
    fill(input);
    clear(message);
  }

  function edited(id) {
    if (state.example && ['repo', 'url'].includes(id)) {
      $('to').value = '';
      if (id === 'repo') $('from').value = '';
    }
    clear();
    route();
  }

  function failure(error, focus) {
    clear();
    state.notice = { error, retry: ['NETWORK', 'TIMEOUT', 'HTTP_ERROR', 'IN_PROGRESS', 'BUSY'].includes(error.code) };
    refreshMessage();
    let field = focus;
    if (!field && error.code === 'INVALID_TAG') {
      field = 'to';
      try {
        if (state.mode === 'release') core.tag($('from').value.trim());
        else core.parseAssetURL($('url').value);
      } catch { field = state.mode === 'release' ? 'from' : 'url'; }
    }
    if (['INVALID_URL', 'INVALID_NAME', 'FLOATING_URL', 'SOURCE_MISSING'].includes(error.code)) field = 'url';
    if (error.code === 'INVALID_REPO') field = state.mode === 'asset' ? 'url' : 'repo';
    if (field) {
      $(field).setAttribute('aria-invalid', 'true');
      $(field).setAttribute('aria-describedby', 'notice');
      $(field).focus();
    }
  }

  function header() {
    const { before, after, counts, matchedTargets } = state.result;
    $('result').hidden = false;
    const notes = [];
    if (after.tag === before.tag) notes.push(t('same'));
    if (after.prerelease) notes.push(t('prerelease'));
    if (counts.matched !== matchedTargets) notes.push(t('overlap', counts.matched, matchedTargets));
    $('overlap').hidden = !notes.length;
    $('overlap').textContent = notes.join(' ');
    $('total-files').textContent = t('refs', before.count, after.count);
    for (const [id, release] of [['source-tag', before], ['target-tag', after]]) {
      $(id).textContent = release.tag;
      $(id).href = release.url;
      $(id).title = release.publishedAt ? t('published', ui.date(release.publishedAt)) : release.tag;
    }
    $('limit-note').textContent = [state.imported ? t('importedNote') : state.example ? t('offlineLimit') : flow.hosted ? t('serverNote') : '', t('limit')].join(' ').trim();
    menu();
  }

  function show(result, example = null, imported = false) {
    clear();
    state.imported = imported;
    state.result = result;
    state.example = example;
    state.file = result.selection?.name || (example && demos[example].file) || null;
    fill(checks.pinned(result));
    refreshMessage();
    header();
    table.start(result, example, state.file);
  }

  function demo(id, mode = state.mode, file = '') {
    let result = report.demo(id, mode);
    if (file && mode === 'asset') result = core.select(result, file);
    show(result, id);
    navigate('compare');
  }

  function inspect(file) {
    if (file) state.file = file;
    state.result = core.select(state.result, file);
    fill(checks.pinned(state.result));
    header();
    table.switchScope(state.result);
    route();
    if (file) window.scrollTo(0, 0);
  }

  function switchMode(mode) {
    if (state.mode === mode) return;
    if (state.result) {
      const rows = state.result.rows;
      return inspect(mode === 'release' ? null : state.file || (rows.find(row => !row.present) || rows[0]).name);
    }
    const input = { mode, to: $('to').value };
    if (mode === 'release') {
      try {
        const { repo, from } = core.parseAssetURL($('url').value);
        Object.assign(input, { repo, from });
      } catch { /* A malformed asset URL cannot prefill a release. */ }
    }
    prepare(input);
    route();
  }

  async function submit() {
    if (state.task) return;
    const input = read();
    clear();
    route();
    const controller = state.task = new AbortController();
    state.notice = { key: 'loading' };
    $('run').disabled = true;
    $('lookup').setAttribute('aria-busy', 'true');
    refreshMessage();
    try {
      const result = await flow.run(checks.clean(input), { signal: controller.signal });
      if (state.task !== controller) return;
      show(result);
      flow.remember(checks.pinned(result));
    } catch (error) {
      if (state.task === controller) failure(error);
    }
  }

  function swap() {
    const old = $('from').value.trim();
    const next = $('to').value.trim();
    if (!next || next === 'latest' || old === 'latest') return toast(t('latestSwap'));
    $('from').value = next;
    $('to').value = old;
    clear('ready');
    route();
  }

  function shareURL() {
    const result = state.result;
    const base = /^https?:$/.test(location.protocol) ? location.origin + location.pathname :
      'https://lance-gan.github.io/ReleaseLens/';
    const params = new URLSearchParams(state.example ? { demo: state.example, mode: result.mode } : checks.pinned(result));
    if (state.example && result.selection && result.selection.name !== demos[state.example].file) {
      params.set('file', result.selection.name);
    }
    return base + '#' + params.toString();
  }

  function restore() {
    restoring = true;
    try { restoreRoute(); }
    finally { restoring = false; }
  }

  function restoreRoute() {
    if (!location.hash) {
      if (state.page !== 'compare' && (state.result || $('repo').value || $('url').value)) return navigate('compare');
      return demo('bat', 'release');
    }
    if (['#batch', '#saved', '#history', '#compare'].includes(location.hash)) {
      if (!state.result && !$('repo').value && !$('url').value) prepare({ mode: 'release' });
      return navigate(location.hash.slice(1));
    }
    try {
      const params = new URLSearchParams(location.hash.slice(1));
      const mode = params.get('mode') === 'release' ? 'release' : 'asset';
      if (params.has('demo')) return demo(params.get('demo'), mode, params.get('file'));
      const input = { mode, url: params.get('url'), repo: params.get('repo'), from: params.get('from'), to: params.get('to') };
      prepare(checks.clean(input), 'shared');
    } catch { prepare({ mode: 'release' }, 'badShare'); }
    navigate('compare');
  }

  function keyboard(e) {
    if ($$('dialog[open]').length) return;
    if (e.key === 'Escape') {
      if (ui.closeMenus(true)) return;
      if (document.body.classList.contains('drawer')) return $('close-nav').click();
      if (state.page === 'compare' && state.result && e.target !== $('filter')) table.collapse();
      return;
    }
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      if (state.page === 'compare') submit();
      if (state.page === 'batch' && !batch.task) batch.start();
      return;
    }
    if (e.altKey || e.metaKey || e.ctrlKey || e.target.closest('input:not([type=checkbox]),select,textarea,.popup') ||
        document.body.classList.contains('drawer')) return;
    if (e.key === '?') { e.preventDefault(); $('guide').showModal(); }
    if (state.page !== 'compare' || !state.result) return;
    if (e.key === '/') { e.preventDefault(); $('filter').focus(); }
    if (['j', 'k'].includes(e.key)) { e.preventDefault(); table.step(e.key === 'j' ? 1 : -1); }
  }

  function localize() {
    setMode(state.mode);
    refreshMessage();
    menu();
    if (state.result) { header(); table.draw(); }
    if (!$('library-page').hidden) library();
    batch.render();
  }

  $('lookup').addEventListener('submit', e => { e.preventDefault(); submit(); });
  $('lookup').addEventListener('input', e => edited(e.target.id));
  $('clear').onclick = () => { $('url').value = ''; edited('url'); $('url').focus(); };
  $('swap').onclick = swap;
  $('release-mode').onclick = () => switchMode('release');
  $('asset-mode').onclick = () => switchMode('asset');
  $('language').onclick = () => { ui.switchLanguage(); localize(); };
  $('help').onclick = $('example-info').onclick = () => { ui.nav(); $('guide').showModal(); };
  $('home').onclick = () => demo('bat', 'release');
  $('try-example').onclick = () => demo('bat');
  $('bookmark').onclick = () => { flow.remember(checks.pinned(state.result), 'saved'); menu(); };
  $('share').onclick = () => copy(shareURL(), 'linkDone');
  $('open-report').onclick = () => $('report-file').click();
  $('report-file').onchange = async event => {
    const file = event.target.files[0];
    event.target.value = '';
    if (!file) return;
    try {
      if (file.size > window.LensArtifacts.maxSize) throw new Error();
      const restored = window.LensArtifacts.read(new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer()));
      if (restored.batch) {
        batch.fill(restored.batch.items.map(row => row.input));
        batch.result = { ...restored.batch, imported: true };
        batch.render();
        navigate('batch');
      } else {
        show(restored.result, null, true);
        navigate('compare');
      }
    } catch {
      toast(report.errorMessage(new core.CheckError('INVALID_REPORT'), ui.lang));
    }
  };
  $('integrate').onclick = () => {
    const snippets = window.LensArtifacts.snippets(state.result);
    $('snippet-cli').textContent = snippets.cli;
    $('snippet-yaml').textContent = snippets.workflow || t('noWorkflow');
    $('copy-workflow').hidden = !snippets.workflow;
    $('copy-workflow').onclick = () => copy(snippets.workflow);
    $('copy-cli').onclick = () => copy(snippets.cli);
    $('snippets').showModal();
  };
  const markdown = () => report.markdown(state.result, { lang: ui.lang, offline: Boolean(state.example), imported: !!state.imported });
  const stem = () => 'releaselens-' + state.result.repo.replace('/', '-');
  $('report').onclick = () => copy(markdown());
  $('export-json').onclick = () => ui.download(stem() + '.json', JSON.stringify({ offline: !!state.example || state.imported, imported: state.imported, ...state.result }, null, 2) + '\n');
  $('export-csv').onclick = () => table.download();
  $('export-md').onclick = () => ui.download(stem() + '.md', markdown() + '\n', 'text/markdown');
  for (const el of $$('[data-page]')) el.onclick = () => navigate(el.dataset.page);
  for (const el of $$('[data-pick]')) el.onclick = () => {
    try {
      const repo = state.mode === 'release' ? core.repository($('repo').value) : core.parseAssetURL($('url').value).repo;
      picker.open(repo, el.dataset.pick);
    } catch (err) { failure(err, state.mode === 'release' ? 'repo' : 'url'); }
  };
  for (const [id, item] of Object.entries(demos)) {
    const btn = button('demo', '', 'repo', () => demo(id));
    btn.dataset.demo = id;
    btn.title = item.repo + ' · ' + item.before.tag + ' → ' + item.after.tag;
    const name = ({ localsend: 'LocalSend', ollama: 'Ollama' })[id] || item.repo.split('/')[1];
    btn.append(node('span', '', name));
    $('examples').append(btn);
  }
  window.addEventListener('keydown', keyboard);
  window.addEventListener('hashchange', restore);
  window.addEventListener('storage', () => { menu(); if (!$('library-page').hidden) library(); });
  ui.translate();
  restore();
})();
