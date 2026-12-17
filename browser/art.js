// 浏览器版程序化美术：星辉庭院竞技场背景 + 精细矢量角色 / 敌人 / 拾取物 / 通用实体绘制。
// 不依赖任何外部图片资源（标题页主视觉 hero.webp 除外，由 index.html 引用）。
// 所有绘制函数只接受位置、尺寸、颜色与动画时间，不认识 Cordis 插件本身。

export const LOGICAL_W = 960
export const LOGICAL_H = 600

export const HERO_PALETTE = {
  outline: '#34180f',
  hair: '#1e4956',
  hairLight: '#2f6a7a',
  hairDark: '#12303a',
  ribbon: '#ff9840',
  ribbonDark: '#a14a0c',
  hoodie: '#ff9a35',
  hoodieLight: '#ffb45a',
  hoodieDark: '#dd6d1a',
  skin: '#ffe4cd',
  skinShade: '#f5bfa3',
  blush: '#ff8f8f',
  ink: '#1b1216',
}

const TAU = Math.PI * 2
const BRAZIERS = [[52, 56], [908, 56], [52, 544], [908, 544]]

// ============ 基础工具 ============

export function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)) }
export function lerp(a, b, t) { return a + (b - a) * t }
export function easeOutCubic(t) { return 1 - Math.pow(1 - clamp(t, 0, 1), 3) }

export function mulberry32(seed) {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) | 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function hashString(value) {
  let h = 2166136261
  const str = String(value ?? '')
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return (h >>> 0) % 10000
}

function parseColor(hex) {
  const str = String(hex ?? '#8fd3ff').trim()
  if (str.startsWith('rgb')) {
    const m = str.match(/rgba?\(([^)]+)\)/)
    if (m) {
      const parts = m[1].split(',').map(v => parseFloat(v))
      return [parts[0] || 0, parts[1] || 0, parts[2] || 0]
    }
  }
  let h = str.replace('#', '')
  if (h.length === 3) h = h.split('').map(c => c + c).join('')
  const n = parseInt(h.slice(0, 6), 16)
  if (!Number.isFinite(n)) return [143, 211, 255]
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

export function rgba(hex, alpha = 1) {
  const [r, g, b] = parseColor(hex)
  return `rgba(${r}, ${g}, ${b}, ${alpha})`
}

export function mixColor(a, b, t) {
  const ca = parseColor(a)
  const cb = parseColor(b)
  const k = clamp(t, 0, 1)
  const r = Math.round(lerp(ca[0], cb[0], k))
  const g = Math.round(lerp(ca[1], cb[1], k))
  const b2 = Math.round(lerp(ca[2], cb[2], k))
  return `rgb(${r}, ${g}, ${b2})`
}

export function flashColor(color, flash) {
  return flash > 0.01 ? mixColor(color, '#ffffff', Math.min(1, flash) * 0.88) : color
}

export function roundRectPath(g, x, y, w, h, r) {
  const radius = Math.min(typeof r === 'number' ? r : 0, Math.abs(w) / 2, Math.abs(h) / 2)
  g.beginPath()
  g.moveTo(x + radius, y)
  g.lineTo(x + w - radius, y)
  g.quadraticCurveTo(x + w, y, x + w, y + radius)
  g.lineTo(x + w, y + h - radius)
  g.quadraticCurveTo(x + w, y + h, x + w - radius, y + h)
  g.lineTo(x + radius, y + h)
  g.quadraticCurveTo(x, y + h, x, y + h - radius)
  g.lineTo(x, y + radius)
  g.quadraticCurveTo(x, y, x + radius, y)
  g.closePath()
}

export function polygonPoints(shape, radius) {
  const points = []
  if (shape === 'triangle') {
    for (let i = 0; i < 3; i++) {
      const a = -Math.PI / 2 + i * (TAU / 3)
      points.push([Math.cos(a) * radius * 1.12, Math.sin(a) * radius * 1.12])
    }
  } else if (shape === 'diamond') {
    points.push([0, -radius * 1.08], [radius * 0.78, 0], [0, radius * 1.08], [-radius * 0.78, 0])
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
      const rr = i % 2 === 0 ? radius * 1.25 : radius * 0.56
      const a = -Math.PI / 2 + i * Math.PI / 5
      points.push([Math.cos(a) * rr, Math.sin(a) * rr])
    }
  }
  return points
}

function tracePath(g, points) {
  g.beginPath()
  for (let i = 0; i < points.length; i++) {
    const [x, y] = points[i]
    if (i === 0) g.moveTo(x, y)
    else g.lineTo(x, y)
  }
  g.closePath()
}

function starPath(g, cx, cy, outer, inner, points, rotation = -Math.PI / 2) {
  g.beginPath()
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outer : inner
    const a = rotation + i * Math.PI / points
    const x = cx + Math.cos(a) * r
    const y = cy + Math.sin(a) * r
    if (i === 0) g.moveTo(x, y)
    else g.lineTo(x, y)
  }
  g.closePath()
}

// 缓存径向光晕贴图：软件渲染 / 手机上比每帧新建渐变快很多
const glowSprites = new Map()
function glowSprite(color) {
  let sprite = glowSprites.get(color)
  if (!sprite && typeof document !== 'undefined') {
    sprite = document.createElement('canvas')
    sprite.width = 64
    sprite.height = 64
    const c = sprite.getContext('2d')
    const grad = c.createRadialGradient(32, 32, 0, 32, 32, 32)
    grad.addColorStop(0, rgba(color, 1))
    grad.addColorStop(0.4, rgba(color, 0.48))
    grad.addColorStop(1, rgba(color, 0))
    c.fillStyle = grad
    c.fillRect(0, 0, 64, 64)
    glowSprites.set(color, sprite)
  }
  return sprite
}

export function drawGlow(g, x, y, radius, color, alpha = 1) {
  const sprite = glowSprite(color)
  if (!sprite) return
  const prev = g.globalAlpha
  g.globalAlpha = prev * alpha
  g.drawImage(sprite, x - radius, y - radius, radius * 2, radius * 2)
  g.globalAlpha = prev
}

function glowCircle(g, x, y, radius, color, alpha = 0.35) {
  const sprite = glowSprite(color)
  if (!sprite) return
  const prev = g.globalAlpha
  g.globalAlpha = prev * alpha
  g.drawImage(sprite, x - radius, y - radius, radius * 2, radius * 2)
  g.globalAlpha = prev
}

// ============ 竞技场背景预渲染 ============

function drawRune(g, index, size, color) {
  g.strokeStyle = color
  g.lineWidth = Math.max(1.4, size * 0.14)
  g.lineCap = 'round'
  g.lineJoin = 'round'
  const s = size
  g.beginPath()
  switch (index % 7) {
    case 0:
      g.moveTo(-s * 0.5, -s); g.lineTo(s * 0.4, 0); g.lineTo(-s * 0.4, s); g.moveTo(s * 0.4, 0); g.lineTo(s * 0.8, -s * 0.7)
      break
    case 1:
      g.moveTo(0, -s); g.lineTo(0, s); g.moveTo(-s * 0.7, -s * 0.4); g.lineTo(s * 0.7, -s * 0.4); g.moveTo(-s * 0.5, s * 0.5); g.lineTo(s * 0.5, s * 0.5)
      break
    case 2:
      g.moveTo(-s * 0.6, s); g.lineTo(0, -s); g.lineTo(s * 0.6, s); g.moveTo(-s * 0.25, s * 0.15); g.lineTo(s * 0.25, s * 0.15)
      break
    case 3:
      g.moveTo(-s * 0.6, -s * 0.8); g.lineTo(s * 0.5, 0); g.lineTo(-s * 0.6, s * 0.8); g.moveTo(s * 0.5, 0); g.lineTo(s * 0.9, 0)
      break
    case 4:
      g.arc(0, 0, s * 0.65, 0, TAU); g.moveTo(0, -s); g.lineTo(0, -s * 0.65); g.moveTo(0, s); g.lineTo(0, s * 0.65)
      break
    case 5:
      g.moveTo(-s * 0.6, -s * 0.8); g.lineTo(s * 0.6, -s * 0.8); g.lineTo(-s * 0.2, 0); g.lineTo(s * 0.5, s * 0.8); g.lineTo(-s * 0.6, s * 0.8)
      break
    default:
      g.moveTo(0, -s); g.lineTo(s * 0.6, -s * 0.2); g.lineTo(0, s * 0.3); g.lineTo(-s * 0.6, -s * 0.2); g.closePath(); g.moveTo(0, s * 0.3); g.lineTo(0, s)
  }
  g.stroke()
}

function drawBrazierBase(g, x, y) {
  g.save()
  g.translate(x, y)
  // pedestal shadow
  g.fillStyle = 'rgba(0,0,0,0.35)'
  g.beginPath(); g.ellipse(0, 14, 20, 7, 0, 0, TAU); g.fill()
  // stone pedestal
  const grad = g.createLinearGradient(0, -6, 0, 16)
  grad.addColorStop(0, '#2b3a63'); grad.addColorStop(1, '#101a33')
  g.fillStyle = grad; g.strokeStyle = 'rgba(150,210,255,0.35)'; g.lineWidth = 1.5
  roundRectPath(g, -14, 2, 28, 14, 5); g.fill(); g.stroke()
  // bowl
  g.fillStyle = '#1a2748'; g.strokeStyle = 'rgba(255,209,102,0.5)'; g.lineWidth = 1.6
  g.beginPath()
  g.moveTo(-13, -4); g.quadraticCurveTo(-10, 6, 0, 6); g.quadraticCurveTo(10, 6, 13, -4); g.closePath()
  g.fill(); g.stroke()
  // ember bed
  glowCircle(g, 0, -4, 26, '#ffb347', 0.35)
  g.fillStyle = '#ffb347'
  g.beginPath(); g.ellipse(0, -4, 9, 3, 0, 0, TAU); g.fill()
  g.restore()
}

export function buildArenaBackground(dpr = 1) {
  const canvas = document.createElement('canvas')
  canvas.width = LOGICAL_W * dpr
  canvas.height = LOGICAL_H * dpr
  const b = canvas.getContext('2d')
  b.setTransform(dpr, 0, 0, dpr, 0, 0)
  const W = LOGICAL_W
  const H = LOGICAL_H
  const cx = W / 2
  const cy = H / 2
  const rnd = mulberry32(90210)

  // —— 外层夜空 ——
  const sky = b.createLinearGradient(0, 0, W, H)
  sky.addColorStop(0, '#070d20')
  sky.addColorStop(0.5, '#0d1734')
  sky.addColorStop(1, '#140c2c')
  b.fillStyle = sky
  b.fillRect(0, 0, W, H)

  for (const [x, y, r, color] of [
    [110, 50, 340, 'rgba(46, 170, 220, 0.22)'],
    [870, 90, 360, 'rgba(150, 90, 255, 0.18)'],
    [480, 580, 420, 'rgba(255, 150, 70, 0.09)'],
  ]) {
    const gl = b.createRadialGradient(x, y, 0, x, y, r)
    gl.addColorStop(0, color)
    gl.addColorStop(1, 'rgba(0,0,0,0)')
    b.fillStyle = gl
    b.fillRect(0, 0, W, H)
  }

  // —— 外框石质边界 ——
  const frameGrad = b.createLinearGradient(0, 0, 0, H)
  frameGrad.addColorStop(0, '#1c2948')
  frameGrad.addColorStop(0.5, '#141f3a')
  frameGrad.addColorStop(1, '#0a1024')
  b.fillStyle = frameGrad
  b.fillRect(0, 0, W, H)

  const FX = 24
  const FY = 24
  const FW = W - 48
  const FH = H - 48
  const FR = 26

  // —— 竞技场地砖（径向扇形石板） ——
  b.save()
  roundRectPath(b, FX, FY, FW, FH, FR)
  b.clip()

  const floor = b.createLinearGradient(0, FY, 0, FY + FH)
  floor.addColorStop(0, '#18294d')
  floor.addColorStop(0.5, '#13203f')
  floor.addColorStop(1, '#0d1731')
  b.fillStyle = floor
  b.fillRect(FX, FY, FW, FH)

  glowCircle(b, cx, cy, 380, '#4bc8e8', 0.12)
  glowCircle(b, 90, 90, 300, '#ffb45a', 0.07)
  glowCircle(b, 870, 520, 300, '#c77dff', 0.08)

  // 外圈 16 块扇形石板
  const SECTORS = 16
  for (let i = 0; i < SECTORS; i++) {
    const a0 = (i / SECTORS) * TAU + 0.035
    const a1 = ((i + 1) / SECTORS) * TAU - 0.035
    const r0 = 188
    const r1 = 660
    b.beginPath()
    b.arc(cx, cy, r1, a0, a1)
    b.arc(cx, cy, r0, a1, a0, true)
    b.closePath()
    const base = i % 2 === 0 ? '140, 205, 255' : '255, 210, 140'
    b.fillStyle = `rgba(${base}, ${(0.03 + rnd() * 0.03).toFixed(3)})`
    b.fill()
    b.strokeStyle = 'rgba(4, 9, 22, 0.5)'
    b.lineWidth = 2.4
    b.stroke()
    // 石板高光边
    b.beginPath()
    b.moveTo(cx + Math.cos(a0 + 0.018) * (r0 + 4), cy + Math.sin(a0 + 0.018) * (r0 + 4))
    b.lineTo(cx + Math.cos(a0 + 0.018) * r1, cy + Math.sin(a0 + 0.018) * r1)
    b.strokeStyle = 'rgba(180, 230, 255, 0.06)'
    b.lineWidth = 1
    b.stroke()
  }

  // 内圈 12 块小石板
  for (let i = 0; i < 12; i++) {
    const a0 = (i / 12) * TAU + 0.05
    const a1 = ((i + 1) / 12) * TAU - 0.05
    b.beginPath()
    b.arc(cx, cy, 186, a0, a1)
    b.arc(cx, cy, 96, a1, a0, true)
    b.closePath()
    b.fillStyle = `rgba(${i % 2 ? '255, 215, 150' : '110, 220, 255'}, ${(0.035 + rnd() * 0.025).toFixed(3)})`
    b.fill()
    b.strokeStyle = 'rgba(4, 9, 22, 0.42)'
    b.lineWidth = 1.8
    b.stroke()
  }

  // 环槽
  const rings = [
    [186, 'rgba(255, 209, 102, 0.30)', 2.6, null],
    [300, 'rgba(110, 220, 255, 0.13)', 1.6, [14, 18]],
    [450, 'rgba(110, 190, 255, 0.09)', 1.4, null],
  ]
  for (const [r, color, lw, dash] of rings) {
    b.save()
    b.beginPath()
    b.arc(cx, cy, r, 0, TAU)
    if (dash) b.setLineDash(dash)
    b.strokeStyle = color
    b.lineWidth = lw
    b.stroke()
    b.restore()
  }

  // 石板裂纹
  for (let i = 0; i < 30; i++) {
    let x = FX + rnd() * FW
    let y = FY + rnd() * FH
    let ang = rnd() * TAU
    b.beginPath()
    b.moveTo(x, y)
    for (let k = 0; k < 3; k++) {
      ang += (rnd() - 0.5) * 1.2
      const len = 5 + rnd() * 15
      x += Math.cos(ang) * len
      y += Math.sin(ang) * len
      b.lineTo(x, y)
    }
    b.strokeStyle = 'rgba(4, 8, 18, 0.34)'
    b.lineWidth = 1.2
    b.stroke()
  }

  // —— 中央星辉法阵 ——
  b.save()
  b.translate(cx, cy)
  const halo = b.createRadialGradient(0, 0, 16, 0, 0, 210)
  halo.addColorStop(0, 'rgba(90, 230, 255, 0.20)')
  halo.addColorStop(0.55, 'rgba(90, 200, 255, 0.06)')
  halo.addColorStop(1, 'rgba(0,0,0,0)')
  b.fillStyle = halo
  b.beginPath(); b.arc(0, 0, 210, 0, TAU); b.fill()

  // 黄金外环与刻度
  b.strokeStyle = 'rgba(255, 209, 102, 0.46)'
  b.lineWidth = 2.6
  b.beginPath(); b.arc(0, 0, 158, 0, TAU); b.stroke()
  b.strokeStyle = 'rgba(255, 225, 160, 0.25)'
  b.lineWidth = 1.2
  b.beginPath(); b.arc(0, 0, 170, 0, TAU); b.stroke()
  for (let i = 0; i < 32; i++) {
    const a = (i / 32) * TAU
    const r0 = i % 4 === 0 ? 158 : 164
    b.beginPath()
    b.moveTo(Math.cos(a) * r0, Math.sin(a) * r0)
    b.lineTo(Math.cos(a) * 170, Math.sin(a) * 170)
    b.strokeStyle = i % 4 === 0 ? 'rgba(255, 220, 150, 0.5)' : 'rgba(255, 220, 150, 0.22)'
    b.lineWidth = i % 4 === 0 ? 2 : 1
    b.stroke()
  }

  // 青色内环
  b.strokeStyle = 'rgba(110, 235, 255, 0.45)'
  b.lineWidth = 2
  b.beginPath(); b.arc(0, 0, 132, 0, TAU); b.stroke()
  b.strokeStyle = 'rgba(110, 235, 255, 0.22)'
  b.lineWidth = 1.2
  b.beginPath(); b.arc(0, 0, 86, 0, TAU); b.stroke()

  // 八角星轨迹
  b.strokeStyle = 'rgba(140, 240, 255, 0.22)'
  b.lineWidth = 1.4
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 4
    b.beginPath()
    b.moveTo(Math.cos(a) * 150, Math.sin(a) * 150)
    b.lineTo(Math.cos(a + Math.PI) * 150, Math.sin(a + Math.PI) * 150)
    b.stroke()
  }
  starPath(b, 0, 0, 154, 64, 8, Math.PI / 8)
  b.strokeStyle = 'rgba(255, 209, 102, 0.16)'
  b.lineWidth = 1.4
  b.stroke()

  // 符文
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * TAU
    b.save()
    b.translate(Math.cos(a) * 145, Math.sin(a) * 145)
    b.rotate(a + Math.PI / 2)
    drawRune(b, i, 10, 'rgba(190, 240, 255, 0.48)')
    b.restore()
  }

  // 中心纹章
  b.save()
  b.rotate(Math.PI / 8)
  starPath(b, 0, 0, 54, 24, 4, 0)
  b.fillStyle = 'rgba(255, 209, 102, 0.10)'
  b.fill()
  b.strokeStyle = 'rgba(255, 225, 150, 0.45)'
  b.lineWidth = 1.8
  b.stroke()
  b.restore()
  b.strokeStyle = 'rgba(110, 235, 255, 0.5)'
  b.lineWidth = 2.2
  b.beginPath(); b.arc(0, 0, 34, 0, TAU); b.stroke()
  b.fillStyle = 'rgba(110, 235, 255, 0.18)'
  b.beginPath(); b.arc(0, 0, 20, 0, TAU); b.fill()
  b.restore()

  // 地面边缘泛光
  b.save()
  roundRectPath(b, FX, FY, FW, FH, FR)
  b.strokeStyle = 'rgba(90, 200, 255, 0.16)'
  b.lineWidth = 14
  b.stroke()
  b.restore()

  // 散落星尘斑点
  for (let i = 0; i < 120; i++) {
    const x = FX + rnd() * FW
    const y = FY + rnd() * FH
    const r = 0.4 + rnd() * 1.1
    b.fillStyle = `rgba(200, 235, 255, ${(0.05 + rnd() * 0.16).toFixed(3)})`
    b.beginPath(); b.arc(x, y, r, 0, TAU); b.fill()
  }

  b.restore() // clip end

  // —— 外框描边与金色角饰 ——
  b.save()
  roundRectPath(b, FX, FY, FW, FH, FR)
  b.strokeStyle = 'rgba(120, 205, 255, 0.28)'
  b.lineWidth = 2.4
  b.stroke()
  roundRectPath(b, FX - 7, FY - 7, FW + 14, FH + 14, FR + 5)
  b.strokeStyle = 'rgba(255, 209, 102, 0.18)'
  b.lineWidth = 1.4
  b.stroke()

  const corners = [
    [FX + 12, FY + 12, 1, 1],
    [FX + FW - 12, FY + 12, -1, 1],
    [FX + 12, FY + FH - 12, 1, -1],
    [FX + FW - 12, FY + FH - 12, -1, -1],
  ]
  for (const [x, y, sx, sy] of corners) {
    b.strokeStyle = 'rgba(255, 209, 102, 0.55)'
    b.lineWidth = 2.6
    b.lineCap = 'round'
    b.beginPath()
    b.moveTo(x + sx * 24, y)
    b.lineTo(x, y)
    b.lineTo(x, y + sy * 24)
    b.stroke()
    b.fillStyle = 'rgba(110, 235, 255, 0.55)'
    b.beginPath()
    b.moveTo(x + sx * 6, y + sy * 2)
    b.lineTo(x + sx * 2, y + sy * 6)
    b.lineTo(x - sx * 2, y + sy * 2)
    b.lineTo(x + sx * 2, y - sy * 2)
    b.closePath()
    b.fill()
  }
  b.restore()

  // 四角火盆底座（火焰在每帧动态绘制）
  for (const [x, y] of BRAZIERS) drawBrazierBase(b, x, y)

  // 暗角
  const vig = b.createRadialGradient(cx, cy, 250, cx, cy, 660)
  vig.addColorStop(0, 'rgba(0,0,0,0)')
  vig.addColorStop(1, 'rgba(0,0,0,0.52)')
  b.fillStyle = vig
  b.fillRect(0, 0, W, H)

  return canvas
}

// 每帧叠加在背景上的动态氛围：法阵旋转、火盆火焰、漂浮光尘、边界能量
export function drawAmbientBackdrop(g, time, strength = 1) {
  const cx = LOGICAL_W / 2
  const cy = LOGICAL_H / 2
  g.save()
  g.globalAlpha = strength

  // 旋转符文环
  g.save()
  g.translate(cx, cy)
  g.strokeStyle = 'rgba(120, 230, 255, 0.14)'
  g.lineWidth = 2
  g.setLineDash([8, 26])
  g.lineDashOffset = -time * 26
  g.beginPath(); g.arc(0, 0, 238, 0, TAU); g.stroke()
  g.strokeStyle = 'rgba(255, 209, 102, 0.11)'
  g.lineWidth = 2.4
  g.setLineDash([4, 30])
  g.lineDashOffset = time * 20
  g.beginPath(); g.arc(0, 0, 204, 0, TAU); g.stroke()
  g.setLineDash([])

  const pulse = 0.5 + 0.5 * Math.sin(time * 1.3)
  g.save()
  g.globalCompositeOperation = 'lighter'
  glowCircle(g, 0, 0, 118, '#6ef0ff', 0.10 + 0.07 * pulse)
  g.restore()
  g.restore()

  // 四角火盆火焰
  for (let i = 0; i < BRAZIERS.length; i++) {
    const [x, y] = BRAZIERS[i]
    const fl = Math.sin(time * 9 + i * 1.7) * 0.5 + Math.sin(time * 13.3 + i) * 0.5
    const flicker = 1 + fl * 0.18
    g.save()
    g.globalCompositeOperation = 'lighter'
    glowCircle(g, x, y - 10, 42 * flicker, '#ff9a3c', 0.34)
    glowCircle(g, x, y - 12, 20 * flicker, '#ffe08a', 0.45)
    g.fillStyle = '#ffb347'
    g.beginPath()
    g.moveTo(x - 8, y - 4)
    g.quadraticCurveTo(x - 10 * flicker, y - 18 * flicker, x + fl * 3, y - 30 * flicker)
    g.quadraticCurveTo(x + 10 * flicker, y - 16 * flicker, x + 8, y - 4)
    g.closePath()
    g.fill()
    g.fillStyle = 'rgba(255, 245, 200, 0.85)'
    g.beginPath()
    g.moveTo(x - 4, y - 4)
    g.quadraticCurveTo(x - 3, y - 14 * flicker, x + fl * 2, y - 20 * flicker)
    g.quadraticCurveTo(x + 5, y - 12 * flicker, x + 4, y - 4)
    g.closePath()
    g.fill()
    g.restore()
  }

  // 漂浮光尘（缓存光晕贴图）
  g.save()
  g.globalCompositeOperation = 'lighter'
  for (let i = 0; i < 26; i++) {
    const bx = (i * 179.5 + 40) % LOGICAL_W
    const by = (i * 113.3 + 25) % LOGICAL_H
    const dx = Math.sin(time * 0.35 + i * 1.3) * 22
    const dy = Math.cos(time * 0.28 + i * 0.7) * 16 - ((time * 6 + i * 13) % 26)
    const twinkle = 0.35 + 0.65 * Math.abs(Math.sin(time * 1.4 + i * 2.1))
    const color = i % 3 === 0 ? '#ffd166' : i % 3 === 1 ? '#6ef0ff' : '#c9a7ff'
    const radius = 5 + (i % 3) * 2
    g.globalAlpha = strength * twinkle * 0.5
    const sprite = glowSprite(color)
    if (sprite) g.drawImage(sprite, bx + dx - radius, by + dy - radius, radius * 2, radius * 2)
  }
  g.restore()

  // 边界能量虚线
  g.globalAlpha = strength * 0.5
  g.strokeStyle = 'rgba(110, 235, 255, 0.32)'
  g.lineWidth = 2
  g.setLineDash([26, 18])
  g.lineDashOffset = -time * 18
  roundRectPath(g, 30, 30, LOGICAL_W - 60, LOGICAL_H - 60, 22)
  g.stroke()
  g.setLineDash([])

  g.restore()
}

// ============ 通用血条 ============

export function drawHealthBar(g, x, y, width, ratio, options = {}) {
  const h = options.height ?? 5
  const k = clamp(ratio, 0, 1)
  g.save()
  roundRectPath(g, x - width / 2, y, width, h, h / 2)
  g.fillStyle = 'rgba(6, 10, 22, 0.84)'
  g.fill()
  g.strokeStyle = options.border ?? 'rgba(255, 255, 255, 0.24)'
  g.lineWidth = 1
  g.stroke()
  if (k > 0) {
    const fillW = Math.max(h - 2, (width - 2) * k)
    const color = options.color ?? (k > 0.5 ? '#7cf7c9' : k > 0.25 ? '#ffd166' : '#ff6b81')
    const grad = g.createLinearGradient(0, y, 0, y + h)
    grad.addColorStop(0, mixColor(color, '#ffffff', 0.45))
    grad.addColorStop(1, color)
    roundRectPath(g, x - width / 2 + 1, y + 1, fillW, h - 2, Math.max(1, (h - 2) / 2))
    g.fillStyle = grad
    g.fill()
  }
  g.restore()
}

// ============ 主角：妍（Q 版助手） ============

export function drawHero(g, x, y, options = {}) {
  const time = options.time ?? 0
  const facing = options.facing ?? -Math.PI / 2
  const moving = !!options.moving
  const opacity = options.opacity ?? 1
  const dashActive = options.dashActive ?? 0
  const lowHp = !!options.lowHp
  const t = time
  const bob = Math.sin(t * (moving ? 11 : 2.6)) * (moving ? 1.8 : 0.9)
  const step = moving ? Math.sin(t * 11) : 0
  const flip = Math.cos(facing) < -0.04 ? -1 : 1
  const lookX = clamp(Math.cos(facing) * flip, -1, 1)
  const lookY = clamp(Math.sin(facing), -1, 1)
  const P = HERO_PALETTE

  g.save()
  g.globalAlpha *= opacity
  g.translate(x, y)
  g.scale(1.18, 1.18)
  g.translate(-x, -y)

  // 影子
  g.fillStyle = 'rgba(0, 0, 0, 0.38)'
  g.beginPath()
  g.ellipse(x, y + 13, 17, 6.5, 0, 0, TAU)
  g.fill()

  // 脚下光环 / 冲刺状态
  g.save()
  g.translate(x, y + 12)
  g.strokeStyle = dashActive > 0 ? 'rgba(124, 247, 201, 0.9)' : 'rgba(255, 209, 102, 0.35)'
  g.lineWidth = dashActive > 0 ? 3 : 1.6
  g.beginPath()
  g.ellipse(0, 0, 20, 7.5, 0, 0, TAU)
  g.stroke()
  if (lowHp) {
    g.strokeStyle = `rgba(255, 90, 110, ${0.4 + 0.3 * Math.sin(t * 8)})`
    g.lineWidth = 2
    g.beginPath()
    g.ellipse(0, 0, 25, 10, 0, 0, TAU)
    g.stroke()
  }
  g.restore()

  // 角色本体（以脚底为 y 原点，向上绘制）
  g.save()
  g.translate(x, y)
  g.scale(flip, 1)
  if (moving) g.rotate(Math.sin(t * 11) * 0.035)

  // 小脚（交替迈步）
  g.fillStyle = '#7c3714'
  g.strokeStyle = P.outline
  g.lineWidth = 2
  for (const side of [-1, 1]) {
    const lift = side === 1 ? step * 2.4 : -step * 2.4
    g.beginPath()
    g.ellipse(side * 6.5, 11 + lift, 5.2, 3.4, 0, 0, TAU)
    g.fill()
    g.stroke()
  }

  const bodyY = -2 + bob

  // 兜帽（在头后）
  g.fillStyle = P.hoodieDark
  g.strokeStyle = P.outline
  g.lineWidth = 2.4
  g.beginPath()
  g.ellipse(0, -15 + bob, 17.5, 15, 0, 0, TAU)
  g.fill()
  g.stroke()

  // 卫衣身体
  const bodyGrad = g.createLinearGradient(0, bodyY - 10, 0, bodyY + 20)
  bodyGrad.addColorStop(0, P.hoodieLight)
  bodyGrad.addColorStop(0.55, P.hoodie)
  bodyGrad.addColorStop(1, P.hoodieDark)
  g.fillStyle = bodyGrad
  g.strokeStyle = P.outline
  g.lineWidth = 2.4
  g.beginPath()
  g.moveTo(-13, bodyY - 4)
  g.quadraticCurveTo(-17, bodyY + 8, -13, bodyY + 17)
  g.quadraticCurveTo(0, bodyY + 22, 13, bodyY + 17)
  g.quadraticCurveTo(17, bodyY + 8, 13, bodyY - 4)
  g.quadraticCurveTo(0, bodyY - 10, -13, bodyY - 4)
  g.closePath()
  g.fill()
  g.stroke()

  // 衣袋
  g.strokeStyle = rgba('#a14a0c', 0.7)
  g.lineWidth = 1.6
  g.beginPath()
  g.moveTo(-6.5, bodyY + 9)
  g.quadraticCurveTo(0, bodyY + 12, 6.5, bodyY + 9)
  g.stroke()

  // 抽绳
  g.strokeStyle = '#fff4e2'
  g.lineWidth = 1.7
  g.lineCap = 'round'
  g.beginPath()
  g.moveTo(-4, bodyY - 3)
  g.lineTo(-4.5, bodyY + 5)
  g.moveTo(4, bodyY - 3)
  g.lineTo(4.5, bodyY + 5)
  g.stroke()
  g.fillStyle = '#fff4e2'
  g.beginPath(); g.arc(-4.5, bodyY + 6, 1.5, 0, TAU); g.fill()
  g.beginPath(); g.arc(4.5, bodyY + 6, 1.5, 0, TAU); g.fill()

  // 胸口小锅徽章
  g.save()
  g.translate(0, bodyY + 3.5)
  g.fillStyle = '#fff0d8'
  g.strokeStyle = '#b65c14'
  g.lineWidth = 1.5
  g.beginPath(); g.arc(0, 0, 4.4, 0, TAU); g.fill(); g.stroke()
  g.fillStyle = '#ff9a35'
  g.strokeStyle = '#7c3c0c'
  g.lineWidth = 1.1
  roundRectPath(g, -2.6, -0.6, 5.2, 2.8, 1.2); g.fill(); g.stroke()
  g.beginPath(); g.moveTo(-2.6, -0.6); g.lineTo(2.6, -0.6); g.stroke()
  g.restore()

  // 左手
  g.fillStyle = P.skin
  g.strokeStyle = P.outline
  g.lineWidth = 2
  const armSwing = moving ? Math.sin(t * 11) * 1.6 : 0
  g.beginPath(); g.arc(-14, bodyY + 5 - armSwing, 4.2, 0, TAU); g.fill(); g.stroke()

  // 浮空能量球（右手侧）
  const orbX = 15 + Math.sin(t * 2.4) * 1.8
  const orbY = bodyY - 4 + Math.cos(t * 2.1) * 1.8
  g.save()
  g.globalCompositeOperation = 'lighter'
  glowCircle(g, orbX, orbY, 15, '#6ef0ff', 0.55 + 0.12 * Math.sin(t * 5))
  g.fillStyle = '#d9fbff'
  g.beginPath(); g.arc(orbX, orbY, 4.2, 0, TAU); g.fill()
  g.restore()
  g.strokeStyle = P.outline
  g.lineWidth = 2
  g.fillStyle = P.skin
  g.beginPath(); g.arc(12.5, bodyY + 1.5, 3.8, 0, TAU); g.fill(); g.stroke()

  // 头部
  const headY = -17 + bob
  g.fillStyle = P.skin
  g.strokeStyle = P.outline
  g.lineWidth = 2.3
  g.beginPath(); g.arc(0, headY, 12.6, 0, TAU); g.fill(); g.stroke()

  // 脸颊腮红
  g.fillStyle = rgba(P.blush, 0.55)
  g.beginPath(); g.ellipse(-7.6 + lookX * 1.2, headY + 4.5, 2.4, 1.5, 0, 0, TAU); g.fill()
  g.beginPath(); g.ellipse(7.6 + lookX * 1.2, headY + 4.5, 2.4, 1.5, 0, 0, TAU); g.fill()

  // 眼睛
  const eyeY = headY + 1.6
  const eyeDX = 4.7
  for (const side of [-1, 1]) {
    const ex = side * eyeDX + lookX * 1.1
    const ey = eyeY + lookY * 0.8
    // 眼白
    g.fillStyle = '#fffaf2'
    g.beginPath(); g.ellipse(ex, ey, 2.9, 3.4, 0, 0, TAU); g.fill()
    // 琥珀虹膜
    const iris = g.createRadialGradient(ex, ey + 0.6, 0.4, ex, ey, 2.8)
    iris.addColorStop(0, '#ffd166')
    iris.addColorStop(0.65, '#d9821e')
    iris.addColorStop(1, '#7c3a0a')
    g.fillStyle = iris
    g.beginPath(); g.ellipse(ex + lookX * 0.5, ey + 0.15, 2.25, 2.75, 0, 0, TAU); g.fill()
    // 瞳孔
    g.fillStyle = '#2a1408'
    g.beginPath(); g.arc(ex + lookX * 0.8, ey + 0.35, 1.1, 0, TAU); g.fill()
    // 高光
    g.fillStyle = '#ffffff'
    g.beginPath(); g.arc(ex - 0.8 + lookX * 0.4, ey - 1.2, 0.9, 0, TAU); g.fill()
    // 睫毛
    g.strokeStyle = '#2a1408'
    g.lineWidth = 1.6
    g.lineCap = 'round'
    g.beginPath()
    g.moveTo(ex - side * 2.5, ey - 2.7)
    g.quadraticCurveTo(ex, ey - 4.1, ex + side * 2.7, ey - 2.4)
    g.stroke()
  }

  // 嘴巴
  g.strokeStyle = '#8b3a2a'
  g.lineWidth = 1.5
  g.lineCap = 'round'
  g.beginPath()
  if (lowHp) {
    g.moveTo(-2, headY + 6.8)
    g.quadraticCurveTo(0, headY + 5.8, 2, headY + 6.8)
  } else {
    g.moveTo(-2.1, headY + 6.2)
    g.quadraticCurveTo(0, headY + 8.2, 2.1, headY + 6.2)
  }
  g.stroke()

  // 头发：主体
  const hairGrad = g.createLinearGradient(0, headY - 18, 0, headY + 4)
  hairGrad.addColorStop(0, P.hairLight)
  hairGrad.addColorStop(1, P.hair)
  g.fillStyle = hairGrad
  g.strokeStyle = P.hairDark
  g.lineWidth = 2
  g.beginPath()
  g.moveTo(-12.8, headY - 1)
  g.quadraticCurveTo(-14, headY - 13, -5, headY - 15.5)
  g.quadraticCurveTo(0, headY - 17, 5, headY - 15.5)
  g.quadraticCurveTo(14, headY - 13, 12.8, headY - 1)
  g.quadraticCurveTo(11.5, headY - 8, 6.5, headY - 8.5)
  g.quadraticCurveTo(5, headY - 5.5, 2.5, headY - 6.5)
  g.quadraticCurveTo(0, headY - 3.5, -2.5, headY - 6.5)
  g.quadraticCurveTo(-5, headY - 5.5, -6.5, headY - 8.5)
  g.quadraticCurveTo(-11.5, headY - 8, -12.8, headY - 1)
  g.closePath()
  g.fill()
  g.stroke()

  // 头发高光
  g.strokeStyle = rgba('#9fe6f2', 0.6)
  g.lineWidth = 2
  g.lineCap = 'round'
  g.beginPath()
  g.moveTo(-7, headY - 11.5)
  g.quadraticCurveTo(-2, headY - 14, 3, headY - 12)
  g.stroke()

  // 两侧鬓发
  g.fillStyle = P.hair
  g.strokeStyle = P.hairDark
  g.lineWidth = 1.8
  for (const side of [-1, 1]) {
    g.beginPath()
    g.moveTo(side * 11.5, headY - 4)
    g.quadraticCurveTo(side * 15.5, headY + 4, side * 13.2, headY + 10)
    g.quadraticCurveTo(side * 11.2, headY + 5, side * 10.2, headY - 1)
    g.closePath()
    g.fill()
    g.stroke()
  }

  // 丸子头 + 橙色蝴蝶结
  for (const side of [-1, 1]) {
    const bx = side * 14.2
    const by = headY - 13.2 + Math.sin(t * 3 + side) * 0.7
    const bunGrad = g.createRadialGradient(bx - 2, by - 2, 1, bx, by, 8)
    bunGrad.addColorStop(0, P.hairLight)
    bunGrad.addColorStop(1, P.hairDark)
    g.fillStyle = bunGrad
    g.strokeStyle = P.hairDark
    g.lineWidth = 2
    g.beginPath(); g.arc(bx, by, 6.8, 0, TAU); g.fill(); g.stroke()
    // 丸子高光旋涡
    g.strokeStyle = rgba('#9fe6f2', 0.5)
    g.lineWidth = 1.4
    g.beginPath(); g.arc(bx, by, 3.8, side > 0 ? -0.4 : 2.7, side > 0 ? 1.8 : 4.9); g.stroke()
    // 蝴蝶结
    const rbx = side * 10.8
    const rby = headY - 8.6
    g.fillStyle = P.ribbon
    g.strokeStyle = P.ribbonDark
    g.lineWidth = 1.5
    g.beginPath()
    g.moveTo(rbx, rby)
    g.quadraticCurveTo(rbx + side * 7, rby - 5, rbx + side * 6.5, rby + 1)
    g.quadraticCurveTo(rbx + side * 5, rby + 4, rbx, rby + 1.5)
    g.closePath(); g.fill(); g.stroke()
    // 丝带尾
    g.beginPath()
    g.moveTo(rbx - side * 1, rby + 1.5)
    g.quadraticCurveTo(rbx - side * 4, rby + 7 + Math.sin(t * 6 + side) * 0.8, rbx - side * 5.5, rby + 11)
    g.lineTo(rbx - side * 2.4, rby + 4)
    g.closePath(); g.fill(); g.stroke()
  }

  // 小锅发卡
  g.save()
  g.translate(6.2, headY - 12.5)
  g.rotate(0.22)
  g.fillStyle = '#ffb04a'
  g.strokeStyle = '#7c3c0c'
  g.lineWidth = 1.2
  roundRectPath(g, -3.4, -1, 6.8, 4, 1.4); g.fill(); g.stroke()
  g.beginPath(); g.moveTo(-4.4, -1); g.lineTo(4.4, -1); g.stroke()
  g.beginPath(); g.arc(0, -2.2, 1.1, 0, TAU); g.fill(); g.stroke()
  g.strokeStyle = 'rgba(255,255,255,0.7)'
  g.lineWidth = 1
  g.beginPath(); g.moveTo(-1.2, -5); g.quadraticCurveTo(0, -6, 1, -5); g.stroke()
  g.restore()

  g.restore() // flip / translate

  // 低血量 / 冲刺能量小光晕（不翻转）
  if (dashActive > 0) {
    g.save()
    g.globalCompositeOperation = 'lighter'
    glowCircle(g, x, y - 4, 34, '#7cf7c9', 0.28)
    g.restore()
  }

  g.restore()
}

// ============ 能量护盾光环 ============

export function drawShieldAura(g, x, y, options = {}) {
  const time = options.time ?? 0
  const radius = options.radius ?? 26
  const opacity = options.opacity ?? 0.85
  g.save()
  g.globalAlpha *= opacity
  g.translate(x, y)
  g.strokeStyle = 'rgba(110, 247, 201, 0.8)'
  g.lineWidth = 2.2
  g.lineCap = 'round'
  g.save()
  g.rotate(time * 0.9)
  for (let i = 0; i < 3; i++) {
    const a = i * TAU / 3
    g.beginPath()
    g.arc(0, 0, radius, a, a + 1.35)
    g.stroke()
  }
  g.restore()
  g.save()
  g.rotate(-time * 1.5)
  g.strokeStyle = 'rgba(190, 255, 236, 0.55)'
  g.lineWidth = 1.4
  g.setLineDash([3, 8])
  g.beginPath(); g.arc(0, 0, radius + 5.5, 0, TAU); g.stroke()
  g.setLineDash([])
  g.fillStyle = 'rgba(190, 255, 236, 0.9)'
  for (let i = 0; i < 6; i++) {
    const a = i * TAU / 6
    const px = Math.cos(a) * (radius + 5.5)
    const py = Math.sin(a) * (radius + 5.5)
    g.beginPath()
    g.moveTo(px, py - 2.2)
    g.lineTo(px + 2.2, py)
    g.lineTo(px, py + 2.2)
    g.lineTo(px - 2.2, py)
    g.closePath()
    g.fill()
  }
  g.restore()
  g.restore()
}

// ============ 敌人精灵 ============

function drawGrunt(g, x, y, o) {
  const r = o.radius
  const flash = o.flash
  const time = o.time
  const wob = Math.sin(time * 6 + o.seed) * 1.4
  const sq = o.hitSquash ?? 0
  const col = flashColor(o.color, flash)
  const stroke = flash > 0.35 ? '#ffffff' : '#521424'
  const lookX = o.lookX ?? 0

  g.save()
  g.translate(x, y + wob * 0.4)
  g.scale(1 + sq, 1 - sq * 0.75)

  // 小角
  g.fillStyle = mixColor('#ffcf66', '#ffffff', flash * 0.8)
  g.strokeStyle = stroke
  g.lineWidth = 1.6
  for (const s of [-1, 1]) {
    g.beginPath()
    g.moveTo(s * r * 0.52, -r * 0.55)
    g.quadraticCurveTo(s * r * 0.98, -r * 1.18, s * r * 0.86, -r * 0.22)
    g.closePath()
    g.fill(); g.stroke()
  }

  // 身体
  const body = g.createLinearGradient(0, -r, 0, r)
  body.addColorStop(0, mixColor(col, '#ffffff', 0.2))
  body.addColorStop(1, mixColor(col, '#2b0714', 0.38))
  g.fillStyle = body
  g.strokeStyle = stroke
  g.lineWidth = 2.4
  g.beginPath()
  g.moveTo(0, -r * 0.98)
  g.quadraticCurveTo(r * 0.88, -r * 0.55, r * 1.0, r * 0.45)
  g.quadraticCurveTo(r * 0.55, r * 1.06, 0, r * 0.86)
  g.quadraticCurveTo(-r * 0.55, r * 1.06, -r * 1.0, r * 0.45)
  g.quadraticCurveTo(-r * 0.88, -r * 0.55, 0, -r * 0.98)
  g.closePath()
  g.fill(); g.stroke()

  // 高光
  g.fillStyle = 'rgba(255, 255, 255, 0.15)'
  g.beginPath()
  g.ellipse(-r * 0.28, -r * 0.12, r * 0.34, r * 0.48, -0.45, 0, TAU)
  g.fill()

  // 眼睛
  g.fillStyle = flash > 0.5 ? '#ffffff' : '#fff6e8'
  g.beginPath(); g.ellipse(-r * 0.36 + lookX * 1.8, -r * 0.14, r * 0.25, r * 0.29, 0.2, 0, TAU); g.fill()
  g.beginPath(); g.ellipse(r * 0.36 + lookX * 1.8, -r * 0.14, r * 0.25, r * 0.29, -0.2, 0, TAU); g.fill()
  g.fillStyle = '#231018'
  g.beginPath(); g.arc(-r * 0.32 + lookX * 2.2, -r * 0.1, r * 0.12, 0, TAU); g.fill()
  g.beginPath(); g.arc(r * 0.32 + lookX * 2.2, -r * 0.1, r * 0.12, 0, TAU); g.fill()
  g.fillStyle = 'rgba(255,255,255,0.85)'
  g.beginPath(); g.arc(-r * 0.38 + lookX * 2.2, -r * 0.18, r * 0.045, 0, TAU); g.fill()
  g.beginPath(); g.arc(r * 0.26 + lookX * 2.2, -r * 0.18, r * 0.045, 0, TAU); g.fill()

  // 怒眉
  g.strokeStyle = '#3a0c18'
  g.lineWidth = Math.max(1.8, r * 0.16)
  g.lineCap = 'round'
  g.beginPath(); g.moveTo(-r * 0.64, -r * 0.48); g.lineTo(-r * 0.14, -r * 0.3); g.stroke()
  g.beginPath(); g.moveTo(r * 0.64, -r * 0.48); g.lineTo(r * 0.14, -r * 0.3); g.stroke()

  // 小嘴与尖牙
  g.fillStyle = '#3a0c18'
  g.beginPath()
  g.moveTo(-r * 0.22, r * 0.36)
  g.quadraticCurveTo(0, r * 0.6, r * 0.22, r * 0.36)
  g.quadraticCurveTo(0, r * 0.45, -r * 0.22, r * 0.36)
  g.fill()
  g.fillStyle = '#fff6e8'
  for (const s of [-1, 1]) {
    g.beginPath()
    g.moveTo(s * r * 0.13, r * 0.39)
    g.lineTo(s * r * 0.06, r * 0.53)
    g.lineTo(0, r * 0.41)
    g.closePath(); g.fill()
  }
  g.restore()
}

function drawRunner(g, x, y, o) {
  const r = o.radius
  const flash = o.flash
  const time = o.time
  const dir = (o.rotation ?? 0) - Math.PI / 2
  const col = flashColor(o.color, flash)
  const sq = o.hitSquash ?? 0

  g.save()
  g.translate(x, y)
  g.rotate(dir)
  g.scale(1 + sq, 1 - sq * 0.6)

  // 尾焰
  g.lineCap = 'round'
  for (let i = 0; i < 3; i++) {
    const off = Math.sin(time * 12 + i * 2.1 + o.seed) * 3
    g.strokeStyle = rgba('#ffcf80', 0.36 - i * 0.09)
    g.lineWidth = Math.max(1.6, r * 0.34 - i * 0.7)
    g.beginPath()
    g.moveTo(-r * 0.55, off * 0.35)
    g.quadraticCurveTo(-r * 1.4, off, -r * (1.9 + i * 0.4), off * 1.5)
    g.stroke()
  }

  // 身体
  const body = g.createLinearGradient(-r, 0, r, 0)
  body.addColorStop(0, mixColor(col, '#7a2d00', 0.32))
  body.addColorStop(1, mixColor(col, '#fff1cf', 0.3))
  g.fillStyle = body
  g.strokeStyle = flash > 0.4 ? '#ffffff' : '#5a2a0a'
  g.lineWidth = 2.2
  g.beginPath()
  g.moveTo(r * 1.28, 0)
  g.quadraticCurveTo(r * 0.45, -r * 0.52, -r * 0.32, -r * 0.72)
  g.lineTo(-r * 0.78, -r * 0.28)
  g.lineTo(-r * 0.36, 0)
  g.lineTo(-r * 0.78, r * 0.28)
  g.lineTo(-r * 0.32, r * 0.72)
  g.quadraticCurveTo(r * 0.45, r * 0.52, r * 1.28, 0)
  g.closePath()
  g.fill(); g.stroke()

  // 头顶绒毛
  g.fillStyle = mixColor(col, '#ffe1a8', 0.45)
  g.strokeStyle = flash > 0.4 ? '#ffffff' : '#5a2a0a'
  g.lineWidth = 1.4
  g.beginPath()
  g.moveTo(-r * 0.05, -r * 0.5)
  g.quadraticCurveTo(r * 0.1, -r * 1.0, r * 0.42, -r * 0.56)
  g.closePath(); g.fill(); g.stroke()

  // 眼睛
  g.fillStyle = '#fffaf0'
  g.beginPath(); g.ellipse(r * 0.5, -r * 0.14, r * 0.24, r * 0.3, 0.15, 0, TAU); g.fill()
  g.fillStyle = '#2a1608'
  g.beginPath(); g.arc(r * 0.58, -r * 0.1, r * 0.12, 0, TAU); g.fill()
  g.fillStyle = '#ffffff'
  g.beginPath(); g.arc(r * 0.54, -r * 0.18, r * 0.05, 0, TAU); g.fill()

  // 眉毛与嘴
  g.strokeStyle = '#5a2608'
  g.lineWidth = Math.max(1.5, r * 0.12)
  g.lineCap = 'round'
  g.beginPath(); g.moveTo(r * 0.24, -r * 0.44); g.lineTo(r * 0.66, -r * 0.3); g.stroke()
  g.beginPath(); g.moveTo(r * 0.62, r * 0.2); g.quadraticCurveTo(r * 0.48, r * 0.32, r * 0.3, r * 0.22); g.stroke()
  g.restore()
}

function drawTank(g, x, y, o) {
  const r = o.radius
  const flash = o.flash
  const time = o.time
  const col = flashColor(o.color, flash)
  const wob = Math.sin(time * 2.6 + o.seed)
  const sq = o.hitSquash ?? 0
  const stroke = flash > 0.35 ? '#ffffff' : '#2a1758'

  g.save()
  g.translate(x, y + wob * 0.8)
  g.scale(1 + sq, 1 - sq * 0.7)

  // 肩甲
  g.fillStyle = mixColor('#6b46c9', '#ffffff', flash * 0.8)
  g.strokeStyle = stroke
  g.lineWidth = 2
  for (const s of [-1, 1]) {
    roundRectPath(g, s * r * 0.86 - r * 0.18, -r * 0.12, r * 0.36, r * 0.62, r * 0.16)
    g.fill(); g.stroke()
  }

  // 六边形主体
  const pts = polygonPoints('hex', r)
  const body = g.createLinearGradient(0, -r, 0, r)
  body.addColorStop(0, mixColor(col, '#ffffff', 0.28))
  body.addColorStop(0.55, col)
  body.addColorStop(1, mixColor(col, '#1a0c3a', 0.42))
  g.fillStyle = body
  g.strokeStyle = stroke
  g.lineWidth = 2.8
  tracePath(g, pts); g.fill(); g.stroke()

  // 内层胸甲
  const inner = polygonPoints('hex', r * 0.62)
  g.fillStyle = mixColor('#8f6be0', '#ffffff', flash * 0.7)
  g.strokeStyle = 'rgba(40, 20, 90, 0.45)'
  g.lineWidth = 1.6
  tracePath(g, inner); g.fill(); g.stroke()

  // 裂纹
  g.strokeStyle = rgba('#ffe08a', 0.55)
  g.lineWidth = 1.3
  g.beginPath()
  g.moveTo(-r * 0.1, -r * 0.55); g.lineTo(r * 0.06, -r * 0.24); g.lineTo(-r * 0.08, -r * 0.05)
  g.moveTo(r * 0.05, -r * 0.24); g.lineTo(r * 0.3, -r * 0.14)
  g.stroke()

  // 眼睛
  g.fillStyle = '#fff6ff'
  roundRectPath(g, -r * 0.44, -r * 0.22, r * 0.3, r * 0.2, r * 0.06); g.fill()
  roundRectPath(g, r * 0.14, -r * 0.22, r * 0.3, r * 0.2, r * 0.06); g.fill()
  g.fillStyle = '#3a1878'
  roundRectPath(g, -r * 0.34, -r * 0.16, r * 0.12, r * 0.14, 2); g.fill()
  roundRectPath(g, r * 0.22, -r * 0.16, r * 0.12, r * 0.14, 2); g.fill()

  // 额头宝石
  g.fillStyle = '#ffd166'
  g.strokeStyle = '#6b4510'
  g.lineWidth = 1.2
  g.beginPath()
  g.moveTo(0, -r * 0.72); g.lineTo(r * 0.14, -r * 0.54); g.lineTo(0, -r * 0.38); g.lineTo(-r * 0.14, -r * 0.54)
  g.closePath(); g.fill(); g.stroke()

  // 嘴部铆钉线
  g.strokeStyle = 'rgba(30, 14, 70, 0.5)'
  g.lineWidth = 1.6
  g.beginPath(); g.moveTo(-r * 0.34, r * 0.42); g.lineTo(r * 0.34, r * 0.42); g.stroke()
  g.restore()
}

function drawBlob(g, x, y, o, tiny) {
  const r = o.radius
  const flash = o.flash
  const time = o.time
  const col = flashColor(o.color, flash)
  const b = Math.sin(time * (tiny ? 8 : 5) + o.seed)
  const wobble = tiny ? 1 : Math.sin(time * 3.2 + o.seed) * 0.06

  g.save()
  g.translate(x, y + (tiny ? 0 : 2))
  g.scale(1 + b * 0.06 + wobble, 1 - b * 0.06 - wobble)

  // 果冻身体
  const body = g.createLinearGradient(0, -r, 0, r)
  body.addColorStop(0, mixColor(col, '#ffffff', 0.35))
  body.addColorStop(0.6, col)
  body.addColorStop(1, mixColor(col, '#0b4a44', 0.3))
  g.fillStyle = body
  g.strokeStyle = flash > 0.35 ? '#ffffff' : '#1c5a50'
  g.lineWidth = tiny ? 1.8 : 2.2
  g.beginPath()
  g.moveTo(-r, r * 0.25)
  g.quadraticCurveTo(-r * 0.95, -r * 0.95, 0, -r * 0.95)
  g.quadraticCurveTo(r * 0.95, -r * 0.95, r, r * 0.25)
  g.quadraticCurveTo(r * 0.8, r * 0.92, r * 0.45, r * 0.62)
  g.quadraticCurveTo(0, r * 1.02, -r * 0.45, r * 0.62)
  g.quadraticCurveTo(-r * 0.8, r * 0.92, -r, r * 0.25)
  g.closePath()
  g.fill(); g.stroke()

  // 高光
  g.fillStyle = 'rgba(255,255,255,0.42)'
  g.beginPath()
  g.ellipse(-r * 0.36, -r * 0.4, r * 0.28, r * 0.16, -0.5, 0, TAU)
  g.fill()

  // 眼睛
  if (tiny) {
    g.fillStyle = '#103830'
    g.beginPath(); g.arc(-r * 0.28, -r * 0.08, r * 0.17, 0, TAU); g.fill()
    g.beginPath(); g.arc(r * 0.28, -r * 0.08, r * 0.17, 0, TAU); g.fill()
  } else {
    g.fillStyle = '#123a34'
    g.beginPath(); g.arc(-r * 0.32, -r * 0.12, r * 0.16, 0, TAU); g.fill()
    g.beginPath(); g.arc(r * 0.32, -r * 0.12, r * 0.16, 0, TAU); g.fill()
    g.fillStyle = 'rgba(255,255,255,0.9)'
    g.beginPath(); g.arc(-r * 0.36, -r * 0.19, r * 0.07, 0, TAU); g.fill()
    g.beginPath(); g.arc(r * 0.28, -r * 0.19, r * 0.07, 0, TAU); g.fill()
    // 腮红
    g.fillStyle = 'rgba(255, 140, 150, 0.5)'
    g.beginPath(); g.ellipse(-r * 0.56, r * 0.16, r * 0.12, r * 0.07, 0, 0, TAU); g.fill()
    g.beginPath(); g.ellipse(r * 0.56, r * 0.16, r * 0.12, r * 0.07, 0, 0, TAU); g.fill()
    // 小嘴
    g.strokeStyle = '#123a34'
    g.lineWidth = 1.5
    g.lineCap = 'round'
    g.beginPath(); g.moveTo(-r * 0.14, r * 0.26); g.quadraticCurveTo(0, r * 0.42, r * 0.14, r * 0.26); g.stroke()
  }
  g.restore()
}

function drawChaos(g, x, y, o) {
  const r = o.radius
  const flash = o.flash
  const time = o.time
  const col = flashColor(o.color, flash)
  const rot = time * 1.2 + o.seed

  g.save()
  g.translate(x, y)

  // 外层旋转星刺
  g.save()
  g.rotate(rot)
  starPath(g, 0, 0, r * 1.36, r * 0.58, 5, 0)
  const body = g.createRadialGradient(0, 0, r * 0.2, 0, 0, r * 1.4)
  body.addColorStop(0, mixColor(col, '#ffffff', 0.35))
  body.addColorStop(0.6, col)
  body.addColorStop(1, mixColor(col, '#2a0b55', 0.45))
  g.fillStyle = body
  g.strokeStyle = flash > 0.35 ? '#ffffff' : '#f0e0ff'
  g.lineWidth = 1.8
  g.fill(); g.stroke()
  g.restore()

  // 内层暗核
  const core = g.createRadialGradient(-r * 0.15, -r * 0.2, 1, 0, 0, r * 0.72)
  core.addColorStop(0, '#5c2a9e')
  core.addColorStop(1, '#1a0b33')
  g.fillStyle = core
  g.strokeStyle = 'rgba(240, 224, 255, 0.7)'
  g.lineWidth = 1.6
  g.beginPath(); g.arc(0, 0, r * 0.68, 0, TAU); g.fill(); g.stroke()

  // 独眼
  const lx = (o.lookX ?? 0) * r * 0.12
  const ly = (o.lookY ?? 0) * r * 0.12
  g.fillStyle = '#fff8ff'
  g.beginPath(); g.ellipse(lx, ly, r * 0.34, r * 0.28, 0, 0, TAU); g.fill()
  g.fillStyle = '#c77dff'
  g.beginPath(); g.arc(lx + (o.lookX ?? 0) * r * 0.08, ly + (o.lookY ?? 0) * r * 0.08, r * 0.16, 0, TAU); g.fill()
  g.fillStyle = '#1a0b33'
  g.beginPath(); g.arc(lx + (o.lookX ?? 0) * r * 0.11, ly + (o.lookY ?? 0) * r * 0.11, r * 0.08, 0, TAU); g.fill()
  g.fillStyle = '#ffffff'
  g.beginPath(); g.arc(lx - r * 0.08, ly - r * 0.08, r * 0.05, 0, TAU); g.fill()

  // 环绕小星
  g.fillStyle = 'rgba(240, 224, 255, 0.8)'
  for (let i = 0; i < 3; i++) {
    const a = -rot * 1.6 + i * TAU / 3
    const px = Math.cos(a) * r * 1.28
    const py = Math.sin(a) * r * 1.28
    g.beginPath(); g.arc(px, py, 1.6, 0, TAU); g.fill()
  }
  g.restore()
}

function drawElite(g, x, y, o) {
  const r = o.radius
  const flash = o.flash
  const time = o.time
  const col = flashColor(o.color, flash)
  const bob = Math.sin(time * 3.4 + o.seed) * 1.6
  const sq = o.hitSquash ?? 0

  g.save()
  g.translate(x, y + bob)
  g.scale(1 + sq, 1 - sq * 0.7)

  // 光环
  g.save()
  g.rotate(time * 1.4)
  g.strokeStyle = 'rgba(255, 209, 102, 0.55)'
  g.lineWidth = 2
  g.setLineDash([5, 7])
  g.beginPath(); g.arc(0, 0, r * 1.42, 0, TAU); g.stroke()
  g.setLineDash([])
  g.restore()

  // 肩甲尖刺
  g.fillStyle = mixColor('#ffb347', '#ffffff', flash * 0.8)
  g.strokeStyle = flash > 0.35 ? '#ffffff' : '#4a0b38'
  g.lineWidth = 1.8
  for (const s of [-1, 1]) {
    g.beginPath()
    g.moveTo(s * r * 0.72, -r * 0.32)
    g.lineTo(s * r * 1.38, -r * 0.72)
    g.lineTo(s * r * 1.02, r * 0.16)
    g.closePath(); g.fill(); g.stroke()
  }

  // 身体
  const pts = polygonPoints('hex', r)
  const body = g.createLinearGradient(0, -r, 0, r)
  body.addColorStop(0, mixColor(col, '#ffffff', 0.32))
  body.addColorStop(0.55, col)
  body.addColorStop(1, mixColor(col, '#4a0b38', 0.42))
  g.fillStyle = body
  g.strokeStyle = flash > 0.35 ? '#ffffff' : '#4a0b38'
  g.lineWidth = 2.6
  tracePath(g, pts); g.fill(); g.stroke()

  // 胸甲
  const inner = polygonPoints('hex', r * 0.58)
  g.fillStyle = 'rgba(255, 240, 250, 0.22)'
  g.strokeStyle = 'rgba(255, 230, 245, 0.45)'
  g.lineWidth = 1.4
  tracePath(g, inner); g.fill(); g.stroke()

  // 眼睛
  g.fillStyle = '#fff7fb'
  g.beginPath(); g.ellipse(-r * 0.3, -r * 0.08, r * 0.2, r * 0.26, 0.25, 0, TAU); g.fill()
  g.beginPath(); g.ellipse(r * 0.3, -r * 0.08, r * 0.2, r * 0.26, -0.25, 0, TAU); g.fill()
  g.fillStyle = '#4a0b38'
  g.beginPath(); g.arc(-r * 0.26, -r * 0.04, r * 0.1, 0, TAU); g.fill()
  g.beginPath(); g.arc(r * 0.26, -r * 0.04, r * 0.1, 0, TAU); g.fill()
  // 怒眉
  g.strokeStyle = '#4a0b38'
  g.lineWidth = 2
  g.lineCap = 'round'
  g.beginPath(); g.moveTo(-r * 0.56, -r * 0.38); g.lineTo(-r * 0.12, -r * 0.24); g.stroke()
  g.beginPath(); g.moveTo(r * 0.56, -r * 0.38); g.lineTo(r * 0.12, -r * 0.24); g.stroke()

  // 金色王冠
  g.fillStyle = mixColor('#ffd166', '#ffffff', flash * 0.7)
  g.strokeStyle = '#7a4a08'
  g.lineWidth = 1.8
  g.beginPath()
  g.moveTo(-r * 0.62, -r * 0.66)
  g.lineTo(-r * 0.7, -r * 1.28)
  g.lineTo(-r * 0.28, -r * 0.98)
  g.lineTo(0, -r * 1.44)
  g.lineTo(r * 0.28, -r * 0.98)
  g.lineTo(r * 0.7, -r * 1.28)
  g.lineTo(r * 0.62, -r * 0.66)
  g.closePath(); g.fill(); g.stroke()
  g.fillStyle = '#ff5d8f'
  g.beginPath(); g.arc(0, -r * 0.9, r * 0.12, 0, TAU); g.fill()
  g.restore()
}

function drawBoss(g, x, y, o) {
  const r = o.radius
  const flash = o.flash
  const time = o.time
  const col = flashColor(o.color, flash)
  const bob = Math.sin(time * 2.4 + o.seed) * 2.2
  const sq = o.hitSquash ?? 0

  g.save()
  g.translate(x, y + bob)

  // 背景火焰光环
  g.save()
  g.globalCompositeOperation = 'lighter'
  glowCircle(g, 0, 0, r * 2.5, '#ff4d7d', 0.22 + 0.05 * Math.sin(time * 3))
  g.restore()

  // 旋转黑环
  g.save()
  g.rotate(time * 0.7)
  g.strokeStyle = 'rgba(255, 120, 160, 0.45)'
  g.lineWidth = 3
  g.setLineDash([10, 12])
  g.beginPath(); g.arc(0, 0, r * 1.55, 0, TAU); g.stroke()
  g.setLineDash([])
  g.strokeStyle = 'rgba(255, 209, 102, 0.35)'
  g.lineWidth = 1.6
  g.beginPath(); g.arc(0, 0, r * 1.78, 0, TAU); g.stroke()
  g.restore()

  g.scale(1 + sq, 1 - sq * 0.65)

  // 大角
  g.fillStyle = mixColor('#3a1238', '#ffffff', flash * 0.7)
  g.strokeStyle = flash > 0.35 ? '#ffffff' : '#1d071c'
  g.lineWidth = 2.4
  for (const s of [-1, 1]) {
    g.beginPath()
    g.moveTo(s * r * 0.5, -r * 0.62)
    g.quadraticCurveTo(s * r * 1.45, -r * 1.0, s * r * 1.12, -r * 1.8)
    g.quadraticCurveTo(s * r * 1.0, -r * 1.15, s * r * 0.28, -r * 0.86)
    g.closePath(); g.fill(); g.stroke()
  }

  // 身体
  const body = g.createRadialGradient(-r * 0.3, -r * 0.35, r * 0.1, 0, 0, r * 1.15)
  body.addColorStop(0, mixColor(col, '#ffffff', 0.34))
  body.addColorStop(0.55, col)
  body.addColorStop(1, mixColor(col, '#2a0518', 0.55))
  g.fillStyle = body
  g.strokeStyle = flash > 0.35 ? '#ffffff' : '#340818'
  g.lineWidth = 3
  g.beginPath()
  g.ellipse(0, 0, r * 0.98, r, 0, 0, TAU)
  g.fill(); g.stroke()

  // 高光
  g.strokeStyle = 'rgba(255, 235, 240, 0.35)'
  g.lineWidth = 3
  g.lineCap = 'round'
  g.beginPath(); g.arc(0, 0, r * 0.78, -2.5, -1.4); g.stroke()

  // 眼睛（三只）
  g.fillStyle = '#fff7e0'
  g.beginPath(); g.ellipse(0, -r * 0.1, r * 0.28, r * 0.34, 0, 0, TAU); g.fill()
  g.beginPath(); g.ellipse(-r * 0.5, -r * 0.16, r * 0.15, r * 0.2, -0.2, 0, TAU); g.fill()
  g.beginPath(); g.ellipse(r * 0.5, -r * 0.16, r * 0.15, r * 0.2, 0.2, 0, TAU); g.fill()
  g.fillStyle = '#4a0a20'
  g.beginPath(); g.ellipse(0, -r * 0.08, r * 0.09, r * 0.26, 0, 0, TAU); g.fill()
  g.beginPath(); g.arc(-r * 0.5, -r * 0.14, r * 0.07, 0, TAU); g.fill()
  g.beginPath(); g.arc(r * 0.5, -r * 0.14, r * 0.07, 0, TAU); g.fill()

  // 锯齿嘴
  g.fillStyle = '#2a0518'
  g.beginPath()
  g.moveTo(-r * 0.42, r * 0.38)
  g.quadraticCurveTo(0, r * 0.64, r * 0.42, r * 0.38)
  g.quadraticCurveTo(0, r * 0.48, -r * 0.42, r * 0.38)
  g.fill()
  g.fillStyle = '#fff3e0'
  for (let i = -2; i <= 2; i++) {
    const tx = i * r * 0.15
    g.beginPath()
    g.moveTo(tx - r * 0.06, r * 0.43 + Math.abs(i) * 0.02 * r)
    g.lineTo(tx, r * 0.56 - Math.abs(i) * 0.03 * r)
    g.lineTo(tx + r * 0.06, r * 0.43 + Math.abs(i) * 0.02 * r)
    g.closePath(); g.fill()
  }

  // 王冠
  g.fillStyle = mixColor('#ffd166', '#ffffff', flash * 0.75)
  g.strokeStyle = '#7a4a08'
  g.lineWidth = 2
  g.beginPath()
  g.moveTo(-r * 0.5, -r * 0.82)
  g.lineTo(-r * 0.58, -r * 1.28)
  g.lineTo(-r * 0.2, -r * 1.06)
  g.lineTo(0, -r * 1.44)
  g.lineTo(r * 0.2, -r * 1.06)
  g.lineTo(r * 0.58, -r * 1.28)
  g.lineTo(r * 0.5, -r * 0.82)
  g.closePath(); g.fill(); g.stroke()
  g.fillStyle = '#ff5d8f'
  g.beginPath(); g.arc(0, -r * 1.04, r * 0.1, 0, TAU); g.fill()

  // 环绕火珠
  g.fillStyle = 'rgba(255, 190, 120, 0.85)'
  for (let i = 0; i < 4; i++) {
    const a = time * 1.5 + i * TAU / 4
    const px = Math.cos(a) * r * 1.5
    const py = Math.sin(a) * r * 1.25
    g.beginPath(); g.arc(px, py, r * 0.08 + Math.sin(time * 6 + i) * 1, 0, TAU); g.fill()
  }

  g.restore()
}

export function drawEnemy(g, x, y, options = {}) {
  const {
    sprite, radius = 12, color = '#ff5d73', stroke = '#ffd6dc', rotation = 0,
    time = 0, flash = 0, hitSquash = 0, health = null, kind = 'enemy', seed = 0,
    lookX = 0, lookY = 0,
  } = options
  const r = radius

  // 落地阴影
  g.save()
  g.fillStyle = 'rgba(0, 0, 0, 0.32)'
  g.beginPath()
  g.ellipse(x, y + r * 0.85, r * 0.95, r * 0.34, 0, 0, TAU)
  g.fill()
  g.restore()

  // 受击白闪柔和外光
  if (flash > 0.02) {
    g.save()
    g.globalCompositeOperation = 'lighter'
    glowCircle(g, x, y, r * (1.9 + flash * 0.5), '#ffffff', 0.34 * flash)
    g.restore()
  }

  const o = { radius: r, color, stroke, rotation, time, flash, hitSquash, seed, lookX, lookY }
  if (sprite === 'grunt') drawGrunt(g, x, y, o)
  else if (sprite === 'runner') drawRunner(g, x, y, o)
  else if (sprite === 'tank') drawTank(g, x, y, o)
  else if (sprite === 'slime') drawBlob(g, x, y, o, false)
  else if (sprite === 'spawnling') drawBlob(g, x, y, o, true)
  else if (sprite === 'chaos') drawChaos(g, x, y, o)
  else if (sprite === 'elite') drawElite(g, x, y, o)
  else if (sprite === 'boss') drawBoss(g, x, y, o)
  else {
    drawGenericEntity(g, x, y, {
      render: {
        shape: options.shape ?? 'circle',
        radius: r, color, stroke,
        glow: options.glow ?? 10, strokeWidth: 2,
        rotation, pointer: false,
      },
    }, time, flash)
  }

  // 血条：普通敌人只在受伤后显示；精英 / 首领始终显示
  if (health && health.maxHp > 1) {
    const damaged = health.hp < health.maxHp
    const champion = kind === 'elite' || kind === 'boss'
    if (damaged || champion) {
      const ratio = clamp(health.hp / health.maxHp, 0, 1)
      const width = kind === 'boss' ? 78 : kind === 'elite' ? 48 : Math.max(26, r * 2.2)
      const height = kind === 'boss' ? 8 : kind === 'elite' ? 6 : 4.5
      const barY = y - r - (kind === 'boss' ? 26 : kind === 'elite' ? 18 : 12)
      if (kind === 'boss') {
        g.save()
        g.font = '700 11px ui-sans-serif, system-ui, "PingFang SC", "Noto Sans SC", sans-serif'
        g.textAlign = 'center'
        g.lineWidth = 3
        g.strokeStyle = 'rgba(8, 6, 16, 0.85)'
        g.strokeText('星蚀领主', x, barY - 5)
        g.fillStyle = '#ffd166'
        g.fillText('星蚀领主', x, barY - 5)
        g.restore()
      }
      drawHealthBar(g, x, barY, width, ratio, {
        height,
        color: kind === 'boss' ? '#ff4d7d' : kind === 'elite' ? '#ff7bd5' : undefined,
        border: champion ? 'rgba(255, 220, 170, 0.55)' : 'rgba(255,255,255,0.24)',
      })
    }
  }
}

// ============ 拾取物 ============

export function drawGem(g, x, y, options = {}) {
  const r = options.radius ?? 8
  const time = options.time ?? 0
  const color = options.color ?? '#ffd166'
  const big = options.big ?? false
  const bob = Math.sin(time * 3 + options.seed) * 2.2
  const sway = Math.sin(time * 2.2 + options.seed) * 0.32

  g.save()
  g.translate(x, y + bob)
  g.save()
  g.globalCompositeOperation = 'lighter'
  glowCircle(g, 0, 0, r * (big ? 3.2 : 2.6), color, 0.5)
  g.restore()

  g.rotate(sway)
  // 菱形主体
  const h = r * 1.32
  const w = r * 0.9
  const body = g.createLinearGradient(-w, -h, w, h)
  body.addColorStop(0, mixColor(color, '#ffffff', 0.7))
  body.addColorStop(0.5, color)
  body.addColorStop(1, mixColor(color, '#5a2a00', 0.35))
  g.fillStyle = body
  g.strokeStyle = 'rgba(255, 250, 230, 0.9)'
  g.lineWidth = 1.4
  g.beginPath()
  g.moveTo(0, -h); g.lineTo(w, 0); g.lineTo(0, h); g.lineTo(-w, 0)
  g.closePath()
  g.fill(); g.stroke()
  // 切面
  g.fillStyle = 'rgba(255, 255, 255, 0.4)'
  g.beginPath()
  g.moveTo(0, -h); g.lineTo(w, 0); g.lineTo(0, 0)
  g.closePath(); g.fill()
  g.strokeStyle = 'rgba(120, 70, 0, 0.35)'
  g.lineWidth = 1
  g.beginPath()
  g.moveTo(0, -h); g.lineTo(0, h)
  g.moveTo(-w, 0); g.lineTo(w, 0)
  g.stroke()
  g.restore()

  // 闪烁十字星
  g.save()
  g.translate(x, y + bob)
  const tw = 0.5 + 0.5 * Math.sin(time * 4 + options.seed * 2)
  g.globalAlpha = 0.35 + tw * 0.5
  g.strokeStyle = '#fffbe8'
  g.lineWidth = 1.4
  g.lineCap = 'round'
  const s = r * 1.55
  const q = r * 0.4
  g.beginPath()
  g.moveTo(0, -s); g.lineTo(0, -q)
  g.moveTo(0, s); g.lineTo(0, q)
  g.moveTo(-s, 0); g.lineTo(-q, 0)
  g.moveTo(s, 0); g.lineTo(q, 0)
  g.stroke()
  g.restore()
}

export function drawHeart(g, x, y, options = {}) {
  const r = options.radius ?? 10
  const time = options.time ?? 0
  const pulse = 1 + Math.sin(time * 4.5 + options.seed) * 0.08 + 0.07
  const bob = Math.sin(time * 3 + options.seed) * 2

  g.save()
  g.translate(x, y + bob)
  g.globalCompositeOperation = 'lighter'
  glowCircle(g, 0, 0, r * 2.6, '#ff6b81', 0.45)
  g.globalCompositeOperation = 'source-over'
  g.scale(pulse, pulse)

  g.fillStyle = '#ff6b81'
  g.strokeStyle = '#ffe3ea'
  g.lineWidth = 1.6
  g.beginPath()
  g.moveTo(0, r * 0.72)
  g.bezierCurveTo(-r * 1.35, -r * 0.1, -r * 0.8, -r * 1.15, 0, -r * 0.38)
  g.bezierCurveTo(r * 0.8, -r * 1.15, r * 1.35, -r * 0.1, 0, r * 0.72)
  g.closePath()
  const grad = g.createLinearGradient(0, -r, 0, r)
  grad.addColorStop(0, '#ff9dab')
  grad.addColorStop(1, '#e83d60')
  g.fillStyle = grad
  g.fill(); g.stroke()
  g.fillStyle = 'rgba(255,255,255,0.55)'
  g.beginPath(); g.ellipse(-r * 0.42, -r * 0.36, r * 0.22, r * 0.14, -0.6, 0, TAU); g.fill()
  g.restore()
}

// ============ 通用组件协议兜底 ============

export function drawGenericEntity(g, x, y, entity, time, flash = 0) {
  const c = entity.components
  if (!c) return
  const r = c.render
  if (!r) return
  const baseRadius = Number(r.radius ?? 10)
  const opacity = r.opacity === undefined ? 1 : Number(r.opacity)
  const pulse = 1 + Number(r.pulse ?? 0) * Math.sin(time * Number(r.pulseSpeed ?? 3) + (x + y) * 0.015)
  const radius = baseRadius * pulse
  const rotation = Number(r.rotation ?? 0) + Number(r.spin ?? 0) * time
  const color = flash > 0.01 ? flashColor(r.color ?? '#8fd3ff', flash) : (r.color ?? '#8fd3ff')
  const shape = r.shape ?? 'circle'

  g.save()
  g.globalAlpha *= opacity
  void color
  g.fillStyle = color
  g.strokeStyle = r.stroke ? (flash > 0.3 ? '#ffffff' : r.stroke) : color
  g.lineWidth = Number(r.strokeWidth ?? 1.5)

  if (shape === 'ring') {
    g.translate(x, y)
    g.beginPath()
    g.arc(0, 0, radius, 0, TAU)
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
    g.arc(x, y, radius, 0, TAU)
    const grad = g.createRadialGradient(x - radius * 0.3, y - radius * 0.35, radius * 0.1, x, y, radius)
    grad.addColorStop(0, mixColor(color, '#ffffff', 0.45))
    grad.addColorStop(1, color)
    g.fillStyle = grad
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
      g.arc(px, py, Math.max(2.2, baseRadius * 0.22), 0, TAU)
      g.fill()
    }
  } else {
    const points = polygonPoints(shape, radius)
    g.translate(x, y)
    g.rotate(rotation)
    tracePath(g, points)
    g.fill()
    if (r.stroke) {
      g.shadowBlur = 0
      g.stroke()
    }
  }
  g.restore()

  // 通用血条
  const health = c.health
  if (health && health.maxHp > 1 && health.hp < health.maxHp) {
    const width = Math.max(24, baseRadius * 2.1)
    const ratio = clamp(health.hp / health.maxHp, 0, 1)
    drawHealthBar(g, x, y - baseRadius - 12, width, ratio, { height: 4 })
  }
}
