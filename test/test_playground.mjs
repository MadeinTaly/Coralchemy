// Il playground usa le regole vere: due mesi di imprevisti a caso e in nessun arco di 23 ore il blocco si supera.
import assert from 'node:assert'; import fs from 'node:fs';
globalThis.fetch = async u => new Response(fs.readFileSync(u));
const { createDevice } = await import('../playground/device.js'); let doses = 0, worst = 0;
for (const seed of [1, 2, 3]) {
  let x = seed * 7919; const R = () => (x = (x * 1103515245 + 12345) % 2147483648) / 2147483648, D = await createDevice(), W = D.W, was = W.ca;
  for (let h = 0; h < 24 * 20; h++) {
    const k = R(), keep = x; if (k < .03) D.power(!W.power); else if (k < .05) D.wrong(W.wrong ? 0 : 2); else if (k < .07) D.net(!W.net); else if (k < .1 && W.power) for (const confirm of [2, 1]) { const r = await D.fetch('/api/dose', { method: 'POST', body: JSON.stringify({ pump: h % 2, ml: +(R() * 6).toFixed(1), id: 'x' + h, confirm }) }); if (confirm == 2) { assert(r.status != 200, 'dose senza domanda'); x = keep; } }
    for (let i = 0; i < 6; i++) { D.advance(600); for (const p of [0, 1]) worst = Math.max(worst, D.real(p) / D.info(p).cap); }
  }
  doses += D.C.histLen(); assert(W.ca > 300 && W.ca < was + 200);
}
assert(doses > 500, 'dosi ' + doses); assert(worst <= 1.01, `arco di 23 ore al ${(worst * 100).toFixed(1)}% del blocco`);
// Pausa: niente esce, e alla ripresa nessun arretrato. L'ora di avvio è quella vera, quindi si guarda un giorno intero.
{
  const D = await createDevice(), post = (u, b) => D.fetch('/api/' + u, { method: 'POST', body: JSON.stringify(b) }); D.advance(3600); await post('pause', { minutes: -1 }); const a = D.C.histLen(); D.advance(86400); assert.equal(D.C.histLen(), a);
  assert.equal((await post('pause', { minutes: 0 })).status, 409); assert.equal((await post('pause', { minutes: 0, confirm: 1 })).status, 200); D.advance(60); assert(D.C.histLen() - a <= 1); D.advance(86400); assert(D.C.histLen() - a >= 8); assert(!D.W.alerts.some(x => /saltate|carbonio fermo/.test(x.s)));
  await post('pause', { minutes: 4 * 1440 }); D.advance(4 * 86400 + 60); assert.equal(D.W.alerts.filter(x => /carbonio fermo/.test(x.s)).length, 1); assert.equal((await (await D.fetch('/api/state')).json()).paused_s, 0);
}
console.log(`playground: ok, ${doses} dosi, peggior arco ${(worst * 100).toFixed(1)}% del blocco`);
