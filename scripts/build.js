'use strict';
// Build a portable HTML file from the same source that GitHub Pages serves.
const fs = require('node:fs');
const path = require('node:path');
const input = path.resolve(__dirname, '../docs');
const dest = path.resolve(__dirname, '../dist');
const read = file => fs.readFileSync(path.join(input, file), 'utf8');
const license = ['../LICENSE', 'fonts/OFL-Sans.txt', 'fonts/OFL-Mono.txt']
  .map(file => read(file).trim()).join('\n\n');
const style = read('style.css').replace(/url\("(fonts\/[a-z0-9-]+\.woff2)"\)/g, (_, file) =>
  'url("data:font/woff2;base64,' + fs.readFileSync(path.join(input, file)).toString('base64') + '")');
if (style.includes('url("fonts/')) throw new Error('Unbundled font');
// Pages serves these files separately. Reject mixed cache keys at build time.
const { version } = require('../package.json');
const template = read('index.html').replace(/((?:src|href)="(?:img\/mark\.svg|style\.css|js\/[a-z0-9]+\.js))(?:\?v=([^"]+))?"/g,
  (_, source, key) => {
    if (key !== version) throw new Error('Outdated asset version on ' + source + '"');
    return source + '"';
  });
const html = template
  .replace('<!doctype html>', () => '<!doctype html>\n<!--\n' + license + '\n-->')
  .replace('<script src="js/theme.js"></script>', () => '<script>\n' + read('js/theme.js') + '</script>')
  .replace('<link rel="stylesheet" href="style.css">', () => '<style>\n' + style + '</style>')
  .replace(/(href|src)="(img\/[a-z0-9]+\.svg)"/g, (_, attr, file) =>
    attr + '="data:image/svg+xml;base64,' + Buffer.from(read(file)).toString('base64') + '"')
  .replace(/<script defer src="js\/[a-z0-9]+\.js"><\/script>\s*/g, '')
  .replace('</body>', () => {
    const scripts = [...template.matchAll(/<script defer src="(js\/[a-z0-9]+\.js)"/g)];
    return scripts.map(([, file]) => '<script>\n' + read(file).replace(/<\/script/gi, '<\\/script') + '</script>').join('\n') + '\n</body>';
  });
if (/<script[^>]+\bsrc=|href="style\.css"|(?:src|href)="img\//.test(html)) throw new Error('Unbundled resource');
fs.mkdirSync(dest, { recursive: true });
fs.writeFileSync(path.join(dest, 'ReleaseLens.html'), html);
console.log('Built dist/ReleaseLens.html (' + Buffer.byteLength(html) + ' bytes)');
