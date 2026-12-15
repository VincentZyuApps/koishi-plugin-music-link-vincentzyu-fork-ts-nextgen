import type { Session } from 'koishi'
import type { RuntimeConfig } from '../config'

export class Selections {
  private pending = new Map<string, () => void>()
  begin(s: Session, cfg: RuntimeConfig) {
    const key = JSON.stringify([s.platform, s.selfId, s.guildId, s.channelId, s.userId])
    this.pending.get(key)?.()
    const controller = new AbortController()
    const { signal } = controller
    let dispose: (() => unknown) | undefined, timer: NodeJS.Timeout | undefined
    let resolve!: (n: number) => void
    const result = new Promise<number>((r) => (resolve = r))
    // 收到序号后停止监听，直到发歌结束前仍允许同一用户撤销本轮。
    let chosen = false
    const choose = (n: number) => {
      if (chosen) return
      chosen = true
      dispose?.()
      clearTimeout(timer)
      resolve(n)
    }
    const finish = () => {
      if (signal.aborted) return
      controller.abort()
      choose(-2)
      this.pending.delete(key)
    }
    this.pending.set(key, finish)
    return {
      signal,
      active: () => !signal.aborted,
      waiting: () => !chosen,
      result,
      finish,
      shown: () => {
        if (chosen || dispose) return
        timer = setTimeout(() => choose(-1), cfg.interaction.timeoutSec * 1000)
        dispose = s.middleware((reply, next) => {
          const input = (reply.stripped?.content ?? reply.content).trim()
          if (cfg.interaction.exitWords.includes(input)) return choose(0)
          if (!/^\d+$/.test(input)) return next()
          choose(Number(input) || Infinity)
        })
      },
    }
  }
  close() {
    for (const cancel of this.pending.values()) cancel()
  }
}
