// 浏览器版完整冒烟验证（游戏化界面）：
// 用 headless Chromium 打开页面，走完「标题页 → 开始 → 移动 / 冲刺 → 击杀 → 拾取 → 升级选牌 →
// 暂停 → 实验室抽屉（插件启停 / 动态 chaos）→ 死亡结算 → 重开」全流程，
// 再以手机视口（390×844，触屏）验证虚拟摇杆 / 冲刺按钮 / 卡牌点击与截图。
//
// 用法：
//   node scripts/verify-browser.mjs                 # 起本地静态服务器托管 browser/dist 并截图到 docs/
//   node scripts/verify-browser.mjs <url>           # 直接验证已部署的地址（默认不改写截图）
//   VERIFY_SCREENSHOTS=0 node scripts/verify-browser.mjs <url>
// 环境变量：PLAYWRIGHT_MODULE、CHROME_PATH 可指定 playwright 模块与 Chromium 可执行文件。

import http from 'node:http'
import { readFile, stat, mkdir } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const repoRoot = path.resolve(here, '..')
const distDir = path.join(repoRoot, 'browser', 'dist')
const docsDir = path.join(repoRoot, 'docs')

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
}

async function loadPlaywright() {
  const candidates = []
  if (process.env.PLAYWRIGHT_MODULE) candidates.push(process.env.PLAYWRIGHT_MODULE)
  candidates.push('playwright-core', 'playwright')
  const bundled = '/tmp/pwtest/node_modules/playwright-core/index.mjs'
  if (existsSync(bundled)) candidates.push(bundled)
  for (const spec of candidates) {
    try { return await import(spec) } catch {}
  }
  console.error('未找到 playwright 模块。请先安装，或设置 PLAYWRIGHT_MODULE=/path/to/playwright-core/index.mjs')
  process.exit(2)
}

function findChrome() {
  const candidates = [
    process.env.CHROME_PATH,
    '/root/.cache/ms-playwright/chromium-1259/chrome-linux64/chrome',
  ].filter(Boolean)
  for (const candidate of candidates) {
    if (existsSync(candidate)) return candidate
  }
  return undefined
}

async function startStaticServer(root) {
  const server = http.createServer(async (req, res) => {
    try {
      const urlPath = decodeURIComponent(new URL(req.url, 'http://localhost').pathname)
      let file = path.join(root, urlPath === '/' ? '/index.html' : urlPath)
      if (!file.startsWith(root)) { res.writeHead(403); res.end(); return }
      const info = await stat(file)
      if (info.isDirectory()) file = path.join(file, 'index.html')
      const data = await readFile(file)
      res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] ?? 'application/octet-stream' })
      res.end(data)
    } catch {
      res.writeHead(404)
      res.end('not found')
    }
  })
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  const { port } = server.address()
  return { server, url: `http://127.0.0.1:${port}/` }
}

const argUrl = process.argv[2]
let staticServer = null
let url = argUrl
if (!url) {
  const started = await startStaticServer(distDir)
  staticServer = started.server
  url = started.url
} else if (!url.endsWith('/')) {
  url += '/'
}
const wantScreenshots = process.env.VERIFY_SCREENSHOTS !== '0' && !argUrl
if (wantScreenshots) await mkdir(docsDir, { recursive: true })

const { chromium } = await loadPlaywright()
const browser = await chromium.launch({
  headless: true,
  executablePath: findChrome(),
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--autoplay-policy=no-user-gesture-required'],
})

const checks = []
function check(name, ok, detail = '') {
  checks.push({ name, ok: !!ok })
  console.log(`${ok ? '✓' : '✗'} ${name}${detail ? ` — ${detail}` : ''}`)
  if (!ok) throw new Error(`验证失败：${name} ${detail}`)
}

async function shot(page, filename) {
  if (!wantScreenshots) return
  await page.screenshot({ path: path.join(docsDir, filename) })
  console.log(`  · 截图已保存 docs/${filename}`)
}

const consoleErrors = []
const pageErrors = []
function watchErrors(page, label) {
  page.on('pageerror', error => pageErrors.push(`[${label}] ${error}`))
  page.on('console', message => {
    if (message.type() === 'error') consoleErrors.push(`[${label}] ${message.text()}`)
  })
}

try {
  // ===================== 桌面端：完整流程 =====================
  const desktop = await browser.newContext({ viewport: { width: 1360, height: 900 } })
  const page = await desktop.newPage()
  watchErrors(page, 'desktop')

  await page.goto(url + '?seed=424242', { waitUntil: 'load' })
  await page.waitForFunction(() => document.documentElement.dataset.arenaReady === 'true', null, { timeout: 20000 })
  await page.waitForTimeout(800)

  const initial = await page.evaluate(() => {
    const a = window.__arena
    const canvas = document.getElementById('game')
    const px = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data
    const colors = new Set()
    let painted = 0
    for (let i = 0; i < px.length; i += 4 * 101) {
      if (px[i + 3] > 0) painted++
      colors.add(`${px[i] >> 3},${px[i + 1] >> 3},${px[i + 2] >> 3}`)
    }
    const lab = document.getElementById('lab-drawer')
    const labStyle = getComputedStyle(lab)
    return {
      ready: !!a?.ready,
      tick: a.world.tick,
      time: a.world.time,
      manualPaused: a.world.manualPaused,
      startVisible: !document.getElementById('start-screen').classList.contains('hidden'),
      hudHidden: document.getElementById('hud').classList.contains('hidden'),
      labOpen: lab.classList.contains('open'),
      labVisibility: labStyle.visibility,
      pluginItems: document.querySelectorAll('#plugin-list .plugin-item').length,
      pluginIds: a.catalog.list().map(p => p.id),
      painted,
      colors: colors.size,
      waitHidden: document.getElementById('wait-overlay').classList.contains('hidden'),
      hasHero: !!document.querySelector('.hero-art'),
    }
  })
  check('页面加载，浏览器内 Cordis 内核与标题页就绪', initial.ready && initial.startVisible && initial.waitHidden, `plugins=${initial.pluginIds.length}`)
  check('标题页默认隐藏 HUD 与实验室抽屉', initial.hudHidden && !initial.labOpen && initial.labVisibility === 'hidden', `labVisibility=${initial.labVisibility}`)
  check('菜单期间世界保持暂停（time=0）', initial.manualPaused === true && initial.time === 0, `tick=${initial.tick}`)
  check('同款游戏插件全部装载（含 pause / dash / elites）', ['world', 'enemies', 'elites', 'combat', 'dash', 'pickups', 'upgrades', 'hud', 'pause', 'mod-shield', 'live-mods', 'browser-input', 'browser-render'].every(id => initial.pluginIds.includes(id)), initial.pluginIds.join(','))
  check('标题页 Canvas 有丰富绘制（主视觉 + 法阵）', initial.painted > 100 && initial.colors > 60, `painted=${initial.painted}, colors=${initial.colors}`)
  check('插件列表已渲染在抽屉中（默认关闭）', initial.pluginItems >= 23, `items=${initial.pluginItems}`)
  await shot(page, 'preview-title.png')

  // —— 开始游戏 ——
  await page.click('#start-btn')
  await page.waitForFunction(() => window.__arena.render.started && !window.__arena.world.manualPaused, null, { timeout: 4000 })
  await page.waitForTimeout(500)
  const started = await page.evaluate(() => ({
    startHidden: document.getElementById('start-screen').classList.contains('hidden'),
    hudVisible: !document.getElementById('hud').classList.contains('hidden'),
    menu: window.__arena.browserInput.menu,
    active: window.__arena.world.active,
  }))
  check('点击「开始冒险」进入游戏，HUD 显示、世界恢复运行', started.startHidden && started.hudVisible && !started.menu && started.active)

  // —— 移动 ——
  const x0 = await page.evaluate(() => window.__arena.world.findByType('player').components.position.x)
  await page.keyboard.down('d')
  await page.waitForTimeout(450)
  await page.keyboard.up('d')
  const x1 = await page.evaluate(() => window.__arena.world.findByType('player').components.position.x)
  check('WASD 键盘驱动玩家移动', x1 > x0 + 20, `x ${x0.toFixed(1)} → ${x1.toFixed(1)}`)

  // —— 冲刺 ——
  await page.keyboard.press('Space')
  await page.waitForTimeout(120)
  const dashState = await page.evaluate(() => {
    const p = window.__arena.world.findByType('player')
    return { ...(p.components.dash ?? {}) }
  })
  check('空格触发冲刺并进入冷却', dashState.cooldown > 0 && dashState.max > 0, `cd=${dashState.cooldown?.toFixed(2)} max=${dashState.max}`)

  // —— 击杀（自动射击） ——
  await page.waitForFunction(() => window.__arena.world.kills >= 1, null, { timeout: 15000 })
  const killInfo = await page.evaluate(() => ({
    kills: window.__arena.world.kills,
    score: window.__arena.world.score,
    xp: window.__arena.world.xp,
    gems: window.__arena.world.countByType('gem'),
  }))
  check('自动射击击杀敌人，得分与经验结晶掉落', killInfo.kills >= 1 && killInfo.score > 0 && killInfo.gems >= 1, `kills=${killInfo.kills}, score=${killInfo.score}, gems=${killInfo.gems}`)

  // —— 拾取（把角色移到最近结晶上，验证磁吸拾取链路） ——
  const beforePickup = await page.evaluate(() => window.__arena.world.xp)
  await page.evaluate(() => {
    const w = window.__arena.world
    const player = w.findByType('player')
    const gem = w.findByType('gem')
    if (gem && player) {
      player.components.position.x = gem.components.position.x
      player.components.position.y = gem.components.position.y
    }
  })
  await page.waitForFunction((before) => window.__arena.world.xp > before, beforePickup, { timeout: 3000 })
  check('拾取经验结晶增加经验', true)

  // —— 强制升级 → 三选一卡牌 UI → 键盘选牌 ——
  await page.evaluate(() => window.__arena.world.addXp(window.__arena.world.xpToNext))
  await page.waitForFunction(() => document.querySelectorAll('#choice-cards .choice-card').length === 3, null, { timeout: 4000 })
  await page.waitForTimeout(350)
  const cards = await page.evaluate(() => [...document.querySelectorAll('#choice-cards .choice-card')].map(el => ({
    name: el.querySelector('.choice-name')?.textContent,
    icon: el.querySelector('.choice-icon')?.textContent,
    rarity: el.querySelector('.choice-rarity')?.textContent,
    desc: el.querySelector('.choice-desc')?.textContent,
  })))
  check('升级三选一卡牌 UI（图标 / 名称 / 稀有度 / 描述）', cards.length === 3 && cards.every(c => c.name && c.icon && c.rarity && c.desc), cards.map(c => `${c.rarity}:${c.name}`).join(' / '))
  await shot(page, 'preview-cards.png')
  await page.keyboard.press('1')
  await page.waitForFunction(() => window.__arena.world.choices.length === 0 && window.__arena.world.level >= 2 && document.querySelectorAll('#hud-cards .card-chip').length >= 1, null, { timeout: 3000 })
  const afterChoice = await page.evaluate(() => ({
    level: window.__arena.world.level,
    upgrades: window.__arena.world.findByType('player').components.player.upgrades?.length ?? 0,
    chips: document.querySelectorAll('#hud-cards .card-chip').length,
  }))
  check('选择卡牌生效，HUD 显示已选卡牌小图标', afterChoice.level >= 2 && afterChoice.upgrades >= 1 && afterChoice.chips >= 1, `Lv.${afterChoice.level}, cards=${afterChoice.upgrades}`)

  // —— 暂停 ——
  await page.keyboard.press('p')
  await page.waitForFunction(() => window.__arena.world.manualPaused && !document.getElementById('pause-overlay').classList.contains('hidden'), null, { timeout: 2000 })
  const frozenTime = await page.evaluate(() => window.__arena.world.time)
  await page.waitForTimeout(300)
  const stillFrozen = await page.evaluate(() => window.__arena.world.time)
  check('P 键暂停：暂停遮罩显示且世界时间冻结', Math.abs(stillFrozen - frozenTime) < 0.001)
  await page.keyboard.press('p')
  await page.waitForFunction(() => !window.__arena.world.manualPaused && document.getElementById('pause-overlay').classList.contains('hidden'), null, { timeout: 2000 })
  check('再次按 P 恢复游戏', true)

  // —— 实验室抽屉：开关 + 插件启停 + 动态 chaos ——
  await page.keyboard.press('Tab')
  await page.waitForFunction(() => window.__arena.render.labOpen && document.getElementById('lab-drawer').classList.contains('open'), null, { timeout: 2000 })
  const labInfo = await page.evaluate(() => ({
    items: document.querySelectorAll('#plugin-list .plugin-item').length,
    switches: document.querySelectorAll('#plugin-list .plugin-switch').length,
    count: document.getElementById('plugin-count').textContent,
  }))
  check('Tab 打开实验室抽屉，含插件列表与启停开关', labInfo.items >= 23 && labInfo.switches >= 10, `items=${labInfo.items}, switches=${labInfo.switches}, count=${labInfo.count}`)

  await page.click('.plugin-switch[data-toggle-plugin="mod-shield"]')
  await page.waitForFunction(() => !window.__arena.catalog.has('mod-shield'), null, { timeout: 3000 })
  await page.waitForTimeout(150)
  const shieldOff = await page.evaluate(() => ({
    has: window.__arena.catalog.has('mod-shield'),
    aura: !!window.__arena.world.findByType('shield-aura'),
    itemShown: !!document.querySelector('.plugin-item[data-plugin-id="mod-shield"]'),
  }))
  check('抽屉里停用 mod-shield：插件卸载、护盾实体清理、列表保留开关', !shieldOff.has && !shieldOff.aura && shieldOff.itemShown)
  await page.click('.plugin-switch[data-toggle-plugin="mod-shield"]')
  await page.waitForFunction(() => window.__arena.catalog.has('mod-shield'), null, { timeout: 3000 })
  check('再次点击恢复 mod-shield 插件', true)

  await page.click('#toggle-chaos-btn')
  await page.waitForFunction(() => window.__arena.catalog.has('mod-chaos'), null, { timeout: 4000 })
  await page.waitForTimeout(150)
  const chaosOn = await page.evaluate(() => ({
    has: window.__arena.catalog.has('mod-chaos'),
    label: document.getElementById('toggle-chaos-label')?.textContent,
  }))
  check('动态装载 chaos 模组（live-mods 运行时 import）', chaosOn.has && /卸载/.test(chaosOn.label || ''), chaosOn.label)
  await page.evaluate(() => { const list = document.getElementById('plugin-list'); if (list) list.scrollTop = 0 })
  await shot(page, 'preview-lab.png')
  await page.click('#toggle-chaos-btn')
  await page.waitForFunction(() => !window.__arena.catalog.has('mod-chaos'), null, { timeout: 4000 })
  check('动态卸载 chaos 模组', true)
  await page.keyboard.press('Tab')
  await page.waitForFunction(() => !window.__arena.render.labOpen, null, { timeout: 2000 })
  check('Tab 关闭实验室抽屉', true)

  // —— 死亡结算 ——
  await page.evaluate(() => {
    const a = window.__arena
    const player = a.world.findByType('player')
    for (let i = 0; i < 20 && a.world.status === 'playing'; i++) {
      player.components.player.invuln = 0
      const enemy = a.world.entities().find(e => e.type === 'enemy') || a.world.createEntity('enemy', {
        position: { ...player.components.position },
        enemy: { kind: 'grunt', score: 0, xp: 0, damage: 999 },
      })
      a.ctx.emit('game/player-hit', { playerId: player.id, enemyId: enemy.id, tick: a.world.tick })
    }
  })
  await page.waitForFunction(() => window.__arena.world.status === 'over' && !document.getElementById('over-overlay').classList.contains('hidden'), null, { timeout: 3000 })
  await page.waitForTimeout(450)
  const overInfo = await page.evaluate(() => ({
    score: document.getElementById('over-score').textContent,
    best: document.getElementById('over-best').textContent,
    level: document.getElementById('over-level').textContent,
    kills: document.getElementById('over-kills').textContent,
    wave: document.getElementById('over-wave').textContent,
    time: document.getElementById('over-time').textContent,
    record: document.getElementById('over-record').textContent,
  }))
  check('死亡结算界面显示完整数据（得分 / 最高分 / 等级 / 击杀 / 波次 / 存活时间）',
    Number(overInfo.score) > 0 && overInfo.best !== '' && /Lv\./.test(overInfo.level) && Number(overInfo.kills) >= 1 && /第/.test(overInfo.wave) && /s$/.test(overInfo.time),
    JSON.stringify(overInfo))
  await shot(page, 'preview-death.png')
  await page.click('#restart-btn')
  await page.waitForFunction(() => window.__arena.world.status === 'playing' && window.__arena.world.hp === 100 && window.__arena.world.level === 1 && document.getElementById('over-overlay').classList.contains('hidden'), null, { timeout: 3000 })
  check('点击「再来一局」重开新一局', true)

  // —— 自然游玩到第 2 波（精英出场），顺便抓一张真实战斗截图 ——
  const keys = ['d', 's', 'a', 'w', 'd', 'w', 'a', 's']
  let held = null
  let elapsed = 0
  while (elapsed < 15500) {
    const state = await page.evaluate(() => ({
      status: window.__arena.world.status,
      choices: window.__arena.world.choices.length,
      wave: window.__arena.world.wave,
    }))
    if (state.status !== 'playing') {
      await page.evaluate(() => window.__arena.loop.reset())
      await page.waitForTimeout(200)
      continue
    }
    if (state.choices > 0) {
      if (held) { await page.keyboard.up(held); held = null }
      await page.keyboard.press('1')
      await page.waitForTimeout(150)
      continue
    }
    if (state.wave >= 2 && elapsed >= 15500) break
    const nextKey = keys[Math.floor(elapsed / 700) % keys.length]
    if (held !== nextKey) {
      if (held) await page.keyboard.up(held)
      await page.keyboard.down(nextKey)
      held = nextKey
    }
    await page.waitForTimeout(300)
    elapsed += 300
    if (state.wave >= 2 && elapsed >= 15000) break
  }
  if (held) { await page.keyboard.up(held) }
  if (await page.evaluate(() => window.__arena.world.choices.length > 0)) {
    await page.keyboard.press('1')
    await page.waitForTimeout(250)
  }
  await page.waitForFunction(() => window.__arena.world.choices.length === 0 && window.__arena.world.status === 'playing', null, { timeout: 2000 }).catch(() => {})
  await page.waitForTimeout(400)
  const actionInfo = await page.evaluate(() => ({
    status: window.__arena.world.status,
    kills: window.__arena.world.kills,
    enemies: window.__arena.world.countByType('enemy'),
    bullets: window.__arena.world.countByType('bullet'),
    time: window.__arena.world.time,
    wave: window.__arena.world.wave,
    kinds: [...new Set(window.__arena.world.entities().filter(e => e.type === 'enemy').map(e => e.components.enemy?.kind))],
  }))
  check('战斗进行到第 2 波（精英波次 / 多类型敌人 / 自动选牌）', actionInfo.status === 'playing' && actionInfo.wave >= 2 && actionInfo.enemies >= 1,
    `wave=${actionInfo.wave}, kills=${actionInfo.kills}, enemies=${actionInfo.enemies}, kinds=${actionInfo.kinds.join(',')}, t=${actionInfo.time.toFixed(1)}`)
  await shot(page, 'preview-desktop.png')

  check('桌面端全程无 JS 报错', pageErrors.length === 0 && consoleErrors.length === 0, [...pageErrors, ...consoleErrors].join(' | '))
  await desktop.close()

  // ===================== 手机端：390×844 触屏 =====================
  const mobile = await browser.newContext({
    viewport: { width: 390, height: 844 },
    screen: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
  })
  const mpage = await mobile.newPage()
  watchErrors(mpage, 'mobile')

  await mpage.goto(url + '?seed=778899', { waitUntil: 'load' })
  await mpage.waitForFunction(() => document.documentElement.dataset.arenaReady === 'true', null, { timeout: 20000 })
  await mpage.waitForTimeout(700)
  const mInit = await mpage.evaluate(() => {
    const start = document.getElementById('start-screen')
    const btn = document.getElementById('start-btn').getBoundingClientRect()
    return {
      startVisible: !start.classList.contains('hidden'),
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
      startBtnInView: btn.width > 0 && btn.top >= 0 && btn.bottom <= window.innerHeight + 1,
      touchClass: document.body.classList.contains('touch-enabled'),
    }
  })
  check('手机视口 390×844 标题页无横向溢出，开始按钮在视口内', mInit.startVisible && mInit.scrollWidth <= mInit.innerWidth + 1 && mInit.startBtnInView, `scrollWidth=${mInit.scrollWidth}`)
  await shot(mpage, 'preview-mobile-title.png')

  await mpage.tap('#start-btn')
  await mpage.waitForFunction(() => window.__arena.render.started && !window.__arena.world.manualPaused, null, { timeout: 4000 })
  await mpage.waitForTimeout(400)
  const mStarted = await mpage.evaluate(() => {
    const touch = document.getElementById('touch-controls')
    const joy = document.getElementById('joystick-base').getBoundingClientRect()
    const dash = document.getElementById('dash-btn').getBoundingClientRect()
    return {
      touchDisplay: getComputedStyle(touch).display,
      joyVisible: joy.width > 0 && joy.bottom <= window.innerHeight + 1 && joy.left >= 0,
      dashVisible: dash.width > 0 && dash.right <= window.innerWidth + 1,
      hudVisible: !document.getElementById('hud').classList.contains('hidden'),
    }
  })
  check('手机端开始后显示 HUD 与触屏虚拟摇杆 / 冲刺按钮', mStarted.touchDisplay !== 'none' && mStarted.joyVisible && mStarted.dashVisible && mStarted.hudVisible, `touch=${mStarted.touchDisplay}`)

  const mx0 = await mpage.evaluate(() => window.__arena.world.findByType('player').components.position.x)
  const joyBox = await mpage.locator('#joystick-base').boundingBox()
  const jcx = joyBox.x + joyBox.width / 2
  const jcy = joyBox.y + joyBox.height / 2
  await mpage.mouse.move(jcx, jcy)
  await mpage.mouse.down()
  await mpage.mouse.move(jcx + joyBox.width * 0.34, jcy, { steps: 4 })
  await mpage.waitForTimeout(550)
  const mx1 = await mpage.evaluate(() => window.__arena.world.findByType('player').components.position.x)
  await mpage.mouse.up()
  await mpage.waitForTimeout(120)
  const mKeys = await mpage.evaluate(() => window.__arena.input.keys)
  check('虚拟摇杆拖动驱动玩家向右移动并松手停止', mx1 > mx0 + 20 && mKeys.length === 0, `x ${mx0.toFixed(1)} → ${mx1.toFixed(1)}`)

  await mpage.evaluate(() => {
    const p = window.__arena.world.findByType('player')
    p.components.dash.cooldown = 0
  })
  const dashBox = await mpage.locator('#dash-btn').boundingBox()
  await mpage.touchscreen.tap(dashBox.x + dashBox.width / 2, dashBox.y + dashBox.height / 2)
  await mpage.waitForTimeout(150)
  const mDash = await mpage.evaluate(() => ({ ...(window.__arena.world.findByType('player').components.dash ?? {}) }))
  check('触屏冲刺按钮触发冲刺', mDash.cooldown > 0, `cd=${mDash.cooldown?.toFixed(2)}`)

  // 手机上触发升级并点击卡牌
  await mpage.evaluate(() => window.__arena.world.addXp(window.__arena.world.xpToNext))
  await mpage.waitForFunction(() => document.querySelectorAll('#choice-cards .choice-card').length === 3, null, { timeout: 4000 })
  await mpage.waitForTimeout(300)
  const mCardsFit = await mpage.evaluate(() => {
    const cards = [...document.querySelectorAll('#choice-cards .choice-card')]
    return cards.every(el => {
      const r = el.getBoundingClientRect()
      return r.width > 100 && r.left >= 0 && r.right <= window.innerWidth + 1 && r.top >= 0 && r.bottom <= window.innerHeight + 1
    })
  })
  check('手机端三选一卡牌完整显示在视口内', mCardsFit)
  await mpage.locator('#choice-cards .choice-card').first().tap()
  await mpage.waitForFunction(() => window.__arena.world.choices.length === 0 && window.__arena.world.level >= 2, null, { timeout: 3000 })
  check('手机端点按卡牌完成升级选择', true)

  // 跑几秒抓一张手机战斗图
  await mpage.waitForTimeout(2600)
  const mAction = await mpage.evaluate(() => {
    const a = window.__arena
    return {
      status: a.world.status,
      time: a.world.time,
      enemies: a.world.countByType('enemy'),
      kills: a.world.kills,
      touchDisplay: getComputedStyle(document.getElementById('touch-controls')).display,
    }
  })
  if (mAction.status !== 'playing') {
    await mpage.evaluate(() => window.__arena.loop.reset())
    await mpage.waitForTimeout(1200)
  }
  await shot(mpage, 'preview-mobile.png')
  check('手机端战斗画面与触屏控件同屏显示', mAction.touchDisplay !== 'none' && mAction.time > 1, `t=${mAction.time.toFixed(1)}, enemies=${mAction.enemies}, kills=${mAction.kills}`)

  check('手机端全程无 JS 报错', pageErrors.length === 0 && consoleErrors.length === 0, [...pageErrors, ...consoleErrors].join(' | '))
  await mobile.close()

  console.log(`\n全部 ${checks.length} 项浏览器验证通过：${url}`)
} finally {
  await browser.close().catch(() => {})
  if (staticServer) staticServer.close()
}
