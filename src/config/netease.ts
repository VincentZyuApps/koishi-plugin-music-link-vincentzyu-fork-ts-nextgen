import { Schema as S } from 'koishi'
import { command } from './command'
import { flag, links } from './common'
const c = command('网易点歌', 50)
export const netease = S.object({
  command6: c.name,
  command6_searchListLength: c.length,
  maxDuration: c.duration,
  command6_useProxy: flag(
    '🌍 通过 Apifox Web Proxy 请求网易云，适用于直连受限的环境。仅影响网易点歌。',
  ).experimental(),
  command6_usedAPI: S.union(Object.keys(links))
    .default('api.qijieya.cn')
    .description('🔗 选择获取网易云音频链接的后端。实际可播放时长取决于平台和曲目。'),
  command6_AddOnebotMusicCard: c.onebot,
  command6_addQqTuwen: c.tuwen,
  command6_AddQqRichuiCard: c.rich,
  command6_returnDataField: c.fields,
  command6_telegramCaptionMode: c.telegram,
}).description('🎵 网易点歌 API 返回设置')
