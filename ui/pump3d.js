// Il dosatore in 3D: testate con flangia, coperchio trasparente e rotore a tre rulli, una riga di pompe per volta.
import * as T from './vendor/three.module.min.js';
import { createStudio, glass, lathe, matte, mesh, slab, smooth, soft, v3 } from './studio3d.js';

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

export function createStage() {
  const st = createStudio(), scene = st.scene;
  const M = {
    body: matte(0xf2f5fb), white: matte(0xffffff, .5), fit: new T.MeshPhysicalMaterial({ color: 0xf4f7fc, transparent: true, opacity: .72, roughness: .3, clearcoat: .5 }), ring: matte(0xc9d1e2), cap: matte(0xf4f6fb), dark: matte(0x39435a), glass: glass(),
    steel: matte(0x9aa5bb, .35),
    tube: new T.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: .16, roughness: .4, depthWrite: false }),
  };
  // Raccordo a innesto: due collarini e il portagomma.
  const nut = [[0, 0], [.36, 0], [.42, .1], [.42, .3], [.6, .34], [.64, .4], [.64, .5], [.6, .56], [.44, .6], [.44, .74], [.6, .78], [.64, .84], [.64, .94], [.6, 1.0], [.46, 1.04], [.46, 1.3], [0, 1.3]];
  const G = {
    ring: new T.RingGeometry(RING - .08, RING + .08, 160), led: new T.RingGeometry(RING - .9, RING + 1.3, 128, 1),
    flange: flange(2.62, 3.1, .56), shell: shell(2.42, 1.98, -3.1), tab: slab(.9, .5, .3, .12, .06), screw: soft(.27, .16, .06).rotateX(Math.PI / 2), slot: new T.BoxGeometry(.34, .07, .05), hex: new T.CylinderGeometry(.13, .13, .02, 6).rotateX(Math.PI / 2),
    back: new T.CircleGeometry(2.25, 96), plate: soft(1.42, .26, .1).rotateX(Math.PI / 2), roller: soft(.44, 1.05, .1).rotateX(Math.PI / 2), pin: soft(.17, .08, .03).rotateX(Math.PI / 2), hub: soft(.4, .2, .08).rotateX(Math.PI / 2),
    nut: lathe(nut, 64),
    glass: lathe([[0, .02], [2.0, .02], [2.24, .12], [2.36, .4], [2.36, 4.5], [2.22, 4.92], [1.9, 5.12], [1.3, 5.18], [1.16, 5.3], [1.16, 5.6]], 96),
    cap: soft(1.42, .85, .2),
    grommet: soft(.62, .22, .1),
  };

  // Tubo: sale dal flacone, gira attorno ai rulli, esce a destra.
  const pts = [v3(-BX, SHELF + .7 - PY, 1.0), v3(-BX, -5, 1.0), v3(-BX, -3.2, 1.2), v3(-BX - .12, -2.2, 1.25)];
  for (let i = 0; i <= 14; i++) { const a = -Math.PI / 2 - .78 - (TAU - 1.56) * i / 14; pts.push(v3(Math.cos(a) * 1.84, Math.sin(a) * 1.84, 1.25)); }
  pts.push(v3(BX + .12, -2.2, 1.25), v3(BX, -3.3, 1.2), v3(BX + .02, -4.9, 1.0), v3(1.85, -5.9, .9), v3(3.1, -6.15, .8), v3(3.75, -7.0, .8), v3(3.8, -8.3, .8), v3(3.8, -13, .8));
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

  // Flaconi: nome del liquido, residuo, capienza e tacche a ogni quarto. La vodka ha il nome stampato sul vetro, il barattolo è opaco e mostra il livello di lato.
  G.vodka = lathe([[0, .02], [1.9, .02], [2.2, .12], [2.34, .4], [2.36, 3.3], [2.24, 3.72], [1.8, 4.06], [1.05, 4.26], [.8, 4.42], [.76, 5.3], [.88, 5.36], [.88, 5.5]], 96); G.stopper = soft(.95, 1.0, .1);
  G.jar = lathe([[0, .02], [2.1, .02], [2.3, .1], [2.36, .3], [2.36, 5.0], [0, 5.0]], 96); G.lid = soft(2.46, 1.15, .2);
  const SHAPE = {
    bottle: { body: G.glass, skin: M.glass, cap: G.cap, top: M.cap, y: 5.42, full: 4.25 },
    vodka: { body: G.vodka, skin: M.glass, cap: G.stopper, top: M.steel, y: 5.42, full: 3.15 },
    jar: { body: G.jar, skin: M.cap, cap: G.lid, top: M.white, y: 5.0, full: 4.6 },
  };
  G.print = new T.CylinderGeometry(2.385, 2.385, 4.25, 48, 1, true, -.95, 1.9);
  // Corallo a rami: ogni tratto si divide in due, più corto e sottile. Prima tutti i bordi, poi i corpi, poi le luci: i nodi restano lisci.
  const branch = (out, x, y, a, len, w, n) => { const X = x + Math.cos(a) * len, Y = y - Math.sin(a) * len; out.push([x, y, X, Y, w]); if (n) for (const s of [-1, 1]) branch(out, X, Y, a + s * (.26 + .1 * ((n * 7 + s + 3) % 3)), len * (s > 0 ? .86 : .74), w * .84, n - 1); return out; };
  function coral(x, ...arms) {
    const L = arms.flatMap(a => branch([], ...a)); x.lineCap = 'round';
    for (const [c, k, d] of [['#1c3a8c', 1, 0], ['#3a62bf', .74, -.05], ['#7f9fe2', .22, -.2]]) { x.strokeStyle = c; for (const [a, b, X, Y, w] of L) { x.lineWidth = w * k; x.beginPath(); x.moveTo(a + w * d, b); x.lineTo(X + w * d, Y); x.stroke(); } }
    x.fillStyle = '#c3d2f5'; L.forEach(([a, b, X, Y, w], i) => { for (let t = .15; t < 1; t += .28) { x.beginPath(); x.arc(a + (X - a) * t + w * (i % 2 ? .22 : .08), b + (Y - b) * t, w * .055, 0, 7); x.fill(); } });
  }
  const SANS = 'px "Alegreya Sans","Segoe UI",sans-serif';
  function print(o, p) {
    const c = o.cv, x = c.getContext('2d'), w = c.width, h = c.height, mid = w * .45; x.clearRect(0, 0, w, h); x.textAlign = 'center';
    const fit = (t, y, size, max) => { do x.font = '700 ' + size + SANS; while (x.measureText(t).width > max && (size -= 4) > 24); x.fillText(t, mid, y); };
    const words = p.name.split(' '), half = Math.ceil(words.length / 2);
    if (o.shape == 'jar') {
      coral(x, [70, h + 20, 1.85, 78, 46, 3], [330, h + 20, 1.2, 62, 42, 3], [195, h + 20, 1.5, 92, 54, 3]);
      x.fillStyle = '#1b3fa0'; fit(p.name, 92, 92, 440);
      x.fillStyle = '#dfe5f2'; x.beginPath(); x.roundRect(486, 120, 30, h - 140, 15); x.fill(); const lv = (h - 140) * Math.min(1, p.level); if (p.size && lv > 1) { x.fillStyle = p.look.liquid; x.beginPath(); x.roundRect(486, h - 20 - lv, 30, lv, 15); x.fill(); }
      if (p.size) { x.fillStyle = '#101a38'; x.textAlign = 'right'; x.font = '700 130' + SANS; x.fillText(p.left, 466, 218); x.font = '700 60' + SANS; x.fillText('di ' + p.size + ' ml', 466, 282); }
      o.tex.needsUpdate = true; return;
    }
    if (o.shape == 'vodka') { x.fillStyle = '#1b3fa0'; const l = [words.slice(0, half).join(' '), words.slice(half).join(' ')].filter(Boolean); l.forEach((t, i) => fit(t.toUpperCase(), 100 + i * 86, 108, 400)); }
    else if (!/^Pompa \d$/.test(p.name)) {
      x.fillStyle = '#fbfcff'; x.beginPath(); x.roundRect(28, 14, 430, 150, 16); x.fill(); x.fillStyle = p.look.liquid; x.fillRect(28, 124, 430, 22);
      x.fillStyle = '#101a38'; fit(p.name, 96, 84, 390);
    }
    if (p.size) {
      x.fillStyle = x.strokeStyle = '#101a38'; x.lineWidth = 7; x.lineCap = 'round';
      for (let i = 0; i <= 8; i++) { const y = h - 8 - (h - 16) * i / 8, l = i % 2 ? 26 : 52; x.globalAlpha = i % 2 ? .35 : .7; x.beginPath(); x.moveTo(w - 14, y); x.lineTo(w - 14 - l, y); x.stroke(); }
      x.globalAlpha = 1; fit(String(p.left), h - (o.shape == 'vodka' ? 76 : 150), o.shape == 'vodka' ? 112 : 160, 400); fit('di ' + p.size + ' ml', h - (o.shape == 'vodka' ? 18 : 66), o.shape == 'vodka' ? 56 : 74, 400);
    }
    o.tex.needsUpdate = true;
  }

  class Pump {
    constructor() {
      const g = this.g = new T.Group(), head = new T.Group(), b = new T.Group(); head.position.y = PY; b.position.set(-BX, SHELF, 1.0); g.add(head, b);
      this.liq = matte(0xffffff, .45); this.flow = flow(); this.tubeLiq = matte(0xffffff, .5); this.tubeLiq.emissiveMap = this.flow;
      const put = (g, m, x, y, z, to, sh = true) => { const o = mesh(g, m, sh); o.position.set(x, y, z); to.add(o); return o; };
      this.led = led(); const lm = put(G.led, this.led, 0, 0, .1, head, false); lm.renderOrder = 3; lm.receiveShadow = false;
      put(G.ring, M.ring, 0, 0, .08, head, false); put(G.flange, M.white, 0, 0, .1, head); put(G.back, M.white, 0, 0, .41, head, false);
      for (const x of [-3.1, 3.1]) { put(G.screw, M.steel, x, 0, .36, head); put(G.hex, M.dark, x, 0, .53, head, false); }
      const r = this.rotor = new T.Group(); head.add(r); this.rot = matte(0xffffff, .45); put(G.plate, this.rot, 0, 0, 1.6, r); put(G.hub, this.rot, 0, 0, 1.82, r); put(G.slot, M.dark, 0, 0, 2.02, r, false);
      for (let i = 0; i < 3; i++) { const a = i * TAU / 3 + Math.PI / 2, x = Math.cos(a), y = Math.sin(a); put(G.roller, M.white, x * 1.06, y * 1.06, .55, r); put(G.pin, M.dark, x * .92, y * .92, 1.84, r, false); }
      head.add(mesh(G.liquidTube, this.tubeLiq)); const tb = mesh(G.tube, M.tube, false); tb.renderOrder = 2; head.add(tb);
      this.shell = new T.MeshPhysicalMaterial({ transmission: 1, roughness: .04, ior: 1.45, thickness: .12, envMapIntensity: 1.3, clearcoat: 1, clearcoatRoughness: .04 });
      const sh = put(G.shell, this.shell, 0, 0, .9, head, false); sh.receiveShadow = false; put(G.tab, this.shell, 0, -3.2, 1.5, head, false);
      for (const x of [-BX, BX]) put(G.nut, M.fit, x, -4.3, 1.15, head);
      put(G.grommet, M.white, 3.8, SHELF - PY - .02, .8, head);
      this.liquid = mesh(new T.BufferGeometry(), this.liq); this.surf = mesh(new T.CircleGeometry(2.17, 64).rotateX(-Math.PI / 2), matte(0xffffff, .3), false);
      const gl = this.glass = mesh(G.glass, M.glass, false); gl.receiveShadow = false; b.add(this.liquid, this.surf, gl); this.cap = put(G.cap, M.cap, 0, 5.42, 0, b);
      this.cv = document.createElement('canvas'); this.cv.width = 540; this.cv.height = 506; this.tex = new T.CanvasTexture(this.cv); this.tex.colorSpace = T.SRGBColorSpace; this.tex.anisotropy = 4;
      const pr = this.label = put(G.print, new T.MeshBasicMaterial({ map: this.tex, transparent: true, depthWrite: false, toneMapped: false }), 0, 2.33, 0, b, false); pr.receiveShadow = false; pr.renderOrder = 4;
      this.a = .35; this.level = -1; this.speed = 0;
    }
    set(p) {
      const L = p.look, c = new T.Color(L.liquid), led = new T.Color(p.color); this.p = p; this.shell.color.set(TINT[L.cover]); this.rot.color.set(L.rotor);
      this.liq.color.copy(c); this.liq.emissive.copy(c).multiplyScalar(.12); this.surf.material.color.copy(c).lerp(new T.Color(0xffffff), .28);
      this.tubeLiq.color.copy(c); this.led.uniforms.c.value.copy(p.alarm ? new T.Color(0xff2a20) : led);
      this.led.uniforms.k.value = p.alarm ? 1 : Math.min(1, p.k);
      const f = SHAPE[L.bottle], t = [p.name, p.left, p.size, L.bottle, L.liquid].join('/');
      if (L.bottle !== this.shape) {
        this.shape = L.bottle; this.full = f.full; this.level = -1; this.glass.geometry = f.body; this.glass.material = f.skin; this.glass.castShadow = L.bottle == 'jar'; this.cap.geometry = f.cap; this.cap.material = f.top; this.cap.position.y = f.y;
        this.label.scale.y = f.full / 4.25; this.label.position.y = .2 + f.full / 2; this.cv.height = Math.round(506 * f.full / 4.25); this.tex.dispose();
      }
      if (t !== this.text) { this.text = t; print(this, p); }
      if (p.level !== this.level) { this.level = p.level; this.levelGeo(p.level); }
    }
    levelGeo(l) {
      const h = .2 + Math.min(1, l) * this.full; this.liquid.visible = this.surf.visible = l > .004 && this.shape != 'jar';
      this.liquid.geometry.dispose(); this.liquid.geometry = lathe([[0, .17], [1.94, .17], [2.1, .26], [2.17, .42], [2.17, Math.max(.43, h)], [0, Math.max(.43, h)]], 80); this.surf.position.y = Math.max(.43, h) + .004; 
    }
    tick(dt) {
      const want = this.p.run ? 1 : 0; this.speed += (want - this.speed) * Math.min(1, dt * 4); if (this.speed < .002 && !want) this.speed = 0;
      this.a -= dt * this.speed * 1.5; this.rotor.rotation.z = this.a;
      this.flow.offset.x -= dt * this.speed * .9; this.tubeLiq.emissive.copy(this.tubeLiq.color).lerp(new T.Color(0xffffff), .15).multiplyScalar(.45 * this.speed);
      return this.speed > 0;
    }
  }

  let unit = null, cols = 0; const pool = [];
  function layout(n) {
    if (n === cols) return; cols = n; if (unit) { scene.remove(unit); unit.traverse(o => o.geometry?.dispose()); }
    const w = n * CELL - 1.1, body = mesh(slab(w, 9.3, 3.2, 1.9, .5), M.body), shelf = mesh(slab(w, .5, 6.6, .2, .16), M.body);
    body.position.y = PY; shelf.position.set(0, SHELF - .27, 4.0); unit = new T.Group(); unit.add(body, shelf); scene.add(unit); st.shadows(w);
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
  };
}
