import assert from 'node:assert/strict'
import { Archive } from '../src/lua/archive'
import { Runtime } from '../src/lua/runtime'

const lyric = '[00:01.00] Music Link'
const cloudSong = {
  id: 12345,
  name: 'Sample',
  ar: [{ name: 'Artist' }],
  dt: 180000,
  al: { name: 'Album', picUrl: 'https://p1.music.126.net/cover.jpg' },
}
const video = {
  bvid: 'BV1XX411c7mD',
  cid: 42,
  title: 'Sample',
  duration: 180,
  author: 'Artist',
  pic: 'https://i0.hdslb.com/cover.jpg',
}
const fixtures = {
  '/x/frontend/finger/spi': { code: 0, data: { b_3: 'sample', b_4: 'sample' } },
  '/x/web-interface/nav': {
    code: 0,
    data: {
      wbi_img: {
        img_url: 'https://i0.hdslb.com/0123456789abcdef0123456789abcdef.png',
        sub_url: 'https://i0.hdslb.com/0123456789abcdef0123456789abcdef.png',
      },
    },
  },
  '/x/web-interface/wbi/search/type': { code: 0, data: { result: [video], numResults: 1 } },
  '/x/web-interface/view': { code: 0, data: { ...video, pages: [video] } },
  '/x/player/playurl': {
    code: 0,
    data: {
      dash: { audio: [{ id: 30280, baseUrl: 'https://media.bilivideo.com/test.m4a', bandwidth: 192000 }] },
    },
  },
  '/v3/search/song': {
    status: 1,
    data: {
      lists: [
        {
          FileHash: '0123456789abcdef0123456789abcdef',
          SongName: 'Sample',
          SingerName: 'Artist',
          Duration: 180,
          Image: 'https://img.kugou.com/{size}/sample.jpg',
        },
      ],
    },
  },
  '/v5/url': { status: 1, url: ['https://music.kugou.com/test.mp3'], fileSize: 1024 },
  'lyrics.kugou.com/search': { status: 200, candidates: [{ id: '123', accesskey: 'fixture' }] },
  'lyrics.kugou.com/download': { status: 200, content: Buffer.from(lyric).toString('base64') },
  '/cloudsearch/pc': { code: 200, result: { songs: [cloudSong] } },
  '/song/detail': { code: 200, songs: [cloudSong] },
  '/player/url': {
    code: 200,
    data: [{ code: 200, url: 'https://m7.music.126.net/test.mp3', br: 320000, type: 'mp3', size: 1024 }],
  },
  '/song/lyric': { code: 200, lrc: { lyric } },
}
export async function verify(archive: Archive, full = true) {
  const vm = new Runtime(archive, {}, undefined, fixtures)
  const provider = archive.manifest.provider
  try {
    await vm.describe()
    if (!full) return { search: false, song: false, stream: false, lyrics: false }
    const { songs } = await vm.call('search', { query: 'Sample', limit: 3, offset: 0 })
    assert.ok(songs?.[0]?.id, '搜索契约不匹配')
    const first = songs[0]
    assert.ok(first.coverUrl && first.durationMs > 0, '封面或时长缺失')
    const args = { id: first.id, quality: 'high' }
    if (provider === 'netease') assert.equal((await vm.call('song', args))?.id, first.id)
    const stream = await vm.call('stream', args)
    if (provider === 'bilibili') {
      assert.equal(stream.url, 'https://media.bilivideo.com/test.m4a')
      assert.equal(stream.headers?.Referer, 'https://www.bilibili.com/')
      return { search: true, song: false, stream: true, lyrics: false }
    }
    assert.ok(stream?.url?.endsWith('/test.mp3'), '取流契约不匹配')
    const lyrics = await vm.call('lyrics', args)
    assert.match(JSON.stringify(lyrics), /Music Link/, '歌词契约不匹配')
    return { search: true, song: provider === 'netease', stream: true, lyrics: true }
  } finally {
    vm.close()
  }
}
