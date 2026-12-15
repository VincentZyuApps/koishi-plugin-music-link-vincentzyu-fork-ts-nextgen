import { Context, h, Session } from 'koishi'
import { RuntimeConfig } from '../config'
import { Track, Options, Notice } from '../core/types'
import { Covers } from '../covers'
import { native } from '../delivery/qq'
import { markdown, text } from './markdown'
import { canvas } from './canvas'
import { svg } from './svg'
import { layout } from './layout'
import { puppeteer } from './pptr'

export async function render(
  ctx: Context,
  cfg: RuntimeConfig,
  cache: Covers,
  s: Session,
  rows: Track[],
  options: Options,
  fill: ((rows: Track[]) => Promise<void>) | undefined,
  active: () => boolean,
  shown: () => void,
) {
  const { list, interaction: i } = cfg
  const modes = [...new Set(list.modes.filter((r) => r.enabled).map((r) => r.mode))]
  if (!modes.length) modes.push('svg')
  const service = (ctx as any).puppeteer
  const available = modes.filter((m) =>
    m === 'puppeteer' ? !!service : !m.startsWith('markdown') || s.platform === 'qq',
  )
  const dark = options.mode ? ['dark', '黑夜'].includes(options.mode) : undefined
  const quote = () => (i.quote && s.messageId ? [h.quote(s.messageId)] : [])
  const prompt = options.test
    ? []
    : [
        h.text(`\n请在 ${i.timeoutSec} 秒内回复序号，例如 `),
        i.mentionBot && s.platform !== 'qq' ? h.at(s.selfId) : h.text('@机器人'),
        h.text(' 1' + (i.showExitHint && i.exitWords.length ? '　退出 · ' + i.exitWords.join(' / ') : '')),
      ]
  let successes = 0
  async function run(mode: string) {
    if (!active()) return
    try {
      const start = Date.now()
      if (mode.startsWith('markdown')) {
        const send = (hide: boolean) =>
          native(s, {
            msg_type: 2,
            markdown: { content: markdown(rows, cfg, mode === 'markdown_table', options.test, hide) },
          })
        await send(false).catch((err) => {
          if (active() && list.cover.enabled && list.cover.modes.includes(mode)) return send(true)
          throw err
        })
      } else {
        const body: h[] = []
        if (mode === 'text') body.push(h.text(text(rows, cfg)))
        else {
          const kind = mode as 'svg' | 'canvas' | 'puppeteer'
          const bytes =
            kind === 'puppeteer'
              ? await puppeteer(service, rows, list, options, dark)
              : await (kind === 'svg' ? svg : canvas)(layout(rows, list, kind, dark))
          const format = kind === 'puppeteer' ? list.puppeteer.format : 'png'
          body.push(h.image(bytes, 'image/' + format))
          if (list[kind].showTiming) body.push(h.text(`\n${kind} · ${format} · ${Date.now() - start} ms`))
        }
        if (!active()) return
        if (!(await s.send([...quote(), ...body, ...prompt]))?.length) throw Error('空发送结果')
      }
      if (++successes === 1 && active()) shown()
    } catch {
      ctx.logger('music-link').warn('歌单模式 %s 发送失败', mode)
    }
  }
  const pending =
    i.showGeneratingHint && !options.test
      ? await s.send([...quote(), h.text('正在生成歌单…')]).catch(() => [])
      : []
  try {
    if (!options.test) await cache.prepare(rows, available, list, fill)
    if (list.execution === 'parallel') await Promise.all(available.map(run))
    else for (const mode of available) await run(mode)
    if (!successes && !available.includes('text')) await run('text')
    if (!successes && active()) throw new Notice('歌单发送失败，请检查适配器和渲染配置。')
  } finally {
    for (const id of pending || []) await s.bot.deleteMessage(s.channelId!, id).catch(() => {})
  }
}
