import { describe, expect, test } from 'vitest';

import { GameConfig, GameManager, GameState, fmt, fmtShort } from '../assets/scripts/core';
import type { StorageLike } from '../assets/scripts/core';

function createHarness(initialDate?: string) {
    let current = new Date(initialDate || '2026-10-20T10:00:00');
    const map = new Map<string, unknown>();
    const storage: StorageLike = {
        get(key, fallback) {
            return map.has(key) ? map.get(key) : fallback;
        },
        set(key, value) {
            map.set(key, value);
        },
        remove(key) {
            map.delete(key);
        }
    };
    const manager = new GameManager({
        storage,
        now: () => current,
        random: () => 0.5
    });
    return {
        manager,
        map,
        setDate(value: string) {
            current = new Date(value);
        }
    };
}

function openUntilOffer(manager: GameManager): void {
    let guard = 0;
    while (manager.state === GameState.Playing && guard < 30) {
        guard += 1;
        let opened = false;
        for (let i = 0; i < manager.boxes.length; i += 1) {
            if (manager.boxes[i] && i !== manager.playerBox) {
                const result = manager.openBox(i);
                expect(result.success).toBe(true);
                opened = true;
                break;
            }
        }
        expect(opened).toBe(true);
    }
    expect(manager.state).toBe(GameState.BankerOffer);
}

describe('核心规则', () => {
    test('轮次配置正好覆盖 24 次开箱，最后保留 2 个箱子', () => {
        const total = GameConfig.rounds.reduce((sum, round) => sum + round.openCount, 0);
        expect(GameConfig.amounts.length).toBe(26);
        expect(total).toBe(24);
        expect(total).toBe(GameConfig.amounts.length - 2);
    });

    test('金额格式化不会抛异常，也不会依赖 toLocaleString', () => {
        expect(fmt(undefined)).toBe('$0');
        expect(fmt(NaN)).toBe('$0');
        expect(fmt(0.01)).toBe('$0.01');
        expect(fmt(2500000)).toBe('$2,500,000');
        expect(fmtShort(2500000)).toBe('$2.5M');
        expect(fmtShort(750000)).toBe('$750K');
    });

    test('首次启动获得每日免费门票，使用后不会在 resetGame 中恢复', () => {
        const h = createHarness();
        expect(h.manager.getTickets()).toBe(1);

        const used = h.manager.useTicket();
        expect(used.success).toBe(true);
        expect(h.manager.getTickets()).toBe(0);
        expect(h.manager.state).toBe(GameState.Ready);

        h.manager.resetGame();
        expect(h.manager.state).toBe(GameState.WaitingPayment);
        expect(h.manager.getTickets()).toBe(0);
    });

    test('无门票时不能开始，跨天后恢复每日免费门票', () => {
        const h = createHarness('2026-10-20T10:00:00');
        expect(h.manager.useTicket().success).toBe(true);
        h.manager.resetGame();
        expect(h.manager.useTicket().success).toBe(false);

        h.setDate('2026-10-21T09:00:00');
        h.manager.refreshDaily();
        expect(h.manager.getTickets()).toBe(1);
        expect(h.manager.useTicket().success).toBe(true);
    });

    test('选箱、开满一轮后进入银行家报价', () => {
        const h = createHarness();
        expect(h.manager.useTicket().success).toBe(true);
        expect(h.manager.selectPlayerBox(0)).toBe(true);
        expect(h.manager.state).toBe(GameState.Playing);

        let result = h.manager.openBox(1);
        for (let i = 2; i <= 6; i += 1) {
            result = h.manager.openBox(i);
            expect(result.success).toBe(true);
        }

        expect(result.roundComplete).toBe(true);
        expect(h.manager.state).toBe(GameState.BankerOffer);
        expect(result.offer).toBeGreaterThanOrEqual(1);
        expect(h.manager.getState().remainingCount).toBe(20);
    });

    test('玩家自己的箱子和已开箱不能再次打开', () => {
        const h = createHarness();
        h.manager.useTicket();
        h.manager.selectPlayerBox(0);
        expect(h.manager.openBox(0).success).toBe(false);
        expect(h.manager.openBox(1).success).toBe(true);
        expect(h.manager.openBox(1).success).toBe(false);
    });

    test('完整 No Deal 流程：24 次开箱、终局返回 prize 和另一个箱子', () => {
        const h = createHarness();
        h.manager.useTicket();
        h.manager.selectPlayerBox(0);

        let opens = 0;
        let guard = 0;
        while (h.manager.state !== GameState.GameOver && guard < 50) {
            guard += 1;
            if (h.manager.state === GameState.Playing) {
                for (let i = 0; i < h.manager.boxes.length; i += 1) {
                    if (h.manager.boxes[i] && i !== h.manager.playerBox) {
                        const r = h.manager.openBox(i);
                        expect(r.success).toBe(true);
                        opens += 1;
                        break;
                    }
                }
            } else if (h.manager.state === GameState.BankerOffer) {
                const r = h.manager.noDeal();
                expect(r.success).toBe(true);
                if (r.gameOver) {
                    expect(r.type).toBe('nodeal');
                    expect(typeof r.prize).toBe('number');
                    expect(r.prize).toBe(h.manager.boxAmounts[0]);
                    expect(typeof r.lastOffer).toBe('number');
                    expect(r.otherBox).toBeGreaterThanOrEqual(0);
                    expect(typeof r.otherBoxAmount).toBe('number');
                }
            } else {
                throw new Error('unexpected state: ' + h.manager.state);
            }
        }

        expect(guard < 50).toBe(true);
        expect(opens).toBe(24);
        expect(h.manager.state).toBe(GameState.GameOver);
        expect(h.manager.remainingAmounts.length).toBe(2);
        expect(h.manager.getState().remainingCount).toBe(2);
        expect(typeof h.manager.getState().prize).toBe('number');
        expect(h.manager.getState().prize).toBe(h.manager.boxAmounts[0]);
    });

    test('Deal 返回胜利金额，并揭晓玩家箱子', () => {
        const h = createHarness();
        h.manager.useTicket();
        h.manager.selectPlayerBox(0);
        openUntilOffer(h.manager);

        const offer = h.manager.bankerOffer;
        const result = h.manager.deal();
        expect(result.success).toBe(true);
        expect(result.prize).toBe(offer);
        expect(result.offer).toBe(offer);
        expect(result.playerBoxAmount).toBe(h.manager.boxAmounts[0]);
        expect(h.manager.state).toBe(GameState.Deal);
        expect(h.manager.revealed[0]).toBe(h.manager.boxAmounts[0]);
        expect(h.manager.getState().prize).toBe(offer);
    });

    test('讨价还价：高于报价且不过分可以成交', () => {
        const h = createHarness();
        h.manager.useTicket();
        h.manager.selectPlayerBox(0);
        openUntilOffer(h.manager);

        const offer = h.manager.bankerOffer;
        const started = h.manager.bargainStart();
        expect(started.success).toBe(true);
        expect(h.manager.state).toBe(GameState.Bargain);

        const result = h.manager.bargainSubmit(offer + 1);
        expect(result.accepted).toBe(true);
        expect(result.prize).toBe(offer + 1);
        expect(h.manager.state).toBe(GameState.Deal);
    });

    test('讨价还价：出价太低保持输入，出价太贪被拒绝并回到报价', () => {
        const h = createHarness();
        h.manager.useTicket();
        h.manager.selectPlayerBox(0);
        openUntilOffer(h.manager);
        const offer = h.manager.bankerOffer;

        expect(h.manager.bargainStart().success).toBe(true);
        const low = h.manager.bargainSubmit(offer);
        expect(low.accepted).toBe(false);
        expect(low.keepOpen).toBe(true);
        expect(h.manager.state).toBe(GameState.Bargain);

        const high = h.manager.bargainSubmit(999999999);
        expect(high.accepted).toBe(false);
        expect(high.keepOpen).toBe(false);
        expect(h.manager.state).toBe(GameState.BankerOffer);
        expect(h.manager.getState().bargainRejected).toBe(true);

        // 讨价失败后不能再接受原报价，只能继续开箱
        const blocked = h.manager.deal();
        expect(blocked.success).toBe(false);
        expect(h.manager.state).toBe(GameState.BankerOffer);
        const next = h.manager.noDeal();
        expect(next.success).toBe(true);
        expect(h.manager.state).toBe(GameState.Playing);
    });

    test('讨价还价：主动取消后仍然可以接受原报价', () => {
        const h = createHarness();
        h.manager.useTicket();
        h.manager.selectPlayerBox(0);
        openUntilOffer(h.manager);
        const offer = h.manager.bankerOffer;

        expect(h.manager.bargainStart().success).toBe(true);
        expect(h.manager.bargainCancel().success).toBe(true);
        expect(h.manager.getState().bargainRejected).toBe(false);
        const deal = h.manager.deal();
        expect(deal.success).toBe(true);
        expect(deal.prize).toBe(offer);
    });

    test('UI 状态不会泄露未开箱金额', () => {
        const h = createHarness();
        h.manager.useTicket();
        h.manager.selectPlayerBox(0);
        const state = h.manager.getState();
        expect('boxAmounts' in state).toBe(false);
        expect('amounts' in state).toBe(false);
        expect(state.playerBoxAmount).toBeUndefined();

        h.manager.openBox(1);
        const playing = h.manager.getState();
        expect('boxAmounts' in playing).toBe(false);
        expect(Object.keys(playing.revealed)).toEqual(['1']);
        expect(playing.playerBoxAmount).toBeUndefined();
    });

    test('广告奖励门票可以叠加', () => {
        const h = createHarness();
        const before = h.manager.getTickets();
        const result = h.manager.grantAdTicket();
        expect(result.success).toBe(true);
        expect(h.manager.getTickets()).toBe(before + 1);
    });

    test('关闭无限广告后，每日广告奖励有上限并在次日重置', () => {
        const oldUnlimited = GameConfig.ticket.adUnlimited;
        const oldLimit = GameConfig.ticket.adDailyLimit;
        GameConfig.ticket.adUnlimited = false;
        GameConfig.ticket.adDailyLimit = 2;

        try {
            const h = createHarness('2026-10-20T10:00:00');
            expect(h.manager.getTickets()).toBe(1);
            expect(h.manager.canWatchAd().remaining).toBe(2);
            expect(h.manager.grantAdTicket().success).toBe(true);
            expect(h.manager.grantAdTicket().success).toBe(true);
            expect(h.manager.getTickets()).toBe(3);
            expect(h.manager.canWatchAd().success).toBe(false);

            const capped = h.manager.grantAdTicket();
            expect(capped.success).toBe(false);
            expect(h.manager.getTickets()).toBe(3);

            h.setDate('2026-10-21T10:00:00');
            h.manager.refreshDaily();
            expect(h.manager.getTickets()).toBe(4);
            expect(h.manager.canWatchAd().remaining).toBe(2);
            expect(h.manager.grantAdTicket().success).toBe(true);
            expect(h.manager.getTickets()).toBe(5);
        } finally {
            GameConfig.ticket.adUnlimited = oldUnlimited;
            GameConfig.ticket.adDailyLimit = oldLimit;
        }
    });
});
