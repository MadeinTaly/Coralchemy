// Il dosatore in 3D: una riga di pompe per volta, disegnata da un solo renderer e copiata nel canvas della riga.
import * as T from './vendor/three.module.min.js';

const CELL = 10, TOP = 8.6, BOT = -8.2, H = TOP - BOT;   // misure del riquadro di una pompa, in unità di scena
const PY = 3.7, SHELF = -7.0;                            // centro delle testate e piano dei flaconi
const TAU = Math.PI * 2;
const v3 = (x, y, z) => new T.Vector3(x, y, z);

function roundRect(w, h, r) {
  const s = new T.Shape(), x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.absarc(x + w - r, y + r, r, -Math.PI / 2, 0); s.lineTo(x + w, y + h - r); s.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2);
  s.lineTo(x + r, y + h); s.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI); s.lineTo(x, y + r); s.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5);
  return s;
}
const slab = (w, h, d, r, b) => { const g = new T.ExtrudeGeometry(roundRect(w - 2 * b, h - 2 * b, r), { depth: d - 2 * b, bevelEnabled: true, bevelSize: b, bevelThickness: b, bevelSegments: 5, curveSegments: 20 }); g.translate(0, 0, -d + b); return g; };
// I profili vanno dal basso verso l'alto all'esterno: l'ordine decide da che parte guarda la superficie.
const lathe = (pts, n = 72) => new T.LatheGeometry(pts.map(p => new T.Vector2(p[0], p[1])), n);
const cyl = (r, h, n = 48, r2 = r) => new T.CylinderGeometry(r2, r, h, n).rotateX(Math.PI / 2);

// Studio fotografico: pannelli luminosi in una stanza buia, solo per i riflessi.
function studio(renderer) {
  const s = new T.Scene(), box = (w, h, x, y, z, c, i) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(i), side: T.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m); };
  s.background = new T.Color(0x2b3245);
  box(26, 16, -8, 16, 12, 0xffffff, 2.6); box(16, 20, 18, 4, 8, 0xdfe8ff, 1.1); box(30, 8, 0, -14, 8, 0x39435e, 1);
  const p = new T.PMREMGenerator(renderer), t = p.fromScene(s, .04).texture; p.dispose(); return t;
}

export function createStage() {
  const renderer = new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true, powerPreference: 'low-power' });
  renderer.toneMapping = T.NeutralToneMapping; renderer.toneMappingExposure = 1.45;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.VSMShadowMap;
  const scene = new T.Scene();
  scene.environment = studio(renderer); scene.environmentIntensity = .8;
  const cam = new T.PerspectiveCamera(15, 1, 10, 200);

  const key = new T.DirectionalLight(0xffffff, 1.5); key.position.set(-9, 17, 20); key.castShadow = true; key.shadow.mapSize.set(1024, 1024); key.shadow.radius = 9; key.shadow.blurSamples = 10; key.shadow.bias = -.0006; key.shadow.normalBias = .03;
  const rim = new T.DirectionalLight(0xbcd0ff, .5); rim.position.set(14, 4, -6);
  scene.add(key, key.target, rim);

  const matte = (color, roughness = .62) => new T.MeshPhysicalMaterial({ color, roughness, clearcoat: .12, clearcoatRoughness: .6 });
  const M = {
    body: matte(0xf2f5fb), face: matte(0xf0f3f8), white: matte(0xffffff, .5), pit: matte(0x1a2133, .8), rotor: matte(0x39435a), hub: matte(0xdfe4ee), base: matte(0xe3e8f2), ring: matte(0xc9d1e2), cap: matte(0xf4f6fb),
    clear: new T.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: .1, roughness: .25, depthWrite: false }),
    glass: new T.MeshPhysicalMaterial({ color: 0xffffff, transmission: 1, roughness: .06, ior: 1.18, thickness: .25, envMapIntensity: .7, side: T.DoubleSide }),
  };
  const soft = (r, h, b = .12) => lathe([[0, 0], [r - b, 0], [r - b * .3, b * .3], [r, b], [r, h - b], [r - b * .3, h - b * .3], [r - b, h], [0, h]], 96);  // cilindro con gli spigoli morbidi
  const G = {
    base: soft(3.28, .5, .2).rotateX(Math.PI / 2), pit: new T.CircleGeometry(2.92, 96), lip: new T.TorusGeometry(2.98, .1, 20, 128),
    ring: new T.RingGeometry(3.52, 3.68, 160),
    roller: soft(.66, .8, .16).rotateX(Math.PI / 2), hub: soft(.62, .95, .16).rotateX(Math.PI / 2),
    port: soft(.6, .9, .16),
    glass: lathe([[0, .02], [2.0, .02], [2.24, .12], [2.36, .4], [2.36, 4.5], [2.22, 4.92], [1.9, 5.12], [1.3, 5.18], [1.16, 5.3], [1.16, 5.6]], 96),
    cap: soft(1.42, .85, .2),
    grommet: soft(.62, .22, .1),
  };
  const arm = new T.Shape(); for (let i = 0; i < 3; i++) { const a = i * TAU / 3 + Math.PI / 2, b = a + TAU / 6; if (!i) arm.moveTo(Math.cos(a - .32) * 2, Math.sin(a - .32) * 2); arm.absarc(Math.cos(a) * 1.5, Math.sin(a) * 1.5, .62, a - 1.15, a + 1.15); arm.quadraticCurveTo(Math.cos(b) * .5, Math.sin(b) * .5, Math.cos(a + TAU / 3) * 1.5 + Math.cos(a + TAU / 3 - 1.15) * .62, Math.sin(a + TAU / 3) * 1.5 + Math.sin(a + TAU / 3 - 1.15) * .62); }
  G.arm = new T.ExtrudeGeometry(arm, { depth: .16, bevelEnabled: true, bevelSize: .06, bevelThickness: .06, bevelSegments: 5, curveSegments: 24 });

  // Tubo: scende dal flacone, gira attorno ai rulli, esce a destra.
  const pts = [v3(-1.0, SHELF + .7 - PY, 1.0), v3(-1.0, -5, 1.0), v3(-1.02, -3.4, 1.25)];
  for (let i = 0; i <= 14; i++) { const a = -Math.PI / 2 - .5 - (TAU - 1.0) * i / 14; pts.push(v3(Math.cos(a) * 2.34, Math.sin(a) * 2.34, 1.4)); }
  pts.push(v3(1.02, -3.4, 1.25), v3(1.05, -4.6, 1.0), v3(1.75, -5.6, .9), v3(3.1, -5.9, .8), v3(3.75, -6.8, .8), v3(3.8, -8.2, .8), v3(3.8, -13, .8));
  const path = new T.CatmullRomCurve3(pts, false, 'centripetal');
  G.liquidTube = new T.TubeGeometry(path, 420, .3, 18); G.tube = new T.TubeGeometry(path, 420, .4, 20);
  M.tube = new T.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: .16, roughness: .4, depthWrite: false });

  G.led = new T.RingGeometry(2.6, 5.4, 96, 1);
  const led = () => new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, toneMapped: false, uniforms: { k: { value: 0 }, c: { value: new T.Color() } },
    vertexShader: 'varying vec2 p;void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec2 p;uniform float k;uniform vec3 c;void main(){float r=length(p),a=mod(atan(-p.x,-p.y)-.5+6.28319,6.28319),f=5.28319*k;
    float e=min(smoothstep(-.02,.02,a),smoothstep(f+.02,f-.02,a))*step(.001,k),g=max(exp(-6.*max(a-f,0.)),exp(-6.*(6.28319-a)))*step(.001,k);
    float d=abs(r-3.6),core=smoothstep(.1,.07,d)*e,halo=exp(-d*d*14.)*.16*g;vec3 col=c;gl_FragColor=vec4(col*(core+halo),core+halo);
    #include <colorspace_fragment>
    }` });

  const mesh = (g, m, shadow = true) => { const o = new T.Mesh(g, m); o.castShadow = shadow; o.receiveShadow = true; return o; };
  const flow = () => { const c = document.createElement('canvas'); c.width = 128; c.height = 1; const x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 128, 0); g.addColorStop(0, '#000'); g.addColorStop(.2, '#000'); g.addColorStop(.6, '#fff'); g.addColorStop(1, '#000'); x.fillStyle = g; x.fillRect(0, 0, 128, 1); const t = new T.CanvasTexture(c); t.wrapS = T.RepeatWrapping; t.repeat.set(13, 1); return t; };

  // Scritta serigrafata sul flacone: residuo grande, capienza sotto, tacche a ogni quarto.
  G.print = new T.CylinderGeometry(2.385, 2.385, 4.25, 48, 1, true, -.95, 1.9);
  function print(o, left, size) {
    const c = o.cv, x = c.getContext('2d'), w = c.width, h = c.height; x.clearRect(0, 0, w, h);
    if (size) {
      x.fillStyle = x.strokeStyle = '#101a38'; x.textAlign = 'center'; x.lineWidth = 7; x.lineCap = 'round';
      for (let i = 0; i <= 8; i++) { const y = h - 8 - (h - 16) * i / 8, l = i % 2 ? 26 : 52; x.globalAlpha = i % 2 ? .35 : .7; x.beginPath(); x.moveTo(w - 14, y); x.lineTo(w - 14 - l, y); x.stroke(); }
      x.globalAlpha = 1; const f = 'px "Alegreya Sans","Segoe UI",sans-serif', a = String(left); x.font = '700 ' + (a.length > 4 ? 130 : 168) + f; x.fillText(a, w * .45, h * .53); x.font = '700 78' + f; x.fillText('di ' + size + ' ml', w * .45, h * .53 + 92);
    }
    o.tex.needsUpdate = true;
  }

  class Pump {
    constructor() {
      const g = this.g = new T.Group(), head = new T.Group(), b = new T.Group(); head.position.y = PY; b.position.set(-1.0, SHELF, 1.0); g.add(head, b);
      this.liq = matte(0xffffff, .45); this.flow = flow(); this.tubeLiq = matte(0xffffff, .5); this.tubeLiq.emissiveMap = this.flow;
      const put = (g, m, x, y, z, to, sh = true) => { const o = mesh(g, m, sh); o.position.set(x, y, z); to.add(o); return o; };
      this.led = led(); const lm = put(G.led, this.led, 0, 0, .1, head, false); lm.renderOrder = 3; lm.receiveShadow = false;
      put(G.ring, M.ring, 0, 0, .08, head, false); put(G.base, M.base, 0, 0, .02, head); put(G.pit, M.pit, 0, 0, .54, head, false); put(G.lip, M.white, 0, 0, .55, head);
      const r = this.rotor = new T.Group(); r.position.z = .7; head.add(r); put(G.arm, M.rotor, 0, 0, 0, r);
      for (let i = 0; i < 3; i++) { const a = i * TAU / 3 + Math.PI / 2; put(G.roller, M.white, Math.cos(a) * 1.5, Math.sin(a) * 1.5, .2, r); }
      put(G.hub, M.hub, 0, 0, .15, r);
      head.add(mesh(G.liquidTube, this.tubeLiq)); const tb = mesh(G.tube, M.tube, false); tb.renderOrder = 2; head.add(tb);
      for (const x of [-1.02, 1.04]) put(G.port, M.white, x, -4.0, 1.22, head);
      put(G.grommet, M.white, 3.8, SHELF - PY - .02, .8, head);
      this.liquid = mesh(new T.BufferGeometry(), this.liq); this.surf = mesh(new T.CircleGeometry(2.17, 64).rotateX(-Math.PI / 2), matte(0xffffff, .3), false);
      const gl = mesh(G.glass, M.glass, false); gl.receiveShadow = false; b.add(this.liquid, this.surf, gl); put(G.cap, M.cap, 0, 5.42, 0, b);
      this.cv = document.createElement('canvas'); this.cv.width = 540; this.cv.height = 506; this.tex = new T.CanvasTexture(this.cv); this.tex.colorSpace = T.SRGBColorSpace; this.tex.anisotropy = 4;
      const pr = put(G.print, new T.MeshBasicMaterial({ map: this.tex, transparent: true, depthWrite: false, toneMapped: false }), 0, 2.33, 0, b, false); pr.receiveShadow = false; pr.renderOrder = 4;
      this.a = .35; this.level = -1; this.speed = 0;
    }
    set(p) {
      const c = new T.Color(p.color); this.p = p;
      this.liq.color.copy(c); this.liq.emissive.copy(c).multiplyScalar(.12); this.surf.material.color.copy(c).lerp(new T.Color(0xffffff), .28);
      this.tubeLiq.color.copy(c); this.led.uniforms.c.value.copy(p.alarm ? new T.Color(0xff2a20) : c);
      this.led.uniforms.k.value = p.alarm ? 1 : Math.min(1, p.k);
      const t = p.left + '/' + p.size; if (t !== this.text) { this.text = t; print(this, p.left, p.size); }
      if (p.level !== this.level) { this.level = p.level; this.levelGeo(p.level); }
    }
    levelGeo(l) {
      const h = .2 + Math.min(1, l) * 4.25; this.liquid.visible = this.surf.visible = l > .004;
      this.liquid.geometry.dispose(); this.liquid.geometry = lathe([[0, .17], [1.94, .17], [2.1, .26], [2.17, .42], [2.17, Math.max(.43, h)], [0, Math.max(.43, h)]], 80); this.surf.position.y = Math.max(.43, h) + .004; 
    }
    tick(dt) {
      const want = this.p.run ? 1 : 0; this.speed += (want - this.speed) * Math.min(1, dt * 4); if (this.speed < .002 && !want) this.speed = 0;
      this.a -= dt * this.speed * 1.5; this.rotor.rotation.z = this.a;
      this.flow.offset.x -= dt * this.speed * .9; this.tubeLiq.emissive.copy(this.tubeLiq.color).lerp(new T.Color(0xffffff), .15).multiplyScalar(.45 * this.speed);
      return this.speed > 0;
    }
  }

  let unit = null, shelf = null, cols = 0; const pool = [];
  function layout(n) {
    if (n === cols) return; cols = n; for (const m of [unit, shelf]) if (m) { scene.remove(m); m.traverse(o => o.geometry?.dispose()); }
    const w = n * CELL - 1.1; unit = new T.Group();
    unit.add(mesh(slab(w, 9.3, 3.2, 1.9, .5), M.body)); unit.position.y = PY;
    shelf = new T.Group(); const s = mesh(slab(w, .5, 6.6, .2, .16), M.body); s.position.set(0, SHELF - .27, 4.0); shelf.add(s); scene.add(unit, shelf);
    const c = key.shadow.camera; c.left = -w / 2 - 3; c.right = w / 2 + 3; c.top = 13; c.bottom = -13; c.near = 5; c.far = 60; c.updateProjectionMatrix();
  }
  let W = 0, HH = 0, D = 0;
  return {
    ratio: H / CELL,
    pump: () => new Pump(),
    // Disegna una riga di pompe nel canvas 2D. px/py: posizione del puntatore, da -1 a 1.
    draw(canvas, pumps, px = 0, py = 0) {
      const w = canvas.clientWidth, dpr = Math.min(devicePixelRatio || 1, 2), h = Math.round(w / pumps.length * H / CELL); if (!w) return;
      layout(pumps.length);
      if (W !== w || HH !== h || D !== dpr) { W = w; HH = h; D = dpr; renderer.setPixelRatio(dpr); renderer.setSize(w, h, false); }
      while (pool.length) scene.remove(pool.pop().g);
      pumps.forEach((p, i) => { p.g.position.x = (i - (pumps.length - 1) / 2) * CELL; scene.add(p.g); pool.push(p); });
      const d = H / 2 / Math.tan(cam.fov * Math.PI / 360), my = (TOP + BOT) / 2; cam.aspect = w / h; cam.position.set(px * 5, my + 5.2 + py * 2.5, d); cam.lookAt(px * .4, my, 0); cam.updateProjectionMatrix();
      renderer.render(scene, cam);
      const cw = renderer.domElement.width, ch = renderer.domElement.height; if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; }
      const x = canvas.getContext('2d'); x.clearRect(0, 0, cw, ch); x.drawImage(renderer.domElement, 0, 0); renderer.getContext().finish();
    },
    lost: () => renderer.getContext().isContextLost(),
  };
}
