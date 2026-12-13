'use strict';
window.LensTable = (() => {
  const ui = window.LensUI;
  const { $, $$, node, icon, label, anchor, button, t, bytes, copy } = ui;
  const inventory = window.LensInventory;
  const core = window.ReleaseLens;
  const symbols = { matched: 'checkring', added: 'add', unmatched: 'remove' };
  const groups = ['all', 'unmatched', 'added', 'matched'];
  const limit = Number(ui.read('pageSize', 10));
  let pageSize = [10, 25, 50, 100].includes(limit) ? limit : 10;
  $('page-size').value = String(pageSize);

  // Mark the whole differing token, keeping version digits outside the highlight.
  function diff(name, other) {
    const code = node('code');
    if (!other || name === other) {
      code.textContent = name;
      return code;
    }
    let start = 0, end = 0;
    while (start < Math.min(name.length, other.length) && name[start] === other[start]) start++;
    while (end < Math.min(name.length, other.length) - start && name.at(-1 - end) === other.at(-1 - end)) end++;
    while (start && /[a-z0-9]/i.test(name[start - 1])) start--;
    while (end && /[a-z0-9]/i.test(name[name.length - end])) end--;
    code.append(name.slice(0, start), node('mark', '', name.slice(start, name.length - end)), name.slice(name.length - end));
    return code;
  }

  function detail(result, row, example, onInspect) {
    const added = row.status === 'added';
    const selected = added ? null : core.select(result, row.name);
    const status = added ? 'new' : selected.status;
    const candidates = selected?.candidates || [];
    const outer = node('div', 'detail ' + status);
    const head = node('div', 'detail-head');
    const title = node('strong', 'detail-title', t(status));
    const hint = example && window.LensExamples[example].file === row.name ? example : added ? 'newHintFile' : status + 'Hint';
    head.append(icon({ review: 'swap', missing: 'alert', match: 'checkring', new: 'add' }[status]),
      title, node('span', 'detail-hint', t(hint)));
    const block = node('div', 'diff');
    function line(kind, caption, name, other, release, copyLink = false) {
      const div = node('div', 'file-line ' + kind);
      const meta = release ? inventory.metadata(release, name) : {};
      const sign = kind === 'lost' ? '−' : kind === 'gain' ? '+' : '·';
      div.append(node('span', 'sign', sign), node('span', 'caption', t(caption)), diff(name, other));
      const actions = node('div', 'line-actions');
      if (Number.isFinite(meta.size)) {
        const size = node('span', 'bytes', bytes(meta.size));
        size.title = meta.size + ' B';
        actions.append(size);
      }
      if (meta.digest) {
        const hash = button('hash', 'SHA-256', 'copy', () => copy(meta.digest.slice(7)));
        label(hash, t('copyDigest') + ' · ' + meta.digest.slice(7));
        actions.append(hash);
      }
      const action = copyLink ? button('icon', t('copyURL'), 'link', () =>
        copy(core.assetURL(result.repo, release.tag, name), 'urlDone')) :
        button('icon', t('copyFile'), 'copy', () => copy(name));
      actions.append(action);
      div.append(actions);
      block.append(div);
    }
    if (!added && !candidates.length) line('old', 'base', row.name, null, result.before);
    if (row.present) line('gain', 'actual', row.expected, null, result.after, true);
    else {
      line('lost', 'expected', row.expected, candidates[0], null);
      for (const name of candidates) line('gain', 'candidate', name, row.expected, result.after);
    }
    const foot = node('div', 'detail-bottom');
    const link = anchor(result.after.url, t('seeRelease'), 'text-link');
    link.append(icon('external'));
    foot.append(link);
    if (result.after.publishedAt) foot.append(node('span', '', t('published', ui.date(result.after.publishedAt))));
    if (onInspect && !added) foot.append(button('text-link push', t('openAsset'), 'link', () => onInspect(row.name)));
    outer.append(head, block, foot);
    return outer;
  }

  class Table {
    constructor(onInspect) {
      this.onInspect = onInspect;
      this.selected = new Set();
      this.shown = [];
      $('filter').addEventListener('input', () => this.change({ search: $('filter').value }));
      $('mini-select').addEventListener('change', () => {
        $('select-page').checked = $('mini-select').checked;
        $('select-page').dispatchEvent(new Event('change'));
      });
      $('mini-sort').addEventListener('change', () => {
        const [sort, dir] = $('mini-sort').value.split(':');
        this.change({ sort, dir: Number(dir) });
      });
      for (const id of inventory.facets) $(id).addEventListener('change', () => this.change({ [id]: $(id).value }));
      for (const id of ['reset-search', 'reset-filters']) $(id).addEventListener('click', () => this.reset());
      $$('[data-sort]').forEach(btn => btn.addEventListener('click', () => {
        const sort = btn.dataset.sort;
        const dir = this.query.sort === sort ? -this.query.dir : 1;
        this.change({ sort, dir });
      }));
      $('prev').addEventListener('click', () => this.paginate(-1));
      $('next').addEventListener('click', () => this.paginate(1));
      $('page-size').addEventListener('change', () => {
        pageSize = Number($('page-size').value);
        ui.write('pageSize', String(pageSize));
        this.change({});
      });
      $('select-page').addEventListener('change', e => {
        for (const row of this.shown) this.selected[e.target.checked ? 'add' : 'delete'](row.id);
        this.updateSelection();
      });
      $('clear-selection').addEventListener('click', () => {
        this.selected.clear();
        this.updateSelection();
        ($('select-page').offsetWidth ? $('select-page') : $('mini-select')).focus();
      });
      $('copy-selection').addEventListener('click', () =>
        copy(this.selection().map(row => row.name || row.expected).join('\n')));
      $('save-selection').addEventListener('click', () => this.download(this.selection()));
    }

    start(result, example, preferred = '') {
      this.result = result;
      this.example = example;
      this.query = { group: 'all', search: '', sort: '', dir: 1 };
      this.page = 0;
      this.selected.clear();
      this.rows = inventory.entries(result);
      const rank = { unmatched: 1, added: 2, matched: 3 };
      const score = row => preferred && row.name === preferred ? 0 : rank[row.status];
      this.rows.sort((a, b) => score(a) - score(b));
      this.open = !result.selection && preferred ? this.rows.find(row => row.name === preferred)?.id : null;
      this.draw();
    }

    switchScope(result) {
      this.result = result;
      this.open = null;
      this.draw();
    }

    draw() {
      $('filter').value = this.query.search;
      $('mini-sort').replaceChildren(new Option(t('priority'), ':1'));
      for (const [key, title] of [['name', 'original'], ['expected', 'targetName'], ['size', 'delta'], ['status', 'status']]) {
        $('mini-sort').append(new Option(t(title) + ' ↑', key + ':1'), new Option(t(title) + ' ↓', key + ':-1'));
      }
      const { counts, selection } = this.result;
      const totals = [this.rows.length, counts.missing, counts.added, counts.matched];
      $('filters').replaceChildren(...groups.map((name, index) => {
        const btn = button('tab ' + name, '', null, () => this.change({ group: name }));
        btn.dataset.group = name;
        if (symbols[name]) btn.append(icon(symbols[name]));
        btn.append(t(name), node('span', 'count', totals[index]));
        return btn;
      }));
      for (const id of inventory.facets) {
        const values = [...new Set(this.rows.map(row => row[id]))].sort();
        $(id).replaceChildren(new Option(t('any'), ''), ...values.map(v => new Option(v === 'other' ? t(v) : v, v)));
        $(id).value = this.query[id] || '';
      }
      $('verdict').hidden = !selection;
      $('verdict').replaceChildren();
      if (selection) {
        const row = this.rows.find(r => r.name === selection.name);
        $('verdict').append(detail(this.result, row, this.example));
      }
      this.render();
    }

    reset() {
      $('filter').value = '';
      for (const id of inventory.facets) $(id).value = '';
      this.change({ group: 'all', platform: '', cpu: '', format: '', search: '' });
    }

    change(query) {
      Object.assign(this.query, query);
      this.page = 0;
      this.open = null;
      this.selected.clear();
      this.render();
    }

    paginate(step) {
      this.page += step;
      this.open = null;
      this.render();
      $('inventory').scrollIntoView({ block: 'start' });
    }

    selection() { return this.rows.filter(row => this.selected.has(row.id)); }

    download(rows = this.rows) {
      ui.download('releaselens-' + this.result.repo.replace('/', '-') + '.csv',
        inventory.csv(this.result, rows), 'text/csv');
    }

    updateSelection() {
      const count = this.selected.size;
      $('bulk').hidden = !count;
      $('selected').textContent = t('selected', count);
      const active = this.shown.filter(r => this.selected.has(r.id)).length;
      for (const box of [$('select-page'), $('mini-select')]) {
        box.disabled = !this.shown.length;
        box.checked = active > 0 && active === this.shown.length;
        box.indeterminate = active > 0 && active !== this.shown.length;
      }
      for (const input of $$('#names input[type=checkbox]')) {
        input.checked = this.selected.has(Number(input.value));
        input.closest('tr').classList.toggle('selected', input.checked);
      }
    }

    render() {
      $('mini-sort').value = this.query.sort + ':' + this.query.dir;
      const matches = inventory.filtered(this.rows, this.query);
      const offset = this.page * pageSize;
      this.shown = matches.slice(offset, offset + pageSize);
      for (const tab of $$('#filters button')) tab.setAttribute('aria-pressed', String(tab.dataset.group === this.query.group));
      $('chips').replaceChildren();
      for (const id of inventory.facets) {
        if (!this.query[id]) continue;
        const chip = button('chip', '', null, () => {
          $(id).value = '';
          this.change({ [id]: '' });
          $('refine').focus();
        });
        chip.append(t(id) + ' · ' + $(id).selectedOptions[0].textContent, icon('close'));
        $('chips').append(chip);
      }
      $('chips').hidden = !$('chips').childElementCount;
      $('refine').classList.toggle('active', !$('chips').hidden);
      for (const btn of $$('[data-sort]')) {
        const active = btn.dataset.sort === this.query.sort;
        if (active) btn.parentNode.setAttribute('aria-sort', this.query.dir === 1 ? 'ascending' : 'descending');
        else btn.parentNode.removeAttribute('aria-sort');
        btn.querySelector('svg').replaceWith(icon(active ? 'up' : 'sort'));
      }
      $('count').textContent = t('range', matches.length ? offset + 1 : 0, offset + this.shown.length, matches.length);
      $('next').disabled = offset + this.shown.length >= matches.length;
      $('prev').disabled = this.page === 0;
      $('no-files').hidden = !!this.shown.length;
      $('names').replaceChildren(...this.shown.map(row => this.makeRow(row)));
      const current = this.shown.find(row => row.id === this.open);
      if (current) this.expand(current);
      this.updateSelection();
    }

    makeRow(row) {
      const tr = node('tr', 'asset-row ' + row.status);
      tr.id = 'file-' + row.id;
      const tick = node('td', 'tick');
      const box = node('input');
      box.type = 'checkbox';
      box.value = String(row.id);
      label(box, t('selectOne', row.name || row.expected));
      box.addEventListener('change', () => {
        this.selected[box.checked ? 'add' : 'delete'](row.id);
        this.updateSelection();
      });
      tick.append(box);
      const original = node('td', 'filename before');
      const target = node('td', 'filename after');
      original.dataset.column = t('original');
      target.dataset.column = t('targetName');
      if (row.name) original.append(node('code', '', row.name));
      else original.append(node('span', 'dash', '—'));
      if (row.present) target.append(node('code', '', row.expected));
      else target.append(node('span', 'absent', t('notFound')));
      const delta = node('td', 'size-col', row.size === null ? '—' :
        (row.size > 0 ? '+' : row.size < 0 ? '−' : '') + bytes(Math.abs(row.size)));
      if (row.size !== null) delta.title = bytes(row.before.size) + ' → ' + bytes(row.after.size);
      const state = node('td', 'state-col');
      const badge = node('span', 'status ' + row.status);
      badge.append(icon(symbols[row.status]), t(row.status));
      state.append(badge);
      const more = node('td', 'more-col');
      const toggle = button('icon expand', t('inspect') + ' · ' + (row.name || row.expected), 'forward', () => this.toggle(row));
      toggle.setAttribute('aria-expanded', 'false');
      more.append(toggle);
      tr.append(tick, original, target, delta, state, more);
      tr.addEventListener('click', e => {
        if (!e.target.closest('.tick,button') && !window.getSelection()?.toString()) this.toggle(row);
      });
      return tr;
    }

    collapse() {
      const opened = $('names').querySelector('.open');
      if (!opened) return false;
      const btn = opened.querySelector('button');
      btn.setAttribute('aria-expanded', 'false');
      btn.removeAttribute('aria-controls');
      opened.classList.remove('open');
      if ($('expanded-file')?.contains(document.activeElement)) btn.focus({ preventScroll: true });
      $('expanded-file')?.remove();
      this.open = null;
      return true;
    }

    expand(row) {
      const parent = $('file-' + row.id);
      const tr = node('tr', 'expanded-row');
      tr.id = 'expanded-file';
      const cell = node('td');
      cell.colSpan = 6;
      cell.append(detail(this.result, row, this.example, this.result.selection?.name === row.name ? null : this.onInspect));
      tr.append(cell);
      parent.classList.add('open');
      parent.querySelector('button').setAttribute('aria-expanded', 'true');
      parent.querySelector('button').setAttribute('aria-controls', tr.id);
      parent.after(tr);
      this.open = row.id;
    }

    toggle(row) {
      const same = row.id === this.open;
      this.collapse();
      if (!same) {
        this.expand(row);
        const bounds = $('expanded-file').getBoundingClientRect();
        if (bounds.top < 90 || bounds.bottom > innerHeight) $('file-' + row.id).scrollIntoView({ block: 'center' });
      }
    }

    step(dir) {
      const list = inventory.filtered(this.rows, this.query);
      if (!list.length) return;
      const cur = list.findIndex(row => this.open === row.id);
      const next = cur < 0 ? this.page * pageSize : Math.max(0, Math.min(list.length - 1, cur + dir));
      this.page = Math.floor(next / pageSize);
      this.open = list[next].id;
      this.render();
      const el = $('file-' + this.open);
      el.querySelector('button').focus({ preventScroll: true });
      el.scrollIntoView({ block: 'center' });
    }
  }
  return Table;
})();
