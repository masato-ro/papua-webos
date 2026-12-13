<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId } from 'vue'
import { useResizableDialog } from '../../composables/useResizableDialog'
import {
  useVirtualFs,
  type ExecutableAppId,
  type FsNode,
} from '../../fs/virtualFs'
import { useI18n } from '../../i18n'
import WindowResizeHandles from '../WindowResizeHandles.vue'
import FolderTreeNode from './FolderTreeNode.vue'

const props = defineProps<{
  inactive?: boolean
  initialOffset?: number
}>()

const emit = defineEmits<{
  close: []
  minimize: []
  focus: []
  launchApp: [appId: ExecutableAppId]
  openFile: [file: { path: string[]; name: string; content: string }]
}>()

const { messages } = useI18n()
const {
  rootDrive,
  formatFsPath,
  getFolderAtPath,
  sortNodes,
  createFolderAtPath,
  renameFolderAtPath,
  deleteNodeAtPath,
  refreshFromDisk,
} = useVirtualFs()

const addressInputId = useId()
const dialogRef = ref<HTMLElement | null>(null)
const {
  isDragging,
  isMaximized,
  windowStyle,
  toggleMaximize,
  onTitleBarPointerDown,
  handleTitleBarDoubleClick,
  onResizePointerDown,
} = useResizableDialog(dialogRef, {
  initialWidth: 560,
  initialHeight: 360,
  minWidth: 360,
  minHeight: 240,
  initialOffset: props.initialOffset ?? 0,
})

const currentPath = ref<string[]>(['C:'])
const selectedNodeId = ref<string | null>(null)
const renamingNodeId = ref<string | null>(null)
const renameDraft = ref('')
const renameInputRef = ref<HTMLInputElement[] | null>(null)

const sidebarWidth = ref(165)
const splitRef = ref<HTMLElement | null>(null)
let isResizingSidebar = false
let sidebarStartX = 0
let sidebarStartWidth = 165

function onSidebarSplitterDown(event: PointerEvent) {
  event.preventDefault()
  isResizingSidebar = true
  sidebarStartX = event.clientX
  sidebarStartWidth = sidebarWidth.value
  document.body.style.userSelect = 'none'

  window.addEventListener('pointermove', onSidebarSplitterMove)
  window.addEventListener('pointerup', onSidebarSplitterUp)
  window.addEventListener('pointercancel', onSidebarSplitterUp)
}

function onSidebarSplitterMove(event: PointerEvent) {
  if (!isResizingSidebar) return
  const totalWidth = splitRef.value?.clientWidth ?? 500
  const maxSidebar = Math.max(100, totalWidth - 140)
  const nextWidth = sidebarStartWidth + (event.clientX - sidebarStartX)
  sidebarWidth.value = Math.max(90, Math.min(maxSidebar, nextWidth))
}

function onSidebarSplitterUp() {
  isResizingSidebar = false
  document.body.style.userSelect = ''
  window.removeEventListener('pointermove', onSidebarSplitterMove)
  window.removeEventListener('pointerup', onSidebarSplitterUp)
  window.removeEventListener('pointercancel', onSidebarSplitterUp)
}

onMounted(() => {
  void refreshFromDisk()
})

onBeforeUnmount(() => {
  window.removeEventListener('pointermove', onSidebarSplitterMove)
  window.removeEventListener('pointerup', onSidebarSplitterUp)
  window.removeEventListener('pointercancel', onSidebarSplitterUp)
})

const currentFolder = computed(() => getFolderAtPath(currentPath.value) ?? rootDrive)
const currentPathString = computed(() => formatFsPath(currentPath.value))
const items = computed(() => sortNodes(currentFolder.value.children))
const canGoUp = computed(() => currentPath.value.length > 1)

const selectedNode = computed<FsNode | null>(
  () => items.value.find((item) => item.id === selectedNodeId.value) ?? null,
)

const canModifySelected = computed(() => {
  const node = selectedNode.value
  if (!node) return false
  if (node.type === 'folder' && node.system) return false
  if (node.type === 'app' && node.system) return false
  return node.type === 'folder'
})

const canDeleteSelected = computed(() => {
  const node = selectedNode.value
  if (!node) return false
  if ((node.type === 'folder' || node.type === 'app') && node.system) return false
  return true
})

const statusText = computed(() => {
  const node = selectedNode.value
  if (!node) {
    return messages.value.objectsCount(items.value.length)
  }
  if (node.type === 'folder') {
    return `${node.name} (${messages.value.explorerFolderType})`
  }
  if (node.type === 'file') {
    return node.name
  }
  if (node.appId === 'calculator') {
    return `${messages.value.calcTitle} (${node.name})`
  }
  if (node.appId === 'notepad') {
    return `${messages.value.notepadTitle} (${node.name})`
  }
  if (node.appId === 'msdos') {
    return `${messages.value.msdosTitle} (${node.name})`
  }
  if (node.appId === 'edit') {
    return `${messages.value.editTitle} (${node.name})`
  }
  if (node.appId === 'regedit') {
    return `${messages.value.regeditTitle} (${node.name})`
  }
  if (node.appId === 'taskmgr') {
    return `${messages.value.taskmgrTitle} (${node.name})`
  }
  return `${messages.value.aboutTitle} (${node.name})`
})

function navigateTo(path: string[]) {
  if (renamingNodeId.value) {
    commitRename()
  }
  if (!getFolderAtPath(path)) return
  currentPath.value = [...path]
  selectedNodeId.value = null
}

function goUp() {
  if (!canGoUp.value) return
  navigateTo(currentPath.value.slice(0, -1))
}

function openNode(node: FsNode) {
  if (renamingNodeId.value === node.id) return
  if (node.type === 'folder') {
    navigateTo([...currentPath.value, node.name])
  } else if (node.type === 'app') {
    emit('launchApp', node.appId)
  } else if (node.type === 'file') {
    emit('openFile', {
      path: [...currentPath.value],
      name: node.name,
      content: node.content,
    })
  }
}

async function startRenameSelected() {
  const node = selectedNode.value
  if (!node || !canModifySelected.value) return
  renamingNodeId.value = node.id
  renameDraft.value = node.name
  await nextTick()
  const input = renameInputRef.value?.[0]
  if (input) {
    input.focus()
    input.select()
  }
}

function handleDeleteSelected() {
  const node = selectedNode.value
  if (!node || !canDeleteSelected.value) return
  if (renamingNodeId.value === node.id) {
    cancelRename()
  }
  if (deleteNodeAtPath(currentPath.value, node.id)) {
    selectedNodeId.value = null
  }
}

async function handleCreateFolder() {
  if (renamingNodeId.value) {
    commitRename()
  }

  const created = createFolderAtPath(
    currentPath.value,
    messages.value.explorerNewFolderDefault,
  )
  if (!created) return

  selectedNodeId.value = created.id
  renamingNodeId.value = created.id
  renameDraft.value = created.name

  await nextTick()
  const input = renameInputRef.value?.[0]
  if (input) {
    input.focus()
    input.select()
  }
}

function commitRename() {
  if (!renamingNodeId.value) return
  renameFolderAtPath(currentPath.value, renamingNodeId.value, renameDraft.value)
  renamingNodeId.value = null
  renameDraft.value = ''
}

function cancelRename() {
  renamingNodeId.value = null
  renameDraft.value = ''
}
</script>

<template>
  <div
    ref="dialogRef"
    class="window explorer-dialog"
    :class="{ maximized: isMaximized }"
    role="dialog"
    aria-labelledby="file-explorer-title"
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
      <div id="file-explorer-title" class="title-bar-text explorer-title">
        <svg
          width="14"
          height="12"
          viewBox="0 0 16 14"
          aria-hidden="true"
          shape-rendering="crispEdges"
        >
          <path d="M1 2h5l2 2h7v9H1V2z" fill="#ffd800" stroke="#000000" stroke-width="1" />
          <rect x="2" y="5" width="12" height="7" fill="#ffff66" />
        </svg>
        <span>{{ messages.explorerTitle }} - {{ currentPathString }}</span>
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

    <div class="explorer-actions">
      <button
        type="button"
        class="toolbar-btn"
        :disabled="!canGoUp"
        @click="goUp"
      >
        ▲ {{ messages.explorerUp }}
      </button>
      <button
        type="button"
        class="toolbar-btn"
        @click="handleCreateFolder"
      >
        + {{ messages.explorerNewFolder }}
      </button>
      <button
        type="button"
        class="toolbar-btn"
        :disabled="!canModifySelected"
        @click="startRenameSelected"
      >
        {{ messages.explorerRename }}
      </button>
      <button
        type="button"
        class="toolbar-btn"
        :disabled="!canDeleteSelected"
        @click="handleDeleteSelected"
      >
        {{ messages.explorerDelete }}
      </button>
    </div>

    <div class="explorer-address-bar">
      <label class="address-label" :for="addressInputId">{{ messages.folderAddress }}</label>
      <input
        :id="addressInputId"
        type="text"
        class="address-input"
        :value="currentPathString"
        readonly
      />
    </div>

    <div class="window-body explorer-body">
      <div ref="splitRef" class="explorer-split">
        <aside
          class="explorer-sidebar"
          :style="{ width: `${sidebarWidth}px` }"
          aria-label="Folders"
        >
          <ul class="tree-view explorer-tree">
            <FolderTreeNode
              :folder="rootDrive"
              :path="[rootDrive.name]"
              :current-path="currentPath"
              @navigate="navigateTo"
            />
          </ul>
        </aside>

        <div
          class="explorer-splitter"
          role="separator"
          aria-orientation="vertical"
          @pointerdown="onSidebarSplitterDown"
        ></div>

        <div
          class="sunken-panel explorer-view"
          role="listbox"
          :aria-label="currentPathString"
          @click.self="selectedNodeId = null"
        >
          <p v-if="items.length === 0" class="empty-hint">
            {{ messages.explorerEmptyFolder }}
          </p>

          <div
            v-for="node in items"
            :key="node.id"
            class="file-item"
            :class="{ selected: selectedNodeId === node.id }"
            role="option"
            tabindex="0"
            :aria-selected="selectedNodeId === node.id"
            @click="selectedNodeId = node.id"
            @dblclick="openNode(node)"
            @keydown.enter.prevent="openNode(node)"
            @keydown.f2.prevent="startRenameSelected"
            @keydown.delete.prevent="handleDeleteSelected"
          >
            <!-- Folder Icon -->
            <svg
              v-if="node.type === 'folder'"
              width="32"
              height="28"
              viewBox="0 0 16 14"
              aria-hidden="true"
              shape-rendering="crispEdges"
            >
              <path d="M1 2h5l2 2h7v9H1V2z" fill="#ffd800" stroke="#000000" stroke-width="1" />
              <rect x="2" y="5" width="12" height="7" fill="#ffff66" />
            </svg>

            <!-- Text File Icon -->
            <svg
              v-else-if="node.type === 'file'"
              width="32"
              height="32"
              viewBox="0 0 32 32"
              aria-hidden="true"
              shape-rendering="crispEdges"
            >
              <path d="M6 3h14l6 6v20H6V3z" fill="#ffffff" stroke="#000000" stroke-width="2" />
              <path d="M20 3v6h6" fill="#c0c0c0" stroke="#000000" stroke-width="2" />
              <rect x="9" y="13" width="14" height="2" fill="#808080" />
              <rect x="9" y="18" width="14" height="2" fill="#808080" />
              <rect x="9" y="23" width="10" height="2" fill="#808080" />
            </svg>

            <!-- Calculator Icon -->
            <svg
              v-else-if="node.appId === 'calculator'"
              width="32"
              height="32"
              viewBox="0 0 32 32"
              aria-hidden="true"
              shape-rendering="crispEdges"
            >
              <rect x="5" y="3" width="22" height="26" fill="#c0c0c0" stroke="#000000" stroke-width="2" />
              <rect x="8" y="6" width="16" height="6" fill="#008080" stroke="#000000" stroke-width="1" />
              <rect x="18" y="8" width="4" height="2" fill="#ffffff" />
              <rect x="8" y="15" width="4" height="3" fill="#0000ff" />
              <rect x="14" y="15" width="4" height="3" fill="#0000ff" />
              <rect x="20" y="15" width="4" height="3" fill="#ff0000" />
              <rect x="8" y="20" width="4" height="3" fill="#0000ff" />
              <rect x="14" y="20" width="4" height="3" fill="#0000ff" />
              <rect x="20" y="20" width="4" height="7" fill="#ff0000" />
              <rect x="8" y="25" width="10" height="2" fill="#0000ff" />
            </svg>

            <!-- Notepad Icon -->
            <svg
              v-else-if="node.appId === 'notepad'"
              width="32"
              height="32"
              viewBox="0 0 32 32"
              aria-hidden="true"
              shape-rendering="crispEdges"
            >
              <rect x="6" y="3" width="20" height="26" fill="#ffffff" stroke="#000000" stroke-width="2" />
              <rect x="6" y="3" width="20" height="5" fill="#008080" stroke="#000000" stroke-width="1" />
              <rect x="9" y="11" width="14" height="2" fill="#000000" />
              <rect x="9" y="16" width="14" height="2" fill="#000000" />
              <rect x="9" y="21" width="9" height="2" fill="#000000" />
            </svg>

            <!-- MS-DOS Icon -->
            <svg
              v-else-if="node.appId === 'msdos'"
              width="32"
              height="32"
              viewBox="0 0 32 32"
              aria-hidden="true"
              shape-rendering="crispEdges"
            >
              <rect x="3" y="4" width="26" height="24" fill="#000000" stroke="#808080" stroke-width="2" />
              <rect x="5" y="6" width="22" height="5" fill="#000080" />
              <rect x="7" y="14" width="3" height="2" fill="#ffffff" />
              <rect x="9" y="16" width="3" height="2" fill="#ffffff" />
              <rect x="7" y="18" width="3" height="2" fill="#ffffff" />
              <rect x="14" y="20" width="8" height="2" fill="#ffffff" />
            </svg>

            <!-- MS-DOS Edit Icon -->
            <svg
              v-else-if="node.appId === 'edit'"
              width="32"
              height="32"
              viewBox="0 0 32 32"
              aria-hidden="true"
              shape-rendering="crispEdges"
            >
              <rect x="3" y="4" width="26" height="24" fill="#0000aa" stroke="#808080" stroke-width="2" />
              <rect x="5" y="6" width="22" height="4" fill="#c0c0c0" />
              <rect x="8" y="13" width="14" height="2" fill="#ffffff" />
              <rect x="8" y="17" width="10" height="2" fill="#ffff55" />
              <rect x="5" y="23" width="22" height="3" fill="#00aaaa" />
            </svg>

            <!-- Regedit Icon -->
            <svg
              v-else-if="node.appId === 'regedit'"
              width="32"
              height="32"
              viewBox="0 0 32 32"
              aria-hidden="true"
              shape-rendering="crispEdges"
            >
              <rect x="4" y="4" width="10" height="10" fill="#008080" stroke="#000000" stroke-width="2" />
              <rect x="18" y="4" width="10" height="10" fill="#00a8a8" stroke="#000000" stroke-width="2" />
              <rect x="4" y="18" width="10" height="10" fill="#00a8a8" stroke="#000000" stroke-width="2" />
              <rect x="18" y="18" width="10" height="10" fill="#000080" stroke="#000000" stroke-width="2" />
            </svg>

            <!-- Task Manager Icon -->
            <svg
              v-else-if="node.appId === 'taskmgr'"
              width="32"
              height="32"
              viewBox="0 0 32 32"
              aria-hidden="true"
              shape-rendering="crispEdges"
            >
              <rect x="3" y="4" width="26" height="24" fill="#000000" stroke="#808080" stroke-width="2" />
              <path d="M5 20h5l4-10 4 14 4-8h5" fill="none" stroke="#00ff00" stroke-width="2" />
            </svg>

            <!-- Winver / About Papua WebOS Icon -->
            <svg
              v-else
              width="32"
              height="32"
              viewBox="0 0 32 32"
              aria-hidden="true"
              shape-rendering="crispEdges"
            >
              <rect x="3" y="4" width="26" height="24" fill="#c0c0c0" stroke="#000000" stroke-width="2" />
              <rect x="5" y="6" width="22" height="5" fill="#000080" />
              <rect x="5" y="12" width="22" height="14" fill="#ffffff" />
              <rect x="10" y="14" width="5" height="4" fill="#ff0000" />
              <rect x="17" y="15" width="5" height="4" fill="#00a800" />
              <rect x="9" y="19" width="5" height="4" fill="#0000ff" />
              <rect x="16" y="20" width="5" height="4" fill="#ffd800" />
            </svg>

            <input
              v-if="renamingNodeId === node.id"
              ref="renameInputRef"
              v-model="renameDraft"
              type="text"
              class="rename-input"
              @click.stop
              @dblclick.stop
              @keydown.enter.stop.prevent="commitRename"
              @keydown.escape.stop.prevent="cancelRename"
              @blur="commitRename"
            />
            <span v-else class="file-label">{{ node.name }}</span>
          </div>
        </div>
      </div>
    </div>

    <div class="status-bar">
      <p class="status-bar-field">{{ statusText }}</p>
      <p class="status-bar-field status-right">{{ messages.folderMyComputer }}</p>
    </div>
  </div>
</template>

<style scoped>
.explorer-dialog {
  position: absolute;
  display: flex;
  flex-direction: column;
  max-width: 100%;
  max-height: 100%;
  padding: 3px;
  box-sizing: border-box;
}

.explorer-dialog.maximized {
  inset: 0;
  width: 100%;
  height: 100%;
}

.explorer-dialog.maximized .title-bar {
  cursor: default;
}

.title-bar {
  cursor: grab;
  user-select: none;
}

.title-bar.dragging {
  cursor: grabbing;
}

.explorer-title {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.explorer-actions {
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 3px 2px 0;
}

.toolbar-btn {
  min-width: 0;
  min-height: 22px;
  padding: 0 8px;
}

.explorer-address-bar {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 3px 2px 0;
}

.address-label {
  flex-shrink: 0;
}

.address-input,
input.address-input:read-only {
  flex: 1;
  background-color: #ffffff;
  color: #000000;
}

.explorer-body {
  flex: 1;
  min-height: 0;
  display: flex;
  margin: 3px 2px 2px;
}

.explorer-split {
  flex: 1;
  min-height: 0;
  display: flex;
  gap: 0;
}

.explorer-sidebar {
  flex-shrink: 0;
  display: flex;
  min-width: 90px;
}

.explorer-splitter {
  width: 5px;
  flex-shrink: 0;
  cursor: ew-resize;
  touch-action: none;
}

.explorer-tree {
  flex: 1;
  overflow: auto;
  box-sizing: border-box;
}

.explorer-view {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-wrap: wrap;
  align-content: flex-start;
  gap: 10px;
  padding: 10px;
  background: #ffffff;
  user-select: none;
}

.empty-hint {
  margin: 4px;
  color: #666666;
}

.file-item {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  width: 80px;
  padding: 4px;
  color: #000000;
  cursor: default;
  box-sizing: border-box;
}

.file-item:focus {
  outline: none;
}

.file-label {
  padding: 1px 3px;
  line-height: 1.25;
  text-align: center;
  word-break: break-word;
}

.file-item.selected .file-label {
  background: #000080;
  color: #ffffff;
  outline: 1px dotted #ffff00;
}

.rename-input {
  width: 74px;
  height: 18px;
  padding: 0 2px;
  text-align: center;
  font-size: 11px;
  line-height: 1.2;
}

.status-right {
  flex-grow: 0;
  min-width: 100px;
}
</style>
