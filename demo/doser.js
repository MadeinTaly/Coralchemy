{
const now = () => Date.now(), sec = () => Math.floor(now() / 1000), f2 = v => v.toLocaleString(CT.tag(), { maximumFractionDigits: 2 }), hhmm = m => String(m / 60 | 0).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
const mk = (name, x) => ({ name, kind: 0, on: false, cap: 0, daily: 0, doses: 1, start: 600, end: 600, label_max: 0, last_at: 0, flow: 0, fault: 0, used: 0, counted: 0, cal_ready: false, cal_first: null, cal_days: null, tank: 0, tank_left: 0, rev: 1, model: '', expected: 0, ...x });
const P = [mk('All-For-Reef', { model: 'KFS 1:196 2x4', expected: 4, kind: 12, on: true, cap: 28, daily: 20, doses: 8, flow: 4.1, used: 12.5, counted: 12.5, cal_days: 12, tank: 500, tank_left: 310, label_max: 25 }), mk('Vodka', { model: 'KFS 1:196 2x4', expected: 4, label_max: 0, kind: 4, on: true, cap: 3, daily: 2.4, doses: 6, start: 600, end: 1080, flow: 3.9, used: 1.6, counted: 1.6, cal_days: 34, tank: 250, tank_left: 21 })];
const D1 = 86400, TN = sec(), TESTS = [
  { name: 'KH', unit: 'dKH', dec: 1, max: 25, every: 4, pump: 0, rows: [[TN - 21 * D1, 8.4], [TN - 17 * D1, 8.2], [TN - 12 * D1, 8.0], [TN - 8 * D1, 7.9], [TN - 5 * D1, 7.6]], use: .66, daily: 23.6, note: CT.t('Prima di cambiare la dose guarda anche il calcio: il produttore di All-For-Reef indica di regolarsi su quello.') },
  { name: CT.t('Calcio'), unit: 'mg/l', dec: 0, max: 800, every: 7, pump: 0, rows: [[TN - 19 * D1, 428], [TN - 12 * D1, 424], [TN - 5 * D1, 421]], use: 4.4, daily: 22.1, note: CT.t('Il produttore di All-For-Reef indica il calcio come guida per la dose.') },
  { name: CT.t('Magnesio'), unit: 'mg/l', dec: 0, max: 2500, every: 0, rows: [[TN - 19 * D1, 1350]] }, { name: CT.t('Nitrati'), unit: 'mg/l', dec: 1, max: 200, every: 7, rows: [[TN - 10 * D1, 8], [TN - 3 * D1, 6.5]] }, { name: CT.t('Fosfati'), unit: 'mg/l', dec: 2, max: 10, every: 7, rows: [[TN - 3 * D1, .07]] }];
let hold = 0, run = null, off = 0, dead = false, max = 8, litres = 200, ids = new Set();
const T0 = sec() - 3 * 86400, rows = [], doses = [];
// Lampada: alba alle 9, piena dalle 11 alle 18, buio dalle 20.
function lum(t) { const d = new Date(t * 1000), h = d.getHours() + d.getMinutes() / 60; return +(72 * Math.max(0, Math.min(1, (h - 9) / 2, (20 - h) / 2))).toFixed(1); }
for (let i = 0; i <= 432; i++) { const t = T0 + i * 600, d = (t % 86400) / 86400 * 6.283; if (i > 210 && i < 217) continue; rows.push([t, +(8.14 - .11 * Math.cos(d) + Math.sin(i * 1.7) * .008).toFixed(2), +(25.3 - .35 * Math.cos(d - .6) + Math.sin(i * 2.3) * .04).toFixed(2), lum(t)]); }
for (let h = 0; h < 72; h++) { const t = T0 + h * 3600; if (h % 4 == 2) doses.push([t, 0, 1, 0]); const lh = new Date(t * 1000).getHours(); if (lh >= 10 && lh < 18 && !(lh % 2)) doses.push([t, 1, .4, 0]); if (h == 40) doses.push([t, 0, .8, 1]); }
const hist = P.map((p, n) => Array.from({ length: 30 }, (_, i) => i ? [i == 9 ? 0 : p.daily, (i + n) % 11 == 4 ? .6 : 0] : [p.used, 0]));
const tick = () => { if (run && now() >= run.end) finish(); };
function finish() { const p = P[run.p], out = Math.min(1, (now() - run.t) / (run.end - run.t)) * run.ml; if (run.service) p.cal_ready = now() >= run.end; else { p.used += out; p.counted -= run.ml - out; p.last_at = sec(); hist[run.p][0][1] += out; doses.push([sec(), run.p, +out.toFixed(2), 1]); } p.tank_left = Math.max(0, p.tank_left - out); run = null; }
const state = () => { tick(); const d = new Date(), age = off ? Math.round((now() - off) / 1000) + 61 : 3; return { fw: '0.5.0', paused_s: hold < 0 ? -1 : Math.max(0, Math.ceil((hold - now()) / 1000)), time_ok: true, time: d.toLocaleDateString(CT.tag(), { day: '2-digit', month: '2-digit' }) + ' ' + d.toLocaleTimeString(CT.tag(), { hour: '2-digit', minute: '2-digit' }), minute: d.getHours() * 60 + d.getMinutes(), now: sec(), max, cal_s: 180, lang: CT.loc(), ina: true, busy: !!run, litres, readings: [{ node: 'probes', name: 'pH', unit: '', dec: 2, value: rows.at(-1)[1], age_s: age }, { node: 'probes', name: CT.t('Temperatura'), unit: '°C', dec: 1, value: rows.at(-1)[2], age_s: age }, { node: 'lamp', name: CT.t('Luce'), unit: '%', dec: 0, value: lum(sec()), age_s: 12 }], nodes: [{ node: 'probes', title: CT.t('Sonde acquario'), ip: '192.168.1.20', fw: '2.0.0', level: 0, text: 'pH e temperatura regolari', age_s: age }, { node: 'lamp', title: CT.t('Lampada'), ip: '192.168.1.21', fw: '', level: 0, text: CT.T`Luce ${Math.round(lum(sec()))}%, automatica`, age_s: 12 }], pumps: P.map((p, i) => ({ ...p, free: Math.max(0, p.cap - p.counted), running: run?.p === i, left_s: run?.p === i ? Math.ceil((run.end - now()) / 1000) : 0, ma: run?.p === i ? 398 : 0 })) }; };
const q = (b, n, question, action, serious) => (b.confirm || 0) < n && { status: 409, j: { confirm: n, question, action, serious: !!serious } };
const err = e => ({ status: 400, j: { error: e } });
function api(u, b) {
  tick(); const p = P[b.pump];
  if (u == '/api/lang') { try { localStorage.setItem('coralchemy-lang', b.lang); } catch (e) { /* memoria bloccata */ } location.reload(); return; }
  if (u == '/api/stop') { if (run) finish(); return; }
  if (u == '/api/pause') { const c = !b.minutes && q(b, 1, CT.t('Riprendere i programmi? Si riparte dalla prossima dose: quelle passate non vengono recuperate.'), CT.t('Riprendi')); if (c) return c; hold = b.minutes < 0 ? -1 : b.minutes ? now() + b.minutes * 60000 : 0; if (hold && run && !run.service) finish(); return; }
  if (u == '/api/litres') { litres = b.litres; return; }
  if (u == '/api/pumps') { if (b.count > P.length) { P.push(mk(CT.t('Pompa ') + (P.length + 1))); hist.push(Array.from({ length: 30 }, () => [0, 0])); } else { if (P.at(-1).on) return err(CT.t('prima spegni il programma di questa pompa')); P.pop(); hist.pop(); } return; }
  if (u == '/api/clear') { p.fault = 0; return; }
  if (u == '/api/tank') { if (!(b.left >= 0 && b.left <= b.size)) return err('tanica: contenuto fra 0 e la capienza'); p.tank = b.size; p.tank_left = b.left; return; }
  if (u == '/api/dose') { if (ids.has(b.id)) return err(CT.t('dose già richiesta')); if (run) return err(CT.t('una pompa è già in funzione')); if (!p.flow) return err(CT.t('pompa non tarata')); if (p.fault) return err(CT.t('guasto da confermare')); if (!(b.ml >= .1)) return err(CT.t('dose minima 0,1 ml')); if (b.ml > p.cap - p.counted + 1e-6) return err(CT.t('blocco di sicurezza raggiunto')); const c = q(b, 1, CT.T`Dosare subito ${f2(b.ml)} ml di ${p.name}?`, CT.T`Dosa ${f2(b.ml)} ml`); if (c) return c; ids.add(b.id); p.counted += b.ml; run = { p: b.pump, t: now(), ml: b.ml, end: now() + b.ml / p.flow * 60000 }; return; }
  if (u == '/api/service') { if (run) return err(CT.t('una pompa è già in funzione')); const c = q(b, 1, CT.T`${p.name}: gira 3 minuti e non conta nel blocco. Il tubo è fuori dalla vasca?`, CT.t('È fuori, avvia')); if (c) return c; run = { p: b.pump, t: now(), service: 1, ml: (p.flow || p.expected || 4) * 3, end: now() + (window.SIM_FAST ? 300 : 180000) }; return; }
  if (u == '/api/calibrate') {
    const f = b.ml / 3, first = p.cal_first; if (!(f >= .5 && f <= 20)) return err(CT.t('misura fuori da 1,5-60 ml in 3 minuti: ripeti la corsa. Una pompa più veloce non è adatta'));
    if (first == null && (!p.flow || Math.abs(f / p.flow - 1) > .1)) { p.cal_first = b.ml; p.cal_ready = false; return; } if (first != null && Math.abs(b.ml / first - 1) > .1) { p.cal_first = b.ml; p.cal_ready = false; return err(CT.t('le due misure sono troppo diverse: togli l\'aria dal tubo e ripeti')); }
    const flow = first == null ? f : (first + b.ml) / 6, odd = p.expected && (flow < p.expected / 2 || flow > p.expected * 1.5), c = q(b, 1, CT.T`${p.name}: portata ${f2(flow)} ml al minuto.${odd ? CT.T` ATTENZIONE: una pompa ${p.model} dà circa ${f2(p.expected)} ml al minuto. Controlla la misura, l'aria nel tubo e il modello scelto.` : ''}`, CT.T`Usa ${f2(flow)} ml`, odd); if (c) return c;
    Object.assign(p, { flow, cal_first: null, cal_ready: false, cal_days: 0 }); return;
  }
  if (u == '/api/model') { const c = p.flow && q(b, 1, CT.T`${p.name}: pompa ${b.model || CT.t('senza modello')}. La taratura si azzera e il programma si spegne: va tarata di nuovo prima di dosare.`, CT.t('Cambia pompa'), true); if (c) return c; Object.assign(p, { model: b.model, expected: b.expected, flow: 0, on: false, cal_first: null, cal_ready: false, cal_days: null }); return; }
  if (u == '/api/liquid') { const c = q(b, 1, CT.T`Pompa ${b.pump + 1}: da ${p.name} a ${b.name}. Il programma si spegne e la tanica va reimpostata. Hai lavato il tubo?`, CT.t('Cambia liquido')); if (c) return c; Object.assign(p, { name: b.name, kind: b.kind, label_max: b.label_max, look: {}, on: false, tank: 0, tank_left: 0, rev: p.rev + 1 }); return; }
  if (u == '/api/tests') {
    const t = TESTS[b.what]; if (b.every != null) { t.every = b.every; return; } if (b.remove != null) { t.rows = t.rows.filter(r => r[0] != b.remove); delete t.use; return; }
    const l = t.rows.at(-1); if (b.value > t.max) return CT.t('valore non credibile: controlla l\'unità di misura'); if (l && Math.abs(b.value - l[1]) > l[1] * .25) { const c = q(b, 1, CT.T`${t.name}: ${b.value} ${t.unit}, l'ultima volta era ${l[1]}. È una differenza grande: il valore è giusto?`, CT.t('Sì, salva')); if (c) return c; }
    t.rows.push([sec(), b.value]); return;
  }
  if (u == '/api/look') { p.look = b.look; return; }
  if (u == '/api/effect') { p.effect = b.effect; return; }
  if (u == '/api/reset') { const c = q(b, 1, CT.T`${p.name}: azzerare il conteggio del blocco? Sono già usciti ${f2(p.used)} ml.`, CT.t('Continua')) || q(b, 2, CT.T`In vasca potranno arrivare oggi fino a ${f2(p.used + p.cap)} ml di ${p.name}, oltre il blocco di ${f2(p.cap)} ml.`, CT.t('Azzera e supera il blocco'), true); if (c) return c; p.counted = 0; return; }
  if (u == '/api/config') {
    if (b.rev != p.rev) return err(CT.t('impostazioni cambiate da un altro dispositivo: ricontrolla e salva di nuovo')); if (b.daily > b.cap) return err(CT.t('il totale in un giorno supera il blocco')); if (b.on && !p.flow) return err(CT.t('pompa non tarata')); if (b.on && p.fault) return err(CT.t('guasto da confermare')); if (b.on && b.daily / b.doses < .1) return err(CT.t('ogni dose deve essere almeno 0,1 ml'));
    let t = ''; if (b.cap != p.cap) t += CT.T`Blocco da ${f2(p.cap)} a ${f2(b.cap)} ml. `; if (b.daily != p.daily || b.doses != p.doses) t += `Da ${f2(p.daily)} ml in ${p.doses} a ${f2(b.daily)} ml in ${b.doses}. `; if (b.on && !p.on) t += CT.T`Il programma si accende: ${b.doses} dosi dalle ${hhmm(b.start)}. `;
    const fast = p.kind == 4 && p.daily && b.daily > p.daily * 1.25, c = t && q(b, 1, `${p.name}: ${t}${fast ? CT.t('Il carbonio va aumentato poco alla volta: un salto può togliere ossigeno alla vasca.') : ''}`, CT.t('Salva'), fast); if (c) return c;
    const { pump, confirm, rev, ...x } = b; Object.assign(p, x); p.rev++;
  }
}
const page = (u, r, x) => { const i = +new URLSearchParams(u.split('?')[1]).get('since'), n = Math.min(i + 60, r.length); return { ...x, seq: r.length, next: n, rows: r.slice(i, n) }; };
window.fetch = async (u, o) => {
  if (dead) throw new TypeError('rete'); if (u == '/log') return new Response(CT.t('23/12 17:00:02 Nutrienti: dose 1.00 ml')); const J = Response.json;
  if (o?.method == 'POST') { const r = api(u, JSON.parse(o.body)); return r ? J(r.j, { status: r.status }) : J(state()); }
  if (u == '/api/tests') return J({ tests: TESTS });
  if (u.startsWith('/api/history')) return J({ days: hist[+u.split('=')[1]] }); if (u.startsWith('/api/sensors')) return J(page(u, rows, { cols: ['probes/pH', 'probes/Temperatura', 'lamp/Luce'] })); if (u.startsWith('/api/doses')) return J(page(u, doses, {})); return J(state());
};
window.SIM = (k, x) => { if (k == 'dose' && !run) { const ok = P.map((p, i) => i).filter(i => P[i].flow && !P[i].fault); if (ok.length) { const i = ok.find(i => i > (SIM.n ?? -1)) ?? ok[0]; SIM.n = i; P[i].counted += 1; run = { p: i, t: now(), ml: 1, end: now() + 15000 }; } } if (k == 'fault' || k == 'leak') { P[0].fault = k == 'fault' ? 2 : 3; P[0].on = false; if (run?.p === 0) finish(); } if (k == 'link') { off = off ? 0 : now(); x.textContent = off ? CT.t('Riaccendi le sonde') : CT.t('Sonde spente'); } if (k == 'off') { dead = !dead; x.textContent = dead ? CT.t('Torna raggiungibile') : CT.t('Dosatore irraggiungibile'); } };
}
