// Lingue delle pagine. Nel codice i testi sono in italiano e fanno da chiave; in lang/xx.js c'è la traduzione, con {} al posto dei valori ({1}, {2}... per cambiarne l'ordine).
export const LANGS = { it: 'Italiano', en: 'English', de: 'Deutsch', fr: 'Français', es: 'Español' };
let L = 'it', D = {};
export const loc = () => L;
export const tag = () => L == 'en' ? 'en-GB' : L;  // per numeri e date: in inglese giorno prima del mese e 24 ore
export const t = s => D[s] ?? s;
const put = (s, v) => { let i = 0; return s.replace(/\{(\d*)\}/g, (_, n) => String(v[n ? n - 1 : i++])); };
export const T = (p, ...v) => put(t(p.join('{}')), v);
export async function use(l) { L = Object.hasOwn(LANGS, l) ? l : 'en'; D = L == 'it' ? {} : (await import(`./lang/${L}.js`)).default; }
const KEY = 'coralchemy-lang';
export function keep(l) { try { localStorage.setItem(KEY, l); } catch (e) { /* senza memoria si richiede al dispositivo */ } }
// La lingua è del dispositivo: pagina, conferme e avvisi parlano la stessa. Quella vista l'ultima volta evita una richiesta in più.
export async function boot() {
  let l; try { l = localStorage.getItem(KEY); } catch (e) { /* idem */ }
  if (!l) try { l = (await (await fetch('/api/state', { signal: AbortSignal.timeout(6000) })).json()).lang; } catch (e) { /* la pagina dirà da sola che non risponde */ }
  await use(l || navigator.language.slice(0, 2)); document.documentElement.lang = L;
}
// Vero se la pagina si sta ricaricando perché il dispositivo ha un'altra lingua.
export function follow(l) { if (!Object.hasOwn(LANGS, l || '') || l == L) return false; keep(l); location.reload(); return true; }
export function dom(root) {
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); while (w.nextNode()) { const n = w.currentNode, s = n.data.trim(); if (s) n.data = n.data.replace(s, () => t(s)); }
  for (const a of ['aria-label', 'placeholder']) for (const e of root.querySelectorAll(`[${a}]`)) e.setAttribute(a, t(e.getAttribute(a)));
}
export const picker = () => `<label class="lng">${t('Lingua')}<select id="lng">${Object.entries(LANGS).map(([k, n]) => `<option value="${k}"${k == L ? ' selected' : ''}>${n}</option>`).join('')}</select></label>`;
globalThis.CT = { t, T, loc, tag };
