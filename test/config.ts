import test from 'node:test'
import assert from 'node:assert/strict'
import { Schema } from 'koishi'
import { Config, normalize, usage } from '../src'
import { version, normalize as song } from '../src/core/types'
import { profiles } from '../src/config/quality'
import { filename } from '../src/delivery/media'
import { deliver } from '../src/delivery/send'
import { layout } from '../src/render/layout'
import { markdown } from '../src/render/markdown'
import { demo } from '../src/demo'

// v1 两个后端及三个动态音质项的顶层字段快照。运行测试无需安装 v1。
const original = `
enableQuote skipSongListSelection useRealAtRobot waitTimeout exitCommand menuExitCommandTip
showGeneratingTip renderMode strictOrderMode
textListSeparator puppeteerApplySeparator smartTabAlignment
markdownTableMaxDisplay markdownStyleMaxDisplay markdownSongUseInlineCommandLink
markdownExitUseInlineCommandLink markdownShowVersionInfo
enablePuppeteerDarkMode backgroundImagePath textFontPath imageStyle imageType screenshotQuality
addCoverInImage puppeteerShowRenderInfo puppeteerShowVersionInfo
enableSvgDarkMode svgThemeColor svgScale svgWidth svgColumns svgColumnLayoutMode
svgShowSongDividers svgShowSongBackground svgEnableCustomFont svgFontFiles svgFontFamilies
svgShowRenderInfo svgShowVersionInfo
canvasDarkMode canvasThemeColor canvasWidth canvasScale canvasColumns canvasColumnLayoutMode
canvasShowSongDividers canvasShowSongBackground canvasEnableCustomFont canvasFontFiles
canvasFontFamilies canvasShowRenderInfo canvasShowVersionInfo
serverSelect
command6 command6_searchListLength maxDuration command6_useProxy command6_usedAPI
command6_AddOnebotMusicCard command6_addQqTuwen command6_AddQqRichuiCard
command6_returnDataField command6_telegramCaptionMode
command9 command9_luoyueApiBaseUrl command9_platforms command9_searchListLength
command9_maxDuration command9_NeteaseMusicQuality command9_QQMusicQuality
command9_KugouMusicQuality command9_AutoDowngradeQuality command9_AddOnebotMusicCard
command9_addQqTuwen command9_AddQqRichuiCard command9_returnDataField
command9_telegramCaptionMode
isfigure isuppercase dataFieldSortMode
enablemiddleware enablePrependMiddleware enableWhitelist customWhitelist
middlewareDefaultSongIndex
enableFileDownload cacheDir autoCreateCacheDir deleteTempTime renameTempFile fileNameTemplate
fileNameKeepSpaces fileNameSlashReplacement fileTransferMode
verboseConsoleLog verboseFileLog
`
  .trim()
  .split(/\s+/)

test('完整保留 96 个 v1 字段及表格列名，序列化到控制台后仍能使用默认值', () => {
  const c = Config({})
  const restored = new Schema(JSON.parse(JSON.stringify(Config)))
  assert.equal(new Set(original).size, 96)
  assert.deepEqual(
    original.filter((k) => !Object.hasOwn(c, k)),
    [],
  )
  assert.deepEqual(restored({}), c)
  assert.deepEqual(Object.keys(c.command6_returnDataField[0]), ['data', 'describe', 'type', 'enable'])
  assert.deepEqual(Object.keys(c.customWhitelist[0]), ['viewType', 'enabled'])
  assert.deepEqual(Object.keys(c.renderMode[0]), ['mode', 'enabled'])
  assert.equal(c.exitCommand, '0, 不听了')
  assert.equal(c.enablePrependMiddleware, false)
  assert.equal(c.enableFileDownload, false)
  assert.equal(c.addCoverInImage, true)
  assert.equal(c.serverSelect, 'multiple')
  assert.deepEqual(c.enabledCommands, ['command6', 'command9', 'command10'])
  assert.equal(c.luaPluginAutoUpdate, false)
  assert.equal(c.luaPluginCheckUpdate, true)
  assert.equal(c.luaPluginReleaseTag, 'latest')
})

test('单后端只展示对应设置并自动接管卡片，隐藏分支不注册指令', () => {
  for (const [id, entry] of [
    ['command6', 'classic'],
    ['command9', 'luoyue'],
    ['command10', 'lua'],
  ] as const) {
    const c = Config({ serverSelect: id, enablemiddleware: true })
    assert.deepEqual(
      ['command6', 'command9', 'command10'].filter((key) => key in c),
      [id],
    )
    const runtime = normalize(c)
    assert.deepEqual(
      Object.keys(runtime.commands).filter(
        (k) => runtime.commands[k as keyof typeof runtime.commands].enabled,
      ),
      [entry],
    )
    assert.equal(runtime.onebot.target, entry)
  }
  const c = normalize(
    Config({
      serverSelect: 'command9',
      command6: 123,
      command9: '听歌',
      middlewareServerSelect: 'command10',
    }),
  )
  assert.equal(c.commands.classic.name, '网易点歌')
  assert.equal(c.commands.luoyue.name, '听歌')
  assert.equal(c.onebot.target, 'luoyue')
})

test('多后端、独立卡片目标和冲突校验', () => {
  const options = {
    enabledCommands: ['command9', 'command10'],
    middlewareServerSelect: 'command10',
    enablemiddleware: true,
  } as const
  const c = normalize(Config({ ...options, enabledCommands: [...options.enabledCommands] }))
  assert.equal(c.commands.classic.enabled, false)
  assert.equal(c.onebot.target, 'lua')
  assert.throws(
    () => normalize(Config({ enabledCommands: ['command9'], enablemiddleware: true })),
    /目标指令/,
  )
  assert.throws(() => normalize(Config({ command6: 'test', command10: 'TEST' })), /重复/)
  assert.throws(() => normalize(Config({ command9_platforms: [] })), /至少选择/)
  assert.throws(() => Config({ serverSelect: 'invalid' } as any))
  assert.throws(() => Config({ command9_QQMusicQuality: 9 } as any))
})

test('重载保留 0、false、空表、空字符串、全角逗号和独立的三套输出配置', () => {
  const config = Config({
    enableQuote: false,
    exitCommand: '0， 退出, 退出, , 取消',
    maxDuration: 0,
    command9_maxDuration: 111,
    command10_maxDuration: 222,
    command6_returnDataField: [],
    command9_returnDataField: [{ data: 'lrc', describe: '歌词', type: 'text', enable: false }],
    command10_returnDataField: [{ data: 'url', type: 'file', enable: true }],
    customWhitelist: [],
    fileNameSlashReplacement: '',
    strictOrderMode: false,
    deleteTempTime: 0,
    middlewareDefaultSongIndex: 0,
    renderMode: [],
    enableFileDownload: true,
    isuppercase: true,
    uppercaseAllPlatforms: true,
    command10_AddQqRichuiCard: true,
    command10_addQqTuwen: true,
    command10_AddOnebotMusicCard: true,
    command10_telegramCaptionMode: 'separate-image',
  })
  const cfg = normalize(Config(JSON.parse(JSON.stringify(config))))
  assert.deepEqual(cfg.interaction.exitWords, ['0', '退出', '取消'])
  assert.equal(cfg.interaction.quote, false)
  assert.deepEqual(
    Object.values(cfg.commands).map((i) => i.maxDurationSec),
    [0, 111, 222],
  )
  assert.deepEqual(cfg.commands.classic.output.fields, [])
  assert.deepEqual(cfg.commands.luoyue.output.fields, [
    { key: 'lrc', label: '歌词', type: 'text', enabled: false },
  ])
  assert.deepEqual(cfg.commands.lua.output, {
    fields: [{ key: 'url', label: '', type: 'file', enabled: true }],
    onebotCard: true,
    qqTuwen: true,
    qqRichUi: true,
    telegramCaption: 'separate-image',
  })
  assert.equal(cfg.output.uppercaseHost, 'all')
  assert.deepEqual(cfg.onebot.views, [])
  assert.equal(cfg.onebot.defaultIndex, 0)
  assert.equal(cfg.media.cleanupAfterSec, 0)
  assert.equal(cfg.media.saveToDisk, true)
  assert.equal(cfg.media.slashReplacement, '')
  assert.deepEqual(cfg.list.modes, [])
  assert.equal(cfg.list.execution, 'parallel')
  assert.deepEqual(normalize(Config({ exitCommand: '' })).interaction.exitWords, [])
})

test('图片封面总开关、独立 Markdown 尺寸、主题色和行列方向', async () => {
  const rows = await demo('classic', ['netease'])
  rows[0].publicCover = 'https://p1.music.126.net/img.png'
  const cfg = normalize(
    Config({
      addCoverInImage: false,
      markdownTableShowCover: false,
      markdownStyleCoverSize: 80,
      svgColumnLayoutMode: 'column-first',
      canvasColumnLayoutMode: 'row-first',
      platformThemeColors: { netease: '#123456' },
    }),
  )
  assert.deepEqual(cfg.list.cover.modes, ['markdown_style'])
  assert.doesNotMatch(markdown(rows, cfg, true), /img\.png/)
  assert.match(markdown(rows, cfg, false), /#80px #80px/)
  const a = layout(rows, cfg.list, 'canvas'),
    b = layout(rows, cfg.list, 'svg')
  assert.equal(a.thumb, 0)
  assert.equal(b.thumb, 0)
  assert.equal(b.items[0].chip, '#123456')
  assert.equal(a.items[0].y, a.items[1].y)
  assert.equal(b.items[0].x, b.items[1].x)
  assert.deepEqual(
    normalize(Config({ svgShowCover: false, puppeteerShowCover: false, markdownStyleShowCover: false })).list
      .cover.modes,
    ['canvas', 'markdown_table'],
  )
})

test('文件名使用可读时间并按配置处理空格和斜线', () => {
  const c = normalize(Config({ fileNameSlashReplacement: '', fileNameKeepSpaces: false })).media
  const t = song('classic', 'netease', { id: 1, name: 'A B', artist: 'C/D' })
  assert.match(filename(c, t, 'mp3'), /^A-B-CD-\d{8}-\d{6}\.mp3$/)
  assert.equal(filename({ ...c, filenameTemplate: '${name}', keepSpaces: true }, t, 'flac'), 'A B.flac')
})

test('严格顺序混排媒体与图文，共享下载并隐藏 Lua 取流链接', async () => {
  const c = normalize(
    Config({
      dataFieldSortMode: 'raw',
      command10_returnDataField: [
        { data: 'name', type: 'text' },
        { data: 'url', type: 'file' },
        { data: 'artist', type: 'text' },
        { data: 'url', type: 'audio' },
        { data: 'url', type: 'text' },
        { data: 'name', type: 'text' },
      ],
    }),
  )
  const t = song('lua', 'kugou', { id: 1, name: '晴天', artist: '歌手' })
  t.url = 'https://example.com/test.mp3'
  let loads = 0
  const sent: string[] = []
  const session: any = {
    platform: 'test',
    send: async (parts: any[]) => {
      sent.push(...parts.map((p) => (p.type === 'text' ? p.attrs.content.trim() : p.type)))
      return ['ok']
    },
  }
  await deliver(
    session,
    c,
    '',
    t,
    new AbortController().signal,
    async () => t,
    async () => {
      loads++
      return {
        data: Buffer.from('abc'),
        src: 'data:audio/mpeg;base64,YWJj',
        mime: 'audio/mpeg',
        name: 'a.mp3',
      }
    },
  )
  assert.deepEqual(sent, ['晴天', 'file', '歌手', 'audio', '晴天'])
  assert.equal(loads, 1)
})

test('usage 的版本、音质表和扩展入口与实现一致', () => {
  assert.ok(usage.includes(version))
  assert.match(usage, /\/music-link\/lua/)
  for (const p of Object.values(profiles)) for (const [, label] of p.levels) assert.ok(usage.includes(label))
})
