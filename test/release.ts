import test from 'node:test'
import assert from 'node:assert/strict'
import { stamp, tag } from '../scripts/common'
import { sync } from '../scripts/mirror'
import { normalize as runtime, Config } from '../src/config'
import { Directory, Catalog } from '../src/lua/catalog'
const release = 'lua-plugin-20261215-000001'

test('时间戳使用北京时间并跨日，拒绝无关标签', () => {
  assert.equal(stamp(new Date('2026-12-14T16:00:01Z')), release)
  assert.throws(() => tag('v2.0.0'))
})
test('自动源拒绝同批次不同清单，仅在摘要相同的源间切换', async () => {
  const directory = new Directory(runtime(Config({})).lua.download, new AbortController().signal)
  const data: Catalog = { schemaVersion: 1, release, testedWith: '2', publishedAt: '', plugins: [] }
  directory.fetch = async (source) => ({ source, hash: source, data })
  await assert.rejects(directory.refresh(), /冲突/)
  directory.fetch = async (source) => ({ source, hash: 'same', data })
  assert.equal((await directory.refresh()).release, release)
  assert.deepEqual(directory.sources, ['gitee', 'github'])
  directory.fetch = async (source) => ({
    source,
    hash: source,
    data: source === 'github' ? data : { ...data, release: 'lua-plugin-20261214-235959' },
  })
  await directory.refresh()
  assert.deepEqual(directory.sources, ['github'])
})
test('Gitee 上传中断后只补缺项，清单最后上传，校验通过后转正且重复执行幂等', async () => {
  const files = new Map(['plugins.json', 'example.zip', 'checksums.sha256'].map((n) => [n, Buffer.from(n)]))
  const attachments = new Map<string, Buffer>()
  const events: string[] = []
  let created = false,
    preview = true,
    unavailable = true
  const request = async (path: string, method = 'GET', data?: FormData) => {
    const record = { id: 99, tag_name: release, prerelease: preview }
    if (method === 'GET')
      return path.startsWith('/tags')
        ? created
          ? record
          : null
        : Array.from(attachments.keys(), (name) => ({ name }))
    if (method === 'PATCH') {
      assert.equal(data?.get('prerelease'), 'false')
      preview = false
      events.push('publish')
      return record
    }
    if (!path) {
      assert.equal(data?.get('target_commitish'), 'main')
      assert.equal(data?.get('prerelease'), 'true')
      created = true
      events.push('create')
      return record
    }
    const f = data!.get('file') as File
    if (unavailable && f.name === 'checksums.sha256') throw Error('模拟中断')
    attachments.set(f.name, Buffer.from(await f.arrayBuffer()))
    events.push(f.name)
    return {}
  }
  const run = () => sync(release, files, 'batch', request, async (n) => attachments.get(n)!)
  await assert.rejects(run(), /模拟中断/)
  assert.deepEqual(events, ['create', 'example.zip'])
  unavailable = false
  await run()
  await run()
  assert.deepEqual(events, ['create', 'example.zip', 'checksums.sha256', 'plugins.json', 'publish'])
  attachments.set('example.zip', Buffer.from('changed'))
  await assert.rejects(run(), /冲突/)
})
