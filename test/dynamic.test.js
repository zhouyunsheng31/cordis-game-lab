import test from 'node:test'
import assert from 'node:assert/strict'
import { bootGame } from './helpers.js'

test('动态装卸：运行中启用 / 卸载 chaos 模组，catalog、实体与清理都可逆', async (t) => {
  const game = await bootGame({
    seed: 2222,
    disable: ['lives', 'combat', 'pickups', 'upgrades', 'progression', 'hud', 'enemies'], // 只留世界/循环/玩家/碰撞 + live-mods
  })
  t.after(() => game.dispose())

  assert.ok(game.liveMods, 'live-mods 插件应提供 game:liveMods 服务')
  assert.equal(game.catalog.has('mod-chaos'), false)
  assert.deepEqual(game.liveMods.list(), [])

  // 动态启用：动态 import + ctx.use 装载 chaos 插件
  const on = await game.liveMods.toggle('chaos')
  assert.equal(on.active, true)
  assert.equal(game.catalog.has('mod-chaos'), true)
  assert.ok(game.catalog.list().some(p => p.id === 'mod-chaos' && p.kind === 'mod'))

  // 推进到混沌敌人出现（每 1.5s 一只）
  let chaos = null
  for (let i = 0; i < 80 && !chaos; i++) {
    game.step(1)
    chaos = game.world.entities().find(e => e.components.enemy?.kind === 'chaos')
  }
  assert.ok(chaos, '启用后应生成 kind=chaos 的紫色敌人')
  assert.equal(chaos.components.render.shape, 'star')
  assert.ok(chaos.components.health.maxHp === 2)

  // 再次 toggle：动态卸载
  const again = await game.liveMods.toggle('chaos')
  assert.equal(again.active, false)

  // 卸载：catalog 登记撤销，它生成的敌人被清理
  assert.equal(game.catalog.has('mod-chaos'), false)
  assert.equal(game.world.entities().some(e => e.components.enemy?.kind === 'chaos'), false)

  // 卸载后继续跑，不再出现混沌敌人
  game.step(120)
  assert.equal(game.world.entities().some(e => e.components.enemy?.kind === 'chaos'), false)

  // 可以再次动态启用
  const onAgain = await game.liveMods.toggle('chaos')
  assert.equal(onAgain.active, true)
  assert.equal(game.catalog.has('mod-chaos'), true)
  let chaos2 = null
  for (let i = 0; i < 80 && !chaos2; i++) {
    game.step(1)
    chaos2 = game.world.entities().find(e => e.components.enemy?.kind === 'chaos')
  }
  assert.ok(chaos2, '再次启用后应重新生成混沌敌人')
  await game.liveMods.toggle('chaos')
  assert.equal(game.catalog.has('mod-chaos'), false)
})
