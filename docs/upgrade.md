# 📋 从 alpha.1 升级到 alpha.2

alpha.2 采用 Koishi 分区表单，字段直接写在插件实例下。原有嵌套自定义项不会自动转换。保持同一 `instance` 和数据目录即可继续使用已安装的 Lua 平台扩展。未手动指定标识时，请保持实例的加载路径不变。

1. 备份当前实例的自定义配置，记下指令名、启用状态、代理、音质和返回字段。
2. 在同一个实例里根据下表重设，核对后移除旧的嵌套项。若曾禁用某个入口，请务必检查 `enabledCommands`。
3. 保存重载后，用 `网易点歌 -t` 或你实际启用的指令加 `-t` 预览。到「Lua 平台扩展」核对已安装的平台及状态。

> 💡 v1 用户可以沿用熟悉的字段名。v2 不会尝试从旧包读取配置或账号。请勿把包含账号数据的目录提交到 Git。

## 🌐 后端及返回字段

| alpha.1 | alpha.2 |
| --- | --- |
| `commands.classic` | 网易，使用 `command6` 前缀 |
| `commands.luoyue` | 落月，使用 `command9` 前缀 |
| `commands.lua` | Lazer，使用 `command10` 前缀 |
| 三组指令的 `enabled` | `serverSelect` 单选入口，或使用 `multiple` 并在 `enabledCommands` 勾选 |
| `name` | 直接填写 `command6`、`command9`、`command10` |
| `searchLimit` | 前缀加 `_searchListLength` |
| `maxDurationSec` | 网易用 `maxDuration`，其余用 `command9_maxDuration`、`command10_maxDuration` |
| `output.onebotCard`、`output.qqTuwen`、`output.qqRichUi` | 前缀加 `_AddOnebotMusicCard`、`_addQqTuwen`、`_AddQqRichuiCard` |
| `output.telegramCaption` | 前缀加 `_telegramCaptionMode` |
| `output.fields` | 前缀加 `_returnDataField`。将列 `key / label / type / enabled` 改为 `data / describe / type / enable` |
| 网易 `useProxy`、`linkApi` | `command6_useProxy`、`command6_usedAPI` |
| 落月 `baseUrl`、`platforms` | `command9_luoyueApiBaseUrl`、`command9_platforms` |
| 落月 `quality.netease / tencent / kugou` | `command9_NeteaseMusicQuality`、`command9_QQMusicQuality`、`command9_KugouMusicQuality` |
| 落月 `autoDowngrade` | `command9_AutoDowngradeQuality` |

## 💬 交互、卡片与日志

| alpha.1 | alpha.2 |
| --- | --- |
| `interaction.quote / skipSelection / mentionBot` | `enableQuote / skipSongListSelection / useRealAtRobot` |
| `interaction.timeoutSec / exitWords` | `waitTimeout / exitCommand`，数组改为逗号分隔的字符串，例如 `0, 不听了` |
| `interaction.showExitHint / showGeneratingHint` | `menuExitCommandTip / showGeneratingTip` |
| `output.forward / order` | `isfigure / dataFieldSortMode`。选 `raw` 时逐项发送，媒体也按表格位置发送 |
| `output.uppercaseHost` | `off` 关闭 `isuppercase`，`qq` 仅开启它，`all` 再开启 `uppercaseAllPlatforms` |
| `onebot.enabled / prepend / filterViews` | `enablemiddleware / enablePrependMiddleware / enableWhitelist`。前置监听现在默认关闭 |
| `onebot.target` | 单选自动跟随，多后端用 `middlewareServerSelect`，值改为对应的 `command6 / command9 / command10` |
| `onebot.defaultIndex / views` | `middlewareDefaultSongIndex / customWhitelist`，将 `view` 列改为 `viewType`，保留 `enabled` |
| `logging.verbose / saveLastList` | `verboseConsoleLog / verboseFileLog` |

## 🖼️ 歌单、封面和渲染

| alpha.1 | alpha.2 |
| --- | --- |
| `list.modes / execution` | `renderMode` 保持 `mode / enabled` 两列。串行开启 `strictOrderMode`，并行关闭 |
| `list.cover.enabled / modes` | `addCoverInImage` 控制图片，再分别设 `svgShowCover / canvasShowCover / puppeteerShowCover`。两种 Markdown 使用 `markdownTableShowCover / markdownStyleShowCover` |
| `list.cover.sizePx / hosts` | `imageCoverSize / coverAllowedHosts` |
| `list.platformColors` | `platformThemeColors` |
| `list.text.separator / alignTabs` | `textListSeparator / smartTabAlignment` |
| `list.markdown.tableLimit / styleLimit` | `markdownTableMaxDisplay / markdownStyleMaxDisplay` |
| `list.markdown.tableCoverPx / styleCoverPx` | `markdownTableCoverSize / markdownStyleCoverSize` |
| `list.markdown.songLink / exitLink / showVersion` | `markdownSongUseInlineCommandLink / markdownExitUseInlineCommandLink / markdownShowVersionInfo` |
| `list.puppeteer.useSeparator / dark` | `puppeteerApplySeparator / enablePuppeteerDarkMode` |
| `list.puppeteer.backgroundPath / fontPath` | `backgroundImagePath / textFontPath` |
| `list.puppeteer.style / format / quality` | `imageStyle / imageType / screenshotQuality` |
| `list.svg.dark / list.canvas.dark` | `enableSvgDarkMode / canvasDarkMode` |

对 `list.svg` 和 `list.canvas` 中的其余选项，将前缀 `svg` 或 `canvas` 和下表的后缀直接拼接，例如 `svgWidth`、`canvasFontFiles`。

| 原字段 | 新后缀 |
| --- | --- |
| `themeColor / scale / widthPx / columns` | `ThemeColor / Scale / Width / Columns` |
| `fillOrder` | `ColumnLayoutMode`，现在 `row-first` 按行、`column-first` 按列。若想保留 alpha.1 的视觉顺序，请互换这两个值 |
| `showDividers / showBackground` | `ShowSongDividers / ShowSongBackground` |
| `font.enabled / files / families` | `EnableCustomFont / FontFiles / FontFamilies` |
| `showTiming / showVersion` | `ShowRenderInfo / ShowVersionInfo`，耗时默认显示。Puppeteer 同样使用此规则，例如 `puppeteerShowRenderInfo` |

## 📦 下载与 Lua 平台扩展

| alpha.1 | alpha.2 |
| --- | --- |
| `lua.proxy` | `luaPluginProxy` |
| `lua.download.source / release / timeoutMs` | `luaPluginDownloadSource / luaPluginReleaseTag / luaPluginDownloadTimeout` |
| `lua.download.checkUpdates / autoUpdate` | `luaPluginCheckUpdate / luaPluginAutoUpdate` |
| `media.saveToDisk / cacheDir / createCacheDir` | `enableFileDownload / cacheDir / autoCreateCacheDir` |
| `media.cleanupAfterSec / useTemplate / filenameTemplate` | `deleteTempTime / renameTempFile / fileNameTemplate` |
| `media.keepSpaces / slashReplacement` | `fileNameKeepSpaces / fileNameSlashReplacement` |
| `media.transfer / maxMiB` | `fileTransferMode / maxDownloadSize` |
| `assets.download / directory` | `enableAssetDownload / assetDir` |

🗓️ 文件名模板默认为 `${name}-${artist}-${time}`，时间使用服务器本地的 `YYYYMMDD-HHMMSS`。想保留旧默认文件名时，请设置 `fileNameTemplate` 为 `${name} - ${artist}` 并开启 `fileNameKeepSpaces`。

[返回使用说明](../readme.md)
