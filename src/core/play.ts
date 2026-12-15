import { Context, Session, h } from 'koishi'
import { join } from 'node:path'
import { Covers } from '../covers'
import { Entry, Platform, RuntimeConfig } from '../config'
import { Manager } from '../lua/manager'
import { demo } from '../demo'
import { classic } from '../providers/classic'
import { luoyue } from '../providers/luoyue'
import { lua } from '../providers/lua'
import { deliver } from '../delivery/send'
import { render } from '../render'
import { Selections } from './selection'
import { checkLength, normalize, Notice, Options, Track } from './types'
import { atomic } from '../infra/network'
import { mkdir } from 'node:fs/promises'

export function choice(entry: Entry, options: Options, skip: boolean) {
  if (options.n !== undefined && (!Number.isInteger(options.n) || options.n < 1))
    throw new Notice('请指定正整数序号。')
  const first = skip || options.skip
  return entry === 'classic' && first ? 1 : (options.n ?? (first ? 1 : undefined))
}
export function player(ctx: Context, cfg: RuntimeConfig, manager: Manager) {
  const cloud = classic(ctx, cfg.commands.classic)
  const moon = luoyue(ctx, cfg.commands.luoyue)
  const extensions = lua(manager)
  const cache = new Covers(),
    selections = new Selections()
  const logger = ctx.logger('music-link')
  ctx.on('dispose', () => {
    selections.close()
    cache.close()
  })
  return async (s: Session, entry: Entry, input: string, options: Options = {}) => {
    const selection = selections.begin(s, cfg)
    const c = cfg.commands[entry]
    const reply = async (message: string) => {
      if (selection.active())
        await s.send([
          ...(cfg.interaction.quote && s.messageId ? [h.quote(s.messageId)] : []),
          h.text(message),
        ])
    }
    try {
      const keyword = input?.trim()
      if (!c.enabled) throw new Notice('该点歌入口已停用。')
      if (!keyword && !options.test) throw new Notice('例如 ' + c.name + ' 晴天，或使用 -t 预览。')
      if (options.style !== undefined && ![1, 2, 3].includes(options.style))
        throw new Notice('样式请选择 1、2 或 3。')
      if (options.mode && !['light', 'dark', '白天', '黑夜'].includes(options.mode))
        throw new Notice('模式请选择 light / dark / 白天 / 黑夜。')
      if (options.platform && entry === 'lua' && !manager.platforms.includes(options.platform))
        throw new Notice('未启用该平台。')
      const platforms =
        entry === 'classic'
          ? ['netease']
          : entry === 'luoyue'
            ? [...new Set(cfg.commands.luoyue.platforms)]
            : options.platform
              ? [options.platform]
              : manager.platforms
      if (!platforms.length) throw new Notice('请先启用音乐平台。')
      if (options.test) {
        await render(
          ctx,
          cfg,
          cache,
          s,
          await demo(entry, platforms),
          options,
          undefined,
          selection.active,
          () => {},
        )
        return
      }
      const direct =
        /^\d+$/.test(keyword) &&
        options.n === undefined &&
        (entry !== 'lua' || options.platform === 'netease')
      let selected: Track
      if (direct) {
        if (entry === 'luoyue' && (platforms.length !== 1 || platforms[0] === 'kugou'))
          throw new Notice('聚合和酷狗请先用关键词搜索，数字歌名可加 -n 1。')
        selected =
          entry === 'lua'
            ? await extensions.song(platforms[0], keyword)
            : normalize(entry, platforms[0], { id: keyword })
      } else {
        let number = choice(entry, options, cfg.interaction.skipSelection)
        const rows =
          entry === 'classic'
            ? await cloud.search(keyword)
            : entry === 'luoyue'
              ? await moon.search(keyword)
              : await extensions.search(keyword, c.searchLimit, options.platform)
        if (!selection.active()) return
        if (!rows.length) throw new Notice('没有找到匹配的歌曲。')
        if (cfg.logging.verbose) logger.info('入口 %s · %d 首候选', entry, rows.length)
        if (cfg.logging.saveLastList) {
          const dir = join(manager.dir, 'log')
          await mkdir(dir, { recursive: true })
            .then(() =>
              atomic(
                join(dir, 'songlist-latest.json'),
                JSON.stringify(
                  rows.map(({ id, name, artist, platform, ordinal, duration }) => ({
                    id,
                    name,
                    artist,
                    platform,
                    ordinal,
                    duration,
                  })),
                  null,
                  2,
                ),
              ),
            )
            .catch(() => logger.warn('无法保存最近歌单'))
        }
        if (!number) {
          if (!selection.active()) return
          await render(
            ctx,
            cfg,
            cache,
            s,
            rows,
            options,
            entry === 'classic' ? cloud.covers : undefined,
            selection.waiting,
            selection.shown,
          )
          number = await selection.result
          if (number === -2) return
          if (number === -1) throw new Notice('选歌已超时。')
          if (!number) throw new Notice('已退出选歌。')
        }
        selected = rows[number - 1]
        if (!selected) throw new Notice('序号超出范围，请选择 1 到 ' + rows.length + '。')
      }
      if (!selection.active()) return
      checkLength(selected, c.maxDurationSec)
      const fields = c.output.fields.filter((f) => f.enabled)
      const wantLyrics = fields.some((f) => f.key === 'lrc')
      let song: Track
      if (entry === 'classic')
        song = await cloud.resolve(selected.id, wantLyrics, direct ? undefined : selected)
      else if (entry === 'luoyue') {
        song = await moon.resolve(selected)
        checkLength(song, c.maxDurationSec)
        if (wantLyrics) song.lrc = await moon.lyrics(song)
        const goal = cfg.commands.luoyue.quality[song.platform as Platform]
        if (song.url && song.requested !== goal) await reply('当前使用较低音质 · ' + song.requested)
      } else {
        song = await extensions.resolve(
          selected,
          fields.some((f) => f.key === 'url' && ['audio', 'file', 'video'].includes(f.type)),
          wantLyrics,
        )
      }
      checkLength(song, c.maxDurationSec)
      if (selection.active())
        await deliver(s, cfg, manager.dir, song, selection.signal, (t) => moon.resolve(t, true))
    } catch (e) {
      if (!selection.active()) return
      if (!(e instanceof Notice))
        logger.warn('%s 点歌失败 · %s', entry, e instanceof Error ? e.name : 'Unknown')
      await reply(e instanceof Notice ? e.message : '点歌暂不可用，请检查音源或稍后重试。').catch(() => {})
    } finally {
      selection.finish()
    }
  }
}
