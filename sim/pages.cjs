// Apre le pagine vere dentro la rete simulata. Esce con errore alla prima cosa che non torna.
const { chromium } = require(process.env.PW), D = 'http://10.77.0.11/', S = 'http://10.77.0.12/';
const vero = (t, x) => { if (!x) throw Error(t); console.log(t); };
(async () => {
  const b = await chromium.launch({ executablePath: process.env.H, args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const err = [], apri = async (url, user, tre) => {
    const x = await b.newContext({ viewport: { width: 1280, height: 900 }, colorScheme: 'dark', reducedMotion: 'reduce', httpCredentials: { username: 'admin', password: user } }), p = await x.newPage();
    p.setDefaultTimeout(20000); p.on('pageerror', e => err.push(e.message)); if (!tre) await p.route('**/*3d.js', r => r.abort());  // il disegno software falserebbe i tempi
    await p.goto(url); return p;
  };
  const p = await apri(D, 'prova-sim'); await p.waitForFunction('window.DOSER_READY'); await p.waitForSelector('#nd a:has-text("Sonde")');
  const a = await p.$$eval('#nd a', l => l.map(e => e.href + ' ' + e.textContent)); vero('doser mostra: ' + a.join(', '), a.some(t => t.startsWith(S) && /pH 8/.test(t)) && a.some(t => /Lampada/.test(t)));
  const ph = await p.textContent('.rd:has-text("pH")'); vero('letture in testa: ' + ph + ', ' + await p.textContent('.rd:has-text("Luce")'), /8,/.test(ph));
  await p.click('.u'); await p.fill('#man', '1'); await p.click('#dose'); await p.waitForSelector('#ask[open]'); vero('conferma: ' + await p.textContent('#aq'), true); await p.click('#yes');
  await p.waitForFunction(() => /funzione/.test(document.querySelector('#dw').textContent)); vero('la pompa gira: ' + await p.textContent('#dw'), true); await p.click('#dlg [data-close]');
  await p.click('#nd a:has-text("Sonde")'); await p.waitForFunction('window.PROBES_READY'); await p.waitForSelector('a:has-text("Dosatore")');
  vero('probes mostra: ' + await p.textContent('a[href="' + D + '"]'), true); await p.click('a[href="' + D + '"]'); await p.waitForFunction('window.DOSER_READY').catch(async e => { throw Error('ritorno: ' + p.url() + ' ' + await p.evaluate(() => document.readyState + ' | ' + document.body.innerText.slice(0, 200) + ' | ' + performance.getEntriesByType('resource').concat(performance.getEntriesByType('navigation')).map(r => r.name.split('/').slice(3).join('/') + ' ' + Math.round(r.startTime) + '+' + Math.round(r.duration)).join(', ')).catch(x => x.message)); }); vero('andata e ritorno fra i due', p.url() == D);
  const q = await apri(D, 'prova-sim'); await q.context().route('**/doser.js', r => r.abort()); await q.goto(D); await q.waitForURL('**/mini'); await q.waitForFunction(() => /ml/.test(document.body.textContent)); vero('senza interfaccia esterna si apre /mini', true);
  const f = await apri(D, 'prova-sim', true); await f.waitForTimeout(9000); await f.screenshot({ path: process.env.FOTO + '/doser.png', timeout: 60000 });
  if (err.length) throw Error('errori nella pagina: ' + err.join('; '));
  await b.close();
})().catch(e => { console.error(e.message.slice(0, 1500)); process.exit(1); });
