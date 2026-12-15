import { readFile } from 'node:fs/promises'
import { RuntimeConfig, labels, styles } from '../config'
import { duration, Track, version, Options } from '../core/types'
import { escape } from './layout'
async function data(path: string, mime: string) {
  return path
    ? readFile(path)
        .then((b) => 'data:' + mime + ';base64,' + b.toString('base64'))
        .catch(() => '')
    : ''
}
export async function puppeteer(
  service: any,
  rows: Track[],
  cfg: RuntimeConfig['list'],
  options: Options,
  dark?: boolean,
) {
  const g = cfg.puppeteer
  const style = options.style ? options.style - 1 : styles.indexOf(g.style)
  const night = dark ?? g.dark
  const cover = cfg.cover.enabled && cfg.cover.modes.includes('puppeteer')
  const [font, bg] = await Promise.all([
    data(g.fontPath, 'font/ttf'),
    data(style === 1 ? g.backgroundPath : '', 'image/png'),
  ])
  const sep = g.useSeparator ? escape(cfg.text.separator.replaceAll('${tab}', '   ')) : ' · '
  const html = `<!doctype html><meta charset=utf-8><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; font-src data:; style-src 'unsafe-inline'">
  <style>
  ${font ? `@font-face{font-family:localfont;src:url('${font}')}` : ''}
  *{box-sizing:border-box}body{margin:0;background:${night ? '#101522' : '#f3f4fb'} url('${bg}') center/cover;color:${night ? 'white' : '#191a23'};font:16px localfont,${style === 1 ? 'serif' : 'sans-serif'}}
  main{padding:28px;background:${night ? '#101522d9' : '#ffffffdf'}}header{font-size:22px;font-weight:bold;margin-bottom:18px}
  section{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
  article{display:flex;align-items:center;gap:10px;padding:10px;border-bottom:1px solid #8884;background:${style === 2 ? '#8574d61c' : 'transparent'};border-radius:${style === 2 ? 12 : 0}px}
  img,i{width:${cfg.cover.sizePx}px;height:${cfg.cover.sizePx}px;border-radius:6px;object-fit:cover;background:#85859425;text-align:center;line-height:${cfg.cover.sizePx}px}
  div{flex:1;min-width:0}b,small{display:block;white-space:pre;overflow:hidden;text-overflow:ellipsis}small,footer{opacity:.72;font-size:13px;margin-top:6px}em{font:13px sans-serif;color:${style === 0 ? 'inherit' : night ? '#bcacff' : '#61549a'}}
  </style><main><header>音乐搜索　/　${rows.length} 首</header><section>${rows
    .map(
      (t) =>
        `<article><em>${t.ordinal}</em>${cover ? (t.thumbnail ? `<img src="${t.thumbnail}">` : '<i>♪</i>') : ''}
    <div><b>${escape(t.name)}</b><small>${escape(t.artist)}${sep}${escape(t.album)}</small></div>
    <em>${labels[t.platform] || escape(t.platform)}<br>${duration(t.duration)}</em></article>`,
    )
    .join('')}</section>
    ${g.showVersion ? '<footer>Music Link · ' + version + ' · ' + new Date().toLocaleString('zh-CN') + '</footer>' : ''}</main>`
  const page = await service.page()
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    return await Promise.race([
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(Error('截图超时')), 12000)
      }),
      (async () => {
        await page.setViewport({ width: 900, height: 100, deviceScaleFactor: 1.5 })
        await page.setContent(html, { waitUntil: 'load' })
        await page.evaluate(
          'Promise.all([document.fonts.ready,...Array.from(document.images,i=>i.decode().catch(()=>{}))])',
        )
        return Buffer.from(
          await page.screenshot({
            fullPage: true,
            type: g.format,
            ...(g.format === 'png' ? {} : { quality: g.quality }),
          }),
        )
      })(),
    ])
  } finally {
    clearTimeout(timer)
    await page.close().catch(() => {})
  }
}
