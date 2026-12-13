// Only request release metadata on api.github.com. Never follow external URLs or fetch a binary.
(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./engine.js'));
  else root.LensGitHub = factory(root.ReleaseLens);
})(globalThis, function (engine) {
  'use strict';
  const { CheckError } = engine;
  const api = 'https://api.github.com/repos/';
  const PAGE_SIZE = 100;
  const PAGE_LIMIT = 20;

  async function get(path, options) {
    const { fetcher = globalThis.fetch, token, signal, timeout = 18000 } = options;
    const controller = new AbortController();
    const cancel = () => controller.abort();
    const timer = setTimeout(cancel, timeout);
    if (signal?.aborted) controller.abort();
    signal?.addEventListener('abort', cancel, { once: true });
    try {
      const headers = { Accept: 'application/vnd.github+json' };
      if (token) headers.Authorization = 'Bearer ' + token;
      // Keep browser calls CORS-simple. CLI callers can use versioned API requests.
      if (typeof window === 'undefined') headers['X-GitHub-Api-Version'] = '2026-03-10';
      const response = await fetcher(api + path, {
        headers, method: 'GET', credentials: 'omit', referrerPolicy: 'no-referrer',
        redirect: 'error', signal: controller.signal,
      });
      if (response.status === 404) throw new CheckError('NOT_FOUND');
      if (response.status === 401) throw new CheckError('UNAUTHORIZED');
      if (response.status === 403 || response.status === 429) {
        if (response.status === 429 || response.headers.get('x-ratelimit-remaining') === '0' ||
            response.headers.get('retry-after')) {
          throw new CheckError('RATE_LIMIT', response.headers.get('x-ratelimit-reset') || '');
        }
        throw new CheckError('FORBIDDEN');
      }
      if (!response.ok) throw new CheckError('HTTP_ERROR', String(response.status));
      return await response.json();
    } catch (error) {
      if (error instanceof CheckError) throw error;
      if (signal?.aborted) throw new CheckError('CANCELLED');
      if (controller.signal.aborted) throw new CheckError('TIMEOUT');
      if (error instanceof SyntaxError) throw new CheckError('INVALID_RESPONSE');
      throw new CheckError('NETWORK');
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener('abort', cancel);
    }
  }

  async function getAllAssets(base, release, options) {
    if (release.assets.length < PAGE_SIZE) return release.assets;
    if (!Number.isSafeInteger(release.id) || release.id < 1) throw new CheckError('INVALID_RESPONSE');
    const all = [];
    for (let page = 1; page <= PAGE_LIMIT; page++) {
      const path = `${base}/${release.id}/assets?per_page=${PAGE_SIZE}&page=${page}`;
      const assets = await get(path, options);
      if (!Array.isArray(assets)) throw new CheckError('INVALID_RESPONSE');
      all.push(...assets);
      if (assets.length < PAGE_SIZE) {
        if (all.length < release.assets.length) throw new CheckError('INVALID_RESPONSE');
        return all;
      }
    }
    throw new CheckError('TOO_MANY_ASSETS');
  }

  async function release(project, version, options = {}, latest = false) {
    const repo = engine.repository(project);
    const base = repo + '/releases';
    const endpoint = latest ? 'latest' : 'tags/' + encodeURIComponent(engine.tag(version));
    let raw;
    try {
      raw = await get(base + '/' + endpoint, options);
    } catch (error) {
      if (error.code === 'NOT_FOUND') throw new CheckError('NOT_FOUND', repo + ' @ ' + version);
      throw error;
    }
    if (!raw || raw.draft || typeof raw.tag_name !== 'string' || !Array.isArray(raw.assets)) {
      throw new CheckError('INVALID_RESPONSE');
    }
    if (!latest && raw.tag_name !== version) throw new CheckError('WRONG_RELEASE');
    const assets = await getAllAssets(base, raw, options);
    const files = [];
    for (const item of assets) {
      if (item?.state === 'starter') throw new CheckError('IN_PROGRESS');
      if (item?.state !== 'uploaded' || !item?.name) throw new CheckError('INVALID_RESPONSE');
      files.push(engine.filename(item.name));
    }
    return { tag: engine.tag(raw.tag_name), prerelease: Boolean(raw.prerelease), files };
  }

  async function run(input, options = {}) {
    const query = engine.normalize(input);
    const before = await release(query.repo, query.from, options);
    if (query.file && !before.files.includes(query.file)) throw new CheckError('SOURCE_MISSING', query.file);
    const after = query.to === query.from && query.to !== 'latest' ? before :
      await release(query.repo, query.to, options, query.to === 'latest');
    return engine.compare(query, before, after);
  }

  return Object.freeze({ release, run });
});
