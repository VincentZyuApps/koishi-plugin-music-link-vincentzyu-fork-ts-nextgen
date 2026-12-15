import { Schema as S } from 'koishi'

const flag = (label: string, on = false) => S.boolean().default(on).description(label)
const num = (label: string, value: number, min = 0, max = 86400) =>
  S.number().min(min).max(max).step(1).default(value).description(label)
const str = (label: string, value = '') => S.string().default(value).description(label)
const choice = <T extends string>(label: string, options: readonly T[], value: T) =>
  S.union(options.map((v) => S.const(v)))
    .default(value)
    .description(label)
export const colors: Record<string, string> = {
  netease: '#E4393C',
  kugou: '#2F86FF',
  bilibili: '#FB7299',
  spotube: '#00897B',
  youtube: '#FF0033',
  tencent: '#31C27C',
}
export const labels: Record<string, string> = {
  netease: '网易',
  kugou: '酷狗',
  bilibili: 'B站',
  spotube: 'Spotube',
  youtube: 'YT',
  tencent: 'QQ',
}
export const qualities = {
  netease: [1, 2, 3, 4, 5, 6, 7, 8, 9],
  tencent: [4, 8, 10, 11, 12, 14],
  kugou: ['128', '320', 'flac', 'high'],
}
export const links: Record<string, string> = {
  'api.qijieya.cn': 'https://api.qijieya.cn/meting/?type=url&id=',
  'api.injahow.cn': 'https://api.injahow.cn/meting/?type=url&id=',
  'meting.jmstrand.cn': 'https://meting.jmstrand.cn/?type=url&id=',
  'metingapi.nanorocky.top': 'https://metingapi.nanorocky.top/?server=netease&type=url&id=',
}
const engines = ['canvas', 'markdown_style', 'svg', 'puppeteer', 'markdown_table']
export const styles = ['ORIGIN_BLACK_WHITE', 'MODERN_SOURCE_HANS_SERIF', 'FLAT_MODERN']
const defaults: [string, string, 'text' | 'image' | 'file' | 'audio'][] = [
  ['name', '歌曲', 'text'],
  ['id', '歌曲 ID', 'text'],
  ['artist', '歌手', 'text'],
  ['album', '专辑', 'text'],
  ['quality', '音质', 'text'],
  ['pic', '封面', 'image'],
  ['url', '下载链接', 'text'],
  ['url', '文件', 'file'],
  ['url', '语音', 'audio'],
  ['lrc', '歌词', 'text'],
  ['pay', '付费', 'text'],
]
function command(name: string, count: number, extension = false) {
  return {
    enabled: flag('启用入口', true),
    name: str('指令名', name),
    searchLimit: num('候选数量', count, 1, 100),
    maxDurationSec: num('单曲时长上限（秒，0 不限）', 1800),
    output: S.object({
      onebotCard: flag('OneBot 音乐卡片', !extension),
      qqTuwen: flag('QQ 图文卡片', !extension),
      qqRichUi: flag('QQ RichUI（实验）', !extension),
      telegramCaption: choice(
        'Telegram 图文策略',
        ['legacy', 'separate-lyrics', 'separate-image'],
        'separate-lyrics',
      ),
      fields: S.array(
        S.object({
          key: S.string().required().description('字段'),
          label: str('说明'),
          type: choice('类型', ['text', 'image', 'audio', 'video', 'file'], 'text'),
          enabled: flag('启用', true),
        }),
      )
        .role('table')
        .default(
          defaults
            .filter(([key, , type]) => !(extension && key === 'url' && type === 'text'))
            .map(([key, label, type]) => ({
              key,
              label,
              type,
              enabled: key === 'url' ? type === (extension ? 'file' : 'text') : !['pay', 'lrc'].includes(key),
            })),
        )
        .description('单曲结果，按表格顺序处理。Lua 取流仅用于媒体发送'),
    }).description('单曲发送'),
  }
}
function graphics(label: string) {
  return S.object({
    dark: flag('深色主题'),
    themeColor: str('主题色', '#7e57c2').role('color'),
    scale: S.number().min(0.1).max(10).step(0.1).default(2.5).description('输出倍率，过大时按像素预算缩小'),
    widthPx: num('画布宽度', 666, 180, 2000),
    columns: num('期望列数', 3, 1, 10),
    fillOrder: choice('排列方向，row-first 为先填满一列', ['row-first', 'column-first'], 'row-first'),
    showDividers: flag('分隔线', true),
    showBackground: flag('底纹', true),
    font: S.object({
      enabled: flag('自定义字体', true),
      files: S.array(S.string()).default([]).description('字体路径，留空使用已安装资源'),
      families: S.array(S.string())
        .default(['LXGW WenKai Mono', 'Microsoft YaHei', 'Noto Sans CJK SC', 'sans-serif'])
        .description('字体族'),
    }).description('字体'),
    showTiming: flag('显示耗时'),
    showVersion: flag('版本与生成时间', true),
  }).description(label)
}

export const Config = S.object({
  instance: str('实例标识，留空使用加载路径。多个实例请指定不同的固定标识'),
  commands: S.object({
    classic: S.object({
      ...command('网易点歌', 50),
      useProxy: flag('通过 Apifox Web Proxy 请求网易云'),
      linkApi: choice('直链接口', Object.keys(links), 'api.qijieya.cn'),
    }).description('经典网易'),
    luoyue: S.object({
      ...command('落月点歌', 60),
      baseUrl: str('API 根地址，酷狗需要支持该平台的服务', 'https://api.vkeys.cn'),
      platforms: S.array(S.union(['netease', 'tencent', 'kugou']))
        .default(['netease', 'tencent'])
        .description('平台与聚合顺序'),
      quality: S.object({
        netease: S.union(qualities.netease.map((n) => S.const(n)))
          .default(5)
          .description('网易云'),
        tencent: S.union(qualities.tencent.map((n) => S.const(n)))
          .default(10)
          .description('QQ 音乐'),
        kugou: S.union(qualities.kugou).default('320').description('酷狗'),
      }).description('音质'),
      autoDowngrade: flag('媒体不可用时自动降低音质', true),
    }).description('落月'),
    lua: S.object(command('Lazer点歌', 30, true)).description('Lua 平台扩展，启用扩展后注册'),
  }).description('点歌指令'),
  lua: S.object({
    proxy: str('扩展与下载使用的可信 HTTP 代理，留空直连。代理需自行禁止访问内网地址。'),
    download: S.object({
      source: choice('下载源', ['auto', 'github', 'gitee', 'local'], 'auto'),
      release: str('批次，latest 或完整标签', 'latest'),
      timeoutMs: num('下载超时（毫秒）', 30000, 1000, 120000),
      checkUpdates: flag('检查已安装扩展的更新', true),
      autoUpdate: flag('自动更新已安装的远程扩展，权限变化时暂停'),
    }).description('下载偏好'),
  }).description('Lua 平台扩展'),
  interaction: S.object({
    quote: flag('引用触发消息', true),
    skipSelection: flag('跳过选歌'),
    mentionBot: flag('提示中提及机器人', true),
    timeoutSec: num('等待秒数', 45, 1),
    exitWords: S.array(S.string()).default(['0', '不听了']).description('退出词'),
    showExitHint: flag('提示退出方式', true),
    showGeneratingHint: flag('展示并撤回生成提示', true),
  }).description('选歌交互'),
  list: S.object({
    modes: S.array(S.object({ mode: S.union([...engines, 'text']).required(), enabled: flag('启用', true) }))
      .role('table')
      .default([...engines, 'text'].map((mode, i) => ({ mode, enabled: i < 2 })))
      .description('歌单模式及顺序'),
    execution: choice('发送方式', ['serial', 'parallel'], 'serial'),
    cover: S.object({
      enabled: flag('逐曲封面', true),
      modes: S.array(S.union(engines)).role('checkbox').default(engines).description('显示封面的模式'),
      sizePx: num('图片歌单封面尺寸', 36, 20, 96),
      hosts: S.array(S.string()).default([]).description('额外可信图片主机名'),
    }).description('候选封面'),
    platformColors: S.dict(S.string().role('color')).default(colors).description('平台标签颜色 #RRGGBB'),
    text: S.object({ separator: str('分隔符', '${tab}'), alignTabs: flag('制表符对齐', true) }).description(
      '文字菜单',
    ),
    markdown: S.object({
      tableLimit: num('表格上限', 20, 1, 100),
      styleLimit: num('分段上限', 10, 1, 100),
      tableCoverPx: num('表格封面', 48, 16, 256),
      styleCoverPx: num('分段封面', 64, 16, 256),
      songLink: flag('蓝字选歌', true),
      exitLink: flag('蓝字退出', true),
      showVersion: flag('显示版本信息', true),
    }).description('QQ Markdown'),
    canvas: graphics('Canvas'),
    svg: graphics('SVG'),
    puppeteer: S.object({
      useSeparator: flag('使用文本分隔符'),
      dark: flag('深色模式'),
      backgroundPath: str('背景图路径'),
      fontPath: str('字体路径'),
      style: choice('风格', styles, styles[1]),
      format: choice('截图格式', ['png', 'jpeg', 'webp'], 'jpeg'),
      quality: num('截图质量', 50, 0, 100),
      showTiming: flag('显示耗时'),
      showVersion: flag('显示版本信息', true),
    }).description('Puppeteer'),
  }).description('歌单与封面'),
  output: S.object({
    forward: flag('OneBot / Red 合并转发'),
    uppercaseHost: choice('链接域名大写', ['off', 'qq', 'all'], 'off'),
    order: choice('字段优先级，raw 使用原顺序', ['text', 'image', 'raw'], 'text'),
  }).description('结果发送'),
  onebot: S.object({
    enabled: flag('解析音乐卡片'),
    target: choice('目标入口', ['classic', 'luoyue', 'lua'], 'classic'),
    prepend: flag('前置中间件', true),
    filterViews: flag('过滤卡片类型', true),
    defaultIndex: num('默认序号，0 手动选择', 1, 0, 10),
    views: S.array(S.object({ view: S.string().required(), enabled: flag('允许', true) }))
      .role('table')
      .default([
        { view: 'music', enabled: true },
        { view: 'news', enabled: false },
      ])
      .description('允许的 view，* 表示全部'),
  }).description('OneBot 音乐卡片'),
  media: S.object({
    saveToDisk: flag('写入缓存目录'),
    cacheDir: str('缓存路径，留空使用实例目录'),
    createCacheDir: flag('自动创建目录', true),
    cleanupAfterSec: num('清理延迟（秒），非正数保留', 300, -1),
    useTemplate: flag('按模板命名', true),
    filenameTemplate: str('文件名模板', '${name} - ${artist}'),
    keepSpaces: flag('保留空格', true),
    slashReplacement: str('斜杠替换字符', '-'),
    transfer: choice('文件传输方式', ['base64', 'localPath'], 'base64'),
    maxMiB: num('单曲下载上限 MiB', 80, 1, 256),
  }).description('媒体与文件缓存'),
  assets: S.object({
    download: flag('启动时校验并补齐字体和背景，约 52 MB'),
    directory: str('资源目录，留空使用内置路径'),
  }).description('字体与背景'),
  logging: S.object({ verbose: flag('详细日志'), saveLastList: flag('保存脱敏后的最近歌单') }).description(
    '调试',
  ),
})
export type Config = ReturnType<typeof Config>
export type Entry = 'classic' | 'luoyue' | 'lua'
export type Platform = keyof typeof qualities
