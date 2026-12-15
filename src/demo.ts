import { colors } from './config'
import { normalize } from './core/types'
import type { Entry } from './config'

export async function demo(entry: Entry, platforms: string[]) {
  const names = ['深蓝列车', '四月的风', '城市漫游', '落日之后', '晴朗一刻', '海边散步']
  return Promise.all(
    names.map(async (name, i) => {
      const platform = platforms[i % platforms.length]
      const row = normalize(entry, platform, {
        id: String(i + 1),
        name,
        artist: ['空港乐团', '晴川', '山间电台'][i % 3],
        album: '离线样例',
        duration: 182000 + i * 17000,
      })
      row.ordinal = i + 1
      if (i !== 4) {
        const sharp = (await import('sharp')).default
        const art = `<svg width="120" height="120" xmlns="http://www.w3.org/2000/svg"><rect width="120" height="120" fill="${colors[platform]}"/><circle cx="${26 + i * 11}" cy="44" r="28" fill="#ffedbd"/><path d="M0 82 Q60 36 120 90V120H0Z" fill="#222747"/><path d="M0 74 Q60 130 120 64V120H0Z" fill="#fff" opacity=".38"/></svg>`
        row.thumbnail =
          'data:image/png;base64,' + (await sharp(Buffer.from(art)).png().toBuffer()).toString('base64')
      }
      return row
    }),
  )
}
