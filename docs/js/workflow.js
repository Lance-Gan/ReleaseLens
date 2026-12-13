'use strict';
// Network access, explicit local persistence and batch operations.
window.LensWorkflow = (() => {
  const ui = window.LensUI;
  const { $, t, node, icon, label, button, read, write, copy, download, toast } = ui;
  const core = window.ReleaseLens;
  const checks = window.LensChecks;
  const report = window.LensReport;
  const hosted = document.documentElement.dataset.service === 'local';

  async function request(method, body, signal) {
    try {
      const response = await fetch('/api/v1/' + method, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
        credentials: 'same-origin', redirect: 'error', signal,
      });
      const data = await response.json();
      if (!response.ok) throw new core.CheckError(data.code, data.detail);
      return data;
    } catch (error) {
      if (error instanceof core.CheckError) throw error;
      throw new core.CheckError(signal?.aborted ? 'CANCELLED' : 'NETWORK');
    }
  }

  const run = (input, options) => hosted ? request('compare', input, options.signal) :
    window.LensGitHub.run(input, { ...options, retry: true });

  class Picker {
    constructor(choose) {
      this.choose = choose;
      $('tag-query').addEventListener('input', () => this.render());
      $('more-tags').addEventListener('click', () => this.load());
      $('picker').addEventListener('close', () => this.task?.abort());
      $('tag-query').addEventListener('keydown', e => {
        if (e.key === 'ArrowDown') { e.preventDefault(); $('tag-list').querySelector('button')?.focus(); }
        if (e.key === 'Enter') $('tag-list').querySelector('button')?.click();
      });
    }
    open(repo, field) {
      this.repo = repo;
      this.field = field;
      this.items = [];
      this.next = 1;
      $('tag-query').value = '';
      $('pick-title').textContent = t(field === 'to' ? 'chooseTo' : 'chooseFrom');
      $('pick-repo').textContent = repo;
      $('picker').showModal();
      this.load();
    }
    async load() {
      this.task?.abort();
      const task = this.task = new AbortController();
      const page = this.next;
      this.error = null;
      this.render();
      try {
        const data = hosted ? await request('tags', { repo: this.repo, page }, task.signal) :
          await window.LensGitHub.tags(this.repo, page, { signal: task.signal, retry: true });
        if (task.signal.aborted) return;
        this.next = data.next;
        const seen = new Set(this.items.map(item => item.tag));
        for (const item of data.items) {
          if (!seen.has(item.tag)) this.items.push(item);
          seen.add(item.tag);
        }
      } catch (error) {
        if (!task.signal.aborted) this.error = error;
      } finally {
        if (this.task === task) {
          this.task = null;
          this.render();
        }
      }
    }
    render() {
      const query = $('tag-query').value.trim().toLowerCase();
      const items = this.items.filter(r => r.tag.toLowerCase().includes(query))
        .sort((a, b) => Number(b.tag.toLowerCase() === query) - Number(a.tag.toLowerCase() === query));
      if (this.field === 'to' && (!query || 'latest'.startsWith(query))) {
        items.unshift({ tag: 'latest', latest: true });
      }
      $('tag-list').replaceChildren(...items.map(item => {
        const b = button('tag-option', '', 'tag', () => {
          $('picker').close();
          this.choose(this.field, item.tag);
        });
        b.append(node('code', '', item.tag));
        if (item.prerelease) b.append(node('span', 'source-status', t('pre')));
        b.append(node('span', 'muted push', item.latest ? t('latest') : ui.date(item.publishedAt)));
        return b;
      }));
      $('tag-status').textContent = this.error ? report.errorMessage(this.error, ui.lang) :
        this.task ? t('loadingTags') : items.length ? '' : t('noTags');
      $('more-tags').hidden = !this.next || !!this.task;
      $('more-tags').textContent = t(this.error ? 'retry' : 'moreTags');
    }
  }

  function list(type) {
    const items = [];
    try {
      const raw = JSON.parse(read(type, '[]'));
      if (!Array.isArray(raw)) return [];
      for (const entry of raw.slice(0, 25)) {
        try {
          const input = checks.clean(entry.input);
          items.push({ input, date: typeof entry.date === 'string' ? entry.date : '' });
        } catch { /* Ignore obsolete or malformed locally stored entries. */ }
      }
    } catch {}
    return items;
  }

  const key = input => JSON.stringify(checks.clean(input));
  const has = input => list('saved').some(item => key(item.input) === key(input));
  function store(type, items) {
    const success = write(type, JSON.stringify(items));
    if (!success) toast(t('localFail'));
    return success;
  }

  function remember(input, type = 'history') {
    if (type === 'history' && read('remember', 'off') !== 'on') return;
    const existing = list(type);
    const rest = existing.filter(item => key(item.input) !== key(input));
    if (type === 'saved' && rest.length !== existing.length) {
      if (store(type, rest)) toast(t('removed'));
      return;
    }
    if (type === 'saved' && rest.length >= 25) { toast(t('savedLimit')); return; }
    const next = [{ input, date: new Date().toISOString() }, ...rest].slice(0, type === 'history' ? 20 : 25);
    if (store(type, next) && type === 'saved') toast(t('savedOK'));
  }

  function library(type, onLoad, onBatch, onChange) {
    const saved = type === 'saved';
    $('library-title').textContent = t(type);
    $('library-description').textContent = t(type + 'Intro');
    const current = list(type);
    $('history-option').hidden = saved;
    $('remember-history').checked = read('remember', 'off') === 'on';
    $('remember-history').onchange = e => {
      if (!write('remember', e.target.checked ? 'on' : 'off')) {
        toast(t('localFail'));
        e.target.checked = !e.target.checked;
      }
    };
    $('clear-history').hidden = saved || !current.length;
    $('clear-history').onclick = () => $('confirm').showModal();
    $('confirm-clear').onclick = () => {
      store('history', []);
      $('confirm').close();
      onChange();
    };
    $('run-saved').hidden = !saved || !current.length;
    $('run-saved').onclick = () => onBatch(list('saved').map(item => item.input));
    $('records').replaceChildren();
    if (!current.length) {
      const empty = node('div', 'empty');
      empty.append(icon(saved ? 'star' : 'clock'), node('h2', '', t(saved ? 'noSaved' : 'noHistory')));
      if (saved) empty.append(node('p', '', t('saveHint')));
      $('records').append(empty);
    }
    for (const { input, date } of current) {
      const row = node('div', 'record');
      const info = core.normalize(input);
      const open = button('record-open', '', null, () => onLoad(input));
      open.append(icon(info.file ? 'link' : 'repo'), node('strong', '', info.repo),
        node('code', '', info.from + ' → ' + info.to));
      if (info.file) open.append(node('code', 'muted', info.file));
      row.append(open, node('span', 'muted', ui.date(date)), button('icon', t('remove') + ' · ' + info.repo, 'trash', () => {
        store(type, list(type).filter(item => key(item.input) !== key(input)));
        onChange();
      }));
      $('records').append(row);
    }
  }

  class Batch {
    constructor(onOpen) {
      this.onOpen = onOpen;
      $('manifest').addEventListener('input', () => this.clear());
      $('batch-run').addEventListener('click', () => this.task ? this.cancel() : this.start());
      $('populate').addEventListener('click', () => this.fill([
        report.demoInput('bat'), report.demoInput('lazygit'), report.demoInput('localsend', 'release'),
      ]));
      $('import').addEventListener('click', () => $('batch-file').click());
      $('batch-file').addEventListener('change', async e => {
        const file = e.target.files[0];
        if (!file) return;
        e.target.value = '';
        try {
          if (file.size > 262144) throw new Error();
          const content = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer());
          if (!this.task) this.fill(checks.parse(content));
        } catch (error) { this.fail(error); }
      });
      $('manifest-export').addEventListener('click', () => {
        try { download('checks.json', JSON.stringify(checks.parse($('manifest').value), null, 2) + '\n'); }
        catch (error) { this.fail(error); }
      });
      $('batch-copy').addEventListener('click', () => copy(report.batch(this.result, ui.lang)));
      $('batch-json').addEventListener('click', () => download('releaselens-batch.json', JSON.stringify(this.result, null, 2) + '\n'));
    }

    fill(items) {
      this.clear();
      $('manifest').value = items.map(item => [item.url || item.repo, item.from, item.to].filter(Boolean).join(' ')).join('\n');
    }
    controls() {
      const busy = Boolean(this.task);
      for (const id of ['populate', 'manifest', 'import', 'manifest-export']) $(id).disabled = busy;
      $('batch-run').replaceChildren(icon(busy ? 'close' : 'branch'), t(busy ? 'cancel' : 'runBatch'));
    }
    cancel() {
      this.task?.abort();
      this.task = null;
      this.controls();
      this.message(t('cancelled'));
    }
    clear() {
      if (this.task) this.cancel();
      this.result = null;
      $('batch-notice').hidden = $('batch-results').hidden = true;
      $('batch-rows').replaceChildren();
    }
    message(text, error = false) {
      $('batch-notice').textContent = text;
      $('batch-notice').classList.toggle('error', error);
      $('batch-notice').hidden = false;
    }
    fail(error) {
      this.message(error instanceof core.CheckError ? report.errorMessage(error, ui.lang) : t('batchFile'), true);
    }
    async start() {
      this.clear();
      const task = this.task = new AbortController();
      this.controls();
      try {
        const inputs = checks.parse($('manifest').value);
        this.message(t('progress', 0, inputs.length));
        const result = await checks.execute(inputs, {
          run, signal: task.signal,
          onProgress: (count, total) => { if (this.task === task) this.message(t('progress', count, total)); },
        });
        if (this.task !== task) return;
        this.result = result;
        this.render();
      } catch (error) {
        if (this.task === task) this.fail(error);
      } finally {
        if (this.task === task) {
          this.task = null;
          this.controls();
        }
      }
    }
    render() {
      this.controls();
      if (!this.result) return;
      const { passed, unmatched, errors, items } = this.result;
      $('batch-notice').hidden = $('batch-results').hidden = true;
      $('batch-summary').textContent = (this.result.imported ? t('importedBatch') + ' ' : '') +
        t('summary', passed, unmatched, errors);
      $('batch-rows').replaceChildren(...items.map(({ input, result, error }) => {
        const info = core.normalize(input);
        const row = node('div', 'record');
        const open = button('record-open', '', null, () => this.onOpen(input, result, !!this.result.imported));
        open.append(icon(info.file ? 'link' : 'repo'), node('strong', '', info.repo),
          node('code', '', info.from + ' → ' + (result?.after.tag || input.to)));
        if (info.file) open.append(node('code', 'muted', info.file));
        const status = result ? t(result.status) : report.errorMessage(error, ui.lang);
        const outcome = result && !checks.problem(result) ? 'matched' : 'unmatched';
        const text = node('span', 'status ' + outcome, status);
        open.title = t('batchOpen') + ' · ' + info.repo + ' · ' + status;
        row.append(open, text, icon('forward'));
        row.addEventListener('click', e => { if (!e.target.closest('button')) open.click(); });
        return row;
      }));
      $('batch-results').hidden = false;
    }
  }
  return { hosted, run, Picker, library, remember, has, list, Batch };
})();
