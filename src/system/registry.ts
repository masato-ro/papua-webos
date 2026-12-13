import { reactive, ref, watch } from 'vue'

export type RegValueType = 'REG_SZ'

export interface RegValue {
  type: RegValueType
  data: string
}

export interface RegKeyNode {
  name: string
  values: Record<string, RegValue>
  subkeys: Record<string, RegKeyNode>
}

export type RegistryTree = Record<string, RegKeyNode>

const STORAGE_KEY = 'papua-webos.registry.v1'
const REGISTRY_API = '/__papua_webos_fs/registry'

const storageMode = ref<'disk' | 'localStorage'>('localStorage')
let saveQueue: Promise<void> = Promise.resolve()
let isHydrating = false

function createDefaultRegistry(): RegistryTree {
  return {
    HKEY_CURRENT_USER: {
      name: 'HKEY_CURRENT_USER',
      values: {},
      subkeys: {
        'Control Panel': {
          name: 'Control Panel',
          values: {},
          subkeys: {
            Desktop: {
              name: 'Desktop',
              values: {
                BackgroundColor: { type: 'REG_SZ', data: '#008080' },
              },
              subkeys: {},
            },
            International: {
              name: 'International',
              values: {
                Locale: { type: 'REG_SZ', data: 'zh-TW' },
              },
              subkeys: {},
            },
          },
        },
        Software: {
          name: 'Software',
          values: {},
          subkeys: {
            PapuaWebOS: {
              name: 'PapuaWebOS',
              values: {},
              subkeys: {
                Shell: {
                  name: 'Shell',
                  values: {
                    TaskbarPosition: { type: 'REG_SZ', data: 'top' },
                    QuickLaunchItems: { type: 'REG_SZ', data: 'showDesktop,explorer' },
                  },
                  subkeys: {},
                },
              },
            },
          },
        },
      },
    },
    HKEY_LOCAL_MACHINE: {
      name: 'HKEY_LOCAL_MACHINE',
      values: {},
      subkeys: {
        SOFTWARE: {
          name: 'SOFTWARE',
          values: {},
          subkeys: {
            PapuaWebOS: {
              name: 'PapuaWebOS',
              values: {},
              subkeys: {
                CurrentVersion: {
                  name: 'CurrentVersion',
                  values: {
                    ProductName: { type: 'REG_SZ', data: 'Papua WebOS' },
                    Version: { type: 'REG_SZ', data: '98.0.3547' },
                    RegisteredOwner: { type: 'REG_SZ', data: 'Papua WebOS User' },
                  },
                  subkeys: {},
                },
              },
            },
          },
        },
      },
    },
  }
}

function mergeKeyDefaults(target: RegKeyNode, defaults: RegKeyNode) {
  for (const [valName, val] of Object.entries(defaults.values)) {
    if (!target.values[valName]) {
      target.values[valName] = { ...val }
    }
  }
  for (const [subName, subDefault] of Object.entries(defaults.subkeys)) {
    if (!target.subkeys[subName]) {
      target.subkeys[subName] = structuredClone(subDefault)
    } else {
      mergeKeyDefaults(target.subkeys[subName], subDefault)
    }
  }
}

function sanitizeKeyNode(name: string, raw: unknown): RegKeyNode | null {
  if (!raw || typeof raw !== 'object') return null
  const obj = raw as Record<string, unknown>

  const values: Record<string, RegValue> = {}
  if (obj.values && typeof obj.values === 'object') {
    for (const [k, v] of Object.entries(obj.values as Record<string, unknown>)) {
      if (v && typeof v === 'object' && typeof (v as Record<string, unknown>).data === 'string') {
        values[k] = {
          type: 'REG_SZ',
          data: (v as Record<string, unknown>).data as string,
        }
      }
    }
  }

  const subkeys: Record<string, RegKeyNode> = {}
  if (obj.subkeys && typeof obj.subkeys === 'object') {
    for (const [k, v] of Object.entries(obj.subkeys as Record<string, unknown>)) {
      const sanitized = sanitizeKeyNode(k, v)
      if (sanitized) {
        subkeys[k] = sanitized
      }
    }
  }

  return { name, values, subkeys }
}

function normalizeRegistry(raw: unknown): RegistryTree {
  const defaults = createDefaultRegistry()
  if (!raw || typeof raw !== 'object') return defaults

  const result: RegistryTree = {}
  for (const [hiveName, hiveRaw] of Object.entries(raw as Record<string, unknown>)) {
    const sanitized = sanitizeKeyNode(hiveName, hiveRaw)
    if (sanitized) {
      result[hiveName] = sanitized
    }
  }

  for (const [hiveName, hiveDefault] of Object.entries(defaults)) {
    if (!result[hiveName]) {
      result[hiveName] = structuredClone(hiveDefault)
    } else {
      mergeKeyDefaults(result[hiveName], hiveDefault)
    }
  }

  return result
}

function loadInitialRegistry(): RegistryTree {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return createDefaultRegistry()
    return normalizeRegistry(JSON.parse(raw))
  } catch {
    return createDefaultRegistry()
  }
}

const registryTree = reactive<RegistryTree>(loadInitialRegistry())

function persistRegistry() {
  if (isHydrating) return

  const snapshot = JSON.parse(JSON.stringify(registryTree)) as RegistryTree
  if (storageMode.value === 'disk') {
    saveQueue = saveQueue
      .then(async () => {
        await fetch(REGISTRY_API, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ registry: snapshot }),
        })
      })
      .catch(() => {
        // Ignore transient dev-server errors
      })
  } else {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot))
    } catch {
      // Ignore storage errors
    }
  }
}

watch(
  registryTree,
  () => {
    persistRegistry()
  },
  { deep: true },
)

export async function refreshRegistryFromDisk(): Promise<boolean> {
  try {
    await saveQueue
    const res = await fetch(REGISTRY_API, { cache: 'no-store' })
    if (!res.ok) return false

    const data = (await res.json()) as { ok?: boolean; registry?: unknown }
    if (!data.ok) return false

    storageMode.value = 'disk'
    if (data.registry) {
      const normalized = normalizeRegistry(data.registry)
      isHydrating = true
      for (const key of Object.keys(registryTree)) {
        delete registryTree[key]
      }
      for (const [key, node] of Object.entries(normalized)) {
        registryTree[key] = node
      }
      isHydrating = false
    } else {
      // First run: write initial default registry to vfs/registry.json
      persistRegistry()
    }
    return true
  } catch {
    return false
  }
}

void refreshRegistryFromDisk()

export function getRegKey(path: string[]): RegKeyNode | null {
  if (path.length === 0) return null
  const hiveName = path[0]
  if (!hiveName) return null
  let current: RegKeyNode | undefined = registryTree[hiveName]
  if (!current) return null

  for (let i = 1; i < path.length; i += 1) {
    const seg = path[i]
    if (!seg) return null
    current = current.subkeys[seg]
    if (!current) return null
  }
  return current
}

export function getRegValue(path: string[], valueName: string, fallback = ''): string {
  const key = getRegKey(path)
  return key?.values[valueName]?.data ?? fallback
}

export function setRegValue(path: string[], valueName: string, data: string): boolean {
  const key = getRegKey(path)
  const trimmedName = valueName.trim()
  if (!key || !trimmedName) return false

  key.values[trimmedName] = {
    type: 'REG_SZ',
    data,
  }
  return true
}

export function deleteRegValue(path: string[], valueName: string): boolean {
  const key = getRegKey(path)
  if (!key || !key.values[valueName]) return false
  delete key.values[valueName]
  return true
}

export function useRegistry() {
  return {
    registryTree,
    storageMode,
    getRegKey,
    getRegValue,
    setRegValue,
    deleteRegValue,
    refreshRegistryFromDisk,
  }
}
