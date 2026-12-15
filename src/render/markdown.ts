import { RuntimeConfig, labels } from '../config'
import { Track, duration, version, repository } from '../core/types'

const clean = (v: string) => v.replace(/[\r\n]+/g, ' ').replace(/[\\[\]()|!*_`<>#]/g, '\\$&')
const action = (label: string, value: string, enabled: boolean) =>
  enabled ? `[${label}](mqqapi://aio/inlinecmd?command=${encodeURIComponent(value)}&enter=true)` : label
export function markdown(rows: Track[], cfg: RuntimeConfig, table: boolean, demo = false, hide = false) {
  const { markdown: m, cover } = cfg.list
  const show = !hide && cover.enabled && cover.modes.includes(table ? 'markdown_table' : 'markdown_style')
  const limit = table ? m.tableLimit : m.styleLimit
  const size = table ? m.tableCoverPx : m.styleCoverPx
  const lines = ['# 🎵 歌单 · ' + rows.length + ' 首']
  if (table)
    lines.push(
      '|序号|' + (show ? '封面|' : '') + '歌曲|歌手|时长|',
      '|---|' + (show ? '---|' : '') + '---|---|---|',
    )
  for (const row of rows.slice(0, limit)) {
    const { name, ordinal, artist, publicCover: url, platform } = row
    const art = url
      ? `![#${size}px #${size}px](${url.replace(/[()|]/g, (c) => '%' + c.charCodeAt(0).toString(16))})`
      : '—'
    const title = action((table ? '' : ordinal + '. ') + clean(name), String(ordinal), m.songLink && !demo)
    const info = clean(artist) + ' · ' + (labels[platform] || platform)
    if (table)
      lines.push(
        '|' +
          ordinal +
          '|' +
          (show ? art + '|' : '') +
          title +
          '|' +
          info +
          '|' +
          duration(row.duration) +
          '|',
      )
    else lines.push('#### ' + title, ...(show ? [art] : []), duration(row.duration) + ' · ' + info, '')
  }
  const i = cfg.interaction
  if (!demo) {
    lines.push('', `请在 ${i.timeoutSec} 秒内回复序号，例如 @机器人 1`)
    if (i.showExitHint && i.exitWords.length)
      lines.push('退出选歌 · ' + action(clean(i.exitWords.join(' / ')), i.exitWords[0], m.exitLink))
  }
  if (m.showVersion)
    lines.push('> ' + version + ' · ' + new Date().toLocaleString('zh-CN') + ' · ' + repository)
  return lines.join('\n')
}
export function text(rows: Track[], cfg: RuntimeConfig) {
  const { separator, alignTabs } = cfg.list.text
  const sep = separator.replaceAll('${tab}', '\t')
  const grid = rows.map((t) => [
    String(t.ordinal),
    t.name,
    t.artist,
    t.album,
    duration(t.duration),
    labels[t.platform] || t.platform,
  ])
  const width = (s: string) => [...s].reduce((n, c) => n + (c.charCodeAt(0) > 255 ? 2 : 1), 0)
  const widths = grid[0].map((_, i) => Math.max(...grid.map((row) => width(row[i]))))
  return grid
    .map((row) =>
      row.map((v, i) => (sep === '\t' && alignTabs ? v + ' '.repeat(widths[i] - width(v)) : v)).join(sep),
    )
    .join('\n')
}
