import test from 'node:test'
import assert from 'node:assert/strict'
import { Context } from 'cordis'
import Fs from '@cordisjs/fs'
import NodeFs from '@cordisjs/fs-node'
import Include from '@cordisjs/include'
import { Spec } from '@cordisjs/spec'
import { bootGame } from './helpers.js'

test('配置树装载：核心插件、服务、初始世界与插件目录都就绪', async (t) => {
  const game = await bootGame({ seed: 123456 })
  t.after(() => game.dispose())

  for (const name of ['game:world', 'game:catalog', 'game:loop', 'game:input', 'game:lives', 'game:enemies', 'game:upgrades', 'game:liveMods']) {
    assert.ok(game.ctx.get(name), `服务 ${name} 应已提供`)
  }

  const ids = game.catalog.list().map(plugin => plugin.id)
  for (const id of ['world', 'catalog', 'loop', 'input', 'player', 'enemies', 'ai', 'collision', 'combat', 'pickups', 'progression', 'upgrades', 'lives', 'hud', 'live-mods']) {
    assert.ok(ids.includes(id), `插件目录应包含 ${id}`)
  }
  for (const id of ['mod-double-enemies', 'mod-shield', 'mod-overdrive', 'mod-multishot']) {
    assert.ok(!ids.includes(id), `默认测试配置不应包含 mod ${id}`)
  }

  const snap = game.snapshot()
  assert.equal(snap.status, 'playing')
  assert.equal(snap.hp, 100)
  assert.equal(snap.maxHp, 100)
  assert.equal(snap.level, 1)
  assert.equal(snap.wave, 1)
  assert.deepEqual(snap.entities.map(e => e.type).sort(), ['gem', 'gem', 'gem', 'player'])
  assert.deepEqual(snap.hud.map(item => item.key), ['hp', 'level', 'wave', 'score', 'best', 'time', 'plugins'])

  // 插件列表按 kind 排序：core 在 system 之前
  const kinds = game.catalog.list().map(plugin => plugin.kind)
  assert.ok(kinds.indexOf('core') < kinds.lastIndexOf('system'))
})

test('配置驱动启停：disabled 掉的插件不装载、不注册、不产生实体与 HUD', async (t) => {
  const game = await bootGame({
    seed: 123456,
    disable: ['hud', 'pickups', 'combat', 'upgrades', 'live-mods', 'ai'],
  })
  t.after(() => game.dispose())

  const ids = game.catalog.list().map(plugin => plugin.id)
  for (const id of ['hud', 'pickups', 'combat', 'upgrades', 'live-mods', 'ai']) {
    assert.ok(!ids.includes(id), `已禁用的插件 ${id} 不应出现在目录里`)
  }
  assert.ok(game.ctx.get('game:world'), 'world 仍应可用')
  assert.equal(game.ctx.get('game:upgrades'), undefined)
  assert.equal(game.ctx.get('game:liveMods'), undefined)

  game.step(1)
  const snap = game.snapshot()
  assert.deepEqual(snap.hud, [])
  assert.deepEqual(snap.entities.map(e => e.type), ['player'])
  assert.equal(snap.score, 0)
})

test('真实 cordis.yml 配置树可装载（关闭 server 与自动 tick）', async (t) => {
  const ctx = new Context()
  await ctx.use(Fs)
  await ctx.use(NodeFs)
  const include = await ctx.use(Include, {
    path: './cordis.yml',
    patches: [
      { id: 'server', disabled: true },
      { id: 'loop', config: { tickRate: 30, autoStart: false } },
      { id: 'logger-console', disabled: true },
    ],
  })
  await include.ctx[Spec.hostKey].settle()
  t.after(async () => {
    await include.ctx.fiber.dispose()
    await ctx.fiber.dispose().catch(() => {})
  })

  const world = ctx.get('game:world')
  const loop = ctx.get('game:loop')
  const catalog = ctx.get('game:catalog')
  assert.ok(world && loop && catalog)
  const ids = catalog.list().map(plugin => plugin.id)
  for (const id of ['mod-double-enemies', 'mod-shield', 'mod-overdrive', 'mod-multishot', 'live-mods', 'hud']) {
    assert.ok(ids.includes(id), `真实配置应包含 ${id}`)
  }
  loop.step()
  const snap = world.snapshot()
  assert.ok(snap.entities.some(e => e.type === 'player'))
  assert.ok(snap.entities.some(e => e.type === 'shield-aura'))
  assert.equal(snap.hp, 100)
  assert.equal(snap.hud.length, 7)
})
