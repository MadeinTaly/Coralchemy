// Flaconi ed etichette in 2D: stessi profili e stesse illustrazioni per la scena 3D e per le miniature. Nessuna dipendenza.
const TAU = Math.PI * 2, SANS = 'px "Alegreya Sans","Segoe UI",sans-serif';
// body: profilo [raggio, altezza]; cap: [raggio, altezza, quota]; full: altezza utile del liquido; r: larghezza dell'etichetta; solid: opaco; glass: nome stampato sul vetro.
export const SHAPE = {
  bottle: { body: [[0, .02], [2.0, .02], [2.24, .12], [2.36, .4], [2.36, 4.5], [2.22, 4.92], [1.9, 5.12], [1.3, 5.18], [1.16, 5.3], [1.16, 5.6]], cap: [1.42, .85, 5.42], full: 4.25, r: 1 },
  round: { body: [[0, .02], [2.05, .02], [2.27, .12], [2.36, .35], [2.36, 4.0], [2.31, 4.25], [2.16, 4.5], [1.9, 4.7], [1.55, 4.86], [1.2, 4.95], [1.2, 5.2], [0, 5.2]], cap: [1.36, 1.0, 5.15], full: 3.9, r: 1, solid: true },
  jar: { body: [[0, .02], [2.1, .02], [2.3, .1], [2.36, .3], [2.36, 5.0], [0, 5.0]], cap: [2.46, 1.15, 5.0], full: 4.6, r: 1, solid: true },
  vodka: { body: [[0, .02], [1.9, .02], [2.2, .12], [2.34, .4], [2.36, 3.3], [2.31, 3.55], [2.14, 3.82], [1.8, 4.06], [1.35, 4.2], [1.0, 4.28], [.8, 4.42], [.76, 5.3], [.88, 5.36], [.88, 5.5]], cap: [.95, 1.0, 5.42], full: 3.15, r: 1, glass: true },
  tall: { body: [[0, .02], [1.55, .02], [1.75, .12], [1.82, .4], [1.82, 3.7], [1.76, 3.95], [1.6, 4.2], [1.25, 4.45], [.85, 4.62], [.68, 4.8], [.62, 5.3], [.74, 5.36], [.74, 5.5]], cap: [.8, 1.05, 5.42], full: 3.5, r: .775, glass: true },
};
export const LABEL_W = 540, labelH = f => Math.round(506 * f.full / 4.25);

const hex = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
const mix = (a, b, k) => { const x = hex(a), y = hex(b); return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * k).toString(16).padStart(2, '0')).join(''); };
export const tones = ink => [mix(ink, '#0b1433', .55), ink, mix(ink, '#ffffff', .45), mix(ink, '#ffffff', .8)];
const pale = c => c.map(x => mix(x, '#ffffff', .62));
const dot = (x, a, b, r) => { x.beginPath(); x.arc(a, b, r, 0, 7); x.fill(); };
const line = (x, w, c, f) => { x.strokeStyle = c; x.lineWidth = w; x.beginPath(); f(); x.stroke(); };
function ball(x, [dark, ink, light], a, b, r) { const g = x.createRadialGradient(a - r * .35, b - r * .45, r * .08, a, b, r); g.addColorStop(0, light); g.addColorStop(.5, ink); g.addColorStop(1, dark); x.fillStyle = g; dot(x, a, b, r); }
const branch = (out, x, y, a, len, w, n) => { const X = x + Math.cos(a) * len, Y = y - Math.sin(a) * len; out.push([x, y, X, Y, w]); if (n) for (const s of [-1, 1]) branch(out, X, Y, a + s * (.24 + .1 * ((n * 7 + s + 3) % 3)), len * (s > 0 ? .86 : .74), w * .84, n - 1); return out; };
function clown(x, X, Y, s, flip = 1) {  // pesce pagliaccio
  x.save(); x.translate(X, Y); x.scale(s * flip, s); x.lineJoin = 'round';
  const body = () => { x.beginPath(); x.moveTo(-46, 0); x.bezierCurveTo(-30, -34, 28, -36, 50, -2); x.bezierCurveTo(28, 32, -30, 32, -46, 0); };
  x.fillStyle = '#f07818'; x.strokeStyle = '#1a1f36'; x.lineWidth = 5;
  for (const f of [[[-42, 0], [-78, -26], [-70, 0], [-78, 26]], [[-22, -20], [-4, -48], [22, -40], [24, -22]], [[-14, 20], [2, 42], [18, 24]]]) { x.beginPath(); f.forEach(([a, b], i) => i ? x.lineTo(a, b) : x.moveTo(a, b)); x.closePath(); x.fill(); x.stroke(); }
  body(); x.fill(); x.save(); x.clip(); for (const [a, w] of [[20, 13], [-10, 15], [-38, 9]]) { line(x, w + 7, '#1a1f36', () => { x.moveTo(a, -40); x.quadraticCurveTo(a + 9, 0, a, 40); }); line(x, w, '#fff', () => { x.moveTo(a, -40); x.quadraticCurveTo(a + 9, 0, a, 40); }); } x.restore();
  body(); x.stroke(); x.fillStyle = '#fff'; dot(x, 36, -7, 7); x.fillStyle = '#1a1f36'; dot(x, 38, -7, 4); line(x, 3, '#1a1f36', () => { x.arc(40, 3, 6, .3, 2); }); x.restore();
}
// Illustrazioni: x = contesto, c = quattro toni, h = altezza. Metà bassa dell'etichetta, più alte a sinistra.
const ART = {
  branch(x, c, h) {
    x.lineCap = 'round';
    for (const [t, arms] of [[pale(c), [[20, h + 20, 1.35, 104, 34, 4], [270, h + 20, 1.75, 84, 30, 4], [400, h + 20, 1.6, 60, 30, 3]]], [c, [[76, h + 20, 1.82, 84, 48, 4], [338, h + 20, 1.25, 62, 42, 3], [205, h + 20, 1.5, 88, 54, 4]]]]) {
      const L = arms.flatMap(a => branch([], ...a));
      for (const [i, k, d] of [[0, 1, 0], [1, .76, -.05], [2, .24, -.2]]) for (const [a, b, X, Y, w] of L) line(x, w * k, t[i], () => { x.moveTo(a + w * d, b); x.lineTo(X + w * d, Y); });
      x.fillStyle = t[3]; L.forEach(([a, b, X, Y, w], i) => { for (let k = .15; k < 1; k += .28) dot(x, a + (X - a) * k + w * (i % 2 ? .24 : .06), b + (Y - b) * k, w * .06); });
    }
  },
  lobes(x, c, h) {
    const p = pale(c); for (const [a, b, r] of [[60, 215, 40], [140, 235, 46], [330, 150, 42]]) ball(x, p, a, h - b, r);
    for (const [a, b, r] of [[112, 182, 56], [208, 158, 52], [52, 122, 60], [292, 118, 56], [168, 108, 68], [378, 70, 54], [102, 45, 68], [244, 50, 76], [28, 22, 56], [336, 5, 68], [172, -12, 62], [430, 0, 44]]) {
      ball(x, c, a, h - b, r); x.save(); x.beginPath(); x.arc(a, h - b, r, 0, 7); x.clip();
      for (let i = 0; i < 44; i++) { const t = i * 2.4, q = r * .94 * Math.sqrt(i / 44), X = a + Math.cos(t) * q, Y = h - b + Math.sin(t) * q; x.globalAlpha = .5; x.fillStyle = c[0]; dot(x, X + 1, Y + 1.5, r * .062); x.globalAlpha = .9; x.fillStyle = c[3]; dot(x, X, Y, r * .045); } x.restore();
    }
  },
  anemone(x, c, h) {
    const X = 186, Y = h - 74; x.lineCap = 'round'; const g = x.createLinearGradient(X - 90, 0, X + 90, 0); g.addColorStop(0, c[0]); g.addColorStop(.4, c[1]); g.addColorStop(1, c[0]);
    x.fillStyle = g; x.beginPath(); x.moveTo(X - 88, Y); x.quadraticCurveTo(X - 44, h - 24, X - 104, h + 10); x.lineTo(X + 104, h + 10); x.quadraticCurveTo(X + 44, h - 24, X + 88, Y); x.fill();
    for (let i = -3; i <= 3; i++) { x.globalAlpha = .35; line(x, 5, c[2], () => { x.moveTo(X + i * 22, Y + 8); x.quadraticCurveTo(X + i * 13, h - 24, X + i * 28, h + 10); }); } x.globalAlpha = 1;
    for (let r = 0; r < 4; r++) {
      if (r == 2) clown(x, X + 116, Y - 46, .92, -1);
      const t = r ? c : pale(c), n = 17 - r * 2;
      for (let i = 0; i <= n; i++) {
        const a = Math.PI * (.01 + .98 * (i + (r % 2) * .5) / (n + .5)), l = (182 - r * 34) * (1 + .1 * Math.sin(i * 2.3 + r * 1.9)), s = Math.cos(a) * (84 - r * 10), k = 30 * Math.sin(i * 1.7 + r * 2), ex = X + s + Math.cos(a) * l * .8, ey = Y + r * 6 - Math.sin(a) * l;
        const f = () => { x.moveTo(X + s, Y + r * 6); x.bezierCurveTo(X + s + Math.cos(a) * l * .2 + k, Y - Math.sin(a) * l * .4, ex - k, ey + Math.sin(a) * l * .3, ex, ey); };
        line(x, 15 - r, t[0], f); line(x, 9 - r * .5, t[r > 1 ? 2 : 1], f); x.fillStyle = t[3]; dot(x, ex, ey, 6.5);
      }
    }
  },
  polyps(x, c, h) {
    const p = pale(c); for (const [a, b, r] of [[60, 222, 32], [130, 232, 34], [205, 212, 32], [300, 150, 32]]) ball(x, p, a, h - b, r);
    for (const [a, b, r] of [[90, 178, 38], [168, 166, 40], [245, 132, 36], [40, 122, 40], [120, 110, 45], [204, 86, 44], [288, 78, 40], [360, 52, 38], [56, 50, 46], [145, 34, 48], [242, 22, 48], [334, 6, 44], [420, 10, 38], [28, -8, 42]]) {
      const Y = h - b; ball(x, c, a, Y, r); x.lineCap = 'round';
      for (let i = 0; i < 14; i++) { const t = i * TAU / 14 + a, u = Math.cos(t), v = Math.sin(t); line(x, r * .13, c[i % 2 ? 3 : 2], () => { x.moveTo(a + u * r * .4, Y + v * r * .4); x.lineTo(a + u * r * .84, Y + v * r * .84); }); }
      x.fillStyle = c[3]; dot(x, a, Y, r * .38); x.fillStyle = c[0]; dot(x, a, Y, r * .27); x.fillStyle = '#ffffffb0'; dot(x, a - r * .1, Y - r * .1, r * .07);
    }
  },
};
// Nome su una riga, o due se è lungo, spezzato vicino al centro.
function split(t) {
  if (t.length < 13) return [t]; const cuts = [...t].flatMap((c, i) => /[\s-]/.test(c) && i > 1 && i < t.length - 2 ? [i + 1] : []); if (!cuts.length) return [t];
  const k = cuts.sort((a, b) => Math.abs(a - t.length / 2) - Math.abs(b - t.length / 2))[0]; return [t.slice(0, k).trim(), t.slice(k)];
}
// p: name, left, size, level (0-1), look. im: foto già caricata o niente.
export function label(x, p, im) {
  const f = SHAPE[p.look.bottle], w = LABEL_W, h = labelH(f), L = p.look, mid = w * .455; x.clearRect(0, 0, w, h); x.textAlign = 'center'; x.lineJoin = 'round';
  const fit = (t, y, size, max) => { do x.font = '700 ' + size + SANS; while (x.measureText(t).width > max && (size -= 4) > 24); x.fillText(t, mid, y); };
  const title = (ls, y, size, gap, max) => ls.forEach((t, i) => fit(t, ls.length > 1 ? y - gap * .42 + i * gap : y, ls.length > 1 ? size * .76 : size, max));
  if (f.solid) {
    x.save(); x.beginPath(); x.roundRect(20, 0, 452, h, 18); x.clip();
    if (im) { const k = Math.max(452 / im.width, h / im.height), a = 452 / k, b = h / k; x.drawImage(im, (im.width - a) / 2, (im.height - b) / 2, a, b, 20, 0, 452, h); }
    else if (ART[L.art]) ART[L.art](x, tones(L.ink), h);
    if (p.size) { x.save(); if (!im) x.globalCompositeOperation = 'destination-out'; x.translate(378, 236); x.scale(1.25, 1); const g = x.createRadialGradient(0, 0, 10, 0, 0, 132); for (const [k, a] of [[0, 'f4'], [.5, 'e0'], [.75, '80'], [1, '00']]) g.addColorStop(k, '#ffffff' + a); x.fillStyle = g; dot(x, 0, 0, 132); x.restore(); }
    x.restore(); if (!im) { x.fillStyle = mix(L.ink, '#14265e', .55); title(split(p.name), 88, 88, 68, 436); }
    if (p.size) {
      x.fillStyle = '#dfe5f2'; x.beginPath(); x.roundRect(486, 120, 30, h - 140, 15); x.fill(); const v = (h - 140) * Math.min(1, p.level); if (v > 1) { x.fillStyle = L.liquid; x.beginPath(); x.roundRect(486, h - 20 - v, 30, v, 15); x.fill(); x.strokeStyle = '#0b143333'; x.lineWidth = 2; x.stroke(); }
      x.fillStyle = '#101a38'; x.textAlign = 'right'; x.font = '700 124' + SANS; x.fillText(p.left, 462, 236); x.font = '700 56' + SANS; x.fillText('di ' + p.size + ' ml', 462, 292);
    }
    return;
  }
  const g = f.glass, bare = /^Pompa \d$/.test(p.name);
  if (g) { x.fillStyle = L.ink; title(split(p.name.toUpperCase()), p.size ? 128 : h * .5, 108, 88, 400); }
  else if (!bare) { x.fillStyle = '#fbfcff'; x.beginPath(); x.roundRect(28, 14, 430, 150, 16); x.fill(); x.fillStyle = L.ink; x.fillRect(28, 126, 430, 22); x.fillStyle = '#101a38'; fit(p.name, 96, 84, 390); }
  if (!p.size) return;
  x.fillStyle = '#101a38'; x.lineCap = 'round';
  for (let i = 0; i <= 8; i++) { const y = h - 8 - (h - 16) * i / 8; x.globalAlpha = i % 2 ? .35 : .7; line(x, 7, '#101a38', () => { x.moveTo(w - 14, y); x.lineTo(w - 14 - (i % 2 ? 26 : 52), y); }); }
  x.globalAlpha = 1; fit(String(p.left), h - (g ? 76 : 150), g ? 112 : 160, 400); fit('di ' + p.size + ' ml', h - (g ? 18 : 66), g ? 56 : 74, 400);
}
// Miniatura: flacone visto di fronte, riempito al livello dato.
export function flask(cv, p, im) {
  const f = SHAPE[p.look.bottle], L = p.look, d = Math.min(devicePixelRatio || 1, 2), W = cv.clientWidth || 96, H = cv.clientHeight || 128; cv.width = W * d; cv.height = H * d;
  const x = cv.getContext('2d'), s = Math.min(W / 5.3, H / 6.9); x.scale(d, d); x.translate(W / 2, H - s * .3); x.scale(s, s);
  const path = () => { x.beginPath(); f.body.forEach(([r, y], i) => i ? x.lineTo(r, -y) : x.moveTo(r, -y)); [...f.body].reverse().forEach(([r, y]) => x.lineTo(-r, -y)); x.closePath(); }, R = 2.36 * f.r;
  const sh = x.createRadialGradient(0, 0, 0, 0, 0, R * 1.15); sh.addColorStop(0, '#0006'); sh.addColorStop(1, '#0000'); x.save(); x.scale(1, .12); x.fillStyle = sh; x.beginPath(); x.arc(0, 0, R * 1.15, 0, 7); x.fill(); x.restore();
  const side = (a, b, c) => { const g = x.createLinearGradient(-R, 0, R, 0); g.addColorStop(0, b); g.addColorStop(.28, a); g.addColorStop(.7, a); g.addColorStop(1, c); return g; };
  path(); x.fillStyle = f.solid ? side('#ffffff', '#e3e8f3', '#c3cbde') : side('#e9eefad0', '#c9d3eacc', '#aab7d6cc'); x.fill();
  x.save(); path(); x.clip();
  if (!f.solid) { const t = .2 + Math.min(1, p.level) * f.full; x.fillStyle = side(L.liquid, mix(L.liquid, '#ffffff', .3), mix(L.liquid, '#0b1433', .25)); x.fillRect(-3, -t, 6, t); x.fillStyle = mix(L.liquid, '#ffffff', .45); x.beginPath(); x.ellipse(0, -t, R * .97, .16, 0, 0, 7); x.fill(); }
  const o = document.createElement('canvas'); o.width = LABEL_W; o.height = labelH(f); label(o.getContext('2d'), p, im); x.drawImage(o, -1.94 * f.r, -.2 - f.full, 3.88 * f.r, f.full);
  x.fillStyle = '#ffffff66'; x.fillRect(-R * .86, -6, R * .1, 6); x.restore();
  const [r, h, y] = f.cap; x.fillStyle = f.glass ? side('#c3ccdd', '#97a3bb', '#7d89a3') : side('#ffffff', '#dfe5f1', '#bcc5d9'); x.beginPath(); x.roundRect(-r, -y - h, 2 * r, h, .16); x.fill(); x.fillStyle = '#0b143322'; x.fillRect(-r, -y - .05, 2 * r, .05);
}
// Solo l'illustrazione, per sceglierla.
export function swatch(cv, art, ink) { cv.width = 270; cv.height = 180; const x = cv.getContext('2d'); x.fillStyle = '#f7f9fe'; x.fillRect(0, 0, 270, 180); x.scale(.56, .56); x.translate(0, 0); if (ART[art]) ART[art](x, tones(ink), 321); else line(x, 10, '#aab4cc', () => { x.moveTo(180, 210); x.lineTo(300, 110); }); }
