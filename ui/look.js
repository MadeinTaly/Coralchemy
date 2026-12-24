// Aspetto delle pompe nella scena 3D: scelte possibili, valori di base e YAML. Solo disegno: niente dosi né blocchi.
export const BOTTLES = { bottle: 'Flacone', vodka: 'Bottiglia da vodka', jar: 'Barattolo bianco' };
export const COVERS = { clear: 'Trasparente', smoke: 'Fumé', purple: 'Viola', red: 'Rosso', green: 'Verde', yellow: 'Giallo' };
export const COLORS = ['#2fbf86', '#ff9a3d', '#4a9bff', '#b57bf0', '#d9c02e', '#ff6b9d', '#27c4d3', '#d18f5f'];
const color = v => typeof v == 'string' && /^#[0-9a-f]{6}$/i.test(v);
const KEYS = {
  bottle: [v => Object.hasOwn(BOTTLES, v), Object.keys(BOTTLES).join(', ')], cover: [v => Object.hasOwn(COVERS, v), Object.keys(COVERS).join(', ')],
  rotor: [color, 'un colore tra virgolette, per esempio "#f0d62e"'], liquid: [color, 'un colore tra virgolette, per esempio "#2fbf86"'],
};
// Valori validi salvati nel dosatore, completati con quelli di base.
export function look(p, i) {
  const o = { bottle: /vodka/i.test(p.name) ? 'vodka' : /all.?for.?reef/i.test(p.name) ? 'jar' : 'bottle', cover: i % 2 ? 'smoke' : 'clear', rotor: '#f0d62e', liquid: COLORS[i] };
  for (const k in KEYS) if (KEYS[k][0](p.look?.[k])) o[k] = p.look[k];
  if (o.bottle == 'vodka' && !color(p.look?.liquid)) o.liquid = '#e4edff';
  return o;
}
export const dump = pumps => 'pumps:\n' + pumps.map((p, i) => { const o = look(p, i); return `  # ${i + 1}: ${p.name}\n  - bottle: ${o.bottle}\n    cover: ${o.cover}\n    rotor: "${o.rotor}"\n    liquid: "${o.liquid}"\n`; }).join('');
// shortcut: legge solo la forma scritta da dump (elenco di voci semplici), una libreria YAML se servono anche le altre.
export function parse(text) {
  const out = []; let head = false;
  text.split(/\r?\n/).forEach((raw, n) => {
    const s = raw.replace(/("[^"]*"|'[^']*')|(^|\s)#.*$/g, (_, q) => q ?? '').trimEnd(), bad = m => { throw Error(`riga ${n + 1}: ${m}`); };
    if (!s.trim() || s == '---') return;
    if (!head) { if (s != 'pumps:') bad('il file deve iniziare con "pumps:"'); head = true; return; }
    const m = /^\s*(- *)?(?:(\w+): *(.*))?$/.exec(s); if (!m || !m[1] && !m[2]) bad('non capisco, serve "chiave: valore"');
    if (m[1]) out.push({}); if (!m[2]) return;
    if (!out.length) bad('ogni pompa inizia con "- "');
    const k = m[2], v = m[3].replace(/^(["'])(.*)\1$/, '$2'), o = out.at(-1);
    if (!Object.hasOwn(KEYS, k)) bad(`"${k}" non esiste. Voci: ${Object.keys(KEYS).join(', ')}`);
    if (k in o) bad(`"${k}" è ripetuto`);
    if (!KEYS[k][0](v)) bad(`${k}: serve ${KEYS[k][1]}`);
    o[k] = v;
  });
  if (!out.length) throw Error('nessuna pompa nel file');
  return out;
}
