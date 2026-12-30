import { expect, test } from 'vitest';

import { createStorage, todayKey } from '../assets/scripts/core';
import type { StorageBackend } from '../assets/scripts/core';

function memoryBackend(): StorageBackend {
    const map = new Map<string, unknown>();
    return {
        name: 'test',
        get(key) {
            return map.get(key);
        },
        set(key, value) {
            map.set(key, value);
        },
        remove(key) {
            map.delete(key);
        }
    };
}

test('存储适配器会序列化对象，并提供默认值', () => {
    const storage = createStorage(memoryBackend());
    expect(storage.get('missing', 7)).toBe(7);

    storage.set('settings', { sound: true, tickets: 2 });
    expect(storage.get('settings')).toEqual({ sound: true, tickets: 2 });

    storage.set('tickets', 3);
    expect(storage.get('tickets')).toBe(3);

    storage.remove('tickets');
    expect(storage.get('tickets', 0)).toBe(0);
});

test('日期键使用本地年月日', () => {
    expect(todayKey(new Date(2026, 9, 20, 23, 59, 59))).toBe('2026-10-20');
    expect(todayKey(new Date(2026, 0, 1, 0, 0, 0))).toBe('2026-01-01');
});
