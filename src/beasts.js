// beasts.js —— 野獸：住在村外的棲地，照脾氣行動。兔與土撥鼠見人就跑；鹿羊牛被打才還手；野豬野狼少見，靠近就撲上來。
// 野獸用真實秒數行動（打獵是即時的）；睡覺、歇息快轉時牠們原地不動，天亮時補回數量。
(function (root) {
  'use strict';
  const U = root.U, D = root.D, T = D.T;
  const VILLAGE_R = 34;          // 村子這一圈野獸不進來（拱田的野豬例外）
  const LEASH = 26;              // 離自己的窩太遠就回頭
  const SAFE_SPAWN = 18;         // 不在人眼前憑空冒出來
  const NEAR_SPAWN = 95;         // 地圖大：補野獸時挑人附近（這個距離內）的棲地，人走到哪裡都有野獸
  const FAR_DROP = 150;          // 離人這麼遠的野獸收回山裡（拱田的那頭除外）

  class Beasts {
    constructor(world) { this.world = world; this.list = []; this.seq = 1; this.kills = 0; this.bites = 0; }
    get vc() { return this.world.gen.vc; }
    // 野獸能站的格子
    canStand(b, x, y) {
      const w = this.world;
      if (!w.walk(x, y) || w.inValley(x, y)) return false;
      const k = w.at(x, y);
      if (k === T.BRIDGE || k === T.PIER) return false;
      if (b && b.raid) return true;
      if (k === T.FIELD) return false;
      return Math.hypot(x - this.vc.x, y - this.vc.y) >= VILLAGE_R;
    }
    canStep(b, x, y, dx, dy) {
      if (!this.canStand(b, x + dx, y + dy)) return false;
      if (dx && dy && (!this.world.walk(x + dx, y) || !this.world.walk(x, y + dy))) return false;
      return true;
    }
    spawn(type, x, y, extra) {
      const d = D.BEASTS[type];
      const b = Object.assign({ id: this.seq++, type, def: d, x, y, px: x, py: y, next: null, prog: 0, hp: d.hp, home: { x, y }, state: 'idle', wait: Math.random() * 3,
        provoked: 0, atk: 0.8, hitT: 0, dead: 0, raid: null, bob: Math.random() * 6 }, extra || {});
      this.list.push(b);
      return b;
    }
    count(type) { return this.list.filter((b) => b.type === type && !b.dead && !b.raid).length; }
    // 補足各種野獸的數量（開局、讀檔、天亮、入夜多放兩匹狼，平常隔一陣子也補一次）
    // 離人太遠的先收回去，再從人附近的棲地補上；附近沒有棲地（例如人在山谷裡）就從整張圖挑
    populate(player, night) {
      const hab = this.world.habitats, W = this.world.W;
      if (player) this.list = this.list.filter((b) => b.raid || b.dead || Math.hypot(b.x - player.x, b.y - player.y) < FAR_DROP);
      for (const type in D.BEASTS) {
        const cap = D.BEASTS[type].n + (type === '狼' && night ? 2 : 0), all = hab[type] || [];
        let list = all;
        if (player) { const near = all.filter((i) => { const d = Math.hypot(i % W - player.x, ((i / W) | 0) - player.y); return d >= SAFE_SPAWN + 4 && d <= NEAR_SPAWN; }); if (near.length >= 4) list = near; }
        let tries = 0;
        while (this.count(type) < cap && tries++ < 200 && list.length) {
          const i = list[Math.floor(Math.random() * list.length)], x = i % W, y = (i / W) | 0;
          if (player && Math.hypot(x - player.x, y - player.y) < SAFE_SPAWN) continue;
          if (!this.canStand(null, x, y)) continue;
          this.spawn(type, x, y);
        }
      }
    }
    // 天亮：夜裡多出來的狼回山裡去（離人遠的才收）
    dawn(player) {
      let wolves = this.list.filter((b) => b.type === '狼' && !b.dead);
      for (const b of wolves) {
        if (wolves.length <= D.BEASTS['狼'].n) break;
        if (!player || Math.hypot(b.x - player.x, b.y - player.y) > 30) { b.dead = -1; wolves = wolves.filter((o) => o !== b); }
      }
      this.list = this.list.filter((b) => b.dead !== -1);
    }
    rx(b) { if (!b.next) return b.x; const L = b.next.x !== b.x && b.next.y !== b.y ? Math.SQRT2 : 1; return b.x + (b.next.x - b.x) * Math.min(1, b.prog / L); }
    ry(b) { if (!b.next) return b.y; const L = b.next.x !== b.x && b.next.y !== b.y ? Math.SQRT2 : 1; return b.y + (b.next.y - b.y) * Math.min(1, b.prog / L); }
    near(px, py, r) { return this.list.filter((b) => !b.dead && Math.hypot(this.rx(b) - px, this.ry(b) - py) <= r); }
    // 每一幀：決定往哪走、要不要咬
    update(dt, g) {
      const p = g.player, out = g.scene === 'out', night = g.min >= 1140 || g.min < 330;
      for (const b of this.list) {
        if (b.dead) { b.dead += dt; continue; }
        b.hitT = Math.max(0, b.hitT - dt); b.atk = Math.max(0, b.atk - dt); b.provoked = Math.max(0, b.provoked - dt);
        const d = out ? Math.hypot(b.x - p.x, b.y - p.y) : 1e9, def = b.def;
        let mode = 'wander';
        if (b.raid) mode = b.fleeing ? 'leave' : (d < def.aggro || b.provoked > 0 ? 'chase' : 'raid');
        else if (def.temper === 'timid') mode = d < 4.5 ? 'flee' : 'wander';
        else if (def.temper === 'defend') mode = b.provoked > 0 && d < 14 ? 'chase' : (d < 3 && b.type !== '牛' ? 'flee' : 'wander');
        else { const ag = night && def.aggroNight ? def.aggroNight : def.aggro; mode = (b.provoked > 0 && d < 16) || d < ag ? 'chase' : 'wander'; }
        if (mode === 'chase' && Math.hypot(b.x - b.home.x, b.y - b.home.y) > LEASH && b.provoked <= 0) mode = 'home';
        b.state = mode;
        // 咬人
        if (mode === 'chase' && U.cheb(b.x, b.y, p.x, p.y) <= 1 && def.dmg > 0 && !b.next) {
          if (b.atk <= 0) { b.atk = 1.5; this.bites++; g.hurt(def.dmg, b); }
          continue;
        }
        // 走路
        if (!b.next) {
          b.wait -= dt;
          let dir = null;
          if (mode === 'chase') dir = this.toward(b, p.x, p.y, 1);
          else if (mode === 'flee') dir = this.toward(b, p.x, p.y, -1);
          else if (mode === 'home' || mode === 'leave') dir = this.toward(b, b.home.x, b.home.y, 1);
          else if (mode === 'raid') {
            const f = b.raidAt;
            if (U.cheb(b.x, b.y, f.x, f.y) > 0) {
              // 照事先找好的路走（林子、溪會擋住直直衝過去的野豬），走不通再直直衝
              if (b.route) { while (b.route.length && b.route[0].x === b.x && b.route[0].y === b.y) b.route.shift(); const n = b.route[0]; if (n && U.cheb(b.x, b.y, n.x, n.y) === 1 && this.canStep(b, b.x, b.y, n.x - b.x, n.y - b.y)) dir = [n.x - b.x, n.y - b.y]; }
              if (!dir) dir = this.toward(b, f.x, f.y, 1);
            } else if (b.wait <= 0) { b.wait = 2 + Math.random() * 3; dir = this.randomStep(b, f, 2); }
          }
          else if (b.wait <= 0) { b.wait = 1.5 + Math.random() * 4; dir = this.randomStep(b, b.home, 9); }
          if (mode === 'leave' && Math.hypot(b.x - this.vc.x, b.y - this.vc.y) > VILLAGE_R + 4) { b.dead = 1; continue; }   // 逃出村子就回山裡了
          if (dir) { b.next = { x: b.x + dir[0], y: b.y + dir[1] }; b.prog = 0; }
        }
        if (b.next) {
          const fast = mode === 'chase' || mode === 'flee' || mode === 'leave';
          b.prog += def.spd * (fast ? 1 : 0.45) * dt;
          const L = b.next.x !== b.x && b.next.y !== b.y ? Math.SQRT2 : 1;
          if (b.prog >= L) {
            if (this.canStep(b, b.x, b.y, b.next.x - b.x, b.next.y - b.y)) { b.px = b.x; b.py = b.y; b.x = b.next.x; b.y = b.next.y; }
            b.next = null; b.prog = 0;
          }
        }
      }
      this.list = this.list.filter((b) => !(b.dead > 0.6));
    }
    // 往（或背著）目標走一格：八個方向裡挑最近（最遠）的那一格
    toward(b, tx, ty, sign) {
      let best = null, bs = Infinity;
      for (let k = 0; k < 8; k++) {
        const dx = U.DX[k], dy = U.DY[k];
        if (!this.canStep(b, b.x, b.y, dx, dy)) continue;
        const s = sign * Math.hypot(b.x + dx - tx, b.y + dy - ty);
        if (s < bs) { bs = s; best = [dx, dy]; }
      }
      if (sign > 0 && best && Math.hypot(b.x + best[0] - tx, b.y + best[1] - ty) >= Math.hypot(b.x - tx, b.y - ty) && U.cheb(b.x, b.y, tx, ty) <= 1) return null;
      return best;
    }
    randomStep(b, c, r) {
      for (let t = 0; t < 6; t++) {
        const k = Math.floor(Math.random() * 8), dx = U.DX[k], dy = U.DY[k];
        if (Math.hypot(b.x + dx - c.x, b.y + dy - c.y) > r) continue;
        if (this.canStep(b, b.x, b.y, dx, dy)) return [dx, dy];
      }
      return null;
    }
    // 野豬拱田：天亮前從村外跑進一片田
    raid(field, day) {
      const W = this.world.W, vc = this.vc;
      const mid = field.tiles[Math.floor(field.tiles.length / 2)], fx = mid % W, fy = (mid / W) | 0;
      const ang = Math.atan2(fy - vc.y, fx - vc.x);
      let sx = Math.round(fx + Math.cos(ang) * 14), sy = Math.round(fy + Math.sin(ang) * 14);
      const s = this.world.nearestWalk(sx, sy);
      const b = this.spawn('豬', s.x, s.y, { raid: field.id, raidAt: { x: fx, y: fy }, raidDay: day });
      b.home = { x: s.x, y: s.y };
      b.route = this.world.pathPlayer(s.x, s.y, fx, fy, 20000);
      return b;
    }
    raider() { return this.list.find((b) => b.raid && !b.dead) || null; }
  }

  root.Beasts = Beasts;
})(typeof window !== 'undefined' ? window : globalThis);
