// game.js —— 主迴圈、輸入、玩家、互動（說話、採集、進屋、灶床茶桌、集、井、榜）、幫忙與回報、共同建設、存檔、介面
(function (root) {
  'use strict';
  const U = root.U, D = root.D, T = D.T, TERR = D.TERR;
  const $ = (id) => document.getElementById(id);
  const SQ2 = Math.SQRT2;
  const ZH = '〇一二三四五六七八九';
  const zh = (n) => { n = n | 0; if (n <= 10) return n === 10 ? '十' : ZH[n]; if (n < 20) return '十' + ZH[n % 10]; if (n < 100) return ZH[(n / 10) | 0] + '十' + (n % 10 ? ZH[n % 10] : ''); return String(n); };
  const PERIODS = [[0, '夜半'], [300, '黎明'], [360, '清晨'], [480, '上午'], [660, '中午'], [780, '午後'], [1020, '傍晚'], [1140, '入夜'], [1320, '深夜']];
  const periodOf = (min) => { let s = PERIODS[0][1]; for (const [m, n] of PERIODS) if (min >= m) s = n; return s; };
  const hhmm = (min) => U.pad2(Math.floor(min / 60) % 24) + ':' + U.pad2(Math.floor(min % 60));
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const TIP_ORDER = ['north', 'meadow', 'bamboo', 'west', 'eastwood', 'cape', 'westcreek'];
  const MARKET_OPEN = 420, MARKET_CLOSE = 1110;

  // 別人家裡的家具：看一眼的說明
  const FURN_TEXT = {
    home: { C: '櫃子裡收著幾件舊衣裳，和一本記帳的小冊子。', T: '桌上一盞油燈、一隻粗瓷碗。' },
    farm: { B: '阿禾的床，被子疊得方方正正。', S: '阿禾家的灶，鍋裡還溫著一點粥。不是你家的，別動。', A: '竹簍裡裝著穀種。', T: '桌上擺著明天要帶去田裡的飯糰。', F: '水缸。' },
    tea: { K: '爐上的水咕嘟咕嘟響。', F: '大水缸，桂婆一天要挑好幾趟水。', U: '竹凳，坐上去會吱一聲。' },
    herb: { T: '桌上攤著幾張藥方。', A: '簍裡曬乾的草藥，聞起來有點苦。' },
    wood: { W: '一堆刨好的木料，有松香味。', J: '工作案，上頭放著鑿子和墨斗。' },
    inn: { T: '客人吃飯的桌子。', F: '水缸。' },
    fishhome: { B: '小舟的床，枕邊放著一捲麻繩。', S: '小舟家的灶，有股魚香。', X: '掛在牆上的漁網，有幾處補過。', T: '桌上有半碗冷飯。', F: '水缸。' },
    pottery: { B: '陶娘的床。', P: '剛捏好的陶坯，還沒燒。', G: '一座小窯，窯口還是冷的。（陶作還沒做進來。）', T: '桌上擺著一隻歪歪的碗。', S: '陶娘家的灶。' }
  };

  class Game {
    constructor() {
      this.gen = root.WorldGen.generate();
      this.world = new root.World(this.gen);
      this.npcs = new root.Villagers(this.world);
      this.npcs.onSettled = (v) => this.onTaoSettled(v);
      this.r = new root.Renderer($('world'), $('minimap'), this.world);
      this.keys = new Set();
      this.running = false; this.paused = false; this.panel = null; this.mapOpen = false;
      this.timeScale = 1; this.saveT = 0; this.hudT = 0; this.camSnap = true;
      this.reset();
      this.bindInput();
      this.last = performance.now();
      requestAnimationFrame((t) => this.frame(t));
    }
    reset() {
      const hf = this.world.bldgs.home.front;
      this.day = 1; this.min = D.START_MIN; this.scene = 'out';
      this.player = { x: hf.x, y: hf.y, px: hf.x, py: hf.y, fx: 0, fy: 1, path: [], prog: 0, full: 72, sta: 90, joy: 60,
        inv: { '米': 1 }, coins: 12, renown: 0, courage: 0, wellT: -999, restT: -999 };
      const p = this.player;
      Object.defineProperty(p, 'rx', { get: () => this.posOf().x, configurable: true });
      Object.defineProperty(p, 'ry', { get: () => this.posOf().y, configurable: true });
      Object.defineProperty(p, 'moving', { get: () => p.path.length > 0, configurable: true });
      this.rel = {}; for (const d of D.NPCS) this.rel[d.id] = { met: false, fam: 0, chatDay: 0, needDay: 0, helped: false, houseSaid: false, helps: 0 };
      this.project = { '木': 0, '石': 0, '草': 0, done: false };
      this.flags = { teaCheap: false, clinicCheap: false, tips: {}, farFirst: {}, taoDue: 0, taoJoined: false, hungry: 0, warned: 0 };
      this.journal = [];
      this.action = null; this.walkTarget = null; this.pending = null;
    }
    posOf() {
      const p = this.player;
      if (!p.path.length) return { x: p.x, y: p.y };
      const n = p.path[0], L = n.x !== p.x && n.y !== p.y ? SQ2 : 1, k = Math.min(1, p.prog / L);
      return { x: p.x + (n.x - p.x) * k, y: p.y + (n.y - p.y) * k };
    }
    get abs() { return this.day * 1440 + this.min; }
    helped(id) { return !!(this.rel[id] && this.rel[id].helped); }
    inv(n) { return this.player.inv[n] | 0; }
    addItem(n, k) { const v = this.player.inv; v[n] = Math.max(0, (v[n] | 0) + k); }

    // ---------- 開始、讀檔、存檔 ----------
    newGame() {
      this.reset();
      this.world = new root.World(this.gen); this.npcs.world = this.world; this.r.world = this.world;
      const vc = this.gen.vc;
      this.world.explore(vc.x, vc.y, 40);
      this.world.explore(this.player.x, this.player.y, D.EXPLORE_R);
      this.npcs.list.forEach((v) => { v.active = !v.def.late; v.arriveDay = -1; });
      this.npcs.placeAll(this.day, this.min);
      this.applyBonus();
      this.r.refreshMap(true); this.r.camInit = false;
      this.log('第一日。你住在村南的小屋，門前的小徑彎彎曲曲通到井邊。');
      this.start();
      this.toast('清早，村裡的人陸續出門了。走近村民，按 E 和他們說話。', 6000);
      this.save();
    }
    start() { this.running = true; this.paused = false; $('start').classList.add('hidden'); $('hud').classList.remove('hidden'); this.camSnap = true; this.updateHud(true); }
    serialize() {
      const p = this.player;
      return {
        v: 1, mapVer: D.MAP_VER, savedAt: Date.now(), day: this.day, min: this.min, scene: this.scene,
        player: { x: p.x, y: p.y, fx: p.fx, fy: p.fy, full: p.full, sta: p.sta, joy: p.joy, inv: p.inv, coins: p.coins, renown: p.renown, courage: p.courage, wellT: p.wellT, restT: p.restT },
        rel: this.rel, project: this.project, flags: this.flags, journal: this.journal.slice(-80),
        world: this.world.toJSON(), npcs: this.npcs.toJSON()
      };
    }
    save() {
      if (!this.running) return false;
      try { localStorage.setItem(D.SAVE_KEY, JSON.stringify(this.serialize())); return true; } catch (e) { return false; }
    }
    static readSave() { try { const s = localStorage.getItem(D.SAVE_KEY); return s ? JSON.parse(s) : null; } catch (e) { return null; } }
    load(s) {
      this.reset();
      this.world = new root.World(this.gen); this.npcs.world = this.world; this.r.world = this.world;
      const same = s.mapVer === D.MAP_VER;
      this.world.load(s.world || {}, same);
      this.day = Math.max(1, s.day | 0); this.min = U.clamp(+s.min || D.START_MIN, 0, 1439.9);
      const p = this.player, sp = s.player || {};
      for (const k of ['full', 'sta', 'joy']) if (typeof sp[k] === 'number') p[k] = U.clamp(sp[k], 0, 100);
      for (const k of ['coins', 'renown', 'courage']) if (typeof sp[k] === 'number') p[k] = Math.max(0, sp[k] | 0);
      if (typeof sp.wellT === 'number') p.wellT = sp.wellT; if (typeof sp.restT === 'number') p.restT = sp.restT;
      p.inv = {}; if (sp.inv) for (const k of D.ITEMS) if (sp.inv[k] > 0) p.inv[k] = sp.inv[k] | 0;   // 不認得的東西不帶，認得的一件不少
      p.fx = sp.fx | 0; p.fy = sp.fy | 0 || 1;
      if (s.rel) for (const id in this.rel) if (s.rel[id]) Object.assign(this.rel[id], s.rel[id]);
      if (s.project) for (const k of ['木', '石', '草']) this.project[k] = Math.max(0, s.project[k] | 0);
      this.project.done = !!(s.project && s.project.done) || this.world.novaBuilt;
      if (this.project.done && !this.world.novaBuilt) this.world.buildNova();
      if (s.flags) Object.assign(this.flags, s.flags);
      this.flags.tips = this.flags.tips || {}; this.flags.farFirst = this.flags.farFirst || {};
      this.journal = Array.isArray(s.journal) ? s.journal.slice(-80) : [];
      this.npcs.load(s.npcs);
      if (this.flags.taoJoined || (this.project.done && !this.flags.taoDue)) this.npcs.by.tao.active = true;
      // 人放回去：屋不在了、站在牆裡海裡，都挪到走得到的地方
      this.scene = s.scene || 'out';
      if (this.scene !== 'out' && (!this.world.bldgs[this.scene] || !this.world.isOpen(this.scene))) this.scene = 'out';
      let x = sp.x | 0, y = sp.y | 0, moved = false;
      if (this.scene === 'out') {
        if (!same && !this.world.walk(x, y)) { const hf = this.world.bldgs.home.front; x = hf.x; y = hf.y; moved = true; }
        else if (!this.world.walk(x, y)) { const q = this.world.nearestWalk(x, y); x = q.x; y = q.y; moved = true; }
      } else {
        const it = this.interior(); if (!it.walk(x, y) || it.cell(x, y) === 'D') { x = it.entry.x; y = it.entry.y; }
      }
      p.x = p.px = x; p.y = p.py = y; p.path = []; p.prog = 0;
      if (moved) this.log('（地圖改過了，你被挪到了走得到的地方，背包照舊。）');
      if (!same) { this.world.explore(this.gen.vc.x, this.gen.vc.y, 40); }
      if (this.scene === 'out') this.world.explore(x, y, D.EXPLORE_R);
      this.applyBonus();
      this.npcs.placeAll(this.day, this.min);
      this.r.refreshMap(true); this.r.camInit = false;
      this.start();
    }
    applyBonus() { this.world.bonus.rice = this.helped('ahe') ? 1 : 0; this.world.bonus.fish = this.helped('zhou') ? 1 : 0; }

    // ---------- 主迴圈 ----------
    frame(ts) {
      const dt = Math.min(0.1, (ts - this.last) / 1000); this.last = ts;
      const now = ts / 1000;
      if (this.running && !this.paused && !this.panel && !this.mapOpen) this.advance(dt * this.timeScale);
      if (this.running) {
        this.r.draw(this, dt, now);
        this.hudT -= dt; if (this.hudT <= 0) { this.hudT = 0.2; this.updateHud(); }
        this.saveT += dt; if (this.saveT > 20) { this.saveT = 0; this.save(); }
      }
      requestAnimationFrame((t) => this.frame(t));
    }
    advance(dt) {
      const gm = dt * D.MIN_PER_SEC;
      this.tickTime(gm);
      this.movePlayer(dt);
      if (this.action) {
        this.action.t += dt;
        if (this.action.t >= this.action.dur) { const a = this.action; this.action = null; this.finishGather(a.node); }
      }
    }
    // 時間往前走 gm 遊戲分鐘：村民、數值、換日、夜深
    tickTime(gm) {
      this.min += gm;
      if (this.min >= 1440) { this.min -= 1440; this.day++; this.onNewDay(); }
      this.npcs.update(gm, this.day, this.min);
      this.drift(gm);
      if (this.flags.taoDue && this.abs >= this.flags.taoDue) { this.flags.taoDue = 0; this.npcs.arrive(this.npcs.by.tao, this.day); this.toast('渡口靠了一艘小船，陶娘提著包袱上岸了。'); }
      const tao = this.npcs.by.tao; if (tao.active && !this.flags.taoJoined && tao.inside === 'nova') this.onTaoSettled();
      if (this.min >= 90 && this.min < 300 && !this.sleeping) this.collapse();
    }
    passTime(minutes) {   // 歇息、喝茶、煮飯：一分鐘一分鐘快轉
      for (let k = 0; k < minutes; k++) this.tickTime(1);
    }
    drift(gm) {
      const p = this.player, night = this.min >= 1320 || this.min < 300;
      p.full -= 0.065 * gm;
      if (p.full <= 0) { p.full = 0; p.sta -= 0.05 * gm; }
      let dj = 0;
      if (p.full < 20 || p.sta < 15) dj -= 0.03;
      if (night && this.scene === 'out') dj -= 0.03;
      if (p.full > 60 && p.sta > 40 && !night) dj += 0.008;
      p.joy += dj * gm;
      p.full = U.clamp(p.full, 0, 100); p.sta = U.clamp(p.sta, 0, 100); p.joy = U.clamp(p.joy, 0, 100);
      if (p.full < 25 && this.flags.hungry !== this.day) { this.flags.hungry = this.day; this.toast('肚子有點餓了。回家用灶煮飯，或到集上買點吃的。', 5000); }
      if (this.min >= 1320 && this.flags.warned !== this.day && this.scene === 'out') { this.flags.warned = this.day; this.toast('夜深了，該回家睡了。', 4000); }
    }
    onNewDay() {
      const rain = this.raining(true);
      this.log('第' + zh(this.day) + '日' + (rain ? '，下雨。' : '，天晴。'));
    }
    // 熬過半夜：迷迷糊糊走回家睡到早上
    collapse() {
      const p = this.player;
      this.cancelMove(); this.action = null;
      this.closePanel(); this.closeMap();
      if (this.min >= 300) return;
      this.min = 450; p.sta = 70; p.joy = Math.max(0, p.joy - 8); p.full = Math.max(0, p.full - 15);
      this.enterScene('home', true);
      this.npcs.placeAll(this.day, this.min);
      this.log('你在外頭待到半夜，迷迷糊糊走回家，倒頭就睡。');
      this.toast('第' + zh(this.day) + '日。你昨晚待得太晚，起得也晚了些。', 5000);
      this.save();
    }
    // 天氣：每天一擲（固定，同一天每次一樣）；第一天不下雨
    raining(forLog) {
      if (this.day <= 1) return false;
      const r = U.rand2(this.day, 11, 2026);
      if (r > 0.22) return false;
      const from = 300 + (U.hash2(this.day, 12, 2026) % 600), len = 240 + (U.hash2(this.day, 13, 2026) % 600);
      return forLog ? true : this.min >= from && this.min < from + len;
    }

    // ---------- 玩家移動 ----------
    interior() { return this.world.interiors[D.BLDGS[this.scene].interior]; }
    stepOk(x, y, dx, dy) {
      if (this.scene === 'out') return this.world.canStep(x, y, dx, dy);
      const it = this.interior(); if (!it.walk(x + dx, y + dy)) return false;
      if (dx && dy && (!it.walk(x + dx, y) || !it.walk(x, y + dy))) return false;
      return true;
    }
    keyDir() {
      const k = this.keys; let dx = 0, dy = 0;
      if (k.has('KeyA') || k.has('ArrowLeft')) dx--; if (k.has('KeyD') || k.has('ArrowRight')) dx++;
      if (k.has('KeyW') || k.has('ArrowUp')) dy--; if (k.has('KeyS') || k.has('ArrowDown')) dy++;
      return [dx, dy];
    }
    movePlayer(dt) {
      const p = this.player, speed = this.scene === 'out' ? D.PLAYER_SPEED : 4.6;
      if (!p.path.length && !this.action) {
        const [dx, dy] = this.keyDir();
        if (dx || dy) {
          this.pending = null; this.walkTarget = null;
          let sx = dx, sy = dy;
          if (!this.stepOk(p.x, p.y, sx, sy)) { if (dx && this.stepOk(p.x, p.y, dx, 0)) sy = 0; else if (dy && this.stepOk(p.x, p.y, 0, dy)) sx = 0; else { sx = sy = 0; } }
          p.fx = dx; p.fy = dy;
          if (sx || sy) p.path = [{ x: p.x + sx, y: p.y + sy }];
        }
      }
      if (!p.path.length) return;
      p.prog += speed * dt;
      while (p.path.length) {
        const n = p.path[0], L = n.x !== p.x && n.y !== p.y ? SQ2 : 1;
        if (p.prog < L) break;
        if (!this.stepOk(p.x, p.y, n.x - p.x, n.y - p.y)) { p.path = []; p.prog = 0; break; }   // 路被擋了（新屋立起來之類），停下
        p.prog -= L; p.fx = Math.sign(n.x - p.x); p.fy = Math.sign(n.y - p.y);
        p.px = p.x; p.py = p.y; p.x = n.x; p.y = n.y; p.path.shift();
        if (this.onTile()) return;
      }
      if (!p.path.length) {
        p.prog = 0; this.walkTarget = null;
        if (this.pending) { const a = this.pending; this.pending = null; this.arrive(a); }
      }
    }
    onTile() {
      const p = this.player;
      if (this.scene === 'out') { this.world.stepOn(p.x, p.y); this.world.explore(p.x, p.y, D.EXPLORE_R); return false; }
      if (this.interior().cell(p.x, p.y) === 'D') { this.exitBuilding(); return true; }
      return false;
    }
    cancelMove() { const p = this.player; p.path = p.path.length ? [p.path[0]] : []; this.pending = null; this.walkTarget = null; }

    // ---------- 互動 ----------
    // 附近能做的事（面對的那一格優先）
    candidates() {
      const p = this.player, out = [], seen = new Set();
      const add = (c) => { const k = c.type + ':' + (c.id || ''); if (seen.has(k)) return; seen.add(k); out.push(c); };
      const fx = p.x + p.fx, fy = p.y + p.fy;
      const dist = (x, y) => (x === fx && y === fy ? 0 : 1);
      if (this.scene === 'out') {
        const W = this.world;
        for (const v of this.npcs.list) {
          if (!v.active || v.inside) continue;
          if (U.cheb(v.x, v.y, p.x, p.y) <= 1 || Math.hypot(v.rx - p.x, v.ry - p.y) < 1.6) add({ type: 'npc', id: v.id, v, label: '和' + v.name + '說話', pri: 0 });
        }
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          const x = p.x + dx, y = p.y + dy, k = W.at(x, y), pri = dist(x, y);
          const b = W.bldgAtDoor(x, y);
          if (b && (dx || dy) && W.isOpen(b)) add({ type: 'door', id: b, label: '進' + (b === 'nova' ? '陶娘家' : D.BLDGS[b].name), pri: pri + 0.5 });
          const n = W.nodeOf(x, y);
          if (n && n.kind !== 'water') add({ type: 'gather', id: n.id, node: n, label: D.GATHER[n.kind].verb + '（今天還能 ' + W.leftOf(n, this.day) + ' 回）', pri: pri + 1 });
          if (k === T.WELL) add({ type: 'well', id: 'well', label: '到井邊', pri: pri + 1 });
          if (k === T.BOARD) add({ type: 'board', id: 'board', label: '看榜', pri: pri + 1 });
          if (k === T.PLOT) add({ type: 'board', id: 'board', label: '看南街的工地', pri: pri + 1 });
          if (k === T.STALL) add({ type: 'market', id: 'market', label: '逛集', pri: pri + 1 });
        }
      } else {
        const it = this.interior();
        for (const o of this.occupants(this.scene)) if (U.cheb(o.x, o.y, p.x, p.y) <= 1) add({ type: 'npc', id: o.v.id, v: o.v, label: '和' + o.v.name + '說話', pri: dist(o.x, o.y) });
        for (const f of it.furn) if (U.cheb(f.x, f.y, p.x, p.y) <= 1) add({ type: 'furn', id: f.code + f.x + ',' + f.y, f, label: this.furnLabel(f.code), pri: dist(f.x, f.y) + 0.5 });
        if (U.cheb(it.door.x, it.door.y, p.x, p.y) <= 1) add({ type: 'exit', id: 'exit', label: '出門', pri: 2 });
      }
      out.sort((a, b) => a.pri - b.pri);
      return out;
    }
    furnLabel(code) {
      const it = D.BLDGS[this.scene].interior, ch = D.FURN[code].ch;
      if (it === 'home' && code === 'B') return '上床歇息'; if (it === 'home' && code === 'S') return '用灶煮飯';
      if (it === 'tea' && code === 'Y') return '坐下喝茶'; if (it === 'herb' && code === 'H') return '請青嵐看看'; if (it === 'herb' && code === 'R') return '在榻上躺一會兒';
      if (it === 'inn' && code === 'B') return '住店歇腳';
      return '看看' + ch;
    }
    pressE() {
      if (!this.running || this.paused) return;
      if (this.panel) { if (this.panel.chooser) this.panel.spec.buttons[0].act(); return; }
      if (this.action) return;
      const c = this.candidates();
      if (!c.length) { this.toast(this.scene === 'out' ? '附近沒有能做的事。走近村民、門、林子或井再按 E。' : '附近沒有東西。走到門口就能出去。'); return; }
      if (c.length === 1) return this.act(c[0]);
      this.openPanel(() => ({
        chooser: true, title: '要做什麼？', glyph: '人', glyphInk: '#b4392a',
        buttons: c.map((x) => ({ label: x.label, act: () => { this.closePanel(); this.act(x); } })).concat([{ label: '算了', act: () => this.closePanel() }])
      }));
    }
    act(c) {
      switch (c.type) {
        case 'npc': return this.openTalk(c.v);
        case 'door': return this.enter(c.id);
        case 'gather': return this.startGather(c.node);
        case 'well': return this.openWell();
        case 'board': return this.openProject();
        case 'market': return this.openMarket();
        case 'exit': return this.exitBuilding();
        case 'furn': return this.openFurn(c.f);
      }
    }
    // 點地圖：走過去，到了就做那件事
    tapTile(tx, ty, fx, fy) {
      if (!this.running || this.panel || this.paused) return;
      if (this.action) { this.action = null; }
      const p = this.player;
      if (this.scene === 'out') {
        const W = this.world;
        let target = null;
        for (const v of this.npcs.list) if (v.active && !v.inside && Math.hypot(v.rx - fx, v.ry - fy) < 0.75) target = { type: 'npc', v, id: v.id };
        if (!target) {
          const k = W.at(tx, ty), b = W.bldgAtDoor(tx, ty), n = W.nodeOf(tx, ty);
          if (b && W.isOpen(b)) target = { type: 'door', id: b };
          else if (n && n.kind === 'water') target = { type: 'well' };
          else if (n) target = { type: 'gather', node: n, id: n.id };
          else if (k === T.WELL) target = { type: 'well' };
          else if (k === T.BOARD || k === T.PLOT) target = { type: 'board' };
          else if (k === T.STALL) target = { type: 'market' };
        }
        if (target) {
          const tgt = target.v ? { x: target.v.x, y: target.v.y } : target.node && TERR[W.at(target.node.x, target.node.y)].walk ? null : { x: tx, y: ty };
          let path;
          if (!tgt) path = W.pathPlayer(p.x, p.y, tx, ty);
          else path = W.pathNextTo(p.x, p.y, tgt.x, tgt.y);
          if (!path) { this.toast('那裡走不過去。'); return; }
          this.walk(path, target, target.v ? 0 : 0);
          return;
        }
        if (!W.walk(tx, ty)) { this.toast(D.isWater(W.at(tx, ty)) ? '那是水，過不去。找找看橋。' : '那裡走不過去。'); return; }
        const path = W.pathPlayer(p.x, p.y, tx, ty);
        if (!path) { this.toast('從這裡走不到那裡。'); return; }
        this.walk(path, null);
      } else {
        const it = this.interior();
        let target = null;
        for (const o of this.occupants(this.scene)) if (o.x === tx && o.y === ty) target = { type: 'npc', v: o.v, id: o.v.id };
        const c = it.cell(tx, ty);
        if (!target && D.FURN[c]) target = { type: 'furn', f: it.furn.find((f) => f.x === tx && f.y === ty) };
        if (!target && c === 'D') { const path = this.interiorPath(tx, ty, false); if (path) this.walk(path, null); return; }
        if (target) { const path = this.interiorPath(tx, ty, true); if (path) this.walk(path, target); else this.toast('過不去。'); return; }
        if (it.walk(tx, ty)) { const path = this.interiorPath(tx, ty, false); if (path) this.walk(path, null); }
      }
    }
    walk(path, target) {
      const p = this.player;
      const keep = p.path.length ? [p.path[0]] : [];
      // 正走到一半：先把這一步走完，再接新的路（新路從那一格起算）
      if (keep.length) {
        const from = keep[0];
        let np;
        if (this.scene === 'out') { const last = path.length ? path[path.length - 1] : { x: p.x, y: p.y }; np = this.world.pathPlayer(from.x, from.y, last.x, last.y) || []; }
        else { const last = path.length ? path[path.length - 1] : { x: p.x, y: p.y }; np = this.interiorPathFrom(from.x, from.y, last.x, last.y, false) || []; }
        p.path = keep.concat(np);
      } else p.path = path.slice();
      this.pending = target; this.walkTarget = p.path.length ? p.path[p.path.length - 1] : null;
      if (!p.path.length && target) { this.pending = null; this.arrive(target); }
    }
    arrive(t) {
      const p = this.player;
      if (t.type === 'npc') {
        const v = t.v, near = this.scene === 'out' ? (!v.inside && U.cheb(v.x, v.y, p.x, p.y) <= 1) : this.occupants(this.scene).some((o) => o.v === v && U.cheb(o.x, o.y, p.x, p.y) <= 1);
        if (near) return this.openTalk(v);
        t.tries = (t.tries || 0) + 1;
        if (t.tries < 4 && this.scene === 'out' && !v.inside) { const path = this.world.pathNextTo(p.x, p.y, v.x, v.y); if (path) return this.walk(path, t); }
        return this.toast(v.name + '走遠了。');
      }
      this.act(t);
    }
    // 屋內的小尋路（八方向、不穿角）；next：走到目標旁邊
    interiorPath(tx, ty, next) { return this.interiorPathFrom(this.player.x, this.player.y, tx, ty, next); }
    interiorPathFrom(sx, sy, tx, ty, next) {
      const it = this.interior(), key = (x, y) => x + ',' + y, prev = new Map([[key(sx, sy), null]]), q = [[sx, sy]];
      const goal = (x, y) => next ? (U.cheb(x, y, tx, ty) <= 1 && !(x === tx && y === ty)) : (x === tx && y === ty);
      if (goal(sx, sy)) return [];
      for (let h = 0; h < q.length; h++) {
        const [x, y] = q[h];
        for (let d = 0; d < 8; d++) {
          const dx = U.DX[d], dy = U.DY[d], nx = x + dx, ny = y + dy, k = key(nx, ny);
          if (prev.has(k) || !it.walk(nx, ny)) continue;
          if (dx && dy && (!it.walk(nx, y) || !it.walk(x, ny))) continue;
          if (it.cell(nx, ny) === 'D' && !(nx === tx && ny === ty)) continue;   // 不是要出門，就別踩門
          prev.set(k, [x, y]);
          if (goal(nx, ny)) { const out = []; let c = [nx, ny]; while (c && !(c[0] === sx && c[1] === sy)) { out.push({ x: c[0], y: c[1] }); c = prev.get(key(c[0], c[1])); } return out.reverse(); }
          q.push([nx, ny]);
        }
      }
      return null;
    }

    // ---------- 進出屋 ----------
    enter(id) {
      if (!this.world.isOpen(id)) return;
      this.enterScene(id, false);
      const occ = this.occupants(id);
      const who = occ.length ? occ.map((o) => o.v.name).join('、') + '在屋裡。' : '屋裡沒人。';
      if (id !== 'home') this.toast((id === 'nova' ? '陶娘家' : D.BLDGS[id].name) + '。' + who, 2600);
    }
    enterScene(id, toBed) {
      const p = this.player, it = this.world.interiors[D.BLDGS[id].interior];
      this.scene = id; this.cancelMove(); p.path = []; p.prog = 0; this.action = null;
      let pos = it.entry;
      if (toBed) { const bed = it.furn.find((f) => f.code === 'B'); if (bed) { const free = [[1, 0], [0, 1], [1, 1], [-1, 1]].map(([dx, dy]) => ({ x: bed.x + dx, y: bed.y + dy })).find((q) => it.walk(q.x, q.y) && it.cell(q.x, q.y) !== 'D'); if (free) pos = free; } }
      p.x = p.px = pos.x; p.y = p.py = pos.y; p.fx = 0; p.fy = -1;
    }
    exitBuilding() {
      if (this.scene === 'out') return;
      const b = this.world.bldgs[this.scene], p = this.player;
      this.scene = 'out'; p.path = []; p.prog = 0; this.pending = null; this.walkTarget = null;
      p.x = p.px = b.front.x; p.y = p.py = b.front.y; p.fx = b.out.x; p.fy = b.out.y;
      this.camSnap = true;
      this.world.explore(p.x, p.y, D.EXPLORE_R);
    }
    // 屋裡有誰、坐在哪：主人坐自己的位子，客人依序坐
    occupants(id) {
      const it = this.world.interiors[D.BLDGS[id].interior], list = this.npcs.list.filter((v) => v.active && v.inside === id);
      list.sort((a, b) => (a.home === id ? -1 : 0) - (b.home === id ? -1 : 0) || a.k - b.k);
      return list.map((v, k) => { const s = it.seats[k % it.seats.length]; return { v, x: s.x, y: s.y }; });
    }
    litHouses() {
      const out = new Set();
      if (this.min < 1050 && this.min > 330) return out;
      for (const v of this.npcs.list) if (v.active && v.inside && !(v.block && v.block.talk === 'sleep')) out.add(v.inside);
      if (this.min >= 1050 && this.min < 1290) out.add('tea');
      return out;
    }

    // ---------- 採集 ----------
    startGather(node) {
      const p = this.player, g = D.GATHER[node.kind], left = this.world.leftOf(node, this.day);
      if (!left) return this.toast(g.empty, 3200);
      if (p.sta < g.sta) return this.toast('力氣不夠了（' + g.verb + '要 ' + g.sta + ' 點力）。回家歇歇、喝口井水，或到茶肆坐坐。', 4200);
      this.cancelMove(); p.path = [];
      this.action = { node, t: 0, dur: g.secs };
      p.fx = Math.sign(node.x - p.x); p.fy = Math.sign(node.y - p.y);
    }
    finishGather(node) {
      const p = this.player, g = D.GATHER[node.kind];
      if (!this.world.leftOf(node, this.day)) return;
      this.world.use(node, this.day);
      p.sta = Math.max(0, p.sta - g.sta);
      this.addItem(g.item, 1);
      const left = this.world.leftOf(node, this.day);
      let msg = g.item + ' +1' + (left ? '' : '。這處今天收完了，明天會再有。');
      const area = node.area && this.world.areas[node.area];
      if (area && area.far && !this.flags.farFirst[node.area]) {
        this.flags.farFirst[node.area] = true; p.courage++;
        msg += '　第一次在' + area.name + g.verb.slice(0, 1) + '，膽氣 +1';
        this.log('第一次走到' + area.name + g.verb + '，膽子大了些。');
      }
      this.toast(msg, 2600);
    }

    // ---------- 說話、幫忙 ----------
    askOf(v) {
      if (!v.active || (v.block && v.block.talk === 'sleep')) return null;
      const r = this.rel[v.id];
      if (r.needDay === this.day) return null;
      return r.met ? v.def.need.item : '？';
    }
    talkLine(v) {
      const t = D.TALK[v.id], r = this.rel[v.id], key = v.block ? v.block.talk : 'home';
      if (!r.met) return t.hello[0];
      if (this.world.novaBuilt && !r.houseSaid && v.id !== 'tao') { r.houseSaid = true; this.log(v.name + '說：「' + t.house + '」'); return t.house; }
      if (v.moving) return t.hello[1 + (this.day + v.k) % 2];
      return t[key] || t.hello[1 + (this.day + v.k) % 2];
    }
    openTalk(v) {
      const r = this.rel[v.id], first = !r.met;
      const asleep = v.block && v.block.talk === 'sleep';
      const st = { line: asleep ? '（' + v.name + '睡熟了，呼吸輕輕的。別吵醒他吧。）' : this.talkLine(v), extra: '' };
      if (!asleep && first) { r.met = true; this.log('認識了' + v.name + '：' + v.def.about); }
      this.openPanel(() => {
        const t = D.TALK[v.id], need = v.def.need, have = this.inv(need.item), doneToday = r.needDay === this.day;
        let needText = '';
        if (!asleep) {
          if (doneToday) needText = t.done;
          else needText = (v.id === 'lu' && this.project.done && t.needDone) ? t.needDone : (r.helped ? t.need : t.need1);
        }
        const body = '<p class="say">「' + esc(st.line) + '」</p>' + (st.extra ? '<p class="say">' + st.extra + '</p>' : '') +
          (needText ? '<p class="say need">「' + esc(needText) + '」</p>' : '') +
          (!asleep && !doneToday ? '<p class="meta">今天想要：<b>' + need.item + ' ×' + need.n + '</b>（你有 ' + have + '）</p>' : '') +
          (r.helped ? '<p class="meta">幫過他之後：' + esc(v.def.helped) + '</p>' : '');
        const btns = [];
        if (!asleep) {
          btns.push({ label: r.chatDay === this.day ? '再聊幾句' : '閒聊', act: () => { st.line = this.chat(v); st.extra = ''; } });
          btns.push({ label: '把' + need.item + ' ×' + need.n + '交給' + v.name, primary: true, disabled: doneToday || have < need.n, hint: doneToday ? '今天已經幫過了' : have < need.n ? '你的' + need.item + '不夠' : '', act: () => { const res = this.deliver(v); st.line = res.line; st.extra = res.extra || ''; } });
        }
        btns.push({ label: '告辭', act: () => this.closePanel() });
        return { title: v.name, glyph: v.ch, glyphInk: v.def.ink, sub: D.famWord(r.fam) + ' · ' + (this.npcs.doing(v) || ''), body, buttons: btns };
      });
    }
    chat(v) {
      const r = this.rel[v.id], p = this.player, t = D.TALK[v.id];
      if (r.chatDay === this.day) return '（你們又聊了幾句家常，沒什麼新鮮事。）';
      r.chatDay = this.day; r.fam++; p.joy = Math.min(100, p.joy + 3);
      this.toast('和' + v.name + '熟了一點。', 2000);
      if (v.id === 'gui') return this.gossip();   // 桂婆認得村裡的人：聊天就是打聽
      const pool = t.hello.slice(1).concat([t[v.block && v.block.talk] || t.hello[0]]);
      return pool[(this.day + r.fam) % pool.length];
    }
    gossip() {
      const G = D.GOSSIP, list = [];
      if (!this.helped('zhou')) list.push(G.zhouNeed);
      if (!this.project.done) list.push(G.luNeed, G.project);
      if (!this.helped('ahe')) list.push(G.aheNeed);
      if (!this.helped('qing')) list.push(G.quietNeed);
      if (this.project.done) list.push(G.built);
      if (this.raining()) list.push(G.rain);
      list.push(G.north, G.west, G.meadow);
      return list[(this.day * 7 + Math.floor(this.min / 37)) % list.length];
    }
    deliver(v) {
      const r = this.rel[v.id], p = this.player, need = v.def.need, t = D.TALK[v.id];
      if (r.needDay === this.day || this.inv(need.item) < need.n) return { line: t.done };
      this.addItem(need.item, -need.n);
      r.needDay = this.day; r.helps++;
      const first = !r.helped; r.helped = true;
      p.coins += 3; p.renown += 1; r.fam += 2; p.joy = Math.min(100, p.joy + 4);
      let line = first ? t.thanks1 : t.thanks, extra = '';
      switch (v.id) {
        case 'ahe': if (first) this.log('阿禾清了田溝。往後每片田每天能多收一回米。'); break;
        case 'zhou': if (first) this.log('小舟修好了漁具。'); break;
        case 'lu': {
          const room = Math.max(0, D.PROJECT.need['石'] - this.project['石']), used = Math.min(room, need.n);
          if (used && !this.project.done) { this.project['石'] += used; this.log('魯生送石去打地基。'); extra = '（南街工地的石頭 ' + this.project['石'] + '/' + D.PROJECT.need['石'] + '）'; this.checkProject(); }
          else if (first) this.log('魯生收下了石頭，說要拿去修井台。');
          break;
        }
        case 'gui': if (first) { this.flags.teaCheap = true; this.log('桂婆說往後喝茶、買茶葉都算你便宜些。'); } break;
        case 'qing': if (first) { this.flags.clinicCheap = true; this.log('青嵐說往後來草堂看身子，診金算你一半。'); } break;
        case 'yun': {
          const id = TIP_ORDER.find((a) => !this.flags.tips[a] && !this.flags.farFirst[a]);
          if (id) { this.flags.tips[id] = true; const a = this.world.areas[id]; line = (first ? t.thanks1 : t.thanks) + a.tip + '（全島圖上畫了個圈）'; this.log('雲客說起' + a.name + '：' + a.tip); }
          else line = t.thanksNone;
          break;
        }
        case 'tao': if (first) this.log('陶娘說等窯火旺了，要燒個碗送你。'); break;
      }
      this.applyBonus();
      this.toast('得三文 · 人望 +1 · 和' + v.name + '更熟了', 2600);
      this.save();
      return { line, extra };
    }

    // ---------- 南街添屋 ----------
    openProject() {
      const pr = this.project, need = D.PROJECT.need;
      this.openPanel(() => {
        const rows = ['木', '石', '草'].map((m) => '<span class="mat' + (pr[m] >= need[m] ? ' full' : '') + '"><b>' + m + '</b> ' + Math.min(pr[m], need[m]) + '／' + need[m] + '</span>').join('');
        const body = pr.done
          ? '<p>南街的新屋已經落成。陶娘' + (this.flags.taoJoined ? '住進去了，常在門前捏陶。' : '就要搭船來了。') + '</p><div class="mats">' + rows + '</div>'
          : '<p>魯生要在南街蓋一間屋。島外有位陶匠想搬來，屋蓋好了她就來。</p><p>材料可以分次交，交了的都記在榜上；交給魯生的石頭也算在這裡。</p><div class="mats">' + rows + '</div>';
        const btns = pr.done ? [] : ['木', '石', '草'].map((m) => ({
          label: '交一份' + m + '（你有 ' + this.inv(m) + '）', primary: true, disabled: pr[m] >= need[m] || this.inv(m) < 1, hint: pr[m] >= need[m] ? m + '已經夠了' : this.inv(m) < 1 ? '你沒有' + m : '',
          act: () => this.contribute(m)
        }));
        btns.push({ label: '離開', act: () => this.closePanel() });
        return { title: D.PROJECT.name, glyph: '榜', glyphInk: '#5a3e2b', sub: pr.done ? '已落成' : '籌備中', body, buttons: btns };
      });
    }
    contribute(m) {
      const pr = this.project;
      if (pr.done || pr[m] >= D.PROJECT.need[m] || this.inv(m) < 1) return;
      this.addItem(m, -1); pr[m]++; this.player.renown++;
      this.log('你送了一份' + m + '到南街工地。');
      this.toast(m + ' 送到工地了 · 人望 +1', 2200);
      this.checkProject();
      this.save();
    }
    checkProject() {
      const pr = this.project, need = D.PROJECT.need;
      if (pr.done || !['木', '石', '草'].every((m) => pr[m] >= need[m])) return false;
      pr.done = true;
      this.world.buildNova();
      this.player.renown += 3;
      this.log('南街的新屋落成了。');
      this.toast('材料齊了！魯生領著大夥，南街立起了一間新屋。人望 +3', 5000);
      // 陶娘搭船來：白天的話過一會兒就到，太晚了就明早
      this.flags.taoDue = (this.min >= 1200 || this.min < 300) ? (this.min < 300 ? this.day : this.day + 1) * 1440 + 420 : this.abs + 25;
      return true;
    }
    onTaoSettled() {
      if (this.flags.taoJoined) return;
      this.flags.taoJoined = true;
      this.log('陶娘搬來了。');
      this.toast('陶娘搬進了南街的新屋。去打個招呼吧。', 4000);
      this.save();
    }

    // ---------- 井、集 ----------
    openWell() {
      const node = this.world.nodes.find((n) => n.kind === 'water');
      this.openPanel(() => {
        const left = this.world.leftOf(node, this.day), canDrink = this.abs - this.player.wellT >= 60;
        return {
          title: '井', glyph: '井', glyphInk: '#2f5560', sub: '村心的老井',
          body: '<p>井水清涼。汲上來的水可以帶走，桂婆的茶肆天天要用。</p><p class="meta">今天還能汲 ' + left + ' 桶（每桶耗 ' + D.GATHER.water.sta + ' 點力）。</p>',
          buttons: [
            { label: '汲一桶水', primary: true, disabled: !left, hint: left ? '' : '今天汲夠了', act: () => { this.closePanel(); this.startGather(node); } },
            { label: '喝一口井水（力 +6）', disabled: !canDrink, hint: canDrink ? '' : '剛喝過，過一個時辰再來', act: () => { const p = this.player; p.sta = Math.min(100, p.sta + 6); p.joy = Math.min(100, p.joy + 1); p.wellT = this.abs; this.toast('涼水下肚，精神好了些。力 +6'); } },
            { label: '離開', act: () => this.closePanel() }
          ]
        };
      });
    }
    openMarket() {
      const open = this.min >= MARKET_OPEN && this.min < MARKET_CLOSE;
      this.openPanel(() => {
        const at = this.npcs.list.filter((v) => v.active && !v.inside && v.dest && /^market/.test(v.dest.spot || '') && !v.moving).map((v) => v.name);
        const p = this.player;
        if (!open) return { title: '村集', glyph: '集', glyphInk: '#6a4a30', sub: '已收攤', body: '<p>攤子都收了，明早七點再開。</p>', buttons: [{ label: '離開', act: () => this.closePanel() }] };
        const btns = [];
        for (const m in D.MARKET_SELL) btns.push({ label: '賣一份' + m + '（+' + D.MARKET_SELL[m] + '文，你有 ' + this.inv(m) + '）', disabled: this.inv(m) < 1, act: () => { this.addItem(m, -1); p.coins += D.MARKET_SELL[m]; this.toast('賣了一份' + m + '，+' + D.MARKET_SELL[m] + '文'); } });
        for (const m in D.MARKET_BUY) btns.push({ label: '買一份' + m + '（' + D.MARKET_BUY[m] + '文）', primary: true, disabled: p.coins < D.MARKET_BUY[m], hint: p.coins < D.MARKET_BUY[m] ? '錢不夠' : '', act: () => { this.addItem(m, 1); p.coins -= D.MARKET_BUY[m]; this.toast('買了一份' + m + '，−' + D.MARKET_BUY[m] + '文'); } });
        btns.push({ label: '離開', act: () => this.closePanel() });
        return {
          title: '村集', glyph: '集', glyphInk: '#6a4a30', sub: '你有 ' + p.coins + ' 文',
          body: '<p>' + (at.length ? at.join('、') + '在集上。' : '這會兒集上人少，午後才熱鬧。') + '</p><p class="meta">集上收米、魚、木、石、草；賣米和魚。茶葉要到茶肆買。</p>', buttons: btns
        };
      });
    }

    // ---------- 屋裡的家具 ----------
    openFurn(f) {
      const it = D.BLDGS[this.scene].interior, code = f.code, p = this.player;
      const info = (txt) => this.openPanel(() => ({ title: D.FURN[code].ch, glyph: D.FURN[code].ch, glyphInk: D.FURN[code].ink, body: '<p>' + esc(txt) + '</p>', buttons: [{ label: '好', act: () => this.closePanel() }] }));
      const here = (id) => this.occupants(this.scene).some((o) => o.v.id === id && !(o.v.block && o.v.block.talk === 'sleep'));
      if (it === 'home' && code === 'B') return this.openBed();
      if (it === 'home' && code === 'S') return this.openStove();
      if (it === 'tea' && code === 'Y') {
        if (!here('gui')) return info('桂婆不在，茶爐還沒熱。她一早去井邊打水，等會兒就回來。');
        return this.openPanel(() => {
          const tea = this.flags.teaCheap ? D.PRICE.teaCheap : D.PRICE.tea, leaf = this.flags.teaCheap ? D.PRICE.leafCheap : D.PRICE.leaf;
          return {
            title: '茶桌', glyph: '茶', glyphInk: '#3f6a40', sub: '你有 ' + p.coins + ' 文' + (this.flags.teaCheap ? ' · 桂婆算你便宜' : ''),
            body: '<p>桂婆端來一壺熱茶，隔壁桌的人正說著閒話。</p>',
            buttons: [
              { label: '喝茶歇腳（' + tea + '文，力 +12、愜意 +8）', primary: true, disabled: p.coins < tea, hint: p.coins < tea ? '錢不夠' : '', act: () => { p.coins -= tea; this.passTime(30); p.sta = Math.min(100, p.sta + 12); p.joy = Math.min(100, p.joy + 8); this.closePanel(); this.openPanel(() => ({ title: '閒談', glyph: '茶', glyphInk: '#3f6a40', body: '<p class="say">「' + esc(this.gossip()) + '」</p><p class="meta">坐了兩刻鐘，力 +12、愜意 +8。</p>', buttons: [{ label: '好', act: () => this.closePanel() }] })); } },
              { label: '買一包茶葉（' + leaf + '文）', disabled: p.coins < leaf, hint: p.coins < leaf ? '錢不夠' : '', act: () => { p.coins -= leaf; this.addItem('茶', 1); this.toast('買了一包茶葉。雲客正想念這一口。'); } },
              { label: '離開', act: () => this.closePanel() }
            ]
          };
        });
      }
      if (it === 'herb' && code === 'H') {
        if (!here('qing')) return info('藥櫃上掛著木牌：「出診中」。青嵐午後多半在草堂。');
        return this.openPanel(() => {
          const fee = this.flags.clinicCheap ? D.PRICE.clinicCheap : D.PRICE.clinic;
          return {
            title: '草堂', glyph: '藥', glyphInk: '#3f6a2a', sub: '你有 ' + p.coins + ' 文' + (this.flags.clinicCheap ? ' · 診金減半' : ''),
            body: '<p>青嵐替你按了按肩背，泡了一碗苦苦的藥茶。</p>',
            buttons: [
              { label: '請青嵐看看（' + fee + '文，力回滿、愜意 +10）', primary: true, disabled: p.coins < fee, hint: p.coins < fee ? '錢不夠' : '', act: () => { p.coins -= fee; this.passTime(40); p.sta = 100; p.joy = Math.min(100, p.joy + 10); this.closePanel(); this.toast('肩背鬆了，身子輕了。力回滿。', 3000); } },
              { label: '離開', act: () => this.closePanel() }
            ]
          };
        });
      }
      if (it === 'herb' && code === 'R') {
        const ok = this.abs - p.restT >= 120;
        return this.openPanel(() => ({ title: '榻', glyph: '榻', glyphInk: '#6a4a33', body: '<p>草堂的竹榻，誰累了都能躺一會兒，不收錢。</p>', buttons: [
          { label: '躺兩刻鐘（力 +10）', primary: true, disabled: !ok, hint: ok ? '' : '剛躺過', act: () => { p.restT = this.abs; this.passTime(30); p.sta = Math.min(100, p.sta + 10); this.closePanel(); this.toast('躺了一會兒。力 +10'); } },
          { label: '離開', act: () => this.closePanel() }] }));
      }
      if (it === 'inn' && code === 'B') {
        return this.openPanel(() => ({ title: '客房', glyph: '床', glyphInk: '#6a4a33', sub: '你有 ' + p.coins + ' 文', body: '<p>客棧的床，乾淨，就是有點硬。</p>', buttons: [
          { label: '歇一個時辰（' + D.PRICE.innRest + '文，力 +25）', primary: true, disabled: p.coins < D.PRICE.innRest, act: () => { p.coins -= D.PRICE.innRest; this.passTime(60); p.sta = Math.min(100, p.sta + 25); this.closePanel(); this.toast('歇了一個時辰。力 +25'); } },
          { label: '離開', act: () => this.closePanel() }] }));
      }
      const txt = (FURN_TEXT[it] && FURN_TEXT[it][code]) || ('一' + (code === 'U' ? '張' : '件') + D.FURN[code].ch + '。');
      return info(txt);
    }
    openBed() {
      const p = this.player;
      this.openPanel(() => {
        const night = this.min >= 1080 || this.min < 300;
        return {
          title: '床', glyph: '床', glyphInk: '#6a4a33', sub: '自己的床',
          body: '<p>' + (night ? '天黑了，被窩正暖。' : '天還亮著。小睡一會兒也好。') + '</p>',
          buttons: [
            { label: '歇一個時辰（力 +25）', act: () => { this.passTime(60); p.sta = Math.min(100, p.sta + 25); p.joy = Math.min(100, p.joy + 3); this.closePanel(); this.toast('歇了一個時辰。力 +25'); } },
            { label: '睡到明晨', primary: true, disabled: !night, hint: night ? '' : '傍晚六點以後才睡得著', act: () => this.sleep() },
            { label: '離開', act: () => this.closePanel() }
          ]
        };
      });
    }
    sleep() {
      const p = this.player;
      this.closePanel();
      this.sleeping = true;
      if (this.min >= 300) { this.min = 1440; this.day++; this.onNewDay(); }
      this.min = 360;
      this.sleeping = false;
      p.sta = 100; p.full = Math.max(0, p.full - 15); p.joy = Math.min(100, p.joy + 10);
      this.npcs.placeAll(this.day, this.min);
      if (this.flags.taoDue && this.abs >= this.flags.taoDue - 60) { /* 陶娘的船早上七點到 */ }
      this.toast('第' + zh(this.day) + '日，' + (this.raining(true) ? '外頭在下雨。' : '天晴。') + '睡得很好，力回滿了。', 4200);
      this.save();
    }
    openStove() {
      const p = this.player;
      const cook = (name, need, full, joy, mins) => ({
        label: name + '（' + Object.entries(need).map(([k, n]) => k + n).join('、') + '，飽 +' + full + '）', primary: true,
        disabled: Object.entries(need).some(([k, n]) => this.inv(k) < n), hint: '材料不夠',
        act: () => { for (const [k, n] of Object.entries(need)) this.addItem(k, -n); this.passTime(mins); p.full = Math.min(100, p.full + full); p.joy = Math.min(100, p.joy + joy); this.closePanel(); this.toast('熱騰騰的' + name.replace(/^[煮烤]/, '') + '下肚。飽 +' + full + '、愜意 +' + joy, 3000); }
      });
      this.openPanel(() => ({
        title: '灶', glyph: '灶', glyphInk: '#8f3a24', sub: '自己的灶',
        body: '<p>生火、淘米、下鍋。熱飯比生吃頂飽得多。</p><p class="meta">你有：米 ' + this.inv('米') + '、魚 ' + this.inv('魚') + '</p>',
        buttons: [cook('煮魚飯', { '米': 1, '魚': 1 }, 50, 8, 30), cook('煮白粥', { '米': 1 }, 28, 4, 20), cook('烤魚', { '魚': 1 }, 26, 4, 20), { label: '離開', act: () => this.closePanel() }]
      }));
    }
    // 背包裡的一樣東西
    openItem(n) {
      const p = this.player;
      const eat = { '米': ['生嚼一把（飽 +8）', () => { p.full = Math.min(100, p.full + 8); this.toast('嚼了一把生米，硬邦邦的。飽 +8'); }],
        '魚': ['生吃（飽 +10、愜意 −2）', () => { p.full = Math.min(100, p.full + 10); p.joy = Math.max(0, p.joy - 2); this.toast('生魚有點腥。飽 +10'); }],
        '水': ['喝掉（力 +4）', () => { p.sta = Math.min(100, p.sta + 4); this.toast('喝了口水。力 +4'); }] }[n];
      this.openPanel(() => ({
        title: n, glyph: n, glyphInk: '#1c1a17', sub: '你有 ' + this.inv(n),
        body: '<p>' + esc(D.ITEM_INFO[n] || '') + '</p>' + (n === '米' || n === '魚' ? '<p class="meta">在自己屋裡的灶上煮熟，效果好得多。</p>' : ''),
        buttons: (eat ? [{ label: eat[0], disabled: this.inv(n) < 1, act: () => { this.addItem(n, -1); eat[1](); this.closePanel(); } }] : []).concat([{ label: '好', act: () => this.closePanel() }])
      }));
    }

    // ---------- 見聞錄 ----------
    log(text) { this.journal.push({ d: this.day, m: Math.floor(this.min), t: text }); if (this.journal.length > 120) this.journal.shift(); }
    openJournal() {
      this.openPanel(() => {
        const p = this.player;
        const known = this.npcs.list.filter((v) => this.rel[v.id].met);
        const people = known.length ? known.map((v) => {
          const r = this.rel[v.id], ask = r.needDay === this.day ? '今天幫過了' : '想要 ' + v.def.need.item + ' ×' + v.def.need.n;
          return '<li><span class="g" style="color:' + v.def.ink + '">' + v.ch + '</span><div><b>' + v.name + '</b>　' + D.famWord(r.fam) + '　<span class="meta">' + ask + '</span><br><span class="meta">' + esc(v.def.about) + (r.helped ? '　' + esc(v.def.helped) : '') + '</span></div></li>';
        }).join('') : '<li class="meta">還沒認識誰。走近村民按 E 說話。</li>';
        const far = Object.keys(this.flags.farFirst).map((id) => this.world.areas[id] && this.world.areas[id].name).filter(Boolean);
        const notes = this.journal.slice().reverse().slice(0, 40).map((e) => '<li><span class="when">第' + zh(e.d) + '日 ' + hhmm(e.m) + '</span>' + esc(e.t) + '</li>').join('');
        return {
          title: '見聞錄', glyph: '錄', glyphInk: '#51473b', sub: '第' + zh(this.day) + '日 ' + hhmm(this.min),
          body: '<h3>自己</h3><p class="meta">銅錢 ' + p.coins + ' 文　人望 ' + p.renown + '（街坊對你幫忙的認可）　膽氣 ' + p.courage + '（第一次在遠處採集時增長' + (far.length ? '；去過：' + far.join('、') : '') + '）</p>' +
            '<p class="meta">南街添屋：' + (this.project.done ? '已落成' : '木 ' + this.project['木'] + '/2、石 ' + this.project['石'] + '/2、草 ' + this.project['草'] + '/2') + '</p>' +
            '<h3>鄰里</h3><ul class="people">' + people + '</ul><h3>見聞</h3><ul class="notes">' + notes + '</ul>',
          buttons: [{ label: '合上', act: () => this.closePanel() }]
        };
      });
    }
    openHelp() {
      this.openPanel(() => ({
        title: '怎麼過日子', glyph: '人', glyphInk: '#b4392a',
        body: '<p>你是島上村子裡的一個「人」。村民照自己的作息過日子：早上下田、開茶肆，中午歇腳，午後趕集，傍晚回家。</p>' +
          '<h3>操作</h3><p><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> 或方向鍵走路；點地面就走過去，點村民、門、林子會走到旁邊再做事。<kbd>E</kbd> 和身邊的人、門、採集處互動（好幾樣在旁邊時會讓你選）。<kbd>M</kbd> 全島圖，<kbd>J</kbd> 見聞錄，<kbd>空白</kbd> 暫停，<kbd>Esc</kbd> 合上。手機：點地面走路，右下角「互動」。</p>' +
          '<h3>過一天</h3><p>到林子伐木、到石灘撿石、割草、收米、捕魚、到井邊汲水。每一處每天能收的次數有限（紅點是還能收的），隔天恢復；採集會花力氣。</p>' +
          '<p>村民頭上的小字是他今天想要的東西。送到他本人手上，他能把手邊的事做成，你也得到銅錢、人望和情分；有幾件事會一直改變村子（田多收、漁具修好、茶肆與草堂算你便宜、聽到島上的好地方）。</p>' +
          '<p>井邊的「榜」寫著南街要添一間屋：湊齊木、石、草，屋就會立起來，還會搬來一位新鄰居。</p>' +
          '<p>回自己屋裡用灶煮飯、上床歇息；傍晚六點以後可以睡到明晨。太晚不睡，人會撐不住。</p>' +
          '<p class="meta">存檔在這個瀏覽器裡，每二十秒自動存一次，關掉頁面時也會存。</p>',
        buttons: [{ label: '好', act: () => this.closePanel() }]
      }));
    }
    openPause() {
      this.openPanel(() => ({
        title: '暫停', glyph: '止', glyphInk: '#51473b', sub: '第' + zh(this.day) + '日 ' + hhmm(this.min),
        body: '<p>村子停在這一刻。</p>',
        buttons: [{ label: '繼續', primary: true, act: () => this.closePanel() }, { label: '怎麼玩', act: () => { this.closePanel(); this.openHelp(); } },
          { label: '存檔，回到標題頁', act: () => { this.save(); this.closePanel(); this.running = false; showStart(this); } }]
      }));
    }

    // ---------- 面板 ----------
    openPanel(builder) {
      this.action = null; this.cancelMove(); this.player.path = []; this.player.prog = 0;
      this.panel = { builder, spec: null, chooser: false };
      this.renderPanel();
    }
    renderPanel() {
      if (!this.panel) return;
      const spec = this.panel.builder(); this.panel.spec = spec; this.panel.chooser = !!spec.chooser;
      $('p-glyph').textContent = spec.glyph || ''; $('p-glyph').style.color = spec.glyphInk || '';
      $('p-title').textContent = spec.title || ''; $('p-sub').textContent = spec.sub || '';
      $('p-body').innerHTML = spec.body || ''; $('p-body').classList.toggle('hidden', !spec.body);
      const box = $('p-btns'); box.innerHTML = '';
      spec.buttons.forEach((b, k) => {
        const el = document.createElement('button');
        el.className = 'pbtn' + (b.primary ? ' primary' : ''); el.disabled = !!b.disabled; el.type = 'button';
        el.innerHTML = '<kbd>' + (k + 1) + '</kbd><span>' + esc(b.label) + '</span>' + (b.disabled && b.hint ? '<small>' + esc(b.hint) + '</small>' : '');
        el.addEventListener('click', () => this.pressButton(k));
        box.appendChild(el);
      });
      $('panel').classList.remove('hidden');
      $('panel').classList.toggle('chooser', this.panel.chooser);
      this.panelH = $('panel').offsetHeight;
      this.updateHud(true);
    }
    pressButton(k) {
      if (!this.panel) return;
      const b = this.panel.spec.buttons[k]; if (!b || b.disabled) return;
      const before = this.panel;
      b.act();
      if (this.panel && this.panel === before) this.renderPanel();
      this.updateHud(true);
    }
    closePanel() { if (!this.panel) return; this.panel = null; $('panel').classList.add('hidden'); this.keys.clear(); }
    openMap() { if (!this.running) return; this.mapOpen = true; this.cancelMove(); $('mapview').classList.remove('hidden'); this.drawMapView(); }
    closeMap() { this.mapOpen = false; $('mapview').classList.add('hidden'); this.keys.clear(); }
    drawMapView() { this.mapInfo = this.r.drawMap($('mapcv'), this); }

    // ---------- 介面 ----------
    toast(text, ms) {
      const box = $('toasts'), el = document.createElement('div'); el.className = 'toast'; el.textContent = text; box.appendChild(el);
      while (box.children.length > 4) box.removeChild(box.firstChild);
      setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 500); }, ms || 2600);
    }
    updateHud(force) {
      if (!this.running) return;
      const p = this.player;
      $('dayname').textContent = '第' + zh(this.day) + '日'; $('period').textContent = periodOf(this.min);
      $('hhmm').textContent = hhmm(this.min); $('weather').textContent = this.raining() ? '雨' : (this.min >= 1140 || this.min < 300 ? '夜' : '晴');
      for (const [id, v] of [['full', p.full], ['sta', p.sta], ['joy', p.joy]]) {
        const el = $('bar-' + id); el.style.setProperty('--p', (v / 100).toFixed(3)); el.classList.toggle('low', v < 25); el.title = { full: '飽', sta: '力', joy: '愜意' }[id] + ' ' + Math.round(v);
      }
      // 背包
      const sig = JSON.stringify([p.inv, p.coins, p.renown, p.courage]);
      if (force || sig !== this.bagSig) {
        this.bagSig = sig;
        const bag = $('bag');
        bag.innerHTML = '<span class="chip coin" title="銅錢"><b>文</b>' + p.coins + '</span>' +
          D.ITEMS.map((n) => '<button class="chip item' + (this.inv(n) ? '' : ' zero') + '" data-item="' + n + '" title="' + esc(D.ITEM_INFO[n]) + '"><b>' + n + '</b>' + this.inv(n) + '</button>').join('') +
          '<span class="chip stat" title="人望：街坊對你幫忙的認可">望 ' + p.renown + '</span><span class="chip stat" title="膽氣：第一次在遠處採集時增長">膽 ' + p.courage + '</span>';
      }
      // 提示
      let tip = '';
      if (this.action) tip = D.GATHER[this.action.node.kind].verb + '中……';
      else if (!this.panel) {
        const c = this.candidates();
        if (c.length) tip = '<kbd>E</kbd> ' + esc(c[0].label) + (c.length > 1 ? '<span class="more">　還有 ' + (c.length - 1) + ' 樣</span>' : '');
      }
      if (tip !== this.tipSig) { this.tipSig = tip; $('prompt').innerHTML = tip; $('prompt').classList.toggle('hidden', !tip); $('btn-act').classList.toggle('ready', !!tip && !this.action); }
    }

    // ---------- 輸入 ----------
    bindInput() {
      const MOVE = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];
      window.addEventListener('keydown', (e) => {
        if (!this.running) { if (e.code === 'Enter' && !$('start').classList.contains('hidden')) { const b = $('b-continue'); (b.disabled ? $('b-new') : b).click(); } return; }
        if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
        if (this.mapOpen) { if (e.code === 'KeyM' || e.code === 'Escape') { this.closeMap(); e.preventDefault(); } return; }
        if (this.panel) {
          if (e.code === 'Escape') { this.closePanel(); e.preventDefault(); return; }
          const m = /^(?:Digit|Numpad)([1-9])$/.exec(e.code);
          if (m) { this.pressButton(+m[1] - 1); e.preventDefault(); return; }
          if (e.code === 'KeyE') { this.pressE(); e.preventDefault(); }
          if (e.code === 'Space' && this.panel.spec && this.panel.spec.title === '暫停') { this.closePanel(); e.preventDefault(); }
          return;
        }
        if (MOVE.indexOf(e.code) >= 0) { this.keys.add(e.code); if (this.action) this.action = null; if (this.pending || this.walkTarget) this.cancelMove(); e.preventDefault(); return; }
        if (e.repeat) return;
        if (e.code === 'KeyE') { this.pressE(); e.preventDefault(); }
        else if (e.code === 'KeyM') { this.openMap(); e.preventDefault(); }
        else if (e.code === 'KeyJ') { this.openJournal(); e.preventDefault(); }
        else if (e.code === 'KeyH') { this.openHelp(); e.preventDefault(); }
        else if (e.code === 'Space') { this.openPause(); e.preventDefault(); }
        else if (e.code === 'Escape') { if (this.action) this.action = null; }
      });
      window.addEventListener('keyup', (e) => this.keys.delete(e.code));
      window.addEventListener('blur', () => this.keys.clear());
      $('world').addEventListener('pointerdown', (e) => {
        if (!this.running) return;
        const q = this.r.screenToTile(e.clientX, e.clientY);
        this.tapTile(q.x, q.y, q.fx, q.fy);
      });
      $('btn-act').addEventListener('click', () => this.pressE());
      $('btn-map').addEventListener('click', () => this.openMap());
      $('btn-journal').addEventListener('click', () => this.openJournal());
      $('btn-pause').addEventListener('click', () => this.openPause());
      $('minimap').addEventListener('click', () => this.openMap());
      $('p-close').addEventListener('click', () => this.closePanel());
      $('mv-close').addEventListener('click', () => this.closeMap());
      $('bag').addEventListener('click', (e) => { const b = e.target.closest('[data-item]'); if (b) this.openItem(b.dataset.item); });
      $('mapcv').addEventListener('pointerdown', (e) => {
        if (!this.mapInfo || this.scene !== 'out') return;
        const rc = $('mapcv').getBoundingClientRect(), x = Math.floor((e.clientX - rc.left) / this.mapInfo.k), y = Math.floor((e.clientY - rc.top) / this.mapInfo.k);
        const W = this.world;
        if (!W.inb(x, y) || !W.explored[W.i(x, y)]) { this.toast('那裡還沒走過，地圖上是空白的。'); return; }
        const tgt = W.walk(x, y) ? { x, y } : W.nearestWalk(x, y);
        const path = W.pathPlayer(this.player.x, this.player.y, tgt.x, tgt.y);
        if (!path) { this.toast('從這裡走不到那裡。'); return; }
        this.walk(path, null); this.drawMapView();
        this.toast('出發了。按 M 合上地圖，或邊走邊看。', 2000);
      });
      window.addEventListener('resize', () => { if (this.mapOpen) this.drawMapView(); });
      const flush = () => this.save();
      window.addEventListener('pagehide', flush);
      document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });
    }
  }

  // ---------- 標題頁 ----------
  function summary(s) {
    if (!s) return '';
    const done = s.project && s.project.done;
    return '第' + zh(s.day) + '日 ' + periodOf(s.min) + '　人望 ' + ((s.player && s.player.renown) | 0) + '　南街新屋：' + (done ? '已落成' : '籌備中') +
      (s.savedAt ? '　（' + new Date(s.savedAt).toLocaleString('zh-TW', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) + ' 存）' : '');
  }
  function showStart(game) {
    const s = Game.readSave();
    $('start').classList.remove('hidden'); $('hud').classList.add('hidden');
    $('start-save').textContent = s ? summary(s) : '還沒有存檔。';
    $('b-continue').disabled = !s;
    const bn = $('b-new'); bn.dataset.arm = ''; bn.textContent = s ? '重新開始' : '開始過日子';
    $('start-note').textContent = '';
  }
  function boot(hotData) {
    const params = new URLSearchParams(location.search);
    let game;
    try { game = new Game(); } catch (e) { $('loading').textContent = '生成地圖時出了錯：' + e.message; throw e; }
    root.RJ = { game, D, U, Game };
    $('loading').classList.add('hidden');
    $('b-continue').addEventListener('click', () => { const s = Game.readSave(); if (s) game.load(s); });
    $('b-new').addEventListener('click', () => {
      const bn = $('b-new');
      if (Game.readSave() && !bn.dataset.arm) { bn.dataset.arm = '1'; bn.textContent = '再按一次：舊的日子會被蓋掉'; $('start-note').textContent = '舊存檔會被新的一天取代。'; return; }
      game.newGame();
    });
    $('b-help').addEventListener('click', () => { $('start').classList.add('hidden'); game.running = true; game.openHelp(); const close = game.closePanel.bind(game); game.closePanel = () => { close(); game.closePanel = close; game.running = false; showStart(game); }; });
    const hot = root.claude && root.claude.hot;
    if (hot && hot.snapshot) try { hot.snapshot(() => (game.running ? { save: game.serialize() } : {})); } catch (e) { /* 預覽環境沒有就算了 */ }
    if (hotData && hotData.save) { game.load(hotData.save); return; }
    if (params.get('fresh') === '1') { game.newGame(); return; }
    if (params.get('autostart') === '1') { const s = Game.readSave(); if (s) game.load(s); else game.newGame(); return; }
    showStart(game);
  }
  root.Game = Game;
  root.bootRenjian = boot;
  const go = () => { const hot = root.claude && root.claude.hot; if (hot && hot.ready) hot.ready(boot); else boot((hot && hot.data) || {}); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => setTimeout(go, 30)); else setTimeout(go, 30);
})(window);
