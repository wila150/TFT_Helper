# 聯盟戰棋 (TFT) 雙端 PWA 輔助工具

Vite + React + TypeScript + Tailwind CSS v4 + Zustand + vite-plugin-pwa + lucide-react。

三個模式（電腦版頂部切換；手機直向底部 5 分頁；手機橫向左側導覽列）：

- **對戰速查**：9 宮格散件（點擊 / 鍵盤 1–9）、可合成成裝、依散件契合度排序的 OP.GG 陣容、本局釘選（棋盤 + 合成路線）。
- **賽前規劃**
  - 排陣模擬器：4×7 棋盤放英雄 / 星級 / 裝備，即時計算羈絆。
  - 名次預測：依 OP.GG 陣容數據做相似度加權推估，列出幾個可考慮的調整與預估名次。
  - 戰鬥模擬（近似）：對上任一 OP.GG 陣容跑 100–500 場，看勝率與每隻英雄輸出；適合比較站位 / 裝備變化。
  - 機率計算：蒙地卡羅模擬「維持 / 升 1 / 升 2 級」的追卡機率，機率表可自行修改。
- **賽後檢討**：用自己的 Claude / OpenAI API Key 做 AI 分析（Key 只存在本機瀏覽器），可附賽後截圖。

對戰中便利功能：電腦版置頂小視窗（Chrome / Edge 子母畫面）、鍵盤快捷鍵、手機主畫面捷徑（長按圖示：本局釘選 / 散件合成 / 機率計算）、螢幕常亮。

> 工具不讀取遊戲記憶體、不擷取遊戲畫面、不自動操作；所有資料由玩家手動輸入，分析以「多個選項 + 機率」呈現，決定權在玩家。

## 指令

```bash
npm install
npm run sync      # 從 CommunityDragon + OP.GG 更新 src/data/*.json 與 public/assets/**
npm run dev       # 開發伺服器（--host，可用手機連區網測試）
npm run build     # 型別檢查 + 打包到 dist/
```

`npm run sync -- --force` 會重新下載所有圖片。OP.GG 結構變動解析不到陣容時，會把 `pageProps`（或頁面開頭）存到 `scripts/opgg_debug.json`，並自動產生 3 套以當前賽季英雄組成的預設陣容，確保畫面能正常渲染。

## 自動同步與部署（GitHub Actions → GitHub Pages）

`.github/workflows/sync.yml` 會在每天台灣時間 04:17、手動觸發或推送程式碼時執行：

1. `npm install` → `npm run sync` → `npm run build`（以 `BASE_PATH=/<repo 名稱>/` 打包）
2. 把更新後的 `src/data`、`public/assets` commit 回 `main`
3. 部署 `dist/` 到 GitHub Pages：`https://<帳號>.github.io/<repo 名稱>/`

第一次使用請到 repo 的 **Settings → Pages → Build and deployment → Source** 選 **GitHub Actions**。免費帳號的 GitHub Pages 需要 repo 為 public。

OP.GG 解析失敗時，`scripts/opgg_debug.json` 會上傳為 workflow artifact（`opgg-debug`）。

## 資料結構

| 檔案 | 內容 |
| --- | --- |
| `src/data/champions.json` | `{ set, updatedAt, champions: [{ id, name, cost, traits, role, range, icon }] }` |
| `src/data/items.json` | `{ updatedAt, components: [9 個散件 id], items: [{ id, name, desc, icon, composition, isComponent, isEmblem }] }` |
| `src/data/comps.json` | `{ updatedAt, source: "opgg" \| "mock", comps: [{ id, name, tier, avgPlacement, top4Rate, winRate, champions: [{ id, items, row, col, star, role }] }] }` |

棋盤座標 `row 0` 為前排（最靠近敵人）、`row 3` 為後排，`col 0–6`。

> 本專案非 Riot Games 官方產品；遊戲素材版權屬 Riot Games 所有，資料來源為 CommunityDragon 與 OP.GG。
