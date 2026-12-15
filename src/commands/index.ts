import type { Manager } from '../lua/manager'
import { player } from '../core/play'
import { cards } from './onebot-music-card-middleware'
import { registerCommand6 } from './netease'
import { registerCommand9 } from './luoyue'
import { registerCommand10 } from './lazer'
import type { Context, Command } from 'koishi'
import type { Entry } from '../config'

export function registerCommands(ctx: Context, manager: Manager) {
  const cfg = manager.cfg
  const play = player(ctx, cfg, manager)
  const registry = { ctx, cfg, play }
  const active: Partial<Record<Entry, Command>> = {
    classic: registerCommand6(registry),
    luoyue: registerCommand9(registry),
  }
  cards(ctx, cfg.onebot, play, () => !!active[cfg.onebot.target])
  return () => {
    const [platform] = manager.platforms
    if (platform && cfg.commands.lua.enabled) {
      active.lua ||= registerCommand10(registry, platform)
    } else {
      active.lua?.dispose()
      active.lua = undefined
    }
    manager.commandReady = !!active.lua
  }
}
