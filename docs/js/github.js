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

  async function request(path, options) {
    const { fetcher = globalThis.fetch, token, signal, timeout = 18000 } = options;
    if (signal?.aborted) throw new CheckError('CANCELLED');
    const controller = new AbortController();
    const cancel = () => controller.abort();
    const timer = setTimeout(cancel, timeout);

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
      if (!response.ok) response.body?.cancel().catch(() => {});
      if (response.status === 404) throw new CheckError('NOT_FOUND');
      if (response.status === 401) throw new CheckError('UNAUTHORIZED');
      if (response.status === 403 || response.status === 429) {
        if (response.status === 429 || response.headers.get('x-ratelimit-remaining') === '0' ||
            response.headers.get('retry-after')) {
          const delay = response.headers.get('retry-after');
          const reset = delay && /^\d+$/.test(delay)
            ? String(Math.ceil(Date.now() / 1000) + Number(delay)) : response.headers.get('x-ratelimit-reset');
          throw new CheckError('RATE_LIMIT', reset || '');
        }
        throw new CheckError('FORBIDDEN');
      }
      if (!response.ok) {
        const error = new CheckError('HTTP_ERROR', String(response.status));
        error.retryable = !response.headers.get('retry-after') && [502, 503, 504].includes(response.status);
        throw error;
      }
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

  // Retry one transient upstream failure only when the caller opts in.
  async function get(path, options) {
    try { return await request(path, options); }
    catch (error) {
      if (!options.retry || !error.retryable) throw error;
      const { signal } = options;
      if (signal?.aborted) throw new CheckError('CANCELLED');
      await new Promise((resolve, reject) => {
        function cancel() {
          clearTimeout(timer);
          reject(new CheckError('CANCELLED'));
        }
        const timer = setTimeout(() => {
          signal?.removeEventListener('abort', cancel);
          resolve();
        }, 450);
        signal?.addEventListener('abort', cancel, { once: true });
      });
      return request(path, options);
    }
  }

  function published(date) {
    if (typeof date === 'string' && Number.isFinite(Date.parse(date))) return new Date(date).toISOString();
    return null;
  }

  async function tags(project, page = 1, options = {}) {
    const repo = engine.repository(project);
    if (!Number.isSafeInteger(page) || page < 1 || page > 100) throw new CheckError('INVALID_PAGE');
    const raw = await get(repo + '/releases?per_page=30&page=' + page, options);
    if (!Array.isArray(raw)) throw new CheckError('INVALID_RESPONSE');
    const items = raw.filter(r => r && !r.draft).map(r => ({
      tag: engine.tag(r.tag_name), publishedAt: published(r.published_at), prerelease: Boolean(r.prerelease),
    }));
    return { items, next: raw.length === 30 && page < 100 ? page + 1 : null };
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
        // If the release changed during pagination, a partial comparison is unsafe.
        const names = new Set(all.map(item => item?.name));
        if (all.length < release.assets.length || release.assets.some(item => !names.has(item?.name))) {
          throw new CheckError('INVALID_RESPONSE');
        }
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
    const info = Object.create(null);
    for (const item of assets) {
      if (item?.state === 'starter') throw new CheckError('IN_PROGRESS');
      if (item?.state !== 'uploaded' || !item?.name) throw new CheckError('INVALID_RESPONSE');
      const name = engine.filename(item.name);
      if (Object.hasOwn(info, name)) throw new CheckError('INVALID_RESPONSE');
      files.push(name);
      info[name] = {
        size: Number.isSafeInteger(item.size) && item.size >= 0 ? item.size : null,
        digest: typeof item.digest === 'string' && /^sha256:[0-9a-f]{64}$/i.test(item.digest) ? item.digest : null,
      };
    }
    return {
      tag: engine.tag(raw.tag_name), prerelease: Boolean(raw.prerelease),
      publishedAt: published(raw.published_at), files, info,
    };
  }

  async function run(input, options = {}) {
    const query = engine.normalize(input);
    const load = options.loadRelease || release;
    const before = await load(query.repo, query.from, options);
    if (query.file && !before.files.includes(query.file)) throw new CheckError('SOURCE_MISSING', query.file);
    const after = query.to === query.from && query.to !== 'latest' ? before :
      await load(query.repo, query.to, options, query.to === 'latest');
    return engine.compare(query, before, after);
  }

  return Object.freeze({ release, run, tags });
});
