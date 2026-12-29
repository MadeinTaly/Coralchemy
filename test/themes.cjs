// node test/themes.cjs: in ogni tema e con ogni accento i testi si leggono (4,5:1), campi, icone e linee si vedono (3:1) e lo stop resta riconoscibile.
const path = require('path'), assert = require('assert'), P = path.join(__dirname, '..');
// Colori estremi scelti a mano: neri, bianchi, grigi, rossi come lo stop, primari.
const WILD = ['#000000', '#ffffff', '#808080', '#c8372b', '#ff0000', '#b3261e', '#ff8a7d', '#8b0000', '#ff4500', '#00ff00', '#0000ff', '#ffff00', '#00ffff', '#ff00ff', '#123456', '#fefefe'];
// Il tema di base resta com'era: questi bordi erano già sotto 3:1.
const KNOWN = ['notte: campi su bg', 'notte: campi su sf', 'notte: interruttore spento', 'notte: pomello acceso', 'notte: passo fatto'];
// Il tema di base di prima, colore per colore.
const BEFORE = { bg: '#050b1e', sf: '#0c1530', soft: '#18244a', ink: '#f3ecdd', mut: '#9fabd0', acc: '#f2a541', on: '#0a1230', bd: '#22305c', fd: '#22305c', bad: '#ff8a7d', warn: '#f7c26b', ok: '#4fc894', okt: '#7fdcae', 'h-sub': '#c3cef0', 'h-dat': '#ffb9ae', 'h-spark': '#7fb4ff', 'h-hl': '#ffffff2e', lamp: '#ffd98a', soft2: '#0e1a3c', glow: '#24346a', ra: 1, rb: 1, lw: '1px', tz: 1, stage: 'none', cast: 'none', stale: .6, 'h-sea': 'radial-gradient(90% 32rem at 50% 0,#0e2150,#050b1e00)', 'k-sea': 'radial-gradient(90% 32rem at 50% 0,#5a1420,#050b1e00)', l0: '#2fbf86', l1: '#ff9a3d', l2: '#4a9bff', l3: '#b57bf0', l4: '#d9c02e', l5: '#ff6b9d', l6: '#27c4d3', l7: '#d18f5f' };
(async () => {
  const { THEMES, FAULT, STOP, vars, accent, ratio, lch, boot } = await import(path.join(P, 'ui/themes.js')), bad = [], seen = new Set(); let n = 0;
  const lab = c => { const [L, C, h] = lch(c); return [L, C * Math.cos(h * Math.PI / 180), C * Math.sin(h * Math.PI / 180)]; }, far = (a, b) => Math.hypot(...lab(a).map((v, i) => v - lab(b)[i]));
  const mix = (a, b, k) => '#' + [1, 3, 5].map(i => Math.round(parseInt(a.slice(i, i + 2), 16) * k + parseInt(b.slice(i, i + 2), 16) * (1 - k)).toString(16).padStart(2, '0')).join('');
  for (const [id, x] of Object.entries(THEMES)) {
    const own = x.accents.map(a => a[1]);
    for (const c of own) if (accent(id, c).color != c) bad.push(`${id}: il campione ${c} non regge da solo, diventa ${accent(id, c).color}`);
    for (const a of [...own, ...WILD]) {
      const v = vars(id, a), need = (what, f, b, min) => { n++; const r = ratio(f, b); if (r >= min) return; const k = `${id}: ${what}`; if (KNOWN.includes(k)) seen.add(k); else bad.push(`${k} ${f} su ${b} = ${r.toFixed(2)}, serve ${min} (accento ${a})`); };
      for (const b of ['bg', 'sf']) { for (const f of ['ink', 'mut', 'bad', 'warn', 'okt', 'acc']) need(`${f} su ${b}`, v[f], v[b], 4.5); need(`campi su ${b}`, v.fd, v[b], 3); need(`ok su ${b}`, v.ok, v[b], 3); }
      for (const f of ['ink', 'mut', 'acc']) for (const b of ['soft', 'soft2']) need(`${f} su ${b}`, v[f], v[b], 4.5);
      need('testo del pulsante', v.on, v.acc, 4.5); need('scelta attiva', v.on, v.ink, 4.5); need('interruttore spento', v.trk, v.sf, 3); need('pomello spento', '#ffffff', v.trk, 3); need('pomello acceso', v.knob, v.acc, 3);
      need('stop', '#ffffff', STOP, 4.5); need('stop sul fondo', STOP, v.sf, 3); need('stop sulla pagina', STOP, v.bg, 3);
      for (const [q, B] of [['h', x.hero.bg], ['k', (x.ko || FAULT).bg]]) for (const b of B) { for (const f of ['ink', 'mut', 'sub', 'warn', 'bad', 'dat']) need(`${q}-${f} sulla testata`, v[`${q}-${f}`], b, 4.5); for (const f of ['spark', 'acc', ...Array.from({ length: 8 }, (_, i) => 'l' + i)]) need(`${q}-${f} sulla testata`, v[`${q}-${f}`], b, 3); }
      for (let i = 0; i < 8; i++) { need(`pompa ${i + 1}`, v['l' + i], v.sf, 3); need('passo fatto', v.tick, v['l' + i], 3); for (let j = 0; j < i; j++) for (const q of ['', 'h-']) if (far(v[q + 'l' + i], v[q + 'l' + j]) < .06) bad.push(`${id}: pompe ${j + 1} e ${i + 1} troppo simili ${v[q + 'l' + i]} ${v[q + 'l' + j]}`); }
      // Pagina senza contatto: tutto sbiadito, ma i valori si leggono ancora.
      if (id != 'notte') { need('dato vecchio', mix(v.mut, v.sf, v.stale), v.sf, 4.5); for (const b of x.hero.bg) need('dato vecchio in testata', mix(v['h-mut'], b, v.stale), b, 3); }
      const [, C, h] = lch(v.acc); if (C > .06 && h > 12 && h < 47) bad.push(`${id}: accento ${a} resta nel rosso: ${v.acc}`);
      if (far(v.acc, STOP) < .1) bad.push(`${id}: accento ${a} si confonde con lo stop: ${v.acc}`);
    }
  }
  const v = vars('notte'); for (const [k, b] of Object.entries(BEFORE)) if (v[k] !== b) bad.push(`notte: ${k} era ${b}, ora ${v[k]}`);
  // Memoria bloccata, vuota o rovinata: parte il tema di base. Un valore buono accanto a uno rovinato si salva.
  const now = {}, style = { setProperty(k, v) { now[k] = v; } }; globalThis.document = { documentElement: { style, classList: { toggle() {} } }, querySelector: () => ({}) }; globalThis.dispatchEvent = () => {};
  const start = get => { globalThis.localStorage = { getItem: get }; boot(); return Object.keys(THEMES).find(t => THEMES[t].page.bg == now['--bg']); };
  for (const s of [null, '', '{', 'null', '[]', '7', '"laguna"', '{"theme":"__proto__"}', '{"theme":"x","acc":3,"size":"9","hide":{}}']) assert.equal(start(() => s), 'notte', s); assert.equal(start(() => { throw Error('bloccata'); }), 'notte');
  assert.equal(start(() => '{"theme":"laguna","acc":{"laguna":"rosso"},"size":-1,"hide":[1]}'), 'laguna');
  if (bad.length) { console.error([...new Set(bad)].join('\n')); process.exit(1); } console.log(`themes: ok, ${Object.keys(THEMES).length} temi, ${n} confronti. Già così prima dei temi: ${[...seen].join('; ')}`);
})();
