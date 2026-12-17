// 局内升级 · 三选一构筑：
//   - 提供 'game:upgrades' 服务，其它插件（战斗、护盾 mod 等）可用 register(def) 可逆地加入卡池；
//   - 监听 game/level-up，用世界随机数抽出 3 张牌写入 world.choices，世界进入暂停；
//   - 客户端按 1/2/3 或点击卡片，经网关发来 choose 控制事件，应用升级并恢复游戏。

export const name = 'game:upgrades'
export const inject = ['game:world', 'game:loop', 'game:catalog']

export function apply(ctx, config = {}) {
  const world = ctx.get('game:world')
  const loop = ctx.get('game:loop')
  const catalog = ctx.get('game:catalog')
  const choiceCount = Number(config.choices ?? 3)

  const defs = new Map()
  let pending = new Map()

  function register(def) {
    if (!def || typeof def.id !== 'string' || !def.id) throw new Error('upgrades.register: invalid id')
    if (typeof def.apply !== 'function') throw new Error(`upgrades.register: ${def.id} requires apply()`)
    if (defs.has(def.id)) throw new Error(`upgrades.register: duplicate id "${def.id}"`)
    const entry = {
      name: def.id,
      description: '',
      icon: '✦',
      color: '#8fd3ff',
      rarity: 'common',
      weight: 1,
      ...def,
    }
    defs.set(entry.id, entry)
    return () => {
      if (defs.get(entry.id) === entry) defs.delete(entry.id)
    }
  }

  function roll(count = choiceCount) {
    const pool = [...defs.values()].sort((a, b) => a.id.localeCompare(b.id))
    const picks = []
    while (picks.length < count && pool.length) {
      const weights = pool.map(def => Math.max(0.01, Number(def.weight ?? 1)))
      const total = weights.reduce((sum, weight) => sum + weight, 0)
      let roll = world.random() * total
      let index = 0
      for (; index < weights.length; index++) {
        roll -= weights[index]
        if (roll < 0) break
      }
      if (index >= pool.length) index = pool.length - 1
      picks.push(pool.splice(index, 1)[0])
    }
    return picks
  }

  function choose(index) {
    if (world.status !== 'playing') return false
    const offers = world.choices
    if (!Array.isArray(offers) || !Number.isInteger(index) || index < 0 || index >= offers.length) return false
    const offer = offers[index]
    const def = pending.get(offer.id)
    pending.clear()
    world.clearChoices()
    const player = world.findByType('player')
    if (def && player) {
      def.apply({ world, player, playerData: player.components.player, rng: () => world.random() })
      const pd = player.components.player
      if (pd) {
        if (!Array.isArray(pd.upgrades)) pd.upgrades = []
        pd.upgrades.push({
          id: def.id,
          name: def.name,
          description: def.description,
          icon: def.icon,
          color: def.color,
          rarity: def.rarity,
        })
      }
      const pos = player.components.position
      if (pos) {
        world.fx({ kind: 'burst', x: pos.x, y: pos.y, color: def.color ?? '#8fd3ff', count: 16, radius: 40, life: 0.45 })
        world.fx({ kind: 'ring', x: pos.x, y: pos.y, color: def.color ?? '#8fd3ff', radius: 46, life: 0.4 })
      }
      world.fx({ kind: 'announce', text: `获得升级：${def.name}`, color: def.color ?? '#8fd3ff', life: 1.1 })
    }
    ctx.emit('game/upgrade-chosen', { id: offer.id, index, level: world.level, tick: world.tick })
    return true
  }

  const upgrades = {
    register,
    roll,
    choose,
    list() {
      return [...defs.values()].map(def => ({
        id: def.id,
        name: def.name,
        description: def.description,
        icon: def.icon,
        color: def.color,
        rarity: def.rarity,
        weight: def.weight,
      }))
    },
  }
  ctx.provide('game:upgrades', upgrades)

  ctx.effect(() => catalog.register('upgrades', {
    name: '局内升级 · 三选一',
    kind: 'system',
    description: '升级时暂停并给出 3 张构筑牌，按 1/2/3 或点击选择',
  }))

  ctx.on('game/level-up', ({ level }) => {
    if (world.choices.length) return
    const picked = roll()
    if (!picked.length) return
    pending = new Map(picked.map(def => [def.id, def]))
    world.setChoices(picked.map(def => ({
      id: def.id,
      name: def.name,
      description: def.description,
      icon: def.icon,
      color: def.color,
      rarity: def.rarity,
    })))
    world.fx({ kind: 'announce', text: `升级！ Lv.${level}`, color: '#8fd3ff', life: 1.2 })
  })

  ctx.on('game/control', (msg) => {
    if (msg?.action === 'choose') choose(msg.index)
  })

  ctx.effect(() => loop.addResetHandler('upgrades', 47, () => {
    pending.clear()
  }))

  ctx.effect(() => () => {
    pending.clear()
    if (world.choices.length) world.clearChoices()
  })

  // 基础升级池（只依赖世界与玩家基础属性）
  ctx.effect(() => register({
    id: 'swift',
    name: '疾风之靴',
    icon: '»',
    color: '#4be1ff',
    rarity: 'common',
    weight: 1.2,
    description: '移动速度 +12%，走位更灵活',
    apply({ playerData }) {
      if (playerData) playerData.speed *= 1.12
    },
  }))
  ctx.effect(() => register({
    id: 'vitality',
    name: '生命强化',
    icon: '♥',
    color: '#ff6b81',
    rarity: 'common',
    weight: 1.0,
    description: '最大生命 +20，并回复 20 点生命',
    apply({ world }) {
      world.setMaxHp(world.maxHp + 20)
      world.heal(20)
    },
  }))
  ctx.effect(() => register({
    id: 'magnet',
    name: '磁力核心',
    icon: '◎',
    color: '#ffd166',
    rarity: 'common',
    weight: 1.0,
    description: '经验拾取范围 +45%，自动吸取更远',
    apply({ playerData }) {
      if (playerData) playerData.magnet *= 1.45
    },
  }))
  ctx.effect(() => register({
    id: 'mend',
    name: '应急修复',
    icon: '✚',
    color: '#7cf7c9',
    rarity: 'common',
    weight: 0.9,
    description: '回复 35% 最大生命',
    apply({ world }) {
      world.heal(Math.round(world.maxHp * 0.35))
    },
  }))
}
