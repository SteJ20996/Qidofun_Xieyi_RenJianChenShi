// world.js —— 執行中的世界：地形（可變的那一層）、尋路、採集點的當日次數、踩出來的小徑、走過的地方、新屋落成、屋內格局
(function (root) {
  'use strict';
  const U = root.U, D = root.D, T = D.T, TERR = D.TERR;

  function parseInterior(id) {
    const rows = D.INTERIORS[id], h = rows.length, w = rows[0].length;
    const o = { id, w, h, rows, door: null, entry: null, seats: [], furn: [] };
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const c = rows[y][x];
      if (c === 'D') o.door = { x, y };
      else if (c === 'N') o.seats.push({ x, y });
      else if (D.FURN[c]) o.furn.push({ x, y, code: c });
    }
    o.entry = { x: o.door.x, y: o.door.y - 1 };
    // 主人位子以外，再找幾格空地給客人坐（凳、桌邊）
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
      if (rows[y][x] !== '.') continue;
      const nearSeat = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => 'UTYR'.indexOf(rows[y + dy][x + dx]) >= 0);
      if (nearSeat && !(x === o.entry.x && y === o.entry.y)) o.seats.push({ x, y });
    }
    o.cell = (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? '#' : rows[y][x]);
    o.walk = (x, y) => { const c = o.cell(x, y); return c === '.' || c === 'N' || c === 'D'; };
    return o;
  }

  class World {
    constructor(gen) {
      this.gen = gen; this.W = gen.W; this.H = gen.H; this.N = gen.W * gen.H;
      this.t = gen.t.slice();
      this.bldgs = gen.bldgs; this.nodes = gen.nodes; this.nodeAt = gen.nodeAt;
      this.areas = gen.areas; this.spots = gen.spots; this.well = gen.well; this.board = gen.board; this.market = gen.market; this.pier = gen.pier;
      this.foot = new Uint16Array(this.N);
      this.trails = new Set();
      this.explored = new Uint8Array(this.N);
      this.exploreDirty = [];
      this.ex = { x0: 1e9, y0: 1e9, x1: -1, y1: -1 };   // 走過的地方的外框（全圖只框這一塊）
      this.uses = {};
      this.bonus = { rice: 0, fish: 0 };
      this.novaBuilt = false;
      this.passOpen = false; this.wellFixed = false;
      this.restored = new Set();   // 修好的棄屋
      this.fert = {};              // 施過骨粉的田：節點 → 到第幾天為止
      this.pass = gen.pass; this.valley = gen.valley; this.habitats = gen.habitats;
      this.changed = [];          // 地形改過的格子（給畫面更新淡彩與地圖）
      this.find = U.makePather(this.W, this.H);
      this.interiors = {};
      for (const id in D.INTERIORS) this.interiors[id] = parseInterior(id);
      this.doorAt = new Map();
      for (const id in this.bldgs) { const b = this.bldgs[id]; this.doorAt.set(this.i(b.door.x, b.door.y), id); }
      const self = this;
      this.npcCost = (i) => TERR[self.t[i]].cost;
      this.playerCost = (i) => { const k = self.t[i]; return TERR[k].walk ? (k === T.FIELD ? 1.2 : 1) : Infinity; };
    }
    i(x, y) { return y * this.W + x; }
    inb(x, y) { return x >= 0 && y >= 0 && x < this.W && y < this.H; }
    at(x, y) { return this.inb(x, y) ? this.t[this.i(x, y)] : T.DEEP; }
    walk(x, y) { return this.inb(x, y) && TERR[this.t[this.i(x, y)]].walk; }
    // 從 (sx,sy) 斜走到 (sx+dx, sy+dy)：兩側都要能走（不穿牆角）
    canStep(sx, sy, dx, dy) {
      if (!this.walk(sx + dx, sy + dy)) return false;
      if (dx && dy && (!this.walk(sx + dx, sy) || !this.walk(sx, sy + dy))) return false;
      return true;
    }
    toXY(path) { return path.map((i) => ({ x: i % this.W, y: (i / this.W) | 0 })); }
    // 村民的路：偏好小徑與橋，少踩田
    pathNPC(sx, sy, tx, ty) {
      if (sx === tx && sy === ty) return [];
      const p = this.find(this.i(sx, sy), this.i(tx, ty), this.npcCost, { diag: true, minCost: 1, maxNodes: 60000 });
      return p ? this.toXY(p) : null;
    }
    // 玩家點地圖：最短路（在全圖上點遠處時，搜尋的格子數放寬）
    pathPlayer(sx, sy, tx, ty, maxNodes) {
      if (sx === tx && sy === ty) return [];
      const p = this.find(this.i(sx, sy), this.i(tx, ty), this.playerCost, { diag: true, minCost: 1, maxNodes: maxNodes || 90000 });
      return p ? this.toXY(p) : null;
    }
    // 走到某一格旁邊（那一格本身不能走：人、門、井、樹……）
    pathNextTo(sx, sy, tx, ty) {
      if (U.cheb(sx, sy, tx, ty) <= 1 && !(sx === tx && sy === ty)) return [];
      const W = this.W, self = this;
      const goal = (i) => U.cheb(i % W, (i / W) | 0, tx, ty) <= 1 && i !== self.i(tx, ty);
      const h = (i) => Math.max(0, U.cheb(i % W, (i / W) | 0, tx, ty) - 1);
      const p = this.find(this.i(sx, sy), goal, this.playerCost, { diag: true, h, maxNodes: 90000 });
      return p ? this.toXY(p) : null;
    }

    // 有人走過一格：草地被踩多了就成小徑
    stepOn(x, y) {
      const i = this.i(x, y), k = this.t[i];
      if (k !== T.GRASS && k !== T.FLOWER) return;
      if (this.foot[i] < 65535) this.foot[i]++;
      if (this.foot[i] >= D.TRAIL_AT) { this.t[i] = T.TRAIL; this.trails.add(i); this.changed.push(i); }
    }
    explore(px, py, r) {
      const r2 = r * r, e = this.ex;
      if (px - r < e.x0) e.x0 = Math.max(0, px - r); if (py - r < e.y0) e.y0 = Math.max(0, py - r);
      if (px + r > e.x1) e.x1 = Math.min(this.W - 1, px + r); if (py + r > e.y1) e.y1 = Math.min(this.H - 1, py + r);
      for (let y = Math.max(0, py - r); y <= Math.min(this.H - 1, py + r); y++) for (let x = Math.max(0, px - r); x <= Math.min(this.W - 1, px + r); x++) {
        const dx = x - px, dy = y - py; if (dx * dx + dy * dy > r2) continue;
        const i = this.i(x, y); if (!this.explored[i]) { this.explored[i] = 1; this.exploreDirty.push(i); }
      }
    }

    // ---------- 採集點 ----------
    nodeOf(x, y) { if (!this.inb(x, y)) return null; const k = this.nodeAt[this.i(x, y)]; return k >= 0 ? this.nodes[k] : null; }
    perOf(node, day) {
      let n = D.GATHER[node.kind].per + (this.bonus[node.kind] || 0);
      if (node.id === 'water:well' && this.wellFixed) n += 2;
      if (node.kind === 'rice' && day !== undefined && this.fert[node.id] >= day) n += 1;
      if (node.kind === 'rice' && this.raided && this.raided.node === node.id && this.raided.day === day) n = Math.max(0, n - 2);   // 被野豬拱了
      return n;
    }
    usedOf(node, day) { const u = this.uses[node.id]; return u && u.d === day ? u.n : 0; }
    leftOf(node, day) { return Math.max(0, this.perOf(node, day) - this.usedOf(node, day)); }
    use(node, day) { const u = this.uses[node.id]; if (u && u.d === day) u.n++; else this.uses[node.id] = { d: day, n: 1 }; }

    // ---------- 南街添屋：材料齊了，地基上立起一間屋 ----------
    buildNova() {
      if (this.novaBuilt) return false;
      const b = this.bldgs.nova;
      for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) {
        const edge = x === b.x || y === b.y || x === b.x + b.w - 1 || y === b.y + b.h - 1, i = this.i(x, y);
        this.t[i] = edge ? T.WALL : T.BODY; this.changed.push(i);
      }
      const di = this.i(b.door.x, b.door.y); this.t[di] = T.DOOR; this.changed.push(di);
      this.novaBuilt = true;
      return true;
    }
    // 開東北山口：坍石清掉，鋪成野徑
    openPass() {
      if (this.passOpen) return false;
      // 中間鋪一道路，兩旁是撬開後的碎石
      const a = this.pass.inner, b = this.pass.outer, vx = b.x - a.x, vy = b.y - a.y, L2 = vx * vx + vy * vy;
      for (const i of this.pass.tiles) {
        const x = i % this.W, y = (i / this.W) | 0, k = U.clamp(((x - a.x) * vx + (y - a.y) * vy) / L2, 0, 1), d = Math.hypot(x - a.x - vx * k, y - a.y - vy * k);
        this.t[i] = d <= 0.75 ? T.TRAIL : T.GRAVEL; this.changed.push(i);
      }
      this.passOpen = true;
      return true;
    }
    // 修好棄屋：塌掉的牆補回去
    restoreRuin(id) {
      if (this.restored.has(id) || !this.bldgs[id] || !this.bldgs[id].shards) return false;
      for (const i of this.bldgs[id].shards) { this.t[i] = T.WALL; this.changed.push(i); }
      this.restored.add(id);
      return true;
    }
    exploredBox() {
      const e = this.ex;
      if (e.x1 < 0) { const v = this.gen.vc; return { x0: v.x - 40, y0: v.y - 40, x1: v.x + 40, y1: v.y + 40 }; }
      return e;
    }
    inValley(x, y) { return this.inb(x, y) && !!this.gen.inValley[this.i(x, y)]; }
    bldgAtDoor(x, y) { return this.inb(x, y) ? this.doorAt.get(this.i(x, y)) || null : null; }
    isOpen(id) { return id !== 'nova' || this.novaBuilt; }

    // 離 (x,y) 最近、走得到的一格（舊存檔把人放在牆裡、海裡時用）
    nearestWalk(x, y) {
      x = U.clamp(x | 0, 0, this.W - 1); y = U.clamp(y | 0, 0, this.H - 1);
      if (this.walk(x, y)) return { x, y };
      for (let r = 1; r < 40; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        if (this.walk(x + dx, y + dy)) return { x: x + dx, y: y + dy };
      }
      return Object.assign({}, this.bldgs.home.front);
    }

    toJSON() {
      const foot = [];
      for (let i = 0; i < this.N; i++) if (this.foot[i] >= 3 && this.t[i] !== T.TRAIL) foot.push(i, this.foot[i]);
      return { uses: this.uses, foot, trails: [...this.trails], explored: U.rleEncode(this.explored), novaBuilt: this.novaBuilt,
        passOpen: this.passOpen, wellFixed: this.wellFixed, restored: [...this.restored], fert: this.fert };
    }
    load(o, sameMap) {
      this.uses = (o && o.uses) || {};
      if (o && o.novaBuilt) this.buildNova();
      if (o && o.passOpen) this.openPass();
      if (o && o.wellFixed) this.wellFixed = true;
      if (o && Array.isArray(o.restored)) for (const id of o.restored) this.restoreRuin(id);
      if (o && o.fert) this.fert = o.fert;
      if (!o || !sameMap) return;   // 地圖改過：踩出的小徑與走過的地方作廢，其他照舊
      if (Array.isArray(o.foot)) for (let k = 0; k + 1 < o.foot.length; k += 2) { const i = o.foot[k]; if (i >= 0 && i < this.N) this.foot[i] = o.foot[k + 1]; }
      if (Array.isArray(o.trails)) for (const i of o.trails) { if (this.t[i] === T.GRASS || this.t[i] === T.FLOWER) { this.t[i] = T.TRAIL; this.trails.add(i); } }
      if (o.explored) {
        this.explored = U.rleDecode(o.explored, this.N);
        const e = this.ex;
        for (let i = 0; i < this.N; i++) if (this.explored[i]) { const x = i % this.W, y = (i / this.W) | 0; if (x < e.x0) e.x0 = x; if (x > e.x1) e.x1 = x; if (y < e.y0) e.y0 = y; if (y > e.y1) e.y1 = y; }
      }
    }
  }

  root.World = World;
})(typeof window !== 'undefined' ? window : globalThis);
