# Papua WebOS

以 **Vue 3 + TypeScript + Vite 8 + [98.css](https://jdan.github.io/98.css/)** 打造的瀏覽器端 Windows 98 風格復古桌面作業系統環境。

## 特色功能

- **桌面與工作列 Shell**
  - 支援工作列停靠於螢幕**上、下、左、右**四個方向，並具備開始選單、Quick Launch 快速啟動列、「顯示桌面」按鈕與系統時鐘。
  - 桌面支援圖示選取／雙擊開啟與右鍵選單。
- **多視窗與行程管理**
  - 支援視窗拖曳、八方向邊框縮放、最大化／還原／最小化、Z-Index 焦點切換與多實例視窗階梯偏移（Cascade）。
  - 區分多實例應用程式（檔案總管、記事本、小算盤、MS-DOS 等）與單實例系統工具（工作管理員、登錄編輯程式、執行、關於）。
- **虛擬檔案系統（VFS）與雙模式持久化**
  - 模擬 `C:\` 磁碟與受保護的 `C:\WINDOWS` 系統目錄及內建 `.exe` / `.com` 執行檔節點。
  - **開發模式（`npm run dev`）**：透過自訂 Vite Plugin（`/__papua_webos_fs`）即時讀寫專案目錄下的 `vfs/C/` 實體檔案。
  - **靜態／正式環境**：自動 fallback 至瀏覽器 `localStorage`，無須後端即可獨立運作。
- **類 Windows 登錄檔（Registry）**
  - 內建 `HKEY_CURRENT_USER` 與 `HKEY_LOCAL_MACHINE` 機碼樹，集中管理桌面背景色、介面語言、工作列位置與 Quick Launch 項目。
  - 開發模式下自動同步至 `vfs/registry.json`，靜態環境自動儲存於 `localStorage`。
- **多語系介面（i18n）**
  - 內建 **繁體中文（`zh-TW`）**、**简体中文（`zh-CN`）**、**English（`en`）**、**日本語（`ja`）** 四種語系，可從開始選單或 Registry 即時切換。

## 內建應用程式

| 應用程式 | 執行檔 / 指令 | 功能簡介 |
| :--- | :--- | :--- |
| **檔案總管** | `explorer.exe` | 可調寬度樹狀目錄、位址列導覽、新增／重新命名／刪除資料夾，雙擊開啟文字檔或應用程式 |
| **記事本** | `notepad.exe` | 開啟、編輯、儲存與另存 `C:\` 內的文字檔，支援自動換行切換與行列狀態顯示 |
| **MS-DOS 模式** | `command.com` | 支援 `dir`（`/w` `/s` `/p`）、`cd`、`md`/`mkdir`、`rd`/`rmdir`、`cls`、`ver`、`help` 等指令，並可直接啟動系統程式 |
| **MS-DOS 編輯器** | `edit.com` | 經典藍底 TUI 文字編輯器，支援開啟與儲存虛擬磁碟檔案（`F2` 儲存、`Esc` 離開） |
| **登錄編輯程式** | `regedit.exe` | 樹狀瀏覽機碼並新增、修改、刪除 `REG_SZ` 字串值，即時反映至系統外觀與行為 |
| **工作管理員** | `taskmgr.exe` | 即時列出執行中應用程式與行程狀態，支援「切換至」焦點視窗與「結束工作」 |
| **小算盤** | `calc.exe` | 標準四則運算、百分比、開根號、倒數與正負號切換，支援鍵盤輸入 |
| **執行** | `run.exe` | 輸入程式別名或 `C:\` 路徑即可快速開啟應用程式、資料夾或文字檔，支援上下鍵歷史紀錄 |
| **關於 Papua WebOS** | `winver.exe` | 顯示系統版本、授權資訊與瀏覽器即時 JS Heap 記憶體用量 |

## 技術棧

- **前端框架**：Vue 3（Composition API, `<script setup lang="ts">`）
- **型別系統**：TypeScript 6（`vue-tsc` 嚴格檢查）
- **建置工具**：Vite 8 + 自訂 VFS 同步 Middleware Plugin
- **介面樣式**：`98.css` + 內聯像素風 SVG 圖示

## 快速開始

### 環境需求

- **Node.js**：`^22.18.0` 或 `>=24.12.0`

### 安裝與啟動

```sh
# 安裝相依套件
npm install

# 啟動開發伺服器（含 vfs/ 本機磁碟同步）
npm run dev
```

### 型別檢查與正式建置

```sh
# 執行 TypeScript / Vue 型別檢查
npm run type-check

# 型別檢查並打包正式版至 dist/
npm run build

# 本機預覽正式版建置結果
npm run preview
```

## 專案目錄結構

```text
papua-webos/
├── src/
│   ├── assets/                 # 全域基礎樣式
│   ├── components/
│   │   ├── app/                # 內建應用程式視窗元件（Explorer, Notepad, MS-DOS, Regedit...）
│   │   ├── HelloWorldDialog.vue
│   │   ├── Taskbar.vue         # 工作列、開始選單、Quick Launch 與系統匣
│   │   └── WindowResizeHandles.vue
│   ├── composables/            # 視窗拖曳（useDraggableDialog）與縮放／最大化（useResizableDialog）
│   ├── fs/
│   │   └── virtualFs.ts        # C:\ 虛擬檔案系統與雙模式持久化邏輯
│   ├── system/
│   │   ├── processManager.ts   # 行程、PID、Z-Index 與視窗狀態管理
│   │   └── registry.ts         # 系統登錄檔狀態管理與持久化
│   ├── App.vue                 # 桌面 Shell 根元件
│   ├── i18n.ts                 # 四語系字典與語系切換邏輯
│   └── main.ts                 # 應用程式進入點
├── vfs/                        # 開發模式同步的本機虛擬磁碟（C/）與登錄檔（registry.json）
├── vite-plugin-papua-webos-fs.ts # 提供 /__papua_webos_fs/* 磁碟讀寫 API 的 Vite Plugin
└── AGENTS.md                   # AI 輔助開發架構與 UI 設計規範
```
