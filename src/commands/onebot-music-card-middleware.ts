import { Context, h, Session } from 'koishi'
import { Config, Entry } from '../config'
import { Options } from '../core/types'
export function parse(data: string, c: Config['onebot']) {
  if (typeof data !== 'string' || data.length > 65536) return
  let card
  try {
    card = JSON.parse(data)
  } catch {
    return
  }
  if (c.filterViews && !c.views.some((v) => v.enabled && (v.view === '*' || v.view === card?.view))) return
  const music = card?.meta?.music || card?.meta?.news
  if (typeof music?.tag !== 'string' || !music.tag.includes('音乐')) return
  if (c.target === 'classic' && music.tag.includes('网易云')) {
    const id = String(music.jumpUrl || '').match(/[?&]id=(\d+)/)?.[1]
    if (id) return { query: id, options: {} }
  }
  if (typeof music.title !== 'string' || !music.title.trim()) return
  return {
    query: [music.title, music.desc].filter(Boolean).join(' ').slice(0, 256),
    options: { n: c.defaultIndex || undefined },
  }
}
export function cards(
  ctx: Context,
  c: Config['onebot'],
  play: (s: Session, e: Entry, k: string, o: Options) => Promise<void>,
) {
  if (!c.enabled) return
  ctx.middleware(async (s, next) => {
    if (s.platform !== 'onebot' || s.userId === s.selfId) return next()
    for (const el of s.elements || h.parse(s.content || '')) {
      if (el.type !== 'json') continue
      const request = parse(el.attrs.data, c)
      if (request) return play(s, c.target, request.query, request.options)
    }
    return next()
  }, c.prepend)
}
