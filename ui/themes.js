// Temi e preferenze d'aspetto delle pagine: dati, calcolo dei colori, pannello "Aspetto". Valgono sul telefono che le sceglie.
import { t } from './i18n.js';

// ---------- colori ----------
const FORUM = 'Forum,Georgia,serif', SANS = '"Alegreya Sans","Segoe UI",sans-serif', GELASIO = 'Gelasio,Georgia,serif';
// Un colore per pompa, nell'ordine di COLORS in look.js: sui fondi chiari servono più scuri.
const BRIGHT = ['#2fbf86', '#ff9a3d', '#4a9bff', '#b57bf0', '#d9c02e', '#ff6b9d', '#27c4d3', '#d18f5f'], DEEP = ['#14855a', '#d96400', '#1f63d8', '#8a3fd1', '#8c7a00', '#d4266c', '#0b8496', '#7a4522'];
// Forma: ra/rb moltiplicano i raggi (alto sinistra e basso destra / gli altri due), lw è lo spessore dei bordi, tz la grandezza dei titoli.
const SHAPE = { tf: FORUM, tw: 400, ts: 'normal', tl: 'normal', tz: 1, nf: FORUM, nw: 400, ra: 1, rb: 1, lw: '1px', bleed: 'calc(50% - 50vw)', tail: '0px', cast: 'none', stage: 'none', halt: 'none', ring: '0 0 0 3px var(--bg),', stale: .82, sb: 'var(--fd) transparent' };
const SCENE = { exp: 1.55, env: .8, key: '#fffaf0', keyI: 1.9, at: [-9, 17, 20], rim: '#bcd0ff', rimI: .5, pit: '#1a2133' };
// Testata di guasto: uguale in tutti i temi, nessuna scelta la tocca.
export const FAULT = { bg: ['#6a1622', '#4c0f19'], ink: '#fff4f1', mut: '#f1c9c3', sub: '#ffe3de', hl: '#ffffff4d', warn: '#ffd591', bad: '#ffb9ae', dat: '#ffb9ae', spark: '#ffc9c2' };
export const STOP = '#c8372b';

const uri = (w, h, body) => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none">${body}</svg>`)}")`;
// Riva: l'acqua bassa finisce sulla sabbia con un filo di schiuma.
const shore = c => { const w = 'M0 24C120 4 260 6 450 24S760 40 880 28 1080 44 1200 24'; return `${uri(1200, 48, `<path d="${w}" transform="translate(0 -7)" fill="none" stroke="#fff" stroke-opacity=".75" stroke-width="3"/><path d="${w}V48H0Z" fill="${c}"/>`)} 0 100%/75rem 3rem repeat-x`; };
// Emulsione stesa a pennello: il blu si ferma dove finiscono le setole.
const brush = c => { let d = 'M0 60'; for (let i = 0, x = 0; x < 1200; i++) { const w = 2 + i * 37 % 6, y = 27 + 9 * Math.sin(x / 191) + 5 * Math.sin(x / 47.7) + Math.abs(Math.sin(i * 12.9898) * 43758.5453 % 1) * 12; d += `L${x} ${y.toFixed(1)}L${x + w} ${(y + i * 17 % 4).toFixed(1)}`; x += w; } return `${uri(1200, 60, `<path d="${d}L1200 60Z" fill="${c}"/>`)} 0 100%/70rem 3rem repeat-x`; };
const graph = (c, a, b) => ['90deg', '0deg'].flatMap(g => [[a, 40], [b, 8]].map(([k, s]) => `repeating-linear-gradient(${g},${c}${k} 0 1px,transparent 1px ${s}px)`)).join();

export const THEMES = {
  notte: {
    name: 'Notte', dark: true,
    page: { bg: '#050b1e', sf: '#0c1530', soft: '#18244a', ink: '#f3ecdd', mut: '#9fabd0', bd: '#22305c', fd: '#22305c', trk: '#22305c', knob: '#ffffff', tick: '#ffffff', bad: '#ff8a7d', warn: '#f7c26b', ok: '#4fc894', okt: '#7fdcae', lamp: '#ffd98a', soft2: '#0e1a3c', glow: '#24346a', shade: '#020618', veil: '#020618a6' },
    hero: { bg: ['#0e2150', '#050b1e'], ink: '#f3ecdd', mut: '#9fabd0', sub: '#c3cef0', hl: '#ffffff2e', warn: '#f7c26b', bad: '#ff8a7d', dat: '#ffb9ae', spark: '#7fb4ff' },
    ko: { bg: ['#5a1420', '#050b1e'], ink: '#f3ecdd', mut: '#9fabd0', sub: '#c3cef0', hl: '#ffffff2e', warn: '#f7c26b', bad: '#ff8a7d', dat: '#ffb9ae', spark: '#7fb4ff' },
    sea: a => `radial-gradient(90% 32rem at 50% 0,${a},#050b1e00)`, shape: { bleed: '0px', halt: 'linear-gradient(transparent,var(--bg) 45%)', ring: '', stale: .6, sb: 'auto' },
    accents: [['Ambra', '#f2a541'], ['Acropora', '#8fd0f0'], ['Anemone', '#f3a6c4'], ['Alga', '#a9d17a']],
  },
  laguna: {
    name: 'Laguna',
    page: { bg: '#eef6f6', sf: '#ffffff', soft: '#dcefee', ink: '#06323b', mut: '#33565e', bd: '#bcd9d9', fd: '#5b8b91', trk: '#5b8b91', bad: '#b3261e', warn: '#855000', ok: '#1a8a5c', okt: '#0f6f47', lamp: '#d99a00', soft2: '#d0ebe9', glow: '#8fd2d0', shade: '#0a4650', veil: '#06323b80' },
    hero: { bg: ['#a5e4df', '#63c3c7'], ink: '#04303a', mut: '#0b434d', sub: '#0a3d47', hl: '#04303a59', warn: '#603000', bad: '#86101a', dat: '#86101a', spark: '#0d5a78' },
    sea: (a, b) => `linear-gradient(${a},${b} 78%)`, edge: shore,
    shape: { ra: 1.5, rb: 1.5, lw: '2px', tail: '-1.6rem', cast: 'drop-shadow(0 1.1rem 1.1rem #0a465066)' },
    scene: { exp: 1.42, env: .72, key: '#fffdf2', keyI: 2.5, at: [-4, 24, 15], rim: '#7fe3e0', rimI: 1.3, pit: '#0b3640' },
    accents: [['Chirurgo', '#1a49c0'], ['Pappagallo', '#0a6a5a'], ['Tridacna', '#6a2fa8'], ['Zoanthus', '#a8156a']],
  },
  cianotipo: {
    name: 'Cianotipo',
    page: { bg: '#e9eef2', sf: '#f8fafb', soft: '#dae4ec', ink: '#0c2a4d', mut: '#38526d', bd: '#aebfce', fd: '#64809b', trk: '#64809b', bad: '#b3261e', warn: '#855000', ok: '#1f7f4c', okt: '#17683d', lamp: '#d99a00', soft2: '#c6d5e1', glow: '#7f9fbd', shade: '#0c2a4d', veil: '#0c2a4d99' },
    hero: { bg: ['#1d5794', '#0d386a'], ink: '#f4f9fc', mut: '#c6dcec', sub: '#e2eef6', hl: '#ffffff80', warn: '#ffd591', bad: '#ffbdb4', dat: '#ffbdb4', spark: '#ffffff' },
    sea: (a, b) => `radial-gradient(110% 46rem at 22% 4rem,${a},${b})`, edge: brush,
    shape: { tf: GELASIO, tw: 700, ts: 'italic', tz: .9, ra: .12, rb: .12, tail: '-1.2rem' },
    scene: { exp: 1.5, env: .95, key: '#f2f8ff', keyI: 1.7, at: [-14, 12, 21], rim: '#8fc4ff', rimI: 1.2, pit: '#0d386a' },
    accents: [['Blu di Prussia', '#175092'], ['Virato al tè', '#74502c'], ['Ulva', '#29632d'], ['Corallina', '#96305f']],
  },
  reagente: {
    name: 'Reagente',
    page: { bg: '#ffffff', sf: '#ffffff', soft: '#f1edf2', ink: '#211a26', mut: '#574d5e', bd: '#d8cfdb', fd: '#877a8d', trk: '#877a8d', bad: '#b3261e', warn: '#855000', ok: '#1a8a5c', okt: '#0f6f47', lamp: '#d99a00', soft2: '#e6dfe9', glow: '#bdb2c4', shade: '#211a26', veil: '#211a2680' },
    hero: { bg: ['#fffcfd', '#ffffff'], ink: '#211a26', mut: '#5f5566', sub: '#46394d', hl: '#211a26', warn: '#7d4a00', bad: '#b3261e', dat: '#b3261e', spark: '#b5125f' },
    sea: a => `${graph('#b5125f', '24', '10')},${a}`,
    shape: { tf: SANS, tw: 700, tl: '-.015em', tz: .92, nf: SANS, ra: .3, rb: .3, stage: 'linear-gradient(#c6bccc,#9c8fa6)' },
    scene: { exp: 1.62, env: .85, key: '#ffffff', keyI: 2.1, at: [-7, 20, 18], rim: '#ffd9ec', rimI: .8, pit: '#2c2233' },
    accents: [['Fenolftaleina', '#b5125f'], ['Timolo', '#2a52a5'], ['Bromocresolo', '#00705b'], ['Iodio', '#6b4a14']],
  },
  refugium: {
    name: 'Refugium', dark: true,
    page: { bg: '#0b1f18', sf: '#0f281f', soft: '#1b4032', ink: '#eef5e6', mut: '#aecbb6', bd: '#2f5f4b', fd: '#6d9f87', trk: '#557f6b', bad: '#ff9d90', warn: '#f7c26b', ok: '#5fd39a', okt: '#8fe3b4', lamp: '#ffe08a', soft2: '#173a2c', glow: '#3d7358', shade: '#04100b', veil: '#04100bb3' },
    hero: { bg: ['#26573f', '#0b1f18'], ink: '#eef5e6', mut: '#b9d5c0', sub: '#d5e8d3', hl: '#cfe8c952', warn: '#f7c26b', bad: '#ffb3a9', dat: '#ffb3a9', spark: '#a9dc8f' },
    sea: (a, b) => `radial-gradient(75% 34rem at 68% -5rem,${a},transparent),${b}`,
    shape: { ra: 1.9, rb: .35, lw: '2px', halt: 'linear-gradient(transparent,var(--bg) 45%)' },
    scene: { exp: 1.45, env: .66, key: '#fffaee', keyI: 2.2, at: [7, 22, 17], rim: '#9fe08a', rimI: 1.4, pit: '#12291f' },
    accents: [['Ulva', '#c5dc8a'], ['Mangrovia', '#e9bd72'], ['Gracilaria', '#f2b3c4'], ['Valonia', '#86dcc6']],
  },
  luna: {
    name: 'Luna', dark: true,
    page: { bg: '#000000', sf: '#0e0f11', soft: '#1d1f22', ink: '#e6e4df', mut: '#a2a3a7', bd: '#303236', fd: '#74777d', trk: '#5d6066', bad: '#ff9184', warn: '#f0c27a', ok: '#5cc795', okt: '#88dab0', lamp: '#f0dca8', soft2: '#131416', glow: '#3a3d42', shade: '#000000', veil: '#000000b3' },
    hero: { bg: ['#34373c', '#000000'], ink: '#e6e4df', mut: '#aeafb3', sub: '#cbcbcc', hl: '#ffffff30', warn: '#f0c27a', bad: '#ff9e92', dat: '#ff9e92', spark: '#c9ccd2' },
    sea: (a, b) => `radial-gradient(46rem 27rem at 22% -8rem,${a},#141518 52%,${b})`,
    shape: { tl: '.035em', tz: .94, ra: 2, rb: 2, halt: 'linear-gradient(transparent,var(--bg) 45%)' },
    scene: { exp: .98, env: .5, key: '#e8eeff', keyI: 1.9, at: [16, 15, 16], rim: '#cfd8ee', rimI: .9, pit: '#0c0d10' },
    accents: [['Perla', '#dcdde0'], ['Candela', '#e8cfa0'], ['Medusa', '#dcbbe2'], ['Plancton', '#a3d8dc']],
  },
};

const rgb = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16) / 255), lin = v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4, gam = v => v <= .0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - .055;
const lum = c => { const [r, g, b] = rgb(c).map(lin); return .2126 * r + .7152 * g + .0722 * b; };
export const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + .05) / (y + .05); };
// OKLCH: si cambia la luminosità senza spostare la tinta.
export function lch(c) {
  const [r, g, b] = rgb(c).map(lin), l = Math.cbrt(.4122214708 * r + .5363325363 * g + .0514459929 * b), m = Math.cbrt(.2119034982 * r + .6806995451 * g + .1073969566 * b), s = Math.cbrt(.0883024619 * r + .2817188376 * g + .6299787005 * b);
  const A = 1.9779984951 * l - 2.428592205 * m + .4505937099 * s, B = .0259040371 * l + .7827717662 * m - .808675766 * s;
  return [.2104542553 * l + .793617785 * m - .0040720468 * s, Math.hypot(A, B), (Math.atan2(B, A) * 180 / Math.PI + 360) % 360];
}
function hex([L, C, h]) {
  for (; ; C -= .004) {  // fuori dai colori dello schermo: si toglie saturazione
    const A = C * Math.cos(h * Math.PI / 180), B = C * Math.sin(h * Math.PI / 180), l = (L + .3963377774 * A + .2158037573 * B) ** 3, m = (L - .1055613458 * A - .0638541728 * B) ** 3, s = (L - .0894841775 * A - 1.291485548 * B) ** 3;
    const v = [4.0767416621 * l - 3.3077115913 * m + .2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - .3413193965 * s, -.0041960863 * l - .7034186147 * m + 1.707614701 * s];
    if (C <= 0 || v.every(x => x > -.0005 && x < 1.0005)) return '#' + v.map(x => Math.round(Math.max(0, Math.min(1, gam(Math.max(0, x)))) * 255).toString(16).padStart(2, '0')).join('');
  }
}
// Schiarisce o scurisce c quanto basta per arrivare a min su tutti i fondi.
export function fit(c, backs, min) {
  const ok = x => backs.every(b => ratio(x, b) >= min), d = lum(backs[0]) < .18 ? .01 : -.01; if (ok(c)) return c;
  const q = lch(c); let x = c; for (let i = 0; i < 100 && !ok(x); i++) { q[0] = Math.max(0, Math.min(1, q[0] + d)); x = hex(q); } return x;
}
// Il rosso resta a stop e guasti: un accento in quella fascia di tinta passa al colore vicino.
const RED = [12, 47];
export function accent(id, want) {
  const { page: p, accents } = THEMES[id]; let c = want || accents[0][1], note = '';
  const q = lch(c); if (q[1] > .06 && q[2] > RED[0] && q[2] < RED[1]) { q[2] = q[2] < 30 ? RED[0] - 14 : RED[1] + 20; c = hex(q); note = 'red'; }
  const x = fit(c, [p.sf, p.bg, p.soft, p.soft2], 4.5); if (x != c) note ||= THEMES[id].dark ? 'light' : 'dark';
  return { color: x, note };
}
export const on = c => ratio(c, '#0a1230') > ratio(c, '#ffffff') ? '#0a1230' : '#ffffff';

// Tutte le variabili CSS di un tema. Senza pagina, così le usa anche la prova dei contrasti.
export function vars(id, want) {
  const x = THEMES[id], p = x.page, a = accent(id, want).color, k = x.ko || FAULT, v = { ...SHAPE, ...x.shape, knob: on(a), tick: x.dark ? p.bg : '#ffffff', okon: x.dark ? '#0a1230' : '#ffffff', ...p, acc: a, on: on(a) };
  for (const [q, s] of [['h', x.hero], ['k', k]]) { for (const n in s) if (n != 'bg') v[`${q}-${n}`] = s[n]; v[q + '-acc'] = fit(a, s.bg, 3); }
  const sea = (s, e) => `${e ? e + ',' : ''}${s}`, edge = x.edge?.(p.bg);
  v['h-sea'] = sea(x.sea(...x.hero.bg), edge); v['k-sea'] = sea(x.ko ? x.sea(...k.bg) : `linear-gradient(${k.bg})`, edge);
  BRIGHT.forEach((c, i) => { v['l' + i] = x.dark ? c : fit(DEEP[i], [p.sf], 3); v['h-l' + i] = id == 'notte' ? c : fit(lum(x.hero.bg[1]) < .18 ? c : DEEP[i], x.hero.bg, 3); v['k-l' + i] = c; });
  return v;
}

// Stile comune alle due pagine: la testata ha i suoi colori, che possono essere opposti a quelli della pagina.
const swap = q => ['ink', 'mut', 'sub', 'hl', 'warn', 'bad', 'dat', 'spark', 'acc', 'sea', ...BRIGHT.map((_, i) => 'l' + i)].map(n => `--${n}:var(--${q}-${n})`).join(';');
export const SKIN = `
html{scrollbar-color:var(--sb);overflow-x:hidden}.big label{flex-wrap:wrap}.big .hd h2{font-size:calc(1.5rem*var(--tz))}.big .hd .b{flex:none}.big .bd{overflow-wrap:break-word}
.sea{${swap('h')};color:var(--ink)}.sea.ko{${swap('k')}}.sea::before{content:"";position:absolute;z-index:-1;inset:0 var(--bleed) var(--tail);background:var(--sea)}
.top #st{margin-left:auto}.apb{display:flex;align-items:center;justify-content:center;gap:.45rem;min-width:44px;min-height:44px;margin-right:-.6rem;padding:0 .6rem;background:none;border:0;color:var(--mut);font-size:.95rem}.apb svg{width:1.35rem;height:1.35rem;flex:none}@media(max-width:599px){.apb span{position:absolute;clip-path:inset(50%);width:1px;height:1px;overflow:hidden}}@media(max-width:1500px){body:has(:is(#ap,#dlg)[open]) .apb span{position:absolute;clip-path:inset(50%);width:1px;height:1px;overflow:hidden}}@media(hover:hover){.apb:hover{color:var(--ink)}}
.fl{display:flex;flex-wrap:wrap;gap:.5rem;margin:.9rem 0 .4rem}.fl button{min-height:2.75rem;padding:.3rem 1rem;border-radius:calc(2rem*var(--ra)) calc(2rem*var(--rb));border:var(--lw) solid var(--bd);background:none;color:var(--mut)}.fl :is([aria-pressed=true],[aria-checked=true]){background:var(--ink);color:var(--on);border-color:transparent;font-weight:700}
#ap{--l:var(--acc);--pick:var(--acc);z-index:6;box-shadow:0 -14px 44px color-mix(in srgb,var(--shade) 34%,transparent)}#ap .hd{padding:.7rem 1.25rem .6rem}#ap .hd>div{flex-wrap:wrap;gap:.4rem .8rem}#ap .hd span{display:flex;gap:.5rem;margin-left:auto}#apt{font-size:calc(1.6rem*var(--tz));outline:0}.big #ap .hd .b{min-height:44px;padding:.3rem .65rem;font-size:.9rem}#ap h3{display:flex;flex-wrap:wrap;justify-content:space-between;gap:0 1rem;margin:1.1rem 0 .35rem}#ap h3 span{font-weight:400}#ap .fl{margin:.3rem 0}#ap .bd{padding-top:.9rem}
.tms{display:flex;gap:.7rem;margin:0 -1.25rem;padding:.35rem 1.25rem .7rem;overflow-x:auto;scroll-padding:1.25rem;scrollbar-width:thin}
.tm{position:relative;flex:none;width:9.4rem;height:9.6rem;padding:0;overflow:hidden;text-align:left;border:0;border-radius:calc(.9rem*var(--ra)) calc(.9rem*var(--rb));background:var(--bg);color:var(--h-ink);box-shadow:0 0 0 1px color-mix(in srgb,var(--ink) 30%,transparent)}.tm[aria-checked=true]{outline:3px solid var(--pick);outline-offset:3px}.tm:focus-visible{outline:3px dashed var(--pick);outline-offset:3px}
.tm i,.tm b,.tm span,.tm canvas{position:absolute}.tm .s{inset:0 0 1.5rem;background:var(--h-sea)}.tm .n{left:.75rem;top:.7rem;font-size:calc(1.2rem*var(--tz));white-space:nowrap}.tm small{position:absolute;left:.75rem;top:2.75rem;font-size:.8rem;color:var(--h-mut)}.tm b{left:.75rem;top:3.6rem;font:var(--nw) 1.7rem/1 var(--nf);font-variant-numeric:lining-nums tabular-nums}.tm .k{left:.75rem;top:2.6rem;width:3.1rem;border-top:var(--lw) solid var(--h-hl)}.tm .a{left:.75rem;bottom:.45rem;width:3.1rem;height:.85rem;background:var(--acc);border-radius:calc(.35rem*var(--ra)) calc(.35rem*var(--rb))}
.tm canvas{right:0;bottom:.55rem;width:4.2rem;height:7.05rem;background:var(--stage);filter:var(--cast)}
.sws{display:flex;flex-wrap:wrap;gap:.55rem}.sws button,.sws label{position:relative;flex:none;width:2.9rem;height:2.9rem;min-height:0;margin:0;padding:0;border:0;border-radius:50%;background:var(--c);box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--ink) 35%,transparent)}.sws [aria-checked=true],.sws .it{outline:3px solid var(--ink);outline-offset:2px}.sws :focus-visible{outline:3px dashed var(--ink);outline-offset:2px}
.sws label{display:grid;place-content:center;cursor:pointer;background:var(--soft)}.sws label.it{background:var(--c)}.sws label svg{width:1.4rem;height:1.4rem;color:var(--ink)}.sws label.it svg{color:var(--on)}.sws input{position:absolute;inset:0;width:100%;height:100%;min-height:0;padding:0;opacity:0;cursor:pointer}.sws label:focus-within{outline:3px dashed var(--ink);outline-offset:2px}
#ap .sz{gap:.4rem}#ap .sz button{padding-inline:.8rem}#ap .sz button:nth-child(2){font-size:1.12rem}#ap .sz button:nth-child(3){font-size:1.25rem}
@media(max-width:799px){#ap{max-height:56dvh}body:has(#ap[open]) main{padding-bottom:62dvh}body:has(#ap[open])>.halt{visibility:hidden}}
@media(min-width:800px){.tms{display:grid;grid-template-columns:repeat(auto-fill,minmax(8.6rem,1fr));overflow:visible}.tm{width:auto}#ap{box-shadow:-20px 0 60px color-mix(in srgb,var(--shade) 40%,transparent)}#ap .halt{display:none}body:has(#ap[open]) :is(.sea,main){padding-right:29.5rem}body:has(#ap[open])>.halt{right:28rem}}
@media(min-width:1000px){body:has(#ap[open]) .sea{max-width:none}}@media(min-width:1000px) and (max-width:1500px){body:has(#ap[open]) :is(.sea.duo,.sea:has(#sc)){grid-template-columns:minmax(13rem,17rem) minmax(0,1fr);gap:0 1.5rem}body:has(#ap[open]) h1{font-size:calc(2.4rem*var(--tz))}}`;

// ---------- preferenze ----------
const KEY = 'coralchemy-look', SIZES = [1, 1.15, 1.3], BASE = { theme: 'notte', acc: {}, size: 1, hide: [] };
let P = structuredClone(BASE), was = null, app = {};
// Solo valori riconosciuti: la memoria del browser può contenere quelli di una versione diversa.
function clean(j) {
  const o = structuredClone(BASE); if (!j || typeof j != 'object') return o;
  if (Object.hasOwn(THEMES, j.theme)) o.theme = j.theme; if (SIZES.includes(j.size)) o.size = j.size;
  for (const id in THEMES) if (/^#[0-9a-f]{6}$/i.test(j.acc?.[id])) o.acc[id] = j.acc[id];
  if (Array.isArray(j.hide)) o.hide = j.hide.filter(k => typeof k == 'string'); return o;
}
export const scene = () => ({ ...SCENE, ...THEMES[P.theme].scene });
// Una lettura tolta dalla testata ricompare da sola se il sensore non dà più dati.
export const shows = (key, trouble) => trouble || !P.hide.includes(key);
function apply() {
  const id = P.theme, r = document.documentElement, v = vars(id, P.acc[id]); for (const k in v) r.style.setProperty('--' + k, v[k]);
  r.style.colorScheme = THEMES[id].dark ? 'dark' : 'light'; r.style.fontSize = P.size == 1 ? '' : P.size * 100 + '%'; r.classList.toggle('big', P.size > 1);
  let m = document.querySelector('meta[name=theme-color]'); if (!m) { m = document.createElement('meta'); m.name = 'theme-color'; document.head.append(m); } m.content = THEMES[id].hero.bg[0];
  dispatchEvent(new Event('resize'));  // grafici e scena 3D si ridisegnano come a un cambio di misura
}
export function boot() { try { P = clean(JSON.parse(localStorage.getItem(KEY))); } catch (e) { /* senza memoria: tema di base */ } apply(); }
function change(x) { Object.assign(P, x); try { localStorage.setItem(KEY, JSON.stringify(P)); } catch (e) { /* vale finché la pagina è aperta */ } apply(); fill(); app.redraw?.(); }

// ---------- pannello ----------
const $ = s => document.querySelector(s), DROP = 'M12 2.6c3.6 4.4 6.3 7.7 6.3 11.4a6.3 6.3 0 0 1-12.6 0C5.7 10.3 8.4 7 12 2.6Z';
const keys = box => { box.onkeydown = e => { const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key], B = [...box.querySelectorAll('[role=radio]')], i = B.indexOf(document.activeElement); if (!d || i < 0) return; e.preventDefault(); const b = B[(i + d + B.length) % B.length]; b.focus(); b.click(); }; };
const mark = (b, y) => { b.setAttribute('aria-checked', y); b.tabIndex = y ? 0 : -1; };
// readings(): [chiave, nome] da scegliere, se ce ne sono; shot(): [canvas, quanti riquadri] della scena, niente finché non è disegnata; redraw(): ridisegna la pagina.
export function mount(o) {
  app = o; const top = $('.top'), halt = $('body>.halt')?.outerHTML || '';
  top.insertAdjacentHTML('beforeend', `<button class="apb" id="apo" aria-haspopup="dialog" aria-label="${t('Aspetto')}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${DROP}" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M12 2.6v17.7a6.3 6.3 0 0 0 6.3-6.3C18.3 10.3 15.6 7 12 2.6Z" fill="currentColor"/></svg><span>${t('Aspetto')}</span></button>`);
  $('dialog').insertAdjacentHTML('beforebegin', `<dialog class="sheet" id="ap" aria-labelledby="apt"><div class="hd"><div><h2 id="apt" tabindex="-1" autofocus>${t('Aspetto')}</h2><span><button class="b" id="apu">${t('Annulla')}</button><button class="b" id="apc">${t('Chiudi')}</button></span></div><p class="msg" role="alert"></p></div><div class="bd">
<div class="tms" role="radiogroup" aria-label="${t('Tema')}">${Object.entries(THEMES).map(([id, x]) => `<button class="tm" role="radio" data-v="${id}" aria-label="${t(x.name)}"><span class="s"></span><span class="n">${t(x.name)}</span><i class="k"></i><small></small><b></b><canvas aria-hidden="true"></canvas><i class="a"></i></button>`).join('')}</div>
<h3 id="aph">${t('Colore dei comandi')}<span class="m" id="apn"></span></h3><div class="sws" role="radiogroup" aria-labelledby="aph"></div><p class="m" id="apw" role="status"></p>
<h3 id="aps">${t('Testo')}</h3><div class="fl sz" role="radiogroup" aria-labelledby="aps">${[t('Normale'), t('Grande'), t('Più grande')].map((n, i) => `<button role="radio" data-v="${SIZES[i]}">${n}</button>`).join('')}</div>
<section id="apr" hidden><h3 id="apl">${t('Letture in testa')}</h3><div class="fl" role="group" aria-labelledby="apl"></div></section></div>${halt}</dialog>`);
  const d = $('#ap'), T = $('.tms'), W = $('.sws'), Z = $('.sz'), R = $('#apr .fl'), hit = f => e => { const b = e.target.closest('button'); if (b) f(b.dataset.v, b); };
  $('#apo').onclick = () => d.open ? close() : open(); $('#apc').onclick = close; $('#apu').onclick = () => { change(structuredClone(was)); close(); };
  d.onkeydown = e => { if (e.key == 'Escape') { e.preventDefault(); close(); } };
  T.onclick = hit(theme => change({ theme })); W.onclick = hit(v => change({ acc: { ...P.acc, [P.theme]: v } })); Z.onclick = hit(v => change({ size: +v }));
  R.onclick = hit(k => change({ hide: P.hide.includes(k) ? P.hide.filter(x => x != k) : [...P.hide, k] }));
  W.oninput = e => change({ acc: { ...P.acc, [P.theme]: e.target.value } }); [T, W, Z].forEach(keys);
}
// Non è modale: sotto si continua a scorrere e a vedere la pagina che cambia.
function open() { was = structuredClone(P); $('#ap .msg').textContent = ''; fill(); $('#ap').show(); thumbs(); $('.tm[aria-checked=true]').scrollIntoView({ block: 'nearest', inline: 'center' }); }
function close() { const d = $('#ap'), back = d.contains(document.activeElement); d.close(); if (back) $('#apo').focus(); }
function fill() {
  if (!$('#ap')) return; const id = P.theme, { accents } = THEMES[id], a = P.acc[id] || accents[0][1], one = accents.find(x => x[1] == a), got = accent(id, a), W = $('.sws');
  for (const b of $('.tms').children) { mark(b, b.dataset.v == P.theme); const v = vars(b.dataset.v, P.acc[b.dataset.v]); for (const k in v) b.style.setProperty('--' + k, v[k]); }
  if (W.dataset.t != id) { W.dataset.t = id; W.innerHTML = accents.map(([n, c]) => `<button role="radio" data-v="${c}" aria-label="${t(n)}" style="--c:${c}"></button>`).join('') + `<label><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg><input type="color" aria-label="${t('Un altro colore')}"></label>`; }
  for (const b of W.querySelectorAll('button')) mark(b, b.dataset.v == a); if (!one) W.firstChild.tabIndex = 0;
  const l = W.lastChild; l.className = one ? '' : 'it'; l.style.setProperty('--c', got.color); if (document.activeElement != l.lastChild) l.lastChild.value = a;
  $('#apn').textContent = one ? t(one[0]) : t('Scelto da te');
  $('#apw').textContent = { '': '', red: t('Il rosso è riservato a stop e guasti: uso il colore più vicino.'), light: t('Schiarito quanto basta per leggerlo bene.'), dark: t('Scurito quanto basta per leggerlo bene.') }[got.note];
  for (const b of $('.sz').children) mark(b, b.dataset.v == P.size);
  const L = app.readings?.() || [], g = $('#apr .fl'); $('#apr').hidden = !L.length;
  if (g.children.length != L.length) { g.replaceChildren(...L.map(([k, n]) => { const b = document.createElement('button'); b.dataset.v = k; b.textContent = n; return b; })); }
  for (const b of g.children) b.setAttribute('aria-pressed', !P.hide.includes(b.dataset.v));
  $('#apu').disabled = !was || JSON.stringify(was) == JSON.stringify(P);
}
// Miniature con la pompa (o la sonda) e il numero che ci sono davvero in pagina.
export async function thumbs() {
  if (!$('#ap')?.open) return; const [from, n] = app.shot() || [], v = $('.rd b,.u>b'), name = v?.parentNode.querySelector('span'), flat = !from && $('.flat') && await import('./art.js');
  for (const b of $('.tms').children) {
    b.querySelector('b').textContent = v?.firstChild?.data || ''; b.querySelector('small').textContent = name?.textContent || '';
    const c = b.querySelector('canvas'), x = c.getContext('2d'), k = Math.min(devicePixelRatio || 1, 2); if (flat) { flat.head(c, 'kfs', '#f4f5f2', '#f0d62e'); continue; } if (!from) continue;
    c.width = c.clientWidth * k; c.height = c.clientHeight * k; const w = from.width / n; x.drawImage(from, 0, 0, w, from.height, 0, 0, c.width, c.height);
  }
}
