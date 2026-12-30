/**
 * 存储适配器（纯逻辑层）
 *
 * 只负责 JSON 序列化、键前缀和异常兜底；真正的后端由平台适配器注入：
 * 微信 wx.getStorageSync / 抖音 tt.getStorageSync / 测试内存 Map。
 */

import { GameConfig } from './config';
import type { StorageBackend, StorageLike } from './types';
import { todayKey } from './utils';

export interface Storage extends StorageLike {
    backendName: string;
}

export function createMemoryBackend(): StorageBackend {
    const memory = new Map<string, unknown>();
    return {
        name: 'memory',
        get(key: string) {
            return memory.get(key);
        },
        set(key: string, value: unknown) {
            memory.set(key, value);
        },
        remove(key: string) {
            memory.delete(key);
        }
    };
}

export function createStorage(backend: StorageBackend): Storage {
    const prefix = GameConfig.storage.prefix;

    function readRaw(key: string): unknown {
        try {
            return backend.get(prefix + key);
        } catch (error) {
            return undefined;
        }
    }

    function get(key: string, fallback?: unknown): unknown {
        const raw = readRaw(key);
        if (raw === undefined || raw === null || raw === '') return fallback;
        if (typeof raw !== 'string') return raw;
        try {
            return JSON.parse(raw);
        } catch (error) {
            return raw;
        }
    }

    function set(key: string, value: unknown): boolean {
        try {
            backend.set(prefix + key, JSON.stringify(value));
            return true;
        } catch (error) {
            return false;
        }
    }

    function remove(key: string): boolean {
        try {
            backend.remove(prefix + key);
            return true;
        } catch (error) {
            return false;
        }
    }

    return {
        get,
        set,
        remove,
        backendName: backend.name || 'custom'
    };
}

/**
 * 仅用于 Node 测试或平台存储不可用时的兜底；正式运行必须传入平台存储后端。
 */
export function createDefaultStorage(): Storage {
    return createStorage(createMemoryBackend());
}

export { todayKey };
