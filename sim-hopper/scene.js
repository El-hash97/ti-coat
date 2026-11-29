// Studio terang, hopper 2 ruang di rangka, dolly dengan 2 bak, rel pemandu + stopper di lantai.
// build(G) membangun ulang hopper saat lebar lubang berubah; frame(G, S, cam, opt) memasang pose dan menggambar.
import * as THREE from 'three';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {KEYS, P} from './model.js';

const M = 0.001; // mm → m
const V3 = THREE.Vector3;
export const ACC = '#e8572a';

const std = (color, o = {}) => new THREE.MeshStandardMaterial({color, roughness: 0.55, metalness: 0.25, envMapIntensity: 0.6, ...o});

/** Frustum persegi: atas w1×d1 di y=h, bawah w2×d2 di y=0 (mm). closed = dengan tutup atas/bawah. */
function frustum(w1, d1, w2, d2, h, closed = false) {
  const t = [[-w1 / 2, h, -d1 / 2], [w1 / 2, h, -d1 / 2], [w1 / 2, h, d1 / 2], [-w1 / 2, h, d1 / 2]];
  const b = [[-w2 / 2, 0, -d2 / 2], [w2 / 2, 0, -d2 / 2], [w2 / 2, 0, d2 / 2], [-w2 / 2, 0, d2 / 2]];
  const p = [];
  const quad = (a, c, d, e) => p.push(...a, ...c, ...d, ...a, ...d, ...e);
  for (let i = 0; i < 4; i++) quad(t[i], t[(i + 1) % 4], b[(i + 1) % 4], b[i]);
  if (closed) {
    quad(t[3], t[2], t[1], t[0]);
    quad(b[0], b[1], b[2], b[3]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p.map((v) => v * M), 3));
  g.computeVertexNormals();
  return g;
}
const box = (w, h, d, mat) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w * M, h * M, d * M), mat);
  m.castShadow = m.receiveShadow = true;
  return m;
};
const at = (o, x, y, z) => {
  o.position.set(x * M, y * M, z * M);
  return o;
};

function textPlate(text, w, h, {bg = '#ffffff', fg = '#1d1c1a', size = 0.62, clip = null} = {}) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = Math.round((512 * h) / w);
  const x = c.getContext('2d');
  x.fillStyle = bg;
  x.fillRect(0, 0, c.width, c.height);
  x.strokeStyle = '#1d1c1a';
  x.lineWidth = 8;
  x.strokeRect(4, 4, c.width - 8, c.height - 8);
  x.fillStyle = fg;
  x.font = `800 ${Math.round(c.height * size)}px Inter, sans-serif`;
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.fillText(text, c.width / 2, c.height / 2 + 4);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return new THREE.Mesh(new THREE.PlaneGeometry(w * M, h * M), new THREE.MeshStandardMaterial({map: tex, roughness: 0.7, metalness: 0, clippingPlanes: clip ? [clip] : null}));
}

function floorTexture() {
  // zona parkir dolly: garis kuning-hitam, tulisan, panah masuk. 1 px = 2 mm, area 1400 × 2200 mm
  const c = document.createElement('canvas');
  c.width = 700;
  c.height = 1100;
  const x = c.getContext('2d');
  x.fillStyle = '#e2e0da';
  x.fillRect(0, 0, 700, 1100);
  const bw = 22;
  x.save();
  x.beginPath();
  x.rect(0, 0, 700, 1100);
  x.rect(bw, bw, 700 - 2 * bw, 1100 - 2 * bw);
  x.clip('evenodd');
  for (let i = -1100, n = 0; i < 1800; i += 22, n++) {
    x.fillStyle = n % 2 ? '#1d1c1a' : '#e6b422';
    x.beginPath();
    x.moveTo(i, 0);
    x.lineTo(i + 22, 0);
    x.lineTo(i + 22 - 1100, 1100);
    x.lineTo(i - 1100, 1100);
    x.fill();
  }
  x.restore();
  x.fillStyle = 'rgba(29,28,26,0.55)';
  x.font = '700 40px "JetBrains Mono", monospace';
  x.textAlign = 'center';
  x.fillText('PARKIR DOLLY', 350, 880);
  x.font = '500 26px "JetBrains Mono", monospace';
  x.fillText('dorong sampai stopper', 350, 920);
  x.beginPath();
  x.moveTo(350, 960);
  x.lineTo(320, 1010);
  x.lineTo(380, 1010);
  x.closePath();
  x.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

export function createStage(canvas) {
  const renderer = new THREE.WebGLRenderer({canvas, antialias: true, preserveDrawingBuffer: true, powerPreference: 'high-performance'});
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.localClippingEnabled = true;
  const scene = new THREE.Scene();
  const BG = '#ecebe6';
  scene.background = new THREE.Color(BG);
  scene.fog = new THREE.Fog(BG, 7, 16);
  const pm = new THREE.PMREMGenerator(renderer);
  scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.55;
  pm.dispose();
  const camera = new THREE.PerspectiveCamera(30, 16 / 9, 0.05, 60);

  const sun = new THREE.DirectionalLight('#fff8ee', 2.4);
  sun.position.set(-2.2, 5, 3);
  sun.castShadow = true;
  Object.assign(sun.shadow.camera, {left: -2, right: 2, top: 2.6, bottom: -1.6, near: 1, far: 12});
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.radius = 4;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.01;
  scene.add(sun, new THREE.HemisphereLight('#ffffff', '#cfcac0', 0.9));

  // lantai + zona parkir
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.MeshStandardMaterial({color: '#e2e0da', roughness: 0.95}));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);
  const zone = new THREE.Mesh(
    new THREE.PlaneGeometry(1.4, 2.2),
    new THREE.MeshStandardMaterial({map: floorTexture(), roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2}),
  );
  zone.rotation.x = -Math.PI / 2;
  zone.position.set(0, 0.0005, 0.75);
  zone.receiveShadow = true;
  scene.add(zone);

  const mat = {
    sheet: std('#c9cdd1', {side: THREE.DoubleSide}),
    frame: std('#5b6068'),
    gate: std('#9aa0a7', {metalness: 0.5}),
    gateOn: std(ACC, {metalness: 0.1, roughness: 0.5}),
    rail: std('#e0b021', {metalness: 0.1}),
    dolly: std('#4a4f57'),
    wheel: std('#1f2125', {roughness: 0.8, metalness: 0}),
    crate: std('#8796a8', {roughness: 0.8, metalness: 0, side: THREE.DoubleSide}),
    loc: std('#e0b021', {metalness: 0.1}),
    arch: new THREE.MeshStandardMaterial({color: ACC, emissive: ACC, emissiveIntensity: 0.35, roughness: 0.5}),
  };
  // potongan: buang semua z > c (m). c besar = utuh, c = 0 = setengah depan hilang
  const clip = new THREE.Plane(new V3(0, 0, -1), 10);
  const pow = {};
  for (const k of KEYS) {
    pow[k] = new THREE.MeshStandardMaterial({color: P.mat[k].col, roughness: 0.95, metalness: 0});
    pow[k + 'C'] = new THREE.MeshStandardMaterial({color: P.mat[k].col, roughness: 0.95, metalness: 0, clippingPlanes: [clip], side: THREE.DoubleSide});
    pow[k + 'S'] = new THREE.MeshStandardMaterial({color: P.mat[k].col, roughness: 0.95, metalness: 0, transparent: true, opacity: 0.9});
  }
  const sheetC = std('#c9cdd1', {side: THREE.DoubleSide, clippingPlanes: [clip]});
  const sheetInC = std('#aeb3b8', {side: THREE.DoubleSide, clippingPlanes: [clip]});

  const {dolly: D, crate: CR} = P;

  // ------------------------------------------------------------ dolly (bergerak di z)
  const dolly = new THREE.Group();
  scene.add(dolly);
  const fills = {};
  {
    const tb = 30;
    const base = 2 * D.wheelR + 20;
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) {
        dolly.add(at(box(tb, D.deck - base, tb, mat.dolly), sx * (D.L / 2 - tb / 2), base + (D.deck - base) / 2, sz * (D.W / 2 - tb / 2)));
        dolly.add(at(box(36, 40, 50, mat.dolly), sx * D.cx, 2 * D.wheelR, sz * D.cz));
        const wh = new THREE.Mesh(new THREE.CylinderGeometry(D.wheelR * M, D.wheelR * M, 28 * M, 28), mat.wheel);
        wh.rotation.z = Math.PI / 2;
        dolly.add(at(wh, sx * D.cx, D.wheelR, sz * D.cz));
      }
    for (const sz of [-1, 1]) {
      dolly.add(at(box(D.L, tb, tb, mat.dolly), 0, base, sz * (D.W / 2 - tb / 2)));
      dolly.add(at(box(D.L, tb, tb, mat.dolly), 0, D.deck - 15, sz * (D.W / 2 - tb / 2)));
    }
    for (let i = 0; i < 8; i++) dolly.add(at(box(40, 12, D.W - 2 * tb, mat.dolly), -D.L / 2 + 60 + i * 111, D.lower, 0));
    dolly.add(at(box(D.L, 6, D.W, mat.dolly), 0, D.deck - 3, 0));
    // pegangan di depan (+z), menghadap operator: dolly didorong lurus masuk ke rangka tanpa menyentuh kaki
    const hz = D.W / 2 + 40;
    for (const sx of [-1, 1]) {
      dolly.add(at(box(26, 330, 26, mat.dolly), sx * 180, D.deck + 150, hz));
      dolly.add(at(box(20, 20, 70, mat.dolly), sx * 180, D.deck - 10, hz - 25));
    }
    dolly.add(at(box(386, 26, 26, mat.dolly), 0, D.deck + 315, hz));
    // bak + pengunci posisi bak di deck (pitch bak = pitch outlet)
    for (const k of KEYS) {
      const g = new THREE.Group();
      g.position.set((k === 'kok' ? -1 : 1) * ((P.cell.w + P.wall) / 2) * M, D.deck * M, 0);
      const t = CR.t;
      g.add(at(box(CR.w, t, CR.d, mat.crate), 0, t / 2, 0));
      g.add(at(box(CR.w, CR.h, t, mat.crate), 0, CR.h / 2, CR.d / 2 - t / 2));
      g.add(at(box(CR.w, CR.h, t, mat.crate), 0, CR.h / 2, -CR.d / 2 + t / 2));
      g.add(at(box(t, CR.h, CR.d - 2 * t, mat.crate), CR.w / 2 - t / 2, CR.h / 2, 0));
      g.add(at(box(t, CR.h, CR.d - 2 * t, mat.crate), -CR.w / 2 + t / 2, CR.h / 2, 0));
      g.add(at(box(CR.w + 16, 10, 16, mat.crate), 0, CR.h - 5, CR.d / 2));
      g.add(at(box(CR.w + 16, 10, 16, mat.crate), 0, CR.h - 5, -CR.d / 2));
      for (const s of [-1, 1]) g.add(at(box(14, 25, CR.d + 30, mat.loc), s * (CR.w / 2 + 9), 12, 0));
      const fill = new THREE.Mesh(new THREE.BoxGeometry((CR.w - 2 * t - 1) * M, 1, (CR.d - 2 * t - 1) * M), pow[k]);
      const heap = new THREE.Mesh(new THREE.ConeGeometry(0.11, 1, 32), pow[k]);
      g.add(fill, heap);
      fills[k] = {fill, heap};
      dolly.add(g);
    }
  }
  dolly.traverse((o) => {
    if (o.isMesh) o.castShadow = o.receiveShadow = true;
  });

  // ------------------------------------------------------------ hopper (dibangun ulang saat B berubah)
  let hopper = null;
  const parts = {};
  const build = (G) => {
    if (hopper) {
      scene.remove(hopper);
      hopper.traverse((o) => {
        o.geometry?.dispose();
        if (o.material?.map) {
          o.material.map.dispose();
          o.material.dispose();
        }
      });
    }
    hopper = new THREE.Group();
    scene.add(hopper);
    const {cell, wall, legX, legZ, tube} = P;
    const W = 2 * cell.w + 3 * wall;
    // kaki di sudut box, lantai sampai bibir atas: box duduk di dalam rangka, bukan di atasnya
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) hopper.add(at(box(tube, G.boxTop, tube, mat.frame), sx * legX, G.boxTop / 2, sz * legZ));
    // cincin atas (rata bibir box) + cincin bawah (dudukan dasar box)
    for (const y of [G.boxTop - tube / 2, G.boxBot - tube / 2]) {
      for (const sz of [-1, 1]) hopper.add(at(box(2 * legX + tube, tube, tube, mat.frame), 0, y, sz * legZ));
      for (const sx of [-1, 1]) hopper.add(at(box(tube, tube, 2 * legZ - tube, mat.frame), sx * legX, y, 0));
    }
    // balok bawah samping + belakang, di bawah deck dolly; depan terbuka
    for (const sx of [-1, 1]) hopper.add(at(box(40, 40, 2 * legZ - tube, mat.frame), sx * legX, 300, 0));
    hopper.add(at(box(2 * legX - tube, 40, 40, mat.frame), 0, 300, -legZ));
    // rangka bawah = dok dolly: pemandu samping + stopper belakang dilas ke kaki, setinggi rangka deck dolly
    const yG = P.dolly.deck - 15;
    const xIn = P.dolly.L / 2 + P.tol; // muka pemandu, celah tol ke rangka dolly
    const legIn = legX - tube / 2;
    const gT = legIn - xIn;
    for (const sx of [-1, 1]) {
      hopper.add(at(box(gT, 40, 2 * legZ + tube, mat.rail), sx * (xIn + gT / 2), yG, 0));
      // corong masuk di depan kaki: miring keluar supaya dolly mudah diarahkan
      const flare = at(box(gT, 40, 160, mat.rail), sx * (xIn + gT / 2 + 20), yG, legZ + tube / 2 + 75);
      flare.rotation.y = sx * 0.26;
      hopper.add(flare);
    }
    const zS = P.dolly.W / 2; // muka karet stopper = belakang dolly saat parkir (z = 0)
    hopper.add(at(box(2 * legIn, 40, 20, mat.rail), 0, yG, -zS - 18));
    for (const sx of [-1, 1]) hopper.add(at(box(80, 30, 8, mat.wheel), sx * 250, yG, -zS - 4));
    // dinding box (ikut dipotong saat cutaway)
    const yb = G.boxBot + cell.h / 2;
    const wallM = (w, h, d, x, z, m = sheetC) => hopper.add(at(box(w, h, d, m), x, yb, z));
    wallM(W, cell.h, wall, 0, cell.d / 2);
    wallM(W, cell.h, wall, 0, -cell.d / 2);
    wallM(wall, cell.h, cell.d, -W / 2 + wall / 2, 0);
    wallM(wall, cell.h, cell.d, W / 2 - wall / 2, 0);
    wallM(wall, cell.h, cell.d, 0, 0, sheetInC);
    for (const k of KEYS) {
      const p = G.per[k];
      // tutup atas + pegangan
      hopper.add(at(box(cell.w - 4, 6, cell.d + 10, mat.sheet), p.x, G.boxTop + 3, 0));
      hopper.add(at(box(120, 20, 20, mat.frame), p.x, G.boxTop + 16, cell.d / 2 - 40));
      // corong + leher + flens
      hopper.add(at(new THREE.Mesh(frustum(cell.w, cell.d, p.B, p.B, G.hf), sheetC), p.x, G.funnelBot, 0));
      hopper.add(at(new THREE.Mesh(frustum(p.B + 6, p.B + 6, p.B + 6, p.B + 6, P.spout), sheetC), p.x, G.gateY, 0));
      hopper.add(at(box(p.B + 90, 8, p.B + 90, mat.frame), p.x, G.gateY + 10, 0));
      // pintu geser + rel
      const gate = new THREE.Group();
      gate.position.set(p.x * M, (G.gateY - 6) * M, 0);
      const plate = box(p.B + 40, 6, p.B + 60, mat.gate);
      const handle = at(box(p.B * 0.6 + 40, 14, 14, mat.gate), 0, -10, (p.B + 60) / 2 + 30);
      const h1 = at(box(12, 12, 40, mat.gate), -(p.B * 0.3 + 14), -6, (p.B + 60) / 2 + 12);
      const h2 = at(box(12, 12, 40, mat.gate), p.B * 0.3 + 14, -6, (p.B + 60) / 2 + 12);
      gate.add(plate, handle, h1, h2);
      hopper.add(gate);
      for (const s of [-1, 1]) hopper.add(at(box(14, 18, 2 * p.B + 110, mat.frame), p.x + s * (p.B / 2 + 27), G.gateY - 6, (p.B + 50) / 2));
      // stok di dalam: bagian lurus + corong penuh
      const str = new THREE.Mesh(new THREE.BoxGeometry((cell.w - 2) * M, 1, (cell.d - 2) * M), pow[k + 'C']);
      str.position.x = p.x * M;
      const funFill = at(new THREE.Mesh(frustum(cell.w - 4, cell.d - 4, p.B - 2, p.B - 2, G.hf, true), pow[k + 'C']), p.x, G.funnelBot, 0);
      hopper.add(str, funFill);
      // papan nama + ukuran lubang
      const dark = k === 'kok';
      hopper.add(at(textPlate(P.mat[k].name, 300, 110, dark ? {bg: '#2c2d31', fg: '#ffffff', size: 0.5, clip} : {size: 0.5, clip}), p.x, G.boxBot + cell.h * 0.58, cell.d / 2 + 3));
      hopper.add(at(textPlate(`LUBANG ${p.B} × ${p.B}`, 240, 46, {size: 0.36, clip}), p.x, G.boxBot + cell.h * 0.58 - 92, cell.d / 2 + 3));
      // penampang potong (z = 0): diisi ulang tiap frame dari level stok
      const cap = new THREE.Mesh(new THREE.BufferGeometry(), pow[k]);
      cap.position.set(p.x * M, 0, 0.0008);
      const capB = new THREE.Mesh(new THREE.BufferGeometry(), pow[k]);
      capB.position.set(p.x * M, 0, -0.0008);
      capB.rotation.y = Math.PI;
      hopper.add(cap, capB);
      // lengkung bridging: material menggantung di corong saat B < B_min
      const ya = G.funnelBot + 0.22 * G.hf;
      const span = p.B / 2 + (cell.w / 2 - p.B / 2) * 0.22;
      const curve = new THREE.QuadraticBezierCurve3(new V3(-span * M, ya * M, 0), new V3(0, (ya + span * 0.9) * M, 0), new V3(span * M, ya * M, 0));
      const arch = new THREE.Mesh(new THREE.TubeGeometry(curve, 32, 0.008, 10), mat.arch);
      arch.position.set(p.x * M, 0, 0.004);
      hopper.add(arch);
      parts[k] = {gate, plate, handle, h1, h2, str, funFill, cap, capB, arch, ya, span, key: ''};
    }
    hopper.traverse((o) => {
      if (o.isMesh) o.castShadow = o.receiveShadow = true;
    });
  };

  // aliran jatuh + debu di titik jatuh
  const streams = {};
  for (const k of KEYS) {
    const s = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), pow[k + 'S']);
    const puff = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 12), new THREE.MeshBasicMaterial({color: P.mat[k].col, transparent: true, opacity: 0.25, depthWrite: false}));
    s.castShadow = true;
    scene.add(s, puff);
    streams[k] = {s, puff};
  }

  const capShape = (G, k, lvl, bridging) => {
    const p = G.per[k];
    const hw = P.cell.w / 2 - 2;
    const s = new THREE.Shape();
    s.moveTo(-hw, G.boxBot + lvl);
    s.lineTo(hw, G.boxBot + lvl);
    s.lineTo(hw, G.boxBot);
    if (bridging) {
      const {ya, span} = parts[k];
      s.lineTo(span, ya);
      s.quadraticCurveTo(0, ya + span * 0.9, -span, ya);
    } else {
      s.lineTo(p.B / 2, G.funnelBot);
      s.lineTo(p.B / 2, G.gateY);
      s.lineTo(-p.B / 2, G.gateY);
      s.lineTo(-p.B / 2, G.funnelBot);
    }
    s.lineTo(-hw, G.boxBot);
    s.closePath();
    const g = new THREE.ShapeGeometry(s, 24);
    g.scale(M, M, M);
    return g;
  };

  const size = {w: 1600, h: 900};
  const resize = (w, h, pr) => {
    size.w = w;
    size.h = h;
    renderer.setPixelRatio(pr);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };

  /** S: state(τ) dari model; cam: {tx,ty,tz,az,el,d,sx,sy} (m, rad); cut: 0..1 */
  const frame = (G, S, cam, cut) => {
    clip.constant = cut < 0.001 ? 10 : 0.6 * (1 - cut);
    dolly.position.z = S.z * M;
    for (const k of KEYS) {
      const p = G.per[k];
      const s = S.per[k];
      const q = parts[k];
      // pintu geser ke depan (+z) sebanyak B + 20; oranye saat terbuka
      q.gate.position.z = s.gate * (p.B + 20) * M;
      const gm = s.gate > 0.02 ? mat.gateOn : mat.gate;
      for (const m of [q.plate, q.handle, q.h1, q.h2]) m.material = gm;
      q.str.scale.y = Math.max(1e-4, s.lvl * M);
      q.str.position.y = (G.boxBot + s.lvl / 2) * M;
      q.funFill.visible = !s.bridging;
      q.arch.visible = s.bridging;
      const show = cut > 0.98;
      if (show) {
        const key = `${s.lvl.toFixed(1)}|${s.bridging}`;
        if (q.key !== key) {
          q.cap.geometry.dispose();
          q.cap.geometry = capShape(G, k, s.lvl, s.bridging);
          q.capB.geometry = q.cap.geometry;
          q.key = key;
        }
      }
      q.cap.visible = q.capB.visible = show;
      // isi bak: lapisan rata + gundukan di bawah aliran
      const f = fills[k];
      const hf = s.hFill;
      const cone = Math.min(55, hf * 0.45);
      const flat = Math.max(0, hf - cone / 3);
      f.fill.visible = f.heap.visible = hf > 0.3;
      f.fill.scale.y = Math.max(1e-4, flat * M);
      f.fill.position.y = (P.crate.t + flat / 2) * M;
      const spread = Math.min(1, 0.5 + hf / 60);
      f.heap.scale.set(spread, Math.max(1e-4, cone * M), spread * 0.85);
      f.heap.position.y = (P.crate.t + flat + cone / 2) * M;
      // aliran dari pintu ke puncak gundukan
      const st = streams[k];
      const yTop = G.gateY - 8;
      const yBot = P.dolly.deck + P.crate.t + flat + cone * 0.6;
      const on = s.flowing && S.parked;
      st.s.visible = st.puff.visible = on;
      if (on) {
        const w = p.B * 0.62 * (1 + 0.04 * Math.sin(S.tau * 37 + p.x));
        st.s.scale.set(w * M, (yTop - yBot) * M, w * M);
        st.s.position.set(p.x * M, ((yTop + yBot) / 2) * M, 0);
        const r = (p.B * 0.55 + 12 * Math.sin(S.tau * 9)) * M;
        st.puff.scale.set(r, r * 0.45, r);
        st.puff.position.set(p.x * M, yBot * M, 0);
      }
    }
    camera.position.set(cam.tx + cam.d * Math.cos(cam.el) * Math.sin(cam.az), cam.ty + cam.d * Math.sin(cam.el), cam.tz + cam.d * Math.cos(cam.el) * Math.cos(cam.az));
    camera.lookAt(cam.tx, cam.ty, cam.tz);
    camera.setViewOffset(size.w, size.h, -(cam.sx ?? 0), -(cam.sy ?? 0), size.w, size.h);
    camera.updateMatrixWorld();
    renderer.render(scene, camera);
  };
  const pv = new V3();
  /** titik dunia (mm) → px panggung; null kalau di belakang kamera */
  const project = (x, y, z) => {
    pv.set(x * M, y * M, z * M).project(camera);
    if (pv.z > 1) return null;
    return [(pv.x * 0.5 + 0.5) * size.w, (-pv.y * 0.5 + 0.5) * size.h];
  };
  const setQuality = (shadow) => {
    sun.shadow.mapSize.set(shadow, shadow);
    sun.shadow.map?.dispose();
    sun.shadow.map = null;
  };
  return {renderer, scene, camera, build, frame, project, resize, setQuality, size, dolly};
}
