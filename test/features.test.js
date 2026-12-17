import test from 'node:test'
import assert from 'node:assert/strict'
import { bootGame, spawnEnemyAt } from './helpers.js'
import { bootArena } from '../browser/engine.js'

test('暂停插件：手动暂停冻结世界时间，恢复后继续，reset 清除暂停', async (t) => {
  const game = await bootGame({ seed: 9001, autoStart: false })
  t.after(() => game.dispose())
  const { world, ctx, loop } = game

  assert.ok(ctx.get('game:pause'), '应提供 game:pause 服务')
  assert.equal(world.manualPaused, false)
  game.step(10)
  const before = world.time
  assert.ok(before > 0)

  const changes = []
  ctx.on('game/pause-changed', (event) => changes.push(event.paused))
  ctx.emit('game/control', { action: 'toggle-pause' })
  assert.equal(world.manualPaused, true)
  assert.equal(world.active, false)
  game.step(30)
  assert.equal(world.time, before, '暂停期间世界时间不应前进')
  assert.deepEqual(changes, [true])

  ctx.emit('game/control', { action: 'set-pause', paused: false })
  assert.equal(world.manualPaused, false)
  assert.equal(world.active, true)
  game.step(10)
  assert.ok(world.time > before, '恢复后时间继续前进')

  ctx.emit('game/control', { action: 'toggle-pause' })
  assert.equal(world.manualPaused, true)
  loop.reset()
  assert.equal(world.manualPaused, false, '新一局应自动解除暂停')
})

test('冲刺插件：冲刺位移 + 无敌帧 + 冷却 + 升级卡「幻影疾步」', async (t) => {
  const game = await bootGame({ seed: 9002, autoStart: false })
  t.after(() => game.dispose())
  const { world, ctx } = game
  const player = world.findByType('player')
  const start = { ...player.components.position }

  assert.ok(game.upgrades.list().some(card => card.id === 'dash_master'), '升级池应包含冲刺卡')
  assert.equal(typeof player.components.dash?.max, 'number')

  ctx.emit('game/control', { action: 'dash' })
  game.step(1)
  assert.ok(player.components.dash.cooldown > 0, '冲刺后进入冷却')
  assert.ok(player.components.player.invuln > 0.2, '冲刺期间获得无敌帧')
  game.step(8)
  const moved = Math.hypot(player.components.position.x - start.x, player.components.position.y - start.y)
  assert.ok(moved > 80, `冲刺应产生明显位移（实际 ${moved.toFixed(1)}px）`)

  // 冷却中再次触发无效
  const mid = { ...player.components.position }
  ctx.emit('game/control', { action: 'dash' })
  game.step(2)
  const movedAgain = Math.hypot(player.components.position.x - mid.x, player.components.position.y - mid.y)
  assert.ok(movedAgain < 1, '冷却中不应再次冲刺')

  // 冷却结束可再次冲刺
  game.step(80)
  assert.equal(player.components.dash.cooldown, 0)
  ctx.emit('game/control', { action: 'dash' })
  game.step(4)
  assert.ok(player.components.dash.cooldown > 0)

  // 升级卡生效：冷却缩短
  const beforeMax = player.components.dash.max
  const def = { id: 'dash_master' }
  assert.ok(game.upgrades.list().some(c => c.id === def.id))
  player.components.player.upgradeDash = 1
  game.step(1)
  assert.ok(player.components.dash.max < beforeMax, '幻影疾步应缩短冲刺冷却')
})

test('精英与首领波次：第 2 波起出精英，第 4 波出首领，波次事件驱动', async (t) => {
  const game = await bootGame({
    seed: 9003,
    autoStart: false,
    enemies: { waveDuration: 0.5 },
    disable: ['combat', 'pickups', 'progression', 'upgrades', 'lives', 'hud', 'live-mods'],
  })
  t.after(() => game.dispose())
  const { world } = game
  assert.ok(game.ctx.get('game:elites'), '应提供 game:elites 服务')

  // 第 1 波（0~0.5s）不应出现精英
  game.step(10)
  assert.equal(world.wave, 1)
  assert.equal(world.entities().some(e => e.components.enemy?.kind === 'elite'), false)

  // 进入第 2 波 → 精英
  game.step(10)
  assert.equal(world.wave, 2)
  const elite = world.entities().find(e => e.components.enemy?.kind === 'elite')
  assert.ok(elite, '第 2 波应生成精英')
  assert.ok(elite.components.health.maxHp > 5)
  assert.equal(elite.components.enemy.champion, true)

  // 进入第 4 波 → 首领
  game.step(40)
  assert.ok(world.wave >= 4)
  const boss = world.entities().find(e => e.components.enemy?.kind === 'boss')
  assert.ok(boss, '第 4 波应生成首领')
  assert.ok(boss.components.health.maxHp > elite.components.health.maxHp, '首领血量应高于精英')
  assert.ok(boss.components.enemy.score > elite.components.enemy.score)
})

test('战斗升级与暴击：卡池含暴击 / 穿透，暴击造成双倍伤害并记录已选卡牌', async (t) => {
  const game = await bootGame({
    seed: 9004,
    autoStart: false,
    disable: ['enemies', 'ai', 'pickups', 'progression', 'upgrades', 'lives', 'hud', 'live-mods', 'elites', 'dash', 'pause'],
  })
  t.after(() => game.dispose())
  const { world, ctx } = game
  const player = world.findByType('player')

  // 升级选牌记录（用独立一局，避免 disable upgrades）
  const upgradeGame = await bootGame({ seed: 9005, autoStart: false })
  t.after(() => upgradeGame.dispose())
  const cardIds = upgradeGame.upgrades.list().map(c => c.id)
  for (const id of ['swift', 'vitality', 'magnet', 'mend', 'power', 'rapid', 'crit', 'pierce', 'dash_master']) {
    assert.ok(cardIds.includes(id), `卡池应包含 ${id}`)
  }
  upgradeGame.world.addXp(upgradeGame.world.xpToNext)
  upgradeGame.step(1)
  assert.equal(upgradeGame.world.choices.length, 3)
  upgradeGame.upgrades.choose(0)
  const picked = upgradeGame.world.findByType('player').components.player.upgrades
  assert.equal(picked.length, 1)
  assert.ok(picked[0].id && picked[0].name && picked[0].icon && picked[0].color && picked[0].rarity)

  // 暴击：暴击率拉满后必暴击，伤害翻倍
  player.components.player.critChance = 1
  const enemy = spawnEnemyAt(world, player.components.position.x + 120, player.components.position.y, { hp: 100, ai: false, kind: 'tank' })
  const damaged = []
  ctx.on('game/enemy-damaged', (event) => damaged.push(event))
  game.step(60)
  assert.ok(damaged.length >= 2, '子弹应多次命中敌人')
  assert.ok(damaged.some(event => event.crit === true), '高暴击率下应出现暴击')
  for (const event of damaged) {
    assert.equal(event.damage, event.crit ? 2 : 1, '暴击造成双倍伤害')
  }
  assert.ok(enemy.components.health.hp < 100)
})

test('史莱姆分裂与治疗心掉落拾取', async (t) => {
  const game = await bootGame({
    seed: 9006,
    autoStart: false,
    enemies: { startDelay: 9999 },
    disable: ['ai', 'combat', 'progression', 'upgrades', 'lives', 'hud', 'live-mods', 'elites', 'dash', 'pause'],
  })
  t.after(() => game.dispose())
  const { world, ctx } = game
  const player = world.findByType('player')

  // 史莱姆被击杀 → 两只小史莱姆
  ctx.emit('game/enemy-killed', { enemyId: 'x', x: 200, y: 200, xp: 2, score: 18, kind: 'slime', tick: world.tick })
  const spawnlings = world.entities().filter(e => e.components.enemy?.kind === 'spawnling')
  assert.equal(spawnlings.length, 2, '史莱姆应分裂成两只小史莱姆')

  // 精英被击杀 → 掉落治疗心；拾取回复生命
  world.setHp(40)
  ctx.emit('game/enemy-killed', { enemyId: 'y', x: 300, y: 300, xp: 5, score: 70, kind: 'elite', tick: world.tick })
  const heal = world.findByType('heal')
  assert.ok(heal, '精英应掉落治疗心')
  player.components.position.x = heal.components.position.x
  player.components.position.y = heal.components.position.y
  game.step(1)
  assert.equal(world.hp, 58, '治疗心应回复 18 点生命')
  assert.equal(world.findByType('heal'), undefined, '拾取后治疗心移除')
})

test('浏览器引擎的插件启停：实验室可运行中停用 / 恢复模组与系统插件', async (t) => {
  const arena = await bootArena({ seed: 9007, autoStart: false })
  t.after(() => arena.dispose())

  const states = arena.pluginStates()
  assert.ok(states.find(s => s.id === 'mod-shield')?.toggleable)
  assert.ok(states.find(s => s.id === 'combat')?.toggleable)
  assert.equal(states.find(s => s.id === 'world')?.toggleable, false)

  assert.ok(arena.catalog.has('mod-shield'))
  assert.ok(arena.world.findByType('shield-aura'))
  assert.equal(await arena.togglePlugin('mod-shield'), false)
  assert.equal(arena.catalog.has('mod-shield'), false)
  assert.equal(arena.world.findByType('shield-aura'), undefined, '停用护盾模组应清理光环实体')
  assert.equal(await arena.togglePlugin('mod-shield'), true)
  assert.equal(arena.catalog.has('mod-shield'), true)
  assert.ok(arena.world.findByType('shield-aura'))

  assert.ok(arena.upgrades.list().some(c => c.id === 'power'))
  assert.equal(await arena.togglePlugin('combat'), false)
  assert.equal(arena.catalog.has('combat'), false)
  assert.ok(!arena.upgrades.list().some(c => c.id === 'power'), '停用战斗插件应移除它注册的卡牌')
  assert.equal(await arena.togglePlugin('combat'), true)
  assert.ok(arena.upgrades.list().some(c => c.id === 'power'))

  await assert.rejects(() => arena.togglePlugin('world'), /required/)
})
