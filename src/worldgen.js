// worldgen.js —— 地形生成：地圖固定 800 × 800，種子挑地勢（海島、高原、大江兩岸、巨湖周圍）與所有細節。
// 村子本身（屋舍、田、井、榜、集）照固定的相對位置擺，村民的作息因此不必跟著改；
// 村子四周的山、林、溪、山谷、棄屋、遠處的採集地都跟著種子挪動，再外面的山水整片由地勢決定。
// 同一個種子每次生成同一張圖；改了這裡的規則要把 D.MAP_VER 加一。
// 不碰 DOM，Node 的檢查腳本（scripts/gen-check.mjs）也直接跑這一份。
(function (root) {
  'use strict';
  const U = root.U, D = root.D, T = D.T, TERR = D.TERR;
  const W = D.W, H = D.H, N = W * H;
  const TYPES = ['island', 'plateau', 'river', 'lake'];
  const LEGACY_SEED = 1016;   // 舊存檔沒有種子，就用這一個
  const typeOf = (seed) => TYPES[U.hash2(seed >>> 0, 41, 2026) % TYPES.length];
  const FAR_R = 55, RV = 18, RING = 5.5;   // 山谷：谷的半徑、外圍山的厚度

  // 村子：相對村心的屋舍（左上角、寬高含牆、門在哪一面、門離角落幾格）
  const KIT = {
    home: { x: -13, y: -7, w: 5, h: 4, door: 'S', off: 2 },
    ahe: { x: -23, y: -20, w: 6, h: 4, door: 'E', off: 1 },
    herb: { x: -7, y: -19, w: 6, h: 5, door: 'S', off: 3 },
    tea: { x: 7, y: -11, w: 7, h: 5, door: 'W', off: 2 },
    wood: { x: 7, y: 7, w: 6, h: 5, door: 'N', off: 2 },
    inn: { x: -7, y: 14, w: 7, h: 5, door: 'E', off: 2 },
    fish: { x: 35, y: 6, w: 5, h: 4, door: 'W', off: 1 },
    nova: { x: -17, y: 6, w: 5, h: 4, door: 'N', off: 2 }
  };
  const RUIN_KIT = { ruinW: { w: 5, h: 4, door: 'S', off: 2 }, ruinN: { w: 5, h: 4, door: 'S', off: 2 }, ruinS: { w: 5, h: 4, door: 'E', off: 1 } };
  // 蘆灣村：相對山谷中心
  const VALLEY_KIT = {
    ghead: { x: -8, y: -8, w: 6, h: 4, door: 'S', off: 2 },
    hunter: { x: 4, y: 1, w: 5, h: 4, door: 'W', off: 1 },
    weave: { x: -8, y: 3, w: 6, h: 4, door: 'N', off: 2 }
  };
  const FIELD_KIT = [{ id: 'f1', x: -33, y: -25, r: 5.4 }, { id: 'f2', x: -20, y: -31, r: 4.6 }, { id: 'f3', x: -31, y: -9, r: 4.8 }, { id: 'f4', x: -25, y: 4, r: 4.2 }];
  const F5 = { id: 'f5', x: 7, y: -7, r: 2.8, region: 'lu' };

  const I = (x, y) => y * W + x;
  const inb = (x, y) => x >= 0 && y >= 0 && x < W && y < H;
  const disc = (cx, cy, r, fn) => {
    for (let y = Math.max(0, Math.floor(cy - r - 1)); y <= Math.min(H - 1, Math.ceil(cy + r + 1)); y++)
      for (let x = Math.max(0, Math.floor(cx - r - 1)); x <= Math.min(W - 1, Math.ceil(cx + r + 1)); x++) {
        const d = Math.hypot(x - cx, y - cy);
        if (d <= r) fn(x, y, I(x, y), d);
      }
  };
  // 多源廣度搜尋（四方向）：從 isSrc 的格子出發，只走 isIn 的格子；走不到是 32767
  const bfs = (isSrc, isIn) => {
    const dist = new Int16Array(N).fill(32767), q = new Int32Array(N);
    let qt = 0;
    for (let i = 0; i < N; i++) if (isSrc(i)) { dist[i] = 0; q[qt++] = i; }
    for (let h = 0; h < qt; h++) {
      const c = q[h], nd = dist[c] + 1, cx = c % W;
      if (cx > 0 && dist[c - 1] > nd && isIn(c - 1)) { dist[c - 1] = nd; q[qt++] = c - 1; }
      if (cx < W - 1 && dist[c + 1] > nd && isIn(c + 1)) { dist[c + 1] = nd; q[qt++] = c + 1; }
      if (c >= W && dist[c - W] > nd && isIn(c - W)) { dist[c - W] = nd; q[qt++] = c - W; }
      if (c < N - W && dist[c + W] > nd && isIn(c + W)) { dist[c + W] = nd; q[qt++] = c + W; }
    }
    return dist;
  };
  // 連通塊（四方向）：回傳每格屬於哪一塊、各塊大小
  const components = (isIn) => {
    const comp = new Int32Array(N).fill(-1), sizes = [], q = new Int32Array(N);
    for (let s = 0; s < N; s++) {
      if (comp[s] >= 0 || !isIn(s)) continue;
      const id = sizes.length; let qt = 0; q[qt++] = s; comp[s] = id;
      for (let h = 0; h < qt; h++) {
        const c = q[h], cx = c % W;
        for (const n of [cx > 0 ? c - 1 : -1, cx < W - 1 ? c + 1 : -1, c - W, c + W]) if (n >= 0 && n < N && comp[n] < 0 && isIn(n)) { comp[n] = id; q[qt++] = n; }
      }
      sizes.push(qt);
    }
    return { comp, sizes };
  };
  const ridged = (x, y, s, sc) => 1 - Math.abs(U.fbm(x / sc, y / sc, s, 3) * 2 - 1);   // 山脊線附近接近 1

  // ---------- 四種地勢的大輪廓：哪裡是水、村心在哪、山多不多 ----------
  // 每一種都保證：村心南邊四五十格有一片大水（海、江、湖），北邊一百八十格內是陸地。
  function macroIsland(S, rng) {
    const water = new Uint8Array(N).fill(1);
    const C = { x: 400 + (rng() - 0.5) * 70, y: 360 + (rng() - 0.5) * 50 };
    const R0 = 280 + rng() * 26, ph = [rng() * 6.283, rng() * 6.283, rng() * 6.283, rng() * 6.283];
    const rad = (th, x, y) => R0 + 30 * Math.sin(2 * th + ph[0]) + 18 * Math.sin(3 * th + ph[1]) + 11 * Math.sin(5 * th + ph[2]) + 6 * Math.sin(8 * th + ph[3]) + (U.fbm(x / 64, y / 64, S + 11, 3) - 0.5) * 120;
    for (let y = 10; y < H - 10; y++) for (let x = 10; x < W - 10; x++) {
      const dx = x - C.x, dy = (y - C.y) * 1.03, d = Math.hypot(dx, dy);
      if (d > R0 + 130) continue;
      if (d < Math.min(rad(Math.atan2(dy, dx), x, y), 380)) water[I(x, y)] = 0;
    }
    // 村子在南岸：從島心往南偏一點拉一條線，碰到海岸的地方往回退
    const tv = Math.PI / 2 + (rng() - 0.5) * 0.8;
    let Q = null;
    for (let s = 120; s < 420; s++) {
      const x = Math.round(C.x + Math.cos(tv) * s), y = Math.round(C.y + Math.sin(tv) * s);
      if (!inb(x, y)) break;
      if (!water[I(x, y)]) Q = { x, y };
      else if (Q && s > 200) break;
    }
    Q = Q || { x: Math.round(C.x), y: Math.round(C.y + R0) };
    const vc = { x: U.clamp(Math.round(Q.x - 26), 150, 640), y: U.clamp(Math.round(Q.y - 50), 200, 720) };
    // 海灣：避開村子那一段海岸
    const nb = 4 + Math.floor(rng() * 4);
    for (let k = 0; k < nb; k++) {
      const th = rng() * 6.283;
      if (Math.abs(Math.atan2(Math.sin(th - tv), Math.cos(th - tv))) < 0.65) continue;
      let qx = -1, qy = -1;
      for (let s = 100; s < 420; s++) { const x = Math.round(C.x + Math.cos(th) * s), y = Math.round(C.y + Math.sin(th) * s); if (!inb(x, y)) break; if (!water[I(x, y)]) { qx = x; qy = y; } }
      if (qx < 0) continue;
      const r = 9 + rng() * 14;
      disc(qx, qy, r * 1.3, (x, y, i, d) => { if (d < r * (1 + (U.fbm(x / 6, y / 6, S + 13, 2) - 0.5) * 0.4)) water[i] = 1; });
    }
    // 只留最大的一塊陸地；陸上被圍住的水填成陸
    { const { comp, sizes } = components((i) => !water[i]); let best = 0; for (let k = 1; k < sizes.length; k++) if (sizes[k] > sizes[best]) best = k;
      for (let i = 0; i < N; i++) if (!water[i] && comp[i] !== best) water[i] = 1; }
    { const { comp, sizes } = components((i) => !!water[i]); const edge = new Set();
      for (let x = 0; x < W; x++) { edge.add(comp[I(x, 0)]); edge.add(comp[I(x, H - 1)]); } for (let y = 0; y < H; y++) { edge.add(comp[I(0, y)]); edge.add(comp[I(W - 1, y)]); }
      for (let i = 0; i < N; i++) if (water[i] && !edge.has(comp[i]) && sizes[comp[i]] < 6000) water[i] = 0; }
    // 外海的小島（走不到，看得見）
    const ni = 5 + Math.floor(rng() * 6);
    for (let k = 0; k < ni; k++) {
      const th = rng() * 6.283, d = R0 + 50 + rng() * 120, x = C.x + Math.cos(th) * d, y = C.y + Math.sin(th) * d, r = 4 + rng() * 11;
      if (x < 20 || y < 20 || x > W - 20 || y > H - 20 || Math.hypot(x - vc.x, y - vc.y) < 140) continue;
      disc(x, y, r * 1.3, (xx, yy, i, dd) => { if (dd < r * (1 + (U.fbm(xx / 5, yy / 5, S + 14, 2) - 0.5) * 0.6)) water[i] = 0; });
    }
    return { water, vc, rim: false, bumps: [{ x: C.x + (rng() - 0.5) * 120, y: C.y - 40 + (rng() - 0.5) * 80, r: R0 * 0.3, h: 0.7 }] };
  }

  function macroRiver(S, rng) {
    const water = new Uint8Array(N);
    const vc = { x: Math.round(220 + rng() * 360), y: Math.round(230 + rng() * 160) };
    const tilt = (rng() - 0.5) * 0.45, A1 = 22 + rng() * 34, L1 = 100 + rng() * 90, p1 = rng() * 6.28, A2 = 8 + rng() * 14, L2 = 40 + rng() * 30, p2 = rng() * 6.28;
    const hwOf = (x) => 11 + 12 * U.fbm(x / 150, 7.7, S + 5, 3);
    const raw = (x) => A1 * Math.sin(x / L1 + p1) + A2 * Math.sin(x / L2 + p2) + (x - vc.x) * tilt;
    const xr = vc.x + 26, base = vc.y + 50 + hwOf(xr) - raw(xr);
    const cy = new Float32Array(W), hw = new Float32Array(W);
    for (let x = 0; x < W; x++) {
      hw[x] = hwOf(x);
      let y = base + raw(x);
      // 村子這一段（村心西 150 格到東 190 格）：北岸不能高過村心南 42 格
      const out = Math.max(vc.x - 150 - x, x - (vc.x + 190), 0), wgt = 1 - U.smoothstep(0, 70, out), minY = vc.y + 42 + hw[x];
      if (y < minY) y = U.lerp(y, minY, wgt);
      cy[x] = U.clamp(y, 60, H - 60);
    }
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const d = Math.abs(y - cy[x]);
      if (d > hw[x] + 8) continue;
      if (d < hw[x] * (1 + (U.fbm(x / 11, y / 11, S + 6, 2) - 0.5) * 0.3)) water[I(x, y)] = 1;
    }
    // 江心洲：寬的地方冒出幾塊沙洲（離村子遠一點）
    const nb = 3 + Math.floor(rng() * 4);
    for (let k = 0; k < nb; k++) {
      const x = Math.round(30 + rng() * (W - 60));
      if (hw[x] < 15 || (x > vc.x - 80 && x < vc.x + 140)) continue;
      const y = cy[x] + (rng() - 0.5) * hw[x] * 0.5, rx = 8 + rng() * 16, ry = Math.min(hw[x] * 0.45, 3 + rng() * 5);
      for (let yy = Math.floor(y - ry - 1); yy <= y + ry + 1; yy++) for (let xx = Math.floor(x - rx - 1); xx <= x + rx + 1; xx++) {
        if (!inb(xx, yy)) continue;
        const e = ((xx - x) / rx) ** 2 + ((yy - y) / ry) ** 2;
        if (e < 1 + (U.fbm(xx / 4, yy / 4, S + 7, 2) - 0.5) * 0.6) water[I(xx, yy)] = 0;
      }
    }
    return { water, vc, rim: true, bumps: [], river: { cy, hw } };
  }

  function macroLake(S, rng) {
    const water = new Uint8Array(N);
    const vc = { x: Math.round(190 + rng() * 420), y: Math.round(200 + rng() * 110) };
    const R0 = Math.min(165 + rng() * 45, (712 - vc.y - 48) / 2);
    const L = { x: vc.x + (rng() - 0.5) * 140, y: vc.y + 48 + R0 }, ph = [rng() * 6.283, rng() * 6.283, rng() * 6.283];
    const rad = (th, x, y) => R0 + 22 * Math.sin(2 * th + ph[0]) + 14 * Math.sin(3 * th + ph[1]) + 9 * Math.sin(5 * th + ph[2]) + (U.fbm(x / 50, y / 50, S + 8, 3) - 0.5) * 80;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const dx = x - L.x, dy = y - L.y, d = Math.hypot(dx, dy);
      if (d > R0 + 90) continue;
      if (d < rad(Math.atan2(dy, dx), x, y)) water[I(x, y)] = 1;
    }
    // 湖裡的島
    const ni = 3 + Math.floor(rng() * 4);
    for (let k = 0; k < ni; k++) {
      const th = rng() * 6.283, d = rng() * R0 * 0.7, x = L.x + Math.cos(th) * d, y = L.y + Math.sin(th) * d, r = 6 + rng() * 18;
      if (Math.hypot(x - vc.x, y - vc.y) < 90) continue;
      disc(x, y, r * 1.3, (xx, yy, i, dd) => { if (dd < r * (1 + (U.fbm(xx / 6, yy / 6, S + 9, 2) - 0.5) * 0.5)) water[i] = 0; });
    }
    return { water, vc, rim: true, bumps: [] };
  }

  function macroPlateau(S, rng) {
    const water = new Uint8Array(N), lev = new Uint8Array(N);
    const vc = { x: Math.round(200 + rng() * 400), y: Math.round(220 + rng() * 220) };
    // 村子南邊的高原湖
    const Rl = 48 + rng() * 34, Lk = { x: vc.x + 20 + (rng() - 0.5) * 70, y: vc.y + 46 + Rl }, ph = [rng() * 6.283, rng() * 6.283];
    const hc = { x: vc.x, y: vc.y - 30 };
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = I(x, y);
      const dx = x - Lk.x, dy = y - Lk.y, dl = Math.hypot(dx, dy);
      if (dl < Rl + 50) { const th = Math.atan2(dy, dx); if (dl < Rl + 10 * Math.sin(2 * th + ph[0]) + 7 * Math.sin(3 * th + ph[1]) + (U.fbm(x / 22, y / 22, S + 30, 2) - 0.5) * 26) { water[i] = 1; continue; } }
      // 高低：大尺度起伏，村子附近壓平成中間那一層
      let p = 0.68 * U.fbm(x / 130, y / 130, S + 31, 3) + 0.32 * U.fbm(x / 42, y / 42, S + 32, 2);
      const wf = 1 - U.smoothstep(70, 120, Math.hypot(x - hc.x, y - hc.y));
      p = U.lerp(p, 0.5, wf);
      if (p < 0.33 && wf <= 0) { water[i] = 1; continue; }    // 低窪處積成小湖（海子）
      lev[i] = p < 0.45 ? 0 : p < 0.585 ? 1 : 2;
    }
    return { water, vc, rim: true, bumps: [], lev };
  }

  // ---------- 一次生成（attempt 換一組細節，地勢不變） ----------
  function build(seed, type, attempt) {
    const S = 1000 + (U.hash2(seed, attempt, 9001) % 900000);
    const rng = U.mulberry32(S ^ 0x5bd1e995);
    const J = (a) => (rng() - 0.5) * 2 * a;
    const problems = [];
    const mark = root.WG_PROF || (() => {});   // 檢查腳本量各段耗時用
    const macro = type === 'island' ? macroIsland(S, rng) : type === 'river' ? macroRiver(S, rng) : type === 'lake' ? macroLake(S, rng) : macroPlateau(S, rng);
    const VC = macro.vc, water = macro.water, lev = macro.lev || null;
    const A = (o) => ({ x: Math.round(VC.x + o.x), y: Math.round(VC.y + o.y) });

    mark('1');
    // ---------- 1. 村子附近的布局（相對村心，跟著種子微微挪動） ----------
    const nOff = { x: J(14), y: J(7) }, wOff = { x: J(10), y: J(10) }, mOff = { x: J(8), y: J(6) }, eOff = { x: J(8), y: J(8) };
    const vAng = (-38 + J(6)) * Math.PI / 180, vDist = 124 + J(6);
    const VC2 = { x: Math.round(VC.x + Math.cos(vAng) * vDist), y: Math.round(VC.y + Math.sin(vAng) * vDist) };
    const AREA_POS = {
      copse: { x: -5, y: -35, r: 6.5 }, stony: { x: 15, y: -24, r: 4.6 }, meadowNear: { x: -13, y: -28, r: 4.6 }, creek: { x: 26, y: 5, r: 14 }, pier: { x: 0, y: 0, r: 6 },
      north: { x: 4 + nOff.x, y: -134 + nOff.y, r: 24 }, west: { x: -84 + wOff.x, y: -58 + wOff.y, r: 22 }, bamboo: { x: 42 + J(4), y: -96 + J(4), r: 10 },
      eastwood: { x: 82 + eOff.x, y: -22 + eOff.y, r: 15 }, meadow: { x: -64 + mOff.x, y: 16 + mOff.y, r: 18 }, cape: { x: 0, y: 0, r: 12 }, westcreek: { x: 0, y: 0, r: 12 }, lucove: { x: 0, y: 0, r: 6 }
    };
    for (const k in AREA_POS) { const a = AREA_POS[k]; a.x = Math.round(VC.x + a.x); a.y = Math.round(VC.y + a.y); }
    const FIELDS = FIELD_KIT.map((f) => ({ id: f.id, x: VC.x + f.x, y: VC.y + f.y, r: f.r })).concat([{ id: F5.id, x: VC2.x + F5.x, y: VC2.y + F5.y, r: F5.r, region: 'lu' }]);
    const MOUNTS = [{ x: 4 + nOff.x, y: -140 + nOff.y, r: 30, h: 1.05 }, { x: -26 + nOff.x * 0.5, y: -122 + nOff.y, r: 20, h: 0.75 }, { x: 60 + J(5), y: -106 + J(5), r: 16, h: 0.72 }, { x: -60 + wOff.x * 0.5, y: -102 + J(5), r: 14, h: 0.6 }]
      .map((m) => Object.assign(m, A(m))).concat([{ x: VC2.x, y: VC2.y + 12, r: 14, h: 0.62 }]);
    const WOODS = [{ x: AREA_POS.west.x, y: AREA_POS.west.y, r: 30, h: 0.32 }, { x: AREA_POS.eastwood.x, y: AREA_POS.eastwood.y, r: 18, h: 0.3 }, Object.assign({ r: 16, h: 0.18 }, A({ x: 54 + J(6), y: -138 + J(6) }))];
    const cattle = { x: AREA_POS.eastwood.x - 6, y: AREA_POS.eastwood.y - 28 };
    const RUIN_POS = { ruinW: A({ x: -48 + wOff.x * 0.5 + J(4), y: -62 + wOff.y * 0.5 + J(4) }), ruinN: A({ x: -20 + nOff.x * 0.5 + J(4), y: -100 + J(4) }), ruinS: A({ x: -56 + mOff.x + J(3), y: 6 + mOff.y * 0.5 + J(3) }) };
    const bayP = A({ x: 26 + J(4), y: 36 + J(2) }), bayR = 13 + rng() * 3;   // 村子南邊海灣最深處（渡口在這裡）
    const qing = [[4 + nOff.x * 0.6, -110 + nOff.y * 0.5], [14 + J(3), -96], [26 + J(3), -84], [19 + J(2), -66], [30, -48], [25, -30], [21, -14], [27, 4], [23, 22]].map(([x, y]) => [VC.x + x, VC.y + y]).concat([[bayP.x, bayP.y]]);
    const xijian = [[-50, -88], [-56, -72], [-64, -54], [-74, -38], [-86, -28]].map(([x, y]) => [VC.x + x + wOff.x, VC.y + y + wOff.y]);

    mark('2');
    // ---------- 2. 村子這一圈一定是陸地；山谷那一圈也是 ----------
    disc(VC.x, VC.y, 52, (x, y, i, d) => { if (d < 46 + (U.fbm(x / 9, y / 9, S + 1, 2) - 0.5) * 10) water[i] = 0; });
    disc(VC2.x, VC2.y, RV + RING + 9, (x, y, i) => { water[i] = 0; });
    if (VC.x < 130 || VC.x > W - 180 || VC.y < 190 || VC.y > H - 60) problems.push('村子太靠圖邊');

    mark('3');
    // ---------- 3. 海灣：最深處在村子東南，順著地勢最低的方向接到大水 ----------
    let dW = bfs((i) => !!water[i], (i) => !water[i]);
    { const bc = { x: bayP.x, y: bayP.y + bayR * 0.9 };
      disc(bc.x, bc.y, bayR * 1.25, (x, y, i, d) => { if (d < bayR * (1 + (U.fbm(x / 6, y / 6, S + 13, 2) - 0.5) * 0.35)) water[i] = 1; });
      let x = Math.round(bc.x), y = Math.round(bc.y), steps = 0;
      while (steps++ < 160 && inb(x, y) && dW[I(x, y)] > 0) {
        disc(x, y, bayR * 0.72, (xx, yy, i) => { water[i] = 1; });
        let bx = -1, by = -1, bv = Infinity;
        for (let d = 0; d < 8; d++) { const nx = x + U.DX[d], ny = y + U.DY[d]; if (!inb(nx, ny)) continue; const v = dW[I(nx, ny)] - (U.DY[d] > 0 ? 0.3 : 0); if (v < bv) { bv = v; bx = nx; by = ny; } }
        if (bx < 0 || dW[I(bx, by)] >= dW[I(x, y)]) break;
        x = bx; y = by;
      }
      if (steps >= 160) problems.push('村子的海灣接不到大水'); }
    // 零星的小水坑填成陸
    { const { comp, sizes } = components((i) => !!water[i]); for (let i = 0; i < N; i++) if (water[i] && sizes[comp[i]] < 40) water[i] = 0; }
    const land = new Uint8Array(N); for (let i = 0; i < N; i++) land[i] = water[i] ? 0 : 1;
    dW = bfs((i) => !land[i], (i) => !!land[i]);          // 陸上離水多遠
    const dLand = bfs((i) => !!land[i], (i) => !land[i]); // 水上離岸多遠
    // 西南那幾處離大水近：落進水裡或貼著岸，就往北、往村子挪一點
    const settle = (p, need, also) => {
      for (let k = 0; k < 40; k++) {
        if (inb(p.x, p.y) && land[I(p.x, p.y)] && dW[I(p.x, p.y)] >= need) return;
        p.y -= 2; p.x += Math.sign(VC.x - p.x); if (also) { also.y -= 2; also.x += Math.sign(VC.x - also.x); }
      }
    };
    settle(AREA_POS.meadow, 12); settle(RUIN_POS.ruinS, 8); settle(AREA_POS.west, 14, WOODS[0]); settle(AREA_POS.eastwood, 10, WOODS[1]); settle(RUIN_POS.ruinW, 8);
    for (const id of ['north', 'west', 'bamboo', 'eastwood', 'meadow', 'copse', 'stony', 'meadowNear']) { const a = AREA_POS[id]; if (!inb(a.x, a.y) || !land[I(a.x, a.y)]) problems.push(D.AREAS[id].name + '落在水裡或圖外'); }
    for (const id in RUIN_POS) { const r = RUIN_POS[id]; if (!inb(r.x, r.y) || !land[I(r.x, r.y)]) problems.push(id + ' 落在水裡'); }

    mark('4');
    // ---------- 4. 地貌：村子附近照布局起山、長林；外圍由地勢決定 ----------
    const t = new Uint8Array(N), elev = new Float32Array(N);
    const bump = (list, x, y) => { let s = 0; for (const m of list) { const dx = x - m.x, dy = y - m.y; if (Math.abs(dx) > m.r * 3 || Math.abs(dy) > m.r * 3) continue; const d = Math.hypot(dx, dy) / m.r; s += m.h * Math.exp(-d * d); } return s; };
    const hc = { x: VC.x + 4, y: VC.y - 50 };
    const plateauFlat = type === 'plateau';
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = I(x, y);
      if (!land[i]) { t[i] = dLand[i] <= 3 ? T.SHALLOW : T.DEEP; continue; }
      const dh = Math.hypot(x - hc.x, y - hc.y), hw = 1 - U.smoothstep(150, 235, dh);
      let e = (U.fbm(x / 26, y / 26, S + 21, 3) - 0.5) * 0.55;
      if (hw > 0) e += hw * bump(MOUNTS, x, y);
      if (hw < 1) {
        // 山脈：只在某幾片地方起，山脊細、中間有缺口（山口）
        const mask = U.smoothstep(30, 110, dW[i]) * U.smoothstep(0.42, 0.6, U.fbm(x / 230, y / 230, S + 44, 2));
        let m = mask > 0 ? U.smoothstep(0.87, 0.97, ridged(x, y, S + 41, 110)) * 1.15 * mask * (1 - U.smoothstep(0.6, 0.68, U.fbm(x / 36, y / 36, S + 46, 2))) : 0;
        if (macro.bumps.length) m += bump(macro.bumps, x, y);
        if (lev) m += lev[i] === 2 ? 0.18 : 0;
        e += (1 - hw) * m;
      }
      if (macro.rim) { const de = Math.min(x, y, W - 1 - x, H - 1 - y), rr = 8 + U.fbm(x / 28, y / 28, S + 23, 2) * 26; if (de < rr) e += 0.35 + 1.2 * (1 - de / rr); }
      elev[i] = e;
      let f = U.fbm(x / 30, y / 30, S + 31, 3);
      if (hw > 0) f += hw * bump(WOODS, x, y);
      if (lev) f += lev[i] === 2 ? -0.1 : lev[i] === 0 ? 0.05 : 0;
      const dm = Math.hypot(x - AREA_POS.meadow.x, y - AREA_POS.meadow.y), meadowK = dm < 26 ? 1 - dm / 26 : 0;
      f -= meadowK * 0.5;
      const r = U.rand2(x, y, S + 41);
      if (dW[i] <= 1 + (U.rand2(x, y, S + 42) < 0.5 ? 1 : 0)) t[i] = e > 0.45 || plateauFlat ? (r < 0.4 ? T.ROCK : T.GRAVEL) : T.SAND;
      else if (e > 0.8) t[i] = T.MOUNTAIN;
      else if (e > 0.5) t[i] = r < 0.38 ? T.ROCK : r < 0.62 ? T.GRAVEL : T.GRASS;
      else if (f > 0.64) t[i] = r < 0.3 ? T.FOREST : r < 0.62 ? T.TREE : T.GRASS;
      else if (f > 0.56) t[i] = r < 0.3 ? T.TREE : T.GRASS;
      else t[i] = r < 0.012 ? T.TREE : r < 0.035 + meadowK * 0.06 ? T.FLOWER : (lev && lev[i] === 2 && r < 0.12 ? T.GRAVEL : T.GRASS);
    }
    // 高原：一層比一層高，交界是崖；崖上有幾段坡道
    if (lev) {
      for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
        const i = I(x, y); if (!land[i] || t[i] === T.MOUNTAIN) continue;
        const L = lev[i];
        if ((land[i - 1] && lev[i - 1] < L) || (land[i + 1] && lev[i + 1] < L) || (land[i - W] && lev[i - W] < L) || (land[i + W] && lev[i + W] < L)) {
          t[i] = U.fbm(x / 9, y / 9, S + 33, 2) > 0.64 ? T.RAMP : T.CLIFF;
        }
      }
    }
    // 竹溪：上游東岸的竹林
    { const a = AREA_POS.bamboo; disc(a.x, a.y, a.r + 2, (x, y, i) => { if (land[i] && t[i] !== T.MOUNTAIN && dW[i] > 2) t[i] = U.rand2(x, y, S + 43) < 0.55 ? T.BAMBOO : T.GRASS; }); }
    // 村子與田區清出空地
    const clearZone = (cx, cy, r) => disc(cx, cy, r * 1.15, (x, y, i, d) => {
      if (d > r * (1 + (U.fbm(x / 8, y / 8, S + 45, 2) - 0.5) * 0.3) || !land[i]) return;
      const k = t[i];
      if (k === T.TREE || k === T.FOREST || k === T.ROCK || k === T.MOUNTAIN || k === T.GRAVEL || k === T.BAMBOO || k === T.CLIFF || k === T.RAMP) t[i] = T.GRASS;
    });
    clearZone(VC.x, VC.y, 38);
    clearZone(VC.x - 27, VC.y - 16, 20);

    mark('5');
    // ---------- 5. 溪：村邊的青溪與西澗照布局畫；外圍再順著地勢流下幾條 ----------
    const streams = [];
    const catmull = (pts) => {
      const raw = [];
      for (let k = 0; k < pts.length - 1; k++) {
        const p0 = pts[Math.max(0, k - 1)], p1 = pts[k], p2 = pts[k + 1], p3 = pts[Math.min(pts.length - 1, k + 2)];
        for (let s = 0; s < 1; s += 0.04) {
          const s2 = s * s, s3 = s2 * s, cr = (a, b, c, d) => 0.5 * (2 * b + (-a + c) * s + (2 * a - 5 * b + 4 * c - d) * s2 + (-a + 3 * b - 3 * c + d) * s3);
          raw.push([cr(p0[0], p1[0], p2[0], p3[0]), cr(p0[1], p1[1], p2[1], p3[1])]);
        }
      }
      raw.push(pts[pts.length - 1].slice());
      return raw;
    };
    // 溪往大水流：沿著起伏的「低處」尋路（代價跟著雜訊起伏），所以會彎彎曲曲，不是一條直線
    const flowFind = U.makePather(W, H);
    const flowNoise = new Float32Array(N).fill(-1);
    const flowDown = (x0, y0, ks, avoid) => {
      x0 = Math.round(x0); y0 = Math.round(y0);
      if (!inb(x0, y0)) return null;
      const cost = (i) => {
        if (avoid && avoid(i)) return Infinity;
        let v = flowNoise[i];
        if (v < 0) { const x = i % W, y = (i / W) | 0, a = U.fbm(x / 22, y / 22, S + 47, 3), b = U.fbm(x / 7, y / 7, S + 48, 2); v = flowNoise[i] = 1 + a * a * 9 + b * 1.5; }
        return v + (t[i] === T.MOUNTAIN ? 4 : 0);
      };
      const p = flowFind(I(x0, y0), (i) => !land[i], cost, { diag: true, maxNodes: 120000, h: (i) => dW[i] * 3.5 });   // 估計放大：快一些，路線不必最短
      if (!p) return null;
      return [[x0, y0]].concat(p.map((i) => [i % W, (i / W) | 0]));
    };
    // 尋路走出來的折線抹平一點，再讓它沿法線擺動，才像水流
    const smooth = (pts) => pts.map((p, k) => { let sx = 0, sy = 0, n = 0; for (let j = Math.max(0, k - 5); j <= Math.min(pts.length - 1, k + 5); j++) { sx += pts[j][0]; sy += pts[j][1]; n++; } return k === pts.length - 1 ? p : [sx / n, sy / n]; });
    const carveStream = (name, raw, w0, w1, ks, meander) => {
      const out = []; let len = 0;
      for (let k = 0; k < raw.length; k++) {
        const p = raw[k], q = raw[Math.min(raw.length - 1, k + 1)], o = raw[Math.max(0, k - 1)];
        let nx = -(q[1] - o[1]), ny = q[0] - o[0]; const nl = Math.hypot(nx, ny) || 1; nx /= nl; ny /= nl;
        if (k > 0) len += Math.hypot(p[0] - raw[k - 1][0], p[1] - raw[k - 1][1]);
        const off = meander ? (U.fbm(len * 0.045, 3.3, ks) - 0.5) * meander * Math.min(1, k / 20, (raw.length - 1 - k) / 14) : 0;
        out.push([p[0] + nx * off, p[1] + ny * off]);
      }
      const tiles = new Set();
      for (let k = 0; k < out.length - 1; k++) {
        const p = out[k], q = out[k + 1], seg = Math.hypot(q[0] - p[0], q[1] - p[1]), steps = Math.max(1, Math.ceil(seg / 0.25)), w = U.lerp(w0, w1, k / out.length);
        for (let s = 0; s <= steps; s++) disc(U.lerp(p[0], q[0], s / steps), U.lerp(p[1], q[1], s / steps), w, (tx, ty, i) => { if (land[i]) { t[i] = T.STREAM; tiles.add(i); } });
      }
      const src = out[0];
      streams.push({ name, src: { x: Math.round(src[0]), y: Math.round(src[1]) }, tiles: [...tiles], line: out });
      return out;
    };
    // 青溪：北嶺下的泉眼，流過村東，進村子南邊的海灣
    { const raw = catmull(qing), a = raw[raw.length - 2], b = raw[raw.length - 1];
      let ux = b[0] - a[0], uy = b[1] - a[1]; const ul = Math.hypot(ux, uy) || 1; ux /= ul; uy /= ul;
      for (let s = 1; s < 60; s++) { const q = [b[0] + ux * s, b[1] + uy * s]; raw.push(q); if (!inb(Math.round(q[0]), Math.round(q[1])) || !land[I(Math.round(q[0]), Math.round(q[1]))]) break; }
      carveStream('青溪', raw, 1.05, 1.7, S + 61, 7); }
    // 西澗：西林那邊流下來，再順著地勢流進大水
    let xijianLine;
    { const raw = catmull(xijian), last = raw[raw.length - 1], down = flowDown(last[0], last[1], S + 64, (i) => Math.hypot(i % W - VC.x, ((i / W) | 0) - VC.y) < 52);
      if (!down) problems.push('西澗流不出去');
      xijianLine = carveStream('西澗', raw.concat(down ? smooth(down.slice(1)) : []), 0.95, 1.4, S + 62, 7); }
    // 外圍的溪：從遠處的高地流下來，不穿過村子、山谷與那幾處地方
    const protect = (i) => {
      const x = i % W, y = (i / W) | 0;
      if (Math.hypot(x - VC.x, y - VC.y) < 75 || Math.hypot(x - VC2.x, y - VC2.y) < RV + RING + 14) return true;
      for (const id of ['north', 'west', 'bamboo', 'eastwood', 'meadow']) { const a = AREA_POS[id]; if (Math.hypot(x - a.x, y - a.y) < a.r + 5) return true; }
      for (const id in RUIN_POS) { const r = RUIN_POS[id]; if (Math.hypot(x - r.x, y - r.y) < 9) return true; }
      return false;
    };
    { const want = { island: 6, plateau: 5, river: 7, lake: 7 }[type];
      let made = 0;
      for (let k = 0; k < 220 && made < want; k++) {
        const x = Math.round(30 + rng() * (W - 60)), y = Math.round(30 + rng() * (H - 60)), i = I(x, y);
        if (!land[i] || dW[i] < 30 || t[i] === T.MOUNTAIN || Math.hypot(x - hc.x, y - hc.y) < 200) continue;
        if (streams.some((s) => Math.hypot(s.src.x - x, s.src.y - y) < 70)) continue;
        const path = flowDown(x, y, S + 70 + k, protect);
        if (!path || path.length < 30) continue;
        carveStream('溪', smooth(path), 0.8, 1.2 + rng() * 0.6, S + 80 + k, 16); made++;
      }
    }
    // 野外的溪每隔一段架一座獨木橋，免得一條溪把地切成兩半（村邊那兩條由小徑過溪時架橋）
    for (const s of streams) {
      if (s.name !== '溪') continue;
      const line = s.line;
      for (let k = 18 + Math.floor(U.rand2(s.src.x, s.src.y, S + 66) * 20); k < line.length - 6; k += 34 + Math.floor(U.rand2(k, s.src.x, S + 67) * 18)) {
        const p = line[k], q = line[Math.min(line.length - 1, k + 1)], o = line[Math.max(0, k - 1)];
        let nx = -(q[1] - o[1]), ny = q[0] - o[0]; const nl = Math.hypot(nx, ny) || 1; nx /= nl; ny /= nl;
        for (let u = -3; u <= 3; u += 0.5) { const x = Math.round(p[0] + nx * u), y = Math.round(p[1] + ny * u); if (inb(x, y) && t[I(x, y)] === T.STREAM) t[I(x, y)] = T.BRIDGE; }
      }
    }
    for (const s of streams) {   // 泉眼，四周一圈石
      if (!land[I(s.src.x, s.src.y)]) continue;
      disc(s.src.x, s.src.y, 2.2, (x, y, i, d) => { if (land[i] && t[i] !== T.STREAM && d > 0.9) t[i] = U.rand2(x, y, S + 63) < 0.5 ? T.ROCK : T.GRAVEL; });
      t[I(s.src.x, s.src.y)] = T.SPRING;
    }

    mark('6');
    // ---------- 6. 東北山谷：一圈山圍住蘆灣村，只有朝村子那一面的山口，被崩下來的石頭堵著；谷裡有一口蘆塘 ----------
    const inValley = new Uint8Array(N);
    const pu = (() => { const dx = VC.x - VC2.x, dy = VC.y - VC2.y, l = Math.hypot(dx, dy); return { x: dx / l, y: dy / l }; })();
    const passTiles = [];
    const segDist = (x, y, ax, ay, bx, by) => { const vx = bx - ax, vy = by - ay, k = U.clamp(((x - ax) * vx + (y - ay) * vy) / (vx * vx + vy * vy), 0, 1); return Math.hypot(x - ax - vx * k, y - ay - vy * k); };
    const pIn = { x: VC2.x + pu.x * (RV - 4), y: VC2.y + pu.y * (RV - 4) }, pOut = { x: VC2.x + pu.x * (RV + RING + 10), y: VC2.y + pu.y * (RV + RING + 10) };   // 山脊最厚處也要穿透
    const ridgeR = (th, x, y) => Math.max(RV - 2, RV + 2.4 * Math.sin(3 * th + 1.1) + 1.6 * Math.sin(5 * th + 0.3) + (U.fbm(x / 7, y / 7, S + 78, 2) - 0.5) * 3);
    const ridgeW = (th) => RING + 1.2 * Math.sin(4 * th + 2.0);
    disc(VC2.x, VC2.y, RV + RING + 12, (x, y, i, d) => {
      const th = Math.atan2(y - VC2.y, x - VC2.x), r0 = ridgeR(th, x, y), r1 = r0 + ridgeW(th);
      if (d > r1 && segDist(x, y, pIn.x, pIn.y, pOut.x, pOut.y) <= 1.8) { if (land[i] && t[i] !== T.STREAM) t[i] = T.GRASS; return; }   // 山口外到小徑那一段清出路來
      if (d > RV + RING + 7) return;
      if (d < r0) { inValley[i] = 1; t[i] = U.rand2(x, y, S + 74) < 0.05 && d > r0 - 3 ? T.TREE : U.rand2(x, y, S + 75) < 0.04 ? T.FLOWER : T.GRASS; return; }
      if (d <= r1) {
        if (segDist(x, y, pIn.x, pIn.y, pOut.x, pOut.y) <= 1.6) { t[i] = T.RUBBLE; passTiles.push(i); }
        else t[i] = T.MOUNTAIN;
      } else if (d <= r1 + 2 && t[i] !== T.STREAM && segDist(x, y, pIn.x, pIn.y, pOut.x, pOut.y) > 3 && U.rand2(x, y, S + 79) < 0.5) t[i] = U.rand2(x, y, S + 80) < 0.5 ? T.ROCK : T.GRAVEL;   // 山腳的碎石
    });
    disc(pOut.x, pOut.y, 3.5, (x, y, i) => { if (land[i] && t[i] !== T.RUBBLE && t[i] !== T.MOUNTAIN && t[i] !== T.STREAM) t[i] = T.GRASS; });
    const passInfo = { tiles: passTiles, inner: { x: Math.round(pIn.x), y: Math.round(pIn.y) }, outer: { x: Math.round(pOut.x), y: Math.round(pOut.y) } };
    // 蘆塘：谷裡避開屋舍、田與山口的一處
    let pond = null;
    { const blocked = (x, y) => {
        for (const id in VALLEY_KIT) { const s = VALLEY_KIT[id], bx = VC2.x + s.x, by = VC2.y + s.y; if (x >= bx - 2 && x <= bx + s.w + 1 && y >= by - 2 && y <= by + s.h + 1) return true; }
        const f = FIELDS[4]; if (Math.hypot(x - f.x, y - f.y) < f.r * 1.4 + 1.5) return true;
        if (Math.hypot(x - (VC2.x - 1), y - (VC2.y - 1)) < 4.5 || segDist(x, y, pIn.x, pIn.y, VC2.x, VC2.y) < 3.5) return true;
        return !inValley[I(x, y)] || Math.hypot(x - VC2.x, y - VC2.y) > ridgeR(Math.atan2(y - VC2.y, x - VC2.x), x, y) - 2;
      };
      for (let k = 0; k < 48 && !pond; k++) {
        const th = (k * 2.399) % 6.283, rr = 8 + (k % 5), cx = Math.round(VC2.x + Math.cos(th) * rr), cy = Math.round(VC2.y + Math.sin(th) * rr);
        let ok = true; disc(cx, cy, 3.6, (x, y) => { if (blocked(x, y)) ok = false; });
        if (ok) pond = { x: cx, y: cy };
      }
      if (pond) disc(pond.x, pond.y, 3.4, (x, y, i, d) => { t[i] = d < 1.5 ? T.DEEP : T.SHALLOW; land[i] = 0; });
      else problems.push('蘆灣村放不下蘆塘'); }
    if (pond) { AREA_POS.lucove.x = pond.x; AREA_POS.lucove.y = pond.y; }

    // 棄屋不壓在溪上、山谷上：碰到了就在附近另找一塊空地
    for (const id in RUIN_POS) {
      const r = RUIN_POS[id], sz = RUIN_KIT[id];
      const clear = (x0, y0) => { for (let y = y0 - 2; y <= y0 + sz.h + 1; y++) for (let x = x0 - 2; x <= x0 + sz.w + 1; x++) { if (!inb(x, y)) return false; const i = I(x, y); if (!land[i] || t[i] === T.STREAM || t[i] === T.SPRING || inValley[i] || t[i] === T.MOUNTAIN || t[i] === T.RUBBLE) return false; } return true; };
      if (clear(r.x, r.y)) continue;
      let found = false;
      for (let rr = 2; rr <= 14 && !found; rr += 2) for (let k = 0; k < 12 && !found; k++) { const x = Math.round(r.x + Math.cos(k * 0.5236) * rr), y = Math.round(r.y + Math.sin(k * 0.5236) * rr); if (clear(x, y)) { r.x = x; r.y = y; found = true; } }
    }
    // 棄屋四周的雜樹石頭清開一點，好走近
    for (const id in RUIN_POS) { const r = RUIN_POS[id]; disc(r.x + 2.5, r.y + 2, 6, (x, y, i) => { const k = t[i]; if (k === T.TREE || k === T.FOREST || k === T.ROCK || k === T.MOUNTAIN || k === T.GRAVEL || k === T.BAMBOO || k === T.CLIFF) t[i] = U.rand2(x, y, S + 76) < 0.1 ? T.FLOWER : T.GRASS; }); }

    mark('7');
    // ---------- 7. 村邊的林子、石灘、草地 ----------
    const notBuilt = (i) => t[i] !== T.STREAM && t[i] !== T.SPRING && land[i];
    { const a = AREA_POS.copse; disc(a.x, a.y, a.r, (x, y, i, d) => { if (!notBuilt(i)) return; const r = U.rand2(x, y, S + 71); const edge = d > a.r - 1.6;
      t[i] = edge ? (r < 0.22 ? T.TREE : T.GRASS) : (r < 0.42 ? T.TREE : r < 0.52 ? T.FOREST : T.GRASS); }); }
    { const a = AREA_POS.stony; disc(a.x, a.y, a.r, (x, y, i) => { if (!notBuilt(i)) return; const r = U.rand2(x, y, S + 72); t[i] = r < 0.4 ? T.ROCK : T.GRAVEL; }); }
    { const a = AREA_POS.meadowNear; disc(a.x, a.y, a.r, (x, y, i) => { if (!notBuilt(i)) return; t[i] = U.rand2(x, y, S + 73) < 0.08 ? T.FLOWER : T.GRASS; }); }

    mark('8');
    // ---------- 8. 田 ----------
    const fields = {};
    for (const f of FIELDS) {
      fields[f.id] = [];
      disc(f.x, f.y, f.r * 1.4, (x, y, i, d) => {
        if (!notBuilt(i)) return;
        const k = d / f.r + (U.fbm(x / 4, y / 4, S + 80 + f.id.charCodeAt(1), 2) - 0.5) * 0.7;
        if (k < 1) t[i] = T.FIELD;
      });
    }

    mark('9');
    // ---------- 9. 屋舍、井、榜、集 ----------
    const SPECS = {};
    for (const id in KIT) { const s = KIT[id]; SPECS[id] = Object.assign({}, s, { x: VC.x + s.x, y: VC.y + s.y }); }
    for (const id in RUIN_KIT) SPECS[id] = Object.assign({}, RUIN_KIT[id], RUIN_POS[id]);
    for (const id in VALLEY_KIT) { const s = VALLEY_KIT[id]; SPECS[id] = Object.assign({}, s, { x: VC2.x + s.x, y: VC2.y + s.y }); }
    const bldgs = {};
    const SIDE = { N: [0, -1], S: [0, 1], W: [-1, 0], E: [1, 0] };
    for (const id in SPECS) {
      const s = SPECS[id], [ox, oy] = SIDE[s.door];
      for (let y = s.y - 1; y <= s.y + s.h; y++) for (let x = s.x - 1; x <= s.x + s.w; x++) {
        if (!inb(x, y)) { problems.push('建築 ' + id + ' 出了圖'); continue; }
        const i = I(x, y);
        if (!land[i] || t[i] === T.STREAM) problems.push('建築 ' + id + ' 壓到水 (' + x + ',' + y + ')');
        land[i] = 1; t[i] = T.GRASS;
      }
      let dx, dy;
      if (s.door === 'N') { dx = s.x + s.off; dy = s.y; } else if (s.door === 'S') { dx = s.x + s.off; dy = s.y + s.h - 1; }
      else if (s.door === 'W') { dx = s.x; dy = s.y + s.off; } else { dx = s.x + s.w - 1; dy = s.y + s.off; }
      const b = { id, x: s.x, y: s.y, w: s.w, h: s.h, door: { x: dx, y: dy }, out: { x: ox, y: oy }, front: { x: dx + ox, y: dy + oy } };
      bldgs[id] = b;
      for (let y = s.y; y < s.y + s.h; y++) for (let x = s.x; x < s.x + s.w; x++) {
        const edge = x === s.x || y === s.y || x === s.x + s.w - 1 || y === s.y + s.h - 1;
        t[I(x, y)] = D.BLDGS[id].planned ? T.PLOT : edge ? T.WALL : T.BODY;
      }
      if (!D.BLDGS[id].planned) t[I(dx, dy)] = T.DOOR;
      if (D.BLDGS[id].ruin) {   // 棄屋：牆塌了幾處，只剩碎瓦
        b.shards = [];
        for (let y = s.y; y < s.y + s.h; y++) for (let x = s.x; x < s.x + s.w; x++) {
          const i = I(x, y), corner = (x === s.x || x === s.x + s.w - 1) && (y === s.y || y === s.y + s.h - 1);
          if (t[i] === T.WALL && !corner && U.rand2(x, y, S + 77) < 0.42) { t[i] = T.SHARD; b.shards.push(i); }
        }
      }
      t[I(b.front.x, b.front.y)] = D.BLDGS[id].ruin ? T.GRASS : T.DIRT;
      const f2 = I(b.front.x + ox, b.front.y + oy); if (TERR[t[f2]].walk || t[f2] === T.TREE || t[f2] === T.CLIFF) t[f2] = T.DIRT;
    }
    const well2 = { x: VC2.x - 1, y: VC2.y - 1 };
    disc(well2.x, well2.y, 2.2, (x, y, i) => { if (inValley[i] && TERR[t[i]].walk) t[i] = T.DIRT; });
    t[I(well2.x, well2.y)] = T.WELL;
    const well = { x: VC.x, y: VC.y + 1 };
    disc(well.x, well.y, 2.6, (x, y, i) => { if (notBuilt(i)) t[i] = T.DIRT; });
    t[I(well.x, well.y)] = T.WELL;
    const board = { x: VC.x + 4, y: VC.y - 2 };
    t[I(board.x, board.y)] = T.BOARD; t[I(board.x, board.y + 1)] = T.DIRT;
    const market = { x: VC.x - 6, y: VC.y + 5, stalls: [] };
    disc(market.x, market.y, 5, (x, y, i, d) => { if (notBuilt(i) && d < 4.2 + (U.fbm(x / 3, y / 3, S + 90, 2) - 0.5) * 2) t[i] = T.DIRT; });
    for (const [sx, sy] of [[-3, -2], [2, -3], [-2, 2], [3, 1]]) { const x = market.x + sx, y = market.y + sy; t[I(x, y)] = T.STALL; market.stalls.push({ x, y }); }
    for (const id in bldgs) { const b = bldgs[id]; disc(b.front.x, b.front.y, 1.6, (x, y, i) => { if (t[i] === T.GRASS || t[i] === T.FLOWER) t[i] = T.DIRT; }); }

    mark('10');
    // ---------- 10. 渡口：海灣邊伸出一段木埠 ----------
    const isBig = (i) => t[i] === T.SHALLOW || t[i] === T.DEEP;
    const pier = (() => {
      const inn = bldgs.inn.front; let bestI = -1, bestD = 1e9;
      disc(bayP.x - 6, bayP.y + 8, 18, (x, y, i) => {
        if (!land[i] || !TERR[t[i]].walk || t[i] === T.STREAM) return;
        let sea = false; for (let d = 0; d < 4; d++) { const ni = I(x + U.DX[d], y + U.DY[d]); if (isBig(ni)) sea = true; }
        if (!sea) return;
        let nearStream = false; disc(x, y, 3, (xx, yy, j) => { if (t[j] === T.STREAM) nearStream = true; });
        if (nearStream) return;
        const dd = Math.hypot(x - inn.x, y - inn.y); if (dd < bestD) { bestD = dd; bestI = i; }
      });
      if (bestI < 0) { problems.push('找不到渡口的岸'); return null; }
      const rx = bestI % W, ry = (bestI / W) | 0;
      let dir = 0, run = 0;
      for (let d = 0; d < 4; d++) {   // 往水最深的那一面伸
        let n = 0; while (n < 8 && inb(rx + U.DX[d] * (n + 1), ry + U.DY[d] * (n + 1)) && isBig(I(rx + U.DX[d] * (n + 1), ry + U.DY[d] * (n + 1)))) n++;
        if (n > run) { run = n; dir = d; }
      }
      const tiles = [bestI]; t[bestI] = T.PIER;
      for (let k = 1; k <= Math.min(4, run - 1); k++) { const i = I(rx + U.DX[dir] * k, ry + U.DY[dir] * k); t[i] = T.PIER; tiles.push(i); }
      const end = tiles[tiles.length - 1];
      return { root: { x: rx, y: ry }, end: { x: end % W, y: (end / W) | 0 }, dir: { x: U.DX[dir], y: U.DY[dir] }, tiles };
    })();
    if (pier) { AREA_POS.pier.x = pier.end.x; AREA_POS.pier.y = pier.end.y; }
    // 東岬：村東那一段大水的岸邊
    { let best = -1, bs = -Infinity;
      for (const [x0, x1, y0, y1, k] of [[55, 210, -90, 150, 1], [20, 260, -140, 220, 0.5]]) {
        if (best >= 0) break;
        for (let y = Math.max(1, VC.y + y0); y < Math.min(H - 1, VC.y + y1); y++) for (let x = Math.max(1, VC.x + x0); x < Math.min(W - 1, VC.x + x1); x++) {
          const i = I(x, y); if (!land[i] || !TERR[t[i]].walk || inValley[i]) continue;
          if (!(isBig(i - 1) || isBig(i + 1) || isBig(i - W) || isBig(i + W))) continue;
          if (Math.hypot(x - pier.root.x, y - pier.root.y) < 30) continue;
          const sc = (x - VC.x) - Math.abs(y - VC.y - 20) * 0.4 * k;
          if (sc > bs) { bs = sc; best = i; }
        }
      }
      if (best < 0) problems.push('找不到東岬');
      else { const bx = best % W, by = (best / W) | 0, l = Math.hypot(VC.x - bx, VC.y - by) || 1; AREA_POS.cape.x = Math.round(bx + (VC.x - bx) / l * 3); AREA_POS.cape.y = Math.round(by + (VC.y - by) / l * 3); } }

    mark('11');
    // ---------- 11. 小徑：從井邊往各戶門口尋路，沿地形繞，重用已有的路 ----------
    const pn = new Float32Array(N).fill(-1);   // 起伏的代價（用到才算）：路會繞著「高處」走，自然彎曲
    const pnAt = (i) => { let v = pn[i]; if (v < 0) { const x = i % W, y = (i / W) | 0, a = U.fbm(x / 13, y / 13, S + 51, 3), b = U.fbm(x / 5, y / 5, S + 52, 2); v = pn[i] = a * a * 10 + b * 1.4; } return v; };
    const find = U.makePather(W, H);
    const pathCost = (wild) => (i) => {
      switch (t[i]) {
        case T.PATH: case T.BRIDGE: case T.PIER: return 0.6;
        case T.TRAIL: return wild ? 0.7 : 1.2;
        case T.DIRT: return 1.5;
        case T.GRASS: case T.FLOWER: case T.HERB: return 2.2 + pnAt(i);
        case T.SAND: case T.GRAVEL: case T.RAMP: return 3 + pnAt(i);
        case T.FIELD: return 40;
        case T.STREAM: return wild ? 22 : 30;
        case T.TREE: return wild ? 9 : 8;
        case T.BAMBOO: return 10;
        case T.FOREST: return 14;
        case T.ROCK: return 16;
        case T.CLIFF: return wild ? 45 : Infinity;   // 野徑碰到崖，就在那裡鑿一段坡道
        default: return Infinity;
      }
    };
    const fixCorner = (a, b, kind) => {
      const ax = a % W, ay = (a / W) | 0, bx = b % W, by = (b / W) | 0;
      if (ax === bx || ay === by) return;
      const c1 = I(bx, ay), c2 = I(ax, by), wk = (i) => TERR[t[i]].walk;
      if (wk(c1) && wk(c2)) return;
      const cost = pathCost(kind === T.TRAIL);
      const c = (!wk(c1) && !wk(c2)) ? (cost(c1) <= cost(c2) ? c1 : c2) : (!wk(c1) ? c1 : c2);
      if (!(cost(c) < Infinity)) { const o = c === c1 ? c2 : c1; if (cost(o) < Infinity) put(o, kind); return; }
      put(c, kind);
    };
    const put = (i, kind) => {
      const k = t[i];
      if (k === T.STREAM) t[i] = T.BRIDGE;
      else if (k === T.PIER || k === T.BRIDGE || k === T.PATH) return;
      else if (kind === T.TRAIL && k === T.TRAIL) return;
      else if (k === T.CLIFF) t[i] = T.RAMP;
      else t[i] = kind;
    };
    const lay = (path, kind) => {
      for (const i of path) put(i, kind);
      for (let k = 1; k < path.length; k++) fixCorner(path[k - 1], path[k], kind);
    };
    const rootTile = { x: well.x, y: well.y + 2 };
    const anchors = [];
    for (const id in bldgs) if (!D.BLDGS[id].ruin && !D.BLDGS[id].region) anchors.push(bldgs[id].front);
    anchors.push({ x: board.x, y: board.y + 1 }, { x: market.x, y: market.y });
    if (pier) anchors.push(pier.root);
    anchors.sort((a, b) => Math.hypot(a.x - rootTile.x, a.y - rootTile.y) - Math.hypot(b.x - rootTile.x, b.y - rootTile.y));
    t[I(rootTile.x, rootTile.y)] = T.PATH;
    const villageCost = pathCost(false);
    for (const a of anchors) {
      const p = find(I(a.x, a.y), I(rootTile.x, rootTile.y), villageCost, { minCost: 0.6, diag: true, maxNodes: 200000 });
      if (!p) { problems.push('小徑接不到 (' + a.x + ',' + a.y + ')'); continue; }
      lay([I(a.x, a.y)].concat(p), T.PATH);
    }
    // 往野外的徑：只畫淡淡一道，到了地方附近就散掉
    const wildCost = pathCost(true);
    const trailTo = (cx, cy, stopR) => {
      const p = find(I(rootTile.x, rootTile.y), (i) => Math.hypot(i % W - cx, ((i / W) | 0) - cy) <= stopR, wildCost,
        { minCost: 0.6, diag: true, maxNodes: 400000, h: (i) => Math.max(0, Math.hypot(i % W - cx, ((i / W) | 0) - cy) - stopR) * 0.6 });
      if (!p) { problems.push('野徑走不到 (' + cx + ',' + cy + ')'); return; }
      lay([I(rootTile.x, rootTile.y)].concat(p), T.TRAIL);
    };
    const Pa = AREA_POS, src = streams[0].src;
    trailTo(Pa.copse.x, Pa.copse.y, Pa.copse.r - 1);
    trailTo(Pa.stony.x, Pa.stony.y, Pa.stony.r);
    trailTo(src.x + 2, src.y + 4, 3);                          // 沿溪往北到泉眼下
    trailTo(Pa.north.x, Pa.north.y + 6, 14);
    trailTo(Pa.west.x, Pa.west.y, Pa.west.r - 6);
    trailTo(Pa.meadow.x, Pa.meadow.y, Pa.meadow.r - 6);
    trailTo(Pa.eastwood.x, Pa.eastwood.y, Pa.eastwood.r - 3);
    trailTo(Pa.bamboo.x, Pa.bamboo.y, Pa.bamboo.r);
    trailTo(Pa.cape.x, Pa.cape.y, 8);
    trailTo(passInfo.outer.x, passInfo.outer.y, 1.5);   // 到東北山口前
    for (const id in RUIN_POS) { const f = bldgs[id].front; trailTo(f.x, f.y, 0.5); }
    // 蘆灣村自己的小徑：從井邊連到各家門口與山口內側
    { const root2 = { x: well2.x, y: well2.y + 2 }; t[I(root2.x, root2.y)] = T.PATH;
      const a2 = Object.keys(VALLEY_KIT).map((id) => bldgs[id].front).concat([passInfo.inner]);
      for (const a of a2) { const p = find(I(a.x, a.y), I(root2.x, root2.y), villageCost, { minCost: 0.6, diag: true, maxNodes: 50000 }); if (!p) { problems.push('蘆灣小徑接不到 (' + a.x + ',' + a.y + ')'); continue; } lay([I(a.x, a.y)].concat(p), T.PATH); }
      passInfo.root = root2; }

    mark('12');
    // ---------- 12. 走得到哪裡（八方向、不穿牆角） ----------
    const walk = (i) => TERR[t[i]].walk;
    const flood = (sx, sy, also) => {
      const ok = also ? (i) => walk(i) || also(i) : walk;
      const reach = new Uint8Array(N), q = new Int32Array(N); let qt = 0; const s = I(sx, sy); reach[s] = 1; q[qt++] = s;
      for (let h = 0; h < qt; h++) { const c = q[h], cx = c % W, cy = (c / W) | 0;
        for (let d = 0; d < 8; d++) { const dx = U.DX[d], dy = U.DY[d], nx = cx + dx, ny = cy + dy; if (!inb(nx, ny)) continue; const ni = I(nx, ny);
          if (reach[ni] || !ok(ni)) continue;
          if (dx && dy && (!ok(I(nx, cy)) || !ok(I(cx, ny)))) continue;
          reach[ni] = 1; q[qt++] = ni; } }
      return reach;
    };
    const homeF = bldgs.home.front;
    const reach = flood(homeF.x, homeF.y);
    const reachV = flood(passInfo.root.x, passInfo.root.y);   // 山谷裡另算一次（山口打通前，從村子走不到）
    let leak = 0; for (let i = 0; i < N; i++) if (reach[i] && reachV[i]) leak++;
    if (leak) problems.push('山谷沒有圍好：從村子走得進蘆灣村（' + leak + ' 格）');
    { const opened = flood(homeF.x, homeF.y, (i) => t[i] === T.RUBBLE);   // 山口打通以後，要真的走得進去
      if (!opened[I(passInfo.root.x, passInfo.root.y)]) problems.push('山口打通了也走不進蘆灣村'); }
    const reachMain = reach.slice();
    for (let i = 0; i < N; i++) if (reachV[i]) reach[i] = 1;   // 下面放採集點、地點時兩邊都算
    const accessOf = (i) => { const out = []; const x = i % W, y = (i / W) | 0;
      for (let d = 0; d < 8; d++) { const nx = x + U.DX[d], ny = y + U.DY[d]; if (inb(nx, ny) && reach[I(nx, ny)]) out.push(I(nx, ny)); }
      return out; };

    mark('13');
    // ---------- 13. 採集點 ----------
    // 西澗的捕魚處：沿著西澗從離西林近的那一段找起，挑一段岸邊走得到的
    { const wa = AREA_POS.west, tgt = { x: wa.x + 18, y: wa.y + 6 };
      const pts = xijianLine.map((p) => ({ x: Math.round(p[0]), y: Math.round(p[1]) })).filter((p) => inb(p.x, p.y)).sort((a, b) => Math.hypot(a.x - tgt.x, a.y - tgt.y) - Math.hypot(b.x - tgt.x, b.y - tgt.y));
      for (let k = 0; k < pts.length; k += 3) {
        const p = pts[k], ok = []; disc(p.x, p.y, 12, (x, y, i) => { if (t[i] === T.STREAM && accessOf(i).length && !ok.some((j) => Math.hypot(j % W - x, ((j / W) | 0) - y) < 3.2)) ok.push(i); });
        if (ok.length >= 3) { AREA_POS.westcreek.x = p.x; AREA_POS.westcreek.y = p.y; break; }
      } }
    const areas = {};
    for (const id in D.AREAS) {
      const a = AREA_POS[id], far = id !== 'lucove' && Math.hypot(a.x - VC.x, a.y - VC.y) > FAR_R;
      areas[id] = Object.assign({ id, x: a.x, y: a.y, r: a.r, far }, D.AREAS[id]);
    }
    const nodes = [], nodeAt = new Int16Array(N).fill(-1);
    const addNode = (o) => { o.idx = nodes.length; nodes.push(o); for (const i of o.tiles) nodeAt[i] = o.idx; };
    for (const f of FIELDS) {
      const tiles = [];
      disc(f.x, f.y, f.r * 1.5, (x, y, i) => { if (t[i] === T.FIELD) tiles.push(i); });
      fields[f.id] = tiles;
      if (!tiles.some((i) => reach[i])) problems.push('田 ' + f.id + ' 走不到');
      addNode({ id: 'rice:' + f.id, kind: 'rice', area: null, x: Math.round(f.x), y: Math.round(f.y), tiles, far: false, field: f.id, region: f.region });
    }
    addNode({ id: 'water:well', kind: 'water', area: null, x: well.x, y: well.y, tiles: [I(well.x, well.y)], far: false });
    addNode({ id: 'water:well2', kind: 'water', area: null, x: well2.x, y: well2.y, tiles: [I(well2.x, well2.y)], far: false, region: 'lu' });
    const pick = (areaId, kind, count, ok, convert) => {
      const a = areas[areaId], cand = [];
      disc(a.x, a.y, a.r, (x, y, i) => { if (nodeAt[i] < 0 && ok(i) && (TERR[t[i]].walk ? reach[i] : accessOf(i).length)) cand.push(i); });
      cand.sort((p, q) => U.hash2(p, 7, S) - U.hash2(q, 7, S));
      const got = [];
      for (const i of cand) {
        if (got.length >= count) break;
        if (got.some((j) => Math.hypot(j % W - i % W, ((j / W) | 0) - ((i / W) | 0)) < 3.2)) continue;
        got.push(i);
      }
      if (got.length < count) problems.push(a.name + ' 只放得下 ' + got.length + '/' + count + ' 處');
      got.forEach((i, k) => {
        if (convert !== undefined) t[i] = convert;
        addNode({ id: kind + ':' + areaId + ':' + k, kind, area: areaId, x: i % W, y: (i / W) | 0, tiles: [i], far: a.far });
      });
    };
    const isT = (...ks) => (i) => ks.indexOf(t[i]) >= 0;
    pick('copse', 'wood', 3, isT(T.TREE));
    pick('stony', 'stone', 3, isT(T.ROCK));
    pick('meadowNear', 'grass', 3, isT(T.GRASS), T.HERB);
    pick('creek', 'fish', 2, isT(T.STREAM));
    if (pier) {
      const e = pier.end, i = I(e.x + pier.dir.x, e.y + pier.dir.y);
      if (isBig(i)) addNode({ id: 'fish:pier:0', kind: 'fish', area: 'pier', x: e.x + pier.dir.x, y: e.y + pier.dir.y, tiles: [i], far: false });
      else problems.push('渡口盡頭不是水');
    }
    pick('north', 'stone', 4, isT(T.ROCK));
    pick('west', 'wood', 4, isT(T.TREE));
    pick('bamboo', 'wood', 3, isT(T.BAMBOO));
    pick('eastwood', 'wood', 3, isT(T.TREE));
    pick('meadow', 'grass', 4, isT(T.GRASS, T.FLOWER), T.HERB);
    pick('cape', 'fish', 3, isT(T.SHALLOW));
    pick('westcreek', 'fish', 2, isT(T.STREAM));
    pick('lucove', 'fish', 2, isT(T.SHALLOW));
    for (const n of nodes) if (n.area === 'lucove') n.region = 'lu';

    mark('14');
    // ---------- 14. 村民去的地點 ----------
    const spots = {};
    const ok = (x, y) => inb(x, y) && reach[I(x, y)];
    const side = (b) => {   // 門前旁邊一格（別讓人正好擋在門口）
      const f = b.front, o = b.out;
      for (const [x, y] of [[f.x + o.y, f.y + o.x], [f.x - o.y, f.y - o.x], [f.x + o.x + o.y, f.y + o.y + o.x], [f.x + o.x, f.y + o.y]]) if (ok(x, y)) return { x, y };
      return { x: f.x, y: f.y };
    };
    const nearest = (cx, cy, test, R) => { let bi = -1, bd = 1e9; disc(cx, cy, R || 12, (x, y, i, d) => { if (reach[i] && test(i, x, y) && d < bd) { bd = d; bi = i; } }); return bi < 0 ? null : { x: bi % W, y: (bi / W) | 0 }; };
    const adjTo = (k) => (i, x, y) => { for (let d = 0; d < 4; d++) if (inb(x + U.DX[d], y + U.DY[d]) && t[I(x + U.DX[d], y + U.DY[d])] === k) return true; return false; };
    for (const id in bldgs) spots['front:' + id] = bldgs[id].front;
    spots.teaFront = side(bldgs.tea); spots.woodYard = side(bldgs.wood); spots.herbYard = side(bldgs.herb);
    spots.plotSide = side(bldgs.nova); spots.novaFront = spots.plotSide;
    spots.aheFront = side(bldgs.ahe); spots.zhouFront = side(bldgs.fish);
    spots.wellSide = nearest(well.x - 1, well.y, (i) => t[i] === T.DIRT, 3);
    spots.boardFront = { x: board.x, y: board.y + 1 };
    market.stalls.forEach((s, k) => { spots['market' + (k + 1)] = nearest(s.x + (s.x < market.x ? -1 : 1), s.y, (i) => TERR[t[i]].walk, 3); });
    const mid = (arr, f) => { let bi = arr[0], bd = 1e9; for (const i of arr) { const d = Math.hypot(i % W - f.x, ((i / W) | 0) - f.y); if (d < bd) { bd = d; bi = i; } } return bi === undefined ? null : { x: bi % W, y: (bi / W) | 0 }; };
    spots.field1 = mid(fields.f1.filter((i) => reach[i]), FIELDS[0]); spots.field2 = mid(fields.f2.filter((i) => reach[i]), FIELDS[1]);
    spots.fieldShade = nearest(FIELDS[0].x + 7, FIELDS[0].y, (i, x, y) => t[i] !== T.FIELD && adjTo(T.FIELD)(i, x, y), 8);
    spots.fishBank = nearest(bldgs.fish.front.x - 3, bldgs.fish.front.y, (i, x, y) => adjTo(T.STREAM)(i, x, y) && t[i] !== T.BRIDGE, 10);
    spots.herbField = nearest(AREA_POS.meadowNear.x, AREA_POS.meadowNear.y + 2, (i) => t[i] === T.GRASS, 6);
    spots.clayBank = nearest(AREA_POS.stony.x + 3, AREA_POS.stony.y, (i, x, y) => adjTo(T.STREAM)(i, x, y), 9);
    if (pier) { spots.pierEnd = pier.end; spots.pierRoot = pier.root; }
    spots.marketP = nearest(market.x, market.y + 1, (i) => t[i] === T.DIRT || t[i] === T.PATH, 3);
    // 蘆灣村
    for (const id in VALLEY_KIT) spots['front:' + id] = bldgs[id].front;
    spots.luWell = nearest(well2.x - 1, well2.y, (i) => reachV[i] && TERR[t[i]].walk && t[i] !== T.WELL, 3);
    spots.luField = mid(fields.f5.filter((i) => reachV[i]), FIELDS[4]);
    spots.luShore = nearest(AREA_POS.lucove.x, AREA_POS.lucove.y, (i, x, y) => reachV[i] && (adjTo(T.SHALLOW)(i, x, y) || adjTo(T.DEEP)(i, x, y)), 10);
    spots.luGate = nearest(passInfo.inner.x - Math.round(pu.x * 2), passInfo.inner.y - Math.round(pu.y * 2), (i) => reachV[i], 4);
    spots.hunterYard = side(bldgs.hunter);
    // 村裡那座橋的兩頭（小舟家那條路上）
    { let bridge = null, bd = 1e9;
      disc(bldgs.fish.front.x, bldgs.fish.front.y, 30, (x, y, i, d) => { if (t[i] === T.BRIDGE && d < bd) { bd = d; bridge = i; } });
      if (bridge !== null) {
        const q = [bridge], seen = new Set([bridge]); let wx = null, ex = null;
        for (let h = 0; h < q.length; h++) { const c = q[h], cx = c % W, cy = (c / W) | 0;
          for (let d = 0; d < 4; d++) { const nx = cx + U.DX[d], ny = cy + U.DY[d], ni = I(nx, ny); if (seen.has(ni)) continue; seen.add(ni);
            if (t[ni] === T.BRIDGE) q.push(ni);
            else if (reach[ni]) { if (!wx || nx < wx.x) wx = { x: nx, y: ny }; if (!ex || nx > ex.x) ex = { x: nx, y: ny }; } } }
        spots.bridgeW = wx; spots.bridgeE = ex;
      } else problems.push('村裡沒有橋');
    }
    for (const k in spots) {
      const s = spots[k];
      if (!s) { problems.push('地點 ' + k + ' 找不到'); continue; }
      if (!reach[I(s.x, s.y)]) problems.push('地點 ' + k + ' 走不到 (' + s.x + ',' + s.y + ')');
    }
    for (const n of nodes) if (!n.tiles.some((i) => reach[i] || accessOf(i).length)) problems.push('採集點 ' + n.id + ' 走不到');
    for (const id in bldgs) { const f = bldgs[id].front; if (!reach[I(f.x, f.y)]) problems.push('門前 ' + id + ' 走不到'); }
    for (const id in VALLEY_KIT) { const f = bldgs[id].front; if (reachMain[I(f.x, f.y)]) problems.push('山口沒堵住：' + id); }

    mark('15');
    // ---------- 15. 野獸的棲地：整張圖上各種獸愛待的格子（走得到、不在村子與山谷裡），抽樣留下一些 ----------
    const isK = (ks) => { const m = new Uint8Array(32); for (const k of ks) m[k] = 1; return (i) => !!m[t[i]]; };
    const dRock = bfs(isK([T.ROCK]), () => true), dTree = bfs(isK([T.TREE, T.FOREST]), () => true), dMt = bfs(isK([T.MOUNTAIN, T.CLIFF]), () => true), dDen = bfs(isK([T.BAMBOO, T.FOREST]), () => true);
    const dd = (x, y, p) => Math.hypot(x - p.x, y - p.y);
    const hab = { '兔': [], '鼠': [], '鹿': [], '羊': [], '牛': [], '豬': [], '狼': [] };
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = I(x, y), k = t[i];
      if (!reachMain[i] || inValley[i]) continue;
      const fv = dd(x, y, VC); if (fv < 40) continue;
      const grass = k === T.GRASS || k === T.FLOWER, r = U.rand2(x, y, S + 91);
      if (grass && (dd(x, y, AREA_POS.meadow) < 30 || r < 0.25)) hab['兔'].push(i);
      if ((grass || k === T.GRAVEL) && dRock[i] <= 2) hab['鼠'].push(i);
      if (grass && fv > 45 && dTree[i] <= 2) hab['鹿'].push(i);
      if ((grass || k === T.GRAVEL) && (dd(x, y, AREA_POS.north) < 34 || dMt[i] <= 3)) hab['羊'].push(i);
      if (grass && fv > 45 && (dd(x, y, AREA_POS.meadow) < 26 || dd(x, y, cattle) < 22 || (dTree[i] > 5 && r < 0.2))) hab['牛'].push(i);
      if (grass && fv > 50 && dDen[i] <= 2) hab['豬'].push(i);
      if (grass && fv > 60 && (dd(x, y, AREA_POS.west) < 32 || dd(x, y, AREA_POS.eastwood) < 22 || (fv > 140 && dTree[i] <= 3))) hab['狼'].push(i);
    }
    for (const k in hab) {
      const a = hab[k], cap = 2400;
      if (a.length > cap) { const r2 = U.mulberry32(S + k.charCodeAt(0)); for (let j = 0; j < cap; j++) { const m = j + Math.floor(r2() * (a.length - j)), v = a[j]; a[j] = a[m]; a[m] = v; } a.length = cap; }
      if (a.length < 20) problems.push(D.BEASTS[k].name + '的棲地太小（' + a.length + ' 格）');
    }

    mark('end');
    const valley = { x: VC2.x, y: VC2.y, r: RV, well: well2, pond };
    const geo = Object.assign({ type }, D.GEO[type]);
    return { W, H, seed, type, geo, attempt, ver: D.MAP_VER, t, land, elev, bldgs, nodes, nodeAt, areas, spots, vc: VC, well, board, market, pier, fields, streams, reach, reachMain, reachV, inValley, problems, specs: SPECS, pass: passInfo, valley, habitats: hab };
  }

  // 種子 → 地圖。某一次的細節擺不下（例如東西掉進水裡），就換一組細節再來，地勢不變；同一個種子結果永遠一樣。
  function generate(seed) {
    seed = (seed === undefined || seed === null ? LEGACY_SEED : seed) >>> 0;
    const type = typeOf(seed);
    D.applyGeo(D.GEO[type]);   // 地名（東岬／東灘……）跟著地勢換，下面複製進 areas 的才對
    let best = null;
    for (let attempt = 0; attempt < 8; attempt++) {
      const g = build(seed, type, attempt);
      if (!g.problems.length) return g;
      if (!best || g.problems.length < best.problems.length) best = g;
    }
    return best;
  }
  const randomSeed = () => (Math.floor(Math.random() * 900000) + 100000) >>> 0;

  root.WorldGen = { generate, typeOf, randomSeed, TYPES, LEGACY_SEED, build };
})(typeof window !== 'undefined' ? window : globalThis);
