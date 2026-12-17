# Cordis Game Lab · Cordis Arena

研究实验仓库：验证「一切皆插件」（Everything is a Plugin）的哲学能否用在游戏制作中。
基础设施基于 [Cordis 4](https://github.com/cordiverse/cordis) 与 [daily-Core](https://github.com/zhouyunsheng31/daily-core)，内核、官方配套插件与 CLI 以源码内嵌方式放在 `vendor/`。

**当前成果：Cordis Arena —— 一个由 Cordis 插件驱动的俯视角竞技场肉鸽（Roguelike）网页游戏。**

- 服务端版：`npm start` → http://127.0.0.1:3140/
- **浏览器版（纯前端，Cordis 直接跑在浏览器里）：https://cordis-arena.vercel.app/** —— 2026-12-17 已重做为游戏优先的完整游戏界面：星辉庭院程序化美术、妍的 Q 版主角、8 种敌人（含精英 / 首领）、冲刺 / 暴击 / 穿透 / 治疗心、WebAudio 音效与粒子打击感、真正的卡牌 UI、手机虚拟摇杆；插件清单与实验启停收进默认隐藏的「实验室」抽屉（`Tab`）。

## 选型依据：为什么先做肉鸽

按方妍（老板）的建议，网页游戏方案选为**肉鸽类**（roguelike / roguelite），这与「一切皆插件」很合拍：

- **天然可拆成独立系统与内容**：波次刷怪、追踪 AI、碰撞、自动战斗、经验拾取、升级、结算、HUD 各自独立，可单独在 `cordis.yml` 里启停；
- **内容扩展就是加插件**：三选一升级牌池由 `game:upgrades.register()` 可逆注册，战斗插件和 mod 插件都能贡献自己的卡牌，关闭插件卡牌自动消失；
- **每局随机但可复现**：波次与敌人原型按种子随机，升级三选一用世界 RNG 抽牌，同一配置 + 同一种子 + 同一输入可逐帧复现（由测试保证）；
- **一局有完整闭环**：随机刷怪/波次 → 击杀掉落经验 → 升级三选一构筑 → 血量归零死亡结算（分数 / 最高记录 / 等级 / 击杀 / 波次 / 存活时间）→ 新种子重开。

## 快速开始

环境：Node.js 24（`^22.19.0 || >=24.0.0`），依赖已随 `vendor/` 内嵌；在 `/root` 机器上 Node 位于 `/root/.pots/node/bin`。

```bash
export PATH=/root/.pots/node/bin:$PATH
cd cordis-game-lab
npm install        # 可选：node_modules 已随仓库就绪
npm start          # 启动 Cordis 配置树，默认 http://127.0.0.1:3140
```

浏览器打开 **http://127.0.0.1:3140/** 即可玩。
服务器默认只监听 `127.0.0.1`；如果人在另一台电脑上，可以先做端口转发：

```bash
ssh -L 3140:127.0.0.1:3140 root@<服务器地址>
# 然后在本机浏览器打开 http://127.0.0.1:3140/
```

（也可以把 `cordis.yml` 里 `server.config.host` 改成 `0.0.0.0`，自行注意暴露风险。）

### 浏览器版（纯前端，已部署）

同一套 Cordis 插件也可以**完全在浏览器里运行**：Cordis 4 内核与 `plugins/*.js` 的游戏插件被 esbuild 打包成静态站点，不需要 Node 服务器和 WebSocket，也没有外部 CDN 依赖。

- 在线地址：**https://cordis-arena.vercel.app/**（Vercel 项目 `cordis-arena`，公开访问）
- 本地构建与预览：

```bash
npm install                 # 安装 esbuild（devDependencies）
npm run build:browser       # 输出 browser/dist/
python3 -m http.server 8080 -d browser/dist
# 打开 http://127.0.0.1:8080/（URL 可加 ?seed=424242 固定种子）
```

- 玩法、插件清单与配置值同 `cordis.yml`（含 4 个静态 mod + 动态装卸 chaos、确定性种子）；浏览器版只把 `net` / `status` / `server` 换成 `browser/input.js`（键盘 / 触屏→`game:input`）、`browser/render.js` + `browser/art.js` + `browser/audio.js`（游戏界面 / 程序化美术 / WebAudio 合成音效），**游戏规则仍全部来自 `plugins/*.js`**。
- 打开即标题页（主视觉 / 操作说明 / 开始按钮），游戏中是精简 HUD + 全屏 Canvas 战斗，右侧旧插件面板改为默认隐藏的「实验室」抽屉（右上角按钮或 `Tab`）：仍可查看 24 个插件、**运行中启停 mod / 系统插件**（Cordis fiber dispose / `ctx.use`）与动态装卸 chaos。
- 截图预览（headless Chromium 实测截取）：`docs/preview-title.png`、`docs/preview-desktop.png`、`docs/preview-mobile.png`、`docs/preview-cards.png`、`docs/preview-death.png`、`docs/preview-lab.png`。
- 详细架构、与服务端版的区别、构建产物与部署步骤见 [`docs/browser-version.md`](docs/browser-version.md)。

### 怎么玩

| 操作 | 按键 |
| --- | --- |
| 移动 | `W` `A` `S` `D` / 方向键（浏览器手机版：左下虚拟摇杆） |
| 冲刺闪避 | `空格` / `Shift`（手机：右下「闪」按钮，带冷却环） |
| 攻击 | 自动瞄准最近的敌人开火（无需按键） |
| 选择升级 | 数字键 `1` `2` `3`，或直接点击卡牌 |
| 暂停 / 继续 | `P` / `Esc` 或右上角暂停按钮 |
| 开始游戏 | 标题页 `Enter` / `空格` 或点「开始冒险」 |
| 重开（结算后） | `R` / `Enter`，或点击「再来一局」 |
| 实验室 / 插件抽屉 | `Tab` 或右上角「实验室」按钮（`Esc` 关闭） |
| 动态装卸 chaos 模组 | `M` 或抽屉按钮 |
| 静音 | 右上角 `♪` 按钮 |

玩法循环：

1. 每 14 秒进入下一波，敌人刷新更快、更多；原型有小恶魔（普通）、疾行者（高速，第 2 波起）、重甲（厚血高伤，第 3 波起）、分裂史莱姆（击杀分裂 2 只小史莱姆，第 2 波起）。第 2 波起每波一只精英，每 4 波（第 4 / 8… 波）一只首领「星蚀领主」。
2. 击杀敌人获得分数并掉落经验结晶（紫色大结晶价值更高），精英 / 首领额外掉落治疗心；初始结晶在中央法阵旁，结晶进入磁力范围会被吸过来，距离较远则缓慢飘向玩家。
3. 经验满后升级并**暂停游戏**，从 3 张构筑牌中选 1 张。卡池随插件变化（共 11 张）：基础有疾风之靴、生命强化、磁力核心、应急修复；战斗插件提供火力增幅、高速射击、弱点洞察（暴击）、穿透弹；冲刺插件提供幻影疾步；护盾 mod 提供护盾扩容；扇形弹幕 mod 提供扇形弹幕。
4. 生命归零后结算：得分、最高分（跨局保留；浏览器版另存 `localStorage` 历史最高）、等级、击杀、波次、存活时间与新纪录提示；按 `R` / `Enter` 或点按钮用新种子开新一局。
5. 浏览器版按 `Tab` 打开实验室抽屉，可运行中停用 / 恢复 mod 与系统插件，玩法与卡池立即变化。

## 架构一览

```
浏览器（public/index.html + style.css + client.js）
  │  GET /                     静态页面（@cordisjs/server-static）
  │  GET /api/status /api/snapshot   状态接口（plugins/status.js）
  │  WS  /ws                   快照广播 + 输入 / 选牌 / 重开 / 动态模组（plugins/net.js）
  ▼
Node 进程（src/main.js：Fs → NodeFs → Include('./cordis.yml')）
  Cordis 配置树
  ├─ 基础设施：logger / logger-console / env / timer / http / http-socks /
  │            server / server-acl / package-manager / server-static
  ├─ 内核插件：world（实体组件+随机+快照） · catalog（插件目录） ·
  │            loop（30Hz 优先级系统循环） · input（按键） · net · status
  ├─ 系统插件：player · enemies · elites · ai · collision · combat · dash · pickups ·
  │            progression · upgrades · lives · hud · pause
  └─ Mod 与动态：mod-double-enemies · mod-shield · mod-multishot ·
                 mod-overdrive · live-mods（运行中装卸 mod-chaos）
```

- **服务端权威模拟**：世界状态只在服务端；`loop` 按固定 30Hz tick，按优先级运行所有系统；快照每个 tick 广播。
- **客户端只做通用渲染与输入**：不认识具体插件。它从快照里读 `entities[].components.render` 画实体（支持 `circle / triangle / diamond / square / hex / star / ring`，以及 glow、stroke、spin、pulse、opacity、pointer、health 血条等通用字段），读 `hud[]` 画 HUD 条目，读 `choices[]` 画三选一卡牌，读 `plugins[]` 画插件面板，读 `fx[]` 播特效。**服务端新插件只要往世界状态里加实体 / HUD / 卡牌，网页无需改一行代码。**
- **一切可逆**：插件用 `ctx.effect(...)` 注册 catalog 条目、循环系统、事件监听、路由、服务、实体清理；`cordis.yml` 里 `disabled: true` 就不装载，卸载时注册自动撤销。

- **浏览器版**：`browser/engine.js` 在页面里 `new Context()` 并按 `cordis.yml` 同款清单逐项 `ctx.use()`（Cordis 内核 + `@cordisjs/timer` + 同一批 `plugins/*.js`），并提供实验室的 `togglePlugin()`（`fiber.dispose()` / `ctx.use()`）；`browser/input.js` 写 `game:input` 与 `game/control`，`browser/render.js` + `browser/art.js` + `browser/audio.js` 每帧读 `world.snapshot()` 绘制程序化美术、粒子、音效与游戏界面；`plugins/mods/chaos.js` 单独打成 `assets/mods/chaos.js` 供 `live-mods` 运行中动态 import。

更详细的设计与边界见 [`docs/architecture.md`](docs/architecture.md)；浏览器版见 [`docs/browser-version.md`](docs/browser-version.md)。

### 研究文档

- [`docs/architecture.md`](docs/architecture.md)：架构、插件边界与扩展指南
- [`docs/browser-version.md`](docs/browser-version.md)：浏览器版（纯前端）架构、构建、部署与与服务端版的区别
- [`docs/philosophy-and-prior-art.md`](docs/philosophy-and-prior-art.md)：「一切皆插件」在游戏制作中的含义、先例与边界（阶段一调研）
- [`docs/evaluation-plan.md`](docs/evaluation-plan.md)：评估方案（假设 H1–H8、指标与实验步骤）
- [`docs/evaluation-results.md`](docs/evaluation-results.md)：实测评估结果（2026-12-16）
- [`docs/openui-vs-a2ui.md`](docs/openui-vs-a2ui.md)：生成式 UI 两条路线调研：OpenUI vs A2UI

## 插件清单

配置全部在 `cordis.yml`；每一行都能单独 `disabled: true / false`。

### 内核（core）

| id | 文件 | 作用 | 关掉会怎样 |
| --- | --- | --- | --- |
| `world` | `plugins/world.js` | 实体 / 组件表、确定性随机、HUD 注册表、瞬时特效、快照、跨局最高分 | 游戏无法运行 |
| `catalog` | `plugins/catalog.js` | 可逆插件登记表（HUD 插件计数 / 网页插件面板 / API 的来源） | 其余插件等待依赖，插件面板为空 |
| `loop` | `plugins/loop.js` | 固定步长权威循环；`step()` / `reset()`；暂停；优先级系统表 | 游戏不推进 |
| `input` | `plugins/input.js` | 合并客户端按键，提供 `axis()` / `isDown()` | 玩家插件等待依赖，无法移动 |
| `net` | `plugins/net.js` | `/ws` WebSocket 网关：广播快照、接收输入 / 选牌 / 重开 / 动态模组 | 网页能打开但收不到状态 |
| `status` | `plugins/status.js` | `GET /api/status`、`GET /api/snapshot` | 状态接口 404 |
| `server-static`（官方） | `@cordisjs/server-static` | 托管 `public/` 静态页面（`fallthrough: true`） | 网页 404，但 API / WS 仍在 |

### 系统（system）

| id | 文件 | 作用 | 关掉会怎样 |
| --- | --- | --- | --- |
| `player` | `plugins/player.js` | 玩家实体、WASD / 方向键移动、边界约束、面朝方向 | 没有玩家实体 |
| `enemies` | `plugins/enemies.js` | 波次推进、按波次权重随机生成小恶魔 / 疾行者 / 重甲 / 分裂史莱姆等敌人；提供 `addSpawnMultiplier` | 不再刷怪、没有波次推进 |
| `elites` | `plugins/elites.js` | 第 2 波起每波精英、每 4 波首领；高血量高回报，卸载时清理自己生成的敌人 | 不再出现精英与首领 |
| `ai` | `plugins/ai.js` | 带 `ai` 组件的实体追踪最近玩家 | 敌人停在出生点 |
| `collision` | `plugins/collision.js` | 圆形碰撞，发出 `game/player-hit` / `game/bullet-hit` | 敌人接触无伤害，子弹穿过敌人 |
| `combat` | `plugins/combat.js` | 自动瞄准最近敌人射击、子弹飞行、命中扣血、暴击 / 穿透、击杀得分并发出 `game/enemy-killed`；注册 4 张战斗升级牌 | 不再射击、没有击杀与掉落 |
| `dash` | `plugins/dash.js` | 空格 / Shift / 触屏冲刺：位移 + 短暂无敌 + 冷却；注册升级牌「幻影疾步」 | 无法冲刺，卡池少 1 张牌 |
| `pickups` | `plugins/pickups.js` | 击杀掉落经验结晶 + 周期生成；精英 / 首领掉落治疗心；磁力吸取与缓慢漂移；满上限时溢出经验直接结算 | 没有经验结晶与治疗心，无法升级 / 回血 |
| `progression` | `plugins/progression.js` | 经验满则升级，发出 `game/level-up` | 永远 1 级，不触发三选一 |
| `upgrades` | `plugins/upgrades.js` | 卡池注册 / 抽 3 张牌 / 暂停 / 应用升级；提供 `game:upgrades` | 升级不暂停、没有构筑牌 |
| `lives` | `plugins/lives.js` | 受击扣血、无敌帧、死亡结算、跨局最高分；提供 blocker 注册接口 | 不会掉血也不会结束 |
| `hud` | `plugins/hud.js` | 输出生命、等级、波次、得分、最高、时间、插件计数等通用 HUD 条目 | 顶部 HUD 为空 |
| `pause` | `plugins/pause.js` | `P` / `Esc` 手动暂停与恢复（`world.manualPaused`），三选一自动暂停照常 | 无法手动暂停 |
| `live-mods` | `plugins/live-mods.js` | 运行中动态 `import()` + `ctx.use()` / `fiber.dispose()` 装卸 `mods/chaos.js`；提供 `game:liveMods` | 按 `M` 无反应，但其它插件照常 |

### Mod 插件（mod，全部可通过 `cordis.yml` 开关）

| id | 文件 | 效果 | 关掉后的差异 |
| --- | --- | --- | --- |
| `mod-double-enemies` | `plugins/mods/double-enemies.js` | 敌人刷新速度与数量上限 ×2 | 5 秒内敌人数约减半 |
| `mod-shield` | `plugins/mods/shield.js` | 2 层可回充能量护盾（`ring` 光环实体），抵挡伤害；贡献升级牌「护盾扩容」 | 受击直接扣血，卡池少 1 张牌 |
| `mod-multishot` | `plugins/mods/multishot.js` | 每次射击额外 2 枚散射子弹；贡献升级牌「扇形弹幕」 | 每次只射 1 枚子弹，卡池少 1 张牌 |
| `mod-overdrive` | `plugins/mods/overdrive.js` | 时间越久敌人越快（最高 ×2）、刷新越密（最高 ×1.75） | 敌人速度恒为 `baseSpeed`，刷新倍率恒为 1 |
| `mod-chaos`（动态） | `plugins/mods/chaos.js` | 由 `live-mods` 运行中装卸：每 1.5 秒冒出高速紫色星形敌人；卸载时清理自己生成的敌人 | 不在 `cordis.yml` 中声明，默认不启用 |

> 另：`plugins/hello.js` 与 `cordis.test.yml` 保留为最初的 daily-Core 示例，供 `test/smoke.test.js` 使用，不在游戏配置树中。

## 如何加新插件 / 新 Mod

### 新插件（最小步骤）

1. 在 `plugins/` 下新建文件，导出 `name`、`inject`、`apply`：

```js
// plugins/my-system.js
export const name = 'game:my-system'
export const inject = ['game:world', 'game:loop', 'game:catalog']

export function apply(ctx, config = {}) {
  const world = ctx.get('game:world')
  const loop = ctx.get('game:loop')
  const catalog = ctx.get('game:catalog')

  ctx.effect(() => catalog.register('my-system', {
    name: '我的系统', kind: 'system', description: '往世界里放旋转的星星',
  }))

  ctx.effect(() => loop.addSystem('my-system', 28, ({ dt }) => {
    let star = world.findByType('my-star')
    if (!star) {
      star = world.createEntity('my-star', {
        position: { x: 100, y: 100 },
        render: { shape: 'star', radius: 12, color: '#7cf7c9', glow: 16, spin: 1.4 },
      })
    }
    star.components.position.x += 40 * dt
  }))

  ctx.effect(() => () => {
    for (const e of world.entities()) if (e.type === 'my-star') world.removeEntity(e.id)
  })
}
```

2. 在 `cordis.yml` 里加一行声明：

```yaml
- id: my-system
  name: './plugins/my-system.js'
  config: {}
```

3. 重启 `npm start`。客户端会自动按 `render` 组件把新实体画出来并加入插件面板，无需改前端。若需要发出特效，用 `world.fx({ kind: 'burst' | 'ring' | 'text' | 'announce' | 'shake', ... })`。

### 新 Mod（推荐做法）

- 想调节现有数值：注入对应服务并做可逆注册，例如 `plugins/mods/double-enemies.js` 用
  `ctx.effect(() => enemies.addSpawnMultiplier(2))`，卸载自动撤销；
- 想加新实体/敌人：监听 `game/tick` 或 `loop.addSystem(name, priority, fn)`，用 `world.createEntity()` 造带 `enemy` / `ai` / `health` / `render` 组件的实体即可自动获得追踪、碰撞、击杀、掉落与渲染能力；
- 想加升级牌：用可选注入注册到 `game:upgrades`（关闭升级插件时 mod 仍能工作）：

```js
ctx.inject(['game:upgrades'], (sub) => {
  const upgrades = sub.get('game:upgrades')
  sub.effect(() => upgrades.register({
    id: 'my-card', name: '我的卡', icon: '★', color: '#c77dff',
    rarity: 'rare', weight: 0.8, description: '移动速度 +20%',
    apply({ playerData }) { if (playerData) playerData.speed *= 1.2 },
  }))
})
```

- 想体验**运行中装卸**：参考 `plugins/live-mods.js` 与 `plugins/mods/chaos.js`；按 `M` 或向 `/ws` 发送 `{"type":"toggle-live","id":"chaos"}`。

### 开关已有插件

编辑 `cordis.yml` 对应条目的 `disabled: true`（关闭）或 `false` / 删除该行（启用），重启即可。
例如关闭 `mod-shield` 后，护盾光环实体、受击抵挡、「护盾扩容」升级牌会一起消失；再启用又全部回来。

## 测试与验证

```bash
npm test              # node --test test/*.test.js，共 27 个用例
npm run verify        # 针对运行中的服务器做 HTTP + WebSocket 实测
npm run build:browser # 构建纯前端浏览器版到 browser/dist/
npm run verify:browser # 可选：用 headless Chromium 验证本地 browser/dist（需 playwright）
```

测试覆盖：

- **配置树装载**（`test/config-tree.test.js`）：核心插件与服务就绪、真实 `cordis.yml` 可装载、`disabled` 后不装载且无实体 / HUD / 目录项；
- **核心规则与确定性**（`test/game-core.test.js`）：相同种子 + 相同输入脚本逐帧快照完全一致（含升级与 reset）、移动与边界、刷怪与追踪 AI、碰撞扣血 / 无敌帧 / 死亡 / 最高分跨局保留 / reset、拾取 → 升级 → 暂停 → 选牌生效并恢复、自动射击击杀得分掉落；
- **插件启停效果差异**（`test/mods.test.js`）：双倍敌人数量差、AI 开关位移差、护盾抵挡与回充 / 无护盾直接扣血、狂暴加速速度与刷新倍率、扇形弹幕 3 枚散射 vs 1 枚、升级卡池按 mod 扩展、HUD / 碰撞关闭效果；
- **动态装卸**（`test/dynamic.test.js`）：运行中 `toggle('chaos')` 装载 / 卸载，catalog 登记可逆、生成的敌人被清理、卸载后不再刷出；
- **HTTP + WebSocket 冒烟**（`test/server.test.js`）：真实 `cordis.yml` 随机端口启动，抓静态页面 / `client.js` / `style.css`、`/api/status` / `/api/snapshot`，WebSocket 初始快照、输入驱动移动、强制升级 → 三选一 → `choose` 恢复、死亡结算 → `restart` 新一局、`toggle-live` 动态模组；
- **浏览器版**（`test/browser.test.js`）：浏览器版引擎与服务端版在同种子/同输入/同配置下 240 tick 逐帧快照与事件完全一致（含三选一与动态 chaos）；`browser/input.js` 的键盘轴输入、1/2/3 选牌、R 重开、M 动态装卸；构建产物完整性、无外部 CDN、无 Node 内置依赖、chaos 动态块路径检查；
- **新玩法插件**（`test/features.test.js`）：暂停冻结 / 恢复 / reset、冲刺位移 / 无敌 / 冷却 / 升级卡、精英与首领波次、暴击与已选卡牌记录、史莱姆分裂与治疗心拾取、浏览器引擎 `togglePlugin` 启停可逆。

### 实际运行记录（2026-12-16；2026-12-17 游戏化改版后更新）

`npm test`（Node v24.24.0，2026-12-16 基线）：

```
ℹ tests 21
ℹ pass 21
ℹ fail 0
ℹ duration_ms 2315.817674
```

> 2026-12-17 真游戏化改版后：`npm test` **27/27** 通过；`scripts/verify-browser.mjs` 本地与生产地址 **33/33** 通过；服务端 `npm start` + `scripts/verify.mjs` 通过（24 插件）。详见 [`docs/browser-version.md`](docs/browser-version.md)。

`npm start`：

```
2026-12-16 15:59:52 [I] server server listening at http://127.0.0.1:3140
[daily-core] 就绪
```

`npm run verify`（对运行中的服务实测）：

```
✓ GET / -> 200, 3545 bytes
✓ GET /api/status -> tick=45 hp=100/100 wave=1 entities=11
  plugins(21): catalog, input, loop, net, world, ai, collision, combat, enemies, hud, live-mods, lives, pickups, player, progression, status, upgrades, mod-double-enemies, mod-multishot, mod-overdrive, mod-shield
✓ GET /api/snapshot -> 11 entities: bullet, gem, player, shield-aura; hud=7; choices=0
✓ WS ws://127.0.0.1:3140/ws -> 首个快照 tick=46, plugins=21, player.x=480.0
✓ WS 发送 input keys=['d'] -> player.x=495.7（已向右移动）
✓ 验证通过
```

`curl http://127.0.0.1:3140/api/status`：

```json
{"ok":true,"tick":52,"time":1.733,"status":"playing","active":true,"paused":false,"wave":1,"score":10,"bestScore":10,"hp":100,"maxHp":100,"level":1,"xp":0,"xpToNext":6,"kills":1,"entities":10,"choices":0,"clients":0,"plugins":["catalog","input","loop","net","world","ai","collision","combat","enemies","hud","live-mods","lives","pickups","player","progression","status","upgrades","mod-double-enemies","mod-multishot","mod-overdrive","mod-shield"]}
```

无头脚本跑 60 秒（固定种子 20261216）观察平衡：默认插件移动走位约 4~5 级；启用全部 mod 移动走位约 6 级、128 击杀、第 5 波；站着不动启用全部 mod 约 44 秒阵亡。刷怪、升级三选一与死亡结算闭环正常。

> 说明：服务端版的界面正确性通过静态资源检查与 API / WebSocket 端到端测试保证。浏览器版已用 headless Chromium（Playwright）在本地静态服务器与生产地址 https://cordis-arena.vercel.app/ 上实测通过（33 项检查：桌面完整流程 + 手机 390×844 触屏摇杆 / 冲刺 / 卡牌点选，无 JS 报错；截图见 `docs/preview-*.png`），见 `docs/browser-version.md` 与 `scripts/verify-browser.mjs`。

## 实验观察与边界

**效果好的地方**

- 配置树启停非常干净：`disabled: true` 一改，插件不装载，它注册的实体、HUD、升级牌、事件处理一起消失；共 4 个可开关 mod + 1 个动态装卸 mod，玩法差异明显且都在插件面板可见。
- Cordis 的 `inject` 让依赖自动等待，`ctx.inject(['game:upgrades'], ...)` 让 mod 可选地往卡池加牌而不强依赖升级系统；`ctx.effect` 让 catalog / 系统 / blocker / 倍率 / 实体清理全是可逆注册。
- 把系统排序收进 `loop` 的 `(优先级, 名称)` 系统表后，模拟完全确定：插件导入 / apply 顺序变化不影响结果，测试可以逐帧对比快照。
- 通用渲染协议（实体 + `render` 组件 + `hud` / `choices` / `fx` / `plugins`）足够表达全部玩法：新插件加实体、加特效、加卡牌都不需要改网页。

**边界与取舍**

- **客户端仍是「竞技场 / 肉鸽协议」客户端**：它不理解具体插件逻辑，但认识快照协议字段（`entities/render`、`hud`、`choices`、`status`、`fx` 等）。若要做完全不同的游戏类型（卡牌、平台跳跃），需要另写通用渲染器或扩展协议。
- **事件监听顺序不是确定性的**：Cordis `ctx.on` 的监听顺序取决于装载先后，因此有顺序要求的逐帧规则统一改用 `loop.addSystem(name, priority, fn)`；事件只用于「广播事实」（`player-hit`、`bullet-hit`、`enemy-killed`、`level-up`、`control`）。
- **运行中热更新配置**：本实验的核心是配置驱动 + 可逆注册。`live-mods` 用 `ctx.use()` / `fiber.dispose()` 演示运行中动态装卸；`cordis.yml` 的修改默认重启生效（`@cordisjs/hmr` 已在 `vendor/` 但默认关闭，需要 `node-addon-require-builtin` 与开启配置）。`Include` 的 `update()` 也能改配置并把变更写回文件，为避免演示时意外改写 `cordis.yml`，没有在网页暴露这个入口。
- **单世界 / 无鉴权**：所有 WebSocket 客户端共享同一个世界与玩家输入，适合本地演示；没有账号、房间与持久化存储（最高分只存在服务端进程内存）。
- **数值与内容规模**：6 种基础敌人（grunt / runner / tank / slime / spawnling / elite / boss 共 7 类，含动态混沌共 8 类）、9~11 张升级牌（随 mod 变化）、4 个可开关 mod + 1 个动态装卸 mod，已有完整肉鸽循环与游戏化表现，但仍不是商业级内容量。
