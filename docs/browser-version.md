# Cordis Arena 浏览器版（纯前端，Cordis 在浏览器里跑）

浏览器版把同一个 Cordis Arena 打包成纯静态站点：**Cordis 4 内核和 `plugins/*.js` 里的全部游戏插件直接在浏览器中运行**，不需要 Node 服务器、不需要 WebSocket、没有外部 CDN 依赖。

- 在线地址：**https://cordis-arena.vercel.app/** （Vercel 静态部署，公开访问）
- 源码目录：`browser/`，构建入口：`scripts/build-browser.mjs`，产物：`browser/dist/`
- 服务端版保持原样：`npm start` → `http://127.0.0.1:3140/`

## 本地构建与运行

```bash
export PATH=/root/.pots/node/bin:$PATH
cd cordis-game-lab
npm install                 # 安装 esbuild（devDependencies）
npm run build:browser       # 输出 browser/dist/
python3 -m http.server 8080 -d browser/dist
# 打开 http://127.0.0.1:8080/
```

> 因为产物使用原生 ES Module（含动态 import），需要用 HTTP 静态服务器访问，不能直接 `file://` 双击打开。
> 任意静态托管都可以（Vercel、Netlify、GitHub Pages、Nginx 等），无需服务端运行时。
> URL 可带 `?seed=424242` 指定世界随机种子，便于复现同一局。

可选的无头浏览器冒烟验证（需要 playwright）：

```bash
npm i -D playwright && npx playwright install chromium
npm run verify:browser                                  # 起本地静态服务器验证 browser/dist
npm run verify:browser -- https://cordis-arena.vercel.app   # 验证已部署地址
# 本机已有 playwright 时可指定路径：
# PLAYWRIGHT_MODULE=/path/to/playwright/index.mjs npm run verify:browser
```

## 浏览器版架构

```
index.html + style.css（复用 public/style.css + browser/extra.css）
  └─ <script type="module" src="./assets/app.js">
       ├─ browser/main.js       入口：bootArena() → ctx.use(BrowserInput) → ctx.use(BrowserRender)
       ├─ browser/engine.js     在浏览器里 new Context()，按 cordis.yml 同款清单逐项 ctx.use()
       │    ├─ cordis（打包进产物）
       │    ├─ @cordisjs/timer（用浏览器 setInterval 提供 std:timer，驱动 loop）
       │    └─ ../plugins/*.js：world · catalog · loop · input · player · enemies · ai ·
       │         collision · combat · pickups · progression · upgrades · lives · hud ·
       │         mods/double-enemies · mods/shield · mods/multishot · mods/overdrive · live-mods
       ├─ browser/input.js      浏览器专用插件：键盘事件 → game:input；1/2/3、R、M → game/control / reset
       └─ browser/render.js     浏览器专用插件：每帧读 world.snapshot() + catalog.list() 绘制 Canvas/DOM
       └─ assets/mods/chaos.js  chaos 模组单独成块，供 live-mods 运行中按 import.meta.url 动态 import
```

### 与 cordis.yml 一致的游戏清单

`browser/engine.js` 的 `MANIFEST` 与 `cordis.yml` 的游戏部分一一对应（顺序和配置值都一致）：

| 插件 | 浏览器版配置（同 cordis.yml） |
| --- | --- |
| `world` | `width: 960, height: 600`（默认随机种子，可用 `?seed=` 指定） |
| `loop` | `tickRate: 30`，用 `@cordisjs/timer` 的 `ctx.interval` 自动驱动 |
| `player` | `speed: 235` |
| `enemies` | `baseInterval: 1.3, maxEnemies: 16, baseSpeed: 64, waveDuration: 14` |
| `combat` | `fireInterval: 0.46, bulletSpeed: 560` |
| `upgrades` | `choices: 3` |
| `lives` | `maxHp: 100, invulnTime: 1.0` |
| `mods` | `mod-double-enemies` · `mod-shield` · `mod-multishot` · `mod-overdrive` 全部启用 |
| `live-mods` | 运行中动态装卸 `mods/chaos.js`（按 `M` 或页面按钮） |

**浏览器版没有重写任何游戏规则**：刷怪、AI、碰撞、自动攻击、掉落、升级三选一、护盾、狂暴、动态 chaos 全部由 `plugins/*.js` 原文件执行；`browser/` 只提供运行时适配（Cordis 启动、键盘、渲染）。

### 浏览器专用插件

- `browser/input.js`（目录 id `browser-input`）：替代服务端 `plugins/net.js` 的输入转发部分。WASD / 方向键写入 `game:input`；`1/2/3` 发 `game/control { action: 'choose', index }`；`R` / `Enter` 在结算后调用 `loop.reset()`；`M` 发 `game/control { action: 'toggle-live', id: 'chaos' }`。同时提供 `browser:input` 服务（`press` / `release` / `clear`），方便测试与按钮调用。
- `browser/render.js`（目录 id `browser-render`）：替代服务端客户端 `public/client.js` + `plugins/status.js` 的显示部分。每帧从 `game:world.snapshot()` 与 `game:catalog.list()` 读状态，绘制实体（`render` 组件协议：`circle / triangle / diamond / square / hex / star / ring`、glow、stroke、spin、pulse、opacity、pointer、health 血条等）、特效（`burst / ring / text / announce / shake`）、HUD、三选一卡牌（点击或数字键）、死亡结算、「再来一局」、插件面板与「动态热插拔」按钮。它不认识具体插件，只认识快照协议。

### 动态 chaos 模组如何打包

`plugins/live-mods.js` 用 `import(new URL('./mods/chaos.js', import.meta.url).href)` 在运行中加载 chaos 模组。构建脚本因此把它单独打成 `assets/mods/chaos.js`：`assets/app.js` 中的 `import.meta.url` 指向 `assets/app.js`，相对路径正好解析到 `assets/mods/chaos.js`。点击按钮 / 按 `M` 时浏览器才按需 fetch 该模块，卸载时 `fiber.dispose()` 撤销它注册的 catalog 条目、系统并清理它生成的敌人——在浏览器里同样演示了「运行中热插拔插件」。

### 确定性

`world` 插件的 seeded RNG、`loop` 的固定步长和优先级系统排序都没有变。`test/browser.test.js` 用同一种子、同一输入脚本分别运行浏览器版引擎和服务端版引擎 240 tick（途中触发升级三选一、选牌、动态装卸 chaos），断言每一帧 `world.snapshot()` 与事件序列完全一致。

## 与服务端版的区别

| | 服务端版（`npm start`） | 浏览器版（`browser/dist`） |
| --- | --- | --- |
| Cordis 内核运行位置 | Node 进程（`src/main.js` + `Include('./cordis.yml')`） | 浏览器页内（`browser/engine.js` 直接 `new Context()` + `ctx.use()`） |
| 插件来源 | `cordis.yml` → `plugins/*.js` | 同一批 `plugins/*.js` 源文件，经 esbuild 打包 |
| 游戏规则 | `plugins/*.js` 插件 | 完全相同，无重写 |
| 状态同步 | `loop` 30Hz → `plugins/net.js` WebSocket 广播快照 | 每帧 rAF 直接读 `game:world.snapshot()` |
| 输入 | 键盘 → WS `input` → `plugins/net.js` → `game:input` | 键盘 → `browser/input.js` → `game:input` |
| 渲染 | `public/client.js`（WS 客户端） | `browser/render.js`（直接读快照，复用同一套绘制协议与样式） |
| HTTP API | `/api/status`、`/api/snapshot`（`plugins/status.js`） | 无（纯静态；调试可用 `window.__arena.snapshot()`） |
| 额外基础插件 | logger / env / http / server / server-static 等 | 只保留 `@cordisjs/timer`（`std:timer`） |
| 插件目录多余项 | `net`、`status` | `browser-input`、`browser-render` |
| 部署 | Node 进程常驻 | 纯静态文件，可放任意静态托管 / CDN |
| 最高分 | 存在服务端进程内存，多客户端共享 | 存在当前页面内存，刷新页面重置 |

## 构建产物

`npm run build:browser` 生成：

```
browser/dist/
  index.html                约 4.6 KB（无外部资源引用）
  style.css                 约 15.5 KB（public/style.css + browser/extra.css）
  assets/app.js             约 85 KB（minified：Cordis 内核 + timer + 全部游戏插件 + 浏览器入口）
  assets/mods/chaos.js      约 1.3 KB（live-mods 按需动态 import 的 chaos 模组）
```

## 测试与验证

- `npm test`：21/21 通过（原服务端 18 个用例 + 新增 `test/browser.test.js` 3 个用例）。
  - 浏览器版引擎与服务端版逐帧快照/事件确定性对比；
  - `browser/input.js` 键盘轴输入、1/2/3 选牌、R 重开、M 动态装卸 chaos；
  - 构建产物存在性、必要标识、无外部 CDN / 无 Node 内置依赖检查。
- Headless Chromium（Playwright）实测，本地静态服务器与 https://cordis-arena.vercel.app/ 均 10/10 通过：
  页面无 JS 报错、浏览器内 Cordis 内核自动 tick、Canvas 有绘制、WASD 移动、升级三选一卡牌显示且数字键可选、
  M / 按钮动态装卸 chaos 并更新插件面板（21 → 22）、死亡结算显示、R 重开、HUD 与插件面板渲染正常。
- `curl` 校验生产地址：`/`、`/assets/app.js`、`/assets/mods/chaos.js`、`/style.css` 均 200，内容含 `CORDIS ARENA`。

## 部署

站点以纯静态文件部署在 Vercel，项目名 `cordis-arena`，生产别名：**https://cordis-arena.vercel.app/**（公开访问，无密码 / SSO 保护）。
更新部署（需要 Vercel token，不要写进仓库）：

```bash
npm run build:browser
# 用 Vercel CLI 从临时目录部署 browser/dist（避免把 .vercel 和 token 带进仓库）：
TMP=$(mktemp -d /tmp/cordis-arena-deploy-XXXXXX)
cp -r browser/dist/. "$TMP/"
printf '{"name":"cordis-arena","version":"0.1.0","private":true}\n' > "$TMP/package.json"
(cd "$TMP" && npx vercel deploy . --project cordis-arena --prod --yes --token "$VERCEL_TOKEN")
```
