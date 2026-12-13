<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useDraggableDialog } from '../../composables/useDraggableDialog'
import {
  useVirtualFs,
  type AppFileNode,
  type ExecutableAppId,
  type TextFileNode,
} from '../../fs/virtualFs'
import { useI18n } from '../../i18n'
import { useProcessManager } from '../../system/processManager'

const props = defineProps<{
  inactive?: boolean
  initialOffset?: number
}>()

const emit = defineEmits<{
  close: []
  focus: []
}>()

const { messages } = useI18n()
const { getFolderAtPath, refreshFromDisk } = useVirtualFs()
const { spawnProcess, launchExecutable } = useProcessManager()

const dialogRef = ref<HTMLElement | null>(null)
const inputRef = ref<HTMLInputElement | null>(null)
const { offsetX, offsetY, isDragging, onTitleBarPointerDown } = useDraggableDialog(
  dialogRef,
  props.initialOffset ?? 0,
)

const command = ref('')
const errorMessage = ref('')
const recentCommands = ref<string[]>([])
const historyIndex = ref(-1)

const ALIAS_MAP: Record<string, { type: 'exec'; id: ExecutableAppId } | { type: 'proc'; id: 'explorer' | 'hello' }> = {
  calc: { type: 'exec', id: 'calculator' },
  'calc.exe': { type: 'exec', id: 'calculator' },
  calculator: { type: 'exec', id: 'calculator' },
  notepad: { type: 'exec', id: 'notepad' },
  'notepad.exe': { type: 'exec', id: 'notepad' },
  cmd: { type: 'exec', id: 'msdos' },
  'cmd.exe': { type: 'exec', id: 'msdos' },
  command: { type: 'exec', id: 'msdos' },
  'command.com': { type: 'exec', id: 'msdos' },
  dos: { type: 'exec', id: 'msdos' },
  msdos: { type: 'exec', id: 'msdos' },
  edit: { type: 'exec', id: 'edit' },
  'edit.com': { type: 'exec', id: 'edit' },
  regedit: { type: 'exec', id: 'regedit' },
  'regedit.exe': { type: 'exec', id: 'regedit' },
  taskmgr: { type: 'exec', id: 'taskmgr' },
  'taskmgr.exe': { type: 'exec', id: 'taskmgr' },
  winver: { type: 'exec', id: 'about' },
  'winver.exe': { type: 'exec', id: 'about' },
  about: { type: 'exec', id: 'about' },
  explorer: { type: 'proc', id: 'explorer' },
  'explorer.exe': { type: 'proc', id: 'explorer' },
  hello: { type: 'proc', id: 'hello' },
  'hello.exe': { type: 'proc', id: 'hello' },
}

function recordHistory(cmd: string) {
  recentCommands.value = [
    cmd,
    ...recentCommands.value.filter((item) => item.toLowerCase() !== cmd.toLowerCase()),
  ].slice(0, 12)
  historyIndex.value = -1
}

function onInputKeyDown(event: KeyboardEvent) {
  if (recentCommands.value.length === 0) return
  if (event.key === 'ArrowUp') {
    event.preventDefault()
    historyIndex.value = Math.min(recentCommands.value.length - 1, historyIndex.value + 1)
    command.value = recentCommands.value[historyIndex.value] ?? ''
  } else if (event.key === 'ArrowDown') {
    event.preventDefault()
    if (historyIndex.value > 0) {
      historyIndex.value -= 1
      command.value = recentCommands.value[historyIndex.value] ?? ''
    } else {
      historyIndex.value = -1
      command.value = ''
    }
  }
}

async function handleRun() {
  const raw = command.value.trim()
  if (!raw) return
  errorMessage.value = ''

  const lower = raw.toLowerCase()
  const alias = ALIAS_MAP[lower]
  if (alias) {
    recordHistory(raw)
    if (alias.type === 'exec') {
      launchExecutable(alias.id)
    } else {
      spawnProcess(alias.id)
    }
    emit('close')
    return
  }

  // Try resolving as a C:\ path (folder, app, or text file)
  await refreshFromDisk()
  const normalized = raw.replace(/\//g, '\\')
  if (/^c:\\?/i.test(normalized)) {
    const rest = normalized.replace(/^c:\\?/i, '')
    const segments = rest ? rest.split('\\').filter(Boolean) : []
    const fullPath = ['C:', ...segments]

    if (getFolderAtPath(fullPath)) {
      recordHistory(raw)
      spawnProcess('explorer')
      emit('close')
      return
    }

    if (segments.length > 0) {
      const parentPath = ['C:', ...segments.slice(0, -1)]
      const fileName = segments[segments.length - 1] ?? ''
      const parent = getFolderAtPath(parentPath)
      if (parent && fileName) {
        const fileLower = fileName.toLowerCase()
        const appNode = parent.children.find(
          (node): node is AppFileNode =>
            node.type === 'app' &&
            (node.name.toLowerCase() === fileLower ||
              node.name.toLowerCase().replace(/\.(exe|com)$/i, '') === fileLower),
        )
        if (appNode) {
          recordHistory(raw)
          launchExecutable(appNode.appId)
          emit('close')
          return
        }

        const textNode = parent.children.find(
          (node): node is TextFileNode =>
            node.type === 'file' && node.name.toLowerCase() === fileLower,
        )
        if (textNode) {
          recordHistory(raw)
          spawnProcess('notepad', {
            initialFile: {
              path: parentPath,
              name: textNode.name,
              content: textNode.content,
            },
          })
          emit('close')
          return
        }
      }
    }
  }

  errorMessage.value = messages.value.runNotFound(raw)
  inputRef.value?.focus()
  inputRef.value?.select()
}

onMounted(() => {
  inputRef.value?.focus()
})
</script>

<template>
  <div
    ref="dialogRef"
    class="window run-dialog"
    role="dialog"
    aria-labelledby="run-dialog-title"
    :style="{ transform: `translate(${offsetX}px, ${offsetY}px)` }"
    @pointerdown="emit('focus')"
    @keydown.escape.stop="emit('close')"
  >
    <div
      class="title-bar"
      :class="{ inactive, dragging: isDragging }"
      @pointerdown="onTitleBarPointerDown"
    >
      <div id="run-dialog-title" class="title-bar-text">
        {{ messages.runTitle }}
      </div>
      <div class="title-bar-controls">
        <button type="button" aria-label="Close" @click="emit('close')"></button>
      </div>
    </div>

    <form class="window-body run-body" @submit.prevent="handleRun">
      <div class="run-header">
        <svg
          class="run-icon"
          width="32"
          height="32"
          viewBox="0 0 32 32"
          aria-hidden="true"
          shape-rendering="crispEdges"
        >
          <rect x="2" y="10" width="4" height="2" fill="#008080" />
          <rect x="1" y="15" width="5" height="2" fill="#008080" />
          <rect x="3" y="20" width="3" height="2" fill="#008080" />
          <rect x="8" y="6" width="21" height="20" fill="#c0c0c0" stroke="#000000" stroke-width="2" />
          <rect x="10" y="8" width="17" height="4" fill="#000080" />
          <rect x="10" y="13" width="17" height="11" fill="#ffffff" />
          <rect x="13" y="16" width="10" height="2" fill="#008000" />
          <rect x="13" y="20" width="7" height="2" fill="#808080" />
        </svg>
        <p class="run-desc">{{ messages.runDescription }}</p>
      </div>

      <div class="run-input-row">
        <label for="run-command-input">{{ messages.runOpenLabel }}</label>
        <input
          id="run-command-input"
          ref="inputRef"
          v-model="command"
          type="text"
          class="run-input"
          autocomplete="off"
          @input="errorMessage = ''; historyIndex = -1"
          @keydown="onInputKeyDown"
        />
      </div>

      <p v-if="errorMessage" class="run-error" role="alert">
        {{ errorMessage }}
      </p>

      <section class="field-row run-actions">
        <button type="submit" class="default" :disabled="!command.trim()">
          {{ messages.ok }}
        </button>
        <button type="button" @click="emit('close')">
          {{ messages.cancel }}
        </button>
      </section>
    </form>
  </div>
</template>

<style scoped>
.run-dialog {
  position: absolute;
  width: 370px;
  max-width: calc(100vw - 24px);
}

.title-bar {
  cursor: grab;
  user-select: none;
}

.title-bar.dragging {
  cursor: grabbing;
}

.run-body {
  display: flex;
  flex-direction: column;
  gap: 12px;
  margin: 10px 12px 10px;
}

.run-header {
  display: flex;
  align-items: flex-start;
  gap: 12px;
}

.run-icon {
  flex-shrink: 0;
}

.run-desc {
  margin: 0;
  line-height: 1.4;
}

.run-input-row {
  display: flex;
  align-items: center;
  gap: 8px;
}

.run-input {
  flex: 1;
  min-width: 0;
}

.run-error {
  margin: -4px 0 0;
  color: #800000;
  line-height: 1.35;
}

.run-actions {
  justify-content: flex-end;
}
</style>
