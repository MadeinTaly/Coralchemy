// Le sonde in 3D: centralina con un quadrante per misura, vaschetta d'acqua e, in taratura, la bustina.
import * as T from './vendor/three.module.min.js';
import { createStudio, glass, lathe, matte, mesh, slab, soft, v3 } from './studio3d.js';

const CELL = 10, TOP = 8.8, BOT = -8.2, H = TOP - BOT;      // riquadro di una misura, in unità di scena
const PY = 4.6, SHELF = -7, LID = -1.1;                     // quadranti, piano e barra che regge le sonde
const Z = 1.7, TAU = Math.PI * 2;                           // Z: profondità a cui stanno le sonde

// Anello: arco fino a k, tacche alle soglie lo e hi (fuori da 0-1 = niente).
const LED = () => new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, toneMapped: false, uniforms: { k: { value: 0 }, lo: { value: -1 }, hi: { value: -1 }, c: { value: new T.Color() } },
  vertexShader: 'varying vec2 p;void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: `varying vec2 p;uniform float k,lo,hi;uniform vec3 c;float tick(float a,float v,float d){return v<0.||v>1.?0.:smoothstep(.022,.014,abs(a-v*4.71239))*smoothstep(.2,.17,d);}
  void main(){float r=length(p),a=mod(atan(-p.x,-p.y)-.7854+6.28319,6.28319),f=4.71239*k;
  float e=min(smoothstep(-.02,.02,a),smoothstep(f+.02,f-.02,a))*step(.001,k),g=max(exp(-6.*max(a-f,0.)),exp(-6.*(6.28319-a)))*step(.001,k);
  float d=abs(r-3.2),core=smoothstep(.1,.07,d)*e,halo=exp(-d*d*14.)*.16*g,m=max(tick(a,lo,d),tick(a,hi,d));
  gl_FragColor=mix(vec4(c*(core+halo),core+halo),vec4(.05,.09,.2,1.),m);
  #include <colorspace_fragment>
  }` });

export function createStage() {
  const st = createStudio(), scene = st.scene;
  const clear = (color, opacity) => new T.MeshPhysicalMaterial({ color, transparent: true, opacity, roughness: .25, depthWrite: false });
  const M = {
    body: matte(0xf2f5fb), white: matte(0xffffff, .5), pit: matte(0x1a2133, .8), ring: matte(0xc9d1e2), base: matte(0xe3e8f2), core: matte(0x39435a), rod: matte(0xb4bfd4, .3), glass: glass(),
    back: Object.assign(clear(0xffffff, .92), { vertexColors: true }), front: clear(0xa8dcff, .1), top: clear(0xe3f5ff, .7), pane: clear(0xffffff, .13),
  };
  const ball = Array.from({ length: 25 }, (_, i) => { const t = -Math.PI / 2 + i / 24 * 2.45; return [Math.max(0, .82 * Math.cos(t)), -4.4 + .82 * Math.sin(t)]; });
  const G = {
    base: soft(2.86, .5, .2).rotateX(Math.PI / 2), pit: new T.CircleGeometry(2.55, 96), lip: new T.TorusGeometry(2.6, .1, 20, 128), ring: new T.RingGeometry(3.12, 3.28, 160, 1, -Math.PI / 4, TAU * .75), led: new T.RingGeometry(2.4, 4.4, 128, 1), face: new T.PlaneGeometry(4, 4),
    port: soft(.5, .7, .14), collar: soft(1.2, .34, .12), cap: soft(.9, 1.5, .24), neck: soft(.42, .6, .16),
    shell: lathe([...ball, [.62, -3.6], [.66, -3.4], [.66, 0]], 64), core: soft(.3, 2.9, .14), bead: new T.SphereGeometry(.24, 32, 20),
    rod: lathe([[0, -4.9], [.2, -4.86], [.36, -4.72], [.42, -4.5], [.42, 0], [0, 0]], 48), can: soft(.78, 4.4, .24), window: slab(.5, 1.7, .12, .2, .04),
  };
  const put = (g, m, x, y, z, to, sh = true) => { const o = mesh(g, m, sh); o.position.set(x, y, z); to.add(o); return o; };

  // ---------- sonde: origine sotto il cappuccio, punta verso il basso ----------
  const MODEL = {
    ph(g) { put(G.core, M.white, 0, -2.9, 0, g); put(G.neck, M.core, 0, -3.35, 0, g).scale.set(.32, 1, .32); put(G.bead, M.core, 0, -3.5, 0, g); const s = put(G.shell, M.glass, 0, 0, 0, g, false); s.receiveShadow = false; },
    temp(g) { put(G.rod, M.rod, 0, 0, 0, g); },
    other(g) { put(G.can, M.white, 0, -4.4, 0, g); put(G.window, M.core, 0, -2.5, .82, g, false); },
  };

  // Bustina di soluzione tampone: due fogli gonfi al centro, etichetta neutra col pH scritto.
  function bag() {
    const c = document.createElement('canvas'); c.width = 512; c.height = 640; const tex = new T.CanvasTexture(c); tex.colorSpace = T.SRGBColorSpace; tex.anisotropy = 4;
    const leaf = s => { const g = new T.PlaneGeometry(3.9, 4.6, 36, 44), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i) / 1.95, y = p.getY(i) / 2.3; p.setZ(i, s * Math.max(0, (1 - x ** 4) * (1 - Math.max(0, -y) ** 4)) ** .6 * (1.2 - .15 * y)); } g.computeVertexNormals(); return g; };
    const m = matte(0xffffff, .5), g = new T.Group(); m.map = tex; m.side = T.DoubleSide; g.add(mesh(leaf(1), m), mesh(leaf(-1), m));
    g.label = t => { const x = c.getContext('2d'); x.fillStyle = '#eef2fa'; x.fillRect(0, 0, 512, 640); x.textAlign = 'center'; x.fillStyle = '#1a2133'; x.font = '180px Forum,Georgia,serif'; x.fillText(t, 256, 400); x.fillStyle = '#5b678a'; x.font = '44px "Alegreya Sans",sans-serif'; x.fillText('soluzione tampone', 256, 470); tex.needsUpdate = true; };
    return g;
  }

  class Probe {
    constructor(k) {
      const g = this.g = new T.Group(), d = new T.Group(), p = this.p = new T.Group(); d.position.y = PY; g.add(d, p);
      this.led = LED(); const lm = put(G.led, this.led, 0, 0, .1, d, false); lm.renderOrder = 3; lm.receiveShadow = false;
      this.cv = document.createElement('canvas'); this.cv.width = this.cv.height = 512; this.tex = new T.CanvasTexture(this.cv); this.tex.colorSpace = T.SRGBColorSpace; this.tex.anisotropy = 4;
      const f = put(G.face, new T.MeshBasicMaterial({ map: this.tex, transparent: true, toneMapped: false, depthWrite: false }), 0, 0, .56, d, false); f.renderOrder = 2;
      put(G.ring, M.ring, 0, 0, .08, d, false); put(G.base, M.base, 0, 0, .02, d); put(G.pit, M.pit, 0, 0, .54, d, false); put(G.lip, M.white, 0, 0, .55, d);
      this.cable = matte(0xffffff, .5); put(G.port, M.white, -1.9, .15, .1, g); this.cord = mesh(new T.BufferGeometry(), this.cable); g.add(this.cord);
      (MODEL[k] || MODEL.other)(p); put(G.cap, M.white, 0, 0, 0, p); put(G.neck, this.cable, 0, 1.3, 0, p); put(G.collar, M.white, 0, LID + .1, Z, g);
    }
    // k: posizione nella fascia 0-1; lo/hi: soglie nella stessa scala; bag: testo della bustina oppure null
    set(p) {
      const u = this.led.uniforms; u.k.value = p.alarm ? Math.max(.04, p.k) : p.k; u.lo.value = p.lo ?? -1; u.hi.value = p.hi ?? -1; u.c.value.set(p.alarm ? '#ff2a20' : p.color); this.cable.color.set(p.color);
      const x = this.cv.getContext('2d'); x.clearRect(0, 0, 512, 512); x.textAlign = 'center'; x.fillStyle = p.alarm ? '#ff9a8f' : p.off ? '#6d7a9c' : '#fff'; x.font = `${p.text.length > 4 ? 170 : 196}px Forum,Georgia,serif`; x.fillText(p.text, 256, 306);
      x.fillStyle = '#aab6d6'; x.font = '58px "Alegreya Sans",sans-serif'; x.fillText(p.name, 256, 118); x.fillText(p.unit, 256, 398); this.tex.needsUpdate = true;
      const out = p.bag != null; if (out && !this.bag) { this.bag = bag(); this.g.add(this.bag); }
      if (this.bag) { this.bag.visible = out; if (out) { this.bag.label(p.bag); this.bag.position.set(0, SHELF + 2.32, 6.6); } }
      const y = out ? .2 : LID + .4, z = out ? 6.6 : Z; this.p.position.set(0, y, z);
      this.cord.geometry.dispose();
      this.cord.geometry = new T.TubeGeometry(new T.CatmullRomCurve3([v3(-1.9, .7, .1), v3(-1.9, -.05, .3), v3(-2.1, -.5, z * .35), v3(-2.3, y + .9, z * .75), v3(-1.5, y + 2.5, z), v3(-.4, y + 2.6, z), v3(0, y + 1.7, z), v3(0, y + 1.4, z)], false, 'centripetal'), 120, .2, 16);
    }
  }

  let set = null, cols = 0; const pool = [];
  function layout(n) {
    if (n === cols) return; cols = n; if (set) { scene.remove(set); set.traverse(o => o.geometry?.dispose()); }
    const w = n * CELL - 1.1, tw = w - 1.2, h = LID - SHELF, wh = h - .75, g = set = new T.Group(); scene.add(g); st.shadows(w);
    put(slab(w, 7.8, 3.2, 1.9, .5), M.body, 0, PY, 0, g); put(slab(w, .5, 6.4, .2, .16), M.body, 0, SHELF - .27, 4.2, g);
    // L'acqua colora ciò che sta dietro le sonde; davanti resta quasi limpida. Trasparenza semplice: si disegna dopo il vetro dell'elettrodo.
    const see = (geo, m, y, z, o) => { const q = put(geo, m, 0, y, z, g, false); q.renderOrder = o; q.receiveShadow = false; };
    const sea = slab(tw - .3, wh, 1.1, .7, .12), sp = sea.attributes.position, col = [], hi = new T.Color(0xb9ecff), lo = new T.Color(0x2b7fd0), q = new T.Color();
    for (let i = 0; i < sp.count; i++) q.lerpColors(lo, hi, sp.getY(i) / wh + .5).toArray(col, i * 3);
    sea.setAttribute('color', new T.Float32BufferAttribute(col, 3));
    see(sea, M.back, SHELF + .12 + wh / 2, Z - 1, -1); see(slab(tw - .3, wh, .2, .7, .08), M.front, SHELF + .12 + wh / 2, Z + 1.5, 4);
    see(new T.PlaneGeometry(tw - .5, 3).rotateX(-Math.PI / 2), M.top, SHELF + .1 + wh, Z + .2, 5); see(slab(tw, h, 4, .8, .2), M.pane, SHELF + h / 2, Z + 1.8, 6);
    put(slab(tw + .5, .42, 3, .16, .14), M.body, 0, LID + .05, Z + 1.5, g);
  }
  return {
    ratio: H / CELL,
    probe: k => new Probe(k),
    light(o) { st.light(o); M.pit.color.set(o.pit); },
    draw(canvas, probes, px = 0, py = 0) {
      const w = canvas.clientWidth; if (!w) return;
      layout(probes.length);
      while (pool.length) scene.remove(pool.pop().g);
      probes.forEach((p, i) => { p.g.position.x = (i - (probes.length - 1) / 2) * CELL; scene.add(p.g); pool.push(p); });
      st.draw(canvas, Math.round(w / probes.length * H / CELL), TOP, BOT, px, py);
    },
  };
}
