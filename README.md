# 聯盟戰棋 (TFT) 雙端 PWA 輔助工具

Vite + React + TypeScript + Tailwind CSS v4 + Zustand + vite-plugin-pwa + lucide-react。

- **散件合成**：9 宮格散件點擊器（點擊 +1、右鍵或「−」-1、一鍵清空），即時列出可合成成裝與推薦配戴陣容。
- **陣容推薦**：依目前散件對「主C / 主坦」核心裝的契合度排序；沒有散件時依 Tier → 平均名次排序。
- **本局釘選**：釘選陣容後，電腦版右欄頂部固定橫幅、手機版頂部迷你狀態條 + 「本局釘選」分頁放大 4×7 棋盤。
- **PWA**：部署於 GitHub Pages 子路徑，App shell 預先快取，`/assets/**` 英雄與裝備圖片採 CacheFirst，加入主畫面後離線秒開。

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
