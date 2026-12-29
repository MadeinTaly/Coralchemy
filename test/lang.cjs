// node --expose-internals test/lang.cjs [--keys]: ogni scritta delle pagine ha la traduzione in tutte le lingue, con gli stessi valori {}.
const acorn = require('internal/deps/acorn/acorn/dist/acorn'), walk = require('internal/deps/acorn/acorn-walk/dist/walk'), fs = require('fs'), path = require('path'), P = path.join(__dirname, '..');
const keys = new Map(), add = (k, f) => { k = k.trim() ? k : ''; if (/[A-Za-zÀ-ú]{2,}/.test(k)) keys.set(k, f); };
const SAME = /^(Coralchemy|Kalkwasser|https:\/\/|pH|WiFi|[A-Z]\d|All-For-Reef$)/;
(async () => {
  for (const f of ['ui/doser.js', 'ui/doser.view.js', 'ui/probes.js', 'ui/probes.view.js', 'ui/common.js', 'ui/look.js', 'ui/art.js', 'ui/i18n.js', 'ui/themes.js', 'demo/doser.js', 'demo/probes.js', 'demo/bar.js', 'playground/playground.js', 'playground/device.js'].filter(f => fs.existsSync(path.join(P, f)))) {
    const src = fs.readFileSync(path.join(P, f), 'utf8'), ast = acorn.parse(src, { ecmaVersion: 'latest', sourceType: 'module' }), name = c => c.type == 'Identifier' ? c.name : c.property?.name;
    walk.full(ast, n => {
      if (n.type == 'CallExpression' && ['t', 'tr'].includes(name(n.callee)) && n.arguments[0]?.type == 'Literal') add(n.arguments[0].value, f);
      if (n.type == 'TaggedTemplateExpression' && name(n.tag) == 'T') add(n.quasi.quasis.map(q => q.value.cooked).join('{}'), f);
      if (n.type == 'VariableDeclarator' && n.id.name == 'HTML') { const h = n.init.quasis.map(q => q.value.cooked).join('\u0001'); for (const m of h.matchAll(/(?:aria-label|placeholder)="([^"\u0001]+)"/g)) add(m[1], f); for (const m of h.replace(/<style[\s\S]*?<\/style>/g, '').matchAll(/>([^<\u0001]+)/g)) add(m[1].trim(), f); }
    });
  }
  const L = await import(path.join(P, 'ui/look.js')), I = await import(path.join(P, 'ui/i18n.js')), { THEMES } = await import(path.join(P, 'ui/themes.js'));
  for (const x of Object.values(THEMES)) for (const n of [x.name, ...x.accents.map(a => a[0])]) add(n, 'themes');
  for (const o of [L.BOTTLES, L.COVERS, L.ARTS, L.OUTLETS]) Object.values(o).forEach(v => add(v, 'look')); for (const x of L.PRODUCTS) { for (const k of ['group', 'tip', 'sub']) if (x[k]) add(x[k], 'products'); if (x.name == 'Aceto') add(x.name, 'products'); }
  for (const x of L.PUMPS) for (const k of ['name', 'tube', 'note']) if (x[k]) add(x[k], 'pumps'); for (const m of fs.readFileSync(path.join(P, 'ui/look.js'), 'utf8').matchAll(/'(un (?:colore|indirizzo)[^']*)'/g)) add(m[1], 'look');
  if (process.argv.includes('--keys')) return console.log(JSON.stringify([...keys.keys()], null, 1));
  const bad = [], slots = s => (s.match(/\{\d*\}/g) || []).length;
  for (const l of Object.keys(I.LANGS).filter(l => l != 'it')) {
    const d = (await import(path.join(P, 'ui/lang', l + '.js'))).default;
    for (const [k, f] of keys) { if (!Object.hasOwn(d, k)) { if (!SAME.test(k)) bad.push(`${l}: manca (${f}) ${JSON.stringify(k)}`); continue; } if (slots(k) != slots(d[k])) bad.push(`${l}: valori diversi ${JSON.stringify(k)}`); if (/^\s/.test(k) != /^\s/.test(d[k]) || /\s$/.test(k) != /\s$/.test(d[k])) bad.push(`${l}: spazi ai bordi ${JSON.stringify(k)}`); if (/<|>/.test(d[k])) bad.push(`${l}: HTML ${JSON.stringify(k)}`); }
    for (const k of Object.keys(d)) if (!keys.has(k)) bad.push(`${l}: non usata ${JSON.stringify(k)}`);
  }
  if (bad.length) { console.error(bad.join('\n')); process.exit(1); } console.log(`lang: ok, ${keys.size} scritte`);
})();
