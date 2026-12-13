// Shared manifest format and execution for the web app, CLI and GitHub Action.
(function (root, build) {
  if (typeof module === 'object' && module.exports) module.exports = build(require('./engine.js'), require('./github.js'));
  else root.LensChecks = build(root.ReleaseLens, root.LensGitHub);
})(globalThis, function (engine, github) {
  'use strict';
  const { CheckError } = engine;
  const limit = 25;

  function clean(input) {
    const q = engine.normalize(input);
    return q.mode === 'asset'
      ? { mode: q.mode, url: engine.assetURL(q.repo, q.from, q.file), to: q.to }
      : q;
  }

  function pinned(result) {
    const { repo, before, after, selection } = result;
    return selection
      ? { mode: 'asset', url: engine.assetURL(repo, before.tag, selection.name), to: after.tag }
      : { mode: 'release', repo, from: before.tag, to: after.tag };
  }

  function parseLine(line) {
    const words = line.split(/\s+/);
    if (words[0].includes('/releases/')) {
      if (words.length > 2) throw new CheckError('INVALID_MANIFEST');
      return { mode: 'asset', url: words[0], to: words[1] };
    }
    if (words.length < 2 || words.length > 3) throw new CheckError('INVALID_MANIFEST');
    return { mode: 'release', repo: words[0], from: words[1], to: words[2] };
  }

  function parse(text) {
    if (typeof text !== 'string' || text.length > 65536) throw new CheckError('INVALID_MANIFEST');
    const src = text.trim();
    const json = src.startsWith('[');
    let lines;
    try { lines = json ? JSON.parse(src) : text.split(/\r\n?|\n/).map(s => s.trim()); }
    catch { throw new CheckError('INVALID_MANIFEST'); }
    const items = [];
    lines.forEach((row, index) => {
      if (!json && (!row || row.startsWith('#'))) return;
      if (items.length === limit) throw new CheckError('BATCH_LIMIT');
      try { items.push(clean(json ? row : parseLine(row))); }
      catch (error) {
        const failure = new CheckError(error.code || 'INVALID_MANIFEST');
        failure.line = index + 1;
        throw failure;
      }
    });
    if (!items.length) throw new CheckError('INVALID_MANIFEST');
    return items;
  }

  function problem(result) {
    return result.selection ? !result.selection.present : result.counts.missing > 0;
  }

  // The cache lives for one batch. Never reuse a token, partial response or failure across batches.
  async function execute(list, { run = github.run, onProgress, ...options } = {}) {
    if (!Array.isArray(list) || !list.length || list.length > limit) throw new CheckError('BATCH_LIMIT');
    const inputs = list.map(clean);
    const releases = new Map();
    const loadRelease = async (repo, tag, opts, latest = false) => {
      const key = JSON.stringify([repo, tag, latest]);
      if (!releases.has(key)) releases.set(key, await github.release(repo, tag, opts, latest));
      return releases.get(key);
    };
    const items = [];
    let stopped = '';
    for (const input of inputs) {
      if (options.signal?.aborted) throw new CheckError('CANCELLED');
      try {
        if (stopped) throw new CheckError('SKIPPED', stopped);
        const result = await run(input, { ...options, loadRelease });
        items.push({ input, result });
      } catch (err) {
        if (options.signal?.aborted || err.code === 'CANCELLED') throw new CheckError('CANCELLED');
        if (['RATE_LIMIT', 'UNAUTHORIZED'].includes(err.code)) stopped = err.code;
        const error = err instanceof CheckError ? { code: err.code, detail: err.detail } : { code: 'NETWORK' };
        items.push({ input, error });
      }
      onProgress?.(items.length, inputs.length, items.at(-1));
    }
    const errors = items.filter(row => row.error).length;
    const unmatched = items.filter(row => row.result && problem(row.result)).length;
    return { total: items.length, passed: items.length - errors - unmatched, errors, unmatched, items };
  }

  return Object.freeze({ limit, clean, pinned, parse, problem, execute });
});
