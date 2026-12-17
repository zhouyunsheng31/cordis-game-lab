// 浏览器版入口：在页面里直接启动 Cordis 内核 + 同一套游戏插件，
// 再挂上浏览器专用的键盘适配插件与 Canvas 渲染插件。
// 不需要服务器、不需要 WebSocket；所有游戏规则仍在 plugins/*.js 中。

import { bootArena } from './engine.js'
import * as BrowserInput from './input.js'
import * as BrowserRender from './render.js'

async function main() {
  const params = new URLSearchParams(window.location.search)
  const seedParam = params.get('seed')
  const seed = seedParam !== null && seedParam !== '' && Number.isFinite(Number(seedParam))
    ? Number(seedParam) >>> 0
    : undefined

  const arena = await bootArena({ seed })

  const inputFiber = arena.ctx.use(BrowserInput)
  await inputFiber
  const renderFiber = arena.ctx.use(BrowserRender, { arena })
  await renderFiber

  // 调试 / 自动验证句柄（不影响游戏逻辑）
  window.__arena = {
    ready: true,
    ctx: arena.ctx,
    world: arena.world,
    catalog: arena.catalog,
    loop: arena.loop,
    input: arena.input,
    upgrades: arena.upgrades,
    liveMods: arena.liveMods,
    render: arena.ctx.get('browser:render'),
    browserInput: arena.ctx.get('browser:input'),
    snapshot: () => arena.snapshot(),
    step: (n = 1) => arena.step(n),
    toggleChaos: () => arena.liveMods.toggle('chaos'),
    togglePlugin: (id) => arena.togglePlugin(id),
    pluginStates: () => arena.pluginStates(),
    dispose: () => arena.dispose(),
  }
  document.documentElement.dataset.arenaReady = 'true'
}

main().catch((error) => {
  console.error('[cordis-arena] 启动失败', error)
  const waitText = document.getElementById('wait-text')
  if (waitText) waitText.textContent = `启动失败：${error?.message ?? error}`
  window.__arenaError = String(error?.stack ?? error)
  document.documentElement.dataset.arenaError = 'true'
})
