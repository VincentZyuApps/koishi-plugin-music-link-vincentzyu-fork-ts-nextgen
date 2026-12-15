import { colors, labels, RuntimeConfig } from '../config'
import { Track, version } from '../core/types'
export type Graphics = RuntimeConfig['list']['canvas']
export const color = (v: string, fallback = '#7e57c2') => (/^#[0-9a-f]{6}$/i.test(v) ? v : fallback)
export function contrast(hex: string) {
  const [r, g, b] = hex
    .slice(1)
    .match(/../g)!
    .map((v) => parseInt(v, 16) / 255)
    .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.179 ? '#111111' : '#ffffff'
}
export function fit(text: string, width: number, px: number) {
  let used = 0,
    out = ''
  for (const c of text) {
    used += px * (c.charCodeAt(0) < 128 ? 0.6 : 1)
    if (used > width) return [...out].slice(0, -1).join('') + '…'
    out += c
  }
  return out
}
export const escape = (x: string) =>
  x
    .replace(/[\x00-\x1f]/g, ' ')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
export function layout(rows: Track[], cfg: RuntimeConfig['list'], engine: 'canvas' | 'svg', dark?: boolean) {
  const g = cfg[engine],
    night = dark ?? g.dark
  const thumb = cfg.cover.enabled && cfg.cover.modes.includes(engine) ? cfg.cover.sizePx : 0
  const width = Math.max(g.widthPx, thumb + 170)
  const columns = Math.min(g.columns, Math.max(1, Math.floor((width - 24) / (thumb + 155))))
  const lines = Math.ceil(rows.length / columns),
    step = Math.max(58, thumb + 16)
  const w = (width - 24) / columns - 6,
    h = step - 6,
    height = lines * step + 68 + (g.showVersion ? 24 : 0)
  const scale = Math.min(g.scale, Math.sqrt(24000000 / (width * height)))
  const accent = color(g.themeColor)
  const background = night ? '#141720' : '#f5f6fa',
    fg = night ? '#f8fafc' : '#182035',
    muted = night ? '#b4bed4' : '#52627b'
  const items = rows.map((song, i) => {
    const vertical = g.fillOrder === 'column-first'
    const x = 15 + (vertical ? Math.floor(i / lines) : i % columns) * (w + 6),
      y = 56 + (vertical ? i % lines : Math.floor(i / columns)) * step
    const chip = color(cfg.platformColors[song.platform], colors[song.platform] || accent)
    const label = labels[song.platform] || song.platform.slice(0, 7)
    const badge = Math.max(28, label.length * 6.4 + 9)
    const left = thumb ? thumb + 34 : 28
    const room = w - left - badge - 12
    return {
      song,
      x,
      y,
      chip,
      ink: contrast(chip),
      badge,
      label,
      left,
      name: fit(song.name, room, 12),
      artist: fit(song.artist || '未知歌手', room, 10),
      album: fit(song.album, w - left - 10, 9),
    }
  })
  return {
    width,
    height,
    w,
    h,
    scale,
    accent,
    background,
    fg,
    muted,
    thumb,
    items,
    g,
    title: '音乐搜索  /  ' + rows.length + ' 首',
    footer:
      'Music Link  ' +
      version +
      '     ·     ' +
      new Date().toLocaleString('zh-CN') +
      '     ·     ' +
      engine +
      ' ×' +
      scale.toFixed(1),
  }
}
export type Layout = ReturnType<typeof layout>
