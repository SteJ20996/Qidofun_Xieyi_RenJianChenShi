// 地圖檢查：在 Node 裡用一批種子生成地圖（四種地勢都有），檢查屋舍、門前、採集點、村民地點都走得到，
// 山谷在山口打通前走不進去；每種地勢輸出一張俯瞰圖。
// 用法：node scripts/gen-check.mjs [俯瞰圖資料夾] [每種地勢幾個種子，預設 6] [另外指定的種子…]
// 腳本直接在 Node 的主環境跑 src/ 裡的檔案（不用 vm 沙盒：沙盒裡每次讀全域都很慢）。
import fs from 'node:fs';
import vm from 'node:vm';
import zlib from 'node:zlib';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
for (const f of ['src/util.js', 'src/data.js', 'src/worldgen.js', 'src/world.js']) vm.runInThisContext(fs.readFileSync(path.join(root, f), 'utf8'), { filename: f });
const { WorldGen, World, D } = globalThis;

const outDir = process.argv[2] && !/^\d+$/.test(process.argv[2]) ? process.argv[2] : null;
const args = process.argv.slice(outDir ? 3 : 2).map(Number).filter((n) => n >= 0);
const perType = args.length ? args[0] : 6, extra = args.slice(1);
// 種子：從 1 往上數，每種地勢各取 perType 個，再加上舊存檔用的 1016 與指定的種子
const seeds = [WorldGen.LEGACY_SEED].concat(extra), got = {};
for (const t of WorldGen.TYPES) got[t] = 0;
for (let s = 1; Object.values(got).some((n) => n < perType); s++) { const t = WorldGen.typeOf(s); if (got[t] < perType) { got[t]++; seeds.push(s); } }

const W = D.W, H = D.H, T = D.T;
let bad = 0, slow = 0, total = 0;
const drawn = {};
for (const seed of seeds) {
  const t0 = Date.now(), g = WorldGen.generate(seed), ms = Date.now() - t0;
  total += ms; if (ms > 4000) slow++;
  const problems = g.problems.slice();
  const w = new World(g), hf = g.bldgs.home.front, vr = g.pass.root, inV = (s) => g.inValley[s.y * W + s.x];
  for (const k in g.spots) {
    const s = g.spots[k]; if (!s) continue;
    const from = inV(s) ? vr : hf;
    if (!w.pathNPC(from.x, from.y, s.x, s.y) && !(from.x === s.x && from.y === s.y)) problems.push('村民走不到 ' + k);
    if (inV(s) && w.pathPlayer(hf.x, hf.y, s.x, s.y)) problems.push('山口還沒開就走得進蘆灣：' + k);
  }
  // 新屋落成、山口打通、棄屋修好後，地點都走得到（從家門口就到得了蘆灣）
  w.buildNova(); w.openPass(); for (const id of ['ruinW', 'ruinN', 'ruinS']) w.restoreRuin(id);
  for (const k in g.spots) { const s = g.spots[k]; if (s && !w.pathNPC(hf.x, hf.y, s.x, s.y) && !(hf.x === s.x && hf.y === s.y)) problems.push('建設之後走不到 ' + k); }
  for (const id in g.bldgs) {
    const b = g.bldgs[id];
    for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) if (!g.land[y * W + x]) problems.push(id + ' 有一格在水裡');
    if (!w.walk(b.front.x, b.front.y)) problems.push(id + ' 門外不能走');
  }
  const count = {}; for (let i = 0; i < W * H; i++) { const k = D.TERR[g.t[i]].key; count[k] = (count[k] || 0) + 1; }
  if ((count.BRIDGE || 0) < 2) problems.push('橋太少');
  let reachN = 0; for (let i = 0; i < W * H; i++) reachN += g.reachMain[i];
  const landN = g.land.reduce((a, b) => a + b, 0);
  if (reachN < 60000) problems.push('走得到的地方太小（' + reachN + ' 格）');
  console.log(String(seed).padStart(7), g.geo.name.padEnd(4, '　'), '第' + (g.attempt + 1) + '組', String(ms).padStart(5) + 'ms', '村心', g.vc.x + ',' + g.vc.y,
    '陸地', (landN / (W * H) * 100).toFixed(0) + '%', '走得到', (reachN / (W * H) * 100).toFixed(0) + '%', '溪', g.streams.length, '橋', count.BRIDGE || 0, '崖', count.CLIFF || 0, '坡', count.RAMP || 0,
    problems.length ? '問題：' + problems.slice(0, 5).join('｜') : '通過');
  if (problems.length) bad++;
  if (outDir && !drawn[g.type]) { drawn[g.type] = true; png(g, path.join(outDir, 'map-' + g.type + '-' + seed + '.png')); }
}
console.log('\n' + seeds.length + ' 個種子，平均 ' + Math.round(total / seeds.length) + ' ms；' + (bad ? bad + ' 個有問題' : '全部通過') + (slow ? '；' + slow + ' 個超過四秒' : ''));
process.exit(bad ? 1 : 0);

// ---------- 俯瞰圖：一格一像素，走得到的地方亮一點 ----------
function png(g, file) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const iw = W, ih = H, px = Buffer.alloc((iw * 3 + 1) * ih);
  const C = { DEEP: [70, 110, 120], SHALLOW: [120, 160, 160], SAND: [226, 208, 160], GRASS: [214, 214, 170], DIRT: [205, 180, 135], PATH: [150, 100, 50], TRAIL: [176, 136, 86], FIELD: [196, 196, 90],
    STREAM: [80, 140, 160], BRIDGE: [140, 90, 50], TREE: [120, 160, 96], FOREST: [70, 110, 60], BAMBOO: [120, 170, 90], ROCK: [150, 146, 136], MOUNTAIN: [96, 90, 86], WALL: [90, 60, 40], DOOR: [190, 40, 30],
    BODY: [170, 140, 110], FLOWER: [220, 170, 160], PLOT: [230, 120, 60], WELL: [40, 80, 140], BOARD: [120, 60, 30], STALL: [150, 100, 60], GRAVEL: [186, 182, 170], HERB: [40, 120, 40], PIER: [140, 90, 50],
    SPRING: [40, 100, 160], SHARD: [200, 120, 200], RUBBLE: [255, 0, 255], CLIFF: [110, 84, 64], RAMP: [210, 170, 110] };
  for (let y = 0; y < ih; y++) {
    px[y * (iw * 3 + 1)] = 0;
    for (let x = 0; x < iw; x++) {
      const i = y * W + x; let c = C[D.TERR[g.t[i]].key] || [255, 0, 255];
      if (g.land[i] && !g.reach[i] && D.TERR[g.t[i]].walk) c = c.map((v) => Math.round(v * 0.82));   // 走不到的陸地暗一點
      if (g.nodeAt[i] >= 0) c = [210, 30, 30];
      const o = y * (iw * 3 + 1) + 1 + x * 3; px[o] = c[0]; px[o + 1] = c[1]; px[o + 2] = c[2];
    }
  }
  for (const k in g.spots) { const s = g.spots[k]; if (!s) continue; const o = s.y * (iw * 3 + 1) + 1 + s.x * 3; px[o] = 255; px[o + 1] = 230; px[o + 2] = 0; }
  const crcT = new Uint32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = (b) => { let c = 0xffffffff; for (const v of b) c = crcT[(c ^ v) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (type, data) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([len, td, c]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(iw, 0); ihdr.writeUInt32BE(ih, 4); ihdr[8] = 8; ihdr[9] = 2;
  fs.writeFileSync(file, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(px)), chunk('IEND', Buffer.alloc(0))]));
  console.log('　　俯瞰圖：', file);
}
