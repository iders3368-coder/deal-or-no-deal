/**
 * 平台服务（M3）
 *
 * 统一收口平台差异：存储、激励视频、分享、震动。
 * 浏览器预览走降级分支；微信/抖音小游戏走 wx.* / tt.*。
 */

import { sys } from 'cc';
import { GameConfig } from '../core';
import type { StorageBackend } from '../core';

export interface AdResult {
    ok: boolean;
    reason: '' | 'unconfigured' | 'not_finished' | 'error' | 'unsupported';
}

interface HostApi {
    createRewardedVideoAd?: (options: { adUnitId: string }) => RewardedAdLike;
    shareAppMessage?: (options: Record<string, unknown>) => void;
    vibrateShort?: (options?: Record<string, unknown>) => void;
}

interface RewardedAdLike {
    onClose?: (cb: (res?: { isEnded?: boolean }) => void) => void;
    offClose?: (cb: (res?: { isEnded?: boolean }) => void) => void;
    onError?: (cb: (err: unknown) => void) => void;
    offError?: (cb: (err: unknown) => void) => void;
    load?: () => Promise<void> | void;
    show?: () => Promise<void> | void;
}

function getHost(): HostApi | null {
    const g = globalThis as unknown as { tt?: HostApi; wx?: HostApi };
    if (g.tt) return g.tt;
    if (g.wx) return g.wx;
    return null;
}

export function createPlatformStorage(): StorageBackend {
    const storage = sys.localStorage;
    return {
        name: 'platform',
        get(key: string) {
            return storage.getItem(key);
        },
        set(key: string, value: unknown) {
            storage.setItem(key, String(value));
        },
        remove(key: string) {
            storage.removeItem(key);
        }
    };
}

let rewardedAd: RewardedAdLike | null = null;
let rewardedUnit = '';

function getRewardedAd(host: HostApi, unit: string): RewardedAdLike | null {
    if (!host.createRewardedVideoAd) return null;
    if (rewardedAd && rewardedUnit === unit) return rewardedAd;
    try {
        rewardedAd = host.createRewardedVideoAd({ adUnitId: unit });
        rewardedUnit = unit;
    } catch (error) {
        rewardedAd = null;
    }
    return rewardedAd;
}

/**
 * 展示激励视频。完整观看返回 ok=true；中途关闭返回 not_finished；广告位为空返回 unconfigured。
 */
export function showRewardedAd(): Promise<AdResult> {
    return new Promise((resolve) => {
        const host = getHost();
        const unit = GameConfig.ticket.adUnitId;
        if (!host || !unit) {
            resolve({ ok: false, reason: unit ? 'unsupported' : 'unconfigured' });
            return;
        }
        const ad = getRewardedAd(host, unit);
        if (!ad || !ad.onClose || !ad.show) {
            resolve({ ok: false, reason: 'unsupported' });
            return;
        }

        let settled = false;
        const finish = (ok: boolean, reason: AdResult['reason']) => {
            if (settled) return;
            settled = true;
            try {
                if (ad.offClose) ad.offClose(onClose);
                if (ad.offError) ad.offError(onError);
            } catch (error) {}
            resolve({ ok, reason });
        };
        const onClose = (res?: { isEnded?: boolean }) => {
            const completed = !!(res && res.isEnded === true);
            finish(completed, completed ? '' : 'not_finished');
        };
        const onError = () => finish(false, 'error');

        try {
            ad.onClose(onClose);
            if (ad.onError) ad.onError(onError);
        } catch (error) {
            finish(false, 'error');
            return;
        }

        const show = () => {
            try {
                const p = ad.show!();
                if (p && typeof (p as Promise<void>).catch === 'function') {
                    (p as Promise<void>).catch(() => {
                        try {
                            const loadResult = ad.load ? ad.load() : null;
                            if (loadResult && typeof (loadResult as Promise<void>).then === 'function') {
                                (loadResult as Promise<void>).then(show).catch(() => finish(false, 'error'));
                            } else {
                                finish(false, 'error');
                            }
                        } catch (error) {
                            finish(false, 'error');
                        }
                    });
                }
            } catch (error) {
                finish(false, 'error');
            }
        };
        show();
    });
}

export function shareGame(): void {
    const host = getHost();
    const info = {
        title: GameConfig.share.title,
        query: GameConfig.share.query
    };
    if (host && host.shareAppMessage) {
        try {
            host.shareAppMessage(info);
            return;
        } catch (error) {}
    }
    const nav = globalThis as unknown as { navigator?: { share?: (data: Record<string, string>) => Promise<void> } };
    if (nav.navigator && nav.navigator.share) {
        nav.navigator.share({ title: info.title, text: info.title }).catch(() => {});
    }
}

export function vibrate(): void {
    const host = getHost();
    if (host && host.vibrateShort) {
        try {
            host.vibrateShort({ type: 'light' });
            return;
        } catch (error) {}
    }
    const nav = globalThis as unknown as { navigator?: { vibrate?: (pattern: number) => boolean } };
    if (nav.navigator && nav.navigator.vibrate) {
        nav.navigator.vibrate(15);
    }
}
