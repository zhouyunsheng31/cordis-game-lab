// HTTP 状态接口：GET /api/status 摘要 与 GET /api/snapshot 完整快照。
// 方便 curl 验证、监控与无浏览器测试；路由随插件卸载自动移除。

export const name = 'game:status'
export const inject = ['std:server', 'game:world', 'game:catalog']

export function apply(ctx) {
  const server = ctx.get('std:server')
  const world = ctx.get('game:world')
  const catalog = ctx.get('game:catalog')

  ctx.effect(() => catalog.register('status', {
    name: 'HTTP 状态接口',
    kind: 'system',
    description: 'GET /api/status 摘要与 GET /api/snapshot 完整快照',
  }))

  const routeStatus = server.get('/api/status', async (req, res) => {
    const net = ctx.get('game:net')
    const snapshot = world.snapshot()
    res.json({
      ok: true,
      tick: world.tick,
      time: Math.round(world.time * 1000) / 1000,
      status: world.status,
      active: world.active,
      paused: snapshot.paused,
      wave: world.wave,
      score: world.score,
      bestScore: world.bestScore,
      hp: world.hp,
      maxHp: world.maxHp,
      level: world.level,
      xp: world.xp,
      xpToNext: world.xpToNext,
      kills: world.kills,
      entities: world.entities().length,
      choices: world.choices.length,
      clients: net ? net.clients : 0,
      plugins: catalog.list().map(plugin => plugin.id),
    })
  })

  const routeSnapshot = server.get('/api/snapshot', async (req, res) => {
    const net = ctx.get('game:net')
    res.json(net
      ? net.buildState()
      : { type: 'state', serverTime: Date.now(), ...world.snapshot(), plugins: catalog.list() })
  })

  ctx.effect(() => () => {
    try { routeStatus.dispose() } catch {}
    try { routeSnapshot.dispose() } catch {}
  })
}
