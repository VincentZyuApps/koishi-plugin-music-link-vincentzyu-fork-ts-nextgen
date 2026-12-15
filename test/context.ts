import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Context } from 'koishi'
import { strToU8, zipSync } from 'fflate'
import { deliver } from '../src/delivery/send'
import { normalize } from '../src/core/types'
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
  const options = plugin.Config({})
  options.instance = 'a'
  const other = plugin.Config({})
  other.instance = 'b'
  for (const entry of Object.values(other.commands)) entry.name += '乙'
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
    const leader = (await rpc({ action: 'instances' })).instances![0]
    const input = { instance: 'a', id: 'lazer.kugou', hash: sha(zip) }
    await rpc({ ...input, action: 'import', value: zip.toString('base64') })
    assert.ok(!cmd('Lazer点歌'))
    await rpc({ ...input, action: 'enable' })
    assert.ok(cmd('Lazer点歌'))
    await rpc({ ...input, action: 'disable' })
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
  await deliver(session, plugin.Config({}), '', t, new AbortController().signal, async () => t)
  assert.deepEqual(output, [8, 2, 0])
})
test('同会话重新点歌抑制迟到的歌曲详情，离线测试无额外请求', async () => {
  const ctx = new Context()
  const cfg = plugin.Config({})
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
