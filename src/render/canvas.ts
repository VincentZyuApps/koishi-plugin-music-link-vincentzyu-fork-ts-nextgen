import { duration } from '../core/types'
import { Layout } from './layout'
const registered = new Set<string>()
export async function canvas(l: Layout) {
  const { createCanvas, loadImage, GlobalFonts } = await import('@napi-rs/canvas')
  const { width, height, scale, background, accent, fg, muted, g, w, h, thumb: s } = l
  if (g.font.enabled)
    for (const file of g.font.files) {
      if (!registered.has(file) && GlobalFonts.registerFromPath(file)) registered.add(file)
    }
  const target = createCanvas(Math.ceil(width * scale), Math.ceil(height * scale))
  const c = target.getContext('2d')
  c.scale(scale, scale)
  const family = g.font.enabled ? g.font.families.join(', ') : 'sans-serif'
  function text(
    x: number,
    y: number,
    px: number,
    v: string,
    fill = fg,
    align: 'left' | 'center' | 'right' = 'left',
  ) {
    c.fillStyle = fill
    c.font = px + 'px ' + family
    c.textAlign = align
    c.fillText(v, x, y)
  }
  function box(x: number, y: number, w: number, h: number, r: number, fill: string) {
    c.beginPath()
    c.roundRect(x, y, w, h, r)
    c.fillStyle = fill
    c.fill()
  }
  box(0, 0, width, height, 0, background)
  box(16, 19, 4, 18, 2, accent)
  text(29, 34, 16, l.title)
  text(width - 18, 34, 11, 'MUSIC LINK', muted, 'right')
  for (const { song, x, y, chip, ink, badge, label, left, name, artist, album } of l.items) {
    c.save()
    c.translate(x, y)
    if (g.showBackground) box(0, 0, w, h, 7, accent + '13')
    if (g.showDividers) box(5, h + 3, w - 10, 0.6, 0, muted + '28')
    text(13, h / 2 + 4, 10, String(song.ordinal), muted, 'center')
    if (s) {
      c.save()
      const top = (h - s) / 2
      box(27, top, s, s, 5, accent + '2c')
      c.clip()
      let painted = false
      try {
        if (song.thumbnail) {
          const image = await loadImage(Buffer.from(song.thumbnail.split(',')[1], 'base64'))
          const side = Math.min(image.width, image.height)
          c.drawImage(image, (image.width - side) / 2, (image.height - side) / 2, side, side, 27, top, s, s)
          painted = true
        }
      } catch {
        /* 该行回退到占位图 */
      }
      if (!painted) text(27 + s / 2, h / 2 + 5, 16, '♪', muted, 'center')
      c.restore()
    }
    text(left, h / 2 - 7, 12, name)
    text(left, h / 2 + 7, 10, artist, muted)
    text(left, h / 2 + 19, 9, album, muted)
    box(w - badge - 5, h / 2 - 18, badge, 14, 4, chip)
    text(w - badge / 2 - 5, h / 2 - 7, 9, label, ink, 'center')
    text(w - 6, h / 2 + 7, 9, duration(song.duration), muted, 'right')
    c.restore()
  }
  if (g.showVersion) text(16, height - 12, 9, l.footer, muted)
  return target.toBuffer('image/png')
}
