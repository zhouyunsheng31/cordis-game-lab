# Cordis Arena 浏览器版（纯前端 · 游戏化改版）

浏览器版把同一个 Cordis Arena 打包成纯静态站点：**Cordis 4 内核和 `plugins/*.js` 里的全部游戏插件直接在浏览器中运行**，不需要 Node 服务器、不需要 WebSocket、没有外部 CDN 依赖。

- 在线地址：**https://cordis-arena.vercel.app/** （Vercel 静态部署，公开访问）
- 源码目录：`browser/`，构建入口：`scripts/build-browser.mjs`，产物：`browser/dist/`
- 服务端版保持原样：`npm start` → `http://127.0.0.1:3140/`（同一批 `plugins/*.js`，`npm run verify` 仍通过）

## 2026-12-17 真游戏化改版

方妍（老板）之前批评浏览器版「这个不叫游戏，叫看板」——右侧插件面板占了主角，游戏区只是暗色网格上几个几何图形。这一版把浏览器版重做成**真正像游戏、有手感、视觉有吸引力**的肉鸽动作游戏，同时保住「一切皆插件」架构：

### 游戏优先的 UX

- **打开即标题页**：星辉庭院主视觉 + 妍的角色立绘（`browser/public-assets/hero.webp`，用 `gen-image` 参考头像生成）、游戏标题、特性标签、操作说明、历史最高分与「开始冒险」大按钮；点击开始才进入游戏，菜单期间世界保持暂停（`pause` 插件 `set-pause`）。
- **游戏区几乎占满全屏**：Canvas 逻辑分辨率 960×600，按视口自适应等比缩放（桌面 1360×900 下约 1360×850，手机竖屏居中、横屏铺满高度）；顶部只有精简 HUD：头像 / 等级、生命条 + 护盾层数、经验条、波次、计时、得分、击杀 / 最高分、已选卡牌小图标。
- **实验室抽屉默认隐藏**：右上角「实验室」按钮或 `Tab` 打开，`Tab` / `Esc` / 点击遮罩关闭。抽屉里保留研究演示能力：
  - 插件目录列表（内核 / 系统 / 模组徽章 + 描述 + id）；
  - **插件启停开关**：4 个静态 mod 与 `enemies / elites / ai / collision / combat / dash / pickups / progression / upgrades / hud / pause` 等系统插件可运行中停用 / 恢复（Cordis `fiber.dispose()` / `ctx.use()`），停用后对应实体、卡牌、系统立即撤销，列表保留开关可随时开回；
  - `chaos` 动态热插拔按钮（`live-mods` 运行时 `import()`），按 `M` 同样有效。
- **完整游戏界面**：标题页、暂停（`P` / `Esc` / 右上角按钮，显示继续 / 重开 / 实验室）、升级三选一卡牌、死亡结算（最终得分、最高分、等级、击杀、波次、存活时间、新纪录徽章、再来一局）、音效静音开关（`localStorage` 持久化）。
- **手机触屏**：`(pointer: coarse)` / 触屏设备自动显示左下虚拟摇杆（拖动摇杆 → 8 向按键 → `game:input`）与右下「闪」冲刺按钮（带冷却进度环），卡牌可点选；`390×844` 视口完整布局。

### 美术与游戏感（不再是暗色网格 + 圆点）

- **程序化 Canvas 美术**（`browser/art.js`）：
  - **竞技场「星辉庭院」**：夜空渐变 + 星云光晕、石质外框与金色角饰、16 块径向扇形石板 + 内圈石板、中央星辉法阵（同心符文环、20 个手绘符文、八角星轨迹与纹章）、四角火盆（每帧动态火焰与光晕）、漂浮光尘、旋转符文虚线、暗角；全部预渲染到离屏 Canvas 后每帧叠加动态氛围。
  - **主角妍**：Q 版助手角色（深青双丸子头 + 橙色蝴蝶结 + 小锅发卡 + 橙色卫衣 + 胸口小锅徽章 + 琥珀色大眼睛），有朝向翻转、视线跟随、走路摆动与迈步、呼吸浮动、浮空青色能量球、残影、低血量表情与光环。
  - **敌人类型识别与动画**：小恶魔 `grunt`（红色有角，怒眉尖牙）、疾行者 `runner`（橙色菱形 + 尾焰）、重甲 `tank`（紫色六边形装甲 + 发光眼 + 裂纹）、分裂史莱姆 `slime`（薄荷色果冻 + 腮红）、小史莱姆 `spawnling`、混沌星体 `chaos`（旋转星刺 + 独眼）、精英 `elite`（洋红金冠 + 尖刺 + 光环）、首领 `boss`「星蚀领主」（巨大暗红球体 + 双角 + 金冠 + 三眼 + 锯齿嘴 + 环绕火珠）。所有敌人有落地阴影、弹跳 / 摆动、受击闪白 + 压扁回弹、受击血条（仅受伤后显示；精英 / 首领常显，首领带名字大血条）。
  - **拾取物**：旋转闪烁经验结晶（大小两种）、治疗心；子弹为带拖尾的发光弹丸（暴击更大更亮）。
  - **通用组件协议兜底**：未知插件实体仍按 `render` 组件（shape / color / radius / glow / stroke / spin / pulse / opacity / pointer / health）绘制，`render.sprite` 只用于可选的美化精灵。
- **打击感与粒子反馈**（`browser/render.js` + `browser/audio.js`）：
  - 子弹拖尾、枪口火花、命中火花与伤害数字（暴击金色「暴击 2」）、击杀爆裂粒子 + 冲击波、精英 / 首领击破大字与强震屏、拾取粒子、升级金色冲击波、受伤红边闪烁 + 震屏、低血量脉冲红边、全屏闪光衰减。
  - 连杀计数（2.7 秒内连续击杀显示「× N 连杀」）、波次 / 精英 / 首领 / 升级横幅丝带、精英与首领击杀额外震屏。
  - **WebAudio 合成音效 + 轻量背景乐**（零外部资源）：射击、命中、暴击、击杀、拾取、治疗、升级、选牌、受伤、冲刺、护盾、格挡、回充、暂停、波次、首领登场、死亡、新纪录、按钮提示音；五声音阶拨弦循环 BGM（暂停时压低）；静音开关实时生效。
- **卡牌 UI**：真正的卡牌样式——稀有度边框与标签（普通 / 稀有 / 史诗）、图标徽章 + 旋转虚线环、名称、描述、按键提示、悬停上浮 + 流光扫过、入场动画；按 `1/2/3` 或点击选择。卡牌数据仍由各插件通过 `game:upgrades.register()` 注册（含 `icon` / `color` / `rarity` / `weight` / `description`）。
- **性能**：缓存径向光晕贴图替代每帧新建渐变、移除逐粒子 `shadowBlur`、粒子加法混合分组绘制、按显示尺寸计算 Canvas 后备缓冲（手机约 0.32MP、桌面 0.58MP）、跳过重复的 `world.snapshot()`、去掉 HUD 上的 `backdrop-filter`。Headless Chromium 实测 60fps（手机视口）/ 50fps+（桌面），世界时间 1:1 推进。

### 玩法与肉鸽手感（规则仍全部在 `plugins/*.js`）

新增 / 强化的插件（全部随 `cordis.yml` 与浏览器 `MANIFEST` 装载，可独立启停）：

| 插件 | 类型 | 作用 |
| --- | --- | --- |
| `plugins/pause.js` | system | `P` / `Esc` / 按钮手动暂停与恢复（`world.manualPaused`），三选一自动暂停不受影响 |
| `plugins/dash.js` | system | `空格` / `Shift` / 触屏「闪」冲刺：向移动方向（静止时朝面向）位移、0.28s 无敌、2.4s 冷却；贡献升级卡「幻影疾步」（冷却 -25%） |
| `plugins/elites.js` | system | 第 2 波起每波一只精英，每 4 波（第 4 / 8… 波）一只首领「星蚀领主」；高血量高分数高经验，卸载时清理自己生成的敌人 |
| `plugins/enemies.js` | system | 新增分裂史莱姆 `slime`（击杀分裂成 2 只 `spawnling`）与对应 `sprite` 字段；保留原有 grunt / runner / tank 与波次权重 |
| `plugins/combat.js` | system | 新增暴击（基础 6% + 升级卡「弱点洞察」+12%，双倍伤害）与穿透（升级卡「穿透弹」+1）；子弹寿命 1.0s，按暴击调整弹丸外观；新增卡牌图标 / 稀有度 |
| `plugins/pickups.js` | system | 精英 / 首领额外掉落治疗心（+18 / +30 HP）；初始结晶围绕中央法阵生成，磁力吸取更顺滑 |
| `plugins/upgrades.js` | system | 选牌后把已选卡牌记录到 `player.upgrades`（HUD 小图标来源）；基础卡牌描述 / 图标优化 |
| `plugins/world.js` / `loop.js` | core | 增加 `manualPaused` 与快照字段；手动暂停时世界冻结 |
| `plugins/player.js` | system | 基础磁力 54 → 78，配合初始结晶让开局成长更快 |

升级卡池（全部插件注册）：基础 4 张（疾风之靴 / 生命强化 / 磁力核心 / 应急修复）+ 战斗 4 张（火力增幅 / 高速射击 / 弱点洞察 / 穿透弹）+ 冲刺 1 张（幻影疾步）+ 护盾 mod 的护盾扩容 + 扇形弹幕 mod 的扇形弹幕，共 11 张（未启 mod 时 9 张）。

数值节奏：初始 3 颗结晶在中央法阵旁，约 2~4 秒拿到第一张卡；每 14 秒一波，约 14s 第 2 波精英、28s 第 3 波重甲、42s 第 4 波首领，50~70 秒完成一轮有压力的完整构筑体验；站桩约 40 秒阵亡，绕场走位约 50~70 秒，鼓励再来一局刷新最高分。

## 截图

由 `scripts/verify-browser.mjs` 在 headless Chromium（1360×900 桌面 / 390×844 手机触屏）实际运行时截取：

| 桌面标题页 | 桌面战斗（第 2 波 · 精英） |
| --- | --- |
| ![标题页](preview-title.png) | ![桌面战斗](preview-desktop.png) |

| 升级三选一卡牌 | 死亡结算 |
| --- | --- |
| ![卡牌](preview-cards.png) | ![死亡结算](preview-death.png) |

| 实验室 · 插件抽屉 | 手机竖屏战斗（虚拟摇杆 / 冲刺） |
| --- | --- |
| ![实验室](preview-lab.png) | ![手机战斗](preview-mobile.png) |

手机标题页：`docs/preview-mobile-title.png`

## 操作

| 操作 | 键盘 | 触屏 |
| --- | --- | --- |
| 移动 | `W` `A` `S` `D` / 方向键 | 左下虚拟摇杆 |
| 冲刺闪避 | `空格` / `Shift` | 右下「闪」按钮（冷却环） |
| 自动攻击 | 无需按键，自动瞄准最近敌人 | 同左 |
| 选择升级卡牌 | `1` `2` `3` 或点击 | 点击卡牌 |
| 暂停 / 继续 | `P` / `Esc` / 右上角按钮 | 右上角暂停按钮 |
| 开始游戏 | `Enter` / `空格` 或点「开始冒险」 | 点「开始冒险」 |
| 重开（结算后） | `R` / `Enter` 或按钮 | 点「再来一局」 |
| 实验室 / 插件抽屉 | `Tab` / 右上角「实验室」按钮（`Esc` 关闭） | 右上角图标 |
| 动态装卸 chaos 模组 | `M` 或抽屉按钮 | 抽屉按钮 |
| 静音 | 右上角 `♪` 按钮 | 同左 |

## 本地构建与运行

```bash
export PATH=/root/.pots/node/bin:$PATH
cd cordis-game-lab
npm install                 # 安装 esbuild（devDependencies）
npm run build:browser       # 输出 browser/dist/
python3 -m http.server 8080 -d browser/dist
# 打开 http://127.0.0.1:8080/（URL 可带 ?seed=424242 固定种子）
```

> 产物使用原生 ES Module（含动态 import），需要用 HTTP 静态服务器访问，不能 `file://` 双击打开。
> 任意静态托管都可以（Vercel、Netlify、GitHub Pages、Nginx 等），无需服务端运行时。

完整冒烟验证（headless Chromium，桌面 + 手机视口）：

```bash
# 本机已有 playwright-core 时可指定路径（脚本也会自动找 /tmp/pwtest/... 与常见 Chromium 路径）
PLAYWRIGHT_MODULE=/tmp/pwtest/node_modules/playwright-core/index.mjs node scripts/verify-browser.mjs
# 验证已部署地址（默认不改写 docs/ 截图）：
VERIFY_SCREENSHOTS=0 node scripts/verify-browser.mjs https://cordis-arena.vercel.app
```

## 浏览器版架构

```
index.html + style.css（public/style.css + browser/extra.css）
  └─ <script type="module" src="./assets/app.js">
       ├─ browser/main.js       入口：bootArena() → ctx.use(BrowserInput) → ctx.use(BrowserRender, { arena })
       ├─ browser/engine.js     在浏览器里 new Context()，按 cordis.yml 同款清单逐项 ctx.use()
       │    │                   并暴露 togglePlugin() / pluginStates() 给实验室抽屉
       │    ├─ cordis（打包进产物）
       │    ├─ @cordisjs/timer（用浏览器 setInterval 提供 std:timer，驱动 loop）
       │    └─ ../plugins/*.js：world · catalog · loop · input · player · enemies · elites · ai ·
       │         collision · combat · dash · pickups · progression · upgrades · lives · hud ·
       │         pause · mods/double-enemies · mods/shield · mods/multishot · mods/overdrive · live-mods
       ├─ browser/input.js      键盘 / 触屏适配插件：键盘与虚拟摇杆 → game:input；
       │                        空格冲刺、P 暂停、1/2/3 选牌、R 重开、M 动态模组 → game/control / reset
       ├─ browser/render.js     表现层插件：读 world.snapshot() + catalog.list() + 订阅 Cordis 事件，
       │                        绘制 Canvas、粒子、DOM HUD/卡牌/结算/暂停/实验室/触屏控件
       ├─ browser/art.js        程序化美术：竞技场背景预渲染、氛围动画、主角与敌人 / 拾取物精灵
       ├─ browser/audio.js      WebAudio 合成音效与轻量背景乐
       ├─ assets/hero.webp      标题页妍主视觉（源图由 gen-image 生成，WebP 约 175KB）
       ├─ assets/avatar.webp    HUD 头像（裁剪自同一主视觉，约 35KB）
       ├─ assets/favicon.svg    站点图标
       └─ assets/mods/chaos.js  chaos 模组单独成块，供 live-mods 运行中按 import.meta.url 动态 import
```

### 与 cordis.yml 一致的游戏清单

`browser/engine.js` 的 `MANIFEST` 与 `cordis.yml` 的游戏部分一一对应（顺序和配置值一致）：

| 插件 | 浏览器版配置（同 cordis.yml） |
| --- | --- |
| `world` | `width: 960, height: 600`（默认随机种子，可用 `?seed=` 指定） |
| `loop` | `tickRate: 30`，用 `@cordisjs/timer` 的 `ctx.interval` 自动驱动 |
| `player` | `speed: 235`（基础磁力 78） |
| `enemies` | `baseInterval: 1.3, maxEnemies: 16, baseSpeed: 64, waveDuration: 14` |
| `elites` | 默认配置：第 2 波起精英，每 4 波首领 |
| `combat` | `fireInterval: 0.46, bulletSpeed: 560`（子弹寿命 1.0s，暴击 / 穿透） |
| `dash` | `cooldown: 2.4` |
| `upgrades` | `choices: 3` |
| `lives` | `maxHp: 100, invulnTime: 1.0` |
| `mods` | `mod-double-enemies` · `mod-shield` · `mod-multishot` · `mod-overdrive` 全部启用 |
| `pause` | 手动暂停控制（`P` / `Esc` / 按钮） |
| `live-mods` | 运行中动态装卸 `mods/chaos.js`（按 `M` 或抽屉按钮） |

**浏览器版没有重写任何游戏规则**：刷怪、AI、碰撞、自动攻击、暴击 / 穿透、冲刺、精英 / 首领、掉落、治疗心、升级三选一、护盾、狂暴、动态 chaos 全部由 `plugins/*.js` 原文件执行；`browser/` 只提供运行时适配（Cordis 启动、输入、渲染、音效）与实验室的插件启停宿主能力。

### 浏览器专用插件与服务

- `browser/input.js`（目录 id `browser-input`，`kind: core`）：替代服务端 `plugins/net.js` 的输入转发部分。WASD / 方向键写入 `game:input`；`空格` / `Shift` 发 `game/control { action: 'dash' }`；`P` / `Esc` 发 `toggle-pause`；`1/2/3` 发 `choose`；`R` / `Enter` 结算后调用 `loop.reset()`；`M` 发 `toggle-live`；提供 `setStick(x, y)` 把虚拟摇杆映射为 8 向按键，`setMenu(true/false)` 在标题页屏蔽游戏输入。调试接口 `window.__arena.browserInput`。
- `browser/render.js`（目录 id `browser-render`，`kind: system`）：读通用快照驱动 Canvas 与 DOM，订阅 `game/enemy-damaged`、`game/enemy-killed`、`game/pickup`、`game/player-damaged`、`game/hit-blocked`、`game/level-up`、`game/upgrade-chosen`、`game/wave`、`game/boss-spawned`、`game/bullet-fired`、`game/dash`、`game/pause-changed`、`game/over`、`game/reset` 做粒子 / 飘字 / 音效 / 连杀 / 结算反馈；通过 `browser:render` 服务暴露 `start()`、`toggleLab()`、`refresh()`、`audio` 等调试与验证句柄。它不认识具体插件数值逻辑，新插件实体仍按通用 `render` 组件兜底绘制。
- **实验室插件启停**：`browser/engine.js` 记录每个 MANIFEST 插件的配置与 Cordis fiber，`togglePlugin(id)` 对可切换插件调用 `fiber.dispose()` / `ctx.use()`，插件自己的 `ctx.effect` 清理逻辑会撤销其 catalog 登记、系统、实体与升级牌；禁用后的插件元数据缓存在渲染器里，抽屉仍显示该条目和开启开关（`pluginStates()` 给出启停状态）。
- `browser/art.js` / `browser/audio.js`：纯表现层模块，不参与规则。

### 美术素材与构建

- 标题页主视觉由 `gen-image -r .../stickers/raw/avatar_gpt.png --background transparent --size 1024x1024 --quality high --wait "..."` 生成，脚本转换成 WebP 放在 `browser/public-assets/hero.webp`（1024 源图 → 820px WebP 约 175 KB）与头像 `avatar.webp`（约 35 KB）；构建时复制到 `dist/assets/`，**不 base64 内联进 JS**。
- 游戏内主角、敌人、场景、粒子全部用 Canvas 程序化绘制（无外部图片 / 音频资源）。
- `scripts/build-browser.mjs` 步骤：esbuild 打包 `browser/main.js`（含 Cordis 内核、`@cordisjs/timer`、`browser/art.js`、`browser/audio.js`、全部 `plugins/*.js`）→ 单独打包 `plugins/mods/chaos.js` → 合并样式 `public/style.css + browser/extra.css` → 复制 `browser/public-assets/*` 到 `dist/assets/`。

### 确定性

`world` 插件的 seeded RNG、`loop` 的固定步长和优先级系统排序都没有变。新插件（pause / dash / elites / 史莱姆分裂 / 暴击等）全部是确定性的（暴击用 `world.chance` 走世界 RNG）。`test/browser.test.js` 用同一种子、同一输入脚本分别运行浏览器版引擎和服务端版引擎 240 tick（途中触发升级三选一、选牌、动态装卸 chaos），断言每一帧 `world.snapshot()` 与事件序列完全一致；`test/game-core.test.js` 仍验证两次独立运行逐帧一致。

## 与服务端版的区别

| | 服务端版（`npm start`） | 浏览器版（`browser/dist`） |
| --- | --- | --- |
| Cordis 内核运行位置 | Node 进程（`src/main.js` + `Include('./cordis.yml')`） | 浏览器页内（`browser/engine.js` 直接 `new Context()` + `ctx.use()`） |
| 插件来源 | `cordis.yml` → `plugins/*.js` | 同一批 `plugins/*.js` 源文件，经 esbuild 打包 |
| 游戏规则 | `plugins/*.js` 插件 | 完全相同，无重写（含新增 pause / dash / elites） |
| 状态同步 | `loop` 30Hz → `plugins/net.js` WebSocket 广播快照 | 每帧 rAF 直接读 `game:world.snapshot()`（同 tick 复用快照） |
| 输入 | 键盘 → WS `input` → `plugins/net.js` → `game:input` | 键盘 / 虚拟摇杆 → `browser/input.js` → `game:input`；空格 / P 等走 `game/control` |
| 渲染 | `public/client.js`（WS 客户端，旧版看板式界面） | `browser/render.js` + `art.js` + `audio.js`（游戏化界面、程序化美术、粒子与音效） |
| 插件面板 | 右侧常驻面板（服务端旧版） | 默认隐藏的「实验室」抽屉：插件列表 + 运行中启停开关 + 动态 chaos 按钮 |
| HTTP API | `/api/status`、`/api/snapshot`（`plugins/status.js`） | 无（纯静态；调试可用 `window.__arena.snapshot()`） |
| 额外基础插件 | logger / env / http / server / server-static 等 | 只保留 `@cordisjs/timer`（`std:timer`） |
| 插件目录多余项 | `net`、`status` | `browser-input`、`browser-render` |
| 最高分 | 服务端进程内存，多客户端共享 | 页面内 `world.bestScore` + `localStorage` 历史最高（刷新保留） |
| 部署 | Node 进程常驻 | 纯静态文件，可放任意静态托管 / CDN |

## 构建产物（2026-12-17 实测）

```
browser/dist/
  index.html                约 10.9 KB
  style.css                 约 62.3 KB（public/style.css + browser/extra.css）
  assets/app.js             约 155.2 KB（minified：Cordis 内核 + timer + 全部游戏插件 + 浏览器入口 + 美术/音效）
  assets/mods/chaos.js      约 1.3 KB（live-mods 按需动态 import）
  assets/hero.webp          约 174.8 KB
  assets/avatar.webp        约 34.8 KB
  assets/favicon.svg        约 0.6 KB
```

## 测试与验证

- `npm test`：**27/27 通过**（原 21 个用例 + 新增 `test/features.test.js` 6 个用例）。
  - 原有 21 个覆盖：配置树装载、服务端确定性 / 核心规则、mod 差异、动态装卸、HTTP + WS 冒烟、浏览器引擎逐帧一致性、浏览器输入、构建产物检查。
  - 新增 6 个覆盖：暂停插件（冻结 / 恢复 / reset）、冲刺插件（位移 / 无敌 / 冷却 / 升级卡）、精英与首领波次（第 2 波精英、第 4 波首领）、暴击与升级卡记录 / 卡池、史莱姆分裂与治疗心拾取、浏览器引擎插件启停（`togglePlugin`）。
- `scripts/verify-browser.mjs`（headless Chromium / Playwright）**33 项检查全部通过**：
  - 桌面 1360×900：标题页（Canvas 绘制、HUD / 抽屉默认隐藏、菜单暂停）→ 开始 → WASD 移动 → 空格冲刺 → 自动击杀 → 拾取经验 → 三选一卡牌 UI（图标 / 稀有度 / 描述 / 数字键）→ HUD 卡牌图标 → `P` 暂停冻结 → `Tab` 实验室（24 个插件条目 / 15 个开关）→ 停用 / 恢复 `mod-shield` → 动态装卸 `chaos` → 死亡结算数据完整 + 新纪录 → 按钮重开 → 自然游玩到第 2 波（精英出场 / 多类型敌人）→ 无 JS 报错；截图 `docs/preview-{title,desktop,cards,death,lab}.png`。
  - 手机 390×844 触屏：标题页无溢出且开始按钮在视口内 → 开始后显示 HUD 与触屏摇杆 / 冲刺按钮 → 拖动摇杆移动并松手停止 → 触屏冲刺 → 卡牌完整在视口内并点选 → 战斗画面与控件同屏 → 无 JS 报错；截图 `docs/preview-mobile{,-title}.png`。
  - 同一脚本支持验证生产地址（`VERIFY_SCREENSHOTS=0 node scripts/verify-browser.mjs https://cordis-arena.vercel.app`），部署后实测通过。
- 服务端版回归：`npm start` + `node scripts/verify.mjs http://127.0.0.1:3140` 通过（HTTP / API / WS，24 个插件）。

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
