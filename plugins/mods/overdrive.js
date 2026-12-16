// Mod：狂暴加速 —— 随时间推移，敌人越来越快（改写 ai.speed），刷新也越来越密集（动态 spawn multiplier）。
// 卸载时把敌人速度恢复为 baseSpeed 并撤销动态倍率，副作用可逆。

export const name = 'game:mod-overdrive'
export const inject = ['game:world', 'game:enemies', 'game:loop', 'game:catalog']

export function apply(ctx, config = {}) {
  const world = ctx.get('game:world')
  const enemies = ctx.get('game:enemies')
  const loop = ctx.get('game:loop')
  const catalog = ctx.get('game:catalog')

  const speedGrowth = Number(config.speedGrowth ?? 0.02) // 每秒 +2%，最高 +100%
  const spawnGrowth = Number(config.spawnGrowth ?? 0.012) // 每秒 +1.2%，最高 +75%

  ctx.effect(() => catalog.register('mod-overdrive', {
    name: '狂暴加速',
    kind: 'mod',
    description: '时间越久敌人越快、刷新越密（速度最高 ×2，刷新最高 ×1.75）',
  }))

  ctx.effect(() => enemies.addSpawnMultiplier(() => 1 + Math.min(0.75, world.time * spawnGrowth)))

  ctx.effect(() => loop.addSystem('mod-overdrive', 38, () => {
    const factor = 1 + Math.min(1, world.time * speedGrowth)
    for (const entity of world.entities()) {
      const ai = entity.components.ai
      if (!ai) continue
      const base = Number(ai.baseSpeed ?? ai.speed ?? 60)
      if (!Number.isFinite(base)) continue
      ai.speed = base * factor
    }
  }))

  ctx.effect(() => () => {
    // 卸载时把仍在场上的敌人速度还原
    for (const entity of world.entities()) {
      const ai = entity.components.ai
      if (ai && Number.isFinite(ai.baseSpeed)) ai.speed = ai.baseSpeed
    }
  })
}
