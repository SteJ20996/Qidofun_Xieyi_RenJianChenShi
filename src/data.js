// data.js —— 規則表：地形、物資、建築、屋內、村民、作息、對白
// 字就是物：地形與物件的鍵都是它在畫面上寫出來的那個字。
(function (root) {
  'use strict';
  const D = {};

  D.MAP_VER = 1;          // 地圖版本：改了生成規則就加一，舊存檔讀進來時會檢查位置
  D.SAVE_KEY = 'xieyi.renjian.save.v1';
  D.W = 300; D.H = 300;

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
  D.T = T; D.TERR = TERR;
  D.isWater = (t) => t === T.DEEP || t === T.SHALLOW || t === T.STREAM || t === T.SPRING;

  // ---------- 物資 ----------
  D.ITEMS = ['米', '魚', '木', '石', '草', '水', '茶'];
  D.ITEM_INFO = {
    '米': '田裡收的米。可以在自己的灶上煮成飯，也可以送人。',
    '魚': '溪邊、渡口或海邊收的魚。烤了好吃，也是阿禾想要的。',
    '木': '林子裡伐的木頭。修漁具、蓋屋都用得上。',
    '石': '石坡上撿的石頭。打地基用。',
    '草': '草地上割的草。能當草藥，也能當茅草蓋屋頂。',
    '水': '井裡汲的水。茶肆用得很兇。',
    '茶': '在茶肆買的一包茶葉。'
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
  D.MIN_PER_SEC = 4 / 3;      // 真實一秒＝遊戲一分二十秒；一個時辰（遊戲一小時）約四十五秒
  D.START_MIN = 6 * 60 + 40;
  D.NPC_SPEED = 2.4;           // 村民每遊戲分鐘走幾格
  D.PLAYER_SPEED = 6.2;        // 玩家每真實秒走幾格
  D.TRAIL_AT = 26;             // 草地被踩幾回就留下小徑
  D.EXPLORE_R = 13;

  // ---------- 價錢（文） ----------
  D.PRICE = { tea: 2, teaCheap: 1, leaf: 3, leafCheap: 2, clinic: 4, clinicCheap: 2, innRest: 2 };
  D.MARKET_SELL = { '米': 1, '魚': 2, '木': 1, '石': 1, '草': 1 };   // 你賣給集上
  D.MARKET_BUY = { '米': 2, '魚': 3 };                               // 你在集上買

  // ---------- 共同建設 ----------
  D.PROJECT = { name: '南街添屋', need: { '木': 2, '石': 2, '草': 2 } };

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
    nova: { name: '新屋', body: '舍', label: '陶娘家', owner: 'tao', interior: 'pottery', planned: true }
  };

  // 屋內：# 牆、. 地、D 門、N 主人的位置，其他是家具（見 FURN）
  D.INTERIORS = {
    home: ['#########', '#B..C..S#', '#.......#', '#...T...#', '#.......#', '#.......#', '####D####'],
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
    G: { ch: '窯', ink: '#8f3a24' }, X: { ch: '網', ink: '#3f6474' }, F: { ch: '缸', ink: '#4f5f66' }, A: { ch: '簍', ink: '#7a6a40' }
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
      about: '住在客棧的外地人，喜歡沿街走走。', helped: '喝了你的茶，會告訴你島上一處好地方。',
      sched: [[0, 'in', '睡著', 'sleep'], [420, 'in', '慢慢起身', 'home'], [480, ['wander', 'pierEnd', 'bridgeE', 'wellSide', 'boardFront'], '沿街走走', 'walk'], [660, 'in:tea', '在茶肆吃午飯', 'tea'],
        [750, 'boardFront', '在讀榜', 'board'], [810, ['wander', 'market2', 'teaFront', 'pierEnd'], '逛集', 'market'], [1080, 'pierEnd', '在渡口看海', 'sea'], [1140, 'in', '回客棧歇著', 'home'], [1290, 'in', '睡著', 'sleep']]
    },
    {
      id: 'tao', name: '陶娘', ch: '陶', ink: '#8a4a2a', home: 'nova', need: { item: '米', n: 2 }, late: true,
      about: '新屋落成後搬來的陶匠。', helped: '答應等窯火旺了，燒個碗送你。（陶作還沒做進來）',
      sched: [[0, 'in', '睡著', 'sleep'], [360, 'in', '吃早飯', 'home'], [420, 'clayBank', '在溪邊挖陶土', 'clay'], [600, 'novaFront', '在門前捏陶', 'craft'], [660, 'in', '吃午飯', 'home'],
        [720, 'novaFront', '在門前做陶器', 'craft'], [870, 'market3', '在集上擺陶器', 'market'], [1050, 'in:tea', '在茶肆喝茶', 'tea'], [1110, 'in', '回家吃晚飯', 'home'], [1260, 'in', '睡著', 'sleep']]
    }
  ];
  // 地點的白話名（村民「往哪裡去」用）
  D.SPOT_NAME = {
    field1: '田裡', field2: '田裡', fieldShade: '田埂', fishBank: '溪邊', pierEnd: '渡口', pierRoot: '渡口', market1: '集上', market2: '集上', market3: '集上', market4: '集上',
    bridgeW: '橋頭', bridgeE: '橋頭', woodYard: '木坊前', plotSide: '南街', novaFront: '南街', wellSide: '井邊', teaFront: '茶肆門口', herbField: '田邊草地', herbYard: '草堂前',
    clayBank: '溪邊石灘', boardFront: '榜前', aheFront: '阿禾家', zhouFront: '小舟家'
  };

  // ---------- 對白 ----------
  // 依此刻在做的事挑一句；need* 是請求；thanks1 是第一次幫忙（會帶出持續效果）；house 是新屋落成後第一次見面
  D.TALK = {
    ahe: {
      hello: ['早。我是阿禾，就住村西那間農家。', '來啦！今天田裡的水剛好。', '是你啊，坐，田埂上涼快。'],
      work: '趁早把這片田鋤一鋤，日頭上來就熱了。', rest: '田埂上吃飯，風吹著舒服。', market: '來集上換點鹽，順便聽聽消息。', tea: '忙了一天，喝口熱茶最舒服。', home: '天暗了，明天再說吧。',
      need1: '這幾天光顧著田，家裡沒魚了。你要是收到魚，分我一條好嗎？',
      need: '今天也想吃口魚。有的話，給我一條吧。',
      thanks1: '太好了！吃飽才有力氣。我這就把田溝清一清，往後田裡收成好些，你每片田也能多收一回米。',
      thanks: '又麻煩你了，這幾文錢你收著。', done: '今天的魚夠吃了，謝謝你。',
      house: '南街多了一戶人家，晚上看過去燈也多了一盞。'
    },
    zhou: {
      hello: ['我是小舟，住溪東，天天走橋過來。', '喲，今天魚多，心情好。', '你來得巧，剛收完一網。'],
      work: '這段溪水緩，魚都愛躲在石頭邊。', pier: '渡口水深，網要下得遠一點。', market: '新鮮的魚喔！', chat: '橋頭人來人往，站一會兒什麼都聽得到。', home: '收網了，明天一早再來。',
      need1: '我的漁具壞了好幾處，得用木頭修。你能幫我找兩塊木頭嗎？',
      need: '漁具又有一處鬆了，還想要兩塊木頭。',
      thanks1: '這下漁具修得好了！往後溪邊、渡口的魚會多一些，你每處也能多收一回。',
      thanks: '木頭剛好用得上，謝了。', done: '今天的木頭夠了，改天再說。',
      house: '南街那間屋蓋得真快，我從橋上都看得到。'
    },
    lu: {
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
      house: '南街添了新屋，茶肆也多了位客人。'
    },
    qing: {
      hello: ['我叫青嵐，在草堂替大家看身子。', '臉色不錯，有好好吃飯吧？', '今天的太陽曬藥正好。'],
      gather: '這種草曬乾了能退火。', dry: '太陽好，藥草乾得快。', clinic: '哪裡不舒服？坐下我看看。', visit: '我去看看鄰居，最近天氣忽冷忽熱。', market: '集上人多，順便替大家看看。', home: '草堂今天休息了。',
      need1: '藥草用得快，你要是路過草地，幫我割兩把草好嗎？',
      need: '今天的藥草又用完了，再兩把草就好。',
      thanks1: '幫了大忙！往後來草堂，診金算你一半。',
      thanks: '這些草夠撐一天了。', done: '今天的草夠了，謝謝。',
      house: '陶娘搬來了，改天我去替她看看，搬家最累人。'
    },
    yun: {
      hello: ['我叫雲客，走過不少地方，這座島我還沒看夠。', '你也出來走走？', '這村子的路彎彎曲曲，倒比城裡的街好走。'],
      walk: '這條路彎來彎去，走著走著就到了。', board: '南街要添屋？這村子還在長呢。', market: '集上的東西不多，人倒是熱鬧。', sea: '從渡口看出去，海是一層一層的。', tea: '桂婆的茶，我在別處沒喝過。', home: '天晚了，回客棧歇歇腿。',
      need1: '想念桂婆的茶了。你若有一包茶，分我一些，我告訴你些島上的事。',
      need: '茶喝完了。再有一包茶的話，我還有別的事可以告訴你。',
      thanks1: '好茶！作為回報，跟你說個地方：',
      thanks: '這包茶我收下了。再說個地方：', thanksNone: '這包茶我收下了。島上我知道的地方，你都去過了。',
      done: '今天的茶夠喝了。',
      house: '我在榜上看著它從無到有，如今真住進人了。'
    },
    tao: {
      hello: ['我是陶娘，剛搬來，往後請多照顧。', '你看這個罐子，歪了一點，不過能用。', '溪邊的土真好，細得很。'],
      clay: '溪邊的土細，燒出來的碗不容易裂。', craft: '先捏個碗，再捏個罐。', market: '陶器擺出來，有人看就好。', tea: '桂婆的茶配點心，剛好。', home: '窯火要守著，今天不出門了。',
      need1: '家裡米缸見底了，給我兩把米好嗎？',
      need: '米又吃完了，再給我兩把吧。',
      thanks1: '謝謝你！等窯火旺了，我燒個碗送你。',
      thanks: '米收下了，今晚煮粥。', done: '今天的米夠了。',
      house: '這間屋是大家一起湊出來的，我會好好住。'
    }
  };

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
    rain: '下雨天，來茶肆的人就多。'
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
    cape: { name: '東岬', kind: 'fish', tip: '島的最東頭有個岬角，浪大，魚也肥。' },
    westcreek: { name: '西澗', kind: 'fish', tip: '西邊的西澗水清，魚多，就是要走一段路。' }
  };

  root.D = D;
})(typeof window !== 'undefined' ? window : globalThis);
