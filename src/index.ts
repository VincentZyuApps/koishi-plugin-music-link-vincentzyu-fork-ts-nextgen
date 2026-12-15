import { Command, Context } from 'koishi'
import { join } from 'node:path'
import { Config, Entry } from './config'
import { cards } from './commands/onebot-music-card-middleware'
import { player } from './core/play'
import { version } from './core/types'
import { Manager } from './lua/manager'
import { mount } from './console'
import { assets } from './infra/assets'
import { sha, proxyUrl } from './infra/network'

export { Config }
export const name = 'music-link-vincentzyu-fork-ts-nextgen'
export const reusable = true
export const inject = {
  http: { required: true },
  i18n: { required: true },
  console: { required: false },
  puppeteer: { required: false },
  notifier: { required: false },
  loader: { required: false },
}
export const usage = `## Music Link ${version}
使用 \u0060-t\u0060 查看离线样例，\u0060-n 2\u0060 直接选第二首。超出设置时长的歌曲会停止发送。
[管理 Lua 平台扩展](/music-link/lua) · 新装没有扩展，管理页需要启用 console 与 auth，并以 4 级管理员登录。

落月音质从低到高，网易云 1–9（5 无损），QQ 4 / 8 / 10 / 11 / 12 / 14（10 无损），酷狗 128 / 320 / flac / high。
文件和语音发送取决于适配器，部分语音需要转码服务。使用有权访问和分享的音源。`
const roots = new Set<string>()
export async function apply(ctx: Context, config: Config) {
  const cfg = structuredClone(config)
  cfg.lua.proxy = proxyUrl(cfg.lua.proxy)
  cfg.interaction.exitWords = [...new Set(cfg.interaction.exitWords.map((s) => s.trim()).filter(Boolean))]
  const id = cfg.instance.trim() || (ctx as any).loader?.paths(ctx.scope)?.[0] || 'default'
  if (!/^[\w.\-:\u4e00-\u9fa5]{1,80}$/.test(id))
    throw Error('实例标识仅支持中文、字母、数字、点、短横线、冒号和下划线')
  const dir = join(ctx.baseDir, 'data', name, sha(id).slice(0, 20))
  if (roots.has(dir)) throw Error('实例标识冲突，请设置不同的实例标识')
  roots.add(dir)
  const controller = new AbortController()
  const manager = new Manager(dir, cfg)
  ctx.on('dispose', () => {
    controller.abort()
    manager.close()
    roots.delete(dir)
  })
  const play = player(ctx, cfg, manager)
  const names = new Set<string>()
  for (const c of Object.values(cfg.commands)) {
    if (!c.enabled) continue
    const key = c.name.trim().toLowerCase()
    if (!key || /\s/.test(key) || names.has(key)) throw Error('点歌指令名称为空、含空格或重复')
    names.add(key)
  }
  if (cfg.commands.luoyue.enabled && !cfg.commands.luoyue.platforms.length)
    throw Error('落月至少选择一个平台')
  function register(entry: Entry) {
    const c = cfg.commands[entry]
    if (!c.enabled) return
    const key = c.name.trim()
    if (ctx.$commander.get(key.toLowerCase())) {
      ctx.logger(name).warn('指令 %s 已存在，请为此实例更改指令名', key)
      return
    }
    const description =
      key +
      ' · 输入关键词或歌曲 ID，' +
      (c.maxDurationSec ? '超过 ' + c.maxDurationSec + ' 秒时停止发送' : '时长不限')
    ctx.i18n.define('zh-CN', { commands: { [key]: { description } } })
    const command = ctx
      .command(key + ' [keyword:text]', description)
      .example(key + ' -n 2 晴天')
      .option('n', '-n, --number <index:number> 指定序号')
      .option('skip', '-s, --skip 跳过选歌')
      .option('style', '-i, --image_style <style:number> 截图样式 1 至 3')
      .option('mode', '-m, --mode <mode:string> light / dark / 白天 / 黑夜')
      .option('test', '-t, --test 离线预览')
    if (entry === 'lua') command.option('platform', '-p, --platform <platform:string> 指定平台')
    return command.action(({ session, options }, keyword) =>
      session ? play(session, entry, keyword || '', options) : undefined,
    )
  }
  register('classic')
  register('luoyue')
  cards(ctx, cfg.onebot, play)
  let dynamic: Command | undefined
  await manager
    .start(() => {
      if (manager.platforms.length) dynamic ||= register('lua')
      else if (dynamic) {
        dynamic.dispose()
        dynamic = undefined
      }
    })
    .catch(() => ctx.logger(name).warn('无法恢复扩展记录，请检查数据目录'))
  if (controller.signal.aborted) return
  ctx.inject(['console'], (scope) => mount(scope, id, manager))
  ctx.setInterval(() => void manager.update(), 6 * 3600000)
  void assets(ctx, cfg, controller.signal).catch(() =>
    ctx.logger(name).warn('可选资源加载失败，使用系统字体'),
  )
}
