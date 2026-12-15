import type { Entry } from '../config'
export const version: string = require('../../package.json').version
export const repository = 'VincentZyuApps/koishi-plugin-music-link-vincentzyu-fork-ts-nextgen'
export const mirrorRepo = 'vincent-zyu/' + repository.split('/')[1]
export interface MediaRule {
  host: string
  headers?: Record<string, string>
  artworkResize?: { parameter: string; value: string }
  fallbackHosts?: string[]
}
export interface Track {
  entry: Entry
  id: string
  platform: string
  name: string
  artist: string
  album: string
  duration: number
  pic: string
  link: string
  ordinal: number
  quality?: string | number
  url?: string
  lrc?: string
  headers?: Record<string, string>
  rules?: MediaRule[]
  hosts?: string[]
  proxy?: string
  requested?: number | string
  revision?: string
  extra: Record<string, unknown>
  thumbnail?: string
  publicCover?: string
  reason?: string
}
export interface Options {
  n?: number
  skip?: boolean
  style?: number
  mode?: string
  test?: boolean
  platform?: string
}
export class Notice extends Error {}
export function normalize(entry: Entry, platform: string, v: Record<string, any>): Track {
  const id = String(v.id || v.mid || v.hash || '')
  const names = v.artists ?? v.singer ?? v.artist
  const interval = String(v.interval || '').match(/(\d+)(?:分|:)(\d+)/)
  const title = String(v.song || v.name || v.title || '')
  const link =
    platform === 'netease'
      ? 'https://music.163.com/song?id=' + encodeURIComponent(id)
      : platform === 'tencent'
        ? 'https://y.qq.com/n/ryqq/songDetail/' + encodeURIComponent(v.mid || id)
        : ''
  return {
    entry,
    platform,
    id,
    name: title,
    ordinal: 0,
    artist: (Array.isArray(names) ? names : [names])
      .map((a) => a?.name || a)
      .filter(Boolean)
      .join(' / '),
    album: String(v.album?.name || v.albumName || (typeof v.album === 'string' ? v.album : '')),
    duration: Math.max(
      0,
      Number(
        v.durationMs ?? v.duration ?? v.dt ?? (interval ? (+interval[1] * 60 + +interval[2]) * 1000 : 0),
      ) || 0,
    ),
    pic: String(v.coverUrl || v.album?.picUrl || v.cover || v.pic || ''),
    link: String(v.shareUrl || v.link || link),
    extra: v,
    quality: v.quality,
    url: entry === 'lua' ? undefined : v.url,
  }
}
export async function aggregate(
  platforms: string[],
  limit: number,
  search: (p: string, n: number) => Promise<Track[]>,
  truncate = true,
) {
  const unique = [...new Set(platforms)]
  if (!unique.length) throw new Notice('没有可用的音乐平台。')
  const count = Math.ceil(limit / unique.length)
  const groups = await Promise.allSettled(unique.map((p) => search(p, count)))
  if (groups.every((g) => g.status === 'rejected')) throw new Notice('音源暂时无响应，请稍后重试。')
  const songs: Track[] = []
  for (let i = 0; i < count; i++)
    for (const g of groups) {
      const song = g.status === 'fulfilled' && g.value[i]
      if (song && (!truncate || songs.length < limit)) songs.push({ ...song, ordinal: songs.length + 1 })
    }
  return songs
}
export const duration = (ms: number) =>
  ms ? Math.floor(ms / 60000) + ':' + String(Math.floor(ms / 1000) % 60).padStart(2, '0') : '—'
export function checkLength(t: Track, seconds: number) {
  if (seconds && t.duration > seconds * 1000)
    throw new Notice('歌曲时长超过 ' + seconds + ' 秒，已停止发送。')
}
