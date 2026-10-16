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
const out = process.argv[3] || path.join(root, 'shots');
fs.mkdirSync(out, { recursive: true });
const proxy = process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY } : undefined;   // 字體從 Google Fonts 來；有代理就走代理

const browser = await chromium.launch(proxy ? { proxy } : {});
const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
const page = await ctx.newPage();
const errors = [];
const watch = (pg) => { pg.on('pageerror', (e) => errors.push('pageerror: ' + e.message)); pg.on('console', (m) => { if (m.type() === 'error' && !/fonts\.g/.test(m.text())) errors.push('console: ' + m.text()); }); };
watch(page);
const results = [];
const ok = (name, cond, info) => results.push((cond ? 'PASS ' : 'FAIL ') + name + (info !== undefined ? ' ' + JSON.stringify(info) : ''));
const ready = (pg) => pg.waitForFunction(() => window.RJ && RJ.game.running, null, { timeout: 30000 });
const shot = (pg, name) => pg.screenshot({ path: path.join(out, name + '.png') });

// 頁面裡的小工具
const HELPERS = () => {
  const g = RJ.game, D = RJ.D;
  window.H = {
    g, D,
    tp(x, y) { const p = g.player; g.scene = 'out'; p.x = p.px = x; p.y = p.py = y; p.path = []; p.prog = 0; g.pending = null; g.walkTarget = null; g.camSnap = true; g.closePanel(); },
    sim(m) { for (let k = 0; k < m; k++) g.tickTime(1); },
    setTime(min) { g.min = min; g.npcs.placeAll(g.day, g.min); },
    nextTo(x, y) { const w = g.world; for (const [dx, dy] of [[0, 1], [1, 0], [-1, 0], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]) if (w.walk(x + dx, y + dy)) return { x: x + dx, y: y + dy }; return null; },
    gatherAt(node) { const a = node.kind === 'rice' ? null : H.nextTo(node.x, node.y); if (a) H.tp(a.x, a.y); else { const i = node.tiles.find((t) => g.world.walk(t % 300, (t / 300) | 0)); H.tp(i % 300, (i / 300) | 0); } g.startGather(node); if (g.action) { g.action.t = g.action.dur; g.advance(0.0001); } },
    btn(label) { if (g.panel) g.renderPanel(); const b = [...document.querySelectorAll('#p-btns .pbtn')].findIndex((e) => e.textContent.indexOf(label) >= 0); if (b < 0) return false; g.pressButton(b); return true; },
    panelText() { return document.getElementById('panel').classList.contains('hidden') ? '' : document.getElementById('panel').textContent; },
    toasts() { return document.getElementById('toasts').textContent; }
  };
};

try {
  // ---------- 開局 ----------
  await page.goto(base + '?fresh=1');
  await ready(page); await page.waitForTimeout(1200);
  await page.evaluate(HELPERS);
  await shot(page, '01-start');
  let r = await page.evaluate(() => { const g = H.g, w = g.world, p = g.player; return { W: w.W, H: w.H, walk: w.walk(p.x, p.y), problems: g.gen.problems, front: w.bldgs.home.front, at: [p.x, p.y], day: g.day, min: g.min }; });
  ok('地圖 300×300', r.W === 300 && r.H === 300, [r.W, r.H]);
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
    // 海：找一格沙岸、西邊是海
    let sx = -1, sy = -1;
    for (let y = 150; y < 250 && sx < 0; y++) for (let x = 5; x < 150; x++) { if (w.at(x, y) === T.SAND && w.at(x - 1, y) === T.SHALLOW && w.walk(x + 1, y)) { sx = x; sy = y; break; } }
    H.tp(sx, sy); await push('KeyA', 500); res.sea = g.player.x === sx;
    // 樹：西邊是樹
    let tx = -1, ty = -1;
    for (let y = 120; y < 220 && tx < 0; y++) for (let x = 40; x < 140; x++) { if (w.at(x, y) === T.TREE && w.walk(x + 1, y) && w.walk(x + 2, y)) { tx = x + 1; ty = y; break; } }
    H.tp(tx, ty); await push('KeyA', 500); res.tree = g.player.x === tx;
    // 溪：不能踩進去
    let cx = -1, cy = -1;
    for (let y = 180; y < 230 && cx < 0; y++) for (let x = 150; x < 200; x++) { if (w.at(x, y) === T.STREAM && w.walk(x - 1, y) && w.walk(x - 2, y)) { cx = x - 1; cy = y; break; } }
    H.tp(cx, cy); await push('KeyD', 500); res.stream = g.player.x === cx;
    // 牆角：斜走不能穿
    res.corner = !w.canStep(b.x - 1, b.y, 1, -1) && !w.canStep(b.x + b.w, b.y + b.h - 1, -1, 1);
    return res;
  });
  ok('牆擋得住', r.wall); ok('海走不進去', r.sea); ok('樹擋得住', r.tree); ok('溪只能走橋', r.stream); ok('斜走不穿牆角', r.corner);

  // ---------- 2. 都走得到 ----------
  r = await page.evaluate(() => {
    const g = H.g, w = g.world, hf = w.bldgs.home.front, bad = [];
    const can = (x, y) => !!w.pathPlayer(hf.x, hf.y, x, y) || (hf.x === x && hf.y === y);
    const canNext = (x, y) => !!w.pathNextTo(hf.x, hf.y, x, y);
    for (const id in w.bldgs) if (!can(w.bldgs[id].front.x, w.bldgs[id].front.y)) bad.push('門前 ' + id);
    for (const n of w.nodes) if (!(w.walk(n.x, n.y) ? can(n.x, n.y) : canNext(n.x, n.y)) && !n.tiles.some((i) => can(i % 300, (i / 300) | 0))) bad.push('採集 ' + n.id);
    for (const k in w.spots) if (!can(w.spots[k].x, w.spots[k].y)) bad.push('地點 ' + k);
    if (!canNext(w.well.x, w.well.y)) bad.push('井'); if (!canNext(w.board.x, w.board.y)) bad.push('榜');
    for (const s of w.market.stalls) if (!canNext(s.x, s.y)) bad.push('攤');
    let bridges = 0; for (let i = 0; i < w.N; i++) if (w.t[i] === H.D.T.BRIDGE) { bridges++; if (!can(i % 300, (i / 300) | 0)) bad.push('橋 ' + (i % 300) + ',' + ((i / 300) | 0)); }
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
      if (Math.floor(g.min) === 570 && g.day === 1) for (const v of N.list) if (v.active) { const d = v.dest; at9[v.id] = v.inside ? 'in:' + v.inside : (d && !d.inside ? Math.max(Math.abs(v.x - d.x), Math.abs(v.y - d.y)) : 'walk'); }
      if (Math.floor(g.min) === 1185 && g.day === 1) for (const v of N.list) if (v.active) at19[v.id] = v.inside;
    }
    const moved = N.list.filter((v) => v.active).map((v) => v.inside || v.x + ',' + v.y).some((s, k) => s !== pos0[k]);
    return { at9, at19, stuck: N.stuck, cuts: N.cornerCuts, steps: N.steps, road: N.roadSteps, day: g.day, moved };
  });
  ok('九點半：村民都在工作的地方（兩格內）或該在的屋裡', Object.values(r.at9).every((v) => typeof v === 'string' ? v.indexOf('in:') === 0 : v <= 2), r.at9);
  ok('晚上七點多：大家都回家了', Object.entries(r.at19).every(([id, b]) => b === { ahe: 'ahe', zhou: 'fish', lu: 'wood', gui: 'tea', qing: 'herb', yun: 'inn' }[id]), r.at19);
  ok('沒有人找不到路', r.stuck === 0, r.stuck);
  ok('沒有人斜穿牆角', r.cuts === 0, r.cuts);
  ok('村民多半走在小徑與橋上', r.steps > 300 && r.road / r.steps > 0.6, { steps: r.steps, road: r.road, k: +(r.road / r.steps).toFixed(2) });
  ok('不靠玩家輸入，作息照常推進', r.moved && r.day === 2);

  // 草地被踩多了，留下小徑
  r = await page.evaluate(() => {
    const g = H.g, w = g.world, T = H.D.T; let i = -1;
    for (let k = 200 * 300 + 100; k < w.N; k++) if (w.t[k] === T.GRASS && w.foot[k] === 0) { i = k; break; }
    const x = i % 300, y = (i / 300) | 0;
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
    for (const k in w.spots) if (!w.pathNPC(hf.x, hf.y, w.spots[k].x, w.spots[k].y) && !(hf.x === w.spots[k].x && hf.y === w.spots[k].y)) bad.push(k);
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

  // ---------- 10. 存檔、重開、讀檔 ----------
  const snap = await page.evaluate(() => { const g = H.g; g.player.inv = { '木': 4, '魚': 1 }; g.save(); return { day: g.day, min: Math.floor(g.min), inv: g.player.inv, built: g.world.novaBuilt, tao: g.flags.taoJoined, fam: g.rel.ahe.fam, explored: g.world.explored.reduce((a, b) => a + b, 0), courage: g.player.courage }; });
  await page.goto(base + '?autostart=1'); await ready(page); await page.evaluate(HELPERS);
  r = await page.evaluate(() => { const g = H.g; return { day: g.day, min: Math.floor(g.min), inv: g.player.inv, built: g.world.novaBuilt, tao: g.flags.taoJoined, taoActive: g.npcs.by.tao.active, fam: g.rel.ahe.fam, explored: g.world.explored.reduce((a, b) => a + b, 0), courage: g.player.courage, door: g.world.at(g.world.bldgs.nova.door.x, g.world.bldgs.nova.door.y) === H.D.T.DOOR }; });
  ok('重開後：日子、背包、情分、膽氣、走過的地方都在', r.day === snap.day && Math.abs(r.min - snap.min) <= 1 && JSON.stringify(Object.entries(r.inv).sort()) === JSON.stringify(Object.entries(snap.inv).sort()) && r.fam === snap.fam && r.explored === snap.explored && r.courage === snap.courage, { snap, r });
  ok('重開後：新屋與陶娘都在', r.built && r.door && r.tao && r.taoActive, r);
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

  // ---------- 11. 手機 ----------
  const mob = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  const mp = await mob.newPage(); watch(mp);
  await mp.goto(base + '?fresh=1'); await ready(mp); await mp.waitForTimeout(1000); await mp.evaluate(HELPERS);
  await shot(mp, '12-phone');
  r = await mp.evaluate(() => {
    const box = (id) => { const e = document.getElementById(id), b = e.getBoundingClientRect(), s = getComputedStyle(e); return { w: b.width, h: b.height, vis: s.display !== 'none' && s.visibility !== 'hidden', l: b.left, r: b.right, t: b.top, bt: b.bottom }; };
    const chips = [...document.querySelectorAll('#bag .chip')].map((e) => e.getBoundingClientRect().height);
    return { act: box('btn-act'), map: box('btn-map'), chips: Math.min(...chips), scrollW: document.documentElement.scrollWidth, vw: innerWidth };
  });
  ok('手機：右下角有「互動」鈕，夠大', r.act.vis && r.act.w >= 56 && r.act.h >= 56, r.act);
  ok('手機：按鈕與背包格不會太小', r.map.h >= 36 && r.chips >= 30, { map: r.map.h, chips: r.chips });
  ok('手機：頁面不會左右捲', r.scrollW <= r.vw, r);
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
