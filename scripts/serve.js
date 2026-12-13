'use strict';
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { randomUUID } = require('node:crypto');
const { version } = require('../package.json');
const { CheckError } = require('../docs/js/engine.js');
const { createService } = require('../lib/service.js');

const mime = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2', '.txt': 'text/plain' };
const statusCodes = {
  REPO_DENIED: 403, NOT_FOUND: 404, RATE_LIMIT: 429, TOO_LARGE: 413, MEDIA_TYPE: 415, BUSY: 503,
  TIMEOUT: 504, UNAUTHORIZED: 502, FORBIDDEN: 502, NETWORK: 502, INVALID_RESPONSE: 502,
  WRONG_RELEASE: 502, HTTP_ERROR: 502, IN_PROGRESS: 409, SOURCE_MISSING: 422, EMPTY_SOURCE: 422,
};
const send = (res, code, json) => {
  if (!res.destroyed) res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8' }).end(JSON.stringify(json));
};

async function body(req) {
  if (req.headers['content-type']?.split(';')[0].trim().toLowerCase() !== 'application/json') {
    throw new CheckError('MEDIA_TYPE');
  }
  if (Number(req.headers['content-length']) > 8192) throw new CheckError('TOO_LARGE');
  const chunks = [];
  let bytes = 0;
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    bytes += chunk.length;
    if (bytes > 8192) {
      req.resume();
      throw new CheckError('TOO_LARGE');
    }
    chunks.push(chunk);
  }
  try { return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks))); }
  catch { throw new CheckError('INVALID_REQUEST'); }
}

function publicOrigin(value) {
  if (!value) return '';
  const url = new URL(value);
  if (!['http:', 'https:'].includes(url.protocol) || url.origin !== value) {
    throw new Error('RELEASELENS_ORIGIN must be an exact origin without a trailing slash.');
  }
  return url;
}

function server({ api = false, origin = '', log, ...config } = {}) {
  const service = api ? createService(config) : null;
  const publicURL = publicOrigin(origin);
  const app = http.createServer({ requestTimeout: 15000, headersTimeout: 10000 }, async (req, res) => {
    const started = Date.now();
    const id = randomUUID();
    const pathname = req.url.split('?')[0];
    const route = /^\/api\/v1\/(compare|tags)$/.exec(pathname)?.[1];
    const host = req.headers.host || '';
    const accepted = publicURL ? host === publicURL.host : /^(?:127\.0\.0\.1|localhost|\[::1\])(?::\d+)?$/.test(host);
    const expected = publicURL ? publicURL.origin : 'http://' + host;
    res.setHeader('X-Request-Id', id);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Content-Security-Policy', "default-src 'self'; base-uri 'none'; frame-ancestors 'none'; " +
      "form-action 'self'; object-src 'none'; img-src 'self' data:; connect-src 'self'" + (api ? '' : ' https://api.github.com'));
    if (pathname === '/healthz' && ['GET', 'HEAD'].includes(req.method)) return send(res, 200, { status: 'ok', version });
    if (!accepted || (req.headers.origin && req.headers.origin !== expected)) return send(res, 403, { code: 'ORIGIN' });
    if (service && pathname === '/api/v1/openapi.json' && ['GET', 'HEAD'].includes(req.method)) {
      return send(res, 200, require('../api/openapi.json'));
    }
    if (route && service) {
      if (req.method !== 'POST') {
        res.setHeader('Allow', 'POST');
        return send(res, 405, { code: 'METHOD' });
      }
      if (req.headers['sec-fetch-site'] && !['same-origin', 'none'].includes(req.headers['sec-fetch-site'])) {
        return send(res, 403, { code: 'ORIGIN' });
      }
      const controller = new AbortController();
      res.once('close', () => { if (!res.writableFinished) controller.abort(); });
      if (log) res.once('finish', () => log({ id, route, status: res.statusCode, durationMs: Date.now() - started }));
      try {
        const input = await body(req);
        const result = await service.handle(route, input, controller.signal);
        return send(res, 200, result);
      } catch (error) {
        if (!(error instanceof CheckError)) return send(res, 500, { code: 'INTERNAL', id });
        if (error.code === 'RATE_LIMIT' && /^\d+$/.test(error.detail)) {
          res.setHeader('Retry-After', String(Math.max(1, Math.ceil(Number(error.detail) - Date.now() / 1000))));
        }
        const detail = ['NOT_FOUND', 'HTTP_ERROR', 'RATE_LIMIT'].includes(error.code) ? error.detail : '';
        return send(res, statusCodes[error.code] || 400, { code: error.code, detail, id });
      }
    }

    if (!['GET', 'HEAD'].includes(req.method)) return res.writeHead(405, { Allow: 'GET, HEAD' }).end();
    const file = pathname === '/' ? 'index.html' : pathname.slice(1);
    if (!/^(?:index\.html|style\.css|img\/[a-z0-9]+\.svg|js\/[a-z0-9]+\.js|fonts\/(?:[a-z0-9-]+\.woff2|OFL-(?:Sans|Mono)\.txt))$/.test(file)) return res.writeHead(404).end();
    fs.readFile(path.join(__dirname, '..', 'docs', file), (error, data) => {
      if (error) return res.writeHead(404).end();
      if (api && file === 'index.html') data = data.toString().replace('<html ', '<html data-service="local" ');
      const type = mime[path.extname(file)];
      res.writeHead(200, { 'Content-Type': type === 'font/woff2' ? type : type + '; charset=utf-8' });
      res.end(data);
    });
  });
  app.maxConnections = 128;
  app.keepAliveTimeout = 5000;
  return app;
}

if (require.main === module) {
  const env = process.env;
  const port = Number(env.PORT || 4173);
  const bind = env.RELEASELENS_BIND || '127.0.0.1';
  const origin = env.RELEASELENS_ORIGIN;
  if (bind !== '127.0.0.1' && !origin) throw new Error('Set RELEASELENS_ORIGIN when binding a network interface.');
  const app = server({
    api: true, origin, token: env.RELEASELENS_TOKEN,
    repositories: (env.RELEASELENS_REPOS || '').split(',').map(s => s.trim()).filter(Boolean),
    log: env.RELEASELENS_LOG === '1' ? row => console.log(JSON.stringify(row)) : null,
  });
  app.listen(port, bind, () => console.log('ReleaseLens ' + version + ' → ' + (origin || 'http://' + bind + ':' + app.address().port)));
  for (const event of ['SIGTERM', 'SIGINT']) process.once(event, () => {
    app.close();
    setTimeout(() => app.closeAllConnections(), 10000).unref();
  });
}
module.exports = server;
