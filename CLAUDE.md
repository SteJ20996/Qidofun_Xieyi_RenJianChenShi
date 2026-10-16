# 人間塵世 · 專案約定

**「寫意」系列**的一部（系列第一部是《山海有形》：https://github.com/SteJ20996/Qidofun_Xieyi ，視覺與世界表現以它為準）。本作以個人生活、鄰里關係與村落成長為主；《山海有形》以生存、探索與建造為主。名稱《人間塵世》已確定。內部識別名以系列名起頭：存檔鍵 `xieyi.renjian.save.v1`。

需求來源：`docs/開發Prompt-2026-10-16.md`（擁有者的開發文件）。文件裡「已確定要求」優先於「demo 基準」；數值、名字、地點、地圖尺寸可以調，核心體驗、文字世界、不規則島形不能換掉。第 16 節的「仍待討論」不要未經討論就做進來。

## 擁有者的決定（2026-10-16）

- demo 放在這個 repo，提交並推到工作分支（目前 `claude/clever-knuth-z8vdl8`）；**不開 PR、不合進 main、不公開部署**，除非擁有者另外說。
- 做私人試玩頁（claude.ai Artifact，只有擁有者看得到）：https://claude.ai/artifact/HQ6SNRZpLekCDsvbSChcJT 。每次更新都發佈到同一個網址（用 `dist/renjian-artifact.html`），不要另開新的。
- 舊的 64 × 48 demo 沒有參考價值，已經重做；**地圖長寬各至少 300 格**（目前 300 × 300）。
- 《山海有形》的 repo 只讀，不改、不提交、不推送。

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

- 規則表 `src/data.js`：地形 `TERR`（`walk`、村民尋路 `cost`、畫字比例 `show`、濃淡 `a`、墨色 `ink`、錯位 `jit`、淡彩 `wash`）、物資 `ITEMS`、採集 `GATHER`（每日基本次數 `per`、耗力 `sta`）、時間（`MIN_PER_SEC`=4/3，遊戲一小時約四十五秒；`START_MIN`=06:40；`NPC_SPEED`=每遊戲分鐘 2.4 格；`PLAYER_SPEED`=每秒 6.2 格；`TRAIL_AT`=26 次踩成小徑）、價錢 `PRICE`／`MARKET_*`、共同建設 `PROJECT`（木二石二草二）、情分 `FAM_LV`、建築 `BLDGS`、屋內 `INTERIORS`／`FURN`、村民 `NPCS`（作息四欄：開始分鐘、去處、在做什麼、對白鍵）、對白 `TALK`、閒談 `GOSSIP`、野外 `AREAS`。
- 生成 `src/worldgen.js`：固定種子 `SEED`=1016、島心、村心 `VC`、屋舍 `BLDG_SPECS`、田 `FIELDS`、野外位置 `AREA_POS`、遠近門檻 `FAR_R`=55。產出 `problems`（應為空）、`spots`（村民地點）、`nodes`（採集點）。
- 執行中的世界 `src/world.js`：`pathNPC`（偏好小徑與橋，八方向不穿牆角）、`pathPlayer`、`pathNextTo`、`stepOn`（踩出小徑）、`explore`、`leftOf`／`use`（每日次數）、`bonus`（幫過阿禾、小舟後的加成）、`buildNova`（新屋只立一次）、`toJSON`／`load`。
- 村民 `src/npc.js`：`blocksFor`（每天錯開 −10 到 +14 分鐘）、`resolve`、`tick`、`placeAll`、`arrive`（陶娘從渡口上岸）、計數器 `stuck`／`cornerCuts`／`steps`／`roadSteps`（測試看這些）。
- 畫面 `src/render.js`：地形代號用 `K`（`T` 是格子大小，別再混用）；淡彩是一格一像素放大平滑；小徑是筆觸不是淡彩；山區兩格寫一個大「山」。
- 主程式 `src/game.js`：`candidates()`（身邊能做的事，好幾樣就跳選單）、`tapTile()`、`openTalk`／`chat`／`deliver`（一天一次的獎勵）、`openProject`／`contribute`／`checkProject`、`openFurn`、`sleep`、`collapse`（凌晨一點半還沒睡）、`serialize`／`load`（地圖版本遷移）。測試掛勾：`window.RJ = { game, D, U, Game }`。

## 仍待擁有者決定（開發文件第 16 節）

人望要不要解鎖委託或信任；膽氣影不影響遠行、夜間；村民之間的關係與往事；生產鏈、商人、物價；節氣與作物生長；村落到小鎮的多階段發展；施工過程；村民真正的室內作息；更多生活技能與長期故事。另外：音效要不要做、存檔要不要多格或雲端同步、授權、是否寫成「寫意」系列第二部。
