// 浏览器版引擎：直接在浏览器（或 Node 测试）里创建 Cordis Context，
// 装载与 cordis.yml 完全相同的「游戏内核 + 系统 + 4 个静态 Mod + 动态装卸」插件清单。
//
// 这里没有任何游戏规则：规则全部来自 ../plugins/*.js 的 Cordis 插件。
// 与服务器版的唯一区别是不装载依赖 Node 的 net / status / server 等基础设施，
// 由 browser/input.js（键盘→game:input）与 browser/render.js（快照→Canvas/DOM）代替。

import { Context } from 'cordis'
import Timer from '@cordisjs/timer'

import * as world from '../plugins/world.js'
import * as catalog from '../plugins/catalog.js'
import * as loop from '../plugins/loop.js'
import * as input from '../plugins/input.js'
import * as player from '../plugins/player.js'
import * as enemies from '../plugins/enemies.js'
import * as ai from '../plugins/ai.js'
import * as collision from '../plugins/collision.js'
import * as combat from '../plugins/combat.js'
import * as pickups from '../plugins/pickups.js'
import * as progression from '../plugins/progression.js'
import * as upgrades from '../plugins/upgrades.js'
import * as lives from '../plugins/lives.js'
import * as hud from '../plugins/hud.js'
import * as pause from '../plugins/pause.js'
import * as dash from '../plugins/dash.js'
import * as elites from '../plugins/elites.js'
import * as liveMods from '../plugins/live-mods.js'

import * as modDoubleEnemies from '../plugins/mods/double-enemies.js'
import * as modShield from '../plugins/mods/shield.js'
import * as modMultishot from '../plugins/mods/multishot.js'
import * as modOverdrive from '../plugins/mods/overdrive.js'

// 与 cordis.yml 一致的启用清单（顺序、配置值都对齐）。
// 每一项：id、Cordis 插件模块、默认配置；options.overrides 可按 id 覆盖配置或禁用。
export const MANIFEST = [
  { id: 'timer', plugin: Timer },
  { id: 'world', plugin: world, config: { width: 960, height: 600 } },
  { id: 'catalog', plugin: catalog },
  { id: 'loop', plugin: loop, config: { tickRate: 30 } },
  { id: 'input', plugin: input },
  { id: 'player', plugin: player, config: { speed: 235 } },
  { id: 'enemies', plugin: enemies, config: { baseInterval: 1.3, maxEnemies: 16, baseSpeed: 64, waveDuration: 14 }, toggleable: true },
  { id: 'elites', plugin: elites, toggleable: true },
  { id: 'ai', plugin: ai, toggleable: true },
  { id: 'collision', plugin: collision, toggleable: true },
  { id: 'combat', plugin: combat, config: { fireInterval: 0.46, bulletSpeed: 560 }, toggleable: true },
  { id: 'dash', plugin: dash, config: { cooldown: 2.4 }, toggleable: true },
  { id: 'pickups', plugin: pickups, toggleable: true },
  { id: 'progression', plugin: progression, toggleable: true },
  { id: 'upgrades', plugin: upgrades, config: { choices: 3 }, toggleable: true },
  { id: 'lives', plugin: lives, config: { maxHp: 100, invulnTime: 1.0 } },
  { id: 'hud', plugin: hud, toggleable: true },
  { id: 'pause', plugin: pause, toggleable: true },
  { id: 'mod-double-enemies', plugin: modDoubleEnemies, toggleable: true },
  { id: 'mod-shield', plugin: modShield, toggleable: true },
  { id: 'mod-multishot', plugin: modMultishot, toggleable: true },
  { id: 'mod-overdrive', plugin: modOverdrive, toggleable: true },
  { id: 'live-mods', plugin: liveMods },
]

/**
 * 在给定的 Cordis Context 上装载浏览器版游戏插件。
 * @param {object} options
 * @param {number} [options.seed] 世界随机种子（不传则由 world 插件随机生成）
 * @param {boolean} [options.autoStart] loop 是否用 timer 自动按 tickRate 推进（默认 true，测试可传 false 手动 step）
 * @param {string[]} [options.disable] 需要禁用的插件 id 列表
 * @param {Record<string, object>} [options.overrides] 按插件 id 覆盖配置
 * @param {Context} [options.ctx] 使用已有 Context（默认新建）
 */
export async function bootArena(options = {}) {
  const {
    seed,
    autoStart = true,
    disable = [],
    overrides = {},
    ctx = new Context(),
  } = options
  const disabled = new Set(disable)

  const fibers = []
  const states = new Map()
  for (const entry of MANIFEST) {
    if (disabled.has(entry.id)) continue
    const config = {
      ...(entry.config ?? {}),
      ...(overrides[entry.id] ?? {}),
    }
    if (entry.id === 'world' && seed !== undefined) config.seed = seed
    if (entry.id === 'loop') config.autoStart = autoStart
    const fiber = ctx.use(entry.plugin, Object.keys(config).length ? config : undefined)
    await fiber
    fibers.push(fiber)
    states.set(entry.id, { entry, config, fiber, enabled: true })
  }

  const worldSvc = ctx.get('game:world')
  const catalogSvc = ctx.get('game:catalog')
  const loopSvc = ctx.get('game:loop')

  const arena = {
    ctx,
    fibers,
    world: worldSvc,
    catalog: catalogSvc,
    loop: loopSvc,
    input: ctx.get('game:input'),
    upgrades: ctx.get('game:upgrades'),
    lives: ctx.get('game:lives'),
    enemies: ctx.get('game:enemies'),
    liveMods: ctx.get('game:liveMods'),

    /** 与 net.buildState() 同形的快照（world 快照 + 插件目录） */
    snapshot() {
      return {
        ...worldSvc.snapshot(),
        plugins: catalogSvc.list(),
      }
    },

    /** 手动推进 n 个 tick（autoStart=false 的测试用） */
    step(n = 1) {
      for (let i = 0; i < n; i++) loopSvc.step()
    },

    /** 动态装卸 chaos 模组（走 live-mods 插件，与按 M 同一条路径） */
    async toggleChaos() {
      return arena.liveMods.toggle('chaos')
    },

    /** 实验室抽屉用：列出清单插件与启停状态 */
    pluginStates() {
      return [...states.values()].map(state => ({
        id: state.entry.id,
        enabled: state.enabled,
        toggleable: !!state.entry.toggleable,
      }))
    },

    /** 实验室抽屉用：运行中启用 / 停用清单内的可切换插件（Cordis fiber dispose / ctx.use） */
    async togglePlugin(id) {
      const state = states.get(id)
      if (!state) throw new Error(`togglePlugin: unknown plugin "${id}"`)
      if (!state.entry.toggleable) throw new Error(`togglePlugin: plugin "${id}" is required by the arena`)
      if (state.enabled) {
        await state.fiber.dispose()
        state.enabled = false
        const index = fibers.indexOf(state.fiber)
        if (index >= 0) fibers.splice(index, 1)
      } else {
        const cfg = { ...state.config }
        const fiber = ctx.use(state.entry.plugin, Object.keys(cfg).length ? cfg : undefined)
        await fiber
        state.fiber = fiber
        state.enabled = true
        fibers.push(fiber)
      }
      return state.enabled
    },

    async dispose() {
      for (const fiber of [...fibers].reverse()) {
        try { await fiber.dispose() } catch {}
      }
      fibers.length = 0
      states.clear()
      try { await ctx.fiber.dispose() } catch {}
    },
  }

  return arena
}
