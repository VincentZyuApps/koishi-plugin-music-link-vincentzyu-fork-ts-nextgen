import { Schema as S } from 'koishi'
import { flag, num, str, choices } from './common'

export const basic = S.object({
  enableQuote: flag('💬 引用触发点歌的消息，方便在群聊中找到自己的歌单。', true),
  skipSongListSelection: flag(
    '⏭️ 跳过选歌，直接发送第一首歌曲。<br>💡 偶尔想跳过时，可在指令中加 <code>-s</code>。',
  ),
  useRealAtRobot: flag('🤖 在选歌提示里使用真实的 @机器人 消息段。QQ 官方机器人仍使用文字提示。', true),
  waitTimeout: num('⏱️ 允许用户回复歌曲序号的等待时间，超时后结束本次选歌。', 45, 1).role('s'),
  exitCommand: str(
    '🚪 退出选歌的指令，多个指令用逗号分隔。<br>📝 例如 <code>0, 不听了, 退出, 取消</code>。留空可关闭退出词。',
    '0, 不听了',
  ),
  menuExitCommandTip: flag('💡 在歌单末尾提示退出方式。关闭提示后退出词依然有效。', true),
}).description('⚙️ 基础指令设置')

export const output = S.object({
  isfigure: flag('📦 将图文合并转发，仅对 OneBot 和 Red 生效。语音、视频和文件单独发送。'),
  isuppercase: flag('🔠 将文字中链接的域名转成大写，默认仅影响 QQ 官方机器人。'),
  uppercaseAllPlatforms: flag('🌐 将上方的域名大写功能扩展到所有平台，需先开启 isuppercase。'),
  dataFieldSortMode: choices([
    ['text', '📝 文字优先'],
    ['image', '🖼️ 图片优先'],
    ['raw', '📋 严格按返回字段表顺序'],
  ])
    .role('radio')
    .default('text')
    .description(
      '📐 单曲消息的发送顺序。前两种模式均将语音、视频、文件排在图文之后。<br>💡 严格顺序下逐项发送，不合并转发，平台卡片仍单独处理。',
    ),
}).description('💬 更多 Bot 发送的音乐消息细节设置')

export const middleware = S.object({
  enablemiddleware: flag(
    '🎴 自动解析 OneBot 分享的音乐卡片。<br>⚠️ 同时启用多个点歌插件时，建议只让其中一个处理卡片。',
  ),
  enablePrependMiddleware: flag('⚡ 使用前置中间件。其他中间件先处理了卡片时，可以尝试开启。'),
  enableWhitelist: flag('🎯 只处理下表允许的卡片视图，关闭后仍会核对音乐类型。', true),
  customWhitelist: S.array(
    S.object({
      viewType: str('卡片视图', 'music'),
      enabled: flag('启用', true),
    }),
  )
    .role('table')
    .default([
      { viewType: 'music', enabled: true },
      { viewType: 'news', enabled: false },
    ])
    .description(
      '📋 卡片视图白名单。单曲通常使用 <code>music</code>，<code>*</code> 匹配所有视图。<br>💡 启用白名单并清空表格将拒绝所有卡片。',
    ),
  middlewareDefaultSongIndex: num(
    '🔢 按歌名搜索时默认选择的序号。填 0 让用户手动选择，网易云 ID 直点不受影响。',
    1,
    0,
    10,
  ),
}).description('🎴 OneBot 音乐卡片中间件设置')

export const download = S.object({
  enableFileDownload: flag('📥 将音乐文件保存到本地缓存目录。默认使用内存，关闭写盘仍可发送媒体。'),
  cacheDir: str('📁 缓存目录，留空使用当前实例的 cache 目录。'),
  autoCreateCacheDir: flag('📂 自动创建缺少的缓存目录。关闭时请提前建好目录。', true),
  deleteTempTime: num('🗑️ 本地文件清理延迟（秒）。填 0 或负数保留文件，请注意磁盘空间。', 300, -86400),
  renameTempFile: flag('✏️ 按下方模板生成文件名，关闭后使用随机名称。', true),
  fileNameTemplate: str(
    '📄 文件名模板，扩展名自动追加。<br>🎵 ${name} 歌名、${artist} 歌手、${id} 歌曲 ID、${quality} 音质、${platform} 平台、${time} 本地时间（YYYYMMDD-HHMMSS）。',
    '${name}-${artist}-${time}',
  ),
  fileNameKeepSpaces: flag('🔤 保留文件名中的空格。关闭时将空白替换为横杠。'),
  fileNameSlashReplacement: str('✂️ 文件名中的斜杠替换字符。可填 &、_、逗号等，留空表示删除。', '-'),
  fileTransferMode: choices([
    ['base64', '📦 Base64 · 跨设备或容器'],
    ['localPath', '📁 本地路径 · 共享目录'],
  ])
    .role('radio')
    .default('base64')
    .description('📡 发送文件的传输方式。使用本地路径需开启写盘且协议端可访问同一目录，否则请用 Base64。'),
  maxDownloadSize: num('📏 单曲下载大小上限（MiB），超过后停止下载。', 80, 1, 256),
}).description('⬇️ 音乐文件下载设置')

export const assets = S.object({
  enableAssetDownload: flag('📥 启动时校验并补齐约 52 MB 的可选字体和背景。未下载时可使用系统字体。'),
  assetDir: str('📁 字体与背景资源目录，留空使用本插件的默认资源目录。'),
}).description('📁 字体与背景资源设置')

export const debug = S.object({
  instance: str(
    '🏷️ 实例标识，留空使用加载路径。多实例建议设置不同的固定标识。<br>⚠️ 修改标识会切换扩展和账号数据目录。',
  ),
  verboseConsoleLog: flag('🐛 在控制台输出点歌入口和候选数量等调试信息。'),
  verboseFileLog: flag(
    '📝 将最近一次歌单摘要保存到实例的 log/songlist-latest.json，不写入取流地址和登录信息。',
  ),
}).description('🔧 实例与调试设置')
