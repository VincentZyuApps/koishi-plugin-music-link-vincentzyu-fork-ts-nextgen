import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto'
import { json, receive, Request } from '../infra/network'
import type { Archive } from './archive'

type Spec = Record<string, any>
function transform(s: Spec) {
  const text = String(s.text ?? s.input ?? '')
  const format = s.encoding === 'hex' ? 'hex' : 'base64'
  switch (s.operation) {
    case 'md5':
    case 'sha256':
    case 'sha1':
      return createHash(s.operation).update(text).digest('hex')
    case 'base64':
      return Buffer.from(text).toString('base64')
    case 'base64_decode':
      return Buffer.from(text, 'base64').toString()
    case 'aes': {
      const key = Buffer.from(String(s.key))
      const iv = s.mode === 'ecb' ? null : Buffer.from(String(s.iv))
      const id = 'aes-' + key.length * 8 + (iv ? '-cbc' : '-ecb')
      const cipher = s.decrypt ? createDecipheriv(id, key, iv) : createCipheriv(id, key, iv)
      return Buffer.concat([
        cipher.update(Buffer.from(text, s.decrypt ? format : 'utf8')),
        cipher.final(),
      ]).toString(s.decrypt ? 'utf8' : format)
    }
    case 'rsa_modpow': {
      if (text.length > 4096 || typeof s.modulus !== 'string' || !/^[a-f\d]{128,1024}$/i.test(s.modulus))
        break
      const mod = BigInt('0x' + s.modulus)
      const buffer = Buffer.from(text, s.inputEncoding === 'hex' ? 'hex' : 'utf8')
      let a = BigInt('0x' + (s.reverse ? buffer.reverse() : buffer).toString('hex'))
      let result = 1n
      for (let n = Number(s.exponent ?? 65537) >>> 0; n; n >>>= 1) {
        if (n & 1) result = (result * a) % mod
        a = (a * a) % mod
      }
      return result.toString(16).padStart(Math.min(Number(s.width || 256), 1024), '0')
    }
  }
  throw Error('不支持此操作')
}
function pairs(s = '') {
  const map = new Map<string, string>()
  for (const part of String(s).split(/;\s*|,\s*(?=[^=;,\s]+=)/)) {
    const i = part.indexOf('=')
    const name = part.slice(0, i).trim()
    if (i > 0 && !/^(expires|path|domain|max-age|samesite|priority)$/i.test(name))
      map.set(name, part.slice(i + 1))
  }
  return map
}
export type Storage = Record<string, string>
export function host(archive: Archive, initial: Storage, fixture?: Record<string, unknown>, proxy = '') {
  const { permissions } = archive.manifest
  const storage: Storage = Object.assign(Object.create(null), initial)
  let requests = 0,
    failures = 0
  const methods: Record<string, (...args: any[]) => unknown> = {
    // 禁止向 Lua 注入 JS 对象时，JSON null 必须先转换为 Lua nil。
    json_encode: (value) => JSON.stringify(value),
    json_decode: (value) => json(value, true),
    now: Date.now,
    url_encode: encodeURIComponent,
    random_hex: (n: number) => randomBytes(Math.max(0, Math.min(1024, Number(n)))).toString('hex'),
    crypto: transform,
    cookie_field: (s, k) => pairs(s).get(k) || '',
    cookie_merge: (a, b) => Array.from(pairs(String(a) + '; ' + String(b)), (x) => x.join('=')).join('; '),
    cookie_compact: (s) => Array.from(pairs(s), (x) => x.join('=')).join('; '),
    storage_get: (key) => (permissions.storage === true ? storage[key] : undefined),
    storage_set: (key, value) => {
      if (permissions.storage !== true || typeof key !== 'string' || key.length > 160) throw Error()
      if (key === 'debug_logs') return false
      if (value == null) delete storage[key]
      else {
        if (
          typeof value !== 'string' ||
          Buffer.byteLength(JSON.stringify({ ...storage, [key]: value })) > 1048576
        )
          throw Error()
        storage[key] = value
      }
      return true
    },
  }
  return {
    storage,
    methods,
    reset() {
      requests = failures = 0
    },
    failed: () => failures > 0,
    async http(spec: Request) {
      if (++requests > 24) {
        failures++
        return undefined
      }
      try {
        if (fixture) {
          const hit = Object.keys(fixture).find((k) => spec.url.includes(k))
          return {
            status: 200,
            headers: {},
            body: JSON.stringify(hit ? fixture[hit] : { code: 200, status: 1, data: {} }),
          }
        }
        const res = await receive(spec, 4 * 1024 * 1024, 9000, permissions.network, undefined, proxy)
        if (res.status >= 400) failures++
        return { status: res.status, headers: res.headers, body: res.data.toString() }
      } catch {
        failures++
        return undefined
      }
    },
  }
}
