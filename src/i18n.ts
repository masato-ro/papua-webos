import { computed, watch } from 'vue'
import { getRegValue, setRegValue } from './system/registry'

export type Locale = 'zh-TW' | 'zh-CN' | 'en' | 'ja'

export interface LocaleOption {
  code: Locale
  label: string
  dateLocale: string
}

export const LOCALE_OPTIONS: readonly LocaleOption[] = [
  { code: 'zh-TW', label: '繁體中文', dateLocale: 'zh-TW' },
  { code: 'zh-CN', label: '简体中文', dateLocale: 'zh-CN' },
  { code: 'en', label: 'English', dateLocale: 'en-US' },
  { code: 'ja', label: '日本語', dateLocale: 'ja-JP' },
] as const

interface Messages {
  start: string
  showDesktop: string
  programsItem: string
  accessoriesItem: string
  helloWorldItem: string
  explorerItem: string
  settingsItem: string
  runItem: string
  language: string
  aboutItem: string
  dialogTitle: string
  dialogGreeting: string
  dialogSubtitle: string
  ok: string
  cancel: string
  aboutTitle: string
  aboutProduct: string
  aboutVersion: string
  aboutCopyright: string
  aboutLicensedTo: string
  aboutLicenseeName: string
  aboutLicenseeOrg: string
  aboutUiLabel: string
  aboutFrameworkLabel: string
  aboutHeapLabel: string
  aboutHeapUnavailable: string
  explorerTitle: string
  explorerUp: string
  explorerNewFolder: string
  explorerRename: string
  explorerDelete: string
  explorerNewFolderDefault: string
  explorerEmptyFolder: string
  explorerFolderType: string
  folderAddress: string
  folderMyComputer: string
  objectsCount: (count: number) => string
  calcTitle: string
  calcDivByZero: string
  calcInvalidInput: string
  notepadTitle: string
  notepadUntitled: string
  notepadMenuFile: string
  notepadMenuEdit: string
  notepadMenuFormat: string
  notepadExit: string
  notepadNew: string
  notepadOpen: string
  notepadSave: string
  notepadSaveAs: string
  notepadFileName: string
  notepadOpenDialogTitle: string
  notepadSaveDialogTitle: string
  notepadNoFiles: string
  notepadSavedHint: string
  notepadWordWrap: string
  notepadClear: string
  notepadStatus: (lines: number, chars: number) => string
  msdosTitle: string
  editTitle: string
  regeditTitle: string
  regeditName: string
  regeditType: string
  regeditData: string
  regeditModify: string
  regeditNewValue: string
  regeditDelete: string
  regeditEditString: string
  regeditValueName: string
  regeditValueData: string
  taskmgrTitle: string
  taskmgrAppCol: string
  taskmgrProcessCol: string
  taskmgrStatusCol: string
  taskmgrRunning: string
  taskmgrMinimized: string
  taskmgrSwitchTo: string
  taskmgrEndTask: string
  taskmgrCount: (count: number) => string
  runTitle: string
  runDescription: string
  runOpenLabel: string
  runNotFound: (cmd: string) => string
}

const MESSAGES: Record<Locale, Messages> = {
  'zh-TW': {
    start: '開始',
    showDesktop: '顯示桌面',
    programsItem: '程式集',
    accessoriesItem: '附屬應用程式',
    helloWorldItem: 'Hello World',
    explorerItem: '檔案總管',
    settingsItem: '設定',
    runItem: '執行...',
    language: '語言',
    aboutItem: '關於 Papua WebOS',
    dialogTitle: 'Hello World',
    dialogGreeting: '你好，世界！',
    dialogSubtitle: '使用 Vue 3 與 98.css 打造。',
    ok: '確定',
    cancel: '取消',
    aboutTitle: '關於 Papua WebOS',
    aboutProduct: 'Papua WebOS 桌面環境',
    aboutVersion: '版本 98.0 (建置 3.5.47)',
    aboutCopyright: 'Copyright © 1998-2026 Papua WebOS Project.',
    aboutLicensedTo: '本產品授權給：',
    aboutLicenseeName: 'Papua WebOS 使用者',
    aboutLicenseeOrg: 'Retro Web Desktop Edition',
    aboutUiLabel: '介面樣式庫：',
    aboutFrameworkLabel: '核心框架：',
    aboutHeapLabel: 'JS Heap 使用量：',
    aboutHeapUnavailable: '此瀏覽器不支援',
    explorerTitle: '檔案總管',
    explorerUp: '上一層',
    explorerNewFolder: '新增資料夾',
    explorerRename: '重新命名',
    explorerDelete: '刪除',
    explorerNewFolderDefault: '新增資料夾',
    explorerEmptyFolder: '此資料夾是空的。',
    explorerFolderType: '檔案資料夾',
    folderAddress: '位址',
    folderMyComputer: '我的電腦',
    objectsCount: (count) => `${count} 個物件`,
    calcTitle: '小算盤',
    calcDivByZero: '無法除以零',
    calcInvalidInput: '無效的輸入',
    notepadTitle: '記事本',
    notepadUntitled: '未命名',
    notepadMenuFile: '檔案(F)',
    notepadMenuEdit: '編輯(E)',
    notepadMenuFormat: '格式(O)',
    notepadExit: '結束(X)',
    notepadNew: '新增(N)',
    notepadOpen: '開啟舊檔',
    notepadSave: '儲存',
    notepadSaveAs: '另存新檔',
    notepadFileName: '檔案名稱：',
    notepadOpenDialogTitle: '開啟舊檔',
    notepadSaveDialogTitle: '另存新檔',
    notepadNoFiles: '此資料夾內沒有檔案。',
    notepadSavedHint: '已儲存',
    notepadWordWrap: '自動換行',
    notepadClear: '清除',
    notepadStatus: (lines, chars) => `${lines} 行，${chars} 字元`,
    msdosTitle: 'MS-DOS 模式',
    editTitle: 'MS-DOS 編輯器',
    regeditTitle: '登錄編輯程式',
    regeditName: '名稱',
    regeditType: '類型',
    regeditData: '資料',
    regeditModify: '修改',
    regeditNewValue: '新增字串值',
    regeditDelete: '刪除',
    regeditEditString: '編輯字串',
    regeditValueName: '數值名稱(N)：',
    regeditValueData: '數值資料(V)：',
    taskmgrTitle: '工作管理員',
    taskmgrAppCol: '應用程式',
    taskmgrProcessCol: '處理程序',
    taskmgrStatusCol: '狀態',
    taskmgrRunning: '執行中',
    taskmgrMinimized: '已縮小',
    taskmgrSwitchTo: '切換至',
    taskmgrEndTask: '結束工作',
    taskmgrCount: (count) => `處理程序：${count}`,
    runTitle: '執行',
    runDescription: '請輸入程式、資料夾或文件的名稱，Papua WebOS 會為您開啟它。',
    runOpenLabel: '開啟(O)：',
    runNotFound: (cmd) => `Papua WebOS 找不到 '${cmd}'。請確定輸入的名稱正確，然後再試一次。`,
  },
  'zh-CN': {
    start: '开始',
    showDesktop: '显示桌面',
    programsItem: '程序',
    accessoriesItem: '附件',
    helloWorldItem: 'Hello World',
    explorerItem: '文件资源管理器',
    settingsItem: '设置',
    runItem: '运行...',
    language: '语言',
    aboutItem: '关于 Papua WebOS',
    dialogTitle: 'Hello World',
    dialogGreeting: '你好，世界！',
    dialogSubtitle: '使用 Vue 3 与 98.css 构建。',
    ok: '确定',
    cancel: '取消',
    aboutTitle: '关于 Papua WebOS',
    aboutProduct: 'Papua WebOS 桌面环境',
    aboutVersion: '版本 98.0 (内部版本 3.5.47)',
    aboutCopyright: 'Copyright © 1998-2026 Papua WebOS Project.',
    aboutLicensedTo: '本产品授权给：',
    aboutLicenseeName: 'Papua WebOS 用户',
    aboutLicenseeOrg: 'Retro Web Desktop Edition',
    aboutUiLabel: '界面样式库：',
    aboutFrameworkLabel: '核心框架：',
    aboutHeapLabel: 'JS Heap 使用量：',
    aboutHeapUnavailable: '此浏览器不支持',
    explorerTitle: '文件资源管理器',
    explorerUp: '向上',
    explorerNewFolder: '新建文件夹',
    explorerRename: '重命名',
    explorerDelete: '删除',
    explorerNewFolderDefault: '新建文件夹',
    explorerEmptyFolder: '此文件夹为空。',
    explorerFolderType: '文件夹',
    folderAddress: '地址',
    folderMyComputer: '我的电脑',
    objectsCount: (count) => `${count} 个对象`,
    calcTitle: '计算器',
    calcDivByZero: '不能除以零',
    calcInvalidInput: '无效输入',
    notepadTitle: '记事本',
    notepadUntitled: '无标题',
    notepadMenuFile: '文件(F)',
    notepadMenuEdit: '编辑(E)',
    notepadMenuFormat: '格式(O)',
    notepadExit: '退出(X)',
    notepadNew: '新建(N)',
    notepadOpen: '打开',
    notepadSave: '保存',
    notepadSaveAs: '另存为',
    notepadFileName: '文件名：',
    notepadOpenDialogTitle: '打开',
    notepadSaveDialogTitle: '另存为',
    notepadNoFiles: '此文件夹内没有文件。',
    notepadSavedHint: '已保存',
    notepadWordWrap: '自动换行',
    notepadClear: '清除',
    notepadStatus: (lines, chars) => `${lines} 行，${chars} 字符`,
    msdosTitle: 'MS-DOS 方式',
    editTitle: 'MS-DOS 编辑器',
    regeditTitle: '注册表编辑器',
    regeditName: '名称',
    regeditType: '类型',
    regeditData: '数据',
    regeditModify: '修改',
    regeditNewValue: '新建字符串值',
    regeditDelete: '删除',
    regeditEditString: '编辑字符串',
    regeditValueName: '数值名称(N)：',
    regeditValueData: '数值数据(V)：',
    taskmgrTitle: '任务管理器',
    taskmgrAppCol: '应用程序',
    taskmgrProcessCol: '进程',
    taskmgrStatusCol: '状态',
    taskmgrRunning: '正在运行',
    taskmgrMinimized: '已最小化',
    taskmgrSwitchTo: '切换至',
    taskmgrEndTask: '结束任务',
    taskmgrCount: (count) => `进程数：${count}`,
    runTitle: '运行',
    runDescription: '请键入程序、文件夹或文档的名称，Papua WebOS 将为您打开它。',
    runOpenLabel: '打开(O)：',
    runNotFound: (cmd) => `Papua WebOS 找不到 '${cmd}'。请确定文件名是否正确后，再试一次。`,
  },
  en: {
    start: 'Start',
    showDesktop: 'Show Desktop',
    programsItem: 'Programs',
    accessoriesItem: 'Accessories',
    helloWorldItem: 'Hello World',
    explorerItem: 'File Explorer',
    settingsItem: 'Settings',
    runItem: 'Run...',
    language: 'Language',
    aboutItem: 'About Papua WebOS',
    dialogTitle: 'Hello World',
    dialogGreeting: 'Hello, World!',
    dialogSubtitle: 'Built with Vue 3 and 98.css.',
    ok: 'OK',
    cancel: 'Cancel',
    aboutTitle: 'About Papua WebOS',
    aboutProduct: 'Papua WebOS Desktop Environment',
    aboutVersion: 'Version 98.0 (Build 3.5.47)',
    aboutCopyright: 'Copyright © 1998-2026 Papua WebOS Project.',
    aboutLicensedTo: 'This product is licensed to:',
    aboutLicenseeName: 'Papua WebOS User',
    aboutLicenseeOrg: 'Retro Web Desktop Edition',
    aboutUiLabel: 'UI Stylesheet:',
    aboutFrameworkLabel: 'Core Framework:',
    aboutHeapLabel: 'JS Heap Usage:',
    aboutHeapUnavailable: 'Unavailable in this browser',
    explorerTitle: 'File Explorer',
    explorerUp: 'Up',
    explorerNewFolder: 'New Folder',
    explorerRename: 'Rename',
    explorerDelete: 'Delete',
    explorerNewFolderDefault: 'New Folder',
    explorerEmptyFolder: 'This folder is empty.',
    explorerFolderType: 'File Folder',
    folderAddress: 'Address',
    folderMyComputer: 'My Computer',
    objectsCount: (count) => `${count} object(s)`,
    calcTitle: 'Calculator',
    calcDivByZero: 'Cannot divide by zero',
    calcInvalidInput: 'Invalid input',
    notepadTitle: 'Notepad',
    notepadUntitled: 'Untitled',
    notepadMenuFile: 'File',
    notepadMenuEdit: 'Edit',
    notepadMenuFormat: 'Format',
    notepadExit: 'Exit',
    notepadNew: 'New',
    notepadOpen: 'Open...',
    notepadSave: 'Save',
    notepadSaveAs: 'Save As...',
    notepadFileName: 'File name:',
    notepadOpenDialogTitle: 'Open',
    notepadSaveDialogTitle: 'Save As',
    notepadNoFiles: 'No files in this folder.',
    notepadSavedHint: 'Saved',
    notepadWordWrap: 'Word Wrap',
    notepadClear: 'Clear',
    notepadStatus: (lines, chars) => `${lines} line(s), ${chars} char(s)`,
    msdosTitle: 'MS-DOS Prompt',
    editTitle: 'MS-DOS Editor',
    regeditTitle: 'Registry Editor',
    regeditName: 'Name',
    regeditType: 'Type',
    regeditData: 'Data',
    regeditModify: 'Modify',
    regeditNewValue: 'New String',
    regeditDelete: 'Delete',
    regeditEditString: 'Edit String',
    regeditValueName: 'Value name:',
    regeditValueData: 'Value data:',
    taskmgrTitle: 'Task Manager',
    taskmgrAppCol: 'Application',
    taskmgrProcessCol: 'Process',
    taskmgrStatusCol: 'Status',
    taskmgrRunning: 'Running',
    taskmgrMinimized: 'Minimized',
    taskmgrSwitchTo: 'Switch To',
    taskmgrEndTask: 'End Task',
    taskmgrCount: (count) => `Processes: ${count}`,
    runTitle: 'Run',
    runDescription: 'Type the name of a program, folder, or document, and Papua WebOS will open it for you.',
    runOpenLabel: 'Open:',
    runNotFound: (cmd) => `Cannot find '${cmd}'. Make sure you typed the name correctly, and then try again.`,
  },
  ja: {
    start: 'スタート',
    showDesktop: 'デスクトップの表示',
    programsItem: 'プログラム',
    accessoriesItem: 'アクセサリ',
    helloWorldItem: 'Hello World',
    explorerItem: 'エクスプローラー',
    settingsItem: '設定',
    runItem: 'ファイル名を指定して実行...',
    language: '言語',
    aboutItem: 'Papua WebOS について',
    dialogTitle: 'Hello World',
    dialogGreeting: 'こんにちは、世界！',
    dialogSubtitle: 'Vue 3 と 98.css で作成されました。',
    ok: 'OK',
    cancel: 'キャンセル',
    aboutTitle: 'Papua WebOS について',
    aboutProduct: 'Papua WebOS デスクトップ環境',
    aboutVersion: 'バージョン 98.0 (ビルド 3.5.47)',
    aboutCopyright: 'Copyright © 1998-2026 Papua WebOS Project.',
    aboutLicensedTo: 'この製品の使用権は次のユーザーに許諾されています:',
    aboutLicenseeName: 'Papua WebOS ユーザー',
    aboutLicenseeOrg: 'Retro Web Desktop Edition',
    aboutUiLabel: 'UI スタイル:',
    aboutFrameworkLabel: 'フレームワーク:',
    aboutHeapLabel: 'JS ヒープ使用量:',
    aboutHeapUnavailable: 'このブラウザでは非対応',
    explorerTitle: 'エクスプローラー',
    explorerUp: '上へ',
    explorerNewFolder: '新しいフォルダ',
    explorerRename: '名前の変更',
    explorerDelete: '削除',
    explorerNewFolderDefault: '新しいフォルダ',
    explorerEmptyFolder: 'このフォルダは空です。',
    explorerFolderType: 'ファイル フォルダ',
    folderAddress: 'アドレス',
    folderMyComputer: 'マイ コンピュータ',
    objectsCount: (count) => `${count} 個のオブジェクト`,
    calcTitle: '電卓',
    calcDivByZero: '0 で割ることはできません',
    calcInvalidInput: '無効な入力',
    notepadTitle: 'メモ帳',
    notepadUntitled: '無題',
    notepadMenuFile: 'ファイル(F)',
    notepadMenuEdit: '編集(E)',
    notepadMenuFormat: '書式(O)',
    notepadExit: 'メモ帳の終了(X)',
    notepadNew: '新規(N)',
    notepadOpen: '開く...',
    notepadSave: '保存',
    notepadSaveAs: '名前を付けて保存...',
    notepadFileName: 'ファイル名:',
    notepadOpenDialogTitle: 'ファイルを開く',
    notepadSaveDialogTitle: '名前を付けて保存',
    notepadNoFiles: 'このフォルダにファイルはありません。',
    notepadSavedHint: '保存済み',
    notepadWordWrap: '右端で折り返す',
    notepadClear: 'クリア',
    notepadStatus: (lines, chars) => `${lines} 行、${chars} 文字`,
    msdosTitle: 'MS-DOS プロンプト',
    editTitle: 'MS-DOS エディタ',
    regeditTitle: 'レジストリ エディタ',
    regeditName: '名前',
    regeditType: '種類',
    regeditData: 'データ',
    regeditModify: '修正',
    regeditNewValue: '新規文字列値',
    regeditDelete: '削除',
    regeditEditString: '文字列の編集',
    regeditValueName: '値の名前(N):',
    regeditValueData: '値のデータ(V):',
    taskmgrTitle: 'タスク マネージャ',
    taskmgrAppCol: 'アプリケーション',
    taskmgrProcessCol: 'プロセス',
    taskmgrStatusCol: '状態',
    taskmgrRunning: '実行中',
    taskmgrMinimized: '最小化',
    taskmgrSwitchTo: '切り替え',
    taskmgrEndTask: 'タスクの終了',
    taskmgrCount: (count) => `プロセス: ${count}`,
    runTitle: 'ファイル名を指定して実行',
    runDescription: '開くプログラム、フォルダ、またはドキュメントの名前を入力してください。',
    runOpenLabel: '名前(O):',
    runNotFound: (cmd) => `'${cmd}' が見つかりません。名前を正しく入力したかどうか確認してから、やり直してください。`,
  },
}

const LOCALE_REG_PATH = ['HKEY_CURRENT_USER', 'Control Panel', 'International']
const VALID_LOCALES = new Set<Locale>(['zh-TW', 'zh-CN', 'en', 'ja'])

const currentLocale = computed<Locale>(() => {
  const raw = getRegValue(LOCALE_REG_PATH, 'Locale', 'zh-TW') as Locale
  return VALID_LOCALES.has(raw) ? raw : 'zh-TW'
})

watch(
  currentLocale,
  (loc) => {
    document.documentElement.lang = loc
  },
  { immediate: true },
)

export function useI18n() {
  const messages = computed(() => MESSAGES[currentLocale.value])
  const dateLocale = computed(
    () => LOCALE_OPTIONS.find((item) => item.code === currentLocale.value)?.dateLocale ?? 'zh-TW',
  )

  function setLocale(locale: Locale) {
    setRegValue(LOCALE_REG_PATH, 'Locale', locale)
  }

  return {
    locale: currentLocale,
    localeOptions: LOCALE_OPTIONS,
    messages,
    dateLocale,
    setLocale,
  }
}
