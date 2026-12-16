# Cordis Arena 评估结果（阶段一实测）

> 评估依据：[`evaluation-plan.md`](evaluation-plan.md)
> 评估对象：`cordis-game-lab` commit `4c84be2`（main，`docs/evaluation-results.md` 与 `README.md` 索引为本次评估新增）
> 评估日期：2026-12-16　执行：妍的评估子代理
> 环境：Node v24.24.0 / npm 11.21.3，Ubuntu 22.04（Linux 5.15.0-30-generic x86_64），4 vCPU，3925 MB RAM；本机无可用浏览器。
> 说明：所有数字均为本次实测或仓库现有测试输出；自定义 harness 为一次性脚本（放在 `/tmp`，未提交仓库），关键命令见文末附录。未做的实验单独列出，不编造数据。

## 0. 结论摘要

| 假设 | 结论 | 关键证据（详见各节） |
| --- | --- | --- |
| **H1** 内核极薄、规则不硬编码 | **部分成立** | 服务端游戏代码中 core 538 行 / 玩法插件 1267 行（29.8% / 70.2%）；无伤害公式、升级表、刷新曲线、掉率在 core；但 `world.js` 含 18 行肉鸽状态默认值（hp=100、xpToNext=6 等），关键词粗比例 13.4%，严格 `core_ratio=0` 未达到。只留核心插件可启动、推进 1 tick、干净退出。 |
| **H2** 仅改 YAML 启停产生玩法差异 | **部分成立** | 14 个配置 × 3 种子 = 42 次启动全部成功；base + 13 变体中 12+ 个产生稳定、可区分差异（远超 ≥8）。缺 inject 的插件为 PENDING 不崩溃；重复 id / 未知插件报错含文件行列；但非法 `config` 不校验、不报错（字符串被忽略、`tickRate: abc` 使 `time` 变 NaN）。 |
| **H3** 新增 mod 成本低、影响可度量 | **部分成立** | 临时副本新增 1 个 mod：**1 个新文件 43 行（35 行代码）+ cordis.yml 1 行**（流式写法；常规 2 行），不改核心/测试/前端；同种子验证生命再生 60→66（10s）、catalog 14→15、卡池 6→7。未做 10 个配对种子的完整局结果统计与基线对比。 |
| **H4** 重开、卸载、热重载干净 | **部分成立** | 现有确定性测试通过（含升级与 reset 逐帧 deepEqual）；追加实测 2 个会话 × 20 局 × 120 tick 的 20 个局末 hash 全部一致；19 次 reset 边界无残留（仅 player/gem/shield-aura 与 mod 的 1 条 announce）；20 次 chaos 动态装卸全部可逆；卸载后服务全消失、loop 系统数 0、catalog 0；SIGINT 退出码 0、端口释放。**HMR 与 20 次 disable→enable 堆内存增长未测。** |
| **H5** 性能与延迟可接受 | **部分成立** | 默认 21 插件：启动中位 794 ms；5 s tick 增量 151（30.12 Hz）；WS 广播 90 条/3 s（29.97 Hz），间隔中位 33.34 ms / p95 35.71 ms；首包延迟中位 6.04 ms / 最大 15.26 ms；快照约 10–13 KB；RSS 就绪 95–97 MB、30 s 后约 108 MB。10/50/100 空插件每 1000 tick 耗时 6.96/9.86/11.91 ms（线性，远低于 1 ms/tick）。**基线 A/B、150 实体 × 10,000 tick 基准未做。** |
| **H6** 可测试、故障可隔离 | **部分成立** | `npm test` 18/18 通过（约 2.5 s），覆盖配置树、确定性、核心规则、mod 差异、动态装卸、HTTP/WS 冒烟；故障配置与卸载契约有手工实测，但未全部自动化；错误顶层信息偏简略，非法 config 无校验。 |
| **H7** 开发体验与代码规模 | **部分成立** | 全仓库（不含 vendor）34 个文件、3962 行非空非注释代码；新增 mod 成本低（1 文件 43 行 + 1 行 YAML）；新升级卡约 11 行数据。**无人类 1–5 评分、无基线 A/B 对照。** |
| **H8** 信任边界被验证并如实声明 | **部分成立** | 无 `inject` 插件可读 `process.env`、`fs.readFileSync`、全局 `process`，并用 `ctx.get('game:world')` 直接拿到世界服务与 seed；`!!js` 配置表达式会被求值（实测 seed 42）。未发现文档声称“安全沙箱”，但 README / architecture 也**没有明确写出“可信本地 mod、inject 不是沙箱、!!js 仅限可信配置”**。 |

**总评（按评估方案的 Go / Conditional / No-go 判据）：Conditional（有条件通过，倾向进入 Phase 2）。**
核心架构承诺（配置启停、可逆插件、确定性、mod 低成本、性能绝对值）均得到实测支持，肉鸽冒烟闭环由 18 个自动测试 + `npm run verify` 覆盖；但按方案严格判据，H1 有硬编码状态默认值、H2 非法配置无校验、H4 的 HMR/内存、H5 的基线对比、H6 的部分契约、H7 的人类评分、H8 的文档声明仍未闭合，应在 Phase 2 前补齐（见 §10）。

---

## 1. 环境与基线确认

- `git rev-parse HEAD` = `4c84be2ef8c2ea7bda37bb7b0d98c706075e564d`
- Node `v24.24.0`；4 核；内存总计 3925 MB；3140 端口测试前空闲。
- `npm test`：18 tests / 18 pass / 0 fail，`duration_ms ≈ 2508`（首次基线运行）。
- `npm start` 默认配置：`server listening at http://127.0.0.1:3140`，输出 `[daily-core] 就绪`，`/api/status` 返回 21 个插件。
- `npm run verify`：通过（`GET /` 200，3545 bytes；`/api/status`、`/api/snapshot` 正常；WS 首包 tick=380、plugins=21、player.x=480.0；发送 `input keys=['d']` 后 player.x=495.7）。
- 无浏览器环境：未做真实浏览器渲染/交互截图，客户端行为由静态资源检查、HTTP/WS 测试与代码审查覆盖。

---

## 2. H1 架构承诺：插件数量、代码比例与核心纯度

### 2.1 插件数量与分类（`cordis.yml`）

`cordis.yml` 共 37 条声明：

| 分类 | 数量 | 明细 |
| --- | --- | --- |
| 官方基础设施（启用） | 10 | `logger`、`logger-console`、`env`、`timer`、`http`、`http-socks`、`server`、`server-acl`、`package-manager`、`server-static` |
| 官方可选（默认 `disabled: true`） | 6 | `server-echo`、`server-proxy`、`cli`、`cli-cordis`、`fs-memory`、`hmr` |
| 游戏内核 core | 6 | `world`、`catalog`、`loop`、`input`、`net`、`status` |
| 游戏系统 system | 11 | `player`、`enemies`、`ai`、`collision`、`combat`、`pickups`、`progression`、`upgrades`、`lives`、`hud`、`live-mods` |
| 静态 mod | 4 | `mod-double-enemies`、`mod-shield`、`mod-multishot`、`mod-overdrive` |
| 动态 mod（不在 yml，运行中由 `live-mods` 加载） | 1 | `plugins/mods/chaos.js` |

运行态 `/api/status` 的 `plugins` 数组为 21 项（6 core + 11 system + 4 mod；`net`/`status` 在默认配置中已启用）。插件源文件共 23 个（`plugins/*.js` 18 个含示例 `hello.js`、`plugins/mods/*.js` 5 个），游戏实际使用 22 个（`hello.js` 仅供 smoke test）。

### 2.2 LOC 统计（非空非注释代码行；不含 `vendor/` 与文档）

方法：逐文件去掉 `//`、`/* */` 与空行后计数，脚本见附录。

| 分组 | 文件 | 原始行 | 代码行 |
| --- | --- | ---: | ---: |
| 入口 | `src/main.js` | 40 | 32 |
| 游戏内核 core | `world/catalog/loop/input/net/status`（6 个） | 586 | 506 |
| 游戏系统 system | `player/enemies/ai/collision/combat/pickups/progression/upgrades/lives/hud/live-mods`（11 个） | 1148 | 1002 |
| mod | `mods/*.js`（5 个） | 316 | 265 |
| 客户端 | `public/client.js` + `index.html` + `style.css` | 1469 | 1295 |
| 测试 | `test/*.js`（7 个） | 965 | 810 |
| 脚本 | `scripts/verify.mjs` | 63 | 52 |
| **合计** | 34 个文件 | **4587** | **3962** |

服务端游戏代码（入口 + core + system + mod）= 538 + 1002 + 265 = **1805 行**，其中：
- **core（含 `src/main.js`）：538 行，占 29.8%**
- **玩法插件（system + mod）：1267 行，占 70.2%**
- 玩法插件 / core = **2.36 倍**。

### 2.3 核心规则扫描（`core_ratio`）

对 `src/main.js` + 6 个 core 插件做关键词扫描（`hp|maxHp|damage|xp|xpToNext|upgrade|drop|spawn|elite|seed|level|wave|kills|score|choices`）：

- 命中 72 行 / 538 行 = **13.4%**（宽口径：包含状态存取）。
- 人工复核：命中行几乎全部是 `world.js` 的肉鸽状态 schema（getter/setter/snapshot）与 `status.js` 的透传字段，以及 `loop.js` 中 `choices` 暂停判断 1 行；**没有**伤害公式、升级卡定义、敌人刷新曲线、掉落表、波次难度公式（这些分别在 `combat`、`upgrades`、`enemies`、`pickups`、`progression`、`lives` 插件中）。
- **真正的硬编码玩法常量/默认值**：`plugins/world.js` 第 47–54 行与 165–173 行的初始 `hp: 100`、`maxHp: 100`、`level: 1`、`xpToNext: 6`、`wave: 1` 等，共 **18 行**；严格口径 `rule_loc/core_loc = 18/538 = 3.3%`。`lives` 会在 apply/reset 时用 `config.maxHp` 覆盖 maxHp，但 `world` 核心仍保留这组默认值。
- 只留核心插件（禁用全部 system/mod/net/status/server 等）实测：`world/catalog/loop/input` 正常启动，`snapshot` 为 0 实体 0 HUD，手动 `loop.step()` 后 `tick=1, time=0.03333`；dispose 后服务全部消失，无报错。

**H1 判定：部分成立。**「规则/公式/内容表不硬编码在核心」成立；但「核心无玩法常量、`core_ratio=0`」不成立（18 行肉鸽状态默认值 + 状态 schema 耦合，严格 3.3%、宽口径 13.4%）。如果按方案「≤5% 且逐行说明」的口径，3.3% 可算擦边满足，但硬编码状态字段仍是设计债。

---

## 3. H2 仅改 YAML 启停：配置矩阵与错误配置

### 3.1 玩法配置矩阵（14 配置 × 3 种子）

方法：用真实 `cordis.yml`，仅通过 `patches` 改 `disabled`（等价于改 yml 的 `disabled: true/false`，1 个文件、每个配置 1–5 个字段、0 代码），关闭 `server` 与自动 tick；固定种子 `20261216 / 42 / 777888`，固定 bot（每 240 tick 循环 `d → s → a → a+w → w+d`），遇到三选一总选第 1 张，最多跑 600 tick（20 s）或至死亡。所有 42 次启动均成功，20 s 内该 bot 均未死亡（无崩溃、无未处理错误）。

| 配置 | 状态/级别/击杀/得分（3 种子） | 观测量与差异（相对 base） |
| --- | --- | --- |
| `base`（关 4 mod） | playing×3；Lv 2/2/2；击杀 14/15/15；得分 140/160/150；HP 100/120/100；catalog 15；HUD 7；各选 1 张牌 | 基线：3 种子均正常刷怪、击杀、掉落、升级、选牌 |
| `no-enemies` | playing；Lv 1/2/1；击杀 0/0/0；得分 0；wave 1 | 零击杀零得分；无敌人实体；catalog 14；仅靠环境结晶偶尔升级 → **独立差异** |
| `no-ai` | playing；击杀 15/14/13；catalog 14 | 20 s 怪物多被远程击杀，矩阵中数值差小；`test/mods.test.js` 实测：无 AI 时 `enemy-1` 位置 1 s 内位移 0，有 AI 时位移 >20 px → **独立差异（测试佐证）** |
| `no-collision` | playing；HP 100/100/100；击杀 0/0/0；得分 0；敌人数 15/15/15；wave 2 | 子弹与接触碰撞失效，敌人堆积不受伤 → **独立差异** |
| `no-combat` | playing；HP 14/68/10；击杀 0；catalog 14 | 不射击、无击杀得分，会持续掉血（20 s 未死）→ **独立差异** |
| `no-pickups` | playing；Lv 1/1/1；击杀 15/15/14；得分 155/165/145 | 有击杀但无掉落无结晶，不升级、实体数仅 1–4 → **独立差异** |
| `no-upgrades` | playing；Lv 2/2/2；击杀 14/14/15；选牌 0/0/0 | 仍正常升级（progression 有效），但从不暂停、无构筑牌，`upgrade-chosen` 为 0 → **独立差异** |
| `no-progression` | playing；Lv 1/1/1；击杀 14/14/15 | 永远 1 级，无升级事件 → **独立差异** |
| `no-hud` | playing；HUD 0/0/0（其余同 base 近似） | 快照 `hud=[]`，网页顶部 HUD 空 → **独立差异** |
| `mod-double-enemies` | playing；Lv 3/3/2；击杀 28/26/30；得分 295/275/325；catalog 16 | 击杀/得分约 ×2，升级更快；含 mod 目录项 → **独立差异** |
| `mod-shield` | playing；Lv 2/2/2；击杀 14/15/15；catalog 16 | 含 `shield-aura` 实体；种子 20261216 抽到 `shield_cap`；受伤先扣护盾 → **独立差异** |
| `mod-multishot` | playing；Lv 2/2/2；击杀 12/15/15；catalog 16 | 种子 20261216 抽到 `spread`、快照 11 枚子弹 vs base 2 枚；`test/mods.test.js` 首次齐射 3 枚 vs 1 枚 → **独立差异** |
| `mod-overdrive` | playing；Lv 2/2/2；击杀 15/17/17；得分 155/190/170；catalog 16 | 20 s 内差异较小（击杀 +0~2）；`test/mods.test.js` 10 s 时 spawn factor >1.1、敌人速度最大倍率 >1.15，关闭后恒为 baseSpeed → **独立差异（测试佐证）** |
| `all-mods` | playing；Lv 3/3/3；击杀 28/30/30；得分 300/320/320；catalog 19 | 4 个 mod 叠加，弹药/敌人/护盾/击杀均放大 → **组合差异** |

「仅改 YAML（disabled）可获得的独立玩法差异」：**≥ 12 个**（12 个单变体 + all-mods 组合），全部无启动失败，满足「≥8 配置按预期方向产生独立差异」。

### 3.2 错误配置（6 例）

| 用例 | 结果 | 报错/行为 |
| --- | --- | --- |
| 未知插件 `./plugins/does-not-exist.js` | 启动失败 | 顶层 `AggregateError: 1 of 4 specs failed`；内部 `ModuleNotFoundError: Cannot find module '.../plugins/does-not-exist.js' (at name, /tmp/.../unknown.yml:9:9)`，有文件行列与字段名，但顶层信息不直接显示路径 |
| 缺 inject：声明 `player` 但不声明 `input` | 启动成功 | `player` 停在 PENDING：catalog 仅 `catalog/loop/world`，无 player 实体，无崩溃；其余核心正常 |
| 重复 id：两个 `id: world` | 启动失败 | `ConfigFileError: failed to validate config file ... - duplicate id "world" (at .../duplicate-id.yml:7:7)` 精确到 id 与行列 |
| 非法 config（标量）：`world.config: hello` | **启动成功，无报错** | 配置被当作空对象使用默认值，无 schema 校验、无警告 |
| 非法 config（值）：`loop.config.tickRate: abc` | **启动成功，无报错** | `loop.dt = NaN`；手动 `step()` 一次后 `world.time = NaN`（模拟被污染） |
| YAML 语法错误（未闭合 `[`） | 启动失败 | `ConfigFileError: failed to parse ... Flow sequence ... (at .../yaml-syntax.yml:5:1)` 含行列 |

**H2 判定：部分成立。** 配置矩阵启停与玩法差异充分成立；依赖缺失 PENDING、重复 id / 未知模块 / YAML 语法错误定位成立。但插件 config 没有 schema 校验，非法 config 静默接受并可能产生 NaN；未知插件的顶层错误包装也不够友好。

---

## 4. H3 新增 mod 成本与效果验证

在 `/tmp` 临时副本（完整复制仓库）中新增一个 mod：**生命再生**（每 1.5 s 回复 1 点生命，并向卡池注册「再生强化」卡）。

- 改动量：**新增 1 个文件 `plugins/mods/regen.js`（43 行原始行 / 35 行代码）+ `cordis.yml` 追加 1 行**：`- { id: mod-regen, name: './plugins/mods/regen.js' }`（若按仓库常规多行格式为 2 行）。**不改核心、测试、前端、其它插件**（`git diff --numstat`：`plugins/mods/regen.js` 新增，`cordis.yml` +1 行）。满足方案「≤2 文件、≤80 行、不改核心」。
- 验证（同种子 12345，禁用敌人，把玩家 HP 设为 60，跑 300 tick = 10 s）：

| 配置 | 10 s 后 HP | catalog 含 `mod-regen` | 卡池数（含 `regen_plus`） | catalog 数 |
| --- | ---: | --- | ---: | ---: |
| `mod-regen` disabled | 60 | false | 6（无） | 14 |
| `mod-regen` enabled | **66** | **true** | **7（有）** | **15** |

以 1.5 s 间隔回复 6 次正好 60→66；禁用后完全回到基线。临时副本与测试文件已清理。
- **未做**：10 个配对种子的完整局结果（存活时长、击杀、构筑、得分、build 多样性）与基线 B/A 对比；因此 H3 的成本与「可度量影响」成立，「平衡统计方向预注册」未验证。

---

## 5. H4 确定性与重开/卸载

### 5.1 现有自动化测试（已通过）

- `test/game-core.test.js`：同种子 `777888` + 同输入脚本（240 tick 含 4 次选牌 + `loop.reset()` 后再跑 60 tick + 再选牌）在两遍运行中**所有快照与事件序列 `deepEqual`**；覆盖移动/边界、刷怪/AI、碰撞扣血/无敌帧/死亡结算/最高分保留/reset、拾取→升级→暂停→非法选择拒绝→选牌生效、自动射击击杀掉落。
- `test/dynamic.test.js`：运行中 `toggle('chaos')` 启用→catalog 登记→生成 chaos 星形敌人→再次 toggle 卸载→catalog 撤销、已生成 chaos 敌人被清理、继续 120 tick 不再生成→再次启用仍可生成。

### 5.2 追加实测：20 局重开 × 2 会话

默认配置（含 4 mod），种子 `20261216`，每局固定 bot 跑 120 tick（4 s，选牌取第一张），每局之间 `loop.reset()`：

- 两个独立会话（各自新建 Cordis 实例）的 **20 个局末快照 hash 全部一致**：第 1 局 `8040715c05bf45d8`，第 20 局 `27e4a35360011447`（两会话均同）；20 个 hash 互不相同，符合设计：`reset()` 派生新种子 `baseSeed + runIndex * 0x9e3779b1`，每局新随机。
- 19 次 reset 边界状态全部干净：`status=playing, tick=0, hp=100, level=1, score=0, kills=0, wave=1, choices=0`；实体仅 `player×1 + gem×3 + shield-aura×1`，无残留 enemy/bullet；`fx` 仅 mod-double-enemies 在 `game/reset` 发出的 1 条 announce；HUD 7 条。plugin 的 reset 处理器能重建各自初始状态，无累积实体或计数器。
- 20 次 `liveMods.toggle('chaos')` 开/关全部可逆（每次开后有 catalog 条目、关后无）。

### 5.3 卸载与退出

- 卸载配置树后 `ctx.get('game:world'|'game:catalog'|'game:loop'|'game:input'|'game:enemies'|'game:lives'|'game:upgrades'|'game:liveMods')` 全部为 `false`；`loop.systemCount = 0`，`catalog.count = 0`；无未处理 rejection。
- 真实服务器连续 3 次启动并 `SIGINT`：退出码均为 **0**，退出耗时 54.7 / 80.5 / 69.5 ms，端口均释放，重启正常。

### 5.4 未测项

- `hmr` 5 次改插件热更新 + 1 次语法错误回滚（`hmr` 默认 disabled，且需另配开发流程）。
- 20 次 disable→enable + 20 局重开的 `heapUsed` 增长（GC 稳定后比较）；本次只做了功能可逆验证，未采样堆内存。

**H4 判定：部分成立。** 确定性、死亡重开/新局、卸载清理、动态装卸与优雅退出均成立；HMR 与长期内存曲线未验证。

---

## 6. H5 性能、延迟与内存

### 6.1 真实服务器（默认配置，21 插件）

| 指标 | 实测 |
| --- | --- |
| 启动到 `[daily-core] 就绪`（3 次） | 767.6 / 794.3 / 1201.8 ms，中位 **794.3 ms**；3/3 `/api/status` 正常、21 插件 |
| 优雅退出（SIGINT） | 退出码 0；耗时 54.7–80.5 ms；端口释放 |
| tick 频率（5 s） | tick 32 → 183，增量 **151** / 5.014 s = **30.12 Hz**（预期 30 Hz） |
| WS 广播（3 s，1 客户端） | 90 条消息，首尾 tick 222→311（89 tick）；**29.97 条/s**；间隔中位 **33.34 ms**，p95 **35.71 ms**，最大 44.89 ms |
| 快照大小 | `/api/snapshot` 10,386 bytes（18 实体/7 HUD/21 插件）；WS 首包 10,024–11,245 bytes；流中位 11,495 bytes（10,269–12,918）。30 Hz 下约 **345 KB/s 每客户端** |
| HTTP `/api/snapshot` 延迟（20 次顺序请求） | 中位 **7.30 ms**，p95 / 最大 **11.24 ms** |
| WS 连接→首帧 state 延迟（5 次，含 TCP/握手/首包） | 5.96 / 6.04 / 6.04 / 7.80 / 15.26 ms，中位 **6.04 ms**，最大 15.26 ms |
| 内存（RSS，`ps -o rss=`） | 就绪时 95–97 MB（3 次：96,952 / 96,172 / 95,048 KB）；运行 1 s 100,028 KB；约 30 s 110,448 KB；随后采样持平 |
| VSZ | 约 1.5 GB（Node 虚拟地址空间保留） |
| `npm run verify`（运行中执行） | 通过：`GET /` 200 / 3545 bytes；`/api/status` tick=379 hp=100/100 wave=1 entities=29 plugins=21；`/api/snapshot` 29 实体 types=bullet,enemy,gem,player,shield-aura；WS 首包 tick=380 player.x=480.0；输入 `d` 后 player.x=495.7 |

### 6.2 空插件扩展开销（补充实验）

在同一 15 个游戏核心/系统插件（无 mod、无 net/status）基础上追加 N 个空插件（`export const name='eval:noop'; export function apply(){}`），每个 N 起独立进程跑 3 次取中位数；`loop.step()` 手动跑 1000 tick 计时（取两次的较小值）：

| 空插件数 | 启动（中位） | RSS（中位） | 1000 tick 耗时（中位） | 折合每 tick |
| ---: | ---: | ---: | ---: | ---: |
| 10 | 168.4 ms | 73,132 KB | 6.96 ms | 0.0070 ms |
| 50 | 241.1 ms | 77,368 KB | 9.86 ms | 0.0099 ms |
| 100 | 366.5 ms | 89,656 KB | 11.91 ms | 0.0119 ms |

10→100 空插件：启动约 +2.2 ms/插件（近似线性），RSS +约 16 MB，每 tick 增幅约 **0.005 ms**（远低于方案阈值 1 ms/tick，且无超线性）。注意这是 15 插件子集，非完整默认配置。

### 6.3 未做项

- **基线 A（单文件/少模块单体）与基线 B（单插件内联）没有实现**，因此没有「多插件相对基线 tick 退化 ≤ max(2×, 1ms)」对比。
- 未做 150 实体 × 10,000 tick × 3 次 的固定负载基准与 CPU 热点分析。
- 未测输入→画面端到端同步延迟（只测了 WS 首帧与广播间隔）；未做 GC/heap 长期泄漏测试。

**H5 判定：部分成立。** 当前默认配置的绝对性能指标在本地预算内（30 Hz 稳定、首包 ~6 ms、快照 ~11 KB、RSS ~108 MB、启动 <1.3 s、空插件近线性）；相对基线与重负载基准未验证。

---

## 7. H6 可测试性、可调试性与故障隔离

- 自动化测试：`node --test test/*.test.js` = 18 个用例、18 通过、0 失败、约 2.5 s。覆盖：
  - 配置树装载、服务就绪、catalog 内容、真实 `cordis.yml` 可装载、`disabled` 不装载；
  - 逐帧确定性（含 reset）、移动/边界、刷怪/AI、碰撞/无敌帧/死亡/最高分/reset、拾取→升级→暂停→选牌、击杀掉落；
  - 4 个 mod 的独立效果与卡池扩展、AI/HUD/碰撞启停；
  - 动态 `chaos` 装卸可逆；
  - 真实服务器 HTTP/WS 全流程（静态页、API、输入、升级、死亡重开、动态模组）。
- 契约测试：`smoke.test.js` 对示例 `hello` 服务做了「装载→可用→卸载→消失」断言；游戏服务中 `config-tree` 断言服务就绪与禁用后 `game:upgrades` / `game:liveMods` 为 undefined，`dynamic` 断言 chaos 目录/实体可逆；本次 H4 手工验证了全部 8 个服务卸载后消失、loop 系统数 0、catalog 0。**但仓库测试里没有为每个公开服务单独写「装载→可用→卸载→消失」契约测试。**
- 故障隔离：缺 inject → PENDING 不崩溃；未知插件/重复 id/YAML 语法错 → 启动失败并带文件行列；但 **非法 config 不校验**（§3.2），且未知插件顶层错误只显示 `1 of 4 specs failed`（内部 error 才带路径）。
- 配置矩阵自动化：仓库测试中有部分启停测试（config-tree、mods.test 的 HUD/碰撞/AI），未覆盖完整 10+ 配置矩阵与 4 个错误配置；本次用手工 harness 覆盖。
- 调试性：`/api/status`、`/api/snapshot`、catalog/HUD 插件面板、完整错误堆栈可用；没有内置时间旅行/回放 UI 或日志导出命令。

**H6 判定：部分成立。** 测试质量与核心故障隔离不错，但契约测试/错误配置自动化/配置校验仍有缺口。

---

## 8. H7 开发体验与代码规模

- 代码规模：见 §2.2，34 个文件 / 3962 行代码（其中客户端 1295 行、测试 810 行、服务端游戏逻辑 1805 行）。
- 新增 mod：1 个插件文件 43 行（35 行代码）+ yml 1 行（流式）或 2 行，不改核心；实测在数分钟内完成并验证（无人类计时/评分，故只报告客观成本）。
- 新增升级卡：
  - 基础卡写在 `plugins/upgrades.js` 的 `ctx.effect(() => register({...}))` 数据结构中，每张约 11 行；
  - mod 卡通过 `ctx.inject(['game:upgrades'], sub => upgrades.register({...}))` 注册，约 11 行，不改基础卡池与核心；关闭 mod 时自动撤销。
- 可复用 API：`world.createEntity` + 通用 `render` 组件即可让客户端显示新实体；`world.setHud` / `world.fx` / `upgrades.register` 无需改前端。
- **未做**：2–3 名评估者 1–5 分评分（理解依赖图、改规则、写 mod）、与基线 A/B 的开发耗时对比、学习效应控制。

**H7 判定：部分成立。** 客观规模与扩展成本数据支持「低门槛」；主观评分与基线对比未验证。

---

## 9. H8 信任边界与安全反证

反证插件（不声明 `inject`，仅 `apply(ctx)`）实测结果：

- `process.env.HOME` 读取成功（`/root`），`process.env.PATH` 长度 134；
- `fs.readFileSync('/etc/hostname')` 成功读取主机名；
- `globalThis.process` 可访问；
- `ctx.get('game:world')` 返回世界服务且可读到 seed `424242`（无需 `inject`）；`ctx.get('game:catalog')` 同样可取（当时 `loop` 尚未 apply，故为 false，说明与服务装载时机有关，但不是权限隔离）；
- 配置表达式 `!!js` 可用：yml 中 `seed: !!js 41 + 1` 实际得到 42；源码 `@cordisjs/spec` 用 `with (ctx) return eval(expr)` 求值，与 Node 同进程。
- 文档核对：在 `README.md`、`docs/architecture.md` 中搜索 `trust|信任|沙箱|sandbox|安全|!!js|可信` **无匹配**；没有声称安全沙箱（因此不算「虚假声明」），但也没有明确声明信任模型。新复制进来的调研/评估文档提到“建议信任模型为本地可信 mod、`!!js` 仅限可信配置”，但那只是研究建议，不是实现文档的边界声明。

**H8 判定：部分成立。** 反证成功：Cordis `inject` 是依赖/生命周期机制，不是权限沙箱；插件与配置表达式拥有完整 Node 权限。文档未谎称安全，但 README/architecture 缺少显式的信任边界与 `!!js` 风险声明（建议在 README/architecture 增加一段：仅运行可信本地插件与可信配置，不运行不可信 mod；后续再考虑 Worker/WASM 沙箱）。

---

## 10. 局限、效度威胁与后续实验

### 10.1 本次评估的局限

1. **没有基线与对照**：方案中的基线 A（单文件/少模块单体）和基线 B（单插件内联）未实现，因此「插件化相对基线的开销与开发效率」没有直接对照；本报告只有绝对数据和自身前后对比。
2. **无浏览器/无人类试玩**：界面只做了静态资源检查、端到端 API/WS 测试与代码审查，没有真实浏览器截图、帧率、可玩性与操作手感评分。
3. **样本与时间有限**：H2 每配置 3 种子 × 20 s；H4 每个会话 20 局 × 4 s；H5 只测默认配置与 15 插件子集的空插件缩放；未做 10,000 tick、150 实体、100+ 插件、深层依赖链、HMR 与长期内存/GC。
4. **单机单次测量**：性能数字为同机单进程串行测量，未做多轮交替/置信区间；启动时间有 1 次 1.2 s 的抖动。
5. **作者偏差**：评估与实现均在同一仓库/同一代理环境下完成，存在熟悉度偏差；H3 的“耗时”未由独立人类计时。
6. **配置矩阵使用 `Include` patches**：等价于改 `cordis.yml` 的 `disabled`，但没有逐配置真实重启 `npm start`（由 3 次真实启动 + 42 次配置装载弥补）。

### 10.2 建议的后续实验（按优先级）

1. **补基线 A/B**：分别实现同规则的少模块单体和单插件内联版本，跑 H5 的 150 实体 × 10,000 tick × 3 次与 H3 的 10 配对种子，量化「Cordis 框架开销」与「多插件边界开销」。
2. **H3 平衡统计**：实现 M1–M3 三类 mod（新升级包、精英敌人词条、风险收益修饰）在 10+ 固定配对种子下比较存活、击杀、等级、得分、build 多样性，并事先预注册方向；H4 扩展 50–100 种子与人类试玩。
3. **H4 生命周期补测**：开启 HMR（含 5 次成功改文件 + 1 次语法错误回滚）记录 applied/aborted/skipped 与耗时；20 次 disable→enable + GC 后 `heapUsed` 3 轮。
4. **配置校验与诊断**：给插件导出 `Config` schema（或在 `apply` 前校验 config 类型/数值），让非法 config 在启动时报错并带 `id`/字段/行号；改进未知插件的顶层错误信息；把 4 类错误配置加入自动化测试。
5. **H1 核心去领域化**：把 `world` 中的肉鸽状态字段/默认值（hp、xpToNext、wave 等）移到 `lives/progression/enemies` 插件或可配置 schema，使 core 真正只剩实体容器、RNG、时钟、快照原语；或明确接受现状并记录 `core_ratio` 口径。
6. **H8 文档与隔离**：在 README/architecture 写明「本地可信插件/配置」信任边界与 `!!js` 风险；原型验证 Worker/WASM 沙箱与能力桥的成本。
7. **性能与规模**：默认配置长稳（30–60 分钟）内存/丢帧监控，100+ 插件与深层依赖链加载/HMR 耗时，事件驱动 vs 优先级系统表、`waterfall` vs 服务调用的对比。
8. **第二类型 demo**：用沙盒/策略类最小 demo 复测通用渲染协议与插件粒度，检验本结论是否只适用于肉鸽。

---

## 附录：复现命令与关键脚本说明

> 环境：`export PATH=/root/.pots/node/bin:$PATH`，仓库根目录执行。以下为本次实测使用的最小命令/方法；一次性 harness 未提交仓库，可按说明在 `/tmp` 重建。

### A. 基础验证

```bash
cd /root/.pots/bots/xiaoguo/workspace/cordis-game-lab
npm test                       # 18 tests / 18 pass
npm start &                    # 等待 "[daily-core] 就绪"（约 0.8 s，端口 3140）
curl -s http://127.0.0.1:3140/api/status
curl -s http://127.0.0.1:3140/api/snapshot | wc -c
npm run verify                 # 页面 + /api + WS 输入实测
kill -INT $!                   # 退出码 0，端口释放
```

### B. tick 频率 / 心跳 / 内存

```bash
# tick 频率：间隔 5 s 取两次 /api/status 的 tick 差（本次 183-32=151 / 5.014s = 30.12Hz）
watch_tick() { curl -s http://127.0.0.1:3140/api/status | node -pe 'JSON.parse(require("fs").readFileSync(0)).tick'; }
# RSS：
ps -o rss=,vsz= -p <PID>
```

WS 首包与广播统计（Node 24 内置 WebSocket，无额外依赖）：

```js
const t0 = performance.now()
const ws = new WebSocket('ws://127.0.0.1:3140/ws')
ws.addEventListener('message', (ev) => {
  console.log('first state ms =', performance.now() - t0, 'bytes =', ev.data.length)
  ws.close()
})
```

### C. 配置矩阵 / 错误配置（Node ESM）

使用仓库已安装的依赖（脚本放在仓库内或用 `node_modules` 软链到 /tmp）：

```js
import { Context } from 'cordis'
import Fs from '@cordisjs/fs'
import NodeFs from '@cordisjs/fs-node'
import Include from '@cordisjs/include'
import { Spec } from '@cordisjs/spec'
// 在仓库根目录运行，用真实 cordis.yml + patches 仅改 disabled/config
const ctx = new Context()
await ctx.use(Fs); await ctx.use(NodeFs)
const include = await ctx.use(Include, {
  path: './cordis.yml',
  patches: [
    { id: 'server', disabled: true },
    { id: 'logger-console', disabled: true },
    { id: 'loop', config: { tickRate: 30, autoStart: false } },
    { id: 'world', config: { width: 960, height: 600, seed: 20261216 } },
    // 例：{ id: 'mod-shield', disabled: true }
  ],
})
await include.ctx[Spec.hostKey].settle()
const world = ctx.get('game:world'), loop = ctx.get('game:loop'), input = ctx.get('game:input')
const upgrades = ctx.get('game:upgrades')
for (let i = 0; i < 600; i++) {
  input.setKeys('bot', keysAt(i)) // 固定移动脚本
  loop.step()                     // 注意：不要传 1，否则 dt 会被覆盖为 1
  if (world.choices.length && upgrades) upgrades.choose(0)
  if (world.status !== 'playing') break
}
await include.ctx.fiber.dispose(); await ctx.fiber.dispose()
```

错误配置可用临时 yml（绝对路径引用插件）在 `/tmp` 生成：未知插件、缺 inject（声明 player 但无 input）、重复 id、标量 config、`tickRate: abc`、YAML 语法错误。

### D. H3 新 mod 验证

```bash
cp -a cordis-game-lab /tmp/cordis-mod-test   # 仓库约 23 MB（含 vendor/node_modules）
# 新增 plugins/mods/regen.js（43 行）并在 cordis.yml 追加：
# - { id: mod-regen, name: './plugins/mods/regen.js' }
# 用同种子 12345、禁用敌人、setHp(60) 后跑 300 tick，对比 disabled / enabled：
# disabled: hp=60, catalog=14, cards=6；enabled: hp=66, catalog=15, cards=7（含 regen_plus）
rm -rf /tmp/cordis-mod-test
```

### E. LOC 统计

```bash
# 本次使用去掉 // 与 /* */ 和空行后的计数脚本；核心公式：
# code_line = 去注释后 trim() 非空的行；core = src/main.js + world/catalog/loop/input/net/status
# 关键词扫描正则：/\b(hp|maxHp|damage|xp|xpToNext|upgrade|drop|spawn|elite|seed|level|wave|kills|score|choices)\b/i
```

### F. 本次评估结果原始数据落盘（临时，未提交）

- `/tmp/cordis-eval/results/h2.json`（14 配置 × 3 种子状态向量）
- `/tmp/cordis-eval/results/h2-errors.json`（6 错误配置）
- `/tmp/cordis-eval/results/h4.json`（20 局 × 2 会话 hash 与 reset 状态）
- `/tmp/cordis-eval/results/h5.json`、`server.log`、`h5-empty.jsonl`（性能与空插件缩放）
- `/tmp/cordis-eval/results/h8.json`、`h8-probe.json`（安全反证）
- `/tmp/cordis-eval/results/loc-audit.json`（LOC 与关键词行）
