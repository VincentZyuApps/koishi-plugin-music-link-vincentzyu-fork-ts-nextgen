import { labels } from '../config'
import { register, type Registry } from './common'

export function registerCommand9(registry: Registry) {
  const { name, platforms } = registry.cfg.commands.luoyue
  const sources = platforms.map((p) => labels[p]).join('、')
  return register(registry, 'luoyue', '🌙 落月点歌 · ' + sources)?.example(name + ' -s 晴天')
}
