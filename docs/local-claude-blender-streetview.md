# 在自己電腦用 Claude 看街景＋操作 Blender（逐街精修用）

雲端工作階段沒有瀏覽器、也連不到你電腦上的 Blender，所以「看 Google 街景判讀外觀」與「在 Blender 裡建模、出預覽圖」要在你自己的電腦上做。
以下設定一次即可；之後在 Claude 桌面版開新對話，貼上文末的提示就能開始一條街。

> 街景只用來看、判讀外觀分類（顏色、窗型、樓層、招牌、騎樓、側面／背面、屋頂），**不下載、不存檔、不當貼圖**，也不寫程式自動擷取 Google 地圖內容（Google 條款與 [逐街精修標準](street-refinement-standard.md) §0 都禁止）。

## 1. 需要的東西

| 項目 | 用途 | 取得 |
| --- | --- | --- |
| Claude 桌面版（含 Claude Code） | 在你電腦上跑的 Claude，可讀寫本機專案 | claude.ai/download |
| Chrome ＋「Claude in Chrome」擴充功能 | 讓 Claude 開街景逐點看 | Chrome 線上應用程式商店搜尋「Claude」，登入同一帳號 |
| 本機專案資料夾 | `git clone https://github.com/YUAN-5149/fire-command-training` | Git for Windows／GitHub Desktop |
| Node.js 22 | 跑測試與工具腳本 | nodejs.org |
| Blender（4.2 以上；5.2 以上可再用 Blender 5.3 Skills） | 建置 `blender/` 場景、出預覽圖 | blender.org |
| MCP for Blender（建議） | 讓 Claude 直接操作開著的 Blender | github.com/ahujasid/mcp-for-blender（外掛為 GPL-3，只影響外掛本身，不影響你的模型） |

## 2. 安裝 MCP for Blender

依該專案 README 的最新步驟為準，大致是：

1. 下載專案內的 `addon.py`，Blender →「編輯 > 偏好設定 > 附加元件 > 安裝」，選 `addon.py` 並勾選啟用。
2. Blender 3D 視窗按 N 開側欄，找到 BlenderMCP 分頁，按「Connect to Claude」（開啟本機連線埠）。
3. 依 README 把 MCP 伺服器加入 Claude 桌面版設定（通常是在 `claude_desktop_config.json` 加一段用 `uvx blender-mcp` 啟動的 server），重開 Claude 桌面版。
4. 在 Claude 對話中問「列出 Blender 場景物件」，能回答即連線成功。

注意：這個外掛能在 Blender 內執行任意 Python，只在自己的電腦、自己的專案使用；不要讓它開來路不明的 .blend 或腳本。

## 3. 確認 Claude in Chrome

在 Claude 桌面版對話中說「用 Chrome 開 https://www.google.com/maps」。第一次會請你允許網站權限，按允許即可。能開啟即可。

## 4. 每條街的作業（貼給本機 Claude 的提示）

先產生取景清單（路名換成要做的街，例如 莊敬路、吳興街、信義路五段）：

```
node scripts/street-shotlist.mjs 莊敬路 40 docs/photo-requests/莊敬路-YYYYMMDD.md
```

然後在 Claude 桌面版、專案資料夾內開新對話，貼上：

```
請依 docs/street-refinement-standard.md 精修信義區「莊敬路」沿線建物外觀。
1. 先讀 AGENTS.md、PROJECT-MEMORY.md、docs/street-refinement-standard.md、docs/street-elevation-walkability-rules.md、
   docs/local-claude-blender-streetview.md，以及 dist/assets/building-overrides-xinyi.json 現有各街的寫法。
2. 從最新 main 開新分支。取景清單：docs/photo-requests/莊敬路-*.md（每點有「正對建物」「仰角看屋頂」連結）。
3. 用 Claude in Chrome 逐點開街景判讀（只看、不下載、不擷取），必要時轉進側巷看側面與背面、仰角看屋頂。
4. 在 building-overrides-xinyi.json 新增莊敬路精修段：每棟 ids、name、address、side、seen、style、levels、shop、colour，
   需要時 variant／bay／win／podium／glass／signs、weather、faces（每面 evidence：A 照片確認、B 同棟推定、C 通則；C 不可寫成照片確認）。
   看不清或對不上的量體寫進該段 skipped 並附理由。照片所見綠籬／草坪加到 scripts/build-hedges.mjs、build-lawns.mjs 的 SEEN。
5. 用 docs/templates/street-refinement-review.md 寫紀錄到 docs/elevation-reviews/。
6. 跑 .github/workflows/pages.yml 列出的全部測試；本機開 dist/xinyi-street.html 看莊敬路兩側，主控台無錯誤。
7. Blender（若已連上 MCP for Blender）：
   node --experimental-loader ./tests/three-loader.mjs scripts/export-scene-props.mjs <props.json>
   在 blender/build_xinyi_district.py 的預覽鏡頭清單加莊敬路兩個視角，--center 設在莊敬路、--only 只渲染新視角，
   把預覽圖存到 blender/preview/，與街景比對差異再修資料。
8. 開 PR 到 main，寫明已完成、待核對、未測試（實體手機幀率）。等我說「合併上線」才合併。
```

## 5. 雲端工作階段能做的

雲端不能看街景、不能連你的 Blender，但可以：產生取景清單、檢查 PR 與測試、修程式、用 Blender Python 模組（無 GPU，Cycles CPU）在雲端出低解析預覽。
