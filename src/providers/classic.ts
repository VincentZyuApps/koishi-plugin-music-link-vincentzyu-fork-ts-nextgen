import type { Context } from 'koishi'
import { RuntimeConfig, links } from '../config'
import { normalize, Notice, Track } from '../core/types'
import { json } from '../infra/network'

export function classic(ctx: Context, cfg: RuntimeConfig['commands']['classic']) {
  async function request(path: string) {
    const url = 'https://music.163.com/api/' + path
    const r = cfg.useProxy
      ? await ctx.http.post(
          'https://web-proxy.apifox.cn/api/v1/request',
          {},
          {
            headers: { 'api-u': url, 'api-o0': 'method=GET, timings=true, timeout=3000' },
            timeout: 8000,
          },
        )
      : await ctx.http.get(url, {
          responseType: 'text',
          timeout: 8000,
          headers: { Referer: 'https://music.163.com/' },
        })
    return typeof r === 'string' ? json(r) : r
  }
  const track = (v: any) => normalize('classic', 'netease', v)
  async function details(ids: string[]) {
    if (!ids.length || ids.some((id) => !/^\d+$/.test(id))) return []
    const data = await request('song/detail/?id=' + ids[0] + '&ids=[' + ids.join(',') + ']')
    return (data.songs || []).map(track) as Track[]
  }
  return {
    async search(keyword: string) {
      const data = await request(
        'search/get/web?csrf_token=&s=' +
          encodeURIComponent(keyword) +
          '&type=1&offset=0&total=true&limit=' +
          cfg.searchLimit,
      )
      if (!data.result && data.code !== 200) throw new Notice('网易云搜索暂不可用。')
      return ((data.result?.songs || []) as any[])
        .slice(0, cfg.searchLimit)
        .map((v, i) => ({ ...track(v), ordinal: i + 1 }))
    },
    async covers(rows: Track[]) {
      const ids = [...new Set(rows.filter((s) => !s.pic).map((s) => s.id))]
      const byId = new Map((await details(ids)).map((s) => [s.id, s.pic]))
      for (const s of rows) s.pic ||= byId.get(s.id) || ''
    },
    async resolve(id: string, lyrics: boolean, fallback?: Track) {
      const [songs, lrc] = await Promise.all([
        details([id]).catch(() => []),
        lyrics ? request('song/lyric?id=' + id + '&lv=1&kv=1&tv=-1').catch(() => null) : null,
      ])
      const t = songs[0] || fallback
      if (!t) throw new Notice('网易云没有返回该歌曲的详情。')
      return { ...t, url: links[cfg.linkApi] + id, lrc: lrc?.lrc?.lyric || '' }
    },
  }
}
