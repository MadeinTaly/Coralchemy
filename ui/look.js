// Aspetto delle pompe nella scena 3D: scelte possibili, valori di base e YAML. Solo disegno: niente dosi né blocchi.
import { T, t } from './i18n.js';
import { product } from './products.js';
export { PRODUCTS, product } from './products.js';
export { flask, head, swatch } from './art.js';
export { PUMPS, pump } from './pumps.js';
export const BOTTLES = { bottle: 'Flacone trasparente', round: 'Flacone bianco', jar: 'Barattolo bianco', vodka: 'Bottiglia da vodka', tall: 'Bottiglia alta satinata' };
export const OUTLETS = { dashed: 'Tratteggiata, va in vasca', tank: 'Acquarietto col pesciolino' };
export const ARTS = { none: 'Nessuna', staghorn: 'Acropora', branch: 'Corallo a rami', lobes: 'Corallo a lobi', anemone: 'Anemone', polyps: 'Polipi', bubbles: 'Corallo a bolle', mushroom: 'Funghi', clam: 'Tridacna' };
export const COVERS = { clear: 'Trasparente', smoke: 'Fumé', purple: 'Viola', red: 'Rosso', green: 'Verde', yellow: 'Giallo' };
export const COLORS = ['#2fbf86', '#ff9a3d', '#4a9bff', '#b57bf0', '#d9c02e', '#ff6b9d', '#27c4d3', '#d18f5f'];
const color = v => typeof v == 'string' && /^#[0-9a-f]{6}$/i.test(v);
const KEYS = {
  bottle: [v => Object.hasOwn(BOTTLES, v), Object.keys(BOTTLES).join(', ')], cover: [v => Object.hasOwn(COVERS, v), Object.keys(COVERS).join(', ')],
  art: [v => Object.hasOwn(ARTS, v), Object.keys(ARTS).join(', ')], ink: [color, 'un colore tra virgolette, per esempio "#3a62bf"'],
  image: [v => typeof v == 'string' && /^https?:\/\/[^\s"'<>\\]{4,110}$/.test(v), 'un indirizzo http o https di al massimo 110 caratteri'],
  outlet: [v => Object.hasOwn(OUTLETS, v), Object.keys(OUTLETS).join(', ')],
  rotor: [color, 'un colore tra virgolette, per esempio "#f0d62e"'], liquid: [color, 'un colore tra virgolette, per esempio "#2fbf86"'],
};
// Valori validi salvati nel dosatore, completati con quelli di base.
export function look(p, i) {
  const x = product(p.name) || {}, o = { bottle: x.bottle || 'bottle', art: x.art || 'none', ink: x.ink || COLORS[i], cover: i % 2 ? 'smoke' : 'clear', outlet: 'dashed', rotor: '#f0d62e', liquid: x.liquid || COLORS[i] };
  for (const k in KEYS) if (KEYS[k][0](p.look?.[k])) o[k] = p.look[k];
  return o;
}
export const dump = pumps => 'pumps:\n' + pumps.map((p, i) => { const o = look(p, i); return `  # ${i + 1}: ${p.name}\n  - bottle: ${o.bottle}\n    art: ${o.art}\n    ink: "${o.ink}"\n${o.image ? `    image: "${o.image}"\n` : ''}    outlet: ${o.outlet}\n    cover: ${o.cover}\n    rotor: "${o.rotor}"\n    liquid: "${o.liquid}"\n`; }).join('');
// shortcut: legge solo la forma scritta da dump (elenco di voci semplici), una libreria YAML se servono anche le altre.
export function parse(text) {
  const out = []; let head = false;
  text.split(/\r?\n/).forEach((raw, n) => {
    const s = raw.replace(/("[^"]*"|'[^']*')|(^|\s)#.*$/g, (_, q) => q ?? '').trimEnd(), bad = m => { throw Error(T`riga ${n + 1}: ${m}`); };
    if (!s.trim() || s == '---') return;
    if (!head) { if (s != 'pumps:') bad(t('il file deve iniziare con "pumps:"')); head = true; return; }
    const m = /^\s*(- *)?(?:(\w+): *(.*))?$/.exec(s); if (!m || !m[1] && !m[2]) bad(t('non capisco, serve "chiave: valore"'));
    if (m[1]) out.push({}); if (!m[2]) return;
    if (!out.length) bad(t('ogni pompa inizia con "- "'));
    const k = m[2], v = m[3].replace(/^(["'])(.*)\1$/, '$2'), o = out.at(-1);
    if (!Object.hasOwn(KEYS, k)) bad(T`"${k}" non esiste. Voci: ${Object.keys(KEYS).join(', ')}`);
    if (k in o) bad(T`"${k}" è ripetuto`);
    if (!KEYS[k][0](v)) bad(T`${k}: serve ${t(KEYS[k][1])}`);
    o[k] = v;
  });
  if (!out.length) throw Error(t('nessuna pompa nel file'));
  return out;
}
