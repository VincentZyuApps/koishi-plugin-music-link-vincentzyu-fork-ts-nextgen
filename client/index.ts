import type { Context } from '@koishijs/client'
import Page from './page.vue'
export default (ctx: Context) => {
  ctx.page({
    id: 'music-link-lua',
    name: 'Lua 平台扩展',
    path: '/music-link/lua',
    icon: 'market',
    authority: 4,
    order: 420,
    component: Page,
  })
}
