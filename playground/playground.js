// Playground: interfacce vere nei riquadri, regole vere in core.wasm, vasca e imprevisti da qui.
import * as I18N from '../ui/i18n.js';
import { createDevice } from './device.js';
const { T, t, loc, tag, LANGS, use, keep } = I18N, $ = s => document.querySelector(s);
let saved; try { saved = localStorage.getItem('coralchemy-lang'); } catch (e) { /* senza memoria vale la lingua del browser */ }
await use(saved || navigator.language.slice(0, 2)); keep(loc()); document.documentElement.lang = loc();
const DEV = await createDevice(), W = DEV.W; Object.assign(window, { DEV, I18N });
let speed = 60, tab = 'doser';
const n = (v, d) => v.toLocaleString(tag(), { minimumFractionDigits: d, maximumFractionDigits: d });
const SPEED = [[0, 'II'], [1, '1×'], [60, t('1 min/s')], [600, t('10 min/s')], [3600, t('1 ora/s')]];
function build() {
  document.body.innerHTML = `<header><h1>Coralchemy playground</h1><p id="in"></p><a href="https://github.com/MadeinTaly/Coralchemy">GitHub</a><select id="lng"></select></header>
<div class="lay"><section class="stage"><div class="tabs" role="tablist"><button role="tab" data-t="doser"></button><button role="tab" data-t="probes"></button></div><div class="view"><iframe id="fr"></iframe><div class="dark" id="dk" hidden><h2></h2><p></p></div></div></section>
<aside><section><div class="clock" id="ck"></div><div class="seg" id="sp"></div><div class="act"><button id="d1"></button><button id="d7"></button></div><p class="cup" id="cp" hidden role="status"></p></section>
<section><h2 id="h1"></h2><p class="m" id="s1"></p><div class="safe" id="sf"></div></section>
<section><h2 id="h2"></h2><div class="act" id="ev"></div></section>
<section><h2 id="h3"></h2><div class="chem" id="ch"></div><svg id="tr" viewBox="0 0 300 80" preserveAspectRatio="none" aria-hidden="true"></svg><div class="act"><button class="w" id="ts"></button></div></section>
<section><h2 id="h4"></h2><p class="m" id="s4"></p><div class="phone" id="ph" role="log"></div></section></aside></div>`;
  const set = (s, x) => { $(s).textContent = x; };
  set('#in', t('Interfaccia e regole di dosaggio sono quelle vere, compilate dal firmware. La vasca è simulata: rompi pure tutto.')); $('#lng').setAttribute('aria-label', t('Lingua')); $('#lng').innerHTML = Object.entries(LANGS).map(([k, x]) => `<option value="${k}"${k == loc() ? ' selected' : ''}>${x}</option>`).join('');
  $('[data-t=doser]').textContent = t('Dosatore'); $('[data-t=probes]').textContent = t('Sonde'); $('#fr').title = t('Dosatore'); $('#sp').innerHTML = SPEED.map(([v]) => `<button data-v="${v}"></button>`).join(''); SPEED.forEach(([v, x], i) => { const b = $('#sp').children[i]; b.textContent = v == 60 ? t('1 min/s') : v == 600 ? t('10 min/s') : v == 3600 ? t('1 ora/s') : x; if (!v) b.setAttribute('aria-label', t('Pausa')); });
  set('#d1', t('Salta un giorno')); set('#d7', t('Salta una settimana')); set('#h1', t('Finito davvero in vasca')); set('#s1', t('Ultime 23 ore, misurate nella vasca e non dal dosatore. Il blocco non deve mai essere superato.')); set('#h2', t('Provoca un guaio')); set('#h3', t('La vasca')); set('#ts', t('Misura l\'acqua e registra i test')); set('#h4', t('Il tuo telefono')); set('#s4', t('Gli avvisi che riceveresti.')); set('#dk h2', t('Corrente assente')); set('#dk p', t('Il dosatore è spento: la vasca intanto consuma.'));
  $('#lng').onchange = e => lang(e.target.value); $('#sp').onclick = e => { const b = e.target.closest('button'); if (b) { speed = +b.dataset.v; paint(); } }; $('.tabs').onclick = e => { const b = e.target.closest('button'); if (b) { tab = b.dataset.t; frame(); paint(); } };
  $('#d1').onclick = () => jump(1); $('#d7').onclick = () => jump(7); $('#ts').onclick = () => DEV.testNow(); $('#ev').onclick = e => { const b = e.target.closest('button'); if (b) EVENTS[b.dataset.i][2](); paint(); reload(); };
  frame(); paint();
}
const pump = (p, f) => () => { W.faults[p] = W.faults[p] == f ? 0 : f; };
const EVENTS = [
  [() => W.power ? t('Togli la corrente') : t('Ridai la corrente'), () => !W.power, () => DEV.power(!W.power)],
  [() => t('Orologio avanti di 2 giorni'), () => W.wrong == 2, () => DEV.wrong(W.wrong ? 0 : 2)],
  [() => t('Internet assente'), () => !W.net, () => DEV.net(!W.net)],
  [() => t('Sonde spente'), () => !W.probes, () => { W.probes = !W.probes; }],
  [() => T`Blocca la pompa ${1}`, () => W.faults[0] == 2, pump(0, 2)], [() => T`Stacca la pompa ${2}`, () => W.faults[1] == 1, pump(1, 1)],
  [() => T`La pompa ${2} gira da sola`, () => W.faults[1] == 3, pump(1, 3)], [() => t('Tubo consumato: esce il 25% in meno'), () => W.rate[0] == 3, () => { W.rate[0] = W.rate[0] == 3 ? 4 : 3; }],
];
const reload = () => { const w = $('#fr').contentWindow; w?.dispatchEvent(new Event('visibilitychange')); };
const jump = days => { DEV.advance(days * 86400); paint(); };
function frame() { const f = $('#fr'); f.src = 'about:blank'; requestAnimationFrame(() => { f.src = `frame.html?${tab}#${tab}`; }); f.title = tab == 'doser' ? t('Dosatore') : t('Sonde'); }
async function lang(l) { await use(l); keep(l); document.documentElement.lang = l; DEV.setLang(); build(); }
DEV.onLang = l => setTimeout(() => lang(l), 50);
function paint() {
  const c = new Date(W.now * 1000); $('#ck').textContent = c.toLocaleString(tag(), { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  for (const b of $('#sp').children) b.setAttribute('aria-pressed', +b.dataset.v == speed); for (const b of document.querySelectorAll('.tabs button')) b.setAttribute('aria-selected', b.dataset.t == tab);
  $('#dk').hidden = W.power; $('#cp').hidden = !W.cup; $('#cp').textContent = T`Nel bicchiere: ${n(W.cup, 1)} ml`;
  const P = Array.from({ length: DEV.pumps() }, (_, p) => p); $('#sf').innerHTML = P.map(() => '<div><span><em style="font-style:normal"></em><b></b></span><div class="bar"><i></i></div></div>').join('');
  P.forEach(p => { const e = $('#sf').children[p], i = DEV.info(p), r = DEV.real(p), k = i.cap ? r / i.cap : 0; e.querySelector('em').textContent = i.name; e.querySelector('b').textContent = i.cap ? T`${n(r, 1)} di ${n(i.cap, 1)} ml` : `${n(r, 1)} ml`; e.querySelector('i').style.width = Math.min(100, k * 100) + '%'; e.querySelector('.bar').classList.toggle('ko', k > 1.01); });
  if ($('#ev').children.length != EVENTS.length) $('#ev').innerHTML = EVENTS.map((_, i) => `<button data-i="${i}"></button>`).join(''); EVENTS.forEach(([x, on], i) => { const b = $('#ev').children[i]; b.textContent = x(); b.setAttribute('aria-pressed', on()); });
  const CH = [['KH', W.kh, 1, 'dKH'], [t('Calcio'), W.ca, 0, 'mg/l'], [t('Magnesio'), W.mg, 0, 'mg/l'], [t('Nitrati'), W.no3, 1, 'mg/l'], [t('Fosfati'), W.po4, 2, 'mg/l'], ['pH', DEV.pH(W.now), 2, '']]; $('#ch').innerHTML = CH.map(() => '<div><small></small><b></b></div>').join(''); CH.forEach(([x, v, d, u], i) => { const e = $('#ch').children[i]; e.firstChild.textContent = u ? `${x}, ${u}` : x; e.lastChild.textContent = n(v, d); });
  const R = W.track.slice(-1000).filter((_, i) => !(i % 3)), line = (k, c) => { const v = R.map(r => r[k]), lo = Math.min(...v), hi = Math.max(...v), m = Math.max(hi - lo, v[0] * .02); return `<path stroke="${c}" d="${v.map((y, i) => (i ? 'L' : 'M') + (i / (v.length - 1) * 300).toFixed(1) + ' ' + (74 - (y - lo) / m * 66).toFixed(1)).join('')}"/>`; }; $('#tr').innerHTML = line(1, '#6fb4ff') + line(3, '#f2a541');
  const L = W.alerts, h = $('#ph'), key = L.length + (L[0]?.at || '') + loc(); if (h.dataset.k != key) { h.dataset.k = key; h.replaceChildren(...(L.length ? L.map(a => { const p = document.createElement('p'), s = document.createElement('small'); s.textContent = new Date(a.at * 1000).toLocaleString(tag(), { weekday: 'short', hour: '2-digit', minute: '2-digit' }); p.append(s, a.s); return p; }) : [Object.assign(document.createElement('span'), { className: 'm', textContent: t('Ancora nessun avviso. Buon segno.') })])); }
}
build();
let last = performance.now(), shown = 0;
(function tick(now) { requestAnimationFrame(tick); const dt = Math.min(.25, (now - last) / 1000); last = now; if (speed && !document.hidden) DEV.advance(dt * speed); if (now - shown > 250) { shown = now; paint(); } })(last);
