'use strict';
// Logical rows can have buttons at two different ordinates. Reconcile the
// window by id to preserve the focused button and its checkbox while scrolling.
window.LensPlane = (() => {
  const { $, t, node, icon, button, bytes } = window.LensUI;
  const { filename } = window.LensInspector;
  const { tokens } = window.LensEvidence;
  const layout = window.LensLayout;
  const viewport = $('scroller');

  // Keep a distinguishing suffix intact when a column shrinks. The DOM
  // retains every character, including version and separator tokens.
  function compactName(value, tag) {
    const parts = tokens(value, tag);
    const code = filename(parts);
    let split = parts.length;
    let width = 0;
    while (split > 1) {
      const part = parts[split - 1];
      if (width && width + part.text.length > 16) break;
      width += part.text.length;
      split--;
      if (part.type === 'arch' || width >= 12) break;
    }
    if (split === parts.length) return code;
    const head = node('span', 'stem'), tail = node('span', 'suffix');
    [...code.children].forEach((el, i) => (i < split ? head : tail).append(el));
    code.replaceChildren(head, tail);
    return code;
  }

  class Plane {
    constructor(table) {
      this.table = table;
      this.map = new window.LensMap(row => table.locate(row), route => this.reveal(route));
      this.nodes = new Map();
      let frame = 0;
      const redraw = () => {
        if (!this.model || frame) return;
        frame = requestAnimationFrame(() => { frame = 0; this.paint(); });
      };
      viewport.addEventListener('scroll', redraw, { passive: true });
      new ResizeObserver(redraw).observe(viewport);
      $('names').addEventListener('focusout', redraw);
    }

    reset(model) {
      this.model = model;
      this.nodes.clear();
      $('names').replaceChildren();
      $('plane').style.height = model ? model.height + 'px' : '';
      this.map.reset(model || layout.arrange([]));
    }

    // Keep neighbouring files in the DOM for Tab, including the node that
    // owns keyboard focus if the user scrolls away from it with a trackpad.
    paint() {
      if (!this.model || !viewport.clientHeight) return;
      const { routes, bands } = this.model.routes.length + this.model.bands.length < 60 ?
        this.model : layout.windowed(this.model, viewport.scrollTop, viewport.clientHeight);
      const desired = new Map();
      if (this.model.header) {
        for (const band of bands) desired.set(band.key, band);
      }
      for (const route of routes) desired.set(route.row.id, route);
      const list = $('names');
      for (const [key, el] of this.nodes) {
        if (!desired.has(key) && !el.contains(document.activeElement)) {
          el.remove();
          this.nodes.delete(key);
        }
      }
      const wanted = [...desired].sort(([, a], [, b]) =>
        (a.top ?? a.group.top) - (b.top ?? b.group.top) || (a.index ?? -1) - (b.index ?? -1));
      let before = null;
      for (const [key, item] of wanted.reverse()) {
        let el = this.nodes.get(key);
        if (!el) {
          el = item.row ? this.file(item) : this.band(item);
          list.insertBefore(el, before);
          this.nodes.set(key, el);
        }
        before = el;
      }
      this.highlight(routes);
    }

    highlight(routes) {
      const { open, candidate } = this.table;
      const active = this.model.byId.get(open);
      const dest = candidate && this.model.targets.get(candidate);
      for (const [id, el] of this.nodes) {
        if (typeof id !== 'number') continue;
        this.table.markRow(el, id);
        el.classList.toggle('candidate-end', id === dest?.row.id);
        el.classList.toggle('shared-end', !!active && active.right !== null &&
          active.shared > 1 && this.model.byId.get(id).right === active.right);
      }
      this.map.draw(routes, open, candidate);
    }

    band(group) {
      const { key, title, top, folded, count, platform } = group;
      const item = node('li', 'band');
      item.style.top = top + 'px';
      item.style.height = this.model.header + 'px';
      const toggle = button('fold', '', folded ? 'forward' : 'down', () => {
        const offset = top - viewport.scrollTop;
        this.table.folded[folded ? 'delete' : 'add'](key);
        this.table.render();
        const next = this.model.bands.find(b => b.key === key);
        viewport.scrollTop = next.top - offset;
        this.paint();
        this.nodes.get(key)?.querySelector('button').focus({ preventScroll: true });
      });
      toggle.setAttribute('aria-expanded', String(!folded));
      const name = title === 'other' ? t('other') : title;
      const quantity = node('span', 'pair-count', count.before + '  →  ' + count.after);
      toggle.append(node('strong', '', name));
      if (platform && platform !== 'other') toggle.append(node('span', 'platform', platform));
      toggle.append(quantity);
      if (count.missing || count.added) {
        const delta = node('span', 'group-delta');
        if (count.missing) delta.append(node('span', 'unmatched', '−' + count.missing));
        if (count.added) delta.append(node('span', 'added', '+' + count.added));
        toggle.append(delta);
      }
      const description = [name, platform === 'other' ? '' : platform, t('filePair', count.before, count.after),
        t('groupHint', count.missing, count.added)].filter(Boolean).join(' · ');
      toggle.title = description;
      toggle.append(node('span', 'sr-only', ' · ' + description));
      item.append(toggle);
      return item;
    }

    file(route) {
      const table = this.table;
      const { row, index, left, right, ownsRight, shared } = route;
      const item = node('li', 'asset-row ' + row.status);
      item.id = 'file-' + row.id;
      item.setAttribute('aria-posinset', index + 1);
      item.setAttribute('aria-setsize', this.model.routes.length);
      const at = (el, y) => {
        el.style.top = (y - this.model.pitch / 2) + 'px';
        item.append(el);
      };
      const no = route.sourceNo ?? route.targetNo;
      const tick = table.makeTick(row, no - 1, left === null ? 'B' : 'A');
      at(tick, left ?? right);
      const endpoint = (before, primary) => {
        const value = before ? row.name : row.expected;
        const side = before ? 'before' : 'after';
        const details = before ? row.before : row.after;
        const tag = table.result[side].tag;
        const btn = button('end ' + (primary ? 'expand ' : 'receiver ') + side, '', null, () => {
          if (table.open !== row.id) table.expand(row);
          this.reveal(route, table.candidate, before ? left : right);
        });
        const file = compactName(value, tag);
        const name = node('span', 'filename');
        name.append(file);
        const measure = node('span', 'weight', Number.isFinite(details.size) ? bytes(details.size) : '');
        const view = node('span', 'view-mark');
        view.append(icon('check'));
        if (!before && shared > 1) btn.append(node('span', 'fan', '×' + shared));
        btn.append(name, measure, view);
        if (!primary) {
          const ordinal = node('span', 'number', 'B' + String(route.targetNo).padStart(2, '0'));
          ordinal.setAttribute('aria-hidden', 'true');
          btn.append(ordinal);
        }
        const title = [t(before ? 'base' : 'actual'), value, t(row.status),
          shared > 1 ? t('sharedTarget', shared) : '', Number.isFinite(details.size) ? details.size + ' B' : '']
          .filter(Boolean).join(' · ');
        btn.title = title;
        btn.prepend(node('span', 'sr-only', t('inspect') + ' · ' + t(before ? 'base' : 'actual') + ' '));
        btn.append(node('span', 'sr-only', ' · ' + t(row.status) + (table.seen.has(row.id) ? ' · ' + t('read') : '')));
        btn.onpointerenter = e => { if (e.pointerType === 'mouse') this.map.pointAt(row.id); };
        btn.onpointerleave = () => this.map.pointAt(null);
        btn.onfocus = () => this.map.pointAt(row.id);
        btn.onblur = () => this.map.pointAt(null);
        at(btn, before ? left : right);
      };
      if (left !== null) endpoint(true, true);
      if (ownsRight) endpoint(false, left === null);
      return item;
    }

    reveal(route, candidate, clicked) {
      if (!route) return;
      const gap = this.model.pitch / 2;
      const y = route.left ?? route.right;
      const other = route.right ?? this.model.targets.get(candidate)?.right ?? y;
      let first = Math.min(y, other) - gap, last = Math.max(y, other) + gap;
      if (last - first > viewport.clientHeight) {
        first = (clicked ?? y) - gap;
        last = (clicked ?? y) + gap;
      }
      if (first < viewport.scrollTop) viewport.scrollTop = first;
      else if (last > viewport.scrollTop + viewport.clientHeight) viewport.scrollTop = last - viewport.clientHeight;
      this.paint();
    }
  }

  return Plane;
})();
