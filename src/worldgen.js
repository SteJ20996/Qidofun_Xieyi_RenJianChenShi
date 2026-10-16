// worldgen.js —— 島與村落的生成：不規則海岸、海灣、兩條溪、北嶺、林地、田、錯落的屋舍、沿地形走出來的小徑
// 固定種子，每次生成同一座島；改了這裡的規則要把 D.MAP_VER 加一。
// 不碰 DOM，Node 的檢查腳本（scripts/gen-check.mjs）也直接跑這一份。
(function (root) {
  'use strict';
  const U = root.U, D = root.D, T = D.T, TERR = D.TERR;
  const W = D.W, H = D.H, N = W * H;
  const SEED = 1016;
  const CX = 150, CY = 146;          // 島心
  const VC = { x: 146, y: 200 };     // 村心（井）

  // 屋舍：左上角、寬高（含牆）、門在哪一面、門離角落幾格
  const BLDG_SPECS = {
    home: { x: 133, y: 193, w: 5, h: 4, door: 'S', off: 2 },
    ahe: { x: 123, y: 180, w: 6, h: 4, door: 'E', off: 1 },
    herb: { x: 139, y: 181, w: 6, h: 5, door: 'S', off: 3 },
    tea: { x: 153, y: 189, w: 7, h: 5, door: 'W', off: 2 },
    wood: { x: 153, y: 207, w: 6, h: 5, door: 'N', off: 2 },
    inn: { x: 139, y: 214, w: 7, h: 5, door: 'E', off: 2 },
    fish: { x: 181, y: 206, w: 5, h: 4, door: 'W', off: 1 },
    nova: { x: 129, y: 206, w: 5, h: 4, door: 'N', off: 2 }
  };
  const FIELDS = [
    { id: 'f1', x: 113, y: 175, r: 5.4 },
    { id: 'f2', x: 126, y: 169, r: 4.6 },
    { id: 'f3', x: 115, y: 191, r: 4.8 },
    { id: 'f4', x: 121, y: 204, r: 4.2 }
  ];
  // 野外的地方：圓心與半徑；far 由離村心的距離決定
  const AREA_POS = {
    copse: { x: 141, y: 165, r: 6.5 }, stony: { x: 161, y: 176, r: 4.6 }, meadowNear: { x: 133, y: 172, r: 4.6 },
    creek: { x: 172, y: 205, r: 14 }, pier: { x: 0, y: 0, r: 6 },
    north: { x: 150, y: 66, r: 24 }, west: { x: 62, y: 142, r: 22 }, bamboo: { x: 188, y: 104, r: 10 },
    eastwood: { x: 228, y: 178, r: 15 }, meadow: { x: 82, y: 216, r: 18 }, cape: { x: 0, y: 0, r: 12 }, westcreek: { x: 80, y: 148, r: 12 }
  };
  const FAR_R = 55;

  function generate() {
    const rng = U.mulberry32(SEED);
    const t = new Uint8Array(N);
    const I = (x, y) => y * W + x;
    const inb = (x, y) => x >= 0 && y >= 0 && x < W && y < H;
    const problems = [];
    const disc = (cx, cy, r, fn) => {
      for (let y = Math.max(0, Math.floor(cy - r - 1)); y <= Math.min(H - 1, Math.ceil(cy + r + 1)); y++)
        for (let x = Math.max(0, Math.floor(cx - r - 1)); x <= Math.min(W - 1, Math.ceil(cx + r + 1)); x++) {
          const d = Math.hypot(x - cx, y - cy);
          if (d <= r) fn(x, y, I(x, y), d);
        }
    };

    // ---------- 1. 島形：幾個諧波疊出岬角與海灣，再加一層噪聲 ----------
    const land = new Uint8Array(N);
    const ph = [rng() * 6.283, rng() * 6.283, rng() * 6.283, rng() * 6.283];
    for (let y = 6; y < H - 6; y++) for (let x = 6; x < W - 6; x++) {
      const dx = x - CX, dy = (y - CY) * 1.03, d = Math.hypot(dx, dy), th = Math.atan2(dy, dx);
      let R = 116 + 11 * Math.sin(2 * th + ph[0]) + 8 * Math.sin(3 * th + ph[1]) + 6 * Math.sin(5 * th + ph[2]) + 3.5 * Math.sin(8 * th + ph[3]);
      R += (U.fbm(x / 34, y / 34, SEED + 11) - 0.5) * 44;
      if (d < Math.min(R, 138)) land[I(x, y)] = 1;
    }
    disc(VC.x, VC.y, 44, (x, y, i) => { land[i] = 1; });
    // 海灣：給最深處 P 與半徑，圓往外推，再沿外向開一道口子通到海
    const orig = land.slice();
    const bay = (px, py, r) => {
      const len = Math.hypot(px - CX, py - CY), ux = (px - CX) / len, uy = (py - CY) / len;
      const cx = px + ux * r, cy = py + uy * r;
      disc(cx, cy, r + 2, (x, y, i, d) => { if (d < r * (1 + (U.fbm(x / 6, y / 6, SEED + 13) - 0.5) * 0.35)) land[i] = 0; });
      for (let s = 0; s < 90; s++) {
        const qx = cx + ux * s, qy = cy + uy * s;
        if (!inb(Math.round(qx), Math.round(qy))) break;
        disc(qx, qy, r * 0.78, (x, y, i) => { land[i] = 0; });
        if (s > r && !orig[I(Math.round(qx), Math.round(qy))]) break;
      }
    };
    bay(172, 236, 15);   // 南灣（村子的渡口在這裡）
    bay(54, 172, 12);    // 西灣（西澗出海）
    bay(226, 84, 11);
    bay(80, 70, 12);
    bay(90, 250, 10);
    bay(258, 186, 9);

    // 只留最大的一塊陸地；陸上被圍住的海填成陸
    const comp = new Int32Array(N).fill(-1);
    let best = -1, bestN = 0, cid = 0;
    for (let s = 0; s < N; s++) {
      if (!land[s] || comp[s] >= 0) continue;
      const q = [s]; comp[s] = cid; let n = 0;
      while (q.length) {
        const c = q.pop(); n++; const cx = c % W, cy = (c / W) | 0;
        for (let d = 0; d < 4; d++) { const nx = cx + U.DX[d], ny = cy + U.DY[d]; if (!inb(nx, ny)) continue; const ni = I(nx, ny); if (land[ni] && comp[ni] < 0) { comp[ni] = cid; q.push(ni); } }
      }
      if (n > bestN) { bestN = n; best = cid; }
      cid++;
    }
    for (let i = 0; i < N; i++) if (land[i] && comp[i] !== best) land[i] = 0;
    const ocean = new Uint8Array(N);
    { const q = []; for (let x = 0; x < W; x++) { q.push(I(x, 0), I(x, H - 1)); } for (let y = 0; y < H; y++) { q.push(I(0, y), I(W - 1, y)); }
      for (const s of q) ocean[s] = 1;
      while (q.length) { const c = q.pop(), cx = c % W, cy = (c / W) | 0;
        for (let d = 0; d < 4; d++) { const nx = cx + U.DX[d], ny = cy + U.DY[d]; if (!inb(nx, ny)) continue; const ni = I(nx, ny); if (!land[ni] && !ocean[ni]) { ocean[ni] = 1; q.push(ni); } } } }
    for (let i = 0; i < N; i++) if (!land[i] && !ocean[i]) land[i] = 1;

    // 離海岸的距離（陸上）與離陸地的距離（海上）
    const bfs = (isSrc, isIn) => {
      const dist = new Int16Array(N).fill(9999), q = [];
      for (let i = 0; i < N; i++) if (isSrc(i)) { dist[i] = 0; q.push(i); }
      for (let h = 0; h < q.length; h++) { const c = q[h], cx = c % W, cy = (c / W) | 0;
        for (let d = 0; d < 4; d++) { const nx = cx + U.DX[d], ny = cy + U.DY[d]; if (!inb(nx, ny)) continue; const ni = I(nx, ny); if (isIn(ni) && dist[ni] > dist[c] + 1) { dist[ni] = dist[c] + 1; q.push(ni); } } }
      return dist;
    };
    const dCoast = bfs((i) => !land[i], (i) => !!land[i]);
    const dLand = bfs((i) => !!land[i], (i) => !land[i]);

    // ---------- 2. 地貌：北邊起山，林地、草地、沙岸 ----------
    const MOUNTS = [{ x: 150, y: 60, r: 30, h: 1.05 }, { x: 120, y: 78, r: 20, h: 0.75 }, { x: 206, y: 94, r: 16, h: 0.72 }, { x: 244, y: 136, r: 14, h: 0.62 }, { x: 86, y: 98, r: 14, h: 0.6 }];
    const WOODS = [{ x: 62, y: 142, r: 30, h: 0.32 }, { x: 228, y: 178, r: 18, h: 0.3 }, { x: 200, y: 62, r: 16, h: 0.18 }];
    const bump = (list, x, y) => { let s = 0; for (const m of list) { const d = Math.hypot(x - m.x, y - m.y) / m.r; s += m.h * Math.exp(-d * d); } return s; };
    const elev = new Float32Array(N);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = I(x, y);
      if (!land[i]) { t[i] = dLand[i] <= 3 ? T.SHALLOW : T.DEEP; continue; }
      const e = bump(MOUNTS, x, y) + (U.fbm(x / 26, y / 26, SEED + 21) - 0.5) * 0.55;
      elev[i] = e;
      let f = U.fbm(x / 30, y / 30, SEED + 31) + bump(WOODS, x, y);
      const dm = Math.hypot(x - AREA_POS.meadow.x, y - AREA_POS.meadow.y);
      const meadowK = dm < 26 ? 1 - dm / 26 : 0;
      f -= meadowK * 0.5;
      const r = U.rand2(x, y, SEED + 41);
      if (dCoast[i] <= 1 + (U.rand2(x, y, SEED + 42) < 0.5 ? 1 : 0)) {
        t[i] = e > 0.45 ? (r < 0.4 ? T.ROCK : T.GRAVEL) : T.SAND;
      } else if (e > 0.8) t[i] = T.MOUNTAIN;
      else if (e > 0.5) t[i] = r < 0.38 ? T.ROCK : r < 0.62 ? T.GRAVEL : T.GRASS;
      else if (f > 0.64) t[i] = r < 0.3 ? T.FOREST : r < 0.62 ? T.TREE : T.GRASS;
      else if (f > 0.56) t[i] = r < 0.3 ? T.TREE : T.GRASS;
      else t[i] = r < 0.012 ? T.TREE : r < 0.035 + meadowK * 0.06 ? T.FLOWER : T.GRASS;
    }
    // 竹溪：上游東岸的竹林
    disc(AREA_POS.bamboo.x, AREA_POS.bamboo.y, AREA_POS.bamboo.r + 2, (x, y, i) => {
      if (land[i] && t[i] !== T.MOUNTAIN && dCoast[i] > 2) t[i] = U.rand2(x, y, SEED + 43) < 0.55 ? T.BAMBOO : T.GRASS;
    });
    // 村子與田區清出空地
    const cleared = new Uint8Array(N);
    const clearZone = (cx, cy, r) => disc(cx, cy, r * 1.15, (x, y, i, d) => {
      if (d > r * (1 + (U.fbm(x / 8, y / 8, SEED + 45) - 0.5) * 0.3)) return;
      cleared[i] = 1;
      const k = t[i];
      if (k === T.TREE || k === T.FOREST || k === T.ROCK || k === T.MOUNTAIN || k === T.GRAVEL || k === T.BAMBOO) t[i] = T.GRASS;
    });
    clearZone(VC.x, VC.y, 38);
    clearZone(119, 184, 20);

    // ---------- 3. 溪：控制點連成曲線，再加一點蜿蜒 ----------
    const streams = [];
    const carveStream = (name, pts, w0, w1, seed) => {
      const raw = [];
      for (let k = 0; k < pts.length - 1; k++) {
        const p0 = pts[Math.max(0, k - 1)], p1 = pts[k], p2 = pts[k + 1], p3 = pts[Math.min(pts.length - 1, k + 2)];
        for (let s = 0; s < 1; s += 0.04) {
          const s2 = s * s, s3 = s2 * s;
          const cr = (a, b, c, d) => 0.5 * (2 * b + (-a + c) * s + (2 * a - 5 * b + 4 * c - d) * s2 + (-a + 3 * b - 3 * c + d) * s3);
          raw.push([cr(p0[0], p1[0], p2[0], p3[0]), cr(p0[1], p1[1], p2[1], p3[1])]);
        }
      }
      raw.push(pts[pts.length - 1].slice());
      // 往外延到海
      const a = raw[raw.length - 2], b = raw[raw.length - 1];
      let ux = b[0] - a[0], uy = b[1] - a[1]; const ul = Math.hypot(ux, uy) || 1; ux /= ul; uy /= ul;
      for (let s = 1; s < 80; s++) { const q = [b[0] + ux * s, b[1] + uy * s]; raw.push(q); if (!land[I(Math.round(q[0]), Math.round(q[1]))]) break; }
      // 沿法線蜿蜒
      const out = []; let len = 0;
      for (let k = 0; k < raw.length; k++) {
        const p = raw[k], q = raw[Math.min(raw.length - 1, k + 1)], o = raw[Math.max(0, k - 1)];
        let nx = -(q[1] - o[1]), ny = q[0] - o[0]; const nl = Math.hypot(nx, ny) || 1; nx /= nl; ny /= nl;
        if (k > 0) len += Math.hypot(p[0] - raw[k - 1][0], p[1] - raw[k - 1][1]);
        const fade = Math.min(1, k / 20);
        const off = (U.fbm(len * 0.045, 3.3, seed) - 0.5) * 7 * fade;
        out.push([p[0] + nx * off, p[1] + ny * off]);
      }
      const tiles = new Set();
      for (let k = 0; k < out.length - 1; k++) {
        const p = out[k], q = out[k + 1], seg = Math.hypot(q[0] - p[0], q[1] - p[1]), steps = Math.max(1, Math.ceil(seg / 0.25));
        const w = U.lerp(w0, w1, k / out.length);
        for (let s = 0; s <= steps; s++) {
          const x = U.lerp(p[0], q[0], s / steps), y = U.lerp(p[1], q[1], s / steps);
          disc(x, y, w, (tx, ty, i) => { if (land[i]) { t[i] = T.STREAM; tiles.add(i); } });
        }
      }
      const src = out[0];
      streams.push({ name, src: { x: Math.round(src[0]), y: Math.round(src[1]) }, tiles: [...tiles], line: out });
    };
    carveStream('青溪', [[150, 90], [160, 104], [172, 116], [165, 134], [176, 152], [171, 170], [167, 186], [173, 204], [169, 222], [172, 236]], 1.05, 1.7, SEED + 61);
    carveStream('西澗', [[96, 112], [90, 128], [82, 146], [72, 162], [60, 172]], 0.95, 1.4, SEED + 62);
    for (const s of streams) {   // 泉眼，四周一圈石
      const si = I(s.src.x, s.src.y);
      disc(s.src.x, s.src.y, 2.2, (x, y, i, d) => { if (land[i] && t[i] !== T.STREAM && d > 0.9) t[i] = U.rand2(x, y, SEED + 63) < 0.5 ? T.ROCK : T.GRAVEL; });
      t[si] = T.SPRING;
    }

    // ---------- 4. 村邊的林子、石灘、草地 ----------
    const notBuilt = (i) => t[i] !== T.STREAM && t[i] !== T.SPRING && land[i];
    { const a = AREA_POS.copse; disc(a.x, a.y, a.r, (x, y, i, d) => { if (!notBuilt(i)) return; const r = U.rand2(x, y, SEED + 71); const edge = d > a.r - 1.6;
      t[i] = edge ? (r < 0.22 ? T.TREE : T.GRASS) : (r < 0.42 ? T.TREE : r < 0.52 ? T.FOREST : T.GRASS); }); }
    { const a = AREA_POS.stony; disc(a.x, a.y, a.r, (x, y, i) => { if (!notBuilt(i)) return; const r = U.rand2(x, y, SEED + 72); t[i] = r < 0.4 ? T.ROCK : T.GRAVEL; }); }
    { const a = AREA_POS.meadowNear; disc(a.x, a.y, a.r, (x, y, i) => { if (!notBuilt(i)) return; t[i] = U.rand2(x, y, SEED + 73) < 0.08 ? T.FLOWER : T.GRASS; }); }

    // ---------- 5. 田：幾片不規則的田 ----------
    const fields = {};
    for (const f of FIELDS) {
      fields[f.id] = [];
      disc(f.x, f.y, f.r * 1.4, (x, y, i, d) => {
        if (!notBuilt(i)) return;
        const k = d / f.r + (U.fbm(x / 4, y / 4, SEED + 80 + f.id.charCodeAt(1)) - 0.5) * 0.7;
        if (k < 1) t[i] = T.FIELD;
      });
    }

    // ---------- 6. 屋舍、井、榜、集 ----------
    const bldgs = {};
    const SIDE = { N: [0, -1], S: [0, 1], W: [-1, 0], E: [1, 0] };
    for (const id in BLDG_SPECS) {
      const s = BLDG_SPECS[id], [ox, oy] = SIDE[s.door];
      for (let y = s.y - 1; y <= s.y + s.h; y++) for (let x = s.x - 1; x <= s.x + s.w; x++) {
        const i = I(x, y);
        if (!land[i] || t[i] === T.STREAM) problems.push('建築 ' + id + ' 壓到水 (' + x + ',' + y + ')');
        t[i] = T.GRASS;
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
      t[I(b.front.x, b.front.y)] = T.DIRT;
      const f2 = I(b.front.x + ox, b.front.y + oy); if (TERR[t[f2]].walk || t[f2] === T.TREE) t[f2] = T.DIRT;
    }
    const well = { x: VC.x, y: VC.y + 1 };
    disc(well.x, well.y, 2.6, (x, y, i) => { if (notBuilt(i)) t[i] = T.DIRT; });
    t[I(well.x, well.y)] = T.WELL;
    const board = { x: VC.x + 4, y: VC.y - 2 };
    t[I(board.x, board.y)] = T.BOARD; t[I(board.x, board.y + 1)] = T.DIRT;
    const market = { x: 140, y: 205, stalls: [] };
    disc(market.x, market.y, 5, (x, y, i, d) => { if (notBuilt(i) && d < 4.2 + (U.fbm(x / 3, y / 3, SEED + 90) - 0.5) * 2) t[i] = T.DIRT; });
    for (const [sx, sy] of [[-3, -2], [2, -3], [-2, 2], [3, 1]]) { const x = market.x + sx, y = market.y + sy; t[I(x, y)] = T.STALL; market.stalls.push({ x, y }); }
    // 屋前、井邊多一點院子的土色
    for (const id in bldgs) { const b = bldgs[id]; disc(b.front.x, b.front.y, 1.6, (x, y, i) => { if (t[i] === T.GRASS || t[i] === T.FLOWER) t[i] = T.DIRT; }); }

    // ---------- 7. 渡口：南灣西岸伸出一段木埠 ----------
    const pier = (() => {
      const inn = bldgs.inn.front; let bestI = -1, bestD = 1e9;
      disc(166, 244, 16, (x, y, i) => {
        if (!land[i] || !TERR[t[i]].walk || t[i] === T.STREAM) return;
        let sea = false; for (let d = 0; d < 4; d++) { const ni = I(x + U.DX[d], y + U.DY[d]); if (!land[ni]) sea = true; }
        if (!sea) return;
        let nearStream = false; disc(x, y, 3, (xx, yy, j) => { if (t[j] === T.STREAM) nearStream = true; });
        if (nearStream) return;
        const dd = Math.hypot(x - inn.x, y - inn.y); if (dd < bestD) { bestD = dd; bestI = i; }
      });
      if (bestI < 0) { problems.push('找不到渡口的岸'); return null; }
      const rx = bestI % W, ry = (bestI / W) | 0;
      let dir = null, run = 0;
      for (let d = 0; d < 4; d++) {   // 往水最深的那一面伸
        let n = 0; while (n < 8 && !land[I(rx + U.DX[d] * (n + 1), ry + U.DY[d] * (n + 1))]) n++;
        if (n > run) { run = n; dir = d; }
      }
      const tiles = [bestI]; t[bestI] = T.PIER;
      for (let k = 1; k <= Math.min(4, run - 1); k++) { const i = I(rx + U.DX[dir] * k, ry + U.DY[dir] * k); t[i] = T.PIER; tiles.push(i); }
      const end = tiles[tiles.length - 1];
      return { root: { x: rx, y: ry }, end: { x: end % W, y: (end / W) | 0 }, dir: { x: U.DX[dir], y: U.DY[dir] }, tiles };
    })();
    if (pier) { AREA_POS.pier.x = pier.end.x; AREA_POS.pier.y = pier.end.y; }

    // ---------- 8. 小徑：從井邊往各戶門口尋路，沿地形繞，重用已有的路 ----------
    const pn = new Float32Array(N);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {   // 起伏的代價：路會繞著「高處」走，自然彎曲
      const a = U.fbm(x / 13, y / 13, SEED + 51, 3), b = U.fbm(x / 5, y / 5, SEED + 52, 2);
      pn[I(x, y)] = a * a * 10 + b * 1.4;
    }
    const find = U.makePather(W, H);
    const pathCost = (wild) => (i) => {
      switch (t[i]) {
        case T.PATH: case T.BRIDGE: case T.PIER: return 0.6;
        case T.TRAIL: return wild ? 0.7 : 1.2;
        case T.DIRT: return 1.5;
        case T.GRASS: case T.FLOWER: case T.HERB: return 2.2 + pn[i];
        case T.SAND: case T.GRAVEL: return 3 + pn[i];
        case T.FIELD: return 40;
        case T.STREAM: return wild ? 22 : 30;
        case T.TREE: return wild ? 9 : 8;
        case T.BAMBOO: return 10;
        case T.FOREST: return 14;
        case T.ROCK: return 16;
        default: return Infinity;
      }
    };
    // 鋪路：溪上變橋；斜著走的兩格之間若有一側走不過去（溪、樹），補一格，讓村民走得過（不穿牆角）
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
      else t[i] = kind;
    };
    const lay = (path, kind) => {
      for (const i of path) put(i, kind);
      for (let k = 1; k < path.length; k++) fixCorner(path[k - 1], path[k], kind);
    };
    const rootTile = { x: well.x, y: well.y + 2 };
    const anchors = [];
    for (const id in bldgs) anchors.push(bldgs[id].front);
    anchors.push({ x: board.x, y: board.y + 1 }, { x: market.x, y: market.y });
    if (pier) anchors.push(pier.root);
    anchors.sort((a, b) => Math.hypot(a.x - rootTile.x, a.y - rootTile.y) - Math.hypot(b.x - rootTile.x, b.y - rootTile.y));
    t[I(rootTile.x, rootTile.y)] = T.PATH;
    const villageCost = pathCost(false);
    for (const a of anchors) {
      const p = find(I(a.x, a.y), I(rootTile.x, rootTile.y), villageCost, { minCost: 0.6, diag: true });
      if (!p) { problems.push('小徑接不到 (' + a.x + ',' + a.y + ')'); continue; }
      lay([I(a.x, a.y)].concat(p), T.PATH);
    }
    // 往野外的徑：只畫淡淡一道，到了地方附近就散掉
    const wildCost = pathCost(true);
    const trailTo = (cx, cy, stopR) => {
      const p = find(I(rootTile.x, rootTile.y), (i) => Math.hypot(i % W - cx, ((i / W) | 0) - cy) <= stopR, wildCost,
        { minCost: 0.6, diag: true, h: (i) => Math.max(0, Math.hypot(i % W - cx, ((i / W) | 0) - cy) - stopR) * 0.6 });
      if (!p) { problems.push('野徑走不到 (' + cx + ',' + cy + ')'); return; }
      lay([I(rootTile.x, rootTile.y)].concat(p), T.TRAIL);
    };
    // 東岬：島最東邊的海岸
    let capeX = 0, capeY = 0;
    for (let y = 100; y < 220; y++) for (let x = W - 1; x > capeX; x--) if (land[I(x, y)]) { if (x > capeX) { capeX = x; capeY = y; } break; }
    AREA_POS.cape.x = capeX - 4; AREA_POS.cape.y = capeY;
    const P = AREA_POS;
    trailTo(P.copse.x, P.copse.y, P.copse.r - 1);
    trailTo(P.stony.x, P.stony.y, P.stony.r);
    trailTo(152, 94, 3);                          // 沿溪往北到泉眼下
    trailTo(P.north.x, P.north.y + 6, 14);
    trailTo(P.west.x, P.west.y, P.west.r - 6);
    trailTo(P.meadow.x, P.meadow.y, P.meadow.r - 6);
    trailTo(P.eastwood.x, P.eastwood.y, P.eastwood.r - 3);
    trailTo(P.bamboo.x, P.bamboo.y, P.bamboo.r);
    trailTo(P.cape.x, P.cape.y, 8);

    // ---------- 9. 走得到哪裡（八方向、不穿牆角） ----------
    const walk = (i) => TERR[t[i]].walk;
    const reach = new Uint8Array(N);
    const homeF = bldgs.home.front;
    { const s = I(homeF.x, homeF.y), q = [s]; reach[s] = 1;
      for (let h = 0; h < q.length; h++) { const c = q[h], cx = c % W, cy = (c / W) | 0;
        for (let d = 0; d < 8; d++) { const dx = U.DX[d], dy = U.DY[d], nx = cx + dx, ny = cy + dy; if (!inb(nx, ny)) continue; const ni = I(nx, ny);
          if (reach[ni] || !walk(ni)) continue;
          if (dx && dy && (!walk(I(nx, cy)) || !walk(I(cx, ny)))) continue;
          reach[ni] = 1; q.push(ni); } } }
    const accessOf = (i) => { const out = []; const x = i % W, y = (i / W) | 0;
      for (let d = 0; d < 8; d++) { const nx = x + U.DX[d], ny = y + U.DY[d]; if (inb(nx, ny) && reach[I(nx, ny)]) out.push(I(nx, ny)); }
      return out; };

    // ---------- 10. 採集點 ----------
    const areas = {};
    for (const id in D.AREAS) {
      const a = AREA_POS[id], far = Math.hypot(a.x - VC.x, a.y - VC.y) > FAR_R;
      areas[id] = Object.assign({ id, x: a.x, y: a.y, r: a.r, far }, D.AREAS[id]);
    }
    const nodes = [], nodeAt = new Int16Array(N).fill(-1);
    const addNode = (o) => { o.idx = nodes.length; nodes.push(o); for (const i of o.tiles) nodeAt[i] = o.idx; };
    for (const f of FIELDS) {
      const tiles = fields[f.id].length ? fields[f.id] : [];
      disc(f.x, f.y, f.r * 1.5, (x, y, i) => { if (t[i] === T.FIELD) tiles.push(i); });
      fields[f.id] = tiles;
      if (!tiles.some((i) => reach[i])) problems.push('田 ' + f.id + ' 走不到');
      addNode({ id: 'rice:' + f.id, kind: 'rice', area: null, x: f.x, y: f.y, tiles, far: false, field: f.id });
    }
    addNode({ id: 'water:well', kind: 'water', area: null, x: well.x, y: well.y, tiles: [I(well.x, well.y)], far: false });
    const pick = (areaId, kind, count, ok, convert) => {
      const a = areas[areaId], cand = [];
      disc(a.x, a.y, a.r, (x, y, i) => { if (nodeAt[i] < 0 && ok(i) && (TERR[t[i]].walk ? reach[i] : accessOf(i).length)) cand.push(i); });
      cand.sort((p, q) => U.hash2(p, 7, SEED) - U.hash2(q, 7, SEED));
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
      if (!land[i]) addNode({ id: 'fish:pier:0', kind: 'fish', area: 'pier', x: e.x + pier.dir.x, y: e.y + pier.dir.y, tiles: [i], far: false });
      else problems.push('渡口盡頭不是水');
    }
    pick('north', 'stone', 4, isT(T.ROCK));
    pick('west', 'wood', 4, isT(T.TREE));
    pick('bamboo', 'wood', 3, isT(T.BAMBOO));
    pick('eastwood', 'wood', 3, isT(T.TREE));
    pick('meadow', 'grass', 4, isT(T.GRASS, T.FLOWER), T.HERB);
    pick('cape', 'fish', 3, isT(T.SHALLOW));
    pick('westcreek', 'fish', 2, isT(T.STREAM));

    // ---------- 11. 村民去的地點 ----------
    const spots = {};
    const ok = (x, y) => inb(x, y) && reach[I(x, y)];
    const side = (b) => {   // 門前旁邊一格（別讓人正好擋在門口）
      const f = b.front, o = b.out;
      for (const [x, y] of [[f.x + o.y, f.y + o.x], [f.x - o.y, f.y - o.x], [f.x + o.x + o.y, f.y + o.y + o.x], [f.x + o.x, f.y + o.y]]) if (ok(x, y)) return { x, y };
      return { x: f.x, y: f.y };
    };
    const nearest = (cx, cy, test, R) => { let bi = -1, bd = 1e9; disc(cx, cy, R || 12, (x, y, i, d) => { if (reach[i] && test(i, x, y) && d < bd) { bd = d; bi = i; } }); return bi < 0 ? null : { x: bi % W, y: (bi / W) | 0 }; };
    const adjTo = (k) => (i, x, y) => { for (let d = 0; d < 4; d++) if (t[I(x + U.DX[d], y + U.DY[d])] === k) return true; return false; };
    for (const id in bldgs) spots['front:' + id] = bldgs[id].front;
    spots.teaFront = side(bldgs.tea); spots.woodYard = side(bldgs.wood); spots.herbYard = side(bldgs.herb);
    spots.plotSide = side(bldgs.nova); spots.novaFront = spots.plotSide;
    spots.aheFront = side(bldgs.ahe); spots.zhouFront = side(bldgs.fish);
    spots.wellSide = nearest(well.x - 1, well.y, (i) => t[i] === T.DIRT, 3);
    spots.boardFront = { x: board.x, y: board.y + 1 };
    market.stalls.forEach((s, k) => { spots['market' + (k + 1)] = nearest(s.x + (s.x < market.x ? -1 : 1), s.y, (i) => TERR[t[i]].walk, 3); });
    const f1 = fields.f1.filter((i) => reach[i]), f2 = fields.f2.filter((i) => reach[i]);
    const mid = (arr, f) => { let bi = arr[0], bd = 1e9; for (const i of arr) { const d = Math.hypot(i % W - f.x, ((i / W) | 0) - f.y); if (d < bd) { bd = d; bi = i; } } return { x: bi % W, y: (bi / W) | 0 }; };
    spots.field1 = mid(f1, FIELDS[0]); spots.field2 = mid(f2, FIELDS[1]);
    spots.fieldShade = nearest(FIELDS[0].x + 7, FIELDS[0].y, (i, x, y) => t[i] !== T.FIELD && adjTo(T.FIELD)(i, x, y), 8);
    spots.fishBank = nearest(bldgs.fish.front.x - 3, bldgs.fish.front.y, (i, x, y) => adjTo(T.STREAM)(i, x, y) && t[i] !== T.BRIDGE, 10);
    spots.herbField = nearest(AREA_POS.meadowNear.x, AREA_POS.meadowNear.y + 2, (i) => t[i] === T.GRASS, 6);
    spots.clayBank = nearest(AREA_POS.stony.x + 3, AREA_POS.stony.y, (i, x, y) => adjTo(T.STREAM)(i, x, y), 9);
    if (pier) { spots.pierEnd = pier.end; spots.pierRoot = pier.root; }
    // 村裡那座橋的兩頭（小舟家那條路上）
    { let bridge = null, bd = 1e9;
      for (let i = 0; i < N; i++) if (t[i] === T.BRIDGE) { const d = Math.hypot(i % W - bldgs.fish.front.x, ((i / W) | 0) - bldgs.fish.front.y); if (d < bd) { bd = d; bridge = i; } }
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

    return { W, H, seed: SEED, ver: D.MAP_VER, t, land, elev, bldgs, nodes, nodeAt, areas, spots, vc: VC, well, board, market, pier, fields, streams, reach, problems, specs: BLDG_SPECS };
  }

  root.WorldGen = { generate, VC, BLDG_SPECS };
})(typeof window !== 'undefined' ? window : globalThis);
