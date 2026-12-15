import { h, Session } from 'koishi'
import { Track } from '../core/types'
import { RuntimeConfig, labels } from '../config'

const direct = (s: Session) => s.isDirect || s.channelId?.startsWith('private:')
export async function native(s: Session, data: Record<string, any>) {
  const adapter = (s.bot as any).internal
  if (s.messageId && Date.now() - s.timestamp < 300000) {
    const seq = s as Session & { seq: number }
    data.msg_id = s.messageId
    data.msg_seq = seq.seq = (seq.seq || 0) + 1
  }
  const result = direct(s)
    ? await adapter.sendPrivateMessage(s.userId, data)
    : await adapter.sendMessage(s.channelId, data)
  if (!result || result.code) throw Error('QQ 返回异常')
}
export async function qqFile(s: Session, bytes: Buffer, type: string) {
  const api = (s.bot as any).internal
  const file = {
    file_type: type === 'audio' ? 3 : type === 'video' ? 2 : 4,
    file_data: bytes.toString('base64'),
    srv_send_msg: false,
  }
  const media = direct(s)
    ? await api.sendFilePrivate(s.userId, file)
    : await api.sendFileGuild(s.channelId, file)
  if (!media?.file_info) throw Error('QQ 上传失败')
  await native(s, { msg_type: 7, media })
}
export async function qqCard(s: Session, t: Track, cfg: RuntimeConfig, signal: AbortSignal) {
  const o = cfg.commands[t.entry].output
  if (s.platform !== 'qq' || !t.publicCover || !/^https:\/\//.test(t.link)) return false
  const content = {
    title: [...t.name].slice(0, 30).join(''),
    description: [...[t.artist, t.album].filter(Boolean).join(' · ')].slice(0, 50).join(''),
    url: t.link,
    pic_url: t.publicCover,
  }
  if (o.qqTuwen) {
    const card = { type: 'tuwen', content }
    try {
      await native(s, { msg_type: 8, card })
    } catch {
      if (!signal.aborted) await s.send(h('qq:card', card)).catch(() => {})
    }
  }
  if (!o.qqRichUi || signal.aborted) return false
  const card = {
    busId: 'FlashTransfer',
    templateId: 'flash',
    version: 2,
    layout: {
      viewId: 'flash_file',
      width: 263,
      height: -2,
      direction: 'vertical',
      layout: [
        { viewId: 'image', viewType: 'image', width: -1, height: 180 },
        ...['title', 'desc', 'tail'].map((viewId) => ({
          viewId,
          viewType: 'text',
          width: -1,
          height: -2,
          marginLeft: 12,
          marginTop: 8,
        })),
      ],
    },
    attributes: {
      viewId: 'flash_file',
      schema: t.link,
      radius: 10,
      backgroundColor: 'bubble_guest',
      attributes: [
        { viewId: 'image', src: t.publicCover, contentMode: 2 },
        { viewId: 'title', text: content.title, textSize: 17, maxLine: 2 },
        { viewId: 'desc', text: content.description, textSize: 13, maxLine: 1 },
        { viewId: 'tail', text: labels[t.platform] + ' · 音乐分享', textSize: 12 },
      ],
    },
  }
  const md =
    '[音乐分享](mqqapi://markdown/node?nodeType=richui&json=' + encodeURIComponent(JSON.stringify(card)) + ')'
  return native(s, { msg_type: 2, markdown: { content: md } })
    .then(() => true)
    .catch(() => false)
}
