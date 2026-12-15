import { Schema as S } from 'koishi'
import { basic, output, middleware, download, assets, debug } from './basic'
import { render, cover, palette, text, markdown, puppeteer, svg, canvas } from './render'
import { backend, multiple } from './command'
import { netease } from './netease'
import { luoyue } from './luoyue'
import { lazer, extension } from './lazer'

export { colors, labels, links, styles, type Entry } from './common'
export { qualities, type Platform } from './quality'
export { normalize, type RuntimeConfig } from './normalize'

// 多后端分支排在最前，无显式 serverSelect 的全新实例也能得到完整默认值。
const selection = S.union([
  S.intersect([multiple, netease, luoyue, lazer]),
  S.intersect([S.object({ serverSelect: S.const('command6').required() }), netease]),
  S.intersect([S.object({ serverSelect: S.const('command9').required() }), luoyue]),
  S.intersect([S.object({ serverSelect: S.const('command10').required() }), lazer]),
])
export const Config = S.intersect([
  basic,
  render,
  cover,
  palette,
  text,
  markdown,
  puppeteer,
  svg,
  canvas,
  backend,
  selection,
  extension,
  output,
  middleware,
  download,
  assets,
  debug,
])
export type Config = ReturnType<typeof Config>
