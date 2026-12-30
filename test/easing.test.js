const test = require('node:test');
const assert = require('node:assert/strict');

const { duration, ease, cubicBezier, clamp01, progress, mix } = require('../src/easing');

test('动效令牌与 transitions.dev 对齐', () => {
    assert.equal(duration.micro, 80);
    assert.equal(duration.quick, 150);
    assert.equal(duration.fast, 250);
    assert.equal(duration.medium, 350);
    assert.equal(duration.verySlow, 500);
});

test('缓动函数端点正确且 smoothOut 单调递增', () => {
    assert.equal(ease.smoothOut(0), 0);
    assert.equal(ease.smoothOut(1), 1);
    assert.equal(ease.linear(0), 0);
    assert.equal(ease.linear(1), 1);
    assert.equal(ease.outCubic(0), 0);
    assert.equal(ease.outCubic(1), 1);

    let prev = -1;
    for (let i = 0; i <= 20; i += 1) {
        const value = ease.smoothOut(i / 20);
        assert.ok(value >= prev - 1e-9, 'smoothOut 不应回退');
        prev = value;
    }
    // 0.22, 1, 0.36, 1 的特点是前段很快
    assert.ok(ease.smoothOut(0.25) > 0.5);
});

test('bounce 缓动会产生过冲（用于数字弹入）', () => {
    let peak = 0;
    for (let i = 0; i <= 100; i += 1) {
        peak = Math.max(peak, ease.bounce(i / 100));
    }
    assert.ok(peak > 1.01, 'bounce 应出现大于 1 的过冲');
    assert.equal(ease.bounce(0), 0);
    assert.equal(ease.bounce(1), 1);
});

test('cubicBezier 支持越界 y 值并夹紧 x', () => {
    const fn = cubicBezier(0.34, 3.85, 0.64, 1);
    assert.ok(fn(0.5) > 1);
    assert.equal(fn(-1), 0);
    assert.equal(fn(2), 1);
});

test('progress / clamp01 / mix 边界处理', () => {
    assert.equal(progress(0, 0, 250), 0);
    assert.equal(progress(125, 0, 250), 0.5);
    assert.equal(progress(400, 0, 250), 1);
    assert.equal(progress(10, 0, 0), 1);
    assert.equal(clamp01(-3), 0);
    assert.equal(clamp01(3), 1);
    assert.equal(clamp01(NaN), 0);
    assert.equal(mix(0.96, 1, 0.5), 0.98);
});
