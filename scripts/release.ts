import { mkdir, writeFile, readFile, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import { execFileSync } from 'node:child_process'
import assert from 'node:assert/strict'
import { version } from '../src/core/types'
import { Catalog, Item } from '../src/lua/catalog'
import { unpack, zipLimit } from '../src/lua/archive'
import { download, sha } from '../src/infra/network'
import { verify } from './contract'
import { batch, fail, gh, list, notice, stamp, tag } from './common'
import { mirror } from './mirror'
import config from './lua-plugins.config.json'

async function main() {
  const { values: args } = parseArgs({
    options: {
      'dry-run': { type: 'boolean' },
      mirror: { type: 'boolean' },
      draft: { type: 'boolean' },
      tag: { type: 'string' },
      prepared: { type: 'boolean' },
    },
  })
  const now = new Date()
  const release = tag(args.tag || stamp(now))
  const dry = args['dry-run']
  if (args.draft && args.mirror) throw Error('草稿不能镜像')
  if (!dry && list().some((r) => r.tagName === release)) throw Error('标签已存在，拒绝覆盖')
  const dir = join('plugins', release)
  if (args.prepared && !args.tag) throw Error('复用验证产物必须指定批次')
  if (!args.prepared) await prepare(dir, release, now)
  const files = await batch(dir, release)
  const data: Catalog = JSON.parse(files.get('plugins.json')!.toString())
  assert.equal(data.testedWith, version)
  const approved = config.pins.filter((p) => p.distribute)
  assert.deepEqual(
    data.plugins.map((p) => [p.id, p.version, p.sha256, p.license, p.author]),
    approved.map((p) => [p.id, p.version, p.sha256, p.license, p.author]),
  )
  await publish()
  if (process.env.GITHUB_OUTPUT)
    await (await import('node:fs/promises')).appendFile(process.env.GITHUB_OUTPUT, 'tag=' + release + '\n')
  if (args.mirror) await mirror(release, !!dry, dry ? dir : undefined)
  async function publish() {
    if (dry) return
    const commit = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim()
    const body =
      'Music Link ' +
      version +
      ' · ' +
      commit +
      '\n\n验证范围为原版 ZIP 的离线接口契约。网络与账号可用性取决于平台。仅包含 Lua 平台扩展。'
    gh(
      'create',
      release,
      '--draft',
      '--title',
      release,
      '--target',
      commit,
      '--notes',
      body,
      ...[...files.keys()].map((n) => join(dir, n)),
    )
    const check = join(dir, '.verify')
    await mkdir(check)
    try {
      gh('download', release, '--dir', check)
      const actual = await batch(check, release)
      for (const [n, b] of files) assert.equal(sha(actual.get(n)!), sha(b), '草稿附件不一致')
    } finally {
      for (const n of files.keys()) await rm(join(check, n), { force: true })
      await (await import('node:fs/promises')).rmdir(check)
    }
    if (!args.draft) gh('edit', release, '--draft=false', '--latest')
  }
}
async function prepare(dir: string, release: string, now: Date) {
  await mkdir('plugins', { recursive: true })
  await mkdir(dir)
  const upstream = JSON.parse((await download({ url: config.index }, 1048576, 30000)).data.toString())
  assert.equal(upstream.schemaVersion, 1)
  const plugins: Item[] = []
  const files = new Map<string, Buffer>()
  const notes = ['# Lua 平台扩展第三方声明', '原版 ZIP 保留上游字节。来源 ' + config.index]
  for (const selected of config.pins.filter((p) => p.distribute)) {
    const hits = upstream.plugins.filter((p: Item) => p.id === selected.id)
    assert.equal(hits.length, 1, '上游目录缺项或重复')
    const candidate = hits[0]
    if (
      candidate.version !== selected.version ||
      candidate.sha256 !== selected.sha256 ||
      candidate.license !== selected.license ||
      candidate.author !== selected.author
    )
      throw Error(selected.id + ' 的版本、许可、作者或摘要已变化，请复核后更新固定清单')
    assert.equal(selected.license, 'MIT', '当前发行流程仅支持已审核的 MIT 包')
    const { data } = await download({ url: candidate.download }, zipLimit, 30000, [
      'lazer.naominet.dev',
      'github.com',
      'release-assets.githubusercontent.com',
    ])
    const archive = await unpack(data, selected.sha256)
    const m = archive.manifest
    assert.equal(m.id, selected.id)
    assert.equal(m.version, selected.version)
    const operations = await verify(archive)
    const file = selected.id + '.zip'
    files.set(file, data)
    plugins.push({ ...m, file, sha256: selected.sha256, license: selected.license, operations })
    notes.push(
      '## ' + m.name + ' ' + m.version,
      '作者 ' + selected.author + ' · ' + candidate.download,
      (await readFile('LICENSE', 'utf8')).replace(
        /Copyright[^]*?(?=Permission is hereby granted)/,
        'Copyright (c) ' + (selected.copyright || selected.author) + '\n\n',
      ),
    )
    console.log(
      m.id,
      m.version,
      selected.sha256,
      '离线封面及以下操作验证通过',
      Object.keys(operations).filter((key) => operations[key as keyof typeof operations]),
    )
  }
  assert.ok(plugins.length, '没有已批准的可分发扩展')
  const catalog: Catalog = {
    schemaVersion: 1,
    release,
    publishedAt: now.toISOString(),
    testedWith: version,
    plugins,
  }
  files.set(notice, Buffer.from(notes.join('\n\n') + '\n'))
  files.set('plugins.json', Buffer.from(JSON.stringify(catalog, null, 2) + '\n'))
  files.set('checksums.sha256', Buffer.from([...files].map(([n, d]) => sha(d) + '  ' + n + '\n').join('')))
  for (const [name, data] of files) await writeFile(join(dir, name), data, { flag: 'wx' })
  console.log('批次', release, dir)
}
main().catch(fail)
