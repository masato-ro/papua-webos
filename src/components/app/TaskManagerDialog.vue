<script setup lang="ts">
import { computed, ref } from 'vue'
import { useResizableDialog } from '../../composables/useResizableDialog'
import { useI18n } from '../../i18n'
import {
  useProcessManager,
  type ProcessAppId,
  type ProcessInstance,
} from '../../system/processManager'
import WindowResizeHandles from '../WindowResizeHandles.vue'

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
  processes,
  focusProcess,
  killProcess,
  getProcessExecutableName,
} = useProcessManager()

const dialogRef = ref<HTMLElement | null>(null)
const selectedPid = ref<number | null>(null)

const {
  isDragging,
  isMaximized,
  windowStyle,
  toggleMaximize,
  onTitleBarPointerDown,
  handleTitleBarDoubleClick,
  onResizePointerDown,
} = useResizableDialog(dialogRef, {
  initialWidth: 460,
  initialHeight: 320,
  minWidth: 340,
  minHeight: 220,
  initialOffset: props.initialOffset ?? 0,
})

const selectedProcess = computed<ProcessInstance | null>(
  () => processes.value.find((p) => p.pid === selectedPid.value) ?? null,
)

function getAppDisplayName(appId: ProcessAppId): string {
  switch (appId) {
    case 'hello':
      return messages.value.dialogTitle
    case 'explorer':
      return messages.value.explorerTitle
    case 'calculator':
      return messages.value.calcTitle
    case 'notepad':
      return messages.value.notepadTitle
    case 'msdos':
      return messages.value.msdosTitle
    case 'regedit':
      return messages.value.regeditTitle
    case 'taskmgr':
      return messages.value.taskmgrTitle
    case 'run':
      return messages.value.runTitle
    case 'about':
      return messages.value.aboutTitle
  }
}

function handleSwitchTo() {
  if (!selectedProcess.value) return
  focusProcess(selectedProcess.value.pid)
}

function handleEndTask() {
  if (!selectedProcess.value) return
  const pid = selectedProcess.value.pid
  selectedPid.value = null
  killProcess(pid)
}
</script>

<template>
  <div
    ref="dialogRef"
    class="window taskmgr-dialog"
    :class="{ maximized: isMaximized }"
    role="dialog"
    aria-labelledby="taskmgr-dialog-title"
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
      <div id="taskmgr-dialog-title" class="title-bar-text taskmgr-title">
        <svg
          width="14"
          height="14"
          viewBox="0 0 16 16"
          aria-hidden="true"
          shape-rendering="crispEdges"
        >
          <rect x="1" y="2" width="14" height="12" fill="#000000" stroke="#808080" stroke-width="1" />
          <path d="M2 10h3l2-5 2 7 2-4h3" fill="none" stroke="#00ff00" stroke-width="1.5" />
        </svg>
        <span>{{ messages.taskmgrTitle }}</span>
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

    <div class="window-body taskmgr-body">
      <div class="sunken-panel taskmgr-list" @click.self="selectedPid = null">
        <table class="interactive taskmgr-table">
          <thead>
            <tr>
              <th class="col-pid">PID</th>
              <th>{{ messages.taskmgrAppCol }}</th>
              <th>{{ messages.taskmgrProcessCol }}</th>
              <th>{{ messages.taskmgrStatusCol }}</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="proc in processes"
              :key="proc.pid"
              :class="{ highlighted: selectedPid === proc.pid }"
              @click="selectedPid = proc.pid"
              @dblclick="focusProcess(proc.pid)"
            >
              <td class="col-pid">{{ proc.pid }}</td>
              <td>{{ getAppDisplayName(proc.appId) }}</td>
              <td>{{ getProcessExecutableName(proc.appId) }}</td>
              <td>
                {{ proc.minimized ? messages.taskmgrMinimized : messages.taskmgrRunning }}
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <section class="field-row taskmgr-actions">
        <button type="button" :disabled="!selectedProcess" @click="handleSwitchTo">
          {{ messages.taskmgrSwitchTo }}
        </button>
        <button type="button" :disabled="!selectedProcess" @click="handleEndTask">
          {{ messages.taskmgrEndTask }}
        </button>
      </section>
    </div>

    <div class="status-bar">
      <p class="status-bar-field">{{ messages.taskmgrCount(processes.length) }}</p>
    </div>
  </div>
</template>

<style scoped>
.taskmgr-dialog {
  position: absolute;
  display: flex;
  flex-direction: column;
  max-width: 100%;
  max-height: 100%;
  padding: 3px;
  box-sizing: border-box;
}

.taskmgr-dialog.maximized {
  inset: 0;
  width: 100%;
  height: 100%;
}

.taskmgr-dialog.maximized .title-bar {
  cursor: default;
}

.title-bar {
  cursor: grab;
  user-select: none;
}

.title-bar.dragging {
  cursor: grabbing;
}

.taskmgr-title {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.taskmgr-body {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin: 3px 2px 4px;
}

.taskmgr-list {
  flex: 1;
  min-height: 0;
  background: #ffffff;
  overflow: auto;
  user-select: none;
}

.taskmgr-table {
  width: 100%;
}

.col-pid {
  width: 52px;
  font-variant-numeric: tabular-nums;
}

.taskmgr-actions {
  justify-content: flex-end;
}
</style>
