// Re-evaluate imported inventories. Never render an imported verdict, hyperlink or command.
(function (root, build) {
  if (typeof module === 'object' && module.exports) module.exports = build(require('./engine.js'), require('./checks.js'));
  else root.LensArtifacts = build(root.ReleaseLens, root.LensChecks);
})(globalThis, function (engine, checks) {
  'use strict';
  const invalid = () => { throw new engine.CheckError('INVALID_REPORT'); };
  const maxSize = 16 * 1024 * 1024;

  function release(raw, files) {
    if (files.length > 2000 || raw.count !== files.length || new Set(files).size !== files.length) invalid();
    const info = Object.create(null);
    for (const file of files) {
      engine.filename(file);
      const meta = raw.info && Object.hasOwn(raw.info, file) ? raw.info[file] : null;
      if (!meta) continue;
      info[file] = {
        size: Number.isSafeInteger(meta.size) && meta.size >= 0 ? meta.size : null,
        digest: typeof meta.digest === 'string' && /^sha256:[a-f0-9]{64}$/i.test(meta.digest) ? meta.digest : null,
      };
    }
    const publishedAt = typeof raw.publishedAt === 'string' && Number.isFinite(Date.parse(raw.publishedAt))
      ? new Date(raw.publishedAt).toISOString() : null;
    return { tag: engine.tag(raw.tag), prerelease: raw.prerelease === true, files, info, publishedAt };
  }

  function restore(raw) {
    if (!raw || typeof raw.repo !== 'string' || !Array.isArray(raw.rows) || !Array.isArray(raw.added) ||
        raw.rows.length > 2000 || raw.added.length > 2000) invalid();
    const projected = new Set();
    const source = raw.rows.map(row => {
      if (typeof row.present !== 'boolean') invalid();
      if (row.present) projected.add(engine.filename(row.expected));
      return engine.filename(row.name);
    });
    const before = release(raw.before, source);
    const after = release(raw.after, [...projected, ...raw.added]);
    const repo = engine.repository(raw.repo);
    const mode = raw.mode;
    if (mode !== 'release' && mode !== 'asset') invalid();
    const query = { repo, mode, from: before.tag, to: after.tag };
    if (mode === 'asset') query.file = engine.filename(raw.selection.name);
    return engine.compare(query, before, after);
  }

  function read(text) {
    try {
      if (typeof text !== 'string' || text.length > maxSize) invalid();
      const raw = JSON.parse(text);
      if (!Array.isArray(raw?.items)) return { result: restore(raw) };
      if (raw.items.length > checks.limit || !raw.items.length) invalid();
      const items = raw.items.map(item => {
        if (!item.result) {
          const input = checks.clean(item.input);
          return { input, error: { code: 'INCOMPLETE_REPORT' } };
        }
        const result = restore(item.result);
        return { input: checks.pinned(result), result };
      });
      const errors = items.filter(item => item.error).length;
      const unmatched = items.filter(item => item.result && checks.problem(item.result)).length;
      return { batch: { total: items.length, errors, unmatched, passed: items.length - errors - unmatched, items } };
    } catch { invalid(); }
  }

  function snippets(result) {
    const params = checks.pinned(result);
    const shell = value => "'" + value.replaceAll("'", "'\"'\"'") + "'";
    const yaml = value => "'" + value.replaceAll("'", "''") + "'";
    const args = params.mode === 'asset'
      ? ['check', shell(params.url)]
      : ['diff', shell(params.repo), '--from=' + shell(params.from), '--fail-on-missing'];
    const cli = ['node bin/releaselens.js', ...args, '--to=' + shell(params.to)].join(' ');
    // Avoid producing workflow expressions from pasted tag text.
    if (Object.values(params).some(value => value.includes('$' + '{{'))) return { cli, workflow: null };
    const fields = params.mode === 'asset' ? ['    url: ' + yaml(params.url)] :
      ['    repository: ' + yaml(params.repo), '    from: ' + yaml(params.from)];
    const workflow = [
      '- name: Check release filenames',
      '  uses: Lance-Gan/ReleaseLens@v0.3.0',
      '  with:',
      ...fields,
      '    to: ' + yaml(params.to),
      '    token: ' + '$' + '{{ github.token }}',
    ].join('\n');
    return { cli, workflow };
  }
  return Object.freeze({ read, maxSize, snippets });
});
