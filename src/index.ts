import { Context } from 'koishi'
import { join } from 'node:path'
import { Config, normalize } from './config'
import { registerCommands } from './commands'
import { Manager } from './lua/manager'
import { mount } from './console'
import { assets } from './infra/assets'
import { sha } from './infra/network'

export { Config, normalize }
export { usage } from './usage'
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
const roots = new Set<string>()
export async function apply(ctx: Context, config: Config) {
  const cfg = normalize(config)
  if (
    ['commands', 'interaction', 'list', 'lua', 'output', 'media', 'onebot', 'assets', 'logging'].some((key) =>
      Object.hasOwn(config, key),
    )
  )
    ctx.logger(name).warn('检测到旧版嵌套配置，请参考 README 的 alpha.2 字段对照表重新设置。旧字段不会生效。')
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
  const syncCommands = registerCommands(ctx, manager)
  await manager.start(syncCommands).catch(() => ctx.logger(name).warn('无法恢复扩展记录，请检查数据目录'))
  if (controller.signal.aborted) return
  ctx.inject(['console'], (scope) => mount(scope, id, manager))
  ctx.setInterval(() => void manager.update(), 6 * 3600000)
  void assets(ctx, cfg, controller.signal).catch(() =>
    ctx.logger(name).warn('可选资源加载失败，使用系统字体'),
  )
}
