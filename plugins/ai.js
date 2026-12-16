// 敌人追踪 AI：所有带 ai 组件（并带 position）的实体直线追踪最近的玩家。
// 只负责移动与面朝方向；不生成实体、不结算伤害，方便单独开关。

export const name = 'game:ai'
export const inject = ['game:world', 'game:loop', 'game:catalog']

export function apply(ctx) {
  const world = ctx.get('game:world')
  const loop = ctx.get('game:loop')
  const catalog = ctx.get('game:catalog')

  ctx.effect(() => catalog.register('ai', {
    name: '敌人追踪 AI',
    kind: 'system',
    description: '带 ai 组件的实体追踪最近玩家，按 ai.speed 移动',
  }))

  ctx.effect(() => loop.addSystem('ai', 30, ({ dt }) => {
    const players = world.entities()
      .filter(entity => entity.components.player && entity.components.position)
      .sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
    if (!players.length) return
    for (const entity of world.entities()) {
      const ai = entity.components.ai
      const pos = entity.components.position
      if (!ai || !pos) continue
      let targetDx = 0
      let targetDy = 0
      let bestDist = Infinity
      for (const player of players) {
        const ppos = player.components.position
        const dx = ppos.x - pos.x
        const dy = ppos.y - pos.y
        const distSq = dx * dx + dy * dy
        if (distSq < bestDist) {
          bestDist = distSq
          targetDx = dx
          targetDy = dy
        }
      }
      if (!Number.isFinite(bestDist) || bestDist < 0.0001) continue
      const dist = Math.sqrt(bestDist)
      const nx = targetDx / dist
      const ny = targetDy / dist
      const speed = Number(ai.speed ?? 60)
      pos.x += nx * speed * dt
      pos.y += ny * speed * dt
      if (entity.components.velocity) {
        entity.components.velocity.x = nx * speed
        entity.components.velocity.y = ny * speed
      }
      if (entity.components.render) {
        entity.components.render.rotation = Math.atan2(ny, nx) + Math.PI / 2
      }
    }
  }))
}
