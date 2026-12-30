# 一掷千金 · 3D 舞台版（Cocos Creator 3.8 LTS + TypeScript）

这是 3D 舞台方向的重写工程，方案与里程碑见 [`../docs/3d-rewrite-plan.md`](../docs/3d-rewrite-plan.md)。
根目录的原生 Canvas 抖音小游戏工程保留为线上基线与规则对照。

## 当前状态

- [x] 纯 TypeScript 核心逻辑：`assets/scripts/core/`（config / types / utils / easing / storage / gameManager）
- [x] Vitest 测试：`tests/`（21 项，含 5000 局随机模拟）
- [x] Cocos Creator 3.8.8：`C:\Users\wenbo2\CocosCreator\3.8.8\CocosCreator.exe`
- [x] `Main.scene`、3D 舞台与完整流程：`stage/Stage.ts`、`stage/meshMerge.ts`、`ui/GameUI.ts`、`ui/theme.ts`、`app/Main.ts`、`platform/AudioService.ts`、`platform/PlatformService.ts`
- [x] 自定义 Shader：`assets/resources/effects/`（gold-foil / soft-glow / stage-floor），启动时由 `Main.ts` 加载注册
- [x] 美术升级：圆角倒角箱体 + U 形提手 + 铆钉（`stage/boxGeometry.ts`）、程序化皮革/拉丝纹理、思源宋体标题与思源黑体正文子集
- [x] 性能优化：DrawCall 1033 → 130，MeshRenderer 339 → 87，三角面 22616 → 9505
- [x] 功能裁剪（`settings/v2/packages/engine.json`）：`wechatgame` 与 `bytedance-mini-game` 均约 3.4MB（低于微信 4MB 上限）
- [x] 三端构建验证：`web-mobile`、`bytedance-mini-game`、`wechatgame` 均成功（产物在 `build/`）
- [ ] M3 收尾：双端真机验证、正式模型与品牌字体、真实 appid 与广告位

## 本地试玩

```bash
cd cocos
node tools/preview-server.js
```

打开 <http://127.0.0.1:3010/>（390×844 手机外框）；全屏版为 <http://127.0.0.1:3010/game/index.html>。

## 运行逻辑测试

```bash
cd cocos
npm test
npm run typecheck               # core 独立类型检查
./node_modules/.bin/tsc --noEmit -p tsconfig.engine.json   # 含引擎声明的完整类型检查
```

`core/` 不依赖 `cc`，测试直接在 Node 中运行，不需要打开 Cocos Creator。

## Cocos Creator 命令行

在带 Electron 环境变量的终端里调用前，必须先清掉 `ELECTRON_RUN_AS_NODE` 和 `NODE_OPTIONS`，否则 `CocosCreator.exe` 会退化成 Node：

```bash
export COCOS="C:/Users/wenbo2/CocosCreator/3.8.8/CocosCreator.exe"
env -u ELECTRON_RUN_AS_NODE -u NODE_OPTIONS "$COCOS" --project "C:/Users/wenbo2/Desktop/deal-or-no-deal-main/cocos" --build "platform=wechatgame;debug=false"
```

- 抖音平台名是 `bytedance-mini-game`（不是 `bytedance`）；微信是 `wechatgame`；浏览器验证用 `web-mobile`。
- 若构建报 `EPERM: index.html`，先停掉 `tools/preview-server.js` 和调试用 Chrome，必要时删除 `cocos/build/<platform>/` 后重建。
- 构建产物里的 `wechatgame/project.config.json` 使用 Cocos 默认测试 appid，上线前必须替换。

## 目录

```
cocos/
├── assets/scripts/core/       # 纯 TS 核心规则（禁止 import 'cc'）
├── assets/scripts/stage/      # Stage.ts + meshMerge.ts
├── assets/scripts/ui/         # GameUI.ts + theme.ts
├── assets/scripts/platform/   # PlatformService.ts + AudioService.ts
├── assets/resources/audio/    # 12 个 WAV 音效
├── assets/resources/effects/  # 自定义 effect（须放 resources 才能打进包）
├── assets/resources/textures/ # 程序化皮革 / 拉丝金纹理
├── assets/resources/fonts/    # 思源宋体/黑体字符子集（含 UI 文案字符）
├── settings/v2/packages/engine.json # 引擎功能裁剪（主包 < 4MB）
├── tools/preview-server.js    # 本地试玩服务器（仅 127.0.0.1）
├── tests/                     # Vitest 测试
├── package.json
└── tsconfig.json
```
