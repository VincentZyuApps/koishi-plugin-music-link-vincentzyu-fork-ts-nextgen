import { Schema as S } from 'koishi'

export const flag = (label: string, on = false) => S.boolean().default(on).description(label)
export const num = (label: string, value: number, min = 0, max = 86400) =>
  S.number().min(min).max(max).step(1).default(value).description(label)
export const str = (label: string, value = '') => S.string().default(value).description(label)
export function choices<const T extends string | number>(entries: readonly (readonly [T, string])[]) {
  return S.union(entries.map(([value, title]) => S.const(value).description(title)))
}
export const commandIds = ['command6', 'command9', 'command10'] as const
export type CommandId = (typeof commandIds)[number]
export const entries = { command6: 'classic', command9: 'luoyue', command10: 'lua' } as const
export type Entry = (typeof entries)[CommandId]
export const commandLabels = {
  command6: '🎵 command6 · 网易点歌',
  command9: '🌙 command9 · 落月点歌',
  command10: '🧩 command10 · Lazer 点歌',
}
export const commands = commandIds.map((id) => S.const(id).description(commandLabels[id]))
export const labels: Record<string, string> = {
  netease: '网易',
  kugou: '酷狗',
  bilibili: 'B站',
  spotube: 'Spotube',
  youtube: 'YT',
  tencent: 'QQ',
}
export const colors: Record<string, string> = {
  netease: '#E4393C',
  kugou: '#2F86FF',
  bilibili: '#FB7299',
  spotube: '#00897B',
  youtube: '#FF0033',
  tencent: '#31C27C',
}
export const links: Record<string, string> = {
  'api.qijieya.cn': 'https://api.qijieya.cn/meting/?type=url&id=',
  'api.injahow.cn': 'https://api.injahow.cn/meting/?type=url&id=',
  'meting.jmstrand.cn': 'https://meting.jmstrand.cn/?type=url&id=',
  'metingapi.nanorocky.top': 'https://metingapi.nanorocky.top/?server=netease&type=url&id=',
}
export const styles = ['ORIGIN_BLACK_WHITE', 'MODERN_SOURCE_HANS_SERIF', 'FLAT_MODERN']
