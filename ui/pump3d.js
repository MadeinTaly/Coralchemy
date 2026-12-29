// Il dosatore in 3D: testate con flangia, coperchio trasparente e rotore a tre rulli, una riga di pompe per volta.
import * as T from './vendor/three.module.min.js';
import { LABEL_W, SHAPE, label, labelH } from './art.js';
import { createStudio, glass, lathe, matte, mesh, roundRect, slab, smooth, soft, v3 } from './studio3d.js';

const CELL = 10, TOP = 8.6, BOT = -8.2, H = TOP - BOT;   // misure del riquadro di una pompa, in unità di scena
const PY = 3.7, SHELF = -7.0, BX = 1.15;                 // centro delle testate, piano dei flaconi, distanza dei due raccordi dal centro
const RING = 3.98, TAU = Math.PI * 2;

const TINT = { clear: 0xfbfaf4, smoke: 0x928778, purple: 0xa9a2f0, red: 0xf58a9a, green: 0x7fe0bd, yellow: 0xf3e573 };  // coperchi

// Flangia a rombo: due punte tonde raccordate al cerchio centrale.
function flange(r0, d, r1) {
  const s = new T.Shape(), f = Math.acos((r0 - r1) / d);
  s.absarc(d, 0, r1, -f, f); s.absarc(0, 0, r0, f, Math.PI - f); s.absarc(-d, 0, r1, Math.PI - f, Math.PI + f); s.absarc(0, 0, r0, Math.PI + f, TAU - f);
  return smooth(new T.ExtrudeGeometry(s, { depth: .22, bevelEnabled: true, bevelSize: .07, bevelOffset: -.07, bevelThickness: .07, bevelSegments: 5, curveSegments: 40 }));
}
// Coperchio: cerchio sopra, due gambe unite sotto dove passano i tubi. Smusso largo = bordo bombato.
function shell(r, w, y) {
  const s = new T.Shape(), a = .62, c = .45;
  s.absarc(0, 0, r, -a, Math.PI + a); s.quadraticCurveTo(-w, -r * .82, -w, -r); s.lineTo(-w, y + c); s.quadraticCurveTo(-w, y, -w + c, y); s.lineTo(w - c, y); s.quadraticCurveTo(w, y, w, y + c); s.lineTo(w, -r); s.quadraticCurveTo(w, -r * .82, r * Math.cos(a), -r * Math.sin(a));
  return smooth(new T.ExtrudeGeometry(s, { depth: 1.2, bevelEnabled: true, bevelSize: .7, bevelOffset: -.7, bevelThickness: .75, bevelSegments: 14, curveSegments: 48 }));
}

export function createStage(redraw = () => {}) {
  const st = createStudio(), scene = st.scene;
  const M = {
    body: matte(0xf2f5fb), white: matte(0xffffff, .5), fit: new T.MeshPhysicalMaterial({ color: 0xf4f7fc, transparent: true, opacity: .72, roughness: .3, clearcoat: .5 }), ring: matte(0xc9d1e2), cap: matte(0xf4f6fb), dark: matte(0x39435a), glass: glass(),
    smoked: new T.MeshPhysicalMaterial({ color: 0x8d8f9c, transmission: 1, roughness: .05, ior: 1.4, thickness: .1, envMapIntensity: 1.2, clearcoat: 1, clearcoatRoughness: .05 }),
    steel: matte(0x9aa5bb, .35), sea: matte(0x58b4ee, .25), sand: matte(0xf0e2bd, .8), top: matte(0xb6e6ff, .15), orange: matte(0xff8a1f, .4),
    tube: new T.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: .16, roughness: .4, depthWrite: false }),
  };
  // Raccordo a innesto: due collarini e il portagomma.
  const nut = [[0, 0], [.36, 0], [.42, .1], [.42, .3], [.6, .34], [.64, .4], [.64, .5], [.6, .56], [.44, .6], [.44, .74], [.6, .78], [.64, .84], [.64, .94], [.6, 1.0], [.46, 1.04], [.46, 1.3], [0, 1.3]];
  const G = {
    ring: new T.RingGeometry(RING - .08, RING + .08, 160), led: new T.RingGeometry(RING - .9, RING + 1.3, 128, 1),
    flange: flange(2.62, 3.1, .56), shell: shell(2.42, 1.98, -3.1), tab: slab(.9, .5, .3, .12, .06), screw: soft(.27, .16, .06).rotateX(Math.PI / 2), slot: new T.BoxGeometry(.34, .07, .05), hex: new T.CylinderGeometry(.13, .13, .02, 6).rotateX(Math.PI / 2),
    back: new T.CircleGeometry(2.25, 96), plate: soft(1.42, .26, .1).rotateX(Math.PI / 2), roller: soft(.44, 1.05, .1).rotateX(Math.PI / 2), pin: soft(.17, .08, .03).rotateX(Math.PI / 2), hub: soft(.4, .2, .08).rotateX(Math.PI / 2),
    dome: shell(2.3, 1.8, -2.75), plate2: slab(7.1, 4.5, .4, .45, .08),
    frame: (() => { const s = roundRect(5.4, 5.7, 1.1); s.holes.push(roundRect(4.4, 4.3, .8)); return smooth(new T.ExtrudeGeometry(s, { depth: 1.75, bevelEnabled: true, bevelSize: .14, bevelOffset: -.14, bevelThickness: .14, bevelSegments: 5, curveSegments: 20 })); })(), rear: slab(5.2, 5.5, .3, 1, .06), door: slab(4.5, 4.4, .24, .85, .09),
    nut: lathe(nut, 64),
    dash: new T.CapsuleGeometry(.27, .2, 8, 24),
    nozzle: lathe([[0, 0], [.16, 0], [.24, .1], [.4, .55], [.4, .8], [0, .8]], 40), pool: slab(2.0, 1.75, 1.7, .26, .08), sea: slab(1.76, 1.12, 1.46, .2, .05), sand: slab(1.76, .2, 1.46, .08, .03), top: new T.PlaneGeometry(1.7, 1.4).rotateX(-Math.PI / 2),
    drop: lathe([[0, -.15], [.09, -.12], [.13, -.03], [.11, .06], [.05, .17], [0, .24]], 24), wave: new T.RingGeometry(.82, 1, 48).rotateX(-Math.PI / 2), puff: new T.SphereGeometry(1, 20, 14), fish: new T.SphereGeometry(.17, 20, 14), tail: new T.ConeGeometry(.12, .2, 4).rotateZ(-Math.PI / 2), band: new T.CylinderGeometry(.163, .163, .05, 20).rotateZ(Math.PI / 2),
  };

  // Tubo: sale dal flacone, gira attorno ai rulli, esce a destra.
  const pts = [v3(-BX, SHELF + .7 - PY, 1.0), v3(-BX, -5, 1.0), v3(-BX, -3.2, 1.2), v3(-BX - .12, -2.2, 1.25)];
  for (let i = 0; i <= 14; i++) { const a = -Math.PI / 2 - .78 - (TAU - 1.56) * i / 14; pts.push(v3(Math.cos(a) * 1.84, Math.sin(a) * 1.84, 1.25)); }
  pts.push(v3(BX + .12, -2.2, 1.25), v3(BX, -3.3, 1.2), v3(BX + .02, -4.9, 1.0), v3(1.85, -5.9, .9), v3(3.0, -6.1, .9), v3(3.66, -6.6, .95), v3(3.8, -7.2, 1), v3(3.8, -7.6, 1));
  const path = new T.CatmullRomCurve3(pts, false, 'centripetal');
  G.liquidTube = new T.TubeGeometry(path, 420, .24, 18); G.tube = new T.TubeGeometry(path, 420, .33, 20);

  const led = () => new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, toneMapped: false, uniforms: { k: { value: 0 }, c: { value: new T.Color() } },
    vertexShader: 'varying vec2 p;void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec2 p;uniform float k;uniform vec3 c;void main(){float r=length(p),a=mod(atan(-p.x,-p.y)-.5+6.28319,6.28319),f=5.28319*k;
    float e=min(smoothstep(-.02,.02,a),smoothstep(f+.02,f-.02,a))*step(.001,k),g=max(exp(-6.*max(a-f,0.)),exp(-6.*(6.28319-a)))*step(.001,k);
    float d=abs(r-${RING}),core=smoothstep(.1,.07,d)*e,halo=exp(-d*d*14.)*.16*g;vec3 col=c;gl_FragColor=vec4(col*(core+halo),core+halo);
    #include <colorspace_fragment>
    }` });

  const flow = () => { const c = document.createElement('canvas'); c.width = 128; c.height = 1; const x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 128, 0); g.addColorStop(0, '#000'); g.addColorStop(.2, '#000'); g.addColorStop(.6, '#fff'); g.addColorStop(1, '#000'); x.fillStyle = g; x.fillRect(0, 0, 128, 1); const t = new T.CanvasTexture(c); t.wrapS = T.RepeatWrapping; t.repeat.set(13, 1); return t; };

  M.frost = M.glass.clone(); M.frost.roughness = .3;
  const F = Object.fromEntries(Object.entries(SHAPE).map(([k, f]) => [k, { ...f, body: lathe(f.body, 96), cap: soft(f.cap[0], f.cap[1], k == 'bottle' || k == 'jar' ? .2 : .12), y: f.cap[2], skin: f.solid ? M.cap : k == 'tall' ? M.frost : M.glass, top: f.glass ? M.steel : M.white }]));
  G.print = new T.CylinderGeometry(2.385, 2.385, 4.25, 48, 1, true, -.95, 1.9);
  // Foto caricate una volta; finché non arrivano, o se l'altro sito non le concede, resta il disegno.
  const photos = new Map();
  function photo(url, o) {
    let e = photos.get(url);
    if (!e) { const im = new Image(); e = { im, ok: false, wait: new Set() }; photos.set(url, e); im.crossOrigin = 'anonymous'; im.onload = () => { e.ok = true; e.wait.forEach(q => print(q, q.p)); redraw(); }; im.onerror = () => console.warn('foto dell\'etichetta non disponibile', url); im.src = url; }
    if (!e.ok) e.wait.add(o); return e.ok && e.im;
  }
  const print = (o, p) => { label(o.cv.getContext('2d'), p, p.look.image && photo(p.look.image, o)); o.tex.needsUpdate = true; };
  G.bubble = new T.SphereGeometry(1, 12, 8); M.bubble = matte(0xffffff, .3);  // opache e contro la parete: il liquido è pieno, dentro non si vedrebbero

  class Pump {
    constructor() {
      const g = this.g = new T.Group(), head = new T.Group(), b = new T.Group(); head.position.y = PY; b.position.set(-BX, SHELF, 1.0); g.add(head, b);
      this.liq = matte(0xffffff, .45); this.flow = flow(); this.tubeLiq = matte(0xffffff, .5); this.tubeLiq.emissiveMap = this.flow;
      const put = (g, m, x, y, z, to, sh = true) => { const o = mesh(g, m, sh); o.position.set(x, y, z); to.add(o); return o; };
      this.led = led(); const lm = put(G.led, this.led, 0, 0, .1, head, false); lm.renderOrder = 3; lm.receiveShadow = false;
      put(G.ring, M.ring, 0, 0, .08, head, false); put(G.back, M.white, 0, 0, .43, head, false);
      const H = this.heads = { kfs: new T.Group(), kxf: new T.Group(), nkp: new T.Group() }; for (const k in H) head.add(H[k]);
      put(G.flange, M.white, 0, 0, .1, H.kfs); put(G.plate2, M.white, 0, 0, .42, H.nkp); this.box = matte(0xffffff, .4); put(G.rear, this.box, 0, 0, .42, H.kxf); put(G.frame, this.box, 0, 0, .4, H.kxf);
      for (const h of [H.kfs, H.nkp]) for (const x of [-3.1, 3.1]) { put(G.screw, M.steel, x, 0, .4, h); put(G.hex, M.dark, x, 0, .57, h, false); }
      const r = this.rotor = new T.Group(); head.add(r); this.rot = matte(0xffffff, .45); put(G.plate, this.rot, 0, 0, 1.6, r); put(G.hub, this.rot, 0, 0, 1.82, r); put(G.slot, M.dark, 0, 0, 2.02, r, false);
      for (let i = 0; i < 3; i++) { const a = i * TAU / 3 + Math.PI / 2, x = Math.cos(a), y = Math.sin(a); put(G.roller, M.white, x * 1.06, y * 1.06, .55, r); put(G.pin, M.dark, x * .92, y * .92, 1.84, r, false); }
      head.add(mesh(G.liquidTube, this.tubeLiq)); const tb = mesh(G.tube, M.tube, false); tb.renderOrder = 2; head.add(tb);
      this.shell = new T.MeshPhysicalMaterial({ transmission: 1, roughness: .04, ior: 1.45, thickness: .12, envMapIntensity: 1.3, clearcoat: 1, clearcoatRoughness: .04 });
      put(G.shell, this.shell, 0, 0, .9, H.kfs, false).receiveShadow = false; put(G.tab, this.shell, 0, -3.2, 1.5, H.kfs, false);
      put(G.dome, this.shell, 0, 0, .9, H.nkp, false).receiveShadow = false; put(G.door, M.smoked, 0, 0, 2.5, H.kxf, false).receiveShadow = false;
      for (const x of [-BX, BX]) put(G.nut, M.fit, x, -4.3, 1.15, head);
      // Il tubo prosegue fuori scena, in vasca: per questo da qui è tratteggiato.
      this.dashes = [0, 1, 2].map(i => { const m = new T.MeshPhysicalMaterial({ transparent: true, roughness: .45, clearcoat: .2 }), o = put(G.dash, m, 3.8, -8.3 - i * 1.06, 1, head, false); o.receiveShadow = false; return o; });
      // In alternativa, un acquarietto con la goccia che cade.
      const o = this.out = new T.Group(); o.position.set(3.8, SHELF - PY, 1); head.add(o); put(G.nozzle, M.white, 0, 2.35, 0, o);
      put(G.sand, M.sand, 0, .2, .73, o, false); put(G.sea, M.sea, 0, .72, .73, o, false); put(G.top, M.top, 0, 1.285, 0, o, false); const pl = put(G.pool, M.glass, 0, .93, .85, o, false); pl.receiveShadow = false;
      const fs = this.fish = new T.Group(); put(G.fish, M.orange, 0, 0, 0, fs, false).scale.set(1.35, .85, .5); put(G.tail, M.orange, -.27, 0, 0, fs, false).scale.set(1, 1, .4); put(G.band, M.white, .07, 0, 0, fs, false).scale.set(1, .84, .52); put(G.fish, M.dark, .16, .03, .07, fs, false).scale.setScalar(.12); fs.position.set(-.2, .62, .78); o.add(fs);
      this.drop = put(G.drop, this.liq, 0, 2.2, 0, o, false); this.wave = put(G.wave, new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false }), 0, 1.3, 0, o, false); this.puff = put(G.puff, new T.MeshBasicMaterial({ transparent: true, depthWrite: false }), 0, .95, .8, o, false); this.wave.renderOrder = 5; this.puff.renderOrder = 6;
      for (const q of [this.drop, this.wave, this.puff]) { q.visible = false; q.receiveShadow = false; }
      this.liquid = mesh(new T.BufferGeometry(), this.liq); this.surf = mesh(new T.CircleGeometry(2.17, 64).rotateX(-Math.PI / 2), matte(0xffffff, .3), false);
      const gl = this.glass = mesh(F.bottle.body, M.glass, false); gl.receiveShadow = false; b.add(this.liquid, this.surf, gl); this.cap = put(F.bottle.cap, M.white, 0, 5.42, 0, b);
      this.cv = document.createElement('canvas'); this.cv.width = LABEL_W; this.cv.height = 506; this.tex = new T.CanvasTexture(this.cv); this.tex.colorSpace = T.SRGBColorSpace; this.tex.anisotropy = 4;
      const pr = this.label = put(G.print, new T.MeshBasicMaterial({ map: this.tex, transparent: true, depthWrite: false, toneMapped: false }), 0, 2.33, 0, b, false); pr.receiveShadow = false; pr.renderOrder = 4;
      this.bubbles = Array.from({ length: 9 }, (_, i) => { const o = put(G.bubble, M.bubble, 0, 0, 0, b, false); o.scale.setScalar(.05 + .035 * (i * 7 % 4)); o.visible = false; o.renderOrder = 1; return o; });
      this.a = .35; this.shown = 0; this.t = 0; this.speed = 0;
    }
    // still: niente animazioni, si va subito al livello vero
    set(p, still) {
      const L = p.look, c = new T.Color(L.liquid), led = new T.Color(p.color); this.p = p; this.shell.color.set(TINT[L.cover]); this.rot.color.set(L.rotor); this.box.color.set(L.cover == 'clear' ? 0x2f6fe0 : TINT[L.cover]); for (const k in this.heads) this.heads[k].visible = k == (p.shape || 'kfs');
      this.liq.color.copy(c); this.liq.emissive.copy(c).multiplyScalar(.12); this.surf.material.color.copy(c).lerp(new T.Color(0xffffff), .28);
      this.tubeLiq.color.copy(c); for (const o of this.dashes) { o.material.color.copy(c); o.visible = L.outlet != 'tank'; } this.out.visible = L.outlet == 'tank'; this.puff.material.color.copy(c); this.ledc = p.alarm ? new T.Color(0xff2a20) : led; this.led.uniforms.c.value.copy(this.ledc);
      this.led.uniforms.k.value = p.alarm ? 1 : Math.min(1, p.k);
      const f = F[L.bottle], t = [p.name, p.sub, p.left, p.size, L.bottle, L.liquid, L.art, L.ink, L.image].join('/');
      if (L.bottle !== this.shape) {
        this.shape = L.bottle; this.full = f.full; this.drawn = -1; this.glass.geometry = f.body; this.glass.material = f.skin; this.glass.castShadow = !!f.solid; this.cap.geometry = f.cap; this.cap.material = f.top; this.cap.position.y = f.y;
        this.label.scale.set(f.r, f.full / 4.25, f.r); this.liquid.scale.set(f.r, 1, f.r); this.surf.scale.set(f.r, 1, f.r); this.label.position.y = .2 + f.full / 2; this.cv.height = labelH(f); this.tex.dispose();
      }
      if (t !== this.text) { this.text = t; print(this, p); }
      this.level = Math.min(1, p.level); if (still) this.shown = this.level; if (this.shown !== this.drawn) this.levelGeo(this.shown);
    }
    levelGeo(l) {
      this.drawn = l;
      const h = .2 + Math.min(1, l) * this.full; this.liquid.visible = this.surf.visible = l > .004 && !F[this.shape].solid;
      this.liquid.geometry.dispose(); this.liquid.geometry = lathe([[0, .17], [1.94, .17], [2.1, .26], [2.17, .42], [2.17, Math.max(.43, h)], [0, Math.max(.43, h)]], 80); this.surf.position.y = Math.max(.43, h) + .004; 
    }
    // Mentre eroga un'onda di colore scorre lungo i tratti verso la vasca.
    pour(dt) {
      const on = this.speed > .05; this.w = on ? (this.w || 0) + dt * 1.05 : 0; this.led.uniforms.c.value.copy(this.ledc).multiplyScalar(on ? 1.12 + .22 * Math.sin(this.w * TAU) : 1);
      this.dashes.forEach((o, i) => { const k = on ? Math.max(0, Math.cos(this.w * TAU - i * 1.35)) ** 2 : 0; o.material.opacity = (.68 - i * .17) + k * (.32 + i * .15); o.material.emissive.copy(this.liq.color).multiplyScalar(k * .55); o.scale.setScalar(1 + k * .14); });
      if (!this.out.visible) return;
      const k = this.w % 1, D = this.drop, W = this.wave, P = this.puff;
      D.visible = on && k < .72; D.position.y = k < .45 ? 2.28 : 2.28 - ((k - .45) / .27) ** 2 * .98; D.scale.setScalar(k < .45 ? .3 + k / .45 * 1.3 : 1.6);
      const h = this.w < .72 ? 1 : (k + .28) % 1; W.visible = P.visible = on && h < 1 && this.w >= .72;
      W.scale.setScalar(.08 + h * .62); W.material.opacity = .9 * (1 - h); P.scale.set(.12 + h * .5, .1 + h * .34, .05); P.position.y = 1.1 - h * .3; P.material.opacity = .75 * (1 - h);
      if (on) { const a = this.w * 1.5; this.fish.position.set(Math.sin(a) * .42, .6 + Math.sin(a * 2.3) * .09, .78); this.fish.rotation.y = Math.cos(a) < 0 ? Math.PI : 0; this.fish.rotation.z = Math.sin(this.w * 14) * .06; }
    }
    // calm: solo ciò che dice che sta erogando, senza decorazioni
    tick(dt, calm) {
      const want = this.p.run ? 1 : 0; this.speed += (want - this.speed) * Math.min(1, dt * 4); if (this.speed < .002 && !want) this.speed = 0;
      this.a -= dt * this.speed * 2.6; this.rotor.rotation.z = this.a;
      this.flow.offset.x -= dt * this.speed * .9; this.tubeLiq.emissive.copy(this.tubeLiq.color).lerp(new T.Color(0xffffff), .15).multiplyScalar(.7 * this.speed);
      this.pour(dt); if (calm) return this.speed > 0;
      const d = this.level - this.shown, rise = Math.abs(d) > .001; if (d) { this.shown = rise ? this.shown + d * Math.min(1, dt * 3) : this.level; this.levelGeo(this.shown); }
      const f = F[this.shape], on = this.speed > .05 && !f.solid && this.shown > .06; this.t += dt * this.speed; const top = .2 + this.shown * this.full;
      this.bubbles.forEach((o, i) => { o.visible = on; if (!on) return; const k = (this.t * (.35 + i % 3 * .12) + i * .37) % 1, a = -.75 + 1.5 * (i * .41 % 1) + Math.sin(this.t * 3 + i) * .03; o.position.set(Math.sin(a) * 2.18 * f.r, .3 + k * Math.max(0, top - .4), Math.cos(a) * 2.18 * f.r); });
      return this.speed > 0 || rise;
    }
  }

  let unit = null; const pool = [], units = new Map();  // un mobile per ogni numero di pompe in riga: sul telefono 3 pompe sono righe da 2 e da 1
  function layout(n) {
    const w = n * CELL - 1.1, old = units.get(n); if (old && old === unit) return; if (unit) scene.remove(unit);
    if (old) { scene.add(unit = old); return st.shadows(w); }
    const body = mesh(slab(w, 9.3, 3.2, 1.9, .5), M.body), shelf = mesh(slab(w, .5, 6.6, .2, .16), M.body);
    body.position.y = PY; shelf.position.set(0, SHELF - .27, 4.0); unit = new T.Group(); unit.add(body, shelf); units.set(n, unit); scene.add(unit); st.shadows(w);
  }
  return {
    ratio: H / CELL,
    pump: () => new Pump(),
    // Disegna una riga di pompe nel canvas 2D. px/py: posizione del puntatore, da -1 a 1.
    draw(canvas, pumps, px = 0, py = 0) {
      const w = canvas.clientWidth; if (!w) return;
      layout(pumps.length);
      while (pool.length) scene.remove(pool.pop().g);
      pumps.forEach((p, i) => { p.g.position.x = (i - (pumps.length - 1) / 2) * CELL; scene.add(p.g); pool.push(p); });
      st.draw(canvas, Math.round(w / pumps.length * H / CELL), TOP, BOT, px, py);
    },
    lost: st.lost,
    light: st.light,
  };
}
