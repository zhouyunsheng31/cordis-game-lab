// 示例插件：演示三种可逆注册
// 1) ctx.provide  提供服务（卸载时自动撤销注册）
// 2) ctx.on       监听事件（随 fiber 卸载自动移除）
// 3) ctx.interval 定时器（来自 std:timer，随 fiber 卸载自动清理）

export const name = 'daily.hello'
export const inject = ['std:timer']

export function apply(ctx, config = {}) {
  const greeting = config.greeting ?? 'Cheems'
  const startedAt = Date.now()
  let ticks = 0

  // 可逆副作用：心搏计数，卸载即停
  ctx.interval(() => {
    ticks += 1
  }, 1000)

  // 事件：其他插件可以 ctx.emit('hello/ping', 'someone')
  ctx.on('hello/ping', (from = 'world') => {
    console.log(`[hello] ping from ${from}`)
  })

  // 服务：其他插件通过 ctx.get('hello') 或注入 'hello' 使用
  ctx.provide('hello', {
    greet: (who = 'world') => `${greeting}, ${who}!`,
    stats: () => ({ startedAt, ticks }),
    ping: (from) => ctx.emit('hello/ping', from),
  })

  console.log(`[hello] 已装载，问候语：${greeting}`)
}
