// 冲刺闪避插件：按空格 / Shift（或触屏冲刺按钮）朝移动方向（静止时朝面朝方向）瞬移一段距离，
// 期间获得短暂无敌，冷却结束后可再次冲刺。冷却与无敌时间可通过升级卡「幻影疾步」强化。
// 全部规则都在这个 Cordis 插件里，卸载后 dash 组件、系统与卡牌一并撤销。

export const name = 'game:dash'
export const inject = ['game:world', 'game:input', 'game:loop', 'game:catalog']

export function apply(ctx, config = {}) {
  const world = ctx.get('game:world')
  const input = ctx.get('game:input')
  const loop = ctx.get('game:loop')
  const catalog = ctx.get('game:catalog')

  const baseCooldown = Number(config.cooldown ?? 2.4)
  const dashTime = Number(config.time ?? 0.16)
  const dashSpeed = Number(config.speed ?? 920)
  const baseInvuln = Number(config.invuln ?? 0.28)

  const states = new Map()

  function stateOf(player) {
    const pd = player?.components?.player
    if (!pd) return null
    let state = states.get(player.id)
    if (!state) {
      state = { cooldown: 0, active: 0, dirX: 0, dirY: 0 }
      states.set(player.id, state)
      player.components.dash = { cooldown: 0, max: baseCooldown, active: 0 }
    }
    return state
  }

  function syncComponent(player, state) {
    if (!player?.components) return
    const pd = player.components.player ?? {}
    const cdMax = baseCooldown * Math.pow(0.75, pd.upgradeDash ?? 0)
    if (!player.components.dash) player.components.dash = {}
    const comp = player.components.dash
    comp.max = cdMax
    comp.cooldown = Math.max(0, state.cooldown)
    comp.active = Math.max(0, state.active)
  }

  function trigger() {
    if (world.status !== 'playing' || !world.active) return false
    const player = world.findByType('player')
    const pos = player?.components?.position
    if (!player || !pos) return false
    const state = stateOf(player)
    if (!state || state.cooldown > 0) return false

    const axis = input.axis()
    let dx = axis.x
    let dy = axis.y
    if (dx === 0 && dy === 0) {
      const facing = Number(player.components.player?.facing ?? -Math.PI / 2)
      dx = Math.cos(facing)
      dy = Math.sin(facing)
    } else {
      const len = Math.hypot(dx, dy)
      dx /= len
      dy /= len
    }
    const pd = player.components.player
    state.active = dashTime
    state.dirX = dx
    state.dirY = dy
    state.cooldown = baseCooldown * Math.pow(0.75, pd?.upgradeDash ?? 0)
    const invuln = baseInvuln * (1 + 0.35 * (pd?.upgradeDash ?? 0))
    if (pd) pd.invuln = Math.max(Number(pd.invuln ?? 0), invuln)
    world.fx({ kind: 'ring', x: pos.x, y: pos.y, color: '#7cf7c9', radius: 34, life: 0.26 })
    world.fx({ kind: 'burst', x: pos.x, y: pos.y, color: '#9dfbe0', count: 10, radius: 26, life: 0.28 })
    syncComponent(player, state)
    ctx.emit('game/dash', { playerId: player.id, x: pos.x, y: pos.y, dx, dy, tick: world.tick })
    return true
  }

  const dash = {
    trigger,
    get cooldown() {
      const player = world.findByType('player')
      return Math.max(0, states.get(player?.id)?.cooldown ?? 0)
    },
  }
  ctx.provide('game:dash', dash)

  ctx.effect(() => catalog.register('dash', {
    name: '冲刺闪避',
    kind: 'system',
    description: '空格 / Shift / 触屏按钮冲刺，带短暂无敌；升级可缩短冷却',
  }))

  ctx.on('game/control', (msg) => {
    if (msg?.action === 'dash') trigger()
  })

  ctx.effect(() => loop.addSystem('dash', 12, ({ dt }) => {
    const player = world.findByType('player')
    if (!player) return
    const pos = player.components.position
    const state = stateOf(player)
    if (!pos || !state) return
    if (state.cooldown > 0) state.cooldown = Math.max(0, state.cooldown - dt)
    if (state.active > 0 && world.status === 'playing' && world.choices.length === 0 && !world.manualPaused) {
      const step = Math.min(state.active, dt) * dashSpeed
      const pad = player.components.collider?.radius ?? 11
      pos.x = Math.max(pad, Math.min(world.width - pad, pos.x + state.dirX * step))
      pos.y = Math.max(pad, Math.min(world.height - pad, pos.y + state.dirY * step))
      state.active = Math.max(0, state.active - dt)
      if (player.components.velocity) {
        player.components.velocity.x = state.dirX * dashSpeed
        player.components.velocity.y = state.dirY * dashSpeed
      }
      if (world.tick % 2 === 0) {
        world.fx({ kind: 'ring', x: pos.x, y: pos.y, color: '#7cf7c9', radius: 15, life: 0.16 })
      }
    }
    syncComponent(player, state)
  }))

  ctx.effect(() => loop.addResetHandler('dash', 12, () => {
    states.clear()
    const player = world.findByType('player')
    if (player) {
      if (player.components.dash) delete player.components.dash
      stateOf(player)
    }
  }))

  ctx.effect(() => () => {
    states.clear()
    for (const entity of world.entities()) {
      if (entity.components?.dash) delete entity.components.dash
    }
  })

  // 初始化玩家 dash 组件（新开局 / 插件热启用时）
  const initial = world.findByType('player')
  if (initial) stateOf(initial)

  ctx.inject(['game:upgrades'], (sub) => {
    const upgrades = sub.get('game:upgrades')
    sub.effect(() => upgrades.register({
      id: 'dash_master',
      name: '幻影疾步',
      icon: '≫',
      color: '#7cf7c9',
      rarity: 'rare',
      weight: 0.8,
      description: '冲刺冷却 -25%，无敌时间延长',
      apply({ playerData }) {
        if (playerData) playerData.upgradeDash = (playerData.upgradeDash ?? 0) + 1
      },
    }))
  })
}
