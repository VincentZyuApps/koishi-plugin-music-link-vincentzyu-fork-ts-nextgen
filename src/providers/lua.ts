import { aggregate, normalize, Notice, Track } from '../core/types'
import { Manager } from '../lua/manager'
import { remote } from '../infra/network'

export function lua(manager: Manager) {
  function track(platform: string, value: any) {
    const { info, item } = manager.platform(platform)
    return {
      ...normalize('lua', platform, value),
      rules: info.media,
      revision: item.hash,
      hosts: item.manifest.permissions.network,
      proxy: manager.cfg.lua.proxy,
    }
  }
  async function search(query: string, limit: number, platform?: string) {
    return aggregate(platform ? [platform] : manager.platforms, limit, async (p, n) => {
      const { vm, item } = manager.platform(p)
      const data = await vm.call('search', { query, limit: n, offset: 0 })
      manager.platform(p, item.hash)
      return Array.isArray(data?.songs)
        ? data.songs
            .slice(0, n)
            .filter((x: any) => x?.id)
            .map((x: any) => track(p, x))
        : []
    })
  }
  async function song(platform: string, id: string) {
    const { vm, item } = manager.platform(platform)
    const result = await vm.call('song', { id })
    manager.platform(platform, item.hash)
    if (!result?.id) throw new Notice('找不到该歌曲，请使用关键词搜索。')
    return track(platform, result)
  }
  async function resolve(t: Track, stream: boolean, lyrics: boolean) {
    const { vm, item } = manager.platform(t.platform, t.revision)
    if (!t.pic && t.platform === 'netease') {
      const details = await song(t.platform, t.id).catch(() => null)
      if (details) Object.assign(t, details, { ordinal: t.ordinal })
    }
    if (lyrics) {
      const payload = await vm.call('lyrics', { id: t.id }).catch(() => null)
      const l = Array.isArray(payload) ? payload[0] : payload
      const lines = Array.isArray(l?.lines)
        ? l.lines.map((v: any) => v.text || v.content || '').join('\n')
        : ''
      t.lrc = [l?.lrc || lines, l?.translation, l?.romanization]
        .filter((x) => typeof x === 'string' && x)
        .join('\n')
    }
    if (stream) {
      const data = await vm.call('stream', { id: t.id, quality: item.quality }).catch(() => null)
      if (data?.url) {
        try {
          t.url = remote(String(data.url).replace(/^http:/, 'https:'), t.hosts).href
          t.headers = data.headers
          t.quality = data.quality || data.bitRate || data.bitrate || item.quality
          if (data.preview || data.trial || data.isPreview) t.reason = '平台仅提供试听。'
        } catch {
          t.reason = '音频地址超出扩展授权范围。'
        }
      } else t.reason = '平台未提供可用音频，请检查平台权限或登录状态。'
    }
    manager.platform(t.platform, t.revision)
    return t
  }
  return { search, song, resolve }
}
