// Dentro il riquadro: l'interfaccia vera, con le richieste girate al dispositivo simulato della pagina che la contiene.
{
  const what = location.hash.slice(1) == 'probes' ? 'probes' : 'doser', add = src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = no; document.body.append(s); });
  const go = async () => {
    const { DEV, I18N } = parent; globalThis.CT = I18N;
    if (what == 'doser') window.fetch = (u, o) => DEV.fetch(u, o); else { globalThis.SIMENV = { now: DEV.clock, ph: () => DEV.pH(DEV.W.now), temp: () => DEV.temp(DEV.W.now) }; await add('../demo/probes.js'); }
    addEventListener('click', e => { const h = e.target.closest?.('a')?.getAttribute('href') || ''; if (/^\/(wifi|mini|log)?$/.test(h) || /^http:\/\/(10|192)\./.test(h)) e.preventDefault(); }, true);
    await add(`../ui/${what}.js`);
  };
  if (parent == window) location.replace('./'); else go();
}
