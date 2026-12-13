'use strict';
// Build a portable HTML file from the same source that GitHub Pages serves.
const fs = require('node:fs');
const path = require('node:path');
const input = path.resolve(__dirname, '../docs');
const dest = path.resolve(__dirname, '../dist');
const read = file => fs.readFileSync(path.join(input, file), 'utf8');
const license = read('../LICENSE').trim();
const html = read('index.html')
  .replace('<!doctype html>', () => '<!doctype html>\n<!--\n' + license + '\n-->')
  .replace('<script src="js/theme.js"></script>', () => '<script>\n' + read('js/theme.js') + '</script>')
  .replace('<link rel="stylesheet" href="style.css">', () => '<style>\n' + read('style.css') + '</style>')
  .replace(/(href|src)="(img\/[a-z0-9]+\.svg)"/g, (_, attr, file) =>
    attr + '="data:image/svg+xml;base64,' + Buffer.from(read(file)).toString('base64') + '"')
  .replace(/<script defer src="js\/[a-z0-9]+\.js"><\/script>\s*/g, '')
  .replace('</body>', () => {
    const scripts = [...read('index.html').matchAll(/<script defer src="(js\/[a-z0-9]+\.js)"/g)];
    return scripts.map(([, file]) => '<script>\n' + read(file).replace(/<\/script/gi, '<\\/script') + '</script>').join('\n') + '\n</body>';
  });
if (/<script[^>]+\bsrc=|href="style\.css"|(?:src|href)="img\//.test(html)) throw new Error('Unbundled resource');
fs.mkdirSync(dest, { recursive: true });
fs.writeFileSync(path.join(dest, 'ReleaseLens.html'), html);
console.log('Built dist/ReleaseLens.html (' + Buffer.byteLength(html) + ' bytes)');
