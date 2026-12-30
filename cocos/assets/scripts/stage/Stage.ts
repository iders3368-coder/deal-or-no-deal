/**
 * 3D 舞台控制器（黑金演播厅版）
 *
 * 用 Cocos 基础几何体 + 标准材质搭建舞台：26 个带包边/号码牌/提手的箱子、
 * 暖金主光 + 冷蓝轮廓光 + LED 光环与地台，镜头分镜带缓慢呼吸感。
 * 只负责表现：规则状态由 GameManager 驱动，表现层只读 view / 结果对象。
 *
 * 性能约束：
 * - 只用平行光：前向渲染管线里每个局部光（点光/聚光）都会给所有不透明物体多一遍绘制。
 * - 箱子静态部件（包边、锁扣、提手、号码牌外框）合并成单个网格，每个箱子 3 个 MeshRenderer。
 * - 舞台静态装饰按材质合并，环境一共 6 个 MeshRenderer。
 */

import {
    Camera,
    Color,
    DirectionalLight,
    EffectAsset,
    Layers,
    Material,
    Mesh,
    MeshRenderer,
    Node,
    Texture2D,
    Vec3,
    Vec4,
    primitives,
    tween,
    utils,
    type Tween
} from 'cc';
import { buildMergedMesh, type MeshPart } from './meshMerge';
import { createBeveledBox, createHandleGeometry } from './boxGeometry';

export interface StageAssets {
    leatherTexture?: Texture2D | null;
    brushedTexture?: Texture2D | null;
}

export interface BoxView {
    index: number;
    node: Node;
    /** 号码牌内芯（已开箱时换材质） */
    plate: Node;
    basePos: Vec3;
    amount: number;
    opened: boolean;
    player: boolean;
}

const GOLD = new Color(255, 212, 94, 255);
const GOLD_DARK = new Color(196, 140, 40, 255);
const BROWN = new Color(168, 104, 52, 255);
const RED_DARK = new Color(118, 44, 56, 255);
const BLUE = new Color(79, 168, 255, 255);
const NAVY = new Color(26, 40, 82, 255);
const PLATE_DARK = new Color(26, 20, 18, 255);

function makeMaterial(
    albedo: Color,
    metallic: number,
    roughness: number,
    emissive?: Color,
    effectName = 'builtin-standard',
    technique?: number
): Material {
    const mat = new Material();
    const info: { effectName: string; technique?: number } = { effectName };
    if (technique !== undefined) info.technique = technique;
    mat.initialize(info);
    mat.setProperty('mainColor', albedo);
    if (effectName === 'builtin-standard') {
        mat.setProperty('metallic', metallic);
        mat.setProperty('roughness', roughness);
        if (emissive) mat.setProperty('emissive', emissive);
    }
    return mat;
}

/** 按短名查找已注册的自定义 effect（构建产物里名称可能带路径前缀） */
function resolveEffectName(shortName: string): string | null {
    const all = EffectAsset.getAll();
    if (all[shortName]) return shortName;
    const key = Object.keys(all).find((k) => k.endsWith('/' + shortName) || k.endsWith(shortName));
    return key || null;
}

/** 创建自定义 effect 材质；effect 未打进包时返回 null，由调用方回退到标准材质 */
function makeCustomMaterial(shortName: string, props: Record<string, Color | Vec4 | Texture2D>): Material | null {
    const name = resolveEffectName(shortName);
    if (!name) return null;
    const mat = new Material();
    mat.initialize({ effectName: name });
    for (const key of Object.keys(props)) {
        mat.setProperty(key, props[key]);
    }
    return mat;
}

function attachMesh(
    parent: Node,
    name: string,
    mesh: Mesh,
    material: Material,
    pos: Vec3,
    scale: Vec3
): Node {
    const node = new Node(name);
    node.layer = Layers.Enum.DEFAULT;
    node.setPosition(pos);
    node.setScale(scale);
    const mr = node.addComponent(MeshRenderer);
    mr.mesh = mesh;
    mr.setMaterial(material, 0);
    parent.addChild(node);
    return node;
}

function attachMerged(parent: Node, name: string, parts: MeshPart[], material: Material): Node {
    const node = new Node(name);
    node.layer = Layers.Enum.DEFAULT;
    const mr = node.addComponent(MeshRenderer);
    mr.mesh = buildMergedMesh(parts);
    mr.setMaterial(material, 0);
    parent.addChild(node);
    return node;
}

export type CameraShot = 'overview' | 'board' | 'banker' | 'result' | 'title';

// 竖屏 9:16 的水平视野窄，采用 4 列 7 行的阵列，让 26 个箱子完整入镜
const SHOTS: Record<CameraShot, { pos: Vec3; look: Vec3 }> = {
    title: { pos: new Vec3(0, 0.6, 14.0), look: new Vec3(0, 0.2, 0) },
    overview: { pos: new Vec3(0, 0.4, 13.8), look: new Vec3(0, 0.1, 0) },
    board: { pos: new Vec3(0, 0.3, 12.8), look: new Vec3(0, 0.1, 0) },
    banker: { pos: new Vec3(0.6, 0.2, 10.2), look: new Vec3(0, 2.6, -3.5) },
    result: { pos: new Vec3(0, 1.2, 10.0), look: new Vec3(0, 0.3, 0) }
};

export class Stage {
    readonly root: Node;
    readonly camera: Camera;
    readonly cameraNode: Node;
    readonly boxes: BoxView[] = [];

    private readonly boxMat: Material;
    private readonly playerMat: Material;
    private readonly openedMat: Material;
    private readonly plateInnerMat: Material;
    private readonly plateInnerOpenMat: Material;
    private readonly goldMat: Material;
    private readonly camState = { x: 0, y: 0.4, z: 13.8, tx: 0, ty: 0.1, tz: 0 };
    private camTween: Tween<typeof this.camState> | null = null;
    /** 金色补光：选中玩家箱子时略微提亮（平行光，不增加 DrawCall） */
    private fillLight!: DirectionalLight;
    private playerRing: Node;
    private playerBeam: Node;
    private ringPulse = 0;

    constructor(parent: Node, assets: StageAssets = {}) {
        this.root = new Node('StageRoot');
        this.root.layer = Layers.Enum.DEFAULT;
        parent.addChild(this.root);

        // 全部材质使用自研「金箔流光」着色器：固定影棚光向 + 可控亮度，
        // 不受小游戏引擎光照单位/色调映射差异影响；flowColor 置黑即关闭流光。
        const noFlow = new Color(0, 0, 0, 255);
        const caseMat = (color: Color, rim: Color, base: number): Material => {
            const props: Record<string, Color | Vec4 | Texture2D> = {
                mainColor: color,
                rimColor: rim,
                flowColor: noFlow,
                params: new Vec4(0.8, 3.0, 1.0, base),
                detail: new Vec4(0.65, 2.0, 0, 0)
            };
            if (assets.leatherTexture) props.mainTexture = assets.leatherTexture;
            return makeCustomMaterial('gold-foil', props)
                || makeMaterial(color, 0.12, 0.5, new Color(10, 6, 4, 255));
        };

        this.boxMat = caseMat(BROWN, new Color(255, 214, 160, 255), 0.35);
        this.playerMat = caseMat(new Color(214, 158, 66, 255), new Color(255, 238, 190, 255), 0.45);
        this.openedMat = caseMat(RED_DARK, new Color(210, 110, 120, 255), 0.23);
        this.plateInnerMat = caseMat(PLATE_DARK, new Color(110, 86, 64, 255), 0.22);
        this.plateInnerOpenMat = caseMat(new Color(58, 18, 24, 255), new Color(150, 70, 80, 255), 0.24);
        // 金色部件：拉丝金属细节 + 流动高光带
        const goldProps: Record<string, Color | Vec4 | Texture2D> = {
            mainColor: GOLD,
            rimColor: new Color(255, 240, 200, 255),
            flowColor: new Color(255, 248, 220, 255),
            params: new Vec4(0.9, 2.4, 1.1, 0.45),
            detail: new Vec4(0.45, 1.5, 0, 0)
        };
        if (assets.brushedTexture) goldProps.mainTexture = assets.brushedTexture;
        this.goldMat = makeCustomMaterial('gold-foil', goldProps)
            || makeMaterial(GOLD, 0.16, 0.28, new Color(96, 68, 12, 255));

        // 相机
        this.cameraNode = new Node('Main Camera');
        this.cameraNode.layer = Layers.Enum.DEFAULT;
        this.cameraNode.setPosition(SHOTS.overview.pos);
        this.cameraNode.lookAt(SHOTS.overview.look);
        this.camera = this.cameraNode.addComponent(Camera);
        this.camera.projection = Camera.ProjectionType.PERSPECTIVE;
        this.camera.fov = 45;
        this.camera.near = 0.5;
        this.camera.far = 120;
        this.camera.clearFlags = Camera.ClearFlag.SOLID_COLOR;
        this.camera.clearColor = new Color(7, 11, 26, 255);
        this.camera.visibility = Layers.Enum.DEFAULT;
        this.root.addChild(this.cameraNode);

        // 灯光
        this.buildLights();

        // 舞台环境
        this.buildEnvironment();

        // 26 个箱子
        this.buildBoxes();

        // 选中光环与光束（默认隐藏）
        this.playerRing = this.buildPlayerRing();
        this.playerBeam = this.buildPlayerBeam();
        this.playerRing.active = false;
        this.playerBeam.active = false;

        this.applyCamera();
    }

    private buildLights(): void {
        // 场景环境光：无 IBL 时靠环境光托底，避免背面死黑
        const scene = this.root.scene;
        if (scene && scene.globals && scene.globals.ambient) {
            scene.globals.ambient.skyColor = new Vec4(0.2, 0.26, 0.46, 0);
            scene.globals.ambient.skyIllum = 7000;
            scene.globals.ambient.groundAlbedo = new Vec4(0.12, 0.1, 0.14, 1);
        }

        const addDir = (
            name: string,
            pos: Vec3,
            look: Vec3,
            color: Color,
            illuminance: number
        ): DirectionalLight => {
            const node = new Node(name);
            node.layer = Layers.Enum.DEFAULT;
            node.setPosition(pos);
            const light = node.addComponent(DirectionalLight);
            light.color = color;
            light.illuminance = illuminance;
            this.root.addChild(node);
            node.lookAt(look);
            return light;
        };

        // 主光：暖白，前上方偏左
        addDir('Key Light', new Vec3(-5, 9, 8), new Vec3(0, 1, 0), new Color(255, 236, 200, 255), 52000);
        // 轮廓光：冷蓝，后上方偏右
        addDir('Rim Light', new Vec3(6, 6, -7), new Vec3(0, 1, 0), BLUE, 30000);
        // 金色追光：正前方偏低，模拟舞台反光（原聚光/点光的替代）
        this.fillLight = addDir('Gold Fill', new Vec3(0, -4, 9), new Vec3(0, 0.6, 0), GOLD, 13000);
        // 顶光：正上方偏前，把箱子顶面和提手打亮
        addDir('Top Light', new Vec3(0, 12, 2), new Vec3(0, 0, 0), new Color(255, 224, 170, 255), 15000);
    }

    private buildEnvironment(): void {
        const cubeGeo = primitives.box({ width: 1, height: 1, length: 1 });
        const cylinderGeo = primitives.cylinder(1, 1, 1, { radialSegments: 28 });
        const torusGeo = primitives.torus(1, 0.025, { radialSegments: 56, tubularSegments: 8 });
        const sphereGeo = primitives.sphere(1, { segments: 8 });
        const cube = utils.MeshUtils.createMesh(cubeGeo);
        const cylinder = utils.MeshUtils.createMesh(cylinderGeo);
        const torus = utils.MeshUtils.createMesh(torusGeo);
        const sphere = utils.MeshUtils.createMesh(sphereGeo);

        const floorMat = makeCustomMaterial('stage-floor', {
            baseColor: new Color(16, 24, 56, 255),
            glowColor: new Color(255, 205, 90, 255),
            params: new Vec4(0.5, 0.55, 0.9, 0.35)
        }) || makeMaterial(NAVY, 0.5, 0.26, new Color(6, 10, 22, 255));
        const wallMat = makeCustomMaterial('gold-foil', {
            mainColor: new Color(10, 15, 38, 255),
            rimColor: new Color(40, 60, 120, 255),
            flowColor: new Color(0, 0, 0, 255),
            params: new Vec4(0.8, 3.0, 1.0, 0.3)
        }) || makeMaterial(new Color(10, 15, 38, 255), 0.15, 0.78, new Color(4, 6, 16, 255));
        const trimMat = makeCustomMaterial('gold-foil', {
            mainColor: GOLD_DARK,
            rimColor: new Color(255, 224, 160, 255),
            flowColor: new Color(255, 232, 180, 255),
            params: new Vec4(0.6, 2.8, 0.9, 0.32)
        }) || makeMaterial(GOLD_DARK, 0.5, 0.32, new Color(60, 40, 8, 255));
        const ledGoldMat = makeCustomMaterial('gold-foil', {
            mainColor: new Color(255, 200, 80, 255),
            rimColor: new Color(255, 232, 176, 255),
            flowColor: new Color(255, 244, 206, 255),
            params: new Vec4(1.4, 1.6, 1.4, 0.7)
        }) || makeMaterial(GOLD, 0.2, 0.3, new Color(180, 128, 24, 255));
        const ledBlueMat = makeCustomMaterial('gold-foil', {
            mainColor: new Color(70, 140, 235, 255),
            rimColor: new Color(150, 205, 255, 255),
            flowColor: new Color(120, 190, 255, 255),
            params: new Vec4(1.2, 1.8, 1.3, 0.6)
        }) || makeMaterial(BLUE, 0.1, 0.35, new Color(30, 90, 170, 255));
        const bokehMat = makeCustomMaterial('soft-glow', {
            mainColor: new Color(255, 214, 120, 150),
            params: new Vec4(2.4, 2.0, 1.3, 0.2)
        }) || makeMaterial(GOLD, 0.1, 0.5, new Color(120, 86, 20, 255));

        // 镜面地台
        attachMesh(this.root, 'Floor', cube, floorMat, new Vec3(0, -4.6, 0), new Vec3(30, 0.3, 22));
        // 后墙
        attachMesh(this.root, 'Backdrop', cube, wallMat, new Vec3(0, 2.0, -4.5), new Vec3(28, 14, 0.3));

        // 金色结构合并：地台前缘灯带、命运展台、两侧灯柱
        attachMerged(this.root, 'StageTrim', [
            { geometry: cubeGeo, position: new Vec3(0, -4.35, 2.6), scale: new Vec3(14, 0.08, 0.12) },
            { geometry: cylinderGeo, position: new Vec3(0, -4.72, 4.4), scale: new Vec3(1.6, 0.5, 1.6) },
            { geometry: cylinderGeo, position: new Vec3(-3.05, 1.0, -2.5), scale: new Vec3(0.2, 10, 0.2) },
            { geometry: cylinderGeo, position: new Vec3(3.05, 1.0, -2.5), scale: new Vec3(0.2, 10, 0.2) }
        ], trimMat);

        // 金色发光部件合并：灯柱发光条、背景 LED 灯带、外层光环
        const goldGlow: MeshPart[] = [];
        [-1, 1].forEach((side) => {
            goldGlow.push({ geometry: cubeGeo, position: new Vec3(side * 3.05, 1.0, -2.38), scale: new Vec3(0.05, 9.2, 0.05) });
            goldGlow.push({ geometry: cubeGeo, position: new Vec3(side * 2.85, 2.2, -4.3), scale: new Vec3(0.04, 6.0, 0.04) });
        });
        goldGlow.push({
            geometry: torusGeo,
            position: new Vec3(0, 2.2, -4.2),
            scale: new Vec3(4.6, 4.6, 4.6),
            rotation: new Vec3(90, 0, 0)
        });
        attachMerged(this.root, 'GoldGlow', goldGlow, ledGoldMat);

        // 蓝色发光部件合并：背景竖向 LED 灯带、内层光环
        const blueGlow: MeshPart[] = [];
        [-1, 1].forEach((side) => {
            blueGlow.push({ geometry: cubeGeo, position: new Vec3(side * 2.55, 2.2, -4.3), scale: new Vec3(0.06, 7.4, 0.04) });
        });
        blueGlow.push({
            geometry: torusGeo,
            position: new Vec3(0, 2.2, -4.15),
            scale: new Vec3(3.9, 3.9, 3.9),
            rotation: new Vec3(90, 0, 0)
        });
        attachMerged(this.root, 'BlueGlow', blueGlow, ledBlueMat);

        // 观众席散景光点：全部合并成一个网格
        const dots: Array<[number, number, number, number]> = [
            [-2.9, 4.6, -3.6, 0.07], [2.7, 4.9, -3.8, 0.05], [-2.3, 5.4, -3.9, 0.04],
            [3.0, 3.8, -3.5, 0.06], [-3.0, 3.2, -3.7, 0.05], [1.9, 5.6, -4.0, 0.04],
            [-1.4, 5.9, -3.9, 0.035], [0.6, 6.1, -4.0, 0.03], [-2.6, 2.0, -3.4, 0.05],
            [2.6, 1.8, -3.4, 0.05]
        ];
        attachMerged(this.root, 'Bokeh', dots.map(([x, y, z, r]) => ({
            geometry: sphereGeo,
            position: new Vec3(x, y, z),
            scale: new Vec3(r, r, r)
        })), bokehMat);
    }

    private buildBoxes(): void {
        const cubeGeo = primitives.box({ width: 1, height: 1, length: 1 });
        const bodyGeo = createBeveledBox(0.96, 0.96, 0.42, 0.055, 4);
        const frameGeo = createBeveledBox(0.62, 0.44, 0.03, 0.012, 2);
        const innerGeo = createBeveledBox(0.539, 0.361, 0.009, 0.004, 2);
        const handleGeo = createHandleGeometry(0.16, 0.56, 0.48, 0.032, 10, 8);
        const bodyMesh = utils.MeshUtils.createMesh(bodyGeo);
        // 竖屏 4 列 × 7 行（末两行各 3 个），合计 26 个，完整入镜
        const rows = [4, 4, 4, 4, 4, 3, 3];
        const colStep = 1.06;
        const rowStep = 1.0;
        const topY = 2.55;
        let index = 0;

        // 所有箱子共用的静态金色部件（相对箱体原点）
        const goldParts: MeshPart[] = [
            // 金色包边（上下左右）
            { geometry: cubeGeo, position: new Vec3(0, 0.45, 0.215), scale: new Vec3(0.98, 0.055, 0.03) },
            { geometry: cubeGeo, position: new Vec3(0, -0.45, 0.215), scale: new Vec3(0.98, 0.055, 0.03) },
            { geometry: cubeGeo, position: new Vec3(-0.46, 0, 0.215), scale: new Vec3(0.055, 0.9, 0.03) },
            { geometry: cubeGeo, position: new Vec3(0.46, 0, 0.215), scale: new Vec3(0.055, 0.9, 0.03) },
            // 锁扣
            { geometry: cubeGeo, position: new Vec3(0, 0.24, 0.235), scale: new Vec3(0.13, 0.11, 0.04) },
            // U 形弧形提手
            { geometry: handleGeo, position: new Vec3(0, 0, 0) },
            // 四角铆钉
            { geometry: cubeGeo, position: new Vec3(-0.37, 0.28, 0.24), scale: new Vec3(0.04, 0.04, 0.018) },
            { geometry: cubeGeo, position: new Vec3(0.37, 0.28, 0.24), scale: new Vec3(0.04, 0.04, 0.018) },
            { geometry: cubeGeo, position: new Vec3(-0.37, -0.24, 0.24), scale: new Vec3(0.04, 0.04, 0.018) },
            { geometry: cubeGeo, position: new Vec3(0.37, -0.24, 0.24), scale: new Vec3(0.04, 0.04, 0.018) },
            // 圆角号码牌外框
            { geometry: frameGeo, position: new Vec3(0, 0.02, 0.232) }
        ];

        // 号码牌内芯 + 箱盖缝（共用同一个动态材质）
        const plateParts: MeshPart[] = [
            { geometry: innerGeo, position: new Vec3(0, 0.02, 0.247) },
            { geometry: cubeGeo, position: new Vec3(0, 0.24, 0.216), scale: new Vec3(0.88, 0.022, 0.02) }
        ];

        rows.forEach((count, row) => {
            for (let col = 0; col < count; col += 1) {
                const x = (col - (count - 1) / 2) * colStep;
                const y = topY - row * rowStep;
                const z = -0.035 * x * x + row * 0.12;
                const basePos = new Vec3(x, y, z);

                const node = new Node('Box_' + (index + 1));
                node.layer = Layers.Enum.DEFAULT;
                node.setPosition(basePos);
                this.root.addChild(node);

                // 箱体：圆角倒角几何 + 动态材质（普通 / 我的 / 已开）
                attachMesh(node, 'Body', bodyMesh, this.boxMat, new Vec3(0, 0, 0), new Vec3(1, 1, 1));
                // 金色部件合并：包边、锁扣、提手、号码牌外框
                attachMerged(node, 'Shell', goldParts, this.goldMat);
                // 号码牌内芯 + 箱盖缝合并
                const plate = attachMerged(node, 'Plate', plateParts, this.plateInnerMat);

                this.boxes.push({
                    index,
                    node,
                    plate,
                    basePos,
                    amount: 0,
                    opened: false,
                    player: false
                });
                index += 1;
            }
        });
    }

    private buildPlayerRing(): Node {
        const torus = utils.MeshUtils.createMesh(primitives.torus(1, 0.06, { radialSegments: 48, tubularSegments: 8 }));
        const mat = makeCustomMaterial('gold-foil', {
            mainColor: new Color(255, 220, 110, 255),
            rimColor: new Color(255, 245, 205, 255),
            flowColor: new Color(255, 255, 235, 255),
            params: new Vec4(1.8, 2.0, 1.6, 0.75)
        }) || makeMaterial(GOLD, 0.1, 0.3, new Color(200, 150, 30, 255));
        const node = attachMesh(this.root, 'PlayerRing', torus, mat, new Vec3(0, 0, 0), new Vec3(0.72, 0.72, 0.72));
        node.setRotationFromEuler(90, 0, 0);
        return node;
    }

    private buildPlayerBeam(): Node {
        const cylinder = utils.MeshUtils.createMesh(primitives.cylinder(0.5, 0.5, 1, { radialSegments: 16 }));
        // 柔和光柱：边缘按菲涅尔衰减、顶部淡出；未打进自定义 effect 时回退到半透明 unlit
        const mat = makeCustomMaterial('soft-glow', {
            mainColor: new Color(255, 214, 110, 95),
            params: new Vec4(1.3, 0.35, 1.4, 0.1)
        }) || makeMaterial(new Color(255, 212, 94, 70), 0, 0, undefined, 'builtin-unlit', 2);
        const node = attachMesh(this.root, 'PlayerBeam', cylinder, mat, new Vec3(0, 0, 0), new Vec3(0.62, 5.6, 0.62));
        return node;
    }

    private applyCamera(): void {
        const t = Date.now() / 1000;
        const swayX = Math.sin(t * 0.6) * 0.06;
        const swayY = Math.cos(t * 0.45) * 0.05;
        this.cameraNode.setPosition(this.camState.x + swayX, this.camState.y + swayY, this.camState.z);
        this.cameraNode.lookAt(new Vec3(this.camState.tx, this.camState.ty, this.camState.tz));
    }

    /** 每帧调用：镜头呼吸 + 选中光环脉动 */
    update(): void {
        this.applyCamera();
        if (this.playerRing.active) {
            this.ringPulse += 0.06;
            const s = 0.72 + Math.sin(this.ringPulse) * 0.04;
            this.playerRing.setScale(s, s, s);
            this.playerRing.setRotationFromEuler(90, 0, this.ringPulse * 12);
        }
    }

    moveCamera(shot: CameraShot, duration = 0.45): void {
        const target = SHOTS[shot];
        if (this.camTween) this.camTween.stop();
        this.camTween = tween(this.camState)
            .to(duration, {
                x: target.pos.x,
                y: target.pos.y,
                z: target.pos.z,
                tx: target.look.x,
                ty: target.look.y,
                tz: target.look.z
            }, {
                easing: 'cubicOut',
                onUpdate: () => this.applyCamera()
            })
            .start();
    }

    setPlayer(index: number): void {
        this.boxes.forEach((box) => {
            box.player = box.index === index;
            const mr = box.node.getChildByName('Body')!.getComponent(MeshRenderer)!;
            mr.setMaterial(box.player ? this.playerMat : this.boxMat, 0);
            if (box.player) {
                tween(box.node)
                    .to(0.25, { scale: new Vec3(1.12, 1.12, 1.12) }, { easing: 'backOut' })
                    .start();
            }
        });
        const box = this.boxes[index];
        if (box) {
            this.playerRing.active = true;
            this.playerRing.setPosition(box.basePos.x, box.basePos.y, box.basePos.z + 0.3);
            this.playerBeam.active = true;
            this.playerBeam.setPosition(box.basePos.x, box.basePos.y + 2.6, box.basePos.z - 0.1);
        }
        this.fillLight.illuminance = 18000;
    }

    revealBox(index: number, amount: number): void {
        const box = this.boxes[index];
        if (!box || box.opened) return;
        box.opened = true;
        box.amount = amount;
        const mr = box.node.getChildByName('Body')!.getComponent(MeshRenderer)!;
        mr.setMaterial(this.openedMat, 0);
        box.plate.getComponent(MeshRenderer)!.setMaterial(this.plateInnerOpenMat, 0);
        tween(box.node)
            .to(0.12, { scale: new Vec3(1.12, 1.12, 0.72) }, { easing: 'quadOut' })
            .to(0.24, { scale: new Vec3(1, 1, 1) }, { easing: 'backOut' })
            .start();
    }

    resetBoxes(): void {
        this.boxes.forEach((box) => {
            box.opened = false;
            box.player = false;
            box.amount = 0;
            box.node.setScale(1, 1, 1);
            box.node.getChildByName('Body')!.getComponent(MeshRenderer)!.setMaterial(this.boxMat, 0);
            box.plate.getComponent(MeshRenderer)!.setMaterial(this.plateInnerMat, 0);
        });
        this.playerRing.active = false;
        this.playerBeam.active = false;
        this.fillLight.illuminance = 13000;
    }

    /** 用于把 3D 箱子位置投影到 UI 层 */
    getBoxWorldPosition(index: number, out: Vec3): Vec3 {
        const box = this.boxes[index];
        out.set(box.basePos.x, box.basePos.y, box.basePos.z + 0.28);
        return out;
    }
}
