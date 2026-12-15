import { spawnSync } from 'node:child_process'
// @koishijs/client 直接导出 Vue 与 TS 源码。保留所有项目诊断和全局错误，单独统计上游源码诊断。
const result = spawnSync(
  process.execPath,
  [require.resolve('vue-tsc/bin/vue-tsc.js'), '--pretty', 'false', '--noEmit', '-p', 'client/tsconfig.json'],
  { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 },
)
if (result.error) throw result.error
const lines = (result.stdout + '\n' + result.stderr).split(/\r?\n/).filter((s) => s && !/^\s/.test(s))
const own = lines.filter((s) => !/^.*(?:^|[\\/])?node_modules[\\/].*\(\d+,\d+\): error TS\d+:/.test(s))
if (result.status !== 0 && (own.length || !lines.length)) {
  console.error(own.join('\n') || '控制台类型检查未完成')
  process.exitCode = 1
} else console.log('控制台项目诊断 0，第三方源码诊断 ' + (lines.length - own.length))
