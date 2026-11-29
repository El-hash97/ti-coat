// Hopper 2 ruang KOKUEN | TI-COAT + dolly. Semua ukuran mm, massa kg, waktu s.
// E = estimasi dari foto, A = asumsi. Ganti angka di P; semua gauge, grafik, skema dan pose 3D membaca dari sini.
export const P = {
  wall: 3,
  cell: {w: 470, d: 500, h: 380}, // E: 1 ruang ≈ ruang box lama (foto 1); lebar ikut rangka yang memeluk dolly
  drop: 100, // jarak bawah pintu → bibir bak
  spout: 60, // leher outlet di bawah corong
  tube: 50, // kaki & balok rangka (kotak 50); depan bawah terbuka, dolly masuk di antara kaki
  dolly: {L: 900, W: 500, deck: 650, lower: 200, wheelR: 50, cx: 400, cz: 200},
  crate: {w: 380, d: 300, h: 200, t: 5}, // E: bak di atas dolly (foto 2)
  tol: 5, // celah pemandu rangka ke rangka dolly tiap sisi = toleransi posisi bak setelah parkir di stopper
  g: 9.81,
  cEff: 0.06, // A: koefisien Beverloo efektif serbuk halus (aliran dihambat udara). Kalibrasi di lapangan.
  scoopL: 1.5, scoopS: 6, // A: isi sekop (L) dan waktu per sekop (s) cara lama
  fill0: 0.8, // stok awal: 80 % bagian lurus + corong penuh
  mat: {
    kok: {name: 'KOKUEN', B: 120, ang: 60, rho: 550, sc: 150, target: 5, col: '#2c2d31'}, // A: ρb, σc
    tic: {name: 'TI-COAT', B: 200, ang: 65, rho: 1100, sc: 600, target: 15, col: '#d6c9ab'}, // A: padat → σc tinggi
  },
  T: {in: 4, open: 0.8, close: 0.8, hold: 1, out: 4, rest: 1.5, bridge: 6},
};

// kaki di sudut box: dinding box dilas rata ke sisi dalam kaki, jadi box dan rangka satu badan
P.legX = (2 * P.cell.w + 3 * P.wall) / 2 + P.tube / 2;
P.legZ = P.cell.d / 2 + P.tube / 2;

export const KEYS = ['kok', 'tic'];
const D2R = Math.PI / 180;
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const sm = (x) => {
  const k = clamp01(x);
  return k * k * (3 - 2 * k);
};

/** Geometri yang ikut dari P dan lebar lubang B tiap material. */
export function geo(B = {kok: P.mat.kok.B, tic: P.mat.tic.B}) {
  const {cell, wall, dolly, crate} = P;
  const pitch = cell.w + wall; // jarak antar pusat outlet = jarak antar pusat bak
  const xc = {kok: -pitch / 2, tic: pitch / 2};
  // tinggi corong: dinding sisi panjang (d) tepat di sudut desainnya; ambil yang tertinggi supaya dua outlet sejajar
  const hf = Math.max(...KEYS.map((k) => ((cell.d - B[k]) / 2) * Math.tan(P.mat[k].ang * D2R)));
  const crateTop = dolly.deck + crate.h;
  const gateY = crateTop + P.drop;
  const funnelBot = gateY + P.spout;
  const boxBot = funnelBot + hf;
  const boxTop = boxBot + cell.h;
  const per = {};
  for (const k of KEYS) {
    const m = P.mat[k];
    const b = B[k] / 1000;
    const A1 = (cell.w * cell.d) / 1e6;
    const A2 = b * b;
    const vFun = ((hf / 1000) / 3) * (A1 + A2 + Math.sqrt(A1 * A2)); // m³ frustum
    const vStr = A1 * (cell.h / 1000);
    // sudut dinding nyata (dari horizontal) di sisi panjang dan sisi pendek
    const angD = Math.atan(hf / ((cell.d - B[k]) / 2)) / D2R;
    const angW = Math.atan(hf / ((cell.w - B[k]) / 2)) / D2R;
    // Jenike: H(θ') ≈ 2 + θ'/60, θ' setengah sudut dari vertikal (dinding paling landai)
    const th = 90 - Math.min(angD, angW);
    const H = 2 + th / 60;
    const bMin = ((H * m.sc) / (m.rho * P.g)) * 1000; // mm
    const ok = B[k] >= bMin;
    // Beverloo: W = C ρb √g B^2.5
    const W = ok ? P.cEff * m.rho * Math.sqrt(P.g) * Math.pow(b, 2.5) : 0;
    const cap = (vFun + vStr) * m.rho;
    per[k] = {B: B[k], angD, angW, th, H, bMin, ok, sf: B[k] / bMin, W, cap, vFun, vStr, x: xc[k], tPour: ok ? m.target / W : 0};
  }
  return {pitch, hf, crateTop, gateY, funnelBot, boxBot, boxTop, per};
}

/** Urutan satu batch: dolly masuk → buka pintu → tuang → tutup → dolly keluar. */
export function cycle(G) {
  const T = P.T;
  const t0 = T.in;
  const pour = {};
  for (const k of KEYS) {
    const p = G.per[k];
    const dur = p.ok ? p.tPour : T.bridge; // bridging: pintu terbuka tapi tidak ada yang keluar
    pour[k] = {open: t0, flow0: t0 + T.open, flow1: t0 + T.open + dur, shut: t0 + T.open + dur + T.close};
  }
  const done = Math.max(...KEYS.map((k) => pour[k].shut));
  const outAt = done + T.hold;
  return {pour, done, outAt, dur: outAt + T.out + T.rest};
}

/** Pose dan semua angka di layar pada detik τ dalam siklus. */
export function state(tau, G, C) {
  const T = P.T;
  // dolly z (mm): +1600 di depan → 0 di stopper → +1600 lagi
  const zIn = 1600 * (1 - sm(tau / T.in));
  const zOut = 1600 * sm((tau - C.outAt) / T.out);
  const z = tau < C.outAt ? zIn : zOut;
  const per = {};
  for (const k of KEYS) {
    const m = P.mat[k];
    const p = G.per[k];
    const c = C.pour[k];
    const gate = tau < c.flow1 ? sm((tau - c.open) / T.open) : 1 - sm((tau - c.flow1) / T.close);
    const tf = Math.min(Math.max(tau - c.flow0, 0), c.flow1 - c.flow0);
    const mass = p.ok ? Math.min(m.target, p.W * tf) : 0;
    const flowing = p.ok && tau > c.flow0 && tau < c.flow1;
    const bridging = !p.ok && tau > c.flow0 && tau < c.flow1;
    // stok: level di bagian lurus turun sebanyak yang sudah tertuang (corong tetap penuh: mass flow)
    const A = (P.cell.w * P.cell.d) / 1e6;
    const lvl0 = P.cell.h * P.fill0;
    const lvl = lvl0 - (mass / (m.rho * A)) * 1000;
    const stock = p.vFun * m.rho + (lvl / 1000) * A * m.rho;
    // isi bak
    const ci = ((P.crate.w - 2 * P.crate.t) * (P.crate.d - 2 * P.crate.t)) / 1e6;
    const hFill = (mass / m.rho / ci) * 1000;
    per[k] = {gate, mass, flowing, bridging, lvl, stock, hFill, W: flowing ? p.W : 0};
  }
  const parked = z < 0.5;
  return {tau, z, parked, per};
}

/** Cara lama vs baru, per batch. */
export function compare(G, C) {
  const scoops = KEYS.map((k) => Math.ceil(P.mat[k].target / ((P.scoopL / 1000) * P.mat[k].rho)));
  const tOld = (scoops[0] + scoops[1]) * P.scoopS;
  const tNew = C.done; // dolly masuk sampai kedua pintu tertutup
  return {scoops, tOld, tNew};
}

// cek tangan (jalan dengan `node model.js`)
if (typeof process !== 'undefined' && /model\.m?js$/.test(process.argv?.[1] || '')) {
  const G = geo();
  const C = cycle(G);
  const t = G.per.tic;
  console.assert(Math.abs(t.W - 0.06 * 1100 * Math.sqrt(9.81) * Math.pow(0.2, 2.5)) < 1e-9, 'Beverloo');
  console.assert(t.ok && t.bMin > 120 && t.bMin < 150, 'B_min ti-coat ≈ 135 mm', t.bMin);
  console.assert(!geo({kok: 120, tic: 110}).per.tic.ok, 'B 110 < B_min harus bridging');
  console.assert(Math.abs(state(C.done, G, C).per.tic.mass - 15) < 1e-6, 'bak ti-coat penuh 15 kg');
  console.log({hf: G.hf, boxTop: G.boxTop, gateY: G.gateY, kok: G.per.kok, tic: t, cycle: C.dur, cmp: compare(G, C)});
}
