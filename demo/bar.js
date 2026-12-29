// Barra della demo: simula guasti e situazioni. Nessun dispositivo vero.
{
  const B = { doser: [['dose', CT.t('Fai una dose')], ['fault', CT.t('Pompa bloccata')], ['leak', CT.t('Pompa gira da sola')], ['link', CT.t('Sonde spente')], ['off', CT.t('Dosatore irraggiungibile')]], probes: [['wait', CT.t('Salta 30 secondi')], ['al', 'pH basso'], ['old', CT.t('Sonda vecchia')], ['ko', CT.t('Sonde staccate')], ['off', CT.t('Irraggiungibile')]] };
  const qui = document.currentScript.dataset.demo, altra = qui == 'doser' ? 'probes' : 'doser', b = document.createElement('div');
  b.id = 'sim'; b.style.cssText = 'position:relative;background:var(--sf);color:var(--ink);padding:.5rem 1rem;display:flex;flex-wrap:wrap;gap:.4rem .6rem;align-items:center;justify-content:center;font-size:.9rem'; b.append(CT.t('Demo con dati simulati'));
  for (const [id, t] of B[qui]) { const x = document.createElement('button'); x.id = 'sim-' + id; x.textContent = t; x.style.cssText = 'background:var(--soft);color:var(--ink);border:1px solid var(--fd);border-radius:.6rem;padding:.35rem .7rem'; x.onclick = () => SIM(id, x); b.append(x); }
  const l = document.createElement('a'); l.href = altra + '.html'; l.textContent = altra == 'doser' ? CT.t('Vai al dosatore') : CT.t('Vai alle sonde'); b.append(l); document.body.prepend(b);
  addEventListener('click', e => { const h = e.target.closest?.('a')?.getAttribute('href') || ''; if (/^\/(wifi|mini|log)?$/.test(h) || h.startsWith('http://192.')) { e.preventDefault(); if (h.startsWith('http')) location.href = altra + '.html'; } }, true);
}
