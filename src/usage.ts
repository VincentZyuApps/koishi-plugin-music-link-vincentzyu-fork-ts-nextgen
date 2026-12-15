import { profiles } from './config/quality'
import { version, repository, mirrorRepo } from './core/types'

const rows = Object.values(profiles)
  .flatMap((p) =>
    p.levels.map(
      ([value, title]) =>
        '<tr><td>' +
        p.name +
        '</td><td><code>' +
        value +
        '</code></td><td>' +
        title +
        (p.default === value ? '（默认）' : '') +
        '</td></tr>',
    ),
  )
  .join('')

export const usage = `## 🎵 Music Link Nextgen · v${version}

[📖 GitHub 使用说明](https://github.com/${repository}) · [📚 Gitee 镜像](https://gitee.com/${mirrorRepo}) · [🧩 Lua 平台扩展](/music-link/lua)

### 🚀 第一次使用

- 🖼️ 发送 <code>网易点歌 -t</code>，用本地样例检查歌单、封面和字体。
- 🎵 发送 <code>网易点歌 晴天</code>，回复序号选歌。默认等待 45 秒，回复 <code>0</code> 或 <code>不听了</code> 退出。
- 🌙 发送 <code>落月点歌 -n 2 晴天</code>，直接选择聚合结果中的第二首。

**📦 新装没有 Lua 平台扩展。** 上面两条点歌指令可独立使用。需要 Lazer 点歌时，请按下方步骤启用扩展。

<details>
<summary>🧩 如何启用 Lazer 点歌？</summary>
<p>启用 console 和 auth，使用 4 级或以上管理员账号进入「Lua 平台扩展」。在「发现」下载可用批次，或导入可信的本地 ZIP。在「已安装」中启用平台并测试搜索。</p>
<p>✅ 在后端选择中启用 command10 后，首个扩展开始运行时注册指令，最后一个停用时撤销。例 <code>Lazer点歌 -p kugou 晴天</code>，需先启用酷狗。</p>
<p>🔑 登录状态由本实例的点歌请求共享。音质、取流和歌词取决于平台及账号权限。仅分享有权使用的音乐。</p>
</details>

<details>
<summary>🎯 点歌参数与消息发送</summary>
<p>⏭️ <code>-s</code> 跳过选歌，<code>-n 2</code> 选第二首。纯数字歌名可加 <code>-n 1</code> 强制搜索。</p>
<p>🎭 <code>-i 1</code> 至 <code>-i 3</code> 切换 Puppeteer 样式，<code>-m dark</code> 和 <code>-m light</code> 切换图片明暗。</p>
<p>📄 在对应后端的返回字段表中勾选歌词、语音或文件。语音和文件需要适配器支持，部分语音还需要转码服务。</p>
</details>

<details>
<summary>🎼 落月 API 音质档位对照表</summary>
<table><thead><tr><th>平台</th><th>配置值</th><th>音质</th></tr></thead><tbody>${rows}</tbody></table>
<p>💡 默认聚合网易云和 QQ 音乐。开启酷狗前请确认落月后端支持该平台。</p>
</details>

<details>
<summary>💿 歌单与封面显示</summary>
<p>🎨 Canvas、SVG 和 Puppeteer 共用图片封面总开关。QQ Markdown 表格和分段可单独设置封面与尺寸。缺图不改变选歌序号。</p>
<p>🐧 QQ Markdown 仅使用公开 HTTPS 图片，带图发送失败会尝试无图版本。未配置 Puppeteer 服务时跳过截图模式。</p>
</details>`
