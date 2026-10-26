// game.js —— 主迴圈、輸入、玩家、互動（說話、採集、進屋、灶床茶桌、集、井、榜）、幫忙與回報、共同建設、
// 野獸與打獵、過路貨郎、棄屋、魄力與村長、蘆灣村、存檔、介面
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
  const TIP_ORDER = ['north', 'meadow', 'luwan', 'bamboo', 'west', 'eastwood', 'cape', 'westcreek'];
  const MARKET_OPEN = 420, MARKET_CLOSE = 1110;
  const VILLAGE_PROJECTS = ['nova', 'well', 'pass'];
  const RUINS = ['ruinW', 'ruinN', 'ruinS'];
  const wRank = (w) => D.WEAPON_ORDER.indexOf(w);
  const matText = (need) => Object.entries(need).map(([k, n]) => k + n).join('、');

  // ---------- 試做：禁字令底下的「寫」與「說」 ----------
  // 寫出來的（面板、背包、提示、告示、見聞錄）：被禁的字缺筆；說出口的（「」裡的話）：改口。
  // 字串裡 \uE000 後面那個字是說溜了嘴：照原字寫出來、標紅。禁令沒貼出來時，把這個記號拿掉就好。
  const SLIP = '\uE000', QB_RE = new RegExp('[' + Object.keys(D.EDICT.quebi).join('') + ']', 'g');
  function censor(html, on) {
    if (html === undefined || html === null) return '';
    html = String(html);
    if (!on) return html.indexOf(SLIP) >= 0 ? html.split(SLIP).join('') : html;
    const E = D.EDICT;
    let depth = 0;
    return html.split(/(<[^>]*>)/).map((seg) => {
      if (seg[0] === '<') { if (/^<\/?(p|li|h3|div)\b/i.test(seg)) depth = 0; return seg; }   // 段落換了，引號一定合上了
      let out = '', run = '';
      const flush = () => {
        if (!run) return;
        if (depth > 0) {
          let r = run.split(SLIP + E.ch).join('\uE001');
          for (const [a, b] of E.speech) r = r.split(a).join(b);
          out += r.split('\uE001').join('<b class="slip">' + E.ch + '</b>').split(SLIP).join('');
        } else out += run.split(SLIP).join('').replace(QB_RE, (c) => '<span class="qb qb-' + E.quebi[c] + '">' + c + '</span>');
        run = '';
      };
      for (const c of seg) {
        if (c === '「') { flush(); depth++; out += c; }
        else if (c === '」') { flush(); depth = Math.max(0, depth - 1); out += c; }
        else run += c;
      }
      flush();
      return out;
    }).join('');
  }

  // 別人家裡的家具：看一眼的說明
  const FURN_TEXT = {
    home: { C: '櫃子裡收著幾件舊衣裳，和一本記帳的小冊子。', T: '桌上一盞油燈、一隻粗瓷碗。' },
    farm: { B: '床，被子疊得方方正正。', S: '別人家的灶，鍋裡還溫著一點粥。不是你家的，別動。', A: '竹簍裡裝著穀種。', T: '桌上擺著明天要帶去田裡的飯糰。', F: '水缸。' },
    tea: { K: '爐上的水咕嘟咕嘟響。', F: '大水缸，桂婆一天要挑好幾趟水。', U: '竹凳，坐上去會吱一聲。' },
    herb: { T: '桌上攤著幾張藥方。', A: '簍裡曬乾的草藥，聞起來有點苦。' },
    wood: { W: '一堆刨好的木料，有松香味。', J: '工作案，上頭放著鑿子和墨斗。' },
    inn: { T: '客人吃飯的桌子。', F: '水缸。' },
    fishhome: { B: '小舟的床，枕邊放著一捲麻繩。', S: '小舟家的灶，有股魚香。', X: '掛在牆上的漁網，有幾處補過。', T: '桌上有半碗冷飯。', F: '水缸。' },
    pottery: { B: '陶娘的床。', P: '剛捏好的陶坯，還沒燒。', G: '一座小窯，窯口還是冷的。（陶作還沒做進來。）', T: '桌上擺著一隻歪歪的碗。', S: '陶娘家的灶。' },
    hunter: { B: '石虎的床，鋪著一張狼皮。', V: '牆上繃著幾張還沒硝好的皮。', S: '灶上吊著一塊燻肉。', T: '桌上擺著磨了一半的骨箭頭。' },
    weave: { L: '一架織機，梭子還卡在經線裡。', B: '阿線的床，被面是自己織的。', T: '桌上疊著幾匹布。' }
  };

  // 「近日要事」收合的狀態：存在瀏覽器裡，讀不到就照螢幕寬窄決定（手機上先收起來）
  function loadFold() {
    let f = null;
    try { f = JSON.parse(localStorage.getItem(D.FOLD_KEY) || 'null'); } catch (e) { f = null; }
    return f && typeof f === 'object' ? f : { all: window.innerWidth <= 760 };
  }

  class Game {
    constructor() {
      // 地圖等開局或讀檔時才照種子生成（每一格存檔有自己的種子）
      this.gen = null; this.world = null;
      this.npcs = new root.Villagers(null);
      this.npcs.onSettled = (v) => this.onTaoSettled(v);
      this.npcs.visitDay = (d, v) => this.visitDay(d, v);
      // 試做：禁字令（被官差帶走的人不在、小舟不去集上、不在的人在做什麼）
      this.npcs.absent = (v, day) => { const d = this.flags && this.flags.detained; return !!(d && d[v.id] && day < d[v.id]); };
      this.npcs.override = (v, b) => (v.id === 'zhou' && this.edictOn && b.talk === 'market' ? Object.assign({}, b, { dest: 'fishBank', act: '集上不收了，蹲在溪邊發呆', talk: 'idle' }) : null);
      this.npcs.awayText = (v) => { const d = this.flags && this.flags.detained; return d && d[v.id] > this.day ? '被帶去縣裡問話' : v.id === 'cha' ? '在縣裡' : '不在這一帶'; };
      this.rand = Math.random;   // 測試可以換成固定的
      this.edictDemo = false;    // 開新的一天時要不要排上禁字令（標題頁切換）
      this.beasts = new root.Beasts(null);
      this.beastsOn = true; this.beastT = 0;
      this.r = new root.Renderer($('world'), $('minimap'), null);
      this.keys = new Set();
      this.running = false; this.paused = false; this.panel = null; this.mapOpen = false;
      this.timeScale = 1; this.saveT = 0; this.hudT = 0; this.camSnap = true;
      this.fx = []; this.hurtT = 0;
      this.slot = 1;   // 玩的是第幾格存檔
      this.fold = loadFold();   // 左邊「近日要事」收起來的段落
      this.reset();
      this.bindInput();
      this.last = performance.now();
      requestAnimationFrame((t) => this.frame(t));
    }
    reset() {
      const hf = this.world ? this.world.bldgs.home.front : { x: 0, y: 0 };
      this.day = 1; this.min = D.START_MIN; this.scene = 'out';
      this.player = { x: hf.x, y: hf.y, px: hf.x, py: hf.y, fx: 0, fy: 1, path: [], prog: 0, hp: 100, full: 72, sta: 90, joy: 60,
        inv: { '米': 1 }, coins: 12, renown: 0, courage: 0, mp: 0, weapon: '拳', armor: false, atkT: 0, wellT: -999, restT: -999 };
      const p = this.player;
      Object.defineProperty(p, 'rx', { get: () => this.posOf().x, configurable: true });
      Object.defineProperty(p, 'ry', { get: () => this.posOf().y, configurable: true });
      Object.defineProperty(p, 'moving', { get: () => p.path.length > 0, configurable: true });
      this.rel = {}; for (const d of D.NPCS) this.rel[d.id] = { met: false, fam: 0, chatDay: 0, needDay: 0, helped: false, houseSaid: false, helps: 0 };
      this.projects = {};
      for (const id in D.PROJECTS) this.projects[id] = { '木': 0, '石': 0, '草': 0, done: false, started: id === 'nova' || !!D.PROJECTS[id].ruin };
      this.flags = { teaCheap: false, clinicCheap: false, tips: {}, farFirst: {}, taoDue: 0, taoJoined: false, hungry: 0, warned: 0,
        title: 'villager', route: false, routeDay: 0, luwan: false, looted: {}, raidDay: -9, raidCheck: 0, electDay: 0, electAsk: 0, kills: {} };
      this.journal = [];
      this.action = null; this.walkTarget = null; this.pending = null; this.fx = []; this.hurtT = 0;
    }
    get project() { return this.projects.nova; }   // 舊名字：南街添屋
    posOf() {
      const p = this.player;
      if (!p.path.length) return { x: p.x, y: p.y };
      const n = p.path[0], L = n.x !== p.x && n.y !== p.y ? SQ2 : 1, k = Math.min(1, p.prog / L);
      return { x: p.x + (n.x - p.x) * k, y: p.y + (n.y - p.y) * k };
    }
    get abs() { return this.day * 1440 + this.min; }
    get isHead() { return this.flags.title === 'head'; }
    titleName() { const t = D.TITLES.find((x) => x.id === this.flags.title); return t ? t.name : '村民'; }
    helped(id) { return !!(this.rel[id] && this.rel[id].helped); }
    inv(n) { return this.player.inv[n] | 0; }
    addItem(n, k) { const v = this.player.inv; v[n] = Math.max(0, (v[n] | 0) + k); }
    isNight() { return this.min >= 1140 || this.min < 330; }

    // ---------- 開始、讀檔、存檔 ----------
    // 換到某個種子的地圖：同一個種子不重新生成；地勢用語（海、江、湖……）跟著換
    useSeed(seed) {
      seed = seed >>> 0;
      if (!this.gen || this.gen.seed !== seed) {
        this.gen = root.WorldGen.generate(seed);
        if (this.gen.problems.length) console.warn('地圖有問題：', this.gen.problems.slice(0, 5));
      }
      D.applyGeo(this.gen.geo);
      const n = this.gen.geo.mapName;
      document.querySelectorAll('.mapname').forEach((e) => { e.textContent = n; });
      $('mapview').setAttribute('aria-label', n); $('minimap').title = '小地圖：點一下開' + n;
    }
    freshWorld() {
      this.world = new root.World(this.gen); this.npcs.world = this.world; this.r.setWorld(this.world);
      this.beasts = new root.Beasts(this.world); this.ruinTiles = null; this.beastT = 0;
    }
    // 棄屋的格子（畫面上沒修好的牆畫淡一點）
    ruinAt(i) {
      if (!this.ruinTiles) { this.ruinTiles = new Map(); for (const id of RUINS) { const b = this.world.bldgs[id]; for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) this.ruinTiles.set(this.world.i(x, y), id); } }
      const id = this.ruinTiles.get(i); return !!id && !this.projects[id].done;
    }
    // 新的一天：沒給種子就隨手抓一個，地勢由種子決定
    newGame(seed) {
      this.useSeed(seed === undefined || seed === null || isNaN(seed) ? root.WorldGen.randomSeed() : seed);
      this.freshWorld();
      this.reset();
      const vc = this.gen.vc;
      this.world.explore(vc.x, vc.y, 40);
      this.world.explore(this.player.x, this.player.y, D.EXPLORE_R);
      this.npcs.list.forEach((v) => { v.active = !v.def.late; v.arriveDay = -1; v.away = false; });
      this.npcs.placeAll(this.day, this.min);
      if (this.edictDemo) this.startEdict(1);   // 試做：開局這天十一點，官差來貼禁『魚』字令
      if (this.beastsOn) this.beasts.populate(this.player, this.isNight());
      this.applyBonus();
      this.r.refreshMap(true); this.r.camInit = false;
      this.log('第一日。你住在村南的小屋，門前的小徑彎彎曲曲通到井邊。這一帶是' + this.gen.geo.name + '：' + this.gen.geo.about);
      this.start();
      this.toast('清早，村裡的人陸續出門了。走近村民，按 E 和他們說話。', 6000);
      this.save();
    }
    start() { this.running = true; this.paused = false; $('start').classList.add('hidden'); $('hud').classList.remove('hidden'); this.camSnap = true; this.updateHud(true); }
    serialize() {
      const p = this.player;
      return {
        v: 3, mapVer: D.MAP_VER, seed: this.gen.seed, mapType: this.gen.type, savedAt: Date.now(), day: this.day, min: this.min, scene: this.scene,
        player: { x: p.x, y: p.y, fx: p.fx, fy: p.fy, hp: p.hp, full: p.full, sta: p.sta, joy: p.joy, inv: p.inv, coins: p.coins, renown: p.renown, courage: p.courage,
          mp: p.mp, weapon: p.weapon, armor: p.armor, wellT: p.wellT, restT: p.restT },
        rel: this.rel, projects: this.projects, project: this.projects.nova, flags: this.flags, journal: this.journal.slice(-80),
        world: this.world.toJSON(), npcs: this.npcs.toJSON()
      };
    }
    save() {
      if (!this.running) return false;
      try { localStorage.setItem(Game.slotKey(this.slot), JSON.stringify(this.serialize())); localStorage.setItem(D.SLOT_KEY, String(this.slot)); return true; } catch (e) { return false; }
    }
    // 三格存檔：第一格沿用舊鍵
    static slotKey(n) { return n === 1 ? D.SAVE_KEY : D.SAVE_KEY + '.' + n; }
    static lastSlot() { try { const n = parseInt(localStorage.getItem(D.SLOT_KEY), 10); return n >= 1 && n <= D.SAVE_SLOTS ? n : 1; } catch (e) { return 1; } }
    static readSave(n) { try { const s = localStorage.getItem(Game.slotKey(n || Game.lastSlot())); return s ? JSON.parse(s) : null; } catch (e) { return null; } }
    static clearSave(n) { try { localStorage.removeItem(Game.slotKey(n)); return true; } catch (e) { return false; } }
    // 讀檔：照存檔的種子鋪地圖；舊存檔沒有種子，就用 1016 鋪一張新地圖，人回到自家門口，背包、人情、村中事照舊
    load(s) {
      const seed = typeof s.seed === 'number' ? s.seed >>> 0 : root.WorldGen.LEGACY_SEED;
      this.useSeed(seed);
      this.freshWorld();
      this.reset();
      const same = s.mapVer === D.MAP_VER && s.seed === seed;
      this.world.load(s.world || {}, same);
      this.day = Math.max(1, s.day | 0); this.min = U.clamp(+s.min || D.START_MIN, 0, 1439.9);
      const p = this.player, sp = s.player || {};
      for (const k of ['hp', 'full', 'sta', 'joy']) if (typeof sp[k] === 'number') p[k] = U.clamp(sp[k], 0, 100);
      if (p.hp <= 0) p.hp = 30;
      for (const k of ['coins', 'renown', 'courage', 'mp']) if (typeof sp[k] === 'number') p[k] = Math.max(0, sp[k] | 0);
      if (typeof sp.wellT === 'number') p.wellT = sp.wellT; if (typeof sp.restT === 'number') p.restT = sp.restT;
      if (D.WEAPONS[sp.weapon]) p.weapon = sp.weapon; p.armor = !!sp.armor;
      p.inv = {}; if (sp.inv) for (const k of D.ITEMS) if (sp.inv[k] > 0) p.inv[k] = sp.inv[k] | 0;   // 不認得的東西不帶，認得的一件不少
      p.fx = sp.fx | 0; p.fy = sp.fy | 0 || 1;
      if (s.rel) for (const id in this.rel) if (s.rel[id]) Object.assign(this.rel[id], s.rel[id]);
      // 共同建設：舊存檔只有南街添屋（project）
      const sps = s.projects || (s.project ? { nova: s.project } : {});
      for (const id in this.projects) {
        const o = sps[id]; if (!o) continue;
        for (const m of D.MATS) this.projects[id][m] = Math.max(0, o[m] | 0);
        this.projects[id].done = !!o.done; if (o.started) this.projects[id].started = true;
      }
      if (this.world.novaBuilt) this.projects.nova.done = true;
      if (this.projects.nova.done && !this.world.novaBuilt) this.world.buildNova();
      if (this.projects.pass.done) this.world.openPass();
      if (this.projects.well.done) this.world.wellFixed = true;
      for (const id of RUINS) if (this.projects[id].done) this.world.restoreRuin(id);
      if (s.flags) Object.assign(this.flags, s.flags);
      for (const k of ['tips', 'farFirst', 'looted', 'kills']) this.flags[k] = this.flags[k] || {};
      if (!this.flags.title) this.flags.title = 'villager';
      this.journal = Array.isArray(s.journal) ? s.journal.slice(-80) : [];
      this.npcs.load(s.npcs);
      if (this.flags.taoJoined || (this.projects.nova.done && !this.flags.taoDue)) this.npcs.by.tao.active = true;
      // 人放回去：屋不在了、站在牆裡海裡，都挪到走得到的地方
      this.scene = s.scene || 'out';
      if (this.scene !== 'out' && (!this.world.bldgs[this.scene] || !this.world.isOpen(this.scene))) this.scene = 'out';
      let x = sp.x | 0, y = sp.y | 0, moved = false;
      if (this.scene === 'out') {
        if (!same) { const hf = this.world.bldgs.home.front; x = hf.x; y = hf.y; moved = true; }
        else if (!this.world.walk(x, y)) { const q = this.world.nearestWalk(x, y); x = q.x; y = q.y; moved = true; }
      } else {
        const it = this.interior(); if (!it.walk(x, y) || it.cell(x, y) === 'D') { x = it.entry.x; y = it.entry.y; }
      }
      p.x = p.px = x; p.y = p.py = y; p.path = []; p.prog = 0;
      if (moved) this.log(same ? '（地圖改過了，你被挪到了走得到的地方，背包照舊。）' : '（地圖改過了：這一帶現在是' + this.gen.geo.name + '。你回到自家門口，背包、人情、村中事都照舊。）');
      if (!same) { this.world.explore(this.gen.vc.x, this.gen.vc.y, 40); }
      if (this.scene === 'out') this.world.explore(x, y, D.EXPLORE_R);
      this.applyBonus();
      this.npcs.placeAll(this.day, this.min);
      if (this.beastsOn) this.beasts.populate(this.player, this.isNight());
      this.r.refreshMap(true); this.r.camInit = false;
      this.start();
    }
    applyBonus() { this.world.bonus.rice = this.helped('ahe') ? 1 : 0; this.world.bonus.fish = this.helped('zhou') ? 1 : 0; }

    // ---------- 主迴圈 ----------
    frame(ts) {
      const dt = Math.min(0.1, (ts - this.last) / 1000); this.last = ts;
      const now = ts / 1000;
      if (this.running && this.world && !this.paused && !this.panel && !this.mapOpen) this.advance(dt * this.timeScale);
      if (this.running && this.world) {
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
      const p = this.player;
      p.atkT = Math.max(0, p.atkT - dt); this.hurtT = Math.max(0, this.hurtT - dt);
      if (this.beastsOn) {
        this.beasts.update(dt, this);
        this.beastT += dt;
        if (this.beastT > 25 && this.scene === 'out') { this.beastT = 0; this.beasts.populate(this.player, this.isNight()); }   // 人走遠了，身邊也要有野獸
      }
      if (this.keys.has('KeyE') && this.scene === 'out' && p.atkT <= 0 && !this.panel) { const b = this.beastNear(); if (b) this.attack(b); }   // 按住 E 連著打
      for (const f of this.fx) f.t += dt;
      this.fx = this.fx.filter((f) => f.t < 0.9);
      if (this.action) {
        this.action.t += dt;
        if (this.action.t >= this.action.dur) {
          const a = this.action; this.action = null; this.finishGather(a.node);
          if (this.keys.has('Space') && !this.panel) this.startGather(a.node);   // 按住空白鍵連著採
        }
      }
    }
    // 時間往前走 gm 遊戲分鐘：村民、數值、換日、夜深、野豬、陶娘的船
    tickTime(gm) {
      const before = this.min;
      this.min += gm;
      if (this.min >= 1440) { this.min -= 1440; this.day++; this.onNewDay(); }
      this.npcs.update(gm, this.day, this.min);
      this.drift(gm);
      if (this.flags.taoDue && this.abs >= this.flags.taoDue) { this.flags.taoDue = 0; this.npcs.arrive(this.npcs.by.tao, this.day); this.toast('渡口靠了一艘小船，陶娘提著包袱上岸了。'); }
      const tao = this.npcs.by.tao; if (tao.active && !this.flags.taoJoined && tao.inside === 'nova') this.onTaoSettled();
      if (this.flags.raidCheck !== this.day && this.min >= 300 && this.min < 600) this.maybeRaid();
      if (this.min >= 600 && before < 600) this.raidTimeout();
      if (this.min >= 1140 && before < 1140 && this.beastsOn) this.beasts.populate(this.player, true);   // 入夜：狼多了
      if (this.min >= 90 && this.min < 300 && !this.sleeping) this.collapse();
      const e = this.flags.edict;
      if (e) {
        if (!e.posted && (this.day > e.day || (this.day === e.day && this.min >= D.EDICT.postAt))) this.postEdict();
        if (e.posted) {
          if (Math.floor(this.min / 30) !== Math.floor(before / 30)) this.edictTick();
          if (this.edictVisit(this.day) && this.min >= D.EDICT.reckonAt && e.reckoned !== this.day) this.edictReckon();
        }
      }
    }
    passTime(minutes) {   // 歇息、喝茶、煮飯：一分鐘一分鐘快轉
      for (let k = 0; k < minutes; k++) this.tickTime(1);
    }
    drift(gm) {
      const p = this.player, night = this.min >= 1320 || this.min < 300;
      p.full -= 0.065 * gm;
      if (p.full <= 0) { p.full = 0; p.sta -= 0.05 * gm; }
      if (p.full > 40) p.hp += 0.03 * gm;   // 吃飽了，傷慢慢好
      let dj = 0;
      if (p.full < 20 || p.sta < 15) dj -= 0.03;
      if (night && this.scene === 'out') dj -= 0.03;
      if (p.full > 60 && p.sta > 40 && !night) dj += 0.008;
      p.joy += dj * gm;
      p.hp = U.clamp(p.hp, 0, 100); p.full = U.clamp(p.full, 0, 100); p.sta = U.clamp(p.sta, 0, 100); p.joy = U.clamp(p.joy, 0, 100);
      if (p.full < 25 && this.flags.hungry !== this.day) { this.flags.hungry = this.day; this.toast('肚子有點餓了。回家用灶煮飯，或到集上買點吃的。', 5000); }
      if (this.min >= 1320 && this.flags.warned !== this.day && this.scene === 'out') { this.flags.warned = this.day; this.toast('夜深了，該回家睡了。', 4000); }
    }
    onNewDay() {
      const rain = this.raining(true);
      this.log('第' + zh(this.day) + '日' + (rain ? '，下雨。' : '，天晴。') + (this.visitDay(this.day) ? '今天貨郎老范的船會來。' : '') + (this.edictOn && this.edictVisit(this.day) ? '今天官差會來巡。' : ''));
      const dt = this.flags.detained || {};
      for (const id in dt) if (dt[id] === this.day) this.log(this.npcs.by[id].name + '從縣裡回來了，話更少了。');
      if (this.beastsOn) { this.beasts.dawn(this.player); this.beasts.populate(this.player, false); }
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
    // 過路貨郎哪幾天來：商路開之前每五天一回（第二天起），開了之後每三天
    visitDay(day, v) {
      if (v && v.id === 'cha') return this.edictVisit(day);
      if (this.flags.route) return day > this.flags.routeDay && (day - this.flags.routeDay) % 3 === 0;
      return day >= 2 && (day - 2) % 5 === 0;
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
      if (this.scene === 'out') {
        this.world.stepOn(p.x, p.y); this.world.explore(p.x, p.y, D.EXPLORE_R);
        if (!this.flags.luwan && this.world.inValley(p.x, p.y)) this.discoverLuwan();
        return false;
      }
      if (this.interior().cell(p.x, p.y) === 'D') { this.exitBuilding(); return true; }
      return false;
    }
    cancelMove() { const p = this.player; p.path = p.path.length ? [p.path[0]] : []; this.pending = null; this.walkTarget = null; }

    // ---------- 互動 ----------
    beastNear() {
      const p = this.player; let best = null, bd = 9;
      for (const b of this.beasts.list) { if (b.dead) continue; const d = Math.hypot(this.beasts.rx(b) - p.x, this.beasts.ry(b) - p.y); if (U.cheb(b.x, b.y, p.x, p.y) <= 1 && d < bd) { bd = d; best = b; } }
      return best;
    }
    // 附近能做的事（面對的那一格優先）
    candidates() {
      const p = this.player, out = [], seen = new Set();
      const add = (c) => { const k = c.type + ':' + (c.id || ''); if (seen.has(k)) return; seen.add(k); out.push(c); };
      const fx = p.x + p.fx, fy = p.y + p.fy;
      const dist = (x, y) => (x === fx && y === fy ? 0 : 1);
      if (this.scene === 'out') {
        const W = this.world;
        const b = this.beastNear();
        if (b) add({ type: 'beast', id: 'b' + b.id, b, label: '打' + b.def.name + '（' + p.weapon + '）', pri: -1 });
        for (const v of this.npcs.list) {
          if (!v.here || v.inside) continue;
          if (U.cheb(v.x, v.y, p.x, p.y) <= 1 || Math.hypot(v.rx - p.x, v.ry - p.y) < 1.6) add({ type: 'npc', id: v.id, v, label: '和' + v.name + '說話', pri: 0 });
        }
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          const x = p.x + dx, y = p.y + dy, k = W.at(x, y), pri = dist(x, y);
          const bd = W.bldgAtDoor(x, y);
          if (bd && (dx || dy) && W.isOpen(bd)) {
            add({ type: 'door', id: bd, label: '進' + this.bldgName(bd), pri: pri + 0.5 });
            if (D.BLDGS[bd].ruin && !this.projects[bd].done) add({ type: 'project', id: bd, label: '修繕棄屋（' + matText(D.PROJECTS[bd].need) + '）', pri: pri + 0.6 });
          }
          const n = W.nodeOf(x, y);
          if (n && n.kind !== 'water') add({ type: 'gather', id: n.id, node: n, label: D.GATHER[n.kind].verb + '（今天還能 ' + W.leftOf(n, this.day) + ' 回）', pri: pri + 1 });
          if (n && n.kind === 'rice' && this.inv('骨粉') > 0 && !((this.world.fert[n.id] || 0) > this.day)) add({ type: 'fert', id: n.id, node: n, label: '給這片田撒骨粉（今明兩天多收一回）', pri: pri + 1.2 });
          if (k === T.WELL) add({ type: 'well', id: 'well', node: n, label: '到井邊', pri: pri + 1 });
          if (k === T.BOARD) add({ type: 'board', id: 'board', label: '看榜', pri: pri + 1 });
          if (k === T.PLOT) add({ type: 'project', id: 'nova', label: '看南街的工地', pri: pri + 1 });
          if (k === T.STALL) add({ type: 'market', id: 'market', label: '逛集', pri: pri + 1 });
          if (k === T.RUBBLE) add({ type: 'rubble', id: 'rubble', label: '看崩下來的山石', pri: pri + 1 });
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
    bldgName(id) { return id === 'nova' ? '陶娘家' : (D.BLDGS[id].ruin && this.projects[id] && this.projects[id].done) ? D.BLDGS[id].name.replace('棄屋', '歇腳屋') : D.BLDGS[id].name; }
    furnLabel(code) {
      const it = D.BLDGS[this.scene].interior, ch = D.FURN[code].ch;
      if (it === 'home' && code === 'B') return '上床歇息'; if (it === 'home' && code === 'S') return '用灶煮飯'; if (it === 'home' && code === 'Q') return '用臼研骨粉';
      if (it === 'tea' && code === 'Y') return '坐下喝茶'; if (it === 'herb' && code === 'H') return '請青嵐看看'; if (it === 'herb' && code === 'R') return '在榻上躺一會兒';
      if (it === 'inn' && code === 'B') return '住店歇腳';
      if (it === 'ruin' && code === 'O') return '翻翻舊箱子'; if (it === 'ruin' && code === 'B') return this.projects[this.scene].done ? '上床歇腳' : '看看塌了的床';
      return '看看' + ch;
    }
    pressE() {
      if (!this.running || this.paused) return;
      if (this.panel) { if (this.panel.chooser) this.panel.spec.buttons[0].act(); return; }
      if (this.action) return;
      if (this.scene === 'out') { const b = this.beastNear(); if (b) return this.attack(b); }   // 野獸在身邊：先打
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
        case 'fert': return this.fertilize(c.node);
        case 'well': return this.openWell(c.node);
        case 'board': return this.openBoard();
        case 'project': return this.openProject(c.id);
        case 'market': return this.openMarket();
        case 'rubble': return this.openRubble();
        case 'beast': return this.attack(c.b);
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
        for (const b of this.beasts.list) if (!b.dead && Math.hypot(this.beasts.rx(b) - fx, this.beasts.ry(b) - fy) < 0.75) target = { type: 'beast', b };
        for (const v of this.npcs.list) if (v.here && !v.inside && Math.hypot(v.rx - fx, v.ry - fy) < 0.75) target = { type: 'npc', v, id: v.id };
        if (!target) {
          const k = W.at(tx, ty), b = W.bldgAtDoor(tx, ty), n = W.nodeOf(tx, ty);
          if (b && W.isOpen(b)) target = { type: 'door', id: b };
          else if (n && n.kind === 'water') target = { type: 'well', node: n };
          else if (n) target = { type: 'gather', node: n, id: n.id };
          else if (k === T.BOARD) target = { type: 'board' };
          else if (k === T.PLOT) target = { type: 'project', id: 'nova' };
          else if (k === T.STALL) target = { type: 'market' };
          else if (k === T.RUBBLE) target = { type: 'rubble' };
        }
        if (target) {
          if (target.type === 'beast' && U.cheb(target.b.x, target.b.y, p.x, p.y) <= 1) return this.attack(target.b);
          const tgt = target.v ? { x: target.v.x, y: target.v.y } : target.b ? { x: target.b.x, y: target.b.y } : target.node && TERR[W.at(target.node.x, target.node.y)].walk ? null : { x: tx, y: ty };
          const path = tgt ? W.pathNextTo(p.x, p.y, tgt.x, tgt.y) : W.pathPlayer(p.x, p.y, tx, ty);
          if (!path) { this.toast('那裡走不過去。'); return; }
          this.walk(path, target);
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
        const from = keep[0], last = path.length ? path[path.length - 1] : { x: p.x, y: p.y };
        const np = this.scene === 'out' ? (this.world.pathPlayer(from.x, from.y, last.x, last.y) || []) : (this.interiorPathFrom(from.x, from.y, last.x, last.y, false) || []);
        p.path = keep.concat(np);
      } else p.path = path.slice();
      this.pending = target; this.walkTarget = p.path.length ? p.path[p.path.length - 1] : null;
      if (!p.path.length && target) { this.pending = null; this.arrive(target); }
    }
    arrive(t) {
      const p = this.player;
      if (t.type === 'npc' || t.type === 'beast') {
        const v = t.v, b = t.b;
        const near = b ? (!b.dead && U.cheb(b.x, b.y, p.x, p.y) <= 1)
          : this.scene === 'out' ? (v.here && !v.inside && U.cheb(v.x, v.y, p.x, p.y) <= 1) : this.occupants(this.scene).some((o) => o.v === v && U.cheb(o.x, o.y, p.x, p.y) <= 1);
        if (near) return b ? this.attack(b) : this.openTalk(v);
        t.tries = (t.tries || 0) + 1;
        const tx = b ? b.x : v.x, ty = b ? b.y : v.y;
        if (t.tries < 4 && this.scene === 'out' && (b ? !b.dead : (v.here && !v.inside))) { const path = this.world.pathNextTo(p.x, p.y, tx, ty); if (path) return this.walk(path, t); }
        return this.toast(b ? b.def.name + '跑遠了。' : v.name + '走遠了。');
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
      const who = D.BLDGS[id].ruin ? (this.projects[id].done ? '修好的小屋，能歇腳。' : '屋裡積滿了塵，沒人住很久了。') : occ.length ? occ.map((o) => o.v.name).join('、') + '在屋裡。' : '屋裡沒人。';
      if (id !== 'home') this.toast(this.bldgName(id) + '。' + who, 2600);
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
      const it = this.world.interiors[D.BLDGS[id].interior], list = this.npcs.list.filter((v) => v.here && v.inside === id);
      list.sort((a, b) => (a.home === id ? -1 : 0) - (b.home === id ? -1 : 0) || a.k - b.k);
      return list.map((v, k) => { const s = it.seats[k % it.seats.length]; return { v, x: s.x, y: s.y }; });
    }
    litHouses() {
      const out = new Set();
      if (this.min < 1050 && this.min > 330) return out;
      for (const v of this.npcs.list) if (v.here && v.inside && !(v.block && v.block.talk === 'sleep')) out.add(v.inside);
      if (this.min >= 1050 && this.min < 1290) out.add('tea');
      return out;
    }

    // ---------- 採集 ----------
    startGather(node) {
      const p = this.player, g = D.GATHER[node.kind], left = this.world.leftOf(node, this.day);
      if (!left) return this.toast(node.kind === 'rice' && this.world.raided && this.world.raided.node === node.id ? '田被野豬拱壞了，今天收不了多少。' : g.empty, 3200);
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
    // 空白鍵採集：面對的那一格優先，還能收的優先；井邊直接汲水
    gatherTarget() {
      if (this.scene !== 'out') return null;
      const p = this.player, W = this.world;
      let best = null, bs = Infinity;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const n = W.nodeOf(p.x + dx, p.y + dy); if (!n) continue;
        const s = (dx === p.fx && dy === p.fy ? 0 : 1) + (W.leftOf(n, this.day) ? 0 : 10);
        if (s < bs) { bs = s; best = n; }
      }
      return best;
    }
    pressGather() {
      if (!this.running || this.paused || this.panel || this.action) return;
      const n = this.gatherTarget();
      if (!n) return this.toast(this.scene === 'out' ? '身邊沒有能採的。走到林子、石灘、草叢、田邊、水邊或井邊再按空白鍵。' : '屋裡沒有能採的東西。', 3000);
      this.startGather(n);
    }
    fertilize(node) {
      if (this.inv('骨粉') < 1) return;
      this.addItem('骨粉', -1);
      this.world.fert[node.id] = this.day + 1;
      this.toast('骨粉撒進田裡了。這片田今明兩天多收一回米。', 3000);
    }

    // ---------- 打獵 ----------
    attack(b) {
      const p = this.player;
      if (!b || b.dead || p.atkT > 0) return;
      p.atkT = 0.45;
      const dmg = D.WEAPONS[p.weapon] || 2;
      b.hp -= dmg; b.hitT = 0.3; b.provoked = 14;
      p.fx = Math.sign(b.x - p.x); p.fy = Math.sign(b.y - p.y);
      this.fx.push({ x: b.x, y: b.y, text: '−' + dmg, color: '#1c1a17', t: 0 });
      if (b.raid && !b.fleeing) this.driveRaider(b);
      if (b.hp <= 0) this.kill(b);
    }
    kill(b) {
      b.dead = 0.0001; this.beasts.kills++;
      const got = [];
      for (const [k, n] of Object.entries(b.def.loot)) { this.addItem(k, n); got.push(k + ' ×' + n); }
      const first = !this.flags.kills[b.type]; this.flags.kills[b.type] = (this.flags.kills[b.type] | 0) + 1;
      if (first && b.def.dmg >= 9) this.log('頭一回獵到' + b.def.name + '。');
      this.toast('獵到一隻' + b.def.name + '：' + got.join('、'), 2800);
    }
    hurt(dmg, b) {
      const p = this.player;
      const d = Math.round(dmg * (p.armor ? D.ARMOR_CUT : 1));
      p.hp = Math.max(0, p.hp - d); this.hurtT = 0.45;
      this.fx.push({ x: p.x, y: p.y, text: '−' + d, color: '#b4392a', t: 0 });
      if (this.action) this.action = null;
      if (!this.lastBite || performance.now() - this.lastBite > 4000) { this.lastBite = performance.now(); this.toast(b.def.name + '撲上來咬了你一口！（命 −' + d + '）快打牠，或拔腿跑。', 2600); }
      if (p.hp <= 0) this.faint(b);
    }
    // 命用完：昏倒，醒來在自家床上
    faint(b) {
      const p = this.player;
      this.closePanel(); this.closeMap(); this.cancelMove(); p.path = []; this.action = null;
      this.sleeping = true; this.passTime(180); this.sleeping = false;
      if (this.min >= 1320 || this.min < 360) { if (this.min >= 360) { this.min = 1440; this.day++; this.onNewDay(); } this.min = 420; }
      this.enterScene('home', true);
      p.hp = 35; p.sta = Math.max(p.sta, 40); p.joy = Math.max(0, p.joy - 10);
      for (const o of this.beasts.list) o.provoked = 0;
      this.npcs.placeAll(this.day, this.min);
      this.log('被' + b.def.name + '咬傷，昏了過去。醒來時躺在自家床上，聽說是青嵐路過，把你揹了回來。');
      this.toast('你昏倒了，醒來已經在家裡。命 35。去草堂讓青嵐看看，或吃點熱的。', 5500);
      this.save();
    }
    // 野豬拱田：清早有時候會來；十點前趕跑牠，田就保住了
    maybeRaid() {
      this.flags.raidCheck = this.day;
      if (!this.beastsOn || this.day < 3 || this.day - this.flags.raidDay < 4 || U.rand2(this.day, 31, 7) > 0.55) return;
      const fields = this.world.nodes.filter((n) => n.kind === 'rice' && !n.region);
      const f = fields[U.hash2(this.day, 32, 7) % fields.length];
      this.flags.raidDay = this.day;
      this.beasts.raid(f, this.day);
      this.world.raided = { node: f.id, day: this.day };
      this.log('天還沒亮，一頭野豬闖進了村西的田。');
      this.toast('有野豬闖進了村西的田！十點前把牠趕走，田就保得住。', 6000);
    }
    driveRaider(b) {
      b.fleeing = true; b.provoked = 0;
      if (this.world.raided && this.world.raided.node === b.raid) this.world.raided = null;
      this.player.renown++; this.rel.ahe.fam++;
      this.gainMP(D.MP.raid, '把拱田的野豬趕出了村子');
    }
    raidTimeout() {
      const b = this.beasts.raider();
      if (!b || b.fleeing) return;
      b.dead = 1;
      this.log('阿禾拿著鋤頭把野豬趕走了，可惜田被拱壞了一角，今天少收兩回米。');
      if (this.scene === 'out' && Math.hypot(this.player.x - b.x, this.player.y - b.y) < 30) this.toast('阿禾把野豬趕走了，田被拱壞了一角。', 3500);
    }

    // ---------- 試做：禁「魚」字令 ----------
    get edictOn() { const e = this.flags && this.flags.edict; return !!(e && e.posted); }
    edictVisit(day) { const e = this.flags.edict; return !!e && day >= e.day && (day - e.day) % D.EDICT.every === 0; }
    // 排上禁字令：沒說哪天，就看現在幾點（官差十點下船，十一點貼告示）
    startEdict(day) {
      if (day === undefined) day = this.min < D.EDICT.postAt - 60 ? this.day : this.day + 1;
      this.flags.edict = { day, posted: false, read: false, reckoned: 0 };
      this.flags.rumors = this.flags.rumors || []; this.flags.detained = this.flags.detained || {}; this.flags.slipDay = this.flags.slipDay || {};
      const cha = this.npcs.by.cha; cha.active = true; this.npcs.place(cha, this.day, this.min);
    }
    stopEdict() {
      this.flags.edict = null; this.flags.detained = {}; this.flags.rumors = [];
      this.npcs.by.cha.active = false; this.npcs.placeAll(this.day, this.min);
      this.log('（試做）禁『魚』字令撤下了。');
    }
    postEdict() {
      const e = this.flags.edict; e.posted = true; e.postedDay = this.day;
      this.npcs.placeAll(this.day, this.min);
      this.log('官差在井邊的榜上貼了一張告示：新任縣尊姓余，『魚』字從此不能說、不能寫。');
      this.toast('官差在井邊的榜上貼了一張告示。去看看寫了什麼。', 5200);
      this.save();
    }
    // 兩個人是不是待在一塊（同一間屋裡，或在外頭相隔四格內）
    together(a, b) { return (a.inside || b.inside) ? a.inside === b.inside : U.cheb(a.x, a.y, b.x, b.y) <= 4; }
    awake(v) { return v.here && !v.def.region && !(v.block && v.block.talk === 'sleep'); }
    newRumor(who) {
      const u = { id: 'r' + (this.flags.rumorSeq = (this.flags.rumorSeq | 0) + 1), who, day: this.day, knows: { player: 1 }, hush: {}, reported: false, punished: 0 };
      this.flags.rumors.push(u);
      return u;
    }
    // 你身邊的人可能也聽見了；官差就在旁邊的話，當場就記下了
    overhear(u, except) {
      for (const v of this.npcs.list) {
        if (!this.awake(v) || v.id === except || v.id === u.who) continue;
        const near = this.scene === 'out' ? !v.inside && U.cheb(v.x, v.y, this.player.x, this.player.y) <= 6 : v.inside === this.scene;
        if (!near || this.rand() >= D.EDICT.hear) continue;
        if (v.id === 'cha') { u.reported = true; u.toldBy = 'cha'; } else u.knows[v.id] = 1;
      }
    }
    // 每半個時辰：待在一塊的人把聽來的事說出去；碰上官差的，可能就說給官差聽
    edictTick() {
      const E = D.EDICT, R = this.flags.rumors || [], N = this.npcs, cha = N.by.cha;
      const here = N.list.filter((v) => this.awake(v));
      for (const u of R) {
        if (u.punished) continue;
        for (const a of here) {
          if (!u.knows[a.id] || a.id === 'cha' || a.id === u.who || u.hush[a.id]) continue;
          if (!u.reported && this.awake(cha) && this.together(a, cha) && this.rand() < (E.tell[a.id] || 0)) { u.reported = true; u.toldBy = a.id; }
          for (const b of here) if (b !== a && b.id !== 'cha' && !u.knows[b.id] && this.together(a, b) && this.rand() < (E.spread[a.id] || 0)) u.knows[b.id] = 1;
        }
      }
    }
    // 官差回船前：知道的事一件一件算
    edictReckon() {
      const R = this.flags.rumors || [];
      this.flags.edict.reckoned = this.day;
      const fines = [];   // 先把村裡的人帶走，再算你的（你被押走的話，日子會往後跳）
      for (const u of R) {
        if (!u.reported || u.punished) continue;
        u.punished = this.day;
        if (u.who === 'player') fines.push('有人跟官差說，你說了那個字。');
        else this.detain(u.who, u.toldBy);
        if (u.who !== 'player' && u.knows.player && u.toldBy !== 'player' && (u.denied || this.rand() < 0.5)) fines.push('官差說你明明在場，卻沒有報。知情不報，同罪。');
      }
      for (const why of fines) { const day = this.day; this.finePlayer(why); if (this.day !== day) break; }
    }
    detain(id, by) {
      const v = this.npcs.by[id], E = D.EDICT;
      this.flags.detained[id] = this.day + E.detainDays;
      this.npcs.place(v, this.day, this.min);
      this.log('官差把' + v.name + '帶走了，說是去縣裡問話，第' + zh(this.day + E.detainDays) + '日才放回來。' + (by && by !== 'cha' && by !== 'player' ? '（後來才知道，是' + this.npcs.by[by].name + '說出去的。）' : ''));
      this.toast('官差回船前，把' + v.name + '帶走了。', 5200);
    }
    finePlayer(why) {
      const p = this.player, fine = Math.min(p.coins, D.EDICT.fine);
      p.coins -= fine; p.renown = Math.max(0, p.renown - 1); this.flags.marked = (this.flags.marked | 0) + 1;
      this.log(why + '罰了 ' + fine + ' 文，記名一次。');
      if (this.flags.marked >= 2) return this.detainPlayer();
      this.toast(why + '罰 ' + fine + ' 文，記名一次。再犯就押去縣裡。', 6500);
    }
    detainPlayer() {
      const p = this.player;
      this.cancelMove(); this.action = null; this.closePanel(); this.closeMap();
      this.flags.marked = 0;
      if (this.min >= 300) { this.min = 1440; this.day++; this.onNewDay(); }
      this.min = 420; this.enterScene('home', true);
      p.joy = Math.max(0, p.joy - 20); p.full = Math.max(0, p.full - 20); p.sta = 60;
      this.npcs.placeAll(this.day, this.min);
      this.log('你被押去縣裡，在衙門的柴房關了一夜，第二天早上才放回來。');
      this.toast('你被押去縣裡，在柴房關了一夜。第' + zh(this.day) + '日早上才放回來。', 6500);
      this.save();
    }
    // 你知道的事（說溜嘴的、被傳出去的）
    knownRumors() { return (this.flags.rumors || []).filter((u) => u.knows.player && !u.punished); }
    // 和官差說話：他會問你聽見了什麼
    openOfficial(v) {
      const r = this.rel[v.id], E = D.EDICT, t = D.TALK.cha;
      if (!r.met) { r.met = true; this.log('見到了官差：' + v.def.about); }
      const st = { line: this.edictOn ? t.ask : t.hello[0] };
      this.openPanel(() => {
        const btns = [], others = this.knownRumors().filter((u) => u.who !== 'player' && !u.reported);
        if (this.edictOn) {
          for (const u of others) btns.push({ label: '報官：' + this.npcs.by[u.who].name + '說了那個字（賞 ' + E.reward + ' 文）', act: () => this.inform(u, st) });
          btns.push({ label: '說沒聽見誰說', act: () => { for (const u of others) u.denied = true; st.line = others.length ? t.deny : t.none; } });
        }
        btns.push({ label: '告辭', act: () => this.closePanel() });
        const marked = this.flags.marked | 0;
        return { title: v.name, glyph: v.ch, glyphInk: v.def.ink, sub: this.npcs.doing(v) || '',
          body: '<p class="say">「' + esc(st.line) + '」</p>' + (this.edictOn ? '<p class="meta">' + (others.length ? '你知道的：' + others.map((u) => this.npcs.by[u.who].name + '說溜了嘴').join('、') + '。報了有賞；不報，要是別人說出去了，你也可能被當成知情不報。' : '你沒聽見誰說那個字。') + (marked ? '<br>你已經被記名 ' + marked + ' 次。' : '') + '</p>' : ''),
          buttons: btns };
      });
    }
    inform(u, st) {
      const v = this.npcs.by[u.who], E = D.EDICT;
      u.reported = true; u.toldBy = 'player';
      this.player.coins += E.reward; this.player.renown = Math.max(0, this.player.renown - 2); this.rel[u.who].fam = Math.max(0, this.rel[u.who].fam - 3);
      st.line = D.TALK.cha.thanks;
      this.log('你跟官差說了：' + v.name + '說了那個字。得了 ' + E.reward + ' 文。');
      this.toast('得 ' + E.reward + ' 文。人望 −2，和' + v.name + '生分了。', 4200);
    }

    // ---------- 魄力與村長 ----------
    gainMP(n, why) {
      this.player.mp += n;
      this.log(why + '。魄力 +' + n + '。');
      this.toast(why + '。魄力 +' + n, 3600);
      this.checkElection();
    }
    checkElection() {
      const p = this.player, need = D.TITLES[1];
      if (this.flags.title !== 'villager' || this.flags.electDay || p.mp < need.mp || p.renown < need.renown) return;
      this.flags.electDay = this.day;
      this.log('村裡的人在井邊商量著什麼，看見你就笑。');
      this.toast('村裡的人好像在商量什麼。去井邊的榜看看，或找魯生聊聊。', 5000);
    }
    electionPending() { return this.flags.title === 'villager' && !!this.flags.electDay && this.flags.electAsk !== this.day; }
    openElection(then) {
      this.openPanel(() => ({
        title: '大夥的意思', glyph: '長', glyphInk: '#b4392a', sub: '井邊',
        body: '<p class="say">魯生代大夥開口：「南街的屋、山上的事、拱田的豬，哪一樣不是你帶的頭？大夥商量過了，想推你當村長。往後村裡的事，你說了算，也得你擔著。」</p>' +
          '<p class="meta">當上村長之後，可以在榜上發起新的村中事（修井台、開東北山口……），村裡的人也會改口叫你村長。</p>',
        buttons: [
          { label: '答應下來', primary: true, act: () => { this.flags.title = 'head'; this.log('大夥推你當了村長。'); this.toast('你當上了村長。榜上可以發起新的村中事了。', 5000); this.closePanel(); this.save(); if (then) then(); } },
          { label: '再想想', act: () => { this.flags.electAsk = this.day; this.closePanel(); this.toast('大夥說不急，明天再問你。', 2600); } }
        ]
      }));
    }
    discoverLuwan() {
      this.flags.luwan = true;
      this.world.explore(this.world.valley.x, this.world.valley.y, 18);
      this.log('翻過東北山口，走進了蘆灣村。山那邊原來還有一個村子。');
      this.gainMP(D.MP.luwan, '頭一個走進了蘆灣村');
    }
    openRubble() {
      this.openPanel(() => ({
        title: '東北山口', glyph: '坍', glyphInk: '#4a3f36',
        body: '<p>山口被崩下來的石頭堵死了。石縫裡長著草，看得出很久沒人走過。石頭那邊隱約聽得到雞叫。</p>' +
          (this.projects.pass.started ? '<p class="meta">「開東北山口」已經在榜上發起了，材料湊齊就能打通。</p>'
            : this.isHead ? '<p class="meta">你是村長了，可以到井邊的榜上發起「開東北山口」。</p>' : '<p class="meta">要打通，得村裡的人一起動手，也得有人帶頭。等你當上村長，可以在榜上發起。</p>'),
        buttons: [{ label: '好', act: () => this.closePanel() }]
      }));
    }

    // ---------- 說話、幫忙 ----------
    askOf(v) {
      if (!v.here || !v.def.need || (v.block && v.block.talk === 'sleep')) return null;
      const r = this.rel[v.id];
      if (r.needDay === this.day) return null;
      return r.met ? v.def.need.item : '？';
    }
    talkLine(v) {
      const t = D.TALK[v.id], r = this.rel[v.id], key = v.block ? v.block.talk : 'home';
      const head = (line) => (this.isHead && !v.def.region && v.id !== 'fan' ? D.HEAD_GREET + line : line);   // 自己村裡的人改口叫村長
      if (!r.met) return head(t.hello[0]);
      if (this.world.novaBuilt && !r.houseSaid && v.id !== 'tao' && !v.def.region && v.id !== 'fan') { r.houseSaid = true; this.log(v.name + '說：「' + t.house + '」'); return head(t.house); }
      return head(v.moving ? t.hello[1 + (this.day + v.k) % 2] : (t[key] || t.hello[1 + (this.day + v.k) % 2]));
    }
    openTalk(v) {
      if (v.def.official) return this.openOfficial(v);
      if (this.electionPending() && ['lu', 'gui', 'ahe'].indexOf(v.id) >= 0) return this.openElection(() => this.openTalk(v));
      const r = this.rel[v.id], first = !r.met;
      const asleep = v.block && v.block.talk === 'sleep';
      const st = { line: asleep ? '（' + v.name + '睡熟了，呼吸輕輕的。別吵醒他吧。）' : this.talkLine(v), extra: '' };
      if (!asleep && first) { r.met = true; this.log('認識了' + v.name + '：' + v.def.about); }
      if (this.edictOn && !asleep && !v.def.region) this.edictTalk(v, st);
      this.openPanel(() => {
        const t = D.TALK[v.id], need = v.def.need, have = this.inv(need.item), doneToday = r.needDay === this.day, p = this.player;
        let needText = '';
        if (!asleep) {
          if (doneToday) needText = t.done;
          else needText = (v.id === 'lu' && this.projects.nova.done && t.needDone) ? t.needDone : (r.helped ? t.need : t.need1);
        }
        const body = '<p class="say">「' + esc(st.line) + '」</p>' + (st.extra ? '<p class="say">' + st.extra + '</p>' : '') +
          (needText ? '<p class="say need">「' + esc(needText) + '」</p>' : '') +
          (!asleep && !doneToday ? '<p class="meta">今天想要：<b>' + need.item + ' ×' + need.n + '</b>（你有 ' + have + '）</p>' : '') +
          (r.helped ? '<p class="meta">幫過之後：' + esc(v.def.helped) + '</p>' : '');
        const btns = [];
        if (st.slip && !st.slipDone) {   // 試做：他剛說溜了嘴，你怎麼辦
          const u = st.slip, done = (line) => { st.slipDone = true; st.line = line; };
          btns.push({ label: '裝作沒聽見', act: () => done('……') });
          btns.push({ label: '小聲提醒' + v.name, act: () => { r.fam++; done(D.TALK[v.id].remind); } });
          btns.push({ label: '記在心裡，等官差來時報上去', act: () => { u.noted = true; done('……'); this.toast('你把這件事記在心裡。官差來的時候，可以跟他說。', 3600); } });
        }
        if (!asleep) {
          btns.push({ label: r.chatDay === this.day ? '再聊幾句' : '閒聊', act: () => { st.line = this.chat(v); st.extra = ''; } });
          if (this.edictOn && need.item === D.EDICT.ch && !doneToday && have >= need.n) {   // 試做：交魚的時候，說「尾」還是照舊說「魚」
            btns.push({ label: '遞過去，說「這一尾給你」', primary: true, act: () => { const res = this.deliver(v); st.line = res.line; st.extra = res.extra || ''; } });
            btns.push({ label: '遞過去，照舊說「' + SLIP + D.EDICT.ch + '」', act: () => { const res = this.deliver(v); st.line = res.line; st.extra = this.sayBanned(v); } });
          } else
          btns.push({ label: '把' + need.item + ' ×' + need.n + '交給' + v.name, primary: true, disabled: doneToday || have < need.n, hint: doneToday ? '今天已經幫過了' : have < need.n ? '你的' + need.item + '不夠' : '', act: () => { const res = this.deliver(v); st.line = res.line; st.extra = res.extra || ''; } });
          if (v.id === 'lu' && wRank(p.weapon) < wRank('棍')) btns.push({ label: '請魯生削一根木棍（木 ×2）', disabled: this.inv('木') < 2, hint: '木頭不夠', act: () => { this.addItem('木', -2); p.weapon = '棍'; st.line = '拿去，櫟木的，結實。遇到野獸別硬拚，打不過就跑。'; this.log('魯生替你削了一根木棍。'); this.toast('手上有了木棍：打一下扣五點命。'); } });
          if (v.id === 'fan') this.peddlerButtons(btns, st);
        }
        btns.push({ label: '告辭', act: () => this.closePanel() });
        return { title: v.name, glyph: v.ch, glyphInk: v.def.ink, sub: D.famWord(r.fam) + ' · ' + (this.npcs.doing(v) || ''), body, buttons: btns };
      });
    }
    // 試做：禁令底下的說話。頭一回先說說這件事；有人會說溜嘴；愛說話的人會把聽來的事告訴你
    edictTalk(v, st) {
      const E = D.EDICT, t = D.TALK[v.id], r = this.rel[v.id], f = this.flags;
      if (t.edict && r.edictSaid !== f.edict.postedDay) { r.edictSaid = f.edict.postedDay; st.line = t.edict[(this.day + v.k) % t.edict.length]; }
      const p = E.slip[v.id];
      if (p && t.slip && f.slipDay[v.id] !== this.day && ((v.id === 'zhou' && !f.zhouSlipped) || this.rand() < p)) {
        f.slipDay[v.id] = this.day; if (v.id === 'zhou') f.zhouSlipped = true;
        st.line = t.slip;
        const u = this.newRumor(v.id); this.overhear(u, v.id); st.slip = u;
        this.log(v.name + '跟你說話時說溜了嘴，說了那個字。');
        return;
      }
      const u = (f.rumors || []).find((x) => !x.punished && x.knows[v.id] && !x.knows.player && x.who !== v.id && x.who !== 'player' && !x.hush[v.id]);
      if (u && t.rumor && this.rand() < Math.max(0.5, E.spread[v.id] || 0)) {
        const who = this.npcs.by[u.who].name;
        u.knows.player = 1; st.extra = '「' + esc(t.rumor.replace('{who}', who)) + '」';
        this.log(v.name + '跟你說：' + who + '說溜了嘴。');
      }
    }
    // 試做：你照舊說了那個字。說給誰聽的，他不會說出去；旁邊的人就難說了
    sayBanned(v) {
      const u = this.newRumor('player'), r = this.rel[v.id], p = this.player;
      u.knows[v.id] = 1; u.hush[v.id] = 1; this.overhear(u, v.id);
      r.fam++; p.joy = Math.min(100, p.joy + 3);
      this.log('你照舊說了那個字。' + v.name + '愣了一下，笑了。');
      return '（' + v.name + '愣了一下，笑了：「好久沒聽人這樣叫它了。」）';
    }
    peddlerButtons(btns, st) {
      const p = this.player, S = D.PEDDLER.sell;
      if (wRank(p.weapon) < wRank('刀')) btns.push({ label: '買一把柴刀（' + S['刀'] + '文，打一下扣八點命）', disabled: p.coins < S['刀'], hint: '錢不夠', act: () => { p.coins -= S['刀']; p.weapon = '刀'; st.line = '好刀，對岸鐵匠打的。'; this.toast('手上有了柴刀。'); } });
      btns.push({ label: '買一罐藥膏（' + S['藥膏'] + '文）', disabled: p.coins < S['藥膏'], hint: '錢不夠', act: () => { p.coins -= S['藥膏']; this.addItem('藥膏', 1); st.line = '傷口抹一點，好得快。'; } });
      if (this.edictOn && this.inv(D.EDICT.ch) > 0) btns.push({ label: '私下賣一份' + D.EDICT.ch + '給他（' + D.EDICT.blackPrice + '文，你有 ' + this.inv(D.EDICT.ch) + '）', act: () => { this.addItem(D.EDICT.ch, -1); p.coins += D.EDICT.blackPrice; st.line = D.TALK.fan.edict[0]; } });   // 試做：集上不收，只能私下賣
      for (const m in D.PEDDLER.buy) if (this.inv(m) > 0) btns.push({ label: '賣一份' + m + '給他（+' + D.PEDDLER.buy[m] + '文，你有 ' + this.inv(m) + '）', act: () => { this.addItem(m, -1); p.coins += D.PEDDLER.buy[m]; st.line = '這' + m + '不錯，我收了。'; } });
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
      if (!this.projects.nova.done) list.push(G.luNeed, G.project);
      if (!this.helped('ahe')) list.push(G.aheNeed);
      if (!this.helped('qing')) list.push(G.quietNeed);
      if (this.projects.nova.done) list.push(G.built);
      if (this.raining()) list.push(G.rain);
      if (!this.flags.route) list.push(G.peddler);
      if (RUINS.some((id) => !this.projects[id].done)) list.push(G.ruins);
      if (!this.flags.luwan) list.push(G.luwan);
      if (this.day >= 2) list.push(G.beasts);
      if (this.flags.title === 'villager' && this.player.mp >= 5) list.push(G.head);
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
          // 魯生把石頭用在正在湊材料的村中事上：南街添屋優先，再來是山口、井台
          const pid = ['nova', 'pass', 'well'].find((id) => { const pr = this.projects[id]; return pr.started && !pr.done && pr['石'] < (D.PROJECTS[id].need['石'] || 0); });
          if (pid) {
            const pr = this.projects[pid], used = Math.min(need.n, D.PROJECTS[pid].need['石'] - pr['石']);
            pr['石'] += used;
            this.log(pid === 'nova' ? '魯生送石去打地基。' : '魯生把石頭送去「' + D.PROJECTS[pid].name + '」。');
            extra = '（' + D.PROJECTS[pid].name + '的石頭 ' + pr['石'] + '/' + D.PROJECTS[pid].need['石'] + '）';
            this.checkDone(pid);
          } else if (first) this.log('魯生收下了石頭，說要留著修井台。');
          break;
        }
        case 'gui': if (first) { this.flags.teaCheap = true; this.log('桂婆說往後喝茶、買茶葉都算你便宜些。'); } break;
        case 'qing': if (first) { this.flags.clinicCheap = true; this.log('青嵐說往後來草堂看身子，診金算你一半。'); } break;
        case 'yun': {
          const id = TIP_ORDER.find((a) => !this.flags.tips[a] && !this.flags.farFirst[a] && !(a === 'luwan' && this.flags.luwan));
          if (id) {
            this.flags.tips[id] = true;
            const a = id === 'luwan' ? D.PLACES.luwan : this.world.areas[id];
            line = (first ? t.thanks1 : t.thanks) + a.tip + '（' + this.gen.geo.mapName + '上畫了個圈）'; this.log('雲客說起' + a.name + '：' + a.tip);
          } else line = t.thanksNone;
          break;
        }
        case 'tao': if (first) this.log('陶娘說等窯火旺了，要燒個碗送你。'); break;
        case 'fan': if (first) { this.flags.route = true; this.flags.routeDay = this.day; this.gainMP(D.MP.route, '幫貨郎老范開了商路，往後每三天來一回'); } break;
        case 'ge': if (first) this.log('葛老說，往後蘆灣與咱們村就是鄰居，有事互相照應。'); break;
        case 'hu': if (first) { if (wRank(p.weapon) < wRank('獵刀')) p.weapon = '獵刀'; this.log('石虎送了你一把舊獵刀。'); } break;
        case 'xian': if (first) { p.armor = true; this.log('阿線替你縫了一件皮襖。'); } break;
      }
      this.applyBonus();
      this.toast('得三文 · 人望 +1 · 和' + v.name + '更熟了', 2600);
      this.checkElection();
      this.save();
      return { line, extra };
    }

    // ---------- 共同建設：榜上的村中事、棄屋的修繕 ----------
    // 試做：榜上的告示
    openNotice() {
      this.flags.edict.read = true;
      this.openPanel(() => ({
        title: '告示', glyph: '諭', glyphInk: '#8f2c20', sub: '貼在井邊的榜上，官印還是紅的',
        body: '<div class="notice">' + D.EDICT.notice.map((l, k) => (k === 0 ? '<h3>' + esc(l) + '</h3>' : '<p>' + esc(l) + '</p>')).join('') + '</div><p class="meta">榜上原來的村中事還在，貼在告示旁邊。</p>',
        buttons: [{ label: '看榜上的村中事', act: () => { this.closePanel(); this.openBoard(true); } }, { label: '離開', act: () => this.closePanel() }]
      }));
    }
    openBoard(skipNotice) {
      if (this.edictOn && !skipNotice) return this.openNotice();
      if (this.electionPending()) return this.openElection(() => this.openBoard());
      if (!this.isHead && !this.projects.nova.done) return this.openProject('nova');   // 一開始榜上只有南街添屋
      this.openPanel(() => {
        const rows = VILLAGE_PROJECTS.map((id) => {
          const pr = this.projects[id], P = D.PROJECTS[id];
          const st = pr.done ? '已完成' : pr.started ? '湊材料中：' + D.MATS.filter((m) => P.need[m]).map((m) => m + Math.min(pr[m], P.need[m]) + '/' + P.need[m]).join('、') : P.req === 'head' && !this.isHead ? '要村長才能發起' : '還沒發起';
          return '<li><b>' + P.name + '</b>　<span class="meta">' + st + '</span></li>';
        }).join('');
        const btns = VILLAGE_PROJECTS.map((id) => ({ label: '看「' + D.PROJECTS[id].name + '」', act: () => { this.closePanel(); this.openProject(id); } }));
        btns.push({ label: '離開', act: () => this.closePanel() });
        return { title: '榜', glyph: '榜', glyphInk: '#5a3e2b', sub: this.isHead ? '村長 · 魄力 ' + this.player.mp : '村中事', body: '<ul class="notes">' + rows + '</ul>' + (this.isHead ? '' : '<p class="meta">榜上還有幾件事等人帶頭。魄力與人望都到 10，大夥會推你當村長。</p>'), buttons: btns };
      });
    }
    openProject(pid) {
      pid = pid || 'nova';
      const P = D.PROJECTS[pid], pr = this.projects[pid];
      this.openPanel(() => {
        const rows = D.MATS.filter((m) => P.need[m]).map((m) => '<span class="mat' + (pr[m] >= P.need[m] ? ' full' : '') + '"><b>' + m + '</b> ' + Math.min(pr[m], P.need[m]) + '／' + P.need[m] + '</span>').join('');
        let body;
        if (pr.done) body = pid === 'nova' ? '<p>南街的新屋已經落成。陶娘' + (this.flags.taoJoined ? '住進去了，常在門前捏陶。' : '就要搭船來了。') + '</p>'
          : pid === 'pass' ? '<p>東北山口打通了，一條碎石路翻過山去，那邊是蘆灣村。</p>' : pid === 'well' ? '<p>井台砌好了，汲水不再灑一半。</p>' : '<p>這間屋修好了，牆補上、門換新、屋頂鋪了新茅草，誰路過都能進來歇腳。</p>';
        else body = '<p>' + esc(P.about) + '</p>' + (pr.started ? '<p>材料可以分次交，交了的都記著' + (pid === 'nova' || pid === 'pass' || pid === 'well' ? '；交給魯生的石頭也算在這裡' : '') + '。完成後魄力 +' + P.mp + '。</p>' : '');
        body += '<div class="mats">' + rows + '</div>';
        const btns = [];
        if (!pr.done && !pr.started) {
          btns.push({ label: '發起這件事', primary: true, disabled: P.req === 'head' && !this.isHead, hint: '當上村長才能發起', act: () => { pr.started = true; this.log('你在榜上發起了「' + P.name + '」。'); this.toast('榜上貼出了「' + P.name + '」，大夥開始湊材料。'); this.save(); } });
        } else if (!pr.done) {
          for (const m of D.MATS) if (P.need[m]) btns.push({ label: '交一份' + m + '（你有 ' + this.inv(m) + '）', primary: true, disabled: pr[m] >= P.need[m] || this.inv(m) < 1, hint: pr[m] >= P.need[m] ? m + '已經夠了' : this.inv(m) < 1 ? '你沒有' + m : '', act: () => this.contribute(m, pid) });
        }
        btns.push({ label: '離開', act: () => this.closePanel() });
        return { title: P.name, glyph: P.ruin ? '舍' : '榜', glyphInk: '#5a3e2b', sub: pr.done ? '已完成' : pr.started ? '湊材料中' : '還沒發起', body, buttons: btns };
      });
    }
    contribute(m, pid) {
      pid = pid || 'nova';
      const pr = this.projects[pid], P = D.PROJECTS[pid];
      if (pr.done || !pr.started || !P.need[m] || pr[m] >= P.need[m] || this.inv(m) < 1) return;
      this.addItem(m, -1); pr[m]++; this.player.renown++;
      this.log(pid === 'nova' ? '你送了一份' + m + '到南街工地。' : '你為「' + P.name + '」交了一份' + m + '。');
      this.toast(m + ' 交出去了 · 人望 +1', 2200);
      this.checkDone(pid);
      this.checkElection();
      this.save();
    }
    checkProject() { return this.checkDone('nova'); }
    checkDone(pid) {
      const pr = this.projects[pid], P = D.PROJECTS[pid];
      if (pr.done || !D.MATS.every((m) => pr[m] >= (P.need[m] || 0))) return false;
      pr.done = true;
      if (pid === 'nova') {
        this.world.buildNova();
        this.player.renown += 3;
        this.log('南街的新屋落成了。');
        this.toast('材料齊了！魯生領著大夥，南街立起了一間新屋。人望 +3', 5000);
        // 陶娘搭船來：白天的話過一會兒就到，太晚了就明早
        this.flags.taoDue = (this.min >= 1200 || this.min < 300) ? (this.min < 300 ? this.day : this.day + 1) * 1440 + 420 : this.abs + 25;
      } else if (pid === 'pass') {
        this.world.openPass(); this.player.renown += 3;
        this.log('東北山口打通了。'); this.toast('大夥撬開坍石、鋪上碎石，東北山口打通了！翻過去就是蘆灣村。', 5000);
      } else if (pid === 'well') {
        this.world.wellFixed = true; this.player.renown += 2;
        this.log('井台砌好了，井每天能多汲兩桶水。'); this.toast('井台砌好了：井每天多汲兩桶。', 4000);
      } else if (P.ruin) {
        this.world.restoreRuin(pid);
        this.log('修好了' + D.BLDGS[pid].name + '，野地裡多了一處歇腳的屋子。'); this.toast(D.BLDGS[pid].name + '修好了，往後在這裡也能歇腳過夜。', 4000);
      }
      this.gainMP(P.mp, '帶頭做成了「' + P.name + '」');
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
    openWell(node) {
      node = node || this.world.nodes.find((n) => n.id === 'water:well');
      const main = node.id === 'water:well';
      this.openPanel(() => {
        const left = this.world.leftOf(node, this.day), canDrink = this.abs - this.player.wellT >= 60;
        return {
          title: '井', glyph: '井', glyphInk: '#2f5560', sub: main ? (this.world.wellFixed ? '村心的老井（新砌了井台）' : '村心的老井') : '蘆灣村的井',
          body: '<p>井水清涼。汲上來的水可以帶走，' + (main ? '桂婆的茶肆天天要用。' : '蘆灣的人也靠它過日子。') + '</p><p class="meta">今天還能汲 ' + left + ' 桶（每桶耗 ' + D.GATHER.water.sta + ' 點力）。</p>',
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
        const at = this.npcs.list.filter((v) => v.here && !v.inside && v.dest && /^market/.test(v.dest.spot || '') && !v.moving).map((v) => v.name);
        const p = this.player;
        if (!open) return { title: '村集', glyph: '集', glyphInk: '#6a4a30', sub: '已收攤', body: '<p>攤子都收了，明早七點再開。</p>', buttons: [{ label: '離開', act: () => this.closePanel() }] };
        const btns = [];
        const banned = (m) => this.edictOn && m === D.EDICT.ch;   // 試做：帳上寫不得，集上不收也不賣
        for (const m in D.MARKET_SELL) if (this.inv(m) > 0 && !banned(m)) btns.push({ label: '賣一份' + m + '（+' + D.MARKET_SELL[m] + '文，你有 ' + this.inv(m) + '）', act: () => { this.addItem(m, -1); p.coins += D.MARKET_SELL[m]; this.toast('賣了一份' + m + '，+' + D.MARKET_SELL[m] + '文'); } });
        for (const m in D.MARKET_BUY) if (!banned(m)) btns.push({ label: '買一份' + m + '（' + D.MARKET_BUY[m] + '文）', primary: true, disabled: p.coins < D.MARKET_BUY[m], hint: p.coins < D.MARKET_BUY[m] ? '錢不夠' : '', act: () => { this.addItem(m, 1); p.coins -= D.MARKET_BUY[m]; this.toast('買了一份' + m + '，−' + D.MARKET_BUY[m] + '文'); } });
        btns.push({ label: '離開', act: () => this.closePanel() });
        const fan = this.npcs.by.fan;
        return {
          title: '村集', glyph: '集', glyphInk: '#6a4a30', sub: '你有 ' + p.coins + ' 文',
          body: '<p>' + (at.length ? at.join('、') + '在集上。' : '這會兒集上人少，午後才熱鬧。') + '</p><p class="meta">集上收米、魚、木、石、草、皮、肉、骨；賣米和魚。茶葉要到茶肆買。' +
            (fan.here ? '貨郎老范今天在，刀和藥膏找他。' : '刀和藥膏要等貨郎老范的船。') + '</p>' + (this.edictOn ? '<p class="meta">告示貼出來以後，帳簿上寫不得『魚』，集上不收也不賣。</p>' : ''), buttons: btns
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
      if (it === 'home' && code === 'Q') {
        return this.openPanel(() => ({ title: '臼', glyph: '臼', glyphInk: '#5f5c56', sub: '石臼', body: '<p>把骨頭放進臼裡，用杵一下一下搗碎，就是骨粉。撒在田裡能肥田，也能賣錢。</p><p class="meta">你有：骨 ' + this.inv('骨') + '、骨粉 ' + this.inv('骨粉') + '</p>', buttons: [
          { label: '研一份骨粉（骨 ×1，一刻鐘）', primary: true, disabled: this.inv('骨') < 1, hint: '沒有骨頭', act: () => { this.addItem('骨', -1); this.passTime(15); this.addItem('骨粉', 1); this.toast('搗了一刻鐘，得骨粉一份。'); } },
          { label: '離開', act: () => this.closePanel() }] }));
      }
      if (it === 'ruin') return this.openRuinFurn(code);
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
            body: '<p>青嵐替你按了按肩背，看了看傷口，泡了一碗苦苦的藥茶。</p>',
            buttons: [
              { label: '請青嵐看看（' + fee + '文，命與力回滿、愜意 +10）', primary: true, disabled: p.coins < fee, hint: p.coins < fee ? '錢不夠' : '', act: () => { p.coins -= fee; this.passTime(40); p.sta = 100; p.hp = 100; p.joy = Math.min(100, p.joy + 10); this.closePanel(); this.toast('傷口上了藥，肩背也鬆了。命與力回滿。', 3000); } },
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
    openRuinFurn(code) {
      const id = this.scene, done = this.projects[id].done, p = this.player;
      const info = (txt) => this.openPanel(() => ({ title: D.FURN[code].ch, glyph: D.FURN[code].ch, glyphInk: D.FURN[code].ink, body: '<p>' + esc(txt) + '</p>', buttons: [{ label: '好', act: () => this.closePanel() }] }));
      if (code === 'O') {
        const L = D.RUIN_LOOT[id];
        if (this.flags.looted[id]) return info('舊箱子已經翻過了，只剩幾片碎布。');
        this.flags.looted[id] = true;
        p.coins += L.coins; for (const [k, n] of Object.entries(L.items)) this.addItem(k, n);
        this.log('在' + D.BLDGS[id].name + '的舊箱子裡翻到了東西。' + L.note);
        const got = [L.coins + ' 文'].concat(Object.entries(L.items).map(([k, n]) => k + ' ×' + n)).join('、');
        return this.openPanel(() => ({ title: '舊箱子', glyph: '箱', glyphInk: '#6a4a33', body: '<p>箱子裡有' + got + '。</p><p class="say">' + esc(L.note) + '</p>', buttons: [{ label: '收下', act: () => this.closePanel() }] }));
      }
      if (code === 'B') {
        if (!done) return info('床板塌了一半，躺不了。修好這間屋，就能在這裡歇腳過夜。');
        return this.openBed('歇腳屋的床');
      }
      if (code === 'Z') return info(done ? '牆角掃乾淨了，還留著一點舊日的煙燻痕。' : '牆角積了厚厚一層塵，踩一腳就揚起來。');
      return info('桌上擺著一隻缺了口的碗。');
    }
    openBed(sub) {
      const p = this.player;
      this.openPanel(() => {
        const night = this.min >= 1080 || this.min < 300;
        return {
          title: '床', glyph: '床', glyphInk: '#6a4a33', sub: sub || '自己的床',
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
      p.sta = 100; p.hp = Math.min(100, p.hp + 40); p.full = Math.max(0, p.full - 15); p.joy = Math.min(100, p.joy + (this.scene === 'home' ? 10 : 6));
      this.npcs.placeAll(this.day, this.min);
      this.flags.raidCheck = 0;
      this.toast('第' + zh(this.day) + '日，' + (this.raining(true) ? '外頭在下雨。' : '天晴。') + '睡得很好，力回滿了。', 4200);
      this.save();
    }
    openStove() {
      const p = this.player;
      const cook = (name, need, full, joy, mins, hp) => ({
        label: name + '（' + matText(need) + '，飽 +' + full + (hp ? '、命 +' + hp : '') + '）', primary: true,
        disabled: Object.entries(need).some(([k, n]) => this.inv(k) < n), hint: '材料不夠',
        act: () => { for (const [k, n] of Object.entries(need)) this.addItem(k, -n); this.passTime(mins); p.full = Math.min(100, p.full + full); p.joy = Math.min(100, p.joy + joy); p.hp = Math.min(100, p.hp + (hp || 0)); this.closePanel(); this.toast('熱騰騰的' + name.replace(/^[煮烤燉]/, '') + '下肚。飽 +' + full + '、愜意 +' + joy, 3000); }
      });
      this.openPanel(() => ({
        title: '灶', glyph: '灶', glyphInk: '#8f3a24', sub: '自己的灶',
        body: '<p>生火、淘米、下鍋。熱的比生吃頂飽得多。</p><p class="meta">你有：米 ' + this.inv('米') + '、魚 ' + this.inv('魚') + '、肉 ' + this.inv('肉') + '</p>',
        buttons: [cook('煮魚飯', { '米': 1, '魚': 1 }, 50, 8, 30), cook('燉肉飯', { '米': 1, '肉': 1 }, 55, 8, 35, 10), cook('煮白粥', { '米': 1 }, 28, 4, 20), cook('烤魚', { '魚': 1 }, 26, 4, 20), cook('烤肉', { '肉': 1 }, 30, 5, 20, 6), { label: '離開', act: () => this.closePanel() }]
      }));
    }
    // 背包裡的一樣東西
    openItem(n) {
      const p = this.player;
      const eat = { '米': ['生嚼一把（飽 +8）', () => { p.full = Math.min(100, p.full + 8); this.toast('嚼了一把生米，硬邦邦的。飽 +8'); }],
        '魚': ['生吃（飽 +10、愜意 −2）', () => { p.full = Math.min(100, p.full + 10); p.joy = Math.max(0, p.joy - 2); this.toast('生魚有點腥。飽 +10'); }],
        '水': ['喝掉（力 +4）', () => { p.sta = Math.min(100, p.sta + 4); this.toast('喝了口水。力 +4'); }],
        '藥膏': ['抹上（命 +30）', () => { p.hp = Math.min(100, p.hp + 30); this.toast('藥膏涼涼的，傷口不那麼疼了。命 +30'); }] }[n];
      this.openPanel(() => ({
        title: n, glyph: n.length > 1 ? n[0] : n, glyphInk: '#1c1a17', sub: '你有 ' + this.inv(n),
        body: '<p>' + esc(D.ITEM_INFO[n] || '') + '</p>' + (n === '米' || n === '魚' || n === '肉' ? '<p class="meta">在自己屋裡的灶上煮熟，效果好得多。</p>' : ''),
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
          const r = this.rel[v.id], ask = !v.def.need ? '' : r.needDay === this.day ? '今天幫過了' : '想要 ' + v.def.need.item + ' ×' + v.def.need.n;
          return '<li><span class="g" style="color:' + v.def.ink + '">' + v.ch + '</span><div><b>' + v.name + '</b>　' + D.famWord(r.fam) + '　<span class="meta">' + ask + '</span><br><span class="meta">' + esc(v.def.about) + (r.helped ? '　' + esc(v.def.helped) : '') + '</span></div></li>';
        }).join('') : '<li class="meta">還沒認識誰。走近村民按 E 說話。</li>';
        const far = Object.keys(this.flags.farFirst).map((id) => this.world.areas[id] && this.world.areas[id].name).filter(Boolean);
        const ladder = D.TITLES.map((t) => (t.id === this.flags.title ? '<b>' + t.name + '</b>' : t.name)).join(' → ');
        const nextT = D.TITLES[D.TITLES.findIndex((t) => t.id === this.flags.title) + 1];
        const notes = this.journal.slice().reverse().slice(0, 40).map((e) => '<li><span class="when">第' + zh(e.d) + '日 ' + hhmm(e.m) + '</span>' + esc(e.t) + '</li>').join('');
        const projs = VILLAGE_PROJECTS.concat(RUINS).filter((id) => this.projects[id].started || this.projects[id].done).map((id) => D.PROJECTS[id].name + (this.projects[id].done ? '（完成）' : '')).join('、');
        return {
          title: '見聞錄', glyph: '錄', glyphInk: '#51473b', sub: '第' + zh(this.day) + '日 ' + hhmm(this.min),
          body: '<p class="meta">這一帶：' + this.gen.geo.name + '（' + esc(this.gen.geo.about) + '）　種子 ' + this.gen.seed + '</p>' +
            '<h3>自己</h3><p class="meta">名分：' + ladder + (nextT ? '<br>下一步：' + (nextT.how || nextT.locked) : '') + '</p>' +
            '<p class="meta">命 ' + Math.round(p.hp) + '　銅錢 ' + p.coins + ' 文　手上：' + p.weapon + (p.armor ? '　身上：皮襖' : '') + '</p>' +
            '<p class="meta">魄力 ' + p.mp + '（帶頭做公共的事時增長：村中建設、修棄屋、趕走拱田的野豬、開商路、走進鄰村）<br>人望 ' + p.renown + '（街坊對你幫忙的認可）　膽氣 ' + p.courage + '（第一次在遠處採集時增長' + (far.length ? '；去過：' + far.join('、') : '') + '）</p>' +
            '<p class="meta">村中事：' + (projs || '還沒有') + '</p>' +
            '<h3>鄰里</h3><ul class="people">' + people + '</ul><h3>見聞</h3><ul class="notes">' + notes + '</ul>',
          buttons: [{ label: '合上', act: () => this.closePanel() }]
        };
      });
    }
    openHelp() {
      this.openPanel(() => ({
        title: '怎麼過日子', glyph: '人', glyphInk: '#b4392a',
        body: '<p>你是村子裡的一個「人」。村民照自己的作息過日子：早上下田、開茶肆，中午歇腳，午後趕集，傍晚回家。</p>' +
          '<h3>操作</h3><p><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> 或方向鍵走路；點地面就走過去，點村民、門、林子、野獸會走到旁邊再做事。<kbd>E</kbd> 和身邊的人、門、採集處互動（好幾樣在旁邊時會讓你選）；野獸在身邊時 <kbd>E</kbd> 是打，按住連著打。<kbd>Enter</kbd> 也能互動；對話、面板、地圖開著時，<kbd>Enter</kbd> 合上。<kbd>空白鍵</kbd> 採集身邊的林子、石灘、草叢、田、水邊或井（面對的那一處優先），按住會一回接一回採。<kbd>M</kbd> ' + (this.gen ? this.gen.geo.mapName : '全圖') + '（只框走過的那一塊），<kbd>J</kbd> 見聞錄，<kbd>Esc</kbd> 暫停（面板開著時先合上面板）。手機：點地面走路，右下角「互動」，上面那顆「採集」。</p>' +
          '<p>畫面左邊的「近日要事」列出今天認識的人想要什麼、手上夠不夠，榜上的事湊到哪裡，離下一個名分還差多少。點「近日要事」收起整欄，點段落標題收起那一段。</p>' +
          '<h3>地勢</h3><p>每開一局，種子會挑一種地勢：海島、高原、大江兩岸或巨湖周圍，地圖都是八百見方。村子本身的樣子不變，四周的山水每一局都不同。高原上一層一層的「崖」爬不上去，找「坡」走上走下；溪上每隔一段有獨木橋；大江的對岸要坐船（還沒做）。見聞錄最上面寫著這一局的地勢與種子。</p>' +
          '<h3>試做：禁『魚』字令</h3><p>標題頁的開關打開時，開局那天十一點，縣裡的官差會在井邊的榜上貼出告示：新任縣尊姓余，『魚』字從此不能說、不能寫。寫出來的『魚』『漁』都少一筆，說話時改稱「尾」；集上不收也不賣，只能私下賣給貨郎。有人說溜了嘴，消息會在村民之間傳開；傳到官差耳裡，他回船前就把人帶去縣裡兩天。你在場卻沒報，可能被當成知情不報。和官差說話可以報官領賞；交魚給阿禾時，也可以照舊說那個字。記名兩次會被押去縣裡關一夜。暫停面板可以撤下或再排上這道禁令。</p>' +
          '<h3>過一天</h3><p>到林子伐木、到石灘撿石、割草、收米、捕魚、到井邊汲水。每一處每天能收的次數有限（紅點是還能收的），隔天恢復；採集會花力氣。</p>' +
          '<p>村民頭上的小字是他今天想要的東西。送到他本人手上，他能把手邊的事做成，你也得到銅錢、人望和情分；有幾件事會一直改變村子。</p>' +
          '<h3>野外</h3><p>野兔、土撥鼠見人就跑；野鹿、野羊、野牛被打才還手；野豬、野狼少見，靠近就撲上來，夜裡的狼更兇。打到的皮、肉、骨可以賣、可以吃（灶上烤）、骨頭能在家裡的臼研成骨粉肥田。命用完會昏倒，醒來在家裡。人跑得比野獸快，打不過就跑。</p>' +
          '<p>野地裡有幾間棄屋，翻翻舊箱子，湊齊木石草就能修好，往後在那裡也能過夜。</p>' +
          '<h3>帶頭的事</h3><p>井邊的「榜」寫著村裡要做的事。帶頭做成公共的事（村中建設、修好棄屋、趕走拱田的野豬、幫貨郎開商路、走進鄰村）會長魄力。魄力與人望都到 10，大夥會推你當村長，就能在榜上發起新的事，例如打通東北山口，去看看山那邊的蘆灣村。</p>' +
          '<p>回自己屋裡用灶煮飯、上床歇息；傍晚六點以後可以睡到明晨。太晚不睡，人會撐不住。</p>' +
          '<p class="meta">存檔有三格，都在這個瀏覽器裡；玩的那一格每二十秒自動存一次，關掉頁面時也會存。暫停時可以回到標題頁換一格。</p>',
        buttons: [{ label: '好', act: () => this.closePanel() }]
      }));
    }
    openPause() {
      this.openPanel(() => ({
        title: '暫停', glyph: '止', glyphInk: '#51473b', sub: '第' + zh(this.slot) + '格存檔 · 第' + zh(this.day) + '日 ' + hhmm(this.min),
        body: '<p>村子停在這一刻。按 <kbd>Esc</kbd> 或 <kbd>Enter</kbd> 繼續。</p>',
        buttons: [{ label: '繼續', primary: true, act: () => this.closePanel() }, { label: '怎麼玩', act: () => { this.closePanel(); this.openHelp(); } },
          { label: '存檔，回到標題頁', act: () => { this.save(); this.closePanel(); this.running = false; showStart(this); } },
          { label: this.flags.edict ? '試做：撤下禁『魚』字令' : '試做：貼出禁『魚』字令', act: () => {
            if (this.flags.edict) { this.stopEdict(); this.toast('（試做）禁『魚』字令撤下了。', 3000); return; }
            this.startEdict(); const e = this.flags.edict;
            this.toast('（試做）官差' + (e.day === this.day ? '今天' : '明天') + '十點會從渡口上岸，十一點在榜上貼出禁『魚』字令。', 5000);
          } }]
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
      const on = this.edictOn;
      $('p-glyph').innerHTML = censor(esc(spec.glyph || ''), on); $('p-glyph').style.color = spec.glyphInk || '';
      $('p-title').innerHTML = censor(esc(spec.title || ''), on); $('p-sub').innerHTML = censor(esc(spec.sub || ''), on);
      $('p-body').innerHTML = censor(spec.body || '', on); $('p-body').classList.toggle('hidden', !spec.body);
      const box = $('p-btns'); box.innerHTML = '';
      spec.buttons.forEach((b, k) => {
        const el = document.createElement('button');
        el.className = 'pbtn' + (b.primary ? ' primary' : ''); el.disabled = !!b.disabled; el.type = 'button';
        el.innerHTML = '<kbd>' + (k + 1) + '</kbd><span>' + censor(esc(b.label), on) + '</span>' + (b.disabled && b.hint ? '<small>' + censor(esc(b.hint), on) + '</small>' : '');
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
      const box = $('toasts'), el = document.createElement('div'); el.className = 'toast'; el.innerHTML = censor(esc(text), this.edictOn); box.appendChild(el);
      while (box.children.length > 4) box.removeChild(box.firstChild);
      setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 500); }, ms || 2600);
    }
    updateHud(force) {
      if (!this.running || !this.world) return;
      const p = this.player;
      $('dayname').textContent = '第' + zh(this.day) + '日'; $('period').textContent = periodOf(this.min);
      $('hhmm').textContent = hhmm(this.min); $('weather').textContent = this.raining() ? '雨' : (this.min >= 1140 || this.min < 300 ? '夜' : '晴');
      $('title').textContent = this.titleName();
      for (const [id, v] of [['hp', p.hp], ['full', p.full], ['sta', p.sta], ['joy', p.joy]]) {
        const el = $('bar-' + id); el.style.setProperty('--p', (v / 100).toFixed(3)); el.classList.toggle('low', v < 25); el.title = { hp: '命', full: '飽', sta: '力', joy: '愜意' }[id] + ' ' + Math.round(v);
      }
      $('hud').classList.toggle('hurt', this.hurtT > 0);
      // 背包：前七樣總是在，後面的有了才顯示
      const sig = JSON.stringify([p.inv, p.coins, p.renown, p.courage, p.mp, p.weapon, p.armor, this.edictOn]);
      if (force || sig !== this.bagSig) {
        this.bagSig = sig;
        const bag = $('bag');
        bag.innerHTML = censor('<span class="chip coin" title="銅錢"><b>文</b>' + p.coins + '</span>' +
          D.ITEMS.filter((n, k) => k < D.CORE_ITEMS || this.inv(n) > 0).map((n) => '<button class="chip item' + (this.inv(n) ? '' : ' zero') + '" data-item="' + n + '" title="' + esc(D.ITEM_INFO[n]) + '"><b>' + n + '</b>' + this.inv(n) + '</button>').join('') +
          '<span class="chip stat" title="手上的傢伙：打一下扣幾點命">手 ' + p.weapon + (p.armor ? '・皮襖' : '') + '</span>' +
          '<span class="chip stat" title="人望：街坊對你幫忙的認可">望 ' + p.renown + '</span><span class="chip stat" title="膽氣：第一次在遠處採集時增長">膽 ' + p.courage + '</span>' +
          '<span class="chip stat" title="魄力：帶頭做公共的事時增長">魄 ' + p.mp + '</span>', this.edictOn);
      }
      // 提示
      let tip = '', g = null;
      if (this.action) tip = D.GATHER[this.action.node.kind].verb + '中……' + (this.keys.has('Space') ? '<span class="more">　按住空白鍵會接著採</span>' : '');
      else if (!this.panel) {
        const c = this.candidates();
        g = this.gatherTarget();
        const same = g && c.length && c[0].type === 'gather' && c[0].node === g;
        if (c.length) tip = '<kbd>E</kbd>' + (same ? '<kbd>空白</kbd>' : '') + ' ' + esc(c[0].label) + (c.length > 1 && c[0].type !== 'beast' ? '<span class="more">　還有 ' + (c.length - 1) + ' 樣</span>' : '');
        if (g && !same) tip += '<span class="more">' + (tip ? '　' : '') + '<kbd>空白</kbd> ' + D.GATHER[g.kind].verb + '</span>';
      }
      if (tip + this.edictOn !== this.tipSig) {
        this.tipSig = tip + this.edictOn; $('prompt').innerHTML = censor(tip, this.edictOn); $('prompt').classList.toggle('hidden', !tip);
        $('btn-act').classList.toggle('ready', !!tip && !this.action);
        $('btn-gather').classList.toggle('ready', !!g && !!this.world.leftOf(g, this.day));
      }
      this.renderTasks(force);
    }

    // ---------- 左邊「近日要事」：今天誰想要什麼、榜上的事做到哪、名分還差多少 ----------
    taskSections() {
      const p = this.player, W = this.world, secs = [];
      const hot = [], rb = this.beastsOn && this.beasts.raider();
      if (rb && !rb.fleeing) hot.push({ t: '野豬在拱村西的田', s: '十點前趕走', cls: 'warn' });
      if (this.electionPending()) hot.push({ t: '大夥有話想對你說', s: '去井邊的榜', cls: 'warn' });
      // 試做：禁字令。你知道的事、它傳到多少人耳裡、誰被帶走了
      const e = this.flags.edict;
      if (e && e.posted) {
        if (!e.read) hot.push({ t: '井邊的榜上貼了新告示', s: '去看看', cls: 'warn' });
        if (this.npcs.by.cha.here) hot.push({ t: '官差今天在村裡', s: '說話小心', cls: 'warn' });
        for (const u of this.knownRumors()) {
          const n = Object.keys(u.knows).filter((k) => k !== 'player').length;
          hot.push({ t: (u.who === 'player' ? '你說了那個字' : esc(this.npcs.by[u.who].name) + '說溜了嘴') + (u.noted ? '（你記下了）' : ''), s: u.reported ? '官差知道了' : n ? '已有 ' + n + ' 人知道' : '只有你知道', cls: 'warn' });
        }
        const dt = this.flags.detained || {};
        for (const id in dt) if (dt[id] > this.day) hot.push({ t: esc(this.npcs.by[id].name) + '被帶去縣裡', s: '第' + zh(dt[id]) + '日回來', cls: 'dim' });
        if (this.flags.marked) hot.push({ t: '你被記名 ' + this.flags.marked + ' 次', s: '再犯押縣', cls: 'warn' });
      }
      if (hot.length) secs.push({ id: 'hot', name: '急事', n: hot.length, rows: hot });
      // 鄰里：認識的人今天想要的東西，手上夠的排前面
      const ppl = [], done = [];
      let unmet = 0;
      for (const v of this.npcs.list) {
        if (!v.here || v.def.official || (v.def.region && !this.flags.luwan)) continue;
        const r = this.rel[v.id];
        if (!r.met) { unmet++; continue; }
        if (r.needDay === this.day) { done.push(v.name); continue; }
        const need = v.def.need, have = this.inv(need.item), enough = have >= need.n, asleep = v.block && v.block.talk === 'sleep';
        ppl.push({ t: '<b>' + esc(v.name) + '</b> 要' + need.item + ' ×' + need.n, s: asleep ? '睡了' : enough ? '夠了' : '差 ' + (need.n - have), cls: enough ? 'ok' : '', k: enough ? 0 : 1 });
      }
      ppl.sort((a, b) => a.k - b.k);
      const want = ppl.length;
      if (done.length) ppl.push({ t: '今天幫過：' + done.join('、'), cls: 'dim' });
      if (unmet) ppl.push({ t: '還有 ' + unmet + ' 位沒說過話', cls: 'dim' });
      if (!ppl.length) ppl.push({ t: '今天沒有人等你', cls: 'dim' });
      secs.push({ id: 'people', name: '鄰里想要', n: want, rows: ppl });
      // 榜上的事：湊材料中的列出進度；棄屋要先找到
      const proj = [], later = [], going = [];
      for (const id of VILLAGE_PROJECTS.concat(RUINS)) {
        const pr = this.projects[id], P = D.PROJECTS[id];
        if (pr.done) continue;
        if (P.ruin) { const d = W.bldgs[id].door; if (!W.explored[W.i(d.x, d.y)]) continue; }
        if (!pr.started) { if (P.req === 'head' && !this.isHead) later.push(P.name); else proj.push({ t: esc(P.name), s: '可以發起', cls: 'ok' }); continue; }
        going.push(id);
        const mats = D.MATS.filter((m) => P.need[m]), lack = mats.reduce((a, m) => a + Math.max(0, P.need[m] - pr[m] - this.inv(m)), 0);
        proj.push({ t: esc(P.name), s: lack ? '還缺 ' + lack : '手上夠了', cls: lack ? '' : 'ok',
          sub: mats.map((m) => '<span' + (pr[m] >= P.need[m] ? ' class="full"' : '') + '>' + m + ' ' + Math.min(pr[m], P.need[m]) + '/' + P.need[m] + '</span>').join('') });
      }
      const open = proj.length;
      if (later.length) proj.push({ t: '當上村長才能發起：' + later.join('、'), cls: 'dim' });
      if (!proj.length) proj.push({ t: '榜上的事都做完了', cls: 'dim' });
      secs.push({ id: 'board', name: '榜上的事', n: open, rows: proj });
      // 名分：下一步還差多少；魄力從哪裡來
      const ti = D.TITLES.findIndex((t) => t.id === this.flags.title), nx = D.TITLES[ti + 1], tr = [];
      if (nx && !nx.locked) {
        tr.push({ t: this.titleName() + ' → <b>' + nx.name + '</b>', s: this.flags.electDay ? '大夥要推你了' : '', cls: this.flags.electDay ? 'ok' : '' });
        for (const [k, name, v] of [['mp', '魄力', p.mp], ['renown', '人望', p.renown]]) tr.push({ t: name + ' ' + Math.min(v, nx[k]) + '/' + nx[k], s: v >= nx[k] ? '到了' : '差 ' + (nx[k] - v), cls: v >= nx[k] ? 'ok' : '', bar: Math.min(1, v / nx[k]) });
      } else if (nx) tr.push({ t: this.titleName() + ' → ' + nx.name, cls: 'dim', sub: esc(nx.locked) });
      const src = going.map((id) => D.PROJECTS[id].name + ' +' + D.PROJECTS[id].mp);
      if (!this.flags.route && this.rel.fan.met) src.push('幫貨郎開商路 +' + D.MP.route);
      if (this.projects.pass.done && !this.flags.luwan) src.push('走進鄰村 +' + D.MP.luwan);
      if (src.length) tr.push({ t: '魄力從哪來：' + src.slice(0, 3).join('、'), cls: 'dim' });
      secs.push({ id: 'title', name: '名分', n: 0, rows: tr });
      return secs;
    }
    renderTasks(force) {
      const f = this.fold, secs = this.taskSections();
      const total = secs.reduce((a, s) => a + (s.id === 'title' ? 0 : s.n), 0);
      let h = '<button type="button" class="t-head" data-fold="all" aria-expanded="' + !f.all + '"><span>近日要事</span><span class="t-n">' + (f.all ? (total ? total + ' 件　' : '') + '▸' : '▾') + '</span></button>';
      if (!f.all) h += secs.map((s) => '<div class="t-sec' + (f[s.id] ? ' folded' : '') + '" data-sec="' + s.id + '"><button type="button" class="t-sh" data-fold="' + s.id + '" aria-expanded="' + !f[s.id] + '"><span>' + s.name + '</span><span class="t-n">' + (f[s.id] ? (s.n ? s.n + ' 件　' : '') + '▸' : '▾') + '</span></button>' +
        (f[s.id] ? '' : '<ul>' + s.rows.map((r) => '<li' + (r.cls ? ' class="' + r.cls + '"' : '') + '><span class="tt">' + r.t + '</span>' + (r.s ? '<span class="ts">' + r.s + '</span>' : '') +
          (r.sub ? '<span class="tsub">' + r.sub + '</span>' : '') + (r.bar !== undefined ? '<i class="tbar" style="--p:' + r.bar.toFixed(3) + '"></i>' : '') + '</li>').join('') + '</ul>') + '</div>').join('');
      if (force || h !== this.taskSig) { this.taskSig = h; $('tasks').innerHTML = censor(h, this.edictOn); $('tasks').classList.toggle('folded', !!f.all); }
      this.tasksR = f.all ? 0 : $('tasks').getBoundingClientRect().right;   // 畫面據此讓位（只在窄螢幕）
    }
    toggleFold(k) {
      this.fold[k] = !this.fold[k];
      try { localStorage.setItem(D.FOLD_KEY, JSON.stringify(this.fold)); } catch (e) { /* 存不了就只記這一回 */ }
      this.renderTasks(true);
    }

    // ---------- 輸入 ----------
    bindInput() {
      const MOVE = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];
      window.addEventListener('keydown', (e) => {
        const enter = e.code === 'Enter' || e.code === 'NumpadEnter';
        if (!this.running) { if (!$('start').classList.contains('hidden')) startKey(this, e, enter); return; }
        if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
        // Esc：暫停（有東西開著就先合上）；Enter：打開（互動）或合上
        if (this.mapOpen) { if (e.code === 'KeyM' || e.code === 'Escape' || (enter && !e.repeat)) { this.closeMap(); e.preventDefault(); } return; }
        if (this.panel) {
          if (e.code === 'Escape' || (enter && !e.repeat)) { this.closePanel(); e.preventDefault(); return; }
          const m = /^(?:Digit|Numpad)([1-9])$/.exec(e.code);
          if (m) { this.pressButton(+m[1] - 1); e.preventDefault(); return; }
          if (e.code === 'KeyE' && !e.repeat) { this.pressE(); e.preventDefault(); }
          return;
        }
        if (MOVE.indexOf(e.code) >= 0) { this.keys.add(e.code); if (this.action) this.action = null; if (this.pending || this.walkTarget) this.cancelMove(); e.preventDefault(); return; }
        if (e.code === 'KeyE') { this.keys.add('KeyE'); if (!e.repeat) this.pressE(); e.preventDefault(); return; }
        if (enter) { if (!e.repeat) this.pressE(); e.preventDefault(); return; }
        if (e.code === 'Space') { this.keys.add('Space'); if (!e.repeat) this.pressGather(); e.preventDefault(); return; }
        if (e.repeat) return;
        if (e.code === 'KeyM') { this.openMap(); e.preventDefault(); }
        else if (e.code === 'KeyJ') { this.openJournal(); e.preventDefault(); }
        else if (e.code === 'KeyH') { this.openHelp(); e.preventDefault(); }
        else if (e.code === 'Escape') { this.action = null; this.openPause(); e.preventDefault(); }
      });
      window.addEventListener('keyup', (e) => this.keys.delete(e.code));
      window.addEventListener('blur', () => this.keys.clear());
      $('world').addEventListener('pointerdown', (e) => {
        if (!this.running) return;
        const q = this.r.screenToTile(e.clientX, e.clientY);
        this.tapTile(q.x, q.y, q.fx, q.fy);
      });
      $('btn-act').addEventListener('click', () => this.pressE());
      $('btn-gather').addEventListener('click', () => this.pressGather());
      $('tasks').addEventListener('click', (e) => { const r = e.target.closest('[data-fold]'); if (r) { r.blur(); this.toggleFold(r.dataset.fold); } });   // 不留焦點，免得空白鍵又按到它
      $('btn-map').addEventListener('click', () => this.openMap());
      $('btn-journal').addEventListener('click', () => this.openJournal());
      $('btn-pause').addEventListener('click', () => this.openPause());
      $('minimap').addEventListener('click', () => this.openMap());
      $('p-close').addEventListener('click', () => this.closePanel());
      $('mv-close').addEventListener('click', () => this.closeMap());
      $('bag').addEventListener('click', (e) => { const b = e.target.closest('[data-item]'); if (b) this.openItem(b.dataset.item); });
      $('mapcv').addEventListener('pointerdown', (e) => {
        if (!this.mapInfo || this.scene !== 'out') return;
        const rc = $('mapcv').getBoundingClientRect(), x = Math.floor(this.mapInfo.x0 + (e.clientX - rc.left) / this.mapInfo.k), y = Math.floor(this.mapInfo.y0 + (e.clientY - rc.top) / this.mapInfo.k);
        const W = this.world;
        if (!W.inb(x, y) || !W.explored[W.i(x, y)]) { this.toast('那裡還沒走過，地圖上是空白的。'); return; }
        const tgt = W.walk(x, y) ? { x, y } : W.nearestWalk(x, y);
        const path = W.pathPlayer(this.player.x, this.player.y, tgt.x, tgt.y, W.N);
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

  // ---------- 標題頁：三格存檔 ----------
  function summary(s) {
    const pr = s.projects || (s.project ? { nova: s.project } : {}), done = pr.nova && pr.nova.done, t = s.flags && s.flags.title === 'head' ? '村長' : '村民';
    const geo = D.GEO[root.WorldGen.typeOf(typeof s.seed === 'number' ? s.seed : root.WorldGen.LEGACY_SEED)];
    return {
      main: geo.name + (s.mapVer === D.MAP_VER ? '' : '（舊存檔，讀進來會換新地圖）') + '　第' + zh(s.day) + '日 ' + periodOf(s.min) + '　' + t + '　人望 ' + ((s.player && s.player.renown) | 0) + '　魄力 ' + ((s.player && s.player.mp) | 0) + '　南街新屋' + (done ? '已落成' : '籌備中'),
      when: s.savedAt ? new Date(s.savedAt).toLocaleString('zh-TW', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) + ' 存' : ''
    };
  }
  function renderStart(game) {
    const box = $('slots'); box.innerHTML = '';
    for (let n = 1; n <= D.SAVE_SLOTS; n++) {
      const s = Game.readSave(n), el = document.createElement('button'), sm = s ? summary(s) : null;
      el.type = 'button'; el.className = 'slot' + (n === game.slot ? ' sel' : '') + (s ? '' : ' empty'); el.dataset.slot = n;
      el.setAttribute('aria-pressed', n === game.slot ? 'true' : 'false');
      el.innerHTML = '<b>第' + zh(n) + '格</b><span>' + (sm ? esc(sm.main) : '空著，可以開始新的日子') + '</span>' + (sm && sm.when ? '<small>' + esc(sm.when) + '</small>' : '');
      el.addEventListener('click', () => { game.slot = n; disarm(); renderStart(game); });
      box.appendChild(el);
    }
    const s = Game.readSave(game.slot);
    $('b-continue').disabled = !s; $('b-continue').textContent = '繼續第' + zh(game.slot) + '格';
    const bn = $('b-new'); if (!bn.dataset.arm) bn.textContent = s ? '這一格重新開始' : '在這一格開始過日子';
    const bd = $('b-del'); bd.classList.toggle('hidden', !s); if (!bd.dataset.arm) bd.textContent = '刪掉這一格';
  }
  // 鋪地圖要一兩秒：先把「落筆中」蓋上，讓畫面有空畫出來，再生成
  function withLoading(text, fn) {
    const el = $('loading'); el.textContent = text; el.classList.remove('hidden');
    setTimeout(() => { try { fn(); } finally { el.classList.add('hidden'); } }, 40);
  }
  function disarm() { $('b-new').dataset.arm = ''; $('b-del').dataset.arm = ''; $('start-note').textContent = ''; }
  function showStart(game) {
    $('start').classList.remove('hidden'); $('hud').classList.add('hidden');
    disarm(); renderStart(game);
  }
  // 標題頁的鍵盤：1–3 或方向鍵選格，Enter 繼續（空格就開始）
  function startKey(game, e, enter) {
    const m = /^(?:Digit|Numpad)([1-9])$/.exec(e.code);
    if (m && +m[1] <= D.SAVE_SLOTS) { game.slot = +m[1]; disarm(); renderStart(game); e.preventDefault(); return; }
    if (e.code === 'ArrowUp' || e.code === 'ArrowLeft' || e.code === 'ArrowDown' || e.code === 'ArrowRight') {
      const d = e.code === 'ArrowUp' || e.code === 'ArrowLeft' ? -1 : 1;
      game.slot = ((game.slot - 1 + d + D.SAVE_SLOTS) % D.SAVE_SLOTS) + 1; disarm(); renderStart(game); e.preventDefault(); return;
    }
    if (enter) { const b = $('b-continue'); (b.disabled ? $('b-new') : b).click(); e.preventDefault(); }
  }
  function boot(hotData) {
    const params = new URLSearchParams(location.search);
    let game;
    try { game = new Game(); } catch (e) { $('loading').textContent = '生成地圖時出了錯：' + e.message; throw e; }
    root.RJ = { game, D, U, Game, WorldGen: root.WorldGen };
    $('loading').classList.add('hidden');
    if (params.get('nobeasts') === '1') game.beastsOn = false;
    const want = parseInt(params.get('slot'), 10);
    game.slot = want >= 1 && want <= D.SAVE_SLOTS ? want : Game.lastSlot();
    const askSeed = parseInt(params.get('seed'), 10);   // 網址指定種子（測試用）：新的一天用這個種子
    // 試做：禁『魚』字令的開關（記在這個瀏覽器；網址 ?edict=1／0 優先）
    const demoText = () => { const b = $('b-edict'); b.textContent = '試做・禁「魚」字令：' + (game.edictDemo ? '開（新的一天十一點，官差來貼告示）' : '關'); b.setAttribute('aria-pressed', game.edictDemo ? 'true' : 'false'); };
    { let v = params.get('edict'); if (v === null) { try { v = localStorage.getItem(D.DEMO_KEY); } catch (e) { v = null; } } game.edictDemo = v !== '0'; }
    demoText();
    $('b-edict').addEventListener('click', () => { game.edictDemo = !game.edictDemo; try { localStorage.setItem(D.DEMO_KEY, game.edictDemo ? '1' : '0'); } catch (e) { /* 存不了就只記這一回 */ } demoText(); });
    const fresh = () => withLoading('落筆中……鋪一片新的山水', () => game.newGame(isNaN(askSeed) ? undefined : askSeed));
    $('b-continue').addEventListener('click', () => { const s = Game.readSave(game.slot); if (s) withLoading('落筆中……', () => game.load(s)); });
    $('b-new').addEventListener('click', () => {
      const bn = $('b-new');
      if (Game.readSave(game.slot) && !bn.dataset.arm) { disarm(); bn.dataset.arm = '1'; bn.textContent = '再按一次：第' + zh(game.slot) + '格的舊日子會被蓋掉'; $('start-note').textContent = '這一格的舊存檔會被新的一天取代，別的格子不受影響。'; return; }
      fresh();
    });
    $('b-del').addEventListener('click', () => {
      const bd = $('b-del');
      if (!bd.dataset.arm) { disarm(); bd.dataset.arm = '1'; bd.textContent = '再按一次：真的刪掉第' + zh(game.slot) + '格'; $('start-note').textContent = '刪掉就找不回來了。'; return; }
      Game.clearSave(game.slot); disarm(); renderStart(game); $('start-note').textContent = '第' + zh(game.slot) + '格清空了。';
    });
    $('b-help').addEventListener('click', () => { $('start').classList.add('hidden'); game.running = true; game.openHelp(); const close = game.closePanel.bind(game); game.closePanel = () => { close(); game.closePanel = close; game.running = false; showStart(game); }; });
    const hot = root.claude && root.claude.hot;
    if (hot && hot.snapshot) try { hot.snapshot(() => (game.running ? { save: game.serialize(), slot: game.slot } : {})); } catch (e) { /* 預覽環境沒有就算了 */ }
    if (hotData && hotData.save) { if (hotData.slot) game.slot = hotData.slot; game.load(hotData.save); return; }
    if (params.get('fresh') === '1') { fresh(); return; }
    if (params.get('autostart') === '1') { const s = Game.readSave(game.slot); if (s) withLoading('落筆中……', () => game.load(s)); else fresh(); return; }
    showStart(game);
  }
  root.Game = Game;
  root.bootRenjian = boot;
  const go = () => { const hot = root.claude && root.claude.hot; if (hot && hot.ready) hot.ready(boot); else boot((hot && hot.data) || {}); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => setTimeout(go, 30)); else setTimeout(go, 30);
})(window);
