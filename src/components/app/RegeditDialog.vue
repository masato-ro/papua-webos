<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { useResizableDialog } from '../../composables/useResizableDialog'
import { useI18n } from '../../i18n'
import { useRegistry } from '../../system/registry'
import WindowResizeHandles from '../WindowResizeHandles.vue'
import RegeditTreeNode from './RegeditTreeNode.vue'

const props = defineProps<{
  inactive?: boolean
  initialOffset?: number
}>()

const emit = defineEmits<{
  close: []
  minimize: []
  focus: []
}>()

const { messages } = useI18n()
const {
  registryTree,
  getRegKey,
  setRegValue,
  deleteRegValue,
  refreshRegistryFromDisk,
} = useRegistry()

const dialogRef = ref<HTMLElement | null>(null)
const splitRef = ref<HTMLElement | null>(null)
const valueDataInputRef = ref<HTMLInputElement | null>(null)
const valueNameInputRef = ref<HTMLInputElement | null>(null)

const {
  isDragging,
  isMaximized,
  windowStyle,
  toggleMaximize,
  onTitleBarPointerDown,
  handleTitleBarDoubleClick,
  onResizePointerDown,
} = useResizableDialog(dialogRef, {
  initialWidth: 620,
  initialHeight: 390,
  minWidth: 400,
  minHeight: 260,
  initialOffset: props.initialOffset ?? 0,
})

const selectedPath = ref<string[]>([])
const selectedValueName = ref<string | null>(null)
const isRootExpanded = ref(false)

const editModalMode = ref<'modify' | 'new' | null>(null)
const editNameDraft = ref('')
const editDataDraft = ref('')

const sidebarWidth = ref(215)
let isResizingSidebar = false
let sidebarStartX = 0
let sidebarStartWidth = 215

const hiveEntries = computed(() => Object.entries(registryTree))
const currentKey = computed(() => getRegKey(selectedPath.value))

const currentValues = computed(() => {
  const key = currentKey.value
  if (!key) return []
  return Object.entries(key.values).sort(([a], [b]) =>
    a.localeCompare(b, undefined, { sensitivity: 'base' }),
  )
})

const fullRegistryPath = computed(() =>
  selectedPath.value.length > 0
    ? `${messages.value.folderMyComputer}\\${selectedPath.value.join('\\')}`
    : messages.value.folderMyComputer,
)

function selectKey(path: string[]) {
  selectedPath.value = [...path]
  selectedValueName.value = null
}

async function openModifyModal(name: string) {
  const val = currentKey.value?.values[name]
  if (!val) return
  selectedValueName.value = name
  editModalMode.value = 'modify'
  editNameDraft.value = name
  editDataDraft.value = val.data
  await nextTick()
  valueDataInputRef.value?.focus()
  valueDataInputRef.value?.select()
}

async function openNewValueModal() {
  if (!currentKey.value) return
  editModalMode.value = 'new'
  editNameDraft.value = ''
  editDataDraft.value = ''
  await nextTick()
  valueNameInputRef.value?.focus()
}

function closeEditModal() {
  editModalMode.value = null
}

function confirmEditModal() {
  const name = editNameDraft.value.trim()
  if (!name) return
  if (setRegValue(selectedPath.value, name, editDataDraft.value)) {
    selectedValueName.value = name
  }
  editModalMode.value = null
}

function handleDeleteValue() {
  if (!selectedValueName.value) return
  if (deleteRegValue(selectedPath.value, selectedValueName.value)) {
    selectedValueName.value = null
  }
}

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
  const totalWidth = splitRef.value?.clientWidth ?? 580
  const maxSidebar = Math.max(120, totalWidth - 180)
  const nextWidth = sidebarStartWidth + (event.clientX - sidebarStartX)
  sidebarWidth.value = Math.max(110, Math.min(maxSidebar, nextWidth))
}

function onSidebarSplitterUp() {
  isResizingSidebar = false
  document.body.style.userSelect = ''
  window.removeEventListener('pointermove', onSidebarSplitterMove)
  window.removeEventListener('pointerup', onSidebarSplitterUp)
  window.removeEventListener('pointercancel', onSidebarSplitterUp)
}

onMounted(() => {
  void refreshRegistryFromDisk()
})

onBeforeUnmount(() => {
  document.body.style.userSelect = ''
  window.removeEventListener('pointermove', onSidebarSplitterMove)
  window.removeEventListener('pointerup', onSidebarSplitterUp)
  window.removeEventListener('pointercancel', onSidebarSplitterUp)
})
</script>

<template>
  <div
    ref="dialogRef"
    class="window regedit-dialog"
    :class="{ maximized: isMaximized }"
    role="dialog"
    aria-labelledby="regedit-dialog-title"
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
      <div id="regedit-dialog-title" class="title-bar-text regedit-title">
        <svg
          width="14"
          height="14"
          viewBox="0 0 16 16"
          aria-hidden="true"
          shape-rendering="crispEdges"
        >
          <rect x="2" y="2" width="5" height="5" fill="#008080" stroke="#000000" stroke-width="1" />
          <rect x="9" y="2" width="5" height="5" fill="#00a0a0" stroke="#000000" stroke-width="1" />
          <rect x="2" y="9" width="5" height="5" fill="#00a0a0" stroke="#000000" stroke-width="1" />
          <rect x="9" y="9" width="5" height="5" fill="#000080" stroke="#000000" stroke-width="1" />
        </svg>
        <span>{{ messages.regeditTitle }}</span>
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

    <div class="regedit-toolbar">
      <button
        type="button"
        class="toolbar-btn"
        :disabled="!selectedValueName"
        @click="selectedValueName && openModifyModal(selectedValueName)"
      >
        {{ messages.regeditModify }}
      </button>
      <button
        type="button"
        class="toolbar-btn"
        :disabled="!currentKey"
        @click="openNewValueModal"
      >
        + {{ messages.regeditNewValue }}
      </button>
      <button
        type="button"
        class="toolbar-btn"
        :disabled="!selectedValueName"
        @click="handleDeleteValue"
      >
        {{ messages.regeditDelete }}
      </button>
    </div>

    <div class="window-body regedit-body">
      <div ref="splitRef" class="regedit-split">
        <aside
          class="regedit-sidebar"
          :style="{ width: `${sidebarWidth}px` }"
          aria-label="Registry Keys"
        >
          <ul class="tree-view regedit-tree">
            <li>
              <div class="root-computer-row">
                <button
                  type="button"
                  class="root-toggle-btn"
                  :aria-expanded="isRootExpanded"
                  :aria-label="isRootExpanded ? 'Collapse' : 'Expand'"
                  @click="isRootExpanded = !isRootExpanded"
                >
                  {{ isRootExpanded ? '-' : '+' }}
                </button>
                <span
                  class="root-computer-label"
                  :class="{ active: selectedPath.length === 0 }"
                  @click="selectKey([])"
                  @dblclick="isRootExpanded = !isRootExpanded"
                >
                  {{ messages.folderMyComputer }}
                </span>
              </div>
              <ul v-if="isRootExpanded">
                <RegeditTreeNode
                  v-for="[hiveName, hiveNode] in hiveEntries"
                  :key="hiveName"
                  :node="hiveNode"
                  :path="[hiveName]"
                  :selected-path="selectedPath"
                  @select="selectKey"
                />
              </ul>
            </li>
          </ul>
        </aside>

        <div
          class="regedit-splitter"
          role="separator"
          aria-orientation="vertical"
          @pointerdown="onSidebarSplitterDown"
        ></div>

        <div class="sunken-panel regedit-values" @click.self="selectedValueName = null">
          <table class="interactive reg-table">
            <thead>
              <tr>
                <th>{{ messages.regeditName }}</th>
                <th>{{ messages.regeditType }}</th>
                <th>{{ messages.regeditData }}</th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="[valName, valObj] in currentValues"
                :key="valName"
                :class="{ highlighted: selectedValueName === valName }"
                @click="selectedValueName = valName"
                @dblclick="openModifyModal(valName)"
              >
                <td class="val-name-cell">
                  <span class="ab-badge" aria-hidden="true">ab</span>
                  <span>{{ valName }}</span>
                </td>
                <td>{{ valObj.type }}</td>
                <td>{{ valObj.data }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <!-- Edit String Modal -->
      <div v-if="editModalMode" class="reg-modal-backdrop" @click.self="closeEditModal">
        <div class="window reg-modal" role="dialog" aria-modal="true">
          <div class="title-bar">
            <div class="title-bar-text">{{ messages.regeditEditString }}</div>
            <div class="title-bar-controls">
              <button type="button" aria-label="Close" @click="closeEditModal"></button>
            </div>
          </div>

          <form class="window-body reg-modal-body" @submit.prevent="confirmEditModal">
            <div class="field-row-stacked">
              <label for="reg-val-name">{{ messages.regeditValueName }}</label>
              <input
                id="reg-val-name"
                ref="valueNameInputRef"
                v-model="editNameDraft"
                type="text"
                :readonly="editModalMode === 'modify'"
                autocomplete="off"
              />
            </div>

            <div class="field-row-stacked">
              <label for="reg-val-data">{{ messages.regeditValueData }}</label>
              <input
                id="reg-val-data"
                ref="valueDataInputRef"
                v-model="editDataDraft"
                type="text"
                autocomplete="off"
              />
            </div>

            <div class="field-row reg-modal-actions">
              <button type="submit" class="default">{{ messages.ok }}</button>
              <button type="button" @click="closeEditModal">{{ messages.cancel }}</button>
            </div>
          </form>
        </div>
      </div>
    </div>

    <div class="status-bar">
      <p class="status-bar-field">{{ fullRegistryPath }}</p>
    </div>
  </div>
</template>

<style scoped>
.regedit-dialog {
  position: absolute;
  display: flex;
  flex-direction: column;
  max-width: 100%;
  max-height: 100%;
  padding: 3px;
  box-sizing: border-box;
}

.regedit-dialog.maximized {
  inset: 0;
  width: 100%;
  height: 100%;
}

.regedit-dialog.maximized .title-bar {
  cursor: default;
}

.title-bar {
  cursor: grab;
  user-select: none;
}

.title-bar.dragging {
  cursor: grabbing;
}

.regedit-title {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.regedit-toolbar {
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

.regedit-body {
  position: relative;
  flex: 1;
  min-height: 0;
  display: flex;
  margin: 3px 2px 2px;
}

.regedit-split {
  flex: 1;
  min-height: 0;
  display: flex;
}

.regedit-sidebar {
  flex-shrink: 0;
  display: flex;
  min-width: 110px;
}

.regedit-tree {
  flex: 1;
  overflow: auto;
  box-sizing: border-box;
}

.root-computer-row {
  display: flex;
  align-items: center;
  gap: 4px;
  margin-bottom: 2px;
  user-select: none;
}

.root-toggle-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 11px;
  height: 11px;
  min-width: 11px;
  min-height: 11px;
  padding: 0;
  background: #ffffff;
  border: 1px solid #808080;
  box-shadow: none;
  text-shadow: none;
  color: #000000;
  font-family: 'Courier New', Courier, monospace;
  font-size: 10px;
  line-height: 9px;
  cursor: pointer;
  flex-shrink: 0;
}

.root-toggle-btn:hover,
.root-toggle-btn:focus,
.root-toggle-btn:not(:disabled):active {
  background: #ffffff;
  box-shadow: none;
  text-shadow: none;
  outline: none;
}

.root-computer-label {
  font-weight: 700;
  padding: 1px 4px;
  cursor: pointer;
}

.root-computer-label.active {
  background: #000080;
  color: #ffffff;
}

.regedit-splitter {
  width: 5px;
  flex-shrink: 0;
  cursor: ew-resize;
  touch-action: none;
}

.regedit-values {
  flex: 1;
  min-width: 0;
  background: #ffffff;
  overflow: auto;
  user-select: none;
}

.reg-table {
  width: 100%;
}

.val-name-cell {
  display: flex;
  align-items: center;
  gap: 5px;
}

.ab-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 15px;
  height: 12px;
  background: #ffffff;
  border: 1px solid #808080;
  color: #cc0000;
  font-family: Arial, sans-serif;
  font-size: 9px;
  font-weight: 700;
  line-height: 1;
  flex-shrink: 0;
}

.reg-modal-backdrop {
  position: absolute;
  inset: 0;
  z-index: 25;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(0, 0, 0, 0.25);
}

.reg-modal {
  width: 300px;
  max-width: calc(100% - 16px);
}

.reg-modal-body {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.reg-modal-actions {
  justify-content: flex-end;
}
</style>
