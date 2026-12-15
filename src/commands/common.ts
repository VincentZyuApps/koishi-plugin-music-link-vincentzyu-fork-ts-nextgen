import { Context } from 'koishi'
import type { Entry, RuntimeConfig } from '../config'
import type { player } from '../core/play'

export interface Registry {
  ctx: Context
  cfg: RuntimeConfig
  play: ReturnType<typeof player>
}

export function register({ ctx, cfg, play }: Registry, entry: Entry, summary: string) {
  const { enabled, name, maxDurationSec } = cfg.commands[entry]
  if (!enabled) return
  if (ctx.$commander.get(name.toLowerCase())) {
    ctx.logger('music-link').warn('指令 %s 已存在，请为此实例更改指令名', name)
    return
  }
  const description = summary + ' · ' + (maxDurationSec ? '最长 ' + maxDurationSec + ' 秒' : '时长不限')
  return ctx
    .command(name + ' [keyword:text]', description)
    .example(name + ' -n 2 晴天')
    .example(name + ' -t')
    .option('n', '-n, --number <index:number> 指定序号')
    .option('skip', '-s, --skip 跳过选歌')
    .option('style', '-i, --image_style <style:number> 截图样式 1 至 3')
    .option('mode', '-m, --mode <mode:string> light / dark / 白天 / 黑夜')
    .option('test', '-t, --test 离线预览')
    .action(({ session, options }, keyword) =>
      session ? play(session, entry, keyword || '', options) : undefined,
    )
}
