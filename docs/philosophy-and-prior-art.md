# 一切皆插件：肉鸽网页游戏制作中的含义、先例与边界（阶段一调研）

> 项目：Cordis Game Lab（「一切皆插件」游戏制作研究）  
> 基础设施：Cordis 4（[cordiverse/cordis](https://github.com/cordiverse/cordis)）+ daily-Core 骨架（[zhouyunsheng31/daily-core](https://github.com/zhouyunsheng31/daily-core)），内核与官方包源码内嵌于 `vendor/`  
> 游戏选型：**肉鸽 / 肉鸽轻量（roguelike / roguelite）网页游戏**（方妍 2026-12-16 定下）；日期：2026-12-16

## 0. 结论摘要

- **「一切皆插件」在游戏里真正稀缺的不是「模块化」，而是运行时组合**：用一棵配置树把世界、时钟/随机、波次、移动、AI、战斗、掉落、升级构筑、HUD、静态托管和 mod 都变成可独立启停的插件实例；**启停插件就是改玩法**，不改核心代码、不重启。
- **肉鸽是插件化的甜点区**：一局游戏天然是「种子 + 局内构筑 + 死亡重开」的组合单元，正好对应配置树启停、服务依赖与可逆 effect。但肉鸽另有四个硬要求：**确定性随机与可重放、局内/局外状态分层与重开零残留、升级/掉落/规则契约、mod 对每局平衡的可度量影响**。
- **Cordis 提供两张牌**：空间上，`inject` 声明依赖、`provide` 提供服务，服务出现/消失自动激活或停用消费者；时间上，`ctx.effect()` 统一登记副作用并自动回滚，卸载即恢复现场（[论文](https://arxiv.org/abs/2608.25512)、[Effects 文档](https://cordis.dev/guide/cordis/essentials/effects.html)）。
- **必须区分三种「组件」**：Cordis 的 component/plugin 是**生命周期与服务装配单元**；ECS 的 component 是**纯数据**。肉鸽的敌人、子弹、升级效果仍需要一层紧凑的实体/数据模型（由 `game:world` 插件提供），不能把每颗子弹或每个升级做成 Cordis 插件。
- **研究空位**：Cordis 论文的 Koishi 案例（4000+ 插件）只证明「存在性与被采用」，作者把**开销与开发效率相对基线的量化评估**列为未来工作（论文 §5.3）。本 demo 的评估设计正对这个空位。

---

## 1. 「一切皆插件」在肉鸽游戏里意味着什么

### 1.1 先对齐 Cordis 的概念

Cordis 是「时空可组合性的元框架（A Meta-Framework of Spatiotemporal Composability）」。论文把动态组合拆成两个正交维度：

- **时间可组合性**：组件被移除时，能**完整撤销**它的副作用（revertible effects，每次上下文变换都携带运行时持有的逆操作）。
- **空间可组合性**：组件**声明依赖**，运行时根据上下文变化**响应式地**激活/停用组件（reactive coeffects）。

论文把二者统一为「上下文范式」，并在 Cordis 中实现为可跟踪 effect 的核心库、配置协调 loader 与 HMR（[arXiv:2608.25512](https://arxiv.org/abs/2608.25512)｜[论文仓库](https://github.com/cordiverse/paper)）。Cordis 4 的具体机制与肉鸽系统的映射：

| Cordis 机制 | 语义 | 肉鸽中的含义 | demo 对应例子（建议） |
| --- | --- | --- | --- |
| Component / Fiber | 一次组件装载的活实例；七态：PENDING / LOADING / ACTIVE / UPDATING / UNLOADING / FAILED / DISPOSED | 一个游戏系统或内容包的活实例；服务没就绪就等待，不抢跑 | `wave-director`、`upgrade-draft` 各自的 fiber |
| `inject` / `provide` | 声明所需服务；provider 出现则激活、消失则停用；加载顺序由依赖表达而非手工排序 | 系统间依赖契约：没有 `game:world` 就不启动 AI；换服务实现就换规则 | `upgrade-draft` 注入 `game:world`、`game:rng`，提供 `game:build`；`hud` 注入 `game:build` |
| `ctx.effect()` / `ctx.on()` / `ctx.interval()` | 所有副作用可逆：注册返回 disposer，卸载时 LIFO 回滚；组件本身也作为 effect 执行 | 波次计时、技能冷却、死亡重开清理、HUD 订阅全部随插件卸载自动撤销 | `ctx.interval` 驱动波次；`ctx.on('run/over')` 清场；`ctx.on('damage/calc')` 修饰伤害 |
| 事件（emit / waterfall / serial / bail / parallel） | 监听器按注册顺序；waterfall 可环绕修饰或短路 | 松耦合扩展点与规则修饰链，不直接改别的插件内部状态 | `run/start`、`enemy/killed`、`player/levelup`、`upgrade/offered`、`damage/calc` |
| 配置树（`cordis.yml`、Spec、Include、Group） | 一行一个插件声明：`id`、`name`、`config`、`disabled`；配置校验与协调；`include` 拆树、`group` 分组 | **配置即装配**：一局玩法由「装载哪些插件 + 参数」决定，关卡/构筑池易做变体 | `disabled: true` 关掉 `upgrade-draft` 即无构筑纯动作；`config` 调 `choicesPerDraft`、`spawnCurve`、`maxEnemies` |
| HMR（`@cordisjs/hmr`） | 模块级事务性热替换：替换运行中的组件，fiber 保持身份与配置；失败 abort 回滚、不支持则 skip | 开发时改升级池或敌人 AI 不重启进程；需明确「本局生效」还是「下一局生效」 | 开启 `hmr` 后改 `plugins/upgrade-draft.js` 不重启 |

> 术语提醒：Koishi 与日常说法把这种单元叫「插件（plugin）」，Cordis 4 源码与论文叫「组件（component）」（论文脚注 5 说明）。下文「插件/组件」指 Cordis 生命周期单元，「ECS 组件」特指纯数据。

### 1.2 映射：三层插件与一个极薄内核

1. **基础设施插件**：静态托管（`@cordisjs/server-static`，托管前端页面）、HTTP/server、日志、定时器、HMR。游戏服务器本身也是可配置插件组合，而不是写死的 `app.listen`。
2. **肉鸽系统插件**：`game:world`（实体/组件表与查询）、`game:clock`（固定步长 tick、显式 phase/order）、`game:rng`（可种子、按子系统分流的 PRNG）、`run-manager`（一局种子、开始/死亡/重开生命周期与统计）、`dungeon-gen`/`wave-director`（按种子生成波次、敌人组合与精英）、`player-control`（输入、移动、攻击/冲刺）、`enemy-ai`、`collision`、`combat`（伤害公式与事件）、`pickup-xp`（掉落、经验、升级触发）、`upgrade-draft`（`game:build`：按种子从升级池抽 N 选 1 并应用构筑效果）、`hud`（血量/经验/波次/抽卡面板）。每个插件只拥有一个主服务或扩展点。
3. **内容与 mod 插件**：`mod-new-upgrades`（增加升级池条目）、`mod-elite`（精英敌人刷新/强化）、`mod-cursed`（风险收益词条：受伤与掉落同时翻倍）、`mod-double-xp`（事件修饰经验）。它们**只依赖公开服务/事件**，不改内核、不改别的插件源码；启用即改变每一局，禁用即回基线。

**「极薄内核」的含义**：`src/main.js` 只负责启动序列（Fs → NodeFs → Include 配置树 → `settle()` → 优雅关闭），加上通用装配约定（服务统一 `game:` 前缀、事件名约定、可选的规格校验 helper）。**内核不出现玩家血量、伤害公式、升级表、刷新曲线或掉率**——这些都只在插件与 `cordis.yml` 的 `config` 里。内核薄不薄，不是看行数少，而是看**删掉所有游戏插件后它还剩什么语义**。

### 1.3 边界：插件不是 ECS 组件

Cordis 的 `Component` 是「可装载、可卸载、带依赖与副作用」的装配单元；肉鸽实体的 `Position`、`Health`、`Projectile` 是每帧被查询的数据。混用会导致两个问题：

- 把每个实体属性做成 Cordis 插件 → 弹幕/敌群数量一上来，fiber/Proxy/事件开销爆炸；
- 把每个系统做成无生命周期的函数堆 → 退回单体硬编码，失去「启停插件 = 改玩法」。

合理做法：**`game:world` 插件持有紧凑的实体/组件数据，系统插件在 `apply` 时向调度器注册 tick 处理函数、向 world 注册查询，卸载时自动撤销**；升级等「内容」以带命名空间的数据条目挂在服务上，而不是每条升级一个插件。Cordis 管装配、依赖与生命周期，游戏自己的薄 scheduler 管顺序与帧语义。

---

## 2. 相关先例与对比

### 2.1 ECS 与「编译期插件」

- **Bevy**：官方把模块化写成核心原则——所有引擎功能都是插件，「游戏本身也是插件」，通过 `app.add_plugins(...)` 在运行前把系统、资源注册进 `App`（[Bevy Plugins](https://bevy.org/learn/quick-start/getting-started/plugins/)）。ECS 非常适合肉鸽的大量敌人与弹幕；差别是 Bevy 插件是**编译期、启动前**组合，运行中没有按配置树对单个插件做卸载/重载。
- **Unity DOTS / Entities**：Entity/Component/System 与 Jobs、Burst、Physics、Netcode 等包构成数据导向技术栈（[ECS packages](https://docs.unity3d.com/Packages/com.unity.entities@6.6/manual/ecs-packages.html)），工程上以 Assembly Definition 控制依赖与编译（[Assemblies](https://docs.unity.com/en-us/engine/6000.6/manual/programming-environment/script-compilation/assembly-definition-files/assembly-definitions-intro)）。强在实体规模性能与批处理，弱在运行时按玩法动态换系统。
- **RobustToolbox / Space Station 14**：规范的 ECS 工程，「游戏逻辑永远在 EntitySystem，组件只存数据」（[ECS conventions](https://docs.spacestation14.com/en/robust-toolbox/ecs.html)）。原型 YAML 可热重载，但 C# 系统不运行时热换；预测要求所有计时走 `IGameTiming` 并反复重模拟纠正分歧（[Prediction Guide](https://docs.spacestation14.com/en/ss14-by-example/prediction-guide.html)）。它提醒我们：可以热换/重放的系统必须配**确定性纪律**——肉鸽的固定 dt、可种子 RNG 与显式阶段同理。

### 2.2 引擎的节点、模块与编辑器插件

- **Godot**：对象组合、场景树与节点层级是核心，场景可像类一样实例化、继承、嵌套（[Design Philosophy](https://docs.godotengine.org/en/stable/getting_started/introduction/godot_design_philosophy.html)）。它的「插件」主要是 `addons/<name>/plugin.cfg` + `EditorPlugin` 的**编辑器扩展**，可在项目设置勾选启停且不必重启编辑器（[Making plugins](https://docs.godotengine.org/en/stable/tutorials/plugins/editor/making_plugins.html)）；运行时系统的服务依赖注入与可逆卸载不是节点树的一等语义。
- **Unity packages / assemblies**：包与程序集按依赖编译，模块化在编辑器/编译期完成，不是「改一行 YAML 秒级换玩法」。
- **Unreal Engine**：Module 是独立编译单元，`.Build.cs` 描述依赖图（[Modules](https://dev.epicgames.com/documentation/en-us/unreal-engine/unreal-engine-modules)）；Plugin 用 `.uplugin` 描述、按项目启停，但官方提示启用/禁用后「可能需要重启编辑器才生效」（[Plugins](https://dev.epicgames.com/documentation/en-us/unreal-engine/plugins-in-unreal-engine)）。强在打包、边界与原生性能，不在运行时热插拔。

### 2.3 模组生态与可扩展平台

- **Minecraft Fabric Loader / Forge**：Fabric 模组是带 `fabric.mod.json` 的 JAR，声明 id、入口点、Mixin 与依赖/冲突，Loader 在启动期解析依赖，所有模组都能同等修改游戏（[Fabric Loader](https://docs.fabricmc.net/develop/loader/)）。肉鸽的升级/敌人/掉落 mod 与 Minecraft 的物品/怪物/世界生成 mod 形态很像：**内容长在生态里**，但开关 mod 通常重启进程，Mixin 直接改字节码，且所有 mod 默认可信。Forge 的阶段在启动时只触发一次，1.13 文档要求各 mod 并行回调时保证线程安全（[Loading Stages](https://docs.minecraftforge.net/en/1.13.x/conventions/loadstages/)）；1.12 文档更把注册表事件描述为「为将来运行时动态重载 mod 铺路」（[1.12](https://docs.minecraftforge.net/en/1.12.x/conventions/loadstages/)），恰说明阶段生命周期与动态重载不天然相容。
- **Roblox**：数据模型是 Instance 树，`ModuleScript` 由脚本引入；官方参考项目指出多入口便于隔离代码，但**执行顺序不确定**，单入口更可控（[Data model](https://create.roblox.com/docs/projects/data-model)、[Plant reference project](https://create.roblox.com/docs/resources/plant-reference-project)）。这对肉鸽的伤害修正、升级结算顺序是直接警示：**必须显式定优先级，不能靠加载顺序**。安全上有脚本能力与沙箱容器（[Script capabilities](https://create.roblox.com/docs/scripting/capabilities)），Luau 通过移除 `io`、限制 `debug`、禁用字节码加载实现可嵌入沙箱（[Luau Sandbox](https://luau.org/sandbox/)）。
- **VS Code 插件系统（反面参照）**：Cordis 论文 §1.2.1 统计 Top 100 扩展中 87 个含可执行代码，却无法在运行时卸载单个扩展的代码——禁用/卸载要重启整个扩展宿主；`deactivate` 只是退出时的优雅关闭钩子；扩展间依赖少见且无受检契约。论文指出这类限制在插件系统中普遍存在。
- **Koishi / Cordis**：Koishi 基于 Cordis 积累 4000+ 社区插件；控制台禁用插件，效果原地撤销；切换数据库 provider 只重新激活依赖变了的消费者；HMR 保留进程内缓存与连接（论文 §5.3）。这是最接近本项目的存在性证据，但不是量化效率结论。

### 2.4 对比总表

| 体系 | 可组合单元 | 依赖/装配方式 | 运行时启停与热更 | 关键取舍 |
| --- | --- | --- | --- | --- |
| **Cordis（本项目）** | Component / Fiber（服务+effect） | `inject/provide` 响应式依赖 + YAML 配置树 | 禁用插件即回滚；HMR 事务替换 | 目标就是时空可组合；开销与生态待验证 |
| Bevy | `Plugin` | `add_plugins`，编译期 | 单插件运行期卸载一般不做 | ECS 性能强；静态装配 |
| Unity DOTS | Package + ECS System | Package/Assembly 依赖，编译期 | 非逐系统运行期热插拔 | Jobs/Burst 性能极强 |
| Godot | Node/Scene + EditorPlugin | 场景树组合/编辑器插件 | 编辑器插件可即时启停；运行期无服务 DI | 组合直观；非服务化生命周期 |
| Unreal | Module + Plugin | Build.cs 依赖图、LoadingPhase | 项目级启停，常需重启编辑器 | 原生性能、打包成熟 |
| Fabric / Forge | Mod JAR + Entrypoint + Mixin | 启动期解析依赖/冲突 | 一般重启；无单 mod 可逆卸载 | 生态成熟；全信任、字节码侵入 |
| Roblox | Instance 树 + ModuleScript | `require`/复制模型；单/多入口 | 平台热更新；能力沙箱 | 沙箱/云端强；依赖注入弱、入口顺序不定 |
| VS Code | Extension | 固定扩展点；扩展间依赖少 | 禁用/卸载需重启扩展宿主（论文） | 扩展点多，缺代码级卸载 |
| Koishi | Cordis 插件 | inject/provide + 配置 | 禁用即原地撤销；HMR 保留现场 | 生产验证模型；缺量化对比 |

---

## 3. 核心张力与风险

1. **插件粒度**  
   太粗则启停改不动玩法；太细则依赖图与集成组件反噬。论文 §6.5：把双向交互拆成无环集成组件最坏随组件数**平方增长**，需靠包捆绑、约定装配、脚手架降低认知成本。  
   **肉鸽建议**：按「系统边界 / 可独立开关的玩法包」切，不按升级条目或类切——升级、敌人、词条是数据（配置或内容包条目），插件是波次系统、抽卡构筑系统或一个 mod 包；demo 约 10 个插件。

2. **tick 顺序、随机与确定性**  
   Cordis 只保证依赖满足时激活，**不定义跨插件更新顺序**；监听按注册顺序，`prepend`、配置重载、动态启停都会改变顺序（Roblox 多入口亦如此）。肉鸽还要求同局面可复现、同种子可比：显式阶段（移动→AI→碰撞→伤害→死亡→掉落→抽卡→HUD）、固定步长、**PRNG 分流**（生成/掉落/抽卡独立，关掉 HUD 或换 AI 不应改变升级选项）。  
   **建议**：`game:clock` 显式 phase + order；`game:rng` 分流并由 `run-manager` 从种子派生；伤害/升级修正链定优先级；用「种子 + 输入脚本 + 构筑选择」的 replay/状态 hash 回归。

3. **状态归属、死亡重开与热重载**  
   fiber 只拥有副作用与配置，**不拥有闭包状态**；卸载后旧闭包里的计时器、目标、临时集合会消失。肉鸽还要分层**局内状态**（血量、经验、构筑、波次、掉落）与**局外状态**（最佳分、解锁、设置）；重开若清理不彻底，上一局的监听、计时器、实体、升级效果会泄漏。  
   **建议**：局内状态放 `world`/`build`/`run-manager`，提供 `reset(seed)` 或销毁重建 run 作用域 fiber；局外状态单独 `meta-save`；闭包只放可丢弃瞬时状态。HMR 明确策略（`serialize/hydrate` 保留本局或重置本局）并测试。

4. **网络、序列化与存档**  
   肉鸽优先单机更简单；但 seed、每日挑战、排行榜与局外存档要有纯数据契约：一局记录 = 种子 + 配置/插件清单哈希 + 输入/构筑 + 结果；存档带 schema 版本与插件清单，移除 mod 能迁移或宽容解码；将来做分享种子/联机必须锁定插件清单与版本。

5. **性能开销**  
   Cordis 服务访问经 Proxy、事件按监听器循环、HMR 需 Node 内部模块缓存机制（`--expose-internals` 或 `node-addon-require-builtin`）。每 tick 一次可忽略，每颗子弹每个敌人每帧发事件会被放大；论文也把开销列为待测。  
   **建议**：事件按波次/批次/快照发，弹幕与碰撞用紧凑数据循环；评估分开测「无 Cordis 单体」「单插件内联」「多插件」（见评估方案）。

6. **冲突、版本与契约**  
   论文 §6.6：依赖只按**键名**建立，接口漂移与键名碰撞缺结构校验；现靠 peerDependencies 与 semver，依赖自觉且难并存多版本。多个 mod 同时改伤害公式、掉落表、升级池很常见，冲突会直接变平衡事故。  
   **建议**：服务统一 `game:` 前缀并带协议版本；升级/敌人/词条 ID 加 mod 命名空间并校验重复；伤害与抽卡用 waterfall 定优先级；配置 schema；公开服务配契约测试；禁止静默覆盖。

7. **调试、测试与 HMR 限制**  
   HMR 有 abort（新模块失败旧组件继续）与 skip（宿主入口、原生插件、歧义导入需重启）；保留 fiber 身份/配置但不保留闭包状态；失败可表现为 FAILED 或消费者 PENDING。动态依赖图让「为什么没运行」变成依赖诊断题。  
   **建议**：报错带 `id`/文件位置；提供只读调试视图（已装插件、服务、fiber 状态、事件计数、当前种子）；测试断言 `ctx.get(name) === undefined`、监听/定时计数归零、重开同种子一致、内存不单调增长；QA 记录 aborted/skipped。

8. **安全性：不可信插件**  
   论文 §6.3：`inject` 只是能力申请，代理控制只约束通过代理的属性访问；同进程恶意插件可绕过代理 `require('fs')`、读 `process.env` 或访问全局。不可信代码必须靠进程/容器/WASM/另一运行时等外部边界；Roblox 的 Capabilities + Luau 沙箱是先例。  
   **建议**：demo 信任模型明确为「本地可信 mod」；不把关卡可编辑 YAML 的 `!!js` 当安全措施；评估做「恶意插件读环境变量」反证，沙箱留后续。

---

## 4. 游戏类型适配性分析

| 游戏类型 | 适配度 | 理由与关键条件 |
| --- | --- | --- |
| **肉鸽 / 肉鸽轻量网页游戏** | ★★★★★ | 「一局 = 种子 + 输入 + 构筑选择」是可重放、可配对比较的实验单元，天然适配 YAML 启停与插件化系统；肉鸽内容更新频繁、mod 生态（新升级/新敌人/新词条）价值高；tick 压力小到中等，单机优先避开联机确定性难题。条件：确定性 RNG 分流、局内/局外状态分层、升级与掉落契约、死亡重开零残留。 |
| 其他网页小游戏 / 原型 / Game Jam | ★★★★★ | 系统少、状态轻、无强联机确定性要求；配置树启停与 HMR 收益最直接。 |
| 沙盒 / 模拟 / 建造 | ★★★★ | 规则与内容包天然插件化；关键条件是存档迁移、内容契约与性能预算。 |
| UGC / 可编程游戏 / 教学 | ★★★★（前提沙箱） | 玩家 mod 本身是玩法，但不能同进程跑不可信 Cordis 代码；需 Worker/WASM/独立运行时 + 能力桥。 |
| 策略 / 大世界模拟 | ★★☆ | 模块化收益大，但实体规模、寻路、确定性、存档/联机依赖重；插件适合粗粒度系统边界。 |
| 3D 动作 / 高性能游戏 | ★★ | 渲染、物理、动画应留在引擎原生层；Cordis/JS 适合规则与内容层，热循环插件回调常得不偿失。 |
| 强确定性多人竞技（lockstep/rollback） | ★ | 动态插件集、顺序、版本、浮点差异都会破坏同步；需固定二进制与严格版本锁定，远超第一阶段成本。 |

**判断是否适合插件化**：系统有稳定公开契约？单独开关它产生可观察的玩法差异？状态能外置/序列化？不在每帧每实体热路径上？前三个「是」而第四个「否」就是甜点区。

---

## 5. 肉鸽 demo 的插件划分建议与后续路线

### 5.1 建议划分（与实现细节对齐后可调整）

| 插件（建议 id） | 类型 | 提供/注入 | 职责与配置项 | 纯改 YAML 的观察差异 |
| --- | --- | --- | --- | --- |
| `server-static` | 基础设施 | `@cordisjs/server-static` | 托管 `public/` 前端资源，`root` 可配 | 关闭后页面 404，服务端仍在 |
| `game-world` | 核心原语 | provide `game:world` | 实体/组件表、查询、快照、按局重置；**不含规则** | 关闭后依赖它的系统不启动 |
| `game-clock` | 核心原语 | provide `game:clock` | 固定 `dt`、phase/order、暂停/单步 | 调 `tickRate` 变模拟速度；关闭则无 tick |
| `game-rng` | 核心原语 | provide `game:rng` | 可种子 PRNG，按 `spawn/drop/draft` 分流 | 同种子同结果；换种子换局 |
| `run-manager` | 系统 | inject world/clock/rng；provide `game:run` | 一局种子、开始/死亡/重开、局内统计；发 `run/start`、`run/over` | 关闭后无局生命周期与重开 |
| `wave-director` | 系统 | inject world/clock/rng | 按种子与 `spawnCurve` 生成波次/精英/敌人组合；`interval`、`maxEnemies` | 关闭无敌人；调曲线变压力 |
| `player-control` | 系统 | inject world/clock | 输入映射、移动、攻击与冲刺冷却 | 关闭后玩家不动/不攻击 |
| `enemy-ai` | 系统 | inject world/clock | 追踪/巡逻/远程行为，可被 mod 替换 | 关闭后敌人静止 |
| `collision` / `combat` | 系统 | inject world/clock | 碰撞检测与伤害公式；发 `damage/calc`（waterfall）、`enemy/killed` | 关闭不受伤/不击杀；改公式改平衡 |
| `pickup-xp` / `upgrade-draft` | 系统 | inject world/rng；provide `game:build` | 掉落与经验、升级触发；按种子从升级池抽 N 选 1 并应用构筑（`choicesPerDraft`、`pool` 可配） | 关闭无掉落/无构筑；改抽卡数变 build 形态 |
| `hud` | 呈现 | inject world/run/build | 血量、经验、波次、分数、抽卡面板视图 | 关闭无 HUD 更新，规则仍运行 |
| `mod-*`（示例） | 内容/mod | 只依赖公开服务/事件 | `mod-new-upgrades` 加升级数据；`mod-elite` 加精英刷新规则；`mod-cursed` 风险收益词条（受伤×2、掉落×2）；`mod-double-xp` 用事件修饰经验 | 启停单个 mod 改变每局结果，卸载回基线 |

配置树建议：`cordis.yml` 放基础设施 + 基础玩法，`group` 分 `base`/`mods` 或用 `include` 拆出 `mods.yml`；每个 mod 默认 `disabled: true`，由评估脚本逐一启用；每个插件 `config` 配 schema，错误信息带 `id` 与字段。**每个服务只归一个插件所有**，跨插件只通过服务接口或事件，状态放 `world`/`build`/`run` 而非私有闭包；重开策略写明是「服务 `reset(seed)`」还是「销毁重建 run 作用域 fiber」。

### 5.2 后续路线

- **Phase 1（当前 demo）**：单机肉鸽竖切——固定种子开局、波次生成、移动与攻击、碰撞伤害、经验掉落、升级抽卡与构筑、死亡结算与重开、HUD、2–3 个无需改核心的开关 mod；不碰不可信 mod、多人联机、庞大局外养成（最多最佳分/简单解锁）。
- **Phase 2（评估与加固）**：按 `evaluation-plan.md` 做单体基线对照、配置×种子矩阵、mod 的配对种子影响、死亡重开零残留、HMR 局中策略、150 实体性能、契约测试与调试视图、mod API 文档。
- **Phase 3（扩展验证）**：用同一内核约定做第二类型最小 demo（建议沙盒或策略）检验通用性；原型化不可信玩家 mod 的 Worker/WASM/进程沙箱 + 能力桥；每日种子/排行榜的插件清单锁定；局外存档迁移。

---

## 6. 参考链接

**Cordis / 论文 / 基线**
- 论文：A Programming Paradigm for Spatiotemporal Composability — <https://arxiv.org/abs/2608.25512>｜<https://github.com/cordiverse/paper>
- Cordis 4：<https://github.com/cordiverse/cordis>｜Effects：<https://cordis.dev/guide/cordis/essentials/effects.html>｜Fiber：<https://cordis.dev/guide/cordis/advanced/fiber.html>｜入门：<https://deepseek-harness.github.io/deepseek-harness/reference/cordis-primer>
- daily-Core：<https://github.com/zhouyunsheng31/daily-core>

**ECS / 引擎 / 模组生态**
- Bevy Plugins：<https://bevy.org/learn/quick-start/getting-started/plugins/>｜Unity Entities ECS packages：<https://docs.unity3d.com/Packages/com.unity.entities@6.6/manual/ecs-packages.html>｜Unity Assembly definitions：<https://docs.unity.com/en-us/engine/6000.6/manual/programming-environment/script-compilation/assembly-definition-files/assembly-definitions-intro>
- Godot Design Philosophy：<https://docs.godotengine.org/en/stable/getting_started/introduction/godot_design_philosophy.html>｜Making plugins：<https://docs.godotengine.org/en/stable/tutorials/plugins/editor/making_plugins.html>
- Unreal Modules：<https://dev.epicgames.com/documentation/en-us/unreal-engine/unreal-engine-modules>｜Plugins：<https://dev.epicgames.com/documentation/en-us/unreal-engine/plugins-in-unreal-engine>
- Fabric Loader：<https://docs.fabricmc.net/develop/loader/>｜Forge Loading Stages（1.13）：<https://docs.minecraftforge.net/en/1.13.x/conventions/loadstages/>｜Forge Lifecycle（1.18）：<https://docs.minecraftforge.net/en/1.18.x/concepts/lifecycle/>｜Forge Loading Stages（1.12）：<https://docs.minecraftforge.net/en/1.12.x/conventions/loadstages/>
- Roblox Data model：<https://create.roblox.com/docs/projects/data-model>｜Plant reference project：<https://create.roblox.com/docs/resources/plant-reference-project>｜Script capabilities：<https://create.roblox.com/docs/scripting/capabilities>｜Luau Sandbox：<https://luau.org/sandbox/>
- RobustToolbox / SS14：ECS 约定 <https://docs.spacestation14.com/en/robust-toolbox/ecs.html>｜Prediction Guide <https://docs.spacestation14.com/en/ss14-by-example/prediction-guide.html>｜仓库 <https://github.com/space-wizards/RobustToolbox>
