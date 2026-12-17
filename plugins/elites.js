// 精英与首领波次插件：监听波次推进，在第 2 波起每波派出一只精英，每 4 波（第 4 / 8 / … 波）派出一只首领。
// 高血量、高分数、高经验，给 30~60 秒的节奏带来明确高潮；卸载时清理自己生成的敌人，启停可逆。

export const name = 'game:elites'
export const inject = ['game:world', 'game:loop', 'game:catalog']

export function apply(ctx, config = {}) {
  const world = ctx.get('game:world')
  const loop = ctx.get('game:loop')
  const catalog = ctx.get('game:catalog')

  const eliteStartWave = Number(config.eliteStartWave ?? 2)
  const bossEvery = Number(config.bossEvery ?? 4)
  const spawned = new Set()
  let lastWave = 1
  let timer = 0

  function edgePoint(radius) {
    const margin = radius + 8
    const edge = Math.floor(world.random() * 4)
    if (edge === 0) return { x: margin + world.random() * (world.width - margin * 2), y: margin }
    if (edge === 1) return { x: world.width - margin, y: margin + world.random() * (world.height - margin * 2) }
    if (edge === 2) return { x: margin + world.random() * (world.width - margin * 2), y: world.height - margin }
    return { x: margin, y: margin + world.random() * (world.height - margin * 2) }
  }

  function spawnChampion(kind, wave) {
    const isBoss = kind === 'boss'
    const radius = isBoss ? 30 : 17
    const { x, y } = edgePoint(radius)
    const hp = isBoss ? 30 + wave * 6 : 8 + wave * 2
    const score = isBoss ? 240 + wave * 30 : 70 + wave * 8
    const xp = isBoss ? 18 + wave : 5 + Math.floor(wave / 2)
    const damage = isBoss ? 34 : 24
    const speed = (isBoss ? 58 : 82) * (1 + (wave - 1) * 0.03)
    const entity = world.createEntity('enemy', {
      position: { x, y },
      velocity: { x: 0, y: 0 },
      render: {
        shape: isBoss ? 'star' : 'hex',
        sprite: kind,
        radius,
        color: isBoss ? '#ff4d7d' : '#ff7bd5',
        stroke: isBoss ? '#ffe3ea' : '#fff0fb',
        strokeWidth: isBoss ? 2.6 : 2.2,
        glow: isBoss ? 26 : 18,
        rotation: 0,
        pulse: isBoss ? 0.05 : 0.04,
        pulseSpeed: 3.4,
      },
      collider: { radius },
      enemy: { kind, score, xp, damage, champion: true },
      health: { hp, maxHp: hp },
      ai: { kind: 'chaser', baseSpeed: speed, speed },
    })
    spawned.add(entity.id)
    world.fx({
      kind: 'burst', x, y,
      color: isBoss ? '#ff4d7d' : '#ff7bd5',
      count: isBoss ? 26 : 14, radius: isBoss ? 70 : 42, life: 0.5,
    })
    world.fx({ kind: 'ring', x, y, color: isBoss ? '#ff4d7d' : '#ff7bd5', radius: radius + 26, life: 0.45 })
    return entity
  }

  function onWave(wave) {
    if (wave < eliteStartWave) return
    if (bossEvery > 0 && wave % bossEvery === 0) {
      spawnChampion('boss', wave)
      world.fx({ kind: 'announce', text: `首领来袭 · 第 ${wave} 波`, color: '#ff4d7d', life: 1.8 })
      ctx.emit('game/boss-spawned', { wave, tick: world.tick })
    } else {
      spawnChampion('elite', wave)
      world.fx({ kind: 'announce', text: '精英来袭', color: '#ff7bd5', life: 1.3 })
    }
  }

  const elites = {
    spawnChampion,
    get lastWave() { return lastWave },
    get spawned() { return [...spawned] },
  }
  ctx.provide('game:elites', elites)

  ctx.effect(() => catalog.register('elites', {
    name: '精英 · 首领波次',
    kind: 'system',
    description: `第 ${eliteStartWave} 波起每波精英，每 ${bossEvery} 波首领；高血量高回报`,
  }))

  // 事件驱动的波次刷新（只在新波次到来时触发一次）
  ctx.effect(() => {
    const off = ctx.on('game/wave', ({ wave }) => {
      if (typeof wave !== 'number' || wave <= lastWave) return
      lastWave = wave
      onWave(wave)
    })
    return off
  })

  ctx.effect(() => loop.addSystem('elites', 21, () => {
    // 兜底：如果 game/wave 事件被其它插件屏蔽，仍按 world.wave 检查
    const wave = world.wave
    if (wave > lastWave) {
      lastWave = wave
      onWave(wave)
    }
  }))

  ctx.effect(() => loop.addResetHandler('elites', 21, () => {
    lastWave = 1
    timer = 0
    spawned.clear()
  }))

  ctx.effect(() => () => {
    for (const id of spawned) {
      if (world.getEntity(id)) world.removeEntity(id)
    }
    spawned.clear()
    void timer
  })
}
