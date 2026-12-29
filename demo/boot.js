// Avvio della demo: prima la lingua, poi il dispositivo finto, l'interfaccia vera e la barra.
import * as I18N from '../ui/i18n.js';
const what = new URL(import.meta.url).search.slice(1), add = (src, d) => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; if (d) s.dataset.demo = d; s.onload = ok; s.onerror = no; document.body.append(s); });
let l; try { l = localStorage.getItem('coralchemy-lang'); } catch (e) { /* memoria bloccata */ }
await I18N.use(l || navigator.language.slice(0, 2)); I18N.keep(I18N.loc());
await add(what + '.js'); await add(`../ui/${what}.js`); const ready = () => document.querySelector('main') ? add('bar.js', what) : setTimeout(ready, 30); ready();
