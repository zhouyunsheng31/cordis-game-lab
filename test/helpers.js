// 测试辅助：用临时 JSON 配置树装载真实的 Cordis 插件，并返回常用服务与手动 tick 的句柄。
// 每个测试的配置写在仓库根目录的 .tmp-test-* 目录里（已 gitignore），结束后删除。

import { Context } from 'cordis'
import Fs from '@cordisjs/fs'
import NodeFs from '@cordisjs/fs-node'
import Include from '@cordisjs/include'
import { Spec } from '@cordisjs/spec'
import { mkdtemp, writeFile, rm } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
export const repoRoot = path.resolve(here, '..')

const CORE_PLUGINS = [
  ['world', 'plugins/world.js'],
  ['catalog', 'plugins/catalog.js'],
  ['loop', 'plugins/loop.js'],
  ['input', 'plugins/input.js'],
  ['player', 'plugins/player.js'],
  ['enemies', 'plugins/enemies.js'],
  ['elites', 'plugins/elites.js'],
  ['ai', 'plugins/ai.js'],
  ['collision', 'plugins/collision.js'],
  ['combat', 'plugins/combat.js'],
  ['dash', 'plugins/dash.js'],
  ['pickups', 'plugins/pickups.js'],
  ['progression', 'plugins/progression.js'],
  ['upgrades', 'plugins/upgrades.js'],
  ['lives', 'plugins/lives.js'],
  ['hud', 'plugins/hud.js'],
  ['pause', 'plugins/pause.js'],
  ['live-mods', 'plugins/live-mods.js'],
]

const MOD_PLUGINS = {
  'double-enemies': ['mod-double-enemies', 'plugins/mods/double-enemies.js'],
  shield: ['mod-shield', 'plugins/mods/shield.js'],
  overdrive: ['mod-overdrive', 'plugins/mods/overdrive.js'],
  multishot: ['mod-multishot', 'plugins/mods/multishot.js'],
}

function toPosix(value) {
  return value.split(path.sep).join('/')
}

export async function bootGame(options = {}) {
  const {
    mods = [],
    disable = [],
    autoStart = false,
    seed = 20261216,
    world: worldConfig = {},
    loop: loopConfig = {},
    lives: livesConfig = {},
    enemies: enemiesConfig = {},
    player: playerConfig = {},
    server = null,
  } = options

  const dir = await mkdtemp(path.join(repoRoot, '.tmp-test-'))
  const disabled = new Set(disable)
  const decls = []

  const pluginName = (absPath) => {
    let rel = toPosix(path.relative(dir, absPath))
    if (!rel.startsWith('.')) rel = './' + rel
    return rel
  }

  const add = (id, name, config) => {
    const decl = { id, name }
    if (config !== undefined) decl.config = config
    decls.push(decl)
  }

  // loop 的 ctx.interval 来自 std:timer
  add('timer', '@cordisjs/timer')

  for (const [id, file] of CORE_PLUGINS) {
    if (disabled.has(id)) continue
    let config
    if (id === 'world') config = { width: 960, height: 600, seed, ...worldConfig }
    else if (id === 'loop') config = { tickRate: 30, autoStart, ...loopConfig }
    else if (id === 'lives') config = { maxHp: 100, invulnTime: 1, ...livesConfig }
    else if (id === 'enemies') config = { ...enemiesConfig }
    else if (id === 'player') config = { ...playerConfig }
    add(id, pluginName(path.join(repoRoot, file)), config)
  }

  for (const name of mods) {
    const entry = MOD_PLUGINS[name]
    if (!entry) throw new Error(`unknown mod in test helper: ${name}`)
    const [id, file] = entry
    if (disabled.has(id) || disabled.has(name)) continue
    add(id, pluginName(path.join(repoRoot, file)))
  }

  if (server) {
    const serverOpts = typeof server === 'object' ? server : {}
    add('server', '@cordisjs/server', {
      host: '127.0.0.1',
      port: serverOpts.port ?? 0,
      ...(serverOpts.maxPort !== undefined ? { maxPort: serverOpts.maxPort } : {}),
    })
    if (serverOpts.static !== false) {
      add('server-static', '@cordisjs/server-static', {
        root: pluginName(path.join(repoRoot, 'public')),
        fallthrough: true,
      })
    }
    if (!disabled.has('status')) add('status', pluginName(path.join(repoRoot, 'plugins/status.js')))
    if (!disabled.has('net')) add('net', pluginName(path.join(repoRoot, 'plugins/net.js')))
  }

  const file = path.join(dir, 'game.json')
  await writeFile(file, JSON.stringify(decls, null, 2))

  const relative = toPosix(path.relative(process.cwd(), file))
  const includePath = relative.startsWith('..') ? pathToFileURL(file).href : './' + relative

  const ctx = new Context()
  await ctx.use(Fs)
  await ctx.use(NodeFs)

  let include
  try {
    include = await ctx.use(Include, { path: includePath })
    await include.ctx[Spec.hostKey].settle()
  } catch (error) {
    await rm(dir, { recursive: true, force: true }).catch(() => {})
    throw error
  }

  const world = ctx.get('game:world')
  const catalog = ctx.get('game:catalog')

  return {
    ctx,
    include,
    dir,
    world,
    catalog,
    loop: ctx.get('game:loop'),
    input: ctx.get('game:input'),
    upgrades: ctx.get('game:upgrades'),
    livesSvc: ctx.get('game:lives'),
    enemiesSvc: ctx.get('game:enemies'),
    liveMods: ctx.get('game:liveMods'),
    server: ctx.get('std:server'),
    net: ctx.get('game:net'),
    snapshot() {
      return { ...world.snapshot(), plugins: catalog.list() }
    },
    /** 手动推进 n 个 tick（不自动选牌） */
    step(n = 1) {
      for (let i = 0; i < n; i++) this.loop.step()
    },
    async dispose() {
      try { await include.ctx.fiber.dispose() } catch {}
      try { await ctx.fiber.dispose() } catch {}
      await rm(dir, { recursive: true, force: true }).catch(() => {})
    },
  }
}

/** 在指定位置生成一只测试敌人（默认静止、厚血，便于验证碰撞/护盾规则） */
export function spawnEnemyAt(world, x, y, options = {}) {
  const radius = options.radius ?? 12
  const hp = options.hp ?? 999
  const components = {
    position: { x, y },
    velocity: { x: 0, y: 0 },
    render: {
      shape: 'triangle', radius, color: '#ff5d73', stroke: '#ffd6dc',
      strokeWidth: 1.5, glow: 8,
    },
    collider: { radius },
    enemy: {
      kind: options.kind ?? 'grunt',
      score: options.score ?? 10,
      xp: options.xp ?? 1,
      damage: options.damage ?? 20,
    },
    health: { hp, maxHp: hp },
  }
  if (options.ai !== false) {
    const speed = options.speed ?? 0
    components.ai = { kind: 'chaser', baseSpeed: speed, speed }
  }
  return world.createEntity('enemy', components)
}
