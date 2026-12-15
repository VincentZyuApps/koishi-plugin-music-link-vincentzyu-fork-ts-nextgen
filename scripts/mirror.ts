import { mkdir, mkdtemp, rm, rmdir } from 'node:fs/promises'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import { batch, fail, gh, latest, tag } from './common'
import { mirrorRepo } from '../src/core/types'
import { base } from '../src/lua/catalog'
import { download, sha } from '../src/infra/network'

const api = 'https://gitee.com/api/v5/repos/' + mirrorRepo + '/releases'
async function call(path: string, method = 'GET', form?: FormData, missing = false) {
  const token = process.env.GITEE_TOKEN
  if (!token) throw Error('请设置 GITEE_TOKEN')
  if (form) form.set('access_token', token)
  const res = await fetch(api + path, {
    method,
    redirect: 'error',
    body: form,
    signal: AbortSignal.timeout(60000),
    headers: form ? {} : { Authorization: 'token ' + token },
  })
  if (missing && res.status === 404) return null
  if (!res.ok) throw Error('Gitee ' + method + ' ' + path + ' HTTP ' + res.status)
  return res.json() as Promise<any>
}
export async function sync(
  release: string,
  files: Map<string, Buffer>,
  body: string,
  request = call,
  read: (name: string) => Promise<Buffer> = async (name) =>
    (await download({ url: base('gitee', release) + encodeURIComponent(name) }, 8 * 1024 * 1024, 30000)).data,
) {
  tag(release)
  const form = (preview: boolean) => {
    const data = new FormData()
    data.set('tag_name', release)
    data.set('name', release)
    if (preview) data.set('target_commitish', 'main')
    data.set('body', body)
    data.set('prerelease', String(preview))
    return data
  }
  const existing = await request('/tags/' + release, 'GET', undefined, true)
  const record = existing || (await request('', 'POST', form(true)))
  if (!Number.isSafeInteger(record.id) || record.tag_name !== release) throw Error('Gitee 返回了未知批次')
  const path = '/' + record.id + '/attach_files'
  const attachments: { name: string }[] = await request(path + '?per_page=100')
  const names = new Set(attachments.map((x) => x.name))
  if (names.size !== attachments.length || [...names].some((n) => !files.has(n)))
    throw Error('镜像存在未知或重复附件')
  async function verify(name: string) {
    const digest = sha(files.get(name)!)
    for (let i = 0; i < 4; i++) {
      const data = await read(name).catch(() => null)
      if (data) {
        if (digest !== sha(data)) throw Error('同名附件内容冲突 · ' + name)
        return
      }
      await new Promise((r) => setTimeout(r, 1000 * (i + 1)))
    }
    throw Error('公开附件暂不可下载 · ' + name)
  }
  for (const name of names) await verify(name)
  for (const name of [...files.keys()].filter((n) => n !== 'plugins.json').concat('plugins.json')) {
    if (names.has(name)) continue
    const data = new FormData()
    data.set('file', new Blob([new Uint8Array(files.get(name)!)]), name)
    await request(path, 'POST', data)
    await verify(name)
  }
  if (record.prerelease || !existing) await request('/' + record.id, 'PATCH', form(false))
}
export async function mirror(release: string, dry = false, local?: string) {
  tag(release)
  await mkdir('plugins', { recursive: true })
  const dir = local || (await mkdtemp(join('plugins', release + '-mirror-')))
  let body = ''
  if (!local) {
    const meta = JSON.parse(gh('view', release, '--json', 'isDraft,isPrerelease,body,assets'))
    if (
      meta.isDraft ||
      meta.isPrerelease ||
      !meta.assets.every((a: any) =>
        /^(?:[\w.-]+\.zip|plugins\.json|checksums\.sha256|THIRD-PARTY-NOTICES\.md)$/.test(a.name),
      )
    )
      throw Error('GitHub 批次未正式发布或附件异常')
    body = meta.body
    gh('download', release, '--dir', dir)
  }
  const files = await batch(dir, release)
  if (!dry) await sync(release, files, body)
  console.log(dry ? '预演校验通过' : '镜像已核验', release, [...files.keys()])
  if (!local) {
    for (const n of files.keys()) await rm(join(dir, n))
    await rmdir(dir)
  }
}
if (require.main === module) {
  const { values } = parseArgs({ options: { tag: { type: 'string' }, 'dry-run': { type: 'boolean' } } })
  Promise.resolve()
    .then(() => mirror(tag(values.tag || latest()), values['dry-run']))
    .catch(fail)
}
