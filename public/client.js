// 通用竞技场客户端：
//   - 只做三件事：WebSocket 收世界快照、键盘输入上报、按通用组件渲染；
//   - 不认识任何具体插件：实体按 render 组件（shape / color / radius / glow / health...）画，
//     HUD 按 hud 条目画，升级按 choices 数据画，插件面板按 plugins 列表画；
//   - 因此服务端新增插件只要往世界状态里加实体 / HUD / 升级牌，客户端无需修改即可显示。

const LOGICAL_W = 960
const LOGICAL_H = 600

const KIND_LABELS = { core: '内核', system: '系统', mod: '模组' }
const RARITY_LABELS = { common: '普通', rare: '稀有', epic: '史诗' }

const $ = (id) => document.getElementById(id)
const canvas = $('game')
const ctx = canvas.getContext('2d')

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

let ws = null
let reconnectTimer = null
let snapshot = null
let choosing = false
let lockedChoices = null
let choiceUnlockTimer = null
let restartLocked = false

const displayEntities = new Map()
const localFx = []
let shakeUntil = 0
let shakeStrength = 0

let hudSig = ''
const hudCards = new Map()
let pluginsSig = ''
let choiceSig = ''
let lastKeysSig = ''

// ============ 背景预渲染 ============

const bgCanvas = document.createElement('canvas')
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

  // 竞技场边框 + 四角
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
  const dpr = Math.min(2, window.devicePixelRatio || 1)
  canvas.width = LOGICAL_W * dpr
  canvas.height = LOGICAL_H * dpr
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  buildBackground(dpr)
}

// ============ 实体 / 特效绘制 ============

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

  ctx.save()
  ctx.globalAlpha = opacity
  ctx.shadowColor = color
  ctx.shadowBlur = Number(r.glow ?? 0)
  ctx.fillStyle = color
  ctx.strokeStyle = r.stroke ?? color
  ctx.lineWidth = Number(r.strokeWidth ?? 1.5)

  if (shape === 'ring') {
    ctx.translate(x, y)
    ctx.beginPath()
    ctx.arc(0, 0, radius, 0, Math.PI * 2)
    if (r.dash) {
      ctx.setLineDash([7, 7])
      ctx.lineDashOffset = -time * 24
    } else {
      ctx.setLineDash([])
    }
    ctx.stroke()
    ctx.setLineDash([])
  } else if (shape === 'circle' || !['triangle', 'diamond', 'square', 'hex', 'star'].includes(shape)) {
    ctx.beginPath()
    ctx.arc(x, y, radius, 0, Math.PI * 2)
    ctx.fill()
    if (r.stroke) {
      ctx.shadowBlur = 0
      ctx.stroke()
    }
    if (r.pointer) {
      const a = Number(r.rotation ?? 0)
      const px = x + Math.cos(a) * radius * 0.58
      const py = y + Math.sin(a) * radius * 0.58
      ctx.shadowBlur = 8
      ctx.shadowColor = '#ffffff'
      ctx.fillStyle = '#ffffff'
      ctx.beginPath()
      ctx.arc(px, py, Math.max(2.2, baseRadius * 0.22), 0, Math.PI * 2)
      ctx.fill()
    }
  } else {
    const points = polygon(shape, radius)
    ctx.translate(x, y)
    ctx.rotate(rotation)
    ctx.beginPath()
    for (let i = 0; i < points.length; i++) {
      const [px, py] = points[i]
      if (i === 0) ctx.moveTo(px, py)
      else ctx.lineTo(px, py)
    }
    ctx.closePath()
    ctx.fill()
    if (r.stroke) {
      ctx.shadowBlur = 0
      ctx.stroke()
    }
  }
  ctx.restore()

  const health = c.health
  if (health && health.maxHp > 1 && health.hp < health.maxHp) {
    const w = Math.max(24, baseRadius * 2.1)
    const h = 4
    const ratio = Math.max(0, Math.min(1, health.hp / health.maxHp))
    const bx = x - w / 2
    const by = y - baseRadius - 12
    ctx.save()
    ctx.globalAlpha = 0.9 * opacity
    ctx.fillStyle = 'rgba(4, 8, 18, 0.75)'
    ctx.fillRect(bx - 1, by - 1, w + 2, h + 2)
    ctx.fillStyle = ratio > 0.5 ? '#7cf7c9' : ratio > 0.25 ? '#ffd166' : '#ff6b81'
    ctx.fillRect(bx, by, w * ratio, h)
    ctx.restore()
  }
}

function easeOut(t) {
  return 1 - Math.pow(1 - t, 2)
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
    ctx.save()
    if (f.kind === 'burst') {
      const count = Math.max(1, Number(f.count ?? 12))
      const reach = Number(f.radius ?? 30) * easeOut(t)
      ctx.globalAlpha = fade
      ctx.fillStyle = f.color ?? '#ffffff'
      ctx.shadowColor = f.color ?? '#ffffff'
      ctx.shadowBlur = 8
      for (let k = 0; k < count; k++) {
        const a = (k / count) * Math.PI * 2 + (f.seed ?? 0)
        const rr = reach * (0.5 + 0.5 * (((k * 37) % 11) / 10))
        ctx.beginPath()
        ctx.arc(f.x + Math.cos(a) * rr, f.y + Math.sin(a) * rr, Math.max(1.2, 3.4 * fade), 0, Math.PI * 2)
        ctx.fill()
      }
    } else if (f.kind === 'ring') {
      const radius = Number(f.radius ?? 30) * easeOut(t)
      ctx.globalAlpha = fade
      ctx.strokeStyle = f.color ?? '#ffffff'
      ctx.lineWidth = 1 + 3 * fade
      ctx.shadowColor = f.color ?? '#ffffff'
      ctx.shadowBlur = 12
      ctx.beginPath()
      ctx.arc(f.x, f.y, radius, 0, Math.PI * 2)
      ctx.stroke()
    } else if (f.kind === 'text') {
      ctx.globalAlpha = Math.min(1, fade * 1.6)
      ctx.fillStyle = f.color ?? '#ffffff'
      ctx.font = '700 15px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace'
      ctx.textAlign = 'center'
      ctx.shadowColor = 'rgba(0, 0, 0, 0.85)'
      ctx.shadowBlur = 4
      ctx.fillText(String(f.text ?? ''), f.x, Number(f.y ?? 0) - 26 * t)
    } else if (f.kind === 'announce') {
      const alpha = Math.min(1, t * 9, fade * 2.4)
      const scale = 1 + (1 - fade) * 0.08
      ctx.globalAlpha = Math.max(0, alpha)
      ctx.translate(LOGICAL_W / 2, 112)
      ctx.scale(scale, scale)
      ctx.font = '800 30px ui-sans-serif, system-ui, "PingFang SC", "Noto Sans SC", sans-serif'
      ctx.textAlign = 'center'
      ctx.fillStyle = f.color ?? '#ffffff'
      ctx.shadowColor = f.color ?? '#ffffff'
      ctx.shadowBlur = 18
      ctx.fillText(String(f.text ?? ''), 0, 0)
    }
    ctx.restore()
  }
}

function layerOf(entity) {
  if (entity.type === 'shield-aura') return 0
  if (entity.type === 'gem') return 1
  if (entity.type === 'bullet') return 2
  if (entity.type === 'player') return 4
  return 3
}

let lastFrame = performance.now()

function frame(now) {
  const dt = Math.min(0.05, Math.max(0, (now - lastFrame) / 1000))
  lastFrame = now
  draw(now, dt)
  requestAnimationFrame(frame)
}

function draw(now, dt) {
  if (!bgReady) return
  ctx.clearRect(0, 0, LOGICAL_W, LOGICAL_H)
  ctx.drawImage(bgCanvas, 0, 0, LOGICAL_W, LOGICAL_H)

  ctx.save()
  if (now < shakeUntil) {
    const remain = (shakeUntil - now) / 1000
    const strength = shakeStrength * Math.min(1, remain * 4)
    ctx.translate(Math.sin(now * 0.09) * strength, Math.cos(now * 0.07) * strength)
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
  ctx.restore()
}

// ============ 状态应用与 UI ============

function applyState(state) {
  const prev = snapshot
  snapshot = state

  // 新一局 / reset：时间倒流或从结算回到游戏中，清掉旧局插值实体与特效
  if (prev && (state.time < prev.time - 0.01 || (prev.status !== 'playing' && state.status === 'playing'))) {
    displayEntities.clear()
    localFx.length = 0
    shakeUntil = 0
    shakeStrength = 0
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

  updateHud(state.hud ?? [])
  updatePlugins(state.plugins ?? [])
  updateTick(state)
  updateOverlays(state)

  const choices = state.choices ?? []
  const sig = JSON.stringify({ level: state.level, ids: choices.map(c => c.id) })
  if (choosing && lockedChoices !== null && sig !== lockedChoices) {
    choosing = false
    lockedChoices = null
  }
  if (!choices.length) {
    choosing = false
    lockedChoices = null
  }
  if (state.status === 'playing') restartLocked = false

  waitOverlay.classList.add('hidden')
  setConn('online')
}

function updateTick(state) {
  tickPill.textContent = `#${state.tick ?? 0} · ${Number(state.time ?? 0).toFixed(1)}s`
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
      const card = document.createElement('div')
      card.className = 'hud-card'
      const label = document.createElement('span')
      label.className = 'hud-label'
      const value = document.createElement('span')
      value.className = 'hud-value'
      const hint = document.createElement('span')
      hint.className = 'hud-hint'
      const bar = document.createElement('div')
      bar.className = 'hud-bar'
      const fill = document.createElement('div')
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
    const li = document.createElement('li')
    li.className = `plugin-item kind-${plugin.kind}`
    const top = document.createElement('div')
    top.className = 'plugin-top'
    const badge = document.createElement('span')
    badge.className = 'kind-badge'
    badge.textContent = KIND_LABELS[plugin.kind] ?? plugin.kind
    const name = document.createElement('span')
    name.className = 'plugin-name'
    name.textContent = plugin.name ?? plugin.id
    const id = document.createElement('code')
    id.className = 'plugin-id'
    id.textContent = plugin.id
    top.append(badge, name, id)
    const desc = document.createElement('p')
    desc.className = 'plugin-desc'
    desc.textContent = plugin.description ?? ''
    li.append(top, desc)
    pluginListEl.appendChild(li)
  }
}

function updateOverlays(state) {
  const choices = state.choices ?? []
  if (state.status === 'playing' && choices.length) {
    choiceOverlay.classList.remove('hidden')
    overOverlay.classList.add('hidden')
    renderChoices(choices)
  } else if (state.status !== 'playing') {
    choiceOverlay.classList.add('hidden')
    choiceSig = ''
    overOverlay.classList.remove('hidden')
    $('over-score').textContent = String(state.score ?? 0)
    $('over-best').textContent = String(state.bestScore ?? 0)
    $('over-level').textContent = `Lv.${state.level ?? 1}`
    $('over-kills').textContent = String(state.kills ?? 0)
    $('over-wave').textContent = `第 ${state.wave ?? 1} 波`
    $('over-time').textContent = `${Number(state.time ?? 0).toFixed(1)}s`
    restartBtn.disabled = false
  } else {
    choiceOverlay.classList.add('hidden')
    choiceSig = ''
    overOverlay.classList.add('hidden')
  }
}

function renderChoices(choices) {
  const sig = JSON.stringify(choices)
  if (sig === choiceSig) return
  choiceSig = sig
  choiceCardsEl.textContent = ''
  choices.forEach((choice, index) => {
    const card = document.createElement('button')
    card.type = 'button'
    card.className = 'choice-card'
    card.style.setProperty('--card', choice.color ?? '#8fd3ff')
    card.style.setProperty('--i', String(index))
    card.addEventListener('click', () => choose(index))

    const head = document.createElement('div')
    head.className = 'choice-head'
    const icon = document.createElement('span')
    icon.className = 'choice-icon'
    icon.textContent = choice.icon ?? '✦'
    const key = document.createElement('span')
    key.className = 'choice-key'
    key.textContent = String(index + 1)
    head.append(icon, key)

    const rarity = document.createElement('span')
    rarity.className = 'choice-rarity'
    rarity.textContent = RARITY_LABELS[choice.rarity] ?? choice.rarity ?? '普通'

    const name = document.createElement('strong')
    name.className = 'choice-name'
    name.textContent = choice.name ?? choice.id

    const desc = document.createElement('span')
    desc.className = 'choice-desc'
    desc.textContent = choice.description ?? ''

    card.append(head, rarity, name, desc)
    choiceCardsEl.appendChild(card)
  })
}

function choose(index) {
  if (choosing || !snapshot || snapshot.status !== 'playing') return
  const choices = snapshot.choices ?? []
  if (!Number.isInteger(index) || index < 0 || index >= choices.length) return
  choosing = true
  lockedChoices = JSON.stringify({ level: snapshot.level, ids: choices.map(c => c.id) })
  send({ type: 'choose', index })
  clearTimeout(choiceUnlockTimer)
  choiceUnlockTimer = setTimeout(() => {
    choosing = false
    lockedChoices = null
  }, 2500)
}

function restart() {
  if (restartLocked) return
  restartLocked = true
  restartBtn.disabled = true
  send({ type: 'restart' })
  setTimeout(() => { restartLocked = false; restartBtn.disabled = false }, 700)
}

// ============ WebSocket 连接 ============

function setConn(status) {
  connPill.classList.remove('online', 'connecting', 'offline')
  connPill.classList.add(status)
  connText.textContent = status === 'online' ? '已连接' : status === 'connecting' ? '连接中…' : '已断开'
}

function connect() {
  clearTimeout(reconnectTimer)
  setConn('connecting')
  const proto = location.protocol === 'https:' ? 'wss' : 'ws'
  const socket = new WebSocket(`${proto}://${location.host}/ws`)
  ws = socket

  socket.addEventListener('open', () => {
    if (ws !== socket) return
    setConn('online')
    lastKeysSig = ''
    pushKeys(true)
  })

  socket.addEventListener('message', (event) => {
    if (ws !== socket) return
    let msg
    try { msg = JSON.parse(event.data) } catch { return }
    if (msg?.type === 'state') applyState(msg)
  })

  socket.addEventListener('close', () => {
    if (ws !== socket) return
    setConn('offline')
    waitText.textContent = '与服务器的连接断开，正在重连…'
    waitOverlay.classList.remove('hidden')
    reconnectTimer = setTimeout(connect, 1200)
  })

  socket.addEventListener('error', () => {
    try { socket.close() } catch {}
  })
}

function send(obj) {
  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(obj))
  }
}

// ============ 键盘输入 ============

const heldKeys = new Set()
const MOVEMENT_KEYS = new Set(['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'])

function normalizeKey(event) {
  if (event.code === 'Space' || event.key === ' ') return ' '
  return String(event.key ?? '').toLowerCase()
}

function pushKeys(force = false) {
  const keys = [...heldKeys].sort()
  const sig = keys.join(',')
  if (!force && sig === lastKeysSig) return
  lastKeysSig = sig
  send({ type: 'input', keys })
}

window.addEventListener('keydown', (event) => {
  const key = normalizeKey(event)
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) event.preventDefault()

  if (MOVEMENT_KEYS.has(key)) {
    if (!heldKeys.has(key)) {
      heldKeys.add(key)
      pushKeys()
    }
    return
  }
  if (event.repeat) return

  if (key === '1' || key === '2' || key === '3') {
    choose(Number(key) - 1)
  } else if (key === 'r' || key === 'enter') {
    if (snapshot && snapshot.status !== 'playing') {
      event.preventDefault()
      restart()
    }
  } else if (key === 'm') {
    send({ type: 'toggle-live', id: 'chaos' })
  }
})

window.addEventListener('keyup', (event) => {
  const key = normalizeKey(event)
  if (MOVEMENT_KEYS.has(key) && heldKeys.delete(key)) pushKeys()
})

window.addEventListener('blur', () => {
  if (heldKeys.size) {
    heldKeys.clear()
    pushKeys()
  }
})

document.addEventListener('visibilitychange', () => {
  if (document.hidden && heldKeys.size) {
    heldKeys.clear()
    pushKeys()
  }
})

restartBtn.addEventListener('click', restart)

// ============ 启动 ============

window.addEventListener('resize', resizeCanvas)
resizeCanvas()
requestAnimationFrame(frame)
connect()
