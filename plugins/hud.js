// HUD 数据插件：把世界状态整理成通用 HUD 条目写入 world 的 HUD 注册表。
// 客户端只按 { label, value, hint?, progress?, color } 通用渲染；关掉这个插件，基础 HUD 就消失。

export const name = 'game:hud'
export const inject = ['game:world', 'game:loop', 'game:catalog']

const KEYS = ['hp', 'level', 'wave', 'score', 'best', 'time', 'plugins']

export function apply(ctx) {
  const world = ctx.get('game:world')
  const loop = ctx.get('game:loop')
  const catalog = ctx.get('game:catalog')

  function update() {
    world.setHud('hp', {
      label: '生命',
      value: `${world.hp} / ${world.maxHp}`,
      color: '#ff6b81',
      progress: world.maxHp > 0 ? Math.max(0, Math.min(1, world.hp / world.maxHp)) : 0,
      order: 10,
    })
    world.setHud('level', {
      label: '等级',
      value: `Lv.${world.level}`,
      hint: `${world.xp} / ${world.xpToNext} XP`,
      color: '#8fd3ff',
      progress: world.xpToNext > 0 ? Math.max(0, Math.min(1, world.xp / world.xpToNext)) : 0,
      order: 20,
    })
    world.setHud('wave', {
      label: '波次',
      value: `第 ${world.wave} 波`,
      color: '#ffd166',
      order: 30,
    })
    world.setHud('score', {
      label: '得分',
      value: String(world.score),
      color: '#ffe066',
      order: 40,
    })
    world.setHud('best', {
      label: '最高',
      value: String(world.bestScore),
      color: '#c9d4ff',
      order: 50,
    })
    world.setHud('time', {
      label: '时间',
      value: `${world.time.toFixed(1)}s`,
      color: '#9fb3d9',
      order: 60,
    })
    world.setHud('plugins', {
      label: '插件',
      value: `${catalog.count} 个`,
      color: '#9ef0c0',
      order: 70,
    })
  }

  ctx.effect(() => catalog.register('hud', {
    name: 'HUD 数据',
    kind: 'system',
    description: '输出生命、等级、波次、得分、最高分、时间与插件计数的通用 HUD 条目',
  }))

  ctx.effect(() => loop.addSystem('hud', 50, update))
  ctx.effect(() => loop.addResetHandler('hud', 50, update))
  ctx.effect(() => () => {
    for (const key of KEYS) world.removeHud(key)
  })

  update()
}
