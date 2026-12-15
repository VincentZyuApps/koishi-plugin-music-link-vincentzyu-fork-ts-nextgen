import { lookup } from 'node:dns'
import { Agent, ProxyAgent, fetch } from 'undici'
import ipaddr from 'ipaddr.js'

export const sha = (data: Uint8Array | string) => createHash('sha256').update(data).digest('hex')
import { createHash } from 'node:crypto'

export function matches(host: string, rules: string[]) {
  return rules.some((rule) => (rule.startsWith('*.') ? host.endsWith(rule.slice(1)) : host === rule))
}
export function remote(input: string, rules?: string[]) {
  const url = new URL(input)
  if (
    url.protocol !== 'https:' ||
    url.port ||
    url.username ||
    url.password ||
    ipaddr.isValid(url.hostname.replace(/^\[|\]$/g, '')) ||
    !url.hostname.includes('.') ||
    (rules && !matches(url.hostname, rules))
  )
    throw Error('未授权的网络地址')
  return url
}
// 校验实际用于连接的解析结果，避免先检查域名再重复解析。
const agent = new Agent({
  connect: {
    lookup(host, options, cb) {
      lookup(host, { ...options, all: true }, (err, ips) => {
        if (err) return cb(err, '', 0)
        if (!ips.length || ips.some((i) => ipaddr.process(i.address).range() !== 'unicast')) {
          return cb(Error('禁止访问非公网地址'), '', 0)
        }
        if (options.all) return cb(null, ips as any, 0)
        cb(null, ips[0].address, ips[0].family)
      })
    },
  },
})
export interface Request {
  url: string
  headers?: Record<string, string>
  body?: string
  method?: string
}
export function proxyUrl(value: string) {
  if (!value?.trim()) return ''
  const proxy = new URL(value)
  if (
    !['http:', 'https:'].includes(proxy.protocol) ||
    proxy.username ||
    proxy.password ||
    proxy.pathname !== '/' ||
    proxy.search ||
    proxy.hash
  )
    throw Error('代理仅支持不含凭据和路径的 HTTP 或 HTTPS 地址')
  return proxy.origin
}
export async function receive(
  spec: Request,
  limit: number,
  timeout: number,
  rules?: string[],
  signal?: AbortSignal,
  proxy?: string,
) {
  const dispatcher = proxy ? new ProxyAgent(proxyUrl(proxy)) : agent
  try {
    return await request(dispatcher, spec, limit, timeout, rules, signal)
  } finally {
    if (dispatcher !== agent) await dispatcher.close()
  }
}
async function request(
  dispatcher: Agent | ProxyAgent,
  spec: Request,
  limit: number,
  timeout: number,
  rules?: string[],
  signal?: AbortSignal,
) {
  const deadline = AbortSignal.timeout(timeout)
  let url = remote(spec.url, rules)
  let headers = Object.fromEntries(
    Object.entries(spec.headers || {}).filter(
      ([key, val]) =>
        typeof val === 'string' &&
        !/^(host|content-length|connection|transfer-encoding|upgrade|proxy-.*|forwarded|x-forwarded-.*|accept-encoding)$/i.test(
          key,
        ),
    ),
  )
  const method = String(spec.method || 'GET').toUpperCase()
  if (!['GET', 'POST', 'HEAD'].includes(method) || Buffer.byteLength(spec.body || '') > 1024 * 1024)
    throw Error('不支持的请求')
  for (let redirect = 0; redirect <= 4; redirect++) {
    const res = await fetch(url, {
      method,
      headers,
      body: method === 'POST' ? spec.body : undefined,
      signal: signal ? AbortSignal.any([signal, deadline]) : deadline,
      dispatcher,
      redirect: 'manual',
    })
    const location = res.headers.get('location')
    if (res.status >= 300 && res.status < 400 && location) {
      await res.body?.cancel()
      const next = remote(new URL(location, url).href, rules)
      if (method === 'POST') throw Error('拒绝转发 POST')
      if (next.origin !== url.origin) headers = {}
      url = next
      continue
    }
    if (Number(res.headers.get('content-length')) > limit) {
      await res.body?.cancel()
      throw Error('响应过大')
    }
    let length = 0
    const buffers: Buffer[] = []
    if (res.body)
      for await (const chunk of res.body) {
        if ((length += chunk.length) > limit) throw Error('响应过大')
        buffers.push(Buffer.from(chunk))
      }
    return {
      data: Buffer.concat(buffers),
      status: res.status,
      headers: Object.fromEntries(res.headers.entries()),
      url: url.href,
    }
  }
  throw Error('重定向过多')
}
export async function download(...args: Parameters<typeof receive>) {
  const response = await receive(...args)
  if (response.status < 200 || response.status >= 300) throw Error('HTTP ' + response.status)
  return response
}
export function json(data: string, nil = false) {
  return JSON.parse(data, (_: string, v: unknown, ctx?: { source?: string }) =>
    nil && v === null
      ? undefined
      : typeof v === 'number' && Number.isInteger(v) && !Number.isSafeInteger(v) && ctx?.source
        ? ctx.source
        : v,
  )
}
export async function atomic(path: string, bytes: Uint8Array | string) {
  const { writeFile, rename, rm } = await import('node:fs/promises')
  const draft = path + '.' + crypto.randomUUID() + '.tmp'
  try {
    await writeFile(draft, bytes, { flag: 'wx', mode: 0o600 })
    await rename(draft, path)
  } finally {
    await rm(draft, { force: true })
  }
}
