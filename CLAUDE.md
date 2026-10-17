# 人間塵世 · 專案約定

**「寫意」系列**的一部（系列第一部是《山海有形》：https://github.com/SteJ20996/Qidofun_Xieyi ，視覺與世界表現以它為準）。本作以個人生活、鄰里關係與村落成長為主；《山海有形》以生存、探索與建造為主。名稱《人間塵世》已確定。內部識別名以系列名起頭：存檔鍵 `xieyi.renjian.save.v1`。

需求來源：`docs/開發Prompt-2026-10-16.md`（擁有者的開發文件）。文件裡「已確定要求」優先於「demo 基準」；數值、名字、地點、地圖尺寸可以調，核心體驗、文字世界、不規則島形不能換掉。第 16 節的「仍待討論」不要未經討論就做進來。

## 擁有者的決定（2026-10-16）

- demo 放在這個 repo，提交並推到工作分支（目前 `claude/clever-knuth-z8vdl8`）；**不開 PR、不合進 main、不公開部署**，除非擁有者另外說。
- 做私人試玩頁（claude.ai Artifact，只有擁有者看得到）：https://claude.ai/artifact/HQ6SNRZpLekCDsvbSChcJT 。每次更新都發佈到同一個網址（用 `dist/renjian-artifact.html`），不要另開新的。
- 舊的 64 × 48 demo 沒有參考價值，已經重做；**地圖長寬各至少 300 格**（目前 300 × 300）。
- 《山海有形》的 repo 只讀，不改、不提交、不推送。

## 擁有者的決定（2026-10-16 第二輪）

- 時間比《山海有形》慢五倍：遊戲一天＝真實 1500 秒（`MIN_PER_SEC`=0.96）。
- 前期以休閒發育為主；後期可以加城防攻堅、地圖逐步擴大（**這一輪沒做城防**）。
- 加過路商販、棄屋、野獸；也可以再想別的事。
- 野獸**可以打殺、取皮肉骨**：兔、土撥鼠無攻擊力，取皮到集上換；野牛、野鹿、野羊攻擊力中等，取皮肉；野狼、野豬傷害偏高但稀少，取皮肉骨，交換、食用或研磨。
- **魄力**只來自「帶頭做公共的事」（村中建設、修棄屋、趕走闖進村子的野獸、幫商販開商路、走進鄰村），和人望、膽氣分開算。魄力越高，地圖越大、能發現鄰村鄰鎮，名分從村民走向村長、鎮長……國君。
- 地圖擴大：**近的走路（同一座島上，山口打通），遠的坐船（對岸的鄰鎮，還沒做）**。
- 這一輪做到第一個鄰村（蘆灣村）與「村長」；鎮長以上只寫成階梯與門檻。

## 擁有者的決定（2026-10-17 第三輪）

- `Esc` 暫停（有對話、面板、全島圖開著時先合上）；`Enter` 打開（互動）或合上。
- 三格存檔：第一格沿用舊存檔鍵，二、三格加 `.2`／`.3`；標題頁選格，數字鍵 1–3。
- 畫面左邊新增「近日要事」欄：今天誰想要什麼、手上夠不夠、榜上的事做到哪、下一步名分還差多少；點標題收起整欄、點段落標題收起那一段。
- 「採集」鍵放空白鍵（擁有者的建議）；空白鍵不再暫停。手機上多一顆「採集」鈕。

## 已被否定的方向（不要做回去）

棋盤／回合戰棋／關卡解謎棋；只在俯瞰圖上擺建築等結算；「每天只能做一項公共安排」；橫平豎直的街區；用卡片清單或管理表格取代走動與生活。

## 語言與文案

- 遊戲文案、程式註解、README、回覆一律繁體中文（台灣用語），文字自然易懂。
- 不要宣稱已獲最終玩法確認、已通過完整法律審查、已完成商業化版本或已獲准公開。只交本機檔案時就如實說。
- 屋內、天氣這類簡化過的東西，說明時要如實寫「簡化」，不要說成深度模擬。

## 每次更新後必做

1. `NODE_PATH=$(npm root -g) node scripts/smoke.mjs`（不給網址就開本機 `index.html`），全部 PASS、零報錯才算完成。這個雲端環境沒有中文字體，字體走 Google Fonts，腳本會自動用 `HTTPS_PROXY`；本機 http 伺服器會被代理擋（405），所以用 `file://`。
2. 動到生成規則時跑 `node scripts/gen-check.mjs 俯瞰圖.png`，沒有問題才算數；改了就把 `src/data.js` 的 `MAP_VER` 加一。
3. `python3 scripts/build-single.py` 產出 `dist/renjian.html`（提交）與 `dist/renjian-artifact.html`（不提交，發佈到上面那個 Artifact）。
4. 提交、推到工作分支。

## 位置

- 規則表 `src/data.js`（`MAP_VER`=2；存檔 `SAVE_KEY`、`SAVE_SLOTS`=3、`SLOT_KEY`、`FOLD_KEY`）：地形 `TERR`（`walk`、村民尋路 `cost`、畫字比例 `show`、濃淡 `a`、墨色 `ink`、錯位 `jit`、淡彩 `wash`）、物資 `ITEMS`、採集 `GATHER`（每日基本次數 `per`、耗力 `sta`）、時間（`MIN_PER_SEC`=0.96，遊戲一小時約一分鐘；`START_MIN`=06:40；`NPC_SPEED`=每遊戲分鐘 2.4 格；`PLAYER_SPEED`=每秒 6.2 格；`TRAIL_AT`=26 次踩成小徑）、價錢 `PRICE`／`MARKET_*`／貨郎 `PEDDLER`、共同建設 `PROJECTS`（nova 南街添屋、well 修井台、pass 開東北山口、ruinW/N/S 三間棄屋；`req:'head'` 要村長才能發起；`mp` 完成時的魄力；`D.PROJECT` 是 nova 的舊名）、魄力來源 `MP`、名分 `TITLES`、野獸 `BEASTS`（`temper` timid／defend／aggressive、`spd` 每秒格數、`loot`、`n` 數量）、手上傢伙 `WEAPONS`、皮襖 `ARMOR_CUT`=0.7、棄屋箱子 `RUIN_LOOT`、情分 `FAM_LV`、建築 `BLDGS`、屋內 `INTERIORS`／`FURN`、村民 `NPCS`（作息四欄：開始分鐘、去處、在做什麼、對白鍵；`visitor` 過路貨郎、`region:'lu'` 蘆灣村）、對白 `TALK`、閒談 `GOSSIP`、野外 `AREAS`。
- 生成 `src/worldgen.js`：固定種子 `SEED`=1016、島心、村心 `VC`、屋舍 `BLDG_SPECS`（含三間棄屋與蘆灣三戶）、田 `FIELDS`（f5 在蘆灣）、野外位置 `AREA_POS`、遠近門檻 `FAR_R`=55、蘆灣山谷 `VC2`／`RV`／`RING`（山脊半徑隨方向起伏，山口在朝村子那一面，坍石 `RUBBLE`）。產出 `problems`（應為空，包括「山谷沒有圍好」）、`spots`、`nodes`、`pass`（坍石格、內外口、山谷井邊 `root`）、`valley`、`inValley`、`reachMain`／`reachV`、野獸棲地 `habitats`。
- 執行中的世界 `src/world.js`：`pathNPC`（偏好小徑與橋，八方向不穿牆角）、`pathPlayer`、`pathNextTo`、`stepOn`（踩出小徑）、`explore`、`leftOf`／`use`（每日次數）、`bonus`（幫過阿禾、小舟後的加成）、`perOf(node, day)`（井台、骨粉、拱田都算在這裡）、`buildNova`（新屋只立一次）、`openPass`（中間一道野徑、兩旁碎石）、`restoreRuin`（瓦補回牆）、`fert`、`raided`、`toJSON`／`load`。
- 野獸 `src/beasts.js`：`VILLAGE_R`=34 不進村、`LEASH`、`populate`（天亮、入夜補數量，不在人眼前冒出來）、`dawn`、`update(dt, g)`（真實秒數）、`raid`（拱田的野豬）。
- 村民 `src/npc.js`：`blocksFor`（每天錯開 −10 到 +14 分鐘）、`resolve`、`tick`、`placeAll`、`arrive`（陶娘從渡口上岸）、`visitDay`（過路貨郎哪天來，由 game 給；`v.away`／`v.here`）、計數器 `stuck`／`cornerCuts`／`steps`／`roadSteps`（測試看這些）。
- 畫面 `src/render.js`：地形代號用 `K`（`T` 是格子大小，別再混用）；`shift`（窄螢幕面板開著時往上讓）與 `shiftX`（窄螢幕「近日要事」展開時往右讓，依 `game.tasksR`）；淡彩是一格一像素放大平滑；小徑是筆觸不是淡彩；山區兩格寫一個大「山」。
- 主程式 `src/game.js`：`candidates()`（身邊能做的事，好幾樣就跳選單；野獸在身邊時 E 直接打）、`attack`／`kill`／`hurt`／`faint`、`maybeRaid`／`driveRaider`／`raidTimeout`、`visitDay`／`peddlerButtons`、`openBoard`／`openProject(pid)`／`contribute(m, pid)`／`checkDone(pid)`、`gainMP`／`checkElection`／`openElection`、`discoverLuwan`、`openRuinFurn`、`tapTile()`、`openTalk`／`chat`／`deliver`（一天一次的獎勵）、`openProject`／`contribute`／`checkProject`、`openFurn`、`sleep`、`collapse`（凌晨一點半還沒睡）、`serialize`／`load`（地圖版本遷移）、`gatherTarget`／`pressGather`（空白鍵採集，按住連採）、`taskSections`／`renderTasks`／`toggleFold`（左邊「近日要事」）、存檔格 `Game.slotKey`／`lastSlot`／`readSave(n)`／`clearSave(n)` 與標題頁 `renderStart`／`startKey`。測試掛勾：`window.RJ = { game, D, U, Game }`；測試裡 `game.beastsOn=false` 先收起野獸，野獸的測試自己放。

## 仍待擁有者決定

- 鄰鎮在哪、坐船怎麼走、鎮長與之後的名分要做什麼事；城防攻堅的形式；兩村往來（互市、通婚、借物、共同防獸）。
- 膽氣要不要和野獸、夜行掛鉤（目前只來自遠處採集）。

## 仍待擁有者決定（開發文件第 16 節）

人望要不要解鎖委託或信任；膽氣影不影響遠行、夜間；村民之間的關係與往事；生產鏈、商人、物價；節氣與作物生長；村落到小鎮的多階段發展；施工過程；村民真正的室內作息；更多生活技能與長期故事。另外：音效要不要做、存檔要不要雲端同步（多格已做成三格）、授權、是否寫成「寫意」系列第二部。
