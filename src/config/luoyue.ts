import { Schema as S } from 'koishi'
import { command } from './command'
import { choices, flag, num, str } from './common'
import { profiles, quality } from './quality'
const c = command('落月点歌', 60)
export const luoyue = S.object({
  command9: c.name,
  command9_luoyueApiBaseUrl: str(
    '🔗 落月 API 根地址，不含 /v2 路径。<br>⚠️ 选择酷狗前请确认后端支持该平台。',
    'https://api.vkeys.cn',
  ).role('link'),
  command9_platforms: S.array(
    choices([
      ['netease', '网易云音乐'],
      ['tencent', 'QQ 音乐'],
      ['kugou', '酷狗音乐'],
    ]),
  )
    .role('checkbox')
    .default(['netease', 'tencent'])
    .description('🎧 选择搜索平台。多选自动聚合，各平台结果按顺序交替排列。'),
  command9_searchListLength: num(
    '📋 聚合搜索数量。按平台数均分，向上取整。<br>🧮 例如 50 首分给 3 个平台，每个平台请求 17 首，最多展示 51 首。',
    60,
    1,
    100,
  ),
  command9_maxDuration: c.duration,
  command9_NeteaseMusicQuality: quality(profiles.netease),
  command9_QQMusicQuality: quality(profiles.tencent),
  command9_KugouMusicQuality: quality(profiles.kugou),
  command9_AutoDowngradeQuality: flag(
    '🛟 无可用音频时逐级降低音质重试。平台拒绝访问或限流时不继续降级。',
    true,
  ),
  command9_AddOnebotMusicCard: c.onebot,
  command9_addQqTuwen: c.tuwen,
  command9_AddQqRichuiCard: c.rich,
  command9_returnDataField: c.fields,
  command9_telegramCaptionMode: c.telegram,
}).description('🌙 落月点歌 API 返回设置')
