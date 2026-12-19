'use strict';
// Commands are generated from the current work surface. A file search only
// reads the active inventory and never adds query text to browser history.
window.LensCommands = (() => {
  const { $, t, node, icon, closeMenus } = window.LensUI;
  const dialog = $('palette'), input = $('command-search'), list = $('actions');
  const mod = /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl';
  const keys = ['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', 'Home', 'End'];
  return class Commands {
    constructor(state, table, navigate, prepare) {
      Object.assign(this, { state, table, navigate, prepare });
      $('mod-key').textContent = mod + ' K';
      $('command').onclick = () => this.show();
      input.oninput = () => this.filter();
      input.onkeydown = e => {
        if (e.isComposing || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
        if (e.key === 'Enter') {
          e.preventDefault();
          this.run();
        } else if (keys.includes(e.key)) {
          e.preventDefault();
          const end = this.items.length - 1;
          const next = {
            ArrowDown: this.index === end ? 0 : this.index + 1,
            ArrowUp: this.index === 0 ? end : this.index - 1,
            PageDown: Math.min(end, this.index + 6), PageUp: Math.max(0, this.index - 6),
            Home: 0, End: end,
          };
          this.select(next[e.key]);
        }
      };
      dialog.addEventListener('close', () => {
        if (dialog.open) return;
        this.items = [];
        input.value = '';
        list.replaceChildren();
        input.removeAttribute('aria-activedescendant');
      });
    }

    show() {
      if (dialog.open) return;
      closeMenus(true);
      input.value = '';
      dialog.showModal();
      this.filter();
      input.focus();
    }

    options() {
      const { state, table, navigate } = this;
      const out = [];
      const add = (key, glyph, run, hint, aliases = '') =>
        out.push({ text: t(key), key, glyph, run, hint: hint || '', aliases });
      const focus = id => () => { $(id).focus(); $(id).select(); };
      const click = id => () => $(id).click();
      const shortcuts = $('single-keys').checked;
      if (state.page === 'compare') {
        if (state.mode === 'release') add('openRepo', 'repo', focus('repo'), '', 'repository github 仓库');
        else add('openURL', 'link', focus('url'));
        add('chooseTag', 'tag', focus('to'), '', 'tag');
        if (state.result) {
          add('focus', 'search', focus('filter'), shortcuts && '/');
          add('viewOptions', 'sliders', click('view-options'));
          if (!table.small.matches) add(table.linear ? 'mapView' : 'listView', 'list', click('layout-toggle'));
          if (table.matches.length) {
            add(table.open == null ? 'withInspector' : 'pairView', 'side', click('pair-view'));
            if (!$('next-change').disabled) add('nextChange', 'forward', () => table.changeFile(1), shortcuts && ']');
          }
          if (table.open != null) {
            add('jump', 'lens', () => table.jump());
            add('toInspector', 'side', () => table.focusInspector());
            add(table.seen.has(table.open) ? 'unmarkRead' : 'markRead', 'audit', () => table.toggleRead(), shortcuts && 'V');
          }
          add('clearFilters', 'filter', () => table.reset());
          if (!state.draft) {
            add('share', 'share-icon', click('share'));
            add('export', 'save', click('export'));
            add('integrate', 'prompt', click('integrate'), '', 'CI CLI actions workflow');
          }
        }
      }
      for (const [page, glyph] of [['compare', 'branch'], ['batch', 'batch'], ['saved', 'star'], ['history', 'clock']]) {
        if (page !== state.page) add(page, glyph, () => navigate(page));
      }
      add('openReport', 'open', click('open-report'));
      add('examples', 'layers', click('choose-demo'), '', 'demo 示例');
      const dark = document.documentElement.dataset.theme === 'dark';
      add(dark ? 'themeLight' : 'themeDark', dark ? 'sun' : 'moon', click('theme'), '', 'theme 主题');
      add('language', 'globe', click('language'));
      add('guide', 'question', click('help'), shortcuts && '?');
      return out;
    }

    filter() {
      const { state, table } = this;
      const words = input.value.toLowerCase().trim().split(/\s+/).filter(Boolean);
      const has = text => words.every(word => text.toLowerCase().includes(word));
      this.items = this.options().filter(item => has([item.text, item.aliases, item.key].join(' ')));
      if (state.page === 'compare' && state.result && words.length) {
        const rows = window.LensInventory.filtered(table.rows, { search: input.value });
        for (const row of rows.slice(0, 40)) {
          const text = row.name && has(row.name) ? row.name : row.expected;
          this.items.push({ text, file: true, hint: t(row.status), glyph: row.status, run: () => table.locate(row) });
        }
        if (rows.length > 40) {
          const search = input.value;
          this.items.push({ text: t('moreFiles'), glyph: 'search', hint: String(rows.length), run: () => {
            table.reset('all', search);
            $('filter').focus();
          } });
        }
      }
      // Accept one line of the same manifest syntax used by the CLI. This
      // action stages the inputs only. It never runs a check on paste.
      if (state.page === 'compare' && !state.task && input.value.includes('/') && !input.value.trimStart().startsWith('[')) {
        try {
          const batch = window.LensChecks.parse(input.value);
          if (batch.length === 1) {
            const [check] = batch;
            const { repo, from, to, file } = window.ReleaseLens.normalize(check);
            const label = [repo, from + ' → ' + to, file].filter(Boolean).join(' · ');
            this.items.push({ text: t('stageCheck') + ' · ' + label, glyph: file ? 'link' : 'branch',
              run: () => this.prepare(check) });
          }
        } catch { /* Incomplete queries and file searches are normal while typing. */ }
      }
      list.replaceChildren(...this.items.map((item, i) => {
        const el = node('div', item.file ? 'option file' : 'option');
        el.id = 'action-' + i;
        el.setAttribute('role', 'option');
        el.setAttribute('aria-selected', 'false');
        el.append(icon(item.glyph), node(item.file ? 'code' : 'span', '', item.text));
        if (item.hint) el.append(node(item.file ? 'small' : 'kbd', 'push', item.hint));
        el.onmousedown = e => { if (e.button === 0) e.preventDefault(); };
        el.onclick = () => this.run(i);
        return el;
      }));
      this.index = -1;
      $('command-empty').hidden = !!this.items.length;
      input.removeAttribute('aria-activedescendant');
      this.select(0);
    }

    select(index) {
      const option = list.children[index];
      if (!option) return;
      list.children[this.index]?.setAttribute('aria-selected', 'false');
      this.index = index;
      option.setAttribute('aria-selected', 'true');
      input.setAttribute('aria-activedescendant', option.id);
      option.scrollIntoView({ block: 'nearest' });
    }

    run(index = this.index) {
      const item = this.items[index];
      if (!item) return;
      dialog.close();
      item.run();
    }
  };
})();
