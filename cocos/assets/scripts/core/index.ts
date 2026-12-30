/**
 * 核心逻辑出口
 * 表现层（stage/ui）只从这里导入规则与类型，禁止绕过 GameManager 直接改状态。
 */

export * from './types';
export * from './config';
export * from './utils';
export * from './easing';
export * from './storage';
export * from './gameManager';
