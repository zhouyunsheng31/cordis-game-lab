// 核心世界插件：实体 / 组件存储、确定性随机、HUD 注册表、瞬时特效与快照。
// 这是游戏内核里唯一直接持有可变世界状态的服务，其它系统都通过 'game:world' 协作。
// 客户端只认识通用的实体 + render 组件，不认识具体插件；新插件只要往世界里加实体就能被画出来。

function mulberry32(seed) {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) | 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function compareEntities(a, b) {
  if (a.type !== b.type) return a.type < b.type ? -1 : 1
  const ai = Number(a.id.slice(a.id.lastIndexOf('-') + 1)) || 0
  const bi = Number(b.id.slice(b.id.lastIndexOf('-') + 1)) || 0
  if (ai !== bi) return ai - bi
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0
}

export const name = 'game:world'

export function apply(ctx, config = {}) {
  const width = Number(config.width ?? 960)
  const height = Number(config.height ?? 600)
  const baseSeed = config.seed !== undefined && config.seed !== null
    ? (Number(config.seed) >>> 0)
    : ((Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0)
  const maxFx = 96

  let runIndex = 0
  let rngSeed = baseSeed
  let random = mulberry32(rngSeed)
  let counters = new Map()
  const entities = new Map()
  const hud = new Map()
  let fx = []

  const state = {
    tick: 0,
    time: 0,
    status: 'playing',
    manualPaused: false,
    score: 0,
    bestScore: 0,
    hp: 100,
    maxHp: 100,
    level: 1,
    xp: 0,
    xpToNext: 6,
    kills: 0,
    wave: 1,
    choices: [],
  }

  const clone = (value) => value === undefined ? undefined : structuredClone(value)

  const world = {
    get width() { return width },
    get height() { return height },
    get tick() { return state.tick },
    get time() { return state.time },
    get status() { return state.status },
    get score() { return state.score },
    get bestScore() { return state.bestScore },
    get hp() { return state.hp },
    get maxHp() { return state.maxHp },
    get level() { return state.level },
    get xp() { return state.xp },
    get xpToNext() { return state.xpToNext },
    get kills() { return state.kills },
    get wave() { return state.wave },
    get choices() { return state.choices },
    get manualPaused() { return state.manualPaused },
    get active() { return state.status === 'playing' && state.choices.length === 0 && !state.manualPaused },
    get seed() { return rngSeed },

    entities() { return [...entities.values()] },
    getEntity(id) { return entities.get(id) },
    findByType(type) {
      for (const entity of entities.values()) if (entity.type === type) return entity
    },
    countByType(type) {
      let count = 0
      for (const entity of entities.values()) if (entity.type === type) count += 1
      return count
    },
    createEntity(type, components = {}) {
      if (typeof type !== 'string' || !type) throw new Error('world.createEntity: type must be a non-empty string')
      const index = (counters.get(type) ?? 0) + 1
      counters.set(type, index)
      const id = `${type}-${index}`
      if (entities.has(id)) throw new Error(`world.createEntity: duplicate entity id ${id}`)
      const entity = { id, type, components: components ?? {} }
      entities.set(id, entity)
      return entity
    },
    removeEntity(id) {
      const entity = entities.get(id)
      if (!entity) return undefined
      entities.delete(id)
      return entity
    },

    random() { return random() },
    chance(probability) { return random() < probability },
    range(min, max) { return min + random() * (max - min) },
    pick(list) { return list[Math.floor(random() * list.length)] },

    addScore(amount) {
      state.score += amount
      if (state.score > state.bestScore) state.bestScore = state.score
      return state.score
    },
    addKills(amount = 1) { state.kills += amount; return state.kills },
    addXp(amount) { state.xp += amount; return state.xp },
    setXp(value) { state.xp = value },
    setLevel(value) { state.level = value },
    setXpToNext(value) { state.xpToNext = value },
    setWave(value) { state.wave = value },
    setMaxHp(value) {
      state.maxHp = Math.max(1, Math.round(value))
      if (state.hp > state.maxHp) state.hp = state.maxHp
    },
    setHp(value) {
      state.hp = Math.max(0, Math.min(state.maxHp, Math.round(value)))
      return state.hp
    },
    heal(amount) {
      state.hp = Math.min(state.maxHp, state.hp + Math.max(0, Math.round(amount)))
      return state.hp
    },
    setStatus(value) { state.status = value },
    setManualPaused(value) { state.manualPaused = !!value; return state.manualPaused },
    setChoices(list) { state.choices = clone(list ?? []) },
    clearChoices() { state.choices = [] },

    fx(item) {
      if (!item || !item.kind) return
      fx.push({ ...item })
      if (fx.length > maxFx) fx.splice(0, fx.length - maxFx)
    },
    setHud(key, item) { hud.set(key, { ...item }) },
    removeHud(key) { hud.delete(key) },

    // —— 由 game:loop 调用，其它插件不要直接使用 ——
    _beginTick() {
      state.tick += 1
      fx = []
    },
    _advanceTime(dt) {
      state.time += dt
    },

    reset() {
      runIndex += 1
      rngSeed = (baseSeed + Math.imul(runIndex, 0x9e3779b1)) >>> 0
      random = mulberry32(rngSeed)
      counters = new Map()
      entities.clear()
      hud.clear()
      fx = []
      state.tick = 0
      state.time = 0
      state.status = 'playing'
      state.manualPaused = false
      state.score = 0
      state.hp = 100
      state.maxHp = 100
      state.level = 1
      state.xp = 0
      state.xpToNext = 6
      state.kills = 0
      state.wave = 1
      state.choices = []
      // bestScore 跨局保留
    },

    snapshot() {
      const list = []
      for (const entity of entities.values()) {
        list.push({ id: entity.id, type: entity.type, components: clone(entity.components) })
      }
      list.sort(compareEntities)
      const hudList = []
      for (const [key, item] of hud) hudList.push({ key, ...clone(item) })
      hudList.sort((a, b) => (a.order ?? 100) - (b.order ?? 100) || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0))
      return {
        tick: state.tick,
        time: state.time,
        status: state.status,
        active: state.status === 'playing' && state.choices.length === 0 && !state.manualPaused,
        paused: state.status === 'playing' && (state.choices.length > 0 || state.manualPaused),
        manualPaused: state.manualPaused,
        width,
        height,
        seed: rngSeed,
        score: state.score,
        bestScore: state.bestScore,
        hp: state.hp,
        maxHp: state.maxHp,
        level: state.level,
        xp: state.xp,
        xpToNext: state.xpToNext,
        kills: state.kills,
        wave: state.wave,
        entities: list,
        hud: hudList,
        fx: clone(fx),
        choices: clone(state.choices),
      }
    },
  }

  ctx.provide('game:world', world)

  // 可选登记到插件目录（目录插件存在时才会出现在 HUD / 插件面板）
  ctx.inject(['game:catalog'], (sub) => {
    const catalog = sub.get('game:catalog')
    sub.effect(() => catalog.register('world', {
      name: '世界状态',
      kind: 'core',
      description: '实体 / 组件存储、确定性随机、HUD 注册表、瞬时特效与快照',
    }))
  })
}
