import { Schema as S } from 'koishi'
import { commandIds, commands, choices, flag, num, str } from './common'

export const backend = S.object({
  serverSelect: S.union([...commands, S.const('multiple').description('🚀 multiple · 同时启用多个点歌后端')])
    .role('radio')
    .default('multiple')
    .description('🌐 选择点歌后端。单选时仅注册对应指令，多后端可在下方选择需要的入口。'),
}).description('🌐 点歌后端选择')

export const multiple = S.object({
  serverSelect: S.const('multiple').default('multiple'),
  enabledCommands: S.array(S.union(commands))
    .role('checkbox')
    .default([...commandIds])
    .description('✅ 启用的点歌指令。Lazer 点歌还需启用至少一个 Lua 平台扩展。'),
  middlewareServerSelect: S.union(commands)
    .role('radio')
    .default('command6')
    .description('🎴 多后端模式下，选择由哪个入口处理 OneBot 音乐卡片。请同时启用所选指令。'),
}).description('🚀 多后端设置')

const fieldTypes = [
  ['text', '📝 文字'],
  ['image', '🖼️ 图片'],
  ['audio', '🔊 语音'],
  ['video', '🎬 视频'],
  ['file', '📄 文件'],
] as const
const defaults: [string, string, (typeof fieldTypes)[number][0]][] = [
  ['name', '🎵 歌曲名称', 'text'],
  ['id', '🔢 歌曲 ID', 'text'],
  ['artist', '🎤 歌手', 'text'],
  ['album', '💿 所属专辑', 'text'],
  ['platform', '🌐 音乐平台', 'text'],
  ['url', '🔗 下载链接', 'text'],
  ['pic', '🖼️ 歌曲封面', 'image'],
  ['quality', '🎼 音质', 'text'],
  ['pay', '💳 是否付费', 'text'],
  ['lrc', '📝 歌词', 'text'],
  ['url', '🔊 语音', 'audio'],
  ['url', '📄 音乐文件', 'file'],
]
export function command(name: string, count: number, lua = false) {
  return {
    name: str(
      '🎵 自定义指令名称，例如 <code>' +
        name +
        ' 晴天</code>。' +
        (lua ? '<br>📦 请先在「Lua 平台扩展」页面安装并启用扩展。指定平台可用 <code>-p kugou</code>。' : ''),
      name,
    ),
    length: num(
      '📋 搜索候选数量。' +
        (lua ? '多平台交替排列，最多返回此处设置的数量。' : '列表越长，生成和发送图片需要的时间越久。'),
      count,
      1,
      100,
    ),
    duration: num('⏳ 单曲时长上限（秒）。填 0 不限，已知时长超过上限时停止发送。', 1800),
    onebot: flag(
      lua
        ? '🎵 在常规字段之后发送网易云 OneBot 音乐卡片，其他扩展只发送所选字段。'
        : '🎵 在常规字段之后发送 OneBot 音乐卡片，支持网易云和 QQ 音乐。',
      !lua,
    ),
    tuwen: flag('🎴 发送 QQ 官方图文大卡片，需要适配器支持及公开的封面与分享地址。', !lua),
    rich: flag('🐧 在常规字段前发送 QQ RichUI 音乐卡片，需要客户端支持。', !lua).experimental(),
    fields: S.array(
      S.object({
        data: S.string().required().description('🔑 返回字段'),
        describe: str('📝 显示名称'),
        type: choices(fieldTypes).default('text').description('发送类型'),
        enable: flag('启用', true),
      }),
    )
      .role('table')
      .default(
        defaults
          .filter(([key, , type]) => !(lua && key === 'url' && type === 'text'))
          .map(([data, describe, type]) => ({
            data,
            describe,
            type,
            enable: data === 'url' ? type === (lua ? 'file' : 'text') : !['pay', 'lrc'].includes(data),
          })),
      )
      .description(
        '📊 选择单曲要发送的内容，可拖动调整顺序。<br>💡 歌词使用 <code>lrc</code>，封面使用 <code>pic</code>，语音或文件使用 <code>url</code>。' +
          (lua ? '<br>🔒 临时取流地址仅用于媒体发送。需要分享页面时请使用 <code>link</code>。' : ''),
      ),
    telegram: choices([
      ['legacy', '图文合并（长歌词可能超过限制）'],
      ['separate-lyrics', '歌词拆分，其他图文合并'],
      ['separate-image', '图片单发，文字拆分'],
    ])
      .role('radio')
      .default('separate-lyrics')
      .description('✈️ Telegram 图文发送策略。仅影响 Telegram 的图文合并，严格顺序模式下逐项发送。'),
  }
}
