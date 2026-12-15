<script setup lang="ts">
import { send } from '@koishijs/client'
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import type { Input, Reply, State } from '../src/console/contracts'

type Item = State['items'][number]
const api = (input: Input): Promise<Reply> => (send as any)('music-link/lua/manage', input)
const instances = ref<string[]>([]),
  selected = ref(''),
  state = ref<State>()
const tab = ref('已安装'),
  query = ref(''),
  busy = ref(false),
  notice = ref(''),
  error = ref('')
const qr = ref(''),
  loginItem = ref<Item>(),
  phase = ref('')
const file = ref<HTMLInputElement>()
let revision = 0,
  poll: ReturnType<typeof setTimeout> | undefined,
  progress: ReturnType<typeof setInterval> | undefined
const items = computed(() => state.value?.items || [])
const catalog = computed(
  () =>
    state.value?.catalog.filter((p) => {
      const local = items.value.find((i) => i.manifest.id === p.id)
      return (
        (tab.value !== '更新' || (local && local.hash !== p.sha256)) &&
        (p.name + p.id).toLowerCase().includes(query.value.toLowerCase())
      )
    }) || [],
)
function describe(p: { permissions: unknown }) {
  return JSON.stringify(p.permissions, null, 2)
}
function stop() {
  clearTimeout(poll)
  if (loginItem.value)
    void api({
      instance: selected.value,
      action: 'stop',
      id: loginItem.value.manifest.id,
      hash: loginItem.value.hash,
    }).catch(() => {})
  loginItem.value = undefined
  qr.value = ''
}
async function run(action: string, item?: Item, value = '', extra: Partial<Input> = {}) {
  const token = revision
  const input = { instance: selected.value, action, id: item?.manifest.id, hash: item?.hash, value, ...extra }
  if (action !== 'poll') {
    busy.value = true
    error.value = ''
    notice.value = ''
  }
  if (['install', 'import', 'rollback', 'enable'].includes(action)) {
    progress = setInterval(async () => {
      const result = await api({ instance: input.instance, action: 'state' }).catch(() => null)
      if (token === revision && result?.state && busy.value) phase.value = result.state.progress
    }, 800)
  }
  try {
    const res = await api(input)
    if (token !== revision) return
    if (res.state) state.value = res.state
    if (res.message) notice.value = res.message
    if (action === 'inspect' && res.local) {
      const { manifest: m, hash } = res.local
      if (
        confirm(
          '来源未验证。仅导入可信原包，扩展可访问所列站点并使用本实例的账号。更新会替换当前版本。\n' +
            m.name +
            ' ' +
            m.version +
            '\nSHA-256 ' +
            hash +
            '\n' +
            describe(m),
        )
      ) {
        await run('import', undefined, value, { id: m.id, hash })
        tab.value = '已安装'
      }
    }
    if (res.image) {
      qr.value = res.image
      loginItem.value = item
    }
    if (action === 'poll' && !qr.value) return
    if (res.image || res.status === 801 || res.status === 802) {
      notice.value =
        res.status === 802
          ? '已扫码，请在手机确认'
          : '请使用音乐平台 App 扫码。账号供本实例所有点歌请求使用。'
      poll = setTimeout(() => run('poll', item), 2300)
    } else if (action === 'poll') {
      stop()
      notice.value = res.status === 803 ? '登录成功' : '二维码失效，请重试'
    }
  } catch (e: any) {
    if (token === revision) {
      error.value = String(e?.message || e)
      if (action === 'poll') stop()
    }
  } finally {
    if (token === revision && action !== 'poll') {
      busy.value = false
      phase.value = ''
      clearInterval(progress)
    }
  }
}
async function install(list: State['catalog']) {
  if (
    !list.length ||
    !confirm(
      '确认安装以下 Lua 平台扩展并授予列出的网络和存储权限？\n' +
        list.map((p) => p.name + ' ' + p.version + '\n' + describe(p)).join('\n'),
    )
  )
    return
  const failed: string[] = []
  for (const p of list) {
    await run('install', undefined, '', { id: p.id, hash: p.sha256, tag: state.value?.release })
    if (error.value) failed.push(p.name + ' · ' + error.value)
  }
  if (failed.length) error.value = failed.join('\n')
  else tab.value = '已安装'
}
function upload() {
  const f = file.value?.files?.[0]
  if (!f) return
  if (file.value) file.value.value = ''
  if (f.size > 6291456) {
    error.value = 'ZIP 不能超过 6 MiB'
    return
  }
  const reader = new FileReader()
  const token = revision
  reader.onload = () => {
    if (token === revision) void run('inspect', undefined, String(reader.result).split(',')[1])
  }
  reader.readAsDataURL(f)
}
function confirmAction(action: string, item: Item, message: string) {
  if (confirm(message)) void run(action, item)
}
function selectTab(name: string) {
  tab.value = name
  if (name === '发现' || name === '更新') void run('catalog')
}
function cancel() {
  void api({ instance: selected.value, action: 'cancel' }).catch(() => {})
}
watch(selected, () => {
  revision++
  clearInterval(progress)
  stop()
  state.value = undefined
  tab.value = '已安装'
  void run('state')
})
onMounted(async () => {
  try {
    instances.value = (await api({ action: 'instances' })).instances || []
    selected.value = instances.value[0] || ''
  } catch {
    error.value = '需要启用控制台身份验证并以 4 级管理员登录。'
  }
})
onUnmounted(() => {
  revision++
  clearInterval(progress)
  stop()
})
</script>

<template>
  <k-layout>
    <div class="music">
      <header>
        <div>
          <small>MUSIC LINK　/　{{ state?.version }}</small>
          <h1>Lua 平台扩展</h1>
          <p v-if="state && !state.commandEnabled">
            🧩 请在点歌后端选择中启用 command10，才能使用 {{ state.command }}。
          </p>
          <p v-else-if="state?.commandReady">🎵 {{ state.command }} 已就绪，可用 -p 指定平台。</p>
          <p v-else-if="state?.items.some((item) => item.running)">
            ⚠️ 指令未注册，请检查 {{ state.command }} 是否与其他指令重名。
          </p>
          <p v-else-if="state">💡 启用第一个扩展后会自动注册 {{ state.command }}。</p>
        </div>
        <select v-if="instances.length > 1" v-model="selected" :disabled="busy || !!qr">
          <option v-for="i in instances" :key="i">{{ i }}</option>
        </select>
      </header>
      <nav>
        <button
          v-for="name in ['已安装', '发现', '更新', '操作日志']"
          :key="name"
          :class="{ active: tab === name }"
          :disabled="busy || !!qr"
          @click="selectTab(name)"
        >
          {{ name }}{{ name === '已安装' ? ' · ' + items.length : '' }}
        </button>
        <span class="space" />
        <button :disabled="busy || !!qr" @click="file?.click()">导入 ZIP</button>
        <input ref="file" type="file" accept=".zip" hidden @change="upload" />
      </nav>
      <p v-if="error" class="error" role="alert">{{ error }}</p>
      <p v-if="notice" role="status">{{ notice }}</p>
      <p v-if="busy">{{ phase || '处理中…' }} <button v-if="phase" @click="cancel">取消操作</button></p>
      <section v-if="qr" class="scan">
        <img :src="qr" alt="账号授权二维码" /><button @click="stop">关闭并停止轮询</button>
      </section>
      <fieldset :disabled="busy || !!qr">
        <template v-if="tab === '已安装'">
          <section v-if="!items.length && state" class="empty">
            <div class="note">♫</div>
            <h2>还没有安装 Lua 平台扩展</h2>
            <p>从「发现」下载扩展或导入可信 ZIP，再到「已安装」中启用。</p>
            <button class="main" @click="selectTab('发现')">浏览可用扩展</button>
          </section>
          <article v-for="(item, index) in items" :key="item.manifest.id">
            <div class="row">
              <h2>{{ item.manifest.name }}</h2>
              <small>v{{ item.manifest.version }}</small
              ><span :class="{ ok: item.running }">{{ item.running ? '已启用' : '未启用' }}</span
              ><span class="space" />
              <button @click="run(item.running ? 'disable' : 'enable', item)">
                {{ item.running ? '停用' : '启用' }}
              </button>
            </div>
            <p>{{ item.tag }} · {{ item.manifest.author }}　{{ item.error }}</p>
            <div class="row">
              <button v-if="index" @click="run('up', item)">上移</button>
              <select
                :value="item.quality"
                @change="run('quality', item, ($event.target as HTMLSelectElement).value)"
              >
                <option v-for="q in state?.levels" :key="q" :value="q">音质 · {{ q }}</option>
              </select>
              <template v-if="item.running">
                <button @click="run('test', item, '晴天')">测试搜索</button>
                <button @click="run('session', item)">账号状态</button>
                <button v-if="item.qr && item.manifest.provider !== 'spotube'" @click="run('login', item)">
                  扫码登录
                </button>
                <button @click="confirmAction('logout', item, '退出本实例的平台账号？')">退出登录</button>
              </template>
              <button
                v-if="item.previous"
                @click="
                  confirmAction(
                    'rollback',
                    item,
                    '回滚并恢复上一版权限？\n' + describe(item.previous.manifest),
                  )
                "
              >
                回滚至 {{ item.previous.manifest.version }}
              </button>
              <button
                class="remove"
                @click="confirmAction('uninstall', item, '卸载并删除此扩展的安装包、历史版本和账号数据？')"
              >
                卸载
              </button>
            </div>
            <details>
              <summary>权限与详情</summary>
              <pre
                >{{ item.manifest.id }} · {{ item.hash }}
{{ describe(item.manifest) }}</pre>
            </details>
            <code v-if="item.running && state?.commandReady"
              >{{ state.command }} -p {{ item.manifest.provider }} 晴天</code
            >
          </article>
        </template>
        <template v-else-if="tab === '操作日志'"
          ><p v-for="(line, i) in state?.logs" :key="i">{{ line }}</p>
          <p v-if="!state?.logs.length">本次运行暂无操作记录</p></template
        >
        <template v-else>
          <div class="row">
            <input v-model="query" placeholder="按名称或 ID 筛选" /><button @click="run('catalog')">
              刷新目录</button
            ><button v-if="tab === '更新' && catalog.length" @click="install(catalog)">更新所列扩展</button>
          </div>
          <p>{{ state?.release }}　{{ state?.sources.join(' / ') }}</p>
          <p v-if="!busy && !catalog.length && !error">暂无匹配的{{ tab === '更新' ? '更新' : '扩展' }}</p>
          <article v-for="p in catalog" :key="p.id">
            <div class="row">
              <h2>{{ p.name }}</h2>
              <small>{{ p.version }} · {{ p.author }} · {{ p.license }}</small
              ><span class="space" />
              <button class="main" :disabled="items.some((i) => i.hash === p.sha256)" @click="install([p])">
                {{ items.some((i) => i.hash === p.sha256) ? '已安装' : '下载安装' }}
              </button>
            </div>
            <details>
              <summary>网络权限与验证记录</summary>
              <pre
                >{{ describe(p) }}
{{ p.operations }}</pre>
            </details>
          </article>
          <p>未进入发行批次的平台可通过可信原包在本地导入。仅安装你信任的来源。</p>
        </template>
      </fieldset>
    </div>
  </k-layout>
</template>
<style scoped>
.music {
  max-width: 960px;
  margin: auto;
  padding: 32px 24px 80px;
  color: var(--k-text-normal);
  line-height: 1.65;
}
header,
nav,
.row {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}
header {
  justify-content: space-between;
}
h1,
h2 {
  margin: 0;
}
h1 {
  font-size: 26px;
}
h2 {
  font-size: 18px;
}
small,
summary,
p {
  opacity: 0.8;
}
small {
  letter-spacing: 0.06em;
}
.space {
  flex: 1;
}
nav {
  padding: 20px 0;
  border-bottom: 1px solid #8883;
  margin-bottom: 22px;
}
button,
input,
select {
  font: inherit;
  background: transparent;
  color: inherit;
  border: 1px solid #8884;
  border-radius: 7px;
  padding: 6px 12px;
}
button,
summary {
  cursor: pointer;
}
button:hover:not(:disabled),
.active,
code {
  background: #8771d71a;
  color: var(--k-color-primary);
}
button:disabled {
  opacity: 0.55;
  cursor: default;
}
.main,
.main:hover:not(:disabled) {
  background: var(--k-color-primary, #735ad2);
  color: white;
}
article,
section {
  padding: 22px;
  margin: 14px 0;
  border: 1px solid #8884;
  border-radius: 12px;
  background: var(--k-card-bg);
}
fieldset {
  border: 0;
  min-width: 0;
  padding: 0;
  margin: 0;
}
.empty {
  text-align: center;
  padding: 60px 12px;
}
.note {
  font-size: 38px;
  color: var(--k-color-primary);
}
.scan {
  display: grid;
  place-items: center;
  gap: 10px;
}
.ok {
  color: #159475;
}
.remove,
.error {
  color: #de5555;
}
details {
  margin: 12px 0;
}
pre,
code,
p {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
code {
  display: block;
  padding: 8px 12px;
  border-radius: 6px;
}
@media (max-width: 560px) {
  .music {
    padding: 16px 10px;
  }
  article {
    padding: 14px;
  }
  button {
    padding: 5px 9px;
  }
  nav .space {
    display: none;
  }
}
</style>
