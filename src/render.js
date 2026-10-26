// render.js —— 水墨畫面：宣紙、淡彩、滲墨的字、曲曲的小徑、晨昏夜雨；屋內；小地圖與全圖（海島叫全島圖）
(function (root) {
  'use strict';
  const U = root.U, D = root.D, K = D.T, TERR = D.TERR;   // K：地形代號（T 留給格子大小）
  const FONT = '"LXGW WenKai TC", "BiauKai", "DFKai-SB", "標楷體", "Kaiti TC", "STKaiti", "KaiTi", "Noto Serif TC", "Noto Serif CJK TC", "PingFang TC", "Microsoft JhengHei", serif';
  const INK = '#1c1a17', INK2 = '#51473b', RED = '#b4392a', PAPER = '#efe5cf';
  const BODY_INK = { home: '#7a4a2a', ahe: '#5a5a2a', tea: '#3f6a40', herb: '#2f6450', wood: '#6a4425', inn: '#3e4b6e', fish: '#2c5866', nova: '#8a4a2a',
    ruinW: '#7a6a5a', ruinN: '#7a6a5a', ruinS: '#7a6a5a', ghead: '#5a4a2a', hunter: '#2f4a3a', weave: '#7a3a5a' };
  // 全圖的顏色
  const MAPC = {
    DEEP: [128, 160, 160], SHALLOW: [160, 188, 182], SAND: [232, 216, 172], GRASS: [226, 220, 186], DIRT: [216, 196, 156], PATH: [190, 154, 104], TRAIL: [204, 176, 128],
    FIELD: [212, 206, 130], STREAM: [110, 156, 164], BRIDGE: [150, 104, 64], TREE: [160, 180, 128], FOREST: [118, 146, 98], BAMBOO: [150, 186, 120], ROCK: [168, 162, 150],
    MOUNTAIN: [128, 122, 116], WALL: [104, 76, 56], DOOR: [170, 60, 44], BODY: [150, 120, 92], FLOWER: [226, 200, 186], PLOT: [214, 170, 120], WELL: [60, 100, 120],
    BOARD: [120, 80, 50], STALL: [170, 120, 80], GRAVEL: [196, 190, 176], HERB: [110, 150, 80], PIER: [150, 104, 64], SPRING: [70, 120, 150],
    SHARD: [150, 130, 108], RUBBLE: [120, 108, 96], CLIFF: [128, 104, 84], RAMP: [204, 180, 136]
  };

  class Renderer {
    constructor(cv, mini, world) {
      this.cv = cv; this.ctx = cv.getContext('2d');
      this.mini = mini; this.mctx = mini.getContext('2d');
      this.world = world || null;   // 還沒開局時沒有世界；開局、讀檔時用 setWorld 換上
      this.atlas = new Map();
      this.qb = false; this.cutCache = new Map();   // 試做：禁字令貼出來以後，被禁的字寫出來要缺筆
      this.paper = this.makePaper(); this.pattern = null;
      this.night = document.createElement('canvas');
      this.camX = 0; this.camY = 0; this.camInit = false; this.shift = 0; this.shiftX = 0;
      this.view = { ox: 0, oy: 0, T: 32 };
      this.buildWash(); this.buildMap();
      this.resize();
      window.addEventListener('resize', () => this.resize());
      if (document.fonts) {
        document.fonts.load('32px "LXGW WenKai TC"', '人間').then(() => { this.atlas.clear(); this.cutCache.clear(); }).catch(() => {});
        document.fonts.addEventListener && document.fonts.addEventListener('loadingdone', () => { this.atlas.clear(); this.cutCache.clear(); });
      }
    }
    resize() {
      this.dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.w = window.innerWidth; this.h = window.innerHeight;
      this.T = Math.min(this.w, this.h) < 640 ? 28 : 32;
      for (const c of [this.cv, this.night]) { c.width = Math.floor(this.w * this.dpr); c.height = Math.floor(this.h * this.dpr); }
      this.cv.style.width = this.w + 'px'; this.cv.style.height = this.h + 'px';
    }
    makePaper() {
      const S = 512, c = document.createElement('canvas'); c.width = c.height = S;
      const x = c.getContext('2d'); x.fillStyle = PAPER; x.fillRect(0, 0, S, S);
      const img = x.getImageData(0, 0, S, S), d = img.data, rnd = U.mulberry32(7);
      for (let i = 0; i < d.length; i += 4) { const n = (rnd() - 0.5) * 12; d[i] += n; d[i + 1] += n; d[i + 2] += n * 0.8; }
      x.putImageData(img, 0, 0);
      x.strokeStyle = 'rgba(120, 95, 60, 0.07)'; x.lineWidth = 1;
      for (let i = 0; i < 150; i++) {
        const ax = rnd() * S, ay = rnd() * S, a = rnd() * Math.PI * 2, l = 10 + rnd() * 40;
        x.beginPath(); x.moveTo(ax, ay); x.quadraticCurveTo(ax + Math.cos(a + 0.5) * l * 0.5, ay + Math.sin(a + 0.5) * l * 0.5, ax + Math.cos(a) * l, ay + Math.sin(a) * l); x.stroke();
      }
      return c;
    }
    // 字形快取：每個字、每種顏色畫一次（帶一層淡淡的滲墨），之後只貼圖
    glyph(ch, color, cut) {
      const key = ch + '|' + color + (cut ? '|' + cut : '');
      let c = this.atlas.get(key);
      if (c) return c;
      const S = 112; c = document.createElement('canvas'); c.width = c.height = S;
      const x = c.getContext('2d');
      x.font = Math.round(S * 0.72) + 'px ' + FONT; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = color;
      if ('filter' in x) { x.filter = 'blur(2.5px)'; x.globalAlpha = 0.3; x.fillText(ch, S / 2, S / 2 + 4); x.filter = 'none'; }
      x.globalAlpha = 1; x.fillText(ch, S / 2, S / 2 + 4);
      if (cut) this.cutGlyph(x, S / 2, S / 2 + 4, S * 0.72, cut);
      this.atlas.set(key, c);
      return c;
    }
    drawGlyph(ch, color, px, py, size, rot, alpha) {
      const ctx = this.ctx, s = this.dpr;
      if (rot) { const c = Math.cos(rot), sn = Math.sin(rot); ctx.setTransform(s * c, s * sn, -s * sn, s * c, px * s, py * s); }
      else ctx.setTransform(s, 0, 0, s, px * s, py * s);
      if (alpha !== undefined && alpha < 1) ctx.globalAlpha = alpha;
      ctx.drawImage(this.glyph(ch, color, this.qb && D.EDICT.quebi[ch]), -size * 0.65, -size * 0.65, size * 1.3, size * 1.3);
      ctx.globalAlpha = 1;
      ctx.setTransform(s, 0, 0, s, 0, 0);
    }
    halo(px, py, r, a) {
      const ctx = this.ctx, g = ctx.createRadialGradient(px, py, r * 0.25, px, py, r);
      g.addColorStop(0, 'rgba(246,238,220,' + a + ')'); g.addColorStop(0.65, 'rgba(246,238,220,' + a * 0.7 + ')'); g.addColorStop(1, 'rgba(246,238,220,0)');
      ctx.fillStyle = g; ctx.fillRect(px - r, py - r, r * 2, r * 2);
    }
    // 缺筆：把字的某一塊擦掉（魚擦底下四點，漁只擦右下）。cx、cy 是字的中心，fs 是字的大小
    cutGlyph(x, cx, cy, fs, kind) {
      x.save(); x.globalCompositeOperation = 'destination-out';
      const y0 = cy + fs * 0.27, x0 = kind === 'right' ? cx - fs * 0.05 : cx - fs * 0.6;
      x.fillRect(x0, y0, cx + fs * 0.6 - x0, fs * 0.32);
      x.restore();
    }
    // 一行字裡有被禁的字：先寫在小畫布上，把那幾個字擦掉一筆，再貼上來
    cutText(ctx, text, px, py, size, font, fill, stroke, lw) {
      const key = text + '|' + font + '|' + fill + '|' + stroke + '|' + lw;
      let c = this.cutCache.get(key);
      if (!c) {
        const r = this.dpr || 1, cv = document.createElement('canvas'), x = cv.getContext('2d');
        x.font = font; const w = Math.ceil(x.measureText(text).width) + 10, h = Math.ceil(size * 1.7);
        cv.width = Math.ceil(w * r); cv.height = Math.ceil(h * r); x.scale(r, r);
        x.font = font; x.textAlign = 'left'; x.textBaseline = 'middle'; x.lineJoin = 'round';
        if (stroke) { x.lineWidth = lw; x.strokeStyle = stroke; x.strokeText(text, 5, h / 2); }
        x.fillStyle = fill; x.fillText(text, 5, h / 2);
        for (let k = 0; k < text.length; k++) { const kind = D.EDICT.quebi[text[k]]; if (!kind) continue; const a = x.measureText(text.slice(0, k)).width, cw = x.measureText(text[k]).width; this.cutGlyph(x, 5 + a + cw / 2, h / 2, size, kind); }
        c = { cv, w, h }; this.cutCache.set(key, c);
      }
      ctx.drawImage(c.cv, px - c.w / 2, py - c.h / 2, c.w, c.h);
    }
    hasBanned(text) { return this.qb && /[魚漁]/.test(text); }
    label(text, px, py, size, color, weight) {
      const ctx = this.ctx;
      if (this.hasBanned(text)) return this.cutText(ctx, text, px, py, size, (weight || '') + ' ' + size + 'px ' + FONT, color || INK2, 'rgba(244,236,218,0.92)', 3.5);
      ctx.font = (weight || '') + ' ' + size + 'px ' + FONT; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.lineWidth = 3.5; ctx.strokeStyle = 'rgba(244,236,218,0.92)'; ctx.lineJoin = 'round'; ctx.strokeText(text, px, py);
      ctx.fillStyle = color || INK2; ctx.fillText(text, px, py);
    }

    // 換一個世界（新開局、讀檔）：地圖大小固定，只重畫內容
    setWorld(world) { this.world = world; this.camInit = false; }   // 開局、讀檔接著會整張重畫
    // ---------- 淡彩底：一格一像素，放大時平滑內插，就像水彩暈開 ----------
    buildWash() {
      const W = D.W, H = D.H;
      this.wash = document.createElement('canvas'); this.wash.width = W; this.wash.height = H;
      this.wctx = this.wash.getContext('2d');
      this.wimg = this.wctx.createImageData(W, H);
      if (!this.world) return;
      for (let i = 0; i < W * H; i++) this.washPixel(i);
      this.wctx.putImageData(this.wimg, 0, 0);
    }
    washPixel(i) {
      const c = TERR[this.world.t[i]].wash, d = this.wimg.data, o = i * 4;
      if (c) { d[o] = c[0]; d[o + 1] = c[1]; d[o + 2] = c[2]; d[o + 3] = Math.round(c[3] * 255); } else { d[o] = 239; d[o + 1] = 229; d[o + 2] = 207; d[o + 3] = 0; }
    }
    // ---------- 全圖：走過的地方才上色 ----------
    buildMap() {
      const W = D.W, H = D.H;
      this.mapc = document.createElement('canvas'); this.mapc.width = W; this.mapc.height = H;
      this.mapx = this.mapc.getContext('2d'); this.mimg = this.mapx.createImageData(W, H);
      if (!this.world) return;
      for (let i = 0; i < W * H; i++) this.mapPixel(i);
      this.mapx.putImageData(this.mimg, 0, 0);
    }
    mapPixel(i) {
      const w = this.world, d = this.mimg.data, o = i * 4;
      if (!w.explored[i]) {   // 沒走過：只看得出水岸、溪、山與崖的輪廓（這一帶人人都知道），細節空白
        const k = w.t[i], n = (U.hash2(i, 3, 5) & 15) - 8, W = w.W;
        let c;
        if (k === K.DEEP) c = [204, 210, 198]; else if (k === K.SHALLOW) c = [192, 204, 194];
        else if (k === K.STREAM || k === K.SPRING) c = [168, 190, 188];
        else if (k === K.MOUNTAIN) c = [216, 206, 186]; else if (k === K.CLIFF) c = [204, 190, 168];
        else { const sea = (j) => { const q = w.t[j]; return q === K.DEEP || q === K.SHALLOW; }; c = (sea(i - 1) || sea(i + 1) || sea(i - W) || sea(i + W)) ? [150, 138, 116] : [234, 224, 200]; }
        d[o] = c[0] + n * 0.4; d[o + 1] = c[1] + n * 0.4; d[o + 2] = c[2] + n * 0.3; d[o + 3] = 255; return;
      }
      const c = MAPC[TERR[w.t[i]].key] || [255, 0, 255]; d[o] = c[0]; d[o + 1] = c[1]; d[o + 2] = c[2]; d[o + 3] = 255;
    }
    // 地圖有變（踩出小徑、走過新的地方）：只把改到的那一塊貼回去，八百見方整張貼太費
    refreshMap(all) {
      const w = this.world; if (!w) return;
      if (all) { for (let i = 0; i < w.N; i++) { this.mapPixel(i); this.washPixel(i); } w.exploreDirty.length = 0; w.changed.length = 0; this.wctx.putImageData(this.wimg, 0, 0); this.mapx.putImageData(this.mimg, 0, 0); return; }
      const box = (list) => { let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1; for (const i of list) { const x = i % w.W, y = (i / w.W) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } return [x0, y0, x1 - x0 + 1, y1 - y0 + 1]; };
      if (w.changed.length) {
        for (const i of w.changed) { this.washPixel(i); this.mapPixel(i); }
        const b = box(w.changed); w.changed.length = 0;
        this.wctx.putImageData(this.wimg, 0, 0, b[0], b[1], b[2], b[3]); this.mapx.putImageData(this.mimg, 0, 0, b[0], b[1], b[2], b[3]);
      }
      if (w.exploreDirty.length) {
        for (const i of w.exploreDirty) this.mapPixel(i);
        const b = box(w.exploreDirty); w.exploreDirty.length = 0;
        this.mapx.putImageData(this.mimg, 0, 0, b[0], b[1], b[2], b[3]);
      }
    }

    draw(g, dt, now) {
      this.qb = !!g.edictOn;
      this.refreshMap(false);
      const ctx = this.ctx;
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      // 窄螢幕上「近日要事」展開時，畫面往右讓一讓，人不被那一欄蓋住
      this.shiftX += ((this.w <= 760 && g.tasksR ? g.tasksR / 2 : 0) - this.shiftX) * Math.min(1, dt * 8);
      if (g.scene !== 'out') this.drawInterior(g, dt, now); else this.drawOutdoor(g, dt, now);
      this.drawMinimap(g);
    }

    drawOutdoor(g, dt, now) {
      const ctx = this.ctx, T = this.T, w = this.w, h = this.h, world = this.world, p = g.player, W = world.W;
      const cx = p.rx + 0.5, cy = p.ry + 0.5;
      if (!this.camInit || g.camSnap) { this.camX = cx; this.camY = cy; this.camInit = true; g.camSnap = false; }
      const k = Math.min(1, dt * 7);
      this.camX += (cx - this.camX) * k; this.camY += (cy - this.camY) * k;
      this.shift += ((g.panel && w <= 760 ? -(g.panelH || 0) / 2 : 0) - this.shift) * Math.min(1, dt * 8);
      const ox = Math.round(w / 2 - this.camX * T + this.shiftX), oy = Math.round(h / 2 - this.camY * T + this.shift);
      this.view = { ox, oy, T, scene: 'out' };
      // 宣紙
      if (!this.pattern) this.pattern = ctx.createPattern(this.paper, 'repeat');
      ctx.save(); ctx.translate(ox, oy); ctx.fillStyle = this.pattern; ctx.fillRect(-ox - 2, -oy - 2, w + 4, h + 4); ctx.restore();
      const x0 = Math.max(0, Math.floor(-ox / T) - 1), x1 = Math.min(W - 1, Math.floor((w - ox) / T) + 1);
      const y0 = Math.max(0, Math.floor(-oy / T) - 1), y1 = Math.min(world.H - 1, Math.floor((h - oy) / T) + 1);
      // 淡彩
      ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(this.wash, x0 - 0.5, y0 - 0.5, x1 - x0 + 2, y1 - y0 + 2, ox + (x0 - 0.5) * T, oy + (y0 - 0.5) * T, (x1 - x0 + 2) * T, (y1 - y0 + 2) * T);
      // 小徑：一筆一筆連起來，頂點略微錯開，像手畫的
      this.drawPaths(x0, x1, y0, y1, ox, oy, T);

      const t = world.t, day = g.day;
      // 地上的字
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const i = y * W + x, kk = t[i], d = TERR[kk];
        if (!d.ch) continue;
        const r = U.hash2(x, y, 99);
        if (kk === K.MOUNTAIN) {   // 山：整片山區兩格寫一個大「山」，邊上零星的才寫小字
          const ax = x & ~1, ay = y & ~1, M = K.MOUNTAIN;
          if (t[ay * W + ax] === M && t[ay * W + ax + 1] === M && t[(ay + 1) * W + ax] === M && t[(ay + 1) * W + ax + 1] === M) {
            if (x === ax && y === ay) { const rr = U.hash2(ax, ay, 98); this.drawGlyph('山', d.ink, ox + (ax + 1) * T + ((rr & 15) - 7) * 0.4, oy + (ay + 1) * T + (((rr >>> 4) & 15) - 7) * 0.4, T * (1.7 + ((rr >>> 8) & 7) * 0.04), ((rr & 255) / 255 - 0.5) * 0.12, 0.62); }
            continue;
          }
        }
        if (d.show < 1 && ((r >>> 20) & 1023) / 1024 >= d.show) continue;
        let ch = d.ch, alpha = d.a, color = d.ink;
        let rot = ((r & 255) / 255 - 0.5) * 0.16, scale = (0.88 + ((r >>> 8) & 255) / 255 * 0.14) * d.size;
        let dx = (((r >>> 16) & 15) / 15 - 0.5) * 2 * d.jit, dy = (((r >>> 24) & 15) / 15 - 0.5) * 2 * d.jit;
        if (kk === K.STREAM || kk === K.SHALLOW || kk === K.SPRING) dy += Math.sin(now * 1.6 + x * 0.9 + y * 1.3) * 1.6;
        else if (kk === K.DEEP) dy += Math.sin(now * 0.8 + x * 0.5 + y * 0.7) * 2;
        else if (kk === K.WALL && (r & 7) === 0) ch = '磚';
        const node = world.nodeAt[i] >= 0 ? world.nodes[world.nodeAt[i]] : null;
        if (node) {
          const left = world.leftOf(node, day);
          if (kk === K.FIELD) { if (!left) { ch = '田'; alpha = 0.45; color = '#7a7040'; } }
          else if (left) { alpha = 1; scale *= 1.06; if (kk !== K.HERB) color = shade(color, -0.18); }
          else alpha = Math.min(alpha, 0.4);
        }
        if ((kk === K.WALL || kk === K.DOOR) && g.ruinAt && g.ruinAt(i)) { alpha *= 0.5; color = '#6a5a4a'; }
        if (kk === K.DOOR) this.halo(ox + x * T + T / 2, oy + y * T + T / 2, T * 0.7, 0.7);
        this.drawGlyph(ch, color, ox + x * T + T / 2 + dx, oy + y * T + T / 2 + dy, T * scale, rot, alpha);
      }
      this.drawBuildings(g, ox, oy, T, now, x0, x1, y0, y1);
      // 試做：榜上貼了告示，角上一個朱紅的「諭」
      if (g.edictOn && world.board) { const bx = world.board.x, by = world.board.y; if (bx >= x0 - 1 && bx <= x1 + 1 && by >= y0 - 1 && by <= y1 + 1) this.drawGlyph('諭', RED, ox + bx * T + T * 0.95, oy + by * T + T * 0.05, T * 0.46, 0.08, 0.95); }
      this.drawPips(g, ox, oy, T, x0, x1, y0, y1);
      // 點地圖要去的地方
      if (g.walkTarget) { const a = g.walkTarget; ctx.save(); ctx.strokeStyle = 'rgba(180,57,42,0.6)'; ctx.lineWidth = 1.5; ctx.setLineDash([3, 3]); ctx.beginPath(); ctx.arc(ox + a.x * T + T / 2, oy + a.y * T + T / 2, T * 0.42, 0, 7); ctx.stroke(); ctx.restore(); }
      // 村民
      const near = [];
      for (const v of g.npcs.list) {
        if (!v.here || v.inside) continue;
        const rx = v.rx, ry = v.ry;
        if (rx < x0 - 1 || rx > x1 + 1 || ry < y0 - 1 || ry > y1 + 1) continue;
        const px = ox + rx * T + T / 2, py = oy + ry * T + T / 2;
        const walking = v.moving, work = !walking && v.block && v.block.talk === 'work';
        const bob = walking ? -Math.abs(Math.sin(now * 9 + v.bob)) * 3 : 0;
        const rot = walking ? Math.sin(now * 9 + v.bob) * 0.08 : work ? Math.sin(now * 3 + v.bob) * 0.12 : 0;
        this.halo(px, py, T * 0.72, 0.85);
        ctx.fillStyle = 'rgba(30,20,10,0.13)'; ctx.beginPath(); ctx.ellipse(px, py + T * 0.42, T * 0.3, T * 0.09, 0, 0, 7); ctx.fill();
        this.drawGlyph(v.ch, v.def.ink, px, py + bob, T * 0.92, rot, 1);
        near.push({ v, px, py, d: Math.hypot(rx - p.rx, ry - p.ry) });
      }
      // 野獸
      const B = g.beasts, night = g.isNight();
      for (const b of B.list) {
        const rx = B.rx(b), ry = B.ry(b);
        if (rx < x0 - 1 || rx > x1 + 1 || ry < y0 - 1 || ry > y1 + 1) continue;
        const px = ox + rx * T + T / 2, py = oy + ry * T + T / 2, d = b.def;
        const fade = b.dead ? Math.max(0, 1 - b.dead / 0.6) : 1;
        const moving = !!b.next, wob = moving ? Math.sin(now * 12 + b.bob) * 0.1 : Math.sin(now * 2 + b.bob) * 0.03;
        const angry = b.state === 'chase';
        if (angry) { ctx.fillStyle = 'rgba(180,57,42,' + (0.13 * fade) + ')'; ctx.beginPath(); ctx.arc(px, py, T * 0.62, 0, 7); ctx.fill(); }
        else this.halo(px, py, T * 0.6, 0.6 * fade);
        ctx.fillStyle = 'rgba(30,20,10,' + 0.12 * fade + ')'; ctx.beginPath(); ctx.ellipse(px, py + T * 0.38, T * 0.26, T * 0.08, 0, 0, 7); ctx.fill();
        const ink = b.hitT > 0 ? RED : d.ink;
        this.drawGlyph(b.type, ink, px + (b.hitT > 0 ? Math.sin(now * 60) * 2 : 0), py - (moving ? Math.abs(Math.sin(now * 12 + b.bob)) * 2 : 0), T * d.size, wob, fade * (b.dead ? 0.8 : 1));
        if (b.hp < d.hp && !b.dead) { const w = T * 0.7, k = Math.max(0, b.hp / d.hp); ctx.fillStyle = 'rgba(28,26,23,0.25)'; ctx.fillRect(px - w / 2, py - T * 0.66, w, 3); ctx.fillStyle = RED; ctx.fillRect(px - w / 2, py - T * 0.66, w * k, 3); }
        if (angry && !b.dead) this.drawGlyph('怒', RED, px + T * 0.42, py - T * 0.5, T * 0.34, 0, 0.9);
      }
      // 玩家：朱砂「人」
      {
        const px = ox + p.rx * T + T / 2, py = oy + p.ry * T + T / 2;
        const rot = p.moving ? Math.sin(now * 14) * 0.12 : Math.sin(now * 1.5) * 0.02;
        this.halo(px, py, T * 0.8, 0.92);
        ctx.fillStyle = 'rgba(30,20,10,0.16)'; ctx.beginPath(); ctx.ellipse(px, py + T * 0.44, T * 0.3, T * 0.1, 0, 0, 7); ctx.fill();
        this.drawGlyph('人', RED, px, py - (p.moving ? Math.abs(Math.sin(now * 14)) * 2 : 0), T * 0.98, rot, 1);
        if (g.action) { const pr = Math.min(1, g.action.t / g.action.dur); ctx.strokeStyle = RED; ctx.lineWidth = 3; ctx.lineCap = 'round'; ctx.beginPath(); ctx.arc(px, py, T * 0.62, -Math.PI / 2, -Math.PI / 2 + pr * Math.PI * 2); ctx.stroke(); }
        if (g.player.atkT > 0.25) { const a = (g.player.atkT - 0.25) / 0.2, fx = g.player.fx, fy = g.player.fy; ctx.strokeStyle = 'rgba(28,26,23,' + a * 0.6 + ')'; ctx.lineWidth = 2.5; ctx.lineCap = 'round'; ctx.beginPath(); ctx.arc(px + fx * T * 0.5, py + fy * T * 0.5, T * 0.42, Math.atan2(fy, fx) - 1, Math.atan2(fy, fx) + 1); ctx.stroke(); }
      }
      // 打到、被咬：飄起來的字
      for (const f of g.fx) {
        const px = ox + f.x * T + T / 2, py = oy + f.y * T + T / 2 - T * 0.6 - f.t * T * 0.9;
        ctx.globalAlpha = Math.max(0, 1 - f.t / 0.9); this.label(f.text, px, py, Math.round(T * 0.46), f.color, 'bold'); ctx.globalAlpha = 1;
      }
      // 名字與請求：近的才寫
      for (const n of near) {
        if (n.d > 11) continue;
        const a = U.clamp(1.4 - n.d / 9, 0.35, 1);
        ctx.globalAlpha = a;
        this.label(n.v.name, n.px, n.py + T * 0.68, Math.round(T * 0.36), n.v.def.ink);
        const ask = g.askOf(n.v);
        if (ask) {
          const bx = n.px + T * 0.42, by = n.py - T * 0.62;
          ctx.fillStyle = 'rgba(248,240,222,0.95)'; ctx.strokeStyle = 'rgba(180,57,42,0.85)'; ctx.lineWidth = 1.2;
          ctx.beginPath(); ctx.arc(bx, by, T * 0.26, 0, 7); ctx.fill(); ctx.stroke();
          ctx.globalAlpha = 1; this.drawGlyph(ask, RED, bx, by, T * 0.34, 0, a);
        }
        if (n.d < 6 && n.v.block) { ctx.globalAlpha = a * 0.85; this.label(g.npcs.doing(n.v), n.px, n.py - T * 0.78, Math.round(T * 0.3), INK2); }
        ctx.globalAlpha = 1;
      }
      this.drawSky(g, ox, oy, T, now, dt);
    }

    drawPaths(x0, x1, y0, y1, ox, oy, T) {
      const ctx = this.ctx, world = this.world, t = world.t, W = world.W;
      const isRoad = (k) => k === K.PATH || k === K.BRIDGE || k === K.PIER;
      const isWay = (k) => isRoad(k) || k === K.TRAIL;
      const jx = (x, y) => (((U.hash2(x, y, 7) & 255) / 255) - 0.5) * T * 0.3;
      const jy = (x, y) => ((((U.hash2(x, y, 7) >>> 8) & 255) / 255) - 0.5) * T * 0.3;
      const P = (x, y) => [ox + x * T + T / 2 + (isRoad(t[y * W + x]) && t[y * W + x] !== K.PATH ? 0 : jx(x, y)), oy + y * T + T / 2 + (isRoad(t[y * W + x]) && t[y * W + x] !== K.PATH ? 0 : jy(x, y))];
      for (const pass of [0, 1]) {   // 0 野徑（淡）、1 村裡的路（濃）
        ctx.beginPath();
        for (let y = Math.max(0, y0 - 1); y <= y1; y++) for (let x = Math.max(0, x0 - 1); x <= x1; x++) {
          const k = t[y * W + x]; if (!isWay(k)) continue;
          const mine = isRoad(k) ? 1 : 0;
          const [ax, ay] = P(x, y);
          let links = 0;
          const link = (nx, ny) => {
            if (nx < 0 || ny < 0 || nx >= W || ny >= world.H) return;
            const nk = t[ny * W + nx]; if (!isWay(nk)) return;
            const cls = Math.min(mine, isRoad(nk) ? 1 : 0); links++;
            if (cls !== pass) return;
            const [bx, by] = P(nx, ny); ctx.moveTo(ax, ay); ctx.lineTo(bx, by);
          };
          link(x + 1, y); link(x, y + 1);
          if (!isWay(t[y * W + x + 1]) && !isWay(t[(y + 1) * W + x])) link(x + 1, y + 1);
          if (x > 0 && !isWay(t[y * W + x - 1]) && !isWay(t[(y + 1) * W + x])) link(x - 1, y + 1);
          if (mine === pass) { ctx.moveTo(ax + 0.1, ay); ctx.lineTo(ax, ay); }
        }
        ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        if (pass === 0) { ctx.strokeStyle = 'rgba(150,112,68,0.2)'; ctx.lineWidth = T * 0.3; ctx.stroke(); }
        else { ctx.strokeStyle = 'rgba(176,138,90,0.24)'; ctx.lineWidth = T * 0.62; ctx.stroke(); ctx.strokeStyle = 'rgba(140,100,58,0.12)'; ctx.lineWidth = T * 0.36; ctx.stroke(); }
      }
    }

    drawBuildings(g, ox, oy, T, now, x0, x1, y0, y1) {
      const ctx = this.ctx, world = this.world;
      for (const id in world.bldgs) {
        const b = world.bldgs[id];
        if (b.x + b.w < x0 || b.x > x1 + 1 || b.y + b.h < y0 || b.y > y1 + 1) continue;
        const cx = ox + (b.x + b.w / 2) * T, cy = oy + (b.y + b.h / 2) * T, info = D.BLDGS[id];
        if (id === 'nova' && !world.novaBuilt) { this.drawPlot(g, b, ox, oy, T); continue; }
        const size = Math.min(b.w - 2, b.h - 2) * T * 0.98, ruined = info.ruin && !(g.projects[id] && g.projects[id].done);
        this.drawGlyph(info.body, BODY_INK[id] || INK, cx, cy + T * 0.04, Math.max(size, T * 1.1), ruined ? 0.12 : 0, ruined ? 0.35 : 0.82);
        this.label(id === 'nova' ? '陶娘家' : info.ruin ? (ruined ? '棄屋' : '歇腳屋') : info.label, cx, oy + b.y * T - T * 0.34, Math.round(T * 0.4), BODY_INK[id] || INK2);
        // 幫過忙之後看得見的變化
        const f = b.front, side = { x: f.x + b.out.y * 1.5, y: f.y + b.out.x * 1.5 };
        if ((id === 'tea' && g.flags.teaCheap) || (id === 'herb' && g.flags.clinicCheap)) {
          const sx = ox + (b.door.x + 0.5) * T + b.out.y * T * 0.95 + (b.out.x ? b.out.x * 0.1 : 0) * T, sy = oy + (b.door.y + 0.5) * T + b.out.x * T * 0.95;
          ctx.fillStyle = 'rgba(180,57,42,0.9)'; ctx.fillRect(sx - T * 0.24, sy - T * 0.24, T * 0.48, T * 0.48);
          this.drawGlyph('惠', '#f7efe0', sx, sy, T * 0.42, 0, 1);
        }
        if (id === 'fish' && g.helped('zhou')) this.drawGlyph('網', '#3f6474', ox + (b.x + b.w + 0.5) * T, oy + (b.y + 0.6) * T, T * 0.8, Math.sin(now) * 0.05, 0.85);
        if (id === 'nova' && g.helped('tao')) for (let k = 0; k < 3; k++) this.drawGlyph('陶', '#9a5a35', ox + (side.x + 0.5 + k * 0.6) * T, oy + (side.y + 0.7) * T, T * 0.5, 0, 0.9);
        if (id === 'ahe' && g.helped('ahe')) this.drawGlyph('溝', '#4f7f86', ox + (b.x - 1.3) * T, oy + (b.y + b.h / 2) * T, T * 0.6, 0, 0.6);
      }
      // 集：地上寫一個淡淡的大字
      const m = world.market; this.drawGlyph('集', '#8a6a4a', ox + (m.x + 0.5) * T, oy + (m.y + 0.5) * T, T * 2.2, 0, 0.18);
      // 渡口、山口、蘆灣村
      if (world.pier) { const e = world.pier.end; this.label('渡口', ox + (e.x + 0.5) * T, oy + (e.y + 0.5) * T + T * 0.85, Math.round(T * 0.36), '#7a5532'); }
      { const pt = world.pass.tiles, i = pt[pt.length >> 1], qx = i % world.W, qy = (i / world.W) | 0; this.label(world.passOpen ? '東北山口' : '東北山口（坍）', ox + (qx + 0.5) * T, oy + (qy + 0.5) * T - T * 1.1, Math.round(T * 0.38), '#4a3f36', 'bold'); }
      { const v = world.valley; if (Math.abs(v.x - (x0 + x1) / 2) < 40 && Math.abs(v.y - (y0 + y1) / 2) < 40) this.label('蘆灣村', ox + (v.x + 0.5) * T, oy + (v.y - 4.5) * T, Math.round(T * 0.5), '#5a4a2a', 'bold'); }
    }
    drawPlot(g, b, ox, oy, T) {
      const ctx = this.ctx, x = ox + b.x * T, y = oy + b.y * T, w = b.w * T, h = b.h * T;
      ctx.save(); ctx.strokeStyle = 'rgba(122,85,50,0.7)'; ctx.lineWidth = 1.5; ctx.setLineDash([5, 4]); ctx.strokeRect(x + T * 0.3, y + T * 0.3, w - T * 0.6, h - T * 0.6); ctx.restore();
      for (const [cx, cy] of [[0, 0], [b.w - 1, 0], [0, b.h - 1], [b.w - 1, b.h - 1]]) this.drawGlyph('椿', '#7a5532', x + (cx + 0.5) * T, y + (cy + 0.5) * T, T * 0.6, 0, 0.85);
      this.drawGlyph('基', '#7a5532', x + w / 2, y + h / 2, T * 1.3, 0, 0.5);
      // 已經送到的材料堆在地基裡
      const pr = g.project, spots = [[1, 1], [2, 1], [3, 1], [1, 2], [2, 2], [3, 2]];
      let k = 0;
      for (const m of ['石', '木', '草']) for (let n = 0; n < pr[m]; n++) { const s = spots[k++ % spots.length]; this.drawGlyph(m, m === '石' ? '#5f5c56' : m === '木' ? '#7a5532' : '#3f6a2a', x + (s[0] + 0.5) * T, y + (s[1] + 0.5) * T + (n ? 4 : 0), T * 0.62, 0, 0.95); }
      this.label('南街新屋（籌備中）', x + w / 2, y - T * 0.34, Math.round(T * 0.36), '#7a5532');
    }
    // 採集點今天還剩幾回：實心點是還能收的
    drawPips(g, ox, oy, T, x0, x1, y0, y1) {
      const ctx = this.ctx, world = this.world;
      for (const n of world.nodes) {
        if (n.x < x0 - 3 || n.x > x1 + 3 || n.y < y0 - 3 || n.y > y1 + 3) continue;
        const per = world.perOf(n), left = world.leftOf(n, g.day);
        const px = ox + n.x * T + T / 2, py = oy + n.y * T + T * (n.kind === 'rice' ? 0.5 : 0.98);
        for (let k = 0; k < per; k++) {
          const dx = (k - (per - 1) / 2) * 7;
          ctx.beginPath(); ctx.arc(px + dx, py, 2.6, 0, 7);
          if (k < left) { ctx.fillStyle = 'rgba(180,57,42,0.85)'; ctx.fill(); } else { ctx.strokeStyle = 'rgba(81,71,59,0.55)'; ctx.lineWidth = 1; ctx.stroke(); }
        }
      }
    }

    // 晨昏、夜色、燈火、雨
    drawSky(g, ox, oy, T, now, dt) {
      const ctx = this.ctx, w = this.w, h = this.h, min = g.min;
      const dark = darkness(min), warm = warmth(min);
      if (warm > 0) { ctx.fillStyle = 'rgba(214,120,60,' + warm * 0.13 + ')'; ctx.fillRect(0, 0, w, h); }
      if (dark > 0.01) {
        const nc = this.night, nx = nc.getContext('2d');
        nx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
        nx.globalCompositeOperation = 'source-over'; nx.clearRect(0, 0, w, h);
        nx.fillStyle = 'rgba(16,24,48,' + dark + ')'; nx.fillRect(0, 0, w, h);
        nx.globalCompositeOperation = 'destination-out';
        const lights = [];
        for (const id of g.litHouses()) { const b = this.world.bldgs[id]; lights.push([b.door.x + b.out.x * 0.6, b.door.y + b.out.y * 0.6, 2.6]); }
        lights.push([g.player.rx, g.player.ry, 2.2]);   // 人眼適應黑暗：身邊總看得見
        for (const [lx, ly, r] of lights) {
          const px = ox + lx * T + T / 2, py = oy + ly * T + T / 2, R = r * T * (1 + Math.sin(now * 3 + lx) * 0.03);
          const gr = nx.createRadialGradient(px, py, 0, px, py, R); gr.addColorStop(0, 'rgba(0,0,0,0.85)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
          nx.fillStyle = gr; nx.fillRect(px - R, py - R, R * 2, R * 2);
        }
        nx.globalCompositeOperation = 'source-over';
        ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(nc, 0, 0); ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
        for (const [lx, ly, r] of lights.slice(0, -1)) { const px = ox + lx * T + T / 2, py = oy + ly * T + T / 2, R = r * T * 0.7; const gr = ctx.createRadialGradient(px, py, 0, px, py, R); gr.addColorStop(0, 'rgba(240,170,60,' + dark * 0.35 + ')'); gr.addColorStop(1, 'rgba(240,170,60,0)'); ctx.fillStyle = gr; ctx.fillRect(px - R, py - R, R * 2, R * 2); }
      }
      if (g.raining()) {
        ctx.fillStyle = 'rgba(70,80,90,0.07)'; ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = 'rgba(60,80,96,0.28)'; ctx.lineWidth = 1;
        ctx.beginPath();
        const n = Math.round(w * h / 9000);
        for (let k = 0; k < n; k++) {
          const sx = (U.hash2(k, 1, 3) % 10000) / 10000, sy = (U.hash2(k, 2, 3) % 10000) / 10000, sp = 0.8 + (k % 5) * 0.1;
          const x = ((sx * (w + 100) + now * 60 * sp) % (w + 100)) - 50, y = ((sy * (h + 100) + now * 520 * sp) % (h + 100)) - 50;
          ctx.moveTo(x, y); ctx.lineTo(x - 5, y + 14);
        }
        ctx.stroke();
      }
    }

    // ---------- 屋內 ----------
    drawInterior(g, dt, now) {
      const ctx = this.ctx, w = this.w, h = this.h, b = this.world.bldgs[g.scene], it = this.world.interiors[D.BLDGS[g.scene].interior];
      const TI = Math.floor(Math.min(64, (w * 0.9) / it.w, (h * 0.6) / it.h));
      const ox = Math.round((w - it.w * TI) / 2 + this.shiftX), oy = Math.round((h - it.h * TI) / 2 + h * 0.02);
      this.view = { ox, oy, T: TI, scene: g.scene };
      ctx.fillStyle = '#d9cbac'; ctx.fillRect(0, 0, w, h);
      if (!this.pattern) this.pattern = ctx.createPattern(this.paper, 'repeat');
      ctx.save(); ctx.globalAlpha = 0.55; ctx.fillStyle = this.pattern; ctx.fillRect(0, 0, w, h); ctx.restore();
      // 地板
      ctx.fillStyle = 'rgba(244,236,216,0.95)'; ctx.fillRect(ox + TI * 0.5, oy + TI * 0.5, (it.w - 1) * TI, (it.h - 1) * TI);
      ctx.strokeStyle = 'rgba(140,110,70,0.08)'; ctx.lineWidth = 1;
      for (let y = 1; y < it.h - 1; y++) { ctx.beginPath(); ctx.moveTo(ox + TI, oy + y * TI + TI); ctx.lineTo(ox + (it.w - 1) * TI, oy + y * TI + TI); ctx.stroke(); }
      for (let y = 0; y < it.h; y++) for (let x = 0; x < it.w; x++) {
        const c = it.rows[y][x], px = ox + x * TI + TI / 2, py = oy + y * TI + TI / 2, r = U.hash2(x, y, 5);
        if (c === '#') this.drawGlyph((r & 7) === 0 ? '磚' : '牆', '#4a3a2c', px, py, TI * 0.84, ((r & 255) / 255 - 0.5) * 0.1, 0.9);
        else if (c === 'D') { this.halo(px, py, TI * 0.7, 0.8); this.drawGlyph('門', '#8f2c20', px, py, TI * 0.9, 0, 1); }
        else if (c === 'Z' && g.projects[g.scene] && g.projects[g.scene].done) continue;   // 修好的屋，塵掃掉了
        else if (D.FURN[c]) { const f = D.FURN[c]; this.drawGlyph(f.ch, f.ink, px, py, TI * 0.84, ((r & 255) / 255 - 0.5) * 0.08, c === 'Z' ? 0.6 : 1); }
      }
      // 棄屋：一層灰
      if (D.BLDGS[g.scene].ruin && !(g.projects[g.scene] && g.projects[g.scene].done)) { ctx.fillStyle = 'rgba(120,108,90,0.16)'; ctx.fillRect(ox, oy, it.w * TI, it.h * TI); }
      // 夜裡點著燈
      if (darkness(g.min) > 0.05) { const gr = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.max(w, h) * 0.6); gr.addColorStop(0, 'rgba(240,180,80,0.10)'); gr.addColorStop(1, 'rgba(20,20,40,0.28)'); ctx.fillStyle = gr; ctx.fillRect(0, 0, w, h); }
      for (const o of g.occupants(g.scene)) {
        const px = ox + o.x * TI + TI / 2, py = oy + o.y * TI + TI / 2;
        this.halo(px, py, TI * 0.7, 0.85);
        const asleep = o.v.block && o.v.block.talk === 'sleep';
        this.drawGlyph(o.v.ch, o.v.def.ink, px, py, TI * 0.88, asleep ? 0.25 : Math.sin(now * 2 + o.v.bob) * 0.03, asleep ? 0.7 : 1);
        this.label(o.v.name + (asleep ? '（睡著）' : ''), px, py + TI * 0.66, Math.round(TI * 0.3), o.v.def.ink);
        const ask = g.askOf(o.v); if (ask && !asleep) this.drawGlyph(ask, RED, px + TI * 0.42, py - TI * 0.5, TI * 0.34, 0, 1);
      }
      const p = g.player, px = ox + p.rx * TI + TI / 2, py = oy + p.ry * TI + TI / 2;
      this.halo(px, py, TI * 0.75, 0.9);
      this.drawGlyph('人', RED, px, py - (p.moving ? Math.abs(Math.sin(now * 14)) * 2 : 0), TI * 0.96, p.moving ? Math.sin(now * 14) * 0.1 : 0, 1);
      this.label(g.bldgName(g.scene), w / 2, oy - TI * 0.45, Math.round(Math.max(18, TI * 0.5)), INK);
      if (g.walkTarget) { const a = g.walkTarget; ctx.save(); ctx.strokeStyle = 'rgba(180,57,42,0.6)'; ctx.setLineDash([3, 3]); ctx.beginPath(); ctx.arc(ox + a.x * TI + TI / 2, oy + a.y * TI + TI / 2, TI * 0.4, 0, 7); ctx.stroke(); ctx.restore(); }
    }

    // ---------- 小地圖：身邊七十格 ----------
    drawMinimap(g) {
      const m = this.mctx, S = this.mini.width, R = 70, p = g.player;
      const cx = g.scene === 'out' ? p.x : this.world.bldgs[g.scene].front.x, cy = g.scene === 'out' ? p.y : this.world.bldgs[g.scene].front.y;
      m.setTransform(1, 0, 0, 1, 0, 0); m.imageSmoothingEnabled = false;
      m.fillStyle = PAPER; m.fillRect(0, 0, S, S);
      m.drawImage(this.mapc, cx - R / 2, cy - R / 2, R, R, 0, 0, S, S);
      const k = S / R, tx = (x) => (x - (cx - R / 2) + 0.5) * k, ty = (y) => (y - (cy - R / 2) + 0.5) * k;
      for (const v of g.npcs.list) { if (!v.here || v.inside) continue; if (Math.abs(v.x - cx) > R / 2 || Math.abs(v.y - cy) > R / 2) continue; m.fillStyle = v.def.ink; m.beginPath(); m.arc(tx(v.rx), ty(v.ry), 2.6, 0, 7); m.fill(); }
      m.fillStyle = RED; m.beginPath(); m.arc(tx(cx), ty(cy), 4, 0, 7); m.fill();
      m.strokeStyle = '#f7efe0'; m.lineWidth = 1.5; m.stroke();
    }

    // ---------- 全圖：只框走過的那一塊（外加一圈），八百見方整張縮下來就看不清了 ----------
    mapWindow(g) {
      const w = this.world, W = w.W, H = w.H, b = w.exploredBox();
      const pp = g.scene === 'out' ? { x: g.player.x, y: g.player.y } : w.bldgs[g.scene].front;
      let x0 = Math.min(b.x0, pp.x) - 40, y0 = Math.min(b.y0, pp.y) - 40, x1 = Math.max(b.x1, pp.x) + 40, y1 = Math.max(b.y1, pp.y) + 40;
      let span = Math.max(220, x1 - x0, y1 - y0);
      span = Math.min(span, Math.max(W, H));
      const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
      x0 = Math.round(U.clamp(cx - span / 2, 0, W - span)); y0 = Math.round(U.clamp(cy - span / 2, 0, H - span));
      return { x0, y0, span };
    }
    drawMap(cv, g) {
      const dpr = this.dpr;
      const box = cv.parentElement.getBoundingClientRect();
      const S = Math.floor(Math.min(box.width, box.height));
      cv.style.width = S + 'px'; cv.style.height = S + 'px'; cv.width = S * dpr; cv.height = S * dpr;
      const m = cv.getContext('2d'); m.setTransform(dpr, 0, 0, dpr, 0, 0);
      const vw = this.mapWindow(g), k = S / vw.span, W = this.world.W;
      m.fillStyle = PAPER; m.fillRect(0, 0, S, S);
      m.imageSmoothingEnabled = true; m.drawImage(this.mapc, vw.x0, vw.y0, vw.span, vw.span, 0, 0, S, S);
      const world = this.world, P = (x, y) => [(x - vw.x0 + 0.5) * k, (y - vw.y0 + 0.5) * k];
      m.textAlign = 'center'; m.textBaseline = 'middle';
      this.qb = !!g.edictOn;
      const text = (s, x, y, size, color) => {
        if (this.hasBanned(s)) return this.cutText(m, s, x, y, size, size + 'px ' + FONT, color, 'rgba(244,236,218,0.9)', 3);
        m.font = size + 'px ' + FONT; m.lineWidth = 3; m.strokeStyle = 'rgba(244,236,218,0.9)'; m.strokeText(s, x, y); m.fillStyle = color; m.fillText(s, x, y);
      };
      // 野外的地方：走過或聽說過的才寫名字
      for (const id in world.areas) {
        const a = world.areas[id], seen = world.explored[a.y * W + a.x], told = g.flags.tips && g.flags.tips[id];
        if (!seen && !told) continue;
        const [x, y] = P(a.x, a.y);
        if (told && !seen) { m.save(); m.setLineDash([4, 4]); m.strokeStyle = 'rgba(180,57,42,0.7)'; m.lineWidth = 1.2; m.beginPath(); m.arc(x, y, Math.max(8, a.r * k), 0, 7); m.stroke(); m.restore(); }
        if (id === 'creek' || id === 'pier' || id === 'meadowNear') continue;
        text(a.name + (g.flags.farFirst && g.flags.farFirst[id] ? '' : a.far ? '·遠' : ''), x, y - Math.max(8, a.r * k) - 8, Math.max(11, Math.round(S / 52)), a.far ? '#7a3a2a' : INK2);
      }
      for (const id in world.bldgs) {
        if (id === 'nova' && !world.novaBuilt) continue;
        const b = world.bldgs[id], [x, y] = P(b.x + b.w / 2 - 0.5, b.y - 1.5), info = D.BLDGS[id];
        if (!world.explored[b.y * W + b.x]) continue;
        if (S > 420 || info.ruin) text(id === 'nova' ? '陶娘家' : info.ruin ? (g.projects[id].done ? '歇腳屋' : '棄屋') : info.label, x, y, Math.max(10, Math.round(S / 66)), BODY_INK[id] || INK);
      }
      // 蘆灣村：走過或聽雲客說起
      { const v = world.valley, [x, y] = P(v.x, v.y), seen = world.explored[v.y * W + v.x];
        if (seen || (g.flags.tips && g.flags.tips.luwan)) {
          if (!seen) { m.save(); m.setLineDash([4, 4]); m.strokeStyle = 'rgba(180,57,42,0.7)'; m.lineWidth = 1.2; m.beginPath(); m.arc(x, y, v.r * k, 0, 7); m.stroke(); m.restore(); }
          text('蘆灣村', x, y - v.r * k - 8, Math.max(12, Math.round(S / 46)), '#5a4a2a');
        }
        const o = world.pass.outer;
        if (world.explored[o.y * W + o.x]) { const [qx, qy] = P(o.x, o.y); text(world.passOpen ? '山口' : '山口（坍）', qx, qy + 10, Math.max(10, Math.round(S / 66)), '#4a3f36'); } }
      for (const v of g.npcs.list) {
        if (!v.here || v.inside || !world.explored[v.y * W + v.x]) continue;
        const [x, y] = P(v.rx, v.ry); m.fillStyle = v.def.ink; m.beginPath(); m.arc(x, y, Math.max(2.5, k * 1.4), 0, 7); m.fill();
      }
      const pp = g.scene === 'out' ? { x: g.player.rx, y: g.player.ry } : world.bldgs[g.scene].front, [px, py] = P(pp.x, pp.y);
      m.fillStyle = 'rgba(246,238,220,0.9)'; m.beginPath(); m.arc(px, py, 11, 0, 7); m.fill();
      m.font = '18px ' + FONT; m.fillStyle = RED; m.fillText('人', px, py + 1);
      if (g.walkTarget && g.scene === 'out') { const [tx, ty] = P(g.walkTarget.x, g.walkTarget.y); m.strokeStyle = RED; m.lineWidth = 1.5; m.beginPath(); m.arc(tx, ty, 5, 0, 7); m.stroke(); }
      return { k, S, x0: vw.x0, y0: vw.y0 };
    }
    // 螢幕座標 → 格子
    screenToTile(sx, sy) {
      const v = this.view; return { x: Math.floor((sx - v.ox) / v.T), y: Math.floor((sy - v.oy) / v.T), fx: (sx - v.ox) / v.T - 0.5, fy: (sy - v.oy) / v.T - 0.5 };
    }
  }

  // 天色：白天 0，入夜漸暗，最暗 0.42（字仍看得清）
  function darkness(min) {
    const h = min / 60;
    if (h >= 7 && h < 17.5) return 0;
    if (h >= 17.5 && h < 20) return (h - 17.5) / 2.5 * 0.42;
    if (h >= 20 || h < 4.5) return 0.42;
    if (h >= 4.5 && h < 7) return (1 - (h - 4.5) / 2.5) * 0.42;
    return 0;
  }
  function warmth(min) {
    const h = min / 60;
    if (h >= 5 && h < 7.5) return 1 - Math.abs(h - 6.2) / 1.3;
    if (h >= 16.5 && h < 19.5) return 1 - Math.abs(h - 18) / 1.5;
    return 0;
  }
  function shade(hex, k) {
    const n = parseInt(hex.slice(1), 16), f = (c) => Math.round(U.clamp(c + (k < 0 ? c * k : (255 - c) * k), 0, 255));
    return '#' + [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(f).map((c) => c.toString(16).padStart(2, '0')).join('');
  }

  root.Renderer = Renderer; root.darkness = darkness; root.FONT = FONT;
})(typeof window !== 'undefined' ? window : globalThis);
