import { register, type Registry } from './common'

export function registerCommand10(registry: Registry, platform: string) {
  const name = registry.cfg.commands.lua.name
  return register(registry, 'lua', '🧩 使用已启用的 Lua 平台扩展搜索歌曲')
    ?.option('platform', '-p, --platform <platform:string> 指定已启用的平台')
    .example(name + ' -p ' + platform + ' 晴天')
}
