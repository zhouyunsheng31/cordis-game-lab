// 浏览器版渲染插件（游戏优先版）：
// 只读 game:world 快照 + game:catalog 插件目录，用 Canvas 绘制精细程序化美术与粒子特效，
// 并驱动开始界面、精简 HUD、三选一卡牌、暂停 / 死亡结算、实验室插件抽屉与触屏控件。
//
// 架构仍保持「一切皆插件」：所有数值规则都在 plugins/*.js 里；这里只做表现层
// （绘制、粒子、音效、DOM 壳），通过 Cordis 事件订阅 game/enemy-killed 等做反馈，
// 通过 game/control 走与服务器版相同的控制路径（选牌 / 暂停 / 冲刺 / 动态模组）。

import { createAudio } from './audio.js'
import {
  LOGICAL_W as W,
  LOGICAL_H as H,
  clamp,
  lerp,
  easeOutCubic,
  hashString,
  rgba,
  mixColor,
  roundRectPath,
  buildArenaBackground,
  drawAmbientBackdrop,
  drawHero,
  drawShieldAura,
  drawEnemy,
  drawGem,
  drawHeart,
  drawGenericEntity,
  drawGlow,
} from './art.js'

const TAU = Math.PI * 2
const KIND_LABELS = { core: '内核', system: '系统', mod: '模组' }
const RARITY_LABELS = { common: '普通', rare: '稀有', epic: '史诗' }
const KIND_RANK = { core: 0, system: 1, mod: 2 }
const BEST_KEY = 'cordis-arena-best'

function loadBest() {
  try {
    const value = Number(localStorage.getItem(BEST_KEY))
    return Number.isFinite(value) && value > 0 ? value : 0
  } catch {
    return 0
  }
}

function saveBest(value) {
  try { localStorage.setItem(BEST_KEY, String(value)) } catch {}
}

function formatClock(seconds) {
  const s = Math.max(0, Number(seconds) || 0)
  const m = Math.floor(s / 60)
  const r = Math.floor(s % 60)
  return `${m}:${String(r).padStart(2, '0')}`
}

export const name = 'browser:render'
export const inject = ['game:world', 'game:loop', 'game:catalog']

export function apply(ctx, config = {}) {
  const world = ctx.get('game:world')
  const loop = ctx.get('game:loop')
  const catalog = ctx.get('game:catalog')
  const arena = config.arena ?? null
  const inputApi = ctx.get('browser:input')

  const doc = config.document ?? (typeof document !== 'undefined' ? document : null)
  if (!doc) return
  const view = config.window ?? (typeof window !== 'undefined' ? window : null)
  const $ = (id) => doc.getElementById(id)
  const canvas = $('game')
  if (!canvas) return
  const g = canvas.getContext('2d')

  // ============ DOM 引用 ============
  const el = {
    hud: $('hud'),
    hpFill: $('hud-hp-fill'),
    hpText: $('hud-hp-text'),
    hpBlock: $('hud-hp-block'),
    xpFill: $('hud-xp-fill'),
    level: $('hud-level'),
    xpText: $('hud-xp-text'),
    wave: $('hud-wave'),
    time: $('hud-time'),
    score: $('hud-score'),
    kills: $('hud-kills'),
    best: $('hud-best'),
    shield: $('hud-shield'),
    cards: $('hud-cards'),
    startScreen: $('start-screen'),
    startBest: $('start-best'),
    startBtn: $('start-btn'),
    choiceOverlay: $('choice-overlay'),
    choiceCards: $('choice-cards'),
    choiceTitle: $('choice-title'),
    overOverlay: $('over-overlay'),
    overScore: $('over-score'),
    overBest: $('over-best'),
    overLevel: $('over-level'),
    overKills: $('over-kills'),
    overWave: $('over-wave'),
    overTime: $('over-time'),
    overRecord: $('over-record'),
    restartBtn: $('restart-btn'),
    pauseOverlay: $('pause-overlay'),
    pauseResumeBtn: $('pause-resume-btn'),
    pauseRestartBtn: $('pause-restart-btn'),
    pauseLabBtn: $('pause-lab-btn'),
    waitOverlay: $('wait-overlay'),
    waitText: $('wait-text'),
    labDrawer: $('lab-drawer'),
    labBackdrop: $('lab-backdrop'),
    labBtn: $('lab-btn'),
    labClose: $('lab-close'),
    pluginList: $('plugin-list'),
    pluginCount: $('plugin-count'),
    toggleChaosBtn: $('toggle-chaos-btn'),
    toggleChaosLabel: $('toggle-chaos-label'),
    comboPop: $('combo-pop'),
    vignette: $('vignette'),
    toast: $('toast'),
    touchControls: $('touch-controls'),
    joystickBase: $('joystick-base'),
    joystickKnob: $('joystick-knob'),
    dashBtn: $('dash-btn'),
    dashCdText: $('dash-cd-text'),
    pauseBtn: $('pause-btn'),
    tickPill: $('tick-pill'),
    connPill: $('conn-pill'),
    connText: $('conn-text'),
    muteBtns: [...doc.querySelectorAll('.mute-btn')],
  }

  const audio = createAudio()
  const cleanup = []
  function listen(target, type, fn, options) {
    if (!target?.addEventListener) return
    target.addEventListener(type, fn, options)
    cleanup.push(() => target.removeEventListener(type, fn, options))
  }

  // ============ 状态 ============
  let started = false
  let labOpen = false
  let snapshot = null
  let lastFxTick = null
  let rafId = 0
  let lastFrame = performance.now()
  let dpr = 1
  let bgCanvas = null
  let waitHidden = false

  let persistedBest = loadBest()
  let runBest = persistedBest
  let lastRun = null

  const displayEntities = new Map()
  const recentColors = new Map()
  const metaCache = new Map()
  const pendingToggles = new Set()

  const particles = []
  const floatTexts = []
  const shockwaves = []
  const banners = []
  const afterimages = []

  let shakeUntil = 0
  let shakeStrength = 0
  let screenFlash = { alpha: 0, color: '#ffffff' }
  let hitTimer = null

  const combo = { count: 0, expire: 0, shown: 0 }
  let choiceSig = ''
  let overSig = ''
  let pluginsSig = ''
  let cardsSig = ''
  let shieldSig = ''
  let hudCache = {}
  let dashCache = ''
  let chaosActive = null
  let toastTimer = 0
  let overRecordShown = null

  // ============ Canvas 尺寸与背景 ============
  function resizeCanvas() {
    const deviceDpr = Math.min(2, Math.max(1, Number(view?.devicePixelRatio) || 1))
    let rect = null
    try { rect = canvas.getBoundingClientRect() } catch {}
    const cssWidth = rect && rect.width > 0 ? rect.width : W
    // 逻辑坐标固定 960×600；按实际显示尺寸计算后备缓冲，避免手机 / 低性能设备过度渲染
    dpr = clamp(Math.min(1, Math.max(0.5, cssWidth / W)) * Math.min(1.5, deviceDpr), 0.5, 1.25)
    canvas.width = Math.round(W * dpr)
    canvas.height = Math.round(H * dpr)
    g.setTransform(dpr, 0, 0, dpr, 0, 0)
    bgCanvas = buildArenaBackground(dpr)
  }

  // ============ 本地特效 ============
  function capParticles() {
    if (particles.length > 520) particles.splice(0, particles.length - 520)
    if (floatTexts.length > 70) floatTexts.splice(0, floatTexts.length - 70)
    if (shockwaves.length > 48) shockwaves.splice(0, shockwaves.length - 48)
    if (afterimages.length > 24) afterimages.splice(0, afterimages.length - 24)
  }

  function addBurst(x, y, color, count = 12, radius = 34, life = 0.42, options = {}) {
    const n = clamp(Math.round(count), 2, 46)
    const safeLife = Math.max(0.12, life)
    for (let i = 0; i < n; i++) {
      const a = (options.angle ?? (Math.random() * TAU)) + (options.spread ?? 0) * (Math.random() - 0.5)
      const sp = (radius / safeLife) * (0.32 + Math.random() * 0.85)
      particles.push({
        x, y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        gravity: options.gravity ?? 0,
        drag: options.drag ?? 3.1,
        life: safeLife * (0.55 + Math.random() * 0.6),
        maxLife: safeLife,
        size: options.size ?? (1.7 + Math.random() * 2.7),
        color: Array.isArray(color) ? color[Math.floor(Math.random() * color.length)] : color,
        additive: options.additive !== false,
        shape: i % 4 === 0 ? 'spark' : (options.shape ?? 'dot'),
        rot: Math.random() * TAU,
        vr: (Math.random() - 0.5) * 12,
      })
    }
    capParticles()
  }

  function addFloatText(x, y, text, color = '#ffffff', options = {}) {
    floatTexts.push({
      x: x + (Math.random() - 0.5) * 12,
      y: y + (Math.random() - 0.5) * 8,
      vy: -(options.vy ?? 40),
      vx: (Math.random() - 0.5) * 10,
      life: options.life ?? 0.72,
      maxLife: options.life ?? 0.72,
      text: String(text),
      color,
      size: options.size ?? 16,
      weight: options.weight ?? 800,
      pop: options.pop ?? false,
      born: performance.now(),
    })
    capParticles()
  }

  function addShockwave(x, y, r0, r1, color = '#ffffff', life = 0.32, width = 2.6) {
    shockwaves.push({ x, y, r0, r1, color, life, maxLife: life, width, born: performance.now() })
    capParticles()
  }

  function addBanner(text, color = '#ffffff', life = 1.3) {
    banners.push({ text: String(text), color, life, maxLife: life, born: performance.now() })
    if (banners.length > 3) banners.shift()
  }

  function addAfterimage(x, y, facing, moving) {
    afterimages.push({ x, y, facing, moving, life: 0.28, maxLife: 0.28 })
  }

  function clearLocalEffects() {
    displayEntities.clear()
    recentColors.clear()
    particles.length = 0
    floatTexts.length = 0
    shockwaves.length = 0
    banners.length = 0
    afterimages.length = 0
    shakeUntil = 0
    shakeStrength = 0
    screenFlash.alpha = 0
    combo.count = 0
    combo.expire = 0
    combo.shown = 0
    el.comboPop?.classList.remove('show')
    lastFxTick = null
  }

  function playerPos() {
    const player = world.findByType('player')
    const pos = player?.components?.position
    return pos ? { x: pos.x, y: pos.y } : { x: W / 2, y: H / 2 }
  }

  function triggerShake(strength, life) {
    shakeUntil = Math.max(shakeUntil, performance.now() + life * 1000)
    shakeStrength = Math.max(shakeStrength, strength)
  }

  function triggerFlash(color, alpha) {
    screenFlash = { alpha: Math.min(0.55, Math.max(screenFlash.alpha, alpha)), color, decay: 5.5 }
  }

  // ============ Cordis 事件 → 表现反馈 ============
  ctx.on('game/enemy-damaged', (event) => {
    const item = displayEntities.get(event.enemyId)
    if (item) {
      item.hitAt = performance.now()
      const x = item.x
      const y = item.y - (item.entity.components?.render?.radius ?? 12) - 4
      if (event.damage !== undefined) {
        addFloatText(x, y - 6, event.crit ? `暴击 ${event.damage}` : String(event.damage), event.crit ? '#fff3b0' : '#ffffff', {
          size: event.crit ? 21 : 15,
          life: event.crit ? 0.8 : 0.62,
          pop: true,
          vy: event.crit ? 52 : 42,
        })
      }
      addBurst(x, item.y, event.crit ? ['#fff3b0', '#ffd166'] : ['#ffe9b0', item.entity.components?.render?.color ?? '#ffd166'], event.crit ? 14 : 5, event.crit ? 34 : 20, 0.3, { size: 1.7 })
      if (event.crit) addShockwave(item.x, item.y, 4, 30, '#fff3b0', 0.24, 2)
    }
    audio.play('hit', !!event.crit)
  })

  ctx.on('game/enemy-killed', (event) => {
    const now = performance.now()
    const color = event.color ?? recentColors.get(event.enemyId) ?? '#ff5d73'
    const x = Number(event.x ?? 0)
    const y = Number(event.y ?? 0)
    const kind = event.kind ?? 'enemy'
    const heavy = kind === 'elite' || kind === 'boss' || kind === 'tank'
    const boss = kind === 'boss'
    addBurst(x, y, [color, mixColor(color, '#ffffff', 0.5), '#ffe08a'], boss ? 46 : heavy ? 24 : 13, boss ? 110 : heavy ? 66 : 40, boss ? 0.95 : heavy ? 0.62 : 0.42)
    addShockwave(x, y, 6, boss ? 120 : heavy ? 72 : 42, color, boss ? 0.65 : heavy ? 0.46 : 0.34, boss ? 4.5 : 2.8)
    if (boss) {
      triggerShake(15, 0.65)
      triggerFlash('#ffffff', 0.32)
      addFloatText(x, y - 30, '首领击破！', '#ffd166', { size: 26, life: 1.3, vy: 28, pop: true })
      addShockwave(x, y, 10, 170, '#ffd166', 0.75, 5)
    } else if (heavy) {
      triggerShake(7, 0.32)
    } else {
      triggerShake(2.2, 0.14)
    }
    combo.count = now < combo.expire ? combo.count + 1 : 1
    combo.expire = now + 2700
    audio.play('kill', heavy)
    recentColors.delete(event.enemyId)
  })

  ctx.on('game/pickup', (event) => {
    const pos = playerPos()
    if (event.kind === 'heal') {
      addBurst(pos.x, pos.y - 4, ['#ff6b81', '#7cf7c9', '#ffffff'], 14, 40, 0.5, { gravity: -40 })
      addShockwave(pos.x, pos.y, 6, 48, '#7cf7c9', 0.36, 2.2)
      audio.play('heal')
    } else {
      addBurst(pos.x, pos.y - 4, ['#ffd166', '#fff3b0', '#c77dff'], 9, 32, 0.42, { gravity: -25 })
      audio.play('pickup')
    }
  })

  ctx.on('game/player-damaged', (event) => {
    const pos = playerPos()
    const heavy = event.hp <= 0
    addBurst(pos.x, pos.y, ['#ff6b81', '#ff9f6e', '#ffffff'], heavy ? 30 : 16, heavy ? 85 : 48, heavy ? 0.75 : 0.45)
    addShockwave(pos.x, pos.y, 8, heavy ? 100 : 52, '#ff6b81', heavy ? 0.6 : 0.36, heavy ? 4 : 2.8)
    addFloatText(pos.x, pos.y - 26, `-${event.damage}`, '#ff6b81', { size: 22, life: 0.8, vy: 44, pop: true })
    triggerShake(heavy ? 14 : 9, heavy ? 0.55 : 0.34)
    triggerFlash('#ff3355', heavy ? 0.34 : 0.2)
    el.vignette?.classList.add('hit')
    if (hitTimer) clearTimeout(hitTimer)
    hitTimer = setTimeout(() => el.vignette?.classList.remove('hit'), 220)
    audio.play('hurt')
  })

  ctx.on('game/hit-blocked', () => {
    const pos = playerPos()
    addShockwave(pos.x, pos.y, 10, 64, '#6ef7c9', 0.42, 3)
    addBurst(pos.x, pos.y, ['#6ef7c9', '#d9fff2', '#ffffff'], 12, 42, 0.4)
    triggerShake(4, 0.2)
    audio.play('shield')
  })

  ctx.on('game/shield-recharged', () => {
    const pos = playerPos()
    addShockwave(pos.x, pos.y, 8, 42, '#6ef7c9', 0.34, 2)
    audio.play('shieldRecharge')
  })

  ctx.on('game/level-up', (event) => {
    const pos = playerPos()
    addShockwave(pos.x, pos.y, 8, 86, '#ffe08a', 0.55, 3.4)
    addBurst(pos.x, pos.y, ['#ffd166', '#fff3b0', '#6ef0ff'], 22, 72, 0.62, { gravity: -20 })
    triggerFlash('#ffd166', 0.14)
    audio.play('levelup')
    void event
  })

  ctx.on('game/upgrade-chosen', (event) => {
    const pos = playerPos()
    addShockwave(pos.x, pos.y, 8, 66, '#fff3b0', 0.45, 2.6)
    addBurst(pos.x, pos.y, ['#fff3b0', '#6ef0ff', '#ffd166'], 16, 56, 0.55)
    audio.play('card')
    void event
  })

  ctx.on('game/wave', () => {
    audio.play('wave')
  })

  ctx.on('game/boss-spawned', () => {
    audio.play('boss')
    triggerShake(8, 0.45)
  })

  ctx.on('game/bullet-fired', (event) => {
    const angle = Number(event.angle ?? 0)
    const x = Number(event.x ?? 0) + Math.cos(angle) * 20
    const y = Number(event.y ?? 0) + Math.sin(angle) * 20
    addBurst(x, y, ['#fff3b0', '#ffe066'], 4, 22, 0.24, { angle, spread: 0.9, size: 1.6 })
    audio.play('shoot')
  })

  ctx.on('game/dash', (event) => {
    const pos = playerPos()
    const facing = Math.atan2(Number(event.dy ?? 0), Number(event.dx ?? 0))
    addShockwave(pos.x, pos.y, 8, 52, '#7cf7c9', 0.32, 2.4)
    const back = facing + Math.PI
    addBurst(pos.x, pos.y, ['#7cf7c9', '#d9fff2', '#ffffff'], 14, 46, 0.36, { angle: back, spread: 1.1 })
    for (let i = 0; i < 3; i++) addAfterimage(pos.x, pos.y, facing, true)
    audio.play('dash')
  })

  ctx.on('game/pause-changed', (event) => {
    audio.play('pause', !!event.paused)
    audio.setPaused(!!event.paused)
  })

  ctx.on('game/over', (event) => {
    const score = Number(event.score ?? 0)
    const newRecord = score > runBest && score > 0
    if (newRecord) {
      persistedBest = Math.max(persistedBest, score)
      runBest = persistedBest
      saveBest(persistedBest)
    }
    lastRun = { newRecord, score }
    updateStartBest()
    const pos = playerPos()
    addBurst(pos.x, pos.y, ['#6ef0ff', '#ff9a35', '#ffd166', '#ffffff'], 40, 120, 0.95)
    addShockwave(pos.x, pos.y, 8, 150, '#6ef0ff', 0.75, 4)
    triggerShake(16, 0.65)
    audio.play('over')
    audio.setPaused(true)
    el.toast?.classList.add('hidden')
    el.toast?.classList.remove('show')
    if (newRecord) {
      setTimeout(() => { if (!audio.muted) audio.play('record') }, 650)
    }
  })

  ctx.on('game/reset', () => {
    runBest = Math.max(persistedBest, world.bestScore)
    lastRun = null
    clearLocalEffects()
    if (started) {
      audio.resume()
      audio.setPaused(false)
      audio.startMusic()
    }
  })

  // ============ 状态应用 ============
  function onEntitySpawned(entity, pos, now) {
    const render = entity.components?.render ?? {}
    if (entity.type === 'enemy') {
      const color = render.color ?? '#ff5d73'
      addBurst(pos.x, pos.y, [color, '#ffffff'], 7, 24, 0.3, { size: 1.8 })
      addShockwave(pos.x, pos.y, 3, Math.max(18, Number(render.radius ?? 12) * 1.7), color, 0.3, 1.8)
    } else if (entity.type === 'bullet') {
      // 子弹不额外加特效（由 bullet-fired 事件触发）
    } else if (entity.components?.pickup) {
      const color = render.color ?? '#ffd166'
      addBurst(pos.x, pos.y, [color, '#ffffff'], 4, 16, 0.28, { size: 1.5 })
    }
    void now
  }

  function applyState(state, now) {
    const prev = snapshot
    snapshot = state

    if (prev && (state.time < prev.time - 0.01 || (prev.status !== 'playing' && state.status === 'playing'))) {
      clearLocalEffects()
    }

    const seen = new Set()
    for (const entity of state.entities ?? []) {
      const pos = entity.components?.position
      if (!pos) continue
      seen.add(entity.id)
      const health = entity.components?.health
      if (entity.type === 'enemy') recentColors.set(entity.id, entity.components?.render?.color ?? '#ff5d73')
      const item = displayEntities.get(entity.id)
      if (!item) {
        displayEntities.set(entity.id, {
          entity,
          x: pos.x, y: pos.y, targetX: pos.x, targetY: pos.y,
          prevHp: health?.hp ?? null,
          hitAt: 0,
          seed: hashString(entity.id),
          trail: [],
        })
        onEntitySpawned(entity, pos, now)
      } else {
        item.entity = entity
        item.targetX = pos.x
        item.targetY = pos.y
        if (health && item.prevHp !== null && health.hp < item.prevHp) item.hitAt = now
        if (health) item.prevHp = health.hp
      }
    }
    for (const id of [...displayEntities.keys()]) {
      if (!seen.has(id)) displayEntities.delete(id)
    }
    // 清理过期的最近颜色缓存
    if (recentColors.size > 160) {
      const oldest = [...recentColors.keys()].slice(0, recentColors.size - 100)
      for (const id of oldest) recentColors.delete(id)
    }

    if (state.tick !== lastFxTick) {
      lastFxTick = state.tick
      for (const f of state.fx ?? []) handleWorldFx(f, now)
    }
  }

  function handleWorldFx(f, now) {
    if (!f || !f.kind) return
    if (f.kind === 'shake') {
      triggerShake(Number(f.strength ?? 5), Number(f.life ?? 0.3))
    } else if (f.kind === 'burst') {
      addBurst(f.x, f.y, f.color ?? '#ffffff', f.count ?? 12, f.radius ?? 30, f.life ?? 0.4)
    } else if (f.kind === 'ring') {
      const r = Number(f.radius ?? 30)
      addShockwave(f.x, f.y, Math.max(3, r * 0.18), r, f.color ?? '#ffffff', f.life ?? 0.3, 2.4)
    } else if (f.kind === 'text') {
      addFloatText(f.x, f.y, f.text ?? '', f.color ?? '#ffffff', { size: 16, life: f.life ?? 0.65, vy: 38 })
    } else if (f.kind === 'announce') {
      addBanner(f.text ?? '', f.color ?? '#ffffff', f.life ?? 1.3)
    }
    void now
  }

  // ============ 绘制：游戏画面 ============
  function compareDraw(a, b) {
    const la = layerOf(a.entity)
    const lb = layerOf(b.entity)
    if (la !== lb) return la - lb
    if (la === 3) return a.y - b.y || a.seed - b.seed
    return a.seed - b.seed
  }

  function layerOf(entity) {
    if (entity.type === 'shield-aura') return 0
    if (entity.type === 'player') return 5
    if (entity.type === 'gem' || entity.type === 'heal') return 1
    if (entity.type === 'bullet') return 2
    if (entity.type === 'enemy') return 3
    return 4
  }

  function drawBullet(item, now) {
    const r = item.entity.components?.render
    const color = r?.color ?? '#ffe066'
    const radius = Number(r?.radius ?? 5)
    const trail = item.trail
    g.save()
    g.globalCompositeOperation = 'lighter'
    if (trail.length > 1) {
      for (let i = 1; i < trail.length; i++) {
        const p0 = trail[i - 1]
        const p1 = trail[i]
        const k = i / trail.length
        g.strokeStyle = rgba(color, 0.12 + k * 0.4)
        g.lineWidth = radius * (0.35 + k * 1.15)
        g.lineCap = 'round'
        g.beginPath()
        g.moveTo(p0.x, p0.y)
        g.lineTo(p1.x, p1.y)
        g.stroke()
      }
    }
    drawGlow(g, item.x, item.y, radius * 4.4, color, 0.7)
    g.fillStyle = '#fffbe6'
    g.beginPath(); g.arc(item.x, item.y, radius * 0.82, 0, TAU); g.fill()
    g.fillStyle = color
    g.beginPath(); g.arc(item.x, item.y, radius * 1.05, 0, TAU); g.globalAlpha = 0.55; g.fill()
    g.restore()
    void now
  }

  function drawDisplayEntity(item, now) {
    const entity = item.entity
    const c = entity.components
    if (!c) return
    const r = c.render
    const time = now / 1000
    const x = item.x
    const y = item.y
    const seed = item.seed

    if (entity.type === 'player' || r?.sprite === 'hero') {
      const pd = c.player ?? {}
      const facing = Number(pd.facing ?? -Math.PI / 2)
      const dash = c.dash ?? {}
      drawHero(g, x, y, {
        time,
        facing,
        moving: !!pd.moving,
        opacity: r?.opacity ?? 1,
        dashActive: Number(dash.active ?? 0),
        lowHp: world.maxHp > 0 && world.hp / world.maxHp <= 0.3,
      })
      return
    }
    if (entity.type === 'shield-aura' || r?.sprite === 'shield') {
      const player = world.findByType('player')
      const shield = player?.components?.shield
      drawShieldAura(g, x, y, {
        time,
        radius: Number(r?.radius ?? 26),
        opacity: Number(r?.opacity ?? 0.85),
        charges: shield?.charges ?? 0,
        max: shield?.max ?? 0,
      })
      return
    }
    if (r?.sprite === 'gem' || r?.sprite === 'gem-big' || entity.type === 'gem') {
      drawGem(g, x, y, {
        radius: Number(r?.radius ?? 8),
        color: r?.color ?? '#ffd166',
        big: r?.sprite === 'gem-big' || (r?.radius ?? 8) > 9,
        time, seed,
      })
      return
    }
    if (r?.sprite === 'heart' || entity.type === 'heal') {
      drawHeart(g, x, y, { radius: Number(r?.radius ?? 10), time, seed })
      return
    }
    if (entity.type === 'bullet') {
      const trail = item.trail
      const last = trail[trail.length - 1]
      if (!last || Math.hypot(last.x - x, last.y - y) > 0.6) trail.push({ x, y })
      if (trail.length > 9) trail.shift()
      drawBullet(item, now)
      return
    }
    if (entity.type === 'enemy') {
      const enemy = c.enemy ?? {}
      const hp = c.health
      const hitAge = item.hitAt ? now - item.hitAt : 9999
      const flash = hitAge < 140 ? clamp(1 - hitAge / 140, 0, 1) : 0
      const hitSquash = hitAge < 170 ? Math.exp(-hitAge / 52) * 0.22 : 0
      // 朝向玩家的眼神 / 旋转信息
      const ppos = playerPos()
      const dx = ppos.x - x
      const dy = ppos.y - y
      const len = Math.hypot(dx, dy) || 1
      let sprite = r?.sprite || enemy.kind
      if (!['grunt', 'runner', 'tank', 'slime', 'spawnling', 'chaos', 'elite', 'boss'].includes(sprite)) sprite = 'generic'
      const rotation = Number(r?.rotation ?? 0) + Number(r?.spin ?? 0) * time
      const pulse = 1 + Number(r?.pulse ?? 0) * Math.sin(time * Number(r?.pulseSpeed ?? 3) + (x + y) * 0.015)
      const visualBoost = sprite === 'boss' ? 1 : sprite === 'chaos' || sprite === 'tank' || sprite === 'elite' ? 1.08 : 1.14
      drawEnemy(g, x, y, {
        sprite: sprite === 'generic' ? null : sprite,
        shape: r?.shape ?? 'circle',
        radius: Number(r?.radius ?? 12) * pulse * visualBoost,
        color: r?.color ?? '#ff5d73',
        stroke: r?.stroke ?? '#ffd6dc',
        glow: r?.glow ?? 12,
        rotation,
        time,
        flash,
        hitSquash,
        health: hp,
        kind: enemy.kind ?? 'enemy',
        seed,
        lookX: dx / len,
        lookY: dy / len,
      })
      return
    }
    // 通用组件协议兜底（新插件加入的实体无需修改渲染器）
    const hitAge = item.hitAt ? now - item.hitAt : 9999
    const flash = hitAge < 140 ? clamp(1 - hitAge / 140, 0, 1) : 0
    drawGenericEntity(g, x, y, entity, time, flash)
  }

  function drawAfterimages(now) {
    if (!afterimages.length) return
    g.save()
    g.globalCompositeOperation = 'lighter'
    for (const ghost of afterimages) {
      const k = clamp(ghost.life / ghost.maxLife, 0, 1)
      drawGlow(g, ghost.x, ghost.y - 4, 26 * (0.7 + k * 0.5), '#7cf7c9', k * 0.5)
      g.globalAlpha = k * 0.6
      g.fillStyle = '#b9fff0'
      g.beginPath()
      g.ellipse(ghost.x, ghost.y - 2, 9 * k + 3, 13 * k + 4, 0, 0, TAU)
      g.fill()
    }
    g.restore()
    void now
  }

  function drawEffects(now, dt) {
    // 冲击波
    for (let i = shockwaves.length - 1; i >= 0; i--) {
      const s = shockwaves[i]
      const t = (now - s.born) / (s.life * 1000)
      if (t >= 1) { shockwaves.splice(i, 1); continue }
      const radius = lerp(s.r0, s.r1, easeOutCubic(t))
      g.save()
      g.globalAlpha = (1 - t) * 0.85
      g.strokeStyle = s.color
      g.lineWidth = Math.max(0.6, s.width * (1 - t * 0.65))
      g.beginPath(); g.arc(s.x, s.y, radius, 0, TAU); g.stroke()
      g.restore()
    }

    // 粒子（加法混合分组绘制，无 shadowBlur / save 开销）
    g.save()
    g.globalCompositeOperation = 'lighter'
    g.lineCap = 'round'
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i]
      p.life -= dt
      if (p.life <= 0) { particles.splice(i, 1); continue }
      p.vy += (p.gravity ?? 0) * dt
      const damp = Math.exp(-(p.drag ?? 3) * dt)
      p.vx *= damp
      p.vy *= damp
      p.x += p.vx * dt
      p.y += p.vy * dt
      p.rot = (p.rot ?? 0) + (p.vr ?? 0) * dt
      const k = clamp(p.life / p.maxLife, 0, 1)
      g.globalAlpha = Math.min(1, k * 1.35)
      if (p.shape === 'spark') {
        const speed = Math.hypot(p.vx, p.vy) || 1
        const len = Math.max(3, speed * 0.045 + p.size * 1.5)
        g.strokeStyle = p.color
        g.lineWidth = Math.max(1, p.size * 0.75)
        g.beginPath()
        g.moveTo(p.x, p.y)
        g.lineTo(p.x - (p.vx / speed) * len, p.y - (p.vy / speed) * len)
        g.stroke()
      } else if (p.shape === 'diamond') {
        g.fillStyle = p.color
        const s = p.size * (0.5 + k * 0.7)
        g.fillRect(p.x - s, p.y - s, s * 2, s * 2)
      } else {
        g.fillStyle = p.color
        g.beginPath()
        g.arc(p.x, p.y, Math.max(0.8, p.size * (0.35 + k * 0.75)), 0, TAU)
        g.fill()
      }
    }
    g.restore()

    // 飘字
    for (let i = floatTexts.length - 1; i >= 0; i--) {
      const f = floatTexts[i]
      f.life -= dt
      if (f.life <= 0) { floatTexts.splice(i, 1); continue }
      f.y += f.vy * dt
      f.x += f.vx * dt
      const t = 1 - clamp(f.life / f.maxLife, 0, 1)
      const alpha = f.life < 0.2 ? clamp(f.life / 0.2, 0, 1) : 1
      const scale = f.pop ? (t < 0.18 ? 0.65 + (t / 0.18) * 0.55 : 1.2 - Math.min(0.2, (t - 0.18) * 0.7)) : 1
      g.save()
      g.globalAlpha = alpha
      g.translate(f.x, f.y)
      g.scale(scale, scale)
      g.font = `${f.weight} ${f.size}px ui-sans-serif, system-ui, "PingFang SC", "Noto Sans SC", "Microsoft YaHei", sans-serif`
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      g.lineJoin = 'round'
      g.lineWidth = Math.max(3.5, f.size * 0.28)
      g.strokeStyle = 'rgba(8, 8, 20, 0.85)'
      g.strokeText(f.text, 0, 0)
      g.fillStyle = f.color
      g.fillText(f.text, 0, 0)
      g.restore()
    }
  }

  function drawBanners(now) {
    if (!banners.length) return
    for (let i = banners.length - 1; i >= 0; i--) {
      const b = banners[i]
      const age = (now - b.born) / 1000
      if (age >= b.life) { banners.splice(i, 1); continue }
      const t = age / b.life
      const fadeIn = clamp(age / 0.16, 0, 1)
      const fadeOut = clamp((b.life - age) / 0.35, 0, 1)
      const alpha = Math.min(fadeIn, fadeOut)
      const scale = 0.86 + easeOutCubic(clamp(age / 0.28, 0, 1)) * 0.14
      const y = 112 - i * 4
      g.save()
      g.globalAlpha = alpha
      g.translate(W / 2, y)
      g.scale(scale, scale)
      g.font = '900 30px ui-sans-serif, system-ui, "PingFang SC", "Noto Sans SC", "Microsoft YaHei", sans-serif'
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      const metrics = g.measureText(b.text)
      const width = metrics.width + 96
      // 横幅丝带
      const grad = g.createLinearGradient(-width / 2, 0, width / 2, 0)
      grad.addColorStop(0, 'rgba(8, 12, 28, 0)')
      grad.addColorStop(0.18, 'rgba(8, 12, 28, 0.72)')
      grad.addColorStop(0.82, 'rgba(8, 12, 28, 0.72)')
      grad.addColorStop(1, 'rgba(8, 12, 28, 0)')
      g.fillStyle = grad
      g.fillRect(-width / 2, -25, width, 50)
      // 金色线条
      g.strokeStyle = rgba(b.color, 0.75)
      g.lineWidth = 2
      g.beginPath()
      g.moveTo(-width / 2 + 20, -26); g.lineTo(width / 2 - 20, -26)
      g.moveTo(-width / 2 + 20, 26); g.lineTo(width / 2 - 20, 26)
      g.stroke()
      g.lineJoin = 'round'
      g.lineWidth = 6
      g.strokeStyle = 'rgba(8, 10, 24, 0.85)'
      g.strokeText(b.text, 0, 1)
      g.shadowColor = b.color
      g.shadowBlur = 18
      g.fillStyle = b.color
      g.fillText(b.text, 0, 1)
      g.restore()
      void t
    }
  }

  function drawGame(now, dt) {
    const time = now / 1000
    g.clearRect(0, 0, W, H)
    if (!bgCanvas) return
    g.drawImage(bgCanvas, 0, 0, W, H)
    drawAmbientBackdrop(g, time, 1)

    const factor = 1 - Math.exp(-dt * 17)
    for (const item of displayEntities.values()) {
      item.x += (item.targetX - item.x) * factor
      item.y += (item.targetY - item.y) * factor
      if (Math.abs(item.targetX - item.x) < 0.04) item.x = item.targetX
      if (Math.abs(item.targetY - item.y) < 0.04) item.y = item.targetY
    }

    // 更新残影
    for (let i = afterimages.length - 1; i >= 0; i--) {
      afterimages[i].life -= dt
      if (afterimages[i].life <= 0) afterimages.splice(i, 1)
    }

    // 环境余烬（偶尔从四角火盆飘出）
    if (Math.random() < dt * 14) {
      const [bx, by] = [[52, 56], [908, 56], [52, 544], [908, 544]][Math.floor(Math.random() * 4)]
      particles.push({
        x: bx + (Math.random() - 0.5) * 14, y: by - 12,
        vx: (Math.random() - 0.5) * 16, vy: -18 - Math.random() * 22,
        drag: 0.4, gravity: -6, life: 1.1 + Math.random() * 0.8, maxLife: 1.8,
        size: 1.4 + Math.random() * 1.5, color: Math.random() < 0.5 ? '#ffb347' : '#ffe08a',
        additive: true, shape: 'dot', rot: 0, vr: 0,
      })
    }

    // 震屏
    g.save()
    if (now < shakeUntil) {
      const remain = (shakeUntil - now) / 1000
      const strength = shakeStrength * Math.min(1, remain * 5)
      g.translate(Math.sin(now * 0.095) * strength, Math.cos(now * 0.078) * strength)
    }
    drawAfterimages(now)

    const items = [...displayEntities.values()]
    items.sort(compareDraw)
    for (const item of items) drawDisplayEntity(item, now)

    drawEffects(now, dt)
    g.restore()

    drawBanners(now)

    // 全屏闪光衰减
    if (screenFlash.alpha > 0.002) {
      g.save()
      g.globalAlpha = screenFlash.alpha
      g.fillStyle = screenFlash.color
      g.fillRect(0, 0, W, H)
      g.restore()
      screenFlash.alpha *= Math.exp(-dt * (screenFlash.decay ?? 5))
    } else {
      screenFlash.alpha = 0
    }
  }

  // ============ 标题页动态背景 ============
  const attractParticles = []
  function drawAttract(now, dt) {
    const time = now / 1000
    g.clearRect(0, 0, W, H)
    if (!bgCanvas) return
    g.drawImage(bgCanvas, 0, 0, W, H)
    drawAmbientBackdrop(g, time, 0.95)

    // 环绕的星辉结晶
    for (let i = 0; i < 5; i++) {
      const a = time * 0.22 + i * TAU / 5
      const gx = W / 2 + Math.cos(a) * (210 + i * 12)
      const gy = H / 2 + Math.sin(a) * (120 + i * 6)
      drawGem(g, gx, gy, {
        radius: i === 0 ? 11 : 8,
        color: i % 2 === 0 ? '#ffd166' : '#c77dff',
        big: i === 0,
        time, seed: i * 7 + 1,
      })
    }

    // 漂浮光点
    if (Math.random() < dt * 18) {
      attractParticles.push({
        x: Math.random() * W, y: H * (0.55 + Math.random() * 0.5),
        vx: (Math.random() - 0.5) * 14, vy: -12 - Math.random() * 22,
        life: 2 + Math.random() * 1.8, maxLife: 3.8,
        size: 1.2 + Math.random() * 2.4,
        color: Math.random() < 0.5 ? '#ffd166' : '#6ef0ff',
      })
    }
    for (let i = attractParticles.length - 1; i >= 0; i--) {
      const p = attractParticles[i]
      p.life -= dt
      if (p.life <= 0) { attractParticles.splice(i, 1); continue }
      p.x += p.vx * dt
      p.y += p.vy * dt
      const k = clamp(p.life / p.maxLife, 0, 1)
      g.save()
      g.globalCompositeOperation = 'lighter'
      g.globalAlpha = k * 0.6
      const grad = g.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.size * 5)
      grad.addColorStop(0, rgba(p.color, 0.9))
      grad.addColorStop(1, rgba(p.color, 0))
      g.fillStyle = grad
      g.beginPath(); g.arc(p.x, p.y, p.size * 5, 0, TAU); g.fill()
      g.restore()
    }
  }

  // ============ HUD ============
  function setText(node, text) {
    if (node && node.textContent !== text) node.textContent = text
  }

  function updateHud(state) {
    const hpRatio = state.maxHp > 0 ? clamp(state.hp / state.maxHp, 0, 1) : 0
    const hpKey = Math.round(hpRatio * 1000)
    if (hudCache.hpKey !== hpKey) {
      hudCache.hpKey = hpKey
      if (el.hpFill) el.hpFill.style.width = `${(hpRatio * 100).toFixed(1)}%`
      el.hpBlock?.classList.toggle('low', hpRatio <= 0.3)
      el.hpBlock?.classList.toggle('mid', hpRatio > 0.3 && hpRatio <= 0.6)
    }
    setText(el.hpText, `${state.hp} / ${state.maxHp}`)

    const xpRatio = state.xpToNext > 0 ? clamp(state.xp / state.xpToNext, 0, 1) : 0
    const xpKey = `${Math.round(xpRatio * 1000)}|${state.xp}|${state.xpToNext}|${state.level}`
    if (hudCache.xpKey !== xpKey) {
      hudCache.xpKey = xpKey
      if (el.xpFill) el.xpFill.style.width = `${(xpRatio * 100).toFixed(1)}%`
    }
    setText(el.level, `Lv.${state.level}`)
    setText(el.xpText, `${state.xp}/${state.xpToNext}`)

    setText(el.wave, `${state.wave}`)
    setText(el.time, formatClock(state.time))
    setText(el.score, String(state.score))
    setText(el.kills, String(state.kills))
    setText(el.best, String(Math.max(state.bestScore ?? 0, persistedBest)))

    // 护盾层数
    const player = (state.entities ?? []).find(e => e.type === 'player')
    const shield = player?.components?.shield
    const nextShieldSig = shield ? `${shield.charges}/${shield.max}` : ''
    if (nextShieldSig !== shieldSig) {
      shieldSig = nextShieldSig
      if (el.shield) {
        el.shield.textContent = ''
        el.shield.classList.toggle('hidden', !shield || !shield.max)
        if (shield && shield.max > 0) {
          for (let i = 0; i < shield.max; i++) {
            const pip = doc.createElement('span')
            pip.className = 'shield-pip' + (i < shield.charges ? ' on' : '')
            el.shield.appendChild(pip)
          }
        }
      }
    }

    // 已选卡牌小图标
    const upgrades = player?.components?.player?.upgrades ?? []
    const map = new Map()
    for (const u of upgrades) {
      if (!u || !u.id) continue
      const cur = map.get(u.id)
      if (cur) cur.count += 1
      else map.set(u.id, { id: u.id, icon: u.icon ?? '✦', name: u.name ?? u.id, description: u.description ?? '', color: u.color ?? '#8fd3ff', count: 1 })
    }
    const list = [...map.values()]
    const nextCardsSig = JSON.stringify(list.map(c => [c.id, c.count]))
    if (nextCardsSig !== cardsSig) {
      cardsSig = nextCardsSig
      if (el.cards) {
        el.cards.textContent = ''
        for (const card of list) {
          const chip = doc.createElement('span')
          chip.className = 'card-chip'
          chip.style.setProperty('--chip', card.color)
          chip.title = `${card.name}：${card.description}`
          const icon = doc.createElement('span')
          icon.className = 'card-chip-icon'
          icon.textContent = card.icon
          chip.appendChild(icon)
          if (card.count > 1) {
            const count = doc.createElement('span')
            count.className = 'card-chip-count'
            count.textContent = `×${card.count}`
            chip.appendChild(count)
          }
          el.cards.appendChild(chip)
        }
      }
    }

    // 冲刺冷却（触屏按钮）
    const dash = player?.components?.dash
    if (dash && el.dashBtn) {
      const cd = Number(dash.cooldown ?? 0)
      const max = Math.max(0.1, Number(dash.max ?? 2.4))
      const ratio = clamp(1 - cd / max, 0, 1)
      const key = `${Math.round(ratio * 50)}|${cd > 0 ? Math.ceil(cd * 10) : 0}`
      if (key !== dashCache) {
        dashCache = key
        el.dashBtn.style.setProperty('--cd', cd > 0 ? `${(ratio * 100).toFixed(0)}%` : '100%')
        el.dashBtn.classList.toggle('cooling', cd > 0.02)
        setText(el.dashCdText, cd > 0.05 ? `${cd.toFixed(1)}` : '')
      }
    }

    if (el.tickPill) setText(el.tickPill, `#${state.tick ?? 0}`)
  }

  function updateVignette(state) {
    if (!el.vignette) return
    const low = started && state.status === 'playing' && state.maxHp > 0 && state.hp / state.maxHp <= 0.3
    if (el.vignette.classList.contains('low') !== low) el.vignette.classList.toggle('low', low)
  }

  function updateCombo(now) {
    if (!el.comboPop) return
    if (combo.count >= 2 && now < combo.expire) {
      if (combo.shown !== combo.count) {
        combo.shown = combo.count
        el.comboPop.textContent = `${combo.count} 连杀`
        el.comboPop.classList.remove('pop')
        void el.comboPop.offsetWidth
        el.comboPop.classList.add('show', 'pop')
      }
    } else if (combo.shown !== 0 && now >= combo.expire) {
      combo.shown = 0
      combo.count = 0
      el.comboPop.classList.remove('show', 'pop')
    }
  }

  // ============ 三选一卡牌 ============
  function choose(index) {
    if (!snapshot || snapshot.status !== 'playing') return
    const choices = snapshot.choices ?? []
    if (!Number.isInteger(index) || index < 0 || index >= choices.length) return
    ctx.emit('game/control', { action: 'choose', index })
  }

  function renderChoices(choices, level) {
    const sig = `${level}|${JSON.stringify(choices)}`
    if (sig === choiceSig) return
    choiceSig = sig
    if (!el.choiceCards) return
    el.choiceCards.textContent = ''
    setText(el.choiceTitle, `升级！ Lv.${level ?? ''} 选择一张卡牌`)
    choices.forEach((choice, index) => {
      const rarity = choice.rarity ?? 'common'
      const color = choice.color ?? '#8fd3ff'
      const card = doc.createElement('button')
      card.type = 'button'
      card.className = `choice-card rarity-${rarity}`
      card.dataset.rarity = rarity
      card.dataset.index = String(index)
      card.style.setProperty('--card', color)
      card.style.setProperty('--i', String(index))
      card.addEventListener('click', () => choose(index))

      const glow = doc.createElement('span')
      glow.className = 'choice-shine'
      card.appendChild(glow)

      const top = doc.createElement('div')
      top.className = 'choice-top'
      const rarityEl = doc.createElement('span')
      rarityEl.className = 'choice-rarity'
      rarityEl.textContent = RARITY_LABELS[rarity] ?? rarity
      const key = doc.createElement('span')
      key.className = 'choice-key'
      key.textContent = String(index + 1)
      top.append(rarityEl, key)
      card.appendChild(top)

      const iconWrap = doc.createElement('div')
      iconWrap.className = 'choice-icon-wrap'
      const icon = doc.createElement('span')
      icon.className = 'choice-icon'
      icon.textContent = choice.icon ?? '✦'
      iconWrap.appendChild(icon)
      card.appendChild(iconWrap)

      const info = doc.createElement('div')
      info.className = 'choice-info'
      const nameEl = doc.createElement('strong')
      nameEl.className = 'choice-name'
      nameEl.textContent = choice.name ?? choice.id
      const descEl = doc.createElement('span')
      descEl.className = 'choice-desc'
      descEl.textContent = choice.description ?? ''
      info.append(nameEl, descEl)
      card.appendChild(info)

      const foot = doc.createElement('div')
      foot.className = 'choice-foot'
      foot.textContent = `点击或按 ${index + 1} 选择`
      card.appendChild(foot)

      el.choiceCards.appendChild(card)
    })
  }

  // ============ 死亡结算 ============
  function updateOverOverlay(state) {
    const sig = `${state.score}|${state.bestScore}|${state.level}|${state.kills}|${state.wave}|${state.time.toFixed(1)}|${lastRun?.newRecord}`
    if (sig === overSig) return
    overSig = sig
    setText(el.overScore, String(state.score ?? 0))
    setText(el.overBest, String(Math.max(state.bestScore ?? 0, persistedBest)))
    setText(el.overLevel, `Lv.${state.level ?? 1}`)
    setText(el.overKills, String(state.kills ?? 0))
    setText(el.overWave, `第 ${state.wave ?? 1} 波`)
    setText(el.overTime, `${Number(state.time ?? 0).toFixed(1)}s`)
    const isRecord = !!lastRun?.newRecord
    if (overRecordShown !== isRecord) {
      overRecordShown = isRecord
      el.overRecord?.classList.toggle('hidden', !isRecord)
    }
  }

  // ============ 实验室 / 插件抽屉 ============
  function showToast(message) {
    if (!el.toast) return
    el.toast.textContent = message
    el.toast.classList.remove('hidden')
    el.toast.classList.add('show')
    if (toastTimer) clearTimeout(toastTimer)
    toastTimer = setTimeout(() => {
      el.toast.classList.remove('show')
      el.toast.classList.add('hidden')
    }, 1900)
  }

  function openLab() {
    if (labOpen) return
    labOpen = true
    pluginsSig = ''
    el.labDrawer?.classList.add('open')
    el.labDrawer?.setAttribute('aria-hidden', 'false')
    el.labBackdrop?.classList.remove('hidden')
    doc.body.classList.add('lab-open')
    audio.resume()
    audio.play('click')
  }

  function closeLab() {
    if (!labOpen) return
    labOpen = false
    el.labDrawer?.classList.remove('open')
    el.labDrawer?.setAttribute('aria-hidden', 'true')
    el.labBackdrop?.classList.add('hidden')
    doc.body.classList.remove('lab-open')
  }

  function toggleLab() {
    if (labOpen) closeLab()
    else openLab()
  }

  function updatePlugins(plugins) {
    const states = arena?.pluginStates?.() ?? []
    const stateMap = new Map(states.map(s => [s.id, s]))
    for (const plugin of plugins) metaCache.set(plugin.id, plugin)

    const items = []
    const seen = new Set()
    for (const state of states) {
      const meta = plugins.find(p => p.id === state.id) ?? metaCache.get(state.id)
      if (!meta) continue
      seen.add(state.id)
      items.push({ ...meta, enabled: state.enabled, toggleable: state.toggleable })
    }
    for (const plugin of plugins) {
      if (seen.has(plugin.id)) continue
      items.push({ ...plugin, enabled: true, toggleable: false, live: plugin.id === 'mod-chaos' })
    }
    items.sort((a, b) => (KIND_RANK[a.kind] ?? 9) - (KIND_RANK[b.kind] ?? 9) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))

    const sig = JSON.stringify(items.map(i => [i.id, i.kind, i.name, i.description, i.enabled, i.toggleable, !!i.live]))
    if (sig !== pluginsSig) {
      pluginsSig = sig
      if (el.pluginCount) el.pluginCount.textContent = String(plugins.length)
      if (el.pluginList) {
        el.pluginList.textContent = ''
        for (const item of items) {
          const li = doc.createElement('li')
          li.className = `plugin-item kind-${item.kind}${item.enabled ? '' : ' disabled'}`
          li.dataset.pluginId = item.id

          const top = doc.createElement('div')
          top.className = 'plugin-top'
          const badge = doc.createElement('span')
          badge.className = 'kind-badge'
          badge.textContent = KIND_LABELS[item.kind] ?? item.kind
          const name = doc.createElement('span')
          name.className = 'plugin-name'
          name.textContent = item.name ?? item.id
          const id = doc.createElement('code')
          id.className = 'plugin-id'
          id.textContent = item.id
          top.append(badge, name, id)

          const desc = doc.createElement('p')
          desc.className = 'plugin-desc'
          desc.textContent = item.description ?? ''

          const head = doc.createElement('div')
          head.className = 'plugin-head-row'
          head.append(top)
          if (item.live) {
            const tag = doc.createElement('span')
            tag.className = 'plugin-live-tag'
            tag.textContent = '动态加载'
            head.appendChild(tag)
          } else if (item.toggleable && arena) {
            const sw = doc.createElement('button')
            sw.type = 'button'
            sw.className = `plugin-switch${item.enabled ? ' on' : ''}`
            sw.setAttribute('role', 'switch')
            sw.setAttribute('aria-checked', String(!!item.enabled))
            sw.title = item.enabled ? '点击停用该插件' : '点击启用该插件'
            sw.dataset.togglePlugin = item.id
            const knob = doc.createElement('span')
            knob.className = 'plugin-switch-knob'
            sw.appendChild(knob)
            sw.addEventListener('click', async (event) => {
              event.preventDefault()
              event.stopPropagation()
              if (pendingToggles.has(item.id)) return
              pendingToggles.add(item.id)
              sw.disabled = true
              try {
                const enabled = await arena.togglePlugin(item.id)
                audio.play(enabled ? 'toggleOn' : 'toggleOff')
                showToast(`${enabled ? '已启用' : '已停用'}插件：${item.name ?? item.id}`)
              } catch (error) {
                showToast(`切换失败：${error?.message ?? error}`)
              } finally {
                pendingToggles.delete(item.id)
                pluginsSig = ''
              }
            })
            head.appendChild(sw)
          } else {
            const lock = doc.createElement('span')
            lock.className = 'plugin-lock'
            lock.textContent = item.kind === 'core' ? '核心' : '常驻'
            head.appendChild(lock)
          }
          li.append(head, desc)
          el.pluginList.appendChild(li)
        }
      }
    }

    const active = plugins.some(plugin => plugin.id === 'mod-chaos')
    if (el.toggleChaosBtn && chaosActive !== active) {
      chaosActive = active
      const text = active ? '卸载混沌模组（chaos）' : '装载混沌模组（chaos）'
      setText(el.toggleChaosLabel, text)
      el.toggleChaosBtn.classList.toggle('active', active)
      el.toggleChaosBtn.dataset.active = active ? 'true' : 'false'
    }
  }

  // ============ 遮罩层切换 ============
  function updateOverlays(state) {
    if (!started) {
      el.startScreen?.classList.remove('hidden')
      el.hud?.classList.add('hidden')
      el.choiceOverlay?.classList.add('hidden')
      el.pauseOverlay?.classList.add('hidden')
      el.overOverlay?.classList.add('hidden')
      el.pauseBtn?.classList.add('hidden')
      return
    }
    el.startScreen?.classList.add('hidden')
    el.hud?.classList.remove('hidden')
    el.pauseBtn?.classList.remove('hidden')

    const choices = state.choices ?? []
    if (state.status === 'playing' && choices.length) {
      el.choiceOverlay?.classList.remove('hidden')
      el.overOverlay?.classList.add('hidden')
      el.pauseOverlay?.classList.add('hidden')
      renderChoices(choices, state.level)
    } else if (state.status !== 'playing') {
      el.choiceOverlay?.classList.add('hidden')
      el.pauseOverlay?.classList.add('hidden')
      el.overOverlay?.classList.remove('hidden')
      choiceSig = ''
      updateOverOverlay(state)
    } else if (state.manualPaused) {
      el.choiceOverlay?.classList.add('hidden')
      el.overOverlay?.classList.add('hidden')
      el.pauseOverlay?.classList.remove('hidden')
    } else {
      el.choiceOverlay?.classList.add('hidden')
      el.overOverlay?.classList.add('hidden')
      el.pauseOverlay?.classList.add('hidden')
      choiceSig = ''
    }
  }

  // ============ 开始 / 重开 ============
  function updateStartBest() {
    if (el.startBest) {
      el.startBest.textContent = persistedBest > 0 ? `历史最高 ${persistedBest}` : '还没有记录 · 去创造第一个吧'
    }
  }

  function startGame() {
    if (started) return
    started = true
    inputApi?.setMenu?.(false)
    doc.body.classList.remove('in-menu')
    doc.body.classList.add('playing')
    audio.resume()
    audio.startMusic()
    audio.play('click')
    ctx.emit('game/control', { action: 'set-pause', paused: false })
    runBest = Math.max(persistedBest, world.bestScore)
  }

  function restart() {
    if (world.status === 'playing') return
    runBest = Math.max(persistedBest, world.bestScore)
    audio.resume()
    audio.startMusic()
    audio.setPaused(false)
    audio.play('click')
    loop.reset()
  }

  function toggleChaos() {
    ctx.emit('game/control', { action: 'toggle-live', id: 'chaos' })
    audio.play('click')
  }

  function toggleMute() {
    audio.resume()
    const muted = audio.toggleMute()
    syncMuteButtons()
    showToast(muted ? '音效已静音' : '音效已开启')
  }

  function syncMuteButtons() {
    for (const btn of el.muteBtns) {
      btn.classList.toggle('muted', audio.muted)
      btn.setAttribute('aria-pressed', String(audio.muted))
      btn.setAttribute('aria-label', audio.muted ? '开启音效' : '静音')
      btn.title = audio.muted ? '开启音效' : '静音'
    }
  }

  // ============ 触屏控件 ============
  const coarsePointer = !!view?.matchMedia?.('(pointer: coarse)')?.matches
    || (typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0)
    || (typeof window !== 'undefined' && 'ontouchstart' in window)
  if (coarsePointer) doc.body.classList.add('touch-enabled')
  listen(view, 'touchstart', () => doc.body.classList.add('touch-enabled'), { passive: true, once: true })

  function setupJoystick() {
    const base = el.joystickBase
    const knob = el.joystickKnob
    if (!base || !knob) return
    let pointerId = null
    let cx = 0
    let cy = 0
    let maxRadius = 42

    const apply = (clientX, clientY) => {
      const dx = clientX - cx
      const dy = clientY - cy
      const len = Math.hypot(dx, dy)
      const ratio = len > 0 ? Math.min(1, len / maxRadius) : 0
      const nx = len > 0.001 ? (dx / len) * ratio : 0
      const ny = len > 0.001 ? (dy / len) * ratio : 0
      knob.style.transform = `translate(${(nx * maxRadius).toFixed(1)}px, ${(ny * maxRadius).toFixed(1)}px)`
      inputApi?.setStick?.(nx, ny)
    }
    const down = (event) => {
      if (pointerId !== null) return
      event.preventDefault()
      pointerId = event.pointerId
      try { base.setPointerCapture(pointerId) } catch {}
      const rect = base.getBoundingClientRect()
      cx = rect.left + rect.width / 2
      cy = rect.top + rect.height / 2
      maxRadius = Math.max(28, rect.width * 0.34)
      base.classList.add('active')
      apply(event.clientX, event.clientY)
    }
    const move = (event) => {
      if (event.pointerId !== pointerId) return
      event.preventDefault()
      apply(event.clientX, event.clientY)
    }
    const up = (event) => {
      if (pointerId === null || (event.pointerId !== undefined && event.pointerId !== pointerId)) return
      pointerId = null
      base.classList.remove('active')
      knob.style.transform = 'translate(0px, 0px)'
      inputApi?.clearStick?.()
    }
    listen(base, 'pointerdown', down)
    listen(base, 'pointermove', move)
    listen(base, 'pointerup', up)
    listen(base, 'pointercancel', up)
    listen(base, 'lostpointercapture', up)
  }
  setupJoystick()

  // ============ 事件绑定 ============
  listen(el.startBtn, 'click', startGame)
  listen(el.restartBtn, 'click', restart)
  listen(el.toggleChaosBtn, 'click', toggleChaos)
  listen(el.labBtn, 'click', toggleLab)
  listen(el.labClose, 'click', closeLab)
  listen(el.labBackdrop, 'click', closeLab)
  listen(el.pauseResumeBtn, 'click', () => { inputApi?.pause?.(); audio.play('click') })
  listen(el.pauseRestartBtn, 'click', () => { loop.reset(); audio.play('click') })
  listen(el.pauseLabBtn, 'click', () => { openLab() })
  listen(el.pauseBtn, 'click', () => { inputApi?.pause?.(); audio.play('click') })
  listen(el.dashBtn, 'pointerdown', (event) => {
    event.preventDefault()
    inputApi?.dash?.()
  })
  for (const btn of el.muteBtns) listen(btn, 'click', toggleMute)
  listen(el.labDrawer, 'click', (event) => event.stopPropagation())

  // 键盘捕获：Tab 开关实验室；标题页 Enter / 空格开始；抽屉打开时 Esc 只关抽屉
  function onCaptureKeyDown(event) {
    const key = event.key
    if (!started) {
      if (key === 'Enter' || key === ' ') {
        event.preventDefault()
        event.stopImmediatePropagation()
        startGame()
        return
      }
      if (key === 'Tab') {
        event.preventDefault()
        event.stopImmediatePropagation()
        toggleLab()
        return
      }
      return
    }
    if (key === 'Tab') {
      event.preventDefault()
      event.stopImmediatePropagation()
      toggleLab()
      return
    }
    if (key === 'Escape' && labOpen) {
      event.preventDefault()
      event.stopImmediatePropagation()
      closeLab()
    }
  }
  listen(view, 'keydown', onCaptureKeyDown, true)

  function onResize() { resizeCanvas() }
  listen(view, 'resize', onResize)

  // ============ 渲染循环 ============
  let cachedState = null
  let cachedKey = ''
  function currentState() {
    const plugins = catalog.list()
    const pluginSig = plugins.map(p => p.id).join(',')
    const key = `${world.tick}|${world.status}|${world.time}|${world.choices.length}|${world.manualPaused}|${world.level}|${world.score}|${pluginSig}`
    if (cachedState && key === cachedKey) {
      cachedState.plugins = plugins
      return cachedState
    }
    cachedKey = key
    cachedState = { ...world.snapshot(), plugins }
    return cachedState
  }

  function frame(now) {
    if (disposed) return
    rafId = (view?.requestAnimationFrame ?? requestAnimationFrame)(frame)
    const dt = Math.min(0.05, Math.max(0.0005, (now - lastFrame) / 1000))
    lastFrame = now
    const state = currentState()
    applyState(state, now)
    if (!started) {
      drawAttract(now, dt)
    } else {
      updateHud(state)
      drawGame(now, dt)
    }
    updateOverlays(state)
    updatePlugins(state.plugins ?? [])
    updateVignette(state)
    updateCombo(now)

    if (!waitHidden) {
      waitHidden = true
      el.waitOverlay?.classList.add('hidden')
    }
    if (el.connPill) {
      el.connPill.classList.remove('connecting', 'offline')
      el.connPill.classList.add('online')
    }
    if (el.connText) setText(el.connText, '本地内核 · 运行中')
  }

  let disposed = false
  let lastSnapshotForRefresh = null

  // 初始化界面
  doc.body.classList.add('in-menu')
  syncMuteButtons()
  updateStartBest()
  if (el.startScreen) el.startScreen.classList.remove('hidden')
  if (el.hud) el.hud.classList.add('hidden')
  if (el.waitText) el.waitText.textContent = '正在浏览器内启动 Cordis 内核…'
  inputApi?.setMenu?.(true)
  resizeCanvas()

  // 标题页先把手动暂停打开，避免角色在菜单后面被围殴
  ctx.emit('game/control', { action: 'set-pause', paused: true })

  ctx.effect(() => catalog.register('browser-render', {
    name: '浏览器渲染器 · 游戏化界面',
    kind: 'system',
    description: 'Canvas 程序化美术/粒子/音效、HUD、卡牌、结算、实验室抽屉与触屏控件（读取通用快照）',
  }))

  rafId = (view?.requestAnimationFrame ?? requestAnimationFrame)(frame)

  // 调试 / 自动验证句柄
  ctx.provide('browser:render', {
    get snapshot() { return snapshot },
    get started() { return started },
    get labOpen() { return labOpen },
    start: startGame,
    openLab,
    closeLab,
    toggleLab,
    refresh() {
      const state = { ...world.snapshot(), plugins: catalog.list() }
      applyState(state, performance.now())
      updateHud(state)
      updateOverlays(state)
      updatePlugins(state.plugins ?? [])
      drawGame(performance.now(), 0.016)
      lastSnapshotForRefresh = state
      return state
    },
    audio,
  })

  ctx.effect(() => () => {
    disposed = true
    if (view?.cancelAnimationFrame) view.cancelAnimationFrame(rafId)
    else if (typeof cancelAnimationFrame === 'function') cancelAnimationFrame(rafId)
    for (const fn of cleanup) { try { fn() } catch {} }
    cleanup.length = 0
    if (hitTimer) clearTimeout(hitTimer)
    if (toastTimer) clearTimeout(toastTimer)
    clearLocalEffects()
    audio.destroy()
    void lastSnapshotForRefresh
  })
}
