import test from 'node:test'
import assert from 'node:assert/strict'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { mkdtemp, rm } from 'node:fs/promises'
import { zipSync, strToU8 } from 'fflate'
import { Manager } from '../src/lua/manager'
import { Runtime } from '../src/lua/runtime'
import { unpack } from '../src/lua/archive'
import { normalize as runtime, Config } from '../src/config'
import { handle } from '../src/console'
import { lua } from '../src/providers/lua'
import { sha } from '../src/infra/network'

const m = {
  id: 'lazer.kugou',
  author: 'Test',
  apiVersion: 1,
  name: 'Test',
  provider: 'kugou',
  version: '0.0.1',
  entry: 'main.lua',
  permissions: { network: ['*.kugou.com'], storage: true },
}
const code = `local a=require('kgm.models')
  assert(not io and not package and not debug and not loadfile and not os.execute)
  assert(host.add_setting({id='zero',default=0})==0)
  local response=host.json_decode('{"songs":[{"id":9007199254740993,"album":null}],"total":null}')
  assert(response.songs[1].album==nil and response.songs[1].id=="9007199254740993")
  return {call=function(op,args)
    assert(args.platform=='kugou')
    if op=='describe' then return {providers={{id='kugou',capabilities={'search','lyrics'}}}} end
    if op=='search' then return {songs={{title=a,id='123',coverUrl='https://img.kugou.com/test.jpg'}}} end
    if op=='lyrics' then return {{lrc='[00:01]hello'}} end
    if op=='stream' then return {url='https://media.kugou.com/sample.mp3'} end
    if op=='session' then while true do end end
  end}`
const archive = (v = m.version, main = code) =>
  Buffer.from(
    zipSync({
      'manifest.json': strToU8(JSON.stringify({ ...m, version: v })),
      'main.lua': strToU8(main),
      'kgm\\models.lua': strToU8('return "Sample"'),
    }),
  )
test('空安装不访问网络，发现、下载、启停、更新、失败保留、回滚、卸载及重载', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'music-link-'))
  let manager = new Manager(dir, runtime(Config({})))
  let calls = 0
  const file = archive()
  const hash = sha(file)
  const tag = 'lua-plugin-20261215-112233'
  const item = {
    ...m,
    sha256: hash,
    file: m.id + '.zip',
    license: 'MIT',
    operations: { search: true, stream: true },
  }
  manager.catalog.fetch = async (source) => {
    calls++
    return {
      source,
      hash: '1',
      data: { schemaVersion: 1, release: tag, publishedAt: '', testedWith: '', plugins: [item] },
    }
  }
  manager.catalog.zip = async () => file
  const client = { auth: { id: 1, authority: 4, expiredAt: Date.now() + 60000 } }
  const rpc = (action: string) =>
    handle(client, new Map([['one', manager]]), { instance: 'one', action, id: m.id, hash, tag })
  try {
    await manager.start(() => {})
    await manager.update()
    assert.equal((await rpc('state')).state?.items.length, 0)
    assert.equal(calls, 0)
    await rpc('catalog')
    assert.equal(calls, 2)
    await rpc('install')
    assert.equal(manager.platforms.length, 0)
    await rpc('enable')
    assert.deepEqual(manager.platforms, ['kugou'])
    const provider = lua(manager)
    const song = (await provider.search('demo', 1))[0]
    assert.equal(song.name, 'Sample')
    assert.equal((await provider.resolve(song, true, true)).url, 'https://media.kugou.com/sample.mp3')
    assert.match(song.lrc!, /hello/)
    await rpc('disable')
    assert.deepEqual(manager.platforms, [])
    await rpc('enable')
    const bad = archive('0.0.2', 'return {}')
    await assert.rejects(manager.change('import', m.id, sha(bad), bad.toString('base64')))
    assert.equal(manager.platform('kugou').item.hash, hash)
    const update = archive('0.0.2')
    await manager.change('import', m.id, sha(update), update.toString('base64'))
    assert.throws(() => manager.platform('kugou', hash))
    await manager.change('rollback', m.id, sha(update))
    manager.close()
    manager = new Manager(dir, runtime(Config({})))
    await manager.start(() => {})
    assert.deepEqual(manager.platforms, ['kugou'])
    await rpc('uninstall')
    assert.equal(manager.state().items.length, 0)
  } finally {
    manager.close()
    await rm(dir, { recursive: true, force: true })
  }
})
test('丢弃错误摘要、非规范路径及不明平台', async () => {
  await assert.rejects(unpack(archive(), 'bad'))
  await assert.rejects(unpack(Buffer.from(zipSync({ '../test': strToU8('x') }))))
  await assert.rejects(unpack(Buffer.from(zipSync({ 'manifest.json': strToU8('{}') }))))
})
test('拒绝未验证的管理员、过期会话和不存在的实例', async () => {
  const map = new Map<string, Manager>()
  for (const auth of [
    undefined,
    { id: 1, authority: 3, expiredAt: Date.now() + 5000 },
    { id: 1, authority: 4, expiredAt: 0 },
  ])
    await assert.rejects(handle({ auth }, map, { action: 'instances' }))
  await assert.rejects(
    handle({ auth: { id: 1, authority: 4, expiredAt: Date.now() + 5000 } }, map, {
      action: 'state',
      instance: 'x',
    }),
  )
})
test('超时可销毁工作线程并重建', async () => {
  const vm = new Runtime(await unpack(archive()), {}, undefined, {}, 2500)
  try {
    await vm.describe()
    await assert.rejects(vm.call('session'), /超时/)
    assert.ok(await vm.describe())
  } finally {
    vm.close()
  }
})
