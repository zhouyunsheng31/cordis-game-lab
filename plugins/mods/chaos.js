// 动态 Mod：混沌引擎 —— 由 live-mods 插件在运行中动态 import() 并装载 / 卸载。
// 激活时每 1.5s 从边缘冒出一只高速紫色「混沌」敌人；卸载时停止生成并清掉自己生成的敌人。

export const name = 'game:mod-chaos'
export const inject = ['game:world', 'game:loop', 'game:catalog']

export function apply(ctx, config = {}) {
  const world = ctx.get('game:world')
  const loop = ctx.get('game:loop')
  const catalog = ctx.get('game:catalog')

  const interval = Number(config.interval ?? 1.5)
  let timer = interval
  const spawned = new Set()

  function spawnChaos() {
    const radius = 13
    const margin = radius + 6
    const edge = Math.floor(world.random() * 4)
    let x
    let y
    if (edge === 0) {
      x = margin + world.random() * (world.width - margin * 2); y = margin
    } else if (edge === 1) {
      x = world.width - margin; y = margin + world.random() * (world.height - margin * 2)
    } else if (edge === 2) {
      x = margin + world.random() * (world.width - margin * 2); y = world.height - margin
    } else {
      x = margin; y = margin + world.random() * (world.height - margin * 2)
    }
    const speed = 130 * (1 + Math.min(0.8, world.time * 0.01))
    const entity = world.createEntity('enemy', {
      position: { x, y },
      velocity: { x: 0, y: 0 },
      render: {
        shape: 'star', sprite: 'chaos', radius, color: '#c77dff', stroke: '#f0e0ff',
        strokeWidth: 1.6, glow: 18, rotation: 0, spin: 1.2, pulse: 0.06, pulseSpeed: 5,
      },
      collider: { radius },
      enemy: { kind: 'chaos', score: 20, xp: 2, damage: 22 },
      health: { hp: 2, maxHp: 2 },
      ai: { kind: 'chaser', baseSpeed: speed, speed },
    })
    spawned.add(entity.id)
    world.fx({ kind: 'ring', x, y, color: '#c77dff', radius: radius + 14, life: 0.3 })
    return entity
  }

  ctx.effect(() => catalog.register('mod-chaos', {
    name: '混沌引擎（动态装卸）',
    kind: 'mod',
    description: '运行中装卸：持续冒出高速紫色混沌敌人，卸载时清理自己生成的敌人',
  }))

  ctx.effect(() => loop.addSystem('mod-chaos', 22, ({ dt }) => {
    timer -= dt
    if (timer <= 0) {
      timer += interval
      if (timer < 0) timer = 0
      spawnChaos()
    }
  }))

  ctx.effect(() => loop.addResetHandler('mod-chaos', 22, () => {
    timer = interval
    spawned.clear()
  }))

  ctx.effect(() => () => {
    for (const id of spawned) {
      if (world.getEntity(id)) world.removeEntity(id)
    }
    spawned.clear()
  })
}
