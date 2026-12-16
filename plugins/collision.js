// 碰撞检测：圆形碰撞。只发出语义事件，不直接改数值，方便生命 / 护盾 / 战斗插件各自响应。
//   game/player-hit  { playerId, enemyId, tick }  敌人接触玩家
//   game/bullet-hit  { bulletId, enemyId, tick }  子弹命中敌人

export const name = 'game:collision'
export const inject = ['game:world', 'game:loop', 'game:catalog']

export function apply(ctx) {
  const world = ctx.get('game:world')
  const loop = ctx.get('game:loop')
  const catalog = ctx.get('game:catalog')

  function radiusOf(entity) {
    const components = entity?.components ?? {}
    return Number(components.collider?.radius ?? components.render?.radius ?? 10)
  }

  function overlaps(a, b) {
    const pa = a?.components?.position
    const pb = b?.components?.position
    if (!pa || !pb) return false
    const dx = pa.x - pb.x
    const dy = pa.y - pb.y
    const reach = radiusOf(a) + radiusOf(b)
    return dx * dx + dy * dy <= reach * reach
  }

  ctx.provide('game:collision', { overlaps, radiusOf })

  ctx.effect(() => catalog.register('collision', {
    name: '碰撞检测',
    kind: 'system',
    description: '圆形碰撞；发出 player-hit / bullet-hit 语义事件',
  }))

  ctx.effect(() => loop.addSystem('collision', 40, () => {
    const players = world.entities().filter(e => e.components.player && e.components.position)
    const enemies = world.entities().filter(e => e.components.enemy && e.components.position)
    const bullets = world.entities().filter(e => e.components.bullet && e.components.position)

    for (const player of players) {
      for (const enemy of enemies) {
        if (!world.getEntity(player.id) || !world.getEntity(enemy.id)) continue
        if (overlaps(player, enemy)) {
          ctx.emit('game/player-hit', { playerId: player.id, enemyId: enemy.id, tick: world.tick })
        }
      }
    }

    for (const bullet of bullets) {
      if (!world.getEntity(bullet.id)) continue
      for (const enemy of enemies) {
        if (!world.getEntity(bullet.id)) break
        if (!world.getEntity(enemy.id)) continue
        if (overlaps(bullet, enemy)) {
          ctx.emit('game/bullet-hit', { bulletId: bullet.id, enemyId: enemy.id, tick: world.tick })
        }
      }
    }
  }))
}
