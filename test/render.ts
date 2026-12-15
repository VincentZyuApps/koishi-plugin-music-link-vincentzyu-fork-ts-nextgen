import test from 'node:test'
import assert from 'node:assert/strict'
import { normalize as runtime, Config, colors } from '../src/config'
import { demo } from '../src/demo'
import { template, svg } from '../src/render/svg'
import { canvas } from '../src/render/canvas'
import { puppeteer } from '../src/render/pptr'
import { layout } from '../src/render/layout'
import { markdown } from '../src/render/markdown'
import { Covers } from '../src/covers'
import sharp from 'sharp'

test('SVG 与 Canvas 各行封面、六色标签与占位实际栅格化', async () => {
  const rows = await demo('lua', Object.keys(colors))
  const cfg = runtime(Config({})).list
  for (const engine of ['svg', 'canvas'] as const) {
    cfg[engine].scale = 1
    const l = layout(rows, cfg, engine)
    const bytes = await (engine === 'svg' ? svg : canvas)(l)
    const { data, info } = await sharp(bytes).removeAlpha().raw().toBuffer({ resolveWithObject: true })
    function pixel(x: number, y: number) {
      const i = (Math.floor(y) * info.width + Math.floor(x)) * 3
      return '#' + data.subarray(i, i + 3).toString('hex')
    }
    for (const item of l.items) {
      const { x, y, song } = item
      assert.equal(pixel(x + l.w - 11, y + 9), colors[song.platform].toLowerCase())
      if (song.thumbnail) assert.notEqual(pixel(x + 35, y + 15), pixel(x + 35, y + 38))
    }
    assert.equal(info.width, l.width)
    cfg.cover.enabled = false
    assert.equal(layout(rows, cfg, engine).thumb, 0)
    cfg.cover.enabled = true
  }
})
test('Markdown 表格与分段只引用公网图，缺图不重排', async () => {
  const cfg = runtime(Config({}))
  const rows = await demo('classic', ['netease'])
  rows[0].pic = 'https://p1.music.126.net/a.jpg'
  rows[1].pic = 'https://p1.music.126.net/private.jpg?token=fixture'
  rows[0].name = '<tag>[X]|'
  const cache = new Covers()
  await cache.prepare(rows, ['markdown_table', 'markdown_style'], cfg.list)
  for (const table of [false, true]) {
    const output = markdown(rows, cfg, table)
    assert.match(output, /a\.jpg/)
    assert.doesNotMatch(output, /private\.jpg|base64/)
    assert.match(output, /command=2&enter=true/)
    assert.doesNotMatch(markdown(rows, cfg, table, false, true), /a\.jpg/)
  }
  const doc = template(layout(rows, cfg.list, 'svg'))
  assert.match(doc, /&lt;tag&gt;/)
  assert.equal((doc.match(/<image /g) || []).length, 5)
  cache.close()
})
test('Puppeteer 三套风格内嵌图像，截图失败也关闭页面', async () => {
  const cfg = runtime(Config({}))
  let closed = 0,
    html = ''
  const fake = {
    page: async () => ({
      setViewport() {},
      setContent(s: string) {
        html = s
      },
      evaluate() {},
      screenshot() {
        throw Error('fixture')
      },
      async close() {
        closed++
      },
    }),
  }
  for (const style of [1, 2, 3]) {
    await assert.rejects(puppeteer(fake, await demo('classic', ['netease']), cfg.list, { style }))
    assert.match(html, /data:image\/png;base64/)
  }
  assert.equal(closed, 3)
})
