import test from 'node:test'
import assert from 'node:assert/strict'
import { normalize as runtime, Config, colors, links } from '../src/config'
import { normalize, aggregate, checkLength, version } from '../src/core/types'
import { choice } from '../src/core/play'
import { classic } from '../src/providers/classic'
import { luoyue, params } from '../src/providers/luoyue'
import { parse } from '../src/commands/onebot-music-card-middleware'
import { format, filename } from '../src/delivery/media'
import { chunks } from '../src/delivery/send'
import { json, remote } from '../src/infra/network'
import { Selections } from '../src/core/selection'

const song = (p: string, id: number) =>
  normalize('luoyue', p, { id, song: 'Song', singer: 'Artist', interval: '03分23秒' })
test('默认配置与版本', () => {
  const c = runtime(Config({}))
  assert.equal(version, require('../package.json').version)
  assert.deepEqual(c.commands.luoyue.platforms, ['netease', 'tencent'])
  assert.equal(c.lua.download.autoUpdate, false)
  assert.equal(c.list.cover.modes.length, 5)
  assert.equal(Object.keys(colors).length, 6)
  assert.equal(choice('classic', { skip: true, n: 2 }, false), 1)
  assert.equal(choice('luoyue', { skip: true, n: 2 }, false), 2)
  assert.throws(() => choice('lua', { n: -1 }, true))
})
test('交替合并、单源失败、旧聚合数量与时长上限', async () => {
  const groups = await aggregate(
    ['a', 'b', 'a', 'c'],
    50,
    async (p, n) => Array.from({ length: n }, (_, i) => song(p, i)),
    false,
  )
  assert.equal(groups.length, 51)
  assert.deepEqual(
    groups.slice(0, 4).map((s) => s.platform),
    ['a', 'b', 'c', 'a'],
  )
  const list = await aggregate(['a', 'b'], 4, async (p) => {
    if (p === 'b') throw Error()
    return [song(p, 1)]
  })
  assert.equal(list[0].ordinal, 1)
  assert.equal(list[0].duration, 203000)
  assert.throws(() => checkLength(list[0], 202))
  assert.doesNotThrow(() => checkLength(list[0], 203))
})
test('经典网易四个后端，乱序批量补图，代理仅用于指定来源', async () => {
  const calls: string[] = []
  const data = {
    songs: [
      { id: 2, album: { picUrl: 'b' } },
      { id: 1, album: { picUrl: 'a' } },
    ],
  }
  const http = {
    get: async (url: string) => {
      calls.push(url)
      return data
    },
    post: async (url: string) => {
      calls.push(url)
      return data
    },
  }
  for (const linkApi of Object.keys(links)) {
    const cfg = runtime(Config({})).commands.classic
    const c = classic({ http } as any, { ...cfg, linkApi })
    assert.equal((await c.resolve('2', false)).url, links[linkApi] + '2')
    const rows = [song('a', 1), song('a', 2)]
    await c.covers(rows)
    assert.deepEqual(
      rows.map((x) => x.pic),
      ['a', 'b'],
    )
    await classic({ http } as any, { ...cfg, useProxy: true }).resolve('2', false)
    assert.match(calls.at(-1)!, /apifox/)
  }
})
test('落月搜索回退、单对象响应、酷狗参数及复用 URL', async () => {
  const calls: string[] = []
  const api = luoyue(
    {
      http: {
        get: async (raw: string) => {
          const u = new URL(raw)
          calls.push(u.pathname + u.search)
          if (u.pathname.endsWith('netease') && u.searchParams.get('quality') === '5') return { code: 503 }
          return { code: 200, data: { id: 1, cover: 'art', url: 'https://example.org/audio' } }
        },
      },
    } as any,
    runtime(Config({})).commands.luoyue,
  )
  const rows = await api.search('A & B')
  assert.equal(rows.length, 2)
  assert.equal(rows[0].requested, 4)
  assert.equal((await api.resolve(rows[0])).pic, 'art')
  assert.equal(calls.length, 3)
  const t = normalize('luoyue', 'kugou', {
    hash: 'a',
    albumID: 3,
    albumAudioID: 4,
    lyric_id: 5,
    accesskey: 'fixture',
  })
  assert.equal(params(t).get('album_audio_id'), '4')
  assert.equal(params(t, true).get('id'), '5')
  assert.equal(params(t, true).get('fmt'), 'lrc')
})
test('OneBot 只接收匹配视图，直点 ID 不执行卡片中的命令字符串', () => {
  const c = runtime(Config({})).onebot
  const card = JSON.stringify({
    view: 'music',
    meta: { music: { tag: '网易云音乐', title: '--skip', jumpUrl: 'https://music.163.com/song?id=123' } },
  })
  assert.equal(parse(card, c)?.query, '123')
  assert.equal(parse(card, { ...c, views: [] }), undefined)
  assert.equal(parse('bad json', c), undefined)
})
test('文件头优先，文件名不含路径，长消息保留代理对', () => {
  assert.equal(format(Buffer.from('fLaC'), 'https://example.com/song.mp3', 'audio/wav'), 'flac')
  assert.throws(() => format(Buffer.from('<html>'), 'https://a.b/a.mp3', 'audio/mpeg'))
  const c = runtime(Config({})).media
  c.filenameTemplate = '${artist}/${name}'
  assert.equal(filename(c, song('a', 1), 'mp3'), 'Artist-Song.mp3')
  assert.deepEqual(chunks('ab🎵cd', 3), ['ab', '🎵c', 'd'])
  assert.equal(json('{"id":9007199254740993}').id, '9007199254740993')
})
test('仅允许指定 HTTPS 目标', () => {
  for (const url of [
    'file:///tmp',
    'https://localhost',
    'https://127.0.0.1/',
    'https://u:p@example.org',
    'https://example.org:22/',
  ])
    assert.throws(() => remote(url))
  assert.throws(() => remote('https://badexample.org', ['*.example.org']))
  assert.ok(remote('https://a.example.org', ['*.example.org']))
})
test('同会话重新点歌取消旧轮，其他用户独立，退出词有效', async () => {
  const selections = new Selections()
  let callback: Function
  const session: any = {
    userId: 'A',
    middleware(fn: Function) {
      callback = fn
      return () => {}
    },
  }
  const c = runtime(Config({}))
  const a = selections.begin(session, c)
  const other = selections.begin({ ...session, userId: 'B' }, c)
  const next = selections.begin(session, c)
  assert.equal(await a.result, -2)
  assert.ok(other.active())
  next.shown()
  callback!({ content: '不听了' })
  assert.equal(await next.result, 0)
  selections.close()
  assert.equal(await other.result, -2)
})
