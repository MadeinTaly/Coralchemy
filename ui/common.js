// Ciò che le pagine del dosatore e delle sonde hanno in comune: domande, comandi, campi, vicini e grafici.
import { T, t, tag, keep, loc } from './i18n.js';

export const $ = s => document.querySelector(s);
export const two = n => String(n).padStart(2, '0');
export const cut = s => s[0].toUpperCase() + s.slice(1);
export const ago = s => s < 90 ? s + ' s' : s < 5400 ? Math.round(s / 60) + t(' min') : s < 172800 ? Math.round(s / 3600) + t(' ore') : Math.round(s / 86400) + t(' giorni');

// Domanda del firmware: { question, action, serious }. Vero se si accetta.
export function ask(j) {
  const box = $('#ask'), yes = $('#yes'), no = $('#no');
  box.className = j.serious ? 'hard' : '';
  $('#at').textContent = j.serious ? t('Attenzione') : t('Confermi?');
  $('#aq').textContent = j.question;
  yes.textContent = j.action || t('Procedi');
  yes.disabled = !!j.serious;  // non si accetta con un doppio tocco
  const timer = j.serious && setTimeout(() => { yes.disabled = false; }, 2000);
  yes.onclick = () => box.close('yes');
  no.onclick = () => box.close('');
  box.returnValue = '';
  box.showModal();
  no.focus();
  return new Promise(done => { box.onclose = () => { clearTimeout(timer); done(box.returnValue == 'yes'); }; });
}

// Messaggio nel pannello più in alto fra quelli aperti, altrimenti nella pagina.
export function say(text, ok) {
  const panel = [...document.querySelectorAll('.sheet[open]')].pop(), m = panel?.querySelector('[role=alert]') || $('#msg');
  m.className = 'msg' + (ok ? ' ok' : '');
  m.textContent = text;
  if (text && !panel) m.scrollIntoView({ block: 'nearest' });  // sul telefono può essere fuori schermo
}

// Crea post(u, corpo, testo se riesce, testo se la risposta si perde). Vero solo se il comando è stato accettato.
// load: rilegge lo stato. urgent: comando che passa anche mentre un altro aspetta risposta.
export function commands({ load, lost, urgent }) {
  let flying = false;
  const send = (u, b) => fetch(u, { method: 'POST', headers: { 'X-Coralchemy': '1', 'Content-Type': 'application/json' }, body: JSON.stringify(b), signal: AbortSignal.timeout(20000) });
  async function run(u, b) {
    for (;;) {
      const r = await send(u, b), text = await r.text();
      let j = {};
      try { j = JSON.parse(text); } catch (e) { /* risposta non JSON: si mostra il testo */ }
      // Può tornare la stessa domanda di prima: contiene valori del momento, e se sono cambiati va letta di nuovo.
      if (r.status == 409 && j.confirm) {
        if (!await ask(j)) return false;
        b.confirm = j.confirm;
        continue;
      }
      if (!r.ok) throw Error(j.error || (r.status == 401 ? t('Password richiesta: utente admin') : text || t('Errore ') + r.status));
      return true;
    }
  }
  return async function post(u, b = {}, okText = '', lostText = lost) {
    const free = u == urgent;
    if (flying && !free) { say(t('Aspetta la risposta al comando di prima.')); return false; }  // con la rete lenta un secondo tocco sarebbe un secondo comando
    if (!free) flying = true;
    say('');
    try {
      if (!await run(u, b)) return false;
      await load();
      say(okText, true);
      return true;
    } catch (e) {
      say(cut(['TypeError', 'TimeoutError', 'AbortError'].includes(e.name) ? lostText : e.message));
      return false;
    } finally { if (!free) flying = false; }
  };
}

// I campi già toccati o in uso non seguono più lo stato del dispositivo.
export const follower = dirty => (el, v) => {
  if (dirty.has(el) || document.activeElement == el) return;
  if (el.type == 'checkbox') el.checked = v; else el.value = v;
};

// La lingua è del dispositivo: se non risponde si cambia solo qui. known: vero se si conosce già il suo stato.
export function languagePicker(post, known) {
  $('#lng').onchange = async e => {
    const l = e.target.value;
    if (!known()) { keep(l); location.reload(); } else if (!await post('/api/lang', { lang: l })) e.target.value = loc();
  };
}

// Schede degli altri dispositivi. extra(nodo): riga in più, facoltativa. Restituisce quanti sono.
export function neighbours(list, nodes, extra) {
  const N = (nodes || []).filter(n => /^(\d{1,3}\.){3}\d{1,3}$/.test(n.ip));
  while (list.children.length > N.length) list.lastChild.remove();
  while (list.children.length < N.length) list.insertAdjacentHTML('beforeend', '<a><b></b><span></span>' + (extra ? '<span></span>' : '') + '</a>');
  N.forEach((n, i) => {
    const e = list.children[i], old = n.age_s > 60, [title, text, more] = e.children;
    if (n.ip == '0.0.0.0') e.removeAttribute('href'); else e.href = `http://${n.ip}/`;
    e.className = old ? 'old' : '';
    e.dataset.v = n.level;
    title.textContent = n.title || n.node;
    text.textContent = old ? t('Nessun contatto da ') + ago(n.age_s) : n.text || [t('Tutto a posto'), t('Da controllare'), t('Problema')][n.level] || '';
    if (more) more.textContent = old ? '' : extra(n);
  });
  return N.length;
}

// ---------- grafici ----------
const LEFT = 46, TOP = 12;  // spazio per i numeri a sinistra e bordo in alto
export const HEIGHT = 230;
// Percorso della colonna c di rows ([istante, valori...]); oltre 30 minuti senza campioni la linea si interrompe. more: valori da tenere in vista.
export function line(rows, c, w, y0, y1, x0 = 0, more = []) {
  const pts = rows.filter(r => r[c + 1] != null);
  if (c < 0 || pts.length < 2) return { d: '', pts: c < 0 ? [] : pts };
  const t1 = pts.at(-1)[0], t0 = Math.min(pts[0][0], t1 - 3600), v = pts.map(p => p[c + 1]).concat(more);
  let lo = Math.min(...v), hi = Math.max(...v);
  const pad = Math.max((hi - lo) * .12, .05);
  lo -= pad; hi += pad;
  const x = a => x0 + (a - t0) / (t1 - t0) * (w - x0), y = a => y1 - (a - lo) / (hi - lo) * (y1 - y0);
  return { pts, lo, hi, t0, t1, x, y, d: pts.map((p, i) => (i && p[0] - pts[i - 1][0] < 1800 ? 'L' : 'M') + x(p[0]).toFixed(1) + ' ' + y(p[c + 1]).toFixed(1)).join('') };
}
export const chartLine = (rows, c, w, more) => line(rows, c, w - 6, TOP, HEIGHT, LEFT, more);
// Griglia con valori e giorni; le righe verticali scendono fino a bottom.
export function grid(L, w, bottom, label) {
  let o = '';
  for (let i = 0; i < 4; i++) {
    const v = L.lo + (L.hi - L.lo) * (i + .5) / 4, y = L.y(v);
    o += `<line class="g" x1="${LEFT}" x2="${w - 6}" y1="${y}" y2="${y}"/><text x="${LEFT - 6}" y="${y + 4}" text-anchor="end">${label(v)}</text>`;
  }
  const step = L.t1 - L.t0 > 90000 ? (w < 480 ? 86400 : 43200) : 21600, off = new Date(L.t1 * 1000).getTimezoneOffset() * 60;
  for (let a = Math.ceil((L.t0 - off) / step) * step + off; a <= L.t1; a += step) {
    const x = L.x(a), d = new Date(a * 1000);
    o += `<line class="g" x1="${x}" x2="${x}" y1="${TOP}" y2="${bottom}"/>`;
    if (x < w - 44) o += `<text x="${x + 4}" y="${HEIGHT + 17}">${(a - off) % 86400 ? d.toLocaleTimeString(tag(), { hour: '2-digit', minute: '2-digit' }) : d.toLocaleDateString(tag(), { weekday: 'short', day: 'numeric' })}</text>`;
  }
  return o;
}
// Mette il disegno nel riquadro e lo fa scorrere con dito, mouse e frecce. show(punto, indice) scrive i valori; at null = ultimo punto.
// bottom: fin dove scende il cursore.
export function scrub(svg, L, w, h, body, at, show, bottom = h) {
  svg.innerHTML = `${body}<line class="cu" y1="${TOP}" y2="${bottom}"/>`;
  svg.style.height = h + 'px';
  svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
  const cursor = svg.querySelector('.cu');
  const go = i => {
    at = Math.max(0, Math.min(L.pts.length - 1, i));
    const x = L.x(L.pts[at][0]);
    cursor.setAttribute('x1', x); cursor.setAttribute('x2', x);
    show(L.pts[at], at);
  };
  svg.onpointermove = svg.onpointerdown = e => {
    const x = e.clientX - svg.getBoundingClientRect().left, far = p => Math.abs(L.x(p[0]) - x);
    go(L.pts.reduce((b, p, i) => far(p) < far(L.pts[b]) ? i : b, 0));
  };
  svg.onkeydown = e => { const m = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (m) { e.preventDefault(); go(at + m); } };
  go(at ?? L.pts.length - 1);
}
export function noChart(svg) { svg.innerHTML = ''; svg.style.height = 0; return t('Ancora pochi dati: il grafico si riempie con un punto ogni 10 minuti.'); }
