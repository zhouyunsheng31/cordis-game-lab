// 手动验证脚本：针对已经运行中的服务器（默认 http://127.0.0.1:3140）检查页面、/api 与 WebSocket 实时状态。
// 用法：npm start 之后另开终端运行 `npm run verify`（或 `node scripts/verify.mjs http://127.0.0.1:3140`）。

const base = (process.argv[2] ?? 'http://127.0.0.1:3140').replace(/\/$/, '')

function fail(message) {
  console.error('✗ ' + message)
  process.exit(1)
}

function waitForSocket(socket, predicate, timeout = 4000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.removeEventListener('message', onMessage)
      reject(new Error('timeout waiting for ws state'))
    }, timeout)
    function onMessage(event) {
      let msg
      try { msg = JSON.parse(event.data) } catch { return }
      if (!predicate(msg)) return
      clearTimeout(timer)
      socket.removeEventListener('message', onMessage)
      resolve(msg)
    }
    socket.addEventListener('message', onMessage)
  })
}

const page = await fetch(base + '/')
if (!page.ok) fail(`GET / -> ${page.status}`)
const html = await page.text()
if (!html.includes('CORDIS ARENA')) fail('页面缺少 CORDIS ARENA 标题')
console.log(`✓ GET / -> ${page.status}, ${html.length} bytes`)

const status = await (await fetch(base + '/api/status')).json()
if (!status.ok || status.status !== 'playing') fail(`/api/status 异常: ${JSON.stringify(status)}`)
console.log(`✓ GET /api/status -> tick=${status.tick} hp=${status.hp}/${status.maxHp} wave=${status.wave} entities=${status.entities}`)
console.log(`  plugins(${status.plugins.length}): ${status.plugins.join(', ')}`)

const snapshot = await (await fetch(base + '/api/snapshot')).json()
const types = new Set(snapshot.entities.map(entity => entity.type))
if (!types.has('player')) fail('/api/snapshot 缺少 player 实体')
console.log(`✓ GET /api/snapshot -> ${snapshot.entities.length} entities: ${[...types].join(', ')}; hud=${snapshot.hud.length}; choices=${snapshot.choices.length}`)

const wsUrl = base.replace(/^http/, 'ws') + '/ws'
const socket = new WebSocket(wsUrl)
await new Promise((resolve, reject) => {
  socket.addEventListener('open', resolve)
  socket.addEventListener('error', () => reject(new Error('ws connect failed')))
})
const first = await waitForSocket(socket, msg => msg.type === 'state')
const player = (state) => state.entities.find(entity => entity.type === 'player')
const x0 = player(first).components.position.x
console.log(`✓ WS ${wsUrl} -> 首个快照 tick=${first.tick}, plugins=${first.plugins.length}, player.x=${x0.toFixed(1)}`)

socket.send(JSON.stringify({ type: 'input', keys: ['d'] }))
const moved = await waitForSocket(socket, msg => msg.type === 'state' && player(msg).components.position.x > x0 + 10)
console.log(`✓ WS 发送 input keys=['d'] -> player.x=${player(moved).components.position.x.toFixed(1)}（已向右移动）`)
socket.send(JSON.stringify({ type: 'input', keys: [] }))

await new Promise(resolve => setTimeout(resolve, 100))
socket.close()
console.log('✓ 验证通过')
