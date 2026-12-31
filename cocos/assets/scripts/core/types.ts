/**
 * 核心类型定义
 * 纯 TypeScript，不依赖 Cocos 引擎，方便在 Node 中直接测试。
 */

export enum GameState {
    WaitingPayment = 'waiting_payment',
    Ready = 'ready',
    Playing = 'playing',
    BankerOffer = 'banker_offer',
    Bargain = 'bargain',
    Deal = 'deal',
    GameOver = 'game_over'
}

export interface StorageLike {
    get(key: string, fallback?: unknown): unknown;
    set(key: string, value: unknown): boolean | void;
    remove(key: string): boolean | void;
}

export interface StorageBackend {
    name?: string;
    get(key: string): unknown;
    set(key: string, value: unknown): void;
    remove(key: string): void;
}

export interface GameManagerOptions {
    storage?: StorageLike;
    now?: () => Date;
    random?: () => number;
}

export interface BasicResult {
    success: boolean;
    message?: string;
}

export interface UseTicketResult extends BasicResult {
    tickets?: number;
    state?: GameState;
}

export interface GrantAdTicketResult extends BasicResult {
    tickets?: number;
}

export interface CanWatchAdResult extends BasicResult {
    remaining?: number;
}

export interface OpenBoxResult extends BasicResult {
    amount?: number;
    roundComplete?: boolean;
    offer?: number;
    openedInRound?: number;
    required?: number;
    remainingCount?: number;
    state?: GameState;
}

export interface DealResult extends BasicResult {
    type?: 'deal';
    bargain?: boolean;
    prize?: number;
    offer?: number;
    compareOffer?: number;
    playerBox?: number;
    playerBoxAmount?: number;
}

export interface NoDealResult extends BasicResult {
    gameOver?: boolean;
    type?: 'continue' | 'nodeal';
    nextRound?: number;
    openCount?: number;
    desc?: string;
    lastOffer?: number;
    prize?: number;
    compareOffer?: number;
    playerBox?: number;
    playerBoxAmount?: number;
    otherBox?: number;
    otherBoxAmount?: number;
}

export interface BargainStartResult extends BasicResult {
    offer?: number;
    playerBox?: number;
}

export interface BargainSubmitResult extends BasicResult {
    accepted?: boolean;
    keepOpen?: boolean;
    type?: 'deal';
    bargain?: boolean;
    prize?: number;
    offer?: number;
    compareOffer?: number;
    playerBox?: number;
    playerBoxAmount?: number;
}

export interface BargainCancelResult extends BasicResult {
    offer?: number;
}

/** 结算弹层消费的通用结果结构（三种终局分支的并集视图） */
export interface ResultPayload {
    success?: boolean;
    type?: 'deal' | 'continue' | 'nodeal';
    bargain?: boolean;
    prize?: number;
    offer?: number;
    compareOffer?: number;
    lastOffer?: number;
    playerBox?: number;
    playerBoxAmount?: number;
    otherBox?: number;
    otherBoxAmount?: number;
}

export interface GameView {
    state: GameState;
    boxes: boolean[];
    revealed: Record<number, number>;
    playerBox: number;
    playerBoxAmount?: number;
    currentRound: number;
    openedInRound: number;
    roundDesc: string;
    openCount: number;
    remainingAmounts: number[];
    remainingCount: number;
    bankerOffer: number;
    lastOffer: number;
    prize?: number;
    bargainUsed: boolean;
    /** 讨价还价失败后禁止成交，只能继续 */
    bargainRejected: boolean;
    tickets: number;
    otherBox: number;
    otherBoxAmount: number;
    debugUnlimited: boolean;
}
