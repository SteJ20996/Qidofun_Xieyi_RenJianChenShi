// util.js —— 基礎工具：雜湊、可播種隨機數、噪聲、最小堆、格子尋路、遊程編碼
// 所有模組都掛在全域物件上（瀏覽器是 window，Node 檢查腳本是 globalThis），不需要打包器。
(function (root) {
  'use strict';
  const U = {};

  // 二維整數雜湊 → 32 位無號整數。地圖的「隨機」都由 (x, y, seed) 決定，可重現。
  U.hash2 = function (x, y, seed) {
    let h = Math.imul(x | 0, 0x27d4eb2d) ^ Math.imul(y | 0, 0x165667b1) ^ Math.imul(seed | 0, 0x9e3779b1);
    h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
    h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
    return (h ^ (h >>> 16)) >>> 0;
  };
  U.rand2 = (x, y, seed) => U.hash2(x, y, seed) / 4294967296;

  U.mulberry32 = function (a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };

  U.lerp = (a, b, t) => a + (b - a) * t;
  U.clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
  U.smoothstep = (e0, e1, x) => { const t = U.clamp((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); };
  U.cheb = (ax, ay, bx, by) => Math.max(Math.abs(ax - bx), Math.abs(ay - by));
  U.dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);

  // 梯度噪聲（排列表＋預先算好的梯度，每個種子一張表），約 [-0.71, 0.71]
  const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
  const tables = new Map();
  function table(seed) {
    let tb = tables.get(seed);
    if (tb) return tb;
    const rnd = U.mulberry32(seed * 2654435761 >>> 0), p = new Uint8Array(256);
    for (let i = 0; i < 256; i++) p[i] = i;
    for (let i = 255; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)), v = p[i]; p[i] = p[j]; p[j] = v; }
    const perm = new Uint8Array(512), gx = new Float32Array(256), gy = new Float32Array(256);
    for (let i = 0; i < 512; i++) perm[i] = p[i & 255];
    for (let i = 0; i < 256; i++) { const a = rnd() * Math.PI * 2; gx[i] = Math.cos(a); gy[i] = Math.sin(a); }
    tb = { perm, gx, gy }; tables.set(seed, tb);
    return tb;
  }
  U.noise2 = function (x, y, seed) {
    const tb = table(seed), perm = tb.perm, gx = tb.gx, gy = tb.gy;
    const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0, u = fade(fx), v = fade(fy);
    const xi = x0 & 255, yi = y0 & 255;
    const a = perm[xi + perm[yi]], b = perm[xi + 1 + perm[yi]], c = perm[xi + perm[yi + 1]], d = perm[xi + 1 + perm[yi + 1]];
    const n00 = gx[a] * fx + gy[a] * fy, n10 = gx[b] * (fx - 1) + gy[b] * fy;
    const n01 = gx[c] * fx + gy[c] * (fy - 1), n11 = gx[d] * (fx - 1) + gy[d] * (fy - 1);
    const top = n00 + (n10 - n00) * u, bot = n01 + (n11 - n01) * u;
    return top + (bot - top) * v;
  };
  // 分形噪聲，歸一到 [0, 1]，中心約 0.5
  U.fbm = function (x, y, seed, octaves) {
    octaves = octaves || 4;
    let amp = 1, freq = 1, sum = 0, norm = 0;
    for (let i = 0; i < octaves; i++) {
      sum += amp * U.noise2(x * freq + i * 17.3, y * freq - i * 11.7, seed + i * 101);
      norm += amp; amp *= 0.5; freq *= 2;
    }
    return U.clamp((sum / norm) / 0.62 * 0.5 + 0.5, 0, 1);
  };

  // 最小堆：存格子編號，依優先值排序
  class Heap {
    constructor() { this.ids = []; this.pri = []; }
    get size() { return this.ids.length; }
    push(id, p) {
      const ids = this.ids, pri = this.pri; let i = ids.length; ids.push(id); pri.push(p);
      while (i > 0) { const j = (i - 1) >> 1; if (pri[j] <= p) break; ids[i] = ids[j]; pri[i] = pri[j]; i = j; }
      ids[i] = id; pri[i] = p;
    }
    pop() {
      const ids = this.ids, pri = this.pri, top = ids[0], lastId = ids.pop(), lastP = pri.pop(), n = ids.length;
      if (n > 0) {
        let i = 0;
        for (;;) {
          let c = 2 * i + 1; if (c >= n) break;
          if (c + 1 < n && pri[c + 1] < pri[c]) c++;
          if (pri[c] >= lastP) break;
          ids[i] = ids[c]; pri[i] = pri[c]; i = c;
        }
        ids[i] = lastId; pri[i] = lastP;
      }
      return top;
    }
  }
  U.Heap = Heap;

  // 格子尋路（A*）。cost(i) 回傳走進格子 i 的代價，Infinity 表示不能走。
  // diag：允許斜走；斜走時兩側直向的格子都得能走（不穿牆角）。
  // goal 可以是格子編號，或 (i) => bool；h(i) 是到目標的估計（要不高估）。
  // 回傳從起點（不含）到終點（含）的格子編號陣列；找不到回傳 null。
  const SQ2 = Math.SQRT2;
  U.makePather = function (W, H) {
    const N = W * H, g = new Float64Array(N), came = new Int32Array(N), stamp = new Uint32Array(N), closed = new Uint32Array(N);
    let gen = 0;
    return function find(start, goal, cost, opt) {
      opt = opt || {};
      const diag = !!opt.diag, maxNodes = opt.maxNodes || N, minCost = opt.minCost || 1;
      const goalFn = typeof goal === 'function' ? goal : null;
      const gx = goalFn ? 0 : goal % W, gy = goalFn ? 0 : (goal / W) | 0;
      const h = opt.h || (goalFn ? () => 0 : (i) => {
        const dx = Math.abs(i % W - gx), dy = Math.abs(((i / W) | 0) - gy);
        return (diag ? (Math.max(dx, dy) + (SQ2 - 1) * Math.min(dx, dy)) : dx + dy) * minCost;
      });
      gen++;
      const heap = new Heap();
      g[start] = 0; came[start] = -1; stamp[start] = gen; heap.push(start, h(start));
      let seen = 0;
      while (heap.size) {
        const cur = heap.pop();
        if (closed[cur] === gen) continue;
        closed[cur] = gen;
        if (goalFn ? goalFn(cur) : cur === goal) {
          const out = []; let k = cur;
          while (k !== start) { out.push(k); k = came[k]; }
          return out.reverse();
        }
        if (++seen > maxNodes) return null;
        const cx = cur % W, cy = (cur / W) | 0, gc = g[cur];
        for (let d = 0; d < (diag ? 8 : 4); d++) {
          const dx = DX[d], dy = DY[d], nx = cx + dx, ny = cy + dy;
          if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
          const ni = ny * W + nx;
          if (closed[ni] === gen) continue;
          let c = cost(ni);
          if (!(c < Infinity)) continue;
          if (dx && dy) {
            if (!(cost(cy * W + nx) < Infinity) || !(cost(ny * W + cx) < Infinity)) continue;   // 不穿牆角
            c *= SQ2;
          }
          const ng = gc + c;
          if (stamp[ni] !== gen || ng < g[ni]) {
            stamp[ni] = gen; g[ni] = ng; came[ni] = cur; heap.push(ni, ng + h(ni));
          }
        }
      }
      return null;
    };
  };
  const DX = [1, -1, 0, 0, 1, 1, -1, -1], DY = [0, 0, 1, -1, 1, -1, 1, -1];
  U.DX = DX; U.DY = DY;

  // 0/1 陣列的遊程編碼（存檔用）：「值,長度;值,長度」壓成 base36
  U.rleEncode = function (arr) {
    const out = []; let cur = arr[0] ? 1 : 0, run = 0;
    for (let i = 0; i < arr.length; i++) {
      const v = arr[i] ? 1 : 0;
      if (v === cur) run++; else { out.push(run.toString(36)); cur = v; run = 1; }
    }
    out.push(run.toString(36));
    return (arr[0] ? '1' : '0') + ':' + out.join('.');
  };
  U.rleDecode = function (s, n) {
    const a = new Uint8Array(n);
    if (typeof s !== 'string' || s.indexOf(':') < 0) return a;
    let v = s[0] === '1' ? 1 : 0, i = 0;
    for (const part of s.slice(2).split('.')) {
      const run = parseInt(part, 36) || 0;
      if (v) a.fill(1, i, Math.min(n, i + run));
      i += run; v ^= 1;
      if (i >= n) break;
    }
    return a;
  };

  U.pad2 = (n) => (n < 10 ? '0' : '') + n;
  root.U = U;
})(typeof window !== 'undefined' ? window : globalThis);
