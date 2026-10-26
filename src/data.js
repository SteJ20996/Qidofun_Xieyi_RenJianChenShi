// data.js —— 規則表：地形、物資、建築、屋內、村民、作息、對白
// 字就是物：地形與物件的鍵都是它在畫面上寫出來的那個字。
(function (root) {
  'use strict';
  const D = {};

  D.MAP_VER = 3;          // 地圖版本：改了生成規則就加一，舊存檔讀進來時會檢查位置（2：東北山谷的蘆灣村、三間棄屋；3：八百見方，種子挑地勢）
  D.SAVE_KEY = 'xieyi.renjian.save.v1';   // 第一格沿用這個鍵（舊存檔就在第一格），第二、三格加 .2、.3
  D.SAVE_SLOTS = 3;
  D.SLOT_KEY = 'xieyi.renjian.slot';       // 上次玩的是第幾格
  D.FOLD_KEY = 'xieyi.renjian.fold';       // 左邊「近日要事」哪幾段收起來了（只記在這個瀏覽器）
  D.DEMO_KEY = 'xieyi.renjian.edictdemo';  // 試做：開新的一天時要不要排上禁字令（標題頁的開關）
  D.W = 800; D.H = 800;   // 地圖固定八百見方；地勢由種子挑（見 D.GEO）

  // ---------- 地勢：種子挑一種 ----------
  // water：大水寫成什麼字；mapName：M 打開的那張圖叫什麼；cape：村東那處水邊捕魚地的名字
  D.GEO = {
    island: { name: '海島', water: '海', mapName: '全島圖', cape: '東岬', about: '四面是海的大島，村子在南岸的海灣邊。' },
    plateau: { name: '高原', water: '湖', mapName: '全圖', cape: '湖東岸', about: '一層一層的高原，崖壁之間有坡道相通；村子在高原湖的北岸。' },
    river: { name: '大江兩岸', water: '江', mapName: '全圖', cape: '東灘', about: '一條大江橫過這片地，村子在北岸；對岸要坐船才過得去。' },
    lake: { name: '巨湖周圍', water: '湖', mapName: '全圖', cape: '東岬', about: '一座大湖，湖裡有島；村子在北岸，沿著湖岸走得到對面。' }
  };

  // ---------- 地形 ----------
  // walk：人能不能走；cost：村民尋路的代價（小徑最便宜，田最貴）
  // show：這種格子畫字的比例（留白）；a：字的濃淡；ink：墨色；wash：底下的淡彩 [r,g,b,a]
  const T = {};
  const TERR = [];
  function def(id, key, o) { T[key] = id; TERR[id] = Object.assign({ id, key, ch: '', walk: false, cost: Infinity, show: 1, a: 0.85, ink: '#1c1a17', size: 0.86, jit: 1.5, wash: null }, o); }
  def(0, 'DEEP', { ch: '海', show: 0.1, a: 0.26, ink: '#3e6a70', size: 0.8, wash: [96, 140, 142, 0.5] });
  def(1, 'SHALLOW', { ch: '水', show: 0.22, a: 0.34, ink: '#4f7f86', size: 0.72, wash: [132, 170, 166, 0.42] });
  def(2, 'SAND', { ch: '沙', walk: true, cost: 2.6, show: 0.16, a: 0.34, ink: '#9c8558', size: 0.66, wash: [222, 202, 150, 0.36] });
  def(3, 'GRASS', { ch: '草', walk: true, cost: 2.4, show: 0.13, a: 0.27, ink: '#6f7f4a', size: 0.64, jit: 4 });
  def(4, 'DIRT', { ch: '土', walk: true, cost: 1.7, show: 0.07, a: 0.24, ink: '#8a7050', size: 0.62, wash: [200, 174, 130, 0.17] });
  def(5, 'PATH', { ch: '', walk: true, cost: 1, show: 0 });
  def(6, 'TRAIL', { ch: '', walk: true, cost: 1.3, show: 0 });
  def(7, 'FIELD', { ch: '禾', walk: true, cost: 9, show: 0.9, a: 0.72, ink: '#6d7a2a', size: 0.7, jit: 5, wash: [196, 196, 118, 0.3] });
  def(8, 'STREAM', { ch: '水', show: 1, a: 0.66, ink: '#3f7480', size: 0.74, wash: [120, 166, 168, 0.5] });
  def(9, 'BRIDGE', { ch: '橋', walk: true, cost: 1, show: 1, a: 0.95, ink: '#7a5532', size: 0.84, wash: [176, 140, 96, 0.32] });
  def(10, 'TREE', { ch: '木', show: 1, a: 0.8, ink: '#4a6638', size: 0.9, jit: 3, wash: [120, 146, 92, 0.1] });
  def(11, 'FOREST', { ch: '林', show: 1, a: 0.82, ink: '#3c5a33', size: 0.92, wash: [104, 134, 84, 0.16] });
  def(12, 'BAMBOO', { ch: '竹', show: 1, a: 0.82, ink: '#4f7a42', size: 0.9, wash: [120, 156, 96, 0.14] });
  def(13, 'ROCK', { ch: '石', show: 1, a: 0.74, ink: '#5f5c56', size: 0.8, jit: 2.5, wash: [140, 136, 126, 0.16] });
  def(14, 'MOUNTAIN', { ch: '山', show: 1, a: 0.78, ink: '#4f4c48', size: 1.0, wash: [118, 112, 106, 0.22] });
  def(15, 'WALL', { ch: '牆', show: 1, a: 0.86, ink: '#5a4636', size: 0.78, jit: 0.6, wash: [150, 120, 92, 0.22] });
  def(16, 'DOOR', { ch: '門', show: 1, a: 1, ink: '#8f2c20', size: 0.92, wash: [180, 120, 90, 0.2] });
  def(17, 'BODY', { ch: '', show: 0, wash: [206, 186, 150, 0.2] });
  def(18, 'FLOWER', { ch: '花', walk: true, cost: 2.4, show: 1, a: 0.5, ink: '#a8665a', size: 0.62 });
  def(19, 'PLOT', { ch: '', show: 0, wash: [196, 170, 128, 0.26] });
  def(20, 'WELL', { ch: '井', show: 1, a: 1, ink: '#2f5560', size: 1.0, wash: [150, 176, 176, 0.3] });
  def(21, 'BOARD', { ch: '榜', show: 1, a: 1, ink: '#5a3e2b', size: 0.96 });
  def(22, 'STALL', { ch: '攤', show: 1, a: 0.95, ink: '#6a4a30', size: 0.88, wash: [196, 168, 122, 0.24] });
  def(23, 'GRAVEL', { ch: '礫', walk: true, cost: 3, show: 0.22, a: 0.34, ink: '#77736a', size: 0.62, wash: [160, 154, 140, 0.14] });
  def(24, 'HERB', { ch: '草', walk: true, cost: 2.4, show: 1, a: 1, ink: '#3f6a2a', size: 0.92 });
  def(25, 'PIER', { ch: '埠', walk: true, cost: 1, show: 1, a: 0.92, ink: '#7a5532', size: 0.8, wash: [176, 140, 96, 0.34] });
  def(26, 'SPRING', { ch: '泉', show: 1, a: 1, ink: '#2f5f70', size: 1.0, wash: [120, 166, 168, 0.5] });
  def(27, 'SHARD', { ch: '瓦', show: 1, a: 0.55, ink: '#6a5a4a', size: 0.7, jit: 3, wash: [150, 130, 108, 0.16] });     // 棄屋塌掉的牆
  def(28, 'RUBBLE', { ch: '坍', show: 1, a: 0.92, ink: '#4a3f36', size: 0.9, jit: 2, wash: [120, 108, 96, 0.3] });    // 山口崩下來的石頭
  def(29, 'CLIFF', { ch: '崖', show: 1, a: 0.8, ink: '#5a4e44', size: 0.84, jit: 1, wash: [128, 112, 96, 0.3] });      // 高原上一層一層的崖壁
  def(30, 'RAMP', { ch: '坡', walk: true, cost: 2.6, show: 0.55, a: 0.5, ink: '#7a6a52', size: 0.66, wash: [184, 164, 128, 0.22] });   // 崖壁之間能走的坡道
  D.T = T; D.TERR = TERR;
  D.isWater = (t) => t === T.DEEP || t === T.SHALLOW || t === T.STREAM || t === T.SPRING;

  // ---------- 物資 ----------
  D.ITEMS = ['米', '魚', '木', '石', '草', '水', '茶', '皮', '肉', '骨', '骨粉', '藥膏'];
  D.CORE_ITEMS = 7;   // 前七樣總是顯示在背包列；後面的有了才顯示
  D.ITEM_INFO = {
    '米': '田裡收的米。可以在自己的灶上煮成飯，也可以送人。',
    '魚': '溪邊、渡口或{水}邊收的魚。烤了好吃，也是阿禾想要的。',
    '木': '林子裡伐的木頭。修漁具、蓋屋都用得上。',
    '石': '石坡上撿的石頭。打地基用。',
    '草': '草地上割的草。能當草藥，也能當茅草蓋屋頂。',
    '水': '井裡汲的水。茶肆用得很兇。',
    '茶': '在茶肆買的一包茶葉。',
    '皮': '野獸的皮。集上、貨郎收；蘆灣村的織娘拿來縫衣。',
    '肉': '野獸的肉。在自己的灶上烤熟或燉飯；集上、貨郎也收。',
    '骨': '野狼、野豬的骨頭。在家裡的臼研成骨粉，或拿去賣。',
    '骨粉': '研碎的骨頭。撒在田裡，那片田今明兩天多收一回米；也能賣。',
    '藥膏': '貨郎賣的藥膏。抹上去，命 +30。'
  };

  // 採集點的種類：物資、動作、耗力、每日基本次數、花的時間（秒）
  D.GATHER = {
    rice: { item: '米', verb: '收米', sta: 5, per: 2, secs: 1.1, empty: '這片田今天收過了，禾要歇一歇。' },
    fish: { item: '魚', verb: '捕魚', sta: 6, per: 2, secs: 1.4, empty: '這處今天的魚都被你撈走了，明天再來。' },
    wood: { item: '木', verb: '伐木', sta: 8, per: 2, secs: 1.5, empty: '這棵樹今天砍夠了，留點給明天。' },
    stone: { item: '石', verb: '撿石', sta: 9, per: 2, secs: 1.5, empty: '這處的石頭今天搬不動了，明天再來。' },
    grass: { item: '草', verb: '割草', sta: 5, per: 2, secs: 1.0, empty: '這叢草今天割過了，明天會再長一些。' },
    water: { item: '水', verb: '汲水', sta: 3, per: 4, secs: 0.9, empty: '井繩今天磨得厲害，明天再來汲水吧。' }
  };

  // ---------- 時間 ----------
  D.MIN_PER_SEC = 0.96;       // 比《山海有形》慢五倍：遊戲一天＝真實二十五分鐘，一個時辰（一小時）約一分鐘
  D.START_MIN = 6 * 60 + 40;
  D.NPC_SPEED = 2.4;           // 村民每遊戲分鐘走幾格
  D.PLAYER_SPEED = 6.2;        // 玩家每真實秒走幾格
  D.TRAIL_AT = 26;             // 草地被踩幾回就留下小徑
  D.EXPLORE_R = 13;

  // ---------- 價錢（文） ----------
  D.PRICE = { tea: 2, teaCheap: 1, leaf: 3, leafCheap: 2, clinic: 4, clinicCheap: 2, innRest: 2 };
  D.MARKET_SELL = { '米': 1, '魚': 2, '木': 1, '石': 1, '草': 1, '皮': 2, '肉': 2, '骨': 1, '骨粉': 3 };   // 你賣給集上
  D.MARKET_BUY = { '米': 2, '魚': 3 };                               // 你在集上買
  D.PEDDLER = { buy: { '皮': 3, '肉': 3, '骨': 2, '骨粉': 4 }, sell: { '刀': 15, '藥膏': 4 } };   // 過路貨郎

  // ---------- 共同建設（榜上的村中事、棄屋的修繕） ----------
  // need：材料；mp：完成時長的魄力；req：'head' 要當上村長才能發起
  D.PROJECTS = {
    nova: { name: '南街添屋', need: { '木': 2, '石': 2, '草': 2 }, mp: 5, about: '魯生要在南街蓋一間屋。外地有位陶匠想搬來，屋蓋好了她就來。' },
    well: { name: '修井台', need: { '石': 3, '木': 1 }, mp: 2, req: 'head', about: '井台裂了，汲水時總灑掉一半。砌一圈新石台，井每天能多汲兩桶。' },
    pass: { name: '開東北山口', need: { '木': 4, '石': 6, '草': 2 }, mp: 4, req: 'head', about: '東北的山口崩了，石頭把路堵死。搭木架、撬開坍石、鋪上碎石，就能走到山那邊的蘆灣村。' },
    ruinW: { name: '修繕林邊棄屋', need: { '木': 3, '石': 2, '草': 2 }, mp: 3, ruin: true, about: '補牆、換門、鋪新茅草，林邊就多一處能歇腳的屋子。' },
    ruinN: { name: '修繕北坡棄屋', need: { '木': 3, '石': 2, '草': 2 }, mp: 3, ruin: true, about: '補牆、換門、鋪新茅草，北坡就多一處能歇腳的屋子。' },
    ruinS: { name: '修繕草甸棄屋', need: { '木': 3, '石': 2, '草': 2 }, mp: 3, ruin: true, about: '補牆、換門、鋪新茅草，草甸就多一處能歇腳的屋子。' }
  };
  D.PROJECT = D.PROJECTS.nova;
  D.MATS = ['木', '石', '草'];

  // ---------- 魄力與名分 ----------
  // 魄力只從「帶頭做公共的事」來；人望是大家認可你，膽氣是你敢去遠處，魄力是你敢挑起事來
  D.MP = { nova: 5, well: 2, pass: 4, ruin: 3, raid: 2, route: 3, luwan: 2 };
  D.TITLES = [
    { id: 'villager', name: '村民' },
    { id: 'head', name: '村長', mp: 10, renown: 10, how: '魄力 10、人望 10，大夥就會推你當村長' },
    { id: 'town', name: '鎮長', locked: '要先從渡口坐船到對岸的鄰鎮（之後開放）' },
    { id: 'county', name: '縣令', locked: '之後開放' },
    { id: 'lord', name: '國君', locked: '之後開放' }
  ];

  // ---------- 野獸 ----------
  // temper：timid 見人就跑、從不咬人；defend 被打才還手；aggressive 靠近就撲上來。spd：每真實秒幾格（人是 6.2，跑得掉）
  D.BEASTS = {
    '兔': { name: '野兔', hp: 4, dmg: 0, spd: 3.6, temper: 'timid', loot: { '皮': 1 }, n: 12, ink: '#7a6a50', size: 0.7 },
    '鼠': { name: '土撥鼠', hp: 5, dmg: 0, spd: 3.0, temper: 'timid', loot: { '皮': 1 }, n: 8, ink: '#6a5a40', size: 0.66 },
    '鹿': { name: '野鹿', hp: 16, dmg: 5, spd: 4.4, temper: 'defend', loot: { '皮': 1, '肉': 2 }, n: 8, ink: '#8a5a2a', size: 0.9 },
    '羊': { name: '野羊', hp: 16, dmg: 5, spd: 3.4, temper: 'defend', loot: { '皮': 1, '肉': 2 }, n: 6, ink: '#6a6a5a', size: 0.86 },
    '牛': { name: '野牛', hp: 30, dmg: 9, spd: 2.8, temper: 'defend', loot: { '皮': 2, '肉': 3 }, n: 4, ink: '#4a3a2a', size: 1.0 },
    '豬': { name: '野豬', hp: 30, dmg: 13, spd: 3.8, temper: 'aggressive', aggro: 4, loot: { '皮': 1, '肉': 3, '骨': 1 }, n: 3, ink: '#3a2e26', size: 0.95 },
    '狼': { name: '野狼', hp: 26, dmg: 13, spd: 4.6, temper: 'aggressive', aggro: 5, aggroNight: 9, loot: { '皮': 1, '肉': 1, '骨': 2 }, n: 3, ink: '#2f2f36', size: 0.95 }
  };
  D.WEAPONS = { '拳': 2, '棍': 5, '刀': 8, '獵刀': 10 };   // 手上拿的，打一下扣幾點命
  D.WEAPON_ORDER = ['拳', '棍', '刀', '獵刀'];
  D.ARMOR_CUT = 0.7;                                     // 穿著皮襖，被咬只疼七成

  // ---------- 情分 ----------
  D.FAM_LV = [[0, '生疏'], [2, '面熟'], [5, '相識'], [9, '熟絡'], [14, '知交']];
  D.famWord = (f) => { let w = D.FAM_LV[0][1]; for (const [n, s] of D.FAM_LV) if (f >= n) w = s; return w; };

  // ---------- 建築 ----------
  // body：屋身寫的字；label：小字名；kind：屋內樣式
  D.BLDGS = {
    home: { name: '吾家', body: '舍', label: '吾家', owner: null, interior: 'home' },
    ahe: { name: '阿禾家', body: '舍', label: '農家', owner: 'ahe', interior: 'farm' },
    tea: { name: '茶肆', body: '茶', label: '茶肆', owner: 'gui', interior: 'tea' },
    herb: { name: '草堂', body: '堂', label: '草堂', owner: 'qing', interior: 'herb' },
    wood: { name: '木坊', body: '坊', label: '木坊', owner: 'lu', interior: 'wood' },
    inn: { name: '客棧', body: '棧', label: '客棧', owner: 'yun', interior: 'inn' },
    fish: { name: '小舟家', body: '舍', label: '漁家', owner: 'zhou', interior: 'fishhome' },
    nova: { name: '新屋', body: '舍', label: '陶娘家', owner: 'tao', interior: 'pottery', planned: true },
    ruinW: { name: '林邊棄屋', body: '舍', label: '棄屋', owner: null, interior: 'ruin', ruin: true },
    ruinN: { name: '北坡棄屋', body: '舍', label: '棄屋', owner: null, interior: 'ruin', ruin: true },
    ruinS: { name: '草甸棄屋', body: '舍', label: '棄屋', owner: null, interior: 'ruin', ruin: true },
    ghead: { name: '葛老家', body: '宅', label: '葛老家', owner: 'ge', interior: 'farm', region: 'lu' },
    hunter: { name: '獵戶家', body: '舍', label: '獵戶家', owner: 'hu', interior: 'hunter', region: 'lu' },
    weave: { name: '織坊', body: '坊', label: '織坊', owner: 'xian', interior: 'weave', region: 'lu' }
  };
  // 棄屋箱底的東西（一次）與信
  D.RUIN_LOOT = {
    ruinW: { coins: 4, items: { '骨': 1 }, note: '箱底壓著一封泛黃的信：「今年雨水少，我們搬去東北的蘆灣投靠親戚。屋子留給後來的人。」' },
    ruinN: { coins: 3, items: { '皮': 1 }, note: '箱底刻著幾個字：「北嶺的狼夜裡會下山，莫在外頭過夜。」' },
    ruinS: { coins: 6, items: {}, note: '箱底有張字條：「草甸的野牛性子烈，別去招惹。」' }
  };

  // 屋內：# 牆、. 地、D 門、N 主人的位置，其他是家具（見 FURN）
  D.INTERIORS = {
    home: ['#########', '#B..C..S#', '#.......#', '#...T..Q#', '#.......#', '#.......#', '####D####'],
    ruin: ['#######', '#B.Z.O#', '#.....#', '#Z..T.#', '###D###'],
    hunter: ['#########', '#B..V..S#', '#.N.....#', '#...T..V#', '#.......#', '####D####'],
    weave: ['#########', '#L..L..B#', '#.N.....#', '#...T...#', '#.......#', '####D####'],
    farm: ['#########', '#B..A..S#', '#.N.....#', '#...T..F#', '#.......#', '####D####'],
    tea: ['###########', '#K.N...F..#', '#.........#', '#.Y..Y..Y.#', '#.U..U..U.#', '#.........#', '#####D#####'],
    herb: ['#########', '#H.N...R#', '#.......#', '#.T...A.#', '#.......#', '#.......#', '####D####'],
    wood: ['#########', '#W.W..J.#', '#.......#', '#.N..J..#', '#.......#', '#.W.....#', '####D####'],
    inn: ['###########', '#B.B.B..F.#', '#.........#', '#..T..T...#', '#.N.......#', '#.........#', '#####D#####'],
    fishhome: ['#########', '#B..X..S#', '#.N.....#', '#...T..F#', '#.......#', '####D####'],
    pottery: ['#########', '#B..P.P.#', '#.......#', '#.N..G..#', '#.......#', '#...T..S#', '####D####']
  };
  D.FURN = {
    B: { ch: '床', ink: '#6a4a33' }, S: { ch: '灶', ink: '#8f3a24' }, C: { ch: '櫃', ink: '#6a4a33' }, T: { ch: '桌', ink: '#6a4a33' },
    U: { ch: '凳', ink: '#7a5a40' }, Y: { ch: '茶', ink: '#3f6a40' }, K: { ch: '爐', ink: '#8f3a24' }, H: { ch: '藥', ink: '#3f6a2a' },
    R: { ch: '榻', ink: '#6a4a33' }, W: { ch: '木', ink: '#7a5532' }, J: { ch: '案', ink: '#6a4a33' }, P: { ch: '陶', ink: '#9a5a35' },
    G: { ch: '窯', ink: '#8f3a24' }, X: { ch: '網', ink: '#3f6474' }, F: { ch: '缸', ink: '#4f5f66' }, A: { ch: '簍', ink: '#7a6a40' },
    Q: { ch: '臼', ink: '#5f5c56' }, O: { ch: '箱', ink: '#6a4a33' }, Z: { ch: '塵', ink: '#9a8f80' }, V: { ch: '皮', ink: '#8a5a2a' }, L: { ch: '機', ink: '#6a4a5a' }
  };

  // ---------- 村民 ----------
  // 作息：[開始分鐘, 去處, 在做什麼, 說話挑哪一句]。去處：'in'（自己屋裡）、'in:建築'、地點名、'visit'（輪流去鄰居家），
  // 或 ['wander', 地點...]（每四十分鐘換一處）。地點名由 worldgen 算出（spots）。每天各人會錯開幾分鐘。
  D.NPCS = [
    {
      id: 'ahe', name: '阿禾', ch: '農', ink: '#4f6420', home: 'ahe', need: { item: '魚', n: 1 },
      about: '做事穩，照料村西的田。', helped: '田溝清過了，每片田每天多收一回米。',
      sched: [[0, 'in', '睡著', 'sleep'], [360, 'in', '吃早飯', 'home'], [420, 'field1', '鋤田', 'work'], [660, 'fieldShade', '在田埂上吃午飯', 'rest'], [720, 'field2', '看田裡的水', 'work'],
        [840, 'market1', '趕集換鹽', 'market'], [960, 'in:tea', '在茶肆喝茶閒談', 'tea'], [1050, 'field1', '收工前再看一眼田', 'work'], [1110, 'in', '回家吃晚飯', 'home'], [1260, 'in', '睡著', 'sleep']]
    },
    {
      id: 'zhou', name: '小舟', ch: '漁', ink: '#2c5866', home: 'fish', need: { item: '木', n: 2 },
      about: '住溪東，天天走溪橋過來趕集。', helped: '漁具修好了，溪邊與渡口每處每天多收一回魚。',
      sched: [[0, 'in', '睡著', 'sleep'], [360, 'in', '吃早飯', 'home'], [420, 'fishBank', '在溪邊撒網', 'work'], [600, 'pierEnd', '到渡口收網', 'pier'], [660, 'in', '回家吃午飯', 'home'],
        [720, 'market2', '在集上賣魚', 'market'], [930, 'bridgeW', '在橋頭跟人聊天', 'chat'], [1020, 'fishBank', '在溪邊補網', 'work'], [1110, 'in', '回家吃晚飯', 'home'], [1260, 'in', '睡著', 'sleep']]
    },
    {
      id: 'lu', name: '魯生', ch: '匠', ink: '#6a4425', home: 'wood', need: { item: '石', n: 2 },
      about: '替鄉親修木器，南街的新屋由他主持。', helped: '交給他的石頭，他都拿去南街打地基。',
      sched: [[0, 'in', '睡著', 'sleep'], [360, 'in', '吃早飯', 'home'], [420, 'woodYard', '在木坊前劈木料', 'work'], [600, 'plotSide', '在南街量地', 'plot'], [660, 'in:tea', '在茶肆吃午飯', 'tea'],
        [720, 'in', '在木坊裡做工', 'work'], [900, 'market3', '在集上買釘子', 'market'], [1020, 'woodYard', '收拾木料', 'work'], [1110, 'in', '回家吃晚飯', 'home'], [1260, 'in', '睡著', 'sleep']]
    },
    {
      id: 'gui', name: '桂婆', ch: '婆', ink: '#663a55', home: 'tea', need: { item: '水', n: 2 },
      about: '燒水開茶肆，村裡的人她都認得。', helped: '來茶肆喝茶、買茶葉都算你便宜些。',
      sched: [[0, 'in', '睡著', 'sleep'], [360, 'in', '生火燒水', 'shop'], [420, 'wellSide', '在井邊打水', 'well'], [500, 'teaFront', '掃茶肆門口', 'sweep'], [540, 'in', '看店', 'shop'],
        [660, 'in', '吃午飯', 'shop'], [720, 'in', '招呼茶客', 'shop'], [1020, 'market4', '到集上買點心', 'market'], [1080, 'in', '收拾茶肆', 'home'], [1290, 'in', '睡著', 'sleep']]
    },
    {
      id: 'qing', name: '青嵐', ch: '醫', ink: '#2f6450', home: 'herb', need: { item: '草', n: 2 },
      about: '曬草藥、照看村裡人的身子。', helped: '來草堂看身子，診金算你一半。',
      sched: [[0, 'in', '睡著', 'sleep'], [360, 'in', '吃早飯', 'home'], [420, 'herbField', '在田邊採草藥', 'gather'], [570, 'herbYard', '在草堂前曬草藥', 'dry'], [660, 'in', '吃午飯', 'home'],
        [720, 'in', '在草堂看診', 'clinic'], [870, 'visit', '出門去看看鄰居', 'visit'], [960, 'market1', '在集上替人看看', 'market'], [1050, 'in', '整理藥櫃', 'home'], [1260, 'in', '睡著', 'sleep']]
    },
    {
      id: 'yun', name: '雲客', ch: '客', ink: '#3e4b6e', home: 'inn', need: { item: '茶', n: 1 },
      about: '住在客棧的外地人，喜歡沿街走走。', helped: '喝了你的茶，會告訴你這一帶一處好地方。',
      sched: [[0, 'in', '睡著', 'sleep'], [420, 'in', '慢慢起身', 'home'], [480, ['wander', 'pierEnd', 'bridgeE', 'wellSide', 'boardFront'], '沿街走走', 'walk'], [660, 'in:tea', '在茶肆吃午飯', 'tea'],
        [750, 'boardFront', '在讀榜', 'board'], [810, ['wander', 'market2', 'teaFront', 'pierEnd'], '逛集', 'market'], [1080, 'pierEnd', '在渡口看{水}', 'sea'], [1140, 'in', '回客棧歇著', 'home'], [1290, 'in', '睡著', 'sleep']]
    },
    {
      id: 'tao', name: '陶娘', ch: '陶', ink: '#8a4a2a', home: 'nova', need: { item: '米', n: 2 }, late: true,
      about: '新屋落成後搬來的陶匠。', helped: '答應等窯火旺了，燒個碗送你。（陶作還沒做進來）',
      sched: [[0, 'in', '睡著', 'sleep'], [360, 'in', '吃早飯', 'home'], [420, 'clayBank', '在溪邊挖陶土', 'clay'], [600, 'novaFront', '在門前捏陶', 'craft'], [660, 'in', '吃午飯', 'home'],
        [720, 'novaFront', '在門前做陶器', 'craft'], [870, 'market3', '在集上擺陶器', 'market'], [1050, 'in:tea', '在茶肆喝茶', 'tea'], [1110, 'in', '回家吃晚飯', 'home'], [1260, 'in', '睡著', 'sleep']]
    },
    // 過路貨郎：只在他來的日子出現，從渡口上岸、在集上擺攤、傍晚搭船走
    {
      id: 'fan', name: '老范', ch: '販', ink: '#5a4a7a', home: null, visitor: true, need: { item: '米', n: 2 },
      about: '搭船往來各地的貨郎，隔幾天來村集擺一回攤。', helped: '商路開了：往後每三天來一回。',
      sched: [[0, 'away', '不在這一帶', 'away'], [420, 'pierEnd', '剛下船', 'walk'], [450, 'marketP', '在集上擺攤', 'market'], [1020, 'pierEnd', '收攤回船上', 'walk'], [1075, 'away', '搭船走了', 'away']]
    },
    // 蘆灣村（東北山谷）：山口打通前，他們在山那邊過自己的日子
    {
      id: 'ge', name: '葛老', ch: '長', ink: '#5a4a2a', home: 'ghead', region: 'lu', need: { item: '米', n: 3 },
      about: '蘆灣村的村長，鬍子白了一半。', helped: '答應往後兩村有事互相照應。（兩村的往來還沒做進來）',
      sched: [[0, 'in', '睡著', 'sleep'], [360, 'in', '吃早飯', 'home'], [450, 'luWell', '在井邊跟人說話', 'well'], [540, 'luField', '看田', 'work'], [660, 'in', '吃午飯', 'home'],
        [750, 'luShore', '在灣邊看船', 'sea'], [900, 'luWell', '在井邊歇著', 'well'], [1080, 'in', '回家吃晚飯', 'home'], [1260, 'in', '睡著', 'sleep']]
    },
    {
      id: 'hu', name: '石虎', ch: '獵', ink: '#2f4a3a', home: 'hunter', region: 'lu', need: { item: '骨', n: 2 },
      about: '蘆灣村的獵戶，山裡的野獸他最熟。', helped: '送了你一把舊獵刀。',
      sched: [[0, 'in', '睡著', 'sleep'], [330, 'in', '磨刀', 'home'], [400, 'luGate', '在山口那邊巡看', 'work'], [660, 'in', '吃午飯', 'home'], [720, 'hunterYard', '在門前硝皮', 'craft'],
        [960, 'luWell', '在井邊跟人聊天', 'chat'], [1110, 'in', '回家吃晚飯', 'home'], [1260, 'in', '睡著', 'sleep']]
    },
    {
      id: 'xian', name: '阿線', ch: '織', ink: '#7a3a5a', home: 'weave', region: 'lu', need: { item: '皮', n: 3 },
      about: '蘆灣村織坊的織娘，手巧。', helped: '替你縫了一件皮襖，野獸咬上來只疼七成。',
      sched: [[0, 'in', '睡著', 'sleep'], [360, 'in', '吃早飯', 'home'], [420, 'in', '織布', 'work'], [660, 'in', '吃午飯', 'home'], [780, 'luWell', '在井邊打水', 'well'],
        [840, 'in', '織布', 'work'], [1020, 'luShore', '在灣邊洗布', 'wash'], [1110, 'in', '回家吃晚飯', 'home'], [1260, 'in', '睡著', 'sleep']]
    },
    // 試做：禁字令。縣裡派來的官差，貼告示的那天來，之後隔天來巡一回；他沒有想要的東西，只會問話
    {
      id: 'cha', name: '官差', ch: '差', ink: '#7a2a2a', home: null, visitor: true, official: true, late: true, need: null,
      about: '縣裡派來的差人，貼告示、四處查問誰說了那個字。', helped: '',
      sched: [[0, 'away', '在縣裡', 'away'], [600, 'pierEnd', '剛下船', 'walk'], [640, 'boardFront', '在榜前看告示', 'board'], [700, ['wander', 'teaFront', 'marketP', 'wellSide', 'bridgeW'], '四處查看', 'patrol'],
        [840, 'teaFront', '在茶肆門口歇腳，聽人說話', 'tea'], [960, ['wander', 'fishBank', 'marketP', 'pierRoot'], '四處查看', 'patrol'], [1050, 'pierEnd', '回船上', 'walk'], [1080, 'away', '回縣裡了', 'away']]
    }
  ];
  // 地點的白話名（村民「往哪裡去」用）
  D.SPOT_NAME = {
    field1: '田裡', field2: '田裡', fieldShade: '田埂', fishBank: '溪邊', pierEnd: '渡口', pierRoot: '渡口', market1: '集上', market2: '集上', market3: '集上', market4: '集上',
    bridgeW: '橋頭', bridgeE: '橋頭', woodYard: '木坊前', plotSide: '南街', novaFront: '南街', wellSide: '井邊', teaFront: '茶肆門口', herbField: '田邊草地', herbYard: '草堂前',
    clayBank: '溪邊石灘', boardFront: '榜前', aheFront: '阿禾家', zhouFront: '小舟家',
    marketP: '集上', luWell: '井邊', luField: '田裡', luShore: '灣邊', luGate: '山口', hunterYard: '獵戶家門前'
  };

  // ---------- 對白 ----------
  // 依此刻在做的事挑一句；need* 是請求；thanks1 是第一次幫忙（會帶出持續效果）；house 是新屋落成後第一次見面
  D.TALK = {
    cha: {
      hello: ['奉縣尊之命辦差。告示看過了吧？', '我只是辦差的，別為難我，也別讓我為難。'],
      board: '告示貼在這裡，自己看清楚。', patrol: '四處走走，聽聽大家都說些什麼。', tea: '茶肆人多，話也多。', walk: '差事辦完就走。', away: '',
      ask: '你可聽見有誰說了那個字？', thanks: '好。縣尊不會虧待守規矩的人。', deny: '是嗎？那就好。', none: '沒事就別在我跟前晃。'
    },
    ahe: {
      hello: ['早。我是阿禾，就住村西那間農家。', '來啦！今天田裡的水剛好。', '是你啊，坐，田埂上涼快。'],
      work: '趁早把這片田鋤一鋤，日頭上來就熱了。', rest: '田埂上吃飯，風吹著舒服。', market: '來集上換點鹽，順便聽聽消息。', tea: '忙了一天，喝口熱茶最舒服。', home: '天暗了，明天再說吧。',
      need1: '這幾天光顧著田，家裡沒魚了。你要是收到魚，分我一條好嗎？',
      need: '今天也想吃口魚。有的話，給我一條吧。',
      thanks1: '太好了！吃飽才有力氣。我這就把田溝清一清，往後田裡收成好些，你每片田也能多收一回米。',
      thanks: '又麻煩你了，這幾文錢你收著。', done: '今天的魚夠吃了，謝謝你。',
      house: '南街多了一戶人家，晚上看過去燈也多了一盞。',
      edict: ['以後跟小舟換那個，得小聲點。', '我嘴笨，就怕哪天說溜了。', '告示上那個字少了幾點，看著怪難受的。'],
      slip: '家裡又沒\uE000魚了……啊。你就當我沒聽見，不，當我沒說。', remind: '……我知道，我知道。謝謝你。'
    },
    zhou: {
      hello: ['我是小舟，住溪東，天天走橋過來。', '喲，今天魚多，心情好。', '你來得巧，剛收完一網。'],
      work: '這段溪水緩，魚都愛躲在石頭邊。', pier: '渡口水深，網要下得遠一點。', market: '新鮮的魚喔！', chat: '橋頭人來人往，站一會兒什麼都聽得到。', home: '收網了，明天一早再來。',
      need1: '我的漁具壞了好幾處，得用木頭修。你能幫我找兩塊木頭嗎？',
      need: '漁具又有一處鬆了，還想要兩塊木頭。',
      thanks1: '這下漁具修得好了！往後溪邊、渡口的魚會多一些，你每處也能多收一回。',
      thanks: '木頭剛好用得上，謝了。', done: '今天的木頭夠了，改天再說。',
      house: '南街那間屋蓋得真快，我從橋上都看得到。',
      edict: ['我打了半輩子的那個，現在連名字都不能叫了。', '集上不收了，帳上寫不得。我只好自己留著吃，或偷偷送人。', '網還是得撒，水裡的東西可不管縣太爺姓什麼。'],
      idle: '集上不收了……我在這裡坐一會兒。',
      slip: '今天這網的\uE000魚又肥又……啊，不，是『尾』，是『尾』。你沒聽見吧？', remind: '我知道。嘴巴跟手一樣，幾十年的習慣，改不過來。'
    },
    lu: {
      edict: ['我是做木工的，不識幾個字，倒也省事。', '誰愛說什麼說什麼，我耳朵不好。'],
      hello: ['我是魯生，鄉親的木器壞了都找我。', '來看看我新刨的木板？', '手上有活，邊做邊聊。'],
      work: '木頭要順著紋理劈，才不會裂。', plot: '南街這塊地平整，蓋屋正好。', tea: '吃飽了下午才有力氣。', market: '釘子又漲價了。', home: '今天的活做完了。',
      need1: '南街要蓋新屋，地基還缺石頭。給我兩塊石頭，我直接拿去打地基。',
      need: '石頭總是不嫌多，還有的話給我兩塊吧。',
      needDone: '新屋蓋好了，石頭我留著修井台。給我兩塊吧。',
      thanks1: '好石頭！我這就送去南街打地基。',
      thanks: '石頭收下了。', done: '今天的石頭夠了。',
      house: '屋總算立起來了，往後陶娘就是咱們的鄰居。'
    },
    gui: {
      hello: ['我是桂婆，茶肆是我開的。村裡誰家有什麼事，我大概都知道。', '來喝茶？位子還有。', '孩子，今天累不累？'],
      well: '一天的茶，從這兩桶水開始。', sweep: '門口掃乾淨，客人才肯進來。', shop: '坐吧，茶馬上好。', market: '買點糕，晚上配茶。', home: '茶肆打烊了，明天請早。',
      need1: '井邊來回跑，這把老骨頭有點吃不消。你能幫我汲兩桶水來嗎？',
      need: '今天的水又不太夠，再幫我汲兩桶吧。',
      thanks1: '好孩子！往後來喝茶，我算你便宜些，茶葉也一樣。',
      thanks: '有你幫忙，茶肆今天不愁水了。', done: '今天的水夠了，坐下喝口茶吧。',
      house: '南街添了新屋，茶肆也多了位客人。',
      edict: ['茶肆人多嘴雜，最近大家說話都慢半拍。', '孩子，官差來的時候，少說話多喝茶。', '我年輕時也遇過避諱，忍一忍，總會過去的。'],
      slip: '昨天小舟送來的\uE000魚，我拿來煮湯——哎喲，我這張嘴。', remind: '老了，嘴比腦子快。你是好孩子。',
      rumor: '你聽說了沒有？{who}說溜了嘴，就是那個字。……你可別往外說。'
    },
    qing: {
      edict: ['我只管看病，不管別人嘴裡說了什麼。', '人燒糊塗了說什麼，我一個字也不記。'],
      hello: ['我叫青嵐，在草堂替大家看身子。', '臉色不錯，有好好吃飯吧？', '今天的太陽曬藥正好。'],
      gather: '這種草曬乾了能退火。', dry: '太陽好，藥草乾得快。', clinic: '哪裡不舒服？坐下我看看。', visit: '我去看看鄰居，最近天氣忽冷忽熱。', market: '集上人多，順便替大家看看。', home: '草堂今天休息了。',
      need1: '藥草用得快，你要是路過草地，幫我割兩把草好嗎？',
      need: '今天的藥草又用完了，再兩把草就好。',
      thanks1: '幫了大忙！往後來草堂，診金算你一半。',
      thanks: '這些草夠撐一天了。', done: '今天的草夠了，謝謝。',
      house: '陶娘搬來了，改天我去替她看看，搬家最累人。'
    },
    yun: {
      edict: ['外頭也是這樣，換一個官，就換一批不能說的字。', '我在別的縣見過，到後來連自己的名字都得改。'], rumor: '我在茶肆聽人說，{who}說了那個字。這種話傳得最快。',
      hello: ['我叫雲客，走過不少地方，這一帶我還沒看夠。', '你也出來走走？', '這村子的路彎彎曲曲，倒比城裡的街好走。'],
      walk: '這條路彎來彎去，走著走著就到了。', board: '南街要添屋？這村子還在長呢。', market: '集上的東西不多，人倒是熱鬧。', sea: '從渡口看出去，{水}面一層一層的。', tea: '桂婆的茶，我在別處沒喝過。', home: '天晚了，回客棧歇歇腿。',
      need1: '想念桂婆的茶了。你若有一包茶，分我一些，我告訴你些這一帶的事。',
      need: '茶喝完了。再有一包茶的話，我還有別的事可以告訴你。',
      thanks1: '好茶！作為回報，跟你說個地方：',
      thanks: '這包茶我收下了。再說個地方：', thanksNone: '這包茶我收下了。這一帶我知道的地方，你都去過了。',
      done: '今天的茶夠喝了。',
      house: '我在榜上看著它從無到有，如今真住進人了。'
    },
    tao: {
      edict: ['我才剛搬來，就遇上這種事。'],
      hello: ['我是陶娘，剛搬來，往後請多照顧。', '你看這個罐子，歪了一點，不過能用。', '溪邊的土真好，細得很。'],
      clay: '溪邊的土細，燒出來的碗不容易裂。', craft: '先捏個碗，再捏個罐。', market: '陶器擺出來，有人看就好。', tea: '桂婆的茶配點心，剛好。', home: '窯火要守著，今天不出門了。',
      need1: '家裡米缸見底了，給我兩把米好嗎？',
      need: '米又吃完了，再給我兩把吧。',
      thanks1: '謝謝你！等窯火旺了，我燒個碗送你。',
      thanks: '米收下了，今晚煮粥。', done: '今天的米夠了。',
      house: '這間屋是大家一起湊出來的，我會好好住。'
    },
    fan: {
      edict: ['這東西……我不問它叫什麼。兩文，收了。', '城裡更嚴，有人因為一個字丟了攤子。'],
      hello: ['我是老范，跑船賣貨的。這裡我隔幾天來一回。', '來看看，刀、藥膏，都是對岸帶來的。', '今天風順，船來得早。'],
      walk: '船靠岸了，貨得一擔一擔挑上來。', market: '刀、藥膏，要的趁早；皮、肉、骨粉我也收，價錢比集上好。', home: '今天的生意做完了。',
      need1: '這一趟路上的乾糧吃光了。你要是有米，給我兩把，回頭我常來。',
      need: '路上還得吃，再給我兩把米吧。',
      thanks1: '好！這份情我記著。往後我每三天來一回，村裡要什麼，我從對岸帶過來。',
      thanks: '米收下了，路上不怕餓。', done: '今天的米夠了。',
      house: '你們村添了新屋？下回我帶幾樣家用的來。'
    },
    ge: {
      hello: ['外頭的人？山口崩了這麼久，你是怎麼過來的？我是葛老，這兒的村長。', '來啦，坐。', '山那邊的村子近來可好？'],
      well: '井邊人多，話也多。', work: '灣邊的田薄，收成一向不好。', sea: '從前船多，如今一個月見不到幾艘。', home: '天晚了，回去路上小心狼。',
      need1: '灣邊的田薄，今年的米又不夠吃。你們村若有米，給我三把，我記你一份情。',
      need: '米還是不太夠，再給三把吧。',
      thanks1: '好，好。往後兩村就是鄰居了，有事互相照應。',
      thanks: '這份米，我替村裡收下。', done: '今天的米夠了，多謝。',
      house: '聽說你們南街添了新屋，熱鬧。'
    },
    hu: {
      hello: ['石虎。打獵的。', '山裡的狼最近多了，晚上別在外頭晃。', '野豬衝過來時，往旁邊閃。'],
      work: '這幾天山口外頭有狼的腳印。', craft: '皮要先刮乾淨，再用灰水泡。', chat: '野牛看著笨，被惹毛了跑得比你想得快。', home: '收工了。',
      need1: '箭頭快用完了，狼骨、豬骨磨的最好。給我兩塊骨頭，我送你一樣好東西。',
      need: '骨頭總是不夠用，再給兩塊吧。',
      thanks1: '拿去，這把舊獵刀還利。比柴刀趁手。',
      thanks: '骨頭收下了。', done: '今天的骨頭夠了。',
      house: '你們那邊的事，我在山口都聽說了。'
    },
    xian: {
      hello: ['我是阿線，在織坊織布。', '你這身衣裳該補了。', '灣邊的水洗布最乾淨。'],
      work: '經線要繃緊，緯線要打密。', well: '打水洗布，一天跑好幾趟。', wash: '布泡在灣水裡，曬起來特別白。', home: '天黑了，燈下織不好。',
      need1: '冬天快到了，村裡想縫幾件皮襖。給我三張皮，我先替你縫一件。',
      need: '皮還差一些，再給三張吧。',
      thanks1: '量好了，穿上試試。野獸咬上來，有這層皮擋著，疼也少三成。',
      thanks: '皮收下了，夠縫半件了。', done: '今天的皮夠了。',
      house: '新屋落成？真好。'
    }
  };
  // 當上村長之後，大家打招呼的頭一句
  D.HEAD_GREET = '村長，';

  // 茶肆閒談：依村裡的情況挑一句
  D.GOSSIP = {
    zhouNeed: '聽說小舟的漁具壞了，網都補不起來，正缺木頭。',
    luNeed: '魯生說南街那塊地還缺石頭，打不了地基。',
    aheNeed: '阿禾這幾天光顧著田，家裡連魚都沒得吃。',
    quietNeed: '青嵐的藥草用得快，常託人去草地割草。',
    project: '榜上寫著南街添屋，還缺些材料，大家正湊著呢。',
    built: '南街的新屋住進了陶娘，聽說她捏的碗挺好看。',
    north: '北嶺那邊石頭多，就是路遠，得沿著溪往北走上好一陣子。',
    west: '西林的樹又高又密，進去可別迷了路。',
    meadow: '西南草甸開花的時候，整片都是香的。',
    rain: '下雨天，來茶肆的人就多。',
    peddler: '渡口隔幾天會靠一艘貨船，船上的老范賣刀賣藥膏，也收皮肉。',
    ruins: '野地裡有幾間沒人住的舊屋，從前的人搬走了。修一修還能住。',
    luwan: '東北山那邊從前有個蘆灣村，山口崩了以後，就沒人過去了。',
    beasts: '野豬夜裡會下山拱田，阿禾為這事頭疼得很。',
    head: '大夥說，村裡的事該有個人出來帶頭。'
  };

  // 野外的地方（worldgen 依此放置）；far：離村子遠，第一次在那裡採集會長膽氣
  D.AREAS = {
    copse: { name: '村北林', kind: 'wood', tip: '村北有片小林子，伐木最近。' },
    stony: { name: '溪畔石灘', kind: 'stone', tip: '溪邊有片石灘，撿石頭不必走遠。' },
    meadowNear: { name: '田邊草地', kind: 'grass', tip: '田邊的草長得好。' },
    creek: { name: '青溪', kind: 'fish', tip: '青溪在村東，水緩魚多。' },
    pier: { name: '渡口', kind: 'fish', tip: '渡口的水深，魚也大。' },
    north: { name: '北嶺', kind: 'stone', tip: '沿著青溪往北走到源頭，北嶺的石坡上石頭多得撿不完。' },
    west: { name: '西林', kind: 'wood', tip: '往西過了西澗有片大林子，叫西林，好木頭都在那裡。' },
    bamboo: { name: '竹溪', kind: 'wood', tip: '青溪上游東岸有片竹林，竹子也能當木料。' },
    eastwood: { name: '東林', kind: 'wood', tip: '過了溪往東走，有片東林，很少人去。' },
    meadow: { name: '西南草甸', kind: 'grass', tip: '村子西南有片草甸，草又多又嫩，青嵐說那裡的草藥最好。' },
    cape: { name: '{岬}', kind: 'fish', tip: '往東沿著{水}邊走，有一處{岬}，浪大，魚也肥。' },
    westcreek: { name: '西澗', kind: 'fish', tip: '西邊的西澗水清，魚多，就是要走一段路。' },
    lucove: { name: '蘆灣', kind: 'fish', tip: '蘆灣村就在灣邊，水淺魚多。' }
  };
  // 不是採集處的地名（地圖上寫名字、雲客會說起）
  D.PLACES = {
    luwan: { name: '蘆灣村', tip: '東北的山後面從前有個蘆灣村，山口崩了以後就斷了往來。哪天山口打通了，可以去看看。' },
    gate: { name: '東北山口', tip: '' }
  };

  // ---------- 試做：禁字令（文字版反烏托邦的小試驗） ----------
  // 新任縣尊姓「余」，「魚」與尊諱同音，縣裡貼出告示：說話改稱「尾」，書寫一律缺筆，帳上不得記這樣東西。
  // 說溜了嘴的事會在村民之間傳開，傳到官差耳裡就要罰。
  D.EDICT = {
    ch: '魚', say: '尾',
    quebi: { '魚': 'bottom', '漁': 'right' },   // 寫出來缺筆的字：魚缺底下四點，漁缺右下
    speech: [['打魚', '下網'], ['捕魚', '下網'], ['漁具', '網具'], ['漁網', '網子'], ['漁家', '小舟家'], ['魚', '尾'], ['漁', '網']],   // 說話時改口
    postAt: 660,          // 第一回來的那天，幾點貼出告示
    every: 2,             // 之後隔幾天來巡一回
    reckonAt: 1050,       // 官差回船前，把知道的事算清楚
    slip: { zhou: 0.5, ahe: 0.25, gui: 0.2 },   // 和你說話時說溜嘴的機會（一天最多一次；小舟第一回一定會）
    spread: { gui: 0.45, yun: 0.35, ahe: 0.2, zhou: 0.15, tao: 0.15, lu: 0, qing: 0 },   // 每半個時辰，和別人待在一起時把事說出去的機會
    tell: { gui: 0.3, yun: 0.45, ahe: 0.12, zhou: 0.08, tao: 0.1, lu: 0, qing: 0 },     // 碰到官差時說出去的機會
    hear: 0.7,            // 你身邊的人聽見的機會
    fine: 12, reward: 6, detainDays: 2, blackPrice: 2,
    // 告示是寫的，不是說的：引號用『』，免得被當成說話改口
    notice: ['縣正堂告示', '新任縣尊姓余，『魚』字與尊諱同音，自即日起闔縣避諱：',
      '一、言說之間，凡『魚』一律改稱『尾』。', '二、凡書寫，『魚』字與帶『魚』之字，一律缺筆。', '三、市集帳簿不得登載此物，不得買賣。',
      '四、違者罰錢十二文，記名一次；記名再犯，押縣候審。知情不報者同罪。']
  };

  // ---------- 地勢用語：字串裡的 {水}、{岬} 換成這張圖的說法（海、江、湖……） ----------
  const GEO_SLOTS = [];
  (function collect(o) {
    for (const k in o) { const v = o[k]; if (typeof v === 'string') { if (/\{.\}/.test(v)) GEO_SLOTS.push([o, k, v]); } else if (v && typeof v === 'object') collect(v); }
  })({ ITEM_INFO: D.ITEM_INFO, PROJECTS: D.PROJECTS, NPCS: D.NPCS, TALK: D.TALK, GOSSIP: D.GOSSIP, AREAS: D.AREAS, PLACES: D.PLACES, RUIN_LOOT: D.RUIN_LOOT });
  D.applyGeo = function (geo) {
    const words = { '水': geo.water, '岬': geo.cape };
    for (const [o, k, v] of GEO_SLOTS) o[k] = v.replace(/\{(.)\}/g, (m, w) => words[w] || m);
    TERR[T.DEEP].ch = geo.water;   // 大水寫成「海」「江」或「湖」
  };
  D.applyGeo(D.GEO.island);

  root.D = D;
})(typeof window !== 'undefined' ? window : globalThis);
