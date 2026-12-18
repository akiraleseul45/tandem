// Génère assets/tandem.ico et assets/tandem.png à partir du logo dessiné dans src/icon.js.
const fs = require('fs');
const path = require('path');
const { ico, png } = require('../src/icon');

const out = path.join(__dirname, '..', 'assets');
fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(path.join(out, 'tandem.ico'), ico());
fs.writeFileSync(path.join(out, 'tandem.png'), png(256));
console.log('Icônes écrites dans', out);
