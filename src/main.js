import { Context } from 'cordis'
import Fs from '@cordisjs/fs'
import NodeFs from '@cordisjs/fs-node'
import Include from '@cordisjs/include'
import { Spec } from '@cordisjs/spec'

// 启动序列与 cordis 官方 bin 一致：
// 文件服务 → 配置树 → 等待所有声明 settle
const path = process.argv[2] ?? './cordis.yml'
const ctx = new Context()

await ctx.use(Fs)
await ctx.use(NodeFs)

const fiber = await ctx.use(Include, { path })

let closing = false
async function shutdown(signal) {
  if (closing) return
  closing = true
  console.log(`[daily-core] 收到 ${signal}，正在卸载...`)
  try {
    await fiber.ctx.fiber.dispose()
  } catch (error) {
    console.error(error)
    process.exitCode = 1
  }
  process.exit()
}

process.on('SIGINT', () => void shutdown('SIGINT'))
process.on('SIGTERM', () => void shutdown('SIGTERM'))

try {
  await fiber.ctx[Spec.hostKey].settle()
  console.log('[daily-core] 就绪')
} catch (error) {
  console.error(error)
  process.exitCode = 1
}
