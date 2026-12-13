<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useResizableDialog } from '../../composables/useResizableDialog'
import {
  useVirtualFs,
  type FsNode,
  type TextFileNode,
} from '../../fs/virtualFs'
import { useI18n } from '../../i18n'
import WindowResizeHandles from '../WindowResizeHandles.vue'

export interface NotepadFileRef {
  path: string[]
  name: string
  content: string
}

const props = defineProps<{
  inactive?: boolean
  initialOffset?: number
  fileToOpen?: NotepadFileRef | null
}>()

const emit = defineEmits<{
  close: []
  minimize: []
  focus: []
}>()

const { messages } = useI18n()
const {
  rootDrive,
  formatFsPath,
  getFolderAtPath,
  sortNodes,
  writeFileAtPath,
  refreshFromDisk,
} = useVirtualFs()

const dialogRef = ref<HTMLElement | null>(null)
const menuBarRef = ref<HTMLElement | null>(null)
const textareaRef = ref<HTMLTextAreaElement | null>(null)
const fileNameInputRef = ref<HTMLInputElement | null>(null)

const openMenu = ref<'file' | 'edit' | 'format' | null>(null)

const {
  isDragging,
  isMaximized,
  windowStyle,
  toggleMaximize,
  onTitleBarPointerDown,
  handleTitleBarDoubleClick,
  onResizePointerDown,
} = useResizableDialog(dialogRef, {
  initialWidth: 520,
  initialHeight: 370,
  minWidth: 340,
  minHeight: 240,
  initialOffset: props.initialOffset ?? 0,
})

const content = ref('')
const wordWrap = ref(true)
const currentFile = ref<{ path: string[]; name: string } | null>(null)
const savedContent = ref('')
const justSaved = ref(false)
let savedToastTimer: number | undefined

const fileDialogMode = ref<'open' | 'save' | null>(null)
const browsePath = ref<string[]>(['C:'])
const selectedFileName = ref('')
const fileNameInput = ref('')

const isDirty = computed(() => content.value !== savedContent.value)

const displayFileName = computed(
  () => currentFile.value?.name ?? messages.value.notepadUntitled,
)

const fullFilePath = computed(() => {
  if (!currentFile.value) return messages.value.notepadUntitled
  const dir = formatFsPath(currentFile.value.path)
  return dir.endsWith('\\')
    ? `${dir}${currentFile.value.name}`
    : `${dir}\\${currentFile.value.name}`
})

const lineCount = computed(() => (content.value === '' ? 1 : content.value.split('\n').length))
const charCount = computed(() => content.value.length)

const browseFolder = computed(() => getFolderAtPath(browsePath.value) ?? rootDrive)
const browsePathString = computed(() => formatFsPath(browsePath.value))
const canBrowseUp = computed(() => browsePath.value.length > 1)

const browseEntries = computed<FsNode[]>(() =>
  sortNodes(browseFolder.value.children).filter(
    (node) => node.type === 'folder' || node.type === 'file',
  ),
)

function loadFile(file: NotepadFileRef) {
  currentFile.value = { path: [...file.path], name: file.name }
  content.value = file.content
  savedContent.value = file.content
  fileDialogMode.value = null
}

watch(
  () => props.fileToOpen,
  (file) => {
    if (file) {
      loadFile(file)
    }
  },
  { immediate: true },
)

function triggerSavedIndicator() {
  justSaved.value = true
  if (savedToastTimer !== undefined) {
    window.clearTimeout(savedToastTimer)
  }
  savedToastTimer = window.setTimeout(() => {
    justSaved.value = false
  }, 2000)
}

function closeMenu() {
  openMenu.value = null
}

function toggleMenu(menu: 'file' | 'edit' | 'format') {
  openMenu.value = openMenu.value === menu ? null : menu
}

function hoverMenu(menu: 'file' | 'edit' | 'format') {
  if (openMenu.value !== null) {
    openMenu.value = menu
  }
}

function handleNew() {
  closeMenu()
  currentFile.value = null
  content.value = ''
  savedContent.value = ''
  justSaved.value = false
  fileDialogMode.value = null
  textareaRef.value?.focus()
}

async function openFileDialog(mode: 'open' | 'save') {
  closeMenu()
  await refreshFromDisk()
  fileDialogMode.value = mode
  browsePath.value = currentFile.value ? [...currentFile.value.path] : ['C:']
  selectedFileName.value = ''
  fileNameInput.value =
    mode === 'save' ? (currentFile.value?.name ?? 'document.txt') : ''

  if (mode === 'save') {
    await nextTick()
    fileNameInputRef.value?.focus()
    fileNameInputRef.value?.select()
  }
}

function closeFileDialog() {
  fileDialogMode.value = null
  textareaRef.value?.focus()
}

function browseUp() {
  if (!canBrowseUp.value) return
  browsePath.value = browsePath.value.slice(0, -1)
  selectedFileName.value = ''
}

function handleEntryClick(node: FsNode) {
  if (node.type === 'file') {
    selectedFileName.value = node.name
    fileNameInput.value = node.name
  }
}

function handleEntryDoubleClick(node: FsNode) {
  if (node.type === 'folder') {
    browsePath.value = [...browsePath.value, node.name]
    selectedFileName.value = ''
    return
  }

  if (node.type === 'file') {
    if (fileDialogMode.value === 'open') {
      loadFile({ path: browsePath.value, name: node.name, content: node.content })
    } else {
      fileNameInput.value = node.name
      confirmSaveAs()
    }
  }
}

function confirmOpen() {
  const targetName = (selectedFileName.value || fileNameInput.value).trim()
  if (!targetName) return

  const file = browseFolder.value.children.find(
    (child): child is TextFileNode =>
      child.type === 'file' && child.name.toLowerCase() === targetName.toLowerCase(),
  )
  if (!file) return

  loadFile({ path: browsePath.value, name: file.name, content: file.content })
}

function confirmSaveAs() {
  let targetName = fileNameInput.value.trim()
  if (!targetName) return
  if (!targetName.includes('.')) {
    targetName = `${targetName}.txt`
  }

  const saved = writeFileAtPath(browsePath.value, targetName, content.value)
  if (!saved) return

  currentFile.value = { path: [...browsePath.value], name: saved.name }
  savedContent.value = content.value
  fileDialogMode.value = null
  triggerSavedIndicator()
  textareaRef.value?.focus()
}

function handleSave() {
  closeMenu()
  if (!currentFile.value) {
    void openFileDialog('save')
    return
  }

  const saved = writeFileAtPath(currentFile.value.path, currentFile.value.name, content.value)
  if (!saved) {
    void openFileDialog('save')
    return
  }

  savedContent.value = content.value
  triggerSavedIndicator()
}

function clearContent() {
  closeMenu()
  content.value = ''
  textareaRef.value?.focus()
}

function toggleWordWrap() {
  wordWrap.value = !wordWrap.value
  closeMenu()
  textareaRef.value?.focus()
}

function handleExit() {
  closeMenu()
  emit('close')
}

function onDocumentPointerDown(event: PointerEvent) {
  if (!openMenu.value) return
  if (menuBarRef.value && !menuBarRef.value.contains(event.target as Node)) {
    closeMenu()
  }
}

function onKeyDown(event: KeyboardEvent) {
  if (props.inactive) return
  if (event.key === 'Escape' && openMenu.value) {
    closeMenu()
    return
  }
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
    event.preventDefault()
    handleSave()
  }
}

onMounted(() => {
  document.addEventListener('pointerdown', onDocumentPointerDown)
  window.addEventListener('keydown', onKeyDown)
  textareaRef.value?.focus()
})

onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', onDocumentPointerDown)
  window.removeEventListener('keydown', onKeyDown)
  if (savedToastTimer !== undefined) {
    window.clearTimeout(savedToastTimer)
  }
})
</script>

<template>
  <div
    ref="dialogRef"
    class="window notepad-dialog"
    :class="{ maximized: isMaximized }"
    role="dialog"
    aria-labelledby="notepad-dialog-title"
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
      <div id="notepad-dialog-title" class="title-bar-text notepad-title">
        <svg
          width="14"
          height="14"
          viewBox="0 0 16 16"
          aria-hidden="true"
          shape-rendering="crispEdges"
        >
          <rect x="2" y="1" width="12" height="14" fill="#ffffff" stroke="#000000" stroke-width="1" />
          <rect x="2" y="1" width="12" height="3" fill="#008080" />
          <rect x="4" y="6" width="8" height="1" fill="#000000" />
          <rect x="4" y="9" width="8" height="1" fill="#000000" />
          <rect x="4" y="12" width="5" height="1" fill="#000000" />
        </svg>
        <span>{{ isDirty ? '*' : '' }}{{ displayFileName }} - {{ messages.notepadTitle }}</span>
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

    <nav ref="menuBarRef" class="notepad-menubar" role="menubar" aria-label="Notepad menu">
      <div class="menu-item-wrapper">
        <button
          type="button"
          class="menubar-trigger"
          :class="{ open: openMenu === 'file' }"
          role="menuitem"
          aria-haspopup="menu"
          :aria-expanded="openMenu === 'file'"
          @click="toggleMenu('file')"
          @mouseenter="hoverMenu('file')"
        >
          {{ messages.notepadMenuFile }}
        </button>

        <div v-if="openMenu === 'file'" class="window menu-dropdown" role="menu">
          <button type="button" class="dropdown-item" role="menuitem" @click="handleNew">
            <span>{{ messages.notepadNew }}</span>
          </button>
          <button type="button" class="dropdown-item" role="menuitem" @click="openFileDialog('open')">
            <span>{{ messages.notepadOpen }}</span>
          </button>
          <button type="button" class="dropdown-item" role="menuitem" @click="handleSave">
            <span>{{ messages.notepadSave }}</span>
            <span class="shortcut">Ctrl+S</span>
          </button>
          <button type="button" class="dropdown-item" role="menuitem" @click="openFileDialog('save')">
            <span>{{ messages.notepadSaveAs }}</span>
          </button>
          <div class="dropdown-divider" role="separator"></div>
          <button type="button" class="dropdown-item" role="menuitem" @click="handleExit">
            <span>{{ messages.notepadExit }}</span>
          </button>
        </div>
      </div>

      <div class="menu-item-wrapper">
        <button
          type="button"
          class="menubar-trigger"
          :class="{ open: openMenu === 'edit' }"
          role="menuitem"
          aria-haspopup="menu"
          :aria-expanded="openMenu === 'edit'"
          @click="toggleMenu('edit')"
          @mouseenter="hoverMenu('edit')"
        >
          {{ messages.notepadMenuEdit }}
        </button>

        <div v-if="openMenu === 'edit'" class="window menu-dropdown" role="menu">
          <button type="button" class="dropdown-item" role="menuitem" @click="clearContent">
            <span>{{ messages.notepadClear }}</span>
          </button>
        </div>
      </div>

      <div class="menu-item-wrapper">
        <button
          type="button"
          class="menubar-trigger"
          :class="{ open: openMenu === 'format' }"
          role="menuitem"
          aria-haspopup="menu"
          :aria-expanded="openMenu === 'format'"
          @click="toggleMenu('format')"
          @mouseenter="hoverMenu('format')"
        >
          {{ messages.notepadMenuFormat }}
        </button>

        <div v-if="openMenu === 'format'" class="window menu-dropdown" role="menu">
          <button
            type="button"
            class="dropdown-item"
            role="menuitemcheckbox"
            :aria-checked="wordWrap"
            @click="toggleWordWrap"
          >
            <span class="dropdown-check" aria-hidden="true">{{ wordWrap ? '✓' : '' }}</span>
            <span>{{ messages.notepadWordWrap }}</span>
          </button>
        </div>
      </div>
    </nav>

    <div class="window-body notepad-body">
      <textarea
        ref="textareaRef"
        v-model="content"
        class="notepad-editor"
        :class="{ nowrap: !wordWrap }"
        :wrap="wordWrap ? 'soft' : 'off'"
        spellcheck="false"
        :aria-label="messages.notepadTitle"
      ></textarea>

      <!-- Open / Save As modal overlay -->
      <div v-if="fileDialogMode" class="file-modal-backdrop" @click.self="closeFileDialog">
        <div class="window file-modal" role="dialog" aria-modal="true">
          <div class="title-bar">
            <div class="title-bar-text">
              {{
                fileDialogMode === 'open'
                  ? messages.notepadOpenDialogTitle
                  : messages.notepadSaveDialogTitle
              }}
            </div>
            <div class="title-bar-controls">
              <button type="button" aria-label="Close" @click="closeFileDialog"></button>
            </div>
          </div>

          <div class="window-body file-modal-body">
            <div class="modal-path-row">
              <button
                type="button"
                class="toolbar-btn"
                :disabled="!canBrowseUp"
                @click="browseUp"
              >
                ▲ {{ messages.explorerUp }}
              </button>
              <input
                type="text"
                class="modal-path-input"
                :value="browsePathString"
                readonly
              />
            </div>

            <div class="sunken-panel modal-file-list" role="listbox">
              <p v-if="browseEntries.length === 0" class="modal-empty">
                {{ messages.notepadNoFiles }}
              </p>
              <button
                v-for="entry in browseEntries"
                :key="entry.id"
                type="button"
                class="modal-entry"
                :class="{ selected: entry.type === 'file' && selectedFileName === entry.name }"
                @click="handleEntryClick(entry)"
                @dblclick="handleEntryDoubleClick(entry)"
              >
                <svg
                  v-if="entry.type === 'folder'"
                  width="14"
                  height="12"
                  viewBox="0 0 16 14"
                  aria-hidden="true"
                  shape-rendering="crispEdges"
                >
                  <path d="M1 2h5l2 2h7v9H1V2z" fill="#ffd800" stroke="#000000" stroke-width="1" />
                  <rect x="2" y="5" width="12" height="7" fill="#ffff66" />
                </svg>
                <svg
                  v-else
                  width="14"
                  height="14"
                  viewBox="0 0 16 16"
                  aria-hidden="true"
                  shape-rendering="crispEdges"
                >
                  <rect x="2" y="1" width="12" height="14" fill="#ffffff" stroke="#000000" stroke-width="1" />
                  <rect x="4" y="4" width="8" height="1" fill="#808080" />
                  <rect x="4" y="7" width="8" height="1" fill="#808080" />
                  <rect x="4" y="10" width="5" height="1" fill="#808080" />
                </svg>
                <span>{{ entry.name }}</span>
              </button>
            </div>

            <form
              class="modal-footer"
              @submit.prevent="fileDialogMode === 'open' ? confirmOpen() : confirmSaveAs()"
            >
              <div class="modal-filename-row">
                <label for="notepad-filename-input">{{ messages.notepadFileName }}</label>
                <input
                  id="notepad-filename-input"
                  ref="fileNameInputRef"
                  v-model="fileNameInput"
                  type="text"
                  class="modal-filename-input"
                  autocomplete="off"
                />
              </div>

              <div class="field-row modal-buttons">
                <button type="submit" class="default">
                  {{ fileDialogMode === 'open' ? messages.notepadOpen : messages.notepadSave }}
                </button>
                <button type="button" @click="closeFileDialog">
                  {{ messages.cancel }}
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>
    </div>

    <div class="status-bar">
      <p class="status-bar-field">
        {{ fullFilePath }}{{ justSaved ? ` (${messages.notepadSavedHint})` : '' }}
      </p>
      <p class="status-bar-field status-counts">
        {{ messages.notepadStatus(lineCount, charCount) }}
      </p>
    </div>
  </div>
</template>

<style scoped>
.notepad-dialog {
  position: absolute;
  display: flex;
  flex-direction: column;
  max-width: 100%;
  max-height: 100%;
  padding: 3px;
  box-sizing: border-box;
}

.notepad-dialog.maximized {
  inset: 0;
  width: 100%;
  height: 100%;
}

.notepad-dialog.maximized .title-bar {
  cursor: default;
}

.title-bar {
  cursor: grab;
  user-select: none;
}

.title-bar.dragging {
  cursor: grabbing;
}

.notepad-title {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.notepad-menubar {
  display: flex;
  align-items: center;
  gap: 2px;
  padding: 2px 2px 0;
  user-select: none;
}

.menu-item-wrapper {
  position: relative;
}

.menubar-trigger {
  min-width: 0;
  min-height: 18px;
  padding: 2px 6px;
  background: transparent;
  box-shadow: none;
  text-shadow: none;
  color: #000000;
  cursor: default;
}

.menubar-trigger:hover,
.menubar-trigger.open,
.menubar-trigger:not(:disabled):active {
  background: #000080;
  color: #ffffff;
  box-shadow: none;
  text-shadow: none;
  outline: none;
}

.menu-dropdown {
  position: absolute;
  top: 100%;
  left: 0;
  z-index: 40;
  display: flex;
  flex-direction: column;
  min-width: 150px;
  padding: 2px;
  box-sizing: border-box;
}

.dropdown-item {
  display: flex;
  align-items: center;
  gap: 6px;
  width: 100%;
  min-width: 0;
  min-height: 22px;
  padding: 2px 10px;
  background: transparent;
  box-shadow: none;
  text-shadow: none;
  color: #000000;
  text-align: left;
  white-space: nowrap;
  cursor: default;
}

.dropdown-item:hover,
.dropdown-item:focus-visible,
.dropdown-item:not(:disabled):active {
  background: #000080;
  color: #ffffff;
  box-shadow: none;
  text-shadow: none;
  outline: none;
}

.dropdown-check {
  display: inline-block;
  width: 10px;
  font-weight: 700;
}

.shortcut {
  margin-left: auto;
  padding-left: 16px;
}

.dropdown-divider {
  margin: 2px 3px;
  border-top: 1px solid grey;
  border-bottom: 1px solid #ffffff;
}

.toolbar-btn {
  min-width: 0;
  min-height: 20px;
  padding: 0 7px;
}

.notepad-body {
  position: relative;
  flex: 1;
  min-height: 0;
  display: flex;
  margin: 3px 2px 2px;
}

.notepad-editor {
  display: block;
  flex: 1;
  width: 100%;
  height: 100%;
  padding: 6px;
  box-sizing: border-box;
  resize: none;
  font-family: 'Courier New', Courier, monospace;
  font-size: 13px;
  line-height: 1.4;
  color: #000000;
  background: #ffffff;
}

.notepad-editor.nowrap {
  white-space: pre;
  overflow-x: auto;
}

.file-modal-backdrop {
  position: absolute;
  inset: 0;
  z-index: 25;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(0, 0, 0, 0.25);
}

.file-modal {
  width: 310px;
  max-width: calc(100% - 16px);
}

.file-modal-body {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.modal-path-row {
  display: flex;
  align-items: center;
  gap: 4px;
}

.modal-path-input,
input.modal-path-input:read-only {
  flex: 1;
  min-width: 0;
  background-color: #ffffff;
  color: #000000;
}

.modal-file-list {
  height: 115px;
  padding: 4px;
  background: #ffffff;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.modal-empty {
  margin: 4px;
  color: #666666;
}

.modal-entry {
  display: flex;
  align-items: center;
  gap: 6px;
  width: 100%;
  min-width: 0;
  min-height: 20px;
  padding: 2px 4px;
  background: transparent;
  box-shadow: none;
  text-shadow: none;
  color: #000000;
  text-align: left;
  cursor: default;
}

.modal-entry:hover,
.modal-entry:focus,
.modal-entry:not(:disabled):active {
  background: transparent;
  box-shadow: none;
  text-shadow: none;
  outline: none;
}

.modal-entry.selected {
  background: #000080;
  color: #ffffff;
}

.modal-footer {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.modal-filename-row {
  display: flex;
  align-items: center;
  gap: 6px;
}

.modal-filename-input {
  flex: 1;
  min-width: 0;
}

.modal-buttons {
  justify-content: flex-end;
}

.status-counts {
  flex-grow: 0;
  white-space: nowrap;
}
</style>
