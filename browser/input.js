// 浏览器版输入适配插件：把键盘事件写进 game:input，并把操作键转成游戏已有的事件/控制。
// 服务端版由 plugins/net.js 把 WebSocket 消息转成 input.setKeys / game/control；
// 浏览器直跑 Cordis 时不需要网络层，这个插件就承担同一条适配路径：
//   - WASD / 方向键：input.setKeys('keyboard', keys)
//   - 1 / 2 / 3：game/control { action: 'choose', index }
//   - R / Enter（结算后）：loop.reset()
//   - M：game/control { action: 'toggle-live', id: 'chaos' }
// 不包含任何游戏规则，规则仍在 plugins/*.js。

export const name = 'browser:input'
export const inject = ['game:input', 'game:world', 'game:loop', 'game:catalog']

export const MOVEMENT_KEYS = new Set([
  'w', 'a', 's', 'd',
  'arrowup', 'arrowdown', 'arrowleft', 'arrowright',
])

export function normalizeKey(event) {
  if (event.code === 'Space' || event.key === ' ') return ' '
  return String(event.key ?? '').toLowerCase()
}

export function apply(ctx, config = {}) {
  const input = ctx.get('game:input')
  const world = ctx.get('game:world')
  const loop = ctx.get('game:loop')
  const catalog = ctx.get('game:catalog')

  const held = new Set()
  const view = config.window ?? (typeof window !== 'undefined' ? window : null)
  const target = config.target ?? view

  function pushKeys() {
    const keys = [...held].sort()
    if (keys.length) input.setKeys('keyboard', keys)
    else input.clear('keyboard')
  }

  // —— 可编程接口（测试与按钮也可调用）——
  const api = {
    get keys() { return [...held].sort() },
    press(raw) {
      const key = String(raw ?? '').toLowerCase()
      if (MOVEMENT_KEYS.has(key)) {
        if (!held.has(key)) {
          held.add(key)
          pushKeys()
        }
        return true
      }
      if (key === '1' || key === '2' || key === '3') {
        if (world.status === 'playing' && world.choices.length) {
          ctx.emit('game/control', { action: 'choose', index: Number(key) - 1 })
        }
        return true
      }
      if (key === 'r' || key === 'enter') {
        if (world.status !== 'playing') loop.reset()
        return true
      }
      if (key === 'm') {
        ctx.emit('game/control', { action: 'toggle-live', id: 'chaos' })
        return true
      }
      return false
    },
    release(raw) {
      const key = String(raw ?? '').toLowerCase()
      if (held.delete(key)) pushKeys()
    },
    clear() {
      if (held.size) {
        held.clear()
        pushKeys()
      }
    },
  }
  ctx.provide('browser:input', api)

  ctx.effect(() => catalog.register('browser-input', {
    name: '浏览器键盘输入',
    kind: 'core',
    description: '把键盘写入 game:input；1/2/3 选牌、R 重开、M 动态装卸模组',
  }))

  function onKeyDown(event) {
    const key = normalizeKey(event)
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) event.preventDefault()
    if (event.repeat && !MOVEMENT_KEYS.has(key)) return
    api.press(key)
  }

  function onKeyUp(event) {
    const key = normalizeKey(event)
    api.release(key)
  }

  function onBlur() { api.clear() }
  function onVisibility() {
    if (typeof document !== 'undefined' && document.hidden) api.clear()
  }

  if (target && typeof target.addEventListener === 'function') {
    target.addEventListener('keydown', onKeyDown)
    target.addEventListener('keyup', onKeyUp)
    target.addEventListener('blur', onBlur)
    if (typeof document !== 'undefined') document.addEventListener('visibilitychange', onVisibility)
  }

  ctx.effect(() => () => {
    if (target && typeof target.removeEventListener === 'function') {
      target.removeEventListener('keydown', onKeyDown)
      target.removeEventListener('keyup', onKeyUp)
      target.removeEventListener('blur', onBlur)
    }
    if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVisibility)
    held.clear()
    input.clear('keyboard')
  })
}
