'use strict';
const engine = require('../docs/js/engine.js');
const github = require('../docs/js/github.js');
const { CheckError } = engine;

// All entries belong to one server with one fixed access policy. No credential keys from clients.
function createService({ repositories = [], token = '', ttl = 60000, fetcher, now = Date.now,
  maxEntries = 96, maxBytes = 12 * 1024 * 1024, capacity = 8, timeout = 45000 } = {}) {
  const allowed = new Set(repositories.map(repo => engine.repository(repo).toLowerCase()));
  if (token && !allowed.size) throw new Error('Set RELEASELENS_REPOS before using a server token.');
  const cache = new Map();
  const inflight = new Map();
  let bytes = 0;
  let rateLimitedUntil = 0;
  let queue = Promise.resolve();

  function drop(key) {
    const old = cache.get(key);
    if (old) bytes -= old.bytes;
    cache.delete(key);
  }

  function remember(key, value) {
    if (!ttl) return;
    const size = Buffer.byteLength(JSON.stringify(value));
    if (size > maxBytes || !maxEntries) return;
    drop(key);
    while (cache.size && (cache.size >= maxEntries || bytes + size > maxBytes)) drop(cache.keys().next().value);
    cache.set(key, { value, expires: now() + ttl, bytes: size });
    bytes += size;
  }

  function resolveKey(key, load, signal) {
    if (signal.aborted) throw new CheckError('CANCELLED');
    const item = cache.get(key);
    if (item) {
      if (item.expires > now()) {
        cache.delete(key);
        cache.set(key, item);
        return Promise.resolve(item.value);
      }
      drop(key);
    }
    let job = inflight.get(key);
    if (!job) {
      if (inflight.size >= capacity) throw new CheckError('BUSY');
      const controller = new AbortController();
      const run = async () => {
        if (controller.signal.aborted) throw new CheckError('CANCELLED');
        if (rateLimitedUntil > now()) throw new CheckError('RATE_LIMIT', String(Math.ceil(rateLimitedUntil / 1000)));
        try {
          const value = await load({ token, fetcher, signal: controller.signal, retry: true });
          if (!controller.signal.aborted) remember(key, value);
          return value;
        } catch (error) {
          if (error.code === 'RATE_LIMIT') {
            rateLimitedUntil = Math.max(now() + 1000, Number(error.detail) * 1000 || now() + 60000);
          }
          throw error;
        }
      };
      const task = queue.then(run);
      queue = task.then(() => {}, () => {});
      job = { controller, task, clients: 0 };
      inflight.set(key, job);
      const release = () => { if (inflight.get(key) === job) inflight.delete(key); };
      task.then(release, release);
    }
    job.clients++;
    return new Promise((resolve, reject) => {
      const cancel = () => {
        if (--job.clients === 0) {
          job.controller.abort();
          if (inflight.get(key) === job) inflight.delete(key);
        }
        reject(new CheckError('CANCELLED'));
      };
      signal.addEventListener('abort', cancel, { once: true });
      const finish = callback => value => {
        signal.removeEventListener('abort', cancel);
        if (!signal.aborted) {
          job.clients--;
          callback(value);
        }
      };
      job.task.then(finish(resolve), finish(reject));
    });
  }

  async function handle(kind, input, outside) {
    const deadline = AbortSignal.timeout(timeout);
    const signal = outside ? AbortSignal.any([deadline, outside]) : deadline;
    try {
      if (!input || Array.isArray(input) || typeof input !== 'object') throw new CheckError('INVALID_REQUEST');
      const fields = kind === 'tags' ? ['repo', 'page'] :
        input.mode === 'asset' ? ['mode', 'url', 'to'] : ['mode', 'repo', 'from', 'to'];
      if (!Object.keys(input).every(name => fields.includes(name))) throw new CheckError('INVALID_REQUEST');
      if (input.to === null || input.page === null) throw new CheckError('INVALID_REQUEST');
      if (kind === 'tags' && typeof input.repo !== 'string') throw new CheckError('INVALID_REPO');
      const repo = kind === 'tags' ? engine.repository(input.repo) : engine.normalize(input).repo;
      const key = repo.toLowerCase();
      if (allowed.size && !allowed.has(key)) throw new CheckError('REPO_DENIED');
      if (kind === 'tags') {
        const page = input.page ?? 1;
        if (!Number.isSafeInteger(page)) throw new CheckError('INVALID_PAGE');
        return await resolveKey(JSON.stringify(['tags', key, page]), opts => github.tags(repo, page, opts), signal);
      }
      if (kind !== 'compare') throw new CheckError('INVALID_REQUEST');
      return await github.run(input, {
        loadRelease(project, tag, _, latest = false) {
          return resolveKey(JSON.stringify(['release', key, tag, latest]),
            opts => github.release(project, tag, opts, latest), signal);
        },
      });
    } catch (error) {
      if (deadline.aborted) throw new CheckError('TIMEOUT');
      throw error;
    }
  }
  return Object.freeze({ handle });
}

module.exports = { createService };
