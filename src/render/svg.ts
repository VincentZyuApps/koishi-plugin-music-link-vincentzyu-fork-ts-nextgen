import { duration } from '../core/types'
import { escape, Layout } from './layout'
export function template(l: Layout) {
  const { width, height, background, accent, fg, muted, g, w, h, thumb: s } = l
  const text = (x: number, y: number, px: number, v: string, fill = fg, anchor = 'start') =>
    `<text x="${x}" y="${y}" font-size="${px}" fill="${fill}" text-anchor="${anchor}">${escape(v)}</text>`
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${width}" height="${height}" font-family="${escape(g.font.enabled ? g.font.families.join(',') : 'sans-serif')}">
    <rect width="100%" height="100%" fill="${background}"/>
    <rect x="16" y="19" width="4" height="18" rx="2" fill="${accent}"/>
    ${text(29, 34, 16, l.title)}${text(width - 18, 34, 11, 'MUSIC LINK', muted, 'end')}
    ${l.items
      .map(({ song, x, y, chip, ink, badge, label, left, name, artist, album }) => {
        const clip = 'cover' + song.ordinal,
          top = (h - s) / 2
        const shape = `<rect x="27" y="${top}" width="${s}" height="${s}" rx="5"/>`
        const art = song.thumbnail
          ? `<clipPath id="${clip}">${shape}</clipPath><image x="27" y="${top}" width="${s}" height="${s}" preserveAspectRatio="xMidYMid slice" clip-path="url(#${clip})" xlink:href="${song.thumbnail}"/>`
          : `<g fill="${accent}" opacity=".17">${shape}</g>${text(27 + s / 2, h / 2 + 5, 16, '♪', muted, 'middle')}`
        return `<g transform="translate(${x} ${y})">
      ${g.showBackground ? `<rect width="${w}" height="${h}" fill="${accent}" fill-opacity=".075" rx="7"/>` : ''}
      ${g.showDividers ? `<path d="M 5 ${h + 3} h ${w - 10}" stroke="${muted}" stroke-opacity=".15" stroke-width=".6"/>` : ''}
      ${text(13, h / 2 + 4, 10, String(song.ordinal), muted, 'middle')}${s ? art : ''}
      ${text(left, h / 2 - 7, 12, name)}${text(left, h / 2 + 7, 10, artist, muted)}${text(left, h / 2 + 19, 9, album, muted)}
      <rect x="${w - badge - 5}" y="${h / 2 - 18}" width="${badge}" height="14" rx="4" fill="${chip}"/>
      ${text(w - badge / 2 - 5, h / 2 - 7, 9, label, ink, 'middle')}${text(w - 6, h / 2 + 7, 9, duration(song.duration), muted, 'end')}</g>`
      })
      .join('')}
    ${g.showVersion ? text(16, height - 12, 9, l.footer, muted) : ''}</svg>`
}
export async function svg(l: Layout) {
  const { Resvg } = await import('@resvg/resvg-js')
  const { font } = l.g
  return new Resvg(template(l), {
    fitTo: { mode: 'zoom', value: l.scale },
    font: {
      loadSystemFonts: true,
      fontFiles: font.enabled ? font.files : [],
      defaultFontFamily: font.families[0] || 'sans-serif',
    },
  })
    .render()
    .asPng()
}
