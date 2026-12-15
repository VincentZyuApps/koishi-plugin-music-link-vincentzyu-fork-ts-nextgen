import { register, type Registry } from './common'

export function registerCommand6(registry: Registry) {
  const name = registry.cfg.commands.classic.name
  return register(registry, 'classic', '🎵 网易云音乐 · 输入歌名或歌曲 ID')?.example(name + ' 2608813264')
}
