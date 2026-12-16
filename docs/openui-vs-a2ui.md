# OpenUI vs A2UI：生成式 UI 两条路线研究报告

> 调研日期：2026-12-16
> 仓库快照（clone 在 `workspace/ui-research/repos/`，下文 `[O]`=`repos/openui/`，`[A]`=`repos/a2ui/`）：
> - OpenUI：<https://github.com/thesysdev/openui>，commit `760f25fabadb57c8467f754ab72f43277840d95c`（2026-12-16）
> - A2UI：<https://github.com/a2ui-project/a2ui>（旧地址 `google/A2UI` 会重定向到这里），commit `9b695fb3d894fa4bb66870813ffcdb72686234d8`（2026-12-16）
>
> 方法：读 README、规范、示例、核心源码；用 Google/Thesys 官方博客、GitHub API、InfoQ 等补充。区分事实与判断，厂商自测单独标注。

## 0. 摘要与核心结论

1. **两者都是声明式生成式 UI**：模型只从开发者注册的组件目录（OpenUI 叫 library，A2UI 叫 catalog）组合界面，不向客户端下发可执行 HTML/JS。区别是：**OpenUI 是面向 LLM 的紧凑界面语言 + 全栈 TypeScript 运行时与产品生态**；**A2UI 是跨平台、跨信任边界的 JSON 协议 + 多语言 SDK 与多端原生渲染器**。
2. **OpenUI 强在“生成效率 + Web/React 落地速度”**：OpenUI Lang 一行一句、前向引用、流式渐进渲染、增量补丁、`$` 状态、Query/Mutation（生成一次后交互不再调模型），配内置组件库、聊天壳 `AgentInterface` 和编译到 Slack/Teams/Discord/Telegram/WhatsApp 原生卡片的 `@openuidev/channels`。由 Thesys 主导，MIT，open-core（商业层是 Thesys C1 / OpenUI Gateway）；弱点是规范与不少包仍年轻、React 最成熟、跨端与信任边界并非首要目标。
3. **A2UI 强在“协议标准化 + 跨端跨组织互操作”**：v1.0 是稳定协议（surface、扁平组件邻接表、数据模型、JSON Schema catalog、双向函数 RPC、可混用多 catalog、无障碍）；模型输出与线协议解耦（Express/Direct JSON/自定义推断格式）；传输与 AG-UI、A2A、MCP 正式绑定；官方渲染器覆盖 React/Lit/Angular/Flutter/SwiftUI/Jetpack Compose。由 Google 主导、Apache-2.0，强调 UI 即数据、不执行任意代码；弱点是体系重、提示与线 JSON 冗长、SDK 仍 0.x、部分平台滞后。
4. **两者正在互相吸收，长期更可能分层共存**：Thesys 把问题拆成“生成格式”和“传输层”两轴（[O] `docs/content/blog/state-of-generative-ui-report.mdx`），OpenUI 还提供实验性的 `@openuidev/a2ui`（保留 A2UI envelope，组件改用 OpenUI Lang 语句）；A2UI 用 Express、宏和决策模型（Jev）弥补生成效率。**判断**：A2UI 更像“标准协议层”候选，OpenUI 更像“高效生成格式 + 产品化框架”候选；跨端/远程代理/第三方宿主选 A2UI 更稳，自家 Web 控制台/聊天先用 OpenUI 更快。
5. **对 Cordis/daily-Core 的建议**：先把 UI 能力抽象成插件注册的 registry（组件、工具、动作、提示词），适配器导出 OpenUI LibrarySpec 或 A2UI catalog；**近期用薄插件 + 固定 Web 渲染器做 OpenUI 原型最划算**，但别把协议写死进插件核心，二期按需接 A2UI（若要对外 MCP/A2A 或多端渲染）。

---

## 1. 两个项目的基本情况

| 维度 | OpenUI | A2UI |
| --- | --- | --- |
| 仓库/创建 | `thesysdev/openui`，2024-12-02；题头 “The Open Standard for Generative UI” | `a2ui-project/a2ui`（原 `google/A2UI`），2025-09-24 创建、2025-12-15 公开；题头 “Open-source generative UI framework” |
| 主导方/治理 | Thesys 发起并主导；MIT；Thesys C1 与 OpenUI Gateway 是商业层 | Google 发起并主导；Apache-2.0；CONTRIBUTING 要求 Google CLA、遵循 Google 开源社区规范 |
| 热度（GitHub API，2026-12-16） | 24,151 stars / 1,663 forks / 282 open issues；主干约 1.3k commits、60+ contributors（含匿名） | 19,826 stars / 1,582 forks / 562 open issues；主干约 2.2k commits、120+ contributors（含匿名） |
| 语言栈 | TypeScript/pnpm monorepo 为主；另有 Python server、SwiftUI、Jetpack Compose 包 | TypeScript、Python、Dart、Swift、Kotlin(AndroidX) 多语言 monorepo；catalog 是 JSON Schema |
| 版本/成熟度 | 规范 overview 1.0、language 1.1；核心包 `lang-core` 1.3.0、`react-lang` 1.3.0、`react-ui` 0.20.6、`channels` 0.3.0、`a2ui` 0.5.0（experimental）、`server` 0.9.1 | 协议 v1.0 Current（Google 2026-11-11 博客宣布 1.0 发布；`versions.json`：v0.8 deprecated、v0.9/0.9.1 previous）；SDK：`web_core` 0.18.0、`react` 0.17.1、`agent` 0.4.0、Python `a2ui-agent-sdk` 0.14.x，仍全 0.x |
| 渲染端/示例 | React、Vue、Svelte、Angular、SwiftUI、Jetpack Compose、React Native、React Email、`channels`（5 个聊天平台）；24 examples（ADK/LangGraph/Vercel AI SDK/FastAPI/Supabase 等）；内置 `openuiLibrary` 82 项、`openuiChatLibrary` 84 项（含图表子组件） | 官方 React/Lit/Angular/Flutter/SwiftUI/Compose（1.0 发布时 Compose 仍 0.9.1）；社区 Vue/Svelte/Lynx/Compose MP/微信小程序/终端等；Basic Catalog 18 组件+14 函数；Foundation Catalog 26 组件+31 函数（alpha、暂无渲染器）；示例 `samples/simple_chat`、`samples/travel-a2ui`（A2UI Labs）、Composer/Playground |
| 文档/质量工程 | 142 篇 mdx；226 个测试文件；`spec/fixtures` 144 个一致性用例；DevTools、可靠性监控 | 规范+JSON Schema+A2A/MCP 扩展规范；`conformance/` 232 文件（YAML 跨语言套件）、`blueprints/` 规范驱动开发、`eval/` 基于 Inspect AI（330 文件） |

**补充事实**：star/fork/issue 为 GitHub API 当日值；A2UI 的 `google/A2UI` 返回 301 到 `a2ui-project/a2ui`。Google 博客称 Atlassian（Jira）、Alation、Bloomberg、ByteDance（Lynx 渲染器）已采用 A2UI，Gemini Notebook/Gemini 也在接入；OpenUI `ADOPTERS.md` 列 Standard Metrics、Productboard、Oodle、GAIA、Nuxt UI GenUI 等。两者当日均有提交、12 月持续发版，不能只按 star 判优劣。

---

## 2. OpenUI：语言 + 全栈运行时

### 2.1 架构与包

`[O] spec/overview.md`、`docs/content/docs/openui-lang/architecture.mdx` 的主流程：**Zod 定义组件库（`defineComponent`/`createLibrary`）→ `generateSystemPrompt` 生成确定性系统提示词 → 模型流式输出 OpenUI Lang → 客户端解析/求值/渲染 → 交互触发动作或查询/变更**。`library.extend({components:{add,override,remove}, functions, actions})` 可派生新库；`root` 指定根组件；Schema 键序即位置参数顺序。

- `@openuidev/lang-core`（无 React/Vue 依赖）：词法/语法与流式解析、提示词生成、表达式与内建函数求值、`$` 状态、查询/变更管理、增量合并、消息协议。
- `react-lang` 的 `<Renderer>` 把解析树映射为 React 组件；Vue/Svelte/Angular/SwiftUI/Compose 各有 runtime 包（1.3 起共用 lang-core 的 renderer runtime 语义）。`react-ui` 提供 `AgentInterface` 聊天壳、内置组件库、独立基元与 `ThemeProvider/createTheme` 主题系统；`react-headless` 管线程与流适配（OpenAI、AI SDK、AG-UI 等）。`server`/Python `openui-server` 做 Autofix/网关；`langchain` 把 LangGraph 事件经 AG-UI 推到前端。
- `@openuidev/channels`：同一程序编译为 Slack Block Kit、Teams Adaptive Cards、Discord Components V2、Telegram、WhatsApp 原生交互卡片；Slack 流式卡片，点击用 `$` 状态**原地重渲染不调模型**；不接管 webhook/token，工具可接自己的函数或任意 MCP server。
- `@openuidev/a2ui`（0.5，experimental）：保留 A2UI v1.0 的 surface/envelope/RPC 形状，但 `components` 元素是 OpenUI Lang 语句（`["root = Stack([title])", ...]`）；A2UI 官方生态页注明它开箱不与标准 A2UI agent 互通。

### 2.2 语言与运行特性（事实）

- **语法**：一行 `name = expr`；组件参数按 Schema 顺序位置传入，`null` 跳过可选参；`root` 为入口（缺失时可用库的 root 组件回退并告警）。引用可先于定义出现，未到达不算错误；流式时解析器自动闭合未完成括号/字符串，任意前缀都可渲染；重名后者胜。
- **容错**：未知组件、缺参、类型错等只丢最小语句/组件，并产出 `{source, code, statementId, message, hint}`（`unknown-component`、`type-mismatch`、`no-root` 等），`onError` 可把错误列表回传模型自修。
- **交互**：表达式（算术/比较/逻辑/三元/成员访问/索引）、内建 `@Count/@Sum/@Filter/@Sort/@Each/@Round...`；`defineFunction` 定义纯函数，`defineAction` 定义宿主动作；`$var` 是双向绑定状态，`@Set/@Reset/@Run/@ToAssistant/@OpenUrl` 与 `Action([...])` 是动作；表单有 `required/email/pattern/min/max` 校验并阻断提交。
- **增量编辑与存储**：编辑模式模型只回变更语句，宿主在流结束后按名字合并（`x = null` 删除）；存储消息用 `]]>openui:content`/`context`/`end` 标记行包裹，`context` 保存表单/点击上下文，模型看不到标记行。
- **Query/Mutation**：模型写工具名与参数，运行时在**浏览器里**用 `toolProvider`（函数表或 MCP client）执行；`$var` 直接出现在参数里时变化才重查，`Mutation` 由 `@Run` 触发。官方叙事是“LLM 生成接线，运行时执行”，交互可零模型调用。也意味着工具暴露面与鉴权在宿主，文档建议指向自己的 API 路由或 MCP 服务。
- **主题/组件**：`createTheme` 令牌 + 明暗模式；shadcn、Material UI 等 design-system 示例库；React 最完整。

### 2.3 评测、商业与成熟度

- 官方 benchmark 称 OpenUI Lang 比等价 JSON 少最多 67% token。Thesys 自测（`docs/content/blog/generative-ui-benchmark.mdx`，46 prompts×6 模型×4 次共 1,104 次/格式、共用 70 组件 catalog，文档日期 2026-08）：结构有效率 OpenUI 96.5% 对 A2UI 95.7%；系统提示 5,031 vs A2UI 12,610 tokens，单屏输出 1,362 vs 2,823 tokens。**这是 OpenUI 作者自测，且早于 A2UI 1.0 发布，不能当中立结论**；但紧凑 DSL 省输出 token、语句级容错减少整屏失败的方向合理（判断）。
- MIT；商业层 Thesys C1 / OpenUI Gateway（免费与付费计划，故障切换、流式纠错、可观测）；核心代码可自持。
- `react-ui` 0.20、`server` 0.9、`channels` 0.3、`a2ui` 0.5 均未到 1.0，日更频繁；没有 A2UI 式 catalog 协商/调用者权限模型，`toolProvider` 在客户端，更适合“自己的可信前端 + 自己的代理”（判断）。

---

## 3. A2UI：协议 + 多端原生渲染

### 3.1 设计哲学（事实）

`[A] README.md`、`docs/site/src/content/docs/when-to-use-a2ui.mdx` 列三原则：**Security first**（UI 用数据表达、schema 严格校验、禁止任意可执行代码，应用决定代理能做什么）、**Model-friendly & server-driven**（可被语言/决策模型生成、支持远程渲染与流式、可替换推断格式）、**Native rendering & portability**（用宿主原生组件，不需 WebView/HTML，同一代理可向 Flutter/React/SwiftUI/Compose 输出）。适用：应用部分由代理/服务端驱动、跨端一致、代理远程/第三方、需跨信任边界保护 PII/支付等。

### 3.2 协议 v1.0 核心（`[A] specification/v1_0/docs/a2ui_protocol.md`，1715 行，Created 2025-11-20，Last Updated 2026-06-08，Status Current）

- **Surface 与消息**：`createSurface`（可带 `catalogId`、`sendDataModel`、初始 `components`/`dataModel`）、`updateComponents`、`updateDataModel`（按 JSON Pointer 替换，`value:null` 删除）、`deleteSurface`。每个 surface 隐式挂规范容器 `Surface`，其子必须是 id=`root` 的组件。
- **扁平组件邻接表**：组件为 `{id, component, @catalogId?, @accessibility?, @checks?, ...props}`，父子靠 `ComponentId`/`ChildList` 引用；允许引用未到达组件并渐进渲染。
- **双向 RPC（v1.0 新增）**：`callRendererFunction`/`rendererFunctionResponse`（代理调渲染端）与 `callAgentFunction`/`agentFunctionResponse`（渲染端调代理）。函数必须由 catalog 声明，带 `allowedCallers`（默认 `rendererOnly`，可 `agentOnly`/`rendererOrAgent`）和 `requiresUserActivation`（如 `openUrl` 强制仅 `rendererOnly` 且真实用户手势）；越权/未注册/未激活返回 `INVALID_FUNCTION_CALL`，嵌套 `@call` 与 `${...}` 也检查边界。
- **数据绑定/校验/动作**：`Dynamic*` 接受字面量、`{"@path":"..."}`（JSON Pointer）或 `{"@call":"...","args":{...}}`；支持作用域相对路径、两向绑定输入、`@index`；`@checks` + catalog 函数（`required`、`email`、`regex` 等）。组件 `Action` 可以是事件 `{event:{name,context}}`（渲染端解析 context 后把 `action` 消息发回代理）或本地函数调用。
- **Catalog 即能力边界**：catalog 是 JSON Schema 文档，含 `catalogId`（只是 ID、不联网解析）、`protocolVersion`、`instructions`、`components`、`functions`；组件用 `component:{const:"Name"}` 判别、属性 `$ref` 到标准受控类型，支持 `allowedParents/allowedChildren`、`Checkable`。渲染端声明 `supportedCatalogIds`；v1.0 同 surface 可用 `@catalogId` **混用多 catalog** 或 inline catalog，无默认 catalog 直接报错、不隐式回退。Basic Catalog 18 组件 + 14 函数；Foundation Catalog（26/31）是 alpha 且暂无渲染器。
- **无障碍/标识/主题**：`@accessibility` 强制映射各平台无障碍 API；实体名遵循 UAX #31；`Surface` 保留；`@` 保留给协议键；v1.0 移除硬编码主题，样式交宿主设计系统。

### 3.3 生成链路：catalog → skill → 推断格式 → 线协议

`[A] concepts/overview.mdx`、`concepts/inference-formats.mdx`、`concepts/catalogs.mdx` 说明 A2UI 把“模型生成”与“渲染端协议”拆开：

1. **Catalog 即契约**：Agent SDK 从组件 Schema、函数签名与 `instructions` 生成 A2UI skill（系统提示、语法、签名、示例），并校验模型只用 catalog 内组件/属性。
2. **可替换推断格式**：TS/Python/Dart 内置 **Express**（默认；`<a2ui>...</a2ui>` 哨兵块、位置参数构造器、`$/path = value`、嵌套内联，服务端编译为确定性 ID 的扁平消息）和 **Direct JSON**（`<a2ui-json>`、流式字符串修复），可自定义；另有实验性 `DecisionFormat`（配 TypeSafe Jev 等决策模型，让模型选组件/值而非写文本，见 `python/a2ui_agent_experimental`）。文档称线 JSON 约比位置调用长 3 倍、Schema 进提示约比紧凑签名多 2 倍 token。非 LLM 路径（规则/模板/状态机/分类器）也可直接构造线消息。
3. **编译校验与宏**：服务端对照 catalog 与 surface 状态校验、回错修复，产出标准消息。Python SDK（仅 Python）支持 `@macro`：服务端定义复合组件，模型写一行 `FlightCard(...)`，展开后仍是客户端已实现的组件，可只改服务端发布领域组件。
4. **质量工程**：`skills/a2ui/SKILL.md` 可让编程代理 `npx skills add a2ui-project/a2ui`；`eval/` 用 Inspect AI、加密数据集、断言/LLM judge；`blueprints/` 维护多语言 SDK 对齐；`conformance/` 用共享 YAML 套件跨语言验证 core/agent/adapter。

### 3.4 传输、MCP/A2A 生态与安全边界（事实）

- **传输无关**：规范要求有序可靠、消息定界、可携带元数据（能力交换/数据模型同步）、可选双向回传；**AG-UI 是标准绑定**；另有 **A2A 扩展**（`specification/v1_0/extensions/a2a/`）与 **MCP 扩展**（`extensions/mcp/`，857 行）；也支持 SSE+JSON-RPC、WebSocket、REST。
- **MCP 扩展**：MCP server 把可复用布局发布为 `a2ui://` 资源（媒体类型 `application/a2ui+json`），工具以 `_meta["org.a2ui/ui"].resourceUri` 关联模板，`tools/call` 返回 `updateDataModel` 等消息做每次调用的数据更新；通过 `_meta` 协商能力、`org.a2ui/rendererDataModel` 同步数据模型、转发 action/function/error。**MCP catalog**（`catalogs/mcp/v1/catalog.json`）提供 `McpApp` + `callMcpTool/transformData/updateDataModel/split/regexCapture`，把 `ui://` MCP Apps 嵌进受控**双 iframe 沙箱**（`@a2ui/sandbox`：CSP 交集、来源校验、导航检测等）。也支持在 Claude/Gemini 等 MCP Apps 宿主里渲染 A2UI。
- **渲染器/SDK**：官方 React/Lit/Angular/Flutter/SwiftUI/Compose（1.0 发布时 Compose 0.9.1，v1.0 “coming soon”）；社区生态很广（Vue、Svelte、React Native、Lynx、Compose Multiplatform、微信小程序、Go/终端、Ember、Streamlit 等）；core/agent SDK 有 TS、Python、Dart，Swift/Kotlin 偏客户端。
- **安全模型与边界**：不发送可执行代码、catalog 白名单、严格 schema 校验、`allowedCallers`/用户手势、外部 `$ref` 仅限标准类型且加载时不联网抓取、`@a2ui/sandbox` 双 iframe 隔离。但不等于自动安全：代理生成的 UI 仍可能仿冒/误导（InfoQ 报道有 HN 评论者担忧 UI 冒名）；“服务端展开使敏感值不进模型”只在宿主按宏/服务端注入实现时成立；默认渲染器遇非法组件结构整条丢弃 `updateComponents` 会空白屏（OpenUI 自测，属整树原子校验 vs 逐语句容错的取舍）。

### 3.5 成熟度与风险

v1.0 已稳定，多语言与一致性工程扎实，Google 内部（Gemini Notebook、Gemini Enterprise）及 Atlassian/Alation/Bloomberg/ByteDance 采用增加可信度。但 SDK 仓库版本仍全 0.x，协议一年内 v0.8→v0.9→v0.9.1→v1.0 多次破坏性变更（`evolution_guide.md`：`@` 前缀、renderer/agent 改名、`updateDataModel` 必填 `value`、MIME 变更等）；Compose 与 Foundation Catalog 滞后、宏仅 Python、决策模型实验性。接入方应锁版本并准备迁移成本。

---

## 4. 两条路线到底差在哪

| 维度 | OpenUI | A2UI |
| --- | --- | --- |
| 设计哲学 | 先让 LLM 写 UI 又快又可靠；语言+全栈框架，规范也是护城河 | 先让 UI 能跨组织/跨平台交换；协议、Schema、能力边界优先，格式与传输可换 |
| 谁生成、生成什么 | 模型直接写 OpenUI Lang，客户端解析；位置参数组合 library，可含表达式/状态/工具接线 | 模型写推断格式（Express 等）或 JSON，服务端编译；也可由宏/模板/状态机/决策模型生成，不必让 LLM 写布局 |
| 扩展性 | Zod 组件 + 自定义函数/动作；`library.extend`；动作与工具由宿主/客户端注册 | JSON Schema catalog（组件+函数+instructions）；v1.0 多 catalog 混用；服务端宏可无客户端发版新增组件；函数有 `allowedCallers`/手势边界 |
| 数据与交互 | `$` 状态、表达式、内建函数、表单校验；`Query/Mutation` 经 `toolProvider` 在**浏览器**执行，可不回模型 | 独立数据模型 + JSON Pointer/相对作用域 + 两向绑定 + `@checks`；本地函数与事件；v1.0 双向 RPC；动作/数据可回传代理 |
| 安全/信任边界 | 组件白名单+Schema 校验+语句级容错；无 catalog 协商/调用者权限模型，工具在客户端（更适合可信前端+自有代理） | 为不可信/远程代理设计：不执行任意代码、严格 Schema、调用边界、用户手势、无障碍、`$ref` 不联网；MCP Apps 有沙箱；仍需防仿冒与提示注入 |
| 跨端 | React 最成熟；Vue/Svelte/Angular/SwiftUI/Compose/React Native 有第一方 runtime；`channels` 覆盖 5 个聊天平台 | 官方 6 大框架 + 多语言 SDK + 大量社区渲染器；移动/跨端是核心卖点 |
| Token/性能 | 厂商自测输出 token 约为 A2UI 线 JSON 一半（见 2.3）；语句局部失败、流式 top-down | 线 JSON 冗长，但 Express 把模型侧改紧凑（官方称线 JSON 约 3× 位置调用、Schema 约 2× 紧凑签名）；决策模型可再降延迟；差距需按自己 catalog 实测 |
| 生态/MCP/Agent | 工具侧强：MCP client、LangChain/AG-UI、AI SDK、ADK 示例；格式可搭乘 AG-UI/MCP Apps；无正式 MCP 扩展 | 协议侧强：AG-UI 绑定、A2A 扩展、MCP 扩展+MCP catalog、ADK/A2A 包、CopilotKit、社区渲染器目录；与 Claude/Gemini MCP Apps 衔接 |
| 治理/商业 | Thesys 主导，MIT，Gateway/C1 商业层 | Google 主导（CLA/Google 规范），Apache-2.0，AndroidX/ADK 协同；路线由 Google 推动 |
| 落地成本/成熟度 | React/Node 团队 1-2 天出原型；预 1.0 包多、日更频繁、API 漂移 | quickstart 约 5 分钟，但 catalog/数据绑定/推断格式/传输绑定需学习；SDK 0.x、迁移多、Compose/Foundation 滞后 |

**“谁生成 UI”**：两者都是模型组合开发者目录，不是自由写 DOM。OpenUI 把生成格式当运行时语言（客户端解析/求值 DSL，工具查询也跑在客户端）；A2UI 把生成格式与线协议分开（服务端编译/校验，客户端只消费标准 JSON 与 catalog 绑定）。**判断**：二者不是同层替代品——`@openuidev/a2ui` 与 A2UI 的 Express/决策模型正是层间借用。

---

## 5. 与「一切皆插件」和 Cordis/daily-Core 的结合

**daily-Core 现状（事实，见 `workspace/research/daily-core/README.md`、`workspace/cordis-daily-core-review.md`）**：Node.js 22 + Cordis 4.0.0-rc.15 源码内嵌；`cordis.yml` 配置树一行启用一个插件；插件用 `provide/inject` 声明服务、`ctx.on/emit` 通信、`ctx.effect/interval` 注册可逆副作用，卸载自动回滚；默认装 server(3140)/logger/env/timer/http/server-acl/package-manager，可选 server-static、hmr 等。边界：单进程、可信插件拥有宿主 Node 权限、无隔离/多用户。「一切皆插件」因此是**可信能力的运行时装配与可逆启停**；生成式 UI 的模型输出不可信，两者之间必须有受控边界。

### 5.1 映射：把 UI 能力也做成插件

建议先加一个薄的 **`ui:registry` 服务插件**（别绑死某个 UI 框架）：

- 每个插件在 `apply` 时向 registry 注册：组件（预置渲染器组件名+参数 schema+描述）、工具/动作（绑定 Cordis 服务方法，声明是否需确认/权限）、提示片段；卸载自动撤销。
- registry 按启用插件生成 OpenUI `LibrarySpec`（供 `generateSystemPrompt` 与 `library.extend/remove`）或 A2UI `catalog.json`（组件/函数/instructions；可按插件拆多个 `catalogId`，v1.0 同 surface 混用）。
- `ui:agent` 插件负责 catalog→提示/skill→调模型→流式返回（OpenUI 用 `lang-core`，A2UI 用 Agent SDK+Express/AG-UI/SSE）；`server`/`server-static` 提供 Web 客户端与事件流；工具插件把动作映射到 allowlist 的 Cordis API，绝不暴露任意服务名/配置路径。
- 配 `theme/design-system` 与 `channel` 插件（OpenUI `channels` 直出 Slack/Telegram；A2UI 可跑在 MCP Apps 宿主或各端渲染器）。

**关键限制（判断）**：生成式 UI 只能用**客户端已实现**的组件；插件运行时新增 React 组件需先更新客户端 bundle（或构建期发布），服务端只能动态改“启用哪些已有组件/工具/提示/模板”。A2UI 服务端宏可用 Basic Catalog 组合新组件、无需客户端发版（仅 Python），更契合“插件即扩展”；OpenUI 的 `library.extend` 与自定义函数/动作在客户端，插件化需前端配合。

### 5.2 两条路线在 Cordis 里怎么用、值不值得

| 路线 | 具体用法 | 值不值得 | 主要风险 |
| --- | --- | --- | --- |
| **OpenUI** | `ui-agent` 用 `lang-core` 生成 prompt/解析/求值；前端 `@openuidev/react-lang` + 精简 `react-ui`（约 12-20 组件）；SSE 流式；`toolProvider` 指向 Cordis 鉴权 API 或 MCP client；IM 加 `channels`；可选 Autofix | **近期最划算的原型**：单 Web 控制台/聊天、React/TS 团队、成本延迟敏感；语言轻、组件多、交互不回模型；MIT 可自持 | 客户端执行工具（须鉴权/allowlist）；版本年轻；新组件要发前端；无跨端信任协议；Gateway 商业绑定 |
| **A2UI** | Cordis 侧用 TS/Python Agent SDK 生成 skill/编译；前端 `@a2ui/web_core` + `@a2ui/react`（或 Lit）；经 SSE/AG-UI 或 **MCP 扩展**暴露 `a2ui://` 模板+工具；每插件贡献 catalog；多端复用 Flutter/SwiftUI/Compose 渲染器；MCP Apps 用 `catalog-mcp`+沙箱 | **战略上更契合对外平台**：若 Cordis 要作为 MCP/Agent 服务器被 Claude/Cursor/Gemini 或手机/第三方应用消费，协议、catalog 混用、布局模板与权限边界可少走弯路；投入明显更大 | SDK 0.x、迁移；需多端渲染器/catalog 治理；提示与线消息更重；新组件仍要客户端实现；默认渲染器空白屏风险；Google 主导与 CLA |
| **混合** | `ui:registry` 同时导出两种规格；默认 OpenUI Lang 给自己的 Web 前端，A2UI 作对外/MCP/A2A 协议（`@openuidev/a2ui` 仅 experimental，不兼容标准 A2UI agent） | **建议的长期形态**：协议层与生成格式解耦，按客户端选；不要一开始做双栈，先把 registry 与统一 schema 建对 | 双倍维护；表达式/状态/函数/校验语义不完全对齐，需一致性测试；依赖实验包风险 |

### 5.3 给 Cordis 的具体建议

1. **先做“能力注册表”，别先做大平台**：`plugins/ui-registry` 先服务 5-10 个真实动作（查插件/配置、读日志、启停插件、改需确认的配置等），每个声明输入/输出 schema、是否需确认、对应哪个 Cordis 服务；同时导出两种规格，是「一切皆插件」与生成式 UI 的交汇点。
2. **近期原型选 OpenUI（判断）**：`lang-core` 生成提示词 + SSE；前端固定 12-20 个 React 组件（从内置库裁剪，避免 80+ 组件撑大提示）；模型只允许调 registry 的 allowlist 工具；**所有写操作必须用户点击触发并在服务端再次鉴权，禁止模型直接“调用任意 Cordis 服务”**；记录结构有效率、首屏时间、token、完成率。
3. **保留 A2UI 升级路径**：registry 数据结构预留 catalog 语义（`component` 判别、`@path` 数据绑定、调用者权限/用户手势），OpenUI 适配器可忽略；传输与 UI 协议分开。需要外部 MCP/A2A 代理、手机/Flutter 客户端或第三方宿主时再做 A2UI 原型：用 v1.0 + Express（别手写线 JSON）+ `@a2ui/react`/Lit + MCP 扩展 + `@a2ui/sandbox`，锁 SDK 版本并按 `conformance` 思路回归。
4. **安全底线（两者通用）**：模型输出按不可信处理；工具/动作服务端鉴权审计；敏感数据不经模型；Markdown/URL 白名单消毒（XSS/钓鱼面自测）；敏感操作展示 diff、确认后执行；OpenUI `toolProvider` 只暴露白名单，防 `Query/Mutation` 绕过 registry。
5. **风险清单**：两者高频迭代，固定版本并回看变更日志；OpenUI 的 React 生态与 Gateway 绑定、A2UI 的 0.x SDK 与协议迁移是主要技术债；成本/延迟对模型和提示极敏感，须用自己的 catalog 与真实任务评测；插件核心只依赖 registry 抽象，别把两种格式扩散到各业务插件。

---

## 6. 结论与选择建议

- **适用场景**：选 **OpenUI**——自家 Web/React 聊天助手/仪表盘/Copilot/可交互卡片；成本与延迟敏感、交互希望少回模型、要最快出效果；需投递 Slack/Teams/Discord/Telegram/WhatsApp（`channels`）；接受 MIT + 可选 Gateway。选 **A2UI**——跨端同一代理输出；代理与客户端跨信任边界（远程/第三方/MCP 宿主）；要版本化协议、catalog 协商/混用、无障碍、双向 RPC、MCP/A2A/AG-UI 生态；有资源维护 catalog 与多语言 SDK、能接受 0.x 迁移。
- **长期路线判断（判断）**：协议层会向标准靠拢，A2UI 凭 Google 背书、跨端渲染器、MCP/A2A/AG-UI 绑定与一致性工程，是最有力候选之一；但生成格式不会统一——OpenUI Lang、A2UI Express、决策模型（Jev 等）会继续竞争，由 token 成本、可靠性、延迟和模型迭代检验。OpenUI 定位为可搭乘 AG-UI/MCP Apps 的生成层并做 A2UI 适配，A2UI 也在吸收紧凑格式/决策模型；**更可能形成“协议/传输（A2UI）+ 生成格式/应用框架（OpenUI 等）并存或组合”的格局**，而非一家通吃。
- **如果只选一条先做原型**：对 Cordis 当前阶段（单进程、可信插件、Node/JS、暂无对外多端/跨组织需求），建议**先用 OpenUI 做内部 Web 控制台/agent 面板原型**：改动小、复用 React 组件、短期体验和 token 成本更好；按 5.3 的 registry 抽象保留 A2UI 适配器。若方妍的目标从“自用”转为“对外平台/协议/多端生态”，则应反转为 **A2UI 优先**，OpenUI 仅作自家 Web 前端可选生成格式。
- **原型验收指标（1-2 周）**：① 结构有效率（解析成功、有 root、引用完整、无未知组件/缺参）；② 首屏可见时间与单次 token；③ 代表性任务完成率（如“列出插件并停用一个插件”“查看某插件配置并改一个字段”）；④ 安全测试（越权工具调用、恶意提示/数据注入、Markdown XSS、仿冒文案）；⑤ 插件启停后 registry→提示/目录更新正确。

---

## 7. 主要依据与链接

**本地仓库路径（相对 `workspace/ui-research/`）**
- OpenUI：`repos/openui/README.md`；`spec/{overview,language,prompt}.md`；`packages/{lang-core,react-lang,react-ui,channels,a2ui,server}/README.md`；`docs/content/docs/openui-lang/{architecture,renderer,whats-new,defining-components}.mdx`、`docs/content/docs/surfaces/channels.mdx`；`docs/content/blog/{state-of-generative-ui-report,generative-ui-benchmark}.mdx`；`package.json`、`ADOPTERS.md`、`SECURITY.md`。
- A2UI：`repos/a2ui/README.md`、`CONTRIBUTING.md`、`specification/versions.json`；`specification/v1_0/docs/{a2ui_protocol,a2ui_custom_functions,evolution_guide,sdks_spec}.md`；`specification/v1_0/extensions/{mcp,a2a}/docs/a2ui_extension_specification.md`；`docs/site/src/content/docs/concepts/{overview,catalogs,inference-formats,actions-and-functions,sdks}.mdx`、`when-to-use-a2ui.mdx`、`guides/{macros,mcp-overview}.mdx`；`catalogs/{basic/v1/catalog.json,foundation/README.md,mcp/v1/catalog.json}`；`typescript/catalogs/mcp/README.md`、`typescript/utilities/sandbox/README.md`、`typescript/agents/a2ui_agent/KNOWN_GAPS.md`；`skills/a2ui/SKILL.md`；`package.json`、`eval/README.md`、`conformance/`、`blueprints/README.md`、`samples/simple_chat/README.md`。
- Cordis/daily-Core：`workspace/research/daily-core/README.md`；`workspace/cordis-daily-core-review.md`；`workspace/research/cordis/`（研究 fork 文档，仅作「一切皆插件」背景）。

**外部来源**
- GitHub REST API（2026-12-16 查询 `thesysdev/openui`、`google/A2UI`/`a2ui-project/a2ui` 的 stars、forks、issues、license、language、contributors/commits 分页信息）。
- Thesys, “Why We're Open Sourcing OpenUI”, 2026-03-09：<https://www.thesys.dev/blogs/openui>
- Google Developers Blog, “Introducing A2UI: An open project for agent-driven interfaces”, 2025-12-15：<https://developers.googleblog.com/introducing-a2ui-an-open-project-for-agent-driven-interfaces/>
- Google Developers Blog, “A2UI 1.0: Build delightful, fast, reliable, agentic experiences”, 2026-11-11：<https://developers.googleblog.com/a2ui-10-build-delightful-fast-reliable-agentic-experiences/>
- InfoQ, “Google Releases A2UI 1.0 with Bidirectional Function Calls for Agent-Driven Interfaces”, 2026-12-06：<https://www.infoq.com/news/2026/12/google-a2ui-1/>
- Dataconomy, “Google releases A2UI 1.0 with bidirectional agent function calls”, 2026-12-07：<https://dataconomy.com/2026/12/08/google-releases-a2ui-10-with-bidirectional-agent-function/>
- OpenUI 文档：<https://www.openui.com/docs>；A2UI 文档：<https://a2ui.org>（`llms.txt`/`llms-full.txt` 可作代理索引）。

> 说明：第 2.3 节 OpenUI 基准、Google 博客中的采用方与路线数字均为**当事方自述**；本报告尽量以仓库内规范、代码与文档交叉核对，推断以“判断”标注。
