import { mirrorRepo, repository } from '../core/types'
import { download, sha } from '../infra/network'
import { Manifest, validate, zipLimit } from './archive'
import type { RuntimeConfig } from '../config'

export const tagPattern = /^lua-plugin-\d{8}-\d{6}$/
export interface Item extends Manifest {
  file: string
  sha256: string
  license: string
  operations: Record<string, boolean>
}
export interface Catalog {
  schemaVersion: 1
  release: string
  testedWith: string
  publishedAt: string
  plugins: Item[]
}
export function parse(data: Buffer, tag: string) {
  const c: Catalog = JSON.parse(data.toString())
  if (
    c.schemaVersion !== 1 ||
    !tagPattern.test(tag) ||
    c.release !== tag ||
    !Array.isArray(c.plugins) ||
    !c.plugins.length ||
    c.plugins.length > 5 ||
    new Set(c.plugins.map((p) => p.id)).size !== c.plugins.length
  )
    throw Error('批次清单无效')
  for (const item of c.plugins) {
    validate(item)
    if (
      !/^[a-f0-9]{64}$/.test(item.sha256) ||
      item.file !== item.id + '.zip' ||
      !item.operations?.search ||
      !item.operations?.stream
    )
      throw Error('扩展清单无效')
  }
  return c
}
type Source = 'github' | 'gitee'
export const base = (source: Source, tag: string) =>
  (source === 'github' ? 'https://github.com/' + repository : 'https://gitee.com/' + mirrorRepo) +
  '/releases/download/' +
  tag +
  '/'
export class Directory {
  current?: Catalog
  sources: Source[] = []
  constructor(
    readonly options: RuntimeConfig['lua']['download'],
    readonly signal: AbortSignal,
    private proxy = '',
  ) {}
  async read(url: string, max = 1024 * 1024) {
    return (
      await download(
        { url, headers: { 'User-Agent': 'Music-Link-Koishi' } },
        max,
        this.options.timeoutMs,
        undefined,
        this.signal,
        this.proxy,
      )
    ).data
  }
  async fetch(source: Source) {
    let tag = this.options.release
    if (tag === 'latest') {
      const url =
        source === 'github'
          ? 'https://api.github.com/repos/' + repository
          : 'https://gitee.com/api/v5/repos/' + mirrorRepo
      const list: any[] = JSON.parse((await this.read(url + '/releases?per_page=30')).toString())
      const tags = list
        .filter(
          (x) =>
            !x.draft &&
            !x.prerelease &&
            tagPattern.test(x.tag_name) &&
            (source === 'gitee' || x.assets?.some((a: any) => a.name === 'plugins.json')),
        )
        .map((x) => String(x.tag_name))
        .sort()
        .reverse()
      if (!tags.length) throw Error('暂无可用批次')
      tag = tags[0]
    }
    if (!tagPattern.test(tag)) throw Error('批次格式无效')
    const manifest = await this.read(base(source, tag) + 'plugins.json')
    return { source, data: parse(manifest, tag), hash: sha(manifest) }
  }
  async refresh() {
    const s = this.options.source
    if (s === 'local') throw Error('当前为仅本地导入模式')
    const sources: Source[] = s === 'auto' ? ['gitee', 'github'] : [s]
    const results = await Promise.allSettled(sources.map((x) => this.fetch(x)))
    const found = results
      .flatMap((r) => (r.status === 'fulfilled' ? [r.value] : []))
      .sort((a, b) => b.data.release.localeCompare(a.data.release))
    if (!found.length) throw Error('暂无已发布的完整批次，或下载源暂时不可达。仍可导入可信 ZIP。')
    const first = found[0]
    const same = found.filter((x) => x.data.release === first.data.release)
    if (same.some((x) => x.hash !== first.hash)) throw Error('镜像清单冲突，请联系维护者')
    this.sources = same.map((x) => x.source)
    return (this.current = first.data)
  }
  async zip(item: Item, tag: string, signal: AbortSignal) {
    for (const source of this.sources) {
      if (signal.aborted) break
      const url = base(source, tag) + item.file
      const file = await download(
        { url },
        zipLimit,
        this.options.timeoutMs,
        undefined,
        signal,
        this.proxy,
      ).catch(() => null)
      if (!file) continue
      if (sha(file.data) !== item.sha256) throw Error('扩展完整性校验失败')
      return file.data
    }
    throw Error('下载失败或任务取消')
  }
}
