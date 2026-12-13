import { reactive, ref, watch } from 'vue'

export type ExecutableAppId =
  | 'calculator'
  | 'about'
  | 'notepad'
  | 'msdos'
  | 'edit'
  | 'regedit'
  | 'taskmgr'

export interface FolderNode {
  id: string
  name: string
  type: 'folder'
  system?: boolean
  children: FsNode[]
}

export interface AppFileNode {
  id: string
  name: string
  type: 'app'
  system?: boolean
  appId: ExecutableAppId
}

export interface TextFileNode {
  id: string
  name: string
  type: 'file'
  content: string
  updatedAt: number
}

export type FsNode = FolderNode | AppFileNode | TextFileNode

const STORAGE_KEY = 'papua-webos.vfs.v1'
const FS_API_BASE = '/__papua_webos_fs'
const INVALID_NAME_PATTERN = /[\\/:*?"<>|]/
const VALID_APP_IDS = new Set<ExecutableAppId>([
  'calculator',
  'about',
  'notepad',
  'msdos',
  'edit',
  'regedit',
  'taskmgr',
])

const storageMode = ref<'disk' | 'localStorage'>('localStorage')
let diskQueue: Promise<void> = Promise.resolve()

function createId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

function createDefaultWindowsApps(): AppFileNode[] {
  return [
    {
      id: 'app-calc',
      name: 'calc.exe',
      type: 'app',
      system: true,
      appId: 'calculator',
    },
    {
      id: 'app-msdos',
      name: 'command.com',
      type: 'app',
      system: true,
      appId: 'msdos',
    },
    {
      id: 'app-edit',
      name: 'edit.com',
      type: 'app',
      system: true,
      appId: 'edit',
    },
    {
      id: 'app-notepad',
      name: 'notepad.exe',
      type: 'app',
      system: true,
      appId: 'notepad',
    },
    {
      id: 'app-regedit',
      name: 'regedit.exe',
      type: 'app',
      system: true,
      appId: 'regedit',
    },
    {
      id: 'app-taskmgr',
      name: 'taskmgr.exe',
      type: 'app',
      system: true,
      appId: 'taskmgr',
    },
    {
      id: 'app-winver',
      name: 'winver.exe',
      type: 'app',
      system: true,
      appId: 'about',
    },
  ]
}

function createDefaultDrive(): FolderNode {
  return {
    id: 'drive-c',
    name: 'C:',
    type: 'folder',
    system: true,
    children: [
      {
        id: 'folder-windows',
        name: 'WINDOWS',
        type: 'folder',
        system: true,
        children: createDefaultWindowsApps(),
      },
    ],
  }
}

function sanitizeNode(raw: unknown): FsNode | null {
  if (!raw || typeof raw !== 'object') return null
  const obj = raw as Record<string, unknown>

  if (typeof obj.id !== 'string' || typeof obj.name !== 'string' || !obj.name.trim()) {
    return null
  }

  if (obj.type === 'folder' && Array.isArray(obj.children)) {
    const children = obj.children
      .map((child) => sanitizeNode(child))
      .filter((child): child is FsNode => child !== null)

    return {
      id: obj.id,
      name: obj.name,
      type: 'folder',
      system: Boolean(obj.system),
      children,
    }
  }

  if (
    obj.type === 'app' &&
    typeof obj.appId === 'string' &&
    VALID_APP_IDS.has(obj.appId as ExecutableAppId)
  ) {
    return {
      id: obj.id,
      name: obj.name,
      type: 'app',
      system: Boolean(obj.system),
      appId: obj.appId as ExecutableAppId,
    }
  }

  if (obj.type === 'file' && typeof obj.content === 'string') {
    return {
      id: obj.id,
      name: obj.name,
      type: 'file',
      content: obj.content,
      updatedAt: typeof obj.updatedAt === 'number' ? obj.updatedAt : Date.now(),
    }
  }

  return null
}

function ensureSystemNodes(drive: FolderNode): FolderNode {
  drive.id = 'drive-c'
  drive.name = 'C:'
  drive.system = true

  let windowsFolder = drive.children.find(
    (child): child is FolderNode =>
      child.type === 'folder' && child.name.toLowerCase() === 'windows',
  )

  if (!windowsFolder) {
    windowsFolder = {
      id: 'folder-windows',
      name: 'WINDOWS',
      type: 'folder',
      system: true,
      children: [],
    }
    drive.children.unshift(windowsFolder)
  } else {
    windowsFolder.id = 'folder-windows'
    windowsFolder.name = 'WINDOWS'
    windowsFolder.system = true
  }

  for (const app of createDefaultWindowsApps()) {
    const exists = windowsFolder.children.some(
      (child) => child.type === 'app' && child.appId === app.appId,
    )
    if (!exists) {
      windowsFolder.children.push(app)
    }
  }

  return drive
}

function loadDriveFromStorage(): FolderNode {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return createDefaultDrive()

    const parsed: unknown = JSON.parse(raw)
    const sanitized = sanitizeNode(parsed)
    if (!sanitized || sanitized.type !== 'folder') {
      return createDefaultDrive()
    }
    return ensureSystemNodes(sanitized)
  } catch {
    return createDefaultDrive()
  }
}

function saveDriveToStorage(drive: FolderNode) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(drive))
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

const rootDrive = reactive<FolderNode>(loadDriveFromStorage())

function replaceDriveChildren(nextDrive: FolderNode) {
  const normalized = ensureSystemNodes(nextDrive)
  rootDrive.children.splice(0, rootDrive.children.length, ...normalized.children)
}

function enqueueDiskRequest(endpoint: string, payload: Record<string, unknown>) {
  if (storageMode.value !== 'disk') return
  diskQueue = diskQueue
    .then(async () => {
      await fetch(`${FS_API_BASE}${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
    })
    .catch(() => {
      // Fall back silently if dev server is unavailable
    })
}

export async function refreshFromDisk(): Promise<boolean> {
  try {
    await diskQueue
    const response = await fetch(`${FS_API_BASE}/tree`, { cache: 'no-store' })
    if (!response.ok) return false

    const data = (await response.json()) as { ok?: boolean; drive?: unknown }
    if (!data.ok || !data.drive) return false

    const sanitized = sanitizeNode(data.drive)
    if (!sanitized || sanitized.type !== 'folder') return false

    storageMode.value = 'disk'
    replaceDriveChildren(sanitized)
    return true
  } catch {
    return false
  }
}

// Initial sync with local project disk (`vfs/C/`) when dev server is available
void refreshFromDisk()

watch(
  rootDrive,
  (drive) => {
    if (storageMode.value === 'localStorage') {
      saveDriveToStorage(drive)
    }
  },
  { deep: true },
)

export function formatFsPath(path: string[]): string {
  if (path.length <= 1) {
    return `${path[0] ?? 'C:'}\\`
  }
  return path.join('\\')
}

export function getFolderAtPath(path: string[]): FolderNode | null {
  if (path.length === 0 || path[0]?.toLowerCase() !== rootDrive.name.toLowerCase()) {
    return null
  }

  let current: FolderNode = rootDrive
  for (let i = 1; i < path.length; i += 1) {
    const segment = path[i]
    if (!segment) return null
    const next = current.children.find(
      (child): child is FolderNode =>
        child.type === 'folder' && child.name.toLowerCase() === segment.toLowerCase(),
    )
    if (!next) {
      return null
    }
    current = next
  }
  return current
}

export function sortNodes(nodes: FsNode[]): FsNode[] {
  return [...nodes].sort((a, b) => {
    if (a.type !== b.type) {
      if (a.type === 'folder') return -1
      if (b.type === 'folder') return 1
    }
    return a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })
  })
}

export function createFolderAtPath(path: string[], baseName: string): FolderNode | null {
  const parent = getFolderAtPath(path)
  if (!parent) return null

  const trimmed = baseName.trim()
  if (trimmed && INVALID_NAME_PATTERN.test(trimmed)) {
    return null
  }

  const normalizedBase = trimmed || 'New Folder'
  let candidate = normalizedBase
  let suffix = 2

  const hasName = (name: string) =>
    parent.children.some((child) => child.name.toLowerCase() === name.toLowerCase())

  while (hasName(candidate)) {
    candidate = `${normalizedBase} (${suffix})`
    suffix += 1
  }

  const newFolder: FolderNode = {
    id: createId('folder'),
    name: candidate,
    type: 'folder',
    children: [],
  }

  parent.children.push(newFolder)
  enqueueDiskRequest('/mkdir', { path: [...path], name: candidate })
  return newFolder
}

export function renameFolderAtPath(
  path: string[],
  folderId: string,
  rawName: string,
): { ok: boolean; name?: string } {
  const parent = getFolderAtPath(path)
  if (!parent) return { ok: false }

  const target = parent.children.find(
    (child): child is FolderNode => child.type === 'folder' && child.id === folderId,
  )
  if (!target || target.system) return { ok: false }

  const trimmed = rawName.trim()
  if (!trimmed || INVALID_NAME_PATTERN.test(trimmed)) {
    return { ok: false }
  }

  const duplicate = parent.children.some(
    (child) => child.id !== folderId && child.name.toLowerCase() === trimmed.toLowerCase(),
  )
  if (duplicate) {
    return { ok: false }
  }

  const oldName = target.name
  if (oldName === trimmed) {
    return { ok: true, name: trimmed }
  }

  target.name = trimmed
  enqueueDiskRequest('/rename', { path: [...path], oldName, newName: trimmed })
  return { ok: true, name: trimmed }
}

export function deleteNodeAtPath(path: string[], nodeId: string): boolean {
  const parent = getFolderAtPath(path)
  if (!parent) return false

  const index = parent.children.findIndex((child) => child.id === nodeId)
  if (index === -1) return false

  const target = parent.children[index]
  if (!target) return false
  if ((target.type === 'folder' || target.type === 'app') && target.system) {
    return false
  }

  parent.children.splice(index, 1)
  enqueueDiskRequest('/delete', { path: [...path], name: target.name })
  return true
}

export function writeFileAtPath(
  path: string[],
  rawName: string,
  content: string,
): TextFileNode | null {
  const parent = getFolderAtPath(path)
  if (!parent) return null

  const trimmed = rawName.trim()
  if (!trimmed || INVALID_NAME_PATTERN.test(trimmed)) {
    return null
  }

  const existing = parent.children.find(
    (child) => child.name.toLowerCase() === trimmed.toLowerCase(),
  )
  if (existing && existing.type !== 'file') {
    return null
  }

  const now = Date.now()
  if (existing && existing.type === 'file') {
    existing.content = content
    existing.updatedAt = now
    enqueueDiskRequest('/write-file', { path: [...path], name: existing.name, content })
    return existing
  }

  const newFile: TextFileNode = {
    id: createId('file'),
    name: trimmed,
    type: 'file',
    content,
    updatedAt: now,
  }
  parent.children.push(newFile)
  enqueueDiskRequest('/write-file', { path: [...path], name: trimmed, content })
  return newFile
}

export function useVirtualFs() {
  return {
    rootDrive,
    storageMode,
    formatFsPath,
    getFolderAtPath,
    sortNodes,
    createFolderAtPath,
    renameFolderAtPath,
    deleteNodeAtPath,
    writeFileAtPath,
    refreshFromDisk,
  }
}
