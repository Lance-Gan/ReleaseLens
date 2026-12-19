// Build a map out of two independent file inventories. The coordinates are
// centres in CSS pixels, so each side scrolls at the same speed as its paths.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.LensLayout = factory();
})(globalThis, function () {
  'use strict';
  /** @typedef {import('../../types/model').IndexRow} Row */
  /** @typedef {import('../../types/model').Route} Route */
  /** @typedef {import('../../types/model').Band} Band */

  // Keep parallel strands short on large releases. Loose ends in one block
  // cannot offset everything below them. Never split a shared destination.
  /** @param {Row[]} rows @param {number} cap @param {boolean} priority */
  function chunks(rows, cap, priority) {
    // On a complete inventory replacement, use both sides of each block.
    // A new name next to an absent one still has its own independent stop.
    if (priority && rows.length > cap) {
      const missing = rows.filter(row => row.status === 'unmatched');
      const added = rows.filter(row => row.status === 'added');
      const ordered = [];
      for (let i = 0; i < Math.max(missing.length, added.length); i++) {
        if (missing[i]) ordered.push(missing[i]);
        if (added[i]) ordered.push(added[i]);
      }
      rows = [...ordered, ...rows.filter(row => row.status === 'matched')];
    }
    /** @type {Map<string, Row[]>} */
    const exact = new Map();
    for (const row of rows) {
      if (row.status !== 'matched') continue;
      const previous = exact.get(row.expected);
      if (previous) previous.push(row);
      else exact.set(row.expected, [row]);
    }
    /** @type {Row[][]} */
    const parts = [];
    /** @type {Row[]} */
    let current = [];
    for (const row of rows) {
      const unit = row.status === 'matched' ? exact.get(row.expected) : [row];
      if (!unit || unit[0] !== row) continue;
      if (current.length && current.length + unit.length > cap) {
        parts.push(current);
        current = [];
      }
      current.push(...unit);
    }
    if (current.length) parts.push(current);
    return parts;
  }

  /** @param {Row[]} rows @param {import('../../types/model').LayoutOptions} [options] */
  function arrange(rows, options = {}) {
    const { groupBy = 'format', folded = new Set(), height = 38, priority = true, cap = 32 } = options;
    const header = groupBy === 'none' ? 0 : 32;
    /** @type {Map<string, Row[]>} */
    const groups = new Map();
    /** @type {Map<string, string>} */
    const assigned = new Map();
    for (const row of rows) {
      let key = groupBy === 'none' ? '' : row[groupBy];
      if (row.status === 'matched') {
        key = assigned.get(row.expected) ?? key;
        assigned.set(row.expected, key);
      }
      const group = groups.get(key);
      if (group) group.push(row);
      else groups.set(key, [row]);
    }
    /** @type {Band[]} */
    const bands = [];
    /** @type {Route[]} */
    const routes = [];
    /** @type {Map<number, Route>} */
    const byId = new Map();
    /** @type {Map<string, Route>} */
    const targets = new Map();
    let top = 0;
    let numberA = options.offsetA || 0, numberB = options.offsetB || 0;
    for (const [title, members] of groups) {
      const key = groupBy + '/' + title;
      const count = { before: 0, after: 0, missing: 0, added: 0 };
      const platforms = new Set(members.map(r => r.platform));
      /** @type {Band} */
      const band = {
        key, title, top, bottom: top, y: top + header, count, rows: members,
        platform: platforms.size === 1 && groupBy === 'format' ? members[0].platform : '',
        folded: header > 0 && folded.has(key),
      };
      bands.push(band);
      top += header;
      for (const part of chunks(members, Math.max(2, cap), priority)) {
        const left = part.filter(row => row.status !== 'added');
        const right = priority ? [...part.filter(r => r.status === 'matched'),
          ...part.filter(r => r.status === 'added')] : part.filter(r => r.status !== 'unmatched');
        const at = (/** @type {number} */ i) => top + (i + 0.5) * height;
        const from = new Map(left.map((r, i) => [r.id, i]));
        /** @type {Map<string, { pos: number; owner: Row; total: number }>} */
        const to = new Map();
        for (const row of right) {
          const target = to.get(row.expected);
          if (target) target.total++;
          else to.set(row.expected, { pos: to.size, owner: row, total: 1 });
        }
        count.before += left.length;
        count.after += to.size;
        count.missing += left.filter(r => r.status === 'unmatched').length;
        count.added += right.filter(r => r.status === 'added').length;
        const startA = numberA, startB = numberB;
        numberA += left.length;
        numberB += to.size;
        if (band.folded) continue;
        for (const row of part) {
          const target = row.present ? to.get(row.expected) : null;
          const source = from.get(row.id);
          const route = {
            row, group: band, index: routes.length,
            left: source === undefined ? null : at(source), right: target ? at(target.pos) : null,
            sourceNo: source === undefined ? null : startA + source + 1,
            targetNo: target ? startB + target.pos + 1 : null,
            ownsRight: target?.owner === row, shared: target?.total ?? 0,
          };
          routes.push(route);
          byId.set(row.id, route);
          if (route.ownsRight) targets.set(row.expected, route);
        }
        top += Math.max(left.length, to.size) * height;
      }
      band.bottom = top;
    }
    return { bands, routes, byId, targets, height: top, pitch: height, header };
  }

  // Window by paths, not just by endpoints. A line can enter a viewport
  // from above and leave below without either file being visible.
  /** @param {ReturnType<typeof arrange>} layout @param {number} start @param {number} size */
  function windowed(layout, start, size) {
    const low = start - layout.pitch * 5;
    const high = start + size + layout.pitch * 5;
    const bands = layout.bands.filter(g => g.y >= low && g.top <= high);
    const routes = layout.routes.filter(r => {
      const a = r.left ?? r.right ?? 0, b = r.right ?? a;
      return Math.max(a, b) >= low && Math.min(a, b) <= high;
    });
    return { bands, routes };
  }
  return Object.freeze({ arrange, windowed });
});
