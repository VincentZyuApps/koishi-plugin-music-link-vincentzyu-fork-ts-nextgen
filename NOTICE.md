# 来源和资源说明

Music Link Nextgen 基于 [music-link-vincentzyu-fork](https://github.com/VincentZyuApps/koishi-plugin-music-link-vincentzyu-fork) 的用户功能重写，保留原项目 MIT 许可声明。感谢原插件维护者、Koishi 社区、Lazer 作者和各音乐平台扩展作者。

## Lua 平台扩展

本仓库提供 TypeScript 宿主、固定清单和离线测试数据。源码与插件安装包均不含上游 Lua ZIP。兼容性依据 Lazer 的 Lua 接口和[官方目录](https://lazer.naominet.dev/plugin/plugins.json)。实际使用时请遵守对应平台、账号及扩展许可条件。

扩展发行批次独立附带 `THIRD-PARTY-NOTICES.md`，记录原包来源、作者和许可。当前候选包括 VincentZyu 的酷狗音乐和 YG 的哔哩哔哩。网易云原包的 Private 标记单独处理，未列入公开镜像。未纳入某个批次的扩展不会在用户侧自动补装。

## 可选字体和背景

默认使用本机字体和内置绘图样式。开启资源下载时从旧插件的 [Gitee](https://gitee.com/vincent-zyu/koishi-plugin-music-link-vincentzyu-fork/releases/tag/assets) 或 [GitHub](https://github.com/VincentZyuApps/koishi-plugin-music-link-vincentzyu-fork/releases/tag/assets) 资源批次获取。文件独立于本体和 Lua 批次，请遵守原作品及字体各自的许可。

离线安装时将所需文件原名放到 Koishi 根目录下的 `data/assets/music-link-vincentzyu-fork-ts-nextgen/` 或 `assets.directory` 指定目录，重载插件。文件长度与 SHA-256 见 [assets.ts](src/infra/assets.ts)。校验不通过的文件不会自动加载。

| 文件 | 用途 |
| --- | --- |
| `LXGWWenKaiMono-Regular.ttf` | 霞鹜文楷等宽，Canvas 与 SVG 可用 |
| `SourceHanSerifSC-Medium.otf` | 思源宋体，Puppeteer 优先使用 |
| `pixai_koishi.png` | Puppeteer 第二套样式的可选背景 |
| `mahiro_mihari.png` | 可通过 `list.puppeteer.backgroundPath` 指定的备用背景 |

也可将自备的字体和图片路径直接填入各渲染器配置。无需下载整批资源。
