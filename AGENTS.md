# Papua WebOS — Agent Guidelines

`papua-webos` 是以 **Vue 3 (`<script setup lang="ts">`) + TypeScript + Vite 8 + 98.css** 打造的瀏覽器端 Windows 98 風格桌面環境。

## 1. 技術棧與編譯約定

- **框架與語法**：Vue 3 Composition API，一律使用 `<script setup lang="ts">` 與 `<style scoped>`。
- **嚴格型別**：`tsconfig.app.json` 已啟用 `noUncheckedIndexedAccess: true`，存取陣列或 `Record` 索引時須妥善處理 `undefined`。
- **型別檢查工具**：必須使用 `npm run type-check`（`vue-tsc --build`），不要單獨用 `tsc` 檢查 `.vue` 檔案。
- **Vite / CSS 設定**：`vite.config.ts` 中的 `css.lightningcss.errorRecovery: true` 不可移除（`98.css` 含有 `@media (not(hover))`，strict mode 會導致建置失敗）。

## 2. 架構約定

### 目錄職責
- `src/App.vue`：Shell 根元件，負責桌面、`Taskbar` 位置、桌面圖示與所有行程視窗的渲染（`v-for="proc in processes"`、`v-show="!proc.minimized"`、`:style="{ zIndex: proc.zIndex }"`）。
- `src/system/processManager.ts`：行程與視窗狀態管理（`spawnProcess`、`launchExecutable`、`focusProcess`、`minimizeProcess`、`killProcess`、`toggleTaskbarProcess`、`showDesktop`）。
  - 單實例 App 統一登記於 `SINGLE_INSTANCE_APPS`（目前為 `taskmgr`、`regedit`、`about`、`run`）。
  - 多實例 App 自動透過 `cascadeIndex * 22` 給予 `initialOffset`。
- `src/system/registry.ts`：類 Windows 登錄檔（`HKEY_CURRENT_USER` / `HKEY_LOCAL_MACHINE`，值型別為 `REG_SZ`）。
  - 系統偏好設定（桌面背景色、語系、Taskbar 位置、Quick Launch 等）統一存於 Registry，預設值定義於 `createDefaultRegistry()`。
  - 支援雙模式持久化：dev server 下透過 `/__papua_webos_fs/registry` 同步至 `vfs/registry.json`，其餘環境自動 fallback 至 `localStorage`。
- `src/fs/virtualFs.ts` + `vite-plugin-papua-webos-fs.ts`：虛擬檔案系統（`C:\` 與受保護的系統目錄 `C:\WINDOWS` 及系統執行檔節點）。
  - 開發模式透過 `/__papua_webos_fs/*` 與本機 `vfs/C/` 同步，無 dev server 時自動 fallback 至 `localStorage`。
  - 不可破壞 `C:` 與 `C:\WINDOWS` 的系統保護檢查（`system: true`）。
- `src/i18n.ts`：集中式多語系，支援 `zh-TW`、`zh-CN`、`en`、`ja`（預設 `zh-TW`，存於 Registry `HKEY_CURRENT_USER\Control Panel\International\Locale`）。
  - 所有 UI 顯示文字皆須透過 `useI18n()` 的 `messages` 取得，新增文案時必須同步補齊 4 種語系。
- `src/components/app/*.vue`：應用程式視窗元件；Shell 與共用基礎元件放在 `src/components/`（如 `Taskbar.vue`、`WindowResizeHandles.vue`、`HelloWorldDialog.vue`）。
- `src/composables/`：
  - 固定尺寸視窗使用 `useDraggableDialog`。
  - 可縮放／最大化視窗使用 `useResizableDialog` 並搭配 `WindowResizeHandles.vue`。

### 視窗元件介面約定
- Props 至少包含 `inactive?: boolean` 與 `initialOffset?: number`。
- Emits 至少包含 `focus: []`、`close: []`（支援最小化的視窗另加 `minimize: []`）。
- 視窗根元素須綁定 `@pointerdown="emit('focus')"`，並加上 `role="dialog"` 與 `aria-labelledby`。

## 3. UI 風格與 98.css 規範

- **全域樣式**：`src/main.ts` 已引入 `98.css` 與 `src/assets/main.css`。不要引入與 Win98 風格衝突的現代 UI 函式庫、圓角或柔和陰影。
- **標準視窗結構**：
  - 外層使用 `.window`，標題列使用 `.title-bar`（綁定 `:class="{ inactive, dragging }"`），內含 `.title-bar-text` 與 `.title-bar-controls`。
  - 標題列控制鈕使用 `98.css` 約定的 `aria-label`（`Minimize`、`Maximize`、`Restore`、`Close`）以自動套用內建像素圖示。
  - 內容區使用 `.window-body`，底部狀態列使用 `.status-bar` 與 `.status-bar-field`。
  - 表單與輸入區塊使用 `.field-border`、`.field-row`，主要確認按鈕加上 `.default`。
- **覆寫 98.css 按鈕樣式**：`98.css` 會對所有 `button` 套用最小寬高與 3D 邊框；製作桌面圖示、選單列、工具列或緊湊按鈕時，應明確重設 `min-width: 0`、`min-height: 0`（及必要時的 `box-shadow`、`text-shadow`、`:not(:disabled):active`）。
- **最大化樣式**：可最大化視窗須定義 `.maximized { inset: 0; width: 100%; height: 100%; }`，並在最大化時停用拖曳與縮放控制點（`<WindowResizeHandles :disabled="isMaximized" />`）。
- **圖示與配色**：
  - 優先使用內聯像素風 SVG（加上 `shape-rendering="crispEdges"`），避免外部圖示字體或 CDN 依賴。
  - 延續 Win98 系統色盤（如預設桌面 `#008080`、啟用標題列 `#000080`、灰底 `#c0c0c0`）。

## 4. 常用開發流程

### 常用指令
- 啟動開發伺服器（含 `vfs/` 磁碟同步）：`npm run dev`
- 型別檢查：`npm run type-check`
- 正式建置（型別檢查 + 打包）：`npm run build`
- 每次修改程式碼後，至少執行 `npm run type-check` 或 `npm run build` 驗證通過。

### 新增內建應用程式 Checklist
1. **建立視窗元件**：於 `src/components/app/<Name>Dialog.vue` 實作，依需求選用 `useDraggableDialog` 或 `useResizableDialog` + `WindowResizeHandles`。
2. **註冊行程**：於 `src/system/processManager.ts` 擴充 `ProcessAppId`、`getProcessExecutableName()`，並決定是否加入 `SINGLE_INSTANCE_APPS`。
3. **註冊可執行檔（選用）**：若需顯示於 `C:\WINDOWS` 與開始選單「附屬應用程式」，於 `src/fs/virtualFs.ts` 擴充 `ExecutableAppId`、`VALID_APP_IDS`、`createDefaultWindowsApps()`。
4. **掛載到 Shell**：於 `src/App.vue` 匯入元件、補上 `getWindowTitle()` 對應與 `v-for="proc in processes"` 模板分支。
5. **補齊多語系**：於 `src/i18n.ts` 的 `Messages` 介面及 `zh-TW`、`zh-CN`、`en`、`ja` 四語系補齊文案。
6. **註冊捷徑（選用）**：若需支援「執行...」指令或 Quick Launch，同步更新 `src/components/app/RunDialog.vue` 的 `ALIAS_MAP` 與 `src/components/Taskbar.vue` 的 `QUICK_LAUNCH_MAP`。

### 新增系統偏好設定 (Registry)
1. 於 `src/system/registry.ts` 的 `createDefaultRegistry()` 補上預設鍵值（既有使用者的設定檔會透過 `mergeKeyDefaults()` 自動補齊）。
2. 在元件中以 `getRegValue(path, key, fallback)` 與 `setRegValue(path, key, value)` 讀寫。
