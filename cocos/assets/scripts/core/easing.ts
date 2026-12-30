/**
 * 动效工具：时长/缓动令牌与 cubic-bezier 求值
 *
 * 令牌来源：transitions.dev 的 motion tokens。
 * 3D 版中既用于 UI 动效，也用于镜头、灯光和材质参数的时间曲线，
 * 保证引擎内 Tween 与 2D UI 使用同一套节奏。
 */

export const duration = {
    stagger: 40,    // 逐项错位
    micro: 80,      // 按压下沉、抖动分段
    quick: 150,     // 关闭、文字切换
    fast: 250,      // 弹层打开、toast 关闭
    medium: 350,    // toast 打开
    slow: 400,      // 面板展开
    verySlow: 500   // 强调时刻、成功动画
} as const;

export type EasingFn = (x: number) => number;

/**
 * 生成 CSS cubic-bezier(x1, y1, x2, y2) 等价的缓动函数。
 * x 必须落在 [0, 1]，y 允许越界（用于回弹/过冲）。
 */
export function cubicBezier(x1: number, y1: number, x2: number, y2: number): EasingFn {
    const cx = 3 * x1;
    const bx = 3 * (x2 - x1) - cx;
    const ax = 1 - cx - bx;
    const cy = 3 * y1;
    const by = 3 * (y2 - y1) - cy;
    const ay = 1 - cy - by;

    const sampleX = (t: number) => ((ax * t + bx) * t + cx) * t;
    const sampleY = (t: number) => ((ay * t + by) * t + cy) * t;
    const sampleDX = (t: number) => (3 * ax * t + 2 * bx) * t + cx;

    return function bezier(x: number): number {
        if (x <= 0) return 0;
        if (x >= 1) return 1;

        // 先做牛顿迭代，速度更快；导数过小时退回二分法，保证稳定。
        let t = x;
        for (let i = 0; i < 8; i += 1) {
            const dx = sampleX(t) - x;
            if (Math.abs(dx) < 1e-6) return sampleY(t);
            const d = sampleDX(t);
            if (Math.abs(d) < 1e-6) break;
            t -= dx / d;
            if (t < 0 || t > 1) break;
        }

        let lo = 0;
        let hi = 1;
        t = x;
        for (let i = 0; i < 24; i += 1) {
            const dx = sampleX(t) - x;
            if (Math.abs(dx) < 1e-6) break;
            if (dx > 0) hi = t;
            else lo = t;
            t = (lo + hi) / 2;
        }
        return sampleY(t);
    };
}

export const ease: Record<'smoothOut' | 'bounce' | 'bob' | 'inOut' | 'linear' | 'outCubic', EasingFn> = {
    // 弹层/面板打开关闭、镜头位移（--ease-smooth-out）
    smoothOut: cubicBezier(0.22, 1, 0.36, 1),
    // 回弹过冲：数字弹入、成功徽章（--ease-bounce）
    bounce: cubicBezier(0.34, 1.36, 0.64, 1),
    // 成功图标 Y 轴回弹（--check-ease-bob）
    bob: cubicBezier(0.34, 1.35, 0.64, 1),
    // 对称缓入缓出
    inOut: cubicBezier(0.65, 0, 0.35, 1),
    linear: (x: number) => clamp01(x),
    outCubic: (x: number) => {
        const c = clamp01(x);
        return 1 - Math.pow(1 - c, 3);
    }
};

export function clamp01(value: number): number {
    if (!Number.isFinite(value)) return 0;
    if (value <= 0) return 0;
    if (value >= 1) return 1;
    return value;
}

/**
 * 从 start 开始、持续 durationMs 的线性进度（0~1）。
 */
export function progress(now: number, start: number, durationMs: number): number {
    if (!durationMs || durationMs <= 0) return 1;
    return clamp01((now - start) / durationMs);
}

export function mix(from: number, to: number, t: number): number {
    return from + (to - from) * t;
}
