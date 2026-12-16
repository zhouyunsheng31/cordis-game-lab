// 浏览器版渲染插件：只读 game:world 快照 + game:catalog 插件目录，
// 用 Canvas 绘制实体与特效，并更新 HUD / 三选一卡牌 / 结算 / 插件面板。
// 绘制逻辑与 public/client.js 保持同样的通用组件协议（render / hud / choices / plugins / fx）：
// 不认识任何具体插件，新增插件只要往世界状态里加实体 / HUD / 卡牌，这里无需修改即可显示。
//
// 与服务端客户端的不同：不连 WebSocket，直接每帧从浏览器内的 world.snapshot() 取状态；
// 选牌 / 重开 / 动态模组通过 game/control 事件与 loop.reset() 走和服务器版相同的插件路径。

const LOGICAL_W = 960
const LOGICAL_H = 600

const KIND_LABELS = { core: '内核', system: '系统', mod: '模组' }
const RARITY_LABELS = { common: '普通', rare: '稀有', epic: '史诗' }

export const name = 'browser:render'
export const inject = ['game:world', 'game:loop', 'game:catalog']

function polygon(shape, radius) {
  const points = []
  if (shape === 'triangle') {
    for (let i = 0; i < 3; i++) {
      const a = -Math.PI / 2 + i * (Math.PI * 2 / 3)
      points.push([Math.cos(a) * radius * 1.12, Math.sin(a) * radius * 1.12])
    }
  } else if (shape === 'diamond') {
    points.push([0, -radius], [radius * 0.78, 0], [0, radius], [-radius * 0.78, 0])
  } else if (shape === 'square') {
    const s = radius * 0.88
    points.push([-s, -s], [s, -s], [s, s], [-s, s])
  } else if (shape === 'hex') {
    for (let i = 0; i < 6; i++) {
      const a = -Math.PI / 2 + i * Math.PI / 3
      points.push([Math.cos(a) * radius, Math.sin(a) * radius])
    }
  } else if (shape === 'star') {
    for (let i = 0; i < 10; i++) {
      const rr = i % 2 === 0 ? radius * 1.25 : radius * 0.55
      const a = -Math.PI / 2 + i * Math.PI / 5
      points.push([Math.cos(a) * rr, Math.sin(a) * rr])
    }
  }
  return points
}

function easeOut(t) {
  return 1 - Math.pow(1 - t, 2)
}

function layerOf(entity) {
  if (entity.type === 'shield-aura') return 0
  if (entity.type === 'gem') return 1
  if (entity.type === 'bullet') return 2
  if (entity.type === 'player') return 4
  return 3
}

export function apply(ctx, config = {}) {
  const world = ctx.get('game:world')
  const loop = ctx.get('game:loop')
  const catalog = ctx.get('game:catalog')

  const doc = config.document ?? (typeof document !== 'undefined' ? document : null)
  if (!doc) return
  const view = config.window ?? (typeof window !== 'undefined' ? window : null)

  const $ = (id) => doc.getElementById(id)
  const canvas = $('game')
  if (!canvas) return
  const g = canvas.getContext('2d')
  const hudEl = $('hud')
  const pluginListEl = $('plugin-list')
  const pluginCountEl = $('plugin-count')
  const connPill = $('conn-pill')
  const connText = $('conn-text')
  const tickPill = $('tick-pill')
  const choiceOverlay = $('choice-overlay')
  const choiceCardsEl = $('choice-cards')
  const overOverlay = $('over-overlay')
  const waitOverlay = $('wait-overlay')
  const waitText = $('wait-text')
  const restartBtn = $('restart-btn')
  const toggleChaosBtn = $('toggle-chaos-btn')

  const displayEntities = new Map()
  const localFx = []
  let shakeUntil = 0
  let shakeStrength = 0
  let lastFxTick = null

  let hudSig = ''
  const hudCards = new Map()
  let pluginsSig = ''
  let choiceSig = ''
  let chaosActive = null
  let snapshot = null
  let waitHidden = false

  // ============ 背景预渲染 ============

  const bgCanvas = doc.createElement('canvas')
  let bgReady = false

  function buildBackground(dpr) {
    bgCanvas.width = LOGICAL_W * dpr
    bgCanvas.height = LOGICAL_H * dpr
    const b = bgCanvas.getContext('2d')
    b.setTransform(dpr, 0, 0, dpr, 0, 0)

    const bg = b.createLinearGradient(0, 0, 0, LOGICAL_H)
    bg.addColorStop(0, '#080d1c')
    bg.addColorStop(0.55, '#0a1226')
    bg.addColorStop(1, '#060912')
    b.fillStyle = bg
    b.fillRect(0, 0, LOGICAL_W, LOGICAL_H)

    const glow = b.createRadialGradient(LOGICAL_W / 2, LOGICAL_H / 2, 40, LOGICAL_W / 2, LOGICAL_H / 2, 540)
    glow.addColorStop(0, 'rgba(70, 140, 255, 0.14)')
    glow.addColorStop(0.5, 'rgba(70, 140, 255, 0.045)')
    glow.addColorStop(1, 'rgba(0, 0, 0, 0)')
    b.fillStyle = glow
    b.fillRect(0, 0, LOGICAL_W, LOGICAL_H)

    b.strokeStyle = 'rgba(120, 170, 255, 0.055)'
    b.lineWidth = 1
    for (let x = 40; x < LOGICAL_W; x += 40) {
      b.beginPath()
      b.moveTo(x + 0.5, 0)
      b.lineTo(x + 0.5, LOGICAL_H)
      b.stroke()
    }
    for (let y = 40; y < LOGICAL_H; y += 40) {
      b.beginPath()
      b.moveTo(0, y + 0.5)
      b.lineTo(LOGICAL_W, y + 0.5)
      b.stroke()
    }

    let seed = 1337
    const rnd = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0
      return seed / 4294967296
    }
    for (let i = 0; i < 95; i++) {
      const x = rnd() * LOGICAL_W
      const y = rnd() * LOGICAL_H
      const r = rnd() * 1.3 + 0.3
      const a = rnd() * 0.32 + 0.06
      b.fillStyle = `rgba(180, 220, 255, ${a.toFixed(3)})`
      b.beginPath()
      b.arc(x, y, r, 0, Math.PI * 2)
      b.fill()
    }

    b.strokeStyle = 'rgba(75, 225, 255, 0.16)'
    b.lineWidth = 2
    b.strokeRect(11, 11, LOGICAL_W - 22, LOGICAL_H - 22)
    b.strokeStyle = 'rgba(75, 225, 255, 0.62)'
    b.lineWidth = 3
    const inset = 11
    const len = 26
    const corners = [
      [inset, inset, 1, 1],
      [LOGICAL_W - inset, inset, -1, 1],
      [inset, LOGICAL_H - inset, 1, -1],
      [LOGICAL_W - inset, LOGICAL_H - inset, -1, -1],
    ]
    for (const [cx, cy, sx, sy] of corners) {
      b.beginPath()
      b.moveTo(cx + sx * len, cy)
      b.lineTo(cx, cy)
      b.lineTo(cx, cy + sy * len)
      b.stroke()
    }

    const vignette = b.createRadialGradient(LOGICAL_W / 2, LOGICAL_H / 2, LOGICAL_H * 0.35, LOGICAL_W / 2, LOGICAL_H / 2, LOGICAL_H * 0.88)
    vignette.addColorStop(0, 'rgba(0, 0, 0, 0)')
    vignette.addColorStop(1, 'rgba(0, 0, 0, 0.48)')
    b.fillStyle = vignette
    b.fillRect(0, 0, LOGICAL_W, LOGICAL_H)

    bgReady = true
  }

  function resizeCanvas() {
    const dpr = Math.min(2, (view?.devicePixelRatio) || 1)
    canvas.width = LOGICAL_W * dpr
    canvas.height = LOGICAL_H * dpr
    g.setTransform(dpr, 0, 0, dpr, 0, 0)
    buildBackground(dpr)
  }

  // ============ 实体 / 特效绘制（与 public/client.js 同一套通用协议） ============

  function drawEntity(entity, x, y, time) {
    const c = entity.components
    if (!c) return
    const r = c.render
    if (!r) return
    const baseRadius = Number(r.radius ?? 10)
    const opacity = r.opacity === undefined ? 1 : Number(r.opacity)
    const pulse = 1 + Number(r.pulse ?? 0) * Math.sin(time * Number(r.pulseSpeed ?? 3) + (x + y) * 0.015)
    const radius = baseRadius * pulse
    const rotation = Number(r.rotation ?? 0) + Number(r.spin ?? 0) * time
    const color = r.color ?? '#8fd3ff'
    const shape = r.shape ?? 'circle'

    g.save()
    g.globalAlpha = opacity
    g.shadowColor = color
    g.shadowBlur = Number(r.glow ?? 0)
    g.fillStyle = color
    g.strokeStyle = r.stroke ?? color
    g.lineWidth = Number(r.strokeWidth ?? 1.5)

    if (shape === 'ring') {
      g.translate(x, y)
      g.beginPath()
      g.arc(0, 0, radius, 0, Math.PI * 2)
      if (r.dash) {
        g.setLineDash([7, 7])
        g.lineDashOffset = -time * 24
      } else {
        g.setLineDash([])
      }
      g.stroke()
      g.setLineDash([])
    } else if (shape === 'circle' || !['triangle', 'diamond', 'square', 'hex', 'star'].includes(shape)) {
      g.beginPath()
      g.arc(x, y, radius, 0, Math.PI * 2)
      g.fill()
      if (r.stroke) {
        g.shadowBlur = 0
        g.stroke()
      }
      if (r.pointer) {
        const a = Number(r.rotation ?? 0)
        const px = x + Math.cos(a) * radius * 0.58
        const py = y + Math.sin(a) * radius * 0.58
        g.shadowBlur = 8
        g.shadowColor = '#ffffff'
        g.fillStyle = '#ffffff'
        g.beginPath()
        g.arc(px, py, Math.max(2.2, baseRadius * 0.22), 0, Math.PI * 2)
        g.fill()
      }
    } else {
      const points = polygon(shape, radius)
      g.translate(x, y)
      g.rotate(rotation)
      g.beginPath()
      for (let i = 0; i < points.length; i++) {
        const [px, py] = points[i]
        if (i === 0) g.moveTo(px, py)
        else g.lineTo(px, py)
      }
      g.closePath()
      g.fill()
      if (r.stroke) {
        g.shadowBlur = 0
        g.stroke()
      }
    }
    g.restore()

    const health = c.health
    if (health && health.maxHp > 1 && health.hp < health.maxHp) {
      const w = Math.max(24, baseRadius * 2.1)
      const h = 4
      const ratio = Math.max(0, Math.min(1, health.hp / health.maxHp))
      const bx = x - w / 2
      const by = y - baseRadius - 12
      g.save()
      g.globalAlpha = 0.9 * opacity
      g.fillStyle = 'rgba(4, 8, 18, 0.75)'
      g.fillRect(bx - 1, by - 1, w + 2, h + 2)
      g.fillStyle = ratio > 0.5 ? '#7cf7c9' : ratio > 0.25 ? '#ffd166' : '#ff6b81'
      g.fillRect(bx, by, w * ratio, h)
      g.restore()
    }
  }

  function drawFx(now) {
    for (let i = localFx.length - 1; i >= 0; i--) {
      const f = localFx[i]
      const age = now - f.born
      if (age >= f.lifeMs) {
        localFx.splice(i, 1)
        continue
      }
      const t = Math.max(0, age / f.lifeMs)
      const fade = 1 - t
      g.save()
      if (f.kind === 'burst') {
        const count = Math.max(1, Number(f.count ?? 12))
        const reach = Number(f.radius ?? 30) * easeOut(t)
        g.globalAlpha = fade
        g.fillStyle = f.color ?? '#ffffff'
        g.shadowColor = f.color ?? '#ffffff'
        g.shadowBlur = 8
        for (let k = 0; k < count; k++) {
          const a = (k / count) * Math.PI * 2 + (f.seed ?? 0)
          const rr = reach * (0.5 + 0.5 * (((k * 37) % 11) / 10))
          g.beginPath()
          g.arc(f.x + Math.cos(a) * rr, f.y + Math.sin(a) * rr, Math.max(1.2, 3.4 * fade), 0, Math.PI * 2)
          g.fill()
        }
      } else if (f.kind === 'ring') {
        const radius = Number(f.radius ?? 30) * easeOut(t)
        g.globalAlpha = fade
        g.strokeStyle = f.color ?? '#ffffff'
        g.lineWidth = 1 + 3 * fade
        g.shadowColor = f.color ?? '#ffffff'
        g.shadowBlur = 12
        g.beginPath()
        g.arc(f.x, f.y, radius, 0, Math.PI * 2)
        g.stroke()
      } else if (f.kind === 'text') {
        g.globalAlpha = Math.min(1, fade * 1.6)
        g.fillStyle = f.color ?? '#ffffff'
        g.font = '700 15px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace'
        g.textAlign = 'center'
        g.shadowColor = 'rgba(0, 0, 0, 0.85)'
        g.shadowBlur = 4
        g.fillText(String(f.text ?? ''), f.x, Number(f.y ?? 0) - 26 * t)
      } else if (f.kind === 'announce') {
        const alpha = Math.min(1, t * 9, fade * 2.4)
        const scale = 1 + (1 - fade) * 0.08
        g.globalAlpha = Math.max(0, alpha)
        g.translate(LOGICAL_W / 2, 112)
        g.scale(scale, scale)
        g.font = '800 30px ui-sans-serif, system-ui, "PingFang SC", "Noto Sans SC", sans-serif'
        g.textAlign = 'center'
        g.fillStyle = f.color ?? '#ffffff'
        g.shadowColor = f.color ?? '#ffffff'
        g.shadowBlur = 18
        g.fillText(String(f.text ?? ''), 0, 0)
      }
      g.restore()
    }
  }

  function draw(now, dt) {
    if (!bgReady) return
    g.clearRect(0, 0, LOGICAL_W, LOGICAL_H)
    g.drawImage(bgCanvas, 0, 0, LOGICAL_W, LOGICAL_H)

    g.save()
    if (now < shakeUntil) {
      const remain = (shakeUntil - now) / 1000
      const strength = shakeStrength * Math.min(1, remain * 4)
      g.translate(Math.sin(now * 0.09) * strength, Math.cos(now * 0.07) * strength)
    }

    const time = now / 1000
    const factor = 1 - Math.exp(-dt * 16)
    const items = []
    for (const entry of displayEntities.values()) {
      entry.x += (entry.targetX - entry.x) * factor
      entry.y += (entry.targetY - entry.y) * factor
      if (Math.abs(entry.targetX - entry.x) < 0.05) entry.x = entry.targetX
      if (Math.abs(entry.targetY - entry.y) < 0.05) entry.y = entry.targetY
      items.push(entry)
    }
    items.sort((a, b) => layerOf(a.entity) - layerOf(b.entity)
      || (a.entity.id < b.entity.id ? -1 : a.entity.id > b.entity.id ? 1 : 0))
    for (const item of items) drawEntity(item.entity, item.x, item.y, time)

    drawFx(now)
    g.restore()
  }

  // ============ 状态应用与 UI ============

  function applyState(state) {
    const prev = snapshot
    snapshot = state

    if (prev && (state.time < prev.time - 0.01 || (prev.status !== 'playing' && state.status === 'playing'))) {
      displayEntities.clear()
      localFx.length = 0
      shakeUntil = 0
      shakeStrength = 0
      lastFxTick = null
    }

    const seen = new Set()
    for (const entity of state.entities ?? []) {
      const pos = entity.components?.position
      if (!pos) continue
      seen.add(entity.id)
      const existing = displayEntities.get(entity.id)
      if (existing) {
        existing.entity = entity
        existing.targetX = pos.x
        existing.targetY = pos.y
      } else {
        displayEntities.set(entity.id, { entity, x: pos.x, y: pos.y, targetX: pos.x, targetY: pos.y })
      }
    }
    for (const id of [...displayEntities.keys()]) {
      if (!seen.has(id)) displayEntities.delete(id)
    }

    // world 每个 tick 清空 fx；rAF 比 30Hz 快，所以同一个 tick 的 fx 只处理一次
    if (state.tick !== lastFxTick) {
      lastFxTick = state.tick
      for (const f of state.fx ?? []) {
        if (f.kind === 'shake') {
          const lifeMs = Number(f.life ?? 0.3) * 1000
          shakeUntil = Math.max(shakeUntil, performance.now() + lifeMs)
          shakeStrength = Math.max(shakeStrength, Number(f.strength ?? 5))
          continue
        }
        localFx.push({
          ...f,
          born: performance.now(),
          lifeMs: Number(f.life ?? 0.5) * 1000,
          seed: Math.random() * Math.PI * 2,
        })
      }
      if (localFx.length > 90) localFx.splice(0, localFx.length - 90)
    }

    updateHud(state.hud ?? [])
    updatePlugins(state.plugins ?? [])
    updateOverlays(state)

    tickPill.textContent = `#${state.tick ?? 0} · ${Number(state.time ?? 0).toFixed(1)}s`
    if (!waitHidden) {
      waitHidden = true
      waitOverlay?.classList.add('hidden')
    }
    connPill?.classList.remove('connecting', 'offline')
    connPill?.classList.add('online')
    if (connText) connText.textContent = '本地内核 · 运行中'
  }

  function updateHud(items) {
    const sig = JSON.stringify(items)
    if (sig === hudSig) return
    hudSig = sig

    const seen = new Set()
    for (const item of items) {
      seen.add(item.key)
      let refs = hudCards.get(item.key)
      if (!refs) {
        const card = doc.createElement('div')
        card.className = 'hud-card'
        const label = doc.createElement('span')
        label.className = 'hud-label'
        const value = doc.createElement('span')
        value.className = 'hud-value'
        const hint = doc.createElement('span')
        hint.className = 'hud-hint'
        const bar = doc.createElement('div')
        bar.className = 'hud-bar'
        const fill = doc.createElement('div')
        fill.className = 'hud-fill'
        bar.appendChild(fill)
        card.append(label, value, hint, bar)
        refs = { card, label, value, hint, bar, fill, last: {} }
        hudCards.set(item.key, refs)
        hudEl.appendChild(card)
      }
      const color = item.color ?? '#8fd3ff'
      if (refs.last.color !== color) {
        refs.card.style.setProperty('--accent', color)
        refs.last.color = color
      }
      const label = item.label ?? ''
      if (refs.last.label !== label) {
        refs.label.textContent = label
        refs.last.label = label
      }
      const value = String(item.value ?? '')
      if (refs.last.value !== value) {
        refs.value.textContent = value
        refs.last.value = value
      }
      const hint = item.hint ?? ''
      if (refs.last.hint !== hint) {
        refs.hint.textContent = hint
        refs.hint.classList.toggle('visible', !!hint)
        refs.last.hint = hint
      }
      const progress = typeof item.progress === 'number' ? Math.max(0, Math.min(1, item.progress)) : null
      if (refs.last.progress !== progress) {
        refs.bar.classList.toggle('visible', progress !== null)
        if (progress !== null) refs.fill.style.width = `${(progress * 100).toFixed(1)}%`
        refs.last.progress = progress
      }
    }
    for (const [key, refs] of [...hudCards]) {
      if (!seen.has(key)) {
        refs.card.remove()
        hudCards.delete(key)
      }
    }
    for (const item of items) {
      const refs = hudCards.get(item.key)
      if (refs) hudEl.appendChild(refs.card)
    }
  }

  function updatePlugins(plugins) {
    const sig = JSON.stringify(plugins)
    if (sig === pluginsSig) return
    pluginsSig = sig
    pluginCountEl.textContent = String(plugins.length)
    pluginListEl.textContent = ''
    for (const plugin of plugins) {
      const li = doc.createElement('li')
      li.className = `plugin-item kind-${plugin.kind}`
      const top = doc.createElement('div')
      top.className = 'plugin-top'
      const badge = doc.createElement('span')
      badge.className = 'kind-badge'
      badge.textContent = KIND_LABELS[plugin.kind] ?? plugin.kind
      const pluginName = doc.createElement('span')
      pluginName.className = 'plugin-name'
      pluginName.textContent = plugin.name ?? plugin.id
      const id = doc.createElement('code')
      id.className = 'plugin-id'
      id.textContent = plugin.id
      top.append(badge, pluginName, id)
      const desc = doc.createElement('p')
      desc.className = 'plugin-desc'
      desc.textContent = plugin.description ?? ''
      li.append(top, desc)
      pluginListEl.appendChild(li)
    }

    const active = plugins.some(plugin => plugin.id === 'mod-chaos')
    if (toggleChaosBtn && chaosActive !== active) {
      chaosActive = active
      const label = $('toggle-chaos-label')
      const text = active ? '卸载混沌模组（chaos）' : '装载混沌模组（chaos）'
      if (label) label.textContent = text
      else toggleChaosBtn.textContent = text
      toggleChaosBtn.classList.toggle('active', active)
      toggleChaosBtn.dataset.active = active ? 'true' : 'false'
    }
  }

  function updateOverlays(state) {
    const choices = state.choices ?? []
    if (state.status === 'playing' && choices.length) {
      choiceOverlay?.classList.remove('hidden')
      overOverlay?.classList.add('hidden')
      renderChoices(choices)
    } else if (state.status !== 'playing') {
      choiceOverlay?.classList.add('hidden')
      choiceSig = ''
      overOverlay?.classList.remove('hidden')
      const set = (id, text) => { const el = $(id); if (el) el.textContent = text }
      set('over-score', String(state.score ?? 0))
      set('over-best', String(state.bestScore ?? 0))
      set('over-level', `Lv.${state.level ?? 1}`)
      set('over-kills', String(state.kills ?? 0))
      set('over-wave', `第 ${state.wave ?? 1} 波`)
      set('over-time', `${Number(state.time ?? 0).toFixed(1)}s`)
      if (restartBtn) restartBtn.disabled = false
    } else {
      choiceOverlay?.classList.add('hidden')
      choiceSig = ''
      overOverlay?.classList.add('hidden')
    }
  }

  function choose(index) {
    if (!snapshot || snapshot.status !== 'playing') return
    const choices = snapshot.choices ?? []
    if (!Number.isInteger(index) || index < 0 || index >= choices.length) return
    ctx.emit('game/control', { action: 'choose', index })
  }

  function renderChoices(choices) {
    const sig = JSON.stringify(choices)
    if (sig === choiceSig) return
    choiceSig = sig
    choiceCardsEl.textContent = ''
    choices.forEach((choice, index) => {
      const card = doc.createElement('button')
      card.type = 'button'
      card.className = 'choice-card'
      card.style.setProperty('--card', choice.color ?? '#8fd3ff')
      card.style.setProperty('--i', String(index))
      card.addEventListener('click', () => choose(index))

      const head = doc.createElement('div')
      head.className = 'choice-head'
      const icon = doc.createElement('span')
      icon.className = 'choice-icon'
      icon.textContent = choice.icon ?? '✦'
      const key = doc.createElement('span')
      key.className = 'choice-key'
      key.textContent = String(index + 1)
      head.append(icon, key)

      const rarity = doc.createElement('span')
      rarity.className = 'choice-rarity'
      rarity.textContent = RARITY_LABELS[choice.rarity] ?? choice.rarity ?? '普通'

      const nameEl = doc.createElement('strong')
      nameEl.className = 'choice-name'
      nameEl.textContent = choice.name ?? choice.id

      const descEl = doc.createElement('span')
      descEl.className = 'choice-desc'
      descEl.textContent = choice.description ?? ''

      card.append(head, rarity, nameEl, descEl)
      choiceCardsEl.appendChild(card)
    })
  }

  function restart() {
    if (world.status === 'playing') return
    loop.reset()
  }

  function toggleChaos() {
    ctx.emit('game/control', { action: 'toggle-live', id: 'chaos' })
  }

  // ============ 渲染循环 ============

  function frame(now) {
    rafId = (view?.requestAnimationFrame ?? requestAnimationFrame)(frame)
    const dt = Math.min(0.05, Math.max(0, (now - lastFrame) / 1000))
    lastFrame = now
    const state = { ...world.snapshot(), plugins: catalog.list() }
    applyState(state)
    draw(now, dt)
  }

  let rafId = 0
  let lastFrame = performance.now()
  let disposed = false

  function onResize() { resizeCanvas() }

  restartBtn?.addEventListener('click', restart)
  toggleChaosBtn?.addEventListener('click', toggleChaos)
  view?.addEventListener('resize', onResize)
  resizeCanvas()
  if (waitText) waitText.textContent = '正在浏览器内启动 Cordis 内核…'

  ctx.effect(() => catalog.register('browser-render', {
    name: '浏览器渲染器',
    kind: 'system',
    description: '在浏览器内直接读取 game:world 快照：Canvas 绘制实体/特效，HUD、三选一卡牌、结算与插件面板',
  }))

  rafId = (view?.requestAnimationFrame ?? requestAnimationFrame)(frame)

  // 给调试/自动验证用：立即同步读取当前状态并渲染一帧
  ctx.provide('browser:render', {
    get snapshot() { return snapshot },
    refresh() {
      const state = { ...world.snapshot(), plugins: catalog.list() }
      applyState(state)
      draw(performance.now(), 0.016)
      return state
    },
  })

  ctx.effect(() => () => {
    disposed = true
    if (view?.cancelAnimationFrame) view.cancelAnimationFrame(rafId)
    else if (typeof cancelAnimationFrame === 'function') cancelAnimationFrame(rafId)
    restartBtn?.removeEventListener('click', restart)
    toggleChaosBtn?.removeEventListener('click', toggleChaos)
    view?.removeEventListener('resize', onResize)
    displayEntities.clear()
    localFx.length = 0
    void disposed
  })
}
