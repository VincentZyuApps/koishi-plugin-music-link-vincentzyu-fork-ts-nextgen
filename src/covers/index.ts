import { download, matches, remote } from '../infra/network'
import type { Track } from '../core/types'
import type { RuntimeConfig } from '../config'

const musicHosts = [
  '*.music.126.net',
  '*.music.163.com',
  'music.163.com',
  '*.kugou.com',
  '*.kugoucdn.com',
  '*.qpic.cn',
  '*.gtimg.cn',
  '*.qq.com',
  '*.hdslb.com',
  '*.ytimg.com',
  '*.scdn.co',
  '*.spotifycdn.com',
  '*.googleusercontent.com',
]
export function imageUrl(t: Track, extra: string[] = [], size?: number) {
  try {
    const hosts = t.hosts || musicHosts.concat(extra)
    const url = remote(t.pic.replace(/^http:/, 'https:'), hosts)
    const rule = t.rules?.find((r) => matches(url.hostname, [r.host]))
    const resize = rule?.artworkResize
    const headers = rule?.headers || {}
    if (size && resize)
      url.searchParams.set(resize.parameter, resize.value.replaceAll('{size}', String(size)))
    const urls = [url.href]
    for (const host of rule?.fallbackHosts?.slice(0, 3) || []) {
      if (!matches(host, hosts)) continue
      const fallback = new URL(url)
      fallback.hostname = host
      urls.push(fallback.href)
    }
    const privateUrl =
      Object.keys(headers).some((k) => !/^referer$|^user-agent$/i.test(k)) ||
      [...url.searchParams.keys()].some((k) => /auth|signature|token|credential|cookie|^sign$/i.test(k))
    return { urls, headers, hosts, publicUrl: privateUrl ? undefined : url.href }
  } catch {
    return
  }
}
export class Covers {
  private cache = new Map<string, { value?: string; until: number; size: number }>()
  private used = 0
  private controller = new AbortController()
  close() {
    this.controller.abort()
    this.cache.clear()
    this.used = 0
  }
  private async load(t: Track, c: RuntimeConfig['list']['cover'], size: number, signal: AbortSignal) {
    const source = imageUrl(t, c.hosts, size)
    if (!source) return
    const key = JSON.stringify([source.urls, source.headers, size, t.revision])
    const old = this.cache.get(key)
    if (old && old.until > Date.now()) return old.value
    let value: string | undefined
    const deadline = AbortSignal.any([signal, AbortSignal.timeout(1500)])
    for (const url of source.urls) {
      if (deadline.aborted) break
      try {
        const { data } = await download(
          { url, headers: source.headers },
          2097152,
          1500,
          source.hosts,
          deadline,
          t.proxy,
        )
        const sharp = (await import('sharp')).default
        if (!(
          (data[0] === 255 && data[1] === 216) ||
          data.subarray(1, 4).toString() === 'PNG' ||
          data.subarray(8, 12).toString() === 'WEBP'
        ))
          continue
        const bytes = await sharp(data, { limitInputPixels: 16000000 })
          .rotate()
          .resize(size, size, { fit: 'cover' })
          .jpeg({ quality: 84 })
          .toBuffer()
        value = 'data:image/jpeg;base64,' + bytes.toString('base64')
        break
      } catch {
        /* 尝试下一个获准的图片主机 */
      }
    }
    if (signal.aborted) return
    const cost = key.length + (value?.length || 0)
    this.used += cost - (this.cache.get(key)?.size || 0)
    this.cache.set(key, { value, until: Date.now() + (value ? 300000 : 12000), size: cost })
    while (this.used > 16777216 || this.cache.size > 512) {
      const [id, first] = this.cache.entries().next().value!
      this.cache.delete(id)
      this.used -= first.size
    }
    return value
  }
  async prepare(
    rows: Track[],
    modes: string[],
    list: RuntimeConfig['list'],
    fill?: (ts: Track[]) => Promise<void>,
  ) {
    const c = list.cover
    const active = modes.filter((m) => c.enabled && c.modes.includes(m))
    if (!active.length) return
    const md = list.markdown
    const images = active.filter((m) => !m.startsWith('markdown') && m !== 'text')
    const visible = rows.slice(
      0,
      images.length
        ? rows.length
        : Math.max(
            active.includes('markdown_table') ? md.tableLimit : 0,
            active.includes('markdown_style') ? md.styleLimit : 0,
          ),
    )
    const signal = AbortSignal.any([this.controller.signal, AbortSignal.timeout(4000)])
    const deadline = new Promise<void>((resolve) =>
      signal.addEventListener('abort', () => resolve(), { once: true }),
    )
    if (fill) await Promise.race([fill(visible).catch(() => {}), deadline])
    const size = Math.min(
      320,
      Math.ceil(
        c.sizePx *
          Math.max(
            1,
            ...images.map((m) => (m === 'canvas' ? list.canvas.scale : m === 'svg' ? list.svg.scale : 2)),
          ),
      ),
    )
    const groups = new Map<string, Track[]>()
    for (const row of visible) {
      row.publicCover = imageUrl(row, c.hosts, Math.max(md.tableCoverPx, md.styleCoverPx))?.publicUrl
      if (!images.length || !row.pic || row.thumbnail) continue
      const key = JSON.stringify([row.pic, row.rules, row.revision, row.hosts])
      if (!groups.has(key)) groups.set(key, [])
      groups.get(key)!.push(row)
    }
    const queue = groups.values()
    const consume = async () => {
      for (const group of queue) {
        if (signal.aborted) break
        const data = await this.load(group[0], c, size, signal)
        for (const song of group) song.thumbnail = data
      }
    }
    await Promise.race([Promise.all(Array.from({ length: 6 }, consume)), deadline])
  }
}
