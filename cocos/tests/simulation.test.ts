import { expect, test } from 'vitest';

import { GameManager, GameState } from '../assets/scripts/core';
import type { StorageLike } from '../assets/scripts/core';

function seededRandom(seed: number): () => number {
    let state = seed >>> 0;
    return function next() {
        state = (state * 1664525 + 1013904223) >>> 0;
        return state / 4294967296;
    };
}

function memoryStorage(): StorageLike {
    const map = new Map<string, unknown>();
    return {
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
}

test('随机模拟 5000 局：成交/继续/讨价还价都不会抛异常，终局数据完整', () => {
    const random = seededRandom(20261020);
    const storage = memoryStorage();
    let deals = 0;
    let noDeals = 0;
    let bargains = 0;

    for (let gameIndex = 0; gameIndex < 5000; gameIndex += 1) {
        const manager = new GameManager({
            storage,
            now: () => new Date('2026-10-20T12:00:00'),
            random
        });
        manager.tickets = 1;
        manager.saveSession();

        const started = manager.useTicket();
        expect(started.success).toBe(true);

        const playerBox = Math.floor(random() * manager.boxes.length);
        expect(manager.selectPlayerBox(playerBox)).toBe(true);

        let guard = 0;
        while (
            manager.state !== GameState.Deal &&
            manager.state !== GameState.GameOver &&
            guard < 100
        ) {
            guard += 1;

            if (manager.state === GameState.Playing) {
                const candidates: number[] = [];
                for (let i = 0; i < manager.boxes.length; i += 1) {
                    if (manager.boxes[i] && i !== manager.playerBox) candidates.push(i);
                }
                expect(candidates.length).toBeGreaterThan(0);
                const index = candidates[Math.floor(random() * candidates.length)];
                const opened = manager.openBox(index);
                expect(opened.success).toBe(true);
                expect(index).not.toBe(playerBox);
            } else if (manager.state === GameState.BankerOffer) {
                const action = random();
                if (action < 0.35 && !manager.bargainRejected) {
                    const result = manager.deal();
                    expect(result.success).toBe(true);
                    expect(typeof result.prize).toBe('number');
                    expect(result.prize).toBe(manager.bankerOffer);
                    deals += 1;
                } else if (action < 0.75 || manager.bargainUsed || manager.bargainRejected) {
                    const result = manager.noDeal();
                    expect(result.success).toBe(true);
                    if (!result.gameOver) {
                        expect(manager.state).toBe(GameState.Playing);
                    }
                } else {
                    const startedBargain = manager.bargainStart();
                    expect(startedBargain.success).toBe(true);
                    bargains += 1;
                    const ask = Math.max(1, Math.floor(manager.bankerOffer * (0.8 + random() * 1.2)));
                    const counter = manager.bargainSubmit(ask);
                    expect(typeof counter.accepted).toBe('boolean');
                    if (!counter.accepted && manager.getState().state === GameState.Bargain) {
                        manager.bargainCancel();
                    }
                }
            } else if (manager.state === GameState.Bargain) {
                manager.bargainCancel();
            } else {
                throw new Error('unexpected state: ' + manager.state);
            }
        }

        expect(guard < 100).toBe(true);
        if (manager.state === GameState.GameOver) {
            noDeals += 1;
            expect(typeof manager.finalPrize).toBe('number');
            expect(manager.finalPrize).toBe(manager.playerBoxAmount);
            expect(manager.remainingAmounts.length).toBe(2);
            expect(manager.lastOffer).toBeGreaterThan(0);
            expect(manager.otherBox).toBeGreaterThanOrEqual(0);
        } else {
            expect(manager.state).toBe(GameState.Deal);
            expect(manager.finalPrize).toBeGreaterThan(0);
        }
    }

    expect(deals).toBeGreaterThan(0);
    expect(noDeals).toBeGreaterThan(0);
    expect(bargains).toBeGreaterThan(0);
});
