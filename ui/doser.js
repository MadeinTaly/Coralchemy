// Interfaccia completa del dosatore. La carica il loader di "/" sull'ESP; se non arriva, l'ESP passa a /mini.
(async () => {
'use strict';
const BASE = (document.currentScript?.src || '').replace(/[^/]*$/, '');
const from = f => import((BASE || './') + f), I18N = await from('i18n.js'), { t: tr, T, tag, dom, follow, picker } = I18N; await I18N.boot(); const A = await from('themes.js'); A.boot();
const [{ CSS, markup }, { $, two, cut, ago, ask, say, commands, follower, languagePicker, neighbours, line, chartLine, grid, scrub, noChart, HEIGHT }] = await Promise.all([from('doser.view.js'), from('common.js')]);
const KINDS = [tr('Altro'), tr('Nitrato'), tr('Fosfato'), tr('Nitrato e fosfato'), tr('Carbonio (etanolo, aceto, NOPOX e simili)'), tr('Carbonio con nutrienti'), tr('Aminoacidi'), tr('Calcio'), tr('Alcalinità (KH)'), tr('Magnesio'), tr('Kalkwasser'), tr('Oligoelementi'), tr('All-For-Reef (tutto in uno)')];

const FAULT = ['', tr('Pompa scollegata: non assorbe corrente'), tr('Pompa bloccata: assorbe troppa corrente'), tr('PERICOLO: la pompa può girare da sola. Stacca subito i 12 V e togli il tubo dalla vasca')];
const num = (v, d = 2, m = 0) => v.toLocaleString(tag(), { maximumFractionDigits: d, minimumFractionDigits: m, useGrouping: false });
// Virgola e punto sono entrambi decimali; vuoto o altro = null.
const dec = el => { const t = el.value.trim().replace(',', '.'); return /^\d+(\.\d*)?$|^\.\d+$/.test(t) ? +t : null; };
const need = (el, what) => { const v = dec(el); if (v == null) { say(T`Scrivi un numero: ${what}`); el.focus(); } return v; };
const cmd = (el, off) => { el.disabled = off || fails > 1; };
const hm = m => two(m / 60 | 0) + ':' + two(m % 60);
const dd = i => { const d = new Date(); d.setHours(12); d.setDate(d.getDate() - i); return d.toLocaleDateString(tag(), { day: '2-digit', month: '2-digit' }); };
const when = t => new Date(t * 1000).toLocaleString(tag(), { weekday: 'short', hour: '2-digit', minute: '2-digit' });
let S, dlg, cdlg, sel = -1, D = null, day = 0, seen = '', ser = { cols: [], rows: [], doses: [] }, ck = '', cx = null, busyWas = false, fails = 0, okAt = Date.now(), dirty = new Set(), rev, guide = false, skipped = new Set(), reon = -1;

// ---------- comandi ----------
// Arresto immediato sulla porta dedicata, poi quello normale per aggiornare la pagina.
const fast = () => { fetch(`http://${location.hostname}:81/stop`, { method: 'POST', headers: { 'X-Coralchemy': '1' } }).catch(() => {}); };
const post = commands({ load, lost: tr('Dosatore non raggiungibile: comando non confermato'), urgent: '/api/stop' });
const conf = (p, x) => ({ pump: sel, rev: p.rev, name: p.name, on: p.on, daily: p.daily, doses: p.doses, start: p.start, end: p.end, label_max: p.label_max, cap: p.cap, ...x });

// ---------- stato ----------
// Fascia oraria: inizio uguale a fine = tutto il giorno.
const span = (a, b) => (b - a + 1440) % 1440 || 1440, mins = t => { const [h, m] = t.split(':'); return h * 60 + +m; };
const wait = p => { let b = 1441; for (let k = 0; k < p.doses; k++) { const s = (p.start + Math.floor(k * span(p.start, p.end) / p.doses)) % 1440; b = Math.min(b, (s - S.minute + 1439) % 1440 + 1); } return b; };
const at = m => hm((S.minute + m) % 1440);
const status = p => p.fault ? FAULT[p.fault] : p.running ? T`In funzione, ancora ${p.left_s} s` : !p.flow ? tr('Da tarare') : !p.cap ? tr('Imposta il massimo') : !p.on ? tr('Programma spento') : S.paused_s ? tr('In pausa') : !S.time_ok ? tr('In attesa dell\'ora') : p.next_ok === false ? T`Blocco raggiunto: la dose delle ${at(wait(p))} salterà` : T`Prossima dose alle ${at(wait(p))}`;
const until = () => S.paused_s > 0 ? T`Riprende ${when(S.now + S.paused_s)}` : S.paused_s < -1 ? tr('Non conosco l\'ora: riparto da solo appena arriva da internet.') : tr('Finché non premi Riprendi.'), nearest = P => P.slice().sort((a, b) => wait(a) - wait(b))[0], due = () => nearest(S.pumps.filter(p => p.on && p.next_ok !== false));
const low = p => p.tank && p.tank_left <= p.tank / 10;
function tank(p) {
  if (!p.tank) return '';
  if (p.tank_left < 1) return tr('Tanica stimata vuota: la pompa può spingere aria');
  const d = p.on && p.daily ? Math.floor(p.tank_left / p.daily) : null;
  return T`Restano ${num(p.tank_left, 0)} di ${num(p.tank, 0)} ml` + (d == null ? '' : d < 1 ? tr(', meno di un giorno') : `, ${d} ${d == 1 ? tr('giorno') : tr('giorni')}`);
}
const OFF = [tr('Nessun contatto dalle '), tr('Il programma può continuare da solo. Per fermare le pompe stacca i 12 V.')], since = () => { const d = new Date(okAt); return two(d.getHours()) + ':' + two(d.getMinutes()); };
function headline() {
  const off = fails > 1, P = S.pumps, bad = P.find(p => p.fault), run = P.find(p => p.running), lo = P.filter(low), cal = P.filter(p => p.cal_days > 30), on = P.filter(p => p.on);
  const nx = due(), full = nearest(on), hold = !!S.paused_s;  // full: tutte le prossime dosi superano il blocco
  $('#sea').classList.toggle('ko', !!bad && !off); $('#sea').classList.toggle('duo', P.length < 3); $('#p').style.setProperty('--k', P.length / 2);
  $('#hl').textContent = off ? OFF[0] + since() : bad ? T`${bad.name}: guasto` : run ? T`Sto dosando: ${run.name}` : hold ? tr('Dosaggio in pausa') : !S.time_ok ? tr('Dosaggio fermo') : nx ? T`Prossima dose alle ${at(wait(nx))}` : full ? tr('Blocco raggiunto') : tr('Nessun programma attivo');
  $('#sub').textContent = off ? OFF[1] : bad ? FAULT[bad.fault] : hold ? until() : !S.time_ok ? tr('Non conosco l\'ora: riparto da solo appena arriva da internet.') : full && !nx ? T`${full.name}: la dose delle ${at(wait(full))} salterà` : lo.length ? T`Tanica quasi vuota: ${lo.map(p => p.name).join(', ')}` : cal.length ? T`Taratura da rifare: ${cal.map(p => p.name).join(', ')}` : run ? T`Ancora ${run.left_s} s` : nx ? `${nx.name}, ${num(nx.daily / nx.doses)} ml` : tr('Tocca una pompa per impostarla.');
}
const key = r => r.node + '/' + r.name;
function reads() {
  const g = $('#rd'), R = (S.readings || []).filter(r => A.shows(key(r), r.value == null || r.age_s > 60));
  while (g.children.length > R.length) g.lastChild.remove();
  while (g.children.length < R.length) g.insertAdjacentHTML('beforeend', '<button class="rd" aria-haspopup="dialog"><span></span><b></b><small></small><svg viewBox="0 0 300 40" preserveAspectRatio="none" aria-hidden="true"><path/></svg></button>');
  R.forEach((r, i) => {
    const e = g.children[i], [n, v, a, s] = e.children, old = r.age_s > 60, ko = r.value == null, c = ser.cols.indexOf(key(r));
    e.onclick = () => openChart(key(r)); e.classList.toggle('old', old || ko); n.textContent = tr(r.name); v.textContent = ko ? '—' : num(r.value, r.dec, r.dec);
    if (r.unit && !ko) { const u = document.createElement('i'); u.textContent = r.unit; v.append(u); }
    a.textContent = old ? T`Nessun dato da ${ago(r.age_s)}, le pompe continuano` : ko ? tr('Sensore guasto') : '';
    s.firstChild.setAttribute('d', line(ser.rows, c, 300, 3, 37).d);
  });
}
// ---------- test dell'acqua ----------
let W = null, wi = 0;
const days = t => Math.floor((S.now - t) / 86400), dago = t => { const d = days(t); return d < 1 ? tr('oggi') : d == 1 ? tr('ieri') : T`${d} giorni fa`; }, tdlg = () => $('#td');
async function loadTests() { try { W = (await (await fetch('/api/tests')).json()).tests; tests(); } catch (e) { /* firmware senza registro: la sezione resta nascosta */ } }
function tests() {
  if (!W || !S) return; $('#tw').hidden = false; const g = $('#tg');
  if (!g.children.length) { g.innerHTML = W.map(() => '<button class="tk1" aria-haspopup="dialog"><span><span></span><small></small></span><b></b></button>').join(''); [...g.children].forEach((e, i) => e.onclick = () => { wi = i; $('#tv').value = ''; $('#tmsg').textContent = ''; $('#tq').value = W[i].every; tdlg().showModal(); testPanel(); }); }
  W.forEach((t, i) => { const e = g.children[i], l = t.rows.at(-1); e.querySelector('span span').textContent = t.name; e.classList.toggle('due', !!(l && t.every && days(l[0]) >= t.every)); e.querySelector('small').textContent = !l ? tr('Nessun test') : e.classList.contains('due') ? T`Da rifare, ultimo ${dago(l[0])}` : T`Ultimo ${dago(l[0])}`; e.querySelector('b').textContent = l ? `${num(+l[1], t.dec, t.dec)} ${t.unit}` : '+'; });
}
function testPanel() {
  const t = W[wi], R = t.rows, p = S.pumps[t.pump], box = $('#ti'), u = t.unit; $('#tn').textContent = t.name; $('#tv').placeholder = u; box.replaceChildren();
  const say2 = (s, c) => { const e = document.createElement('p'); e.textContent = s; if (c) e.className = c; box.append(e); };
  if (R.length > 1) { const [a, b] = R.slice(-2), v = b[1] - a[1], n = (b[0] - a[0]) / 86400; say2(Math.abs(v) < 10 ** -t.dec / 2 ? tr('Stabile') : T`${v > 0 ? tr('Salito') : tr('Sceso')} di ${num(Math.abs(v), t.dec, t.dec)} ${u}`, 'big'); say2(T`in ${num(n, 0)} giorni, dal ${new Date(a[0] * 1000).toLocaleDateString(tag())}.`, 'm'); }
  if (p && t.use != null) {
    say2(T`La vasca consuma circa ${num(t.use, t.dec + 1)} ${u} al giorno.`); const now = p.daily, d = t.daily;
    say2(Math.abs(d - now) < now * .05 ? T`La dose attuale di ${p.name}, ${num(now)} ml al giorno, va bene.` : T`Per tenerlo fermo: ${p.name} da ${num(now)} a circa ${num(d, 1)} ml al giorno. È un'indicazione: decidi tu e cambiala dal programma, poi rifai il test.`, 'warn'); if (t.note) say2(t.note, 'm');
    const b = document.createElement('button'); b.className = 'b wide'; b.textContent = T`Apri ${p.name}`; b.onclick = () => { tdlg().close(); open(t.pump); }; box.append(b);
  } else if (p) say2(t.why || tr('Con due test distanti almeno un giorno calcolo il consumo e la dose che lo copre.'), 'm');
  say2(tr('Misura sempre alla stessa ora, poco prima di una dose: i confronti sono più affidabili.'), 'm');
  const L = $('#tl'); L.replaceChildren(...R.slice().reverse().map(r => { const li = document.createElement('li'), s = document.createElement('span'), x = document.createElement('button'); const on = new Date(r[0] * 1000).toLocaleDateString(tag(), { day: 'numeric', month: 'short' }), what = `${num(+r[1], t.dec, t.dec)} ${u}`; s.textContent = `${on}: ${what}`; x.className = 'b'; x.textContent = tr('Elimina'); x.setAttribute('aria-label', T`Elimina il test del ${on}: ${what}`); x.onclick = async () => await ask({ question: T`Eliminare il test del ${on}: ${what}? Il consumo si ricalcola senza.`, action: tr('Elimina') }) && post('/api/tests', { what: wi, remove: r[0] }, tr('Test eliminato')).then(ok => ok && loadTests().then(testPanel)); li.append(s, x); return li; }));
  const g = $('#tc'), w = g.clientWidth || 340, H = 130; if (R.length < 2) { g.style.height = 0; g.innerHTML = ''; return; }
  const v = R.map(r => +r[1]), lo = Math.min(...v), hi = Math.max(...v), pad = Math.max((hi - lo) * .2, 10 ** -t.dec), t0 = R[0][0], t1 = R.at(-1)[0], X = a => 44 + (a - t0) / (t1 - t0 || 1) * (w - 56), Y = a => 12 + (hi + pad - a) / (hi - lo + 2 * pad) * (H - 24);
  g.style.height = H + 18 + 'px'; g.setAttribute('viewBox', `0 0 ${w} ${H + 18}`); g.innerHTML = `<text x="38" y="${Y(hi) + 4}" text-anchor="end">${num(hi, t.dec, t.dec)}</text>${hi > lo ? `<text x="38" y="${Y(lo) + 4}" text-anchor="end">${num(lo, t.dec, t.dec)}</text>` : ''}<path d="${R.map((r, i) => (i ? 'L' : 'M') + X(r[0]).toFixed(1) + ' ' + Y(+r[1]).toFixed(1)).join('')}" fill="none" style="stroke:var(--acc)" stroke-width="2.2"/>${R.map(r => `<circle cx="${X(r[0]).toFixed(1)}" cy="${Y(+r[1]).toFixed(1)}" r="4.5" style="fill:var(--acc);stroke:var(--sf)" stroke-width="2"/>`).join('')}<text x="44" y="${H + 14}">${new Date(t0 * 1000).toLocaleDateString(tag(), { day: 'numeric', month: 'short' })}</text><text x="${w - 12}" y="${H + 14}" text-anchor="end">${new Date(t1 * 1000).toLocaleDateString(tag(), { day: 'numeric', month: 'short' })}</text>`;
}

// ---------- pompe in 3D ----------
const calm = matchMedia('(prefers-reduced-motion:reduce)'), wideQ = matchMedia('(min-width:800px)');
let stage = null, LK = null, models = [], dirty3 = true, px = 0, py = 0, tx = 0, ty = 0;
import((BASE || './') + 'look.js').then(m => { LK = m; lookInit(); return import((BASE || './') + 'pump3d.js'); }).then(m => { stage = m.createStage(() => { dirty3 = true; }); stage.light(A.scene()); $('#p').style.setProperty('--h', stage.ratio * 100 + '%'); feed(); requestAnimationFrame(frame); return Promise.all([document.fonts.load('700 40px "Alegreya Sans"'), document.fonts.load('italic 700 40px Gelasio')]).then(() => { models.forEach(m => m.text = ''); feed.j = ''; feed(); }); }).catch(e => { console.warn('3D non disponibile', e); $('#p').classList.add('flat'); A.thumbs(); });
const perRow = n => !wideQ.matches ? Math.min(n, 2) : n <= 4 ? n : n <= 6 ? 3 : 4;
let preview = null, shelf = 'Tutti';  // preview: aspetto provato e non ancora salvato, della sola pompa aperta
const CP = [['#cb', '#lb', 'BOTTLES'], ['#ca', '#la', 'ARTS'], ['#cc', '#lc', 'COVERS']], DYE = { clear: '#f4f5f2', smoke: '#5d564c', purple: '#8f86ea', red: '#e8637a', green: '#4fcfa2', yellow: '#eddb4a' };
const CAL = () => T`${(S.cal_s || 180) / 60} minuti`, DYES = c => DYE[c] || '#f4f5f2';
const lookNow = () => LK.look({ name: preview?.name ?? S.pumps[sel].name, look: { bottle: $('#lb').value, art: $('#la').value, ink: $('#li').value, image: $('#lg').value.trim(), cover: $('#lc').value, outlet: $('#lo').value, rotor: $('#lr').value, liquid: $('#ll').value } }, sel);
const lookClean = () => { preview = null; for (const x of $('#af').querySelectorAll('input,select')) dirty.delete(x); };
function lookTry() { preview = { i: sel, name: preview?.name, look: lookNow() }; lookFill(S.pumps[sel]); feed(); }
function lookInit() {
  for (const [box, input, set] of CP) {
    $(box).innerHTML = Object.entries(LK[set]).map(([k, n]) => `<button type="button" role="radio" data-v="${k}"${set == 'ARTS' ? ' class="ar"' : ''}>${set == 'COVERS' ? `<i style="background:${DYE[k]}"></i>` : '<canvas aria-hidden="true"></canvas>'}${tr(n)}</button>`).join('');
    $(box).onclick = e => { const b = e.target.closest('button'); if (b) { $(input).value = b.dataset.v; dirty.add($(input)); lookTry(); } };
    $(box).onkeydown = e => { const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!d) return; e.preventDefault(); const B = [...$(box).children], b = B[(B.indexOf(document.activeElement) + d + B.length) % B.length]; b.focus(); b.click(); };
  }
  $('#af').addEventListener('input', () => { if (LK) lookTry(); });
  $('#kf').innerHTML = ['Tutti', ...new Set(LK.PRODUCTS.map(x => x.group))].map(g => `<button data-g="${g}">${tr(g)}</button>`).join('');
  $('#kf').onclick = e => { const b = e.target.closest('button'); if (b) { shelf = b.dataset.g; showcase(); } };
  $('#kg').onclick = e => { const b = e.target.closest('button'); if (b) shelf == null ? pickMotor(LK.PUMPS[b.dataset.k]) : pickProduct(LK.PRODUCTS[b.dataset.k]); };
  $('#pp').onclick = () => { shelf = 'Tutti'; $('#pk').showModal(); $('#pk').scrollTop = 0; say(''); showcase(); };
  $('#lo').innerHTML = Object.entries(LK.OUTLETS).map(([k, n]) => `<option value="${k}">${tr(n)}</option>`).join('');
  $('#as').hidden = $('#pp').hidden = $('#mp').hidden = false;
  $('#mp').onclick = () => { shelf = null; $('#pk').showModal(); $('#pk').scrollTop = 0; say(''); showcase(); };
}
function motors() {
  const now = S.pumps[sel].model, o = LK.look(S.pumps[sel], sel), L = LK.PUMPS;
  $('#kg').innerHTML = L.map((x, k) => `<button data-k="${k}" aria-current="${x.id == now}"${x.fast ? ' disabled' : ''}><canvas aria-hidden="true"></canvas><b>${tr(x.name)}</b><small>${T`Tubo ${tr(x.tube)}`}</small><small>${x.flow ? T`circa ${num(x.flow)} ml al minuto` : tr('portata secondo versione')}</small>${x.fast ? `<small class="warn">${tr('Troppo veloce per dosare')}</small>` : `<small>${tr(x.note)}</small>`}</button>`).join('') + '<button data-k="-1"><canvas aria-hidden="true"></canvas><b>' + tr('Altra') + '</b><small>' + tr('Basta tararla: fra 0,5 e 20 ml al minuto') + '</small></button>';
  [...$('#kg').children].forEach((b, i) => LK.head(b.firstChild, L[i]?.shape || 'nkp', L[i]?.shape == 'kxf' && o.cover == 'clear' ? '#2f6fe0' : DYES(o.cover), o.rotor));
}
async function pickMotor(x) {
  $('#pk').close(); const p = S.pumps[sel]; if ((x?.id || '') == p.model) return;
  if (await post('/api/model', { pump: sel, model: x?.id || '', expected: x?.flow || 0 }, x ? tr('Pompa scelta: ora va tarata') : tr('Modello tolto: ora va tarata'))) { guide = !S.pumps[sel].flow; draw(); }
}
function showcase() {
  const pumps = shelf == null; $('#kn').textContent = pumps ? tr('Che pompa hai?') : tr('Che cosa dosi?'); $('#kf').hidden = pumps; $('#kl').textContent = pumps ? tr('Le portate sono quelle dichiarate dai produttori: la tua la dice la taratura. Oltre 20 ml al minuto un guasto svuoterebbe la tanica in pochi minuti.') : tr('Nomi e marchi sono dei rispettivi proprietari. Illustrazioni originali. I massimi vengono dai produttori: controllali sempre sul flacone.');
  if (pumps) return motors();
  const now = $('#lq').value, L = LK.PRODUCTS.map((x, k) => ({ x, k })).filter(q => shelf == 'Tutti' || q.x.group == shelf);
  for (const b of $('#kf').children) b.setAttribute('aria-pressed', b.dataset.g == shelf);
  $('#kg').innerHTML = L.map(({ x, k }) => `<button data-k="${k}" aria-current="${[x.name, tr(x.name)].includes(now)}"><canvas aria-hidden="true"></canvas><b>${tr(x.name)}</b><small>${x.kind == 12 ? tr('Tutto in uno') : KINDS[x.kind].split(' (')[0]}</small><small>${x.max ? T`massimo ${num(x.max)} ml / 100 l` : tr('nessun massimo ufficiale')}</small></button>`).join('') + (shelf == 'Tutti' ? '<button data-k="-1"><canvas aria-hidden="true"></canvas><b>' + tr('Altro') + '</b><small>' + tr('Scrivo io nome e tipo') + '</small></button>' : '');
  [...$('#kg').children].forEach((b, i) => { const x = L[i]?.x || { name: '?' }; LK.flask(b.firstChild, { name: tr(x.name), sub: x.sub, size: 0, left: 0, level: .72, look: LK.look(x, 2) }); });
}
function pickProduct(x) {
  lookClean(); $('#lq').value = x ? tr(x.name) : ''; if (x) { $('#kd').value = x.kind; $('#lm').value = num(x.max); }
  for (const q of ['#lq', '#kd', '#lm']) dirty.add($(q)); if (x) preview = { i: sel, name: tr(x.name), look: LK.look(x, sel) };
  $('#pk').close(); draw(); (x ? $('#liq') : $('#lq')).focus();
}
let thumbs = '';
function lookFill(p) {
  if (!LK) return; const o = preview?.look || LK.look(p, sel), name = preview?.name ?? p.name, x = LK.product(name), same = x && [x.name, tr(x.name)].includes(name);
  set($('#lb'), o.bottle); set($('#lc'), o.cover); set($('#la'), o.art); set($('#lo'), o.outlet); set($('#li'), o.ink); set($('#lg'), o.image || ''); set($('#lr'), o.rotor); set($('#ll'), o.liquid);
  for (const [box, input] of CP) for (const b of $(box).children) { const y = b.dataset.v == $(input).value, q = b.parentNode; b.setAttribute('aria-checked', y); b.tabIndex = y ? 0 : -1; if (y && (b.offsetLeft < q.scrollLeft + q.offsetLeft || b.offsetLeft + b.offsetWidth > q.scrollLeft + q.offsetLeft + q.clientWidth)) q.scrollLeft = b.offsetLeft - q.offsetLeft - 60; }
  $('#aw').hidden = $('#gw').hidden = !['round', 'jar'].includes(o.bottle);
  const mo = LK.pump(p.model); $('#mn').textContent = mo ? tr(mo.name) : p.model || tr('Modello non scelto'); $('#mt').textContent = mo ? T`Tubo ${tr(mo.tube)}` + (mo.flow ? T`, circa ${num(mo.flow)} ml al minuto. ` : '. ') + tr(mo.note) : tr('Serve a riconoscere una misura sbagliata.');
  $('#pn').textContent = name; $('#pt').textContent = same ? tr(x.tip) + (x.max ? T` Massimo: ${num(x.max)} ml ogni 100 litri al giorno.` : '') : tr('Prodotti già pronti, con tipo e massimo compilati.');
  $('#liq').classList.toggle('pr', dirty.has($('#lq')) || dirty.has($('#kd')));
  const v = { name, sub: x?.sub, size: Math.round(p.tank), left: Math.round(p.tank_left), level: p.tank ? p.tank_left / p.tank : .72 }, k = JSON.stringify([v, o, p.model]) + document.fonts.status; if (k == thumbs) return; thumbs = k;
  LK.head($('#mv'), LK.pump(p.model)?.shape || 'kfs', LK.pump(p.model)?.shape == 'kxf' && o.cover == 'clear' ? '#2f6fe0' : DYES(o.cover), o.rotor); LK.flask($('#pv'), { ...v, look: o }); for (const b of $('#cb').children) LK.flask(b.firstChild, { ...v, size: 0, look: { ...o, bottle: b.dataset.v } }); for (const b of $('#ca').children) LK.swatch(b.firstChild, b.dataset.v, o.ink);
}
async function lookSave(look) {
  if (look.image === undefined && $('#lg').value.trim() && !$('#gw').hidden) return say(tr('Foto: serve un indirizzo che inizi con http:// o https://, al massimo 110 caratteri'));
  if (await post('/api/look', { pump: sel, look }, tr('Aspetto salvato'))) { lookClean(); draw(); }
}
async function lookYaml() {
  let L; try { L = LK.parse($('#ly').value); } catch (e) { return say(cut(e.message)); }
  if (L.length > S.pumps.length) return say(T`Il file descrive ${L.length} pompe, qui ce ne sono ${S.pumps.length}`);
  for (const [pump, look] of L.entries()) if (!await post('/api/look', { pump, look })) return;
  say(L.length == 1 ? tr('Aspetto applicato a una pompa') : T`Aspetto applicato a ${L.length} pompe`, true);
}
function feed() {  // passa lo stato ai modelli
  if (!stage || !S) return;
  const now = S.pumps.map((p, i) => ({ name: preview?.i == i && preview.name || p.name, sub: LK.product(preview?.i == i && preview.name || p.name)?.sub, color: LK.COLORS[i], look: preview?.i == i ? preview.look : LK.look(p, i), shape: LK.pump(p.model)?.shape, k: p.cap ? p.counted / p.cap : 0, level: p.tank ? p.tank_left / p.tank : 0, left: Math.round(p.tank_left), size: Math.round(p.tank),  run: p.running && fails < 2, alarm: !!p.fault })), j = JSON.stringify(now) + $('#p').dataset.c;
  if (j == feed.j) return;
  feed.j = j; now.forEach((x, i) => (models[i] ||= stage.pump()).set(x, calm.matches)); dirty3 = true;
}
let last3 = 0, idle3 = 0, shot = false;  // idle3: se il telefono fatica a disegnare si anima meno
function frame(t) {
  requestAnimationFrame(frame);
  const dt = Math.min(.25, (t - last3) / 1000);
  if (document.hidden || dlg.open && !wideQ.matches || dt < .03 || t < idle3) return;
  last3 = t;
  const move = models.slice(0, S.pumps.length).map(m => m.tick(dt, calm.matches)); let all = dirty3; dirty3 = false;
  if (!calm.matches) { px += (tx - px) * .08; py += (ty - py) * .08; if (Math.abs(tx - px) + Math.abs(ty - py) > .004) all = true; }
  const t0 = performance.now();
  document.querySelectorAll('.rw').forEach(r => {
    const at = +r.dataset.at, to = at + r.children.length - 1; if (all || move.slice(at, to).some(Boolean)) r.stale = true;
    if (!r.stale) return;  // il riquadro conserva il disegno: scorrere non costa nulla
    const b = r.getBoundingClientRect(); if (shot && (b.bottom < 0 || b.top > innerHeight)) return;
    r.stale = !r.firstChild.clientWidth; stage.draw(r.firstChild, models.slice(at, to), px, py);
  });
  if (!shot) { shot = true; A.thumbs(); }
  const ms = performance.now() - t0; if (ms > 40) idle3 = performance.now() + Math.min(2000, ms * 4);
}
addEventListener('pointermove', e => { if (e.pointerType == 'mouse') { tx = e.clientX / innerWidth * 2 - 1; ty = 1 - e.clientY / innerHeight * 2; } }, { passive: true });
addEventListener('resize', () => { stage?.light(A.scene()); dirty3 = true; if (S && $('#p').dataset.c != perRow(S.pumps.length)) draw(); });
function draw() {
  const g = $('#p'), n = S.pumps.length, c = perRow(n);
  if (g.dataset.n != n || g.dataset.c != c) {
    const cell = i => `<button class="u" data-c="${i}" aria-haspopup="dialog"><span class="n"></span><meter min="0" max="1"></meter><span class="v"><b></b><span></span></span><span class="w"></span><span class="t"></span></button>`;
    let h = ''; for (let i = 0; i < n; i += c) { const k = Math.min(c, n - i); h += `<div class="rw" data-at="${i}" style="--c:${k};--n:${c}"><canvas aria-hidden="true"></canvas>${Array.from({ length: k }, (_, j) => cell(i + j)).join('')}</div>`; }
    g.innerHTML = h; g.dataset.n = n; g.dataset.c = c; g.querySelectorAll('.u').forEach((u, i) => u.onclick = () => open(i));
  }
  const U = g.querySelectorAll('.u');
  S.pumps.forEach((p, i) => {
    const u = U[i], q = s => u.querySelector(s);
    u.className = 'u' + (p.fault ? ' bad' : p.running && fails < 2 ? ' go' : p.on ? '' : ' off');
    q('.n').textContent = `${i + 1} · ${p.name}`; q('.v b').textContent = T`Usciti ${num(p.used)} ml`; q('.v span').textContent = p.cap ? T`programma ${num(p.daily)} · blocco a ${num(p.cap)}` : ''; q('.w').textContent = fails > 1 ? T`Ultimo dato alle ${since()}` : status(p); q('.t').textContent = tank(p); q('.t').classList.toggle('lo', !!low(p)); q('meter').value = p.cap ? p.counted / p.cap : 0;
  });
  feed();
  $('#st').textContent = (S.time_ok ? S.time : tr('Ora sconosciuta')) + (S.ina ? '' : tr(' · sensore di corrente assente'));
  $('#fw').textContent = 'Firmware ' + S.fw; $('#add').hidden = n >= S.max; cmd($('#add')); $('#pz').hidden = S.paused_s == null; $('#pz details').hidden = !!S.paused_s; $('#re').hidden = !S.paused_s; for (const b of $('#pz').querySelectorAll('button')) cmd(b); cmd($('#lf button')); set($('#lt'), S.litres ? num(S.litres) : '');
  document.body.classList.toggle('offline', fails > 1); const o = $("#om"); o.hidden = fails < 2; o.textContent = OFF[0] + since() + '. ' + OFF[1];
  headline(); reads(); $('#nt').hidden = !neighbours($('#nd'), S.nodes); if (dlg.open) panel();
}

// ---------- pannello ----------
// I campi non toccati seguono lo stato; rev resta quella di quando si è iniziato a modificare.
const set = follower(dirty);
function fill() {
  const p = S.pumps[sel], e = $('#f').elements, t = $('#tf').elements;
  set(e.on, p.on); set(e.daily, num(p.daily)); set(e.doses, p.doses); set(e.start, hm(p.start)); set(e.end, hm(p.end)); set($('#kd'), p.kind); set($('#lm'), num(p.label_max)); const eu = { 7: tr('il calcio (mg/l)'), 8: tr('il KH (dKH)'), 9: tr('il magnesio (mg/l)') }[p.kind]; $('#ef').hidden = !eu; $('#el span').textContent = T`1 ml in 100 litri alza ${eu} di`; set($('#ev'), num(p.effect || 0, 3)); set(e.cap, num(p.cap)); set(t.size, num(p.tank)); set(t.left, num(p.tank_left, 0)); set($('#lq'), p.name);
  const mod = [...e].some(x => dirty.has(x)); if (!mod) rev = p.rev; $('#dirty').hidden = !mod; each();
}
const every = m => m < 90 ? T`${num(m, 0)} minuti` : T`${num(m / 60, 1)} ore`;
function each() {
  const e = $('#f').elements, d = dec(e.daily), n = dec(e.doses), c = dec(e.cap), ok = d != null && n >= 1 && Number.isInteger(n) && e.start.value && e.end.value;
  $('#each').textContent = !ok ? tr('Completa i campi con dei numeri.') : (n == 1 ? T`1 volta da ${num(d, 2, 2)} ml al giorno, alle ${e.start.value}` : T`${n} volte da ${num(d / n, 2, 2)} ml = ${num(d, 2, 2)} ml al giorno, dalle ${e.start.value} ogni ${every(span(mins(e.start.value), mins(e.end.value)) / n)}`) + (c == null ? '' : T`. Blocco a ${num(c, 2, 2)} ml.`);
  const p = S.pumps[sel], q = S.litres / 100 * p.label_max, h = $('#hint'); h.hidden = !q; h.className = c > q ? 'warn' : 'm';
  h.textContent = q ? T`Massimo suggerito dall'etichetta: ${num(S.litres)} litri / 100 × ${num(p.label_max)} = ${num(q)} ml al giorno.` + (c > q ? tr(' Il blocco lo supera.') : '') : '';
  const mo = LK?.pump(p.model); if (ok && mo?.min && d > 0 && d / n < mo.min) $('#each').textContent += T` Con questa pompa sotto ${num(mo.min)} ml la singola dose è imprecisa: meglio meno dosi più grandi.`;
  $('#carb').hidden = ![4, 5].includes(p.kind) || n >= 4 && n <= 8 && span(p.start, p.end) < 1440;
}
function open(i) {
  preview = null; sel = i; D = null; day = 0; seen = ''; dirty.clear(); const p = S.pumps[i]; guide = !p.flow || !p.cap || !p.daily; skipped.clear();
  for (const s of ['#ch', '#ht', '#hr', '#dmsg']) $(s).textContent = ''; $('#man').value = $('#meas').value = ''; label();
  dlg.dataset.c = i; dlg.showModal(); dlg.scrollTop = 0; dirty3 = true; draw();
}
// Il pulsante ripete il valore capito: 1,5 e 1.5 si vedono uguali.
function label() { const m = dec($('#man')), c = dec($('#meas')); $('#dose').textContent = m ? T`Dosa ${num(m)} ml ora` : tr('Dosa ora'); $('#cals').textContent = c ? T`Salva ${num(c)} ml` : tr('Salva misura'); }
const STEPS = [[tr('Riempi il tubo'), tr('Uscita del tubo in un bicchiere: fai girare finché esce liquido senza aria.')], [tr('Tara la pompa'), tr('Scegli il modello, fai girare 3 minuti in un bicchiere graduato e scrivi i ml usciti. Poi ripeti: la seconda misura conferma la prima.')], [tr('Liquido e dose'), tr('Scrivi cosa dosa, quanto al giorno e il blocco di sicurezza.')], [tr('Tanica'), tr('Scrivi quanto contiene, così ti avviso prima che finisca.')], [tr('Accendi'), '']];
function guided(p) {
  const done = [p.flow > 0 || skipped.has(0), p.flow > 0, p.cap > 0 && p.daily > 0, p.tank > 0 || skipped.has(3), p.on], k = done.indexOf(false); if (k < 0) guide = false;
  $('#gd').hidden = $('#all').hidden = !guide; $('#skip').hidden = !guide || ![0, 3, 4].includes(k); $('#onl').hidden = guide;
  dlg.querySelectorAll('[data-g]').forEach(e => e.hidden = guide && !e.dataset.g.includes(k)); $('#mr').hidden = $('#how').hidden = guide && k == 0;
  if (!guide) return;
  $('#gs').innerHTML = STEPS.map((t, i) => `<li class="${i == k ? 'cu' : done[i] ? 'ok' : ''}"><i>${done[i] && i != k ? '✓' : i + 1}</i>${t[0]}</li>`).join(''); $('#gt').textContent = k == 4 ? T`${num(p.daily)} ml al giorno in ${p.doses} ${p.doses == 1 ? tr('volta') : tr('volte')}, blocco a ${num(p.cap)} ml. Rimetti il tubo in vasca e accendi.` : STEPS[k][1];
  $('#skip').textContent = k == 0 ? tr('Il tubo è pieno: avanti') : k == 3 ? tr('Salta la tanica') : tr('Accendi il programma'); $('#skip').classList.toggle('pr', k == 4); $('#skip').dataset.k = k; if (k == 4) cmd($('#skip')); else $('#skip').disabled = false;
}
function panel() {
  const p = S.pumps[sel]; if (!p) return dlg.close();
  $('#dn').textContent = `${sel + 1} · ${p.name}`; $('#dw').textContent = T`Usciti oggi ${num(p.used)} ml. ${status(p)}` + (p.running && p.ma != null ? `, ${Math.round(p.ma)} mA` : ''); $('#dw').className = p.fault ? 'msg' : 'm';
  $('#free').textContent = T`Prima del blocco restano ${num(p.free)} ml.` + (p.counted > p.used ? tr(' Contano anche le ultime 23 ore.') : '');
  $('#tk').textContent = p.tank ? T`${num(p.tank_left, 0)} ml su ${num(p.tank, 0)}, stimati dalle dosi. ${tank(p)}.` : tr('Scrivi quanto contiene: ti dico quanti giorni dura.'); $('#tk').className = low(p) ? 'warn' : 'm';
  const cal = $('#cal'), cd = p.cal_days; cal.className = cd > 30 || p.cal_first != null ? 'warn' : 'm';
  cal.textContent = p.cal_first != null ? T`Prima misura: ${num(p.cal_first)} ml. Fai girare di nuovo e misura: se le due misure sono vicine, la taratura è salvata.` : !p.flow ? tr('Mai tarata: senza taratura non dosa.') : T`${num(p.flow)} ml al minuto` + (cd == null ? '.' : cd == 0 ? tr(', tarata oggi.') : T`, tarata ${cd == 1 ? tr('ieri') : T`${cd} giorni fa`}.`) + (cd > 30 ? tr(' Rifalla: il tubo si consuma e la dose cambia.') : '');
  $('#svc').textContent = T`Fai girare ${CAL()}`; $('#meas').placeholder = T`ml usciti in ${CAL()}`;
  if (p.on) reon = -1; $('#clear').hidden = !p.fault; $('#reon').hidden = reon != sel || !!p.fault; $('#del').hidden = !sel || sel != S.pumps.length - 1;
  cmd($('#dose'), S.busy || !S.time_ok); cmd($('#svc'), S.busy); cmd($('#cals'), !p.cal_ready); cmd($('#reset'), p.running); for (const b of dlg.querySelectorAll('[data-cmd],#clear,#reon,#del,#liq,#ren,#full')) cmd(b);
  last(); fill(); lookFill(p); guided(p); if (!LK) $('#as').hidden = true;
  const k = sel + ' ' + p.used + p.running; if (k != seen && fails < 2) { seen = k; hist(); }
}
// Ultime dosi, dalla più recente: tipo 1 = a mano, 2 = interrotta da un riavvio.
function last() {
  const R = ser.doses.filter(d => d[1] == sel).slice(-10).reverse(); $('#ud').innerHTML = R.map(d => `<li><span>${when(d[0])}</span><span>${num(d[2])} ml${d[3] ? ', ' + (d[3] == 1 ? tr('a mano') : tr('interrotta da un riavvio')) : ''}</span></li>`).join('') || `<li>${tr('Nessuna dose registrata')}</li>`;
}
async function hist() { const i = sel; try { const r = await fetch('/api/history?pump=' + i); if (!r.ok) throw 0; const d = (await r.json()).days; if (i == sel) { D = d; bars(); } } catch (e) { $('#hr').textContent = tr('Storico non disponibile'); } }
function bars() {
  const cap = S.pumps[sel].cap, top = Math.max(cap, ...D.map(d => d[0] + d[1])) * 1.14 || 1, h = v => v / top * 100 + '%';
  $('#ch').innerHTML = D.map((d, i) => `<i data-d="${i}">${d[1] ? `<b class="h" style="height:${h(d[1])}"></b>` : ''}${d[0] ? `<b style="height:${h(d[0])}"></b>` : ''}</i>`).reverse().join('') + (cap ? `<div class="mx" style="bottom:${h(cap)}"><span>${T`blocco ${num(cap)} ml`}</span></div>` : '');
  $('#h0').textContent = dd(D.length - 1); $('#ht').innerHTML = D.map((d, i) => `<tr><td>${dd(i)}<td>${num(d[0])}<td>${num(d[1])}`).join(''); pick(day);
}
function pick(i) { if (!D) return; day = Math.max(0, Math.min(D.length - 1, i)); const d = D[day]; $('#hr').textContent = `${day ? dd(day) : tr('Oggi')}: ${num(d[0] + d[1])} ml` + (d[1] ? T`, di cui ${num(d[1])} a mano` : ''); document.querySelectorAll('#ch>i').forEach(e => e.classList.toggle('s', e.dataset.d == day)); }

// ---------- grafico letture ----------
async function pages(u) { let out = [], j, since = 0; do { const r = await fetch(u + '?since=' + since); if (!r.ok) throw Error(u); j = await r.json(); out = out.concat(j.rows); if (j.next <= since) break; since = j.next; } while (since < j.seq); return { ...j, rows: out }; }
async function series() { try { const s = await pages('/api/sensors'), d = await pages('/api/doses'); ser = { cols: s.cols, rows: s.rows, doses: d.rows }; reads(); if (cdlg.open) chart(); if (dlg.open) last(); } catch (e) { console.warn('storico letture non disponibile', e); } }
function openChart(k) { ck = k; cx = null; cdlg.showModal(); say(''); chart(); }
function chart() {
  const r = S.readings.find(r => key(r) == ck), c = ser.cols.indexOf(ck), svg = $('#cs'), w = svg.clientWidth, L = chartLine(ser.rows, c, w), dec = r ? r.dec : 2;
  $('#cn').textContent = r ? tr(r.name) : ck;
  if (L.pts.length < 2) { $('#cr').textContent = noChart(svg); return; }
  const P = S.pumps.map((p, i) => ({ p, i, d: ser.doses.filter(d => d[1] == i && d[0] >= L.t0 && d[0] <= L.t1) })).filter(q => q.d.length), h = HEIGHT + 34 + P.length * 38, lc = ser.cols.indexOf('lamp/Luce'), lamp = lc >= 0 && lc != c;
  const rows = P.map((q, k) => { const y = HEIGHT + 44 + k * 38; return `<g data-c="${q.i}"><text class="nm" x="0" y="${y + 2}"></text>${q.d.map(d => `<rect class="tk" x="${(L.x(d[0]) - 1.5).toFixed(1)}" y="${y + 8}" width="3" height="16" rx="1.5"/>`).join('')}</g>`; }).join('');
  scrub(svg, L, w, h, (lamp ? light(L, lc, w) : '') + grid(L, w, h, v => num(v, dec, dec)) + `<path class="ln" d="${L.d}"/>` + rows, cx, (p, i) => {
    cx = i; const near = ser.doses.filter(d => Math.abs(d[0] - p[0]) <= 600 && S.pumps[d[1]]).map(d => `${S.pumps[d[1]].name} ${num(d[2])} ml`);
    $('#cr').textContent = `${when(p[0])}: ${num(p[c + 1], dec, dec)}${r && r.unit ? ' ' + r.unit : ''}` + (lamp && p[lc + 1] != null ? T` · luce ${num(p[lc + 1], 0)}%` : '') + (near.length ? ` · ${near.join(', ')}` : '');
  });
  svg.querySelectorAll('.nm').forEach((e, k) => e.textContent = tr('Dosi: ') + P[k].p.name);  // i nomi li scrive l'utente: mai come HTML
}
// Luce della lampada sullo sfondo; dove manca il dato non si disegna nulla.
function light(L, c, w) {
  const R = ser.rows.filter(q => q[0] >= L.t0 && q[0] <= L.t1);
  return R.map((q, i) => {
    const end = R[i + 1]?.[0] ?? q[0] + 600, x = Math.round(L.x(q[0]));
    return q[c + 1] > 0 && end - q[0] < 1800 ? `<rect shape-rendering="crispEdges" x="${x}" y="12" width="${Math.round(L.x(end)) - x}" height="${HEIGHT - 12}" style="fill:var(--lamp)" opacity="${(q[c + 1] / 100 * .3).toFixed(3)}"/>` : '';
  }).join('') + `<text x="${w - 8}" y="26" text-anchor="end">${tr('Giallo: luce della lampada')}</text>`;
}

// ---------- avvio ----------
async function load() {
  try { const r = await fetch('/api/state', { signal: AbortSignal.timeout(6000) }); if (!r.ok) throw Error('stato ' + r.status); S = await r.json(); if (follow(S.lang)) return; fails = 0; okAt = Date.now(); } catch (e) { if (!S) throw e; if (++fails > 1) draw(); return; }
  draw(); if (busyWas && !S.busy) series(); busyWas = S.busy;
  if ($('#lgd').open) try { $('#log').textContent = await (await fetch('/log')).text(); } catch (e) { /* al prossimo giro */ }
}
async function start() {
  document.body.removeAttribute('style'); document.title = tr('Dosatore');
  document.head.insertAdjacentHTML('beforeend', `<style>${CSS}</style>`); document.body.innerHTML = markup(KINDS); dom(document.body); $('main').insertAdjacentHTML('beforeend', picker()); languagePicker(post, () => S?.lang); dlg = $('#dlg'); cdlg = $('#cd');
  A.mount({ readings: () => (S?.readings || []).map(r => [key(r), tr(r.name)]), redraw: () => S && reads(), shot: () => { const r = $('.rw'); return shot && [r.firstChild, r.children.length - 1]; } });
  document.querySelectorAll('[data-close]').forEach(b => b.onclick = () => b.closest('dialog').close());
  cdlg.onclick = e => { if (e.target == cdlg) cdlg.close(); };
  const keep = () => dirty.size && !say(tr('Modifiche non salvate: salva, oppure premi Chiudi per scartarle.'));
  dlg.onclick = e => { if (e.target == dlg && !keep()) dlg.close(); }; dlg.oncancel = e => { if (e.target == dlg && keep()) e.preventDefault(); };
  dlg.onclose = () => { preview = null; dirty.clear(); dirty3 = true; draw(); }; $('#pk').onclick = e => { if (e.target.id == 'pk') e.target.close(); };
  dlg.oninput = e => { if (e.target.closest('form') || ['lq', 'kd', 'lm'].includes(e.target.id)) dirty.add(e.target); label(); fill(); };
  document.querySelectorAll('[data-halt]').forEach(b => b.onclick = () => fast() || post('/api/stop', {}, S.paused_s === 0 && due() ? T`Pompe ferme. La prossima dose parte comunque alle ${at(wait(due()))}: per sospendere i programmi usa la pausa.` : tr('Pompe ferme'), tr('Il comando non è arrivato: per fermare le pompe stacca i 12 V')));
  $('#pz .fl').onclick = async e => { const b = e.target.closest('button'); if (b && await post('/api/pause', { minutes: +b.dataset.m }, tr('Programmi in pausa'))) $('#pz details').open = false; }; $('#re').onclick = () => post('/api/pause', { minutes: 0 }, tr('Programmi ripresi'));
  for (const [i, b] of [['#man', '#dose'], ['#meas', '#cals']]) $(i).onkeydown = e => { if (e.key == 'Enter') $(b).click(); };
  $('#add').onclick = () => post('/api/pumps', { count: S.pumps.length + 1 }); const P = () => S.pumps[sel], clean = q => $(q).querySelectorAll('input').forEach(x => dirty.delete(x));
  $('#dose').onclick = async () => { const ml = need($('#man'), tr('quanti ml dosare')); if (ml == null) return; const id = [...crypto.getRandomValues(new Uint32Array(2))].map(x => x.toString(36)).join(''); if (await post('/api/dose', { pump: sel, ml, id }, '', tr('La dose può essere partita, controlla gli ml usciti prima di ripetere'))) { $('#man').value = ''; label(); if (!wideQ.matches) { const i = sel; dlg.close(); $('#p').querySelectorAll('.u')[i].scrollIntoView({ block: 'center', behavior: calm.matches ? 'auto' : 'smooth' }); } } };
  $('#clear').onclick = async () => { const i = sel; if (await post('/api/clear', { pump: i }, tr('Guasto chiuso. Il programma è ancora spento.'))) { reon = i; draw(); } };
  $('#reon').onclick = () => post('/api/config', conf(P(), { on: true }), tr('Programma acceso')); $('#svc').onclick = () => post('/api/service', { pump: sel });
  $('#cals').onclick = async () => { const ml = need($('#meas'), tr('i ml misurati')); if (ml != null && await post('/api/calibrate', { pump: sel, ml })) { $('#meas').value = ''; label(); say(P().cal_first != null ? tr('Prima misura salvata: ora ripeti la corsa') : tr('Taratura salvata'), true); } };
  $('#reset').onclick = () => post('/api/reset', { pump: sel }, tr('Conteggio del blocco azzerato')); $('#del').onclick = async () => { if (await post('/api/pumps', { count: S.pumps.length - 1 })) dlg.close(); };
  const name = async (u, b, t) => { b.name = $('#lq').value.trim(); if (!b.name) return say(tr('Scrivi il nome del liquido')); b.label_max = need($('#lm'), tr('massimo in etichetta, 0 se non c\'è')); if (b.label_max == null) return; if (await post(u, b, t)) { for (const q of ['#lq', '#kd', '#lm']) dirty.delete($(q)); lookClean(); draw(); return true; } };
  $('#liq').onclick = async () => {
    const x = LK?.product($('#lq').value.trim()), pump = sel, ok = await name('/api/liquid', { pump, kind: +$('#kd').value }, tr('Liquido cambiato: ricontrolla dose, blocco e tanica'));
    if (ok && x?.effect && x.kind == S.pumps[pump].kind && [x.name, tr(x.name)].includes(S.pumps[pump].name)) await post('/api/effect', { pump, effect: x.effect }, tr('Liquido cambiato: ricontrolla dose, blocco e tanica'));
  }; $('#ren').onclick = () => +$('#kd').value != P().kind ? say(tr('Il tipo cambia solo con Ho cambiato liquido. Qui si correggono nome ed etichetta.')) : name('/api/config', conf(P(), {}), tr('Corretto'));
  $('#af').onsubmit = e => { e.preventDefault(); lookSave(lookNow()); }; $('#l0').onclick = () => { $('#lg').value = ''; lookSave({}); };
  $('#lyd').ontoggle = e => { if (e.target.open) $('#ly').value = LK.dump(S.pumps); }; $('#lya').onclick = lookYaml; $('#lyo').onclick = () => $('#lyf').click();
  $('#lyf').onchange = async e => { const f = e.target.files[0]; if (f) $('#ly').value = await f.text(); e.target.value = ''; };
  $('#lys').onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([$('#ly').value], { type: 'text/yaml' })); a.download = 'pumps.yaml'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); };
  $('#six').onclick = () => { const d = $('#f').elements.doses; d.value = 6; dirty.add(d); fill(); };
  $('#ev').oninput = e => dirty.add(e.target); $('#ef').onsubmit = async e => { e.preventDefault(); const v = need($('#ev'), tr('effetto di 1 ml, 0 se non lo sai')); if (v != null && await post('/api/effect', { pump: sel, effect: v }, tr('Effetto salvato'))) { dirty.delete($('#ev')); loadTests(); } };
  $('#ta').onsubmit = async e => { e.preventDefault(); const v = need($('#tv'), tr('valore misurato')); if (v != null && await post('/api/tests', { what: wi, value: v }, tr('Test salvato'))) { $('#tv').value = ''; await loadTests(); testPanel(); } };
  $('#te').onsubmit = async e => { e.preventDefault(); const v = need($('#tq'), tr('giorni')); if (v != null && await post('/api/tests', { what: wi, every: Math.round(v) }, tr('Promemoria salvato'))) { await loadTests(); testPanel(); } };
  $('#lt').oninput = e => dirty.add(e.target); $('#lf').onsubmit = async e => { e.preventDefault(); const litres = need($('#lt'), tr('litri netti della vasca')); if (litres != null && await post('/api/litres', { litres }, tr('Litri salvati'))) { dirty.delete($('#lt')); draw(); } };
  $('#f').onsubmit = async e => {
    e.preventDefault(); const x = e.target.elements, daily = need(x.daily, tr('totale in un giorno')); if (daily == null) return; const doses = need(x.doses, tr('in quante volte')); if (doses == null) return; const cap = need(x.cap, tr('blocco di sicurezza')); if (cap == null) return;
    if (!x.start.value || !x.end.value) return say(tr('Scrivi gli orari della prima dose e di fine'));
    if (await post('/api/config', { pump: sel, rev, name: P().name, on: x.on.checked, daily, doses, start: mins(x.start.value), end: mins(x.end.value), label_max: P().label_max, cap }, tr('Programma salvato'))) { clean('#f'); draw(); }
    else rev = P().rev;  // se era superata, i campi non toccati sono già aggiornati: il prossimo Salva è consapevole
  };
  const tk = async left => { const size = need($('#tf').elements.size, tr('capienza')); if (size == null || left === null) return; if (await post('/api/tank', { pump: sel, size, left: left ?? size }, tr('Tanica aggiornata'))) { clean('#tf'); draw(); } };
  $('#tf').onsubmit = e => { e.preventDefault(); tk(need(e.target.elements.left, tr('ml rimasti'))); }; $('#full').onclick = async () => {
    const size = need($('#tf').elements.size, tr('capienza')), v = num(size || 0, 0); if (size == null) return;
    if (await ask({ question: T`${P().name}: hai riempito la tanica fino a ${v} ml?`, action: tr('Continua') })
      && await ask({ question: T`Il conto riparte da ${v} ml. Se la tanica non è piena, l'avviso arriva tardi e la pompa può spingere aria.`, action: tr('Sì, è piena'), serious: true })) tk();
  };
  $('#skip').onclick = e => { const k = +e.target.dataset.k; if (k == 4) return post('/api/config', conf(P(), { on: true }), tr('Programma acceso')); skipped.add(k); draw(); }; $('#all').onclick = () => { guide = false; draw(); };
  $('#ch').onpointermove = $('#ch').onpointerdown = e => { const i = e.target.closest('i'); if (i) pick(+i.dataset.d); }; $('#ch').onkeydown = e => { const m = { ArrowLeft: 1, ArrowRight: -1 }[e.key]; if (m) { e.preventDefault(); pick(day + m); } };
  $('#lgd').ontoggle = () => load(); addEventListener('resize', () => { if (cdlg.open) chart(); });
  try { await load(); window.DOSER_READY = true; } catch (e) {
    window.DOSER_READY = true;  // l'errore è già a schermo: il loader non deve portare via la pagina
    document.body.innerHTML = `<div class="err"><h1>${tr('Il dosatore non risponde')}</h1><p>${tr('Il dosaggio non dipende da questa pagina.')}</p><p><a href="/">${tr('Riprova')}</a> · <a href="/mini">${tr('Apri la pagina minima')}</a></p></div>`; console.error(e); return;
  }
  addEventListener('visibilitychange', () => { if (!document.hidden) load(); });  // tornando sulla pagina i dati sono di quando l'hai lasciata
  series(); loadTests(); setInterval(() => { if (!document.hidden) loadTests(); }, 60000); setInterval(() => { if (!document.hidden) load(); }, 2000); setInterval(() => { if (!document.hidden) series(); }, 300000);
}
start();
})();
