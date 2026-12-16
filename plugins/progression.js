// 经验与升级：检查经验是否达到升级门槛，扣除经验并提升等级，发出 game/level-up。
// 真正的「三选一暂停」由 upgrades 插件监听 level-up 完成；若升级插件关闭，经验系统仍会正常升级。

export const name = 'game:progression'
export const inject = ['game:world', 'game:loop', 'game:catalog']

export function apply(ctx) {
  const world = ctx.get('game:world')
  const loop = ctx.get('game:loop')
  const catalog = ctx.get('game:catalog')

  ctx.effect(() => catalog.register('progression', {
    name: '经验与升级',
    kind: 'system',
    description: '经验满后升级，发出 level-up 触发三选一构筑',
  }))

  ctx.effect(() => loop.addSystem('progression', 46, () => {
    let guard = 0
    while (world.status === 'playing'
      && world.choices.length === 0
      && world.xp >= world.xpToNext
      && guard < 8) {
      guard += 1
      const cost = Math.max(1, world.xpToNext)
      world.setXp(world.xp - cost)
      const level = world.level + 1
      world.setLevel(level)
      world.setXpToNext(Math.round(cost * 1.4 + 2))
      ctx.emit('game/level-up', { level, tick: world.tick })
    }
  }))
}
