'use strict';
/** @typedef {import('../../types/model').Route} Route */
/** @typedef {ReturnType<typeof LensLayout.arrange>} InventoryLayout */
const ReleaseMap = (() => {
  const { $, t } = window.LensUI;
  /** @param {string} tag @param {Record<string, string | number>} attrs */
  const svg = (tag, attrs) => {
    const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [name, value] of Object.entries(attrs)) el.setAttribute(name, String(value));
    return el;
  };

  /** @param {number} x @param {number} y @param {number} end @param {number} last */
  function curve(x, y, end, last) {
    const bend = (end - x) * .55;
    return 'M' + x + ' ' + y + 'C' + (x + bend) + ' ' + y + ' ' + (end - bend) + ' ' + last + ' ' + end + ' ' + last;
  }

  // Only the file comparison can issue a solid path. A shared endpoint
  // has many paths but one button and one count on the receiving side.
  /** @param {Route} route @param {number} width */
  function path({ row, left, right }, width) {
    const edge = 7, end = width - edge, mark = Math.min(width * .24, 30);
    const group = svg('g', { class: 'trace ' + row.status, 'data-id': row.id });
    const line = left === null ? 'M' + end + ' ' + right + 'H' + (width - mark) :
      right === null ? 'M' + edge + ' ' + left + 'H' + mark : curve(edge, left, end, right);
    group.append(svg('path', { class: 'hit', d: line }), svg('path', { class: 'wire', d: line }));
    if (left !== null) group.append(svg('circle', { cx: edge, cy: left, r: 2.7 }));
    if (right !== null) group.append(svg('circle', { cx: end, cy: right, r: 2.7 }));
    if (left === null || right === null) {
      const x = left === null ? width - mark : mark;
      group.append(svg('path', { class: 'terminal',
        transform: 'translate(' + x + ' ' + (left ?? right) + ') rotate(' + (left === null ? 0 : 45) + ')',
        d: 'M-4 0H4M0 -4V4' }));
    }
    return group;
  }

  // This overlay is deliberately separate from the set of exact paths.
  /** @param {Route} source @param {Route} dest @param {number} width */
  function suggestion(source, dest, width) {
    const from = source.left, to = dest.right;
    if (from === null || to === null) return;
    const start = Math.min(width * .24, 30) + 7;
    const line = curve(start, from, width - start, to);
    const group = svg('g', { class: 'suggestion', 'data-id': source.row.id, 'data-to': dest.row.id });
    const badge = svg('text', { x: width / 2, y: (from + to) / 2 + 4, 'text-anchor': 'middle' });
    badge.textContent = '?';
    group.append(svg('path', { class: 'hit', d: line }), svg('path', { class: 'underlay', d: line }),
      svg('path', { class: 'possible', d: line }),
      svg('circle', { cx: width / 2, cy: (from + to) / 2, r: 9 }), badge);
    return group;
  }

  // Keep the entire name in the accessibility tree. The two inline spans
  // let CSS shorten only the stem on a small screen, even with CJK names.
  /** @param {string} side @param {string} name */
  function tipName(side, name) {
    const label = document.createElement('span');
    label.textContent = side + ' ';
    const code = document.createElement('code');
    const stem = document.createElement('span'), suffix = document.createElement('span');
    const chars = Array.from(name);
    stem.textContent = chars.slice(0, -16).join('');
    suffix.textContent = chars.slice(-16).join('');
    code.append(stem, suffix);
    return [label, code];
  }

  class MapView {
    /** @param {(row: Route['row']) => void} open @param {(r: Route) => void} reveal */
    constructor(open, reveal) {
      this.open = open;
      this.reveal = reveal;
      this.control = $('map');
      this.canvas = $('traces');
      this.cursor = $('map-cursor');
      this.layout = LensLayout.arrange([]);
      /** @type {number | null} */
      this.active = null;
      this.width = 0;
      /** @type {number | null} */
      this.hover = null;
      /** @type {number | null} */
      this.keyboard = null;
      /** @type {Map<number, SVGElement>} */
      this.paths = new Map();
      this.control.onkeydown = e => {
        if (e.altKey || e.ctrlKey || e.metaKey || !this.layout.routes.length) return;
        const routes = this.layout.routes;
        const index = this.layout.byId.get(this.keyboard ?? this.active ?? -1)?.index ?? -1;
        const dir = ['ArrowUp', 'ArrowLeft'].includes(e.key) ? -1 : 1;
        if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) {
          e.preventDefault();
          const next = e.key === 'Home' ? 0 : e.key === 'End' ? routes.length - 1 :
            Math.max(0, Math.min(routes.length - 1, index + dir));
          const route = routes[next];
          this.keyboard = route.row.id;
          this.reveal(route);
          this.pointAt(this.keyboard, true);
        } else if (e.key === 'Escape' && this.keyboard !== null) {
          e.preventDefault();
          this.clear();
        }
      };
      this.control.onblur = () => this.clear();
      this.control.onclick = e => {
        const id = e.detail === 0 ? this.keyboard ?? this.active : this.hit(e);
        const route = this.layout.byId.get(id ?? -1);
        if (route) { this.clear(); open(route.row); }
      };
      this.control.onpointermove = e => {
        if (e.pointerType === 'mouse') {
          const id = this.hit(e);
          if (id !== this.hover) this.pointAt(id, true);
        }
      };
      this.control.onpointerleave = () => this.pointAt(this.keyboard, true);
    }

    /** @param {MouseEvent} e */
    hit(e) {
      const group = e.target instanceof Element && e.target.closest('[data-id]');
      return group ? Number(group.getAttribute('data-id')) : null;
    }

    /** @param {InventoryLayout} layout */
    reset(layout) {
      this.clear();
      this.layout = layout;
      this.paths.clear();
      this.canvas.replaceChildren();
      this.control.hidden = !layout.routes.length;
      $('map-description').textContent = t('mapKeys');
    }

    clear() {
      this.keyboard = null;
      this.pointAt(null);
    }

    // Keep the SVG the size of the viewport, even with thousands of files.
    /** @param {Route[]} routes @param {number | null} active @param {string | null} candidate */
    draw(routes, active, candidate) {
      this.active = active;
      const scroll = $('scroller');
      const top = Math.max(0, Math.floor(scroll.scrollTop));
      const height = Math.min(this.layout.height - top, scroll.clientHeight);
      this.control.style.top = top + 'px';
      this.control.style.height = Math.max(0, height) + 'px';
      const width = this.control.clientWidth;
      if (!width || height < 1) return;
      this.canvas.setAttribute('viewBox', '0 ' + top + ' ' + width + ' ' + height);
      const overlay = this.canvas.querySelector('.suggestion');
      overlay?.remove();
      const visible = new Set(routes.map(route => route.row.id));
      if (this.width !== width) {
        this.paths.clear();
        this.canvas.replaceChildren();
        this.width = width;
      }
      for (const [id, el] of this.paths) if (!visible.has(id)) {
        el.remove();
        this.paths.delete(id);
      }
      for (const route of routes) {
        const id = route.row.id;
        let el = this.paths.get(id);
        if (!el) {
          el = path(route, width);
          this.paths.set(id, el);
          this.canvas.append(el);
        }
        el.classList.toggle('active', active === id);
        el.classList.toggle('highlight', this.hover === id);
      }
      const current = this.layout.byId.get(active ?? -1);
      const target = candidate ? this.layout.targets.get(candidate) : null;
      if (current && target && current.group === target.group) {
        const hint = suggestion(current, target, width);
        if (hint) this.canvas.append(hint);
      }
    }

    /** @param {number | null} id @param {boolean} [hint] */
    pointAt(id, hint = false) {
      if (this.hover !== null) {
        this.paths.get(this.hover)?.classList.remove('highlight');
        $('file-' + this.hover)?.classList.remove('highlight');
      }
      this.hover = id;
      const route = this.layout.byId.get(id ?? -1);
      this.cursor.hidden = !hint || !route;
      if (!route || id === null) return;
      this.paths.get(id)?.classList.add('highlight');
      $('file-' + id)?.classList.add('highlight');
      if (!hint) return;
      const { row, left, right } = route;
      const label = document.createElement('strong');
      label.textContent = t(row.status);
      this.cursor.replaceChildren(label,
        ...(row.name ? tipName('A', row.name) : []),
        ...(row.present ? tipName('B', row.expected) : []));
      const y = left ?? right ?? 0;
      const scroll = $('scroller');
      const bottom = scroll.scrollTop + scroll.clientHeight - this.cursor.offsetHeight;
      this.cursor.style.top = Math.max(scroll.scrollTop, y + 18 > bottom ? Math.min(y - this.cursor.offsetHeight - 14, bottom) : y + 18) + 'px';
    }
  }
  return MapView;
})();
window.LensMap = ReleaseMap;
