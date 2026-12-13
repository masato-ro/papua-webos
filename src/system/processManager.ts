import { computed, ref } from 'vue'
import type { ExecutableAppId } from '../fs/virtualFs'

export type ProcessAppId =
  | 'hello'
  | 'explorer'
  | 'calculator'
  | 'notepad'
  | 'msdos'
  | 'regedit'
  | 'taskmgr'
  | 'run'
  | 'about'

export interface ProcessFilePayload {
  path: string[]
  name: string
  content: string
}

export interface ProcessInstance {
  pid: number
  appId: ProcessAppId
  minimized: boolean
  zIndex: number
  initialOffset: number
  startedAt: number
  initialFile?: ProcessFilePayload | null
  startInEditMode?: boolean
}

const SINGLE_INSTANCE_APPS = new Set<ProcessAppId>(['taskmgr', 'regedit', 'about', 'run'])

const processes = ref<ProcessInstance[]>([])
let nextPid = 1000
let nextZIndex = 10

const activePid = computed<number | null>(() => {
  let top: ProcessInstance | null = null
  for (const proc of processes.value) {
    if (proc.minimized) continue
    if (!top || proc.zIndex > top.zIndex) {
      top = proc
    }
  }
  return top?.pid ?? null
})

export function focusProcess(pid: number) {
  const proc = processes.value.find((p) => p.pid === pid)
  if (!proc) return
  proc.minimized = false
  nextZIndex += 1
  proc.zIndex = nextZIndex
}

export function spawnProcess(
  appId: ProcessAppId,
  options?: {
    initialFile?: ProcessFilePayload | null
    startInEditMode?: boolean
  },
): ProcessInstance {
  if (SINGLE_INSTANCE_APPS.has(appId)) {
    const existing = processes.value.find((p) => p.appId === appId)
    if (existing) {
      focusProcess(existing.pid)
      return existing
    }
  }

  nextPid += 1
  nextZIndex += 1
  const cascadeIndex = processes.value.length % 6
  const proc: ProcessInstance = {
    pid: nextPid,
    appId,
    minimized: false,
    zIndex: nextZIndex,
    initialOffset: cascadeIndex * 22,
    startedAt: Date.now(),
    initialFile: options?.initialFile ?? null,
    startInEditMode: options?.startInEditMode ?? false,
  }

  processes.value.push(proc)
  return proc
}

export function launchExecutable(appId: ExecutableAppId): ProcessInstance {
  if (appId === 'edit') {
    return spawnProcess('msdos', { startInEditMode: true })
  }
  return spawnProcess(appId)
}

export function minimizeProcess(pid: number) {
  const proc = processes.value.find((p) => p.pid === pid)
  if (proc) {
    proc.minimized = true
  }
}

export function killProcess(pid: number) {
  const index = processes.value.findIndex((p) => p.pid === pid)
  if (index !== -1) {
    processes.value.splice(index, 1)
  }
}

export function toggleTaskbarProcess(pid: number) {
  const proc = processes.value.find((p) => p.pid === pid)
  if (!proc) return
  if (proc.minimized) {
    focusProcess(pid)
  } else if (activePid.value === pid) {
    minimizeProcess(pid)
  } else {
    focusProcess(pid)
  }
}

export function showDesktop() {
  if (processes.value.length === 0) return
  const hasVisible = processes.value.some((p) => !p.minimized)
  for (const proc of processes.value) {
    proc.minimized = hasVisible
  }
}

export function getProcessExecutableName(appId: ProcessAppId): string {
  switch (appId) {
    case 'explorer':
      return 'explorer.exe'
    case 'calculator':
      return 'calc.exe'
    case 'notepad':
      return 'notepad.exe'
    case 'msdos':
      return 'command.com'
    case 'regedit':
      return 'regedit.exe'
    case 'taskmgr':
      return 'taskmgr.exe'
    case 'run':
      return 'run.exe'
    case 'about':
      return 'winver.exe'
    case 'hello':
      return 'hello.exe'
  }
}

export function useProcessManager() {
  return {
    processes,
    activePid,
    spawnProcess,
    launchExecutable,
    focusProcess,
    minimizeProcess,
    killProcess,
    toggleTaskbarProcess,
    showDesktop,
    getProcessExecutableName,
  }
}
