import { execFileSync } from 'node:child_process'
import { readFile, readdir } from 'node:fs/promises'
import { join } from 'node:path'
import assert from 'node:assert/strict'
import { repository } from '../src/core/types'
import { sha } from '../src/infra/network'
import { parse, tagPattern } from '../src/lua/catalog'

export function stamp(date = new Date()) {
  const parts = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  })
    .format(date)
    .replace(/\D/g, '')
  return 'lua-plugin-' + parts.slice(0, 8) + '-' + parts.slice(8)
}
export function tag(value: string) {
  if (!tagPattern.test(value)) throw Error('标签必须符合 lua-plugin-yyyyMMdd-HHmmss')
  return value
}
export const gh = (...args: string[]) =>
  execFileSync('gh', ['release', ...args, '--repo', repository], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'inherit'],
  }).trim()
export function list(): { tagName: string; isDraft: boolean; isPrerelease: boolean }[] {
  return JSON.parse(gh('list', '--limit', '100', '--json', 'tagName,isDraft,isPrerelease'))
}
export function latest() {
  const result = list()
    .filter((x) => tagPattern.test(x.tagName) && !x.isDraft && !x.isPrerelease)
    .map((x) => x.tagName)
    .sort()
    .pop()
  if (!result) throw Error('没有已发布的扩展批次')
  return result
}
export const notice = 'THIRD-PARTY-NOTICES.md'
export async function batch(dir: string, release: string) {
  const get = (name: string) => readFile(join(dir, name))
  const catalog = parse(await get('plugins.json'), tag(release))
  const names = [...catalog.plugins.map((p) => p.file), notice, 'checksums.sha256', 'plugins.json']
  assert.deepEqual((await readdir(dir)).sort(), [...names].sort(), '附件集合不匹配')
  const files = new Map<string, Buffer>()
  for (const name of names) files.set(name, await get(name))
  for (const p of catalog.plugins) assert.equal(sha(files.get(p.file)!), p.sha256, 'ZIP 校验失败')
  const sums = files.get('checksums.sha256')!.toString().trim().split(/\r?\n/).sort()
  assert.deepEqual(
    sums,
    names
      .filter((n) => n !== 'checksums.sha256')
      .map((n) => sha(files.get(n)!) + '  ' + n)
      .sort(),
    '附件摘要不匹配',
  )
  return files
}
export function fail(e: unknown) {
  console.error(e instanceof Error ? e.message.replace(/https?:\/\/\S+/g, '[url]') : '操作失败')
  process.exitCode = 1
}
