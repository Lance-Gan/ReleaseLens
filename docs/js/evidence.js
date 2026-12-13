// Literal name parts and the topology of a comparison. No DOM or I/O.
(function (root, build) {
  if (typeof module === 'object' && module.exports) module.exports = build(require('./engine.js'));
  else root.LensEvidence = build(root.ReleaseLens);
})(globalThis, /** @param {typeof import('./engine')} core */ function (core) {
  'use strict';
  /** @typedef {import('../../types/model').NamePart} NamePart */
  /** @typedef {import('../../types/model').Trace} Trace */
  /** @typedef {import('../../types/model').AssetRow} AssetRow */
  const word = /(?<![\p{L}\p{N}])(?:x86[_-]64|arm[_-]64)(?![\p{L}\p{N}])|[\p{L}\p{N}\p{M}]+|[^\p{L}\p{N}\p{M}]/giu;
  const architecture = /^(?:x86(?:[_-]?64)?|x64|amd64|aarch64|arm(?:[_-]?64|hf|el|v\d+\w*)?|i[3-6]86|ia32|riscv\d*\w*|ppc64\w*|s390x|universal\d*)$/i;
  const platform = /^(?:android|ios|windows|win(?:32|64)?|darwin|macos|osx|apple|linux|ubuntu|freebsd|debian|alpine)$/i;

  // A final dot-delimited CPU/OS label is still part of an extensionless binary name.
  /** @param {string} name */
  function extension(name) {
    const suffix = name.match(/\.(?:tar\.)?[a-z0-9]{1,12}$/i)?.[0];
    if (!suffix || architecture.test(suffix.slice(1)) || platform.test(suffix.slice(1)) || /^\.\d+$/.test(suffix)) return '';
    return suffix;
  }

  /** @param {string} name @param {string} tag */
  function tokens(name, tag) {
    /** @type {NamePart[]} */
    const out = [];
    const parts = core.versionTokens(name, tag);
    parts.forEach((part, index) => {
      if (!part) return;
      if (index % 2) {
        out.push({ text: part, type: 'version' });
        return;
      }
      const ext = index === parts.length - 1 && extension(part);
      for (const text of (ext ? part.slice(0, -ext.length) : part).match(word) || []) {
        const type = architecture.test(text) ? 'arch' : platform.test(text) ? 'os' :
          /^[^\p{L}\p{N}\p{M}]/u.test(text) ? 'separator' : 'stem';
        out.push({ text, type });
      }
      if (ext) out.push({ text: ext, type: 'extension' });
    });
    return out;
  }

  // A weighted common subsequence keeps unchanged islands visible between edits.
  // Input is bounded by the engine's 512 UTF-16 unit asset name limit. Only two
  // selected filenames enter this routine, never the whole release matrix.
  /** @param {NamePart[]} a @param {NamePart[]} b */
  function difference(a, b) {
    const width = b.length + 1;
    const score = new Uint16Array((a.length + 1) * width);
    /** @param {NamePart} token */
    const weight = token => token.type === 'separator' ? 1 : token.type === 'version' ? 8 : 4;
    for (let i = a.length - 1; i >= 0; --i) {
      for (let j = b.length - 1; j >= 0; --j) {
        const k = i * width + j;
        score[k] = a[i].text === b[j].text ? score[k + width + 1] + weight(a[i]) :
          Math.max(score[k + width], score[k + 1]);
      }
    }
    const left = a.map(token => ({ ...token, changed: true }));
    const right = b.map(token => ({ ...token, changed: true }));
    let i = 0, j = 0;
    while (i < a.length && j < b.length) {
      const k = i * width + j;
      if (a[i].text === b[j].text) {
        left[i++].changed = right[j++].changed = false;
      } else if (score[k + width] >= score[k + 1]) i++;
      else j++;
    }
    return [left, right];
  }

  /** @param {NamePart[]} parts */
  function architectureText(parts) {
    return [...new Set(parts.filter(p => p.type === 'arch').map(p => p.text))].join(' / ');
  }

  // Stable source and destination positions. Only confirmed name projections
  // acquire two endpoints. Multiple sources can terminate at one destination.
  /** @param {AssetRow[]} rows */
  function map(rows, limit = 48) {
    const lost = [], added = [];
    /** @type {Map<string, Extract<AssetRow, {status: 'matched'}>[]>} */
    const targets = new Map();
    for (const row of rows) {
      if (row.status === 'unmatched') lost.push(row);
      else if (row.status === 'added') added.push(row);
      else {
        const group = targets.get(row.expected);
        if (group) group.push(row);
        else targets.set(row.expected, [row]);
      }
    }
    const before = rows.length - added.length;
    const after = targets.size + added.length;
    const capacity = Math.max(2, Math.floor(limit));
    const dense = Math.max(before, after) > capacity;
    // Partition each axis before coalescing adjacent positions. Even a single
    // missing or added file keeps its own endpoint, clear of solid connections.
    /** @param {number} total @param {number} split */
    function axis(total, split) {
      const slots = Math.min(total, capacity);
      const cut = split === total ? slots : split === 0 ? 0 :
        Math.max(1, Math.min(slots - 1, Math.round(split * slots / total)));
      /** @param {number} k */
      return k => {
        const lane = k < split ? Math.floor(k * cut / split) :
          cut + Math.floor((k - split) * (slots - cut) / (total - split));
        return (lane + 0.5) / slots;
      };
    }
    const source = axis(before, lost.length), destination = axis(after, targets.size);
    /** @type {Map<string, Trace>} */
    const traces = new Map();
    /** @param {Trace} path */
    function trace(path) {
      const id = path.status + ':' + path.start + ':' + path.end;
      const group = traces.get(id);
      if (group) group.rows.push(...path.rows);
      else traces.set(id, path);
    }
    let i = 0, j = 0;
    for (const row of lost) trace({ status: row.status, start: source(i++), end: null, rows: [row] });
    for (const matches of targets.values()) {
      const target = destination(j++);
      for (const row of matches) trace({ status: row.status, start: source(i++), end: target, rows: [row] });
    }
    for (const row of added) trace({ status: row.status, start: null, end: destination(j++), rows: [row] });
    return { before, after, dense, traces: [...traces.values()] };
  }

  return Object.freeze({ extension, tokens, difference, architectureText, map });
});
