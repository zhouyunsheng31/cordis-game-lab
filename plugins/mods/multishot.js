// Mod：扇形弹幕 —— 每次射击额外发射 2 枚散射子弹（写 player.modExtraShots，由 combat 读取）。
// 并向三选一卡池贡献可叠加的「扇形弹幕」升级（写 player.upgradeShots）。

export const name = 'game:mod-multishot'
export const inject = ['game:world', 'game:loop', 'game:catalog']

export function apply(ctx, config = {}) {
  const world = ctx.get('game:world')
  const loop = ctx.get('game:loop')
  const catalog = ctx.get('game:catalog')
  const extra = Number(config.extra ?? 2)

  ctx.effect(() => catalog.register('mod-multishot', {
    name: '扇形弹幕',
    kind: 'mod',
    description: `每次射击额外发射 ${extra} 枚散射子弹`,
  }))

  ctx.effect(() => loop.addSystem('mod-multishot', 32, () => {
    for (const entity of world.entities()) {
      const pd = entity.components.player
      if (pd) pd.modExtraShots = extra
    }
  }))

  ctx.effect(() => () => {
    for (const entity of world.entities()) {
      const pd = entity.components.player
      if (pd) delete pd.modExtraShots
    }
  })

  ctx.inject(['game:upgrades'], (sub) => {
    const upgrades = sub.get('game:upgrades')
    sub.effect(() => upgrades.register({
      id: 'spread',
      name: '扇形弹幕',
      icon: '❋',
      color: '#c77dff',
      rarity: 'epic',
      weight: 0.7,
      description: '每次多发射 1 枚子弹',
      apply({ playerData }) {
        if (playerData) playerData.upgradeShots = (playerData.upgradeShots ?? 0) + 1
      },
    }))
  })
}
