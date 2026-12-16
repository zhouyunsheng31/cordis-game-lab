import test from 'node:test'
import assert from 'node:assert/strict'
import { bootGame, spawnEnemyAt } from './helpers.js'

const IDLE = () => {}

test('确定性：相同种子、相同输入脚本 → 每一帧快照完全一致（含升级与 reset）', async () => {
  async function run() {
    const game = await bootGame({
      seed: 777888,
      mods: ['shield', 'multishot', 'double-enemies', 'overdrive'],
    })
    const events = []
    game.ctx.on('game/level-up', e => events.push(['level-up', e.level, e.tick]))
    game.ctx.on('game/enemy-killed', e => events.push(['kill', e.kind, e.tick]))
    game.ctx.on('game/upgrade-chosen', e => events.push(['upgrade', e.id, e.tick]))

    const snapshots = []
    for (let i = 0; i < 240; i++) {
      if (i === 0) game.input.setKeys('t', ['d'])
      if (i === 40) game.input.setKeys('t', ['s'])
      if (i === 80) game.input.setKeys('t', ['a', 'w'])
      if (i === 120) game.input.setKeys('t', [])
      game.step(1)
      if (game.world.choices.length) game.upgrades.choose(0)
      if (i % 40 === 0) snapshots.push(game.snapshot())
    }
    snapshots.push(game.snapshot())
    // 重开一局（新种子 = baseSeed + runIndex 派生），再跑一段
    game.loop.reset()
    game.input.setKeys('t', ['d'])
    for (let i = 0; i < 60; i++) {
      game.step(1)
      if (game.world.choices.length) game.upgrades.choose(0)
    }
    snapshots.push(game.snapshot())
    await game.dispose()
    return { snapshots, events }
  }

  const a = await run()
  const b = await run()
  assert.ok(a.events.length > 0, '脚本运行期间应发生事件（击杀/升级）')
  assert.deepEqual(a.snapshots, b.snapshots)
  assert.deepEqual(a.events, b.events)
  assert.ok(a.snapshots.some(s => s.entities.some(e => e.type === 'enemy')), '应有敌人')
})

test('核心规则：玩家移动、边界约束、敌人生成与追踪 AI', async (t) => {
  const game = await bootGame({ seed: 4242, autoStart: false })
  t.after(() => game.dispose())

  const player = game.world.findByType('player')
  assert.ok(player)
  assert.equal(player.components.position.x, 480)
  assert.equal(player.components.position.y, 300)

  game.input.setKeys('t', ['d'])
  game.step(30) // 1s
  assert.ok(player.components.position.x > 480 + 200, '按住 D 应向右移动')
  assert.ok(player.components.position.x <= game.world.width - player.components.collider.radius)
  game.input.clear('t')

  // 边界：一直按右下，位置不会越界
  game.input.setKeys('t', ['d', 's'])
  game.step(240)
  assert.ok(player.components.position.x <= game.world.width - 11)
  assert.ok(player.components.position.y <= game.world.height - 11)
  game.input.clear('t')

  // 敌人出现并在 AI 驱动下靠近玩家
  let guard = 0
  while (game.world.countByType('enemy') === 0 && guard < 120) {
    game.step(1)
    guard += 1
  }
  const enemy = game.world.findByType('enemy')
  assert.ok(enemy, 'startDelay 后应生成敌人')
  assert.ok(enemy.components.ai && enemy.components.ai.speed > 0)
  const dist = (a, b) => Math.hypot(a.components.position.x - b.components.position.x, a.components.position.y - b.components.position.y)
  const before = dist(enemy, player)
  game.step(15)
  const after = dist(enemy, player)
  assert.ok(after < before - 5, `AI 应让敌人靠近玩家（${before.toFixed(1)} → ${after.toFixed(1)}）`)
})

test('核心规则：碰撞 → 扣血 / 无敌帧 / 死亡结算 / 最高分跨局保留 / reset', async (t) => {
  const game = await bootGame({ seed: 555 })
  t.after(() => game.dispose())
  const { world } = game
  const player = world.findByType('player')

  const damaged = []
  const overEvents = []
  game.ctx.on('game/player-damaged', e => damaged.push(e))
  game.ctx.on('game/over', e => overEvents.push(e))

  const enemy = spawnEnemyAt(world, player.components.position.x, player.components.position.y, { damage: 25, ai: false })
  game.step(1)
  assert.equal(world.hp, 75, '接触敌人应扣 25 血')
  assert.equal(damaged.length, 1)
  assert.ok(player.components.player.invuln > 0, '受击后应有无敌帧')

  // 无敌帧期间持续重叠不再扣血
  game.step(5)
  assert.equal(world.hp, 75)

  // 等无敌帧结束仍重叠 → 再扣一次
  game.step(30)
  assert.equal(world.hp, 50)

  // 制造高分，再把血压到 10 等待下一次命中致死
  world.addScore(42)
  assert.equal(world.score, 42)
  assert.equal(world.bestScore, 42)
  world.setHp(10)
  // 跳过当前无敌帧，再等一次撞击
  player.components.player.invuln = 0
  game.step(1)
  assert.equal(world.hp, 0)
  assert.equal(world.status, 'over')
  assert.equal(overEvents.length, 1)
  assert.equal(overEvents[0].score, 42)
  assert.equal(overEvents[0].bestScore, 42)

  // 结束后世界冻结（时间不再前进）
  const frozenTime = world.time
  game.step(20)
  assert.equal(world.time, frozenTime)
  assert.equal(world.status, 'over')

  // reset 新一局：分数清零、最高分保留、新种子、玩家与初始结晶重建
  const oldSeed = world.seed
  game.loop.reset()
  const fresh = game.snapshot()
  assert.equal(fresh.status, 'playing')
  assert.equal(fresh.score, 0)
  assert.equal(fresh.bestScore, 42)
  assert.equal(fresh.hp, 100)
  assert.equal(fresh.level, 1)
  assert.equal(fresh.wave, 1)
  assert.notEqual(fresh.seed, oldSeed)
  assert.deepEqual(fresh.entities.filter(e => e.type === 'player').length, 1)
  assert.equal(fresh.entities.filter(e => e.type === 'gem').length, 3)

  // 旧敌人实体已被清空（只可能重新生成了新的，但 reset 当下为 0）
  assert.equal(fresh.entities.filter(e => e.type === 'enemy').length, 0)
  assert.ok(enemy)
})

test('经验拾取 → 升级 → 三选一暂停 → 选牌生效并恢复运行', async (t) => {
  const game = await bootGame({ seed: 31415 })
  t.after(() => game.dispose())
  const { world, upgrades } = game
  const picked = []
  game.ctx.on('game/upgrade-chosen', e => picked.push(e))

  // 注册一张必出的测试卡（权重极大，保证是 choices[0]）
  const disposeCard = upgrades.register({
    id: 'test-boost',
    name: '测试强化',
    description: '移动速度 +50',
    weight: 1e9,
    apply({ playerData }) { playerData.speed += 50 },
  })
  t.after(() => disposeCard())

  // 把玩家移到第一颗结晶上 → 拾取
  const gem = world.findByType('gem')
  const player = world.findByType('player')
  const xpBefore = world.xp
  player.components.position.x = gem.components.position.x
  player.components.position.y = gem.components.position.y
  const pickups = []
  game.ctx.on('game/pickup', e => pickups.push(e))
  game.step(1)
  assert.equal(pickups.length, 1)
  assert.equal(world.xp, xpBefore + 1)
  assert.ok(!world.getEntity(gem.id), '被拾取的结晶应被移除')

  // 补满经验触发升级
  world.addXp(world.xpToNext - world.xp)
  const beforeSpeed = player.components.player.speed
  game.step(1)
  assert.equal(world.level, 2)
  assert.equal(world.choices.length, 3)
  assert.equal(world.choices[0].id, 'test-boost')
  assert.equal(game.snapshot().paused, true)
  assert.equal(world.active, false)
  const xpToNext = world.xpToNext
  assert.ok(xpToNext > 6)

  // 暂停期间：时间与实体位置冻结
  const frozenTime = world.time
  const frozenPos = { ...player.components.position }
  game.input.setKeys('t', ['d'])
  game.step(10)
  assert.equal(world.time, frozenTime)
  assert.deepEqual(player.components.position, frozenPos)
  game.input.clear('t')

  // 非法选择被忽略
  assert.equal(upgrades.choose(99), false)
  assert.equal(world.choices.length, 3)

  // 经 game/control 事件选牌（与 WebSocket 网关走同一条路径）
  game.ctx.emit('game/control', { action: 'choose', index: 0 })
  assert.equal(world.choices.length, 0)
  assert.equal(world.active, true)
  assert.equal(picked.length, 1)
  assert.equal(picked[0].id, 'test-boost')
  assert.equal(player.components.player.speed, beforeSpeed + 50)

  // 恢复后时间继续前进
  game.step(1)
  assert.ok(world.time > frozenTime)
})

test('击杀与掉落：自动射击击杀敌人 → 得分 + 掉落经验结晶', async (t) => {
  const game = await bootGame({
    seed: 2468,
    mods: ['multishot'],
    disable: ['enemies', 'pickups'], // 自己放一只敌人，避免刷怪干扰
  })
  t.after(() => game.dispose())
  const { world } = game
  const player = world.findByType('player')
  const enemy = spawnEnemyAt(world, player.components.position.x + 120, player.components.position.y, {
    hp: 1, ai: false, score: 15, xp: 3, kind: 'grunt',
  })
  // 没有 pickups 插件时击杀不会掉结晶，但击杀/得分/击杀数应生效
  const killed = []
  game.ctx.on('game/enemy-killed', e => killed.push(e))
  let guard = 0
  while (killed.length === 0 && guard < 90) {
    game.step(1)
    guard += 1
  }
  assert.equal(killed.length, 1)
  assert.equal(killed[0].kind, 'grunt')
  assert.equal(killed[0].xp, 3)
  assert.equal(world.getEntity(enemy.id), undefined)
  assert.equal(world.score, 15)
  assert.equal(world.kills, 1)
  assert.equal(world.bestScore, 15)
})
