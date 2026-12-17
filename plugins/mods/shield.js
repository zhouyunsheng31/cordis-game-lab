// Mod：能量护盾 —— 给玩家 2 层可自动回充的护盾，受击时先由 lives 的 blocker 抵挡。
// 同时往三选一卡池注册「护盾扩容」，并在世界里放一个 ring 实体作为可视化光环（客户端无需知道护盾逻辑）。

export const name = 'game:mod-shield'
export const inject = ['game:world', 'game:lives', 'game:loop', 'game:catalog']

export function apply(ctx, config = {}) {
  const world = ctx.get('game:world')
  const lives = ctx.get('game:lives')
  const loop = ctx.get('game:loop')
  const catalog = ctx.get('game:catalog')

  const baseCharges = Number(config.charges ?? 2)
  const rechargeSeconds = Number(config.rechargeSeconds ?? 6)
  const radius = Number(config.radius ?? 26)

  function ensure() {
    const player = world.findByType('player')
    if (!player || !player.components.player) return null
    let shield = player.components.shield
    if (!shield) {
      shield = player.components.shield = { charges: baseCharges, max: baseCharges, timer: 0 }
    }
    let aura = world.findByType('shield-aura')
    if (!aura) {
      const pos = player.components.position ?? { x: 0, y: 0 }
      aura = world.createEntity('shield-aura', {
        position: { x: pos.x, y: pos.y },
        render: {
          shape: 'ring',
          sprite: 'shield',
          radius,
          color: '#6ef7c9',
          strokeWidth: 2.5,
          glow: 12,
          opacity: 0.85,
          spin: 0.9,
          dash: true,
        },
      })
    }
    return { player, shield, aura }
  }

  function blocker(hit, w) {
    const info = ensure()
    if (!info) return false
    const player = info.player
    const shield = info.shield
    if (shield.charges <= 0) return false
    shield.charges -= 1
    shield.timer = 0
    const pd = player.components.player
    if (pd) pd.invuln = 0.35
    const pos = player.components.position ?? { x: 0, y: 0 }
    w.fx({ kind: 'ring', x: pos.x, y: pos.y, color: '#6ef7c9', radius: 58, life: 0.35 })
    w.fx({ kind: 'text', x: pos.x, y: pos.y - 22, text: '护盾抵挡', color: '#6ef7c9', life: 0.7 })
    ctx.emit('game/hit-blocked', { playerId: player.id, enemyId: hit.enemyId, tick: w.tick })
    return true
  }

  ctx.effect(() => catalog.register('mod-shield', {
    name: '能量护盾',
    kind: 'mod',
    description: `${baseCharges} 层护盾抵挡伤害，每 ${rechargeSeconds}s 回充一层`,
  }))

  ctx.effect(() => lives.addBlocker(blocker))

  ctx.effect(() => loop.addSystem('mod-shield', 44, ({ dt }) => {
    const info = ensure()
    if (!info) return
    const { player, shield, aura } = info
    const ppos = player.components.position
    if (ppos && aura.components.position) {
      aura.components.position.x = ppos.x
      aura.components.position.y = ppos.y
    }
    if (shield.charges < shield.max) {
      shield.timer += dt
      if (shield.timer >= rechargeSeconds) {
        shield.charges += 1
        shield.timer = 0
        if (ppos) world.fx({ kind: 'ring', x: ppos.x, y: ppos.y, color: '#6ef7c9', radius: 40, life: 0.3 })
        ctx.emit('game/shield-recharged', { playerId: player.id, charges: shield.charges, tick: world.tick })
      }
    }
    if (aura.components.render) {
      aura.components.render.opacity = shield.charges > 0 ? 0.85 : 0.12
    }
  }))

  ctx.effect(() => loop.addResetHandler('mod-shield', 36, () => {
    ensure()
  }))

  ctx.effect(() => () => {
    const player = world.findByType('player')
    if (player?.components.shield) delete player.components.shield
    for (const entity of world.entities()) {
      if (entity.type === 'shield-aura') world.removeEntity(entity.id)
    }
  })

  ensure()

  // 可选协作：升级插件存在时贡献专属卡牌
  ctx.inject(['game:upgrades'], (sub) => {
    const upgrades = sub.get('game:upgrades')
    sub.effect(() => upgrades.register({
      id: 'shield_cap',
      name: '护盾扩容',
      icon: '⬡',
      color: '#6ef7c9',
      rarity: 'rare',
      weight: 0.8,
      description: '护盾上限 +1，并立即充满护盾',
      apply() {
        const info = ensure()
        if (!info) return
        info.shield.max += 1
        info.shield.charges = info.shield.max
        info.shield.timer = 0
      },
    }))
  })
}
