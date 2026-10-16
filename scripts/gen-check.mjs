// 地圖檢查：在 Node 裡跑一次島的生成，檢查屋舍、門前、採集點、村民地點都走得到，並輸出一張俯瞰圖。
// 用法：node scripts/gen-check.mjs [輸出的 png 路徑]
import fs from 'node:fs';
import vm from 'node:vm';
import zlib from 'node:zlib';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ctx = vm.createContext({ console, Math, Uint8Array, Uint16Array, Int16Array, Int32Array, Uint32Array, Float32Array, Float64Array, Set, Map, Array, Object, JSON });
for (const f of ['src/util.js', 'src/data.js', 'src/worldgen.js', 'src/world.js']) vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), ctx, { filename: f });
const { WorldGen, World, D, U } = ctx;

const t0 = Date.now();
const g = WorldGen.generate();
const ms = Date.now() - t0;
const T = D.T, W = g.W, H = g.H;
const count = {};
for (let i = 0; i < W * H; i++) { const k = D.TERR[g.t[i]].key; count[k] = (count[k] || 0) + 1; }
const landN = g.land.reduce((a, b) => a + b, 0);
console.log('生成耗時', ms, 'ms；陸地', landN, '格（', (landN / (W * H) * 100).toFixed(1), '%）');
console.log('地形', JSON.stringify(count));
console.log('採集點', g.nodes.length, '處：', Object.entries(g.nodes.reduce((m, n) => { const k = (n.area || '井') + (n.far ? '(遠)' : ''); m[k] = (m[k] || 0) + 1; return m; }, {})).map(([k, v]) => k + '×' + v).join('、'));
console.log('地點', Object.keys(g.spots).length, '處');

const problems = g.problems.slice();
// 再從玩家家門口用村民的尋路走到每一個地點，確認不會卡住
const w = new World(g);
const hf = g.bldgs.home.front;
// 蘆灣村的地點從它自己的井邊走；村子這邊的從家門口走
const vr = g.pass.root, inV = (s) => g.inValley[s.y * W + s.x];
for (const k in g.spots) {
  const s = g.spots[k]; if (!s) continue;
  const from = inV(s) ? vr : hf;
  if (!w.pathNPC(from.x, from.y, s.x, s.y) && !(from.x === s.x && from.y === s.y)) problems.push('村民走不到 ' + k);
  if (inV(s) && w.pathPlayer(hf.x, hf.y, s.x, s.y)) problems.push('山口還沒開就走得進蘆灣：' + k);
}
// 新屋落成、山口打通、棄屋修好後，地點都走得到（從家門口就到得了蘆灣）
w.buildNova(); w.openPass(); for (const id of ['ruinW', 'ruinN', 'ruinS']) w.restoreRuin(id);
for (const k in g.spots) { const s = g.spots[k]; if (s && !w.pathNPC(hf.x, hf.y, s.x, s.y) && !(hf.x === s.x && hf.y === s.y)) problems.push('建設之後走不到 ' + k); }
for (const id of ['ruinW', 'ruinN', 'ruinS']) { const f = g.bldgs[id].front; if (!w.pathPlayer(hf.x, hf.y, f.x, f.y)) problems.push('棄屋走不到 ' + id); }
console.log('野獸棲地', Object.entries(g.habitats).map(([k, v]) => k + v.length).join('、'), '；山口坍石', g.pass.tiles.length, '格');
// 屋子不在海裡、門外能走
for (const id in g.bldgs) {
  const b = g.bldgs[id];
  for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) if (!g.land[y * W + x]) problems.push(id + ' 有一格在海裡');
  if (!w.walk(b.front.x, b.front.y)) problems.push(id + ' 門外不能走');
}
// 島形不是方塊也不是圓盤：看海岸線長度與面積的比
let coast = 0;
for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const i = y * W + x; if (g.land[i] && (!g.land[i - 1] || !g.land[i + 1] || !g.land[i - W] || !g.land[i + W])) coast++; }
const circle = 2 * Math.sqrt(Math.PI * landN);
console.log('海岸線', coast, '格；同面積圓周約', Math.round(circle), '格；比值', (coast / circle).toFixed(2));
if (coast / circle < 1.15) problems.push('海岸太平整');
const bridges = count.BRIDGE || 0;
if (bridges < 2) problems.push('橋太少');

console.log(problems.length ? '問題：\n- ' + problems.join('\n- ') : '檢查通過：沒有問題');

// ---------- 俯瞰圖 ----------
const out = process.argv[2];
if (out) {
  const S = 3, iw = W * S, ih = H * S, px = Buffer.alloc((iw * 3 + 1) * ih);
  const col = (k) => ({ DEEP: [70, 110, 120], SHALLOW: [120, 160, 160], SAND: [226, 208, 160], GRASS: [214, 214, 170], DIRT: [205, 180, 135], PATH: [176, 136, 86], TRAIL: [196, 168, 120], FIELD: [196, 196, 90],
    STREAM: [80, 140, 160], BRIDGE: [140, 90, 50], TREE: [110, 150, 90], FOREST: [70, 110, 60], BAMBOO: [120, 170, 90], ROCK: [140, 136, 126], MOUNTAIN: [96, 90, 86], WALL: [90, 60, 40], DOOR: [190, 40, 30],
    BODY: [170, 140, 110], FLOWER: [220, 160, 160], PLOT: [230, 120, 60], WELL: [40, 80, 140], BOARD: [120, 60, 30], STALL: [150, 100, 60], GRAVEL: [180, 176, 166], HERB: [40, 120, 40], PIER: [140, 90, 50], SPRING: [40, 100, 160], SHARD: [200, 120, 200], RUBBLE: [255, 0, 255] }[k] || [255, 0, 255]);
  for (let y = 0; y < ih; y++) {
    px[y * (iw * 3 + 1)] = 0;
    for (let x = 0; x < iw; x++) {
      const i = ((y / S) | 0) * W + ((x / S) | 0);
      let c = col(D.TERR[g.t[i]].key);
      if (g.nodeAt[i] >= 0) c = [200, 30, 30];
      const o = y * (iw * 3 + 1) + 1 + x * 3; px[o] = c[0]; px[o + 1] = c[1]; px[o + 2] = c[2];
    }
  }
  for (const k in g.spots) { const s = g.spots[k]; if (!s) continue; for (let dy = 0; dy < S; dy++) for (let dx = 0; dx < S; dx++) { const o = (s.y * S + dy) * (iw * 3 + 1) + 1 + (s.x * S + dx) * 3; px[o] = 255; px[o + 1] = 230; px[o + 2] = 0; } }
  const crcT = new Uint32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = (b) => { let c = 0xffffffff; for (const v of b) c = crcT[(c ^ v) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (type, data) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([len, td, c]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(iw, 0); ihdr.writeUInt32BE(ih, 4); ihdr[8] = 8; ihdr[9] = 2;
  fs.writeFileSync(out, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(px)), chunk('IEND', Buffer.alloc(0))]));
  console.log('俯瞰圖：', out);
}
process.exit(problems.length ? 1 : 0);
