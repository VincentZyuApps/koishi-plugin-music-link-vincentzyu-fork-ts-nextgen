import { parentPort, workerData } from 'node:worker_threads'
import { LuaFactory, decorateFunction, LuaThread } from 'wasmoon'
import { host } from './host'

// 只向扩展的独立环境提供 Lua 值。JS 对象、模块加载器和 Promise 留在闭包内。
const bootstrap = `
local invoke, request, source = _invoke, _request, _source
local env = {
  assert=assert, error=error, ipairs=ipairs, pairs=pairs, next=next, print=function() end,
  select=select, tonumber=tonumber, tostring=tostring, type=type, pcall=pcall, xpcall=xpcall,
  rawget=rawget, rawset=rawset, rawequal=rawequal, rawlen=rawlen, setmetatable=setmetatable,
  math=math, string=string, table=table, utf8=utf8, _VERSION=_VERSION,
  os={time=os.time,date=os.date,difftime=os.difftime,clock=os.clock},
}
env._G=env
local host = { log=function() end, info=function() return {apiVersion=1, name='Music Link'} end }
env.host=host
for _, key in ipairs({'json_encode','json_decode','now','url_encode','random_hex','crypto',
    'cookie_field','cookie_merge','cookie_compact','storage_get','storage_set'}) do
  host[key]=function(...)
    local ok, value=pcall(invoke,key,...)
    if not ok then error('host.'..key..' failed',0) end
    return value
  end
end
function host.http(spec)
  local ok, value=pcall(function() return request(spec):await() end)
  if not ok or not value then error('HTTP failed',0) end
  return value
end
function host.http_json(spec) return host.json_decode(host.http(spec).body) end
local settings={}
function host.add_setting(spec)
  assert(type(spec.id)=='string')
  if spec.id=='syncPlayActivity' then return false end
  if settings[spec.id]==nil then settings[spec.id]=spec.default end
  return settings[spec.id]
end
function host.add_page(spec) return type(spec)=='table' end
host.add_player_menu_item=host.add_page
local modules, loading={},{}
function env.require(name)
  assert(type(name)=='string' and name:match('^[%w_./%-]+$') and not name:find('..',1,true))
  local path=name:gsub('%.','/')
  if modules[path]~=nil then return modules[path] end
  assert(not loading[path], 'circular require')
  local code=source(path..'.lua') or source(path..'/init.lua')
  assert(code,'module missing: '..path)
  loading[path]=true
  local result=assert(load(code,'@'..path,'t',env))()
  loading[path]=nil
  if result==nil then result=true end
  modules[path]=result
  return result
end
local plugin=env.require('main')
assert(type(plugin)=='table' and type(plugin.call)=='function','missing call')
function _call(op, args) return plugin.call(op,args) end
`

async function start() {
  const port = parentPort!
  const bridge = host(workerData.archive, workerData.storage, workerData.fixture, workerData.proxy)
  const vm = await new LuaFactory().createEngine({
    enableProxy: false,
    injectObjects: false,
    traceAllocations: true,
  })
  vm.global.setMemoryMax(32 * 1024 * 1024)
  vm.global.set('_source', (key: string) => workerData.archive.files[key])
  vm.global.set(
    '_invoke',
    decorateFunction(
      (thread: LuaThread, key: string, ...args: any[]) => {
        // Wasmoon 在 C 回调内递归压入 JSON 表，较深的音乐搜索结果需要额外栈空间。
        if (key === 'json_decode' && !thread.lua.lua_checkstack(thread.address, 512))
          throw Error('Lua 栈空间不足')
        return bridge.methods[key](...args)
      },
      { receiveThread: true },
    ),
  )
  vm.global.set('_request', bridge.http)
  await vm.doString(bootstrap)
  port.on('message', async ({ op, args }) => {
    bridge.reset()
    try {
      vm.global.set('_args', args)
      vm.global.set('_op', op)
      const value = await vm.doString('return _call(_op, _args)')
      if (value?.error || (bridge.failed() && op === 'search' && !value?.songs?.length)) {
        port.postMessage({ error: '平台请求失败 ' + (Number(value?.error?.httpStatus) || '') })
      } else port.postMessage({ value, storage: bridge.storage })
    } catch {
      port.postMessage({ error: 'Lua 平台操作失败 · ' + op })
    }
  })
}
start().catch(() => parentPort!.postMessage({ error: 'Lua 平台扩展初始化失败' }))
