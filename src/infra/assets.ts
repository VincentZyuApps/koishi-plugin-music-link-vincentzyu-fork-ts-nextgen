import { mkdir, readFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { Context } from 'koishi'
import type { RuntimeConfig } from '../config'
import { atomic, download, sha } from './network'
const files = [
  [
    'LXGWWenKaiMono-Regular.ttf',
    24755236,
    'ee9faa6479c5b2434f9bceca8e2e7b643f699f4f3d067aac9609261e07c6be61',
  ],
  [
    'SourceHanSerifSC-Medium.otf',
    24805580,
    '1d4dc4b757c07034e2412d6edf48f54f94ec7172d4deb3b90a3e4fc9dcb94f5d',
  ],
  ['mahiro_mihari.png', 2010978, '846efc02fccf6ad73077b7e4f2a879f70dae0db9513b5893d5e982f76f17ac83'],
  ['pixai_koishi.png', 450187, '8b02b8efe6acbf935ea1c90e5bc00cd76592cef931af0cde4db03db4dc9ef380'],
] as const
export async function assets(ctx: Context, c: RuntimeConfig, signal: AbortSignal) {
  const dir = resolve(ctx.baseDir, c.assets.directory || 'data/assets/music-link-vincentzyu-fork-ts-nextgen')
  const ready: string[] = []
  for (const [name, size, digest] of files) {
    if (signal.aborted) return
    const path = join(dir, name)
    const current = await readFile(path).catch(() => null)
    if (current?.length === size && sha(current) === digest) {
      ready.push(path)
      continue
    }
    if (!c.assets.download) continue
    for (const host of ['gitee.com/vincent-zyu', 'github.com/VincentZyuApps']) {
      if (signal.aborted) return
      try {
        const url =
          'https://' + host + '/koishi-plugin-music-link-vincentzyu-fork/releases/download/assets/' + name
        const { data } = await download({ url }, size, 60000, undefined, signal)
        if (data.length !== size || sha(data) !== digest) continue
        await mkdir(dir, { recursive: true })
        await atomic(path, data)
        ready.push(path)
        break
      } catch {
        /* 尝试备用镜像 */
      }
    }
  }
  if (signal.aborted) return
  const fonts = ready.filter((s) => /\.[ot]tf$/.test(s))
  const list = c.list
  for (const g of [list.canvas, list.svg]) if (!g.font.files.length) g.font.files = fonts
  list.puppeteer.fontPath ||= fonts.find((f) => f.endsWith('SourceHanSerifSC-Medium.otf')) || fonts[0] || ''
  list.puppeteer.backgroundPath ||= ready.find((x) => x.endsWith('pixai_koishi.png')) || ''
  const summary =
    '资源 ' +
    ready.length +
    '/4 · 歌单 ' +
    (list.modes
      .filter((m) => m.enabled)
      .map((m) => m.mode)
      .join(' → ') || 'SVG')
  ctx.logger('music-link').info(summary)
  ;(ctx as any).notifier?.create({ type: 'primary', content: summary })
}
