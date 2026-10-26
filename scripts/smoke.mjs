// 煙霧測試：無頭瀏覽器裡把開發文件第 14 節的檢查走一遍，截圖並檢查報錯。
// 用法：NODE_PATH=$(npm root -g) node scripts/smoke.mjs [網址] [截圖資料夾]
// 不給網址就直接開本機的 index.html（file://，也順便驗證「雙擊就能玩」）。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
const require = createRequire(import.meta.url);
let pw; try { pw = require('playwright'); } catch { pw = require(execSync('npm root -g').toString().trim() + '/playwright'); }
const { chromium } = pw;

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const base = process.argv[2] || 'file://' + path.join(root, 'index.html');
const SEED = process.env.SMOKE_SEED || '1016';   // 主要的測試用固定種子（1016：舊存檔用的那張圖，大江兩岸）
const out = process.argv[3] || path.join(root, 'shots');
fs.mkdirSync(out, { recursive: true });
const proxy = process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY } : undefined;   // 字體從 Google Fonts 來；有代理就走代理

const browser = await chromium.launch(proxy ? { proxy } : {});
const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
// 一般的測試把「試做：禁字令」的開關關掉；禁字令的測試用網址 ?edict=1 自己開
const demoOff = () => { try { if (!/edict=/.test(location.search)) localStorage.setItem('xieyi.renjian.edictdemo', '0'); } catch (e) { /* 沒有就算了 */ } };
await ctx.addInitScript(demoOff);
const page = await ctx.newPage();
const errors = [];
const watch = (pg) => { pg.on('pageerror', (e) => errors.push('pageerror: ' + e.message)); pg.on('console', (m) => { const u = (m.location() && m.location().url) || ''; if (m.type() === 'error' && !/fonts\.g/.test(m.text() + u)) errors.push('console: ' + m.text() + ' ' + u); }); };
watch(page);
const results = [];
const ok = (name, cond, info) => results.push((cond ? 'PASS ' : 'FAIL ') + name + (info !== undefined ? ' ' + JSON.stringify(info) : ''));
const ready = (pg) => pg.waitForFunction(() => window.RJ && RJ.game.running, null, { timeout: 30000 });
const shot = (pg, name) => pg.screenshot({ path: path.join(out, name + '.png') });

// 頁面裡的小工具
const HELPERS = () => {
  const g = RJ.game, D = RJ.D;
  g.beastsOn = false; g.beasts.list = [];   // 一般的測試先把野獸收起來，野獸的測試自己放
  window.H = {
    g, D,
    // 找一塊空曠、野獸站得住的草地（四周 r 格都行）
    openGround(r) { const w = g.world, B = g.beasts; for (const i of w.habitats['牛'].concat(w.habitats['兔'])) { const x = i % RJ.D.W, y = (i / RJ.D.W) | 0; let ok = true; for (let dy = -r; dy <= r && ok; dy++) for (let dx = -r; dx <= r && ok; dx++) if (!B.canStand(null, x + dx, y + dy)) ok = false; if (ok) return { x, y }; } return null; },
    run(sec) { for (let k = 0; k < sec * 10; k++) { g.beasts.update(0.1, g); g.player.atkT = Math.max(0, g.player.atkT - 0.1); } },
    tp(x, y) { const p = g.player; g.scene = 'out'; p.x = p.px = x; p.y = p.py = y; p.path = []; p.prog = 0; g.pending = null; g.walkTarget = null; g.camSnap = true; g.closePanel(); g.world.explore(x, y, D.EXPLORE_R); },
    sim(m) { for (let k = 0; k < m; k++) g.tickTime(1); },
    setTime(min) { g.min = min; g.npcs.placeAll(g.day, g.min); },
    nextTo(x, y) { const w = g.world; for (const [dx, dy] of [[0, 1], [1, 0], [-1, 0], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]) if (w.walk(x + dx, y + dy)) return { x: x + dx, y: y + dy }; return null; },
    gatherAt(node) { const a = node.kind === 'rice' ? null : H.nextTo(node.x, node.y); if (a) H.tp(a.x, a.y); else { const i = node.tiles.find((t) => g.world.walk(t % RJ.D.W, (t / RJ.D.W) | 0)); H.tp(i % RJ.D.W, (i / RJ.D.W) | 0); } g.startGather(node); if (g.action) { g.action.t = g.action.dur; g.advance(0.0001); } },
    btn(label) { if (g.panel) g.renderPanel(); const b = [...document.querySelectorAll('#p-btns .pbtn')].findIndex((e) => e.textContent.indexOf(label) >= 0 && !e.disabled); if (b < 0) return false; g.pressButton(b); return true; },
    panelText() { return document.getElementById('panel').classList.contains('hidden') ? '' : document.getElementById('panel').textContent; },
    toasts() { return document.getElementById('toasts').textContent; }
  };
};

try {
  // ---------- 開局 ----------
  await page.goto(base + '?fresh=1&seed=' + SEED);
  await ready(page); await page.waitForTimeout(1200);
  await page.evaluate(HELPERS);
  await shot(page, '01-start');
  let r = await page.evaluate(() => { const g = H.g, w = g.world, p = g.player; return { W: w.W, H: w.H, walk: w.walk(p.x, p.y), problems: g.gen.problems, front: w.bldgs.home.front, at: [p.x, p.y], day: g.day, min: g.min }; });
  ok('地圖 800×800', r.W === 800 && r.H === 800, [r.W, r.H]);
  ok('生成沒有問題', r.problems.length === 0, r.problems);
  ok('從自己屋外開始', r.walk && r.at[0] === r.front.x && r.at[1] === r.front.y, r.at);

  // ---------- 1. 走動與碰撞 ----------
  const p0 = await page.evaluate(() => [H.g.player.x, H.g.player.y]);
  await page.keyboard.down('KeyS'); await page.waitForTimeout(450); await page.keyboard.up('KeyS'); await page.waitForTimeout(300);
  await page.keyboard.down('KeyD'); await page.waitForTimeout(450); await page.keyboard.up('KeyD'); await page.waitForTimeout(300);
  const p1 = await page.evaluate(() => [H.g.player.x, H.g.player.y]);
  ok('鍵盤能走', p1[0] !== p0[0] || p1[1] !== p0[1], [p0, p1]);
  r = await page.evaluate(async () => {
    const g = H.g, w = g.world, T = H.D.T, b = w.bldgs.tea, res = {};
    const wait = (ms) => new Promise((f) => setTimeout(f, ms));
    const push = async (code, ms) => { window.dispatchEvent(new KeyboardEvent('keydown', { code })); await wait(ms); window.dispatchEvent(new KeyboardEvent('keyup', { code })); await wait(150); };
    // 牆：站在茶肆東牆外，往西推
    H.tp(b.x + b.w, b.y + 1); await push('KeyA', 500); res.wall = g.player.x === b.x + b.w;
    // 水：找一格走得到的岸、西邊是水
    let sx = -1, sy = -1;
    for (let y = 5; y < w.H - 5 && sx < 0; y++) for (let x = 5; x < w.W - 5; x++) { if (g.gen.reachMain[w.i(x, y)] && w.walk(x, y) && w.at(x - 1, y) === T.SHALLOW && w.walk(x + 1, y)) { sx = x; sy = y; break; } }
    H.tp(sx, sy); await push('KeyA', 500); res.sea = g.player.x === sx;
    // 樹：西邊是樹
    let tx = -1, ty = -1;
    for (let y = 5; y < w.H - 5 && tx < 0; y++) for (let x = 5; x < w.W - 5; x++) { if (w.at(x, y) === T.TREE && g.gen.reachMain[w.i(x + 1, y)] && w.walk(x + 1, y) && w.walk(x + 2, y)) { tx = x + 1; ty = y; break; } }
    H.tp(tx, ty); await push('KeyA', 500); res.tree = g.player.x === tx;
    // 溪：不能踩進去
    let cx = -1, cy = -1;
    const vc = g.gen.vc;
    for (let y = vc.y - 40; y < vc.y + 40 && cx < 0; y++) for (let x = vc.x; x < vc.x + 50; x++) { if (w.at(x, y) === T.STREAM && w.walk(x - 1, y) && w.walk(x - 2, y)) { cx = x - 1; cy = y; break; } }
    H.tp(cx, cy); await push('KeyD', 500); res.stream = g.player.x === cx;
    // 牆角：斜走不能穿
    res.corner = !w.canStep(b.x - 1, b.y, 1, -1) && !w.canStep(b.x + b.w, b.y + b.h - 1, -1, 1);
    return res;
  });
  ok('牆擋得住', r.wall); ok('水走不進去', r.sea); ok('樹擋得住', r.tree); ok('溪只能走橋', r.stream); ok('斜走不穿牆角', r.corner);

  // ---------- 2. 都走得到 ----------
  r = await page.evaluate(() => {
    const g = H.g, w = g.world, hf0 = w.bldgs.home.front, vr = w.pass.root, bad = [];
    const from = (x, y) => (w.inValley(x, y) || g.gen.inValley[w.i(x, y)] ? vr : hf0);   // 蘆灣村（山口還沒開）從它自己的井邊算
    const can = (x, y) => { const hf = from(x, y); return !!w.pathPlayer(hf.x, hf.y, x, y) || (hf.x === x && hf.y === y); };
    const canNext = (x, y) => { const hf = from(x, y); return !!w.pathNextTo(hf.x, hf.y, x, y) || !!w.pathNextTo(vr.x, vr.y, x, y); };
    for (const id in w.bldgs) if (!can(w.bldgs[id].front.x, w.bldgs[id].front.y)) bad.push('門前 ' + id);
    for (const n of w.nodes) if (!(w.walk(n.x, n.y) ? can(n.x, n.y) : canNext(n.x, n.y)) && !n.tiles.some((i) => can(i % RJ.D.W, (i / RJ.D.W) | 0))) bad.push('採集 ' + n.id);
    for (const k in w.spots) if (!can(w.spots[k].x, w.spots[k].y)) bad.push('地點 ' + k);
    if (!canNext(w.well.x, w.well.y)) bad.push('井'); if (!canNext(w.board.x, w.board.y)) bad.push('榜');
    for (const s of w.market.stalls) if (!canNext(s.x, s.y)) bad.push('攤');
    // 村子附近的橋都走得到；野外的獨木橋有的在對岸，本來就走不到
    let bridges = 0; for (let i = 0; i < w.N; i++) if (w.t[i] === H.D.T.BRIDGE && Math.hypot(i % RJ.D.W - g.gen.vc.x, ((i / RJ.D.W) | 0) - g.gen.vc.y) < 70) { bridges++; if (!can(i % RJ.D.W, (i / RJ.D.W) | 0)) bad.push('橋 ' + (i % RJ.D.W) + ',' + ((i / RJ.D.W) | 0)); }
    const far = w.nodes.filter((n) => n.far).length;
    return { bad, nodes: w.nodes.length, far, bridges };
  });
  ok('屋前、採集點、橋、井、榜、集、村民地點都走得到', r.bad.length === 0, r);

  // ---------- 3. 每戶門都能進出 ----------
  r = await page.evaluate(async () => {
    const g = H.g, w = g.world, res = [];
    const wait = (ms) => new Promise((f) => setTimeout(f, ms));
    for (const id in w.bldgs) {
      if (!w.isOpen(id)) continue;
      const b = w.bldgs[id]; H.tp(b.front.x, b.front.y);
      const c = g.candidates().find((x) => x.type === 'door' && x.id === id);
      if (!c) { res.push(id + ' 沒有門的選項'); continue; }
      g.act(c);
      if (g.scene !== id) { res.push(id + ' 進不去'); continue; }
      let exitAt = null; const orig = g.exitBuilding.bind(g);
      g.exitBuilding = () => { orig(); exitAt = [g.player.x, g.player.y]; window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyS' })); };
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyS' }));
      for (let k = 0; k < 30 && !exitAt; k++) await wait(40);
      window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyS' })); g.exitBuilding = orig; await wait(60);
      if (!exitAt) { res.push(id + ' 出不來'); continue; }
      if (exitAt[0] !== b.front.x || exitAt[1] !== b.front.y) res.push(id + ' 出來的位置不對 ' + exitAt);
    }
    return res;
  });
  ok('每戶門都能進出、回到同一個門口', r.length === 0, r);
  await page.evaluate(() => { const b = H.g.world.bldgs.tea; H.tp(b.front.x, b.front.y); H.g.enter('tea'); });
  await page.waitForTimeout(300); await shot(page, '02-tea-inside-morning');
  await page.evaluate(() => H.g.exitBuilding());

  // ---------- 4、5. 村民自己過日子 ----------
  r = await page.evaluate(() => {
    const g = H.g, N = g.npcs, w = g.world;
    N.stuck = 0; N.cornerCuts = 0; N.steps = 0; N.roadSteps = 0;
    H.setTime(360);
    const pos0 = N.list.filter((v) => v.active).map((v) => v.inside || v.x + ',' + v.y);
    const at9 = {}, at19 = {};
    for (let m = 360; m < 1440 + 300; m++) {
      g.tickTime(1);
      if (Math.floor(g.min) === 570 && g.day === 1) for (const v of N.list) if (v.here) { const d = v.dest; at9[v.id] = v.inside ? 'in:' + v.inside : (d && !d.inside ? Math.max(Math.abs(v.x - d.x), Math.abs(v.y - d.y)) : 'walk'); }
      if (Math.floor(g.min) === 1185 && g.day === 1) for (const v of N.list) if (v.here) at19[v.id] = v.inside;
    }
    const moved = N.list.filter((v) => v.active).map((v) => v.inside || v.x + ',' + v.y).some((s, k) => s !== pos0[k]);
    return { at9, at19, stuck: N.stuck, cuts: N.cornerCuts, steps: N.steps, road: N.roadSteps, day: g.day, moved };
  });
  ok('九點半：村民都在工作的地方（兩格內）或該在的屋裡', Object.values(r.at9).every((v) => typeof v === 'string' ? v.indexOf('in:') === 0 : v <= 2), r.at9);
  ok('晚上七點多：大家都回家了（蘆灣村的人也是）', Object.entries(r.at19).every(([id, b]) => b === { ahe: 'ahe', zhou: 'fish', lu: 'wood', gui: 'tea', qing: 'herb', yun: 'inn', ge: 'ghead', hu: 'hunter', xian: 'weave' }[id]) && Object.keys(r.at19).length === 9, r.at19);
  ok('沒有人找不到路', r.stuck === 0, r.stuck);
  ok('沒有人斜穿牆角', r.cuts === 0, r.cuts);
  ok('村民多半走在小徑與橋上', r.steps > 300 && r.road / r.steps > 0.6, { steps: r.steps, road: r.road, k: +(r.road / r.steps).toFixed(2) });
  ok('不靠玩家輸入，作息照常推進', r.moved && r.day === 2);

  // 草地被踩多了，留下小徑
  r = await page.evaluate(() => {
    const g = H.g, w = g.world, T = H.D.T; let i = -1;
    for (let k = w.i(g.gen.vc.x, g.gen.vc.y - 30); k < w.N; k++) if (w.t[k] === T.GRASS && w.foot[k] === 0) { i = k; break; }
    const x = i % RJ.D.W, y = (i / RJ.D.W) | 0;
    for (let n = 0; n < H.D.TRAIL_AT - 1; n++) w.stepOn(x, y);
    const before = w.t[i]; w.stepOn(x, y);
    return { before, after: w.t[i], trail: T.TRAIL, inSet: w.trails.has(i) };
  });
  ok('草地被踩多了就成小徑', r.before === 3 && r.after === r.trail && r.inSet, r);

  // ---------- 6、7. 採集、刷新、背包、扣物 ----------
  r = await page.evaluate(() => {
    const g = H.g, w = g.world, p = g.player, node = w.nodes.find((n) => n.area === 'copse');
    H.setTime(480); p.sta = 100; p.inv = {};
    H.gatherAt(node); const a = { wood: g.inv('木'), sta: p.sta };
    H.gatherAt(node); const b = { wood: g.inv('木'), left: w.leftOf(node, g.day) };
    H.gatherAt(node); const c = { wood: g.inv('木'), toast: H.toasts().indexOf('今天砍夠了') >= 0 };
    const day = g.day; H.sim(1440 - Math.floor(g.min) + 5);
    const d = { left: w.leftOf(node, g.day), day: g.day };
    p.sta = 3; H.gatherAt(node); const e = { wood: g.inv('木'), toast: H.toasts().indexOf('力氣不夠') >= 0 };
    return { a, b, c, d, e, day };
  });
  ok('伐木：木 +1、力 −8', r.a.wood === 1 && Math.round(r.a.sta) === 92, r.a);
  ok('一天兩回，收完就停', r.b.wood === 2 && r.b.left === 0 && r.c.wood === 2 && r.c.toast, [r.b, r.c]);
  ok('隔天恢復', r.d.left === 2 && r.d.day === r.day + 1, r.d);
  ok('力氣不夠就不能採', r.e.wood === 2 && r.e.toast, r.e);

  // 第一次在遠處採集：膽氣 +1，只一次
  r = await page.evaluate(() => {
    const g = H.g, w = g.world, p = g.player, node = w.nodes.find((n) => n.area === 'north');
    p.sta = 100; const c0 = p.courage;
    H.gatherAt(node); const c1 = p.courage; H.gatherAt(node); const c2 = p.courage;
    return { c0, c1, c2, stone: g.inv('石') };
  });
  ok('第一次在北嶺採石，膽氣 +1；再採不重複加', r.c1 === r.c0 + 1 && r.c2 === r.c1 && r.stone === 2, r);

  // ---------- 7、8. 說話、交付、一次性獎勵、持續效果 ----------
  r = await page.evaluate(() => {
    const g = H.g, w = g.world, p = g.player, v = g.npcs.by.ahe, rel = g.rel.ahe;
    H.setTime(480); H.tp(w.bldgs.home.front.x, w.bldgs.home.front.y);
    g.openTalk(v); const intro = H.panelText();
    const f0 = rel.fam; H.btn('閒聊'); const f1 = rel.fam; H.btn('再聊幾句'); const f2 = rel.fam;
    p.inv['魚'] = 3; const c0 = p.coins, r0 = p.renown;
    const fieldPer0 = w.perOf(w.nodes.find((n) => n.kind === 'rice'));
    H.btn('把魚'); const c1 = p.coins, r1 = p.renown, fish1 = g.inv('魚');
    H.btn('把魚'); const c2 = p.coins, fish2 = g.inv('魚');
    g.closePanel();
    g.deliver(v); const c3 = p.coins;
    const fieldPer1 = w.perOf(w.nodes.find((n) => n.kind === 'rice'));
    return { intro: intro.indexOf('魚') >= 0, f0, f1, f2, c0, c1, c2, c3, r0, r1, fish1, fish2, fieldPer0, fieldPer1, journal: g.journal.map((e) => e.t).join('|') };
  });
  ok('說話時知道他是誰、在做什麼、要什麼', r.intro);
  ok('每天第一次聊天加情分，再聊不加', r.f1 === r.f0 + 1 && r.f2 === r.f1, [r.f0, r.f1, r.f2]);
  ok('交魚：三文、人望 +1、魚扣掉', r.c1 === r.c0 + 3 && r.r1 === r.r0 + 1 && r.fish1 === 2, r);
  ok('同一天重複交不再發獎', r.c2 === r.c1 && r.c3 === r.c1 && r.fish2 === 2, [r.c1, r.c2, r.c3]);
  ok('幫了阿禾：每片田每天多收一回', r.fieldPer0 === 2 && r.fieldPer1 === 3, [r.fieldPer0, r.fieldPer1]);

  r = await page.evaluate(() => {
    const g = H.g, w = g.world, p = g.player;
    p.inv = { '木': 2, '石': 2, '水': 2, '草': 2, '茶': 1 };
    const fishPer0 = w.perOf(w.nodes.find((n) => n.kind === 'fish'));
    g.deliver(g.npcs.by.zhou); const fishPer1 = w.perOf(w.nodes.find((n) => n.kind === 'fish'));
    const st0 = g.project['石']; g.deliver(g.npcs.by.lu); const st1 = g.project['石'];
    g.deliver(g.npcs.by.gui); g.deliver(g.npcs.by.qing); g.deliver(g.npcs.by.yun);
    return { fishPer0, fishPer1, st0, st1, tea: g.flags.teaCheap, clinic: g.flags.clinicCheap, tips: Object.keys(g.flags.tips), inv: p.inv, j: g.journal.map((e) => e.t).join('|') };
  });
  ok('幫了小舟：漁處每天多收一回', r.fishPer0 === 2 && r.fishPer1 === 3, r);
  ok('交給魯生的石頭進了南街地基', r.st0 === 0 && r.st1 === 2, [r.st0, r.st1]);
  ok('桂婆、青嵐算你便宜；雲客說了好地方', r.tea && r.clinic && r.tips.length === 1, r.tips);
  ok('見聞錄記下：小舟修好了漁具、魯生送石去打地基', /小舟修好了漁具/.test(r.j) && /魯生送石去打地基/.test(r.j));

  // ---------- 9. 南街添屋 ----------
  await page.evaluate(() => { const g = H.g, w = g.world; H.tp(w.board.x, w.board.y + 1); g.openProject(); });
  await page.waitForTimeout(200); await shot(page, '03-board');
  r = await page.evaluate(() => {
    const g = H.g, w = g.world, p = g.player;
    H.setTime(600);
    p.inv = { '木': 3, '草': 3 };
    H.btn('交一份木'); H.btn('交一份木'); const wood = g.project['木']; const blocked = !H.btn('交一份木') || g.project['木'] === 2;
    H.btn('交一份草'); const notYet = !w.novaBuilt;
    H.btn('交一份草'); g.closePanel();
    const built = w.novaBuilt, door = w.at(w.bldgs.nova.door.x, w.bldgs.nova.door.y) === H.D.T.DOOR;
    const again = w.buildNova();
    H.sim(30);
    const tao = g.npcs.by.tao, arrived = tao.active;
    H.sim(120);
    const settled = g.flags.taoJoined, inside = tao.inside;
    const left = { '木': g.inv('木'), '草': g.inv('草') };
    return { wood, blocked, notYet, built, door, again, arrived, settled, inside, left, renown: p.renown, count: g.npcs.list.filter((v) => v.id === 'tao').length, j: g.journal.filter((e) => /陶娘搬來了/.test(e.t)).length, stuck: g.npcs.stuck };
  });
  ok('材料可以分次交，夠了就不收', r.wood === 2 && r.blocked && r.left['木'] === 1, r);
  ok('材料齊全前不會落成', r.notYet);
  ok('材料齊了：南街立起新屋，有門', r.built && r.door);
  ok('新屋只落成一次', r.again === false);
  ok('陶娘從渡口上岸，走進新屋', r.arrived && r.settled && r.inside === 'nova', r);
  ok('新居民只加入一次、見聞錄記一次', r.count === 1 && r.j === 1, [r.count, r.j]);
  await page.evaluate(() => { const g = H.g, b = g.world.bldgs.nova; H.tp(b.front.x + 1, b.front.y + 1); });
  await page.waitForTimeout(400); await shot(page, '04-new-house');

  r = await page.evaluate(() => {
    const g = H.g, w = g.world, hf = w.bldgs.home.front, bad = [];
    for (const k in w.spots) { const s = w.spots[k], f = w.inValley(s.x, s.y) ? w.pass.root : hf; if (!w.pathNPC(f.x, f.y, s.x, s.y) && !(f.x === s.x && f.y === s.y)) bad.push(k); }
    const b = w.bldgs.nova; H.tp(b.front.x, b.front.y); g.enter('nova'); const inn = g.scene; g.exitBuilding(); const back = g.scene, backAt = [g.player.x, g.player.y];
    // 陶娘隔天有自己的作息
    const N = g.npcs; N.stuck = 0; H.sim(1440 - Math.floor(g.min) + 420);
    const tao = N.by.tao; const t9 = { inside: tao.inside, act: N.doing(tao) }; H.sim(200);
    return { bad, inn, back, backOk: backAt[0] === b.front.x && backAt[1] === b.front.y, t9, stuck: N.stuck, tao2: N.doing(tao) };
  });
  ok('新屋落成後，路線都還走得通', r.bad.length === 0, r.bad);
  ok('新屋的門也能進出', r.inn === 'nova' && r.back === 'out' && r.backOk, r);
  ok('陶娘第二天照作息出門做事', !r.t9.inside || r.tao2, r);

  // ---------- 屋裡：灶、床、茶桌、草堂 ----------
  r = await page.evaluate(() => {
    const g = H.g, w = g.world, p = g.player, res = {};
    H.setTime(800); g.enterScene('home'); p.inv = { '米': 2, '魚': 1 }; p.full = 30;
    const furn = (code) => g.interior().furn.find((f) => f.code === code);
    g.openFurn(furn('S')); H.btn('煮魚飯'); res.cook = { full: Math.round(p.full), rice: g.inv('米'), fish: g.inv('魚') };
    g.openFurn(furn('B')); res.bedDay = H.panelText(); res.canSleepDay = H.btn('睡到明晨'); g.closePanel();
    H.setTime(1200); const d0 = g.day; g.openFurn(furn('B')); H.btn('睡到明晨'); res.sleep = { day: g.day, d0, min: g.min, sta: p.sta };
    // 茶肆：午後桂婆在店裡
    H.setTime(780); g.exitBuilding(); const tb = w.bldgs.tea; H.tp(tb.front.x, tb.front.y); g.enter('tea');
    res.gui = g.occupants('tea').map((o) => o.v.name);
    p.coins = 10; const tea = g.interior().furn.find((f) => f.code === 'Y');
    g.openFurn(tea); H.btn('買一包茶葉'); res.leaf = { coins: p.coins, tea: g.inv('茶') };
    H.btn('喝茶歇腳'); res.drink = { coins: p.coins, text: H.panelText().slice(0, 60) }; g.closePanel();
    g.exitBuilding();
    // 草堂：中午後青嵐看診
    H.setTime(760); const hb = w.bldgs.herb; H.tp(hb.front.x, hb.front.y); g.enter('herb'); p.sta = 20; p.coins = 10;
    g.openFurn(g.interior().furn.find((f) => f.code === 'H')); H.btn('請青嵐看看'); res.clinic = { sta: p.sta, coins: p.coins };
    g.exitBuilding();
    return res;
  });
  ok('灶：米一魚一煮成魚飯，飽 +50（煮的時候也會餓一點）', r.cook.full >= 77 && r.cook.full <= 80 && r.cook.rice === 1 && r.cook.fish === 0, r.cook);
  ok('白天睡不到明晨', r.canSleepDay === false || /傍晚六點以後/.test(r.bedDay));
  ok('晚上睡到隔天六點，力回滿', r.sleep.day === r.sleep.d0 + 1 && r.sleep.min === 360 && r.sleep.sta === 100, r.sleep);
  ok('茶肆：桂婆在、買茶葉（打折後兩文）', r.gui.indexOf('桂婆') >= 0 && r.leaf.tea === 1 && r.leaf.coins === 8, r);
  ok('茶肆：喝茶歇腳聽閒談（打折後一文）', r.drink.coins === 7 && /閒談/.test(r.drink.text), r.drink);
  ok('草堂：青嵐看診，力回滿（診金減半兩文）', r.clinic.sta === 100 && r.clinic.coins === 8, r.clinic);

  // ---------- 點地圖、點人 ----------
  r = await page.evaluate(() => { const g = H.g, w = g.world; H.setTime(560); const b = w.bldgs.home; H.tp(b.front.x, b.front.y); return { gui: g.npcs.by.gui.x + ',' + g.npcs.by.gui.y }; });
  const tapInfo = await page.evaluate(() => { const g = H.g, v = g.npcs.by.lu, R = g.r; const sx = R.view.ox + (v.rx + 0.5) * R.view.T, sy = R.view.oy + (v.ry + 0.5) * R.view.T; return { sx, sy, inView: sx > 0 && sy > 0 && sx < innerWidth && sy < innerHeight, v: [v.x, v.y, v.inside] }; });
  await page.waitForTimeout(300);
  const tap2 = await page.evaluate(() => { const g = H.g, v = g.npcs.by.lu, R = g.r; return { sx: R.view.ox + (v.rx + 0.5) * R.view.T, sy: R.view.oy + (v.ry + 0.5) * R.view.T }; });
  await page.mouse.click(tap2.sx, tap2.sy);
  await page.waitForFunction(() => !document.getElementById('panel').classList.contains('hidden'), null, { timeout: 15000 }).catch(() => {});
  r = await page.evaluate(() => ({ text: H.panelText().slice(0, 40) }));
  ok('點村民：走過去並打開對話', /魯生/.test(r.text), { r, tapInfo });
  await shot(page, '05-talk');
  await page.evaluate(() => H.g.closePanel());
  const before = await page.evaluate(() => [H.g.player.x, H.g.player.y]);
  const spot = await page.evaluate(() => { const g = H.g, w = g.world, p = g.player, R = g.r; for (let r = 3; r < 8; r++) for (const [dx, dy] of [[r, 0], [-r, 0], [0, r], [0, -r], [r, r], [-r, r]]) { const x = p.x + dx, y = p.y + dy; if (w.walk(x, y) && !w.nodeOf(x, y) && w.pathPlayer(p.x, p.y, x, y) && !g.npcs.list.some((v) => v.active && !v.inside && Math.hypot(v.rx - x, v.ry - y) < 1.5)) return { sx: R.view.ox + (x + 0.5) * R.view.T, sy: R.view.oy + (y + 0.5) * R.view.T }; } return null; });
  await page.mouse.click(spot.sx, spot.sy);
  await page.waitForTimeout(1600);
  const after = await page.evaluate(() => [H.g.player.x, H.g.player.y]);
  ok('點地面會走過去', after[0] !== before[0] || after[1] !== before[1], [before, after]);

  // 門口站著人：要能選說話或進屋
  r = await page.evaluate(() => {
    const g = H.g, w = g.world, b = w.bldgs.tea, v = g.npcs.by.yun;
    H.setTime(600); v.inside = null; v.path = []; v.x = b.front.x; v.y = b.front.y; v.destKey = 'x';
    H.tp(b.front.x + (b.out.y ? 1 : 0), b.front.y + (b.out.x ? 1 : 0));
    const c = g.candidates().map((x) => x.type);
    g.pressE(); const chooser = H.panelText(); g.closePanel();
    return { c, chooser };
  });
  ok('村民站在門口時，可以選說話或進屋', r.c.indexOf('npc') >= 0 && r.c.indexOf('door') >= 0 && /說話/.test(r.chooser) && /進茶肆/.test(r.chooser), r);
  await page.evaluate(() => H.g.npcs.placeAll(H.g.day, H.g.min));


  // ---------- 12. 這一輪：時間、野獸與打獵 ----------
  r = await page.evaluate(() => ({ daySecs: 1440 / H.D.MIN_PER_SEC, fastest: Math.max(...Object.values(H.D.BEASTS).map((b) => b.spd)), me: H.D.PLAYER_SPEED }));
  ok('時間比山海有形（一天 300 秒）慢五倍：一天 1500 秒', Math.abs(r.daySecs - 1500) < 1, r);
  ok('人跑得比所有野獸快', r.me > r.fastest, r);
  r = await page.evaluate(() => {
    const g = H.g, B = g.beasts, w = g.world, vc = g.gen.vc;
    g.beastsOn = true; B.list = []; B.populate({ x: vc.x, y: vc.y }, false);
    const counts = {}; for (const b of B.list) counts[b.type] = (counts[b.type] || 0) + 1;
    const bad = () => ({ village: B.list.filter((b) => !b.raid && Math.hypot(b.x - vc.x, b.y - vc.y) < 34).length, valley: B.list.filter((b) => w.inValley(b.x, b.y)).length, wall: B.list.filter((b) => !w.walk(b.x, b.y)).length });
    const b0 = bad(); g.scene = 'home'; H.run(30); g.scene = 'out'; const b1 = bad();
    return { counts, b0, b1, n: B.list.length };
  });
  ok('七種野獸都在野外：不進村子、不進山谷、不站在水裡牆裡（放牠們跑三十秒後也一樣）', Object.keys(r.counts).length === 7 && !r.b0.village && !r.b0.valley && !r.b0.wall && !r.b1.village && !r.b1.valley && !r.b1.wall, r);
  r = await page.evaluate(() => {
    const g = H.g, B = g.beasts, p = g.player, o = H.openGround(4), res = {};
    if (!o) return { none: true };
    H.setTime(720); H.tp(o.x, o.y); p.hp = 100; p.armor = false; p.weapon = '拳'; p.inv = {};
    // 兔子見人就跑
    B.list = []; const rab = B.spawn('兔', o.x + 2, o.y); H.run(1.2); res.rabbitRan = Math.hypot(rab.x - o.x, rab.y - o.y) > 2.5;
    // 打兔子：拳頭兩下，得皮
    B.list = []; const r2 = B.spawn('兔', o.x + 1, o.y); g.attack(r2); p.atkT = 0; g.attack(r2); res.rabbitPelt = g.inv('皮'); res.rabbitDead = !!r2.dead;
    // 野牛被打才還手
    B.list = []; p.hp = 100; const ox = B.spawn('牛', o.x + 1, o.y); H.run(2); res.cowCalm = p.hp === 100;
    p.atkT = 0; g.attack(ox); H.run(2.5); res.cowBit = p.hp < 100;
    // 夜裡的狼：遠遠看見就撲上來；穿皮襖疼得少
    B.list = []; p.hp = 100; H.setTime(1300); g.beastsOn = true; const wolf = B.spawn('狼', o.x + 4, o.y); H.run(3); res.wolfCame = Math.max(Math.abs(wolf.x - o.x), Math.abs(wolf.y - o.y)) <= 1; res.wolfBit = 100 - p.hp;
    p.hp = 100; p.armor = true; g.hurt(13, wolf); res.armorHit = 100 - p.hp; p.armor = false;
    // 獵刀三下打死狼：皮、肉、骨
    p.weapon = '獵刀'; p.inv = {}; for (let k = 0; k < 4 && !wolf.dead; k++) { p.atkT = 0; g.attack(wolf); } res.wolfLoot = Object.assign({}, p.inv);
    // 命用完：昏倒，醒來在家
    B.list = []; H.tp(o.x, o.y); p.hp = 5; const w2 = B.spawn('狼', o.x + 1, o.y); g.hurt(13, w2); res.faint = { scene: g.scene, hp: p.hp, note: g.journal.some((e) => /昏了過去/.test(e.t)) };
    g.exitBuilding(); B.list = []; g.beastsOn = false;
    return res;
  });
  ok('野兔見人就跑', r.rabbitRan, r);
  ok('打野兔：拳頭兩下打到，得一張皮', r.rabbitDead && r.rabbitPelt === 1, r);
  ok('野牛不惹牠就不咬人，打了牠會還手', r.cowCalm && r.cowBit, r);
  ok('夜裡的野狼遠遠就撲上來咬人', r.wolfCame && r.wolfBit > 0, r);
  ok('穿皮襖被咬只疼七成', r.armorHit === 9, r.armorHit);
  ok('獵刀打死野狼：皮一、肉一、骨二', r.wolfLoot['皮'] === 1 && r.wolfLoot['肉'] === 1 && r.wolfLoot['骨'] === 2, r.wolfLoot);
  ok('命用完會昏倒，醒來在自家（命 35）', r.faint.scene === 'home' && r.faint.hp === 35 && r.faint.note, r.faint);

  // 野豬拱田：趕跑牠保住田、長魄力；沒人管就少收
  r = await page.evaluate(() => {
    const g = H.g, w = g.world, B = g.beasts, p = g.player, res = {};
    g.beastsOn = true; B.list = []; H.setTime(330);
    const f = w.nodes.find((n) => n.id === 'rice:f1'), per0 = w.perOf(f, g.day);
    let b = B.raid(f, g.day); w.raided = { node: f.id, day: g.day }; res.per = [per0, w.perOf(f, g.day)];
    g.scene = 'home'; H.run(25); g.scene = 'out'; res.inField = Math.max(Math.abs(b.x - b.raidAt.x), Math.abs(b.y - b.raidAt.y)) <= 2;
    const a = H.nextTo(b.x, b.y); H.tp(a.x, a.y); const mp0 = p.mp; p.atkT = 0; p.weapon = '棍'; g.attack(b);
    res.mp = p.mp - mp0; res.saved = w.perOf(f, g.day) === per0; g.scene = 'home'; H.run(25); g.scene = 'out'; res.gone = !B.list.includes(b);
    // 第二回沒人管：十點阿禾趕走，田少收
    B.list = []; H.setTime(540); b = B.raid(f, g.day); w.raided = { node: f.id, day: g.day };
    H.sim(70); res.timeout = { gone: !!b.dead, per: w.perOf(f, g.day), log: g.journal.some((e) => /阿禾拿著鋤頭/.test(e.t)) };
    w.raided = null; B.list = []; g.beastsOn = false;
    return res;
  });
  ok('野豬拱田：那片田少收兩回', r.per[1] === r.per[0] - 2, r.per);
  ok('野豬真的跑進田裡', r.inField, r);
  ok('打一下就把野豬趕跑：田保住了、魄力 +2', r.mp === 2 && r.saved && r.gone, r);
  ok('沒人管：十點阿禾趕走野豬，田今天少收', r.timeout.gone && r.timeout.log && r.timeout.per === r.per[1], r.timeout);

  // 灶上的肉、臼研骨粉、骨粉肥田
  r = await page.evaluate(() => {
    const g = H.g, p = g.player, w = g.world, res = {};
    H.setTime(800); g.enterScene('home'); p.inv = { '米': 1, '肉': 1, '骨': 1 }; p.full = 20; p.hp = 50;
    const furn = (c) => g.interior().furn.find((f) => f.code === c);
    g.openFurn(furn('S')); H.btn('燉肉飯'); res.stew = { full: Math.round(p.full), hp: Math.round(p.hp), meat: g.inv('肉') };
    g.openFurn(furn('Q')); H.btn('研一份骨粉'); res.meal = g.inv('骨粉');
    g.exitBuilding();
    const f = w.nodes.find((n) => n.id === 'rice:f2'), i = f.tiles.find((t) => w.walk(t % RJ.D.W, (t / RJ.D.W) | 0)); H.tp(i % RJ.D.W, (i / RJ.D.W) | 0);
    const per0 = w.perOf(f, g.day), c = g.candidates().find((x) => x.type === 'fert'); if (c) g.act(c);
    res.fert = { had: !!c, per0, per1: w.perOf(f, g.day), tomorrow: w.perOf(f, g.day + 1), later: w.perOf(f, g.day + 2), meal: g.inv('骨粉') };
    return res;
  });
  ok('灶上燉肉飯：飽 +55、命 +10', r.stew.full >= 72 && r.stew.hp >= 59 && r.stew.meat === 0, r.stew);
  ok('家裡的臼把骨頭研成骨粉', r.meal === 1, r.meal);
  ok('骨粉撒在田裡：今明兩天多收一回', r.fert.had && r.fert.per1 === r.fert.per0 + 1 && r.fert.tomorrow === r.fert.per0 + 1 && r.fert.later === r.fert.per0 && r.fert.meal === 0, r.fert);

  // ---------- 13. 過路貨郎 ----------
  r = await page.evaluate(() => {
    const g = H.g, N = g.npcs, fan = N.by.fan, p = g.player, res = {};
    g.flags.route = false; g.rel.fan.needDay = 0; g.rel.fan.helped = false;
    res.days = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].filter((d) => g.visitDay(d));
    g.day = 7; H.setTime(330); res.early = fan.here; H.setTime(400); g.tickTime(25); g.tickTime(1); res.landed = fan.here && fan.x === g.world.spots.pierEnd.x;
    H.setTime(700); res.market = fan.here && fan.x === g.world.spots.marketP.x && fan.y === g.world.spots.marketP.y;
    const a = H.nextTo(fan.x, fan.y); H.tp(a.x, a.y); p.coins = 20; p.inv = { '皮': 2, '米': 2 }; p.weapon = '棍';
    g.openTalk(fan); H.btn('買一罐藥膏'); H.btn('賣一份皮給他'); H.btn('買一把柴刀');
    res.trade = { coins: p.coins, salve: g.inv('藥膏'), pelt: g.inv('皮'), weapon: p.weapon };
    const mp0 = p.mp; H.btn('把米'); g.closePanel(); res.route = { on: g.flags.route, mp: p.mp - mp0 };
    res.days2 = [8, 9, 10, 11, 12, 13, 14, 15, 16].filter((d) => g.visitDay(d));
    H.setTime(1150); res.gone = fan.away && !fan.here;
    return res;
  });
  ok('貨郎開商路前每五天來一回（第二、七、十二天）', JSON.stringify(r.days) === '[2,7,12]', r.days);
  ok('貨郎早上從渡口上岸、在集上擺攤、傍晚搭船走', !r.early && r.landed && r.market && r.gone, r);
  ok('跟貨郎買藥膏、柴刀，賣皮', r.trade.coins === 4 && r.trade.salve === 1 && r.trade.pelt === 1 && r.trade.weapon === '刀', r.trade);
  ok('送貨郎兩把米：開了商路、魄力 +3，往後每三天來', r.route.on && r.route.mp === 3 && JSON.stringify(r.days2) === '[10,13,16]', r);

  // ---------- 14. 棄屋 ----------
  await page.evaluate(() => { const g = H.g, b = g.world.bldgs.ruinW; H.setTime(600); H.tp(b.front.x, b.front.y + 1); });
  await page.waitForTimeout(500); await shot(page, '14-ruin-outside');
  r = await page.evaluate(() => {
    const g = H.g, w = g.world, p = g.player, b = w.bldgs.ruinW, res = {};
    H.tp(b.front.x, b.front.y); res.cands = g.candidates().map((c) => c.type);
    g.enter('ruinW'); res.inside = g.scene;
    const it = g.interior(), chest = it.furn.find((f) => f.code === 'O'), bed = it.furn.find((f) => f.code === 'B');
    p.inv = {}; const c0 = p.coins; g.openFurn(chest); res.letter = /蘆灣/.test(H.panelText()); g.closePanel(); res.loot = { coins: p.coins - c0, bone: g.inv('骨') };
    g.openFurn(chest); g.closePanel(); res.again = p.coins - c0;
    g.openFurn(bed); res.bedBroken = /塌了一半/.test(H.panelText()); g.closePanel();
    g.exitBuilding();
    p.inv = { '木': 3, '石': 2, '草': 2 }; const mp0 = p.mp;
    g.openProject('ruinW'); for (const m of ['木', '木', '木', '石', '石', '草', '草']) H.btn('交一份' + m); g.closePanel();
    res.done = g.projects.ruinW.done; res.mp = p.mp - mp0; res.shards = b.shards.filter((i) => w.t[i] === H.D.T.SHARD).length;
    g.enter('ruinW'); g.openFurn(bed); res.bedOk = /睡到明晨/.test(H.panelText()); g.closePanel();
    H.setTime(1200); g.openFurn(bed); H.btn('睡到明晨'); res.woke = { scene: g.scene, min: g.min };
    return res;
  });
  ok('棄屋門口可以進去，也可以修繕', r.cands.indexOf('door') >= 0 && r.cands.indexOf('project') >= 0 && r.inside === 'ruinW', r.cands);
  ok('舊箱子只能翻一次（四文、一塊骨頭、一封信）', r.loot.coins === 4 && r.loot.bone === 1 && r.again === 4 && r.letter, r.loot);
  ok('沒修好的床躺不了', r.bedBroken);
  ok('湊齊木三石二草二：棄屋修好、塌牆補回、魄力 +3', r.done && r.shards === 0 && r.mp === 3, r);
  ok('修好的歇腳屋能睡到明晨，醒來還在那裡', r.bedOk && r.woke.scene === 'ruinW' && r.woke.min === 360, r.woke);
  await page.waitForTimeout(300); await shot(page, '15-ruin-inside');
  await page.evaluate(() => H.g.exitBuilding());

  // ---------- 15. 魄力、村長、榜上的村中事、東北山口、蘆灣村 ----------
  await page.evaluate(() => { const g = H.g, o = g.world.pass.outer; H.setTime(600); H.tp(o.x, o.y + 1); });
  await page.waitForTimeout(500); await shot(page, '16-pass-blocked');
  r = await page.evaluate(() => {
    const g = H.g, w = g.world, p = g.player, res = {}, hf = w.bldgs.home.front, lw = w.spots.luWell;
    let near = null; for (const i of w.pass.tiles) { const x = i % RJ.D.W, y = (i / RJ.D.W) | 0; for (let d = 0; d < 8 && !near; d++) { const nx = x + U.DX[d], ny = y + U.DY[d]; if (w.walk(nx, ny) && !w.inValley(nx, ny) && w.pathPlayer(hf.x, hf.y, nx, ny)) near = { x: nx, y: ny }; } if (near) break; }
    H.tp(near.x, near.y); res.rubbleCand = g.candidates().some((c) => c.type === 'rubble');
    res.blocked = !w.pathPlayer(hf.x, hf.y, lw.x, lw.y);
    // 不是村長：發起不了
    g.flags.title = 'villager'; g.flags.electDay = 0; g.openProject('pass'); res.cantStart = !H.btn('發起這件事') || !g.projects.pass.started; g.closePanel();
    // 魄力、人望到了 → 大夥推你
    p.mp = Math.max(p.mp, 10); p.renown = Math.max(p.renown, 10); g.checkElection(); res.pending = g.electionPending();
    H.setTime(760); g.openTalk(g.npcs.by.lu); res.ask = /村長/.test(H.panelText()); H.btn('答應下來'); g.closePanel();
    res.title = g.titleName();
    g.openTalk(g.npcs.by.gui); res.greet = /村長，/.test(H.panelText()); g.closePanel();
    return res;
  });
  ok('崩石堵著山口：從村子走不到蘆灣村', r.blocked && r.rubbleCand, r);
  ok('還不是村長時，榜上的新事發起不了', r.cantStart, r);
  ok('魄力、人望都到 10：大夥推你當村長，村民改口', r.pending && r.ask && r.title === '村長' && r.greet, r);
  await page.evaluate(() => { const g = H.g; H.tp(g.world.board.x, g.world.board.y + 1); g.openBoard(); });
  await page.waitForTimeout(300); await shot(page, '17-board-head');
  r = await page.evaluate(() => {
    const g = H.g, w = g.world, p = g.player, res = {}, hf = w.bldgs.home.front, lw = w.spots.luWell;
    res.board = /開東北山口/.test(H.panelText()) && /修井台/.test(H.panelText()); g.closePanel();
    g.openProject('pass'); H.btn('發起這件事'); res.started = g.projects.pass.started;
    // 魯生收的石頭也算進山口
    g.rel.lu.needDay = 0; p.inv = { '石': 2 }; g.deliver(g.npcs.by.lu); res.luStone = g.projects.pass['石'];
    p.inv = { '木': 4, '石': 4, '草': 2 }; const mp0 = p.mp;
    g.openProject('pass'); for (let k = 0; k < 12; k++) { H.btn('交一份木') || H.btn('交一份石') || H.btn('交一份草'); } g.closePanel();
    res.done = g.projects.pass.done; res.mp = p.mp - mp0; res.open = w.passOpen;
    res.rubble = w.pass.tiles.filter((i) => w.t[i] === H.D.T.RUBBLE).length;
    res.reach = !!w.pathPlayer(hf.x, hf.y, lw.x, lw.y);
    // 走進山谷
    const m0 = p.mp, o = w.pass.outer; H.tp(o.x, o.y); const path = w.pathPlayer(p.x, p.y, lw.x, lw.y);
    for (const s of path) { p.x = s.x; p.y = s.y; g.onTile(); }
    res.luwan = { found: g.flags.luwan, mp: p.mp - m0 };
    // 井台
    g.openProject('well'); H.btn('發起這件事'); p.inv = { '石': 3, '木': 1 }; for (let k = 0; k < 4; k++) { H.btn('交一份石') || H.btn('交一份木'); } g.closePanel();
    const wn = w.nodes.find((n) => n.id === 'water:well'); res.well = { done: g.projects.well.done, per: w.perOf(wn, g.day) };
    return res;
  });
  ok('村長在榜上看得到「修井台」「開東北山口」，可以發起', r.board && r.started, r);
  ok('交給魯生的石頭算進山口工程', r.luStone === 2, r.luStone);
  ok('湊齊材料：坍石清掉、山口打通、魄力 +4', r.done && r.open && r.rubble === 0 && r.mp === 4, r);
  ok('打通後從村子走得到蘆灣村；頭一回走進去魄力 +2', r.reach && r.luwan.found && r.luwan.mp === 2, r);
  ok('井台砌好：井每天多汲兩桶', r.well.done && r.well.per === 6, r.well);
  r = await page.evaluate(() => {
    const g = H.g, N = g.npcs, p = g.player, res = {};
    H.setTime(760); p.inv = { '骨': 2, '皮': 3, '米': 3 }; p.weapon = '刀'; p.armor = false;
    for (const id of ['ge', 'hu', 'xian']) { g.rel[id].needDay = 0; g.deliver(N.by[id]); }
    res.weapon = p.weapon; res.armor = p.armor; res.inv = p.inv;
    // 魯生削木棍
    p.weapon = '拳'; p.inv = { '木': 2 }; g.openTalk(N.by.lu); H.btn('請魯生削一根木棍'); g.closePanel(); res.club = p.weapon;
    p.weapon = '獵刀';
    // 蘆灣村的人照自己的作息過日子
    N.stuck = 0; const seen = new Set(), at = () => ['ge', 'hu', 'xian'].map((id) => N.by[id].inside || N.by[id].x + ',' + N.by[id].y).join('|');
    for (let k = 0; k < 12; k++) { seen.add(at()); H.sim(10); }
    res.moved = seen.size > 1; res.stuck = N.stuck;
    return res;
  });
  ok('石虎送獵刀、阿線縫皮襖、葛老收米', r.weapon === '獵刀' && r.armor && !r.inv['骨'] && !r.inv['皮'] && !r.inv['米'], r);
  ok('魯生削一根木棍（木 ×2）', r.club === '棍', r.club);
  ok('蘆灣村的人照作息走動，沒人卡住', r.moved && r.stuck === 0, r);
  await page.evaluate(() => { const g = H.g, v = g.world.valley; H.setTime(780); g.npcs.placeAll(g.day, g.min); H.tp(v.x - 2, v.y + 3); });
  await page.waitForTimeout(600); await shot(page, '18-luwan');
  await page.evaluate(() => { const g = H.g, o = H.openGround(4); g.beastsOn = true; g.beasts.list = []; H.setTime(720); H.tp(o.x, o.y); for (const [t, dx, dy] of [['鹿', 3, -2], ['兔', -3, 1], ['牛', 2, 3], ['羊', -2, -3], ['豬', 4, 1]]) g.beasts.spawn(t, o.x + dx, o.y + dy); });
  await page.waitForTimeout(700); await shot(page, '19-beasts');
  await page.evaluate(() => { const g = H.g; g.beasts.list = []; g.beastsOn = false; });

  // ---------- 10. 存檔、重開、讀檔 ----------
  const snap = await page.evaluate(() => { const g = H.g; g.player.inv = { '木': 4, '魚': 1 }; g.save(); return { day: g.day, min: Math.floor(g.min), inv: g.player.inv, built: g.world.novaBuilt, tao: g.flags.taoJoined, fam: g.rel.ahe.fam, explored: g.world.explored.reduce((a, b) => a + b, 0), courage: g.player.courage,
    title: g.flags.title, mp: g.player.mp, weapon: g.player.weapon, armor: g.player.armor, pass: g.world.passOpen, ruin: g.world.restored.has('ruinW'), looted: !!g.flags.looted.ruinW, route: g.flags.route, well: g.world.wellFixed }; });
  await page.goto(base + '?autostart=1'); await ready(page); await page.evaluate(HELPERS);
  r = await page.evaluate(() => { const g = H.g; return { day: g.day, min: Math.floor(g.min), inv: g.player.inv, built: g.world.novaBuilt, tao: g.flags.taoJoined, taoActive: g.npcs.by.tao.active, fam: g.rel.ahe.fam, explored: g.world.explored.reduce((a, b) => a + b, 0), courage: g.player.courage, door: g.world.at(g.world.bldgs.nova.door.x, g.world.bldgs.nova.door.y) === H.D.T.DOOR,
    title: g.flags.title, mp: g.player.mp, weapon: g.player.weapon, armor: g.player.armor, pass: g.world.passOpen, ruin: g.world.restored.has('ruinW'), looted: !!g.flags.looted.ruinW, route: g.flags.route, well: g.world.wellFixed,
    rubble: g.world.pass.tiles.filter((i) => g.world.t[i] === H.D.T.RUBBLE).length, shards: g.world.bldgs.ruinW.shards.filter((i) => g.world.t[i] === H.D.T.SHARD).length }; });
  ok('重開後：日子、背包、情分、膽氣、走過的地方都在', r.day === snap.day && Math.abs(r.min - snap.min) <= 1 && JSON.stringify(Object.entries(r.inv).sort()) === JSON.stringify(Object.entries(snap.inv).sort()) && r.fam === snap.fam && r.explored === snap.explored && r.courage === snap.courage, { snap, r });
  ok('重開後：新屋與陶娘都在', r.built && r.door && r.tao && r.taoActive, r);
  ok('重開後：村長、魄力、獵刀、皮襖、山口、修好的棄屋、翻過的箱子、商路、井台都在', r.title === snap.title && r.mp === snap.mp && r.weapon === snap.weapon && r.armor === snap.armor && r.pass && r.rubble === 0 && r.ruin && r.shards === 0 && r.looted && r.route && r.well, { snap, r });
  // 第一版（地圖 v1）的存檔：南街添屋的材料、背包、人情都接得上
  r = await page.evaluate(() => {
    const g = H.g, hf = g.world.bldgs.home.front;
    const old = { v: 1, mapVer: 1, day: 3, min: 600, scene: 'out', player: { x: hf.x, y: hf.y, full: 50, sta: 60, joy: 55, inv: { '木': 5, '魚': 1 }, coins: 9, renown: 4, courage: 1 },
      rel: { ahe: { met: true, fam: 3, helped: true } }, project: { '木': 1, '石': 2, '草': 0, done: false }, flags: { teaCheap: true, tips: {}, farFirst: { north: true } }, journal: [{ d: 1, m: 400, t: '舊的見聞' }], world: { uses: {}, novaBuilt: false }, npcs: {} };
    g.load(old);
    return { nova: g.projects.nova, title: g.flags.title, inv: g.player.inv, coins: g.player.coins, hp: g.player.hp, mp: g.player.mp, weapon: g.player.weapon, pass: g.world.passOpen, fam: g.rel.ahe.fam, rice: g.world.bonus.rice, tea: g.flags.teaCheap };
  });
  ok('第一版的存檔讀得進來：南街材料、背包、人情、效果都接上，新的東西從頭開始', r.nova['木'] === 1 && r.nova['石'] === 2 && !r.nova.done && r.title === 'villager' && r.inv['木'] === 5 && r.coins === 9 && r.hp === 100 && r.mp === 0 && r.weapon === '拳' && !r.pass && r.fam === 3 && r.rice === 1 && r.tea, r);
  await page.goto(base + '?autostart=1'); await ready(page); await page.evaluate(HELPERS);
  // 地圖版本遷移：人在海裡、牆裡也會被挪到走得到的地方，背包不清空
  r = await page.evaluate(() => {
    const g = H.g, s = g.serialize();
    s.mapVer = 0; s.scene = 'out'; s.player.x = 3; s.player.y = 3; s.player.inv = { '木': 3, '鐵': 9 }; s.world.trails = [123456789];
    g.load(s);
    const a = { x: g.player.x, y: g.player.y, walk: g.world.walk(g.player.x, g.player.y), inv: g.player.inv, home: g.world.bldgs.home.front, note: g.journal.some((e) => /地圖改過/.test(e.t)) };
    const s2 = g.serialize(); s2.player.x = g.world.bldgs.tea.x + 1; s2.player.y = g.world.bldgs.tea.y + 1; g.load(s2);
    a.wallFix = g.world.walk(g.player.x, g.player.y);
    return a;
  });
  ok('舊地圖版本：海裡的人回到家門口，背包照舊', r.walk && r.x === r.home.x && r.y === r.home.y && r.inv['木'] === 3 && r.note, r);
  ok('同版本：卡在牆裡的人挪到最近能走的格子', r.wallFix);

  // ---------- 其他面板與畫面 ----------
  await page.evaluate(() => { const g = H.g; H.setTime(540); const w = g.world; H.tp(w.spots.wellSide.x, w.spots.wellSide.y + 1); g.npcs.placeAll(g.day, g.min); });
  await page.waitForTimeout(800); await shot(page, '06-village-morning');
  await page.keyboard.press('KeyM'); await page.waitForTimeout(400); await shot(page, '07-map'); await page.keyboard.press('KeyM');
  await page.keyboard.press('KeyJ'); await page.waitForTimeout(300); await shot(page, '08-journal'); await page.keyboard.press('Escape');
  await page.evaluate(() => { const g = H.g; H.setTime(1230); g.npcs.placeAll(g.day, g.min); });
  await page.waitForTimeout(600); await shot(page, '09-night');
  await page.evaluate(() => { const g = H.g; const v = g.world.areas.north; H.setTime(700); H.tp(v.x, v.y + 16); });
  await page.waitForTimeout(700); await shot(page, '10-north-ridge');
  await page.evaluate(() => { const g = H.g; const w = g.world, e = w.pier.end; H.tp(e.x, e.y - w.pier.dir.y); });
  await page.waitForTimeout(700); await shot(page, '11-pier');

  // ---------- 16. 按鍵：Esc 暫停，Enter 打開或合上 ----------
  await page.evaluate(() => { const g = H.g; g.closePanel(); g.closeMap(); H.setTime(560); const v = g.npcs.by.gui; v.inside = null; v.path = []; const s = g.world.spots.wellSide; v.x = s.x; v.y = s.y; v.destKey = 'x'; const a = H.nextTo(s.x, s.y); H.tp(a.x, a.y); });
  const title = () => page.evaluate(() => (document.getElementById('panel').classList.contains('hidden') ? '' : document.getElementById('p-title').textContent));
  await page.keyboard.press('Escape'); const k1 = await title();
  await page.keyboard.press('Escape'); const k2 = await title();
  await page.keyboard.press('Enter'); const k3 = await title();
  await page.keyboard.press('Enter'); const k4 = await title();
  await page.keyboard.press('KeyM'); const m1 = await page.evaluate(() => H.g.mapOpen); await page.keyboard.press('Enter'); const m2 = await page.evaluate(() => H.g.mapOpen);
  await page.keyboard.press('Enter'); await page.keyboard.press('Escape'); const k5 = await title();
  ok('Esc 暫停、再按 Esc 繼續', k1 === '暫停' && k2 === '', [k1, k2]);
  ok('Enter 打開身邊的對話或選單，再按 Enter 合上', k3 !== '' && k3 !== '暫停' && k4 === '', [k3, k4]);
  ok('全島圖開著時 Enter 合上', m1 && !m2, [m1, m2]);
  ok('面板開著時 Esc 先合上面板', k5 === '', k5);
  await page.evaluate(() => { const g = H.g; g.closePanel(); g.npcs.placeAll(g.day, g.min); });

  // ---------- 18. 空白鍵採集 ----------
  r = await page.evaluate(() => {
    const g = H.g, w = g.world, p = g.player;
    // 找兩棵今天還沒砍過、旁邊站得住的樹
    const trees = w.nodes.filter((n) => n.kind === 'wood' && !n.region && !w.usedOf(n, g.day) && H.nextTo(n.x, n.y)).slice(0, 2);
    const stand = (n) => { const a = H.nextTo(n.x, n.y); H.tp(a.x, a.y); p.fx = Math.sign(n.x - a.x); p.fy = Math.sign(n.y - a.y); p.sta = 100; return g.gatherTarget() === n; };
    return { ok: trees.length === 2 && stand(trees[0]), ids: trees.map((n) => n.id), wood: g.inv('木') };
  });
  await page.keyboard.press('Space'); await page.waitForTimeout(2200);
  let g1 = await page.evaluate((ids) => { const g = H.g, n = g.world.nodes.find((x) => x.id === ids[0]); return { wood: g.inv('木'), left: g.world.leftOf(n, g.day), panel: !!g.panel, action: !!g.action }; }, r.ids);
  ok('空白鍵：採身邊面對的那一處（伐木 +1，只採一回）', r.ok && g1.wood === r.wood + 1 && g1.left === 1 && !g1.panel && !g1.action, { r, g1 });
  const w0 = await page.evaluate((ids) => { const g = H.g, w = g.world, p = g.player, n = w.nodes.find((x) => x.id === ids[1]), a = H.nextTo(n.x, n.y); H.tp(a.x, a.y); p.fx = Math.sign(n.x - a.x); p.fy = Math.sign(n.y - a.y); p.sta = 100; return g.inv('木'); }, r.ids);
  await page.keyboard.down('Space'); await page.waitForTimeout(4200); await page.keyboard.up('Space'); await page.waitForTimeout(200);
  g1 = await page.evaluate((ids) => { const g = H.g, n = g.world.nodes.find((x) => x.id === ids[1]); return { wood: g.inv('木'), left: g.world.leftOf(n, g.day), panel: !!g.panel }; }, r.ids);
  ok('按住空白鍵：一回接一回採，採完就停', g1.wood === w0 + 2 && g1.left === 0 && !g1.panel, { w0, g1 });
  r = await page.evaluate(() => {
    const g = H.g, w = g.world, s = w.spots.wellSide, n = w.nodes.find((x) => x.id === 'water:well');
    const a = H.nextTo(n.x, n.y); H.tp(a.x, a.y); g.player.sta = 100;
    return { water: g.inv('水'), target: g.gatherTarget() && g.gatherTarget().kind };
  });
  await page.keyboard.press('Space'); await page.waitForTimeout(1500);
  g1 = await page.evaluate(() => ({ water: H.g.inv('水'), panel: !!H.g.panel }));
  ok('井邊按空白鍵直接汲水，不必開面板', r.target === 'water' && g1.water === r.water + 1 && !g1.panel, { r, g1 });
  r = await page.evaluate(() => {
    const g = H.g, w = g.world;
    // 找一塊四周三格內沒有採集處的空地
    for (let y = 120; y < 220; y++) for (let x = 100; x < 200; x++) {
      if (!w.walk(x, y)) continue;
      let clear = true;
      for (let dy = -1; dy <= 1 && clear; dy++) for (let dx = -1; dx <= 1 && clear; dx++) if (w.nodeOf(x + dx, y + dy) || w.bldgAtDoor(x + dx, y + dy)) clear = false;
      if (clear) { H.tp(x, y); return { at: [x, y] }; }
    }
    return null;
  });
  await page.keyboard.press('Space'); await page.waitForTimeout(200);
  g1 = await page.evaluate(() => ({ panel: H.g.panel ? H.g.panel.spec.title : '', toast: H.toasts() }));
  ok('身邊沒東西時空白鍵只提醒，不再是暫停', r && !g1.panel && /身邊沒有能採的/.test(g1.toast), g1);
  r = await page.evaluate(() => ({ keys: document.getElementById('keys').textContent, help: (H.g.openHelp(), H.panelText()) }));
  await page.evaluate(() => H.g.closePanel());
  ok('按鍵說明寫了空白鍵採集', /空白\s*採集/.test(r.keys) && /空白鍵.*採集/.test(r.help), r.keys);

  // ---------- 19. 左邊「近日要事」 ----------
  await page.evaluate(() => { try { localStorage.removeItem(H.D.FOLD_KEY); } catch (e) {} H.g.fold = { all: false }; });
  r = await page.evaluate(() => {
    const g = H.g, p = g.player, res = {}, T = () => document.getElementById('tasks').textContent;
    H.setTime(600); const hf = g.world.bldgs.home.front; H.tp(hf.x, hf.y);
    for (const id in g.rel) { g.rel[id].met = false; g.rel[id].needDay = 0; }
    g.flags.electDay = 0; p.mp = 4; p.renown = 6;
    g.renderTasks(true);
    res.empty = T();
    g.rel.ahe.met = true; g.rel.zhou.met = true; p.inv['魚'] = 0; p.inv['木'] = 5;
    g.renderTasks(true);
    const rows = [...document.querySelectorAll('#tasks [data-sec="people"] li')].map((e) => ({ t: e.textContent, ok: e.classList.contains('ok') }));
    res.rows = rows;
    p.inv['魚'] = 1; g.renderTasks(true);
    res.aheOk = [...document.querySelectorAll('#tasks [data-sec="people"] li.ok')].map((e) => e.textContent);
    g.deliver(g.npcs.by.ahe); g.renderTasks(true);
    res.after = T();
    res.board = [...document.querySelectorAll('#tasks [data-sec="board"] li')].map((e) => e.textContent);
    res.title = [...document.querySelectorAll('#tasks [data-sec="title"] li')].map((e) => e.textContent);
    res.bars = document.querySelectorAll('#tasks [data-sec="title"] .tbar').length;
    // 棄屋：走到門口看見了才列出來
    const d = g.world.bldgs.ruinW.door; res.ruinBefore = /林邊棄屋/.test(T()) || !!g.world.explored[g.world.i(d.x, d.y)];
    H.tp(d.x, d.y + 1); g.renderTasks(true); res.ruinAfter = /修繕林邊棄屋/.test(T());
    g.flags.electDay = g.day; g.renderTasks(true); res.hot = document.querySelector('#tasks [data-sec="hot"]') ? document.querySelector('#tasks [data-sec="hot"]').textContent : '';
    g.flags.electDay = 0; g.flags.electAsk = 0;
    return res;
  });
  ok('近日要事：一開始沒認識人，只寫還有幾位沒說過話', /近日要事/.test(r.empty) && /位沒說過話/.test(r.empty) && !/阿禾/.test(r.empty), r.empty);
  ok('近日要事：列出認識的人今天想要什麼、手上差多少；夠的排前面', r.rows.length >= 2 && r.rows[0].ok && /小舟.*木 ×2.*夠了/.test(r.rows[0].t) && /阿禾.*魚 ×1.*差 1/.test(r.rows[1].t) && r.aheOk.some((t) => /阿禾/.test(t)), r.rows);
  ok('近日要事：交了東西就改成「今天幫過」', /今天幫過：阿禾/.test(r.after), r.after);
  ok('近日要事：榜上的事列出材料進度，要村長的另外寫', r.board.some((t) => /南街添屋(還缺 \d+|手上夠了)木 \d\/2石 \d\/2草 \d\/2/.test(t)) && r.board.some((t) => /當上村長才能發起：修井台、開東北山口/.test(t)), r.board);
  ok('近日要事：名分寫出下一步與還差多少', r.title.some((t) => /村民 → 村長/.test(t)) && r.title.some((t) => /魄力 4\/10.*差 6/.test(t)) && r.title.some((t) => /人望 7\/10.*差 3/.test(t)) && r.bars === 2, r.title);
  ok('近日要事：棄屋走到了才列出來', !r.ruinBefore && r.ruinAfter, r);
  ok('近日要事：大夥要推村長時列在「急事」', /急事.*大夥有話想對你說/.test(r.hot), r.hot);
  await page.evaluate(() => { const g = H.g; const hf = g.world.bldgs.home.front; H.tp(hf.x, hf.y); g.renderTasks(true); });
  await page.waitForTimeout(400); await shot(page, '21-tasks');
  r = await page.evaluate(() => {
    const b = (s) => { const e = document.querySelector(s); if (!e) return null; const q = e.getBoundingClientRect(); return { l: q.left, r: q.right, t: q.top, b: q.bottom }; };
    return { tasks: b('#tasks'), bag: b('#bag'), clock: b('#clockcard'), vh: innerHeight };
  });
  const apart = (a, b) => a.r <= b.l || b.r <= a.l || a.b <= b.t || b.b <= a.t;
  ok('近日要事在左邊、時辰卡下面，不壓到背包', r.tasks.l < 40 && r.tasks.t >= r.clock.b && r.tasks.b <= r.vh && apart(r.tasks, r.bag), r);
  await page.click('#tasks [data-fold="people"]'); await page.waitForTimeout(250);
  const f1 = await page.evaluate(() => ({ ul: !!document.querySelector('#tasks [data-sec="people"] ul'), head: document.querySelector('#tasks [data-sec="people"] .t-sh').textContent, saved: JSON.parse(localStorage.getItem(H.D.FOLD_KEY) || '{}'), other: !!document.querySelector('#tasks [data-sec="board"] ul') }));
  await page.click('#tasks [data-fold="all"]'); await page.waitForTimeout(250);
  const f2 = await page.evaluate(() => ({ secs: document.querySelectorAll('#tasks .t-sec').length, head: document.querySelector('#tasks .t-head').textContent, folded: document.getElementById('tasks').classList.contains('folded') }));
  await page.click('#tasks [data-fold="all"]'); await page.click('#tasks [data-fold="people"]'); await page.waitForTimeout(250);
  const f3 = await page.evaluate(() => ({ secs: document.querySelectorAll('#tasks .t-sec').length, ul: !!document.querySelector('#tasks [data-sec="people"] ul'), focus: document.activeElement === document.body }));
  ok('點段落標題收起那一段，別段照舊，記在瀏覽器裡', !f1.ul && f1.other && /鄰里想要/.test(f1.head) && f1.saved.people === true, f1);
  ok('點「近日要事」收起整欄，再點展開', f2.secs === 0 && f2.folded && /▸/.test(f2.head) && f3.secs >= 3 && f3.ul, { f2, f3 });
  ok('點過收合鈕不留焦點（空白鍵不會又按到它）', f3.focus, f3);

  // ---------- 17. 三格存檔 ----------
  r = await page.evaluate(async () => {
    const g = H.g, G = RJ.Game, res = {};
    const wait = (ms) => new Promise((f) => setTimeout(f, ms));
    g.slot = 1; g.save(); const d1 = G.readSave(1).day;
    g.slot = 2; g.day = 9; g.save();
    res.sep = { s1: G.readSave(1).day === d1, s2: G.readSave(2).day === 9, last: G.lastSlot(), oldKey: !!localStorage.getItem(H.D.SAVE_KEY) };
    // 回到標題頁：三格、選著第二格
    g.openPause(); H.btn('存檔，回到標題頁'); await wait(50);
    const slots = [...document.querySelectorAll('#slots .slot')];
    res.title = { n: slots.length, sel: slots.findIndex((e) => e.classList.contains('sel')) + 1, text: slots.map((e) => e.textContent.slice(0, 12)) };
    // 數字鍵 3 選第三格（空的）：不能繼續，直接開始新的一天
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Digit3' })); await wait(30);
    res.third = { cont: document.getElementById('b-continue').disabled, del: document.getElementById('b-del').classList.contains('hidden') };
    document.getElementById('b-new').click(); await wait(50);
    res.newGame = { running: g.running, slot: g.slot, day: g.day, saved: !!G.readSave(3), s2: G.readSave(2).day };
    // 回標題頁刪掉第三格：要按兩次
    g.openPause(); H.btn('存檔，回到標題頁'); await wait(50);
    document.getElementById('b-del').click(); const once = !!G.readSave(3);
    document.getElementById('b-del').click(); res.del = { once, gone: !G.readSave(3), s2: !!G.readSave(2), s1: !!G.readSave(1) };
    // 選第二格繼續
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Digit2' })); await wait(30);
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Enter' })); await wait(80);
    res.cont = { running: g.running, slot: g.slot, day: g.day };
    return res;
  });
  ok('三格存檔各存各的；第一格沿用舊的存檔鍵', r.sep.s1 && r.sep.s2 && r.sep.last === 2 && r.sep.oldKey, r.sep);
  ok('標題頁列出三格，選著上次玩的那一格', r.title.n === 3 && r.title.sel === 2, r.title);
  ok('空的格子不能繼續、沒有刪除鈕，按一下就開始新的一天', r.third.cont && r.third.del && r.newGame.running && r.newGame.slot === 3 && r.newGame.day === 1 && r.newGame.saved && r.newGame.s2 === 9, r);
  ok('刪掉一格要按兩次，別的格子不受影響', r.del.once && r.del.gone && r.del.s1 && r.del.s2, r.del);
  ok('數字鍵選第二格、Enter 繼續', r.cont.running && r.cont.slot === 2 && r.cont.day === 9, r.cont);
  await page.goto(base + '?slot=1&autostart=1'); await ready(page); await page.evaluate(HELPERS);
  r = await page.evaluate(() => ({ slot: H.g.slot, day: H.g.day }));
  ok('網址 ?slot=1 讀第一格', r.slot === 1 && r.day !== 9, r);
  await page.evaluate(() => { H.g.running = false; H.g.openPause(); H.g.closePanel(); });
  await page.evaluate(() => { const g = H.g; g.running = true; g.openPause(); H.btn('存檔，回到標題頁'); });
  await page.waitForTimeout(300); await shot(page, '20-title-slots');

  // ---------- 20. 四種地勢：種子挑地勢，每一種都能好好過日子 ----------
  const typeSeeds = await page.evaluate(() => { const out = {}; for (let s = 1; Object.keys(out).length < 4; s++) { const t = RJ.WorldGen ? RJ.WorldGen.typeOf(s) : window.WorldGen.typeOf(s); if (!out[t]) out[t] = s; } return out; });
  for (const [type, seed] of Object.entries(typeSeeds)) {
    await page.goto(base + '?fresh=1&nobeasts=1&seed=' + seed); await ready(page); await page.evaluate(HELPERS);
    r = await page.evaluate(() => {
      const g = H.g, w = g.world, N = g.npcs, res = { type: g.gen.type, seed: g.gen.seed, probs: g.gen.problems };
      res.glyph = H.D.TERR[H.D.T.DEEP].ch === g.gen.geo.water;
      res.label = document.getElementById('btn-map').textContent.indexOf(g.gen.geo.mapName) === 0 && document.querySelector('#mapview h2').textContent === g.gen.geo.mapName;
      const s = RJ.Game.readSave(g.slot); res.saved = !!s && s.seed === g.gen.seed && s.mapType === g.gen.type;
      res.journal = g.journal.some((e) => e.t.indexOf(g.gen.geo.name) >= 0);
      // 遠處的採集地，從家門口走得到
      const hf = w.bldgs.home.front; res.farMiss = [];
      for (const id in w.areas) { const a = w.areas[id]; if (!a.far) continue; const n = w.nodes.find((q) => q.area === id); if (!n) { res.farMiss.push(id + '（沒有採集點）'); continue; }
        const ok = w.walk(n.x, n.y) ? w.pathPlayer(hf.x, hf.y, n.x, n.y, w.N) : w.pathNextTo(hf.x, hf.y, n.x, n.y); if (!ok) res.farMiss.push(id); }
      // 村民過一整天
      N.stuck = 0; N.cornerCuts = 0; H.setTime(360); const home = {};
      for (let m = 360; m < 1440 + 300; m++) { g.tickTime(1); if (Math.floor(g.min) === 1185 && !Object.keys(home).length) for (const v of N.list) if (v.here) home[v.id] = v.inside; }
      res.stuck = N.stuck; res.cuts = N.cornerCuts;
      res.home = Object.entries(home).every(([id, b]) => b === { ahe: 'ahe', zhou: 'fish', lu: 'wood', gui: 'tea', qing: 'herb', yun: 'inn', ge: 'ghead', hu: 'hunter', xian: 'weave' }[id]);
      return res;
    });
    const geoName = { island: '海島', plateau: '高原', river: '大江兩岸', lake: '巨湖周圍' }[type];
    ok(geoName + '（種子 ' + seed + '）：地圖生成沒有問題', r.type === type && r.seed === seed && r.probs.length === 0, r.probs);
    ok(geoName + '：大水寫成「' + { island: '海', plateau: '湖', river: '江', lake: '湖' }[type] + '」、地圖鈕叫對名字、存檔記著種子、見聞錄寫了地勢', r.glyph && r.label && r.saved && r.journal, r);
    ok(geoName + '：遠處的採集地從家門口都走得到', r.farMiss.length === 0, r.farMiss);
    ok(geoName + '：村民過一整天沒人卡住、晚上都回家', r.stuck === 0 && r.cuts === 0 && r.home, { stuck: r.stuck, cuts: r.cuts, home: r.home });
    await page.evaluate(() => { const g = H.g, v = g.world.areas.north; H.setTime(600); H.tp(v.x, v.y + 10); });
    await page.waitForTimeout(700); await shot(page, '23-' + type + '-north');
    // 全圖只框走過的那一塊；點走過的地方會走過去
    await page.evaluate(() => { const g = H.g, w = g.world, hf = w.bldgs.home.front; H.tp(hf.x, hf.y); for (const id of ['north', 'west', 'meadow', 'eastwood', 'cape']) { const a = w.areas[id]; w.explore(a.x, a.y, 14); } g.r.refreshMap(true); });
    await page.keyboard.press('KeyM'); await page.waitForTimeout(400);
    r = await page.evaluate(() => { const g = H.g, m = g.mapInfo; return { k: m.k, x0: m.x0, y0: m.y0, S: m.S, open: g.mapOpen }; });
    const tgt = await page.evaluate(() => { const g = H.g, m = g.mapInfo, a = g.world.areas.meadow, rc = document.getElementById('mapcv').getBoundingClientRect(); return { x: rc.left + (a.x - m.x0 + 0.5) * m.k, y: rc.top + (a.y - m.y0 + 0.5) * m.k }; });
    await page.mouse.click(tgt.x, tgt.y); await page.waitForTimeout(150);
    const walking = await page.evaluate(() => H.g.player.path.length > 20);
    await shot(page, '24-' + type + '-map');
    await page.keyboard.press('KeyM');
    ok(geoName + '：全圖框住走過的地方（放大過），點遠處走得過去', r.open && r.k > 0.9 && r.x0 >= 0 && r.y0 >= 0 && walking, { r, walking });
  }
  // 沒指定種子：每開一局都抓一個新種子
  r = await page.evaluate(() => { const g = H.g, a = (g.newGame(), g.gen.seed), b = (g.newGame(), g.gen.seed); return { a, b }; });
  ok('沒指定種子時，每開一局都是新的種子', r.a !== r.b && r.a >= 100000 && r.b >= 100000, r);

  // ---------- 22. 試做：禁「魚」字令 ----------
  await page.goto(base + '?fresh=1&nobeasts=1&edict=1&seed=' + SEED); await ready(page); await page.evaluate(HELPERS);
  r = await page.evaluate(() => {
    const g = H.g, N = g.npcs, p = g.player, res = {};
    res.sched = !!g.flags.edict && g.flags.edict.day === 1 && !g.flags.edict.posted && N.by.cha.active && !g.edictOn;
    g.rand = () => 0.99;   // 先不讓人說溜嘴、不讓話傳出去
    H.setTime(600); for (let m = 600; m < 662; m++) g.tickTime(1);
    res.posted = g.edictOn && N.by.cha.here && g.journal.some((e) => /告示/.test(e.t));
    g.openBoard(); res.notice = document.getElementById('p-title').textContent === '告示' && document.querySelectorAll('#p-body .qb').length >= 3 && g.flags.edict.read; g.closePanel();
    p.inv['魚'] = 3; g.updateHud(true); res.bagQb = !!document.querySelector('#bag [data-item="魚"] .qb-bottom');
    // 說話改口：阿禾想要的那樣，說出來是「尾」；寫出來的「今天想要」缺筆；交的時候兩種說法
    g.rel.ahe.met = true; g.rel.ahe.needDay = 0; g.openTalk(N.by.ahe);
    const says = [...document.querySelectorAll('#p-body .say')].map((e) => e.textContent).join('');
    res.speech = says.indexOf('魚') < 0 && says.indexOf('尾') >= 0; res.metaQb = !!document.querySelector('#p-body .meta .qb');
    res.choices = [...document.querySelectorAll('#p-btns .pbtn')].map((e) => e.textContent).filter((t) => /遞過去/.test(t)).length;
    g.closePanel();
    // 集上不收也不賣；貨郎私下收
    H.setTime(720); g.openMarket(); res.market = document.getElementById('p-btns').textContent.indexOf('魚') < 0 && /帳簿上寫不得/.test(document.getElementById('p-body').textContent); g.closePanel();
    const bt = [], st = {}; g.peddlerButtons(bt, st); const bm = bt.find((b) => /私下賣/.test(b.label)); const c0 = p.coins; if (bm) bm.act(); res.black = !!bm && p.coins === c0 + H.D.EDICT.blackPrice;
    // 小舟：集上不收了，蹲在溪邊
    H.setTime(760); res.zhou = N.by.zhou.block.talk === 'idle' && N.by.zhou.dest.spot === 'fishBank';
    return res;
  });
  ok('禁字令：開局排上，官差十點上岸、十一點貼出告示', r.sched && r.posted, r);
  ok('禁字令：榜上先看到告示，告示裡的「魚」缺筆', r.notice, r);
  ok('禁字令：寫出來的缺筆（背包、「今天想要」），說出口的改成「尾」', r.bagQb && r.metaQb && r.speech, r);
  ok('禁字令：交魚給阿禾時，可以說「尾」，也可以照舊說', r.choices === 2, r.choices);
  ok('禁字令：集上不收也不賣，只能私下賣給貨郎', r.market && r.black, r);
  ok('禁字令：小舟到了趕集的時候，蹲在溪邊發呆', r.zhou, r);
  // 小舟說溜嘴 → 旁邊的桂婆聽見 → 在茶肆傳給阿禾 → 桂婆碰上官差說了 → 官差回船前帶走小舟；你在場沒報，也被罰
  r = await page.evaluate(() => {
    const g = H.g, N = g.npcs, p = g.player, res = {}, gui = N.by.gui, ahe = N.by.ahe, cha = N.by.cha, zhou = N.by.zhou;
    const put = (v, x, y, inside) => { v.path = []; v.inside = inside || null; v.x = v.px = x; v.y = v.py = y; v.destKey = 'test'; };
    put(cha, zhou.x + 30, zhou.y + 30);
    H.tp(zhou.x + 1, zhou.y); put(gui, p.x + 2, p.y);
    g.rand = () => 0;   // 這一段讓每件可能的事都發生
    g.openTalk(zhou);
    res.slip = !!document.querySelector('#p-body .slip') && /裝作沒聽見/.test(document.getElementById('p-btns').textContent);
    const u = g.flags.rumors.find((x) => x.who === 'zhou');
    res.heard = !!u && !!u.knows.player && !!u.knows.gui && !u.reported;
    H.btn('記在心裡'); res.noted = !!u.noted; g.closePanel();
    g.updateHud(true); res.tracker = /小舟說溜了嘴/.test(document.getElementById('tasks').textContent);
    // 茶肆裡傳開
    put(gui, 0, 0, 'tea'); put(ahe, 0, 0, 'tea');
    g.edictTick(); res.spread = !!u.knows.ahe;
    // 碰上官差
    put(gui, 50, 50); put(ahe, 0, 0, 'ahe'); put(cha, 51, 50);
    g.edictTick(); res.reported = u.reported && u.toldBy === 'gui';
    const c0 = p.coins; g.min = 1049; g.tickTime(2);
    res.detained = g.flags.detained.zhou === g.day + 2 && zhou.away && N.doing(zhou) === '被帶去縣裡問話';
    res.fined = p.coins === c0 - Math.min(c0, 12) && g.flags.marked === 1;
    g.updateHud(true); res.trackerAway = /小舟被帶去縣裡/.test(document.getElementById('tasks').textContent);
    return res;
  });
  ok('禁字令：小舟說溜嘴，你可以裝作沒聽見、提醒他或記下來；旁邊的桂婆也聽見了', r.slip && r.heard && r.noted && r.tracker, r);
  ok('禁字令：桂婆在茶肆把這件事傳給阿禾', r.spread, r);
  ok('禁字令：桂婆碰上官差說了，官差回船前把小舟帶去縣裡兩天', r.reported && r.detained && r.trackerAway, r);
  ok('禁字令：你在場卻沒報，被當成知情不報，罰錢記名', r.fined, r);
  await page.waitForTimeout(300); await shot(page, '25-edict-tracker');
  // 第三日官差再來：你照舊說了那個字 → 被說出去 → 再記名就押去縣裡；你也可以報官領賞
  r = await page.evaluate(() => {
    const g = H.g, N = g.npcs, p = g.player, res = {}, cha = N.by.cha, ahe = N.by.ahe, yun = N.by.yun;
    const put = (v, x, y, inside) => { v.path = []; v.inside = inside || null; v.x = v.px = x; v.y = v.py = y; v.destKey = 'test'; };
    g.day = 3; H.setTime(760); res.chaBack = cha.here; res.zhouBack = !N.by.zhou.away;
    g.rand = () => 0.99;
    p.inv['魚'] = 2; g.rel.ahe.needDay = 0; H.tp(ahe.x + 1, ahe.y); put(cha, ahe.x + 40, ahe.y);
    g.openTalk(ahe); res.said = H.btn('照舊說');
    const u = g.flags.rumors.find((x) => x.who === 'player');
    res.hush = !!u && !!u.hush.ahe && !!u.knows.ahe;
    g.closePanel();
    // 雲客聽說了，碰上官差
    u.knows.yun = 1; put(yun, 70, 70); put(cha, 71, 70); g.rand = () => 0; g.edictTick(); res.reported = u.reported && u.toldBy === 'yun';
    // 報官領賞
    g.rand = () => 0.99;
    const v = g.newRumor('ahe'); g.openTalk(cha); const c0 = p.coins, f0 = g.rel.ahe.fam;
    res.reportBtn = H.btn('報官：阿禾'); res.reward = p.coins === c0 + H.D.EDICT.reward && v.reported && v.toldBy === 'player' && g.rel.ahe.fam === Math.max(0, f0 - 3);
    g.closePanel();
    const day0 = g.day; g.min = 1049; g.tickTime(2);
    res.jailed = g.day === day0 + 1 && g.scene === 'home' && g.flags.marked === 0 && g.journal.some((e) => /柴房/.test(e.t)) && g.flags.detained.ahe === day0 + 2;
    return res;
  });
  ok('禁字令：第三日官差再來，小舟也從縣裡回來了', r.chaBack && r.zhouBack, r);
  ok('禁字令：你照舊說了那個字，阿禾不會說出去，雲客碰上官差就說了', r.said && r.hush && r.reported, r);
  ok('禁字令：跟官差報了阿禾，得賞錢，和阿禾生分了', r.reportBtn && r.reward, r);
  ok('禁字令：記名第二次，押去縣裡關一夜，隔天早上在家醒來；阿禾也被帶走', r.jailed, r);
  // 存檔讀檔都還在；暫停面板可以撤下
  await page.evaluate(() => H.g.save());
  await page.goto(base + '?autostart=1&nobeasts=1'); await ready(page); await page.evaluate(HELPERS);
  r = await page.evaluate(() => {
    const g = H.g, res = { on: g.edictOn, rumors: (g.flags.rumors || []).length, zhou: !!(g.flags.detained && g.flags.detained.zhou), cha: g.npcs.by.cha.active };
    g.openPause(); res.off = H.btn('試做：撤下禁'); g.closePanel(); g.updateHud(true);
    res.after = !g.edictOn && !document.querySelector('#bag .qb') && !g.npcs.by.cha.active;
    g.openPause(); res.again = H.btn('試做：貼出禁'); res.sched = !!g.flags.edict && !g.flags.edict.posted; g.closePanel();
    return res;
  });
  ok('禁字令：存檔讀檔後告示、傳言、被帶走的人都還在', r.on && r.rumors >= 3 && r.zhou && r.cha, r);
  ok('禁字令：暫停面板可以撤下，也可以再排上', r.off && r.after && r.again && r.sched, r);
  // 標題頁的開關
  await page.goto(base + '?edict=0'); await page.waitForTimeout(400);
  r = await page.evaluate(() => { const b = document.getElementById('b-edict'), a = b.getAttribute('aria-pressed'); b.click(); return { a, b: b.getAttribute('aria-pressed'), text: b.textContent, saved: localStorage.getItem('xieyi.renjian.edictdemo') }; });
  ok('禁字令：標題頁有開關，按一下切換、記在瀏覽器', r.a === 'false' && r.b === 'true' && /官差/.test(r.text) && r.saved === '1', r);
  await page.evaluate(() => localStorage.setItem('xieyi.renjian.edictdemo', '0'));
  // 截圖：告示、說溜嘴
  await page.goto(base + '?fresh=1&nobeasts=1&edict=1&seed=' + SEED); await ready(page); await page.evaluate(HELPERS);
  await page.evaluate(() => { const g = H.g; H.setTime(600); for (let m = 600; m < 662; m++) g.tickTime(1); g.openBoard(); });
  await page.waitForTimeout(400); await shot(page, '26-edict-notice');
  await page.evaluate(() => { const g = H.g, z = g.npcs.by.zhou; g.closePanel(); g.rand = () => 0.99; H.setTime(760); H.tp(z.x + 1, z.y); g.openTalk(z); });
  await page.waitForTimeout(500); await shot(page, '27-edict-slip');
  await page.evaluate(() => H.g.closePanel());

  // ---------- 11. 手機 ----------
  const mob = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  await mob.addInitScript(demoOff);
  const mp = await mob.newPage(); watch(mp);
  await mp.goto(base + '?fresh=1&seed=' + SEED); await ready(mp); await mp.waitForTimeout(1000); await mp.evaluate(HELPERS);
  await shot(mp, '12-phone');
  r = await mp.evaluate(() => {
    const box = (id) => { const e = document.getElementById(id), b = e.getBoundingClientRect(), s = getComputedStyle(e); return { w: b.width, h: b.height, vis: s.display !== 'none' && s.visibility !== 'hidden', l: b.left, r: b.right, t: b.top, bt: b.bottom }; };
    const chips = [...document.querySelectorAll('#bag .chip')].map((e) => e.getBoundingClientRect().height);
    return { act: box('btn-act'), map: box('btn-map'), chips: Math.min(...chips), scrollW: document.documentElement.scrollWidth, vw: innerWidth };
  });
  ok('手機：右下角有「互動」鈕，夠大', r.act.vis && r.act.w >= 56 && r.act.h >= 56, r.act);
  ok('手機：按鈕與背包格不會太小', r.map.h >= 36 && r.chips >= 30, { map: r.map.h, chips: r.chips });
  ok('手機：頁面不會左右捲', r.scrollW <= r.vw, r);
  r = await mp.evaluate(() => {
    const box = (id) => { const e = document.getElementById(id), b = e.getBoundingClientRect(), s = getComputedStyle(e); return { w: b.width, h: b.height, vis: s.display !== 'none', l: b.left, r: b.right, t: b.top, b: b.bottom }; };
    return { gather: box('btn-gather'), act: box('btn-act'), tasks: box('tasks'), folded: document.getElementById('tasks').classList.contains('folded'), secs: document.querySelectorAll('#tasks .t-sec').length };
  });
  ok('手機：「採集」鈕在「互動」上面，夠大、不重疊', r.gather.vis && r.gather.w >= 48 && r.gather.b <= r.act.t, r);
  ok('手機：近日要事一開始收起來，只佔一小塊', r.folded && r.secs === 0 && r.tasks.h <= 48 && r.tasks.w <= 200, r.tasks);
  await mp.click('#tasks [data-fold="all"]'); await mp.waitForTimeout(900);
  r = await mp.evaluate(() => { const b = document.getElementById('tasks').getBoundingClientRect(), R = H.g.r, p = H.g.player; return { secs: document.querySelectorAll('#tasks .t-sec').length, r: b.right, b: b.bottom, vw: innerWidth, vh: innerHeight, px: R.view.ox + (p.rx + 0.5) * R.view.T }; });
  ok('手機：點一下展開近日要事，不超出螢幕', r.secs >= 3 && r.r <= r.vw && r.b <= r.vh, r);
  ok('手機：展開時畫面往右讓，人不被蓋住', r.px > r.r + 8 && r.px < r.vw - 8, r);
  await shot(mp, '22-phone-tasks');
  await mp.click('#tasks [data-fold="all"]');
  const tapM = await mp.evaluate(() => { const g = H.g, R = g.r, p = g.player; return { x: R.view.ox + (p.x + 0.5) * R.view.T, y: R.view.oy + (p.y + 3.5) * R.view.T, at: [p.x, p.y] }; });
  await mp.touchscreen.tap(tapM.x, tapM.y); await mp.waitForTimeout(1500);
  r = await mp.evaluate(() => [H.g.player.x, H.g.player.y]);
  ok('手機：點一下地面就走過去', r[0] !== tapM.at[0] || r[1] !== tapM.at[1], { from: tapM.at, to: r });
  await mp.evaluate(() => { const g = H.g; H.setTime(470); g.openTalk(g.npcs.by.gui); });
  await mp.waitForTimeout(300);
  r = await mp.evaluate(() => { const b = document.getElementById('panel').getBoundingClientRect(); return { h: b.height, vh: innerHeight, top: b.top }; });
  ok('手機：對話面板不遮住整個遊戲（不到螢幕六成三）', r.h <= r.vh * 0.63, r);
  await shot(mp, '13-phone-talk');
  await mp.evaluate(() => H.g.closePanel());
  await mp.evaluate(() => { H.g.tapTile(-1, -1, -1, -1); });
  await mob.close();
} catch (e) {
  errors.push('test crashed: ' + (e.stack || e.message));
}
ok('沒有頁面錯誤', errors.length === 0, errors.slice(0, 6));
await browser.close();
console.log(results.join('\n'));
const fails = results.filter((s) => s.startsWith('FAIL')).length;
console.log('\n' + (results.length - fails) + ' 項通過，' + fails + ' 項沒通過。截圖在 ' + out);
process.exit(fails ? 1 : 0);
