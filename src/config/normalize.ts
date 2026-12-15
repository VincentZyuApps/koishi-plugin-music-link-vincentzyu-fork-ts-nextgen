import type { Config } from './index'
import { entries, type CommandId } from './common'
import { netease } from './netease'
import { luoyue } from './luoyue'
import { lazer } from './lazer'
import { proxyUrl } from '../infra/network'

type Fields = ReturnType<typeof netease>['command6_returnDataField']

// Koishi 保留未选分支的旧值。只消费当前分支，未选的入口使用独立的默认值。
export function normalize(input: Config) {
  const c = structuredClone(input)
  const many = c.serverSelect === 'multiple'
  const enabled = new Set<CommandId>(many ? c.enabledCommands : [c.serverSelect])
  const target = many ? c.middlewareServerSelect : c.serverSelect
  if (c.enablemiddleware && !enabled.has(target))
    throw Error('OneBot 音乐卡片的目标指令尚未启用，请调整 middlewareServerSelect 或 enabledCommands。')

  const cloud = many || c.serverSelect === 'command6' ? c : netease({})
  const moon = many || c.serverSelect === 'command9' ? c : luoyue({})
  const extensions = many || c.serverSelect === 'command10' ? c : lazer({})
  function fields(rows: Fields) {
    return rows.map(({ data, describe, type, enable }) => ({
      key: data.trim(),
      label: describe,
      type,
      enabled: enable,
    }))
  }
  const commands = {
    classic: {
      enabled: enabled.has('command6'),
      name: cloud.command6.trim(),
      searchLimit: cloud.command6_searchListLength,
      maxDurationSec: cloud.maxDuration,
      useProxy: cloud.command6_useProxy,
      linkApi: cloud.command6_usedAPI,
      output: {
        onebotCard: cloud.command6_AddOnebotMusicCard,
        qqTuwen: cloud.command6_addQqTuwen,
        qqRichUi: cloud.command6_AddQqRichuiCard,
        telegramCaption: cloud.command6_telegramCaptionMode,
        fields: fields(cloud.command6_returnDataField),
      },
    },
    luoyue: {
      enabled: enabled.has('command9'),
      name: moon.command9.trim(),
      searchLimit: moon.command9_searchListLength,
      maxDurationSec: moon.command9_maxDuration,
      baseUrl: moon.command9_luoyueApiBaseUrl.trim(),
      platforms: [...new Set(moon.command9_platforms)],
      quality: {
        netease: moon.command9_NeteaseMusicQuality,
        tencent: moon.command9_QQMusicQuality,
        kugou: moon.command9_KugouMusicQuality,
      },
      autoDowngrade: moon.command9_AutoDowngradeQuality,
      output: {
        onebotCard: moon.command9_AddOnebotMusicCard,
        qqTuwen: moon.command9_addQqTuwen,
        qqRichUi: moon.command9_AddQqRichuiCard,
        telegramCaption: moon.command9_telegramCaptionMode,
        fields: fields(moon.command9_returnDataField),
      },
    },
    lua: {
      enabled: enabled.has('command10'),
      name: extensions.command10.trim(),
      searchLimit: extensions.command10_searchListLength,
      maxDurationSec: extensions.command10_maxDuration,
      output: {
        onebotCard: extensions.command10_AddOnebotMusicCard,
        qqTuwen: extensions.command10_addQqTuwen,
        qqRichUi: extensions.command10_AddQqRichuiCard,
        telegramCaption: extensions.command10_telegramCaptionMode,
        fields: fields(extensions.command10_returnDataField),
      },
    },
  }
  const names = new Set<string>()
  for (const entry of Object.values(commands)) {
    if (!entry.enabled) continue
    const key = entry.name.toLowerCase()
    if (!key || /\s/.test(key) || names.has(key)) throw Error('点歌指令名称为空、含空格或重复')
    names.add(key)
  }
  if (commands.luoyue.enabled && !commands.luoyue.platforms.length) throw Error('落月至少选择一个平台')
  const modes: string[] = []
  if (c.addCoverInImage) {
    if (c.canvasShowCover) modes.push('canvas')
    if (c.svgShowCover) modes.push('svg')
    if (c.puppeteerShowCover) modes.push('puppeteer')
  }
  if (c.markdownTableShowCover) modes.push('markdown_table')
  if (c.markdownStyleShowCover) modes.push('markdown_style')
  return {
    instance: c.instance.trim(),
    commands,
    lua: {
      proxy: proxyUrl(c.luaPluginProxy),
      download: {
        source: c.luaPluginDownloadSource,
        release: c.luaPluginReleaseTag.trim(),
        timeoutMs: c.luaPluginDownloadTimeout,
        checkUpdates: c.luaPluginCheckUpdate,
        autoUpdate: c.luaPluginAutoUpdate,
      },
    },
    interaction: {
      quote: c.enableQuote,
      skipSelection: c.skipSongListSelection,
      mentionBot: c.useRealAtRobot,
      timeoutSec: c.waitTimeout,
      exitWords: [
        ...new Set(
          c.exitCommand
            .split(/[,，]/)
            .map((v) => v.trim())
            .filter(Boolean),
        ),
      ],
      showExitHint: c.menuExitCommandTip,
      showGeneratingHint: c.showGeneratingTip,
    },
    list: {
      modes: c.renderMode,
      execution: c.strictOrderMode ? ('serial' as const) : ('parallel' as const),
      cover: { enabled: modes.length > 0, modes, sizePx: c.imageCoverSize, hosts: c.coverAllowedHosts },
      platformColors: c.platformThemeColors,
      text: { separator: c.textListSeparator, alignTabs: c.smartTabAlignment },
      markdown: {
        tableLimit: c.markdownTableMaxDisplay,
        styleLimit: c.markdownStyleMaxDisplay,
        tableCoverPx: c.markdownTableCoverSize,
        styleCoverPx: c.markdownStyleCoverSize,
        songLink: c.markdownSongUseInlineCommandLink,
        exitLink: c.markdownExitUseInlineCommandLink,
        showVersion: c.markdownShowVersionInfo,
      },
      svg: {
        dark: c.enableSvgDarkMode,
        themeColor: c.svgThemeColor,
        scale: c.svgScale,
        widthPx: c.svgWidth,
        columns: c.svgColumns,
        fillOrder: c.svgColumnLayoutMode,
        showDividers: c.svgShowSongDividers,
        showBackground: c.svgShowSongBackground,
        font: { enabled: c.svgEnableCustomFont, files: c.svgFontFiles, families: c.svgFontFamilies },
        showTiming: c.svgShowRenderInfo,
        showVersion: c.svgShowVersionInfo,
      },
      canvas: {
        dark: c.canvasDarkMode,
        themeColor: c.canvasThemeColor,
        scale: c.canvasScale,
        widthPx: c.canvasWidth,
        columns: c.canvasColumns,
        fillOrder: c.canvasColumnLayoutMode,
        showDividers: c.canvasShowSongDividers,
        showBackground: c.canvasShowSongBackground,
        font: { enabled: c.canvasEnableCustomFont, files: c.canvasFontFiles, families: c.canvasFontFamilies },
        showTiming: c.canvasShowRenderInfo,
        showVersion: c.canvasShowVersionInfo,
      },
      puppeteer: {
        useSeparator: c.puppeteerApplySeparator,
        dark: c.enablePuppeteerDarkMode,
        backgroundPath: c.backgroundImagePath,
        fontPath: c.textFontPath,
        style: c.imageStyle,
        format: c.imageType,
        quality: c.screenshotQuality,
        showTiming: c.puppeteerShowRenderInfo,
        showVersion: c.puppeteerShowVersionInfo,
      },
    },
    output: {
      forward: c.isfigure,
      uppercaseHost: !c.isuppercase
        ? ('off' as const)
        : c.uppercaseAllPlatforms
          ? ('all' as const)
          : ('qq' as const),
      order: c.dataFieldSortMode,
    },
    onebot: {
      enabled: c.enablemiddleware,
      target: entries[target],
      prepend: c.enablePrependMiddleware,
      filterViews: c.enableWhitelist,
      defaultIndex: c.middlewareDefaultSongIndex,
      views: c.customWhitelist.map(({ viewType, enabled }) => ({ view: viewType, enabled })),
    },
    media: {
      saveToDisk: c.enableFileDownload,
      cacheDir: c.cacheDir,
      createCacheDir: c.autoCreateCacheDir,
      cleanupAfterSec: c.deleteTempTime,
      useTemplate: c.renameTempFile,
      filenameTemplate: c.fileNameTemplate,
      keepSpaces: c.fileNameKeepSpaces,
      slashReplacement: c.fileNameSlashReplacement,
      transfer: c.fileTransferMode,
      maxMiB: c.maxDownloadSize,
    },
    assets: { download: c.enableAssetDownload, directory: c.assetDir },
    logging: { verbose: c.verboseConsoleLog, saveLastList: c.verboseFileLog },
  }
}
export type RuntimeConfig = ReturnType<typeof normalize>
