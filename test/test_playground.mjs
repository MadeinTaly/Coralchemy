// Il playground usa le regole vere: due mesi di imprevisti a caso e in nessun arco di 23 ore il blocco si supera.
import assert from 'node:assert'; import fs from 'node:fs';
globalThis.fetch = async u => new Response(fs.readFileSync(u));
const { createDevice } = await import('../playground/device.js'); let doses = 0, worst = 0;
for (const seed of [1, 2, 3]) {
  let x = seed * 7919; const R = () => (x = (x * 1103515245 + 12345) % 2147483648) / 2147483648, D = await createDevice(), W = D.W, was = W.ca;
  for (let h = 0; h < 24 * 20; h++) {
    const k = R(); if (k < .03) D.power(!W.power); else if (k < .05) D.wrong(W.wrong ? 0 : 2); else if (k < .07) D.net(!W.net); else if (k < .1 && W.power) await D.fetch('/api/dose', { method: 'POST', body: JSON.stringify({ pump: h % 2, ml: +(R() * 6).toFixed(1), id: 'x' + h, confirm: 2 }) });
    for (let i = 0; i < 6; i++) { D.advance(600); for (const p of [0, 1]) worst = Math.max(worst, D.real(p) / D.info(p).cap); }
  }
  doses += D.C.histLen(); assert(W.ca > 300 && W.ca < was + 200);
}
assert(doses > 500, 'dosi ' + doses); assert(worst <= 1.01, `arco di 23 ore al ${(worst * 100).toFixed(1)}% del blocco`);
console.log(`playground: ok, ${doses} dosi, peggior arco ${(worst * 100).toFixed(1)}% del blocco`);
