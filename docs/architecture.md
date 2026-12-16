# Cordis Arena 架构与插件边界

本文说明这个肉鸽网页游戏如何把「一切皆插件」落到具体代码：哪些是内核、哪些是插件、插件之间怎么协作、边界在哪里、如何扩展与测试。

## 1. 目标与原则

1. **服务端权威模拟**：所有规则在 Node 端按固定 30Hz tick 运行；浏览器只发按键 / 选择 / 控制消息，收快照绘制。
2. **核心尽量薄**：`world`（状态容器）与 `catalog`（插件目录）是唯一的内核服务；玩法规则都在 `plugins/` 下的独立 Cordis 插件里。
3. **一切可逆**：插件所有对外副作用（服务、路由、catalog 登记、循环系统、事件监听、实体、升级牌、加速倍率、护盾 blocker）都通过 `ctx.effect` / `ctx.on` / `provide` 挂在 fiber 上，卸载即撤销。
4. **配置驱动**：`cordis.yml` 是唯一的装配清单；`disabled: true/false` 决定装载，无其它隐藏开关。
5. **确定性**：同一份配置 + 同一种子 + 同一输入脚本，逐帧快照完全一致；便于测试、回放与调试。
6. **客户端通用渲染**：客户端只认识快照协议里的通用结构（实体 + `render` 组件、`hud`、`choices`、`fx`、`plugins`），不认识任何具体插件。

## 2. 启动与装载

`src/main.js` 与 daily-Core 一致：

```
Context
 └─ use(Fs) → use(NodeFs)        // std:fs 文件服务（Include 与 server-static 依赖）
 └─ use(Include, { path: './cordis.yml' })
      └─ 读 YAML → 逐项 import 插件模块 → 按 inject 依赖依次 apply → settle()
```

- 插件用 ES Module 导出 `name` / `inject` / `apply(ctx, config)`（也可 export default 组件对象）；
- `@cordisjs/spec` 负责配置校验与运行时更新；`@cordisjs/include` 把声明树变成一组 `Spec` fiber，并把相对路径按 `cordis.yml` 所在目录解析；
- 依赖缺失的插件 fiber 处于 `PENDING`（例如关掉 `server` 时 `net` / `status` 不激活），不会报错；
- 配置项通过 `apply(ctx, config)` 第二参数传入，每个插件自行给默认值。

## 3. 模块图

```
                                  ┌──────────────────────────────┐
                                  │ 浏览器 public/                │
                                  │ client.js：WS + 键盘 + Canvas │
                                  │ 通用绘制 entities/render、HUD │
                                  │ 卡牌 choices、插件面板 plugins │
                                  └───────────┬──────────────────┘
                     GET / 静态资源           │  WS /ws（JSON 消息）     GET /api/*
              ┌──────────────────────────────┼─────────────────────────────┐
              │ @cordisjs/server-static       │ plugins/status.js           │
              │ （官方插件，fallthrough）      │ /api/status /api/snapshot   │
              └──────────────────────────────┼─────────────────────────────┘
                                             │ plugins/net.js
                                             │ 广播快照 · 转发 input/choose/restart/toggle-live
  ═══════════════════════════════════════════╪═══════════════════════════════════════
  Cordis 进程                                 ▼
   ┌─────────────────────────────────────────────────────────────────────────┐
   │ 内核服务                                                                 │
   │  game:world  实体/组件 Map、seeded RNG、状态字段、HUD、fx、快照、reset   │
   │  game:loop   系统表（priority,name）→ step()；reset 处理器；暂停；interval│
   │  game:catalog 可逆插件登记表（id/name/kind/description）                 │
   │  game:input  多来源按键 → axis() / isDown()                              │
   └───────────────▲─────────────────────────────────────────────▲───────────┘
                   │ inject / ctx.get                             │ ctx.on 事件
   ┌───────────────┴─────────────────────────────────────────────┴───────────┐
   │ 系统插件（plugins/*.js）                                                 │
   │ player(10) → enemies(20) → pickups(25) → ai(30) → combat(35) →          │
   │ overdrive(38) → collision(40) → shield(44) → lives(45) →                │
   │ progression(46) → upgrades(47 reset) → hud(50)                           │
   │ 事件：game/player-hit、game/bullet-hit、game/enemy-killed、              │
   │       game/level-up、game/upgrade-chosen、game/player-damaged、          │
   │       game/over、game/reset、game/after-tick、game/control、game/wave 等 │
   └───────────────────────────────────────▲──────────────────────────────────┘
                                           │ 可逆注册
   ┌───────────────────────────────────────┴──────────────────────────────────┐
   │ Mod 插件                                                                 │
   │ mod-double-enemies   enemies.addSpawnMultiplier(2)                       │
   │ mod-shield           lives.addBlocker(fn) + shield-aura 实体 + 升级牌     │
   │ mod-multishot        player.modExtraShots + 升级牌                        │
   │ mod-overdrive        ai.speed 改写 + 动态 spawn multiplier               │
   │ live-mods            运行中 ctx.use()/fiber.dispose() 装卸 mod-chaos     │
   └──────────────────────────────────────────────────────────────────────────┘
```

## 4. 核心世界模型（`game:world`）

世界服务只提供**通用机制**，不含具体玩法规则：

- **状态字段**：`tick / time / status('playing'|'over') / score / bestScore / hp / maxHp / level / xp / xpToNext / kills / wave / choices / seed`；
- **实体**：`{ id, type, components }`，`id` 按类型自增（`player-1`、`enemy-3`、`gem-12`），`reset()` 归零计数器，保证确定性；
- **组件**：纯数据对象，常用约定：
  - `position {x,y}`、`velocity {x,y}`；
  - `collider {radius}`（碰撞半径）；
  - `render { shape, radius, color, glow, stroke, strokeWidth, opacity, rotation, spin, pulse, pulseSpeed, dash, pointer }`；
  - `health { hp, maxHp }`（客户端通用绘制血条）；
  - 领域组件：`player`、`enemy`、`ai`、`bullet`、`pickup`、`shield`；
- **RNG**：mulberry32；初始种子来自配置 `world.seed`（缺省则随机）；每次 `reset()` 用 `baseSeed + runIndex * 0x9e3779b1` 派生新种子（新一局新随机）；`world.random()/range()/pick()/chance()` 是唯一随机源；
- **HUD 注册表**：`setHud(key, { label, value, hint?, progress?, color?, order? })`，快照里按 order 排序为数组；
- **瞬时特效**：`fx({ kind, ... })`，支持 `burst / ring / text / announce / shake`；每个 tick 开始清空，快照携带本 tick 的特效；
- **暂停**：`choices.length > 0` 时 `world.active === false`；`loop.step()` 只递增 tick 并广播 `after-tick { paused: true }`，不推进时间、不跑系统；
- **`reset()`**：清实体 / HUD / fx / 计数器 / 一局状态，保留 `bestScore`，由 loop 依次执行按优先级排序的 reset 处理器（各插件重建自己的初始实体与计时器）。

### 快照协议

`world.snapshot()` 产出纯 JSON 数据；`net` 在其上追加 `type:'state'`、`serverTime`、`plugins: catalog.list()`：

```json
{
  "type": "state",
  "serverTime": 0,
  "tick": 42,
  "time": 1.4,
  "status": "playing",
  "active": true,
  "paused": false,
  "width": 960,
  "height": 600,
  "seed": 20261216,
  "score": 10,
  "bestScore": 10,
  "hp": 100,
  "maxHp": 100,
  "level": 1,
  "xp": 0,
  "xpToNext": 6,
  "kills": 1,
  "wave": 1,
  "entities": [{ "id": "player-1", "type": "player", "components": { "position": {}, "render": {}, "player": {} } }],
  "hud": [{ "key": "hp", "label": "生命", "value": "100 / 100", "color": "#ff6b81", "progress": 1, "order": 10 }],
  "fx": [{ "kind": "ring", "x": 100, "y": 200, "color": "#ffd166", "radius": 20, "life": 0.3 }],
  "choices": [{ "id": "swift", "name": "疾风之靴", "description": "移动速度 +12%", "icon": "»", "color": "#4be1ff", "rarity": "common" }],
  "plugins": [{ "id": "player", "name": "玩家移动", "kind": "system", "description": "..." }]
}
```

### 客户端通用渲染规则（`public/client.js`）

- **实体**：只画有 `render` + `position` 的实体，按 `render.shape` 选择绘制函数；未知 shape 退化为圆形。`pointer` 在 `rotation` 方向画一个亮点（玩家朝向）；`health` 在 `hp < maxHp` 时画血条；渲染顺序按 `type` 分层（`shield-aura` → `gem` → `bullet` → 其它 → `player`）；位置用指数平滑插值让 30Hz 快照在 60fps 屏幕上顺滑。
- **HUD**：按服务端 `hud[]` 顺序创建 DOM 卡片，支持 `progress` 进度条与 `hint` 小字；服务端删掉 key 客户端就移除卡片（关闭 `hud` 插件后为空）。
- **三选一**：`choices.length > 0` 时显示遮罩与卡片；点击或按 `1/2/3` 发送 `{ type: 'choose', index }`；选牌后对同一等级的重复点击加锁，收到新状态后解锁。
- **结算**：`status !== 'playing'` 时显示结算面板（分数 / 最高 / 等级 / 击杀 / 波次 / 存活时间），按 `R` 或点按钮发送 `{ type: 'restart' }`。
- **插件面板**：按 `plugins[]` 通用渲染 `kind` 徽标（内核 / 系统 / 模组）、名称、id、描述；动态装卸 mod 时列表实时变化。
- **输入**：只把移动键集合 `keys` 发给服务端；`choose / restart / toggle-live` 是协议级控制消息；`input` 插件按来源合并按键，`player` 读取 `axis()`。

## 5. 循环、优先级与确定性

`plugins/loop.js` 提供 `game:loop`：

```js
loop.addSystem(name, priority, fn)      // fn({ dt, tick, time })；返回 disposer
loop.addResetHandler(name, priority, fn) // reset 时按优先级重建各插件状态
loop.step(dt?)                            // 跑一个 tick（测试手动调用）
loop.reset()                              // 新一局：world.reset() → reset handlers → 事件
```

| 优先级 | 系统（name） | 职责 |
| --- | --- | --- |
| 10 | `player` | 读输入移动玩家、边界约束、面朝方向 |
| 20 | `enemies` | 波次推进、计时刷怪（读取 spawn 倍率与上限） |
| 22 | `mod-chaos` | 动态 mod：定时生成混沌敌人 |
| 25 | `pickups` | 周期生成结晶、磁力/漂移吸附与拾取、加经验 |
| 30 | `ai` | 追踪玩家、设置 `render.rotation` |
| 32 | `mod-multishot` | 写 `player.modExtraShots`（派生字段） |
| 35 | `combat` | 子弹移动/过期、自动瞄准开火、子弹命中结算（事件处理器） |
| 38 | `mod-overdrive` | 按时间改写敌人 `ai.speed` |
| 40 | `collision` | 玩家-敌人、子弹-敌人碰撞，发出事件 |
| 44 | `mod-shield` | 维持护盾组件、护盾光环实体跟随、回充 |
| 45 | `lives` | 无敌帧倒计时、受击闪烁透明度 |
| 46 | `progression` | 检查经验升级，发出 `game/level-up` |
| 50 | `hud` | 更新通用 HUD 条目 |

**为什么用优先级系统表而不是 `ctx.on('game/tick')`？**
Cordis 的 `ctx.on` 监听器按注册顺序调用，而多个插件模块是并行 import、按依赖就绪先后 apply 的，apply 顺序不稳定。把有跨插件先后依赖的逐帧规则放进按 `(priority, name)` 排序的系统表，才能保证同一种子 / 输入下逐帧一致。`ctx.on` 仍用于**事实广播**与**控制消息**（同 tick 内触发，不依赖跨插件监听顺序）。

**确定性清单**

- 实体 id 按类型独立计数，快照按 `(type, 数字后缀)` 排序；HUD 按 `(order, key)` 排序；catalog 按 `(kind 等级, id)` 排序；
- 所有随机只来自 `world.random()`；系统 / reset / 升级抽牌顺序固定；
- 子弹、生成计时器全部用固定 `dt = 1/tickRate`，不使用 `Date.now()`；
- `reset()` 派生新种子：`baseSeed + runIndex * 0x9e3779b1`，同一进程第 N 次重开可复现；
- 测试 `test/game-core.test.js` 用脚本化输入跑两遍（含选牌与 reset），断言全部快照与事件序列 `deepEqual`。

## 6. 服务与事件边界

### 服务（`ctx.provide` / `inject`）

| 服务名 | 提供者 | 使用者 | 说明 |
| --- | --- | --- | --- |
| `game:world` | `world` | 几乎所有玩法插件 | 状态、实体、RNG、HUD、fx、reset、快照 |
| `game:catalog` | `catalog` | 所有登记的插件、status、net | 可逆插件目录 |
| `game:loop` | `loop` | 所有系统 / reset 注册者、net | 循环、系统表、reset |
| `game:input` | `input` | `player`、`net` | 多来源按键轴 |
| `game:enemies` | `enemies` | `mod-double-enemies`、`mod-overdrive` | `addSpawnMultiplier` 可逆倍率、`interval/maxEnemies/factor` |
| `game:lives` | `lives` | `mod-shield` | `addBlocker(fn)` 可逆抵挡链 |
| `game:upgrades` | `upgrades` | `combat`、`mod-shield`、`mod-multishot`（可选注入） | 卡池注册 / 抽牌 / 选择 |
| `game:net` | `net` | `status`（可选） | `clients`、`buildState`、`broadcast` |
| `game:liveMods` | `live-mods` | 测试 / 外部 | `enable/disable/toggle/list` |
| `std:server` | 官方 server | `net`、`status`、`server-static`、`server-acl` | HTTP + WebSocket 路由 |
| `std:timer` | 官方 timer | `loop`（`ctx.interval`） | 提供 `ctx.interval/timeout` |

### 事件（Cordis event bus）

| 事件 | 发出者 | 含义 / 监听者 |
| --- | --- | --- |
| `game/level-up` | `progression` | 升级；`upgrades` 监听后抽牌并暂停 |
| `game/upgrade-chosen` | `upgrades` | 玩家选定升级（测试 / 观察） |
| `game/player-hit` | `collision` | 敌人接触玩家；`lives` 监听，先跑 blocker 再扣血 |
| `game/hit-blocked` | `mod-shield` | 护盾抵挡了一次伤害 |
| `game/player-damaged` | `lives` | 扣血（含剩余 hp） |
| `game/over` | `lives` | 本局结束（含分数 / 最高 / 等级 / 击杀 / 波次 / 时间） |
| `game/bullet-hit` | `collision` | 子弹命中敌人；`combat` 监听扣血 / 击杀 |
| `game/enemy-killed` | `combat` | 敌人死亡（含位置、xp、score、kind）；`pickups` 掉落结晶 |
| `game/pickup` | `pickups` | 拾取结晶（xp 已增加） |
| `game/wave` | `enemies` | 波次变化 |
| `game/control` | `net` | 统一控制消息：`{ action: 'choose', index }` / `{ action: 'toggle-live', id }`；`upgrades` / `live-mods` 监听 |
| `game/reset` | `loop` | 新一局 reset 处理器跑完后广播 |
| `game/after-tick` | `loop` | 每 tick 结束；`net` 据此广播快照（暂停时跳过） |

**协作顺序原则**：数值结算类协作走服务（`lives.addBlocker`、`enemies.addSpawnMultiplier`、`upgrades.register`），避免监听顺序依赖；事件用于「已经发生的事实」，监听者只读 / 后续处理，不要求同 tick 监听顺序。

## 7. 插件生命周期：可逆副作用示例

| 插件 | 注册的副作用 | 卸载时如何撤销 |
| --- | --- | --- |
| `world` | `provide('game:world')`；可选登记 catalog | `provide` 由 fiber 自动撤回；`ctx.inject` 子 fiber 卸载自动撤销登记 |
| `loop` | `provide('game:loop')`；`ctx.interval`；catalog 登记 | fiber 自动清除定时器、撤回服务、撤销登记 |
| `player` | catalog、loop 系统、reset 处理器、玩家实体 | 系统 / 处理器 / 登记自动移除；cleanup 删除 `player` 实体 |
| `enemies` | `provide('game:enemies')`、刷怪系统、catalog | cleanup 删除所有 `enemy` 实体；倍率集合随插件销毁 |
| `mod-double-enemies` | `enemies.addSpawnMultiplier(2)` | `ctx.effect` 返回 disposer，卸载即从倍率集合删除 |
| `mod-shield` | `lives.addBlocker(fn)`、catalog、系统、升级牌、光环实体 | blocker disposer、升级牌 disposer；cleanup 删除玩家 `shield` 组件与 `shield-aura` 实体 |
| `mod-chaos`（动态） | catalog、系统、spawned 集合 | `fiber.dispose()` 移除系统 / 登记；cleanup 删除自己生成的敌人 |
| `net` | `/ws` 路由、`after-tick` 监听、`game:net`、catalog | cleanup 关闭所有连接、清输入、`route.dispose()` |
| `status` | 两个 HTTP 路由、catalog | cleanup `route.dispose()` |
| `server-static` | 捕获 `GET /*` 的静态路由（`fallthrough: true`） | 官方实现随插件 fiber 卸载移除路由 |

测试 `test/dynamic.test.js` 验证了 `live-mods` 在运行中 `await toggle('chaos')` 的完整可逆性（catalog 条目、生成实体、卸载后不再刷出）。

## 8. 肉鸽构筑（升级卡池）的插件化

`plugins/upgrades.js`：

- `register(def)`：`def = { id, name, description, icon, color, rarity, weight, apply({ world, player, playerData, rng }) }`，返回 disposer；
- `roll(count = 3)`：按 `id` 排序后按 `weight` 加权无放回抽牌，随机数来自 `world.random()`；
- 监听 `game/level-up`：抽牌 → `world.setChoices(display[])` → 世界进入暂停；
- `choose(index)`：校验 → 应用 `def.apply` → 清空 `choices` → 发 `game/upgrade-chosen` → 下一 tick 恢复运行；
- 若经验溢出，下一 tick `progression` 会再次触发升级。

卡池来源：

| 来源插件 | 卡牌 | 效果 |
| --- | --- | --- |
| `upgrades`（基础） | 疾风之靴 / 生命强化 / 磁力核心 / 应急修复 | 速度 ×1.12 / 最大生命 +20 并回复 20 / 磁力范围 ×1.45 / 回复 35% 最大生命 |
| `combat`（可选注入） | 火力增幅 / 高速射击 | 子弹伤害 +1 / 攻击间隔 ×0.84 |
| `mod-shield`（可选注入） | 护盾扩容 | 护盾上限 +1 并充满 |
| `mod-multishot`（可选注入） | 扇形弹幕 | 每次多 1 枚子弹 |

升级写在玩家实体的 `player` 组件派生字段上（`speed / magnet / upgradePower / upgradeFire / upgradeShots`），每局 `reset()` 由 `player` 重建实体自然清空。`mod-shield` / `mod-multishot` 的 mod 基础效果每 tick 由各自系统维持（`modExtraShots`、护盾组件），卸载时清理，升级栈不残留。

## 9. 动态装卸与热更新边界

- **`live-mods` + `mods/chaos.js`**：`live-mods` 监听 `game/control` 的 `toggle-live`（WS `{"type":"toggle-live","id":"chaos"}` / 网页按 `M`），用 `await import()` 动态载入模块，再 `ctx.use(component)` 创建子 fiber；关闭时 `fiber.dispose()`。子 fiber 卸载自动撤销 `chaos` 注册的 catalog 条目、循环系统与事件，cleanup 删除它生成且仍在场的敌人。
- **为什么不用 `Include.update()` 做网页开关**：`include.update(id, { disabled })` 可行且会把变更写回 `cordis.yml`（journal 机制）。演示里不想让网页操作修改磁盘配置，所以用进程内 `ctx.use()`/`fiber.dispose()` 演示热插拔；配置驱动的启停仍以 `cordis.yml` + 重启为准。
- **HMR**：`vendor/hmr` 与 `cordis.yml` 里的 `hmr` 声明保留但默认 `disabled: true`；开启后可在改插件文件 / 配置时热重载（依赖 `node-addon-require-builtin`，本仓库依赖已具备，但为稳定演示默认关闭）。
- **边界**：动态插件的模块仍须在磁盘上、且依赖已存在的服务（`ctx.use` 时 `inject` 不满足会停在 PENDING）；动态装卸不持久化到 `cordis.yml`，重启后回到配置文件定义。

## 10. 测试矩阵

| 文件 | 关注点 |
| --- | --- |
| `test/smoke.test.js` | 初始 daily-Core 示例：`cordis.test.yml` → `hello` 服务 → 卸载清空 |
| `test/config-tree.test.js` | 配置树装载、服务就绪、catalog 内容、真实 `cordis.yml` 可装载、`disabled` 效果 |
| `test/game-core.test.js` | 逐帧确定性（两遍对比含 reset）、移动 / 边界、刷怪与 AI、碰撞 / 无敌帧 / 死亡 / 最高分 / reset、拾取 → 升级 → 暂停 → 选牌 → 恢复、击杀掉落 |
| `test/mods.test.js` | 双倍敌人数量差、AI 启停位移差、护盾抵挡与回充 vs 裸伤、狂暴加速速度与刷新倍率、扇形弹幕 3 vs 1、卡池按 mod 扩展、HUD / 碰撞关闭 |
| `test/dynamic.test.js` | `liveMods.toggle('chaos')` 动态装载 / 卸载、catalog 可逆、实体清理、可再次启用 |
| `test/server.test.js` | 真实 `cordis.yml` 随机端口 HTTP + WS 全流程（页面、API、输入、升级选择、死亡重开、动态模组）；`bootGame({ server: { port: 0 } })` 冒烟 |

测试辅助 `test/helpers.js` 把配置写成仓库根目录 `.tmp-test-*/game.json`（`.gitignore` 已忽略）后通过 `Include` 装载，返回 `world/loop/input/upgrades/...` 与 `step(n)` / `snapshot()` / `dispose()`，`autoStart: false` 避免真实定时器干扰；测试结束在 `t.after` 里卸载配置树并删除临时目录。

## 11. 扩展指南

### 加一个系统插件

按 README 的示例：导出 `name/inject/apply`，用 `ctx.effect` 包住所有注册，选择合适的优先级放进 `loop.addSystem`；动画 / 外观只写 `render` 组件字段，特效走 `world.fx`，HUD 用 `world.setHud`（如想跟随 HUD 插件生命周期，可在 cleanup 删除自己的 key）；新实体清理放进 `ctx.effect(() => () => ...)`。

### 加一个 mod

- 数值类：注入提供相应服务的插件，调用其 `add*` 方法并返回 disposer；
- 实体类：可复用 `enemy / health / ai / collider / render` 组件，自动接入碰撞、AI、战斗、掉落；需要自定义外观就用客户端已支持的通用 shape / 颜色 / glow / spin / pulse；
- 卡牌类：`ctx.inject(['game:upgrades'], sub => sub.effect(() => upgrades.register(def)))`；
- 记得在 `cordis.yml` 添加声明；如果希望默认开启就放在 mod 区，想关闭就 `disabled: true`。

### 加一个新客户端可显示的元素

不需要改客户端的最小集：新实体（circle/triangle/diamond/square/hex/star/ring + render 字段）、新 HUD 条目（world.setHud）、新升级牌（upgrades.register）、新特效（world.fx 的五种 kind）。若需要新的 UI 语义（例如护盾条以外的图标、对话、商店），再扩展快照协议并在 `public/client.js` 增加对应通用渲染器。

## 12. 已知限制与后续方向

- 单世界、单玩家、无房间 / 鉴权 / 持久化（最高分仅进程内存）；
- 客户端为固定 960×600 竞技场逻辑坐标，移动端仅做了自适应缩放，没有触屏摇杆；
- 没有音效与图片资源（全部程序化绘制）；
- 数值平衡是最小可玩版本；系统扩展点（新敌人原型、Boss、事件房、诅咒 / 遗物）都可以继续以插件形式加入，而不触碰内核与客户端。
