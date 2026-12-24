// Interfaccia completa delle sonde. La carica il loader di "/" sull'ESP; se non arriva, l'ESP passa a /mini.
(async () => {
'use strict';
const BASE = (document.currentScript?.src || '').replace(/[^/]*$/, '');
const { t: tr, T, loc, tag, dom, follow, keep, picker, boot } = await import((BASE || './') + 'i18n.js'); await boot();
const CSS = `
@font-face{font-family:Forum;src:url(${BASE}fonts/forum-400.woff2) format("woff2");font-display:swap}
@font-face{font-family:"Alegreya Sans";font-weight:400;src:url(${BASE}fonts/alegreya-sans-400.woff2) format("woff2");font-display:swap;size-adjust:108%}
@font-face{font-family:"Alegreya Sans";font-weight:700;src:url(${BASE}fonts/alegreya-sans-700.woff2) format("woff2");font-display:swap;size-adjust:108%}
:root{color-scheme:dark;--bg:#050b1e;--sf:#0c1530;--soft:#18244a;--ink:#f3ecdd;--mut:#9fabd0;--acc:#f2a541;--on:#0a1230;--bd:#22305c;--bad:#ff8a7d;--warn:#f7c26b;--ok:#4fc894}
*{box-sizing:border-box;min-width:0}[hidden]{display:none!important}html{-webkit-text-size-adjust:100%}
body{margin:0;background:var(--bg);color:var(--ink);font:1.02rem/1.45 "Alegreya Sans","Segoe UI",sans-serif;font-feature-settings:"lnum";overflow-x:clip}
h1,h2,.n{font-family:Forum,Georgia,serif;font-weight:400;line-height:1.08;margin:0}h2{font-size:1.7rem}h3{font-size:1.15rem;margin:1.7rem 0 .4rem}p{margin:.35rem 0}a{color:var(--acc)}
button,input{font:inherit;color:inherit}button{cursor:pointer;-webkit-tap-highlight-color:transparent}button:disabled{opacity:.45;cursor:default}:focus-visible{outline:3px solid var(--acc);outline-offset:3px}
.sea{position:relative;padding:calc(1.1rem + env(safe-area-inset-top)) 0 1.5rem;background:radial-gradient(90% 32rem at 50% 0,#0e2150,#050b1e00)}.sea.ko{background:radial-gradient(90% 32rem at 50% 0,#5a1420,#050b1e00)}.in{max-width:70rem;margin:auto;padding:0 1.25rem}
.top{display:flex;justify-content:space-between;align-items:center;gap:1rem;min-height:2.75rem}.top .n{font-size:1.35rem;letter-spacing:.01em}#st{text-align:right;color:var(--mut);font-size:.95rem;font-variant-numeric:tabular-nums}
h1{font-size:clamp(2.1rem,6vw,3.6rem);margin:1.1rem 0 .3rem;max-width:22ch;text-wrap:balance}#sub{color:#c3cef0;margin:0 0 1.3rem;min-height:1.45em;font-size:1.1rem}
#p{display:flex;flex-wrap:wrap;gap:1rem 2.6rem}.u{flex:1 1 9rem;max-width:22rem;text-align:left;padding:.6rem 0 .3rem;background:none;border:0;border-top:1px solid #ffffff2e;border-radius:0}@media(hover:hover){.u:hover{border-top-color:var(--acc)}}
.u .n{display:block;font:inherit;color:var(--mut)}.u b{display:block;font:400 clamp(2.5rem,9vw,3.6rem)/1.05 Forum,Georgia,serif;font-variant-numeric:tabular-nums;white-space:nowrap}.u b i{font:400 1.1rem "Alegreya Sans",sans-serif;margin-left:.3rem;color:var(--mut)}.u small{display:block;color:var(--mut);font-size:.96rem;min-height:1.45em}.u .sp{display:block;width:100%;height:2.2rem;margin-top:.3rem}.u .sp path{fill:none;stroke:#7fb4ff;stroke-width:1.8;vector-effect:non-scaling-stroke;stroke-linejoin:round}
.u.al{border-top-color:var(--warn)}.u.al small{color:var(--warn);font-weight:700}.u.ko{border-top-color:var(--bad)}.u.ko small{color:var(--bad);font-weight:700}.u.of b{opacity:.45}
#sc{margin:1.2rem auto 0;width:100%;max-width:calc(var(--k)*27rem)}#sc canvas{display:block;width:100%;aspect-ratio:var(--r,1.2);cursor:pointer}.flat #sc{display:none}
@media(min-width:1000px){.sea{display:grid;grid-template-columns:minmax(19rem,25rem) minmax(0,1fr);gap:0 3rem;align-items:center;max-width:84rem;margin:auto;padding-inline:2rem;min-height:calc(100vh - 5rem)}.flat .sea{grid-template-columns:1fr;min-height:0}.in{margin:0;padding:0;align-self:start}#sc{max-width:none;width:min(100%,(100vh - 8rem)*var(--r));margin:.5rem auto 0}#p{flex-direction:column;margin-top:2.2rem;gap:1.6rem}.u{flex:none;width:100%}.u .sp{height:3.2rem}h1{font-size:3.4rem;margin-top:3rem}.flat #p{flex-direction:row}.flat .u{flex:1}}
main{max-width:80rem;margin:1.5rem auto 0;padding:0 1.25rem calc(2rem + env(safe-area-inset-bottom))}.cards{display:grid;gap:1rem;grid-template-columns:repeat(auto-fit,minmax(min(100%,19rem),1fr));align-items:start}
.c{background:var(--sf);border:1px solid var(--bd);border-radius:24px;padding:1.4rem}
.big{font:400 2.6rem/1.1 Forum,Georgia,serif;font-variant-numeric:tabular-nums}.bar{height:.7rem;border-radius:1rem;background:var(--soft);position:relative;margin:.7rem 0 .3rem}.bar i{position:absolute;inset:0 auto 0 0;border-radius:1rem;background:var(--ok);transition:width .6s}.bar[data-h="1"] i{background:var(--warn)}.bar[data-h="2"] i{background:var(--bad)}
.lng{justify-content:center!important;color:var(--mut);margin-top:1.4rem}.b{font-weight:700;min-height:3rem;padding:.45rem 1.15rem;border:1px solid var(--bd);border-radius:.9rem;background:var(--soft);color:var(--ink)}.pr{background:var(--acc);color:var(--on);border-color:transparent}.wide{width:100%;margin-top:.7rem}
.offline #p,.offline #sc,.offline .cards,.offline .bd{filter:grayscale(1);opacity:.6}
#nd{display:grid;gap:.6rem;margin-top:.8rem}#nd a{display:block;padding:.8rem 1.1rem;background:var(--bg);border:1px solid var(--bd);border-left:6px solid var(--ok);border-radius:18px;color:inherit;text-decoration:none}#nd a[data-v="1"]{border-left-color:var(--warn)}#nd a[data-v="2"]{border-left-color:var(--bad)}#nd a.old{opacity:.55;border-left-color:var(--mut)}#nd b,#nd span{display:block}#nd span{color:var(--mut)}
.m{color:var(--mut)}.warn{color:var(--warn);font-weight:700}.msg:empty{display:none}.msg{color:var(--bad);font-weight:700}.msg.ok{color:#7fdcae}#msg{margin:0 0 .8rem;padding:.7rem 1rem;background:var(--sf);border-radius:1rem}
dialog{color:var(--ink);background:var(--sf);border:0;padding:0}dialog::backdrop{background:#020618a6}@media(min-width:800px){#cd::backdrop{background:#02061840}}
.sheet{position:fixed;inset:auto 0 0;width:100%;max-width:none;max-height:92dvh;margin:0;overflow:auto;overscroll-behavior:contain;border-radius:28px 28px 0 0}.sheet[open]{animation:up .24s ease-out}@keyframes up{from{transform:translateY(3rem);opacity:0}}@media(min-width:800px){.sheet{inset:0 0 0 auto;width:32rem;height:100dvh;max-height:none;border-radius:28px 0 0 28px}.sheet[open]{animation-name:side}@keyframes side{from{transform:translateX(3rem);opacity:0}}}
.hd{position:sticky;top:0;z-index:2;padding:1.1rem 1.25rem .8rem;background:var(--sf);border-bottom:3px solid var(--acc)}.hd>div{display:flex;justify-content:space-between;align-items:center;gap:1rem}.bd{padding:.8rem 1.25rem calc(1.6rem + env(safe-area-inset-bottom))}
.row{display:flex;flex-wrap:wrap;gap:.6rem;margin:.7rem 0}.row .b{flex:1}label{display:flex;justify-content:space-between;align-items:center;gap:1rem;min-height:3rem;margin:.35rem 0}label input{width:8.5rem;flex:none}
input{background:var(--bg);border:1px solid var(--bd);border-radius:.8rem;padding:.5rem .75rem;min-height:3rem;font-size:16px}input[type=checkbox]{appearance:none;position:relative;width:3.2rem;min-height:1.8rem;height:1.8rem;padding:0;border-radius:1rem;background:var(--bd);cursor:pointer;transition:background .2s}input[type=checkbox]::after{content:"";position:absolute;top:.2rem;left:.25rem;width:1.3rem;height:1.3rem;border-radius:50%;background:#fff;transition:transform .2s}input[type=checkbox]:checked{background:var(--acc)}input[type=checkbox]:checked::after{transform:translateX(1.3rem)}
.cs{display:block;width:100%;touch-action:pan-y;font-size:13px;overflow:visible}.cs text{fill:var(--mut)}.cs .g{stroke:var(--bd)}.cs .ln{fill:none;stroke:var(--acc);stroke-width:2.2;stroke-linejoin:round}.cs .cu{stroke:var(--ink)}.cs .lm{stroke:var(--bad);stroke-dasharray:6 5;stroke-width:1.5}#cr{min-height:1.45em;font-variant-numeric:tabular-nums}
.st{list-style:none;padding:0;margin:.6rem 0 1.2rem}.st li{display:flex;gap:.8rem;align-items:center;color:var(--mut);padding:.35rem 0}.st i{flex:none;display:grid;place-items:center;width:2rem;height:2rem;border-radius:50%;border:2px solid var(--bd);font-style:normal}.st .ok i{background:var(--ok);border-color:var(--ok);color:#0a1230}.st .cu{color:var(--ink);font-weight:700}.st .cu i{border-color:var(--acc)}
.live{display:grid;grid-template-columns:auto minmax(0,1fr);gap:1rem;align-items:center;padding:1rem;margin:1rem 0;background:var(--bg);border-radius:20px}.live svg{width:4.6rem;height:4.6rem}.live circle{fill:none;stroke-width:9;stroke:var(--bd)}.live circle+circle{stroke:var(--warn);stroke-linecap:round;transition:stroke-dasharray .5s}.live.go circle+circle{stroke:var(--ok)}
summary{cursor:pointer;padding:.7rem 0;font-weight:700}table{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums}td,th{text-align:right;padding:.4rem 0;border-bottom:1px solid var(--bd);font-weight:400}td:first-child,th:first-child{text-align:left}th{color:var(--mut)}pre{white-space:pre-wrap;overflow-wrap:anywhere;color:var(--mut);font-size:.85rem}.lk{margin-top:1.4rem}
#ask{width:min(27rem,calc(100% - 2rem));margin:auto;padding:1.5rem;border-radius:26px 26px 12px 26px;border:1px solid var(--bd)}#ask p{font-size:1.15rem;margin:.6rem 0 1.4rem}#ask .bs{display:flex;gap:.7rem;justify-content:flex-end}#ask.hard{background:#5b1018;color:#fff;border:3px solid #ff8a7d}#ask.hard .bs{flex-direction:column-reverse}#ask.hard .b{width:100%}#ask.hard #no{background:#fff;color:#3a0a10}#ask.hard #yes{background:none;color:#fff;border:2px solid #ff8a7d}#ask.hard :focus-visible{outline-color:#fff}
.err{max-width:28rem;margin:22vh auto;padding:1rem;text-align:center}@media(prefers-reduced-motion:reduce){*,*::before,*::after{animation:none!important;transition:none!important}}`;

const HTML = `<header class="sea" id="sea"><div class="in"><div class="top"><span class="n">Sonde</span><p id="st" role="status"></p></div><h1 id="hl"></h1><p id="sub"></p><div id="p"></div></div><div id="sc"><canvas aria-hidden="true"></canvas></div></header>
<main><p class="msg" id="msg" role="alert"></p><div class="cards">
<section class="c"><h2>Taratura del pH</h2><div class="big" id="sl"></div><div class="bar" id="sb"><i></i></div><p id="sh"></p><p id="sd" class="m"></p><button class="b pr wide" id="cgo" data-cmd></button></section>
<section class="c" id="nx"><h2>Altri dispositivi</h2><nav id="nd" aria-label="Altri dispositivi"></nav><p class="m" id="n0">Nessuno si è ancora fatto sentire. Quelli accesi compaiono da soli in pochi secondi.</p></section>
<section class="c"><h2>Diagnostica</h2><table><thead><tr><th>Ingresso<th>Tensione<th>Oscilla<tbody id="vt"></table><p class="m" id="dg"></p><details><summary>Correggi la temperatura</summary><p class="m">Metti un termometro affidabile accanto alla sonda e scrivi quanto segna.</p><label>Il termometro segna (°C)<input id="tr" type="text" inputmode="decimal"></label><button class="b wide" id="ts" data-cmd>Correggi</button></details>
<details><summary>Valori di taratura a mano</summary><form id="vf" novalidate><label>Volt a pH 7<input name="v7" type="text" inputmode="decimal"></label><label>Volt a pH 4<input name="v4" type="text" inputmode="decimal"></label><label>Correzione temperatura (°C)<input name="toff" type="text" inputmode="text"></label><div class="row"><button class="b" data-cmd>Salva valori</button><button class="b" type="button" id="fa" data-cmd>Valori di fabbrica</button></div></form></details>
<details id="ld"><summary>Registro</summary><pre id="log"></pre><button class="b" id="lo" hidden>Righe precedenti</button></details></section></div>
<p class="lk"><a href="/wifi">WiFi e interfaccia</a> · <a href="/mini">Pagina minima</a> · <span class="m" id="fw"></span></p><p class="m">Coralchemy di MadeinTaly, AGPL-3.0. <a href="https://github.com/MadeinTaly/Coralchemy">Codice sorgente</a></p></main>
<dialog class="sheet" id="pd" aria-labelledby="pn"><div class="hd"><div><h2 id="pn"></h2><button class="b" data-close>Chiudi</button></div><p class="msg" data-msg role="alert"></p></div><div class="bd"><h3 style="margin-top:.4rem">Ultimi 3 giorni</h3><p id="cr" role="status"></p><svg class="cs" id="cs" tabindex="0" role="img" aria-label="Grafico degli ultimi 3 giorni. Frecce per scorrere i valori."></svg><p class="m" id="mm"></p>
<h3>Avvisi</h3><form id="f" novalidate><label>Avvisa sotto<input name="lo" type="text" inputmode="decimal" placeholder="mai"></label><label>Avvisa sopra<input name="hi" type="text" inputmode="decimal" placeholder="mai"></label><label>Margine per il rientro<input name="hyst" type="text" inputmode="decimal"></label><label>Solo se dura almeno (minuti)<input name="minutes" type="text" inputmode="numeric"></label><p class="m" id="ex" role="status"></p><label>Monitoraggio acceso<input type="checkbox" name="on"></label><button class="b pr wide" data-cmd>Salva</button></form></div></dialog>
<dialog class="sheet" id="cd" aria-labelledby="ct"><div class="hd"><div><h2 id="ct">Taratura del pH</h2><button class="b" id="cc">Annulla</button></div><p class="msg" data-msg role="alert"></p></div><div class="bd"><ol class="st" id="cg"></ol><p id="cx"></p><div class="live" id="lv"><svg viewBox="0 0 80 80" aria-hidden="true"><circle cx="40" cy="40" r="33"/><circle cx="40" cy="40" r="33" pathLength="100" stroke-dasharray="0 100" transform="rotate(-90 40 40)"/></svg><div><div class="big" id="lb"></div><p id="lt" role="status"></p></div></div><label id="bl">pH scritto sulla busta<input id="bp" type="text" inputmode="decimal"></label><button class="b pr wide" id="cn"></button><p class="m" id="cm"></p></div></dialog>
<dialog id="ask" aria-labelledby="at" aria-describedby="aq"><h2 id="at"></h2><p id="aq"></p><div class="bs"><button class="b" id="no">Annulla</button><button class="b pr" id="yes"></button></div></dialog>`;

const $ = s => document.querySelector(s), num = (v, d = 2) => v == null ? '—' : v.toLocaleString(tag(), { minimumFractionDigits: d, maximumFractionDigits: d });
// Virgola e punto accettati; vuoto o testo = null.
const dec = e => { const s = e.value.trim().replace(',', '.'); return /^-?\d+(\.\d+)?$/.test(s) ? +s : null; };
const ago = s => s < 90 ? s + ' s' : s < 5400 ? Math.round(s / 60) + tr(' min') : s < 172800 ? Math.round(s / 3600) + tr(' ore') : Math.round(s / 86400) + tr(' giorni');
const two = n => String(n).padStart(2, '0'), when = t => new Date(t * 1000).toLocaleString(tag(), { weekday: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
const HEALTH = [tr('Sonda in buono stato'), tr('Sonda da tenere d\'occhio'), tr('Sonda da cambiare')], INPUT = [tr('Temperatura'), 'pH', tr('Libero'), tr('Riferimento')];
let S, fails = 0, okAt = 0, sel = -1, ser = null, cx = null, logFirst = 0; const dirty = new Set();
const down = () => fails > 1, clock = () => { const d = new Date(okAt); return two(d.getHours()) + ':' + two(d.getMinutes()); };

function ask(j) {
  const a = $('#ask'), y = $('#yes');
  a.className = j.serious ? 'hard' : ''; $('#at').textContent = j.serious ? tr('Attenzione') : tr('Confermi?'); $('#aq').textContent = j.question; y.textContent = j.action || tr('Procedi');
  y.disabled = !!j.serious; const t = j.serious && setTimeout(() => y.disabled = false, 2000);  // non si accetta con un doppio tocco
  a.returnValue = ''; a.showModal(); $('#no').focus();
  return new Promise(r => a.onclose = () => { clearTimeout(t); r(a.returnValue == 'yes'); });
}
function say(t, ok) { const o = document.querySelector('dialog.sheet[open]'), m = o ? o.querySelector('[data-msg]') : $('#msg'); m.className = 'msg' + (ok ? ' ok' : ''); m.textContent = t; }
async function post(u, b = {}, okText = '') {
  say('');
  try {
    for (;;) {
      const r = await fetch(u, { method: 'POST', headers: { 'X-Coralchemy': '1', 'Content-Type': 'application/json' }, body: JSON.stringify(b) }), t = await r.text(); let j = {};
      try { j = JSON.parse(t); } catch (e) { /* risposta non JSON: si mostra il testo */ }
      if (r.status == 409 && j.confirm > (b.confirm || 0)) { if (!await ask(j)) return false; b.confirm = j.confirm; continue; }
      if (!r.ok) throw Error(j.error || (r.status == 401 ? tr('Password richiesta: utente admin') : t || tr('Errore ') + r.status));
      break;
    }
    await load(); say(okText, true); return true;
  } catch (e) { const t = e instanceof TypeError ? tr('Sonde non raggiungibili: comando non confermato') : e.message; say(t[0].toUpperCase() + t.slice(1)); return false; }
}
function need(e, what, empty) { const v = dec(e); if (v == null && !(empty && !e.value.trim())) { say(tr('Scrivi un numero: ') + what); e.focus(); return undefined; } return v; }

// ---------- pagina ----------
const tuning = p => S.cal.on && p.key == 'ph';
function note(p) { return tuning(p) ? tr('In taratura: gli altri non la vedono') : !p.on ? tr('Monitoraggio spento') : !S.adc ? tr('Non disponibile') : p.fault || p.value == null ? tr('Sonda staccata o guasta') : p.alarm > 0 ? tr('Troppo alto') : p.alarm < 0 ? tr('Troppo basso') : trend(p); }
function trend(p) {  // confronto con un'ora fa
  const c = ser ? ser.cols.indexOf(p.key) : -1; if (c < 0) return '';
  const now = S.now || Date.now() / 1000, old = ser.rows.filter(r => r[c + 1] != null && r[0] <= now - 3300 && r[0] > now - 5400).at(-1); if (!old) return '';
  const d = p.value - old[c + 1], tiny = p.key == 'ph' ? .03 : .15; return Math.abs(d) < tiny ? tr('Stabile nell\'ultima ora') : T`${d > 0 ? tr('Sale') : tr('Scende')}: ${d > 0 ? '+' : '−'}${num(Math.abs(d), p.dec)} in un'ora`;
}

// ---------- sonde in 3D ----------
const COL = { ph: '#6fb4ff', temp: '#4fd6c0' }, MORE = ['#b57bf0', '#ff6b9d', '#d9c02e'], SPAN = { ph: [7.4, 8.8], temp: [20, 30] };  // fascia del quadrante: normale per una vasca marina, allargata dalle soglie
const calm = matchMedia('(prefers-reduced-motion:reduce)'), wideQ = matchMedia('(min-width:800px)');
let stage = null, models = [], dirty3 = true, px = 0, py = 0, tx = 0, ty = 0;
Promise.all([import((BASE || './') + 'probes3d.js'), document.fonts.load('20px Forum').catch(() => 0), document.fonts.load('20px "Alegreya Sans"').catch(() => 0)]).then(([m]) => { stage = m.createStage(); feed(); requestAnimationFrame(frame); }).catch(e => { console.warn('3D non disponibile', e); document.body.classList.add('flat'); });
function feed() {  // passa lo stato ai modelli, solo se è cambiato
  if (!stage || !S) return;
  let extra = 0; const C = S.cal, bag = C.on ? C.points[0].ok && C.points[1].ok ? null : !C.points[0].ok ? 0 : 1 : null;
  const now = S.probes.map(p => {
    const ko = p.on && !tuning(p) && (p.fault || p.value == null), show = p.on && p.value != null, s = SPAN[p.key] || [p.min, p.max];
    let lo = Math.min(s[0], p.lo ?? s[0]), hi = Math.max(s[1], p.hi ?? s[1]); const m = (hi - lo) * .06; if (p.lo != null && p.lo <= s[0]) lo -= m; if (p.hi != null && p.hi >= s[1]) hi += m;
    const at = v => (v - lo) / (hi - lo);
    return { key: p.key, color: COL[p.key] || MORE[extra++ % MORE.length], name: p.name, unit: p.unit, text: show ? num(p.value, p.dec) : '—', off: !show || down(), alarm: !!(ko || p.on && p.alarm), k: show && !tuning(p) ? Math.max(0, Math.min(1, at(p.value))) : ko ? 1 : 0, lo: p.lo == null ? null : at(p.lo), hi: p.hi == null ? null : at(p.hi), bag: tuning(p) && bag != null ? 'pH ' + (dec($('#bp')) == null ? '?' : num(dec($('#bp')), 1).replace(/,0$/, '')) : null };
  }), j = JSON.stringify(now);
  if (j == feed.j) return;
  feed.j = j; models = models.filter((m, i) => m.key == now[i]?.key); now.forEach((x, i) => { if (!models[i]) { models[i] = stage.probe(x.key); models[i].key = x.key; } models[i].set(x); });
  const r = now.length / stage.ratio, b = $('#sea').style; b.setProperty('--r', r.toFixed(4)); b.setProperty('--k', now.length); dirty3 = true;
}
let last3 = 0, idle3 = 0;  // idle3: pausa dopo un disegno lento, così un telefono debole resta reattivo
function frame(t) {
  requestAnimationFrame(frame);
  if (document.hidden || document.querySelector('dialog[open]') && !wideQ.matches || t - last3 < 30 || t < idle3) return;
  last3 = t;
  let move = false; if (!calm.matches) { px += (tx - px) * .08; py += (ty - py) * .08; move = Math.abs(tx - px) + Math.abs(ty - py) > .004; }
  if (!move && !dirty3) return;
  const c = $('#sc canvas'); if (!c) return; const b = c.getBoundingClientRect(); if (b.bottom < 0 || b.top > innerHeight) return;
  dirty3 = false; const t0 = performance.now(); stage.draw(c, models, px, py);
  const ms = performance.now() - t0; if (ms > 40) idle3 = performance.now() + Math.min(2000, ms * 4);
}
addEventListener('pointermove', e => { if (e.pointerType == 'mouse') { tx = e.clientX / innerWidth * 2 - 1; ty = 1 - e.clientY / innerHeight * 2; } }, { passive: true });
addEventListener('resize', () => { dirty3 = true; }); addEventListener('scroll', () => { dirty3 = true; }, { passive: true });

function draw() {
  const g = $('#p'), off = down();
  if (g.children.length != S.probes.length) { g.innerHTML = S.probes.map(p => `<button class="u" aria-haspopup="dialog"><span class="n"></span><b></b><small></small><svg class="sp" viewBox="0 0 300 50" preserveAspectRatio="none" aria-hidden="true"><path/></svg></button>`).join(''); [...g.children].forEach((u, i) => u.onclick = () => open(i)); }
  S.probes.forEach((p, i) => {
    const u = g.children[i], ko = p.on && !tuning(p) && (p.fault || p.value == null), v = u.querySelector('b'), show = p.on && p.value != null;
    u.className = 'u' + (ko ? ' ko' : !p.on || tuning(p) ? ' of' : p.alarm ? ' al' : ''); u.querySelector('.n').textContent = p.name; u.querySelector('small').textContent = note(p);
    v.textContent = show ? num(p.value, p.dec) : '—'; if (p.unit && show) { const e = document.createElement('i'); e.textContent = p.unit; v.append(e); }
    const c = ser ? ser.cols.indexOf(p.key) : -1; u.querySelector('.sp path').setAttribute('d', c < 0 ? '' : line(c, 300, 5, 45).d);
  });
  const bad = S.probes.find(p => p.on && !tuning(p) && (p.fault || p.value == null)), al = S.probes.find(p => p.on && p.alarm), C = S.cal;
  $('#hl').textContent = off ? T`Nessun contatto dalle ${clock()}` : !S.adc ? tr('Il convertitore non risponde') : bad ? T`${bad.name}: sonda da controllare` : C.on ? tr('Taratura in corso') : al ? `${al.name} ${al.alarm > 0 ? tr('troppo alto') : tr('troppo basso')}` : S.probes.every(p => !p.on) ? tr('Monitoraggio spento') : tr('Tutto nella norma');
  $('#sub').textContent = off ? tr('I valori sono quelli dell\'ultimo contatto.') : !S.adc ? tr('Controlla i fili dell\'ADS1115: riprova da solo ogni 10 secondi.') : bad ? tr('Controlla cavo e connettore della sonda.') : !S.probes.some(p => p.lo != null || p.hi != null) ? tr('Nessuna soglia impostata: tocca un valore per ricevere avvisi.') : '';
  $('#sea').classList.toggle('ko', off || !S.adc || !!bad); document.body.classList.toggle('offline', off); $('#st').textContent = S.time_ok ? S.time : tr('Ora sconosciuta'); $('#fw').textContent = 'Firmware ' + S.fw;
  $('#sl').textContent = T`Pendenza ${num(C.slope, 0)}%`; const b = $('#sb'); b.dataset.h = C.health; b.firstChild.style.width = Math.max(4, Math.min(100, C.slope)) + '%'; $('#sh').textContent = HEALTH[C.health]; $('#sh').className = C.health ? 'warn' : '';
  $('#sd').textContent = (C.days == null ? tr('Data dell\'ultima taratura sconosciuta.') : C.days == 0 ? tr('Tarata oggi.') : T`Tarata ${C.days == 1 ? tr('ieri') : T`${C.days} giorni fa`}.`) + (C.days > C.remind ? tr(' È ora di rifarla.') : '') + T` Scarto a pH 7: ${num(C.offset, 0)} mV.`; $('#sd').className = C.days > C.remind ? 'warn' : 'm'; $('#cgo').textContent = C.on ? tr('Continua la taratura') : tr('Tara la sonda');
  $('#vt').innerHTML = S.v.map((v, i) => `<tr><td>A${i} ${INPUT[i]}<td>${v == null ? '—' : num(v, 4) + ' V'}<td>${S.span[i] == null ? '—' : num(S.span[i] * 1000, 1) + ' mV'}`).join(''); $('#dg').textContent = T`Oscillazione degli ultimi 30 secondi. Segnale WiFi ${S.rssi} dBm. Accesa da ${ago(S.uptime_s)}.`;
  const e = $('#vf').elements; for (const k of ['v7', 'v4', 'toff']) set(e[k], num(C[k], k == 'toff' ? 2 : 4));
  feed(); nodes(); if ($('#pd').open) panel(); if ($('#cd').open) { guide(); feed(); } if (!off) document.querySelectorAll('[data-cmd]').forEach(x => x.disabled = false); else document.querySelectorAll('[data-cmd],#cn').forEach(x => x.disabled = true); if (!S.adc) $('#cgo').disabled = true;
}
const set = (el, v) => { if (!dirty.has(el) && document.activeElement != el) el.type == 'checkbox' ? el.checked = v : el.value = v; };
function nodes() {
  const g = $('#nd'), N = (S.nodes || []).filter(n => /^(\d{1,3}\.){3}\d{1,3}$/.test(n.ip)); $('#n0').hidden = N.length > 0;
  while (g.children.length > N.length) g.lastChild.remove(); while (g.children.length < N.length) g.insertAdjacentHTML('beforeend', '<a><b></b><span></span><span></span></a>');
  N.forEach((n, i) => { const e = g.children[i], old = n.age_s > 60, [t, s, w] = e.children; if (n.ip == '0.0.0.0') e.removeAttribute('href'); else e.href = `http://${n.ip}/`; e.className = old ? 'old' : ''; e.dataset.v = n.level; t.textContent = n.title || n.node; s.textContent = old ? tr('Nessun contatto da ') + ago(n.age_s) : n.text || [tr('Tutto a posto'), tr('Da controllare'), tr('Problema')][n.level] || ''; w.textContent = old ? '' : { radio: tr('Collegato via radio'), wifi: tr('Collegato via WiFi'), entrambe: tr('Collegato via radio e WiFi') }[n.via] || ''; });
}

// ---------- grafico e soglie ----------
// Oltre 30 minuti senza campioni la linea si interrompe.
function line(c, w, y0, y1, x0 = 0, more = []) {
  const pts = ser.rows.filter(r => r[c + 1] != null); if (pts.length < 2) return { d: '', pts };
  const t1 = pts.at(-1)[0], t0 = Math.min(pts[0][0], t1 - 3600), vs = pts.map(p => p[c + 1]).concat(more); let lo = Math.min(...vs), hi = Math.max(...vs); const pad = Math.max((hi - lo) * .12, .05); lo -= pad; hi += pad;
  const x = t => x0 + (t - t0) / (t1 - t0) * (w - x0), y = v => y1 - (v - lo) / (hi - lo) * (y1 - y0);
  return { pts, lo, hi, t0, t1, x, y, d: pts.map((p, i) => (i && p[0] - pts[i - 1][0] < 1800 ? 'L' : 'M') + x(p[0]).toFixed(1) + ' ' + y(p[c + 1]).toFixed(1)).join('') };
}
async function series() { try { let rows = [], cols = [], since = 0, j; do { const r = await fetch('/api/history?since=' + since); if (!r.ok) throw Error(r.status); j = await r.json(); cols = j.cols; rows = rows.concat(j.rows); if (j.next <= since) break; since = j.next; } while (since < j.seq); ser = { cols, rows }; draw(); if ($('#pd').open) chart(); } catch (e) { console.warn('storico non disponibile', e); } }
function open(i) { sel = i; cx = null; dirty.clear(); const d = $('#pd'); d.showModal(); say(''); d.scrollTop = 0; panel(); chart(); }
function panel() {
  const p = S.probes[sel], e = $('#f').elements, t = v => v == null ? '' : num(v, p.dec); $('#pn').textContent = p.name;
  set(e.lo, t(p.lo)); set(e.hi, t(p.hi)); set(e.hyst, num(p.hyst, 2)); set(e.minutes, p.minutes); set(e.on, p.on); explain();
}
function explain() {
  const p = S.probes[sel], e = $('#f').elements, lo = dec(e.lo), hi = dec(e.hi), m = dec(e.minutes), h = dec(e.hyst), u = p.unit ? ' ' + p.unit : '';
  $('#ex').textContent = lo == null && hi == null ? tr('Nessun avviso sui valori. Se la sonda si guasta ti avviso comunque.') : m == null || h == null ? tr('Completa margine e minuti.') : T`Avviso se ${[lo != null && T`scende sotto ${num(lo)}${u}`, hi != null && T`sale sopra ${num(hi)}${u}`].filter(Boolean).join(' o ')} per ${m} minuti di fila. ` + (h ? T`Rientra con ${num(h)}${u} di margine.` : '');
}
function chart() {
  const p = S.probes[sel], svg = $('#cs'), w = svg.clientWidth, H = 230, c = ser ? ser.cols.indexOf(p.key) : -1, lim = [p.lo, p.hi].filter(v => v != null), L = c < 0 ? { pts: [] } : line(c, w - 6, 12, H, 46, lim), u = p.unit ? ' ' + p.unit : '';
  if (L.pts.length < 2) { svg.innerHTML = ''; svg.style.height = 0; $('#mm').textContent = ''; $('#cr').textContent = tr('Ancora pochi dati: il grafico si riempie con un punto ogni 10 minuti.'); return; }
  let o = ''; for (let i = 0; i < 4; i++) { const v = L.lo + (L.hi - L.lo) * (i + .5) / 4, y = L.y(v); o += `<line class="g" x1="46" x2="${w - 6}" y1="${y}" y2="${y}"/><text x="40" y="${y + 4}" text-anchor="end">${num(v, p.dec)}</text>`; }
  const step = L.t1 - L.t0 > 90000 ? (w < 480 ? 86400 : 43200) : 21600, off = new Date(L.t1 * 1000).getTimezoneOffset() * 60;
  for (let t = Math.ceil((L.t0 - off) / step) * step + off; t <= L.t1; t += step) { const x = L.x(t); o += `<line class="g" x1="${x}" x2="${x}" y1="12" y2="${H}"/>`; if (x < w - 44) o += `<text x="${x + 4}" y="${H + 17}">${(t - off) % 86400 ? new Date(t * 1000).toLocaleTimeString(tag(), { hour: '2-digit', minute: '2-digit' }) : new Date(t * 1000).toLocaleDateString(tag(), { weekday: 'short', day: 'numeric' })}</text>`; }
  for (const v of lim) o += `<line class="lm" x1="46" x2="${w - 6}" y1="${L.y(v)}" y2="${L.y(v)}"/>`;
  svg.innerHTML = o + `<path class="ln" d="${L.d}"/><line class="cu" y1="12" y2="${H}" visibility="hidden"/>`; svg.style.height = H + 24 + 'px'; svg.setAttribute('viewBox', `0 0 ${w} ${H + 24}`);
  const vs = L.pts.map(q => q[c + 1]); $('#mm').textContent = `Minimo ${num(Math.min(...vs), p.dec)}, media ${num(vs.reduce((a, b) => a + b) / vs.length, p.dec)}, massimo ${num(Math.max(...vs), p.dec)}${u}.` + (lim.length ? tr(' Tratteggio: soglie.') : '');
  const show = i => { cx = Math.max(0, Math.min(L.pts.length - 1, i)); const q = L.pts[cx], x = L.x(q[0]), l = svg.querySelector('.cu'); l.setAttribute('x1', x); l.setAttribute('x2', x); l.setAttribute('visibility', 'visible'); $('#cr').textContent = `${when(q[0])}: ${num(q[c + 1], p.dec)}${u}`; };
  svg.onpointermove = svg.onpointerdown = e => { const X = e.clientX - svg.getBoundingClientRect().left; let b = 0; L.pts.forEach((q, i) => { if (Math.abs(L.x(q[0]) - X) < Math.abs(L.x(L.pts[b][0]) - X)) b = i; }); show(b); };
  svg.onkeydown = e => { const m = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (m) { e.preventDefault(); show(cx + m); } }; show(cx == null ? L.pts.length - 1 : cx);
}

// ---------- taratura guidata ----------
const STEPS = [tr('Prepara la sonda'), tr('Prima busta'), tr('Seconda busta'), tr('Controlla e salva')];
let last = -1;
function guide() {
  const C = S.cal, k = !C.on ? 0 : !C.points[0].ok ? 1 : !C.points[1].ok ? 2 : 3, b = $('#cn'), full = Math.min(1, C.samples / 30), inp = $('#bp'), ph = S.probes.find(p => p.key == 'ph');
  if (k != last) { last = k; inp.value = k == 1 ? '7' : k == 2 ? '10' : ''; $('#cg').innerHTML = STEPS.map((t, i) => `<li class="${i == k ? 'cu' : i < k ? 'ok' : ''}"><i>${i < k ? '✓' : i + 1}</i>${t}</li>`).join(''); }
  $('#cx').textContent = [tr('Ti servono due buste di soluzione tampone, di solito pH 7 e pH 10, e acqua per sciacquare. Dura circa 5 minuti. Le pompe del dosatore non dipendono da questa sonda.'), tr('Sciacqua la sonda, scuotila senza strofinare il bulbo e mettila nella prima busta. Aspetta che la lettura si fermi.'), tr('Sciacqua di nuovo la sonda e mettila nella seconda busta.'), tr('Le due letture sono registrate. Salva, poi rimetti la sonda in vasca.')][k];
  $('#lv').hidden = k != 1 && k != 2; $('#bl').hidden = k != 1 && k != 2; $('#lv').classList.toggle('go', C.stable); $('#lv circle+circle').setAttribute('stroke-dasharray', full * 100 + ' 100'); $('#lb').textContent = S.v[ph.ch] == null ? '—' : num(S.v[ph.ch], 4) + ' V';
  $('#lt').textContent = S.v[ph.ch] == null ? tr('Sonda muta: controlla il cavo') : C.stable ? tr('Ferma: puoi registrare') : C.samples < 30 ? T`Osservo per altri ${30 - C.samples} secondi` : T`Si muove ancora: ${num((S.span[ph.ch] || 0) * 1000, 1)} mV, aspetta sotto 10`;
  b.textContent = [tr('Inizia'), tr('Registra la prima busta'), tr('Registra la seconda busta'), tr('Salva la taratura')][k]; b.disabled = down() || ((k == 1 || k == 2) && !C.stable); b.dataset.k = k;
  $('#cm').textContent = k == 0 ? '' : C.points.filter(p => p.ok).map((p, i) => T`Busta ${i + 1}: pH ${num(p.ph)}, ${num(p.v, 4)} V.`).join(' ') + T` Si chiude da sola fra ${Math.ceil(C.left_s / 60)} min; finché non salvi resta la taratura di prima.`; $('#cc').textContent = k ? tr('Annulla') : tr('Chiudi');
}
async function step() {
  const k = +$('#cn').dataset.k; if (k == 0) return post('/api/cal/start');
  if (k == 3) { if (await post('/api/cal/save')) { $('#cd').close(); say(tr('Taratura salvata: rimetti la sonda in vasca'), true); } return; }
  const ph = need($('#bp'), 'pH scritto sulla busta'); if (ph !== undefined) post('/api/cal/point', { step: k, ph }, tr('Registrata'));
}

// ---------- avvio ----------
async function load() {
  try { const r = await fetch('/api/state', { signal: AbortSignal.timeout(6000) }); if (!r.ok) throw Error('stato ' + r.status); S = await r.json(); if (follow(S.lang)) return; for (const p of S.probes) p.name = tr(p.name); if (fails > 1) series(); fails = 0; okAt = Date.now(); } catch (e) { if (!S) throw e; if (++fails > 1) draw(); return; }
  draw();
}
async function log(before) { try { const r = await fetch('/log' + (before ? '?before=' + before : '')), t = await r.text(); logFirst = +r.headers.get('X-First') || 0; $('#log').textContent = before ? t + $('#log').textContent : t; $('#lo').hidden = !logFirst; } catch (e) { $('#log').textContent = tr('Registro non disponibile'); } }
async function start() {
  document.body.removeAttribute('style'); document.title = tr('Sonde'); document.head.insertAdjacentHTML('beforeend', `<style>${CSS}</style>`); document.body.innerHTML = HTML; dom(document.body); $('main').insertAdjacentHTML('beforeend', picker()); $('#lng').onchange = async e => { const l = e.target.value; if (S?.lang) { if (!await post('/api/lang', { lang: l })) e.target.value = loc(); } else { keep(l); location.reload(); } };
  document.querySelectorAll('[data-close]').forEach(b => b.onclick = () => b.closest('dialog').close()); $('#yes').onclick = () => $('#ask').close('yes'); $('#no').onclick = () => $('#ask').close('');
  const pd = $('#pd'), cd = $('#cd'), clean = f => [...f.elements].forEach(x => dirty.delete(x)); $('#sc canvas').onclick = e => { const b = e.currentTarget.getBoundingClientRect(); open(Math.min(S.probes.length - 1, Math.floor((e.clientX - b.left) / b.width * S.probes.length))); };
  document.oninput = e => { if (e.target.id == 'bp') feed(); if (e.target.closest('form')) dirty.add(e.target); if (pd.open) explain(); };
  const keep = () => dirty.size && !say(tr('Modifiche non salvate: salva, oppure premi Chiudi per scartarle.')); pd.onclick = e => { if (e.target == pd && !keep()) pd.close(); }; pd.oncancel = e => { if (e.target == pd && keep()) e.preventDefault(); }; pd.onclose = () => dirty.clear();
  $('#f').onsubmit = async e => { e.preventDefault(); const x = e.target.elements, b = { key: S.probes[sel].key, on: x.on.checked }; for (const [k, t, o] of [['lo', tr('soglia bassa'), 1], ['hi', tr('soglia alta'), 1], ['hyst', tr('margine')], ['minutes', tr('minuti')]]) if ((b[k] = need(x[k], t, o)) === undefined) return; if (!Number.isInteger(b.minutes)) return say(tr('I minuti sono un numero intero')); if (await post('/api/probe', b, tr('Salvato'))) { clean(e.target); draw(); chart(); } };
  $('#cgo').onclick = () => { last = -1; if (wideQ.matches) scrollTo(0, 0); cd.showModal(); say(''); guide(); feed(); }; $('#cn').onclick = step; $('#cc').onclick = async () => { if (!S.cal.on || await post('/api/cal/cancel')) cd.close(); };
  $('#ts').onclick = async () => { const ref = need($('#tr'), tr('temperatura del termometro')); if (ref !== undefined && await post('/api/cal/temp', { ref }, tr('Temperatura corretta'))) $('#tr').value = ''; };
  $('#vf').onsubmit = async e => { e.preventDefault(); const x = e.target.elements, b = {}; for (const [k, t] of [['v7', tr('volt a pH 7')], ['v4', tr('volt a pH 4')], ['toff', tr('correzione')]]) if ((b[k] = need(x[k], t)) === undefined) return; if (await post('/api/cal/set', b, tr('Valori salvati'))) { clean(e.target); draw(); } };
  $('#fa').onclick = () => post('/api/cal/set', { factory: true }, tr('Valori di fabbrica ripristinati')); $('#ld').ontoggle = () => { if ($('#ld').open) log(); }; $('#lo').onclick = () => log(logFirst); addEventListener('resize', () => { if (pd.open) chart(); });
  try { await load(); window.PROBES_READY = true; } catch (e) { window.PROBES_READY = true;  // l'errore è già a schermo: il loader non deve portare via la pagina
    document.body.innerHTML = '<div class="err"><h1>Le sonde non rispondono</h1><p><a href="/">Riprova</a> · <a href="/mini">Apri la pagina minima</a></p></div>'; console.error(e); return; }
  series(); setInterval(() => { if (!document.hidden) load(); }, 2000); setInterval(() => { if (!document.hidden) series(); }, 300000);
}
start();
})();
