# Lua 平台扩展的手动发行与镜像

[工作流](ci-lua-extend.yml) 只运行在默认分支，由维护者手动触发。提交代码、打 Tag 和新装 Koishi 均不会触发发布。GitHub 与 Gitee 的 Release 附件只包含 Lua 平台扩展和校验资料。平台自动生成的仓库源码归档不在附件清单内。插件本体另走源码安装或 npm，本流程不运行 npm 发布。

## 首次配置

### Gitee 私人令牌

1. 用对镜像仓库有写权限的账户登录 Gitee。进入头像菜单的「设置」或「个人设置」，在「安全设置」中打开「私人令牌」。也可以直接打开[私人令牌管理页](https://gitee.com/profile/personal_access_tokens)。
2. 选择「生成新令牌」，填写用途（例如 `music-link-lua-mirror`），选择合适的到期时间并记录轮换日期。
3. 建议先勾选 `projects`（仓库相关权限），用于读取仓库、创建和编辑发行版、列出与上传附件。使用 `gitee auth login` 时如需查询当前账号，再选 `user_info`（读取个人信息）。本流程不需要勾选私信、企业管理或通知等无关权限。以实际授权页显示的范围为准。
4. 按页面提示完成验证。将生成的值直接保存到密码管理器。不要放进仓库、工单、聊天记录、命令行参数或 Koishi 的配置。该令牌可能覆盖账号可访问的多个仓库，建议使用仅能写目标仓库的账户。
5. 登录本机 CLI 时运行 `gitee auth login`，在交互提示中粘贴。可用 `gitee auth status` 验证。不要在 CI 打印认证状态或运行向日志输出令牌的命令。

权限说明基于 [Gitee OpenAPI v5](https://gitee.com/api/v5/swagger) 的仓库发行版接口和 [API 规范](https://gitee.com/api/v5/swagger_doc)。公开规范中没有逐接口标出私人令牌勾选项。上述是按操作范围给出的建议，尚未用仅含单项权限的令牌做真实发布。能读公开仓库不能证明有写权限。

### GitHub Actions

在[本仓库 Actions Secrets](https://github.com/VincentZyuApps/koishi-plugin-music-link-vincentzyu-fork-ts-nextgen/settings/secrets/actions) 打开 **Settings → Secrets and variables → Actions → New repository secret**，名称填写 `GITEE_TOKEN`，值粘贴刚生成的私人令牌。也可以在插件仓库运行 `gh secret set GITEE_TOKEN`，按提示输入。用 `gh secret list` 只核对名称与更新时间。

- GitHub 自带的 `github.token` 只在发布任务有 `contents: write`。仓库或组织策略需允许 Actions 写入发行版。
- `GITEE_TOKEN` 只交给同步 Gitee 的最后一步。预演、Lua 测试、普通用户下载都不需要它。
- 本机 Gitee 登录和 GitHub Secret 分开保存。轮换时两处分别更新，确认后撤销旧令牌。参阅 [GitHub 的机密使用说明](https://docs.github.com/zh/actions/how-tos/write-workflows/choose-what-workflows-do/use-secrets)。
- 目标仓库见 [types.ts](../../src/core/types.ts) 的 `repository` 和 `mirrorRepo`。Gitee 需有公开的 `main` 分支，附件必须能匿名下载。

## 从上游到可安装批次

维护者先核对 [Lazer 市场索引](https://lazer.naominet.dev/plugin/plugins.json)，在 [固定清单](../../scripts/lua-plugins.config.json) 逐项审核 ID、作者、版本、SHA-256、许可与分发标志。版本或摘要变化会使该候选停止发布。新增扩展还需补充宿主能力、权限核对和[离线用例](../../scripts/contract.ts)。当前仅允许已核对的 MIT 包进入发行流程。上游可下载或允许兼容并不自动赋予镜像权。

1. `prepare` 在干净检出中复制 [CI 锁文件](../ci-lua-extend.lock) 为 `yarn.lock`，用 Yarn 4.5.3 执行不可变安装、类型检查和测试。工作区开发继续使用外层锁文件。依赖变更后在独立副本重新生成 CI 锁文件并同步提交。
2. [release.ts](../../scripts/release.ts) 生成上海时区的 `lua-plugin-yyyyMMdd-HHmmss`，每批只取一次时间。仅下载 `distribute: true` 的原版 ZIP。校验包内清单、路径、大小和摘要，在隔离 worker 内用固定 HTTP 响应验证可用操作。脚本不修改 Lua。通过离线测试仍需在选定平台做真实联调。
3. `plugins/<Tag>/` 内保存 ZIP、`THIRD-PARTY-NOTICES.md`、`plugins.json` 和 `checksums.sha256`。清单记录 `testedWith` 和上游扩展版本。校验表覆盖其余文件。工作目录被 Git 忽略。
4. 正式运行时把已核验批次作为 Actions 临时产物保存一天。`publish` 在另一台运行器复核摘要、文件集合、固定版本及宿主版本，不执行 Lua。通过 [gh release create](https://cli.github.com/manual/gh_release_create) 建立草稿并上传，下载草稿附件比对无误才转正。发现同名批次时拒绝覆盖。
5. [mirror.ts](../../scripts/mirror.ts) 按原 Tag 从 GitHub 正式版获取附件，不再访问上游。先创建 Gitee 预发布，使用 `main` 作为目标分支。逐一上传并从公开地址读回校验，最后上传 `plugins.json`，成功后才转正。已存在且内容相同的附件直接复用，冲突立即停止。
6. 客户端默认对照两端可用的正式批次。相同 Tag 清单摘要有冲突时停止，镜像落后时使用较新的可用批次。已安装扩展可单独回滚。维护范围为最新本体和最新已验证批次。

## 手动运行

进入 **Actions → Lua 平台扩展 → Run workflow**，选择默认分支。`dry_run` 默认勾选。首次运行应保留勾选，确认结果后才考虑正式发布。

| mode | 预演 | 正式执行 |
| --- | --- | --- |
| `github` | 拉取并验证本地批次 | 创建 GitHub 正式版 |
| `both` | 再按镜像要求校验本地文件集合，不连接 Gitee 写接口 | 创建 GitHub 正式版，再按其实际 Tag 镜像 |
| `gitee` | 下载并校验 GitHub 已发布批次 | 补齐 Gitee 镜像，`tag` 留空取最新正式批次 |

本机在插件目录运行。先用 `gh auth status` 检查 GitHub 登录。仅正式同步 Gitee 时需要在当前进程环境提供 `GITEE_TOKEN`。在 PowerShell 可临时使用 `$env:GITEE_TOKEN = (gitee auth token)`，结束后用 `Remove-Item Env:GITEE_TOKEN` 清除环境变量。

```sh
yarn check
yarn test
yarn lua:release --dry-run
yarn lua:publish --dry-run
yarn lua:mirror --dry-run --tag lua-plugin-20261215-153026
```

最后一条要求示例 Tag 已替换成真实存在的正式版。以下操作会写入远端，根据需要单选。

```sh
yarn lua:release --draft
yarn lua:release
yarn lua:publish
yarn lua:mirror --tag lua-plugin-20261215-153026
```

## 故障恢复

- GitHub 草稿校验失败时先检查附件，保留草稿供排查。新批次用新时间戳，不覆盖既有标签。
- GitHub 已成功而 Gitee 失败时，仅运行 `gitee` 模式并传原 Tag。不要重新创建 GitHub 版本。镜像缺件会补齐，摘要冲突要人工核对。
- Gitee 401 时检查令牌到期及是否已更新 Secret。403 时检查账号写权限、授权范围和仓库限制。422 时检查目标分支、同名 Tag 和请求字段。公开下载失败时检查仓库可见性、审核状态和附件同步延迟。
- 首次正式版之前，「发现」没有可供下载的集合。允许管理员导入可信 ZIP，客户端不会自动改用上游市场。
