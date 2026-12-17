// 暂停控制插件：把「手动暂停 / 继续」做成独立系统插件。
// 监听 game/control 的 toggle-pause / set-pause，修改 world.manualPaused；loop 在 world.active 为 false 时冻结世界时间。
// 三选一待选时自动暂停仍由 upgrades 插件负责，两者互不干扰。

export const name = 'game:pause'
export const inject = ['game:world', 'game:loop', 'game:catalog']

export function apply(ctx) {
  const world = ctx.get('game:world')
  const loop = ctx.get('game:loop')
  const catalog = ctx.get('game:catalog')

  function setPaused(value) {
    if (world.status !== 'playing') return world.manualPaused
    if (world.choices.length > 0) return world.manualPaused
    return world.setManualPaused(value)
  }

  function toggle() {
    return setPaused(!world.manualPaused)
  }

  const pause = {
    toggle,
    setPaused,
    get paused() { return world.manualPaused },
  }
  ctx.provide('game:pause', pause)

  ctx.effect(() => catalog.register('pause', {
    name: '暂停控制',
    kind: 'system',
    description: 'Esc / P 或按钮手动暂停与恢复（三选一选牌时自动暂停）',
  }))

  ctx.on('game/control', (msg) => {
    if (!msg || typeof msg !== 'object') return
    const before = world.manualPaused
    if (msg.action === 'toggle-pause') toggle()
    else if (msg.action === 'set-pause') setPaused(msg.paused)
    else return
    if (world.manualPaused !== before) {
      ctx.emit('game/pause-changed', { paused: world.manualPaused, tick: world.tick })
    }
  })

  ctx.effect(() => loop.addResetHandler('pause', 1, () => {
    world.setManualPaused(false)
  }))

  ctx.effect(() => () => {
    world.setManualPaused(false)
  })
}
