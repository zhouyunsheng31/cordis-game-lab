// 生命与结算：监听 game/player-hit，先让 blocker（护盾 mod 等）尝试抵挡，否则扣血并给无敌帧；
// 生命归零时把世界状态置为 over 并发出 game/over（最高分在 world.addScore 时已实时保存）。
// 提供 'game:lives' 服务，护盾 mod 通过 addBlocker(fn) 可逆地注册抵挡函数。

export const name = 'game:lives'
export const inject = ['game:world', 'game:loop', 'game:catalog']

export function apply(ctx, config = {}) {
  const world = ctx.get('game:world')
  const loop = ctx.get('game:loop')
  const catalog = ctx.get('game:catalog')

  const baseMaxHp = Number(config.maxHp ?? 100)
  const invulnTime = Number(config.invulnTime ?? 1.0)
  const defaultDamage = Number(config.contactDamage ?? 20)
  const blockers = new Set()

  const lives = {
    addBlocker(fn) {
      if (typeof fn !== 'function') throw new Error('lives.addBlocker: fn required')
      blockers.add(fn)
      return () => { blockers.delete(fn) }
    },
    get blockers() { return blockers.size },
  }
  ctx.provide('game:lives', lives)

  world.setMaxHp(baseMaxHp)
  world.setHp(baseMaxHp)

  ctx.effect(() => catalog.register('lives', {
    name: '生命与结算',
    kind: 'system',
    description: '受击扣血、无敌帧与死亡结算；生命归零结束本局并保留最高分',
  }))

  ctx.on('game/player-hit', (hit) => {
    if (world.status !== 'playing' || !world.active) return
    const player = world.getEntity(hit.playerId)
    if (!player) return
    const pd = player.components.player
    if (!pd || pd.invuln > 0) return

    for (const blocker of blockers) {
      let blocked = false
      try {
        blocked = blocker(hit, world) === true
      } catch (error) {
        ctx.get('std:logger')?.warn(error)
      }
      if (blocked) {
        hit.absorbed = true
        return
      }
    }

    const enemy = world.getEntity(hit.enemyId)
    const damage = Number(enemy?.components.enemy?.damage ?? defaultDamage)
    world.setHp(world.hp - damage)
    pd.invuln = invulnTime
    const pos = player.components.position ?? { x: 0, y: 0 }
    world.fx({ kind: 'burst', x: pos.x, y: pos.y, color: '#ff5d73', count: 18, radius: 46, life: 0.45 })
    world.fx({ kind: 'shake', strength: 7, life: 0.28 })
    world.fx({ kind: 'text', x: pos.x, y: pos.y - 20, text: `-${damage}`, color: '#ff6b81', life: 0.7 })
    ctx.emit('game/player-damaged', { playerId: player.id, damage, hp: world.hp, tick: world.tick })

    if (world.hp <= 0) {
      world.setStatus('over')
      pd.invuln = 0
      world.fx({ kind: 'shake', strength: 12, life: 0.6 })
      world.fx({ kind: 'burst', x: pos.x, y: pos.y, color: '#4be1ff', count: 26, radius: 80, life: 0.7 })
      ctx.emit('game/over', {
        score: world.score,
        bestScore: world.bestScore,
        level: world.level,
        kills: world.kills,
        time: world.time,
        wave: world.wave,
        tick: world.tick,
      })
    }
  })

  ctx.effect(() => loop.addSystem('lives', 45, ({ dt }) => {
    for (const entity of world.entities()) {
      const pd = entity.components.player
      if (!pd) continue
      if (pd.invuln > 0) pd.invuln = Math.max(0, pd.invuln - dt)
      if (entity.components.render) {
        entity.components.render.opacity = pd.invuln > 0
          ? (Math.floor(world.time * 14) % 2 === 0 ? 0.45 : 1)
          : 1
      }
    }
  }))

  ctx.effect(() => loop.addResetHandler('lives', 5, () => {
    world.setMaxHp(baseMaxHp)
    world.setHp(baseMaxHp)
  }))
}
