<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useVirtualFs, type AppFileNode, type ExecutableAppId } from '../fs/virtualFs'
import { useI18n, type Locale } from '../i18n'
import type { ProcessAppId } from '../system/processManager'
import { getRegValue } from '../system/registry'

export type TaskbarPosition = 'top' | 'bottom' | 'left' | 'right'

type QuickLaunchItemId =
  | 'showDesktop'
  | 'explorer'
  | 'calculator'
  | 'notepad'
  | 'msdos'
  | 'edit'
  | 'regedit'
  | 'taskmgr'
  | 'about'
  | 'hello'

const QUICK_LAUNCH_REG_PATH = ['HKEY_CURRENT_USER', 'Software', 'PapuaWebOS', 'Shell']
const QUICK_LAUNCH_MAP: Record<string, QuickLaunchItemId> = {
  showdesktop: 'showDesktop',
  explorer: 'explorer',
  calculator: 'calculator',
  calc: 'calculator',
  notepad: 'notepad',
  msdos: 'msdos',
  dos: 'msdos',
  edit: 'edit',
  regedit: 'regedit',
  taskmgr: 'taskmgr',
  about: 'about',
  winver: 'about',
  hello: 'hello',
}

export interface TaskbarWindowItem {
  pid: number
  appId: ProcessAppId
  title: string
  active: boolean
  minimized: boolean
}

const props = withDefaults(
  defineProps<{
    windows?: TaskbarWindowItem[]
    position?: TaskbarPosition
  }>(),
  {
    position: 'top',
  },
)

const emit = defineEmits<{
  openHelloDialog: []
  openExplorer: []
  openRunDialog: []
  launchApp: [appId: ExecutableAppId]
  toggleWindow: [pid: number]
  showDesktop: []
  'update:position': [position: TaskbarPosition]
}>()

const { locale, localeOptions, messages, dateLocale, setLocale } = useI18n()
const { getFolderAtPath } = useVirtualFs()

const isStartMenuOpen = ref(false)
const menuPosition = ref<{ left: number; top: number } | null>(null)
const activeSubmenu = ref<'programs' | 'settings' | null>(null)
const isAccessoriesOpen = ref(false)
const isLanguageOpen = ref(false)
const taskbarRef = ref<HTMLElement | null>(null)
const currentTime = ref('')
const currentDate = ref('')

const quickLaunchItems = computed<QuickLaunchItemId[]>(() => {
  const raw = getRegValue(QUICK_LAUNCH_REG_PATH, 'QuickLaunchItems', 'showDesktop,explorer')
  const seen = new Set<QuickLaunchItemId>()
  const result: QuickLaunchItemId[] = []
  for (const token of raw.split(',')) {
    const mapped = QUICK_LAUNCH_MAP[token.trim().toLowerCase()]
    if (mapped && !seen.has(mapped)) {
      seen.add(mapped)
      result.push(mapped)
    }
  }
  return result
})

function getQuickLaunchLabel(id: QuickLaunchItemId): string {
  switch (id) {
    case 'showDesktop':
      return messages.value.showDesktop
    case 'explorer':
      return messages.value.explorerTitle
    case 'calculator':
      return messages.value.calcTitle
    case 'notepad':
      return messages.value.notepadTitle
    case 'msdos':
      return messages.value.msdosTitle
    case 'edit':
      return messages.value.editTitle
    case 'regedit':
      return messages.value.regeditTitle
    case 'taskmgr':
      return messages.value.taskmgrTitle
    case 'about':
      return messages.value.aboutTitle
    case 'hello':
      return messages.value.dialogTitle
  }
}

function handleQuickLaunchClick(id: QuickLaunchItemId) {
  if (id === 'showDesktop') {
    emit('showDesktop')
  } else if (id === 'explorer') {
    emit('openExplorer')
  } else if (id === 'hello') {
    emit('openHelloDialog')
  } else {
    emit('launchApp', id)
  }
}

const quickLaunchSize = ref(54)
const isResizingQuickLaunch = ref(false)
let resizeStartPos = 0
let resizeStartSize = 54

watch(
  () => quickLaunchItems.value.length,
  (count) => {
    const needed = Math.max(26, count * 24 + 6)
    if (quickLaunchSize.value < needed) {
      quickLaunchSize.value = Math.min(260, needed)
    }
  },
  { immediate: true },
)

const isDraggingTaskbar = ref(false)
const isVertical = computed(() => props.position === 'left' || props.position === 'right')
const windowWidth = ref(typeof window !== 'undefined' ? window.innerWidth : 1024)

function onViewportResize() {
  windowWidth.value = window.innerWidth
}

const quickLaunchStyle = computed(() =>
  isVertical.value
    ? { height: `${quickLaunchSize.value}px` }
    : { width: `${quickLaunchSize.value}px` },
)

function onQuickLaunchHandleDown(event: PointerEvent) {
  event.preventDefault()
  event.stopPropagation()
  isResizingQuickLaunch.value = true
  resizeStartPos = isVertical.value ? event.clientY : event.clientX
  resizeStartSize = quickLaunchSize.value

  window.addEventListener('pointermove', onQuickLaunchPointerMove)
  window.addEventListener('pointerup', onQuickLaunchPointerUp)
}

function onQuickLaunchPointerMove(event: PointerEvent) {
  if (!isResizingQuickLaunch.value) return
  const taskbarSpan = isVertical.value
    ? (taskbarRef.value?.clientHeight ?? window.innerHeight)
    : (taskbarRef.value?.clientWidth ?? window.innerWidth)
  const maxSize = Math.max(60, Math.min(260, taskbarSpan - 220))
  const currentPos = isVertical.value ? event.clientY : event.clientX
  const nextSize = resizeStartSize + (currentPos - resizeStartPos)
  quickLaunchSize.value = Math.max(26, Math.min(maxSize, nextSize))
}

function onQuickLaunchPointerUp() {
  isResizingQuickLaunch.value = false
  window.removeEventListener('pointermove', onQuickLaunchPointerMove)
  window.removeEventListener('pointerup', onQuickLaunchPointerUp)
}

function onTaskbarPointerDown(event: PointerEvent) {
  if (event.button !== 0) return
  const target = event.target as HTMLElement
  if (target.closest('button') || target.closest('.resize-handle') || target.closest('#start-menu')) {
    return
  }

  event.preventDefault()
  isDraggingTaskbar.value = true
  closeStartMenu()
  document.body.style.userSelect = 'none'

  window.addEventListener('pointermove', onTaskbarPointerMove)
  window.addEventListener('pointerup', onTaskbarPointerUp)
  window.addEventListener('pointercancel', onTaskbarPointerUp)
}

function onTaskbarPointerMove(event: PointerEvent) {
  if (!isDraggingTaskbar.value) return
  const w = Math.max(1, window.innerWidth)
  const h = Math.max(1, window.innerHeight)

  const distances: Array<{ pos: TaskbarPosition; ratio: number }> = [
    { pos: 'top', ratio: event.clientY / h },
    { pos: 'bottom', ratio: (h - event.clientY) / h },
    { pos: 'left', ratio: event.clientX / w },
    { pos: 'right', ratio: (w - event.clientX) / w },
  ]

  distances.sort((a, b) => a.ratio - b.ratio)
  const closest = distances[0]?.pos
  if (closest && closest !== props.position) {
    emit('update:position', closest)
  }
}

function onTaskbarPointerUp() {
  isDraggingTaskbar.value = false
  document.body.style.userSelect = ''
  window.removeEventListener('pointermove', onTaskbarPointerMove)
  window.removeEventListener('pointerup', onTaskbarPointerUp)
  window.removeEventListener('pointercancel', onTaskbarPointerUp)
}

const startMenuStyle = computed(() => {
  if (!menuPosition.value) return undefined
  return {
    position: 'fixed' as const,
    left: `${menuPosition.value.left}px`,
    top: `${menuPosition.value.top}px`,
    right: 'auto',
    bottom: 'auto',
  }
})

let clockTimer: number | undefined

const windowsApps = computed<AppFileNode[]>(() => {
  const winFolder = getFolderAtPath(['C:', 'WINDOWS'])
  if (!winFolder) return []
  const isLatinStart = (text: string) => /^[A-Za-z0-9]/.test(text.trim())
  return winFolder.children
    .filter((node): node is AppFileNode => node.type === 'app')
    .sort((a, b) => {
      const labelA = getAppLabel(a)
      const labelB = getAppLabel(b)
      const latinA = isLatinStart(labelA)
      const latinB = isLatinStart(labelB)
      if (latinA !== latinB) {
        return latinA ? -1 : 1
      }
      return labelA.localeCompare(labelB, dateLocale.value, { sensitivity: 'base' })
    })
})

function getAppLabel(app: AppFileNode): string {
  if (app.appId === 'calculator') return messages.value.calcTitle
  if (app.appId === 'notepad') return messages.value.notepadTitle
  if (app.appId === 'msdos') return messages.value.msdosTitle
  if (app.appId === 'edit') return messages.value.editTitle
  if (app.appId === 'regedit') return messages.value.regeditTitle
  if (app.appId === 'taskmgr') return messages.value.taskmgrTitle
  if (app.appId === 'about') return messages.value.aboutTitle
  return app.name
}

function formatTime(date: Date): string {
  return date.toLocaleTimeString(dateLocale.value, {
    hour: '2-digit',
    minute: '2-digit',
  })
}

function formatDate(date: Date): string {
  return date.toLocaleDateString(dateLocale.value, {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    weekday: 'long',
  })
}

function syncClock() {
  if (clockTimer !== undefined) {
    window.clearTimeout(clockTimer)
  }

  const now = new Date()
  currentTime.value = formatTime(now)
  currentDate.value = formatDate(now)

  const delayToNextMinute = 60_000 - (now.getTime() % 60_000)
  clockTimer = window.setTimeout(syncClock, delayToNextMinute)
}

function onVisibilityChange() {
  if (document.visibilityState === 'visible') {
    syncClock()
  }
}

watch(dateLocale, () => {
  syncClock()
})

function closeSubmenus() {
  activeSubmenu.value = null
  isAccessoriesOpen.value = false
  isLanguageOpen.value = false
}

function toggleStartMenu() {
  if (isStartMenuOpen.value && !menuPosition.value) {
    closeStartMenu()
    return
  }
  menuPosition.value = null
  isStartMenuOpen.value = true
  closeSubmenus()
}

function openStartMenuAt(clientX: number, clientY: number) {
  const menuWidth = 200
  const menuHeight = 140
  const minLeft = props.position === 'left' ? 96 : 2
  const maxLeft =
    (props.position === 'right' ? window.innerWidth - 96 : window.innerWidth) - menuWidth - 4
  const minTop = props.position === 'top' ? 28 : 2
  const maxTop =
    (props.position === 'bottom' ? window.innerHeight - 28 : window.innerHeight) - menuHeight - 4

  const left = Math.max(minLeft, Math.min(clientX, Math.max(minLeft, maxLeft)))
  const top = Math.max(minTop, Math.min(clientY, Math.max(minTop, maxTop)))

  menuPosition.value = { left, top }
  isStartMenuOpen.value = true
  closeSubmenus()
}

function closeStartMenu() {
  isStartMenuOpen.value = false
  menuPosition.value = null
  closeSubmenus()
}

defineExpose({
  openStartMenuAt,
})

function handleOpenHelloDialog() {
  emit('openHelloDialog')
  closeStartMenu()
}

function handleOpenExplorer() {
  emit('openExplorer')
  closeStartMenu()
}

function handleOpenRunDialog() {
  emit('openRunDialog')
  closeStartMenu()
}

function handleLaunchApp(appId: ExecutableAppId) {
  emit('launchApp', appId)
  closeStartMenu()
}

function handleSelectLocale(code: Locale) {
  setLocale(code)
  closeStartMenu()
}

function onDocumentPointerDown(event: PointerEvent) {
  if (!isStartMenuOpen.value) return
  if (taskbarRef.value && !taskbarRef.value.contains(event.target as Node)) {
    closeStartMenu()
  }
}

function onDocumentKeyDown(event: KeyboardEvent) {
  if (event.key === 'Escape' && isStartMenuOpen.value) {
    closeStartMenu()
  }
}

onMounted(() => {
  document.addEventListener('pointerdown', onDocumentPointerDown)
  document.addEventListener('keydown', onDocumentKeyDown)
  document.addEventListener('visibilitychange', onVisibilityChange)
  window.addEventListener('resize', onViewportResize)
  syncClock()
})

onBeforeUnmount(() => {
  document.body.style.userSelect = ''
  document.removeEventListener('pointerdown', onDocumentPointerDown)
  document.removeEventListener('keydown', onDocumentKeyDown)
  document.removeEventListener('visibilitychange', onVisibilityChange)
  window.removeEventListener('resize', onViewportResize)
  window.removeEventListener('pointermove', onQuickLaunchPointerMove)
  window.removeEventListener('pointerup', onQuickLaunchPointerUp)
  window.removeEventListener('pointermove', onTaskbarPointerMove)
  window.removeEventListener('pointerup', onTaskbarPointerUp)
  window.removeEventListener('pointercancel', onTaskbarPointerUp)
  if (clockTimer !== undefined) {
    window.clearTimeout(clockTimer)
  }
})
</script>

<template>
  <header
    ref="taskbarRef"
    class="taskbar"
    :class="[`dock-${position}`, { 'taskbar-vertical': isVertical, 'is-dragging': isDraggingTaskbar }]"
    role="navigation"
    aria-label="Taskbar"
    @pointerdown="onTaskbarPointerDown"
  >
    <div class="taskbar-left">
      <button
        type="button"
        class="start-button"
        :class="{ active: isStartMenuOpen && !menuPosition }"
        aria-haspopup="menu"
        :aria-expanded="isStartMenuOpen"
        aria-controls="start-menu"
        @click="toggleStartMenu"
      >
        <svg
          class="win-flag"
          width="16"
          height="14"
          viewBox="0 0 16 14"
          aria-hidden="true"
          shape-rendering="crispEdges"
        >
          <rect x="1" y="2" width="1" height="2" fill="#000000" />
          <rect x="3" y="1" width="1" height="3" fill="#000000" />
          <rect x="5" y="1" width="4" height="5" fill="#ff0000" />
          <rect x="10" y="2" width="4" height="5" fill="#008000" />
          <rect x="4" y="7" width="4" height="5" fill="#0000ff" />
          <rect x="9" y="8" width="4" height="5" fill="#ffff00" />
          <rect x="0" y="8" width="1" height="2" fill="#000000" />
          <rect x="2" y="7" width="1" height="3" fill="#000000" />
        </svg>
        <span class="start-label">{{ messages.start }}</span>
      </button>

      <div class="taskbar-divider" aria-hidden="true"></div>

      <div
        class="quick-launch"
        :style="quickLaunchStyle"
        role="toolbar"
        aria-label="Quick Launch"
      >
        <button
          v-for="item in quickLaunchItems"
          :key="item"
          type="button"
          class="quick-launch-btn"
          :title="getQuickLaunchLabel(item)"
          :aria-label="getQuickLaunchLabel(item)"
          @click="handleQuickLaunchClick(item)"
        >
          <svg
            v-if="item === 'showDesktop'"
            width="16"
            height="16"
            viewBox="0 0 16 16"
            aria-hidden="true"
            shape-rendering="crispEdges"
          >
            <rect x="1" y="2" width="14" height="11" fill="#008080" stroke="#000000" stroke-width="1" />
            <rect x="2" y="10" width="12" height="2" fill="#c0c0c0" />
            <rect x="3" y="4" width="6" height="5" fill="#ffffff" stroke="#808080" stroke-width="1" />
            <rect x="10" y="3" width="3" height="6" fill="#ffd800" stroke="#000000" stroke-width="1" />
            <rect x="10" y="8" width="3" height="2" fill="#ff8080" />
          </svg>
          <svg
            v-else-if="item === 'explorer'"
            width="16"
            height="14"
            viewBox="0 0 16 14"
            aria-hidden="true"
            shape-rendering="crispEdges"
          >
            <path d="M1 2h5l2 2h7v9H1V2z" fill="#ffd800" stroke="#000000" stroke-width="1" />
            <rect x="2" y="5" width="12" height="7" fill="#ffff66" />
          </svg>
          <svg
            v-else-if="item === 'calculator'"
            width="16"
            height="16"
            viewBox="0 0 16 16"
            aria-hidden="true"
            shape-rendering="crispEdges"
          >
            <rect x="2" y="1" width="12" height="14" fill="#c0c0c0" stroke="#000000" stroke-width="1" />
            <rect x="4" y="3" width="8" height="3" fill="#008080" />
            <rect x="4" y="8" width="2" height="2" fill="#0000ff" />
            <rect x="7" y="8" width="2" height="2" fill="#0000ff" />
            <rect x="10" y="8" width="2" height="2" fill="#ff0000" />
            <rect x="4" y="11" width="2" height="2" fill="#0000ff" />
            <rect x="7" y="11" width="2" height="2" fill="#0000ff" />
            <rect x="10" y="11" width="2" height="2" fill="#ff0000" />
          </svg>
          <svg
            v-else-if="item === 'notepad'"
            width="16"
            height="16"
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
          <svg
            v-else-if="item === 'msdos'"
            width="16"
            height="16"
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
          <svg
            v-else-if="item === 'edit'"
            width="16"
            height="16"
            viewBox="0 0 16 16"
            aria-hidden="true"
            shape-rendering="crispEdges"
          >
            <rect x="1" y="2" width="14" height="12" fill="#0000aa" stroke="#808080" stroke-width="1" />
            <rect x="2" y="3" width="12" height="2" fill="#c0c0c0" />
            <rect x="4" y="7" width="7" height="1" fill="#ffffff" />
            <rect x="4" y="9" width="5" height="1" fill="#ffff55" />
            <rect x="2" y="12" width="12" height="1" fill="#00aaaa" />
          </svg>
          <svg
            v-else-if="item === 'regedit'"
            width="16"
            height="16"
            viewBox="0 0 16 16"
            aria-hidden="true"
            shape-rendering="crispEdges"
          >
            <rect x="2" y="2" width="5" height="5" fill="#008080" stroke="#000000" stroke-width="1" />
            <rect x="9" y="2" width="5" height="5" fill="#00a0a0" stroke="#000000" stroke-width="1" />
            <rect x="2" y="9" width="5" height="5" fill="#00a0a0" stroke="#000000" stroke-width="1" />
            <rect x="9" y="9" width="5" height="5" fill="#000080" stroke="#000000" stroke-width="1" />
          </svg>
          <svg
            v-else-if="item === 'taskmgr'"
            width="16"
            height="16"
            viewBox="0 0 16 16"
            aria-hidden="true"
            shape-rendering="crispEdges"
          >
            <rect x="1" y="2" width="14" height="12" fill="#000000" stroke="#808080" stroke-width="1" />
            <path d="M2 10h3l2-5 2 7 2-4h3" fill="none" stroke="#00ff00" stroke-width="1.5" />
          </svg>
          <svg
            v-else-if="item === 'about'"
            width="16"
            height="16"
            viewBox="0 0 16 16"
            aria-hidden="true"
            shape-rendering="crispEdges"
          >
            <circle cx="8" cy="8" r="6" fill="#000080" stroke="#000000" stroke-width="1" />
            <rect x="7" y="4" width="2" height="2" fill="#ffffff" />
            <rect x="7" y="7" width="2" height="5" fill="#ffffff" />
          </svg>
          <svg
            v-else
            width="16"
            height="16"
            viewBox="0 0 16 16"
            aria-hidden="true"
            shape-rendering="crispEdges"
          >
            <rect x="1" y="2" width="14" height="12" fill="#c0c0c0" stroke="#000000" stroke-width="1" />
            <rect x="2" y="3" width="12" height="3" fill="#000080" />
            <rect x="3" y="7" width="10" height="5" fill="#ffffff" />
          </svg>
        </button>
      </div>

      <div
        class="vertical-bar resize-handle"
        :class="{ dragging: isResizingQuickLaunch }"
        role="separator"
        :aria-orientation="isVertical ? 'horizontal' : 'vertical'"
        @pointerdown="onQuickLaunchHandleDown"
      ></div>

      <div v-if="windows && windows.length > 0" class="taskbar-windows">
        <button
          v-for="win in windows"
          :key="win.pid"
          type="button"
          class="taskbar-window-btn"
          :class="{ active: win.active && !win.minimized }"
          :aria-pressed="win.active && !win.minimized"
          @click="emit('toggleWindow', win.pid)"
        >
          <svg
            v-if="win.appId === 'explorer'"
            class="taskbar-window-icon"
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
            v-else-if="win.appId === 'calculator'"
            class="taskbar-window-icon"
            width="14"
            height="14"
            viewBox="0 0 16 16"
            aria-hidden="true"
            shape-rendering="crispEdges"
          >
            <rect x="2" y="1" width="12" height="14" fill="#c0c0c0" stroke="#000000" stroke-width="1" />
            <rect x="4" y="3" width="8" height="3" fill="#008080" />
            <rect x="4" y="8" width="2" height="2" fill="#0000ff" />
            <rect x="7" y="8" width="2" height="2" fill="#0000ff" />
            <rect x="10" y="8" width="2" height="2" fill="#ff0000" />
            <rect x="4" y="11" width="2" height="2" fill="#0000ff" />
            <rect x="7" y="11" width="2" height="2" fill="#0000ff" />
            <rect x="10" y="11" width="2" height="2" fill="#ff0000" />
          </svg>
          <svg
            v-else-if="win.appId === 'notepad'"
            class="taskbar-window-icon"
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
          <svg
            v-else-if="win.appId === 'msdos'"
            class="taskbar-window-icon"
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
          <svg
            v-else-if="win.appId === 'regedit'"
            class="taskbar-window-icon"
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
          <svg
            v-else-if="win.appId === 'taskmgr'"
            class="taskbar-window-icon"
            width="14"
            height="14"
            viewBox="0 0 16 16"
            aria-hidden="true"
            shape-rendering="crispEdges"
          >
            <rect x="1" y="2" width="14" height="12" fill="#000000" stroke="#808080" stroke-width="1" />
            <path d="M2 10h3l2-5 2 7 2-4h3" fill="none" stroke="#00ff00" stroke-width="1.5" />
          </svg>
          <svg
            v-else-if="win.appId === 'run'"
            class="taskbar-window-icon"
            width="14"
            height="14"
            viewBox="0 0 16 16"
            aria-hidden="true"
            shape-rendering="crispEdges"
          >
            <rect x="1" y="5" width="2" height="1" fill="#008080" />
            <rect x="0" y="8" width="3" height="1" fill="#008080" />
            <rect x="1" y="11" width="2" height="1" fill="#008080" />
            <rect x="4" y="3" width="11" height="10" fill="#c0c0c0" stroke="#000000" stroke-width="1" />
            <rect x="5" y="4" width="9" height="2" fill="#000080" />
            <rect x="5" y="7" width="9" height="5" fill="#ffffff" />
          </svg>
          <svg
            v-else-if="win.appId === 'about'"
            class="taskbar-window-icon"
            width="14"
            height="14"
            viewBox="0 0 16 16"
            aria-hidden="true"
            shape-rendering="crispEdges"
          >
            <circle cx="8" cy="8" r="6" fill="#000080" stroke="#000000" stroke-width="1" />
            <rect x="7" y="4" width="2" height="2" fill="#ffffff" />
            <rect x="7" y="7" width="2" height="5" fill="#ffffff" />
          </svg>
          <svg
            v-else-if="win.appId === 'hello'"
            class="taskbar-window-icon"
            width="14"
            height="14"
            viewBox="0 0 16 16"
            aria-hidden="true"
            shape-rendering="crispEdges"
          >
            <rect x="1" y="2" width="14" height="12" fill="#c0c0c0" stroke="#000000" stroke-width="1" />
            <rect x="2" y="3" width="12" height="3" fill="#000080" />
            <rect x="3" y="7" width="10" height="5" fill="#ffffff" />
          </svg>
          <span class="taskbar-window-title">{{ win.title }}</span>
        </button>
      </div>
    </div>

    <div class="system-tray" aria-label="System clock" :title="currentDate">
      {{ currentTime }}
    </div>

    <div
      v-if="isStartMenuOpen"
      id="start-menu"
      class="window start-menu"
      :class="{
        'context-menu': Boolean(menuPosition),
        'submenu-left': menuPosition ? menuPosition.left > windowWidth - 360 : position === 'right',
      }"
      role="menu"
      aria-label="Start Menu"
      :style="startMenuStyle"
    >
      <div class="start-menu-sidebar" aria-hidden="true">
        <span class="sidebar-brand">
          <strong>Papua</strong><span>WebOS</span>
        </span>
      </div>
      <div class="start-menu-content">
        <!-- Programs -> Accessories -> C:\WINDOWS Apps -->
        <div
          class="start-menu-submenu-wrapper"
          @mouseenter="activeSubmenu = 'programs'"
          @mouseleave="activeSubmenu = null; isAccessoriesOpen = false"
        >
          <button
            type="button"
            class="start-menu-item"
            :class="{ highlighted: activeSubmenu === 'programs' }"
            role="menuitem"
            aria-haspopup="menu"
            :aria-expanded="activeSubmenu === 'programs'"
            @click="activeSubmenu = activeSubmenu === 'programs' ? null : 'programs'"
          >
            <svg
              class="menu-item-icon"
              width="16"
              height="16"
              viewBox="0 0 16 14"
              aria-hidden="true"
              shape-rendering="crispEdges"
            >
              <path d="M1 2h5l2 2h7v9H1V2z" fill="#ffd800" stroke="#000000" stroke-width="1" />
              <rect x="3" y="6" width="10" height="5" fill="#ffffff" stroke="#000080" stroke-width="1" />
              <rect x="3" y="6" width="10" height="2" fill="#000080" />
            </svg>
            <span class="menu-item-label">{{ messages.programsItem }}</span>
            <span class="submenu-arrow" aria-hidden="true">▶</span>
          </button>

          <div
            v-if="activeSubmenu === 'programs'"
            class="window start-submenu"
            role="menu"
            :aria-label="messages.programsItem"
          >
            <div
              class="start-menu-submenu-wrapper"
              @mouseenter="isAccessoriesOpen = true"
              @mouseleave="isAccessoriesOpen = false"
            >
              <button
                type="button"
                class="start-menu-item submenu-item"
                :class="{ highlighted: isAccessoriesOpen }"
                role="menuitem"
                aria-haspopup="menu"
                :aria-expanded="isAccessoriesOpen"
                @click="isAccessoriesOpen = !isAccessoriesOpen"
              >
                <svg
                  class="menu-item-icon"
                  width="16"
                  height="14"
                  viewBox="0 0 16 14"
                  aria-hidden="true"
                  shape-rendering="crispEdges"
                >
                  <path d="M1 2h5l2 2h7v9H1V2z" fill="#ffd800" stroke="#000000" stroke-width="1" />
                  <rect x="2" y="5" width="12" height="7" fill="#ffff66" />
                </svg>
                <span class="menu-item-label">{{ messages.accessoriesItem }}</span>
                <span class="submenu-arrow" aria-hidden="true">▶</span>
              </button>

              <div
                v-if="isAccessoriesOpen"
                class="window start-submenu"
                role="menu"
                :aria-label="messages.accessoriesItem"
              >
                <button
                  v-for="app in windowsApps"
                  :key="app.id"
                  type="button"
                  class="start-menu-item submenu-item"
                  role="menuitem"
                  @click="handleLaunchApp(app.appId)"
                >
                  <svg
                    v-if="app.appId === 'calculator'"
                    class="menu-item-icon"
                    width="16"
                    height="16"
                    viewBox="0 0 16 16"
                    aria-hidden="true"
                    shape-rendering="crispEdges"
                  >
                    <rect x="2" y="1" width="12" height="14" fill="#c0c0c0" stroke="#000000" stroke-width="1" />
                    <rect x="4" y="3" width="8" height="3" fill="#008080" />
                    <rect x="4" y="8" width="2" height="2" fill="#0000ff" />
                    <rect x="7" y="8" width="2" height="2" fill="#0000ff" />
                    <rect x="10" y="8" width="2" height="2" fill="#ff0000" />
                    <rect x="4" y="11" width="2" height="2" fill="#0000ff" />
                    <rect x="7" y="11" width="2" height="2" fill="#0000ff" />
                    <rect x="10" y="11" width="2" height="2" fill="#ff0000" />
                  </svg>
                  <svg
                    v-else-if="app.appId === 'notepad'"
                    class="menu-item-icon"
                    width="16"
                    height="16"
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
                  <svg
                    v-else-if="app.appId === 'msdos'"
                    class="menu-item-icon"
                    width="16"
                    height="16"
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
                  <svg
                    v-else-if="app.appId === 'edit'"
                    class="menu-item-icon"
                    width="16"
                    height="16"
                    viewBox="0 0 16 16"
                    aria-hidden="true"
                    shape-rendering="crispEdges"
                  >
                    <rect x="1" y="2" width="14" height="12" fill="#0000aa" stroke="#808080" stroke-width="1" />
                    <rect x="2" y="3" width="12" height="2" fill="#c0c0c0" />
                    <rect x="4" y="7" width="7" height="1" fill="#ffffff" />
                    <rect x="4" y="9" width="5" height="1" fill="#ffff55" />
                    <rect x="2" y="12" width="12" height="1" fill="#00aaaa" />
                  </svg>
                  <svg
                    v-else-if="app.appId === 'regedit'"
                    class="menu-item-icon"
                    width="16"
                    height="16"
                    viewBox="0 0 16 16"
                    aria-hidden="true"
                    shape-rendering="crispEdges"
                  >
                    <rect x="2" y="2" width="5" height="5" fill="#008080" stroke="#000000" stroke-width="1" />
                    <rect x="9" y="2" width="5" height="5" fill="#00a0a0" stroke="#000000" stroke-width="1" />
                    <rect x="2" y="9" width="5" height="5" fill="#00a0a0" stroke="#000000" stroke-width="1" />
                    <rect x="9" y="9" width="5" height="5" fill="#000080" stroke="#000000" stroke-width="1" />
                  </svg>
                  <svg
                    v-else-if="app.appId === 'taskmgr'"
                    class="menu-item-icon"
                    width="16"
                    height="16"
                    viewBox="0 0 16 16"
                    aria-hidden="true"
                    shape-rendering="crispEdges"
                  >
                    <rect x="1" y="2" width="14" height="12" fill="#000000" stroke="#808080" stroke-width="1" />
                    <path d="M2 10h3l2-5 2 7 2-4h3" fill="none" stroke="#00ff00" stroke-width="1.5" />
                  </svg>
                  <svg
                    v-else
                    class="menu-item-icon"
                    width="16"
                    height="16"
                    viewBox="0 0 16 16"
                    aria-hidden="true"
                    shape-rendering="crispEdges"
                  >
                    <circle cx="8" cy="8" r="6" fill="#000080" stroke="#000000" stroke-width="1" />
                    <rect x="7" y="4" width="2" height="2" fill="#ffffff" />
                    <rect x="7" y="7" width="2" height="5" fill="#ffffff" />
                  </svg>
                  <span class="menu-item-label">{{ getAppLabel(app) }}</span>
                </button>
              </div>
            </div>
          </div>
        </div>

        <button
          type="button"
          class="start-menu-item"
          role="menuitem"
          @mouseenter="closeSubmenus"
          @click="handleOpenExplorer"
        >
          <svg
            class="menu-item-icon"
            width="16"
            height="16"
            viewBox="0 0 16 14"
            aria-hidden="true"
            shape-rendering="crispEdges"
          >
            <path d="M1 2h5l2 2h7v9H1V2z" fill="#ffd800" stroke="#000000" stroke-width="1" />
            <rect x="2" y="5" width="12" height="7" fill="#ffff66" />
          </svg>
          <span class="menu-item-label">{{ messages.explorerItem }}</span>
        </button>

        <button
          type="button"
          class="start-menu-item"
          role="menuitem"
          @mouseenter="closeSubmenus"
          @click="handleOpenHelloDialog"
        >
          <svg
            class="menu-item-icon"
            width="16"
            height="16"
            viewBox="0 0 16 16"
            aria-hidden="true"
            shape-rendering="crispEdges"
          >
            <rect x="1" y="2" width="14" height="12" fill="#c0c0c0" stroke="#000000" stroke-width="1" />
            <rect x="2" y="3" width="12" height="3" fill="#000080" />
            <rect x="3" y="7" width="10" height="5" fill="#ffffff" />
          </svg>
          <span class="menu-item-label">{{ messages.helloWorldItem }}</span>
        </button>

        <div class="start-menu-divider" role="separator"></div>

        <div
          class="start-menu-submenu-wrapper"
          @mouseenter="activeSubmenu = 'settings'; isAccessoriesOpen = false"
          @mouseleave="activeSubmenu = null; isLanguageOpen = false"
        >
          <button
            type="button"
            class="start-menu-item"
            :class="{ highlighted: activeSubmenu === 'settings' }"
            role="menuitem"
            aria-haspopup="menu"
            :aria-expanded="activeSubmenu === 'settings'"
            @click="activeSubmenu = activeSubmenu === 'settings' ? null : 'settings'"
          >
            <svg
              class="menu-item-icon"
              width="16"
              height="16"
              viewBox="0 0 16 16"
              aria-hidden="true"
              shape-rendering="crispEdges"
            >
              <rect x="6" y="1" width="4" height="2" fill="#808080" />
              <rect x="6" y="13" width="4" height="2" fill="#808080" />
              <rect x="1" y="6" width="2" height="4" fill="#808080" />
              <rect x="13" y="6" width="2" height="4" fill="#808080" />
              <rect x="3" y="3" width="10" height="10" fill="#c0c0c0" stroke="#000000" stroke-width="1" />
              <rect x="6" y="6" width="4" height="4" fill="#008080" stroke="#000000" stroke-width="1" />
            </svg>
            <span class="menu-item-label">{{ messages.settingsItem }}</span>
            <span class="submenu-arrow" aria-hidden="true">▶</span>
          </button>

          <div
            v-if="activeSubmenu === 'settings'"
            class="window start-submenu"
            role="menu"
            :aria-label="messages.settingsItem"
          >
            <div
              class="start-menu-submenu-wrapper"
              @mouseenter="isLanguageOpen = true"
              @mouseleave="isLanguageOpen = false"
            >
              <button
                type="button"
                class="start-menu-item submenu-item"
                :class="{ highlighted: isLanguageOpen }"
                role="menuitem"
                aria-haspopup="menu"
                :aria-expanded="isLanguageOpen"
                @click="isLanguageOpen = !isLanguageOpen"
              >
                <svg
                  class="menu-item-icon"
                  width="16"
                  height="16"
                  viewBox="0 0 16 16"
                  aria-hidden="true"
                  shape-rendering="crispEdges"
                >
                  <circle cx="8" cy="8" r="6" fill="#008080" stroke="#000000" stroke-width="1" />
                  <rect x="3" y="7" width="10" height="2" fill="#00ff00" />
                  <rect x="7" y="2" width="2" height="12" fill="#00ff00" />
                  <rect x="5" y="4" width="3" height="2" fill="#00ff00" />
                  <rect x="9" y="10" width="3" height="2" fill="#00ff00" />
                </svg>
                <span class="menu-item-label">{{ messages.language }}</span>
                <span class="submenu-arrow" aria-hidden="true">▶</span>
              </button>

              <div
                v-if="isLanguageOpen"
                class="window start-submenu"
                role="menu"
                :aria-label="messages.language"
              >
                <button
                  v-for="option in localeOptions"
                  :key="option.code"
                  type="button"
                  class="start-menu-item submenu-item"
                  role="menuitemradio"
                  :aria-checked="locale === option.code"
                  @click="handleSelectLocale(option.code)"
                >
                  <span class="menu-check" aria-hidden="true">
                    {{ locale === option.code ? '✓' : '' }}
                  </span>
                  <span class="menu-item-label">{{ option.label }}</span>
                </button>
              </div>
            </div>
          </div>
        </div>

        <button
          type="button"
          class="start-menu-item"
          role="menuitem"
          @mouseenter="closeSubmenus"
          @click="handleOpenRunDialog"
        >
          <svg
            class="menu-item-icon"
            width="16"
            height="16"
            viewBox="0 0 16 16"
            aria-hidden="true"
            shape-rendering="crispEdges"
          >
            <rect x="1" y="5" width="2" height="1" fill="#008080" />
            <rect x="0" y="8" width="3" height="1" fill="#008080" />
            <rect x="1" y="11" width="2" height="1" fill="#008080" />
            <rect x="4" y="3" width="11" height="10" fill="#c0c0c0" stroke="#000000" stroke-width="1" />
            <rect x="5" y="4" width="9" height="2" fill="#000080" />
            <rect x="5" y="7" width="9" height="5" fill="#ffffff" />
          </svg>
          <span class="menu-item-label">{{ messages.runItem }}</span>
        </button>
      </div>
    </div>
  </header>
</template>

<style scoped>
.taskbar {
  position: relative;
  z-index: 1000;
  display: flex;
  align-items: center;
  justify-content: space-between;
  box-sizing: border-box;
  background: silver;
  user-select: none;
  cursor: grab;
}

.taskbar.is-dragging {
  cursor: grabbing;
}

.taskbar.dock-top {
  height: 28px;
  width: 100%;
  padding: 2px 3px;
  box-shadow:
    inset 0 -1px #0a0a0a,
    inset 0 -2px grey,
    inset 0 1px #fff;
}

.taskbar.dock-bottom {
  height: 28px;
  width: 100%;
  padding: 2px 3px;
  box-shadow:
    inset 0 1px #fff,
    inset 0 2px #dfdfdf;
}

.taskbar.dock-left {
  width: 96px;
  height: 100%;
  flex-direction: column;
  align-items: stretch;
  padding: 3px 2px;
  box-shadow:
    inset -1px 0 #0a0a0a,
    inset -2px 0 grey,
    inset 1px 0 #fff;
}

.taskbar.dock-right {
  width: 96px;
  height: 100%;
  flex-direction: column;
  align-items: stretch;
  padding: 3px 2px;
  box-shadow:
    inset 1px 0 #fff,
    inset 2px 0 #dfdfdf;
}

.taskbar-left {
  display: flex;
  align-items: center;
  gap: 4px;
  flex: 1;
  min-width: 0;
  margin-right: 4px;
}

.taskbar.taskbar-vertical .taskbar-left {
  flex-direction: column;
  align-items: stretch;
  margin-right: 0;
  margin-bottom: 4px;
  min-height: 0;
}

.taskbar.taskbar-vertical .start-button {
  width: 100%;
  justify-content: center;
}

.taskbar-divider {
  width: 2px;
  height: 20px;
  border-left: 1px solid grey;
  border-right: 1px solid #ffffff;
  box-sizing: border-box;
  flex-shrink: 0;
}

.taskbar.taskbar-vertical .taskbar-divider {
  width: 100%;
  height: 2px;
  border-left: none;
  border-right: none;
  border-top: 1px solid grey;
  border-bottom: 1px solid #ffffff;
}

.quick-launch {
  display: flex;
  align-items: center;
  gap: 2px;
  overflow: hidden;
  flex-shrink: 0;
}

.taskbar.taskbar-vertical .quick-launch {
  flex-direction: column;
  align-items: flex-start;
  width: 100%;
}

.quick-launch-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 22px;
  height: 22px;
  min-width: 22px;
  min-height: 22px;
  padding: 0;
  background: transparent;
  box-shadow: none;
  flex-shrink: 0;
}

.quick-launch-btn:hover {
  box-shadow:
    inset -1px -1px grey,
    inset 1px 1px #ffffff;
}

.quick-launch-btn:not(:disabled):active {
  box-shadow:
    inset -1px -1px #ffffff,
    inset 1px 1px grey;
}

.quick-launch-btn:not(:disabled):active svg {
  transform: translate(1px, 1px);
}

.quick-launch-btn:focus {
  outline: none;
}

.resize-handle {
  cursor: ew-resize;
  flex-shrink: 0;
  touch-action: none;
}

.taskbar.taskbar-vertical .resize-handle {
  width: 100%;
  height: 4px;
  cursor: ns-resize;
}

.resize-handle.dragging {
  filter: brightness(0.92);
}

.taskbar-windows {
  display: flex;
  align-items: center;
  gap: 3px;
  flex: 1;
  min-width: 0;
  overflow: hidden;
}

.taskbar.taskbar-vertical .taskbar-windows {
  flex-direction: column;
  align-items: stretch;
  width: 100%;
  min-height: 0;
}

.taskbar-window-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  min-width: 60px;
  max-width: 150px;
  flex: 0 1 140px;
  min-height: 22px;
  height: 22px;
  padding: 0 6px;
  text-align: left;
  overflow: hidden;
}

.taskbar.taskbar-vertical .taskbar-window-btn {
  width: 100%;
  min-width: 0;
  max-width: none;
  flex: 0 0 22px;
}

.taskbar-window-icon {
  flex-shrink: 0;
}

.taskbar-window-btn.active .taskbar-window-icon,
.taskbar-window-btn:active .taskbar-window-icon {
  transform: translate(1px, 1px);
}

.taskbar-window-btn.active {
  font-weight: 700;
  background-color: #dfdfdf;
  background-image:
    linear-gradient(45deg, #c0c0c0 25%, transparent 25%),
    linear-gradient(-45deg, #c0c0c0 25%, transparent 25%),
    linear-gradient(45deg, transparent 75%, #c0c0c0 75%),
    linear-gradient(-45deg, transparent 75%, #c0c0c0 75%);
  background-size: 2px 2px;
  background-position: 0 0, 0 1px, 1px -1px, -1px 0;
  box-shadow:
    inset -1px -1px #fff,
    inset 1px 1px #0a0a0a,
    inset -2px -2px #dfdfdf,
    inset 2px 2px grey;
  text-shadow: 1px 1px #222;
}

.taskbar-window-title {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.start-button {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  min-width: auto;
  min-height: 22px;
  height: 22px;
  padding: 0 6px;
  font-weight: 700;
}

.start-button.active {
  box-shadow:
    inset -1px -1px #fff,
    inset 1px 1px #0a0a0a,
    inset -2px -2px #dfdfdf,
    inset 2px 2px grey;
  text-shadow: 1px 1px #222;
  outline: 1px dotted #000;
  outline-offset: -4px;
}

.start-button.active .win-flag,
.start-button:active .win-flag {
  transform: translate(1px, 1px);
}

.win-flag {
  flex-shrink: 0;
}

.start-label {
  font-weight: 700;
}

.system-tray {
  display: flex;
  align-items: center;
  justify-content: center;
  height: 22px;
  padding: 0 8px;
  box-sizing: border-box;
  font-family: 'Pixelated MS Sans Serif', Arial, sans-serif;
  font-size: 11px;
  font-variant-numeric: tabular-nums;
  -webkit-font-smoothing: none;
  box-shadow:
    inset -1px -1px #fff,
    inset 1px 1px grey;
  flex-shrink: 0;
}

.taskbar.taskbar-vertical .system-tray {
  width: 100%;
  padding: 0 2px;
}

.start-menu {
  position: absolute;
  top: 100%;
  left: 2px;
  display: flex;
  width: 200px;
  padding: 3px;
  background: silver;
  box-sizing: border-box;
  cursor: default;
}

.taskbar.dock-bottom .start-menu {
  top: auto;
  bottom: 100%;
  left: 2px;
}

.taskbar.dock-left .start-menu {
  top: 2px;
  left: 100%;
}

.taskbar.dock-right .start-menu {
  top: 2px;
  left: auto;
  right: 100%;
}

.start-menu-sidebar {
  display: flex;
  align-items: flex-end;
  justify-content: center;
  width: 24px;
  padding-bottom: 6px;
  background: linear-gradient(0deg, #000080, #1084d0);
  flex-shrink: 0;
}

.sidebar-brand {
  writing-mode: vertical-rl;
  transform: rotate(180deg);
  color: #fff;
  font-family: Arial, sans-serif;
  font-size: 14px;
  letter-spacing: 0.5px;
  line-height: 1;
}

.sidebar-brand strong {
  font-weight: 700;
}

.sidebar-brand span {
  font-weight: 400;
  color: #dfdfdf;
  margin-top: 2px;
}

.start-menu-content {
  flex: 1;
  display: flex;
  flex-direction: column;
  padding: 2px 0;
  background: silver;
}

.start-menu-divider {
  margin: 3px 4px;
  border-top: 1px solid grey;
  border-bottom: 1px solid #fff;
}

.start-menu-submenu-wrapper {
  position: relative;
}

.start-menu-item {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  min-width: 0;
  min-height: 28px;
  padding: 4px 10px;
  background: transparent;
  box-shadow: none;
  color: #000;
  text-shadow: none;
  text-align: left;
  white-space: nowrap;
  cursor: pointer;
}

.start-menu-item:hover,
.start-menu-item:focus-visible,
.start-menu-item.highlighted {
  background: #000080;
  color: #fff;
  box-shadow: none;
  text-shadow: none;
  outline: none;
}

.start-menu-item:not(:disabled):active {
  background: #000080;
  color: #fff;
  box-shadow: none;
  text-shadow: none;
}

.menu-item-icon {
  flex-shrink: 0;
}

.menu-item-label {
  flex: 1;
}

.submenu-arrow {
  font-size: 8px;
  margin-left: 8px;
}

.start-submenu {
  position: absolute;
  top: -3px;
  left: 100%;
  display: flex;
  flex-direction: column;
  min-width: 145px;
  padding: 3px;
  box-sizing: border-box;
}

.taskbar.dock-bottom .start-menu:not(.context-menu) .start-submenu {
  top: auto;
  bottom: -3px;
}

.start-menu.submenu-left .start-submenu {
  left: auto;
  right: 100%;
}

.submenu-item {
  min-height: 24px;
  padding: 3px 8px;
  gap: 6px;
}

.menu-check {
  display: inline-block;
  width: 12px;
  text-align: center;
  font-weight: 700;
}
</style>
