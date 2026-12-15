import type { Context } from 'koishi'
import { RuntimeConfig, Platform, qualities } from '../config'
import { aggregate, normalize, Notice, Track } from '../core/types'
import { json } from '../infra/network'

export function params(t: Track, lyrics = false) {
  const v = t.extra
  const p = new URLSearchParams()
  if (t.platform === 'kugou') {
    if (lyrics && v.lyric_id && v.accesskey) {
      p.set('id', String(v.lyric_id))
      p.set('accesskey', String(v.accesskey))
    } else {
      if (v.hash) p.set('hash', String(v.hash))
      if (!lyrics && (v.album_id || v.albumID)) p.set('album_id', String(v.album_id || v.albumID))
      if (v.album_audio_id || v.albumAudioID)
        p.set('album_audio_id', String(v.album_audio_id || v.albumAudioID))
      if (lyrics) p.set('keyword', t.name)
    }
    if (lyrics) p.set('fmt', 'lrc')
  } else if (!lyrics && t.platform === 'tencent' && v.mid) p.set('mid', String(v.mid))
  if (!p.size) p.set('id', t.id)
  return p
}
export function luoyue(ctx: Context, cfg: RuntimeConfig['commands']['luoyue']) {
  async function get(platform: string, p: URLSearchParams, lyrics = false) {
    const url = cfg.baseUrl.replace(/\/+$/, '') + '/v2/music/' + platform + (lyrics ? '/lyric' : '') + '?' + p
    const data = await ctx.http.get(url, { timeout: 12000, responseType: 'text' })
    return typeof data === 'string' ? json(data) : data
  }
  function denied(code: number) {
    return [401, 403, 429].includes(code)
  }
  async function search(keyword: string) {
    return aggregate(
      cfg.platforms,
      cfg.searchLimit,
      async (platform, n) => {
        let q = cfg.quality[platform as Platform]
        const query = () =>
          get(platform, new URLSearchParams({ word: keyword, num: String(n), quality: String(q) }))
        let res = await query()
        if (
          cfg.autoDowngrade &&
          platform === 'netease' &&
          +q > 4 &&
          res.code === 503 &&
          cfg.platforms.length > 1
        ) {
          q = 4
          res = await query()
        }
        if (res.code !== 200) throw Error('落月查询失败')
        return [res.data]
          .flat()
          .filter(Boolean)
          .map((v) => ({ ...normalize('luoyue', platform, v), requested: q }))
      },
      false,
    )
  }
  async function resolve(t: Track, lower = false) {
    const platform = t.platform as Platform
    const q = t.requested ?? cfg.quality[platform]
    if (t.url && !lower) return t
    const all: (number | string)[] = qualities[platform]
    const levels = cfg.autoDowngrade
      ? all.slice(0, all.indexOf(q) + (lower ? 0 : 1)).reverse()
      : lower
        ? []
        : [q]
    let partial = t
    for (const level of levels) {
      const p = params(t)
      p.set('quality', String(level))
      const res = await get(platform, p).catch((e) => ({ code: e.response?.status || 500 }))
      if (denied(res.code)) return { ...partial, url: undefined, reason: '平台拒绝播放或请求过于频繁。' }
      const data = Array.isArray(res.data) ? res.data[0] : res.data
      if (res.code !== 200 || !data) continue
      const song = normalize('luoyue', platform, { ...t.extra, ...data, url: data.url })
      partial = { ...song, requested: level, quality: data.quality ?? level, lrc: t.lrc, ordinal: t.ordinal }
      if (song.url && song.url !== t.url) return partial
    }
    return { ...partial, url: undefined, reason: '未取得可用音频。' }
  }
  async function lyrics(t: Track) {
    const res = await get(t.platform, params(t, true), true).catch(() => null)
    return res?.data?.lrc || res?.data?.krc || ''
  }
  return { search, resolve, lyrics }
}
