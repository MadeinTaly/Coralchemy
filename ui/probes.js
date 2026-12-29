// Interfaccia completa delle sonde. La carica il loader di "/" sull'ESP; se non arriva, l'ESP passa a /mini.
(async () => {
'use strict';
const BASE = (document.currentScript?.src || '').replace(/[^/]*$/, '');
const from = f => import((BASE || './') + f), I18N = await from('i18n.js'), { t: tr, T, tag, dom, follow, picker } = I18N; await I18N.boot(); const A = await from('themes.js'); A.boot();
const [{ CSS, HTML }, { $, two, ago, say, commands, follower, languagePicker, neighbours, line, chartLine, grid, scrub, noChart, HEIGHT }] = await Promise.all([from('probes.view.js'), from('common.js')]);

const num = (v, d = 2) => v == null ? '—' : v.toLocaleString(tag(), { minimumFractionDigits: d, maximumFractionDigits: d });
// Virgola e punto accettati; vuoto o testo = null.
const dec = e => { const s = e.value.trim().replace(',', '.'); return /^-?\d+(\.\d+)?$/.test(s) ? +s : null; };
const when = t => new Date(t * 1000).toLocaleString(tag(), { weekday: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
const HEALTH = [tr('Sonda in buono stato'), tr('Sonda da tenere d\'occhio'), tr('Sonda da cambiare')], INPUT = [tr('Temperatura'), 'pH', tr('Libero'), tr('Riferimento')];
let S, fails = 0, okAt = 0, sel = -1, ser = null, cx = null, logFirst = 0; const dirty = new Set();
const down = () => fails > 1, clock = () => { const d = new Date(okAt); return two(d.getHours()) + ':' + two(d.getMinutes()); };

const post = commands({ load, lost: tr('Sonde non raggiungibili: comando non confermato') });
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
Promise.all([import((BASE || './') + 'probes3d.js'), document.fonts.load('20px Forum').catch(() => 0), document.fonts.load('20px "Alegreya Sans"').catch(() => 0)]).then(([m]) => { stage = m.createStage(); stage.light(A.scene()); feed(); requestAnimationFrame(frame); }).catch(e => { console.warn('3D non disponibile', e); document.body.classList.add('flat'); A.thumbs(); });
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
let last3 = 0, idle3 = 0, shot = false;  // idle3: pausa dopo un disegno lento, così un telefono debole resta reattivo
function frame(t) {
  requestAnimationFrame(frame);
  if (document.hidden || document.querySelector('dialog[open]:not(#ap)') && !wideQ.matches || t - last3 < 30 || t < idle3) return;
  last3 = t;
  let move = false; if (!calm.matches) { px += (tx - px) * .08; py += (ty - py) * .08; move = Math.abs(tx - px) + Math.abs(ty - py) > .004; }
  if (!move && !dirty3) return;
  const c = $('#sc canvas'); if (!c) return; const b = c.getBoundingClientRect(); if (shot && (b.bottom < 0 || b.top > innerHeight)) return;
  dirty3 = false; const t0 = performance.now(); stage.draw(c, models, px, py); if (!shot) { shot = true; A.thumbs(); }
  const ms = performance.now() - t0; if (ms > 40) idle3 = performance.now() + Math.min(2000, ms * 4);
}
addEventListener('pointermove', e => { if (e.pointerType == 'mouse') { tx = e.clientX / innerWidth * 2 - 1; ty = 1 - e.clientY / innerHeight * 2; } }, { passive: true });
addEventListener('resize', () => { stage?.light(A.scene()); dirty3 = true; });

function draw() {
  const g = $('#p'), off = down();
  if (g.children.length != S.probes.length) { g.innerHTML = S.probes.map(p => `<button class="u" aria-haspopup="dialog"><span class="n"></span><b></b><small></small><svg class="sp" viewBox="0 0 300 50" preserveAspectRatio="none" aria-hidden="true"><path/></svg></button>`).join(''); [...g.children].forEach((u, i) => u.onclick = () => open(i)); }
  S.probes.forEach((p, i) => {
    const u = g.children[i], ko = p.on && !tuning(p) && (p.fault || p.value == null), v = u.querySelector('b'), show = p.on && p.value != null;
    u.className = 'u' + (ko ? ' ko' : !p.on || tuning(p) ? ' of' : p.alarm ? ' al' : ''); u.querySelector('.n').textContent = p.name; u.querySelector('small').textContent = note(p);
    v.textContent = show ? num(p.value, p.dec) : '—'; if (p.unit && show) { const e = document.createElement('i'); e.textContent = p.unit; v.append(e); }
    const c = ser ? ser.cols.indexOf(p.key) : -1; u.querySelector('.sp path').setAttribute('d', c < 0 ? '' : line(ser.rows, c, 300, 5, 45).d);
  });
  const bad = S.probes.find(p => p.on && !tuning(p) && (p.fault || p.value == null)), al = S.probes.find(p => p.on && p.alarm), C = S.cal;
  $('#hl').textContent = off ? T`Nessun contatto dalle ${clock()}` : !S.adc ? tr('Il convertitore non risponde') : bad ? T`${bad.name}: sonda da controllare` : C.on ? tr('Taratura in corso') : al ? `${al.name} ${al.alarm > 0 ? tr('troppo alto') : tr('troppo basso')}` : S.probes.every(p => !p.on) ? tr('Monitoraggio spento') : tr('Tutto nella norma');
  $('#sub').textContent = off ? tr('I valori sono quelli dell\'ultimo contatto.') : !S.adc ? tr('Controlla i fili dell\'ADS1115: riprova da solo ogni 10 secondi.') : bad ? tr('Controlla cavo e connettore della sonda.') : !S.probes.some(p => p.lo != null || p.hi != null) ? tr('Nessuna soglia impostata: tocca un valore per ricevere avvisi.') : '';
  $('#sea').classList.toggle('ko', off || !S.adc || !!bad); document.body.classList.toggle('offline', off); $('#st').textContent = S.time_ok ? S.time : tr('Ora sconosciuta'); $('#fw').textContent = 'Firmware ' + S.fw;
  $('#sl').textContent = T`Pendenza ${num(C.slope, 0)}%`; const b = $('#sb'); b.dataset.h = C.health; b.firstChild.style.width = Math.max(4, Math.min(100, C.slope)) + '%'; $('#sh').textContent = HEALTH[C.health]; $('#sh').className = C.health ? 'warn' : '';
  $('#sd').textContent = (C.days == null ? tr('Data dell\'ultima taratura sconosciuta.') : C.days == 0 ? tr('Tarata oggi.') : T`Tarata ${C.days == 1 ? tr('ieri') : T`${C.days} giorni fa`}.`) + (C.days > C.remind ? tr(' È ora di rifarla.') : '') + T` Scarto a pH 7: ${num(C.offset, 0)} mV.`; $('#sd').className = C.days > C.remind ? 'warn' : 'm'; $('#cgo').textContent = C.on ? tr('Continua la taratura') : tr('Tara la sonda');
  $('#vt').innerHTML = S.v.map((v, i) => `<tr><td>A${i} ${INPUT[i]}<td>${v == null ? '—' : num(v, 4) + ' V'}<td>${S.span[i] == null ? '—' : num(S.span[i] * 1000, 1) + ' mV'}`).join(''); $('#dg').textContent = T`Oscillazione degli ultimi 30 secondi. Segnale WiFi ${S.rssi} dBm. Accesa da ${ago(S.uptime_s)}.`;
  const e = $('#vf').elements; for (const k of ['v7', 'v4', 'toff']) set(e[k], num(C[k], k == 'toff' ? 2 : 4));
  feed(); $('#n0').hidden = neighbours($('#nd'), S.nodes, n => VIA[n.via] || '') > 0; if ($('#pd').open) panel(); if ($('#cd').open) { guide(); feed(); } if (!off) document.querySelectorAll('[data-cmd]').forEach(x => x.disabled = false); else document.querySelectorAll('[data-cmd],#cn').forEach(x => x.disabled = true); if (!S.adc) $('#cgo').disabled = true;
}
const set = follower(dirty), VIA = { radio: tr('Collegato via radio'), wifi: tr('Collegato via WiFi'), entrambe: tr('Collegato via radio e WiFi') };
// ---------- grafico e soglie ----------
async function series() { try { let rows = [], cols = [], since = 0, j; do { const r = await fetch('/api/history?since=' + since); if (!r.ok) throw Error(r.status); j = await r.json(); cols = j.cols; rows = rows.concat(j.rows); if (j.next <= since) break; since = j.next; } while (since < j.seq); ser = { cols, rows }; draw(); if ($('#pd').open) chart(); } catch (e) { console.warn('storico non disponibile', e); } }
function open(i) { sel = i; cx = null; dirty.clear(); const d = $('#pd'); d.showModal(); say(''); d.scrollTop = 0; panel(); chart(); }
function panel() {
  const p = S.probes[sel], e = $('#f').elements, t = v => v == null ? '' : num(v, p.dec); $('#pn').textContent = p.name;
  set(e.lo, t(p.lo)); set(e.hi, t(p.hi)); set(e.hyst, num(p.hyst, 2)); set(e.minutes, p.minutes); set(e.on, p.on); explain();
}
function explain() {
  const p = S.probes[sel], e = $('#f').elements, lo = dec(e.lo), hi = dec(e.hi), m = dec(e.minutes), h = dec(e.hyst), u = p.unit ? ' ' + p.unit : '';
  $('#ex').textContent = lo == null && hi == null ? tr('Nessun avviso sui valori. Se la sonda si guasta ti avviso comunque.') : m == null || h == null ? tr('Completa margine e minuti.') : T`Avviso se ${lo == null ? T`sale sopra ${num(hi)}${u}` : hi == null ? T`scende sotto ${num(lo)}${u}` : T`scende sotto ${num(lo)}${u} o sale sopra ${num(hi)}${u}`} per ${m} minuti di fila. ` + (h ? T`Rientra con ${num(h)}${u} di margine.` : '');
}
function chart() {
  const p = S.probes[sel], svg = $('#cs'), w = svg.clientWidth, c = ser ? ser.cols.indexOf(p.key) : -1, lim = [p.lo, p.hi].filter(v => v != null), L = chartLine(ser?.rows || [], c, w, lim), u = p.unit ? ' ' + p.unit : '';
  if (L.pts.length < 2) { $('#mm').textContent = ''; $('#cr').textContent = noChart(svg); return; }
  const limits = lim.map(v => `<line class="lm" x1="46" x2="${w - 6}" y1="${L.y(v)}" y2="${L.y(v)}"/>`).join('');
  scrub(svg, L, w, HEIGHT + 24, grid(L, w, HEIGHT, v => num(v, p.dec)) + limits + `<path class="ln" d="${L.d}"/>`, cx, (q, i) => { cx = i; $('#cr').textContent = `${when(q[0])}: ${num(q[c + 1], p.dec)}${u}`; }, HEIGHT);
  const vs = L.pts.map(q => q[c + 1]); $('#mm').textContent = T`Minimo ${num(Math.min(...vs), p.dec)}, media ${num(vs.reduce((a, b) => a + b) / vs.length, p.dec)}, massimo ${num(Math.max(...vs), p.dec)}${u}.` + (lim.length ? tr(' Tratteggio: soglie.') : '');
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
  const ph = need($('#bp'), tr('pH scritto sulla busta')); if (ph !== undefined) post('/api/cal/point', { step: k, ph }, tr('Registrata'));
}

// ---------- avvio ----------
async function load() {
  try { const r = await fetch('/api/state', { signal: AbortSignal.timeout(6000) }); if (!r.ok) throw Error('stato ' + r.status); S = await r.json(); if (follow(S.lang)) return; for (const p of S.probes) p.name = tr(p.name); if (fails > 1) series(); fails = 0; okAt = Date.now(); } catch (e) { if (!S) throw e; if (++fails > 1) draw(); return; }
  draw();
}
async function log(before) { try { const r = await fetch('/log' + (before ? '?before=' + before : '')), t = await r.text(); logFirst = +r.headers.get('X-First') || 0; $('#log').textContent = before ? t + $('#log').textContent : t; $('#lo').hidden = !logFirst; } catch (e) { $('#log').textContent = tr('Registro non disponibile'); } }
async function start() {
  document.body.removeAttribute('style'); document.title = tr('Sonde'); document.head.insertAdjacentHTML('beforeend', `<style>${CSS}</style>`); document.body.innerHTML = HTML; dom(document.body); $('main').insertAdjacentHTML('beforeend', picker()); languagePicker(post, () => S?.lang);
  A.mount({ shot: () => shot && [$('#sc canvas'), S.probes.length] });
  document.querySelectorAll('[data-close]').forEach(b => b.onclick = () => b.closest('dialog').close());
  const pd = $('#pd'), cd = $('#cd'), clean = f => [...f.elements].forEach(x => dirty.delete(x)); $('#sc canvas').onclick = e => { const b = e.currentTarget.getBoundingClientRect(); open(Math.min(S.probes.length - 1, Math.floor((e.clientX - b.left) / b.width * S.probes.length))); };
  document.oninput = e => { if (e.target.id == 'bp') feed(); if (e.target.closest('form')) dirty.add(e.target); if (pd.open) explain(); };
  const keep = () => dirty.size && !say(tr('Modifiche non salvate: salva, oppure premi Chiudi per scartarle.')); pd.onclick = e => { if (e.target == pd && !keep()) pd.close(); }; pd.oncancel = e => { if (e.target == pd && keep()) e.preventDefault(); }; pd.onclose = () => dirty.clear();
  $('#f').onsubmit = async e => { e.preventDefault(); const x = e.target.elements, b = { key: S.probes[sel].key, on: x.on.checked }; for (const [k, t, o] of [['lo', tr('soglia bassa'), 1], ['hi', tr('soglia alta'), 1], ['hyst', tr('margine')], ['minutes', tr('minuti')]]) if ((b[k] = need(x[k], t, o)) === undefined) return; if (!Number.isInteger(b.minutes)) return say(tr('I minuti sono un numero intero')); if (await post('/api/probe', b, tr('Salvato'))) { clean(e.target); draw(); chart(); } };
  $('#cgo').onclick = () => { last = -1; if (wideQ.matches) scrollTo(0, 0); cd.showModal(); say(''); guide(); feed(); }; $('#cn').onclick = step; $('#cc').onclick = async () => { if (!S.cal.on || await post('/api/cal/cancel')) cd.close(); };
  $('#ts').onclick = async () => { const ref = need($('#tr'), tr('temperatura del termometro')); if (ref !== undefined && await post('/api/cal/temp', { ref }, tr('Temperatura corretta'))) $('#tr').value = ''; };
  $('#vf').onsubmit = async e => { e.preventDefault(); const x = e.target.elements, b = {}; for (const [k, t] of [['v7', tr('volt a pH 7')], ['v4', tr('volt a pH 4')], ['toff', tr('correzione')]]) if ((b[k] = need(x[k], t)) === undefined) return; if (await post('/api/cal/set', b, tr('Valori salvati'))) { clean(e.target); draw(); } };
  $('#fa').onclick = () => post('/api/cal/set', { factory: true }, tr('Valori di fabbrica ripristinati')); $('#ld').ontoggle = () => { if ($('#ld').open) log(); }; $('#lo').onclick = () => log(logFirst); addEventListener('resize', () => { if (pd.open) chart(); });
  try { await load(); window.PROBES_READY = true; } catch (e) { window.PROBES_READY = true;  // l'errore è già a schermo: il loader non deve portare via la pagina
    document.body.innerHTML = `<div class="err"><h1>${tr('Le sonde non rispondono')}</h1><p><a href="/">${tr('Riprova')}</a> · <a href="/mini">${tr('Apri la pagina minima')}</a></p></div>`; console.error(e); return; }
  addEventListener('visibilitychange', () => { if (!document.hidden) load(); });
  series(); setInterval(() => { if (!document.hidden) load(); }, 2000); setInterval(() => { if (!document.hidden) series(); }, 300000);
}
start();
})();
