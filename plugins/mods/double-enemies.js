// Mod：双倍敌人 —— 通过 game:enemies 的 addSpawnMultiplier 可逆地把刷新速度和数量上限 ×2。
// 在 cordis.yml 里 disabled: true 关掉它，玩法立刻变回普通密度；卸载时倍率自动撤销。

export const name = 'game:mod-double-enemies'
export const inject = ['game:world', 'game:enemies', 'game:catalog']

export function apply(ctx, config = {}) {
  const world = ctx.get('game:world')
  const enemies = ctx.get('game:enemies')
  const catalog = ctx.get('game:catalog')
  const factor = Number(config.factor ?? 2)

  ctx.effect(() => catalog.register('mod-double-enemies', {
    name: '双倍敌人',
    kind: 'mod',
    description: `敌人刷新速度与数量上限 ×${factor}（经验更多，也更危险）`,
  }))

  ctx.effect(() => enemies.addSpawnMultiplier(factor))

  // 让玩家一眼看出倍率已生效：开局第一帧给个提示
  ctx.on('game/reset', () => {
    world.fx({ kind: 'announce', text: '双倍敌人已启用', color: '#ff8fa3', life: 1.2 })
  })
}
