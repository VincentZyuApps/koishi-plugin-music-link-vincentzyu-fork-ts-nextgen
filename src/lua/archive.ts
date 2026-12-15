import { fromBuffer, Entry } from 'yauzl'
import { sha } from '../infra/network'

export const supported = new Map([
  ['lazer.netease', 'netease'],
  ['lazer.kugou', 'kugou'],
  ['community.bilibili.music', 'bilibili'],
  ['community.spotube.music', 'spotube'],
  ['lazer.youtube', 'youtube'],
])
export const zipLimit = 6 * 1024 * 1024
export interface Manifest {
  id: string
  name: string
  author: string
  version: string
  provider: string
  entry: string
  apiVersion: number
  permissions: { network: string[]; storage?: boolean }
}
export interface Archive {
  manifest: Manifest
  hash: string
  files: Record<string, string>
}
export function validate(m: Manifest) {
  if (
    !m ||
    !supported.has(m.id) ||
    m.provider !== supported.get(m.id) ||
    m.apiVersion !== 1 ||
    !/^\d+\.\d+\.\d+([+-][\w.-]+)?$/.test(m.version) ||
    typeof m.name !== 'string' ||
    !Array.isArray(m.permissions?.network) ||
    m.permissions.network.length > 100 ||
    m.permissions.network.some((s) => typeof s !== 'string' || !/^(\*\.)?[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(s))
  ) {
    throw Error('不支持的扩展标识、版本、平台或权限')
  }
  return m
}
export async function unpack(bytes: Buffer, expected?: string): Promise<Archive> {
  if (!bytes.length || bytes.length > zipLimit) throw Error('ZIP 体积超出限制')
  const hash = sha(bytes)
  if (expected && hash !== expected) throw Error('ZIP 摘要与预期不符')
  const files: Record<string, string> = Object.create(null)
  const seen = new Set<string>()
  let total = 0
  await new Promise<void>((resolve, reject) =>
    fromBuffer(bytes, { lazyEntries: true, strictFileNames: false }, (err, zip) => {
      if (err || !zip) return reject(Error('ZIP 格式无效'))
      function fail() {
        zip.close()
        reject(Error('ZIP 路径、大小或压缩方式无效'))
      }
      if (zip.entryCount > 256) return fail()
      zip.on('error', fail)
      zip.on('end', resolve)
      zip.on('entry', (entry: Entry) => {
        const path = entry.fileName.replace(/\\/g, '/').normalize()
        const key = path.toLowerCase()
        if (
          entry.isEncrypted() ||
          ((entry.externalFileAttributes >>> 16) & 0xf000) === 0xa000 ||
          path.length > 200 ||
          /[:\x00-\x1f]/.test(path) ||
          seen.has(key) ||
          path
            .replace(/\/$/, '')
            .split('/')
            .some((p) => !p || p === '.' || p === '..') ||
          (total += entry.uncompressedSize) > 16 * 1024 * 1024
        )
          return fail()
        seen.add(key)
        if (!path.endsWith('.lua') && path !== 'manifest.json') return zip.readEntry()
        if (entry.uncompressedSize > 2 * 1024 * 1024) return fail()
        zip.openReadStream(entry, (err, stream) => {
          if (err || !stream) return fail()
          const chunks: Buffer[] = []
          stream.on('error', fail)
          stream.on('data', (chunk) => chunks.push(chunk))
          stream.on('end', () => {
            files[path] = Buffer.concat(chunks)
              .toString('utf8')
              .replace(/^\uFEFF/, '')
            zip.readEntry()
          })
        })
      })
      zip.readEntry()
    }),
  )
  const manifest = validate(JSON.parse(files['manifest.json'] || 'null'))
  if (manifest.entry !== 'main.lua' || !files[manifest.entry]) throw Error('找不到 main.lua')
  return { manifest, hash, files }
}
