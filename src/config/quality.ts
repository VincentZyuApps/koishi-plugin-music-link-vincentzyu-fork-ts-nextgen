import { choices } from './common'

export const profiles = {
  netease: {
    name: '网易云音乐',
    default: 5,
    levels: [
      [1, '标准 · 64 kbps'],
      [2, '标准 · 128 kbps'],
      [3, 'HQ 极高 · 192 kbps'],
      [4, 'HQ 极高 · 320 kbps'],
      [5, 'SQ 无损 · Lossless'],
      [6, '高解析度无损 · Hi-Res'],
      [7, '高清臻音 · Spatial Audio'],
      [8, '沉浸环绕声 · Surround Audio'],
      [9, '超清母带 · Master'],
    ],
  },
  tencent: {
    name: 'QQ 音乐',
    default: 10,
    levels: [
      [4, '标准 · 128 kbps'],
      [8, 'HQ 高品质 · 320 kbps'],
      [10, 'SQ 无损 · FLAC'],
      [11, 'Hi-Res'],
      [12, '杜比全景声 · Dolby'],
      [14, '臻品母带 2.0 · Master'],
    ],
  },
  kugou: {
    name: '酷狗音乐',
    default: '320',
    levels: [
      ['128', '标准 · 128 kbps'],
      ['320', 'HQ 高品质 · 320 kbps'],
      ['flac', 'SQ 无损 · FLAC'],
      ['high', 'Hi-Res'],
    ],
  },
} as const
export type Platform = keyof typeof profiles
export const qualities = {
  netease: profiles.netease.levels.map(([v]) => v),
  tencent: profiles.tencent.levels.map(([v]) => v),
  kugou: profiles.kugou.levels.map(([v]) => v),
}
export function quality<T extends string | number>(profile: {
  name: string
  default: T
  levels: readonly (readonly [T, string])[]
}) {
  return choices(profile.levels.map(([value, title]) => [value, String(value) + ' · ' + title] as const))
    .default(profile.default)
    .description('🎼 ' + profile.name + '最大音质<br>💡 实际音质取决于曲目、账号权限和落月后端。')
}
