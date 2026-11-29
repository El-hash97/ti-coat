// Hopper KOKUEN | TI-COAT sebagai halaman live. Satu input: waktu siklus τ. Lebar lubang B per material bisa digeser;
// B < B_min → bridging. Dibiarkan diam, halaman menjalankan auto tour dengan kursor; klik/drag/scroll/tombol
// mengambil alih, 25 s tanpa input mengembalikan tour.
import {compare, cycle, geo, KEYS, P, state} from './model.js';
import {createStage} from './scene.js';

const W = 1600;
const H = 900;
const IDLE = 25;
const D2R = Math.PI / 180;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const sm = (x) => {
  const k = clamp(x, 0, 1);
  return k * k * (3 - 2 * k);
};
const wrap = (d) => ((((d + 180) % 360) + 360) % 360) - 180;
const f = (n, d = 0) => Number(n).toFixed(d);
const RANGE = {kok: [40, 220], tic: [60, 260]};
const DEF = {kok: P.mat.kok.B, tic: P.mat.tic.B};
const LINE = {kok: '#2c2d31', tic: '#b39a62'};

// kamera (m, derajat)
const VIEWS = {
  hero: {label: 'Hero', tx: 0, ty: 0.9, tz: 0.25, az: 32, el: 13, d: 6.3},
  depan: {label: 'Depan', tx: 0, ty: 0.9, tz: 0, az: 0, el: 3, d: 6.0},
  samping: {label: 'Samping', tx: 0, ty: 0.9, tz: 0.45, az: 90, el: 6, d: 6.4},
  atas: {label: 'Atas', tx: 0, ty: 0.7, tz: 0.35, az: 0, el: 68, d: 6.0},
  corong: {label: 'Corong ti-coat', tx: 0.17, ty: 1.2, tz: 0, az: 14, el: 7, d: 3.5},
  dolly: {label: 'Dolly', tx: 0, ty: 0.75, tz: 0.25, az: -36, el: 24, d: 4.2},
};
const VKEYS = Object.keys(VIEWS);

const html = `
<svg id="leads" width="${W}" height="${H}"></svg>
<div id="labels"></div>
<div class="hd">
  <div class="t1">HOPPER KOKUEN + TI-COAT <span>· TUANG LANGSUNG KE BAK DI DOLLY</span></div>
  <div class="t2">Satu input: waktu siklus τ (dolly masuk → buka pintu → tuang → tutup → keluar). Semua angka di layar dari model(τ, B).</div>
</div>
<section class="pn left">
  <div class="h">MODEL · τ = <b id="sv"></b></div>
  <div class="big"><span id="rd"></span><small> kg di bak</small></div>
  <div class="st" id="st"></div>
  <div class="rows" id="rows"></div>
  <div class="ctl"><button class="bt" id="play"></button><div class="sl" id="sl-t"><div class="tr"><div class="fl"></div></div><div class="kn"></div></div></div>
  <div class="h h2">LEBAR LUBANG B (mm)</div>
  <div class="bsl"><div class="gt"><span>KOKUEN <small id="bs-kok"></small></span><b id="bv-kok"></b></div><div class="sl" id="sl-kok"><div class="tr"><div class="fl"></div></div><div class="mn" id="mn-kok"></div><div class="kn"></div></div></div>
  <div class="bsl"><div class="gt"><span>TI-COAT <small id="bs-tic"></small></span><b id="bv-tic"></b></div><div class="sl" id="sl-tic"><div class="tr"><div class="fl"></div></div><div class="mn" id="mn-tic"></div><div class="kn"></div></div></div>
  <div class="h h2">MASSA DI BAK (kg) vs WAKTU SIKLUS (s)</div>
  <svg class="chart" id="ch" viewBox="0 0 280 84"></svg>
</section>
<section class="pn right">
  <div class="tabs"><button class="bt on" id="tab-why">Deskripsi</button><button class="bt" id="tab-sch">Skema</button></div>
  <div id="pg-why"></div>
  <div id="pg-sch" hidden>
    <div class="h">SKEMA 2D · TAMPAK DEPAN · dari model(τ, B) · mm</div>
    <svg id="sch" class="sch" viewBox="-720 -60 1440 1900"></svg>
    <div class="note" id="sch-n"></div>
  </div>
</section>
<div class="ft">
  <div class="grp">${VKEYS.map((k, i) => `<button class="bt" id="v-${k}"><i>${i + 1}</i>${VIEWS[k].label}</button>`).join('')}</div>
  <div class="grp"><button class="bt" id="cut"><i>C</i>Potong</button><button class="bt on" id="lab"><i>L</i>Label</button></div>
  <button class="bt tour on" id="tour"><i></i>AUTO TOUR</button>
</div>
<div class="src"><b>E</b> = estimasi dari foto · <b>A</b> = asumsi (ρb, σc, C, sekop): ganti di P (model.js) · drag = putar · scroll = zoom · spasi = pause · H = sembunyikan panel</div>
<svg id="cur" width="22" height="26" viewBox="0 0 22 26"><path d="M3 2 L3 21 L8 16.5 L11.5 24 L14.5 22.6 L11 15.4 L17.5 15.2 Z" fill="#1d1c1a" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>
<div id="ring"></div>`;

const CSS = `
#app{overflow:hidden}
#leads line{stroke:#1d1c1a;stroke-width:1}
#leads circle{fill:var(--acc);stroke:#fff;stroke-width:1.5}
.lb.acc{color:#fff;background:var(--acc);border-color:var(--acc)}
.lb small{font-weight:400;color:var(--dim);margin-left:6px}
.lb.acc small{color:#fff;opacity:.85}
.bsl{margin-top:8px}
.bsl .gt b{font:700 13px 'JetBrains Mono',monospace;font-variant-numeric:tabular-nums}
.bsl .gt b.bad{color:var(--acc)}
.bsl .sl{flex:none;width:100%}
.sl .mn{position:absolute;top:4px;width:2px;height:18px;margin-left:-1px;background:var(--acc);opacity:.8}
#ring{opacity:0}
.tour{margin-left:auto}
.pn.right,.pn.right *{letter-spacing:0}
.pn.right .h,.pn.right .rch{letter-spacing:1px}
.cmp td,.cmp th{font-size:10.5px}
#sch{height:452px}
.sch .fl0{fill:#e2e0da}
.sch .stl{fill:#5b6068}
.sch .sht{fill:#dfe2e5;stroke:#6c685f;stroke-width:1.2}
.sch .dl{fill:#4a4f57}
.sch .bk{fill:#f3f2ec;stroke:#6c685f;stroke-width:1.2}
.sch .rl{fill:#e0b021}
.sch .dim{stroke:#6c685f;stroke-width:1;fill:none}
.sch .bm{fill:none;stroke:var(--acc);stroke-width:1.5;stroke-dasharray:5 4}
.sch .gc{fill:#9aa0a7}
.sch .go{fill:var(--acc)}
.sch .arc{fill:none;stroke:var(--acc);stroke-width:4}
.sch text{font:500 34px 'JetBrains Mono',monospace;fill:var(--dim);text-anchor:middle;letter-spacing:0}
.sch text.b{font-weight:700;fill:var(--ink)}
.sch text.o{fill:var(--acc);font-weight:700}
.sch text.l{text-anchor:start}
.sch text.r{text-anchor:end}
`;

function run() {
  const style = document.createElement('style');
  style.textContent = CSS;
  document.head.appendChild(style);
  const app = document.getElementById('app');
  const canvas = document.createElement('canvas');
  canvas.id = 'gl';
  app.appendChild(canvas);
  app.insertAdjacentHTML('beforeend', html);
  const $ = (id) => document.getElementById(id);
  const st = createStage(canvas);

  // ------------------------------------------------------------ skala ke jendela + tier kualitas
  const TIERS = [{shadow: 2048, pr: 2}, {shadow: 1024, pr: 1.25}, {shadow: 512, pr: 1}];
  let tier = matchMedia('(pointer: coarse)').matches ? 2 : 0;
  let scale = 1;
  const fit = () => {
    scale = Math.min(innerWidth / W, innerHeight / H);
    app.style.transform = `translate(${(innerWidth - W * scale) / 2}px, ${(innerHeight - H * scale) / 2}px) scale(${scale})`;
    st.resize(W, H, clamp((devicePixelRatio || 1) * scale, 0.75, TIERS[tier].pr));
  };
  const applyTier = () => {
    st.setQuality(TIERS[tier].shadow);
    fit();
  };
  applyTier();
  addEventListener('resize', fit);
  const toStage = (cx, cy) => {
    const r = app.getBoundingClientRect();
    return [(cx - r.left) / scale, (cy - r.top) / scale];
  };
  const centre = (el) => {
    const r = el.getBoundingClientRect();
    return toStage(r.left + r.width / 2, r.top + r.height / 2);
  };

  // ------------------------------------------------------------ state
  let B = {...DEF};
  let G = geo(B);
  let C = cycle(G);
  let CMP = compare(G, C);
  st.build(G);
  let T = 0;
  let tau = 0;
  let paused = false;
  let view = 'hero';
  let cutOn = false;
  let cutT = -9;
  let labOn = true;
  let labT = -9;
  const off = {az: 0, el: 0, k: 1};
  const cam = {...VIEWS.hero, sx: -40, sy: -18};

  // ------------------------------------------------------------ slider
  const slider = (el, get, set) => {
    const draw = () => {
      const k = clamp(get(), 0, 1);
      el.querySelector('.fl').style.width = `${k * 100}%`;
      el.querySelector('.kn').style.left = `${k * 100}%`;
    };
    el.addEventListener('pointerdown', (e) => {
      el.setPointerCapture(e.pointerId);
      const move = (ev) => {
        const r = el.getBoundingClientRect();
        set(clamp((ev.clientX - r.left) / r.width, 0, 1));
      };
      const up = () => {
        el.removeEventListener('pointermove', move);
        el.removeEventListener('pointerup', up);
      };
      el.addEventListener('pointermove', move);
      el.addEventListener('pointerup', up);
      move(e);
    });
    return draw;
  };
  const drawT = slider($('sl-t'), () => tau / C.dur, (k) => {
    tau = k * C.dur;
    paused = true;
  });
  const bK = (k) => (B[k] - RANGE[k][0]) / (RANGE[k][1] - RANGE[k][0]);
  const drawB = {};
  const setB = (k, v) => {
    v = Math.round(v / 5) * 5;
    if (B[k] === v) return;
    B = {...B, [k]: v};
    G = geo(B);
    C = cycle(G);
    CMP = compare(G, C);
    st.build(G);
    tau = 0; // batch baru dengan lubang baru
    refresh();
  };
  for (const k of KEYS) drawB[k] = slider($(`sl-${k}`), () => bK(k), (x) => setB(k, RANGE[k][0] + x * (RANGE[k][1] - RANGE[k][0])));

  // ------------------------------------------------------------ teks yang ikut G (bukan τ)
  const chart = $('ch');
  const cX = (t) => 22 + (t / C.dur) * 252;
  const cY = (m) => 74 - (m / 16) * 66;
  const refresh = () => {
    const kk = G.per.kok;
    const tt = G.per.tic;
    for (const k of KEYS) {
      const p = G.per[k];
      $(`bv-${k}`).textContent = `${p.B} mm`;
      $(`bv-${k}`).className = p.ok ? '' : 'bad';
      $(`bs-${k}`).textContent = ` B_min ${f(p.bMin)} · SF ${f(p.sf, 2)}`;
      $(`mn-${k}`).style.left = `${clamp((p.bMin - RANGE[k][0]) / (RANGE[k][1] - RANGE[k][0]), 0, 1) * 100}%`;
      drawB[k]();
    }
    // grafik massa vs τ untuk satu siklus
    let s = '';
    for (const m of [0, 5, 10, 15]) s += `<line class="axg" x1="22" x2="274" y1="${cY(m)}" y2="${cY(m)}"/><text class="axt r" x="18" y="${cY(m) + 3}">${m}</text>`;
    for (let t = 0; t <= C.dur; t += 5) s += `<text class="axt" x="${cX(t)}" y="83">${t}</text>`;
    for (const k of KEYS) {
      let d = '';
      for (let i = 0; i <= 120; i++) {
        const t = (i / 120) * C.dur;
        d += `${i ? 'L' : 'M'}${f(cX(t), 1)},${f(cY(state(t, G, C).per[k].mass), 1)}`;
      }
      s += `<path d="${d}" fill="none" stroke="${LINE[k]}" stroke-width="2"/>`;
    }
    s += `<line id="ch-m" class="mk" y1="6" y2="74"/>` + KEYS.map((k) => `<circle id="ch-${k}" class="dot" r="3"/>`).join('');
    s += `<text class="axt l" x="26" y="12" style="fill:${LINE.tic}">ti-coat</text><text class="axt l" x="70" y="12" style="fill:${LINE.kok}">kokuen</text>`;
    chart.innerHTML = s;
    // deskripsi
    const pct = (1 - CMP.tNew / CMP.tOld) * 100;
    $('pg-why').innerHTML = `
      <div class="rc bad"><div class="rch">ROOT CAUSE · CARA LAMA (SEKOP)</div><ol>
        <li>Material di ember dalam box; diambil <b>sekop</b> sambil membungkuk ke dasar ember.</li>
        <li>Ti-coat padat/menggumpal: <b>ditusuk rod</b> dulu baru bisa disekop.</li>
        <li>1 batch (${P.mat.kok.target} + ${P.mat.tic.target} kg) = ${CMP.scoops[0]} + ${CMP.scoops[1]} sekop × ${P.scoopS} s ≈ <b>${f(CMP.tOld)} s</b> (A: sekop ${P.scoopL} L).</li>
        <li>Sekop menyeberang box → bak di dolly: <b>tercecer & debu</b>.</li></ol></div>
      <div class="rc good"><div class="rch">PENANGGULANGAN · HOPPER 2 RUANG</div><ol>
        <li>Seperti box carbon: <b>KOKUEN | TI-COAT</b>, dasar corong, pintu geser bawah. Material turun sendiri.</li>
        <li>Pitch outlet <b>${f(G.pitch)} mm</b> = pitch bak di dolly: sekali parkir, 2 bak terisi bersamaan.</li>
        <li>Ti-coat padat → lubang <b>${tt.B}×${tt.B}</b>, dinding ${f(tt.angD)}°: B_min ${f(tt.bMin)} mm, SF ${f(tt.sf, 2)}.</li>
        <li>Kokuen ${kk.B}×${kk.B}, dinding ${f(kk.angD)}°: B_min ${f(kk.bMin)} mm, SF ${f(kk.sf, 2)}.</li>
        <li>Rangka bawah jadi dok dolly: pemandu + stopper dilas ke kaki, bak tepat di bawah outlet (±${P.tol} mm).</li>
        <li>1 batch <b>${f(CMP.tNew, 1)} s</b> vs ${f(CMP.tOld)} s (<b>−${f(pct)} %</b>).</li></ol></div>
      <div class="h h2">PERBANDINGAN PER BATCH</div>
      <div class="cmp"><table><tr><th></th><th>Sekop (lama)</th><th>Hopper (baru)</th></tr>
        <tr><td>Waktu isi</td><td class="o">${f(CMP.tOld)} s</td><td>${f(CMP.tNew, 1)} s</td></tr>
        <tr><td>Gerakan</td><td class="o">${CMP.scoops[0] + CMP.scoops[1]}× sekop</td><td>2× pintu</td></tr>
        <tr><td>Postur</td><td class="o">membungkuk</td><td>berdiri</td></tr>
        <tr><td>Tumpahan</td><td class="o">tiap sekop</td><td>jatuh ${P.drop} mm</td></tr>
        <tr><td>Ti-coat gumpal</td><td class="o">ditusuk rod</td><td>${tt.ok ? 'lubang ≥ B_min' : '<b style="color:var(--acc)">bridging</b>'}</td></tr></table></div>
      <div class="h h2">CEK TANGAN</div>
      <div class="chk">B_min = H·σc/(ρb·g) = ${f(tt.H, 2)}×${P.mat.tic.sc}/(${P.mat.tic.rho}×9.81) = ${f(tt.bMin / 1000, 3)} m<br>
        W = C·ρb·√g·B^2.5 = ${P.cEff}×${P.mat.tic.rho}×3.13×${f(tt.B / 1000, 3)}^2.5 = ${tt.ok ? `${f(tt.W, 2)} kg/s → ${P.mat.tic.target} kg / ${f(tt.tPour, 1)} s` : '0 (bridging)'}<br>
        Kapasitas: kokuen ${f(kk.cap)} kg · ti-coat ${f(tt.cap)} kg (${f(tt.cap / P.mat.tic.target)} batch)</div>
      <div class="warn">Bibir atas ${f(G.boxTop)} mm → isi ulang dari tangga 1 step. Angka <b>A</b> wajib diukur: uji tuang 1×, ubah P.cEff.</div>`;
    $('sch-n').textContent = `Garis putus oranye = B_min, lebar minimum supaya material tidak menggantung (Jenike). Ti-coat σc ${P.mat.tic.sc} Pa vs kokuen ${P.mat.kok.sc} Pa: ${f(P.mat.tic.sc / P.mat.kok.sc)}× lebih kohesif → lubang lebih lebar.`;
  };
  refresh();

  // ------------------------------------------------------------ skema 2D (tampak depan, mm, y ke atas)
  const sch = $('sch');
  const Y = (y) => 1800 - y;
  const drawSch = (S) => {
    const {cell, legX, tube, dolly: D, crate: CR} = P;
    const Wb = 2 * cell.w + 3 * P.wall;
    let s = `<rect class="fl0" x="-720" y="${Y(0)}" width="1440" height="40"/>`;
    // box di dalam rangka: kaki sampai bibir atas, cincin di atas dan di dasar box
    s += `<rect class="sht" x="${-Wb / 2}" y="${Y(G.boxTop)}" width="${Wb}" height="${cell.h}"/>`;
    for (const sx of [-1, 1]) s += `<rect class="stl" x="${sx * legX - tube / 2}" y="${Y(G.boxTop)}" width="${tube}" height="${G.boxTop}"/>`;
    for (const y of [G.boxTop, G.boxBot]) s += `<rect class="stl" x="${-legX - tube / 2}" y="${Y(y)}" width="${2 * legX + tube}" height="${tube}"/>`;
    // dolly + bak (pudar saat belum parkir)
    s += `<g opacity="${S.parked ? 1 : 0.35}"><rect class="dl" x="${-D.L / 2}" y="${Y(D.deck)}" width="${D.L}" height="24"/><rect class="dl" x="${-D.L / 2}" y="${Y(D.lower)}" width="${D.L}" height="14"/>`;
    for (const sx of [-1, 1]) s += `<rect class="dl" x="${sx * (D.L / 2 - 15) - 15}" y="${Y(D.deck)}" width="30" height="${D.deck - 2 * D.wheelR}"/><circle class="dl" cx="${sx * D.cx}" cy="${Y(D.wheelR)}" r="${D.wheelR}"/>`;
    for (const sx of [-1, 1]) s += `<rect class="dl" x="${sx * 180 - 13}" y="${Y(D.deck + 315)}" width="26" height="330"/>`;
    s += `<rect class="dl" x="-193" y="${Y(D.deck + 328)}" width="386" height="26"/>`;
    for (const k of KEYS) {
      const p = G.per[k];
      s += `<rect class="bk" x="${p.x - CR.w / 2}" y="${Y(D.deck + CR.h)}" width="${CR.w}" height="${CR.h}"/>`;
      const hF = S.per[k].hFill;
      if (hF > 0.3) s += `<rect fill="${P.mat[k].col}" x="${p.x - CR.w / 2 + CR.t}" y="${Y(D.deck + CR.t + hF)}" width="${CR.w - 2 * CR.t}" height="${hF}"/>`;
    }
    s += `</g>`;
    // pemandu dolly di rangka bawah, setinggi rangka deck
    const gIn = D.L / 2 + P.tol;
    for (const sx of [-1, 1]) s += `<rect class="rl" x="${sx > 0 ? gIn : -legX + tube / 2}" y="${Y(D.deck + 5)}" width="${legX - tube / 2 - gIn}" height="40"/>`;
    for (const k of KEYS) {
      const p = G.per[k];
      const s0 = S.per[k];
      const c = P.mat[k].col;
      const x = p.x;
      // stok: bagian lurus + corong, atau lengkung bridging
      const hw = cell.w / 2 - 3;
      const ya = G.funnelBot + 0.22 * G.hf;
      const sp = p.B / 2 + (cell.w / 2 - p.B / 2) * 0.22;
      let poly = `M${x - hw},${Y(G.boxBot + s0.lvl)} L${x + hw},${Y(G.boxBot + s0.lvl)} L${x + hw},${Y(G.boxBot)}`;
      if (s0.bridging) poly += ` L${x + sp},${Y(ya)} Q${x},${Y(ya + sp * 0.9)} ${x - sp},${Y(ya)}`;
      else poly += ` L${x + p.B / 2},${Y(G.funnelBot)} L${x + p.B / 2},${Y(G.gateY)} L${x - p.B / 2},${Y(G.gateY)} L${x - p.B / 2},${Y(G.funnelBot)}`;
      s += `<path fill="${c}" d="${poly} L${x - hw},${Y(G.boxBot)} Z"/>`;
      s += `<path class="dim" style="stroke-width:2" d="M${x - cell.w / 2},${Y(G.boxBot)} L${x - p.B / 2},${Y(G.funnelBot)} L${x - p.B / 2},${Y(G.gateY)} M${x + cell.w / 2},${Y(G.boxBot)} L${x + p.B / 2},${Y(G.funnelBot)} L${x + p.B / 2},${Y(G.gateY)}"/>`;
      if (s0.bridging) s += `<path class="arc" d="M${x + sp},${Y(ya)} Q${x},${Y(ya + sp * 0.9)} ${x - sp},${Y(ya)}"/><text class="o" x="${x}" y="${Y(ya + sp * 0.9 + 30)}">BRIDGING</text>`;
      s += `<rect class="${s0.gate > 0.02 ? 'go' : 'gc'}" x="${x - p.B / 2 - 20}" y="${Y(G.gateY)}" width="${p.B + 40}" height="12"/>`;
      if (s0.flowing && S.parked) {
        const yb = D.deck + CR.t + s0.hFill;
        s += `<rect fill="${c}" opacity="0.85" x="${x - p.B * 0.31}" y="${Y(G.gateY - 12)}" width="${p.B * 0.62}" height="${G.gateY - 12 - yb}"/>`;
      }
      s += `<rect class="bm" x="${x - p.bMin / 2}" y="${Y(G.funnelBot + 25)}" width="${p.bMin}" height="${25 + P.spout}"/>`;
      s += `<text class="b" x="${x}" y="${Y(G.boxTop - 70)}">${P.mat[k].name}</text>`;
      s += `<text x="${x}" y="${Y(G.boxTop - 115)}">${f(s0.stock)} kg</text>`;
      s += `<text class="${p.ok ? 'b' : 'o'}" x="${x}" y="${Y(G.gateY - 60)}">B ${p.B}</text>`;
      s += `<text x="${x + (k === 'kok' ? -1 : 1) * 150}" y="${Y(G.funnelBot + G.hf * 0.45)}">${f(p.angD)}°</text>`;
    }
    for (const [y, n] of [[G.boxTop, 'atas'], [G.boxBot, 'corong'], [G.gateY, 'pintu'], [P.dolly.deck + P.crate.h, 'bak']])
      s += `<line class="dim" x1="-700" x2="-610" y1="${Y(y)}" y2="${Y(y)}"/><text class="l" x="-700" y="${Y(y) - 10}">${f(y)}</text><text class="l" x="-700" y="${Y(y) + 34}" style="font-size:26px">${n}</text>`;
    s += `<text class="r" x="700" y="${Y(0) + 32}">pitch outlet = pitch bak ${f(G.pitch)}</text>`;
    sch.innerHTML = s;
  };

  // ------------------------------------------------------------ label 3D dengan garis penunjuk (titik dunia mm)
  const gateTxt = (S, k) => (S.per[k].bridging ? 'terbuka · macet' : S.per[k].flowing ? `${f(S.per[k].W, 2)} kg/s` : S.per[k].gate > 0.02 ? 'bergerak' : 'tertutup');
  const LB = {
    kok: {at: () => [G.per.kok.x - 120, G.boxTop - 40, P.cell.d / 2], off: [-90, -60], tx: (S) => `KOKUEN <small>stok ${f(S.per.kok.stock)} / ${f(G.per.kok.cap)} kg</small>`},
    tic: {at: () => [G.per.tic.x + 120, G.boxTop - 40, P.cell.d / 2], off: [150, -70], tx: (S) => `TI-COAT <small>stok ${f(S.per.tic.stock)} / ${f(G.per.tic.cap)} kg</small>`},
    gk: {at: () => [G.per.kok.x - G.per.kok.B / 2, G.gateY - 6, G.per.kok.B / 2], off: [-70, 95], tx: (S) => `Pintu kokuen ${G.per.kok.B}×${G.per.kok.B} <small>${gateTxt(S, 'kok')}</small>`, acc: (S) => S.per.kok.flowing},
    gt: {at: () => [G.per.tic.x + G.per.tic.B / 2, G.gateY - 6, G.per.tic.B / 2], off: [170, 20], tx: (S) => `Pintu ti-coat ${G.per.tic.B}×${G.per.tic.B} <small>${gateTxt(S, 'tic')}</small>`, acc: (S) => S.per.tic.flowing || S.per.tic.bridging},
    fn: {at: () => [G.per.tic.x + P.cell.w / 2 - 40, G.funnelBot + G.hf * 0.5, P.cell.d / 2 - 40], off: [190, -30], tx: () => `Corong ${f(G.per.tic.angD)}° <small>B_min ${f(G.per.tic.bMin)} mm</small>`},
    ck: {at: (S) => [G.per.kok.x - P.crate.w / 2, P.dolly.deck + P.crate.h, S.z + P.crate.d / 2], off: [-60, 130], tx: (S) => `Bak kokuen <small>${f(S.per.kok.mass, 2)} / ${P.mat.kok.target} kg</small>`},
    ct: {at: (S) => [G.per.tic.x + P.crate.w / 2, P.dolly.deck + P.crate.h, S.z + P.crate.d / 2], off: [150, 80], tx: (S) => `Bak ti-coat <small>${f(S.per.tic.mass, 2)} / ${P.mat.tic.target} kg</small>`},
    rl: {at: () => [P.dolly.L / 2 + P.tol + 10, P.dolly.deck - 15, 300], off: [120, 150], tx: (S) => `Pemandu + stopper di rangka <small>${S.parked ? 'dolly terkunci' : `${f(S.z)} mm lagi`}</small>`},
    br: {at: () => [G.per.tic.x, G.funnelBot + 0.3 * G.hf, 0], off: [-60, -170], tx: () => `BRIDGING <small>B ${G.per.tic.B} &lt; B_min ${f(G.per.tic.bMin)} mm</small>`, acc: () => true, show: (S) => S.per.tic.bridging},
  };
  const labRoot = $('labels');
  const leads = $('leads');
  for (const k of Object.keys(LB)) {
    const d = document.createElement('div');
    d.className = 'lb';
    labRoot.appendChild(d);
    LB[k].el = d;
    leads.insertAdjacentHTML('beforeend', `<line id="ld-${k}"/><circle id="lc-${k}" r="3"/>`);
    LB[k].ln = $(`ld-${k}`);
    LB[k].dot = $(`lc-${k}`);
    LB[k].last = '';
  }
  const drawLabels = (S, a) => {
    for (const k of Object.keys(LB)) {
      const L = LB[k];
      const show = L.show ? L.show(S) : true;
      const p = show && a > 0.01 ? st.project(...L.at(S)) : null;
      const vis = p ? a : 0;
      L.el.style.opacity = vis;
      L.ln.style.opacity = vis * 0.55;
      L.dot.style.opacity = vis;
      if (!p) continue;
      const tx = L.tx(S);
      if (tx !== L.last) {
        L.el.innerHTML = tx;
        L.last = tx;
        L.w = L.el.offsetWidth;
      }
      L.el.classList.toggle('acc', !!L.acc?.(S));
      const [dx, dy] = L.off;
      // tetap di ruang kosong antara panel kiri (330) dan kanan (1210)
      const x = dx < 0 ? clamp(p[0] + dx, 345 + L.w, 1195) : clamp(p[0] + dx, 345, 1195 - L.w);
      const y = clamp(p[1] + dy, 108, 805);
      L.el.style.transform = `translate(${x}px, ${y}px) translate(${dx < 0 ? '-100%' : '0'}, -50%)`;
      L.ln.setAttribute('x1', p[0]);
      L.ln.setAttribute('y1', p[1]);
      L.ln.setAttribute('x2', x);
      L.ln.setAttribute('y2', y);
      L.dot.setAttribute('cx', p[0]);
      L.dot.setAttribute('cy', p[1]);
    }
  };

  // ------------------------------------------------------------ tombol
  const setView = (v) => {
    view = v;
    Object.assign(off, {az: 0, el: 0, k: 1});
  };
  for (const v of VKEYS) $(`v-${v}`).addEventListener('click', () => setView(v));
  $('cut').addEventListener('click', () => {
    cutOn = !cutOn;
    cutT = T;
  });
  $('lab').addEventListener('click', () => {
    labOn = !labOn;
    labT = T;
  });
  $('play').addEventListener('click', () => (paused = !paused));
  const tab = (w) => {
    $('pg-why').hidden = w !== 'why';
    $('pg-sch').hidden = w !== 'sch';
    $('tab-why').classList.toggle('on', w === 'why');
    $('tab-sch').classList.toggle('on', w === 'sch');
  };
  $('tab-why').addEventListener('click', () => tab('why'));
  $('tab-sch').addEventListener('click', () => tab('sch'));

  // ------------------------------------------------------------ auto tour: klik sungguhan lewat el.click()
  // [detik, id tombol] atau [detik, 'drag', material, nilai akhir, durasi]
  const SCRIPT = [
    [5.2, 'v-corong'],
    [6.4, 'cut'],
    [11.5, 'v-dolly'],
    [16.5, 'cut'],
    [17.5, 'v-hero'],
    [22.5, 'drag', 'tic', 110, 1.6],
    [25.4, 'v-corong'],
    [26.4, 'cut'],
    [36.2, 'drag', 'tic', 200, 1.6],
    [38.6, 'tab-sch'],
    [44.5, 'v-depan'],
    [47.5, 'tab-why'],
    [48.6, 'cut'],
    [49.6, 'v-hero'],
  ];
  const TOUR = 56;
  const AP = {on: true, t0: 0, i: 0, drag: null};
  let lastInput = 0;
  let ring = {t: -9, x: 0, y: 0};
  const startTour = () => {
    for (const k of KEYS) setB(k, DEF[k]);
    tau = 0;
    paused = false;
    setView('hero');
    if (cutOn) cutT = T;
    cutOn = false;
    if (!labOn) labT = T;
    labOn = true;
    tab('why');
    Object.assign(AP, {on: true, t0: T, i: 0, drag: null});
  };
  const takeOver = () => {
    lastInput = T;
    AP.on = false;
    AP.drag = null;
  };
  const tourBtn = $('tour');
  tourBtn.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    lastInput = T;
    if (AP.on) takeOver();
    else startTour();
  });
  addEventListener('pointerdown', (e) => {
    if (e.isTrusted && e.target !== tourBtn) takeOver();
  });
  const knob = (k, v) => {
    const r = $(`sl-${k}`).getBoundingClientRect();
    const x = (v - RANGE[k][0]) / (RANGE[k][1] - RANGE[k][0]);
    return toStage(r.left + x * r.width, r.top + r.height / 2);
  };
  // posisi kursor di akhir langkah e, dan di awal langkah e
  const endOf = (e) => (e[1] === 'drag' ? knob(e[2], e[3]) : centre($(e[1])));
  const startOf = (e) => (e[1] === 'drag' ? knob(e[2], B[e[2]]) : centre($(e[1])));
  const tourCursor = (c) => {
    if (AP.drag) {
      const [x, y] = knob(AP.drag.k, B[AP.drag.k]);
      return {x, y, press: true};
    }
    const n = SCRIPT.findIndex((e) => e[0] > c);
    const prev = n === 0 ? null : SCRIPT[(n < 0 ? SCRIPT.length : n) - 1];
    const p0 = prev ? endOf(prev) : [800, 470];
    if (n < 0) return {x: p0[0], y: p0[1]};
    const next = SCRIPT[n];
    const p1 = startOf(next);
    const k = sm((c - (next[0] - 1.0)) / 0.85);
    return {x: p0[0] + (p1[0] - p0[0]) * k, y: p0[1] + (p1[1] - p0[1]) * k};
  };
  const tourStep = (c) => {
    while (AP.i < SCRIPT.length && SCRIPT[AP.i][0] <= c) {
      const e = SCRIPT[AP.i++];
      if (e[1] === 'drag') AP.drag = {k: e[2], from: B[e[2]], to: e[3], t0: e[0], dur: e[4]};
      else {
        const el = $(e[1]);
        el.click();
        el.classList.add('press');
        setTimeout(() => el.classList.remove('press'), 180);
        const [x, y] = centre(el);
        ring = {t: T, x, y};
      }
    }
    if (AP.drag) {
      const d = AP.drag;
      const k = sm((c - d.t0) / d.dur);
      setB(d.k, d.from + (d.to - d.from) * k);
      if (k >= 1) AP.drag = null;
    }
  };

  // ------------------------------------------------------------ input
  addEventListener('keydown', (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const key = e.key.toLowerCase();
    const v = VKEYS[Number(key) - 1];
    if (v) setView(v);
    else if (key === ' ') paused = !paused;
    else if (key === 'c') $('cut').click();
    else if (key === 'l') $('lab').click();
    else if (key === 'h') app.classList.toggle('bare');
    else return;
    takeOver();
    e.preventDefault();
  });
  let drag = null;
  canvas.addEventListener('pointerdown', (e) => {
    drag = {x: e.clientX, y: e.clientY};
    canvas.setPointerCapture(e.pointerId);
    canvas.classList.add('drag');
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!drag) return;
    off.az -= ((e.clientX - drag.x) / scale) * 0.3;
    off.el = clamp(off.el + ((e.clientY - drag.y) / scale) * 0.2, -20, 70);
    drag = {x: e.clientX, y: e.clientY};
    lastInput = T;
  });
  const endDrag = () => {
    drag = null;
    canvas.classList.remove('drag');
  };
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);
  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      takeOver();
      off.k = clamp(off.k * Math.exp(e.deltaY * 0.0012), 0.35, 2.4);
    },
    {passive: false},
  );

  // ------------------------------------------------------------ frame
  const cur = $('cur');
  const ringEl = $('ring');
  const rows = $('rows');
  const stEl = $('st');
  let last = performance.now();
  const perf = {n: 0, sum: 0, age: 0};
  let frameN = 0;
  const frame = (now) => {
    const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
    last = now;
    T += dt;
    frameN++;
    // turun tier kalau rata-rata frame > 25 ms
    if (tier < TIERS.length - 1 && (perf.age += dt) > 1.5) {
      perf.sum += dt;
      if (++perf.n >= 30) {
        if (perf.sum / perf.n > 0.025) {
          tier++;
          applyTier();
        }
        Object.assign(perf, {n: 0, sum: 0, age: 0});
      }
    }
    let cursor = null;
    if (AP.on) {
      const c = T - AP.t0;
      if (c > TOUR) startTour();
      else {
        tourStep(c);
        cursor = tourCursor(c);
      }
    } else if (T - lastInput > IDLE) startTour();
    if (!paused) tau = (tau + dt) % C.dur;
    const S = state(tau, G, C);

    // kamera menuju view + orbit/zoom pengguna
    const v = VIEWS[view];
    const tgt = {...v, az: v.az + off.az, el: clamp(v.el + off.el, -10, 85), d: v.d * off.k, sx: -40, sy: -18};
    const k = 1 - Math.exp(-dt / 0.35);
    cam.az += wrap(tgt.az - cam.az) * k;
    for (const key of ['tx', 'ty', 'tz', 'el', 'd', 'sx', 'sy']) cam[key] += (tgt[key] - cam[key]) * k;
    const cutK = cutOn ? sm((T - cutT) / 0.7) : 1 - sm((T - cutT) / 0.5);
    st.frame(G, S, {...cam, az: cam.az * D2R, el: cam.el * D2R}, cutK);

    // panel kiri
    $('sv').textContent = `${f(tau, 1)} / ${f(C.dur, 1)} s`;
    $('rd').textContent = f(S.per.kok.mass + S.per.tic.mass, 2);
    const bad = KEYS.filter((x) => !G.per[x].ok);
    const phase = !S.parked && tau < C.outAt ? `Dolly masuk, ${f(S.z)} mm ke stopper.` : tau < C.done ? 'Dolly di stopper, dua pintu dibuka, menuang bersamaan.' : 'Batch selesai, pintu tertutup, dolly keluar.';
    stEl.className = `st${bad.length ? ' bad' : ''}`;
    stEl.innerHTML = bad.length
      ? `<b>BRIDGING</b> · lubang ${bad.map((x) => `${P.mat[x].name} ${G.per[x].B} &lt; B_min ${f(G.per[x].bMin)} mm`).join(', ')}: material menggantung, pintu dibuka tapi tidak keluar.`
      : `<b>OK</b> · lubang ≥ B_min (SF ti-coat ${f(G.per.tic.sf, 2)}, kokuen ${f(G.per.kok.sf, 2)}). ${phase}`;
    if (frameN % 3 === 0) {
      const r = (a, b, acc) => `<div class="r${acc ? ' acc' : ''}"><span>${a}</span><b>${b}</b></div>`;
      rows.innerHTML =
        r('Kokuen di bak', `${f(S.per.kok.mass, 2)} kg · ${f(S.per.kok.hFill)} mm`, S.per.kok.flowing) +
        r('Ti-coat di bak', `${f(S.per.tic.mass, 2)} kg · ${f(S.per.tic.hFill)} mm`, S.per.tic.flowing) +
        r('Laju K | T', `${f(S.per.kok.W, 2)} | ${f(S.per.tic.W, 2)} kg/s`) +
        r('Stok hopper K | T', `${f(S.per.kok.stock)} | ${f(S.per.tic.stock)} kg`) +
        r('Dolly ke stopper', `${f(S.z)} mm`) +
        r('Batch hopper | sekop', `${f(CMP.tNew, 1)} | ${f(CMP.tOld)} s`, true);
      if (!$('pg-sch').hidden) drawSch(S);
    }
    $('play').textContent = paused ? '▶' : '❚❚';
    drawT();
    const m = $('ch-m');
    if (m) {
      const x = cX(tau);
      m.setAttribute('x1', x);
      m.setAttribute('x2', x);
      for (const key of KEYS) {
        const d = $(`ch-${key}`);
        d.setAttribute('cx', x);
        d.setAttribute('cy', cY(S.per[key].mass));
      }
    }
    for (const v2 of VKEYS) $(`v-${v2}`).classList.toggle('on', v2 === view);
    $('cut').classList.toggle('on', cutOn);
    $('lab').classList.toggle('on', labOn);
    if (tourBtn.classList.contains('on') !== AP.on || !tourBtn.dataset.s) {
      tourBtn.classList.toggle('on', AP.on);
      tourBtn.innerHTML = AP.on ? '<i></i>AUTO TOUR · klik untuk ambil alih' : '▶ LANJUT TOUR';
      tourBtn.dataset.s = 1;
    }
    drawLabels(S, labOn ? sm((T - labT) / 0.4) : 1 - sm((T - labT) / 0.3));

    // kursor operator
    if (cursor) {
      cur.style.display = 'block';
      cur.style.transform = `translate(${cursor.x - 3}px, ${cursor.y - 2}px) scale(${cursor.press ? 0.9 : 1})`;
    } else cur.style.display = 'none';
    const rk = Math.max(0, 1 - (T - ring.t) / 0.55);
    ringEl.style.opacity = rk;
    ringEl.style.transform = `translate(${ring.x - 27}px, ${ring.y - 27}px) scale(${0.5 + (1 - rk) * 0.7})`;
    requestAnimationFrame(frame);
  };
  startTour();
  st.renderer.compileAsync(st.scene, st.camera).then(() => requestAnimationFrame(frame));
  window.LIVE = {
    st,
    get G() {
      return G;
    },
    get tau() {
      return tau;
    },
    setTau: (t) => {
      tau = t;
      paused = true;
    },
    setB,
    setView,
    takeOver,
    cut: () => $('cut').click(),
    tab,
  };
}

run();
