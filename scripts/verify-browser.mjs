// 浏览器版冒烟验证：用 headless Chromium 打开页面，检查无 JS 报错、Canvas 有绘制、
// 键盘移动、三选一卡牌、动态装卸 chaos、死亡结算与 R 重开。
// 用法：
//   node scripts/verify-browser.mjs                # 起本地静态服务器托管 browser/dist
//   node scripts/verify-browser.mjs <url>          # 直接验证已部署的地址
// 需要 playwright（本地或全局已有即可）：
//   npm i -D playwright && npx playwright install chromium
//   或 PLAYWRIGHT_MODULE=/path/to/playwright/index.mjs node scripts/verify-browser.mjs

import http from 'node:http'
import { readFile, stat } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const distDir = path.resolve(here, '..', 'browser', 'dist')
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
}

async function loadPlaywright() {
  const candidates = []
  if (process.env.PLAYWRIGHT_MODULE) candidates.push(process.env.PLAYWRIGHT_MODULE)
  candidates.push('playwright')
  for (const spec of candidates) {
    try { return await import(spec) } catch {}
  }
  console.error('未找到 playwright 模块。请先安装：npm i -D playwright && npx playwright install chromium')
  console.error('或用 PLAYWRIGHT_MODULE=/path/to/playwright/index.mjs 指定。')
  process.exit(2)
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

const { chromium } = await loadPlaywright()
const browser = await chromium.launch({ headless: true })
const page = await browser.newPage({ viewport: { width: 1360, height: 900 } })
const pageErrors = []
const consoleErrors = []
page.on('pageerror', error => pageErrors.push(String(error)))
page.on('console', message => { if (message.type() === 'error') consoleErrors.push(message.text()) })

const checks = []
function check(name, ok, detail = '') {
  checks.push({ name, ok: !!ok })
  console.log(`${ok ? '✓' : '✗'} ${name}${detail ? ` — ${detail}` : ''}`)
  if (!ok) throw new Error(`验证失败：${name} ${detail}`)
}

try {
  await page.goto(url + '?seed=424242', { waitUntil: 'load' })
  await page.waitForFunction(() => document.documentElement.dataset.arenaReady === 'true', null, { timeout: 20000 })
  await page.waitForTimeout(900)

  const initial = await page.evaluate(() => {
    const a = window.__arena
    const canvas = document.getElementById('game')
    const pixels = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data
    let painted = 0
    const colors = new Set()
    for (let i = 0; i < pixels.length; i += 4 * 97) {
      if (pixels[i + 3] > 0) painted++
      colors.add(`${pixels[i]},${pixels[i + 1]},${pixels[i + 2]}`)
    }
    return {
      ready: !!a?.ready,
      tick: a.world.tick,
      types: [...new Set(a.world.entities().map(e => e.type))],
      hudCards: document.querySelectorAll('#hud .hud-card').length,
      pluginItems: document.querySelectorAll('#plugin-list .plugin-item').length,
      pluginIds: a.catalog.list().map(p => p.id),
      painted,
      distinctColors: colors.size,
      waitHidden: document.getElementById('wait-overlay').classList.contains('hidden'),
    }
  })
  check('页面加载且浏览器内 Cordis 内核就绪', initial.ready && initial.waitHidden, `tick=${initial.tick}`)
  check('世界在自动 tick 并生成实体', initial.tick > 0 && initial.types.includes('player'), `types=${initial.types.join(',')}`)
  check('HUD 与插件面板已渲染', initial.hudCards === 7 && initial.pluginItems >= 20, `hud=${initial.hudCards}, plugins=${initial.pluginItems}`)
  check('同款游戏插件已装载', ['world', 'enemies', 'combat', 'upgrades', 'hud', 'mod-shield', 'live-mods', 'browser-input', 'browser-render'].every(id => initial.pluginIds.includes(id)))
  check('Canvas 已绘制背景与游戏元素', initial.painted > 100 && initial.distinctColors > 50, `painted=${initial.painted}, colors=${initial.distinctColors}`)

  const x0 = await page.evaluate(() => window.__arena.world.findByType('player').components.position.x)
  await page.keyboard.down('d')
  await page.waitForTimeout(450)
  await page.keyboard.up('d')
  const x1 = await page.evaluate(() => window.__arena.world.findByType('player').components.position.x)
  check('WASD 键盘输入驱动玩家移动', x1 > x0 + 20, `x ${x0.toFixed(1)} → ${x1.toFixed(1)}`)

  await page.evaluate(() => window.__arena.world.addXp(window.__arena.world.xpToNext))
  await page.waitForFunction(() => document.querySelectorAll('#choice-cards .choice-card').length === 3, null, { timeout: 4000 })
  const cardNames = await page.evaluate(() => [...document.querySelectorAll('#choice-cards .choice-card .choice-name')].map(el => el.textContent))
  await page.keyboard.press('1')
  await page.waitForFunction(() => window.__arena.world.choices.length === 0 && window.__arena.world.level >= 2, null, { timeout: 3000 })
  check('升级三选一卡牌显示且 1/2/3 可选', cardNames.length === 3, cardNames.join(' / '))

  await page.keyboard.press('m')
  await page.waitForFunction(() => window.__arena.catalog.has('mod-chaos'), null, { timeout: 4000 })
  const chaosOnItems = await page.evaluate(() => document.querySelectorAll('#plugin-list .plugin-item').length)
  await page.click('#toggle-chaos-btn')
  await page.waitForFunction(() => !window.__arena.catalog.has('mod-chaos'), null, { timeout: 4000 })
  check('M / 按钮动态装卸 chaos 模组并更新插件面板', chaosOnItems === initial.pluginItems + 1, `插件数 ${initial.pluginItems} → ${chaosOnItems}`)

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
  await page.keyboard.press('r')
  await page.waitForFunction(() => window.__arena.world.status === 'playing' && window.__arena.world.hp === 100, null, { timeout: 3000 })
  check('死亡结算显示且 R 重开生效', true)

  check('页面无 JS 报错', pageErrors.length === 0 && consoleErrors.length === 0, [...pageErrors, ...consoleErrors].join(' | '))
  console.log(`\n全部 ${checks.length} 项浏览器验证通过：${url}`)
} finally {
  await browser.close().catch(() => {})
  if (staticServer) staticServer.close()
}
