import { Schema as S } from 'koishi'
import { command } from './command'
import { choices, flag, num, str } from './common'
const c = command('Lazer点歌', 30, true)
export const lazer = S.object({
  command10: c.name,
  command10_searchListLength: c.length,
  command10_maxDuration: c.duration,
  command10_AddOnebotMusicCard: c.onebot,
  command10_addQqTuwen: c.tuwen,
  command10_AddQqRichuiCard: c.rich,
  command10_returnDataField: c.fields,
  command10_telegramCaptionMode: c.telegram,
}).description('🧩 Lazer 点歌返回设置')

export const extension = S.object({
  luaPluginDownloadSource: choices([
    ['auto', '自动比对 GitHub 和 Gitee'],
    ['github', 'GitHub'],
    ['gitee', 'Gitee'],
    ['local', '仅导入本地 ZIP'],
  ])
    .default('auto')
    .description(
      '📦 Lua 平台扩展下载源。新装不附带扩展，点歌不会自动安装。<br>💡 前往 [Lua 平台扩展](/music-link/lua) 管理平台、账号、音质和搜索顺序。',
    ),
  luaPluginReleaseTag: str(
    '🏷️ 扩展批次。默认跟随 latest，也可填写完整标签，例如 <code>lua-plugin-20261215-180000</code>。',
    'latest',
  ),
  luaPluginDownloadTimeout: num('⏱️ 下载单个扩展或清单的超时（毫秒）。', 30000, 1000, 120000),
  luaPluginCheckUpdate: flag('🔍 定期检查已安装扩展的更新，默认只提示。', true),
  luaPluginAutoUpdate: flag(
    '⬆️ 自动升级已安装的远程扩展。需开启检查更新，权限有变化时暂停，等待管理员确认。',
  ),
  luaPluginProxy: str(
    '🌐 扩展使用的可信 HTTP 代理，留空直连。也用于下载清单、原包、封面和音频。<br>⚠️ 代理须自行限制内网访问，不要填写账号密码。',
  ),
}).description('📦 Lua 平台扩展设置')
