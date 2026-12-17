// 游戏循环：固定步长权威 tick，驱动所有系统；支持暂停（三选一待选 / 手动暂停）与新一局 reset。
// 系统用 (优先级, 名称) 排序，保证插件导入 / apply 顺序不同也不影响模拟确定性。
// autoStart 时用 ctx.interval（std:timer）按 tickRate 驱动；测试中可关闭并手动 loop.step()。

export const name = 'game:loop'
export const inject = ['game:world', 'game:catalog', 'std:timer']

export function apply(ctx, config = {}) {
  const world = ctx.get('game:world')
  const catalog = ctx.get('game:catalog')
  const tickRate = Number(config.tickRate ?? 30)
  const dt = 1 / tickRate

  const systems = new Map()
  const resetHandlers = new Map()
  let systemCache = null
  let resetCache = null

  function sorted(map) {
    return [...map.entries()]
      .map(([key, value]) => ({ key, ...value }))
      .sort((a, b) => a.priority - b.priority
        || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0))
  }

  function addSystem(systemName, priority, fn) {
    if (typeof fn !== 'function') throw new Error('loop.addSystem: fn must be a function')
    systems.set(systemName, { priority: Number(priority) || 0, fn })
    systemCache = null
    return () => {
      if (systems.get(systemName)?.fn === fn) {
        systems.delete(systemName)
        systemCache = null
      }
    }
  }

  function addResetHandler(handlerName, priority, fn) {
    if (typeof fn !== 'function') throw new Error('loop.addResetHandler: fn must be a function')
    resetHandlers.set(handlerName, { priority: Number(priority) || 0, fn })
    resetCache = null
    return () => {
      if (resetHandlers.get(handlerName)?.fn === fn) {
        resetHandlers.delete(handlerName)
        resetCache = null
      }
    }
  }

  function step(dtOverride) {
    world._beginTick()
    if (!world.active) {
      const paused = world.status === 'playing' && (world.choices.length > 0 || world.manualPaused)
      ctx.emit('game/after-tick', { dt: 0, tick: world.tick, time: world.time, paused })
      return
    }
    const stepDt = dtOverride ?? dt
    world._advanceTime(stepDt)
    const payload = { dt: stepDt, tick: world.tick, time: world.time }
    if (!systemCache) systemCache = sorted(systems)
    for (const item of systemCache) item.fn(payload)
    ctx.emit('game/after-tick', payload)
  }

  function reset() {
    world.reset()
    if (!resetCache) resetCache = sorted(resetHandlers)
    for (const item of resetCache) item.fn({ tick: 0, time: 0 })
    ctx.emit('game/reset', { tick: 0 })
    ctx.emit('game/after-tick', { dt: 0, tick: 0, time: 0, reset: true })
  }

  const loop = {
    tickRate,
    dt,
    step,
    reset,
    addSystem,
    addResetHandler,
    get systemCount() { return systems.size },
  }
  ctx.provide('game:loop', loop)

  ctx.effect(() => catalog.register('loop', {
    name: '游戏循环',
    kind: 'core',
    description: `${tickRate}Hz 固定步长权威 tick，支持三选一暂停与新一局 reset`,
  }))

  if (config.autoStart !== false) {
    ctx.interval(() => step(), 1000 / tickRate)
  }
}
