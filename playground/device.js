// Il dosatore e la vasca simulati. Le decisioni (blocco, 23 ore, orari, tarature) le prende core.wasm, cioè doser/core.h; qui ci sono il mondo fisico e le risposte HTTP del firmware.
import { T, loc, t, tag } from '../ui/i18n.js';
const NP = 8, IT = () => loc() == 'it', ml = v => v.toLocaleString(tag(), { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: false }) + ' ml';
const WHAT = [['KH', 'dKH', 1, 25, 'kh'], ['Calcio', 'mg/l', 0, 800, 'ca'], ['Magnesio', 'mg/l', 0, 2500, 'mg'], ['Nitrati', 'mg/l', 1, 200, 'no3'], ['Fosfati', 'mg/l', 2, 10, 'po4']];

export async function createDevice() {
  const tz = -new Date().getTimezoneOffset(), wasi = new Proxy({}, { get: () => () => 52 }); let mem;
  const { instance } = await WebAssembly.instantiate(await (await fetch(new URL('core.wasm', import.meta.url))).arrayBuffer(), { wasi_snapshot_preview1: wasi }), C = instance.exports; mem = C.memory; C._initialize?.();
  const str = p => { if (!p) return null; const u = new Uint8Array(mem.buffer, p); return new TextDecoder().decode(u.slice(0, u.indexOf(0))); };
  const G = (p, k) => C.get(p, k, clock()), M = new Array(NP).fill(0);

  // ---------- mondo ----------
  const W = { now: Math.floor(Date.now() / 1000), litres: 200, kh: 8, ca: 425, mg: 1340, no3: 9, po4: .08, power: true, net: true, wrong: 0, probes: true, faults: M.map(() => 0), rate: M.map(() => 4), cup: 0, real: M.map(() => []), track: [], alerts: [], log: [] };
  let np = 2, clockOff = 0, seen = 0, known = true, bootAt = W.now - 9e4, run = null, asked = {}, pauseEnd = 0, pauseSaid = 0, ids = new Set(), subs = new Set(), sampleAt = 0;
  const S = M.map((_, i) => ({ name: 'Pompa ' + (i + 1), look: {}, model: '', expected: 0, tank: 0, left: 0, calAt: 0, first: 0, ready: false, effect: 0, faultSaid: 0, skipAt: 0, idleAt: 0 }));
  const clock = () => W.now + clockOff;  // ora che il dosatore crede vera
  const stamp = () => new Date(clock() * 1000).toLocaleString(tag(), { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  const log = s => { W.log.push(`${stamp()} ${s}`); if (W.log.length > 100) W.log.shift(); }, alert = s => { log(t('avviso: ') + s); W.alerts.unshift({ at: W.now, s }); W.alerts.length = Math.min(W.alerts.length, 30); };
  const pH = at => 8.14 + .12 * Math.sin((at + tz * 60) % 86400 / 86400 * 6.283 - 1.9) + (W.kh - 8) * .02, temp = at => 25.4 + .4 * Math.sin((at + tz * 60) % 86400 / 86400 * 6.283 - 2.2), light = at => { const h = (at / 3600 + tz / 60) % 24; return +(72 * Math.max(0, Math.min(1, (h - 9) / 2, (20 - h) / 2))).toFixed(1); };

  // Una pompa che gira per dt secondi: quanto esce davvero dipende dal mondo, non dal firmware.
  function pour(p, dt, cup) {
    if (W.faults[p] == 1 || W.faults[p] == 2 || !W.power) return; let q = W.rate[p] * dt / 60; if (S[p].tank) q = Math.min(q, S[p].real ?? Infinity); if (S[p].tank) S[p].real -= q; if (q <= 0) return;
    if (cup) { W.cup += q; return; }
    const r = W.real[p], last = r.at(-1); if (last && W.now - last[0] < 60) last[1] += q; else r.push([W.now, q]); if (r.length > 4000) r.shift();
    const k = G(p, 6), u = q * 100 / W.litres;
    if (k == 12) { W.kh += u * .056; W.ca += u * .4; W.mg += u * .02; } else if (k == 8) W.kh += u * (S[p].effect || .028); else if (k == 7) W.ca += u * (S[p].effect || .2); else if (k == 9) W.mg += u * (S[p].effect || 1); else if (k == 1) W.no3 += u; else if (k == 2) W.po4 += u * .01;
    else if (k == 4 || k == 5) { W.no3 = Math.max(0, W.no3 - u * .9); W.po4 = Math.max(0, W.po4 - u * .006); }
  }
  function stop(why, back) { if (!run) return; const r = run; run = null; const ran = Math.max(0, W.now - r.at) * 1000, whole = !why && ran >= r.ms - 1; if (r.service) { if (whole) S[r.p].ready = true; use(r.p, G(r.p, 9) / 1000 * ran / 60000); return; } const out = C.finish(r.p, ran, whole ? 1 : 0, back ? 1 : 0, clock(), r.manual ? 1 : 0) / 1000; use(r.p, out); if (why) log(`${S[r.p].name}: ${why}`); }
  function use(p, q) { const s = S[p]; if (!s.tank || !s.left) return; const was = s.left; s.left = Math.max(0, s.left - q); if (!s.left) alert(T`${s.name}: tanica stimata vuota. La pompa può spingere aria: le dosi contate possono non arrivare`); else if (was > s.tank / 10 && s.left <= s.tank / 10) alert(T`${s.name}: tanica quasi vuota, restano circa ${Math.round(s.left)} ml`); }
  function begin(p, ul, slot, service) {
    if (run) return t('una pompa è già in funzione'); if (!known && !service) return t('ora sconosciuta');
    if (!service) { const e = str(C.begin(p, ul, clock(), slot)); if (e) return e; }
    run = { p, service, manual: !slot && !service, at: W.now, ms: service ? 180000 : C.ms(p, ul), ml: ul / 1000 }; log(service ? T`${S[p].name}: corsa di servizio` : T`${S[p].name}: dose da ${ml(ul / 1000)}`); return null;
  }
  const resume = at => { pauseEnd = 0; for (let p = 0; p < np; p++) if (G(p, 7)) C.skipUntil(p, at); };
  const paused = () => { if (pauseEnd && known && clock() >= pauseEnd) resume(pauseEnd); return pauseEnd; };
  // Un passo di tempo, mai più lungo di quanto serve a non saltare un evento.
  function step(dt) {
    const d = dt / 86400, coral = Math.max(0, W.kh - 5) / 3; W.kh -= .62 * d * coral; W.ca -= 4.4 * d * coral; W.mg -= .5 * d * coral; W.no3 += .55 * d; W.po4 += .004 * d;
    for (let p = 0; p < np; p++) if (W.faults[p] == 3) pour(p, dt);
    if (run && W.power) pour(run.p, Math.min(dt, Math.max(0, run.at + run.ms / 1000 - W.now)), run.service);
    W.now += dt; if (W.now - sampleAt >= 595) { sampleAt = W.now; W.track.push([W.now, W.kh, W.ca, W.no3]); if (W.track.length > 2000) W.track.shift(); rows.push([clock(), +pH(W.now).toFixed(2), +temp(W.now).toFixed(2), light(W.now)]); if (rows.length > 432) rows.shift(); }
    if (!W.power) return;
    if (run && W.now - run.at >= .5 && W.faults[run.p] && W.faults[run.p] < 3) { const p = run.p, f = W.faults[p]; run.service = run.service; const back = false; stop(str(C.text(f)), back); C.fault(p, f); alert(T`${S[p].name}: ${str(C.text(f))}. Programma spento`); }
    for (let p = 0; p < np; p++) if (W.faults[p] == 3 && G(p, 8) != 3) { C.fault(p, 3); alert(T`${S[p].name}: ${str(C.text(3))}. Programma spento`); }
    if (run && W.now >= run.at + run.ms / 1000) stop('', false);
    if (paused()) { if (W.now - pauseSaid >= 86400) { pauseSaid = W.now; alert(t('Dosaggio in pausa: le dosi programmate non partono')); } } else pauseSaid = 0;
    if (!known) return; seen = clock();
    for (let p = 0; p < np && !run; p++) {
      const last = G(p, 14), days = last ? Math.floor((clock() - last) / 86400) : 0;
      if (!(G(p, 7) && !paused() && [4, 5].includes(G(p, 6)) && days >= 3)) S[p].idleAt = 0; else if (!S[p].idleAt || W.now - S[p].idleAt >= 86400) { S[p].idleAt = W.now; alert(T`${S[p].name}: carbonio fermo da ${days} giorni, valuta di ripartire da metà dose`); }
      const slot = C.due(p, clock()), miss = C.result(); if (paused()) { if (slot) C.skip(p, slot); continue; } if (miss) alert(T`${S[p].name}: ${miss} dosi saltate, non vengono recuperate`); if (!slot) continue;
      const e = begin(p, C.perDoseUl(p), slot, false); if (e) { C.skip(p, slot); const say = T`${S[p].name}: dose saltata, ${e}`; if (!S[p].skipAt || W.now - S[p].skipAt >= 43200) { S[p].skipAt = W.now; alert(say); } else log(say); } else S[p].skipAt = 0;
    }
  }
  const advance = sec => { let left = sec; while (left > 1e-6) { let d = Math.min(left, 60 - W.now % 60 || 60); if (run) d = Math.min(d, Math.max(.05, run.at + run.ms / 1000 - W.now)); if (run && W.faults[run.p]) d = Math.min(d, 1); step(d); left -= d; } subs.forEach(f => f()); };

  // ---------- imprevisti ----------
  function power(on) {
    if (on == W.power) return; W.power = on;
    if (!on) { if (run) { if (!run.service) alert(T`${S[run.p].name}: dose interrotta da un riavvio. Contati ${ml(run.ml)}, possono esserne usciti meno`), C.finish(run.p, run.ms, 1, 0, clock(), 2), use(run.p, run.ml); run = null; } }
    else { bootAt = W.now; clockOff = W.wrong * 86400; known = W.net; log(t('avvio')); if (known) wake(); }
    subs.forEach(f => f());
  }
  function wake() { const h = (clock() - seen) / 3600; if (C.powerOn(seen, clock())) alert(T`Dosatore spento per circa ${h.toLocaleString(tag(), { maximumFractionDigits: 1 })} ore: per prudenza le dosi di prima contano ancora nel blocco, qualcuna può saltare`); }
  function net(on) { W.net = on; if (on && W.power && !known) { known = true; clockOff = W.wrong * 86400; wake(); } if (on) wrong(W.wrong); }
  function wrong(days) { W.wrong = days; if (W.power && known && W.net && clockOff != days * 86400) { clockOff = days * 86400; C.jump(clock()); if (run) stop(t('orologio spostato'), true); alert(t('L\'orologio ha fatto un salto: per prudenza nessun\'altra dose per 23 ore')); } }

  // ---------- risposte del firmware ----------
  const rows = []; for (let i = 432; i > 0; i--) { const at = W.now - i * 600; rows.push([at, +pH(at).toFixed(2), +temp(at).toFixed(2), light(at)]); } sampleAt = W.now;
  const J = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'Content-Type': 'application/json' } }), bad = e => J({ error: e }, 400);
  const ask = (b, n, question, action, serious, last = 0) => { if (b.confirm > n && b.confirm <= last) return null; if (b.confirm == n && asked.q == question) { asked = {}; return null; } asked = { q: question }; return J({ confirm: n, question, action, serious: !!serious }, 409); };
  const page = (u, r, x) => { const i = +new URLSearchParams(u.split('?')[1]).get('since') || 0, n = Math.min(i + 60, r.length); return J({ ...x, seq: r.length, next: n, rows: r.slice(i, n) }); };
  const state = () => ({ fw: 'playground', lang: loc(), time_ok: known, time: stamp().replace(',', ''), minute: C.minute(clock()), now: known ? Math.floor(clock()) : 0, busy: !!run, rssi: -58, uptime_s: Math.floor(W.now - bootAt), max: NP, cal_s: 180, litres: W.litres, paused_s: !paused() ? 0 : pauseEnd == Infinity ? -1 : !known ? -2 : Math.ceil(pauseEnd - clock()), ina: true,
    pumps: S.slice(0, np).map((s, p) => ({ name: s.name, kind: G(p, 6), on: !!G(p, 7), rev: G(p, 10), cap: G(p, 0) / 1000, daily: G(p, 1) / 1000, doses: G(p, 2), start: G(p, 3), end: G(p, 4), label_max: G(p, 5) / 1000, effect: s.effect, flow: G(p, 9) / 1000, fault: G(p, 8), used: G(p, 11) / 1000, counted: G(p, 12) / 1000, free: G(p, 13) / 1000, last_at: G(p, 14), next_ok: !G(p, 7) || !known || !!C.fits(p, clock()), running: run?.p === p, left_s: run?.p === p ? Math.max(0, Math.ceil(run.at + run.ms / 1000 - W.now)) : 0, cal_ready: s.ready, look: s.look, tank: s.tank, tank_left: s.left, model: s.model, expected: s.expected, cal_first: s.first || null, cal_days: s.calAt ? Math.floor((clock() - s.calAt) / 86400) : null, ma: run?.p === p ? 398 : 0 })),
    readings: W.probes ? [{ node: 'probes', name: 'pH', unit: '', dec: 2, value: pH(W.now), age_s: 3 }, { node: 'probes', name: 'Temperatura', unit: '°C', dec: 1, value: temp(W.now), age_s: 3 }, { node: 'lamp', name: 'Luce', unit: '%', dec: 0, value: light(W.now), age_s: 6 }] : [{ node: 'probes', name: 'pH', unit: '', dec: 2, value: rows.at(-1)[1], age_s: 1200 }], nodes: [] });
  function tests() {
    return J({ tests: WHAT.map(([name, unit, dec, max], w) => {
      const o = { name: t(name), unit, dec, max, every: C.testDays(w), rows: [] }; for (let i = 0; ; i++) { const at = C.testGet(w, i, 0); if (at < 0) break; o.rows.push([at, +C.testGet(w, i, 1).toFixed(dec + 1)]); }
      const P = S.slice(0, np).map((_, p) => p).filter(p => C.raising(p, w)); if (P.length != 1) return o; o.pump = P[0]; const afr = G(P[0], 6) == 12, eff = afr ? C.effectAfr(w) : S[P[0]].effect;
      if (!(eff > 0)) { o.why = t('Per calcolare il consumo inserisci di quanto 1 ml in 100 litri alza il valore: è scritto in etichetta.'); return o; } if (o.rows.length < 2) return o;
      const u = C.usage(w, P[0], W.litres, eff, 0); if (u == -1) o.why = t('Non conosco tutte le dosi uscite fra gli ultimi due test: il calcolo parte dal prossimo.'); else if (Number.isNaN(u)) o.why = t('Servono due test distanti fra 1 e 30 giorni.'); else { o.use = u; o.daily = C.usage(w, P[0], W.litres, eff, 1); } return o;
    }) });
  }
  const POST = {
    lang: b => { api.onLang?.(b.lang); return J({ lang: b.lang }); }, stop: () => { stop(t('arresto'), true); }, litres: b => { if (!(b.litres > 0)) return bad(t('litri non validi')); const c = b.litres > W.litres && ask(b, 1, T`Litri netti della vasca: da ${Math.round(W.litres)} a ${Math.round(b.litres)}. Salgono anche il massimo di All-For-Reef e le dosi suggerite: il valore è giusto?`, t('Sì, salva')); if (c) return c; W.litres = b.litres; },
    pause: b => { const n = b.minutes, end = n < 0 ? Infinity : n ? clock() + n * 60 : 0; if (n >= 0 && !known) return bad(t('ora sconosciuta')); const c = paused() && end < pauseEnd && ask(b, 1, n ? t('Accorciare la pausa? I programmi riprendono prima.') : t('Riprendere i programmi? Si riparte dalla prossima dose: quelle passate non vengono recuperate.'), n ? t('Accorcia') : t('Riprendi')); if (c) return c; if (!n) return void resume(clock()); pauseEnd = end; if (!run?.service) stop(t('pausa'), true); },
    pumps: b => { if (b.count < np && G(b.count, 7)) return bad(t('prima spegni il programma di questa pompa')); np = Math.max(1, Math.min(NP, b.count)); }, look: (b, s) => { s.look = b.look; }, effect: (b, s) => { s.effect = b.effect; },
    tank: (b, s) => { if (!(b.left >= 0 && b.left <= b.size)) return bad(t('tanica: contenuto fra 0 e la capienza')); s.tank = b.size; s.left = s.real = b.left; }, clear: (b, s, p) => { C.fault(p, 0); },
    config: (b, s, p) => {
      if (b.rev != G(p, 10)) return bad(t('impostazioni cambiate da un altro dispositivo: ricontrolla e salva di nuovo')); if (b.on && !known) return bad(t('ora sconosciuta: per ora puoi solo spegnere il programma')); const u = v => Math.round(v * 1000), e = str(C.propose(p, u(b.cap), u(b.daily), b.doses, b.start, b.end, u(b.label_max), G(p, 6), b.on ? 1 : 0, W.litres)); if (e) return bad(e);
      const f = C.flags(p, clock(), W.litres), old = { cap: G(p, 0) / 1000, daily: G(p, 1) / 1000, doses: G(p, 2), on: G(p, 7) };
      if (f & 1) { let q = `${s.name}. `; if (b.daily != old.daily || b.doses != old.doses) q += T`Da ${ml(old.daily)} in ${old.doses} a ${ml(b.daily)} in ${b.doses}. `; if (b.cap != old.cap) q += T`Blocco da ${ml(old.cap)} a ${ml(b.cap)}. `; if (b.on && !old.on) q += t('Il programma si accende. '); if (f & 2) q += t('ATTENZIONE: aumento troppo rapido in una settimana. Può togliere ossigeno alla vasca: aumenta a piccoli passi. '); if (f & 8) q += T`ATTENZIONE: il produttore di All-For-Reef indica di partire da ${ml(5 * W.litres / 100)} al giorno. Vai oltre solo se è già la tua dose abituale. `; if (f & 4) q += t('Il blocco supera il massimo in etichetta per la tua vasca. '); const c = ask(b, 1, q, t('Salva'), f > 1); if (c) return c; }
      C.commit(p, clock()); s.name = b.name;
    },
    liquid: (b, s, p) => { const c = ask(b, 1, T`Pompa ${p + 1}: da ${s.name} a ${b.name}. Il programma si spegne e la tanica va reimpostata. Hai lavato il tubo?`, t('Cambia liquido'), true); if (c) return c; C.liquid(p, b.kind, Math.round((b.kind == 12 && !b.label_max ? 25 : b.label_max) * 1000)); Object.assign(s, { name: b.name, look: {}, tank: 0, left: 0, effect: 0 }); },
    dose: (b, s, p) => { if (ids.has(b.id)) return bad(t('dose già richiesta')); if (run) return bad(t('una pompa è già in funzione')); const c = ask(b, 1, T`Dosare subito ${ml(b.ml)} di ${s.name}?`, T`Dosa ${ml(b.ml)}`); if (c) return c; const e = begin(p, Math.round(b.ml * 1000), 0, false); if (e) return bad(e); ids.add(b.id); },
    service: (b, s, p) => { if (run) return bad(t('una pompa è già in funzione')); const c = ask(b, 1, T`${s.name}: gira 3 minuti e non conta nel blocco. Il tubo è fuori dalla vasca?`, t('È fuori, avvia'), true); if (c) return c; W.cup = 0; s.ready = false; begin(p, 0, 0, true); },
    calibrate: (b, s, p) => {
      if (!s.ready) return bad(t('prima serve una corsa completa di 3 minuti')); const f = Math.round(b.ml * 1000 / 3); if (f < 500 || f > 20000) return bad(t('misura fuori da 1,5-60 ml in 3 minuti: ripeti la corsa. Una pompa più veloce non è adatta'));
      const before = C.calFirst(p), r = C.calibrating(p, f), flow = C.result(); if (r) { s.first = b.ml; s.ready = false; return r == 2 ? bad(t('le due misure sono troppo diverse: togli l\'aria dal tubo e ripeti')) : null; }
      const e = str(C.flowError(p, flow)); if (e) return bad(e);
      const odd = C.odd(flow, s.expected * 1000), c = ask(b, 1, T`${s.name}: portata ${ml(flow / 1000)} al minuto.` + (odd ? T` ATTENZIONE: una pompa ${s.model} dà circa ${ml(s.expected)} al minuto. Controlla la misura, l'aria nel tubo e il modello scelto.` : ''), T`Usa ${ml(flow / 1000)}`, odd); if (c) return c;
      C.flow(p, flow); C.calDone(p); Object.assign(s, { first: 0, ready: false, calAt: clock() }); void before;
    },
    model: (b, s, p) => { const c = G(p, 9) && ask(b, 1, T`${s.name}: pompa ${b.model || t('senza modello')}. La taratura si azzera e il programma si spegne: va tarata di nuovo prima di dosare.`, t('Cambia pompa'), true); if (c) return c; C.flow(p, 0); C.calDone(p); Object.assign(s, { model: b.model, expected: b.expected, first: 0, ready: false, calAt: 0 }); W.rate[p] = b.expected || 6; },
    reset: (b, s, p) => { const n = G(p, 12) / 1000, c = ask(b, 1, T`${s.name}: azzerare il conteggio del blocco? Sono già usciti ${ml(n)}.`, t('Continua'), false, 2) || ask(b, 2, T`In vasca potranno arrivare in tutto fino a ${ml(n + G(p, 0) / 1000)} di ${s.name}.`, t('Azzera e supera il blocco'), true); if (c) return c; C.resetCount(p); },
    tests: b => { if (b.every != null) C.testEvery(b.what, b.every); else if (b.remove != null) C.testDrop(b.what, b.remove); else { if (!(b.value >= 0 && b.value <= WHAT[b.what][3])) return bad(t('valore non credibile: controlla l\'unità di misura')); C.testPut(b.what, b.value, clock()); } return tests(); },
  };
  const api = {
    W, S, C, advance, power, net, wrong, stop: () => stop(t('arresto'), true), onChange: f => subs.add(f), clock, pH, temp, pumps: () => np, running: () => run, info: p => ({ name: S[p].name, cap: G(p, 0) / 1000, counted: G(p, 12) / 1000 }),
    // ml caduti davvero in vasca nelle ultime 23 ore, dal mondo e non dai conti del firmware
    real: p => W.real[p].reduce((a, r) => a + (r[0] > W.now - 82800 ? r[1] : 0), 0), testNow: () => { WHAT.forEach((x, w) => C.testPut(w, +W[x[4]].toFixed(x[2]), clock())); subs.forEach(f => f()); }, setLang: () => C.setup(tz, IT() ? 0 : 1),
    async fetch(u, o) {
      await new Promise(r => setTimeout(r, 15)); if (!W.power) throw new TypeError('spento');
      if (u.startsWith('/log')) return new Response(W.log.join('\n'), { headers: { 'X-First': '0' } });
      if (o?.method == 'POST') { const b = JSON.parse(o.body || '{}'), p = b.pump, r = POST[u.slice(5)]?.(b, S[p], p); subs.forEach(f => f()); return r || J(state()); }
      if (u == '/api/tests') return tests(); if (u.startsWith('/api/history')) { const p = +u.split('=')[1]; return J({ days: Array.from({ length: 30 }, (_, i) => [C.histDay(p, i, 0, clock()), C.histDay(p, i, 1, clock())]) }); }
      if (u.startsWith('/api/sensors')) return page(u, rows, { cols: ['probes/pH', 'probes/Temperatura', 'lamp/Luce'] });
      if (u.startsWith('/api/doses')) { const n = C.histLen(), a = []; for (let i = Math.max(0, n - 3000); i < n; i++) a.push([C.histGet(i, 0), C.histGet(i, 1), C.histGet(i, 2), C.histGet(i, 3)]); return page(u, a, {}); }
      return J(state());
    },
  };
  // Partenza: due pompe tarate, All-For-Reef e vodka, con due settimane di storico.
  api.setLang(); seen = W.now; for (let p = 0; p < NP; p++) C.born(p, W.now);
  for (const [p, name, kind, label, cap, daily, doses, start, end, tank, left] of [[0, 'All-For-Reef', 12, 25, 32, 22, 8, 0, 0, 1000, 720], [1, 'Vodka', 4, 0, 1.2, .8, 1, 660, 660, 700, 480]]) { C.liquid(p, kind, label * 1000); C.flow(p, 4000); C.propose(p, cap * 1000, daily * 1000, doses, start, end, label * 1000, kind, 1, W.litres); C.commit(p, W.now - 14 * 86400); Object.assign(S[p], { name, tank, left, real: left, model: 'KFS 1:196 2x4', expected: 4, calAt: W.now - 9 * 86400 }); }
  for (let d = 14; d > 0; d--) { const day = W.now - d * 86400; for (let i = 0; i < 8; i++) C.histAdd(day + i * 10800 - 300, 0, 275, 0); C.histAdd(day + 85000, 1, 80, 0); }
  const back = (d, v) => v.forEach((x, w) => C.testPut(w, x, W.now - d * 86400)); back(12, [8.3, 428, 1350, 12, .1]); back(6, [8.1, 426, 1345, 10.5, .09]);
  for (let i = 96; i > 0; i--) W.track.push([W.now - i * 1800, 8 + i * .001, 425 + i * .008, 9 + i * .008]);
  return api;
}
