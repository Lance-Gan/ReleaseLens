'use strict';
// One file index drives the compact, paired and inline mobile presentations.
window.LensTable = (() => {
  const ui = window.LensUI;
  const { $, $$, node, icon, label, button, t, bytes, copy } = ui;
  const inventory = window.LensInventory;
  const inspector = window.LensInspector;
  const { tokens } = window.LensEvidence;
  const facets = [...inventory.facets, 'seen'];
  const limit = Number(ui.read('pageSize', 10));
  let pageSize = [10, 25, 50, 100].includes(limit) ? limit : 10;
  $('page-size').value = String(pageSize);

  class Table {
    constructor(onInspect) {
      this.onInspect = onInspect;
      this.selected = new Set();
      this.seen = new Set();
      this.shown = [];
      this.small = matchMedia('(max-width: 880px)');
      this.small.addEventListener('change', () => { if (this.result) this.dock(); });
      this.map = new window.LensMap((row, group) => {
        if (row) this.locate(row);
        else {
          this.reset(group);
          this.focusFile();
        }
      });
      $('all-group').onclick = () => this.change({ group: 'all' });
      $('filter').addEventListener('input', () => this.change({ search: $('filter').value }));
      $('sort').addEventListener('change', () => {
        const [sort, dir] = $('sort').value.split(':');
        this.change({ sort, dir: Number(dir) });
      });
      for (const id of facets) $(id).addEventListener('change', () => this.change({ [id]: $(id).value }));
      for (const id of ['reset-search', 'reset-filters']) $(id).addEventListener('click', () => {
        this.reset();
        if (id === 'reset-search') $('filter').focus();
      });
      $('prev').onclick = () => this.paginate(-1);
      $('next').onclick = () => this.paginate(1);
      $('file-prev').onclick = () => this.step(-1);
      $('file-next').onclick = () => this.step(1);
      $('collapse').onclick = () => this.collapse();
      $('pair-view').onclick = () => {
        if (this.open != null) this.collapse();
        else if (this.shown.length) this.expand(this.shown.find(r => r.id === this.last) || this.shown[0]);
      };
      $('page-size').addEventListener('change', () => {
        pageSize = Number($('page-size').value);
        ui.write('pageSize', String(pageSize));
        this.page = Math.floor(Math.max(0, this.matches.findIndex(r => r.id === this.open)) / pageSize);
        this.render();
      });
      $('select-page').addEventListener('change', e => {
        for (const row of this.shown) this.selected[e.target.checked ? 'add' : 'delete'](row.id);
        this.updateSelection();
      });
      $('clear-selection').addEventListener('click', () => {
        this.selected.clear();
        this.updateSelection();
        $('select-page').focus();
      });
      $('copy-selection').addEventListener('click', () =>
        copy(this.selection().map(row => row.name || row.expected).join('\n')));
      $('save-selection').addEventListener('click', () => this.download(this.selection()));
    }

    start(result, example, preferred, imported) {
      this.result = result;
      this.example = example;
      this.imported = imported;
      this.paired = false;
      this.query = { group: 'all', search: '', sort: '', dir: 1 };
      this.page = 0;
      this.choice = 0;
      this.selected.clear();
      this.seen.clear();
      this.rows = inventory.entries(result);
      const rank = { unmatched: 1, added: 2, matched: 3 };
      const score = row => preferred && row.name === preferred ? 0 : rank[row.status];
      this.rows.sort((a, b) => score(a) - score(b));
      this.last = this.open = this.rows[0]?.id ?? null;
      this.draw();
    }

    switchScope(result) {
      this.result = result;
      this.choice = 0;
      this.draw();
      if (result.selection) this.locate(this.rows.find(r => r.name === result.selection.name), false);
    }

    draw() {
      $('filter').value = this.query.search;
      $('sort').replaceChildren(new Option(t('priority'), ':1'));
      for (const [key, title] of [['name', 'original'], ['expected', 'targetName'], ['size', 'delta'], ['status', 'status']]) {
        $('sort').append(new Option(t(title) + ' ↑', key + ':1'), new Option(t(title) + ' ↓', key + ':-1'));
      }
      const { counts, selection } = this.result;
      $('pin').hidden = !selection;
      if (selection) {
        $('pin').replaceChildren(icon('link'), t('originalLink'), node('code', '', selection.name),
          node('span', selection.present ? 'matched' : 'unmatched', t(selection.present ? 'matched' : 'unmatched')), icon('lens'));
        $('pin').onclick = () => this.locate(this.rows.find(row => row.name === selection.name));
      }
      $('all-count').textContent = this.rows.length;
      const totals = { unmatched: counts.missing, added: counts.added, matched: counts.matched };
      $('filters').classList.toggle('large', Math.max(...Object.values(totals)) >= 100);
      $('filters').replaceChildren(...Object.entries(totals).map(([name, count]) => {
        const btn = button('metric ' + name, '', null, () => this.change({ group: this.query.group === name ? 'all' : name }));
        btn.dataset.group = name;
        const legend = node('span', 'legend');
        legend.append(icon(name), t(name));
        btn.append(node('span', 'value', count), legend);
        if (!count) btn.classList.add('zero');
        return btn;
      }));
      for (const id of facets) {
        const values = id === 'seen' ? ['read', 'unread'] : [...new Set(this.rows.map(row => row[id]))].sort();
        $(id).replaceChildren(new Option(t('any'), ''), ...values.map(v => new Option(v === 'other' || id === 'seen' ? t(v) : v, v)));
        $(id).value = this.query[id] || '';
      }
      this.map.draw(this.rows, this.open);
      this.render();
    }

    reset(group = 'all') {
      $('filter').value = '';
      for (const id of facets) $(id).value = '';
      this.change({ group, platform: '', cpu: '', format: '', seen: '', search: '' });
    }

    change(query) {
      Object.assign(this.query, query);
      this.page = 0;
      this.choice = 0;
      this.selected.clear();
      this.render(true);
    }

    paginate(step) {
      this.page += step;
      this.choice = 0;
      this.render(true);
      $('inventory').scrollIntoView({ block: 'nearest' });
      if (this.shown.length && $('inventory').getBoundingClientRect().top < 0) {
        $('inventory').scrollIntoView({ block: 'start' });
      }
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
      const box = $('select-page');
      box.disabled = !this.shown.length;
      box.checked = active > 0 && active === this.shown.length;
      box.indeterminate = active > 0 && active !== this.shown.length;
      $('names').classList.toggle('picking', count > 0);
      for (const input of $$('#names input[type=checkbox]')) {
        input.checked = this.selected.has(Number(input.value));
        input.closest('.asset-row').classList.toggle('selected', input.checked);
      }
    }

    render(first = false) {
      $('sort').value = this.query.sort + ':' + this.query.dir;
      $('order-label').textContent = this.query.sort ? $('sort').selectedOptions[0].textContent : t('orderShort');
      $('sort').parentNode.classList.toggle('active', !!this.query.sort);
      const matches = this.matches = inventory.filtered(this.rows, this.query)
        .filter(row => !this.query.seen || (this.query.seen === 'read') === this.seen.has(row.id));
      this.page = Math.max(0, Math.min(this.page, Math.ceil(matches.length / pageSize) - 1));
      const offset = this.page * pageSize;
      this.shown = matches.slice(offset, offset + pageSize);
      for (const tab of $$('[data-group]')) tab.setAttribute('aria-pressed', String(tab.dataset.group === this.query.group));
      $('chips').replaceChildren();
      for (const id of ['group', ...facets]) {
        if (!this.query[id] || this.query[id] === 'all') continue;
        const chip = button('chip', '', null, () => {
          if (id !== 'group') $(id).value = '';
          this.change({ [id]: id === 'group' ? 'all' : '' });
          $('refine').focus();
        });
        chip.dataset.facet = id;
        chip.append(id === 'group' ? t(this.query.group) : t(id === 'seen' ? 'reading' : id) + ' · ' + $(id).selectedOptions[0].textContent, icon('close'));
        $('chips').append(chip);
      }
      $('chips').hidden = !$('chips').childElementCount;
      $('refine').classList.toggle('active', facets.some(key => this.query[key]));
      $('count').textContent = t('range', matches.length ? offset + 1 : 0, offset + this.shown.length, matches.length);
      $('next').disabled = offset + this.shown.length >= matches.length;
      $('prev').disabled = this.page === 0;
      $('no-files').hidden = !!this.shown.length;
      $('pair-view').disabled = !this.shown.length;
      $('dock').append($('inspector'));
      $('names').replaceChildren(...this.shown.map((row, index) => this.makeRow(row, offset + index)));
      const current = !first && this.shown.find(row => row.id === this.open);
      if (this.shown.length && !this.paired) this.expand(current || this.shown[0], current ? this.choice : 0);
      else this.collapse(false);
      this.updateSelection();
    }

    makeRow(row, index) {
      const item = node('li', 'asset-row ' + row.status);
      item.id = 'file-' + row.id;
      item.classList.toggle('viewed', this.seen.has(row.id));
      const tick = node('label', 'tick');
      const box = node('input');
      box.type = 'checkbox';
      box.value = String(row.id);
      label(box, t('selectOne', row.name || row.expected));
      box.addEventListener('change', () => {
        this.selected[box.checked ? 'add' : 'delete'](row.id);
        this.updateSelection();
      });
      const indexLabel = node('span', 'number', String(index + 1).padStart(2, '0'));
      indexLabel.setAttribute('aria-hidden', 'true');
      tick.append(indexLabel, box);
      const toggle = button('expand', '', null, () => {
        if (row.id === this.open) this.collapse();
        else {
          this.expand(row);
          if (this.small.matches) this.reveal();
        }
      });
      const original = node('span', 'filename before');
      const target = node('span', 'filename after');
      original.dataset.column = t('original');
      target.dataset.column = t('targetName');
      if (row.name) original.append(inspector.filename(tokens(row.name, this.result.before.tag)));
      else original.append(node('span', 'dash', '—'));
      if (row.present) target.append(inspector.filename(tokens(row.expected, this.result.after.tag)));
      else target.append(node('span', 'absent', t('notFound')));
      const delta = node('span', 'delta', row.size === null ? '' :
        (row.size > 0 ? '+' : row.size < 0 ? '−' : '') + bytes(Math.abs(row.size)));
      if (row.size !== null) delta.title = bytes(row.before.size) + ' → ' + bytes(row.after.size);
      const state = node('span', 'state', t(row.status));
      const glyph = icon(row.status);
      const seen = node('span', 'view-mark');
      seen.append(icon('check'));
      toggle.append(glyph, original, target, delta, state, seen);
      toggle.prepend(node('span', 'sr-only', t('inspect') + ' '));
      if (this.seen.has(row.id)) toggle.append(node('span', 'sr-only', t('read')));
      toggle.setAttribute('aria-expanded', 'false');
      toggle.title = [row.name, row.present ? row.expected : t('notFound')].filter(Boolean).join(' → ');
      toggle.onpointerenter = e => { if (e.pointerType === 'mouse') this.map.pointAt(row.id); };
      toggle.onpointerleave = () => this.map.pointAt(null);
      item.append(tick, toggle);
      return item;
    }

    dock() {
      const inline = this.small.matches && this.open != null;
      const host = inline ? $('file-' + this.open) : $('dock');
      if (host && $('inspector').parentElement !== host) host.append($('inspector'));
      $('columns').hidden = this.open != null || !this.shown.length;
      $('inspector').hidden = this.open == null;
      $('review').classList.toggle('paired', this.open == null);
      $('pair-view').setAttribute('aria-pressed', String(this.open == null));
      label($('pair-view'), t(this.open == null ? 'withInspector' : 'pairView'));
      for (const r of this.shown) {
        const item = $('file-' + r.id);
        const active = r.id === this.open;
        item.classList.toggle('open', active);
        const btn = item.querySelector('.expand');
        btn.setAttribute('aria-expanded', String(active));
        if (active) btn.setAttribute('aria-controls', 'inspector');
        else btn.removeAttribute('aria-controls');
      }
      this.map.highlight(this.open);
    }

    collapse(explicit = true) {
      if (explicit && this.open == null) return false;
      if (explicit) {
        this.paired = true;
        if ($('inspector').contains(document.activeElement)) this.focusFile();
      }
      this.open = null;
      this.dock();
      for (const id of ['verdict', 'expanded-file']) {
        $(id).hidden = true;
        $(id).replaceChildren();
      }
      return true;
    }

    expand(row, choice = 0) {
      this.last = this.open = row.id;
      this.paired = false;
      this.choice = choice;
      const index = this.matches.indexOf(row);
      const { selection } = this.result;
      $('position').textContent = (index + 1) + ' / ' + this.matches.length;
      $('file-prev').disabled = index < 1;
      $('file-next').disabled = index === this.matches.length - 1;
      this.dock();
      const isPin = selection?.name === row.name;
      const panel = $(isPin ? 'verdict' : 'expanded-file');
      const spare = $(isPin ? 'expanded-file' : 'verdict');
      spare.hidden = true;
      spare.replaceChildren();
      panel.hidden = false;
      panel.replaceChildren(inspector.detail({
        result: this.result, row, example: this.example, imported: this.imported, choice,
        onInspect: isPin ? null : this.onInspect, seen: this.seen.has(row.id), onRead: () => this.toggleRead(),
        onChoose: next => { this.expand(row, next); panel.querySelector('.candidate-choice').focus(); },
      }));
      $('item-announcement').textContent = [row.name || row.expected, panel.querySelector('.detail-title').textContent,
        $('position').textContent].join(' · ');
    }

    toggleRead() {
      if (this.open == null) return;
      const focused = $('inspector').contains(document.activeElement);
      const old = this.open;
      this.seen[this.seen.has(old) ? 'delete' : 'add'](old);
      if (this.query.seen) this.selected.delete(old);
      this.render();
      if (!this.shown.length) return $('reset-search').focus();
      if (focused) $('inspector').querySelector('.read-state').focus({ preventScroll: true });
      else this.focusFile();
    }

    focusFile() {
      const item = this.open == null ? $('names').querySelector('.expand') : $('file-' + this.open)?.querySelector('.expand');
      item?.focus({ preventScroll: true });
    }

    reveal() {
      const row = $('file-' + this.open);
      if (!row) return;
      const rect = row.querySelector('.expand').getBoundingClientRect();
      if (this.small.matches && (rect.top > innerHeight * 0.3 || rect.top < 0)) {
        row.scrollIntoView({ block: 'start' });
      } else if (rect.top < 0 || rect.bottom > innerHeight) {
        row.scrollIntoView({ block: 'nearest' });
      }
    }

    locate(row, focus = true) {
      if (!row) return;
      if (!this.matches.includes(row)) this.reset();
      const next = this.matches.indexOf(row);
      this.paired = false;
      this.choice = 0;
      if (!this.shown.includes(row)) {
        this.page = Math.floor(next / pageSize);
        this.open = row.id;
        this.render();
      } else this.expand(row);
      if (focus) { this.focusFile(); this.reveal(); }
    }

    step(dir) {
      if (!this.matches.length) return;
      const cur = this.matches.findIndex(row => this.open === row.id);
      const next = cur < 0 ? this.page * pageSize : Math.max(0, Math.min(this.matches.length - 1, cur + dir));
      this.locate(this.matches[next]);
    }
  }
  return Table;
})();
