import test from 'node:test'
import assert from 'node:assert/strict'
import { bootGame, spawnEnemyAt } from './helpers.js'

const PEACEFUL = ['lives', 'combat', 'pickups', 'upgrades', 'progression', 'hud', 'live-mods']

test('mod 双倍敌人：同样时长内敌人数量显著更多，spawn factor ×2', async (t) => {
  const base = await bootGame({ seed: 111, disable: PEACEFUL })
  const doubled = await bootGame({ seed: 111, mods: ['double-enemies'], disable: PEACEFUL })
  t.after(async () => { await base.dispose(); await doubled.dispose() })

  assert.equal(base.enemiesSvc.factor, 1)
  assert.equal(doubled.enemiesSvc.factor, 2)
  assert.ok(doubled.enemiesSvc.maxEnemies > base.enemiesSvc.maxEnemies)

  base.step(150) // 5 秒
  doubled.step(150)
  const baseCount = base.world.countByType('enemy')
  const doubledCount = doubled.world.countByType('enemy')
  assert.ok(baseCount >= 3, `基线 5 秒应生成至少 3 只敌人，实际 ${baseCount}`)
  assert.ok(doubledCount >= baseCount * 1.5, `双倍敌人应有明显更多敌人（${baseCount} → ${doubledCount}）`)
})

test('系统插件 AI：开启时敌人靠近玩家，禁用后敌人停在出生点', async (t) => {
  const withAi = await bootGame({ seed: 222, disable: PEACEFUL })
  const withoutAi = await bootGame({ seed: 222, disable: [...PEACEFUL, 'ai'] })
  t.after(async () => { await withAi.dispose(); await withoutAi.dispose() })

  withAi.step(60)
  withoutAi.step(60)
  const a = withAi.world.getEntity('enemy-1')
  const b = withoutAi.world.getEntity('enemy-1')
  assert.ok(a && b, '两个世界都应生成 enemy-1')
  const posA = { ...a.components.position }
  const posB = { ...b.components.position }

  withAi.step(30)
  withoutAi.step(30)
  assert.ok(withoutAi.world.getEntity('enemy-1').components.position.x === posB.x
    && withoutAi.world.getEntity('enemy-1').components.position.y === posB.y, '关闭 AI 后敌人不应移动')
  const moved = Math.hypot(
    withAi.world.getEntity('enemy-1').components.position.x - posA.x,
    withAi.world.getEntity('enemy-1').components.position.y - posA.y,
  )
  assert.ok(moved > 20, `开启 AI 后敌人应移动（实际 ${moved.toFixed(1)}px）`)
})

test('mod 能量护盾：抵挡伤害、消耗层数、自动回充；并贡献升级卡「护盾扩容」', async (t) => {
  const shielded = await bootGame({ seed: 333, mods: ['shield'], disable: ['enemies', 'combat', 'pickups', 'progression', 'hud', 'live-mods'] })
  const bare = await bootGame({ seed: 333, disable: ['enemies', 'combat', 'pickups', 'progression', 'hud', 'live-mods'] })
  t.after(async () => { await shielded.dispose(); await bare.dispose() })

  assert.equal(shielded.livesSvc.blockers, 1)
  assert.equal(bare.livesSvc.blockers, 0)

  const blocked = []
  shielded.ctx.on('game/hit-blocked', e => blocked.push(e))

  const p1 = shielded.world.findByType('player')
  const enemy1 = spawnEnemyAt(shielded.world, p1.components.position.x, p1.components.position.y, { damage: 25, ai: false })
  shielded.step(1)
  assert.equal(shielded.world.hp, 100, '护盾应完全抵挡这次伤害')
  assert.equal(p1.components.shield.charges, 1)
  assert.equal(blocked.length, 1)
  assert.ok(shielded.world.findByType('shield-aura'), '应生成 shield-aura 可视化实体')

  // 移走敌人，等待 6 秒回充（多步一点避免浮点误差）
  shielded.world.removeEntity(enemy1.id)
  shielded.step(185)
  assert.equal(p1.components.shield.charges, 2, '护盾应自动回充到 2 层')

  // 无护盾基线：同样撞击直接扣血
  const p2 = bare.world.findByType('player')
  spawnEnemyAt(bare.world, p2.components.position.x, p2.components.position.y, { damage: 25, ai: false })
  bare.step(1)
  assert.equal(bare.world.hp, 75)
})

test('mod 狂暴加速：敌人随时间变快、刷新倍率上升；禁用后速度保持 baseSpeed', async (t) => {
  const fast = await bootGame({ seed: 444, mods: ['overdrive'], disable: PEACEFUL })
  const base = await bootGame({ seed: 444, disable: PEACEFUL })
  t.after(async () => { await fast.dispose(); await base.dispose() })

  fast.step(300) // 10 秒
  base.step(300)
  assert.ok(fast.enemiesSvc.factor > 1.1, `加速 mod 的 spawn factor 应上升（实际 ${fast.enemiesSvc.factor}）`)
  assert.equal(base.enemiesSvc.factor, 1)

  const fastEnemies = fast.world.entities().filter(e => e.components.ai)
  const baseEnemies = base.world.entities().filter(e => e.components.ai)
  assert.ok(fastEnemies.length > 0 && baseEnemies.length > 0)
  const maxRatio = Math.max(...fastEnemies.map(e => e.components.ai.speed / e.components.ai.baseSpeed))
  assert.ok(maxRatio > 1.15, `敌人速度应随时间提升（最大倍率 ${maxRatio.toFixed(2)}）`)
  for (const e of baseEnemies) {
    assert.ok(Math.abs(e.components.ai.speed - e.components.ai.baseSpeed) < 1e-9)
  }
})

test('mod 扇形弹幕：首次齐射 3 枚散射子弹；基线只有 1 枚；卡池按 mod 动态扩展', async (t) => {
  const common = ['enemies', 'pickups', 'lives', 'progression', 'hud', 'live-mods']
  const single = await bootGame({ seed: 555, disable: common })
  const fan = await bootGame({ seed: 555, mods: ['multishot'], disable: common })
  t.after(async () => { await single.dispose(); await fan.dispose() })

  for (const game of [single, fan]) {
    const player = game.world.findByType('player')
    spawnEnemyAt(game.world, player.components.position.x + 150, player.components.position.y, { ai: false, hp: 999 })
  }
  single.step(2)
  fan.step(2)

  const singleBullets = single.world.entities().filter(e => e.type === 'bullet')
  const fanBullets = fan.world.entities().filter(e => e.type === 'bullet')
  assert.equal(singleBullets.length, 1, '基线一炮 1 枚子弹')
  assert.equal(fanBullets.length, 3, '扇形弹幕 mod 一炮 3 枚子弹')
  const angles = new Set(fanBullets.map(b => Math.atan2(b.components.velocity.y, b.components.velocity.x).toFixed(3)))
  assert.equal(angles.size, 3, '三枚子弹应有不同散射角')

  const baseCards = single.upgrades.list().map(c => c.id)
  for (const id of ['swift', 'vitality', 'magnet', 'mend', 'power', 'rapid']) assert.ok(baseCards.includes(id), `卡池应包含 ${id}`)
  assert.ok(!baseCards.includes('spread'))
  assert.ok(!baseCards.includes('shield_cap'))

  const shieldGame = await bootGame({ seed: 556, mods: ['shield', 'multishot'] })
  t.after(() => shieldGame.dispose())
  const cards = shieldGame.upgrades.list().map(c => c.id)
  assert.ok(cards.includes('spread'), '扇形弹幕 mod 应注册 spread 升级卡')
  assert.ok(cards.includes('shield_cap'), '护盾 mod 应注册 shield_cap 升级卡')
})

test('系统插件启停：HUD / 碰撞检测可独立关闭', async (t) => {
  const hudOff = await bootGame({ seed: 666, disable: ['hud'] })
  const noCollision = await bootGame({ seed: 666, disable: ['collision'] })
  t.after(async () => { await hudOff.dispose(); await noCollision.dispose() })

  assert.deepEqual(hudOff.snapshot().hud, [], '关闭 hud 插件后没有任何 HUD 条目')

  const player = noCollision.world.findByType('player')
  spawnEnemyAt(noCollision.world, player.components.position.x, player.components.position.y, { damage: 30, ai: false })
  noCollision.step(3)
  assert.equal(noCollision.world.hp, 100, '关闭 collision 后接触敌人不扣血')
})
