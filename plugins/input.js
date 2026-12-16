// 输入采集：合并多个客户端来源的按键状态，向移动系统提供轴输入与按键查询。
// 客户端只发送按键名；具体按键含义由各玩法插件决定（例如玩家移动读 axis()）。

export const name = 'game:input'
export const inject = ['game:catalog']

export function apply(ctx) {
  const catalog = ctx.get('game:catalog')
  const sources = new Map()

  function normalize(keys) {
    const set = new Set()
    if (!Array.isArray(keys)) return set
    for (const raw of keys) {
      if (typeof raw !== 'string') continue
      const key = raw.toLowerCase()
      if (!key || key.length > 16) continue
      set.add(key)
    }
    return set
  }

  function allKeys() {
    const all = new Set()
    for (const keys of sources.values()) for (const key of keys) all.add(key)
    return all
  }

  const input = {
    setKeys(source, keys) {
      const id = String(source ?? 'default')
      const set = normalize(keys)
      if (set.size) sources.set(id, set)
      else sources.delete(id)
    },
    clear(source) { sources.delete(String(source ?? 'default')) },
    isDown(key) { return allKeys().has(String(key).toLowerCase()) },
    get keys() { return [...allKeys()].sort() },
    axis() {
      const keys = allKeys()
      const x = (keys.has('d') || keys.has('arrowright') ? 1 : 0) - (keys.has('a') || keys.has('arrowleft') ? 1 : 0)
      const y = (keys.has('s') || keys.has('arrowdown') ? 1 : 0) - (keys.has('w') || keys.has('arrowup') ? 1 : 0)
      if (x !== 0 && y !== 0) return { x: x * Math.SQRT1_2, y: y * Math.SQRT1_2 }
      return { x, y }
    },
  }

  ctx.provide('game:input', input)

  ctx.effect(() => catalog.register('input', {
    name: '输入采集',
    kind: 'core',
    description: '按来源合并客户端按键，提供移动轴与按键查询',
  }))

  ctx.effect(() => () => sources.clear())
}
