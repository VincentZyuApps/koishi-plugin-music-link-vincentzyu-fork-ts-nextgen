import { Worker } from 'node:worker_threads'
import { join } from 'node:path'
import type { Archive } from './archive'
import type { Storage } from './host'
import { atomic } from '../infra/network'
import { Notice } from '../core/types'

export type Operation =
  'describe' | 'search' | 'stream' | 'lyrics' | 'song' | 'session' | 'qrKey' | 'qrUrl' | 'qrCheck' | 'logout'
export class Runtime {
  private worker?: Worker
  private queue: Promise<unknown> = Promise.resolve()
  private closed = false
  private depth = 0
  private cancel?: () => void
  constructor(
    readonly archive: Archive,
    private storage: Storage = {},
    public path?: string,
    private fixture?: Record<string, unknown>,
    private timeout = 25000,
    private proxy = '',
  ) {}
  call(op: Operation, args: Record<string, unknown> = {}): Promise<any> {
    if (this.closed || this.depth >= 16) return Promise.reject(new Notice('扩展已停用或请求过多。'))
    this.depth++
    const task = this.queue.then(() => this.run(op, args)).finally(() => this.depth--)
    this.queue = task.catch(() => {})
    return task
  }
  private async run(op: Operation, args: Record<string, unknown>) {
    if (this.closed) throw new Notice('扩展已停用。')
    const { archive, storage, fixture } = this
    const worker = (this.worker ||= new Worker(
      __filename.endsWith('.ts')
        ? `require('tsx/cjs'); require(${JSON.stringify(join(__dirname, 'worker.ts'))})`
        : join(__dirname, 'lua', 'worker.js'),
      {
        eval: __filename.endsWith('.ts'),
        execArgv: [],
        env: { TSX_DISABLE_CACHE: '1' },
        workerData: { archive, storage, fixture, proxy: this.proxy },
        resourceLimits: { maxOldGenerationSizeMb: 96, stackSizeMb: 4 },
      },
    ))
    const reply = await new Promise<{ value: any; storage: Storage }>((resolve, reject) => {
      const end = (error?: string, result?: any) => {
        clearTimeout(timer)
        this.cancel = undefined
        worker.removeAllListeners('message')
        worker.removeAllListeners('error')
        worker.removeAllListeners('exit')
        if (error) {
          this.worker = undefined
          worker.on('error', () => {})
          void worker.terminate()
          reject(new Notice(error))
        } else if (result.error) reject(new Notice(result.error))
        else resolve(result)
      }
      const timer = setTimeout(() => end('Lua 调用超时，已重置运行环境。'), this.timeout)
      this.cancel = () => end('扩展已关闭。')
      worker.once('error', () => end('Lua 运行线程异常。'))
      worker.once('exit', () => end('Lua 运行线程已退出。'))
      worker.once('message', (msg) => end(undefined, msg))
      worker.postMessage({ op, args: { ...args, platform: archive.manifest.provider } })
    })
    if (JSON.stringify(reply.storage) !== JSON.stringify(this.storage)) {
      if (this.path) await atomic(this.path, JSON.stringify(reply.storage))
      this.storage = reply.storage
    }
    return reply.value
  }
  async describe() {
    const d = await this.call('describe')
    const p =
      Array.isArray(d?.providers) && d.providers.find((p: any) => p.id === this.archive.manifest.provider)
    if (!p || !p.capabilities?.includes('search')) throw Error('扩展没有声明可用的搜索能力')
    return {
      qr: !!p.auth?.includes('qr'),
      media: Array.isArray(d.media) ? d.media : [],
      capabilities: p.capabilities as string[],
    }
  }
  close() {
    this.closed = true
    this.cancel?.()
    void this.worker?.terminate()
    this.worker = undefined
  }
}
