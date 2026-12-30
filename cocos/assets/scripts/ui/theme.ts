/**
 * 视觉设计系统：深夜黑金演播厅
 * 统一色板、字阶、玻璃面板、按钮、图标与动效辅助，避免各界面各写一套样式。
 */

import {
    Color,
    Font,
    Graphics,
    Label,
    Layers,
    Node,
    UIOpacity,
    UITransform,
    Vec2,
    Vec3,
    tween
} from 'cc';
import { ease, fmt } from '../core';

export const FONT = 'PingFang SC, Microsoft YaHei, Helvetica Neue, sans-serif';

export const C = {
    bg: new Color(7, 10, 24, 255),
    ink: new Color(30, 20, 16, 255),
    text: new Color(246, 246, 255, 255),
    sub: new Color(190, 194, 220, 255),
    muted: new Color(140, 146, 178, 255),
    gold: new Color(255, 212, 94, 255),
    goldBright: new Color(255, 233, 168, 255),
    goldDark: new Color(196, 140, 40, 255),
    goldDeep: new Color(92, 62, 14, 255),
    green: new Color(57, 217, 154, 255),
    greenDark: new Color(12, 74, 52, 255),
    red: new Color(255, 92, 108, 255),
    redDark: new Color(74, 23, 34, 255),
    blue: new Color(79, 168, 255, 255),
    cream: new Color(255, 247, 230, 255),
    panel: new Color(14, 17, 38, 240),
    panelLight: new Color(30, 34, 68, 240),
    panel2: new Color(30, 34, 66, 255)
};

export function rgba(r: number, g: number, b: number, a: number): Color {
    return new Color(r, g, b, a);
}

export function addUITransform(node: Node, w: number, h: number): UITransform {
    const t = node.addComponent(UITransform);
    t.setContentSize(w, h);
    return t;
}

export interface LabelOptions {
    bold?: boolean;
    align?: 'left' | 'center' | 'right';
    shadow?: boolean;
    outline?: Color;
    outlineWidth?: number;
    wrap?: boolean;
    lineHeight?: number;
    /** title: 品牌宋体标题；body: 品牌黑体正文；system: 强制系统字体 */
    font?: 'title' | 'body' | 'system';
}

let titleFont: Font | null = null;
let bodyFont: Font | null = null;

/** 由 Main 在 resources 字体加载完成后调用，设置全局品牌字体 */
export function setThemeFonts(title: Font | null, body: Font | null): void {
    titleFont = title;
    bodyFont = body;
}

export function makeLabel(
    parent: Node,
    name: string,
    x: number,
    y: number,
    w: number,
    h: number,
    text: string,
    size: number,
    color: Color,
    opts: LabelOptions = {}
): Label {
    const node = new Node(name);
    node.layer = Layers.Enum.UI_2D;
    const trans = addUITransform(node, w, h);
    node.setPosition(x, y, 0);
    const label = node.addComponent(Label);
    // 必须在设置 string/font 之前指定溢出模式，否则默认 NONE 会先把 UITransform 缩到文本尺寸
    label.overflow = Label.Overflow.CLAMP;
    label.enableWrapText = !!opts.wrap;
    label.string = text;
    label.fontSize = size;
    label.lineHeight = opts.lineHeight || Math.round(size * 1.3);
    label.color = color;
    label.isBold = !!opts.bold;
    const chosen = opts.font === 'system' ? null
        : opts.font === 'title' ? titleFont
            : bodyFont || titleFont;
    if (chosen) {
        label.font = chosen;
        label.useSystemFont = false;
    } else {
        label.useSystemFont = true;
        label.fontFamily = FONT;
    }
    label.horizontalAlign = opts.align === 'left'
        ? Label.HorizontalAlign.LEFT
        : opts.align === 'right'
            ? Label.HorizontalAlign.RIGHT
            : Label.HorizontalAlign.CENTER;
    label.verticalAlign = Label.VerticalAlign.CENTER;
    if (opts.shadow) {
        label.enableShadow = true;
        label.shadowColor = new Color(0, 0, 0, 170);
        label.shadowOffset = new Vec2(0, -3);
        label.shadowBlur = 6;
    }
    if (opts.outline) {
        label.enableOutline = true;
        label.outlineColor = opts.outline;
        label.outlineWidth = opts.outlineWidth || 2;
    }
    trans.setContentSize(w, h);
    parent.addChild(node);
    return label;
}

/** 玻璃面板：深色半透明底 + 金色描边 + 顶部高光 + 四角金线装饰 */
export function makeGlassPanel(
    parent: Node,
    name: string,
    x: number,
    y: number,
    w: number,
    h: number,
    radius = 28,
    accent: Color = C.gold
): Node {
    const node = new Node(name);
    node.layer = Layers.Enum.UI_2D;
    addUITransform(node, w, h);
    node.setPosition(x, y, 0);
    const g = node.addComponent(Graphics);

    // 外发光描边
    g.lineWidth = 3;
    g.strokeColor = rgba(accent.r, accent.g, accent.b, 70);
    g.roundRect(-w / 2 - 3, -h / 2 - 3, w + 6, h + 6, radius + 3);
    g.stroke();

    // 主体
    g.fillColor = C.panel;
    g.roundRect(-w / 2, -h / 2, w, h, radius);
    g.fill();

    // 顶部高光带
    g.fillColor = rgba(255, 255, 255, 12);
    g.roundRect(-w / 2 + 8, h / 2 - h * 0.32, w - 16, h * 0.3, radius * 0.7);
    g.fill();

    // 主描边
    g.lineWidth = 2;
    g.strokeColor = rgba(accent.r, accent.g, accent.b, 150);
    g.roundRect(-w / 2, -h / 2, w, h, radius);
    g.stroke();

    // 内描边
    g.lineWidth = 1;
    g.strokeColor = rgba(255, 255, 255, 26);
    g.roundRect(-w / 2 + 6, -h / 2 + 6, w - 12, h - 12, Math.max(4, radius - 6));
    g.stroke();

    // 四角金线
    const arm = 26;
    const inset = 14;
    g.lineWidth = 3;
    g.strokeColor = rgba(accent.r, accent.g, accent.b, 210);
    const corners = [
        [-1, 1], [1, 1], [-1, -1], [1, -1]
    ];
    corners.forEach(([sx, sy]) => {
        const cx = sx * (w / 2 - inset);
        const cy = sy * (h / 2 - inset);
        g.moveTo(cx - sx * arm, cy);
        g.lineTo(cx, cy);
        g.lineTo(cx, cy - sy * arm);
        g.stroke();
    });

    parent.addChild(node);
    return node;
}

export type ButtonKind = 'primary' | 'green' | 'secondary' | 'danger' | 'ghost' | 'dark';

export interface UIButton {
    node: Node;
    label: Label;
    setEnabled(enabled: boolean): void;
    setLabel(text: string): void;
}

export function makeButton(
    parent: Node,
    name: string,
    x: number,
    y: number,
    w: number,
    h: number,
    text: string,
    kind: ButtonKind,
    fontSize: number,
    onClick: () => void
): UIButton {
    const node = new Node(name);
    node.layer = Layers.Enum.UI_2D;
    addUITransform(node, w, h);
    node.setPosition(x, y, 0);
    const g = node.addComponent(Graphics);
    const textColor = kind === 'primary' || kind === 'green' ? C.ink
        : kind === 'secondary' ? C.gold
            : kind === 'danger' ? rgba(255, 200, 208, 255)
                : kind === 'dark' ? C.text
                    : C.sub;
    const label = makeLabel(node, 'Text', 0, 0, w - 24, h - 8, text, fontSize, textColor, {
        bold: true,
        shadow: kind === 'primary' || kind === 'green'
    });
    let enabled = true;

    const redraw = (pressed: boolean) => {
        g.clear();
        const r = Math.min(h / 2, 22);
        if (!enabled) {
            g.fillColor = rgba(42, 44, 66, 220);
            g.roundRect(-w / 2, -h / 2, w, h, r);
            g.fill();
            g.lineWidth = 1;
            g.strokeColor = rgba(255, 255, 255, 24);
            g.roundRect(-w / 2, -h / 2, w, h, r);
            g.stroke();
            label.color = C.muted;
            return;
        }
        if (kind === 'primary') {
            const base = pressed ? C.goldDark : C.gold;
            const hi = pressed ? C.gold : C.goldBright;
            g.fillColor = base;
            g.roundRect(-w / 2, -h / 2, w, h, r);
            g.fill();
            g.fillColor = rgba(hi.r, hi.g, hi.b, pressed ? 90 : 170);
            g.roundRect(-w / 2 + 3, -h / 2 + h * 0.42, w - 6, h * 0.5, r * 0.8);
            g.fill();
            g.lineWidth = 2;
            g.strokeColor = rgba(255, 245, 210, 200);
            g.roundRect(-w / 2, -h / 2, w, h, r);
            g.stroke();
        } else if (kind === 'green') {
            const base = pressed ? rgba(36, 160, 112, 255) : C.green;
            const hi = pressed ? C.green : rgba(150, 255, 214, 255);
            g.fillColor = base;
            g.roundRect(-w / 2, -h / 2, w, h, r);
            g.fill();
            g.fillColor = rgba(hi.r, hi.g, hi.b, pressed ? 70 : 140);
            g.roundRect(-w / 2 + 3, -h / 2 + h * 0.42, w - 6, h * 0.5, r * 0.8);
            g.fill();
            g.lineWidth = 2;
            g.strokeColor = rgba(200, 255, 230, 190);
            g.roundRect(-w / 2, -h / 2, w, h, r);
            g.stroke();
        } else if (kind === 'secondary') {
            g.fillColor = pressed ? rgba(255, 212, 94, 40) : rgba(18, 22, 48, 235);
            g.roundRect(-w / 2, -h / 2, w, h, r);
            g.fill();
            g.lineWidth = 2;
            g.strokeColor = rgba(255, 212, 94, pressed ? 230 : 150);
            g.roundRect(-w / 2, -h / 2, w, h, r);
            g.stroke();
        } else if (kind === 'danger') {
            g.fillColor = pressed ? rgba(110, 34, 48, 240) : rgba(58, 20, 32, 235);
            g.roundRect(-w / 2, -h / 2, w, h, r);
            g.fill();
            g.lineWidth = 2;
            g.strokeColor = rgba(255, 92, 108, pressed ? 240 : 170);
            g.roundRect(-w / 2, -h / 2, w, h, r);
            g.stroke();
        } else if (kind === 'dark') {
            g.fillColor = pressed ? rgba(50, 56, 100, 240) : rgba(30, 34, 66, 235);
            g.roundRect(-w / 2, -h / 2, w, h, r);
            g.fill();
            g.lineWidth = 1.5;
            g.strokeColor = rgba(255, 255, 255, pressed ? 70 : 36);
            g.roundRect(-w / 2, -h / 2, w, h, r);
            g.stroke();
        } else {
            g.fillColor = pressed ? rgba(255, 255, 255, 16) : rgba(0, 0, 0, 0);
            g.roundRect(-w / 2, -h / 2, w, h, r);
            g.fill();
            g.lineWidth = 1.5;
            g.strokeColor = rgba(255, 255, 255, 34);
            g.roundRect(-w / 2, -h / 2, w, h, r);
            g.stroke();
        }
        label.color = textColor;
    };
    redraw(false);

    node.on(Node.EventType.TOUCH_START, (e: { propagationStopped: boolean }) => {
        e.propagationStopped = true;
        if (!enabled) return;
        redraw(true);
        tween(node).to(0.08, { scale: new Vec3(0.97, 0.97, 1) }, { easing: 'quadOut' }).start();
    });
    node.on(Node.EventType.TOUCH_END, (e: { propagationStopped: boolean }) => {
        e.propagationStopped = true;
        if (!enabled) return;
        redraw(false);
        tween(node).to(0.15, { scale: new Vec3(1, 1, 1) }, { easing: 'cubicOut' }).start();
        onClick();
    });
    node.on(Node.EventType.TOUCH_CANCEL, () => {
        redraw(false);
        node.setScale(1, 1, 1);
    });
    parent.addChild(node);

    return {
        node,
        label,
        setEnabled(value: boolean) {
            enabled = value;
            redraw(false);
        },
        setLabel(value: string) {
            label.string = value;
        }
    };
}

/** 矢量门票图标（替代 emoji） */
export function drawTicketIcon(parent: Node, x: number, y: number, size: number, color: Color): Node {
    const node = new Node('TicketIcon');
    node.layer = Layers.Enum.UI_2D;
    addUITransform(node, size, size);
    node.setPosition(x, y, 0);
    const g = node.addComponent(Graphics);
    const w = size;
    const h = size * 0.68;
    g.lineWidth = Math.max(2, size * 0.09);
    g.strokeColor = color;
    g.fillColor = rgba(color.r, color.g, color.b, 40);
    g.roundRect(-w / 2, -h / 2, w, h, size * 0.14);
    g.fill();
    g.stroke();
    // 撕口虚线
    g.lineWidth = Math.max(1.5, size * 0.06);
    for (let i = 0; i < 4; i += 1) {
        const yy = -h / 2 + h * 0.16 + i * (h * 0.22);
        g.moveTo(w * 0.1, yy);
        g.lineTo(w * 0.1, yy + h * 0.1);
        g.stroke();
    }
    // 票面圆点
    g.fillColor = color;
    g.circle(-w * 0.18, 0, size * 0.07);
    g.fill();
    parent.addChild(node);
    return node;
}

/** 矢量电话图标 */
export function drawPhoneIcon(parent: Node, x: number, y: number, size: number, color: Color): Node {
    const node = new Node('PhoneIcon');
    node.layer = Layers.Enum.UI_2D;
    addUITransform(node, size * 2, size * 2);
    node.setPosition(x, y, 0);
    const g = node.addComponent(Graphics);
    // 圆底
    g.fillColor = rgba(color.r, color.g, color.b, 28);
    g.circle(0, 0, size);
    g.fill();
    g.lineWidth = 2;
    g.strokeColor = rgba(color.r, color.g, color.b, 140);
    g.circle(0, 0, size);
    g.stroke();
    // 听筒：旋转 -45° 的粗弧 + 两端圆头（Graphics 不支持变换，手动旋转顶点）
    const r = size * 0.4;
    const rot = -Math.PI / 4;
    const start = Math.PI * 0.16;
    const end = Math.PI * 0.84;
    const point = (angle: number) => {
        const px = Math.cos(angle) * r;
        const py = Math.sin(angle) * r;
        return {
            x: px * Math.cos(rot) - py * Math.sin(rot),
            y: px * Math.sin(rot) + py * Math.cos(rot)
        };
    };
    g.lineWidth = size * 0.17;
    g.strokeColor = color;
    g.lineCap = Graphics.LineCap.ROUND;
    const p0 = point(start);
    g.moveTo(p0.x, p0.y);
    for (let i = 1; i <= 18; i += 1) {
        const p = point(start + (end - start) * (i / 18));
        g.lineTo(p.x, p.y);
    }
    g.stroke();
    g.fillColor = color;
    const e0 = point(start);
    const e1 = point(end);
    g.circle(e0.x, e0.y, size * 0.14);
    g.fill();
    g.circle(e1.x, e1.y, size * 0.14);
    g.fill();
    parent.addChild(node);
    return node;
}

/** 数字滚动到目标值 */
export function rollNumber(label: Label, target: number, duration = 0.6, prefix = ''): void {
    const state = { v: 0 };
    tween(state)
        .to(duration, { v: target }, {
            easing: ease.outCubic,
            onUpdate: () => {
                label.string = prefix + fmt(Math.round(state.v));
            }
        })
        .call(() => {
            label.string = prefix + fmt(target);
        })
        .start();
}

/** 弹层入场：0.94→1 缩放 + 淡入 */
export function popIn(node: Node, duration = 0.25): void {
    const op = node.getComponent(UIOpacity) || node.addComponent(UIOpacity);
    op.opacity = 0;
    node.setScale(0.94, 0.94, 1);
    tween(node).to(duration, { scale: new Vec3(1, 1, 1) }, { easing: ease.smoothOut }).start();
    tween(op).to(duration, { opacity: 255 }, { easing: ease.smoothOut }).start();
}

/** 胜利彩带（纯 UI 节点，轻量） */
export function burstConfetti(parent: Node, x: number, y: number, count = 36): void {
    const colors = [C.gold, C.green, C.blue, C.red, C.cream, C.goldBright];
    for (let i = 0; i < count; i += 1) {
        const node = new Node('Confetti');
        node.layer = Layers.Enum.UI_2D;
        addUITransform(node, 12, 18);
        node.setPosition(x, y, 5);
        const g = node.addComponent(Graphics);
        const color = colors[i % colors.length];
        g.fillColor = color;
        g.roundRect(-5, -8, 10, 16, 3);
        g.fill();
        parent.addChild(node);
        const angle = (-Math.PI / 2) + (Math.random() - 0.5) * Math.PI * 1.2;
        const dist = 180 + Math.random() * 320;
        const tx = x + Math.cos(angle) * dist;
        const ty = y + Math.sin(angle) * dist * 0.9 + 120 + Math.random() * 160;
        const delay = Math.random() * 0.12;
        node.setScale(0.4, 0.4, 1);
        tween(node)
            .delay(delay)
            .to(0.18, { scale: new Vec3(1, 1, 1) }, { easing: 'backOut' })
            .to(1.0, {
                position: new Vec3(tx, ty, 5),
                angle: (Math.random() - 0.5) * 720
            }, { easing: 'quadOut' })
            .call(() => node.destroy())
            .start();
    }
}
