# AGENTS.md

## 语言要求
- 始终使用中文回复用户。
- 代码注释、UI 文案、提交信息尽量使用中文（代码标识符用英文）。

## 项目简介
- 抖音小游戏《一掷千金》（Deal or No Deal）原生 Canvas 版。
- 玩家从 26 个箱子中选择命运之箱，逐轮开箱排除金额；银行家按剩余期望值报价，玩家选择成交、继续或使用一次讨价还价。
- 游戏内金额全部是虚拟筹码，不涉及真实货币、充值或提现。

## 技术约束
- 目标平台：抖音小游戏，使用抖音开发者工具编译、预览、真机调试和上传。
- 运行时无 DOM、无 CSS、无 `window`/`document`；平台能力统一使用 `tt.*`。
- 不使用微信小程序 API（如 `wx.*`）。
- 广告、分享、存储、触摸、音频均通过 `src/platform.js` 或 `src/storage.js`、`src/audio.js` 适配。
- 原生 Canvas 2D + CommonJS，不引入 Cocos/Laya 等引擎依赖，也没有 npm 运行时依赖。
- 发布前必须由项目所有者提供真实 appid 和激励视频广告位 ID。

## 工作区状态
- 已完成从 H5/DOM 原型到抖音小游戏 Canvas 版的重构。
- 根目录是抖音小游戏工程；旧 H5 原型在 `legacy-web/`，浏览器预览在 `preview/`，上架图标和文案在 `store/`，都通过 `packOptions.ignore` 排除。
- 当前 `project.config.json` 的 appid 是占位符，`src/config.js` 的 `ticket.adUnitId` 为空，不能直接提审上线。
- 当前是 git 仓库，主分支为 `main`，提交信息使用中文；改代码前先确认工作区状态。
- **3D 舞台版重写工程在 `cocos/`**（Cocos Creator 3.8.8 + TypeScript），方案见 `docs/3d-rewrite-plan.md`。已完成 M2 灰盒舞台、首轮视觉重做、M3 性能优化与美术升级：`ui/theme.ts` 设计系统（含品牌字体加载）、`stage/meshMerge.ts` 静态网格合并、`stage/boxGeometry.ts` 圆角倒角箱体与 U 形提手、`Stage.ts`（每箱 3 个 MeshRenderer、4 盏平行光，全材质走自研 Shader）、`assets/resources/effects/`（金箔流光/柔和辉光/舞台地台，含细节贴图采样）、`assets/resources/textures/`（程序化皮革与拉丝金）、`assets/resources/fonts/`（思源宋体标题/思源黑体正文字符子集）、`GameUI.ts`、`Main.ts`、`AudioService.ts`、`PlatformService.ts`。DrawCall 1033 → 130，三角面 21361；`settings/v2/packages/engine.json` 功能裁剪后微信/抖音包体均约 3.4MB（低于 4MB）。本地试玩：`cd cocos && node tools/preview-server.js` → http://127.0.0.1:3010/。剩余：真机验证、正式商业模型与配音、真实 appid 与广告位。根目录原生 Canvas 工程保留为线上基线与规则对照，不要在未确认前删除。

## 目录结构
```
.
├── game.js                  # 小游戏入口：创建 Canvas、启动控制器
├── game.json                # 抖音小游戏配置
├── project.config.json      # 项目配置、appid、打包忽略规则
├── src/
│   ├── config.js            # 金额、9 轮配置、门票、台词、广告位
│   ├── gameManager.js       # 纯逻辑，不依赖 Canvas/tt
│   ├── renderer.js          # Canvas 绘制、布局、触摸热区
│   ├── app.js               # 流程控制器、触摸事件、台词节奏
│   ├── platform.js          # tt.* 适配、广告、分享、Toast、震动
│   ├── storage.js           # tt/浏览器/内存存储适配
│   ├── audio.js             # 音效池
│   ├── easing.js            # 动效时长/缓动令牌与 cubic-bezier 求值
│   └── utils.js             # 金额格式化、文案、日期
├── audio/                   # 16-bit PCM WAV 音效
├── test/                    # Node 测试（逻辑 + 5000 局模拟）
├── tools/
│   ├── build-preview.js     # 将 CommonJS 源码打包为 preview/bundle.js
│   ├── generate-audio.js    # 重新生成音效
│   └── generate-store-icon.ps1 # 重新生成上架图标（PowerShell）
├── store/                   # 上架图标（512/1024）与上架文案（不打包）
├── docs/
│   └── 3d-rewrite-plan.md   # 3D 舞台版重写方案（Cocos Creator 3.8 LTS）
├── cocos/                   # 3D 舞台版重写工程（不打包进旧版小游戏）
│   ├── assets/scripts/core/ # 纯 TS 核心逻辑（不依赖 Cocos）
│   ├── assets/scripts/stage/# Stage.ts + meshMerge.ts（3D 舞台与网格合并）
│   ├── assets/scripts/ui/   # GameUI.ts + theme.ts（2D 玻璃 UI 与设计令牌）
│   ├── assets/scripts/platform/ # PlatformService.ts + AudioService.ts
│   ├── assets/resources/effects/ # 自定义 effect：gold-foil / soft-glow / stage-floor
│   ├── settings/v2/packages/engine.json # 引擎功能裁剪（主包 < 4MB 的关键）
│   ├── tests/               # Vitest 测试
│   ├── package.json
│   └── tsconfig.json
├── preview/                 # 浏览器预览和 tt 模拟层（不打包）
├── legacy-web/              # 旧 H5 原型（不打包）
├── server.js                # 本地预览服务器，仅监听 127.0.0.1
├── start.bat                # Windows 一键构建并预览
├── README.md
└── AGENTS.md
```

## 开发命令
- 运行测试：`npm test`
- 构建浏览器预览：`npm run build:preview`
- 启动浏览器预览：`npm run preview`（默认 <http://127.0.0.1:3000/preview/>）
- Windows 一键预览：双击 `start.bat`
- 重新生成音效：`npm run audio`
- 重新生成上架图标：`powershell -File tools/generate-store-icon.ps1`
- 3D 重写工程测试：`cd cocos && npm test`；类型检查：`cd cocos && npm run typecheck`
- Cocos Creator 3.8.8 路径：`C:\Users\wenbo2\CocosCreator\3.8.8\CocosCreator.exe`；命令行构建前必须清掉 Electron 环境变量：`env -u ELECTRON_RUN_AS_NODE -u NODE_OPTIONS "C:/Users/wenbo2/CocosCreator/3.8.8/CocosCreator.exe" --project "<cocos 绝对路径>" --build "platform=wechatgame;debug=true"`（`debug` 传布尔 `true` 而非字符串）
- 3D 重写工程构建目标：`wechatgame`（微信）与 `bytedance-mini-game`（抖音，注意不是 `bytedance`）；构建产物在 `cocos/build/<platform>/`
- 抖音开发者工具：导入项目根目录，选择小游戏类型，编译/预览/真机调试
- 发布：在抖音开发者工具中上传，再到抖音开放平台提交审核

## 核心规则约束
- 箱子数量：26。
- 轮次：9 轮，开箱数依次为 `6,5,4,3,2,1,1,1,1`，合计 24 次。
- 终局固定剩 2 个箱子；玩家箱子在终局才揭晓。
- 任何终局结果都必须返回数值型 `prize` 字段；UI 不得直接读取未定义的内部字段。
- 银行家报价基于剩余金额期望值，不能读取玩家箱子的具体金额。
- 讨价还价每局只有一次；成功、过低、过高三种结果都要有明确状态。
- 讨价还价被银行家拒绝（出价过高）后，本局不能再成交（`deal()` 必须失败、UI 成交按钮置灰），只能继续开箱；主动取消讨价还价不触发该限制。
- UI 状态只能包含已开箱金额，绝不能把 26 个未开金额写入 `view` 或触摸数据。
- 金额展示统一走 `utils.fmt` / `utils.fmtShort`，禁止使用 `toLocaleString`（旧版崩溃来源）。
- 门票：每日免费 1 张；广告完整观看 +1；分享不奖励；广告未配置/未完成不发奖。
- `ticket.debugUnlimited` 发布前必须为 `false`。

## 架构约定
- `gameManager.js` 只做纯逻辑，不能 require `renderer`、`app`、`platform`。
- `renderer.js` 只绘制和注册热区，不直接修改 `GameManager` 状态。
- `app.js` 负责把用户操作转换成逻辑调用，并安排台词/动画节奏。
- `platform.js` 是唯一直接调用 `tt.*` 的模块（`storage.js`、`audio.js` 中的 `tt.*` 也属于平台边界）。
- `config.js` 集中放置可调参数和中文文案，不在业务代码里硬编码金额/轮次。
- 打字机、开箱动画、Toast 统一使用 `Date.now()` 作为时间基准，不要混用 `requestAnimationFrame` 传入的时间戳。
- 顶栏布局会同时避开系统安全区和抖音右上角胶囊按钮，不要把内容顶到 0 坐标。
- CommonJS 文件使用 `require` / `module.exports`；新增文件必须能在 Node 中 `node --check`。
- 文件名使用小写开头的 camelCase；代码标识符英文，注释和 UI 文案中文。

## 交互与视觉规范
参考来源（GitHub 高星项目/技能，落地时按 Canvas 2D 改写）：
- `Jakubantalik/transitions.dev`：时长/缓动令牌、弹层/按钮/toast/抖动/数字弹入配方。
- `nextlevelbuilder/ui-ux-pro-max-skill`、`plugin87/ux-ui-agent-skills`：不用 emoji 当图标、触摸目标、对比度、动效可关闭。
- `anthropics/skills` 的 `frontend-design`：克制的动效、清晰的信息层级、行动按钮用动词。

落地规则：
- 图标一律用 Canvas 矢量路径绘制，禁止在 Canvas 文本里使用 `🎫`、`📞` 等 emoji（安卓字体易缺字，风格不统一）。
- 动效统一引用 `src/easing.js` 的 `duration` / `ease`，不要在业务代码里散落硬编码毫秒数：弹层 250ms、0.96→1 缩放入场；按钮/箱子按压 0.97；toast 350ms 上移 16px、250ms 淡出；讨价还价错误抖动 +6/-6/+4/0（280ms）；报价与结果数字 600ms 滚动 + 回弹。
- `GameConfig.motion.enabled` 为 `false` 时，所有动画必须直接呈现终态；新增动画前先判断 `renderer.motionEnabled()`。
- 触摸目标：主要按钮与数字键盘高度不低于 44px（WCAG 2.5.8 最低 24px，移动端按 44px 执行）。
- 字号：说明文字不小于 10px，金额面板不小于 8px；正文与说明文字在深色面板上对比度不低于 4.5:1，低透明度只用于装饰性文案。
- 状态不能只靠颜色表达：已淘汰金额同时有划线、降透明度和文字颜色变化；操作必须有即时反馈（按压、翻箱、淘汰闪烁、胜利彩带）。
- 数字类大字（报价、最终筹码、门票数）必须用 `renderer.fitSize` 适配宽度，禁止撑破弹层。

## 3D 工程性能与 Shader 约束（`cocos/`）
- 前向管线里每盏局部光（点光/聚光）都会给所有不透明物体多一遍绘制；舞台只用平行光（最多 4 盏），需要补光优先加平行光而不是点光。
- 静态部件用 `stage/meshMerge.ts` 合并：每个箱子仅 Body / Shell / Plate 三个 MeshRenderer，舞台装饰按材质合并，全场景 87 个 MeshRenderer、约 130 DrawCall。新增装饰必须合并进同类材质网格，不要逐个 addChild MeshRenderer。
- 自定义 effect 放在 `assets/resources/effects/`，由 `Main.ts` 启动时用 `resources.load` 加载并注册；不要只放在 `assets/effects/` 靠场景载体引用，否则会被构建剔除。
- 舞台材质统一走 `gold-foil` / `soft-glow` / `stage-floor` 自研 Shader（固定影棚光向），不要用 `builtin-standard` 配高照度平行光——裁剪引擎下会过曝发白。`flowColor` 置黑即关闭流光带；`detail.x` 控制皮革/拉丝细节贴图强度。
- 自定义 TTF 标签（`Label.font` 非系统字体）必须在设置 `string` / `fontSize` 之前把 `overflow` 设为 `CLAMP`、`enableWrapText` 设为 `!!opts.wrap`，并在末尾恢复 `UITransform.setContentSize(w, h)`；否则默认 `NONE` 会先把 UITransform 缩到文本尺寸，导致后续字号被裁切或缩成 18px。
- 字体资源放 `assets/resources/fonts/`（思源宋体/黑体 355 字符子集，约 340KB），纹理放 `assets/resources/textures/`（程序化皮革/拉丝金），均由 `Main.ts` 启动时 `resources.load` 加载；新增 UI 文案后需重新生成字符子集，避免出现缺字方框。
- `settings/v2/packages/engine.json` 的 `modules.configs.defaultConfig` 控制功能裁剪，仅保留 base / gfx-webgl(-2) / 3d / 2d / ui / graphics / affine-transform / intersection-2d / primitive / profiler / audio / tween / custom-pipeline，主包 3.0MB 以下；新增引擎组件时同步开启对应特性。
- 命令行构建时若报 `EPERM: index.html`，先停掉 `tools/preview-server.js` 和调试用 Chrome，必要时删除 `cocos/build/<platform>/` 后重建。

## 测试要求
- 修改核心逻辑后至少运行 `npm test`。
- 新增规则或结算分支时，补充 `test/gameManager.test.js` 或 `test/simulation.test.js`。
- 修改 Canvas 布局后，用浏览器预览检查至少 390×844 和 320×568 两种尺寸，确认按钮、金额面板、弹层不溢出；可用 `?w=390&h=844&demo=banker&motion=0` 直接看终态。
- 修改平台接入后，必须在抖音开发者工具真机验证，尤其是广告完整观看/中途关闭和分享回调。

## 发布前必须确认
- `project.config.json` 的 `appid` 替换为真实 appid。
- `src/config.js` 的 `ticket.adUnitId` 替换为真实激励视频广告位 ID。
- `ticket.debugUnlimited` 为 `false`。
- `packOptions.ignore` 生效，上传包不包含 `legacy-web/`、`preview/`、`test/`、`tools/`、`store/`、`server.js`、`start.bat`、文档文件。
- 抖音开放平台已完成小游戏类目、隐私政策、适龄提示和虚拟道具说明配置；上架文案与图标见 `store/listing.md`。
- 游戏内没有现金兑换、真实博彩或误导性宣传。

## 禁止事项
- 不要在正式小游戏代码里使用 `document`、`window`、`localStorage` 作为主实现；浏览器兼容分支只能是带 `typeof` 保护的降级路径。
- 不要使用 `wx.*` 或微信小程序示例代码。
- 不要把 `preview/` 里的模拟广告逻辑打进正式包。
- 不要把未开箱金额传给 UI 或写入 DOM/Canvas 状态。
- 不要把本地预览服务器绑定到 `0.0.0.0` 或部署到公网。
- 不要删除 `legacy-web/` 中的旧版对照文件；如需清理，先确认用户意图。
