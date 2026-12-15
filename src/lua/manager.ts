import { mkdir, readFile, rm } from 'node:fs/promises'
import { join } from 'node:path'
import type { RuntimeConfig } from '../config'
import { Notice, version } from '../core/types'
import { atomic } from '../infra/network'
import { Manifest, supported, unpack, zipLimit } from './archive'
import { Directory } from './catalog'
import { Runtime } from './runtime'

interface Revision {
  manifest: Manifest
  hash: string
  tag: string
}
interface Installed extends Revision {
  enabled: boolean
  quality: string
  previous?: Revision
}
interface Running {
  vm: Runtime
  info: Awaited<ReturnType<Runtime['describe']>>
}
const revision = ({ manifest, hash, tag }: Revision): Revision => ({ manifest, hash, tag })
export const levels = ['standard', 'high', 'lossless', 'hires']
export class Manager {
  private items: Installed[] = []
  private active = new Map<string, Running>()
  private changed = () => {}
  private closed = new AbortController()
  private task?: AbortController
  private errors = new Map<string, string>()
  readonly catalog: Directory
  readonly logs: string[] = []
  progress = ''
  commandReady = false
  constructor(
    readonly dir: string,
    readonly cfg: RuntimeConfig,
  ) {
    this.catalog = new Directory(cfg.lua.download, this.closed.signal, cfg.lua.proxy)
  }
  get platforms() {
    return this.items.filter((i) => this.active.has(i.manifest.id)).map((i) => i.manifest.provider)
  }
  platform(platform: string, hash?: string) {
    const item = this.items.find((i) => i.manifest.provider === platform)
    const running = item && this.active.get(item.manifest.id)
    if (!running || !item || (hash && item.hash !== hash)) throw new Notice('平台已变更，请重新搜索。')
    return { ...running, item }
  }
  private get file() {
    return join(this.dir, 'installed.json')
  }
  private path(id: string, hash?: string) {
    if (!supported.has(id) || (hash && !/^[a-f0-9]{64}$/.test(hash))) throw Error('扩展标识无效')
    return join(this.dir, id + (hash ? '.' + hash + '.zip' : '.json'))
  }
  private async create(bytes: Buffer, rev: Revision) {
    const { manifest: m, hash } = rev
    const archive = await unpack(bytes, hash)
    if (
      archive.manifest.id !== m.id ||
      archive.manifest.version !== m.version ||
      JSON.stringify(archive.manifest.permissions) !== JSON.stringify(m.permissions)
    )
      throw Error('扩展权限或版本与清单不符')
    const path = this.path(m.id)
    const saved = await readFile(path, 'utf8').catch((e) => {
      if (e.code !== 'ENOENT') throw e
      return '{}'
    })
    const vm = new Runtime(archive, JSON.parse(saved), undefined, undefined, 25000, this.cfg.lua.proxy)
    try {
      const info = await vm.describe()
      vm.path = path
      return { vm, info }
    } catch (e) {
      vm.close()
      throw e
    }
  }
  async start(onChange: () => void) {
    this.changed = onChange
    await mkdir(this.dir, { recursive: true, mode: 0o700 })
    this.items = JSON.parse(
      await readFile(this.file, 'utf8').catch((e) => {
        if (e.code !== 'ENOENT') throw e
        return '[]'
      }),
    )
    for (const item of this.items) {
      if (!item.enabled || this.closed.signal.aborted) continue
      const id = item.manifest.id
      try {
        const live = await this.create(await readFile(this.path(id, item.hash)), item)
        if (this.closed.signal.aborted) live.vm.close()
        else this.active.set(id, live)
      } catch {
        this.errors.set(id, '恢复失败，请重试启用或回滚。')
      }
    }
    if (!this.closed.signal.aborted) this.changed()
  }
  state() {
    return {
      version,
      command: this.cfg.commands.lua.name,
      commandEnabled: this.cfg.commands.lua.enabled,
      commandReady: this.commandReady,
      progress: this.progress,
      logs: [...this.logs],
      release: this.catalog.current?.release,
      sources: this.catalog.sources,
      items: this.items.map((i) => ({
        ...i,
        running: this.active.has(i.manifest.id),
        qr: this.active.get(i.manifest.id)?.info.qr,
        error: this.errors.get(i.manifest.id),
        capabilities: this.active
          .get(i.manifest.id)
          ?.info.capabilities.filter((k) => ['search', 'lyrics'].includes(k)),
      })),
      catalog: this.catalog.current?.plugins || [],
      levels,
    }
  }
  async inspect(data: string) {
    if (typeof data !== 'string' || data.length > Math.ceil(zipLimit / 3) * 4) throw Error('ZIP 文件过大')
    const { manifest, hash } = await unpack(Buffer.from(data, 'base64'))
    return { manifest, hash }
  }
  cancel() {
    this.task?.abort()
  }
  async change(action: string, id: string, hash: string, value = '', tag = '') {
    if (!supported.has(id) || this.closed.signal.aborted) throw Error('请选择有效扩展')
    if (this.task) throw Error('请等待当前任务完成')
    const task = (this.task = new AbortController())
    const current = this.items.find((i) => i.manifest.id === id)
    const next = this.items.slice()
    const index = current ? next.indexOf(current) : next.length
    let live: Running | undefined
    let replace = false
    try {
      this.progress = '检查扩展 · ' + id
      if (action === 'install' || action === 'import' || action === 'rollback') {
        let rev: Revision, bytes: Buffer
        if (action === 'import') {
          const local = await this.inspect(value)
          if (local.hash !== hash || local.manifest.id !== id) throw Error('请重新确认本地包')
          rev = { ...local, tag: 'local' }
          bytes = Buffer.from(value, 'base64')
        } else if (action === 'rollback') {
          if (!current?.previous || hash !== current.hash) throw Error('没有匹配的历史版本')
          rev = current.previous
          bytes = await readFile(this.path(id, rev.hash))
        } else {
          const item = this.catalog.current?.plugins.find((i) => i.id === id)
          if (!item || item.sha256 !== hash || this.catalog.current?.release !== tag)
            throw Error('批次已变更，请刷新')
          this.progress = '下载原包 · ' + id
          bytes = await this.catalog.zip(item, tag, task.signal)
          rev = { manifest: item, hash, tag }
        }
        this.progress = '校验与试加载 · ' + id
        live = await this.create(bytes, rev)
        await atomic(this.path(id, rev.hash), bytes)
        next[index] = {
          ...rev,
          enabled: current?.enabled || false,
          quality: current?.quality || 'high',
          previous: current && current.hash !== rev.hash ? revision(current) : current?.previous,
        }
        if (!next[index].enabled) {
          live.vm.close()
          live = undefined
        }
        replace = true
      } else {
        if (!current || current.hash !== hash) throw Error('扩展已变化，请刷新')
        if (action === 'uninstall') {
          next.splice(index, 1)
          replace = true
        } else if (action === 'enable' || action === 'disable') {
          if (action === 'enable') live = await this.create(await readFile(this.path(id, hash)), current)
          next[index] = { ...current, enabled: !!live }
          replace = true
        } else if (action === 'quality' && levels.includes(value))
          next[index] = { ...current, quality: value }
        else if (action === 'up' && index > 0) [next[index - 1], next[index]] = [next[index], next[index - 1]]
        else throw Error('操作无效')
      }
      task.signal.throwIfAborted()
      this.progress = '保存中'
      await atomic(this.file, JSON.stringify(next))
      if (this.closed.signal.aborted) throw Error('实例已卸载')
      this.items = next
      if (replace) {
        this.active.get(id)?.vm.close()
        this.active.delete(id)
        if (live) this.active.set(id, live)
        live = undefined
        this.errors.delete(id)
      }
      this.changed()
      if (action === 'uninstall') await rm(this.path(id), { force: true })
      for (const old of [current?.hash, current?.previous?.hash]) {
        if (old && !next.some((i) => i.hash === old || i.previous?.hash === old))
          await rm(this.path(id, old), { force: true })
      }
      this.log(action + ' · ' + id + ' · 完成')
    } catch (e) {
      live?.vm.close()
      this.log(action + ' · ' + id + ' · 未完成')
      throw e
    } finally {
      this.progress = ''
      this.task = undefined
    }
  }
  private log(value: string) {
    this.logs.unshift(new Date().toLocaleString('zh-CN') + '  ' + value)
    this.logs.length = Math.min(this.logs.length, 30)
  }
  async update() {
    const o = this.cfg.lua.download
    if (!this.items.length || !o.checkUpdates || o.source === 'local' || this.task) return
    try {
      const catalog = await this.catalog.refresh()
      if (!o.autoUpdate || o.release !== 'latest') return
      for (const i of this.items) {
        const item = catalog.plugins.find((p) => p.id === i.manifest.id)
        if (
          i.tag === 'local' ||
          i.tag >= catalog.release ||
          !item ||
          i.hash === item.sha256 ||
          JSON.stringify(item.permissions) !== JSON.stringify(i.manifest.permissions)
        )
          continue
        await this.change('install', item.id, item.sha256, '', catalog.release).catch(() => {})
      }
    } catch {
      this.log('无法检查更新，保留已安装版本')
    }
  }
  close() {
    this.closed.abort()
    this.cancel()
    for (const r of this.active.values()) r.vm.close()
    this.active.clear()
  }
}
