// Pack the same client and map into one HTML document, with no runtime CDN.
const fs = require('node:fs'),
  path = require('node:path');
const root = path.resolve(__dirname, '..'),
  pub = path.join(root, 'public');
const read = (file) => fs.readFileSync(path.join(pub, file));
const text = (file) => read(file).toString('utf8');
const uri = (source, type = 'text/javascript') =>
  'data:' + type + ';base64,' + Buffer.from(source).toString('base64');
const dir = path.join(root, 'map-data');
const part = (n) => JSON.parse(fs.readFileSync(path.join(dir, n), 'utf8'));
const map = part('base.json');
for (const kind of ['roads', 'buildings']) {
  map[kind] = fs
    .readdirSync(dir)
    .sort()
    .filter((f) => f.startsWith(kind + '-') && f.endsWith('.json'))
    .flatMap(part);
}
const assets = {};
for (const file of fs.readdirSync(path.join(pub, 'blocks')).filter((n) => n.startsWith('v15-') || ['heights.bin','lighting.bin'].includes(n))) {
  assets['blocks/' + file] = read('blocks/' + file).toString('base64');
}
for (let i = 0; i < 4; i++)
  assets['characters/hd' + i + '.glb'] = read('characters/hd' + i + '.glb').toString('base64');
for(let i=1;i<=3;i++){
  const path='models/tree'+i+'.glb';
  assets[path]=read(path).toString('base64');
}
assets['models/grass.glb'] = read('models/grass.glb').toString('base64');
assets['models/cars.glb'] = read('models/cars.glb').toString('base64');
assets['ranchi_map.json'] = Buffer.from(JSON.stringify(map)).toString('base64');
// The local ES modules are acyclic. Inline each import as a data URI so file://
// works without a development server or exceptional browser permissions.
const modules = new Map();
function bundle(name) {
  if (modules.has(name)) return modules.get(name);
  const source = text('src/' + name).replace(
    /from '\.\/([a-z-]+\.mjs)'/g,
    (_, n) => "from '" + uri(bundle(n)) + "'"
  );
  modules.set(name, source);
  return source;
}
const inline = (s) => s.replace(/<\/script/gi, '<\\/script');
const info = fs.readFileSync(path.join(root, 'README.md'), 'utf8');
const notice = text('models/grass-LICENSE.txt') + '\n' + info.slice(info.indexOf('The MIT License')).replaceAll('--', '—');
let html = text('index.html')
  .replace(/<link rel="stylesheet" href="([^"]+)">/g, (_, file) => '<style>' + text(file) + '</style>')
  .replace(/<script src="([^"]+)"><\/script>/g, (_, file) => '<script>' + inline(text(file)) + '</script>')
  .replace(
    'href="blocks/license.txt" target="_blank"',
    'href="' + uri(read('blocks/license.txt'), 'text/plain') + '" download="map-license.txt"'
  )
  .replace(
    '<script type="module" src="src/game.mjs"></script>',
    () =>
      '<script>window.ranchiAssets=' +
      JSON.stringify(assets) +
      '</script>\n<script type="module">' +
      inline(bundle('game.mjs')) +
      '</script>'
  )
  .replace('CITY DRIVE &nbsp; 18', 'CITY DRIVE &nbsp; 18 &nbsp; / &nbsp; SOLO')
  .replace('</body>', '<!-- ' + notice + ' -->\n</body>');
const dest = path.resolve(process.argv[2] || 'Ranchi-Open-World.html');
fs.writeFileSync(dest, html);
console.log('Offline game written to', dest);
