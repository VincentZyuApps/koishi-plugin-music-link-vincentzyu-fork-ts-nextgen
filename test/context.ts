import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Context } from 'koishi'
import { strToU8, zipSync } from 'fflate'
import { deliver } from '../src/delivery/send'
import { normalize } from '../src/core/types'
import { cards } from '../src/commands/onebot-music-card-middleware'
import { player } from '../src/core/play'
import { Manager } from '../src/lua/manager'
import type { Input, Reply } from '../src/console/contracts'
import * as plugin from '../src'
import { sha } from '../src/infra/network'

test('真实 Koishi 上下文 · ID 0 管理员、多实例、指令注册和卸载', async () => {
  const ctx = new Context()
  const dir = await mkdtemp(join(tmpdir(), 'music-context-'))
  ctx.baseDir = dir
  const listeners: Record<string, { callback: Function }> = {}
  let count = 0
  ctx.set('http', {} as any)
  ctx.set('console', {
    listeners,
    addEntry() {
      count++
    },
    addListener(event: string, callback: Function) {
      listeners[event] = { callback }
    },
  } as any)
  const event = 'music-link/lua/manage'
  const rpc = (i: Input): Promise<Reply> =>
    listeners[event].callback.call({ auth: { id: 0, authority: 5, expiredAt: Date.now() + 60000 } }, i)
  const options = plugin.Config({ renderMode: [{ mode: 'text', enabled: true }] })
  options.instance = 'a'
  const other = plugin.Config({ enabledCommands: ['command6'] })
  other.instance = 'b'
  other.command6 += '乙'
  other.command9 += '乙'
  other.command10 += '乙'
  const zip = Buffer.from(
    zipSync({
      'manifest.json': strToU8(
        JSON.stringify({
          apiVersion: 1,
          name: 'Demo',
          author: 'Test',
          entry: 'main.lua',
          id: 'lazer.kugou',
          provider: 'kugou',
          version: '1.0.0',
          permissions: { network: [] },
        }),
      ),
      'main.lua': strToU8(
        'return {call=function() return {providers={{id="kugou",capabilities={"search"}}}} end}',
      ),
    }),
  )
  const cmd = (name: string) => ctx.$commander.get(name.toLowerCase())
  try {
    const first = ctx.plugin(plugin, options)
    const second = ctx.plugin(plugin, other)
    await ctx.start()
    assert.ok(cmd('网易点歌') && cmd('落月点歌'))
    assert.ok(!cmd('Lazer点歌'))
    assert.equal(count, 1)
    assert.ok(cmd('网易点歌乙'))
    assert.ok(!cmd('落月点歌乙'))
    const leader = (await rpc({ action: 'instances' })).instances![0]
    const input = { instance: 'a', id: 'lazer.kugou', hash: sha(zip) }
    await rpc({ ...input, action: 'import', value: zip.toString('base64') })
    assert.ok(!cmd('Lazer点歌'))
    const running = await rpc({ ...input, action: 'enable' })
    assert.equal(running.state?.commandReady, true)
    const lazer = cmd('Lazer点歌')
    assert.ok(lazer)
    const replies: string[] = []
    const session: any = {
      userId: 'test',
      send: async (message: any) => {
        replies.push(String(message))
        return ['sent']
      },
    }
    await lazer.execute({ session, ...lazer.parse('-p kugou -t') })
    assert.match(replies[0], /深蓝列车/)
    await lazer.execute({ session, ...lazer.parse('-p netease 晴天') })
    assert.match(replies[1], /未启用该平台/)
    const stopped = await rpc({ ...input, action: 'disable' })
    assert.equal(stopped.state?.commandReady, false)
    const disabled = { ...input, instance: 'b' }
    await rpc({ ...disabled, action: 'import', value: zip.toString('base64') })
    const state = (await rpc({ ...disabled, action: 'enable' })).state!
    assert.equal(state.items[0].running, true)
    assert.equal(state.commandEnabled, false)
    assert.equal(state.commandReady, false)
    assert.ok(!cmd('Lazer点歌乙'))
    assert.ok(!cmd('Lazer点歌'))
    const forks = leader === 'a' ? [first, second] : [second, first]
    forks[0].dispose()
    assert.equal(count, 2)
    assert.deepEqual((await rpc({ action: 'instances' })).instances, [leader === 'a' ? 'b' : 'a'])
    forks[1].dispose()
    assert.equal(listeners[event], undefined)
  } finally {
    await ctx.stop()
    await rm(dir, { recursive: true, force: true })
  }
})
test('QQ 图文卡片和 RichUI 顺序发送，保留后续常规字段', async () => {
  const output: number[] = []
  const session: any = {
    platform: 'qq',
    channelId: '123',
    messageId: '456',
    timestamp: Date.now(),
    bot: {
      internal: {
        async sendMessage(_: string, p: any) {
          output.push(p.msg_type)
          assert.equal(p.msg_seq, output.length)
          return { id: 'ok' }
        },
      },
    },
    async send() {
      output.push(0)
      return ['ok']
    },
  }
  const t = normalize('classic', 'netease', { id: '1', name: 'demo', pic: 'https://p1.music.126.net/a.jpg' })
  await deliver(
    session,
    plugin.normalize(plugin.Config({})),
    '',
    t,
    new AbortController().signal,
    async () => t,
  )
  assert.deepEqual(output, [8, 2, 0])
})
test('同会话重新点歌抑制迟到的歌曲详情，离线测试无额外请求', async () => {
  const ctx = new Context()
  const cfg = plugin.normalize(plugin.Config({}))
  cfg.list.modes = [{ mode: 'text', enabled: true }]
  const requests: Function[] = []
  ctx.set('http', { get: () => new Promise((r) => requests.push(r)) } as any)
  const manager = new Manager('', cfg)
  const play = player(ctx, cfg, manager)
  const out: string[] = []
  const session: any = {
    userId: '42',
    send: async (v: any) => {
      out.push(String(v))
      return ['ok']
    },
  }
  try {
    const prior = play(session, 'classic', '123')
    await play(session, 'classic', '', { test: true })
    assert.equal(requests.length, 1)
    requests[0]({ songs: [{ name: 'legacy', id: 123 }] })
    await prior
    assert.equal(out.length, 1)
    assert.match(out[0], /深蓝列车/)
  } finally {
    manager.close()
    await ctx.stop()
  }
})
test('单选只注册一个自定义指令，切换实例时释放旧名称', async () => {
  const ctx = new Context()
  const dir = await mkdtemp(join(tmpdir(), 'music-switch-'))
  ctx.baseDir = dir
  ctx.set('http', {} as any)
  try {
    const a = ctx.plugin(plugin, plugin.Config({ serverSelect: 'command6', command6: '点歌' }))
    await ctx.start()
    assert.ok(ctx.$commander.get('点歌'))
    assert.ok(!ctx.$commander.get('落月点歌'))
    a.dispose()
    assert.ok(!ctx.$commander.get('点歌'))
    const b = ctx.plugin(plugin, plugin.Config({ serverSelect: 'command9', command9: '点歌' }))
    await ctx.lifecycle.flush()
    assert.ok(ctx.$commander.get('点歌'))
    assert.ok(!ctx.$commander.get('网易点歌'))
    b.dispose()
    ctx.plugin(plugin, plugin.Config({ serverSelect: 'command10', command10: '点歌' }))
    await ctx.lifecycle.flush()
    assert.ok(!ctx.$commander.get('点歌'))
  } finally {
    await ctx.stop()
    await rm(dir, { recursive: true, force: true })
  }
})
test('OneBot 目标未就绪时交给后续中间件，就绪后按配置派发', async () => {
  const cfg = plugin.normalize(
    plugin.Config({
      enablemiddleware: true,
      middlewareServerSelect: 'command10',
      middlewareDefaultSongIndex: 0,
    }),
  )
  let ready = false
  let handle: Function
  const mock: any = {
    middleware(fn: Function, prepend: boolean) {
      assert.equal(prepend, false)
      handle = fn
    },
  }
  const calls: unknown[] = []
  cards(
    mock,
    cfg.onebot,
    async (_, entry, query, options) => {
      calls.push([entry, query, options.n])
    },
    () => ready,
  )
  const card = {
    view: 'music',
    meta: {
      music: { tag: '网易云音乐', title: '晴天', desc: '歌手', jumpUrl: 'https://music.163.com/song?id=123' },
    },
  }
  const session = {
    platform: 'onebot',
    userId: '1',
    selfId: '2',
    elements: [{ type: 'json', attrs: { data: JSON.stringify(card) } }],
  }
  const next = () => calls.push('next')
  await handle!(session, next)
  ready = true
  await handle!(session, next)
  assert.deepEqual(calls, ['next', ['lua', '晴天 歌手', undefined]])
})
