// 玩家移动插件：创建玩家实体，读取输入轴移动、边界约束、维护面朝方向与升级用的基础属性。
// 升级 / 模组只往 player 组件里加派生字段（speed、magnet、upgradePower...），每局重开时随玩家实体一起重置。

export const name = 'game:player'
export const inject = ['game:world', 'game:input', 'game:loop', 'game:catalog']

export function apply(ctx, config = {}) {
  const world = ctx.get('game:world')
  const input = ctx.get('game:input')
  const loop = ctx.get('game:loop')
  const catalog = ctx.get('game:catalog')

  const baseSpeed = Number(config.speed ?? 230)
  const radius = Number(config.radius ?? 14)
  const colliderRadius = Number(config.colliderRadius ?? 11)

  function spawnPlayer() {
    const existing = world.findByType('player')
    if (existing) return existing
    return world.createEntity('player', {
      position: { x: world.width / 2, y: world.height / 2 },
      velocity: { x: 0, y: 0 },
      render: {
        shape: 'circle',
        sprite: 'hero',
        radius,
        color: '#4be1ff',
        glow: 22,
        stroke: '#e6fdff',
        strokeWidth: 2.5,
        pulse: 0.045,
        pulseSpeed: 5,
        rotation: -Math.PI / 2,
        pointer: true,
      },
      collider: { radius: colliderRadius },
      player: {
        speed: baseSpeed,
        facing: -Math.PI / 2,
        moving: false,
        invuln: 0,
        magnet: 78,
      },
    })
  }

  ctx.effect(() => catalog.register('player', {
    name: '玩家移动',
    kind: 'system',
    description: 'WASD / 方向键移动，边界约束，维护面朝方向',
  }))

  ctx.effect(() => loop.addSystem('player', 10, ({ dt }) => {
    const player = world.findByType('player')
    if (!player) return
    const pos = player.components.position
    const pd = player.components.player
    if (!pos || !pd) return
    const axis = input.axis()
    if (axis.x !== 0 || axis.y !== 0) {
      pos.x += axis.x * pd.speed * dt
      pos.y += axis.y * pd.speed * dt
      pd.facing = Math.atan2(axis.y, axis.x)
      pd.moving = true
    } else {
      pd.moving = false
    }
    const pad = player.components.collider?.radius ?? colliderRadius
    pos.x = Math.max(pad, Math.min(world.width - pad, pos.x))
    pos.y = Math.max(pad, Math.min(world.height - pad, pos.y))
    if (player.components.velocity) {
      player.components.velocity.x = axis.x * pd.speed
      player.components.velocity.y = axis.y * pd.speed
    }
    if (player.components.render) player.components.render.rotation = pd.facing
  }))

  ctx.effect(() => loop.addResetHandler('player', 10, () => {
    spawnPlayer()
  }))

  // 卸载时收走自己的实体（可逆副作用）
  ctx.effect(() => () => {
    for (const entity of world.entities()) {
      if (entity.type === 'player') world.removeEntity(entity.id)
    }
  })

  spawnPlayer()
}
