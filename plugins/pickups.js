// 经验拾取：敌人被击杀时掉落经验结晶（监听 game/enemy-killed），并周期性生成额外结晶；
// 结晶在玩家磁力范围内会被吸过去，碰到后增加经验并发出 game/pickup。

export const name = 'game:pickups'
export const inject = ['game:world', 'game:loop', 'game:catalog']

export function apply(ctx, config = {}) {
  const world = ctx.get('game:world')
  const loop = ctx.get('game:loop')
  const catalog = ctx.get('game:catalog')

  const initialGems = Number(config.initialGems ?? 3)
  const maxGems = Number(config.maxGems ?? 24)
  const ambientInterval = Number(config.ambientInterval ?? 3.2)
  const ambientValue = Number(config.ambientValue ?? 1)

  let timer = ambientInterval

  function spawnGem(x, y, value = 1) {
    if (world.countByType('gem') >= maxGems) return null
    const big = value > 2
    const radius = big ? 11 : 8
    return world.createEntity('gem', {
      position: { x, y },
      render: {
        shape: 'diamond',
        sprite: big ? 'gem-big' : 'gem',
        radius,
        color: big ? '#c77dff' : '#ffd166',
        glow: 16,
        stroke: '#fff8dc',
        strokeWidth: 1.2,
        spin: 1.5,
        pulse: 0.12,
        pulseSpeed: 3.5,
      },
      collider: { radius },
      pickup: { value, kind: 'xp' },
    })
  }

  function spawnHeal(x, y, amount = 20) {
    if (world.countByType('heal') >= 3) return null
    const radius = 10
    return world.createEntity('heal', {
      position: {
        x: Math.max(24, Math.min(world.width - 24, x)),
        y: Math.max(24, Math.min(world.height - 24, y)),
      },
      render: {
        shape: 'diamond',
        sprite: 'heart',
        radius,
        color: '#ff6b81',
        glow: 18,
        stroke: '#ffe3ea',
        strokeWidth: 1.4,
        spin: 0.8,
        pulse: 0.1,
        pulseSpeed: 3,
      },
      collider: { radius },
      pickup: { value: amount, kind: 'heal' },
    })
  }

  function spawnAmbient() {
    const margin = 42
    const x = margin + world.random() * (world.width - margin * 2)
    const y = margin + world.random() * (world.height - margin * 2)
    return spawnGem(x, y, ambientValue)
  }

  function spawnInitial() {
    // 开局把几颗经验结晶放在法阵周围，方便玩家快速拿到第一波成长
    const cx = world.width / 2
    const cy = world.height / 2
    for (let i = 0; i < initialGems; i++) {
      const angle = (i / Math.max(1, initialGems)) * Math.PI * 2 + 0.72
      const radius = 96 + (i % 2) * 26
      spawnGem(cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius, ambientValue)
    }
    timer = ambientInterval
  }

  ctx.effect(() => catalog.register('pickups', {
    name: '经验拾取',
    kind: 'system',
    description: '击杀掉落经验结晶，靠近自动吸取；精英与首领还会掉落治疗心',
  }))

  ctx.on('game/enemy-killed', (event) => {
    const { x, y, xp, kind } = event
    // 精英 / 首领额外掉落治疗心，给苦战后的玩家一点续航
    if (kind === 'elite' || kind === 'boss') {
      spawnHeal(x, y, kind === 'boss' ? 30 : 18)
    }
    const value = Math.max(1, Number(xp ?? 1))
    if (world.countByType('gem') >= maxGems) {
      // 结晶数量达到上限时直接结算经验，避免经验白白堆在场外
      world.addXp(value)
      world.fx({ kind: 'text', x, y: y - 10, text: `+${value} XP`, color: '#c77dff', life: 0.6 })
      return
    }
    spawnGem(x, y, value)
  })

  ctx.effect(() => loop.addSystem('pickups', 25, ({ dt }) => {
    timer -= dt
    if (timer <= 0) {
      if (world.countByType('gem') < maxGems) {
        spawnAmbient()
        timer += ambientInterval
        if (timer < 0) timer = 0
      } else {
        timer = 0
      }
    }

    const players = world.entities().filter(e => e.components.player && e.components.position)
    if (!players.length) return
    for (const gem of world.entities()) {
      const pickup = gem.components.pickup
      const gpos = gem.components.position
      if (!pickup || !gpos) continue
      for (const player of players) {
        const ppos = player.components.position
        const pd = player.components.player ?? {}
        const magnet = Number(pd.magnet ?? 54)
        const dx = ppos.x - gpos.x
        const dy = ppos.y - gpos.y
        const dist = Math.hypot(dx, dy)
        if (dist < 0.0001) {
          // 已在脚下，直接进入拾取判定
        } else if (dist > magnet) {
          // 远处结晶缓慢飘向玩家，保证清怪的远程击杀最终也能被吃到
          const drift = 44
          gpos.x += (dx / dist) * drift * dt
          gpos.y += (dy / dist) * drift * dt
        } else {
          const pull = 170 + (1 - dist / Math.max(1, magnet)) * 180
          const step = Math.min(dist, pull * dt)
          gpos.x += (dx / dist) * step
          gpos.y += (dy / dist) * step
        }
        const reach = (player.components.collider?.radius ?? 11)
          + (gem.components.collider?.radius ?? 8) + 5
        if (dist <= reach) {
          const value = Number(pickup.value ?? 1)
          const pickupKind = pickup.kind ?? 'xp'
          world.removeEntity(gem.id)
          if (pickupKind === 'heal') {
            world.heal(value)
            world.fx({
              kind: 'burst', x: gpos.x, y: gpos.y,
              color: gem.components.render?.color ?? '#ff6b81',
              count: 10, radius: 26, life: 0.32,
            })
            world.fx({ kind: 'text', x: gpos.x, y: gpos.y - 12, text: `+${value} HP`, color: '#7cf7c9', life: 0.6 })
          } else {
            world.addXp(value)
            world.fx({
              kind: 'burst', x: gpos.x, y: gpos.y,
              color: gem.components.render?.color ?? '#ffd166',
              count: 10, radius: 26, life: 0.32,
            })
            world.fx({ kind: 'text', x: gpos.x, y: gpos.y - 12, text: `+${value} XP`, color: '#ffd166', life: 0.6 })
          }
          ctx.emit('game/pickup', { gemId: gem.id, playerId: player.id, value, kind: pickupKind, tick: world.tick })
          break
        }
      }
    }
  }))

  ctx.effect(() => loop.addResetHandler('pickups', 25, () => {
    spawnInitial()
  }))

  ctx.effect(() => () => {
    for (const entity of world.entities()) {
      if (entity.components.pickup) world.removeEntity(entity.id)
    }
  })

  spawnInitial()
}
