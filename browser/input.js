// 浏览器版输入适配插件：把键盘 / 触屏事件写进 game:input，并把操作键转成游戏已有的事件/控制。
// 服务端版由 plugins/net.js 把 WebSocket 消息转成 input.setKeys / game/control；
// 浏览器直跑 Cordis 时不需要网络层，这个插件就承担同一条适配路径：
//   - WASD / 方向键：input.setKeys('keyboard', keys)
//   - 空格 / Shift：game/control { action: 'dash' }（冲刺插件负责规则）
//   - P / Esc：game/control { action: 'toggle-pause' }
//   - 1 / 2 / 3：game/control { action: 'choose', index }
//   - R / Enter（结算后）：loop.reset()
//   - M：game/control { action: 'toggle-live', id: 'chaos' }
//   - 触屏虚拟摇杆：setStick(x, y) → input.setKeys('touch', keys)
// 不包含任何游戏规则，规则仍在 plugins/*.js。

export const name = 'browser:input'
export const inject = ['game:input', 'game:world', 'game:loop', 'game:catalog']

export const MOVEMENT_KEYS = new Set([
  'w', 'a', 's', 'd',
  'arrowup', 'arrowdown', 'arrowleft', 'arrowright',
])

export function normalizeKey(event) {
  if (event.code === 'Space' || event.key === ' ') return ' '
  if (event.key === 'Escape' || event.key === 'Esc') return 'escape'
  if (event.key === 'Shift' || event.code === 'ShiftLeft' || event.code === 'ShiftRight') return 'shift'
  if (event.key === 'Tab') return 'tab'
  return String(event.key ?? '').toLowerCase()
}

export function apply(ctx, config = {}) {
  const input = ctx.get('game:input')
  const world = ctx.get('game:world')
  const loop = ctx.get('game:loop')
  const catalog = ctx.get('game:catalog')

  const held = new Set()
  let menuMode = false
  let lastStick = []
  const view = config.window ?? (typeof window !== 'undefined' ? window : null)
  const target = config.target ?? view

  function pushKeys() {
    const keys = [...held].sort()
    if (keys.length) input.setKeys('keyboard', keys)
    else input.clear('keyboard')
  }

  function applyStick(keys) {
    const next = [...new Set(keys)].sort()
    if (next.join(',') === lastStick.join(',')) return
    lastStick = next
    if (next.length) input.setKeys('touch', next)
    else input.clear('touch')
  }

  // —— 可编程接口（测试、触屏控件与按钮也可调用）——
  const api = {
    get keys() { return [...held].sort() },
    get menu() { return menuMode },
    setMenu(value) {
      menuMode = !!value
      if (menuMode) api.clear()
      return menuMode
    },
    press(raw) {
      const key = String(raw ?? '').toLowerCase()
      if (menuMode) return false
      if (MOVEMENT_KEYS.has(key)) {
        if (!held.has(key)) {
          held.add(key)
          pushKeys()
        }
        return true
      }
      if (key === ' ' || key === 'space' || key === 'spacebar' || key === 'shift') {
        ctx.emit('game/control', { action: 'dash' })
        return true
      }
      if (key === 'p' || key === 'escape') {
        ctx.emit('game/control', { action: 'toggle-pause' })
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
      applyStick([])
    },
    /** 触屏虚拟摇杆：把方向向量映射成 8 向按键（规则仍由 player 插件消费 game:input） */
    setStick(x, y) {
      if (menuMode) { applyStick([]); return }
      const nx = Number(x) || 0
      const ny = Number(y) || 0
      const keys = []
      const threshold = 0.32
      if (nx > threshold) keys.push('d')
      else if (nx < -threshold) keys.push('a')
      if (ny > threshold) keys.push('s')
      else if (ny < -threshold) keys.push('w')
      applyStick(keys)
    },
    clearStick() { applyStick([]) },
    dash() {
      if (!menuMode) ctx.emit('game/control', { action: 'dash' })
    },
    pause() {
      if (!menuMode) ctx.emit('game/control', { action: 'toggle-pause' })
    },
  }
  ctx.provide('browser:input', api)

  ctx.effect(() => catalog.register('browser-input', {
    name: '浏览器键盘 / 触屏输入',
    kind: 'core',
    description: '键盘与虚拟摇杆写入 game:input；空格冲刺、P 暂停、1/2/3 选牌、R 重开、M 动态装卸模组',
  }))

  function onKeyDown(event) {
    if (event.defaultPrevented) return
    if (event.target && /^(INPUT|TEXTAREA|SELECT)$/.test(event.target.tagName ?? '')) return
    const key = normalizeKey(event)
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) event.preventDefault()
    if (event.repeat && !MOVEMENT_KEYS.has(key)) return
    api.press(key)
  }

  function onKeyUp(event) {
    const key = normalizeKey(event)
    api.release(key)
  }

  function onBlur() {
    held.clear()
    applyStick([])
    if (held.size) pushKeys()
    else input.clear('keyboard')
  }
  function onVisibility() {
    if (typeof document !== 'undefined' && document.hidden) onBlur()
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
    input.clear('touch')
  })
}
