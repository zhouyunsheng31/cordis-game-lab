import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, readFile, stat, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { bootArena, MANIFEST } from '../browser/engine.js'
import * as BrowserInput from '../browser/input.js'
import { buildBrowser } from '../scripts/build-browser.mjs'
import { bootGame } from './helpers.js'

const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms))

async function waitFor(predicate, timeout = 1500) {
  const start = Date.now()
  while (Date.now() - start < timeout) {
    if (await predicate()) return true
    await sleep(15)
  }
  return false
}

test('浏览器版引擎：与 cordis.yml 同款插件清单，确定性行为与服务端版逐帧一致', async (t) => {
  // cordis.yml 里的参数：enemies/player 等与服务端版默认值略有不同，这里显式对齐后再比较
  const server = await bootGame({
    seed: 20261216,
    autoStart: false,
    mods: ['double-enemies', 'shield', 'overdrive', 'multishot'],
    enemies: { baseInterval: 1.3, maxEnemies: 16, baseSpeed: 64, waveDuration: 14 },
    player: { speed: 235 },
  })
  const browser = await bootArena({ seed: 20261216, autoStart: false })
  t.after(async () => {
    await server.dispose()
    await browser.dispose()
  })

  // 清单：cordis.yml 的游戏内核 + 系统 + 4 个静态 mod + live-mods + timer
  const manifestIds = MANIFEST.map(entry => entry.id)
  for (const id of [
    'timer', 'world', 'catalog', 'loop', 'input', 'player', 'enemies', 'ai', 'collision',
    'combat', 'pickups', 'progression', 'upgrades', 'lives', 'hud',
    'mod-double-enemies', 'mod-shield', 'mod-multishot', 'mod-overdrive', 'live-mods',
  ]) {
    assert.ok(manifestIds.includes(id), `清单应包含 ${id}`)
  }
  // 浏览器版不装载依赖 server 的 net / status
  assert.ok(!manifestIds.includes('net') && !manifestIds.includes('status'))
  const catalogIds = browser.catalog.list().map(plugin => plugin.id)
  for (const id of ['world', 'loop', 'player', 'enemies', 'combat', 'upgrades', 'hud', 'mod-shield', 'live-mods']) {
    assert.ok(catalogIds.includes(id), `浏览器版插件目录应包含 ${id}`)
  }
  assert.equal(browser.catalog.has('browser-input'), false, '键盘适配插件由页面入口单独挂载')

  const script = [
    [0, ['d']],
    [40, ['s']],
    [80, ['a', 'w']],
    [120, []],
  ]
  const events = { server: [], browser: [] }
  for (const [tag, game] of [['server', server], ['browser', browser]]) {
    game.ctx.on('game/level-up', e => events[tag].push(['level-up', e.level, e.tick]))
    game.ctx.on('game/enemy-killed', e => events[tag].push(['kill', e.kind, e.tick]))
    game.ctx.on('game/upgrade-chosen', e => events[tag].push(['upgrade', e.id, e.tick]))
  }

  const snapshots = { server: [], browser: [] }
  for (let i = 0; i < 240; i++) {
    if (i === 150) {
      await server.liveMods.toggle('chaos')
      await browser.liveMods.toggle('chaos')
    }
    if (i === 200) {
      await server.liveMods.toggle('chaos')
      await browser.liveMods.toggle('chaos')
    }
    if (i === 160) {
      // 强制触发一次升级三选一，验证暂停 / 选牌路径也逐帧一致
      server.world.addXp(server.world.xpToNext)
      browser.world.addXp(browser.world.xpToNext)
    }
    for (const [tag, game] of [['server', server], ['browser', browser]]) {
      for (const [at, keys] of script) if (i === at) game.input.setKeys('t', keys)
      game.step(1)
      if (game.world.choices.length) game.upgrades.choose(0)
      if (i % 40 === 0) snapshots[tag].push(game.world.snapshot())
    }
  }
  for (const [tag, game] of [['server', server], ['browser', browser]]) {
    snapshots[tag].push(game.world.snapshot())
  }

  assert.deepEqual(snapshots.browser, snapshots.server, '相同种子/输入下浏览器引擎与服务端引擎的每一帧世界状态应完全一致')
  assert.deepEqual(events.browser, events.server, '游戏事件序列应完全一致')
  assert.ok(snapshots.browser.some(s => s.entities.some(e => e.type === 'enemy')), '应生成敌人')
  assert.ok(snapshots.browser.some(s => s.level > 1), '应触发升级')
  assert.ok(events.browser.some(e => e[0] === 'upgrade'), '应完成选牌')
})

test('浏览器版输入插件：键盘轴输入、1/2/3 选牌、R 重开、M 动态装卸 chaos', async (t) => {
  const arena = await bootArena({ seed: 24680, autoStart: false })
  t.after(() => arena.dispose())

  const fiber = arena.ctx.use(BrowserInput)
  await fiber
  const keyboard = arena.ctx.get('browser:input')
  assert.ok(keyboard, '应提供 browser:input 服务')
  assert.ok(arena.catalog.has('browser-input'), '插件目录应登记浏览器键盘输入')

  // 移动键写入 game:input
  keyboard.press('d')
  assert.deepEqual(arena.input.keys, ['d'])
  arena.step(30)
  const player = arena.world.findByType('player')
  assert.ok(player.components.position.x > 480 + 200, '按住 D 应驱动玩家向右移动')
  keyboard.release('d')
  assert.deepEqual(arena.input.keys, [])

  // 升级三选一：按数字键选择
  arena.world.addXp(arena.world.xpToNext)
  arena.step(1)
  assert.equal(arena.world.choices.length, 3)
  assert.equal(arena.world.active, false, '三选一期间世界应暂停')
  keyboard.press('2')
  assert.equal(arena.world.choices.length, 0)
  assert.equal(arena.world.level, 2)

  // 死亡结算 → 按 R 重开
  const enemy = arena.world.createEntity('enemy', {
    position: { ...player.components.position },
    enemy: { kind: 'grunt', score: 0, xp: 0, damage: 999 },
  })
  for (let i = 0; i < 6 && arena.world.status === 'playing'; i++) {
    player.components.player.invuln = 0
    arena.ctx.emit('game/player-hit', { playerId: player.id, enemyId: enemy.id, tick: arena.world.tick })
  }
  assert.equal(arena.world.status, 'over')
  keyboard.press('r')
  assert.equal(arena.world.status, 'playing')
  assert.equal(arena.world.hp, 100)
  assert.equal(arena.world.level, 1)

  // M 动态装卸 chaos（走与服务器版相同的 game/control → live-mods 路径）
  keyboard.press('m')
  assert.ok(await waitFor(() => arena.catalog.has('mod-chaos')), '按 M 应动态装载 mod-chaos')
  keyboard.press('m')
  assert.ok(await waitFor(() => !arena.catalog.has('mod-chaos')), '再按 M 应卸载 mod-chaos')
})

test('浏览器版构建：输出 index.html + 样式 + 打包 JS + 运行时可动态加载的 chaos 块', async (t) => {
  const out = await mkdtemp(path.join(os.tmpdir(), 'cordis-arena-build-'))
  t.after(() => rm(out, { recursive: true, force: true }))

  await buildBrowser({ outDir: out, quiet: true })

  for (const rel of ['index.html', 'style.css', 'assets/app.js', 'assets/mods/chaos.js']) {
    const info = await stat(path.join(out, rel))
    assert.ok(info.size > 0, `${rel} 应存在且非空`)
  }

  const html = await readFile(path.join(out, 'index.html'), 'utf8')
  assert.match(html, /CORDIS ARENA/)
  assert.match(html, /\.\/assets\/app\.js/)
  assert.match(html, /\.\/style\.css/)
  assert.match(html, /toggle-chaos-btn/)
  assert.doesNotMatch(html, /(?:src|href)="https?:\/\//, '页面不应引用外部 CDN 资源')

  const app = await readFile(path.join(out, 'assets/app.js'), 'utf8')
  for (const marker of ['browser:input', 'browser:render', 'game:liveMods', 'mod-double-enemies', 'mod-shield', 'mod-overdrive', 'mod-multishot']) {
    assert.ok(app.includes(marker), `app.js 应包含 ${marker}`)
  }
  assert.ok(app.includes('import.meta.url') && app.includes('mods/chaos.js'), 'live-mods 动态 import 路径应指向 assets/mods/chaos.js')
  assert.ok(!/from\s*["'](?:node:|fs|path|http)/.test(app), '浏览器产物不应包含 Node 内置模块依赖')

  const chaos = await readFile(path.join(out, 'assets/mods/chaos.js'), 'utf8')
  assert.match(chaos, /game:mod-chaos/)
  assert.match(chaos, /export\s*\{[^}]*apply/)

  const css = await readFile(path.join(out, 'style.css'), 'utf8')
  assert.match(css, /--cyan/)
  assert.match(css, /\.ghost-btn/)
})
