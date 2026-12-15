import { mkdir, unlink, writeFile } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { extname, join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { RuntimeConfig } from '../config'
import { Track } from '../core/types'
import { download } from '../infra/network'
export function format(data: Buffer, url: string, type: string) {
  const head = data.subarray(0, 16).toString('latin1')
  if (/^\s*(?:<|[{[])/.test(head)) throw Error('媒体服务未返回音频')
  if (head.startsWith('fLaC')) return 'flac'
  if (head.startsWith('OggS')) return 'ogg'
  if (head.startsWith('RIFF') && head.slice(8, 12) === 'WAVE') return 'wav'
  if (head.slice(4, 8) === 'ftyp') return type.startsWith('video/') ? 'mp4' : 'm4a'
  if (head.startsWith('ID3') || (data[0] === 255 && (data[1] & 224) === 224)) return 'mp3'
  const ext = extname(new URL(url).pathname).slice(1).toLowerCase()
  if (/^(flac|ogg|wav|m4a|mp3|mp4)$/.test(ext)) return ext
  const mime = type.split(';')[0].toLowerCase()
  const byType: Record<string, string> = {
    'audio/mpeg': 'mp3',
    'audio/ogg': 'ogg',
    'audio/wav': 'wav',
    'audio/x-wav': 'wav',
    'audio/mp4': 'm4a',
    'audio/x-m4a': 'm4a',
    'video/mp4': 'mp4',
    'audio/flac': 'flac',
    'audio/x-flac': 'flac',
  }
  if (byType[mime]) return byType[mime]
  throw Error('无法确认媒体格式')
}
export function filename(c: RuntimeConfig['media'], t: Track, ext: string) {
  const now = new Date()
  const pad = (v: number) => String(v).padStart(2, '0')
  const time =
    now.getFullYear() +
    pad(now.getMonth() + 1) +
    pad(now.getDate()) +
    '-' +
    pad(now.getHours()) +
    pad(now.getMinutes()) +
    pad(now.getSeconds())
  const values: Record<string, unknown> = {
    name: t.name,
    artist: t.artist,
    id: t.id,
    quality: t.quality,
    platform: t.platform,
    time,
  }
  const name = c.useTemplate
    ? c.filenameTemplate.replace(/\$\{(\w+)\}/g, (_, k) => String(values[k] ?? ''))
    : randomUUID()
  const safe = name
    .replace(/[/\\]/g, () => c.slashReplacement)
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, '')
    .replace(/\s+/g, c.keepSpaces ? ' ' : '-')
    .trim()
    .slice(0, 76)
    .replace(/[. ]+$/, '')
  return (!safe || /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(safe) ? randomUUID() : safe) + '.' + ext
}
async function remove(path: string) {
  for (let i = 0; i < 4; i++) {
    try {
      await unlink(path)
      return
    } catch (e: any) {
      if (e.code === 'ENOENT') return
      await new Promise((r) => setTimeout(r, 300 * (i + 1)))
    }
  }
}
export async function media(
  t: Track,
  url: string,
  c: RuntimeConfig['media'],
  root: string,
  signal: AbortSignal,
) {
  const {
    data,
    headers,
    url: resolved,
  } = await download(
    { url: url.replace(/^http:/, 'https:'), headers: t.headers },
    c.maxMiB * 1048576,
    60000,
    t.hosts,
    signal,
    t.proxy,
  )
  if (!data.length) throw Error('空媒体')
  const ext = format(data, resolved, headers['content-type'] || '')
  const mime =
    ext === 'mp3' ? 'audio/mpeg' : ext === 'mp4' ? 'video/mp4' : ext === 'm4a' ? 'audio/mp4' : 'audio/' + ext
  const name = filename(c, t, ext)
  let path: string | undefined
  if (c.saveToDisk) {
    const dir = resolve(root, c.cacheDir || 'cache')
    if (c.createCacheDir) await mkdir(dir, { recursive: true })
    path = join(dir, name)
    try {
      await writeFile(path, data, { flag: 'wx', mode: 0o600 })
    } catch (e: any) {
      if (e.code !== 'EEXIST') throw e
      path = join(dir, randomUUID() + '-' + name)
      await writeFile(path, data, { flag: 'wx', mode: 0o600 })
    }
    if (c.cleanupAfterSec > 0) setTimeout(() => void remove(path!), c.cleanupAfterSec * 1000).unref()
  }
  const src =
    path && c.transfer === 'localPath'
      ? pathToFileURL(path).href
      : 'data:' + mime + ';base64,' + data.toString('base64')
  return { data, src, name, mime }
}
