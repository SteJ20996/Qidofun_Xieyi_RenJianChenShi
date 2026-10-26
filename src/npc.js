// npc.js —— 村民：照作息自己過日子。到了時辰就沿路走去下一個地方；進屋就從戶外消失，出門從自家門口出來。
// 時間單位是遊戲分鐘，所以睡覺、歇息快轉時直接一分鐘一分鐘推進就好。
(function (root) {
  'use strict';
  const U = root.U, D = root.D;
  const SQ2 = Math.SQRT2;

  class Villager {
    constructor(def, k) {
      this.def = def; this.id = def.id; this.k = k; this.name = def.name; this.ch = def.ch;
      this.active = !def.late;
      this.x = 0; this.y = 0; this.px = 0; this.py = 0;   // 現在站的格子、上一格（畫面內插用）
      this.path = []; this.prog = 0;
      this.inside = null;    // 在哪間屋裡
      this.away = false;     // 不在這一帶（過路貨郎不來的日子）
      this.destKey = ''; this.dest = null; this.block = null;
      this.fidgetT = 0; this.home = def.home;
      this.arriveDay = -1;   // 搬來那天：先走到新屋
      this.bob = k * 1.7;
    }
    get moving() { return this.path.length > 0; }
    get here() { return this.active && !this.away; }
    // 畫面上的位置（格子座標，含走到一半）
    get rx() { if (!this.path.length) return this.x; const n = this.path[0], L = (n.x !== this.x && n.y !== this.y) ? SQ2 : 1; return this.x + (n.x - this.x) * Math.min(1, this.prog / L); }
    get ry() { if (!this.path.length) return this.y; const n = this.path[0], L = (n.x !== this.x && n.y !== this.y) ? SQ2 : 1; return this.y + (n.y - this.y) * Math.min(1, this.prog / L); }
  }

  class Villagers {
    constructor(world) {
      this.world = world;
      this.list = D.NPCS.map((d, k) => new Villager(d, k));
      this.by = {}; for (const v of this.list) this.by[v.id] = v;
      this.stuck = 0;          // 找不到路、只好直接過去的次數（測試要是零）
      this.cornerCuts = 0;     // 斜穿牆角的次數（測試要是零）
      this.steps = 0; this.roadSteps = 0;   // 走了幾步、其中幾步在路上（看村民是不是走小徑）
      this.visitDay = () => true;           // 過路的人哪幾天來（由 game 設定，帶著是哪一位）
      this.absent = null;                   // 某人這天不在（例如被官差帶走），由 game 設定
      this.override = null;                 // 某人這段作息要改（例如禁字令後小舟不去集上），由 game 設定
      this.awayText = null;                 // 不在的人在做什麼
    }
    // 某天的作息：每段開始時間各錯開 -10 到 +14 分鐘（固定，同一天同一人每次一樣）
    blocksFor(v, day) {
      return v.def.sched.map((b, j) => {
        const jit = j === 0 ? 0 : (U.hash2(day, v.k * 31 + j, 4242) % 25) - 10;
        return { start: b[0] + jit, dest: b[1], act: b[2], talk: b[3], j };
      });
    }
    blockAt(v, day, min) {
      const bs = this.blocksFor(v, day); let cur = bs[0];
      for (const b of bs) if (b.start <= min) cur = b;
      if (v.arriveDay === day) return { start: 0, dest: 'arrive', act: '搬進南街的新屋', talk: 'home', j: -1 };
      // 魯生：新屋蓋好後就不必再去量地
      if (v.id === 'lu' && cur.dest === 'plotSide' && this.world.novaBuilt) return Object.assign({}, cur, { dest: 'woodYard', act: '在木坊前修木器', talk: 'work' });
      if (this.override) { const o = this.override(v, cur, day, min); if (o) return o; }
      return cur;
    }
    // 把去處解成：{inside: 屋} 或 {x, y}
    resolve(v, b, day, min) {
      const S = this.world.spots, d = b.dest;
      if (d === 'away' || (v.def.visitor && !this.visitDay(day, v)) || (this.absent && this.absent(v, day))) return { away: true, key: 'away' };
      if (d === 'arrive') return { inside: 'nova', key: 'in:nova' };
      if (d === 'in') return { inside: v.home, key: 'in:' + v.home };
      if (typeof d === 'string' && d.indexOf('in:') === 0) { const id = d.slice(3); return this.world.isOpen(id) ? { inside: id, key: d } : { inside: v.home, key: 'in:' + v.home }; }
      if (d === 'visit') { const name = day % 2 ? 'aheFront' : 'zhouFront', s = S[name]; return { x: s.x, y: s.y, key: name, spot: name }; }
      if (Array.isArray(d)) {
        const list = d.slice(1), k = Math.floor(Math.max(0, min - b.start) / 40) % list.length, name = list[k], s = S[name];
        return { x: s.x, y: s.y, key: name, spot: name };
      }
      const s = S[d];
      return { x: s.x, y: s.y, key: d, spot: d };
    }
    // 讀檔、睡醒、新居民搬來時：直接放到此刻該在的地方
    placeAll(day, min) {
      for (const v of this.list) if (v.active) this.place(v, day, min);
    }
    place(v, day, min) {
      const b = this.blockAt(v, day, min), dest = this.resolve(v, b, day, min);
      v.block = b; v.dest = dest; v.destKey = dest.key; v.path = []; v.prog = 0; v.fidgetT = 0;
      v.away = !!dest.away;
      if (dest.away) { const e = this.world.spots.pierEnd; v.inside = null; v.x = v.px = e.x; v.y = v.py = e.y; return; }
      if (dest.inside) { const f = this.world.bldgs[dest.inside].front; v.inside = dest.inside; v.x = v.px = f.x; v.y = v.py = f.y; }
      else { v.inside = null; v.x = v.px = dest.x; v.y = v.py = dest.y; }
    }
    // 新居民搬來：從渡口上岸，走到新屋
    arrive(v, day) {
      const W = this.world, e = W.pier ? W.pier.end : W.bldgs.nova.front;
      v.active = true; v.arriveDay = day; v.inside = null; v.x = v.px = e.x; v.y = v.py = e.y; v.path = []; v.destKey = '';
    }
    update(dtMin, day, min) {
      for (const v of this.list) if (v.active) this.tick(v, dtMin, day, min);
    }
    tick(v, dtMin, day, min) {
      const W = this.world;
      const b = this.blockAt(v, day, min), dest = this.resolve(v, b, day, min);
      v.block = b;
      if (dest.key !== v.destKey) {
        v.destKey = dest.key; v.dest = dest; v.fidgetT = 0;
        if (dest.away) { v.away = true; v.path = []; v.inside = null; return; }   // 搭船走了
        if (v.away) { const e = W.spots.pierEnd; v.away = false; v.x = v.px = e.x; v.y = v.py = e.y; v.path = []; }   // 下船

        if (v.inside && dest.inside === v.inside) { v.path = []; return; }
        if (v.inside) { const f = W.bldgs[v.inside].front; v.inside = null; v.x = v.px = f.x; v.y = v.py = f.y; }   // 出門
        this.route(v, dest.inside ? W.bldgs[dest.inside].front : dest);
      }
      if (v.inside || v.away) return;
      // 走路
      if (v.path.length) {
        v.prog += D.NPC_SPEED * dtMin;
        while (v.path.length) {
          const n = v.path[0], diag = n.x !== v.x && n.y !== v.y, L = diag ? SQ2 : 1;
          if (v.prog < L) break;
          if (diag && (!W.walk(n.x, v.y) || !W.walk(v.x, n.y))) this.cornerCuts++;
          v.prog -= L; v.px = v.x; v.py = v.y; v.x = n.x; v.y = n.y; v.path.shift();
          this.steps++; const k = W.at(v.x, v.y); if (k === D.T.PATH || k === D.T.BRIDGE || k === D.T.TRAIL || k === D.T.PIER) this.roadSteps++;
          W.stepOn(v.x, v.y);
        }
        if (!v.path.length) v.prog = 0;
        return;
      }
      // 到了
      if (v.dest && v.dest.inside) {
        const f = W.bldgs[v.dest.inside].front;
        if (v.x === f.x && v.y === f.y) { v.inside = v.dest.inside; if (v.arriveDay === day && v.dest.inside === 'nova') this.onSettled && this.onSettled(v); }
        else this.route(v, f);
        return;
      }
      // 在做事的地方待著，偶爾挪一兩步（鋤田、撒網看起來是在動的）
      v.fidgetT += dtMin;
      if (v.fidgetT > 14 + (v.k % 4) * 3 && v.dest) {
        v.fidgetT = 0;
        const home = v.dest, r = U.hash2(day * 1440 + Math.floor(min), v.k, 99);
        let tx = home.x, ty = home.y;
        if (v.x === home.x && v.y === home.y) { tx = home.x + (r % 3) - 1; ty = home.y + ((r >>> 3) % 3) - 1; }
        if (W.walk(tx, ty) && !(tx === v.x && ty === v.y)) { const p = W.pathNPC(v.x, v.y, tx, ty); if (p && p.length <= 4) v.path = p; }
      }
    }
    route(v, to) {
      const p = this.world.pathNPC(v.x, v.y, to.x, to.y);
      if (p === null) { this.stuck++; v.x = v.px = to.x; v.y = v.py = to.y; v.path = []; return; }
      v.path = p; v.prog = 0;
    }
    // 此刻在做什麼（給對話框與頭上的小字）
    doing(v) {
      if (!v.active) return '';
      if (v.away) return this.awayText ? this.awayText(v) : '不在這一帶';
      if (v.inside) return v.block ? v.block.act : '在屋裡';
      if (v.path.length && v.dest) {
        if (v.dest.inside) return v.dest.inside === v.home ? '正往家裡走' : '正往' + D.BLDGS[v.dest.inside].name + '去';
        return '正往' + (D.SPOT_NAME[v.dest.spot] || '那邊') + '去';
      }
      return v.block ? v.block.act : '';
    }
    toJSON() { const o = {}; for (const v of this.list) o[v.id] = { active: v.active, arriveDay: v.arriveDay }; return o; }
    load(o) { if (!o) return; for (const v of this.list) { const s = o[v.id]; if (!s) continue; v.active = !!s.active || !v.def.late; v.arriveDay = typeof s.arriveDay === 'number' ? s.arriveDay : -1; } }
  }

  root.Villagers = Villagers;
})(typeof window !== 'undefined' ? window : globalThis);
