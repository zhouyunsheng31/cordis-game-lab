// 敌人生成与波次：随时间推进波次，按波次权重随机生成不同原型（三角 / 菱形 / 六边形）的敌人。
// 提供 'game:enemies' 服务，让 mod 可以用 addSpawnMultiplier(factor) 可逆地调节刷新速度与上限。

const ARCHETYPES = {
  grunt: {
    sprite: 'grunt',
    shape: 'triangle', radius: 12, color: '#ff5d73', stroke: '#ffd6dc',
    speed: 1, hp: 1, score: 10, xp: 1, damage: 18,
    weight: (wave) => 10,
  },
  runner: {
    sprite: 'runner',
    shape: 'diamond', radius: 10, color: '#ffb347', stroke: '#ffe8c2',
    speed: 1.55, hp: 1, score: 15, xp: 1, damage: 14,
    weight: (wave) => wave >= 2 ? 4 + wave * 0.5 : 0,
  },
  tank: {
    sprite: 'tank',
    shape: 'hex', radius: 18, color: '#b388ff', stroke: '#e6d8ff',
    speed: 0.62, hp: 4, score: 30, xp: 3, damage: 28,
    weight: (wave) => wave >= 3 ? 2 + wave * 0.6 : 0,
  },
  slime: {
    sprite: 'slime',
    shape: 'circle', radius: 13, color: '#7cf7c9', stroke: '#eafff7',
    speed: 0.82, hp: 2, score: 18, xp: 2, damage: 16,
    weight: (wave) => wave >= 2 ? 2.5 + wave * 0.4 : 0,
  },
  spawnling: {
    sprite: 'spawnling',
    shape: 'circle', radius: 8, color: '#9df7d6', stroke: '#f0fff9',
    speed: 1.35, hp: 1, score: 6, xp: 1, damage: 10,
    weight: () => 0, // 只由史莱姆分裂产生
  },
}

export const name = 'game:enemies'
export const inject = ['game:world', 'game:loop', 'game:catalog']

export function apply(ctx, config = {}) {
  const world = ctx.get('game:world')
  const loop = ctx.get('game:loop')
  const catalog = ctx.get('game:catalog')

  const baseInterval = Number(config.baseInterval ?? 1.25)
  const minInterval = Number(config.minInterval ?? 0.4)
  const baseMaxEnemies = Number(config.maxEnemies ?? 16)
  const baseSpeed = Number(config.baseSpeed ?? 62)
  const waveDuration = Number(config.waveDuration ?? 14)
  const startDelay = Number(config.startDelay ?? 0.9)

  let timer = startDelay
  const multipliers = new Set()
  const summons = new Set()

  function spawnFactor() {
    let factor = 1
    for (const item of multipliers) {
      const value = typeof item === 'function' ? item() : item
      if (Number.isFinite(value) && value > 0) factor *= value
    }
    return Math.max(0.2, factor)
  }

  function effectiveInterval(wave) {
    const waveScale = Math.pow(0.94, Math.max(0, wave - 1))
    return Math.max(minInterval, baseInterval * waveScale / spawnFactor())
  }

  function effectiveMax(wave) {
    const waveBonus = Math.max(0, wave - 1) * 2
    return Math.max(1, Math.round((baseMaxEnemies + waveBonus) * spawnFactor()))
  }

  function pickArchetype(wave) {
    const entries = Object.entries(ARCHETYPES)
    const weights = entries.map(([, archetype]) => Math.max(0, archetype.weight(wave)))
    const total = weights.reduce((sum, weight) => sum + weight, 0)
    if (total <= 0) return 'grunt'
    let roll = world.random() * total
    for (let i = 0; i < entries.length; i++) {
      roll -= weights[i]
      if (roll < 0) return entries[i][0]
    }
    return entries[entries.length - 1][0]
  }

  function spawnEnemy() {
    const wave = world.wave
    const kind = pickArchetype(wave)
    const archetype = ARCHETYPES[kind]
    const margin = archetype.radius + 6
    const edge = Math.floor(world.random() * 4)
    let x
    let y
    if (edge === 0) {
      x = margin + world.random() * (world.width - margin * 2)
      y = margin
    } else if (edge === 1) {
      x = world.width - margin
      y = margin + world.random() * (world.height - margin * 2)
    } else if (edge === 2) {
      x = margin + world.random() * (world.width - margin * 2)
      y = world.height - margin
    } else {
      x = margin
      y = margin + world.random() * (world.height - margin * 2)
    }
    const bonusHp = kind === 'tank' ? Math.floor((wave - 1) / 3) : 0
    const hp = archetype.hp + bonusHp
    const speed = baseSpeed * archetype.speed * (1 + (wave - 1) * 0.05) * (0.9 + world.random() * 0.2)
    const entity = world.createEntity('enemy', {
      position: { x, y },
      velocity: { x: 0, y: 0 },
      render: {
        shape: archetype.shape,
        sprite: archetype.sprite,
        radius: archetype.radius,
        color: archetype.color,
        stroke: archetype.stroke,
        strokeWidth: 1.6,
        glow: 12,
        rotation: 0,
        pulse: 0.035,
        pulseSpeed: 3,
      },
      collider: { radius: archetype.radius },
      enemy: { kind, score: archetype.score, xp: archetype.xp, damage: archetype.damage },
      health: { hp, maxHp: hp },
      ai: { kind: 'chaser', baseSpeed: speed, speed },
    })
    world.fx({ kind: 'ring', x, y, color: archetype.color, radius: archetype.radius + 12, life: 0.3 })
    return entity
  }

  function spawnSpawnling(x, y, wave, angle) {
    const archetype = ARCHETYPES.spawnling
    const radius = archetype.radius
    const posX = Math.max(radius + 4, Math.min(world.width - radius - 4, x + Math.cos(angle) * 14))
    const posY = Math.max(radius + 4, Math.min(world.height - radius - 4, y + Math.sin(angle) * 14))
    const speed = baseSpeed * archetype.speed * (1 + (wave - 1) * 0.05)
    const hp = archetype.hp
    const entity = world.createEntity('enemy', {
      position: { x: posX, y: posY },
      velocity: { x: 0, y: 0 },
      render: {
        shape: archetype.shape,
        sprite: archetype.sprite,
        radius,
        color: archetype.color,
        stroke: archetype.stroke,
        strokeWidth: 1.3,
        glow: 10,
        rotation: 0,
        pulse: 0.05,
        pulseSpeed: 4,
      },
      collider: { radius },
      enemy: { kind: 'spawnling', score: archetype.score, xp: archetype.xp, damage: archetype.damage },
      health: { hp, maxHp: hp },
      ai: { kind: 'chaser', baseSpeed: speed, speed },
    })
    summons.add(entity.id)
    world.fx({ kind: 'ring', x: posX, y: posY, color: archetype.color, radius: radius + 10, life: 0.24 })
    return entity
  }

  // 史莱姆被击杀时分裂成两只小史莱姆（子实体登记在 summons，卸载插件时一并清理）
  ctx.on('game/enemy-killed', (event) => {
    if (event?.kind !== 'slime') return
    const wave = world.wave
    spawnSpawnling(event.x, event.y, wave, 0)
    spawnSpawnling(event.x, event.y, wave, Math.PI)
  })

  const enemies = {
    addSpawnMultiplier(value) {
      multipliers.add(value)
      return () => { multipliers.delete(value) }
    },
    get factor() { return spawnFactor() },
    get interval() { return effectiveInterval(world.wave) },
    get maxEnemies() { return effectiveMax(world.wave) },
  }
  ctx.provide('game:enemies', enemies)

  ctx.effect(() => catalog.register('enemies', {
    name: '敌人生成 · 波次',
    kind: 'system',
    description: '按波次与时间提升难度，随机生成小怪 / 疾行 / 重甲 / 分裂史莱姆等敌人',
  }))

  ctx.effect(() => loop.addSystem('enemies', 20, ({ dt }) => {
    const wave = 1 + Math.floor(world.time / waveDuration)
    if (wave !== world.wave) {
      world.setWave(wave)
      world.fx({ kind: 'announce', text: `第 ${wave} 波`, color: '#ffd166', life: 1.4 })
      ctx.emit('game/wave', { wave, tick: world.tick })
    }
    timer -= dt
    if (timer <= 0) {
      if (world.countByType('enemy') < enemies.maxEnemies) {
        spawnEnemy()
        timer += enemies.interval
        if (timer < 0) timer = 0
      } else {
        timer = 0
      }
    }
  }))

  ctx.effect(() => loop.addResetHandler('enemies', 20, () => {
    timer = startDelay
    summons.clear()
  }))

  ctx.effect(() => () => {
    for (const entity of world.entities()) {
      if (entity.type === 'enemy') world.removeEntity(entity.id)
    }
    summons.clear()
  })
}
