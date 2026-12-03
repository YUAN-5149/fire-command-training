# 專案接手規則

修改此 repo 前先閱讀 [PROJECT-MEMORY.md](PROJECT-MEMORY.md)，對照最新 main 與現有原始碼；保留使用者已確認設定。當次使用者明確指示優先。

涉及街道、地坪、入口、騎樓、高差、階梯、斜坡或步行控制時，先閱讀 [街道高差與步行規則](docs/street-elevation-walkability-rules.md)，每處使用 [檢核與提醒範本](docs/templates/street-elevation-review.md)。一般可通行階梯應能用原走路操作逐階上下，斜坡應可連續步行；未量測高差不可推測補建。

逐街精修（外觀、外牆斑駁、建物四面與屋頂、植栽）依 [逐街精修流程與標準](docs/street-refinement-standard.md)，每條街用 [精修紀錄範本](docs/templates/street-refinement-review.md)。

貼地不等於完整跨階能力；修改須分列已完成、尚未驗證與待辦。這些文件不表示本批已改動階梯或人物移動程式。

## Codex／Claude 共編規則（2026-10-08 建立）

本儲存庫是使用者指定的 Codex / Claude 共編原始碼基準。延續既有網站，優先製作信義區可用街景。

### 修改前

- 先讀 `COLLABORATION.md`、`MASTER-SPEC.md`、`XINYI-STREETSCENE-PROGRESS.md`；涉及人物頁再讀 `HANDOFF-XINYI-STREET-V1.md`。
- `START-HERE.md` 是舊移交快照；現有 GitHub 程式、後續紀錄及使用者最新要求優先，不得用快照覆蓋較新內容。
- 先檢查工作目錄與遠端 `main`，保留他人未提交修改。從最新基準建立自己的功能分支，避免雙方同時改同一檔案。

### 修改與驗證

- 保留真實座標、道路方向及官方建物量體；不得為車輛部署拓寬道路或縮小建物。
- 保留既有消防車型、紅色警示燈與黃色中隊長角色；不得恢復自動透視。
- 分清已建置、已驗證、待驗證及待辦。示意外牆、內插地面、簡化碰撞不是實測，也不是救援安全認證。
- 騎樓高差、入口尺寸及標線尺寸未量測時保持待驗證，不補推測台階或坡度。
- `dist/index.html` 原演練、`dist/taipei-map.html` GIS部署、`dist/xinyi-street.html` 人物漫遊各有用途；保留並明確連結。
- 本專案為靜態 HTML / JS，輸出在 `dist/`；不要改成新網站或新增無關框架。
- 依變更執行相關測試及必要畫面驗證；純文件修改不必新增或重跑產品測試。

### 提交與交接

- Codex 使用 `codex/<工作名稱>`，Claude 使用 `claude/<工作名稱>`。完成後推送分支並建立 PR，說明修改檔案、測試與未驗證項目。
- 不 force-push 共用分支。遠端有新提交時先讀取差異、整合並重新執行受影響檢查；不覆寫別人的成果。
- 合併與發布依使用者當次授權及既有流程執行。不得自行更改網站分享範圍、儲存庫可見性或新增外部權限。
- GitHub Pages 由 `main` 的既有 Actions 工作流程部署。後續以此為主要交付位置；不要僅修改舊 Sites 副本而漏掉 GitHub，也不要自行重建或刪除舊 Sites。
- 不將 token、cookie、密碼或其他憑證寫入原始碼、紀錄或提交。
