import type { Context } from 'koishi'
import type {} from '@koishijs/plugin-console'
import { resolve } from 'node:path'
import type { Manager } from '../lua/manager'
import { lua } from '../providers/lua'
import { remote } from '../infra/network'
import type { Input, Reply } from './contracts'

declare module '@koishijs/console' {
  interface Events {
    'music-link/lua/manage'(input: Input): Promise<Reply>
  }
}
const event = 'music-link/lua/manage'
type Client = { auth?: { id: number; authority: number; expiredAt: number } }
const panels = new WeakMap<object, Map<string, Manager>>()
const login = new WeakMap<
  Client,
  { manager: Manager; id: string; hash: string; owner: number; key: string; expires: number }
>()
export async function handle(client: Client, map: Map<string, Manager>, request: Input): Promise<Reply> {
  const a = client.auth
  // Koishi auth 自带的管理员 ID 为 0。
  if (!a || !Number.isSafeInteger(a.id) || a.id < 0 || !(a.authority >= 4) || !(a.expiredAt > Date.now()))
    throw Error('需要已登录的 4 级管理员')
  const { action, instance = '', id = '', hash = '', value = '', tag = '' } = request
  if (![action, instance, id, hash, value, tag].every((v) => typeof v === 'string')) throw Error('参数无效')
  if (action === 'instances') return { instances: [...map.keys()] }
  const manager = map.get(instance)
  if (!manager) throw Error('实例已卸载')
  const state = () => ({ state: manager.state() })
  if (action === 'state') return state()
  if (action === 'catalog') {
    await manager.catalog.refresh()
    return state()
  }
  if (action === 'cancel') {
    manager.cancel()
    return state()
  }
  if (action === 'inspect') return { local: await manager.inspect(value) }
  if (['test', 'session', 'login', 'poll', 'logout', 'stop'].includes(action)) {
    const item = manager.state().items.find((i) => i.manifest.id === id && i.hash === hash)
    if (!item) throw Error('版本已变更，请刷新')
    const p = item.manifest.provider
    const { vm, info } = manager.platform(p, hash)
    if (action === 'test') {
      const list = await lua(manager).search(value.slice(0, 80) || '晴天', 3, p)
      return { message: list.map((t) => t.name + ' · ' + t.artist).join('\n') || '未找到歌曲' }
    }
    if (action === 'stop') {
      login.delete(client)
      return {}
    }
    if (action === 'logout') {
      login.delete(client)
      await vm.call('logout')
      return { message: '已退出当前平台' }
    }
    if (action === 'session') {
      const user = await vm.call('session')
      return {
        message: user?.id ? '已登录 · ' + String(user.name || '用户').slice(0, 1) + '***' : '游客模式',
      }
    }
    if (action === 'login') {
      if (!info.qr || p === 'spotube') throw Error('该平台暂不支持扫码')
      const result = await vm.call('qrKey')
      const key = result?.key || result
      if (typeof key !== 'string' || !key) throw Error('无法生成登录码')
      const target = await vm.call('qrUrl', { key })
      const url = remote(target?.url || target, item.manifest.permissions.network)
      const image = await (await import('qrcode')).toDataURL(url.href, { width: 256 })
      login.set(client, { manager, id, hash, key, owner: a.id, expires: Date.now() + 150000 })
      return { image }
    }
    const challenge = login.get(client)
    if (
      !challenge ||
      challenge.manager !== manager ||
      challenge.owner !== a.id ||
      challenge.id !== id ||
      challenge.hash !== hash ||
      challenge.expires < Date.now()
    )
      return { status: 800 }
    const result = await vm.call('qrCheck', { key: challenge.key })
    const status = Number(result?.code ?? result)
    if (status !== 801 && status !== 802) login.delete(client)
    return { status }
  }
  if (!['enable', 'disable', 'uninstall', 'install', 'quality', 'up', 'rollback', 'import'].includes(action))
    throw Error('不支持此操作')
  await manager.change(action, id, hash, value, tag)
  return state()
}
export function mount(ctx: Context, id: string, manager: Manager) {
  const service = ctx.console
  // Cordis 在不同作用域可返回同一服务的不同代理，使用实际监听器表识别控制台。
  const key = service.listeners
  let group = panels.get(key)
  if (!group) {
    group = new Map()
    panels.set(key, group)
  }
  if (group.has(id)) throw Error('重复的 Music Link 实例标识')
  group.set(id, manager)
  const map = group
  // 每个作用域拥有自己的入口，由当前 leader 注册。先卸载的实例不带走其余实例的入口。
  const directory = __filename.endsWith('.ts') ? resolve(__dirname, '../..') : resolve(__dirname, '..')
  const attach = () =>
    service.addEntry({ dev: resolve(directory, 'client/index.ts'), prod: resolve(directory, 'dist') })
  const entries = owners.get(key) || new Map()
  owners.set(key, entries)
  entries.set(id, attach)
  if (map.size === 1) {
    attach()
    const listener = async function (this: Client, req: Input) {
      try {
        return await handle(this, map, req)
      } catch (e: any) {
        const safe = String(e.message || '')
        throw Error(
          /^[\u4e00-\u9fff]/.test(safe) && !/https?:|[\\/]/.test(safe)
            ? safe.slice(0, 120)
            : '操作失败，请检查权限、网络和扩展包',
        )
      }
    }
    service.addListener(event, listener, { authority: 4 })
    callbacks.set(key, listener)
  }
  ctx.on('dispose', () => {
    const leader = map.keys().next().value === id
    entries.delete(id)
    map.delete(id)
    if (!map.size) {
      if (service.listeners[event]?.callback === callbacks.get(key)) delete service.listeners[event]
      callbacks.delete(key)
      owners.delete(key)
      panels.delete(key)
    } else if (leader) entries.values().next().value?.()
  })
}
const owners = new WeakMap<object, Map<string, () => unknown>>()
const callbacks = new WeakMap<object, Function>()
