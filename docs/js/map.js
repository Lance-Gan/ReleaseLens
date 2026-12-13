'use strict';
// Top endpoints are source files. Bottom endpoints are actual targets.
// Candidate names are intentionally absent from the connectivity calculation.
/** @typedef {import('../../types/model').Trace} Trace */
/** @typedef {import('../../types/model').AssetRow} AssetRow */
const ReleaseMap = (() => {
  const { $, t } = window.LensUI;
  /** @param {string} tag @param {Record<string, string | number>} attrs */
  const svg = (tag, attrs) => {
    const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [name, value] of Object.entries(attrs)) el.setAttribute(name, String(value));
    return el;
  };

  /** @param {Trace} trace @param {number} width @param {number} index */
  function path(trace, width, index) {
    /** @param {number} n */
    const x = n => Math.round(10 + n * (width - 20)) + 0.5;
    const a = x(trace.start ?? 0), b = x(trace.end ?? 0);
    const bend = Math.abs(a - b) > 120 ? 27 : 20;
    const data = svg('g', { class: 'trace ' + trace.status, 'data-lane': index });
    const line = trace.start === null ? 'M' + b + ' 60V45' :
      trace.end === null ? 'M' + a + ' 10V25' : 'M' + a + ' 10 V' + bend + ' C' + a + ' 38 ' + b + ' 32 ' + b + ' ' + (70 - bend) + ' V60';
    /** @param {number} cx @param {number} cy */
    const dot = (cx, cy) => svg('circle', { cx, cy, r: 3.1 });
    data.append(svg('path', { d: line }));
    if (trace.start !== null) data.append(dot(a, 10));
    if (trace.end !== null) data.append(dot(b, 60));
    if (trace.start === null) data.append(svg('path', { class: 'stop', d: 'M' + b + ' 51v-7m-3.5 3.5h7' }));
    if (trace.end === null) data.append(svg('path', { class: 'stop', d: 'M' + (a - 3) + ' 19l6 6m-6 0 6-6' }));
    data.append(svg('path', { d: line, class: 'hit' }));
    return data;
  }

  return class ReleaseMap {
    /** @param {(row: AssetRow | null, status: Trace['status']) => void} open */
    constructor(open) {
      this.index = 0;
      this.model = window.LensEvidence.map([]);
      /** @type {number | null} */
      this.active = null;
      this.open = open;
      this.element = $('map');
      this.plot = $('traces');
      this.cursor = $('map-cursor');
      this.element.addEventListener('keydown', e => {
        if (e.key === 'Escape') {
          if (!this.cursor.hidden) { this.hide(); e.stopPropagation(); }
          return;
        }
        if (!['ArrowLeft', 'ArrowRight', 'End', 'Home'].includes(e.key)) return;
        e.preventDefault();
        const last = this.model.traces.length - 1;
        const step = e.key === 'ArrowLeft' ? -1 : 1;
        const next = e.key === 'Home' ? 0 : e.key === 'End' ? last : Math.max(0, Math.min(last, this.index + step));
        this.preview(next);
      });
      this.element.addEventListener('pointerover', e => {
        const hit = e.target instanceof Element ? e.target.closest('[data-lane]') : null;
        if (hit) this.preview(Number(hit.getAttribute('data-lane')));
        else if (e.pointerType === 'mouse') this.hide();
      });
      this.element.addEventListener('pointerleave', () => this.hide());
      this.element.addEventListener('blur', () => this.hide());
      this.element.addEventListener('focus', () => {
        if (this.element.matches(':focus-visible')) this.preview(this.index);
      });
      this.element.addEventListener('click', e => {
        const hit = e.target instanceof Element ? e.target.closest('[data-lane]') : null;
        if (!hit && e.detail > 0) return;
        const entry = this.model.traces[hit ? Number(hit.getAttribute('data-lane')) : this.index];
        this.hide();
        if (!entry) return;
        this.open(this.model.dense ? null : entry.rows[0], entry.status);
      });
      const observer = new ResizeObserver(() => {
        if (this.rows && this.width !== this.element.clientWidth) this.draw(this.rows, this.active);
      });
      observer.observe(this.element);
    }

    /** @param {AssetRow[]} rows @param {number | null} active */
    draw(rows, active) {
      this.rows = rows;
      const width = this.element.clientWidth;
      this.width = width;
      if (!width) return;
      this.hide();
      this.model = window.LensEvidence.map(rows, Math.min(60, Math.max(12, Math.floor(width / 11))));
      const { dense, traces } = this.model;
      this.plot.setAttribute('viewBox', '0 0 ' + width + ' 70');
      this.plot.classList.toggle('dense', dense);
      this.plot.replaceChildren(...traces.map((trace, index) => path(trace, width, index)));
      $('map-description').textContent = t(dense ? 'mapMerged' : 'mapKeys');
      this.highlight(active);
    }

    /** @param {number | null} id */
    highlight(id) {
      this.active = id;
      this.index = 0;
      this.model.traces.forEach(({ rows }, index) => {
        const on = rows.some(row => row.id === id);
        this.plot.children[index].classList.toggle('current', on);
        if (on) this.index = index;
      });
    }

    /** @param {number | null} id */
    pointAt(id) {
      this.plot.querySelector('.hovering')?.classList.remove('hovering');
      if (id === null) return;
      const index = this.model.traces.findIndex(trace => trace.rows.some(row => row.id === id));
      this.plot.children[index]?.classList.add('hovering');
    }

    hide() {
      document.querySelector('#names .traced')?.classList.remove('traced');
      this.cursor.hidden = true;
      this.cursor.textContent = '';
      this.plot.querySelector('.hot')?.classList.remove('hot');
    }

    /** @param {number} index */
    preview(index) {
      this.hide();
      if (!this.model.traces[index]) return;
      this.index = index;
      const { rows, status } = this.model.traces[index];
      const row = rows[0];
      if (!this.model.dense) $('file-' + row.id)?.classList.add('traced');
      this.cursor.textContent = this.model.dense ? t('mapGroup', t(status), rows.length) :
        t(status) + ' · ' + (row.name || row.expected);
      this.cursor.hidden = false;
      this.plot.children[index].classList.add('hot');
    }
  };
})();

window.LensMap = ReleaseMap;
