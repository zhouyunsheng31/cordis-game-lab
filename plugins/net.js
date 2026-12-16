// WebSocket 网关：在 '@cordisjs/server' 上挂 /ws 路由。
//   - 每个 tick 结束后把 world.snapshot() + catalog.list() 广播给所有客户端；
//   - 接收 input / choose / restart / toggle-live / ping 消息；
//   - 路由与客户端连接随插件卸载自动清理（可逆副作用）。

export const name = 'game:net'
export const inject = ['std:server', 'game:world', 'game:loop', 'game:input', 'game:catalog']

const OPEN = 1

export function apply(ctx) {
  const server = ctx.get('std:server')
  const world = ctx.get('game:world')
  const loop = ctx.get('game:loop')
  const input = ctx.get('game:input')
  const catalog = ctx.get('game:catalog')

  const clients = new Map()
  let connSeq = 0

  function buildState() {
    return {
      type: 'state',
      serverTime: Date.now(),
      ...world.snapshot(),
      plugins: catalog.list(),
    }
  }

  function broadcast() {
    if (!clients.size) return
    let payload
    try {
      payload = JSON.stringify(buildState())
    } catch (error) {
      ctx.get('std:logger')?.warn(error)
      return
    }
    for (const ws of clients.values()) {
      if (ws.readyState !== OPEN) continue
      try { ws.send(payload) } catch (error) { ctx.get('std:logger')?.debug(error) }
    }
  }

  function handleMessage(clientId, ws, raw) {
    let msg
    try {
      msg = JSON.parse(String(raw))
    } catch {
      return
    }
    if (!msg || typeof msg !== 'object') return
    if (msg.type === 'input' && Array.isArray(msg.keys)) {
      input.setKeys(clientId, msg.keys)
    } else if (msg.type === 'restart') {
      if (world.status !== 'playing') loop.reset()
    } else if (msg.type === 'choose') {
      ctx.emit('game/control', { action: 'choose', index: msg.index })
    } else if (msg.type === 'toggle-live') {
      ctx.emit('game/control', {
        action: 'toggle-live',
        id: typeof msg.id === 'string' ? msg.id : 'chaos',
      })
    } else if (msg.type === 'ping') {
      if (ws.readyState === OPEN) ws.send(JSON.stringify({ type: 'pong', serverTime: Date.now() }))
    }
  }

  const route = server.ws('/ws', async (req, accept) => {
    const ws = await accept()
    const clientId = `c${++connSeq}`
    clients.set(clientId, ws)
    ws.on('message', (data) => handleMessage(clientId, ws, data))
    ws.on('close', () => {
      clients.delete(clientId)
      input.clear(clientId)
    })
    ws.on('error', () => {
      clients.delete(clientId)
      input.clear(clientId)
    })
    try {
      ws.send(JSON.stringify(buildState()))
    } catch {}
  })

  const net = {
    get clients() { return clients.size },
    buildState,
    broadcast,
  }
  ctx.provide('game:net', net)

  ctx.effect(() => catalog.register('net', {
    name: 'WebSocket 网关',
    kind: 'core',
    description: 'ws /ws 广播世界快照（30Hz），接收输入、升级选择、重开与动态模组控制',
  }))

  ctx.on('game/after-tick', (payload) => {
    if (payload?.paused) return
    broadcast()
  })

  ctx.effect(() => () => {
    for (const [id, ws] of clients) {
      input.clear(id)
      try { ws.close() } catch {}
    }
    clients.clear()
    try { route.dispose() } catch {}
  })
}
