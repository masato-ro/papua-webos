<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import AboutPapuaWebOSDialog from './components/app/AboutPapuaWebOSDialog.vue'
import CalculatorDialog from './components/app/CalculatorDialog.vue'
import FileExplorerDialog from './components/app/FileExplorerDialog.vue'
import MsDosDialog from './components/app/MsDosDialog.vue'
import NotepadDialog, { type NotepadFileRef } from './components/app/NotepadDialog.vue'
import RegeditDialog from './components/app/RegeditDialog.vue'
import RunDialog from './components/app/RunDialog.vue'
import TaskManagerDialog from './components/app/TaskManagerDialog.vue'
import HelloWorldDialog from './components/HelloWorldDialog.vue'
import Taskbar, {
  type TaskbarPosition,
  type TaskbarWindowItem,
} from './components/Taskbar.vue'
import type { ExecutableAppId } from './fs/virtualFs'
import { useI18n } from './i18n'
import { useProcessManager, type ProcessAppId } from './system/processManager'
import { getRegValue, setRegValue } from './system/registry'

const TASKBAR_REG_PATH = ['HKEY_CURRENT_USER', 'Software', 'PapuaWebOS', 'Shell']
const DESKTOP_REG_PATH = ['HKEY_CURRENT_USER', 'Control Panel', 'Desktop']

const { messages } = useI18n()
const {
  processes,
  activePid,
  spawnProcess,
  launchExecutable,
  focusProcess,
  minimizeProcess,
  killProcess,
  toggleTaskbarProcess,
  showDesktop,
} = useProcessManager()

const taskbarRef = ref<InstanceType<typeof Taskbar> | null>(null)
const isMyComputerSelected = ref(false)

const taskbarPosition = computed<TaskbarPosition>({
  get() {
    const raw = getRegValue(TASKBAR_REG_PATH, 'TaskbarPosition', 'top')
    if (raw === 'top' || raw === 'bottom' || raw === 'left' || raw === 'right') {
      return raw
    }
    return 'top'
  },
  set(pos) {
    setRegValue(TASKBAR_REG_PATH, 'TaskbarPosition', pos)
  },
})

const desktopBackground = computed(() =>
  getRegValue(DESKTOP_REG_PATH, 'BackgroundColor', '#008080'),
)

watch(taskbarPosition, async () => {
  await nextTick()
  window.dispatchEvent(new Event('resize'))
})

function getWindowTitle(appId: ProcessAppId): string {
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

const taskbarWindows = computed<TaskbarWindowItem[]>(() =>
  processes.value.map((proc) => ({
    pid: proc.pid,
    appId: proc.appId,
    title: proc.initialFile ? proc.initialFile.name : getWindowTitle(proc.appId),
    active: activePid.value === proc.pid,
    minimized: proc.minimized,
  })),
)

function handleFocusProcess(pid: number) {
  isMyComputerSelected.value = false
  focusProcess(pid)
}

function handleSpawn(appId: ProcessAppId) {
  isMyComputerSelected.value = false
  spawnProcess(appId)
}

function handleLaunchExecutable(appId: ExecutableAppId) {
  isMyComputerSelected.value = false
  launchExecutable(appId)
}

function openFileInNotepad(file: NotepadFileRef) {
  isMyComputerSelected.value = false
  spawnProcess('notepad', {
    initialFile: { path: [...file.path], name: file.name, content: file.content },
  })
}

function onDesktopContextMenu(event: MouseEvent) {
  taskbarRef.value?.openStartMenuAt(event.clientX, event.clientY)
}
</script>

<template>
  <div class="win98-shell" :class="`shell-${taskbarPosition}`" @contextmenu.prevent>
    <Taskbar
      ref="taskbarRef"
      v-model:position="taskbarPosition"
      :windows="taskbarWindows"
      @open-hello-dialog="handleSpawn('hello')"
      @open-explorer="handleSpawn('explorer')"
      @open-run-dialog="handleSpawn('run')"
      @launch-app="handleLaunchExecutable"
      @toggle-window="toggleTaskbarProcess"
      @show-desktop="showDesktop"
    />

    <main
      class="desktop"
      :style="{ backgroundColor: desktopBackground }"
      @click.self="isMyComputerSelected = false"
      @contextmenu.self.prevent="onDesktopContextMenu"
    >
      <div class="desktop-icons">
        <button
          type="button"
          class="desktop-icon"
          :class="{ selected: isMyComputerSelected }"
          @click="isMyComputerSelected = true"
          @dblclick="handleSpawn('explorer')"
          @keydown.enter.prevent="handleSpawn('explorer')"
        >
          <svg
            width="32"
            height="32"
            viewBox="0 0 32 32"
            aria-hidden="true"
            shape-rendering="crispEdges"
          >
            <rect x="4" y="3" width="24" height="17" fill="#c0c0c0" stroke="#000000" stroke-width="2" />
            <rect x="7" y="6" width="18" height="11" fill="#008080" stroke="#808080" stroke-width="1" />
            <rect x="9" y="8" width="6" height="2" fill="#ffffff" />
            <rect x="23" y="18" width="2" height="1" fill="#00ff00" />
            <rect x="12" y="20" width="8" height="3" fill="#808080" />
            <rect x="3" y="23" width="26" height="6" fill="#c0c0c0" stroke="#000000" stroke-width="2" />
            <rect x="6" y="25" width="8" height="2" fill="#808080" />
            <rect x="22" y="25" width="4" height="2" fill="#008000" />
          </svg>
          <span class="desktop-icon-label">{{ messages.folderMyComputer }}</span>
        </button>
      </div>

      <template v-for="proc in processes" :key="proc.pid">
        <HelloWorldDialog
          v-if="proc.appId === 'hello'"
          v-show="!proc.minimized"
          :inactive="activePid !== proc.pid"
          :initial-offset="proc.initialOffset"
          :style="{ zIndex: proc.zIndex }"
          @focus="handleFocusProcess(proc.pid)"
          @confirm="killProcess(proc.pid)"
          @close="killProcess(proc.pid)"
        />

        <FileExplorerDialog
          v-else-if="proc.appId === 'explorer'"
          v-show="!proc.minimized"
          :inactive="activePid !== proc.pid"
          :initial-offset="proc.initialOffset"
          :style="{ zIndex: proc.zIndex }"
          @focus="handleFocusProcess(proc.pid)"
          @minimize="minimizeProcess(proc.pid)"
          @launch-app="handleLaunchExecutable"
          @open-file="openFileInNotepad"
          @close="killProcess(proc.pid)"
        />

        <CalculatorDialog
          v-else-if="proc.appId === 'calculator'"
          v-show="!proc.minimized"
          :inactive="activePid !== proc.pid"
          :initial-offset="proc.initialOffset"
          :style="{ zIndex: proc.zIndex }"
          @focus="handleFocusProcess(proc.pid)"
          @close="killProcess(proc.pid)"
        />

        <NotepadDialog
          v-else-if="proc.appId === 'notepad'"
          v-show="!proc.minimized"
          :inactive="activePid !== proc.pid"
          :initial-offset="proc.initialOffset"
          :file-to-open="proc.initialFile"
          :style="{ zIndex: proc.zIndex }"
          @focus="handleFocusProcess(proc.pid)"
          @minimize="minimizeProcess(proc.pid)"
          @close="killProcess(proc.pid)"
        />

        <MsDosDialog
          v-else-if="proc.appId === 'msdos'"
          v-show="!proc.minimized"
          :inactive="activePid !== proc.pid"
          :initial-offset="proc.initialOffset"
          :start-in-edit-mode="proc.startInEditMode"
          :style="{ zIndex: proc.zIndex }"
          @focus="handleFocusProcess(proc.pid)"
          @minimize="minimizeProcess(proc.pid)"
          @launch-app="handleLaunchExecutable"
          @close="killProcess(proc.pid)"
        />

        <RegeditDialog
          v-else-if="proc.appId === 'regedit'"
          v-show="!proc.minimized"
          :inactive="activePid !== proc.pid"
          :initial-offset="proc.initialOffset"
          :style="{ zIndex: proc.zIndex }"
          @focus="handleFocusProcess(proc.pid)"
          @minimize="minimizeProcess(proc.pid)"
          @close="killProcess(proc.pid)"
        />

        <TaskManagerDialog
          v-else-if="proc.appId === 'taskmgr'"
          v-show="!proc.minimized"
          :inactive="activePid !== proc.pid"
          :initial-offset="proc.initialOffset"
          :style="{ zIndex: proc.zIndex }"
          @focus="handleFocusProcess(proc.pid)"
          @minimize="minimizeProcess(proc.pid)"
          @close="killProcess(proc.pid)"
        />

        <RunDialog
          v-else-if="proc.appId === 'run'"
          v-show="!proc.minimized"
          :inactive="activePid !== proc.pid"
          :initial-offset="proc.initialOffset"
          :style="{ zIndex: proc.zIndex }"
          @focus="handleFocusProcess(proc.pid)"
          @close="killProcess(proc.pid)"
        />

        <AboutPapuaWebOSDialog
          v-else-if="proc.appId === 'about'"
          v-show="!proc.minimized"
          :inactive="activePid !== proc.pid"
          :initial-offset="proc.initialOffset"
          :style="{ zIndex: proc.zIndex }"
          @focus="handleFocusProcess(proc.pid)"
          @close="killProcess(proc.pid)"
        />
      </template>
    </main>
  </div>
</template>

<style scoped>
.win98-shell {
  width: 100%;
  height: 100%;
  display: flex;
  flex-direction: column;
}

.win98-shell.shell-top {
  flex-direction: column;
}

.win98-shell.shell-bottom {
  flex-direction: column-reverse;
}

.win98-shell.shell-left {
  flex-direction: row;
}

.win98-shell.shell-right {
  flex-direction: row-reverse;
}

.desktop {
  flex: 1;
  min-width: 0;
  min-height: 0;
  position: relative;
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: center;
}

.desktop-icons {
  position: absolute;
  top: 12px;
  left: 12px;
  display: flex;
  flex-direction: column;
  gap: 12px;
  z-index: 1;
}

.desktop-icon {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  width: 78px;
  min-width: 0;
  min-height: 0;
  padding: 4px;
  background: transparent;
  box-shadow: none;
  text-shadow: none;
  color: #ffffff;
  cursor: default;
  user-select: none;
}

.desktop-icon:hover,
.desktop-icon:focus,
.desktop-icon:not(:disabled):active {
  background: transparent;
  box-shadow: none;
  text-shadow: none;
  outline: none;
}

.desktop-icon-label {
  padding: 1px 3px;
  line-height: 1.25;
  text-align: center;
  color: #ffffff;
  text-shadow: 1px 1px #000000;
}

.desktop-icon.selected .desktop-icon-label {
  background: #000080;
  color: #ffffff;
  text-shadow: none;
  outline: 1px dotted #ffff00;
}
</style>
