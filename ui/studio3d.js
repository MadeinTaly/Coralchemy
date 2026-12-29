// Linguaggio comune delle scene 3D: superfici bianche opache, spigoli morbidi, una luce morbida, sfondo trasparente.
import * as T from './vendor/three.module.min.js';

export const v3 = (x, y, z) => new T.Vector3(x, y, z);
export function roundRect(w, h, r) {
  const s = new T.Shape(), x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.absarc(x + w - r, y + r, r, -Math.PI / 2, 0); s.lineTo(x + w, y + h - r); s.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2);
  s.lineTo(x + r, y + h); s.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI); s.lineTo(x, y + r); s.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5);
  return s;
}
// Gli estrusi nascono a faccette: qui le normali vicine si fondono, gli spigoli veri (oltre 35 gradi) restano netti.
export function smooth(g) {
  const p = g.attributes.position, n = g.attributes.normal, at = new Map(), o = new Float32Array(n.array), c = Math.cos(35 * Math.PI / 180), k = i => [p.getX(i), p.getY(i), p.getZ(i)].map(x => Math.round(x * 1e3)).join();
  for (let i = 0; i < p.count; i++) { const q = k(i); if (!at.has(q)) at.set(q, []); at.get(q).push(i); }
  const a = new T.Vector3(), b = new T.Vector3(), s = new T.Vector3();
  for (const l of at.values()) for (const i of l) { a.fromBufferAttribute(n, i); s.set(0, 0, 0); for (const j of l) if (b.fromBufferAttribute(n, j).dot(a) > c) s.add(b); s.normalize().toArray(o, i * 3); }
  n.array.set(o); return g;
}
// Lastra con gli angoli tondi: la faccia davanti sta a z = 0.
export const slab = (w, h, d, r, b) => { const g = new T.ExtrudeGeometry(roundRect(w - 2 * b, h - 2 * b, r), { depth: d - 2 * b, bevelEnabled: true, bevelSize: b, bevelThickness: b, bevelSegments: 8, curveSegments: 24 }); g.translate(0, 0, -d + b); return smooth(g); };
// I profili vanno dal basso verso l'alto all'esterno: l'ordine decide da che parte guarda la superficie.
export const lathe = (pts, n = 72) => new T.LatheGeometry(pts.map(p => new T.Vector2(p[0], p[1])), n);
export const soft = (r, h, b = .12) => lathe([[0, 0], [r - b, 0], [r - b * .3, b * .3], [r, b], [r, h - b], [r - b * .3, h - b * .3], [r - b, h], [0, h]], 96);  // cilindro con gli spigoli morbidi
export const matte = (color, roughness = .62) => new T.MeshPhysicalMaterial({ color, roughness, clearcoat: .12, clearcoatRoughness: .6 });
export const glass = () => new T.MeshPhysicalMaterial({ color: 0xffffff, transmission: 1, roughness: .06, ior: 1.18, thickness: .25, envMapIntensity: .7, side: T.DoubleSide });
export const mesh = (g, m, shadow = true) => { const o = new T.Mesh(g, m); o.castShadow = shadow; o.receiveShadow = true; return o; };

export function createStudio() {
  const renderer = new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true, powerPreference: 'low-power' });
  renderer.toneMapping = T.NeutralToneMapping; renderer.toneMappingExposure = 1.55;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.VSMShadowMap;
  // Pannelli luminosi in una stanza grigia, solo per i riflessi.
  const room = new T.Scene(), panel = (w, h, x, y, z, c, i) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(i), side: T.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); room.add(m); };
  room.background = new T.Color(0x2b3245); panel(26, 16, -8, 16, 12, 0xffffff, 2.6); panel(16, 20, 18, 4, 8, 0xdfe8ff, 1.1); panel(30, 8, 0, -14, 8, 0x39435e, 1);
  const p = new T.PMREMGenerator(renderer), scene = new T.Scene(); scene.environment = p.fromScene(room, .04).texture; scene.environmentIntensity = .8; p.dispose();
  const key = new T.DirectionalLight(0xfffaf0, 1.9); key.position.set(-9, 17, 20); key.castShadow = true; key.shadow.mapSize.set(1024, 1024); key.shadow.radius = 9; key.shadow.blurSamples = 10; key.shadow.bias = -.0006; key.shadow.normalBias = .03;
  const rim = new T.DirectionalLight(0xbcd0ff, .5); rim.position.set(14, 4, -6); scene.add(key, key.target, rim);
  const cam = new T.PerspectiveCamera(15, 1, 10, 200); let W = 0, H = 0, D = 0;
  return {
    scene,
    // Luce del tema (scene() in themes.js).
    light(o) { renderer.toneMappingExposure = o.exp; scene.environmentIntensity = o.env; key.color.set(o.key); key.intensity = o.keyI; key.position.set(...o.at); rim.color.set(o.rim); rim.intensity = o.rimI; },
    lost: () => renderer.getContext().isContextLost(),
    shadows(w) { const c = key.shadow.camera; c.left = -w / 2 - 3; c.right = w / 2 + 3; c.top = 13; c.bottom = -13; c.near = 5; c.far = 60; c.updateProjectionMatrix(); },
    // Inquadra da top a bottom (unità di scena) e copia nel canvas 2D. px/py: puntatore, da -1 a 1.
    draw(canvas, h, top, bottom, px, py) {
      if (!canvas.clientWidth || !h) return;  // riquadro ancora nascosto
      const w = canvas.clientWidth, dpr = Math.min(devicePixelRatio || 1, 2), my = (top + bottom) / 2;
      if (W !== w || H !== h || D !== dpr) { W = w; H = h; D = dpr; renderer.setPixelRatio(dpr); renderer.setSize(w, h, false); }
      cam.aspect = w / h; cam.position.set(px * 5, my + 5.2 + py * 2.5, (top - bottom) / 2 / Math.tan(cam.fov * Math.PI / 360)); cam.lookAt(px * .4, my, 0); cam.updateProjectionMatrix();
      renderer.render(scene, cam);
      const s = renderer.domElement; if (!s.width || !s.height) return; if (canvas.width !== s.width || canvas.height !== s.height) { canvas.width = s.width; canvas.height = s.height; }
      const x = canvas.getContext('2d'); x.clearRect(0, 0, s.width, s.height); x.drawImage(s, 0, 0); renderer.getContext().finish();
    },
  };
}
