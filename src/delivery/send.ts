import { Session, h } from 'koishi'
import { RuntimeConfig } from '../config'
import { Track, checkLength } from '../core/types'
import { imageUrl } from '../covers'
import { media } from './media'
import { qqCard, qqFile } from './qq'

export function chunks(value: string, n: number) {
  const parts: string[] = []
  while (value.length > n) {
    const end = /[\ud800-\udbff]/.test(value[n - 1]) ? n - 1 : n
    parts.push(value.slice(0, end))
    value = value.slice(end)
  }
  if (value) parts.push(value)
  return parts
}
function link(value: string, upper: boolean) {
  return upper
    ? value.replace(/(https?:\/\/)([^/?#\s]+)/gi, (_, proto, host) => proto + host.toUpperCase())
    : value
}
async function onebot(s: Session, t: Track) {
  const api = (s as any).onebot
  if (!api || !['netease', 'tencent'].includes(t.platform) || (t.entry === 'lua' && t.platform === 'tencent'))
    return
  const data =
    t.platform === 'netease'
      ? { type: '163', id: t.id }
      : { type: 'custom', url: t.link, audio: t.url, title: t.name, content: t.artist, image: t.publicCover }
  const message = [{ type: 'music', data }]
  if (s.guildId) await api._request('send_group_msg', { group_id: s.guildId, message })
  else await api._request('send_private_msg', { user_id: s.userId, message })
}
export async function deliver(
  s: Session,
  cfg: RuntimeConfig,
  root: string,
  initial: Track,
  signal: AbortSignal,
  lower: (t: Track) => Promise<Track>,
  load = media,
) {
  const { output: o, maxDurationSec } = cfg.commands[initial.entry]
  const tg = s.platform === 'telegram'
  const upper =
    cfg.output.uppercaseHost === 'all' || (s.platform === 'qq' && cfg.output.uppercaseHost === 'qq')
  const failures: string[] = []
  const quote = cfg.interaction.quote && s.messageId ? [h.quote(s.messageId)] : []
  const send = async (items: h[]) => {
    if (signal.aborted || !(await s.send([...quote, ...items]))?.length) throw Error('发送失败')
  }
  let t = initial
  t.publicCover = imageUrl(t, cfg.list.cover.hosts)?.publicUrl
  if (t.link && !/^https?:\/\//.test(t.link)) t.link = ''
  if (signal.aborted) return
  await qqCard(s, t, cfg, signal)
  if (signal.aborted) return
  const fields = o.fields.filter((f) => f.enabled)
  type Field = (typeof fields)[number]
  const value = (f: Field) => {
    const allowed: Record<string, unknown> = {
      id: t.id,
      name: t.name,
      artist: t.artist,
      album: t.album,
      quality: t.quality,
      platform: t.platform,
      duration: t.duration,
      pic: t.publicCover,
      link: t.link,
      lrc: t.lrc,
      url: t.entry === 'lua' ? undefined : t.url,
    }
    const v = Object.hasOwn(allowed, f.key)
      ? allowed[f.key]
      : t.entry === 'lua' || /cookie|token|accesskey|secret|headers/i.test(f.key)
        ? undefined
        : t.extra[f.key]
    return ['string', 'number', 'boolean'].includes(typeof v) ? String(v) : ''
  }
  const isInfo = (f: Field) => f.type === 'text' || f.type === 'image'
  async function sendInfo(info: Field[]) {
    const batch: h[] = [],
      separate: h[] = []
    for (const f of info) {
      const v = value(f)
      if (!v) continue
      if (f.type === 'image') {
        if (!/^https:\/\//.test(v)) continue
        ;(tg && o.telegramCaption === 'separate-image' ? separate : batch).push(h.image(v))
      } else {
        const line = (f.label ? f.label + ' · ' : '') + link(v, upper)
        const split =
          tg &&
          (o.telegramCaption === 'separate-image' ||
            (o.telegramCaption === 'separate-lyrics' && f.key === 'lrc'))
        const items = chunks(line, tg ? 3333 : 3500).map((x) => h.text(x + '\n'))
        ;(split || items.length > 1 ? separate : batch).push(...items)
      }
    }
    if (batch.length) {
      const forward =
        cfg.output.order !== 'raw' && cfg.output.forward && ['onebot', 'red'].includes(s.platform)
      try {
        await send(
          forward ? [h('message', { forward: true }, ...batch.map((v) => h('message', {}, v)))] : batch,
        )
      } catch {
        separate.unshift(...batch)
      }
    }
    for (const part of separate) await send([part]).catch(() => failures.push('图文'))
  }
  const cache = new Map<string, ReturnType<typeof media>>()
  async function sendMedia(f: Field) {
    const attempted = new Set<string>()
    const audio = f.key === 'url'
    let url = audio ? t.url : value(f)
    let ok = false
    while (url && !signal.aborted) {
      const key = f.type + ':' + url
      if (attempted.has(key)) break
      attempted.add(key)
      let blocked = false
      for (let retry = 0; retry < 2; retry++) {
        try {
          if (!cache.has(url)) cache.set(url, load(t, url, cfg.media, root, signal))
          const file = await cache.get(url)!
          if (signal.aborted) return
          const element = () => send([h(f.type, { src: file.src, title: file.name, mime: file.mime })])
          if (s.platform === 'qq') await qqFile(s, file.data, f.type).catch(element)
          else await element()
          ok = true
          break
        } catch (e: any) {
          cache.delete(url)
          if (/401|403|429/.test(e.message)) {
            blocked = true
            break
          }
          if (!/timeout|fetch|reset|network|HTTP 5/i.test(e.message)) break
        }
      }
      if (signal.aborted) return
      if (ok || blocked || !audio || t.entry !== 'luoyue') break
      const next = await lower(t)
      checkLength(next, maxDurationSec)
      if (!next.url || next.url === url) break
      // 严格顺序下，降级后可能仍有封面、歌词字段等待发送。
      t = {
        ...next,
        publicCover: imageUrl(next, cfg.list.cover.hosts)?.publicUrl || t.publicCover,
        lrc: next.lrc || t.lrc,
      }
      url = t.url
      await send([h.text('尝试较低音质 · ' + t.quality)]).catch(() => {})
    }
    if (!ok) failures.push(f.label || f.type)
  }
  if (cfg.output.order === 'raw') {
    for (const f of fields) {
      if (signal.aborted) return
      if (isInfo(f)) await sendInfo([f])
      else await sendMedia(f)
    }
  } else {
    const info = fields.filter(isInfo)
    info.sort((a, b) => Number(b.type === cfg.output.order) - Number(a.type === cfg.output.order))
    await sendInfo(info)
    for (const f of fields) {
      if (signal.aborted) return
      if (!isInfo(f)) await sendMedia(f)
    }
  }
  if (signal.aborted) return
  if (o.onebotCard && s.platform === 'onebot') await onebot(s, t).catch(() => failures.push('音乐卡片'))
  if (t.reason || failures.length)
    await send([
      h.text(
        [t.reason, failures.length ? '部分内容未发送 · ' + failures.join('、') : '']
          .filter(Boolean)
          .join('\n'),
      ),
    ])
}
