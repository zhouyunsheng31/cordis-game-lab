// 动态装卸演示插件：不重启、不改 cordis.yml，在运行中用 Cordis 的 ctx.use() / fiber.dispose()
// 装卸 plugins/mods/chaos.js。浏览器按 M（或 WS 发 { type: 'toggle-live' }）会经 net 转发来 control 事件。
// 对外提供 'game:liveMods' 服务，测试也可以直接调用 toggle('chaos')。

export const name = 'game:live-mods'
export const inject = ['game:catalog']

const MODULES = {
  chaos: () => import(new URL('./mods/chaos.js', import.meta.url).href),
}

export function apply(ctx) {
  const catalog = ctx.get('game:catalog')
  const fibers = new Map()
  const loading = new Map()

  async function enable(id) {
    if (fibers.has(id)) return { id, active: true }
    const loader = MODULES[id]
    if (!loader) throw new Error(`live-mods: unknown mod "${id}"`)
    if (!loading.has(id)) {
      const task = (async () => {
        const mod = await loader()
        const component = mod.default ?? mod
        const fiber = ctx.use(component)
        await fiber
        if (!fiber.isRunning) throw new Error(`live-mods: mod "${id}" failed to start`)
        fibers.set(id, fiber)
      })().finally(() => { loading.delete(id) })
      loading.set(id, task)
    }
    await loading.get(id)
    return { id, active: fibers.has(id) }
  }

  async function disable(id) {
    const fiber = fibers.get(id)
    if (!fiber) return { id, active: false }
    fibers.delete(id)
    await fiber.dispose()
    return { id, active: false }
  }

  async function toggle(id = 'chaos') {
    return fibers.has(id) ? disable(id) : enable(id)
  }

  const live = {
    enable,
    disable,
    toggle,
    list() { return [...fibers.keys()] },
    get active() { return [...fibers.keys()] },
  }
  ctx.provide('game:liveMods', live)

  ctx.effect(() => catalog.register('live-mods', {
    name: '动态装卸控制器',
    kind: 'system',
    description: '运行中动态加载 / 卸载 chaos 模组（按 M 或 WS toggle-live）',
  }))

  ctx.on('game/control', (msg) => {
    if (msg?.action !== 'toggle-live') return
    const id = typeof msg.id === 'string' && MODULES[msg.id] ? msg.id : 'chaos'
    toggle(id).catch((error) => {
      ctx.get('std:logger')?.warn(error)
    })
  })

  ctx.effect(() => () => {
    for (const fiber of fibers.values()) {
      try { fiber.dispose() } catch {}
    }
    fibers.clear()
  })
}
