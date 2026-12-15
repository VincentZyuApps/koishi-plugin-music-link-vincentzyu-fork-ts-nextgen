# 🎵 Music Link Nextgen

Koishi 4 的 TypeScript 点歌插件 · `2.0.0-alpha.2+20261215`

[🚀 试一首](#quick) · [⚙️ 配置指令](#commands) · [🧩 Lua 平台扩展](#lua) · [📋 alpha.1 升级对照](docs/upgrade.md) · [🗒️ 更新日志](changelog.md)

**第一次使用可以直接发送 `网易点歌 -t`。** 这是本地演示，不需要登录音乐平台。要搜一首真实歌曲，试试 `落月点歌 晴天`。

## ✨ 核心特性

- 🎵 **网易点歌** 支持关键词、歌曲 ID 和四种直链接口。
- 🌙 **落月点歌** 可聚合网易云、QQ 音乐和酷狗，分别设置音质。
- 🧩 **Lazer 点歌** 可加载受支持的 Lua 平台扩展，在控制台管理音质、顺序和账号。
- 💿 **逐曲封面** 支持 Canvas、SVG、Puppeteer 和两种 QQ Markdown。图片缺失也能按原序号点歌。
- 📦 **自定义返回内容** 为三个指令分别设置歌词、封面、语音、文件和平台卡片。

> 💡 **默认零扩展。** 网易点歌与落月点歌可直接使用。启用首个 Lua 平台扩展后才会注册 `Lazer点歌`，停用最后一个时撤销指令。点歌不会触发扩展下载。
>
> ⚠️ **从 alpha.1 升级** 请先备份配置，按 [字段对照表](docs/upgrade.md) 重填自定义项，保留原有实例标识。v2 是独立包，不读写 v1 配置。

## 🖼️ 效果图鉴

下图用同一组离线歌曲生成。第五首故意留空封面，可观察缺图时的排版。六种颜色展示平台标签，与实际已安装的扩展无关。

### 🎨 Canvas · 浅色歌单

![Canvas 逐曲封面和平台标签](docs/preview/canvas.png)

<details>
<summary>✨ SVG 暗色歌单与 🎭 Puppeteer 第三套样式</summary>

![SVG 暗色歌单](docs/preview/svg.png)

![Puppeteer 截图歌单](docs/preview/puppeteer.png)

</details>

## 📦 从源码安装

在带 `koishi-scripts`、Yakumo 和控制台构建工具的 Koishi 开发工作区根目录执行。需要 Node.js 22.15 或更新版本，使用 Yarn 4。

```sh
yarn clone VincentZyuApps/koishi-plugin-music-link-vincentzyu-fork-ts-nextgen
yarn build music-link-vincentzyu-fork-ts-nextgen
```

也可以指定 [Gitee 仓库](https://gitee.com/vincent-zyu/koishi-plugin-music-link-vincentzyu-fork-ts-nextgen) 作为克隆地址，显式提供目标目录名 `music-link-vincentzyu-fork-ts-nextgen`。已克隆的工作区执行 `yarn install` 和上面的构建命令即可。

启用 `http`、`i18n` 和本插件。使用管理页需启用 `console` 与 `auth`，使用浏览器截图需提供 `puppeteer` 服务。与 v1 并行运行时请先改其中一套指令名，仅启用一份音乐卡片解析。多实例应分别设置稳定的实例标识。

<a id="quick"></a>

## 🚀 先试一首

下表使用默认指令名。更改名称后，请将示例中的指令替换为自己的设置。

| 输入 | 效果 |
| --- | --- |
| `网易点歌 -t` | 本地样例，检查列表和中文字体，不请求音源 |
| `网易点歌 晴天` | 展示候选，45 秒内回复序号，`0` 或 `不听了` 退出 |
| `网易点歌 2608813264` | 按歌曲 ID 点歌，已知时长也受上限约束 |
| `落月点歌 -n 2 晴天` | 直接选聚合结果第 2 首 |
| `落月点歌 -s 晴天` | 跳过菜单发送第 1 首 |
| `落月点歌 -t -i 3 -m dark` | 预览暗色歌单，启用 Puppeteer 时使用第 3 套样式 |
| `Lazer点歌 -p kugou 晴天` | 只在已启用的酷狗扩展中搜索，省略 `-p` 则按管理页顺序聚合 |

`-m` 支持 `light / dark / 白天 / 黑夜`。数字歌名可用 `-n 1` 强制搜索。落月只有单选网易或 QQ 时允许 ID 直点。经典网易跳过选歌优先于 `-n`，其他入口显式序号优先。重新点歌会取消同一用户在同一会话的上一轮选择和未发出的结果。

<a id="commands"></a>

## ⚙️ 点歌后端和指令

`serverSelect` 默认选择 `multiple`。喜欢只用一个后端时，直接单选对应项，配置页会隐藏另外两组指令设置。

| 后端 | 指令名字段 | 搜索数量 | 时长上限（秒） | 单曲返回表 |
| --- | --- | --- | --- | --- |
| 🎵 网易 | `command6` | `command6_searchListLength` · 50 | `maxDuration` | `command6_returnDataField` |
| 🌙 落月 | `command9` | `command9_searchListLength` · 60 | `command9_maxDuration` | `command9_returnDataField` |
| 🧩 Lazer | `command10` | `command10_searchListLength` · 30 | `command10_maxDuration` | `command10_returnDataField` |

⏳ 三个入口默认最长 1800 秒，填 0 表示不限。请为同时启用的指令设置不同名称。

<details>
<summary>📸 后端选择表单与 YAML 示例</summary>

![Koishi 表单组件中的四种后端选择](docs/preview/config.png)

例如只使用落月和 Lazer，让落月处理 OneBot 卡片。以下为插件实例内的配置。

```yaml
serverSelect: multiple
enabledCommands: [command9, command10]
command9: 点歌
command9_platforms: [netease, tencent]
command10: 扩展点歌
enablemiddleware: true
middlewareServerSelect: command9
exitCommand: '0, 不听了, 取消'
```

</details>

### 🎵 网易点歌

用 `command6_usedAPI` 选择获取直链的后端。开启 `command6_useProxy` 后，网易云请求将经 Apifox Web Proxy 转发。可播放时长和访问权限由平台决定。

### 🌙 落月点歌与音质

`command9_luoyueApiBaseUrl` 填写服务根地址，不含 `/v2`。默认只选网易云和 QQ 音乐。确认后端支持酷狗后，可在 `command9_platforms` 勾选酷狗。多选时按平台均分候选数并向上取整，例如 50 首分给 3 个平台，每个平台请求 17 首。

| 平台 | 音质字段 | 可选值（粗体为默认） |
| --- | --- | --- |
| 网易云 | `command9_NeteaseMusicQuality` | 1、2、3、4、**5 无损**、6 Hi-Res、7、8、9 |
| QQ 音乐 | `command9_QQMusicQuality` | 4、8、**10 无损**、11 Hi-Res、12、14 |
| 酷狗 | `command9_KugouMusicQuality` | `'128'`、**`'320'`**、`flac`、`high` |

🎼 完整档位说明可在插件说明页展开。默认开启 `command9_AutoDowngradeQuality`，无法取到媒体时尝试较低音质。遇到授权拒绝或限流时停止重试。

<a id="lua"></a>

## 🧩 Lazer 点歌与 Lua 平台扩展

![Lua 平台扩展零安装状态](docs/preview/panel.png)

上图和后端配置截图来自本地组件预览，使用空实例演示数据。

1. 使用 4 级及以上管理员登录控制台，打开「Lua 平台扩展」。多实例时先选目标实例。
2. 到「发现」刷新本项目已核验的发行批次。核对版本和权限后下载，再到「已安装」手动启用。首次正式发布前，发现页暂时没有在线批次。也可以使用「导入 ZIP」选择有权使用并信任的原包。
3. 先点「测试搜索」，再到聊天窗口点歌。扩展支持时可扫码登录、检查状态、退出。账号供该实例的点歌请求共用，登录前请确认使用范围。当前不提供 Spotube 登录回调。
4. 在「已安装」调整音质和顺序，在「更新」手动升级。替换时保留一个历史版本。卸载会删除该扩展的版本和账号数据。停用则保留它们。

`luaPluginDownloadSource` 可选 `auto`、`github`、`gitee`、`local`。`local` 仅导入本地包。默认只检查已安装扩展的更新，不自动安装、启用或升级。`luaPluginReleaseTag` 可指定 `latest` 或完整时间戳标签。仅维护最新本体和最新已验证批次的组合。

`luaPluginProxy` 留空时直连。若扩展需要代理，可填可信的 HTTP 代理地址，例如 `http://127.0.0.1:7890`。代理也用于扩展目录、原包、对应音频和缩略图。使用代理时由代理负责解析目标域名及限制内网访问。容器中的回环地址指向容器自身。

### 🔍 兼容边界

宿主只提供点歌所需的接口。未修改的 Lua 原包通过 Wasmoon 在独立工作线程中运行，按声明限制网络域名、存储、包内模块、调用超时和内存。设置注册读取默认值，播放器菜单和页面注册不挂载界面。没有播放器控制、主题、曲库同步或播放上报。仅导入可信扩展，工作线程不等同于操作系统级隔离。

以下为 2026-12-15 原包抽样。搜索通过表示拿到了含封面的候选，取流通过表示返回了音频地址。完整文件下载、账号权限和客户端可播放性需分别验证。

| 上游原包 | 搜索 | 取流和歌词 | 发行策略 |
| --- | --- | --- | --- |
| 网易云 1.3.8 | 通过 | 样本返回音频地址和歌词 | 上游标为 Private，仅本地导入 |
| 酷狗 0.2.2 | 通过 | 离线取流和歌词通过，在线样本歌词可用，部分取流返回 404 | 纳入预演 |
| 哔哩哔哩 0.7.0 | 通过 | 取流返回地址，部分 CDN 超出声明范围会被拒绝，歌词未通过 | 纳入预演，仅声明通过的操作 |
| YouTube 0.2.8 | 代理环境通过 | 测试时平台要求登录，取流未通过 | 实验性本地导入 |
| Spotube 0.2.4 | 代理环境通过 | 部分曲目有歌词，取流未通过 | 实验性本地导入 |

只有具备使用与分享权限的音乐内容才适合发送。插件不会代替账号授权，平台限制和第三方接口故障可能导致部分内容缺失。Lua 直链只用于媒体发送，不输出临时签名地址。

## 💿 封面、歌单和主题色

- 🖼️ `renderMode` 决定发送哪些歌单，默认启用 Canvas 和 QQ Markdown 分段。所有可用且已启用的模式都会尝试发送。`strictOrderMode` 默认按表格顺序执行。未选模式时尝试 SVG，均不可用时尝试纯文本。
- 🎨 `addCoverInImage` 控制三种图片歌单，默认开启。用 `canvasShowCover`、`svgShowCover`、`puppeteerShowCover` 分别控制。图片封面边长由 `imageCoverSize` 设置，默认 36 px。
- 🐧 QQ Markdown 表格与分段分别使用 `markdownTableShowCover` 和 `markdownStyleShowCover`。默认尺寸为 48 和 64 px。仅引用公开 HTTPS 图片，发送失败时先重试无图版本。离线预览不会向外部托管图片。
- 🌈 `platformThemeColors` 控制 SVG 与 Canvas 平台标签。内置 `netease`、`kugou`、`bilibili`、`spotube`、`youtube`、`tencent` 六色。`svgThemeColor` 和 `canvasThemeColor` 控制整体主题。
- 🔢 `svgColumnLayoutMode` 和 `canvasColumnLayoutMode` 选择 `row-first` 横向逐行排列，或 `column-first` 纵向逐列排列。窄画布会自动减少列数。

## 💬 单曲消息与 OneBot 卡片

在对应后端的返回表中勾选字段。`data` 是字段名，`describe` 是显示名称，`type` 指定发送方式，`enable` 控制启用。以下示例只发送歌名、封面、语音和歌词，会替换这条指令的默认表格。

```yaml
dataFieldSortMode: raw
command10_returnDataField:
  - { data: name, describe: 🎵 歌曲名称, type: text, enable: true }
  - { data: pic, describe: 🖼️ 封面, type: image, enable: true }
  - { data: url, describe: 🔊 语音, type: audio, enable: true }
  - { data: lrc, describe: 📝 歌词, type: text, enable: true }
```

- 📋 `raw` 逐项发送，严格保持表格顺序。`text` 或 `image` 优先发送对应图文，最后发媒体，可配合 `isfigure` 进行 OneBot / Red 合并转发。QQ 图文、RichUI 和 OneBot 音乐卡片单独处理。
- ✈️ Telegram 可分别设置三条指令的 `_telegramCaptionMode`，默认单发歌词。文件和语音依赖平台适配器，部分语音需要转码服务。
- 🎴 `enablemiddleware` 默认关闭。单后端跟随 `serverSelect`，多后端使用 `middlewareServerSelect`。目标指令须已勾选。Lazer 没有运行中的扩展时，卡片留给后续中间件。
- 🔍 `customWhitelist` 默认只允许 `music`。启用白名单后清空表格会拒绝所有卡片。`middlewareDefaultSongIndex` 设为 0 时，关键词搜索等待手动选择。

## ❓ 常见问题

**为什么没有 Lazer 点歌？** 检查是否启用了 `command10`，再到「已安装」确认至少一个平台正在运行。管理页顶部会显示指令是否就绪。只下载或导入不会启用扩展。

**中文显示方框怎么办？** 安装系统中文字体，或开启 `enableAssetDownload` 下载可选资源。也可以按 [资源说明](NOTICE.md) 离线放置。

**文件存在哪里？** 默认只在内存处理。开启 `enableFileDownload` 后写入 `cacheDir`，默认 300 秒清理。跨设备建议使用 `base64`。本地路径传输要求协议端能读取同一目录。

**如何保留登录状态？** 升级时保持 `instance` 和数据目录不变。实例状态位于 `data/music-link-vincentzyu-fork-ts-nextgen/<实例摘要>/`。其中可能包含登录数据，请勿提交到 Git 或附在问题报告中。

## 🛠️ 开发与发布

在插件目录执行 `yarn check`、`yarn test` 和 `yarn lua:publish --dry-run`。最后一条会向上游读取已固定的扩展，在被忽略的 `plugins/` 生成预演批次。控制台类型检查单独统计上游 `node_modules` 的源码诊断，项目自身或全局错误会令检查失败。

[开发规划与配置对照](docs/dev/20261215.init.plan/20261215.init.plan.md) · [手动发行和 Gitee 配置](.github/workflows/ci-lua-extend.md) · [变更记录](changelog.md) · [MIT 许可](LICENSE)

GitHub 和 Gitee Releases 只托管 Lua 平台扩展。本体的源码安装与 npm 分发独立进行。

## 📜 项目渊源与致谢

本项目延续了 [music-link](https://github.com/shangxueink/koishi-shangxue-apps/tree/main/plugins/music-link) 和 [VincentZyu 的 JS 分支](https://github.com/VincentZyuApps/koishi-plugin-music-link-vincentzyu-fork) 的点歌指令和配置习惯。感谢 Koishi、Lazer 和各平台扩展作者。扩展及第三方资源的使用与再分发遵循各自许可。
