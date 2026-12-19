'use strict';
// One file index drives the compact, paired and inline mobile presentations.
window.LensTable = (() => {
  const ui = window.LensUI;
  const { $, $$, node, icon, label, button, t, bytes, copy } = ui;
  const inventory = window.LensInventory;
  const inspector = window.LensInspector;
  const { tokens } = window.LensEvidence;
  const facets = [...inventory.facets, 'seen'];
  const readNumber = (id, choices, fallback) => {
    const saved = Number(ui.read(id, fallback));
    return choices.includes(saved) ? saved : fallback;
  };

  class Table {
    constructor(onInspect) {
      this.onInspect = onInspect;
      this.selected = new Set();
      this.seen = new Set();
      this.folded = new Set();
      this.shown = [];
      this.plane = new window.LensPlane(this);
      this.linear = ui.read('layout') === 'list';
      this.small = matchMedia('(max-width: 880px), (max-height: 460px)');
      this.small.addEventListener('change', () => { if (this.result) this.reflow(); });
      this.settings();
      this.splitter();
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
        else if (this.shown.length) this.locate(this.shown.find(r => r.id === this.last) || this.shown[0]);
      };
      $('next-change').onclick = () => this.changeFile(1);
      $('unfold').onclick = () => {
        this.folded.clear();
        this.render();
        $('scroller').focus();
      };
      $('position').onclick = () => this.jump();
      $('inspection-title').tabIndex = -1;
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

    get continuous() { return !this.small.matches && !this.linear; }
    get limit() {
      return Number($('page-size').value) || (this.continuous ? Math.max(this.rows.length, 1) : 25);
    }

    settings() {
      const group = ui.read('groupBy');
      $('group-by').value = ['format', 'platform', 'none'].includes(group) ? group : 'format';
      $('pitch').value = String(readNumber('pitch', [30, 38, 46], 38));
      $('page-size').value = String(readNumber('viewPage', [0, 10, 25, 50, 100], 0));
      for (const [id, key] of [['group-by', 'groupBy'], ['pitch', 'pitch'], ['page-size', 'viewPage']]) {
        $(id).onchange = () => {
          ui.write(key, $(id).value);
          if (id === 'group-by') this.folded.clear();
          this.reflow();
        };
      }
      $('layout-toggle').onclick = () => {
        this.linear = !this.linear;
        ui.write('layout', this.linear ? 'list' : 'map');
        this.reflow();
      };
      $('reset-layout').onclick = () => {
        for (const key of ['layout', 'pitch', 'groupBy', 'viewPage', 'inspectorWidth']) ui.write(key, null);
        this.linear = false;
        this.folded.clear();
        this.resize(0);
        this.settings();
        this.change({ sort: '', dir: 1 });
      };
    }

    splitter() {
      const handle = $('splitter');
      this.width = Number(ui.read('inspectorWidth', 0)) || 0;
      const drag = event => {
        if (handle.hasPointerCapture(event.pointerId)) this.resize(innerWidth - event.clientX);
      };
      handle.onpointerdown = e => {
        if (e.button !== 0) return;
        handle.setPointerCapture(e.pointerId);
        document.body.classList.add('dragging');
      };
      handle.onpointermove = drag;
      handle.onlostpointercapture = () => {
        document.body.classList.remove('dragging');
        ui.write('inspectorWidth', this.width);
      };
      handle.ondblclick = () => { this.resize(0); ui.write('inspectorWidth', null); };
      handle.onkeydown = e => {
        const origin = $('dock').getBoundingClientRect().width;
        const delta = e.shiftKey ? 48 : 12;
        const move = { ArrowRight: origin - delta, ArrowLeft: origin + delta, Home: 0, End: innerWidth };
        if (!Object.hasOwn(move, e.key)) return;
        e.preventDefault();
        this.resize(move[e.key]);
        ui.write('inspectorWidth', this.width);
      };
      window.addEventListener('resize', () => this.resize());
      this.resize();
    }

    resize(width) {
      const min = 324, max = Math.max(min, Math.min(660, innerWidth - 560));
      const clamp = n => Math.round(Math.min(max, Math.max(min, n)));
      if (width !== undefined) this.width = width === 0 ? 0 : clamp(width);
      const value = clamp(this.width || Math.min(476, Math.max(352, innerWidth * .306)));
      $('review').style.setProperty('--panel', value + 'px');
      for (const [key, v] of Object.entries({ min, max, now: value })) $('splitter').setAttribute('aria-value' + key, v);
    }

    reflow() {
      this.render(false, this.open ?? this.last);
      if (this.open != null) this.reveal();
    }

    refreshWindow() { this.plane.paint(); }

    start(result, example, preferred, imported) {
      this.result = result;
      this.example = example;
      this.imported = imported;
      this.paired = false;
      this.query = { group: 'all', search: '', sort: '', dir: 1 };
      this.page = 0;
      this.choice = 0;
      this.back = null;
      this.folded.clear();
      $('scroller').scrollTop = 0;
      $('dock').scrollTop = 0;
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
      $('all-group').title = t('perResult');
      const totals = { unmatched: counts.missing, added: counts.added, matched: counts.matched };
      $('filters').classList.toggle('large', Math.max(...Object.values(totals)) >= 100);
      $('filters').replaceChildren(...Object.entries(totals).map(([name, count]) => {
        const btn = button('metric ' + name, '', null, () => this.change({ group: this.query.group === name ? 'all' : name }));
        btn.dataset.group = name;
        const legend = node('span', 'legend');
        legend.append(t(name));
        btn.append(icon(name), legend, ' ', node('span', 'value', count));
        btn.title = t(name) + ' ' + count;
        if (!count) btn.classList.add('zero');
        return btn;
      }));
      for (const id of facets) {
        const values = id === 'seen' ? ['read', 'unread'] : [...new Set(this.rows.map(row => row[id]))].sort();
        $(id).replaceChildren(new Option(t('any'), ''), ...values.map(v => new Option(v === 'other' || id === 'seen' ? t(v) : v, v)));
        $(id).value = this.query[id] || '';
      }
      this.render();
    }

    reset(group = 'all', search = '') {
      $('filter').value = search;
      for (const id of facets) $(id).value = '';
      this.change({ group, platform: '', cpu: '', format: '', seen: '', search });
    }

    change(query) {
      Object.assign(this.query, query);
      this.page = 0;
      this.choice = 0;
      this.folded.clear();
      this.back = null;
      const sorting = Object.hasOwn(query, 'sort');
      if (!sorting) this.selected.clear();
      this.render(!sorting, sorting ? this.open : null);
      if (sorting) this.reveal();
    }

    paginate(step) {
      this.page += step;
      this.choice = 0;
      this.folded.clear();
      this.render(true);
      if (this.small.matches) $('inventory').scrollIntoView({ block: 'start' });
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

    render(first = false, keepId = null) {
      $('sort').value = this.query.sort + ':' + this.query.dir;
      $('order-label').textContent = this.query.sort ? $('sort').selectedOptions[0].textContent : t('orderShort');
      $('sort').parentNode.classList.toggle('active', !!this.query.sort);
      const flow = this.continuous;
      const groupBy = this.query.sort || !flow ? 'none' : $('group-by').value;
      $('review').classList.toggle('flow', flow);
      $('review').classList.toggle('linear', !flow);
      $('group-by').disabled = !flow || !!this.query.sort;
      $('group-by').title = this.query.sort ? t('sorted') : '';
      $('page-size').options[0].textContent = flow ? t('scroll') : t('autoPage');
      $('layout-toggle').setAttribute('aria-pressed', String(this.linear));
      label($('layout-toggle'), t(this.linear ? 'mapView' : 'listView'));
      const height = Number($('pitch').value);
      $('plane').style.setProperty('--pitch', height + 'px');
      const raw = inventory.filtered(this.rows, this.query)
        .filter(row => !this.query.seen || (this.query.seen === 'read') === this.seen.has(row.id));
      // The inspector and shortcuts follow the same group order as the canvas.
      const matches = this.matches = groupBy === 'none' ? raw :
        window.LensLayout.arrange(raw, { groupBy, height }).routes.map(r => r.row);
      this.changes = matches.filter(row => row.status !== 'matched');
      const pageSize = this.limit;
      if (keepId !== null) {
        const index = matches.findIndex(row => row.id === keepId);
        this.page = Math.floor(Math.max(0, index) / pageSize);
      }
      this.page = Math.max(0, Math.min(this.page, Math.ceil(matches.length / pageSize) - 1));
      const offset = this.offset = this.page * pageSize;
      this.shown = matches.slice(offset, offset + pageSize);
      for (const tab of $$('[data-group]')) tab.setAttribute('aria-pressed', String(tab.dataset.group === this.query.group));
      $('chips').replaceChildren();
      for (const id of facets) {
        if (!this.query[id]) continue;
        const chip = button('chip', '', null, () => {
          $(id).value = '';
          this.change({ [id]: '' });
          $('refine').focus();
        });
        chip.dataset.facet = id;
        chip.append(t(id === 'seen' ? 'reading' : id) + ' · ' + $(id).selectedOptions[0].textContent, icon('close'));
        $('chips').append(chip);
      }
      $('chips').hidden = !$('chips').childElementCount;
      $('refine').classList.toggle('active', facets.some(key => this.query[key]));
      const paged = Number($('page-size').value) || !flow;
      $('count').textContent = paged ? t('range', matches.length ? offset + 1 : 0, offset + this.shown.length, matches.length) :
        matches.length === this.rows.length ? t('rows', matches.length) : t('subset', matches.length, this.rows.length);
      label($('select-page'), t(paged ? 'selectPage' : 'selectFiltered'));
      $('next').hidden = $('prev').hidden = !paged;
      $('next').disabled = offset + this.shown.length >= matches.length;
      $('prev').disabled = this.page === 0;
      $('no-files').hidden = !!this.shown.length;
      $('pair-view').disabled = !this.shown.length;
      $('read-count').textContent = t('progressRead', this.seen.size, this.rows.length);
      $('read-count').title = t('sessionOnly');
      const scroller = $('scroller');
      const scroll = first ? 0 : scroller.scrollTop;
      const preceding = matches.slice(0, offset);
      const offsetA = preceding.filter(row => row.name).length;
      const offsetB = new Set(preceding.filter(row => row.present).map(row => row.expected)).size;
      const model = flow ? window.LensLayout.arrange(this.shown,
        { groupBy, height, offsetA, offsetB, folded: this.folded, priority: !this.query.sort }) : null;
      $('unfold').hidden = !model?.bands.some(group => group.folded);
      $('dock').append($('inspector'));
      this.plane.reset(model);
      if (!flow) $('names').replaceChildren(...this.shown.map((row, index) => this.makeRow(row, offset + index)));
      scroller.scrollTop = scroll;
      const current = !first && this.shown.find(row => row.id === this.open);
      const start = current || (model ? model.routes[0]?.row : this.shown[0]);
      if (start && !this.paired) this.expand(start, current ? this.choice : 0);
      else this.collapse(false);
      this.updateSelection();
    }

    makeTick(row, index, prefix = '') {
      const tick = node('label', 'tick');
      const box = node('input');
      box.type = 'checkbox';
      box.value = String(row.id);
      box.checked = this.selected.has(row.id);
      label(box, t('selectOne', row.name || row.expected));
      box.addEventListener('change', () => {
        this.selected[box.checked ? 'add' : 'delete'](row.id);
        this.updateSelection();
      });
      const indexLabel = node('span', 'number', prefix + String(index + 1).padStart(2, '0'));
      indexLabel.setAttribute('aria-hidden', 'true');
      tick.append(indexLabel, box);
      return tick;
    }

    makeRow(row, index) {
      const item = node('li', 'asset-row ' + row.status);
      item.id = 'file-' + row.id;
      const tick = this.makeTick(row, index);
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
      item.append(tick, toggle);
      return item;
    }

    markRow(item, id) {
      const active = id === this.open;
      item.classList.toggle('open', active);
      item.classList.toggle('selected', this.selected.has(id));
      item.classList.toggle('viewed', this.seen.has(id));
      for (const btn of item.querySelectorAll('.expand,.receiver')) {
        btn.setAttribute('aria-expanded', String(active));
        if (active) btn.setAttribute('aria-controls', 'inspector');
        else btn.removeAttribute('aria-controls');
      }
    }

    dock() {
      $('next-change').disabled = !this.changes.length || (this.changes.length === 1 && this.changes[0].id === this.open);
      const inline = this.small.matches && this.open != null;
      const host = inline ? $('file-' + this.open) : $('dock');
      if (host && $('inspector').parentElement !== host) host.append($('inspector'));
      $('columns').hidden = this.continuous || this.small.matches || !this.shown.length;
      $('inspector').hidden = this.open == null;
      $('review').classList.toggle('paired', this.open == null);
      $('pair-view').setAttribute('aria-pressed', String(this.open == null));
      label($('pair-view'), t(this.open == null ? 'withInspector' : 'pairView'));
      if (this.continuous) this.plane.paint();
      else for (const r of this.shown) this.markRow($('file-' + r.id), r.id);
    }

    collapse(explicit = true) {
      if (explicit && this.open == null) return false;
      if (explicit) {
        this.paired = true;
        if ($('inspector').contains(document.activeElement)) this.focusFile();
      }
      this.candidate = this.open = null;
      this.dock();
      for (const id of ['verdict', 'expanded-file']) {
        $(id).hidden = true;
        $(id).replaceChildren();
      }
      return true;
    }

    expand(row, choice = 0) {
      const different = this.open !== row.id;
      if (different) $('dock').scrollTop = 0;
      if (this.back && this.back.target !== row.id) this.back = null;
      this.last = this.open = row.id;
      this.paired = false;
      this.choice = choice;
      const index = this.matches.indexOf(row);
      const isPin = this.result.selection?.name === row.name;
      const selected = row.status === 'added' ? null : isPin ? this.result : window.ReleaseLens.select(this.result, row.name);
      this.candidate = selected?.candidates[choice] || null;
      $('position').textContent = (index + 1) + ' / ' + this.matches.length;
      label($('position'), $('position').textContent + ' · ' + t('jump'));
      $('file-prev').disabled = index < 1;
      $('file-next').disabled = index === this.matches.length - 1;
      this.dock();
      const panel = $(isPin ? 'verdict' : 'expanded-file');
      const spare = $(isPin ? 'expanded-file' : 'verdict');
      spare.hidden = true;
      spare.replaceChildren();
      panel.hidden = false;
      const candidateRow = this.candidate && this.rows.find(r => r.status === 'added' && r.expected === this.candidate);
      panel.replaceChildren(inspector.detail({
        result: this.result, selected, row, example: this.example, imported: this.imported, choice,
        onInspect: isPin ? null : this.onInspect, seen: this.seen.has(row.id), onRead: () => this.toggleRead(),
        onCandidate: candidateRow ? () => {
          const back = { row, choice, target: candidateRow.id, restoreFilters: !this.matches.includes(candidateRow),
            query: { ...this.query }, selected: new Set(this.selected),
            folded: new Set(this.folded), scrollTop: $('scroller').scrollTop, page: this.page };
          this.locate(candidateRow, true, back);
        } : null,
        onBack: this.back ? () => this.restoreSource() : null,
        onChoose: next => { this.expand(row, next); this.reveal(); panel.querySelector('.candidate-choice').focus(); },
      }));
      $('item-announcement').textContent = [row.name || row.expected, panel.querySelector('.detail-title').textContent,
        $('position').textContent].join(' · ');
    }

    restoreSource() {
      const previous = this.back;
      if (!previous) return;
      this.back = null;
      if (previous.restoreFilters) {
        this.query = previous.query;
        this.selected = previous.selected;
        this.folded = previous.folded;
        this.page = previous.page;
        this.draw();
        $('scroller').scrollTop = previous.scrollTop;
      }
      this.locate(previous.row, true, null, previous.choice);
    }

    toggleRead() {
      if (this.open == null) return;
      const focused = $('inspector').contains(document.activeElement);
      const old = this.open;
      this.seen[this.seen.has(old) ? 'delete' : 'add'](old);
      if (this.query.seen) this.selected.delete(old);
      this.render();
      if (!this.shown.length) return $('reset-search').focus();
      if (this.query.seen) this.reveal();
      if (focused) $('inspector').querySelector('.read-state').focus({ preventScroll: true });
      else this.focusFile();
    }

    focusInspector() {
      $('inspection-title').focus();
    }

    focusFile() {
      const current = () => $('file-' + this.open)?.querySelector('.expand');
      if (this.open != null && !current()) this.reveal();
      (current() || $('names').querySelector('.expand,.fold') || $('scroller')).focus({ preventScroll: true });
    }

    reveal() {
      if (this.open == null) return;
      if (this.continuous) {
        const model = this.plane.model;
        return this.plane.reveal(model.byId.get(this.open), this.candidate);
      }
      const row = $('file-' + this.open);
      if (!row) return;
      const rect = row.querySelector('.expand').getBoundingClientRect();
      if (this.small.matches) {
        if (rect.top > innerHeight * 0.3 || rect.top < 0) row.scrollIntoView({ block: 'start' });
      } else row.scrollIntoView({ block: 'nearest' });
    }

    jump() {
      const row = this.matches.find(row => row.id === this.open);
      if (row) this.locate(row, true, this.back, this.choice);
    }

    locate(row, focus = true, back = null, choice = 0) {
      if (!row) return;
      if (!this.matches.includes(row)) this.reset();
      const next = this.matches.indexOf(row);
      if (next < 0) return;
      this.paired = false;
      this.back = back;
      const group = this.plane.model?.bands.find(b => b.folded && b.rows.includes(row));
      const folded = group && this.folded.delete(group.key);
      if (!this.shown.includes(row) || folded) {
        this.page = Math.floor(next / this.limit);
        this.choice = choice;
        this.open = row.id;
        $('dock').scrollTop = 0;
        this.render();
      } else this.expand(row, choice);
      if (focus) {
        this.reveal();
        this.focusFile();
      }
    }

    changeFile(dir) {
      const index = this.matches.findIndex(row => row.id === this.open);
      if (!this.changes.length) return;
      const n = this.matches.length;
      const start = index < 0 && dir < 0 ? 0 : index;
      for (let i = 1; i <= n; i++) {
        const row = this.matches[(start + dir * i + n) % n];
        if (row.status !== 'matched') return this.locate(row);
      }
    }

    step(dir) {
      if (!this.matches.length) return;
      const cur = this.matches.findIndex(row => this.open === row.id);
      const next = cur < 0 ? this.offset : Math.max(0, Math.min(this.matches.length - 1, cur + dir));
      this.locate(this.matches[next]);
    }
  }
  return Table;
})();
