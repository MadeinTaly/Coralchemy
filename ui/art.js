// Flaconi ed etichette in 2D: stessi profili e stesse illustrazioni per la scena 3D e per le miniature. Nessuna libreria.
import { T, t as tr } from './i18n.js';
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
// Ramo di acropora: tronco che si assottiglia, fitto di coralliti anche sui bordi.
function finger(x, c, X, Y, a, len, w) {
  const n = Math.ceil(len / 7), P = Array.from({ length: n + 1 }, (_, i) => { const k = i / n, b = a + Math.sin(k * 2.2 + X) * .13; return [X + Math.cos(b) * len * k, Y - Math.sin(b) * len * k, w * (1 - k * .52) * (k > .93 ? .82 : 1)]; });
  for (const [i, k, dx] of [[0, 1.12, 0], [1, .94, -.04]]) { x.fillStyle = c[i]; for (const [u, v, r] of P) dot(x, u + r * dx, v, r * k); }
  x.globalAlpha = .55; x.fillStyle = c[2]; for (const [u, v, r] of P) dot(x, u - r * .34, v - r * .1, r * .3); x.globalAlpha = 1;
  P.forEach(([u, v, r], i) => { if (i % 2) return; for (const q of [-1.06, -.45, .2, .8, 1.08]) { const m = u - Math.sin(a) * -q * r, o = v + Math.cos(a) * q * r * .9 + (q * 7 % 3); x.fillStyle = c[0]; dot(x, m, o, w * .13); x.fillStyle = c[3]; dot(x, m - 1, o - 1.5, w * .075); } });
}
// Illustrazioni: x = contesto, c = quattro toni, h = altezza. Metà bassa dell'etichetta, più alte a sinistra.
const ART = {
  staghorn(x, c, h) {
    const p = pale(c); for (const [X, a, l, w] of [[60, 1.75, 250, 17], [250, 1.45, 215, 17], [350, 1.15, 165, 15]]) finger(x, p, X, h + 10, a, l, w);
    for (const [X, Y, a, l, w] of [[150, 10, 2.25, 175, 21], [170, 10, 1.92, 250, 24], [215, 10, 1.55, 235, 26], [255, 10, 1.22, 215, 23], [300, 10, .92, 175, 21], [112, -78, 2.55, 92, 16], [135, -120, 1.72, 118, 16], [212, -130, 1.98, 92, 16], [232, -112, 1.12, 112, 16], [318, -92, 1.32, 90, 15], [352, -40, .62, 84, 15], [60, 10, 2.0, 120, 19], [395, 10, 1.2, 90, 18]]) finger(x, c, X, h + Y, a, l, w);
  },
  bubbles(x, c, h) {
    const L = []; for (let r = 0; r < 7; r++) for (let i = 0; i < 9 - r; i++) L.push([24 + i * 50 + r * 21 + (i * 7 + r * 5) % 9, 12 + r * 33 + (i * 5 % 11), 28 + (i * 3 + r) % 7]);
    L.sort((a, b) => b[1] - a[1]); for (const [a, b, r] of L) { x.fillStyle = c[0]; dot(x, a, h - b, r + 2.5); ball(x, c, a, h - b, r); x.fillStyle = '#ffffffc8'; x.beginPath(); x.ellipse(a - r * .36, h - b - r * .42, r * .26, r * .15, -.7, 0, 7); x.fill(); }
  },
  mushroom(x, c, h) {
    for (const [a, b, r] of [[80, 196, 58], [205, 172, 60], [320, 112, 58], [60, 92, 66], [185, 72, 76], [330, 22, 70], [92, -4, 62], [430, 30, 48]]) {
      const Y = h - b, N = 26, rim = k => { x.beginPath(); for (let i = 0; i <= N * 3; i++) { const t = i / (N * 3) * TAU, q = r * k * (1 + .055 * Math.sin(t * 9 + a)); x.lineTo(a + Math.cos(t) * q, Y + Math.sin(t) * q * .72); } x.closePath(); };
      x.fillStyle = c[0]; rim(1.07); x.fill(); const g = x.createRadialGradient(a, Y - r * .1, r * .1, a, Y, r); g.addColorStop(0, c[2]); g.addColorStop(.6, c[1]); g.addColorStop(1, c[0]); x.fillStyle = g; rim(1); x.fill();
      for (let i = 0; i < N; i++) { const t = i / N * TAU; line(x, r * .035, i % 2 ? c[2] : c[0], () => { x.moveTo(a + Math.cos(t) * r * .24, Y + Math.sin(t) * r * .17); x.lineTo(a + Math.cos(t) * r * .92, Y + Math.sin(t) * r * .66); }); if (i % 2) { x.fillStyle = '#f2a04c'; dot(x, a + Math.cos(t) * r * .7, Y + Math.sin(t) * r * .5, r * .05); } }
      x.fillStyle = '#f2a04c'; x.beginPath(); x.ellipse(a, Y, r * .17, r * .11, 0, 0, 7); x.fill();
    }
  },
  clam(x, c, h) {
    const X = 205, Y = h - 92, edge = (k, n, amp, sq) => { x.beginPath(); for (let i = 0; i <= 160; i++) { const t = i / 160 * TAU, q = 190 * k * (1 + amp * Math.sin(t * n)); x.lineTo(X + Math.cos(t) * q, Y + Math.sin(t) * q * sq); } x.closePath(); };
    x.fillStyle = '#d9d2c0'; edge(1.06, 11, .05, .64); x.fill(); x.fillStyle = c[0]; edge(1, 11, .075, .6); x.fill(); x.fillStyle = c[1]; edge(.92, 11, .085, .56); x.fill(); x.fillStyle = c[2]; x.globalAlpha = .55; edge(.62, 11, .09, .44); x.fill(); x.globalAlpha = 1;
    for (let i = 0; i < 120; i++) { const t = i * 2.4, q = .42 + .46 * ((i * 37 % 100) / 100), k = 1 + .085 * Math.sin(t * 11); x.fillStyle = i % 3 ? '#46c7d8' : c[3]; dot(x, X + Math.cos(t) * 190 * q * k, Y + Math.sin(t) * 190 * q * k * .56, i % 3 ? 5 : 3.4); }
    x.fillStyle = c[0]; x.beginPath(); x.ellipse(X, Y, 92, 15, 0, 0, 7); x.fill(); line(x, 5, c[3], () => x.ellipse(X, Y, 92, 15, 0, 0, 7)); x.fillStyle = c[0]; dot(x, X + 96, Y - 46, 17); x.fillStyle = c[3]; dot(x, X + 96, Y - 46, 9);
  },
  branch(x, c, h) {
    x.lineCap = 'round';
    for (const [t, arms] of [[pale(c), [[20, h + 20, 1.35, 78, 30, 4], [270, h + 20, 1.75, 70, 28, 4], [400, h + 20, 1.6, 56, 28, 3]]], [c, [[76, h + 20, 1.82, 70, 44, 4], [338, h + 20, 1.25, 62, 40, 3], [205, h + 20, 1.5, 74, 50, 4]]]]) {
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
// Quadratini blu sul lato: pesce, goccia, corallo.
const ICONS = [
  (x, X, Y) => { x.beginPath(); x.ellipse(X + 2, Y, 12, 7, 0, 0, 7); x.fill(); x.beginPath(); x.moveTo(X - 8, Y); x.lineTo(X - 16, Y - 8); x.lineTo(X - 16, Y + 8); x.fill(); },
  (x, X, Y) => { x.beginPath(); x.moveTo(X, Y - 14); x.quadraticCurveTo(X + 13, Y + 3, X, Y + 13); x.quadraticCurveTo(X - 13, Y + 3, X, Y - 14); x.fill(); },
  (x, X, Y) => { x.lineCap = 'round'; for (const [a, b, c, d] of [[0, 14, 0, -4], [0, 4, -9, -5], [0, 1, 9, -9], [-9, -5, -10, -12], [0, -4, -2, -13]]) line(x, 4, '#ffffff', () => { x.moveTo(X + a, Y + b); x.lineTo(X + c, Y + d); }); },
];
// Nome su una riga, o due se è lungo, spezzato vicino al centro.
function split(s) {
  if (s.length < 13) return [s]; const cuts = [...s].flatMap((c, i) => /[\s-]/.test(c) && i > 1 && i < s.length - 2 ? [i + 1] : []); if (!cuts.length) return [s];
  const k = cuts.sort((a, b) => Math.abs(a - s.length / 2) - Math.abs(b - s.length / 2))[0]; return [s.slice(0, k).trim(), s.slice(k)];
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
    x.restore();
    if (!im) {
      const SERIF = 'px Gelasio,Georgia,"Noto Serif","Times New Roman",serif', blue = mix('#1d4b9c', L.ink, .18), ls = split(p.name); x.fillStyle = blue; x.textAlign = 'left';
      let z = ls.length > 1 ? 58 : 76; do x.font = 'italic 700 ' + z + SERIF; while (Math.max(...ls.map(t => x.measureText(t).width)) > 424 && (z -= 2) > 24);
      ls.forEach((t, i) => x.fillText(t, 34, (ls.length > 1 ? 60 : 78) + i * z * .98)); let y = ls.length > 1 ? 60 + z + 38 : 122;
      x.font = 'italic 700 24' + SERIF; for (const t of tr(p.sub || '').split('|').filter(Boolean)) { x.fillText(t, 36, y, 380); y += 30; }
      ICONS.forEach((f, i) => { const Y = 142 + i * 50; x.fillStyle = '#1f55a8'; x.fillRect(428, Y, 42, 42); x.fillStyle = x.strokeStyle = '#ffffff'; f(x, 449, Y + 21); });
    }
    if (p.size) {
      x.fillStyle = '#dfe5f2'; x.beginPath(); x.roundRect(488, 130, 28, h - 150, 14); x.fill(); const v = (h - 150) * Math.min(1, p.level); if (v > 1) { x.fillStyle = L.liquid; x.beginPath(); x.roundRect(488, h - 20 - v, 28, v, 14); x.fill(); x.strokeStyle = '#0b143340'; x.lineWidth = 2; x.stroke(); }
      const X = 214, Y = h - 178, W = 232, H = 150; x.save(); x.shadowColor = '#0b143366'; x.shadowBlur = 16; x.shadowOffsetY = 5; x.fillStyle = '#ffffff'; x.beginPath(); x.roundRect(X, Y, W, H, 10); x.fill(); x.restore();
      x.fillStyle = '#12306e'; x.textAlign = 'center'; const c = X + W / 2; let z = 112; do x.font = '700 ' + z + SANS; while (x.measureText(p.left).width > W - 24 && (z -= 4)); x.fillText(p.left, c, Y + 92); x.font = '700 40' + SANS; x.fillText(T`di ${p.size} ml`, c, Y + 134);
    }
    return;
  }
  const g = f.glass, bare = /^Pompa \d$/.test(p.name);
  if (g) { x.fillStyle = L.ink; title(split(p.name.toUpperCase()), p.size ? 128 : h * .5, 108, 88, 400); }
  else if (!bare) { x.fillStyle = '#fbfcff'; x.beginPath(); x.roundRect(28, 14, 430, 150, 16); x.fill(); x.fillStyle = L.ink; x.fillRect(28, 126, 430, 22); x.fillStyle = '#101a38'; fit(p.name, 96, 84, 390); }
  if (!p.size) return;
  x.fillStyle = '#101a38'; x.lineCap = 'round';
  for (let i = 0; i <= 8; i++) { const y = h - 8 - (h - 16) * i / 8; x.globalAlpha = i % 2 ? .35 : .7; line(x, 7, '#101a38', () => { x.moveTo(w - 14, y); x.lineTo(w - 14 - (i % 2 ? 26 : 52), y); }); }
  x.globalAlpha = 1; fit(String(p.left), h - (g ? 76 : 150), g ? 112 : 160, 400); fit(T`di ${p.size} ml`, h - (g ? 18 : 66), g ? 56 : 74, 400);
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
// Miniatura della testata: k = kfs, kxf o nkp.
export function head(cv, k, tint, rotor) {
  const d = Math.min(devicePixelRatio || 1, 2), W = cv.clientWidth || 102, H = cv.clientHeight || 134; cv.width = W * d; cv.height = H * d; const x = cv.getContext('2d'), s = Math.min(W, H) / 8; x.scale(d, d); x.translate(W / 2, H * .46); x.scale(s, s);
  const lit = (a, b) => { const g = x.createLinearGradient(-3, -3, 3, 3); g.addColorStop(0, a); g.addColorStop(1, b); return g; }, disc = (r, c) => { x.fillStyle = c; dot(x, 0, 0, r); }, box = (w, h, r, y = 0) => { x.beginPath(); x.roundRect(-w / 2, y - h / 2, w, h, r); x.fill(); };
  for (const a of [-1.1, 1.1]) line(x, .62, '#e9eef8', () => { x.moveTo(a, 1); x.lineTo(a, 4.1); }); x.fillStyle = lit('#ffffff', '#c6cee0');
  if (k == 'kfs') { x.beginPath(); x.moveTo(-3.5, .3); x.lineTo(-1.6, -2.1); x.arc(0, 0, 2.6, -2.2, -.94); x.lineTo(3.5, -.3); x.lineTo(3.5, .3); x.lineTo(1.6, 2.1); x.arc(0, 0, 2.6, .94, 2.2); x.closePath(); x.fill(); } else if (k == 'nkp') box(7, 4.4, .5);
  x.fillStyle = '#7d89a3'; if (k != 'kxf') for (const a of [-3, 3]) dot(x, a, 0, .22);
  if (k == 'kxf') { x.fillStyle = lit(mix(tint, '#ffffff', .25), mix(tint, '#0b1433', .25)); box(5.4, 5.8, 1.1); x.fillStyle = '#2b2f3c'; box(4.2, 4, .7, -.1); }
  else { x.globalAlpha = .85; x.fillStyle = lit(mix(tint, '#ffffff', .35), mix(tint, '#0b1433', .2)); box(3.7, 3.2, .4, 1.6); dot(x, 0, 0, 2.35); x.globalAlpha = 1; }
  line(x, .5, '#ffffffb0', () => x.arc(0, 0, 1.75, 2.2, .94)); disc(1.35, lit(mix(rotor, '#ffffff', .25), mix(rotor, '#0b1433', .18))); x.fillStyle = '#39435a'; for (let i = 0; i < 3; i++) dot(x, Math.cos(i * TAU / 3 - Math.PI / 2) * .85, Math.sin(i * TAU / 3 - Math.PI / 2) * .85, .17); disc(.32, mix(rotor, '#0b1433', .15));
}
