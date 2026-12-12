// Hopper 2 ruang KOKUEN | TI-COAT + kantong takar + dolly. Semua ukuran mm, massa kg, waktu s.
// E = estimasi dari foto, A = asumsi. Ganti angka di P; semua gauge, grafik, skema dan pose 3D membaca dari sini.
//
// Tiap ruang: corong → pintu atas → kantong takar → pintu bawah → bak. Satu tuas menggerakkan kedua pintu dan
// menguncinya: ISI (tuas atas, posisi pegas) = pintu atas buka, kantong terisi; TUANG (tuas ditarik ke bawah) =
// pintu atas tutup lalu pintu bawah buka. Dua pintu tidak pernah terbuka bersamaan, jadi 1 tarikan = 1 dosis.
export const P = {
  wall: 3,
  cell: {w: 470, d: 500, h: 240}, // E: ruang box; tinggi lurus dipendekkan untuk memberi tempat kantong takar
  drop: 100, // jarak bawah pintu bawah → bibir bak
  slot: 12, // celah pintu atas di antara leher corong dan kantong
  neck: 20, // leher di bawah corong
  cham: {a: 300, b: 230}, // kantong takar (x × z); b < dalam bak 290 supaya curahan tidak keluar bak
  piv: {y: 1080, L: 400, up: 25, down: 35}, // tuas di depan rangka: poros, panjang, sudut ISI ke atas / TUANG ke bawah
  tube: 50, // kaki & balok rangka (kotak 50); depan bawah terbuka, dolly masuk di antara kaki
  dolly: {L: 900, W: 500, deck: 650, lower: 200, wheelR: 50, cx: 400, cz: 200},
  crate: {w: 380, d: 300, h: 200, t: 5}, // E: bak di atas dolly (foto 2)
  tol: 5, // celah pemandu rangka ke rangka dolly tiap sisi = toleransi posisi bak setelah parkir di stopper
  g: 9.81,
  cEff: 0.06, // A: koefisien Beverloo efektif serbuk halus (aliran dihambat udara). Kalibrasi di lapangan.
  scoopL: 1.5, scoopS: 6, // A: isi sekop (L) dan waktu per sekop (s) cara lama
  fill0: 0.8, // stok awal: 80 % bagian lurus + corong penuh
  mat: {
    // A: ρb bulk, σc kuat tekan bebas (kohesi), φ sudut curah
    // price: Rp/kg (data pabrik)
    kok: {name: 'KOKUEN', B: 120, ang: 60, rho: 550, sc: 150, phi: 40, target: 5, col: '#2c2d31', price: 13500},
    tic: {name: 'TI-COAT', B: 200, ang: 65, rho: 1100, sc: 600, phi: 45, target: 15, col: '#d6c9ab', price: 27900}, // padat → σc tinggi
  },
  T: {in: 4, lever: 0.6, hold: 0.3, dwell: 1, out: 4, rest: 1.5},
};

// kaki di sudut box: dinding box dilas rata ke sisi dalam kaki, jadi box dan rangka satu badan
P.legX = (2 * P.cell.w + 3 * P.wall) / 2 + P.tube / 2;
P.legZ = P.cell.d / 2 + P.tube / 2;

export const KEYS = ['kok', 'tic'];
const D2R = Math.PI / 180;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const sm = (x) => {
  const k = clamp(x, 0, 1);
  return k * k * (3 - 2 * k);
};

/** Rongga di bawah atap kantong (mm³): serbuk masuk dari lubang B di tengah dan berhenti di sudut curah φ. */
export const voidVol = (a, b, B, phi) => {
  const hv = Math.max(0, ((a + b) / 2 - B) / 2) * Math.tan(phi * D2R);
  return a * b * hv - (hv / 3) * (a * b + B * B + Math.sqrt(a * b) * B);
};

/** Geometri yang ikut dari P dan lebar lubang B tiap material. */
export function geo(B = {kok: P.mat.kok.B, tic: P.mat.tic.B}) {
  const {cell, wall, dolly, crate, cham} = P;
  const pitch = cell.w + wall; // jarak antar pusat outlet = jarak antar pusat bak
  const xc = {kok: -pitch / 2, tic: pitch / 2};
  const crateTop = dolly.deck + crate.h;
  const gateY = crateTop + P.drop; // pintu bawah, sejajar untuk dua material
  const ab = cham.a * cham.b;
  const per = {};
  for (const k of KEYS) {
    const m = P.mat[k];
    // tinggi kantong supaya isinya tepat 1 dosis (volume dosis + rongga sudut curah)
    const hc = ((m.target / m.rho) * 1e9 + voidVol(cham.a, cham.b, B[k], m.phi)) / ab;
    const chamTop = gateY + hc;
    const funnelBot = chamTop + P.slot + P.neck;
    const hfMin = ((cell.d - B[k]) / 2) * Math.tan(m.ang * D2R);
    per[k] = {B: B[k], x: xc[k], hc, chamTop, ugY: chamTop + P.slot / 2, funnelBot, hfMin};
  }
  // dasar box sama untuk dua ruang; corong yang kantongnya lebih pendek jadi lebih tinggi (lebih curam)
  const boxBot = Math.max(...KEYS.map((k) => per[k].funnelBot + per[k].hfMin));
  const boxTop = boxBot + cell.h;
  const A1 = (cell.w * cell.d) / 1e6;
  const ciVol = ((crate.w - 2 * crate.t) * (crate.d - 2 * crate.t) * crate.h) / 1e9;
  for (const k of KEYS) {
    const m = P.mat[k];
    const p = per[k];
    const b = p.B / 1000;
    p.hf = boxBot - p.funnelBot;
    p.vFun = ((p.hf / 1000) / 3) * (A1 + b * b + Math.sqrt(A1 * b * b)); // m³ frustum
    p.vStr = A1 * (cell.h / 1000);
    // sudut dinding nyata (dari horizontal) di sisi panjang dan sisi pendek
    p.angD = Math.atan(p.hf / ((cell.d - p.B) / 2)) / D2R;
    p.angW = Math.atan(p.hf / ((cell.w - p.B) / 2)) / D2R;
    // Jenike: H(θ') ≈ 2 + θ'/60, θ' setengah sudut dari vertikal (dinding paling landai)
    p.th = 90 - Math.min(p.angD, p.angW);
    p.H = 2 + p.th / 60;
    p.bMin = ((p.H * m.sc) / (m.rho * P.g)) * 1000;
    p.ok = p.B >= p.bMin;
    p.sf = p.B / p.bMin;
    // Beverloo: isi kantong lewat lubang B (W), curah kantong lewat pintu bawah a×b (Wc, diameter hidrolik)
    const wB = P.cEff * m.rho * Math.sqrt(P.g) * Math.pow(b, 2.5);
    p.W = p.ok ? wB : 0;
    const dh = (2 * cham.a * cham.b) / (cham.a + cham.b) / 1000;
    p.Wc = P.cEff * m.rho * Math.sqrt(P.g) * (ab / 1e6) * Math.sqrt(dh);
    p.dose = p.ok ? m.target : 0;
    p.cap = (p.vFun + p.vStr) * m.rho;
    // pembanding desain lama (pintu terbuka terus): telat tutup berapa detik sampai bak luber
    p.crateMax = ciVol * m.rho;
    p.tLate = (p.crateMax - m.target) / wB;
  }
  return {pitch, crateTop, gateY, boxBot, boxTop, per};
}

/** Satu batch: dolly masuk → tarik tuas (TUANG) → curah 1 dosis → lepas (pegas ke ISI) → dolly keluar; kantong terisi lagi. */
export function cycle(G) {
  const T = P.T;
  const t0 = T.in;
  const pullEnd = t0 + T.lever;
  const lev = {};
  for (const k of KEYS) {
    const p = G.per[k];
    const dumpEnd = pullEnd + (p.ok ? p.dose / p.Wc : 0);
    const rel = dumpEnd + T.hold;
    const shut = rel + T.lever;
    lev[k] = {t0, pullEnd, dumpEnd, rel, shut, fill1: shut + (p.ok ? p.dose / p.W : 0)};
  }
  const done = Math.max(...KEYS.map((k) => lev[k].shut));
  const outAt = done + T.dwell;
  // batch berikutnya baru boleh setelah dolly keluar dan dua kantong penuh lagi
  const dur = Math.max(outAt + T.out + T.rest, ...KEYS.map((k) => lev[k].fill1 + 0.5));
  return {lev, done, outAt, dur};
}

/** Posisi tuas q (0 = ISI, 1 = TUANG) → bukaan pintu atas / bawah. Pita mati 0.45–0.55: dua-duanya tertutup. */
export const gates = (q) => ({uo: 1 - sm(q / 0.45), lo: sm((q - 0.55) / 0.45)});

/** Pose dan semua angka di layar pada detik τ dalam siklus. */
export function state(tau, G, C) {
  const T = P.T;
  // dolly z (mm): +1600 di depan → 0 di stopper → +1600 lagi
  const zIn = 1600 * (1 - sm(tau / T.in));
  const zOut = 1600 * sm((tau - C.outAt) / T.out);
  const z = tau < C.outAt ? zIn : zOut;
  const A = (P.cell.w * P.cell.d) / 1e6;
  const ab = (P.cham.a * P.cham.b) / 1e6;
  const ci = ((P.crate.w - 2 * P.crate.t) * (P.crate.d - 2 * P.crate.t)) / 1e6;
  const per = {};
  for (const k of KEYS) {
    const m = P.mat[k];
    const p = G.per[k];
    const L = C.lev[k];
    const q = tau < L.rel ? sm((tau - L.t0) / T.lever) : 1 - sm((tau - L.rel) / T.lever);
    const {uo, lo} = gates(q);
    const mass = p.ok ? clamp(p.Wc * (tau - L.pullEnd), 0, p.dose) : 0;
    const refilled = p.ok ? clamp(p.W * (tau - L.shut), 0, p.dose) : 0;
    const cham = p.dose - mass + refilled;
    const flowing = p.ok && tau > L.pullEnd && tau < L.dumpEnd;
    const refilling = p.ok && tau > L.shut && tau < L.fill1;
    const bridging = !p.ok && uo > 0.5;
    // stok: level di bagian lurus turun sebanyak yang masuk kantong (corong tetap penuh: mass flow)
    const lvl = P.cell.h * P.fill0 - (refilled / (m.rho * A)) * 1000;
    const stock = p.vFun * m.rho + (lvl / 1000) * A * m.rho;
    per[k] = {
      q, uo, lo, mass, cham, flowing, refilling, bridging, lvl, stock,
      hCham: Math.min(p.hc, (cham / m.rho / ab) * 1000),
      hFill: (mass / m.rho / ci) * 1000,
      W: flowing ? p.Wc : 0,
      Wr: refilling ? p.W : 0,
      pos: q > 0.5 ? 'TUANG' : q > 0.02 ? 'bergerak' : 'ISI',
    };
  }
  return {tau, z, parked: z < 0.5, per};
}

/** Cara lama vs baru, per batch. */
export function compare(G, C) {
  const scoops = KEYS.map((k) => Math.ceil(P.mat[k].target / ((P.scoopL / 1000) * P.mat[k].rho)));
  const tOld = (scoops[0] + scoops[1]) * P.scoopS;
  const tNew = C.done; // dolly masuk sampai kedua tuas kembali ke ISI
  return {scoops, tOld, tNew};
}

// cek tangan (jalan dengan `node model.js`)
if (typeof process !== 'undefined' && /model\.m?js$/.test(process.argv?.[1] || '')) {
  const G = geo();
  const C = cycle(G);
  const t = G.per.tic;
  const ab = P.cham.a * P.cham.b;
  // isi kantong = dosis: a·b·hc − rongga = target/ρ
  const vMat = ab * t.hc - voidVol(P.cham.a, P.cham.b, t.B, P.mat.tic.phi);
  console.assert(Math.abs(vMat * 1e-9 * P.mat.tic.rho - 15) < 1e-9, 'kantong ti-coat = 15 kg', vMat);
  console.assert(t.ok && t.bMin > 120 && t.bMin < 150, 'B_min ti-coat ≈ 135 mm', t.bMin);
  console.assert(!geo({kok: 120, tic: 110}).per.tic.ok, 'B 110 < B_min harus bridging');
  console.assert(Math.abs(state(C.done, G, C).per.tic.mass - 15) < 1e-6, 'bak ti-coat dapat tepat 15 kg');
  console.assert(Math.abs(state(C.dur - 0.01, G, C).per.kok.cham - 5) < 1e-6, 'kantong kokuen penuh lagi sebelum batch berikutnya');
  // interlock: dua pintu tidak pernah terbuka bersamaan
  for (let q = 0; q <= 1; q += 0.01) {
    const g = gates(q);
    console.assert(!(g.uo > 0 && g.lo > 0), 'interlock bocor di q', q);
  }
  console.log({boxTop: G.boxTop, gateY: G.gateY, kok: G.per.kok, tic: t, cycle: C, cmp: compare(G, C)});
}
