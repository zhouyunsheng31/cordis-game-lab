// 战斗与子弹：自动瞄准最近敌人开火，子弹飞行、命中扣血、暴击/穿透、击杀结算得分并发出 enemy-killed。
// 通过可选注入 'game:upgrades' 往三选一卡池里注册自己的升级（关闭升级插件时战斗照常工作）。

export const name = 'game:combat'
export const inject = ['game:world', 'game:loop', 'game:catalog']

export function apply(ctx, config = {}) {
  const world = ctx.get('game:world')
  const loop = ctx.get('game:loop')
  const catalog = ctx.get('game:catalog')

  const fireInterval = Number(config.fireInterval ?? 0.46)
  const bulletSpeed = Number(config.bulletSpeed ?? 560)
  const bulletLifetime = Number(config.bulletLifetime ?? 1.0)
  const bulletRadius = Number(config.bulletRadius ?? 5)
  const baseDamage = Number(config.damage ?? 1)
  const spread = Number(config.spread ?? 0.16)
  const baseCritChance = Number(config.critChance ?? 0.06)
  const critMultiplier = Number(config.critMultiplier ?? 2)

  let cooldown = 0

  function findTarget(x, y) {
    let best = null
    let bestDist = Infinity
    for (const entity of world.entities()) {
      if (!entity.components.enemy || !entity.components.position) continue
      const pos = entity.components.position
      const dx = pos.x - x
      const dy = pos.y - y
      const dist = dx * dx + dy * dy
      if (dist < bestDist || (dist === bestDist && best && entity.id < best.entity.id)) {
        bestDist = dist
        best = { entity, dx, dy }
      }
    }
    return best
  }

  ctx.effect(() => catalog.register('combat', {
    name: '战斗 · 自动射击',
    kind: 'system',
    description: '自动瞄准最近敌人开火；命中扣血、暴击与穿透，击杀结算得分与掉落',
  }))

  ctx.on('game/bullet-hit', ({ bulletId, enemyId }) => {
    const bullet = world.getEntity(bulletId)
    const enemy = world.getEntity(enemyId)
    if (!bullet || !enemy) return
    const data = bullet.components.bullet ?? {}
    if (Array.isArray(data.hitIds) && data.hitIds.includes(enemyId)) return
    if (Array.isArray(data.hitIds)) data.hitIds.push(enemyId)

    const damage = Number(data.damage ?? 1)
    const crit = !!data.crit
    const pierce = Number(data.pierce ?? 0)
    const pos = enemy.components.position ? { ...enemy.components.position } : { x: 0, y: 0 }

    if (pierce > 0) {
      data.pierce = pierce - 1
    } else {
      world.removeEntity(bulletId)
    }

    const health = enemy.components.health
    if (health) health.hp -= damage
    if (health && health.hp > 0) {
      world.fx({
        kind: 'ring', x: pos.x, y: pos.y,
        color: crit ? '#fff3b0' : '#ffd166',
        radius: crit ? 24 : 16, life: 0.18,
      })
      if (crit) {
        world.fx({ kind: 'burst', x: pos.x, y: pos.y, color: '#fff3b0', count: 8, radius: 24, life: 0.24 })
      }
      ctx.emit('game/enemy-damaged', {
        enemyId, hp: health.hp, maxHp: health.maxHp, damage, crit, tick: world.tick,
      })
      return
    }

    world.removeEntity(enemyId)
    world.addKills(1)
    const info = enemy.components.enemy ?? {}
    const score = Number(info.score ?? 5)
    const xp = Number(info.xp ?? 1)
    const kind = info.kind ?? 'enemy'
    const color = enemy.components.render?.color ?? '#ff5d73'
    world.addScore(score)
    const heavy = kind === 'elite' || kind === 'boss' || kind === 'tank'
    world.fx({
      kind: 'burst',
      x: pos.x,
      y: pos.y,
      color,
      count: heavy ? 26 : 14,
      radius: heavy ? 60 : 34,
      life: heavy ? 0.62 : 0.4,
    })
    if (heavy) {
      world.fx({ kind: 'ring', x: pos.x, y: pos.y, color, radius: kind === 'boss' ? 90 : 54, life: 0.5 })
      world.fx({ kind: 'shake', strength: kind === 'boss' ? 11 : 6, life: kind === 'boss' ? 0.45 : 0.25 })
    }
    world.fx({ kind: 'text', x: pos.x, y: pos.y - 14, text: `+${score}`, color: '#ffd166', life: 0.7 })
    ctx.emit('game/enemy-killed', { enemyId, x: pos.x, y: pos.y, xp, score, kind, color, crit, tick: world.tick })
  })

  ctx.effect(() => loop.addSystem('combat', 35, ({ dt }) => {
    cooldown = Math.max(0, cooldown - dt)

    for (const entity of world.entities()) {
      const bullet = entity.components.bullet
      const pos = entity.components.position
      if (!bullet || !pos) continue
      const velocity = entity.components.velocity ?? { x: 0, y: 0 }
      pos.x += velocity.x * dt
      pos.y += velocity.y * dt
      bullet.life += dt
      if (bullet.life > bullet.maxLife
        || pos.x < -24 || pos.x > world.width + 24
        || pos.y < -24 || pos.y > world.height + 24) {
        world.removeEntity(entity.id)
      }
    }

    if (cooldown > 0) return
    const player = world.findByType('player')
    if (!player || !player.components.position) return
    const pd = player.components.player ?? {}
    const ppos = player.components.position
    const target = findTarget(ppos.x, ppos.y)
    if (!target) return
    const dist = Math.hypot(target.dx, target.dy)
    if (dist < 0.0001) return

    const baseAngle = Math.atan2(target.dy, target.dx)
    const shots = Math.max(1, Math.min(9, 1 + (pd.upgradeShots ?? 0) + (pd.modExtraShots ?? 0)))
    const critChance = Math.max(0, Math.min(0.85, baseCritChance + Number(pd.critChance ?? 0)))
    const pierce = Math.max(0, Math.floor(Number(pd.upgradePierce ?? 0)))
    for (let i = 0; i < shots; i++) {
      const angle = baseAngle + (i - (shots - 1) / 2) * spread
      const ux = Math.cos(angle)
      const uy = Math.sin(angle)
      const crit = world.chance(critChance)
      const rawDamage = baseDamage + (pd.upgradePower ?? 0)
      const damage = crit ? Math.round(rawDamage * critMultiplier) : rawDamage
      world.createEntity('bullet', {
        position: { x: ppos.x + ux * 20, y: ppos.y + uy * 20 },
        velocity: { x: ux * bulletSpeed, y: uy * bulletSpeed },
        render: {
          shape: 'circle',
          radius: crit ? bulletRadius + 1.6 : bulletRadius,
          color: crit ? '#fff3b0' : '#ffe066',
          glow: crit ? 22 : 16,
          stroke: '#fffbe6',
          strokeWidth: 1,
        },
        collider: { radius: crit ? bulletRadius + 1.6 : bulletRadius },
        bullet: {
          life: 0, maxLife: bulletLifetime, damage, crit, pierce,
          hitIds: [], fromX: ppos.x, fromY: ppos.y,
        },
      })
    }
    world.fx({
      kind: 'ring',
      x: ppos.x + Math.cos(baseAngle) * 20,
      y: ppos.y + Math.sin(baseAngle) * 20,
      color: '#ffe066',
      radius: 12,
      life: 0.16,
    })
    ctx.emit('game/bullet-fired', { x: ppos.x, y: ppos.y, angle: baseAngle, shots, tick: world.tick })
    cooldown = Math.max(0.1, fireInterval * Math.pow(0.84, pd.upgradeFire ?? 0))
  }))

  ctx.effect(() => loop.addResetHandler('combat', 35, () => {
    cooldown = 0
  }))

  ctx.effect(() => () => {
    for (const entity of world.entities()) {
      if (entity.components.bullet) world.removeEntity(entity.id)
    }
  })

  // 可选协作：升级插件存在时注册战斗系卡牌，卸载时自动从卡池移除
  ctx.inject(['game:upgrades'], (sub) => {
    const upgrades = sub.get('game:upgrades')
    sub.effect(() => upgrades.register({
      id: 'power',
      name: '火力增幅',
      icon: '⚔',
      color: '#ff9f6e',
      rarity: 'common',
      weight: 1.1,
      description: '子弹伤害 +1',
      apply({ playerData }) {
        if (playerData) playerData.upgradePower = (playerData.upgradePower ?? 0) + 1
      },
    }))
    sub.effect(() => upgrades.register({
      id: 'rapid',
      name: '高速射击',
      icon: '⟫',
      color: '#ffe066',
      rarity: 'rare',
      weight: 0.9,
      description: '攻击间隔 -16%',
      apply({ playerData }) {
        if (playerData) playerData.upgradeFire = (playerData.upgradeFire ?? 0) + 1
      },
    }))
    sub.effect(() => upgrades.register({
      id: 'crit',
      name: '弱点洞察',
      icon: '✧',
      color: '#ffd166',
      rarity: 'rare',
      weight: 0.85,
      description: '暴击率 +12%（暴击造成双倍伤害）',
      apply({ playerData }) {
        if (playerData) playerData.critChance = (playerData.critChance ?? 0) + 0.12
      },
    }))
    sub.effect(() => upgrades.register({
      id: 'pierce',
      name: '穿透弹',
      icon: '➤',
      color: '#8fd3ff',
      rarity: 'epic',
      weight: 0.55,
      description: '子弹可额外穿透 1 个敌人',
      apply({ playerData }) {
        if (playerData) playerData.upgradePierce = (playerData.upgradePierce ?? 0) + 1
      },
    }))
  })
}
