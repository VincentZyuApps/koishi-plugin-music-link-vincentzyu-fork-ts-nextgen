import { Schema as S } from 'koishi'
import { flag, num, str, colors, choices, styles } from './common'

const modes = [
  ['text', '📄 文字'],
  ['puppeteer', '🎭 Puppeteer'],
  ['svg', '✨ SVG'],
  ['canvas', '🎨 Canvas'],
  ['markdown_table', '📊 QQ Markdown 表格'],
  ['markdown_style', '💫 QQ Markdown 分段'],
] as const

export const render = S.object({
  showGeneratingTip: flag('💬 生成歌单前发送「正在生成歌单…」，完成后尝试撤回。', true),
  renderMode: S.array(
    S.object({
      mode: choices(modes).required().description('渲染模式'),
      enabled: flag('启用', true),
    }),
  )
    .role('table')
    .default(modes.map(([mode]) => ({ mode, enabled: mode === 'canvas' || mode === 'markdown_style' })))
    .description(
      '🖼️ 按表格顺序发送已启用的歌单，每种模式只发送一次。<br>🐧 QQ Markdown 仅在 QQ 官方机器人上生效。<br>💡 未选择任何模式时尝试 SVG，全部失败时尝试文字。',
    ),
  strictOrderMode: flag('📋 按表格顺序依次渲染和发送。关闭后并行处理，先完成的歌单可能先发出。', true),
}).description('🖼️ 歌单渲染格式设置')

export const cover = S.object({
  addCoverInImage: flag(
    '💿 在图片歌单中显示每首歌曲的封面。<br>✅ 网易、落月和 Lazer 点歌均支持。单曲缺图时使用占位符，序号保持不变。<br>💡 QQ Markdown 封面在下方单独设置。',
    true,
  ),
  imageCoverSize: num('📐 图片歌单封面边长（px）。增大后可能自动减少每行列数。', 36, 20, 96),
  canvasShowCover: flag('🎨 在 Canvas 歌单中显示封面。', true),
  svgShowCover: flag('✨ 在 SVG 歌单中显示封面。', true),
  puppeteerShowCover: flag('🎭 在 Puppeteer 歌单中显示封面。', true),
  coverAllowedHosts: S.array(S.string())
    .default([])
    .description('🌐 额外信任的封面主机名，每行一个。通常留空，仅在自建音源使用独立图片域名时添加。'),
}).description('💿 歌曲封面显示设置')

export const palette = S.object({
  platformThemeColors: S.dict(S.string().role('color'))
    .default(colors)
    .description(
      '🌈 SVG 和 Canvas 歌单的平台标签颜色（#RRGGBB）。<br>🎵 netease 网易云、kugou 酷狗、bilibili 哔哩哔哩、spotube Spotube、youtube YouTube、tencent QQ 音乐。',
    ),
}).description('🌈 音乐平台主题色设置')

export const text = S.object({
  textListSeparator: str('📝 歌曲信息之间的分隔文本。<code>${tab}</code> 表示制表符。', '${tab}'),
  puppeteerApplySeparator: flag('🎭 Puppeteer 歌单也使用上方分隔符连接歌手和专辑。'),
  smartTabAlignment: flag('🎯 分隔符为制表符时，按中英文字符宽度补齐各列。', true),
}).description('📄 文字歌单设置')

export const markdown = S.object({
  markdownTableMaxDisplay: num('📊 表格模式最多展示的歌曲数。', 20, 1, 100),
  markdownTableShowCover: flag('🖼️ 在表格中增加封面列，仅引用公开 HTTPS 图片。', true),
  markdownTableCoverSize: num('📐 表格封面边长（px）。', 48, 16, 256),
  markdownStyleMaxDisplay: num('💫 分段模式最多展示的歌曲数。', 10, 1, 100),
  markdownStyleShowCover: flag('💿 在分段歌单中显示封面。带图消息发送失败时会重试无图版本。', true),
  markdownStyleCoverSize: num('📐 分段封面边长（px）。', 64, 16, 256),
  markdownSongUseInlineCommandLink: flag('🔗 点击歌名蓝字即可发送选歌序号，也可手动回复数字。', true),
  markdownExitUseInlineCommandLink: flag('🚪 点击退出提示蓝字发送第一个退出词。', true),
  markdownShowVersionInfo: flag('📊 在歌单末尾显示版本、生成时间和项目仓库。', true),
}).description('📝 QQ Markdown 歌单设置')

export const puppeteer = S.object({
  enablePuppeteerDarkMode: flag('🌙 启用 Puppeteer 暗色模式。'),
  backgroundImagePath: str('🏞️ 背景图片路径，适用于第二套样式，留空尝试已安装的背景资源。'),
  textFontPath: str('🔤 字体文件路径，留空尝试已安装的字体资源。'),
  imageStyle: choices([
    [styles[0], '🖤 原始黑白'],
    [styles[1], '🎐 现代思源宋体'],
    [styles[2], '🪟 扁平现代'],
  ])
    .role('radio')
    .default(styles[1])
    .description('🎭 截图样式，使用 <code>-i 1</code> 至 <code>-i 3</code> 临时切换。'),
  imageType: choices([
    ['png', 'PNG'],
    ['jpeg', 'JPEG'],
    ['webp', 'WebP'],
  ])
    .role('radio')
    .default('jpeg')
    .description('🖼️ 截图格式。'),
  screenshotQuality: num('📏 截图质量（0–100），仅影响 JPEG 和 WebP。', 50, 0, 100),
  puppeteerShowRenderInfo: flag('⏱️ 在图片后附上截图耗时和格式。', true),
  puppeteerShowVersionInfo: flag('📊 在图片底部显示版本和生成时间。', true),
}).description('🎭 Puppeteer 渲染图片歌单设置')

function graphics(name: string) {
  return {
    dark: flag('🌙 启用 ' + name + ' 暗色模式。也可使用 <code>-m dark</code> 临时预览。'),
    color: str('🎨 歌单主题色，默认使用 Koishi 紫。平台标签颜色请在上方单独调整。', '#7e57c2').role('color'),
    scale: S.number()
      .min(0.1)
      .max(10)
      .step(0.1)
      .default(2.5)
      .description('🔍 输出倍率，数值越大越清晰。超出像素上限时自动缩小。'),
    width: num('📐 歌单宽度（px），增加列数时建议同时增加宽度。', 666, 100, 2000),
    columns: num('📊 期望列数，空间不足时自动减少。', 3, 1, 10),
    order: choices([
      ['row-first', '➡️ 先左右再上下（按行）'],
      ['column-first', '⬇️ 先上下再左右（按列）'],
    ])
      .role('radio')
      .default('row-first')
      .description('🔢 歌曲序号排列方向。'),
    dividers: flag('📏 显示歌曲之间的分隔线。', true),
    background: flag('🎨 为歌曲添加圆角底纹。', true),
    font: flag('🔤 启用自定义字体。关闭时使用系统默认字体。', true),
    files: S.array(S.string()).default([]).description('📁 字体文件路径，每行一个。留空使用已安装的资源。'),
    families: S.array(S.string())
      .default(['LXGW WenKai Mono', 'Microsoft YaHei', 'Noto Sans CJK SC', 'sans-serif'])
      .description('🔠 字体族名称，按表格顺序依次尝试。'),
    timing: flag('⏱️ 在图片后附上渲染耗时和格式。', true),
    version: flag('📊 在图片底部显示版本、生成时间和缩放倍率。', true),
  }
}
const s = graphics('SVG'),
  c = graphics('Canvas')
export const svg = S.object({
  enableSvgDarkMode: s.dark,
  svgThemeColor: s.color,
  svgScale: s.scale,
  svgWidth: s.width,
  svgColumns: s.columns,
  svgColumnLayoutMode: s.order,
  svgShowSongDividers: s.dividers,
  svgShowSongBackground: s.background,
  svgEnableCustomFont: s.font,
  svgFontFiles: s.files,
  svgFontFamilies: s.families,
  svgShowRenderInfo: s.timing,
  svgShowVersionInfo: s.version,
}).description('✨ SVG 渲染设置')
export const canvas = S.object({
  canvasDarkMode: c.dark,
  canvasThemeColor: c.color,
  canvasScale: c.scale,
  canvasWidth: c.width,
  canvasColumns: c.columns,
  canvasColumnLayoutMode: c.order,
  canvasShowSongDividers: c.dividers,
  canvasShowSongBackground: c.background,
  canvasEnableCustomFont: c.font,
  canvasFontFiles: c.files,
  canvasFontFamilies: c.families,
  canvasShowRenderInfo: c.timing,
  canvasShowVersionInfo: c.version,
}).description('🎨 Canvas 渲染设置')
