<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { useResizableDialog } from '../../composables/useResizableDialog'
import {
  useVirtualFs,
  type AppFileNode,
  type ExecutableAppId,
  type FolderNode,
  type TextFileNode,
} from '../../fs/virtualFs'
import { useI18n } from '../../i18n'
import WindowResizeHandles from '../WindowResizeHandles.vue'

const props = defineProps<{
  inactive?: boolean
  initialOffset?: number
  startInEditMode?: boolean
}>()

const emit = defineEmits<{
  close: []
  minimize: []
  focus: []
  launchApp: [appId: ExecutableAppId]
}>()

const { messages } = useI18n()
const {
  rootDrive,
  formatFsPath,
  getFolderAtPath,
  sortNodes,
  createFolderAtPath,
  deleteNodeAtPath,
  writeFileAtPath,
  refreshFromDisk,
} = useVirtualFs()

const dialogRef = ref<HTMLElement | null>(null)
const screenRef = ref<HTMLElement | null>(null)
const inputRef = ref<HTMLInputElement | null>(null)
const editTextareaRef = ref<HTMLTextAreaElement | null>(null)
const saveAsInputRef = ref<HTMLInputElement | null>(null)

const {
  isDragging,
  isMaximized,
  windowStyle,
  toggleMaximize,
  onTitleBarPointerDown,
  handleTitleBarDoubleClick,
  onResizePointerDown,
} = useResizableDialog(dialogRef, {
  initialWidth: 580,
  initialHeight: 380,
  minWidth: 360,
  minHeight: 240,
  initialOffset: props.initialOffset ?? 0,
})

const currentPath = ref<string[]>(['C:'])
const commandInput = ref('')
const commandHistory = ref<string[]>([])
const historyIndex = ref(-1)
const pendingPagedLines = ref<string[]>([])

const lines = ref<string[]>([
  'Papua WebOS [Version 98.0.3547]',
  '   (C)Copyright Papua WebOS Project 1998-2026.',
  '',
])

const isPaused = computed(() => pendingPagedLines.value.length > 0)
const PAGE_SIZE = 14

// EDIT.COM TUI state
const isEditMode = ref(false)
const editDirPath = ref<string[]>(['C:'])
const editFileName = ref<string | null>(null)
const editContent = ref('')
const editSavedContent = ref('')
const editFileMenuOpen = ref(false)
const editSaveAsOpen = ref(false)
const editSaveAsName = ref('')
const editStatusMessage = ref('F2=Save  Esc=Exit')
const editCursorLine = ref(1)
const editCursorCol = ref(1)
let editStatusTimer: number | undefined

const promptText = computed(() => `${formatFsPath(currentPath.value)}>`)
const editIsDirty = computed(() => editContent.value !== editSavedContent.value)
const editHeaderTitle = computed(() => {
  const name = editFileName.value ?? 'UNTITLED'
  return `${editIsDirty.value ? '*' : ''}${name}`
})
const editCursorDisplay = computed(
  () =>
    `${String(editCursorLine.value).padStart(5, '0')}:${String(editCursorCol.value).padStart(5, '0')}`,
)

function focusInput() {
  if (isEditMode.value) {
    if (editSaveAsOpen.value) {
      saveAsInputRef.value?.focus()
    } else {
      editTextareaRef.value?.focus()
    }
    return
  }
  if (isPaused.value) {
    advancePage()
    return
  }
  inputRef.value?.focus()
}

function advancePage() {
  if (pendingPagedLines.value.length === 0) return
  const chunk = pendingPagedLines.value.splice(0, PAGE_SIZE)
  appendLines(...chunk)
  if (pendingPagedLines.value.length === 0) {
    void nextTick(() => {
      inputRef.value?.focus()
      void scrollToBottom()
    })
  } else {
    void scrollToBottom()
  }
}

function outputLines(out: string[], pause: boolean) {
  if (!pause || out.length <= PAGE_SIZE) {
    appendLines(...out)
    return
  }
  appendLines(...out.slice(0, PAGE_SIZE))
  pendingPagedLines.value = out.slice(PAGE_SIZE)
}

async function scrollToBottom() {
  await nextTick()
  if (screenRef.value) {
    screenRef.value.scrollTop = screenRef.value.scrollHeight
  }
}

function appendLines(...newLines: string[]) {
  lines.value.push(...newLines)
}

function setTransientEditStatus(msg: string) {
  editStatusMessage.value = msg
  if (editStatusTimer !== undefined) {
    window.clearTimeout(editStatusTimer)
  }
  editStatusTimer = window.setTimeout(() => {
    editStatusMessage.value = 'F2=Save  Esc=Exit'
  }, 2200)
}

function updateEditCursor() {
  const el = editTextareaRef.value
  if (!el) return
  const pos = el.selectionStart ?? 0
  const before = editContent.value.slice(0, pos)
  const parts = before.split('\n')
  editCursorLine.value = parts.length
  editCursorCol.value = (parts[parts.length - 1]?.length ?? 0) + 1
}

function resolveFolderPath(rawTarget: string): string[] | null {
  const normalized = rawTarget.trim().replace(/\//g, '\\')
  if (!normalized) return [...currentPath.value]

  let workingPath: string[]
  let remainder = normalized

  if (/^c:/i.test(remainder)) {
    workingPath = ['C:']
    remainder = remainder.slice(2)
    if (remainder.startsWith('\\')) {
      remainder = remainder.slice(1)
    }
  } else if (remainder.startsWith('\\')) {
    workingPath = ['C:']
    remainder = remainder.slice(1)
  } else {
    workingPath = [...currentPath.value]
  }

  const segments = remainder.split('\\').filter(Boolean)
  for (const segment of segments) {
    if (segment === '.') continue
    if (segment === '..') {
      if (workingPath.length > 1) {
        workingPath.pop()
      }
      continue
    }

    const parent = getFolderAtPath(workingPath)
    if (!parent) return null

    const match = parent.children.find(
      (child): child is FolderNode =>
        child.type === 'folder' && child.name.toLowerCase() === segment.toLowerCase(),
    )
    if (!match) return null
    workingPath.push(match.name)
  }

  return workingPath
}

function findExecutable(rawCommand: string): AppFileNode | null {
  const normalized = rawCommand.trim().replace(/\//g, '\\')
  if (!normalized) return null

  const lastSlash = normalized.lastIndexOf('\\')
  let targetDirPath: string[] | null
  let fileToken: string

  if (lastSlash !== -1) {
    const dirPart = normalized.slice(0, lastSlash) || '\\'
    fileToken = normalized.slice(lastSlash + 1)
    targetDirPath = resolveFolderPath(dirPart)
  } else {
    targetDirPath = [...currentPath.value]
    fileToken = normalized
  }

  if (!targetDirPath || !fileToken) return null
  const folder = getFolderAtPath(targetDirPath)
  if (!folder) return null

  const tokenLower = fileToken.toLowerCase()
  return (
    folder.children.find((node): node is AppFileNode => {
      if (node.type !== 'app') return false
      const nameLower = node.name.toLowerCase()
      const baseName = nameLower.replace(/\.(exe|com)$/i, '')
      return nameLower === tokenLower || baseName === tokenLower
    }) ?? null
  )
}

async function openEditMode(rawFileArg = '') {
  await refreshFromDisk()

  const trimmedArg = rawFileArg.trim().replace(/\//g, '\\')
  let targetDir: string[] = [...currentPath.value]
  let targetName: string | null = null
  let initialContent = ''

  if (trimmedArg) {
    const lastSlash = trimmedArg.lastIndexOf('\\')
    if (lastSlash !== -1) {
      const dirPart = trimmedArg.slice(0, lastSlash) || '\\'
      const resolved = resolveFolderPath(dirPart)
      if (!resolved) {
        appendLines('Path not found', '')
        scrollToBottom()
        return
      }
      targetDir = resolved
      targetName = trimmedArg.slice(lastSlash + 1) || null
    } else {
      targetName = trimmedArg
    }

    if (targetName) {
      const folder = getFolderAtPath(targetDir)
      const existing = folder?.children.find(
        (child): child is TextFileNode =>
          child.type === 'file' && child.name.toLowerCase() === targetName!.toLowerCase(),
      )
      if (existing) {
        targetName = existing.name
        initialContent = existing.content
      }
    }
  }

  editDirPath.value = targetDir
  editFileName.value = targetName
  editContent.value = initialContent
  editSavedContent.value = initialContent
  editFileMenuOpen.value = false
  editSaveAsOpen.value = false
  editStatusMessage.value = 'F2=Save  Esc=Exit'
  editCursorLine.value = 1
  editCursorCol.value = 1
  isEditMode.value = true

  await nextTick()
  editTextareaRef.value?.focus()
}

function exitEditMode() {
  isEditMode.value = false
  editFileMenuOpen.value = false
  editSaveAsOpen.value = false
  nextTick(() => {
    inputRef.value?.focus()
    void scrollToBottom()
  })
}

function editNewFile() {
  editFileMenuOpen.value = false
  editFileName.value = null
  editContent.value = ''
  editSavedContent.value = ''
  editCursorLine.value = 1
  editCursorCol.value = 1
  setTransientEditStatus('New buffer')
  editTextareaRef.value?.focus()
}

async function openEditSaveAs() {
  editFileMenuOpen.value = false
  editSaveAsName.value = editFileName.value ?? 'UNTITLED.TXT'
  editSaveAsOpen.value = true
  await nextTick()
  saveAsInputRef.value?.focus()
  saveAsInputRef.value?.select()
}

function confirmEditSaveAs() {
  let name = editSaveAsName.value.trim()
  if (!name) return
  if (!name.includes('.')) {
    name = `${name}.txt`
  }

  const saved = writeFileAtPath(editDirPath.value, name, editContent.value)
  if (!saved) {
    setTransientEditStatus('Invalid file name')
    return
  }

  editFileName.value = saved.name
  editSavedContent.value = editContent.value
  editSaveAsOpen.value = false
  const dirText = formatFsPath(editDirPath.value)
  const fullPath = dirText.endsWith('\\') ? `${dirText}${saved.name}` : `${dirText}\\${saved.name}`
  setTransientEditStatus(`Saved ${fullPath}`)
  editTextareaRef.value?.focus()
}

function editSave() {
  editFileMenuOpen.value = false
  if (!editFileName.value) {
    void openEditSaveAs()
    return
  }

  const saved = writeFileAtPath(editDirPath.value, editFileName.value, editContent.value)
  if (!saved) {
    void openEditSaveAs()
    return
  }

  editSavedContent.value = editContent.value
  const dirText = formatFsPath(editDirPath.value)
  const fullPath = dirText.endsWith('\\') ? `${dirText}${saved.name}` : `${dirText}\\${saved.name}`
  setTransientEditStatus(`Saved ${fullPath}`)
  editTextareaRef.value?.focus()
}

function formatDirectorySection(
  folderPath: string[],
  folder: FolderNode,
  wide: boolean,
): { sectionLines: string[]; fileCount: number; dirCount: number } {
  const sorted = sortNodes(folder.children)
  const isSubdir = folderPath.length > 1
  const dirCount = sorted.filter((item) => item.type === 'folder').length + (isSubdir ? 2 : 0)
  const fileCount = sorted.filter((item) => item.type !== 'folder').length

  const sectionLines: string[] = [` Directory of ${formatFsPath(folderPath)}`, '']

  if (wide) {
    const entries: string[] = []
    if (isSubdir) {
      entries.push('[.]', '[..]')
    }
    for (const node of sorted) {
      entries.push(node.type === 'folder' ? `[${node.name}]` : node.name)
    }

    const cols = 4
    for (let i = 0; i < entries.length; i += cols) {
      const row = entries
        .slice(i, i + cols)
        .map((entry) => entry.padEnd(16, ' '))
        .join('')
        .trimEnd()
      sectionLines.push(row)
    }
  } else {
    if (isSubdir) {
      sectionLines.push('.              <DIR>', '..             <DIR>')
    }
    for (const node of sorted) {
      const paddedName = node.name.padEnd(15, ' ')
      if (node.type === 'folder') {
        sectionLines.push(`${paddedName}<DIR>`)
      } else if (node.type === 'app') {
        sectionLines.push(`${paddedName}        APP`)
      } else {
        sectionLines.push(`${paddedName}       FILE`)
      }
    }
  }

  sectionLines.push(`        ${fileCount} file(s)`, `        ${dirCount} dir(s)`, '')
  return { sectionLines, fileCount, dirCount }
}

function runDir(arg: string) {
  let wide = false
  let recursive = false
  let pause = false
  const pathTokens: string[] = []

  const rawTokens = arg.trim() ? arg.trim().split(/\s+/) : []
  for (const token of rawTokens) {
    if (token.startsWith('/')) {
      const switches = token.slice(1).split('/').filter(Boolean)
      for (const sw of switches) {
        const lower = sw.toLowerCase()
        if (lower === 'w') {
          wide = true
        } else if (lower === 's') {
          recursive = true
        } else if (lower === 'p') {
          pause = true
        } else {
          appendLines(`Invalid switch - /${sw}`, '')
          return
        }
      }
    } else {
      pathTokens.push(token)
    }
  }

  const targetArg = pathTokens.join(' ')
  const targetPath = targetArg ? resolveFolderPath(targetArg) : [...currentPath.value]
  if (!targetPath) {
    appendLines('File not found', '')
    return
  }

  const startFolder = getFolderAtPath(targetPath) ?? rootDrive
  const out: string[] = [' Volume in drive C is PAPUA-WEBOS', '']

  if (!recursive) {
    const { sectionLines } = formatDirectorySection(targetPath, startFolder, wide)
    out.push(...sectionLines)
  } else {
    let totalFiles = 0
    let totalDirs = 0

    const visit = (folderPath: string[], folder: FolderNode) => {
      const { sectionLines, fileCount, dirCount } = formatDirectorySection(
        folderPath,
        folder,
        wide,
      )
      out.push(...sectionLines)
      totalFiles += fileCount
      totalDirs += dirCount

      const subFolders = sortNodes(folder.children).filter(
        (child): child is FolderNode => child.type === 'folder',
      )
      for (const sub of subFolders) {
        visit([...folderPath, sub.name], sub)
      }
    }

    visit(targetPath, startFolder)
    out.push(
      '     Total Files Listed:',
      `        ${totalFiles} file(s)`,
      `        ${totalDirs} dir(s)`,
      '',
    )
  }

  outputLines(out, pause)
}

function runCd(arg: string) {
  if (!arg) {
    appendLines(formatFsPath(currentPath.value), '')
    return
  }

  const targetPath = resolveFolderPath(arg)
  if (!targetPath) {
    appendLines('Invalid directory', '')
    return
  }

  currentPath.value = targetPath
  appendLines('')
}

function runMkdir(arg: string) {
  if (!arg) {
    appendLines('Required parameter missing', '')
    return
  }

  const created = createFolderAtPath(currentPath.value, arg)
  if (!created) {
    appendLines('Unable to create directory', '')
    return
  }
  appendLines('')
}

function runRmdir(arg: string) {
  if (!arg) {
    appendLines('Required parameter missing', '')
    return
  }

  const current = getFolderAtPath(currentPath.value)
  const target = current?.children.find(
    (child): child is FolderNode =>
      child.type === 'folder' && child.name.toLowerCase() === arg.toLowerCase(),
  )
  if (!target) {
    appendLines('Invalid directory', '')
    return
  }
  if (target.system) {
    appendLines('Access denied', '')
    return
  }
  if (target.children.length > 0) {
    appendLines('Directory is not empty', '')
    return
  }

  deleteNodeAtPath(currentPath.value, target.id)
  appendLines('')
}

function executeCommand() {
  const raw = commandInput.value
  const trimmed = raw.trim()

  appendLines(`${promptText.value}${raw}`)
  commandInput.value = ''
  historyIndex.value = -1

  if (!trimmed) {
    void scrollToBottom()
    return
  }

  commandHistory.value.push(trimmed)

  let cmd: string
  let arg: string
  if (/^cd(\.\.|\\|\/)/i.test(trimmed)) {
    cmd = 'cd'
    arg = trimmed.slice(2).trim()
  } else if (/^dir\//i.test(trimmed)) {
    cmd = 'dir'
    arg = trimmed.slice(3).trim()
  } else {
    const spaceIdx = trimmed.indexOf(' ')
    if (spaceIdx === -1) {
      cmd = trimmed.toLowerCase()
      arg = ''
    } else {
      cmd = trimmed.slice(0, spaceIdx).toLowerCase()
      arg = trimmed.slice(spaceIdx + 1).trim()
    }
  }

  if (cmd === 'dir') {
    runDir(arg)
  } else if (cmd === 'cd') {
    runCd(arg)
  } else if (cmd === 'md' || cmd === 'mkdir') {
    runMkdir(arg)
  } else if (cmd === 'rd' || cmd === 'rmdir') {
    runRmdir(arg)
  } else if (cmd === 'edit' || cmd === 'edit.com') {
    void openEditMode(arg)
    return
  } else if (cmd === 'regedit' || cmd === 'regedit.exe') {
    appendLines('Starting regedit.exe...', '')
    emit('launchApp', 'regedit')
  } else if (cmd === 'taskmgr' || cmd === 'taskmgr.exe') {
    appendLines('Starting taskmgr.exe...', '')
    emit('launchApp', 'taskmgr')
  } else if (cmd === 'ver') {
    appendLines('', 'Papua WebOS [Version 98.0.3547]', '')
  } else if (cmd === 'cls') {
    lines.value = []
  } else if (cmd === 'help') {
    appendLines(
      'Available commands:',
      '  DIR [path] [/W] [/S] [/P]  Display files and folders',
      '  CD [path]                  Change directory (e.g. CD WINDOWS, CD .., CD \\)',
      '  MD <name>                  Create a new folder (alias: MKDIR)',
      '  RD <name>                  Remove an empty folder (alias: RMDIR)',
      '  EDIT [file]                Open MS-DOS Editor (edit.com)',
      '  VER                        Display the Papua WebOS MS-DOS version',
      '  CLS                        Clear screen',
      '  EXIT                       Close MS-DOS Prompt',
      '  <app>[.exe]                Run an app in current folder (e.g. calc, notepad, winver)',
      '',
    )
  } else if (cmd === 'exit') {
    emit('close')
    return
  } else {
    const app = findExecutable(trimmed)
    if (app) {
      if (app.appId === 'msdos') {
        appendLines('MS-DOS Prompt is already running.', '')
      } else if (app.appId === 'edit') {
        void openEditMode(arg)
        return
      } else {
        appendLines(`Starting ${app.name}...`, '')
        emit('launchApp', app.appId)
      }
    } else {
      appendLines('Bad command or file name', '')
    }
  }

  void scrollToBottom()
}

function onInputKeyDown(event: KeyboardEvent) {
  if (event.key === 'ArrowUp') {
    if (commandHistory.value.length === 0) return
    event.preventDefault()
    if (historyIndex.value === -1) {
      historyIndex.value = commandHistory.value.length - 1
    } else if (historyIndex.value > 0) {
      historyIndex.value -= 1
    }
    commandInput.value = commandHistory.value[historyIndex.value] ?? ''
  } else if (event.key === 'ArrowDown') {
    if (historyIndex.value === -1) return
    event.preventDefault()
    if (historyIndex.value < commandHistory.value.length - 1) {
      historyIndex.value += 1
      commandInput.value = commandHistory.value[historyIndex.value] ?? ''
    } else {
      historyIndex.value = -1
      commandInput.value = ''
    }
  }
}

function onWindowKeyDown(event: KeyboardEvent) {
  if (props.inactive) return

  if (!isEditMode.value && isPaused.value) {
    event.preventDefault()
    if (event.key === 'Escape' || ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'c')) {
      pendingPagedLines.value = []
      appendLines('^C', '')
      void nextTick(() => {
        inputRef.value?.focus()
        void scrollToBottom()
      })
    } else {
      advancePage()
    }
    return
  }

  if (!isEditMode.value) return

  if (event.key === 'F2' || ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's')) {
    event.preventDefault()
    editSave()
  } else if (event.key === 'Escape') {
    event.preventDefault()
    if (editSaveAsOpen.value) {
      editSaveAsOpen.value = false
      editTextareaRef.value?.focus()
    } else if (editFileMenuOpen.value) {
      editFileMenuOpen.value = false
      editTextareaRef.value?.focus()
    } else {
      exitEditMode()
    }
  }
}

onMounted(() => {
  window.addEventListener('keydown', onWindowKeyDown)
  if (props.startInEditMode) {
    void openEditMode()
  } else {
    focusInput()
  }
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onWindowKeyDown)
  if (editStatusTimer !== undefined) {
    window.clearTimeout(editStatusTimer)
  }
})
</script>

<template>
  <div
    ref="dialogRef"
    class="window msdos-dialog"
    :class="{ maximized: isMaximized }"
    role="dialog"
    aria-labelledby="msdos-dialog-title"
    :style="windowStyle"
    @pointerdown="emit('focus')"
  >
    <WindowResizeHandles :disabled="isMaximized" @resize-start="onResizePointerDown" />

    <div
      class="title-bar"
      :class="{ inactive, dragging: isDragging && !isMaximized }"
      @pointerdown="onTitleBarPointerDown"
      @dblclick="handleTitleBarDoubleClick"
    >
      <div id="msdos-dialog-title" class="title-bar-text msdos-title">
        <svg
          width="14"
          height="14"
          viewBox="0 0 16 16"
          aria-hidden="true"
          shape-rendering="crispEdges"
        >
          <rect x="1" y="2" width="14" height="12" fill="#000000" stroke="#808080" stroke-width="1" />
          <rect x="2" y="3" width="12" height="2" fill="#000080" />
          <rect x="3" y="7" width="2" height="1" fill="#ffffff" />
          <rect x="4" y="8" width="2" height="1" fill="#ffffff" />
          <rect x="3" y="9" width="2" height="1" fill="#ffffff" />
          <rect x="7" y="10" width="4" height="1" fill="#ffffff" />
        </svg>
        <span>{{ isEditMode ? `${messages.editTitle} (EDIT.COM)` : messages.msdosTitle }}</span>
      </div>
      <div class="title-bar-controls">
        <button type="button" aria-label="Minimize" @click="emit('minimize')"></button>
        <button
          type="button"
          :aria-label="isMaximized ? 'Restore' : 'Maximize'"
          @click="toggleMaximize"
        ></button>
        <button type="button" aria-label="Close" @click="emit('close')"></button>
      </div>
    </div>

    <div class="window-body msdos-body">
      <!-- MS-DOS EDIT.COM Blue-Screen TUI -->
      <div v-if="isEditMode" class="dos-edit-screen" @click="editFileMenuOpen = false">
        <div class="dos-edit-menubar" @click.stop>
          <div class="dos-edit-menu-anchor">
            <button
              type="button"
              class="dos-edit-menu-btn"
              :class="{ active: editFileMenuOpen }"
              @click="editFileMenuOpen = !editFileMenuOpen"
            >
              <u>F</u>ile
            </button>

            <div v-if="editFileMenuOpen" class="dos-edit-dropdown" role="menu">
              <button type="button" class="dos-edit-drop-item" @click="editNewFile">
                <span><u>N</u>ew</span>
              </button>
              <button type="button" class="dos-edit-drop-item" @click="editSave">
                <span><u>S</u>ave</span>
                <span>F2</span>
              </button>
              <button type="button" class="dos-edit-drop-item" @click="openEditSaveAs">
                <span>Save <u>A</u>s...</span>
              </button>
              <div class="dos-edit-drop-sep"></div>
              <button type="button" class="dos-edit-drop-item" @click="exitEditMode">
                <span>E<u>x</u>it</span>
                <span>Esc</span>
              </button>
            </div>
          </div>

          <div class="dos-edit-quick-actions">
            <button type="button" class="dos-edit-menu-btn" @click="editSave">
              [F2 Save]
            </button>
            <button type="button" class="dos-edit-menu-btn" @click="exitEditMode">
              [Esc Exit]
            </button>
          </div>
        </div>

        <div class="dos-edit-frame">
          <div class="dos-edit-header">
            <span class="dos-edit-filename">{{ editHeaderTitle }}</span>
          </div>

          <textarea
            ref="editTextareaRef"
            v-model="editContent"
            class="dos-edit-textarea"
            spellcheck="false"
            aria-label="MS-DOS Editor"
            @input="updateEditCursor"
            @keyup="updateEditCursor"
            @click="updateEditCursor"
          ></textarea>

          <!-- DOS-style Save As Dialog -->
          <div v-if="editSaveAsOpen" class="dos-saveas-backdrop" @click.self="editSaveAsOpen = false">
            <form class="dos-saveas-box" @submit.prevent="confirmEditSaveAs">
              <div class="dos-saveas-title">Save As ({{ formatFsPath(editDirPath) }})</div>
              <label class="dos-saveas-label" for="dos-saveas-input">File Name:</label>
              <input
                id="dos-saveas-input"
                ref="saveAsInputRef"
                v-model="editSaveAsName"
                type="text"
                class="dos-saveas-input"
                autocomplete="off"
                spellcheck="false"
              />
              <div class="dos-saveas-actions">
                <button type="submit" class="dos-saveas-btn">&lt; OK &gt;</button>
                <button
                  type="button"
                  class="dos-saveas-btn"
                  @click="editSaveAsOpen = false"
                >
                  &lt; Cancel &gt;
                </button>
              </div>
            </form>
          </div>
        </div>

        <div class="dos-edit-statusbar">
          <span>{{ editStatusMessage }}</span>
          <span>{{ editCursorDisplay }}</span>
        </div>
      </div>

      <!-- Standard MS-DOS Black Command Prompt -->
      <div v-else ref="screenRef" class="sunken-panel msdos-screen" @click="focusInput">
        <div v-for="(line, index) in lines" :key="index" class="dos-line">
          {{ line || '\u00A0' }}
        </div>

        <div v-if="isPaused" class="dos-line dos-pause">
          Press any key to continue . . .
        </div>

        <form v-else class="dos-prompt-row" @submit.prevent="executeCommand">
          <span class="dos-prompt">{{ promptText }}</span>
          <input
            ref="inputRef"
            v-model="commandInput"
            type="text"
            class="dos-input"
            autocomplete="off"
            autocapitalize="off"
            spellcheck="false"
            aria-label="MS-DOS command input"
            @keydown="onInputKeyDown"
          />
        </form>
      </div>
    </div>
  </div>
</template>

<style scoped>
.msdos-dialog {
  position: absolute;
  display: flex;
  flex-direction: column;
  max-width: 100%;
  max-height: 100%;
  padding: 3px;
  box-sizing: border-box;
}

.msdos-dialog.maximized {
  inset: 0;
  width: 100%;
  height: 100%;
  padding: 3px;
}

.msdos-dialog.maximized .title-bar {
  cursor: default;
}

.title-bar {
  cursor: grab;
  user-select: none;
}

.title-bar.dragging {
  cursor: grabbing;
}

.msdos-title {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.msdos-body {
  flex: 1;
  min-height: 0;
  display: flex;
  margin: 3px 2px 2px;
  padding: 0;
}

.msdos-screen {
  flex: 1;
  width: 100%;
  height: 100%;
  padding: 6px 8px;
  box-sizing: border-box;
  border: none;
  border-image: none;
  box-shadow:
    inset -1px -1px #dfdfdf,
    inset 1px 1px #808080;
  background: #000000;
  color: #c0c0c0;
  font-family: 'Courier New', Courier, monospace;
  font-size: 13px;
  line-height: 1.35;
  overflow-y: auto;
  cursor: text;
}

.dos-line {
  white-space: pre-wrap;
  word-break: break-all;
}

.dos-prompt-row {
  display: flex;
  align-items: center;
}

.dos-prompt {
  white-space: pre;
  flex-shrink: 0;
}

.dos-input {
  flex: 1;
  min-width: 0;
  height: auto;
  padding: 0;
  background: transparent;
  box-shadow: none;
  color: #c0c0c0;
  caret-color: #c0c0c0;
  font-family: 'Courier New', Courier, monospace;
  font-size: 13px;
  line-height: 1.35;
}

.dos-input:focus {
  outline: none;
}

/* Classic MS-DOS EDIT.COM Blue-Screen TUI */
.dos-edit-screen {
  flex: 1;
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
  background: #0000aa;
  color: #ffffff;
  font-family: 'Courier New', Courier, monospace;
  font-size: 13px;
  box-sizing: border-box;
  box-shadow:
    inset -1px -1px #dfdfdf,
    inset 1px 1px #808080;
  overflow: hidden;
}

.dos-edit-menubar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  background: #c0c0c0;
  color: #000000;
  padding: 0 4px;
  height: 20px;
  flex-shrink: 0;
  user-select: none;
}

.dos-edit-menu-anchor {
  position: relative;
}

.dos-edit-quick-actions {
  display: flex;
  align-items: center;
  gap: 2px;
}

.dos-edit-menu-btn {
  min-width: 0;
  min-height: 0;
  height: 20px;
  padding: 0 6px;
  background: transparent;
  box-shadow: none;
  text-shadow: none;
  color: #000000;
  font-family: 'Courier New', Courier, monospace;
  font-size: 12px;
  cursor: pointer;
}

.dos-edit-menu-btn:hover,
.dos-edit-menu-btn.active,
.dos-edit-menu-btn:not(:disabled):active {
  background: #000000;
  color: #ffffff;
  box-shadow: none;
  text-shadow: none;
  outline: none;
}

.dos-edit-dropdown {
  position: absolute;
  top: 100%;
  left: 0;
  z-index: 35;
  min-width: 140px;
  background: #c0c0c0;
  border: 2px solid #000000;
  box-shadow: 4px 4px 0 rgba(0, 0, 0, 0.55);
  display: flex;
  flex-direction: column;
  padding: 2px 0;
}

.dos-edit-drop-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  min-width: 0;
  min-height: 0;
  padding: 3px 10px;
  background: transparent;
  box-shadow: none;
  text-shadow: none;
  color: #000000;
  font-family: 'Courier New', Courier, monospace;
  font-size: 12px;
  cursor: pointer;
}

.dos-edit-drop-item:hover,
.dos-edit-drop-item:not(:disabled):active {
  background: #000000;
  color: #ffffff;
  box-shadow: none;
  text-shadow: none;
  outline: none;
}

.dos-edit-drop-sep {
  height: 1px;
  margin: 2px 4px;
  background: #000000;
}

.dos-edit-frame {
  position: relative;
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  margin: 4px;
  border: 2px double #c0c0c0;
  box-sizing: border-box;
}

.dos-edit-header {
  display: flex;
  justify-content: center;
  margin-top: -10px;
  pointer-events: none;
}

.dos-edit-filename {
  padding: 0 8px;
  background: #c0c0c0;
  color: #0000aa;
  font-weight: 700;
  font-size: 12px;
  line-height: 16px;
}

.dos-edit-textarea {
  flex: 1;
  width: 100%;
  height: 100%;
  padding: 6px 8px;
  box-sizing: border-box;
  border: none;
  box-shadow: none;
  resize: none;
  background: #0000aa;
  color: #ffffff;
  caret-color: #ffff55;
  font-family: 'Courier New', Courier, monospace;
  font-size: 13px;
  line-height: 1.35;
}

.dos-edit-textarea:focus {
  outline: none;
}

.dos-saveas-backdrop {
  position: absolute;
  inset: 0;
  z-index: 30;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(0, 0, 80, 0.55);
}

.dos-saveas-box {
  width: 280px;
  max-width: calc(100% - 16px);
  padding: 10px 12px;
  background: #c0c0c0;
  color: #000000;
  border: 2px double #000000;
  box-shadow: 6px 6px 0 rgba(0, 0, 0, 0.6);
  display: flex;
  flex-direction: column;
  gap: 8px;
  box-sizing: border-box;
}

.dos-saveas-title {
  font-weight: 700;
  text-align: center;
}

.dos-saveas-label {
  color: #000000;
  font-family: 'Courier New', Courier, monospace;
  font-size: 12px;
}

.dos-saveas-input {
  width: 100%;
  height: 22px;
  padding: 2px 4px;
  background: #0000aa;
  color: #ffffff;
  caret-color: #ffff55;
  box-shadow: none;
  border: 1px solid #000000;
  font-family: 'Courier New', Courier, monospace;
  font-size: 12px;
}

.dos-saveas-actions {
  display: flex;
  justify-content: center;
  gap: 12px;
}

.dos-saveas-btn {
  min-width: 0;
  min-height: 0;
  padding: 2px 8px;
  background: #00aaaa;
  color: #000000;
  box-shadow: 2px 2px 0 #000000;
  text-shadow: none;
  font-family: 'Courier New', Courier, monospace;
  font-size: 12px;
  cursor: pointer;
}

.dos-saveas-btn:hover,
.dos-saveas-btn:not(:disabled):active {
  background: #000000;
  color: #ffffff;
  box-shadow: 2px 2px 0 #000000;
  text-shadow: none;
}

.dos-edit-statusbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 20px;
  padding: 0 8px;
  background: #00aaaa;
  color: #000000;
  font-size: 12px;
  flex-shrink: 0;
  user-select: none;
}
</style>
