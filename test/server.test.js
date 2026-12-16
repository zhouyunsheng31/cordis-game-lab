import test from 'node:test'
import assert from 'node:assert/strict'
import net from 'node:net'
import { Context } from 'cordis'
import Fs from '@cordisjs/fs'
import NodeFs from '@cordisjs/fs-node'
import Include from '@cordisjs/include'
import { Spec } from '@cordisjs/spec'
import { bootGame, spawnEnemyAt } from './helpers.js'

function getFreePort() {
  return new Promise((resolve, reject) => {
    const probe = net.createServer()
    probe.once('error', reject)
    probe.listen(0, '127.0.0.1', () => {
      const { port } = probe.address()
      probe.close(() => resolve(port))
    })
  })
}

function connectWs(url) {
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(url)
    const messages = []
    const waiters = []
    const client = {
      socket,
      messages,
      send(obj) { socket.send(JSON.stringify(obj)) },
      waitFor(predicate, timeout = 4000) {
        const existing = messages.find(predicate)
        if (existing) return Promise.resolve(existing)
        return new Promise((resolveWait, rejectWait) => {
          const waiter = {
            predicate,
            resolve(msg) {
              clearTimeout(timer)
              resolveWait(msg)
            },
          }
          const timer = setTimeout(() => {
            const index = waiters.indexOf(waiter)
            if (index >= 0) waiters.splice(index, 1)
            rejectWait(new Error('timeout waiting for ws state'))
          }, timeout)
          waiters.push(waiter)
        })
      },
      close() { try { socket.close() } catch {} },
    }
    socket.addEventListener('message', (event) => {
      let msg
      try { msg = JSON.parse(event.data) } catch { return }
      messages.push(msg)
      for (const waiter of [...waiters]) {
        if (waiter.predicate(msg)) {
          waiters.splice(waiters.indexOf(waiter), 1)
          waiter.resolve(msg)
        }
      }
    })
    socket.addEventListener('open', () => resolve(client))
    socket.addEventListener('error', () => reject(new Error('websocket connection error')))
  })
}

test('真实 cordis.yml 启动：静态页面 + /api + WebSocket 输入 / 升级选择 / 死亡重开', async (t) => {
  const port = await getFreePort()
  const ctx = new Context()
  await ctx.use(Fs)
  await ctx.use(NodeFs)
  const include = await ctx.use(Include, {
    path: './cordis.yml',
    patches: [
      { id: 'server', config: { host: '127.0.0.1', port } },
      { id: 'loop', config: { tickRate: 30, autoStart: true } },
      { id: 'logger-console', disabled: true },
      { id: 'world', config: { width: 960, height: 600, seed: 98765 } },
    ],
  })
  await include.ctx[Spec.hostKey].settle()

  let wsClient
  t.after(async () => {
    wsClient?.close()
    await include.ctx.fiber.dispose().catch(() => {})
    await ctx.fiber.dispose().catch(() => {})
  })

  const server = ctx.get('std:server')
  const world = ctx.get('game:world')
  assert.ok(server && world)
  assert.equal(server.port, port)
  const baseUrl = `http://127.0.0.1:${port}`

  // —— 静态页面 ——
  const pageRes = await fetch(baseUrl + '/')
  assert.equal(pageRes.status, 200)
  const html = await pageRes.text()
  assert.match(html, /CORDIS ARENA/)
  assert.match(html, /client\.js/)

  const clientRes = await fetch(baseUrl + '/client.js')
  assert.equal(clientRes.status, 200)
  const clientJs = await clientRes.text()
  assert.match(clientJs, /new WebSocket/)
  assert.match(clientJs, /drawEntity/)

  const cssRes = await fetch(baseUrl + '/style.css')
  assert.equal(cssRes.status, 200)
  assert.match(await cssRes.text(), /--cyan/)

  // —— HTTP 状态接口 ——
  const statusRes = await fetch(baseUrl + '/api/status')
  assert.equal(statusRes.status, 200)
  const status = await statusRes.json()
  assert.equal(status.ok, true)
  assert.equal(status.status, 'playing')
  assert.equal(status.hp, 100)
  for (const id of ['world', 'loop', 'player', 'enemies', 'collision', 'combat', 'pickups', 'progression', 'upgrades', 'lives', 'hud', 'net', 'status', 'mod-double-enemies', 'mod-shield', 'mod-overdrive', 'mod-multishot', 'live-mods']) {
    assert.ok(status.plugins.includes(id), `/api/status 应列出 ${id}`)
  }

  const snapRes = await fetch(baseUrl + '/api/snapshot')
  assert.equal(snapRes.status, 200)
  const snap = await snapRes.json()
  assert.equal(snap.type, 'state')
  assert.ok(snap.entities.some(e => e.type === 'player'))
  assert.ok(snap.hud.length === 7)
  assert.ok(Array.isArray(snap.choices))

  // —— WebSocket：初始快照 ——
  wsClient = await connectWs(`ws://127.0.0.1:${port}/ws`)
  const first = await wsClient.waitFor(msg => msg.type === 'state')
  assert.ok(first.entities.some(e => e.type === 'player'))
  assert.ok(first.plugins.some(p => p.id === 'mod-shield'))

  const statusWithClient = await (await fetch(baseUrl + '/api/status')).json()
  assert.ok(statusWithClient.clients >= 1, '连接 ws 后 /api/status 应报告客户端数')

  // —— 输入：按住 D 玩家向右移动 ——
  const playerOf = (state) => state.entities.find(e => e.type === 'player')
  const x0 = playerOf(first).components.position.x
  wsClient.send({ type: 'input', keys: ['d'] })
  const moved = await wsClient.waitFor(state => state.type === 'state' && playerOf(state).components.position.x > x0 + 12)
  assert.ok(moved, 'ws 输入应驱动玩家移动')
  wsClient.send({ type: 'input', keys: [] })

  // —— 升级：强制加满经验 → 收到 3 张升级牌 → 发送 choose → 恢复 ——
  world.addXp(world.xpToNext)
  const offer = await wsClient.waitFor(state => state.type === 'state' && state.choices?.length === 3)
  assert.equal(offer.status, 'playing')
  assert.equal(offer.paused, true)
  assert.ok(offer.choices.every(c => c.id && c.name && c.description && c.icon && c.color))
  wsClient.send({ type: 'choose', index: 1 })
  const resumed = await wsClient.waitFor(state => state.type === 'state' && state.level >= 2 && state.choices.length === 0)
  assert.equal(resumed.paused, false)

  // —— 死亡结算与重开：连续假造命中（绕过护盾层数与无敌帧）直到 HP 归零 ——
  const player = world.findByType('player')
  const enemy = spawnEnemyAt(world, player.components.position.x, player.components.position.y, { damage: 999, ai: false, hp: 999 })
  for (let i = 0; i < 6 && world.status === 'playing'; i++) {
    player.components.player.invuln = 0
    ctx.emit('game/player-hit', { playerId: player.id, enemyId: enemy.id, tick: world.tick })
  }
  assert.equal(world.status, 'over')
  assert.equal(world.hp, 0)
  const over = await wsClient.waitFor(state => state.type === 'state' && state.status === 'over')
  assert.equal(over.hp, 0)

  wsClient.send({ type: 'restart' })
  const restarted = await wsClient.waitFor(state => state.type === 'state' && state.status === 'playing' && state.hp === 100 && state.level === 1 && state.score === 0)
  assert.equal(restarted.choices.length, 0)
  assert.ok(restarted.entities.some(e => e.type === 'player'))

  // —— 动态模组：经 ws toggle-live 启用 / 卸载 chaos ——
  wsClient.send({ type: 'toggle-live', id: 'chaos' })
  const withChaos = await wsClient.waitFor(state => state.type === 'state' && state.plugins.some(p => p.id === 'mod-chaos'))
  assert.ok(withChaos.plugins.some(p => p.id === 'mod-chaos'))
  wsClient.send({ type: 'toggle-live', id: 'chaos' })
  const withoutChaos = await wsClient.waitFor(state => state.type === 'state' && !state.plugins.some(p => p.id === 'mod-chaos'))
  assert.ok(!withoutChaos.plugins.some(p => p.id === 'mod-chaos'))
})

test('临时端口冒烟：bootGame({ server: { port: 0 } }) 提供静态页、API 与 WebSocket', async (t) => {
  const game = await bootGame({ seed: 24680, server: { port: 0 } })
  t.after(() => game.dispose())
  assert.ok(game.server.port > 0)
  const base = `http://127.0.0.1:${game.server.port}`

  const page = await fetch(base + '/')
  assert.equal(page.status, 200)
  assert.match(await page.text(), /CORDIS ARENA/)

  const status = await (await fetch(base + '/api/status')).json()
  assert.equal(status.ok, true)
  assert.equal(status.status, 'playing')
  assert.ok(status.plugins.includes('net'))

  const snap = await (await fetch(base + '/api/snapshot')).json()
  assert.equal(snap.type, 'state')
  assert.ok(snap.entities.some(e => e.type === 'player'))

  const ws = await connectWs(`ws://127.0.0.1:${game.server.port}/ws`)
  t.after(() => ws.close())
  const first = await ws.waitFor(msg => msg.type === 'state')
  assert.ok(first.plugins.some(p => p.id === 'status'))
  assert.ok(first.entities.some(e => e.type === 'player'))
})
