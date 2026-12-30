import { expect, test } from 'vitest';

import { clamp01, cubicBezier, duration, ease, mix, progress } from '../assets/scripts/core';

test('动效令牌与 transitions.dev 对齐', () => {
    expect(duration.micro).toBe(80);
    expect(duration.quick).toBe(150);
    expect(duration.fast).toBe(250);
    expect(duration.medium).toBe(350);
    expect(duration.verySlow).toBe(500);
});

test('缓动函数端点正确且 smoothOut 单调递增', () => {
    expect(ease.smoothOut(0)).toBe(0);
    expect(ease.smoothOut(1)).toBe(1);
    expect(ease.linear(0)).toBe(0);
    expect(ease.linear(1)).toBe(1);
    expect(ease.outCubic(0)).toBe(0);
    expect(ease.outCubic(1)).toBe(1);

    let prev = -1;
    for (let i = 0; i <= 20; i += 1) {
        const value = ease.smoothOut(i / 20);
        expect(value).toBeGreaterThanOrEqual(prev - 1e-9);
        prev = value;
    }
    expect(ease.smoothOut(0.25)).toBeGreaterThan(0.5);
});

test('bounce 缓动会产生过冲（用于数字弹入）', () => {
    let peak = 0;
    for (let i = 0; i <= 100; i += 1) {
        peak = Math.max(peak, ease.bounce(i / 100));
    }
    expect(peak).toBeGreaterThan(1.01);
    expect(ease.bounce(0)).toBe(0);
    expect(ease.bounce(1)).toBe(1);
});

test('cubicBezier 支持越界 y 值并夹紧 x', () => {
    const fn = cubicBezier(0.34, 3.85, 0.64, 1);
    expect(fn(0.5)).toBeGreaterThan(1);
    expect(fn(-1)).toBe(0);
    expect(fn(2)).toBe(1);
});

test('progress / clamp01 / mix 边界处理', () => {
    expect(progress(0, 0, 250)).toBe(0);
    expect(progress(125, 0, 250)).toBe(0.5);
    expect(progress(400, 0, 250)).toBe(1);
    expect(progress(10, 0, 0)).toBe(1);
    expect(clamp01(-3)).toBe(0);
    expect(clamp01(3)).toBe(1);
    expect(clamp01(NaN)).toBe(0);
    expect(mix(0.96, 1, 0.5)).toBe(0.98);
});
