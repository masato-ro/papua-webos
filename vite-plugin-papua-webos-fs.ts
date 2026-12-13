import fs from 'node:fs'
import type { IncomingMessage, ServerResponse } from 'node:http'
import path from 'node:path'
import type { Plugin } from 'vite'

interface DiskNode {
  id: string
  name: string
  type: 'folder' | 'file'
  system?: boolean
  children?: DiskNode[]
  content?: string
  updatedAt?: number
}

const INVALID_NAME_PATTERN = /[\\/:*?"<>|]/
const MAX_READABLE_FILE_BYTES = 1024 * 1024 // 1 MB

function ensureBaseDirs(driveRoot: string) {
  fs.mkdirSync(path.join(driveRoot, 'WINDOWS'), { recursive: true })
}

function isValidSegment(segment: string): boolean {
  const trimmed = segment.trim()
  return Boolean(trimmed) && trimmed !== '.' && trimmed !== '..' && !INVALID_NAME_PATTERN.test(trimmed)
}

function resolveSafePath(driveRoot: string, segments: string[]): string | null {
  if (!Array.isArray(segments) || segments.length === 0) return null
  if (segments[0]?.toLowerCase() !== 'c:') return null

  const relSegments: string[] = []
  for (let i = 1; i < segments.length; i += 1) {
    const seg = segments[i]
    if (typeof seg !== 'string' || !isValidSegment(seg)) {
      return null
    }
    relSegments.push(seg.trim())
  }

  const resolved = path.resolve(driveRoot, ...relSegments)
  if (resolved !== driveRoot && !resolved.startsWith(driveRoot + path.sep)) {
    return null
  }
  return resolved
}

function isProtectedSystemPath(driveRoot: string, targetPath: string): boolean {
  const rel = path.relative(driveRoot, targetPath)
  return rel === '' || rel.toLowerCase() === 'windows'
}

function readDiskTree(driveRoot: string, dirPath = driveRoot): DiskNode {
  const relDir = path.relative(driveRoot, dirPath)
  const isRoot = relDir === ''
  const entries = fs.readdirSync(dirPath, { withFileTypes: true })
  const children: DiskNode[] = []

  for (const entry of entries) {
    if (entry.name === '.DS_Store' || entry.name === '.gitkeep') continue

    const fullPath = path.join(dirPath, entry.name)
    const relPath = path.relative(driveRoot, fullPath).split(path.sep).join('/')

    if (entry.isDirectory()) {
      const node = readDiskTree(driveRoot, fullPath)
      if (relPath.toLowerCase() === 'windows') {
        node.id = 'folder-windows'
        node.name = 'WINDOWS'
        node.system = true
      }
      children.push(node)
    } else if (entry.isFile()) {
      const stat = fs.statSync(fullPath)
      const content =
        stat.size <= MAX_READABLE_FILE_BYTES ? fs.readFileSync(fullPath, 'utf-8') : ''
      children.push({
        id: `fs:${relPath}`,
        name: entry.name,
        type: 'file',
        content,
        updatedAt: stat.mtimeMs,
      })
    }
  }

  return {
    id: isRoot ? 'drive-c' : `fs:${relDir.split(path.sep).join('/')}`,
    name: isRoot ? 'C:' : path.basename(dirPath),
    type: 'folder',
    system: isRoot || relDir.toLowerCase() === 'windows',
    children,
  }
}

async function readJsonBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = []
  for await (const chunk of req) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk)
  }
  const text = Buffer.concat(chunks).toString('utf-8')
  if (!text) return {}
  return JSON.parse(text) as Record<string, unknown>
}

function sendJson(res: ServerResponse, statusCode: number, payload: unknown) {
  res.statusCode = statusCode
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.end(JSON.stringify(payload))
}

export function papuaWebosFsPlugin(): Plugin {
  return {
    name: 'papua-webos-fs',
    configureServer(server) {
      const vfsRoot = path.resolve(server.config.root, 'vfs')
      const driveRoot = path.resolve(vfsRoot, 'C')
      const registryFile = path.resolve(vfsRoot, 'registry.json')
      ensureBaseDirs(driveRoot)

      server.middlewares.use('/__papua_webos_fs', async (req, res, next) => {
        const urlPath = (req.url ?? '/').split('?')[0]

        try {
          if (req.method === 'GET' && urlPath === '/registry') {
            if (!fs.existsSync(registryFile)) {
              sendJson(res, 200, { ok: true, registry: null })
              return
            }
            const raw = fs.readFileSync(registryFile, 'utf-8')
            sendJson(res, 200, { ok: true, registry: JSON.parse(raw) as unknown })
            return
          }

          if (req.method === 'POST' && urlPath === '/registry') {
            const body = await readJsonBody(req)
            fs.mkdirSync(vfsRoot, { recursive: true })
            fs.writeFileSync(registryFile, JSON.stringify(body.registry ?? {}, null, 2), 'utf-8')
            sendJson(res, 200, { ok: true })
            return
          }

          if (req.method === 'GET' && urlPath === '/tree') {
            ensureBaseDirs(driveRoot)
            sendJson(res, 200, { ok: true, drive: readDiskTree(driveRoot) })
            return
          }

          if (req.method === 'POST' && urlPath === '/mkdir') {
            const body = await readJsonBody(req)
            const parentDir = resolveSafePath(driveRoot, body.path as string[])
            const name = typeof body.name === 'string' ? body.name.trim() : ''
            if (!parentDir || !isValidSegment(name)) {
              sendJson(res, 400, { ok: false, error: 'Invalid path or folder name' })
              return
            }

            const targetDir = path.join(parentDir, name)
            if (!targetDir.startsWith(driveRoot + path.sep)) {
              sendJson(res, 400, { ok: false, error: 'Invalid target path' })
              return
            }

            fs.mkdirSync(targetDir, { recursive: true })
            sendJson(res, 200, { ok: true, drive: readDiskTree(driveRoot) })
            return
          }

          if (req.method === 'POST' && urlPath === '/rename') {
            const body = await readJsonBody(req)
            const parentDir = resolveSafePath(driveRoot, body.path as string[])
            const oldName = typeof body.oldName === 'string' ? body.oldName.trim() : ''
            const newName = typeof body.newName === 'string' ? body.newName.trim() : ''
            if (!parentDir || !isValidSegment(oldName) || !isValidSegment(newName)) {
              sendJson(res, 400, { ok: false, error: 'Invalid path or name' })
              return
            }

            const oldPath = path.join(parentDir, oldName)
            const newPath = path.join(parentDir, newName)
            if (isProtectedSystemPath(driveRoot, oldPath)) {
              sendJson(res, 403, { ok: false, error: 'Cannot rename system folder' })
              return
            }
            if (!fs.existsSync(oldPath)) {
              sendJson(res, 404, { ok: false, error: 'Source not found' })
              return
            }
            if (oldName.toLowerCase() !== newName.toLowerCase() && fs.existsSync(newPath)) {
              sendJson(res, 409, { ok: false, error: 'Target already exists' })
              return
            }

            fs.renameSync(oldPath, newPath)
            sendJson(res, 200, { ok: true, drive: readDiskTree(driveRoot) })
            return
          }

          if (req.method === 'POST' && urlPath === '/delete') {
            const body = await readJsonBody(req)
            const parentDir = resolveSafePath(driveRoot, body.path as string[])
            const name = typeof body.name === 'string' ? body.name.trim() : ''
            if (!parentDir || !isValidSegment(name)) {
              sendJson(res, 400, { ok: false, error: 'Invalid path or name' })
              return
            }

            const targetPath = path.join(parentDir, name)
            if (isProtectedSystemPath(driveRoot, targetPath)) {
              sendJson(res, 403, { ok: false, error: 'Cannot delete system folder' })
              return
            }
            if (fs.existsSync(targetPath)) {
              fs.rmSync(targetPath, { recursive: true, force: true })
            }

            sendJson(res, 200, { ok: true, drive: readDiskTree(driveRoot) })
            return
          }

          if (req.method === 'POST' && urlPath === '/write-file') {
            const body = await readJsonBody(req)
            const parentDir = resolveSafePath(driveRoot, body.path as string[])
            const name = typeof body.name === 'string' ? body.name.trim() : ''
            const content = typeof body.content === 'string' ? body.content : ''
            if (!parentDir || !isValidSegment(name)) {
              sendJson(res, 400, { ok: false, error: 'Invalid path or file name' })
              return
            }

            const targetPath = path.join(parentDir, name)
            fs.mkdirSync(parentDir, { recursive: true })
            fs.writeFileSync(targetPath, content, 'utf-8')
            sendJson(res, 200, { ok: true, drive: readDiskTree(driveRoot) })
            return
          }

          next()
        } catch (error) {
          sendJson(res, 500, {
            ok: false,
            error: error instanceof Error ? error.message : 'Filesystem error',
          })
        }
      })
    },
  }
}
