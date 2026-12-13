'use strict';
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const mime = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml' };

function server() {
  return http.createServer((req, res) => {
    const pathname = req.url.split('?')[0];
    const file = pathname === '/' ? 'index.html' : pathname.slice(1);
    if (!/^(?:index\.html|style\.css|img\/[a-z0-9]+\.svg|js\/[a-z0-9]+\.js)$/.test(file)) {
      res.writeHead(404).end();
      return;
    }
    fs.readFile(path.join(__dirname, '..', 'docs', file), (error, data) => {
      if (error) { res.writeHead(404).end(); return; }
      res.writeHead(200, {
        'Content-Type': mime[path.extname(file)] + '; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      });
      res.end(data);
    });
  });
}

if (require.main === module) {
  const port = Number(process.env.PORT || 4173);
  const app = server();
  app.listen(port, '127.0.0.1', () => console.log('ReleaseLens → http://127.0.0.1:' + app.address().port));
}
module.exports = server;
