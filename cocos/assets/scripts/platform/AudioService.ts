/**
 * 音效服务：用 Cocos AudioSource + resources 加载 12 个 WAV 音效，
 * 播放走 playOneShot，避免多个音频实例互相打断。
 */

import { AudioClip, AudioSource, Node, resources } from 'cc';

const CLIP_NAMES = [
    'click', 'box_open', 'reveal_small', 'reveal_mid', 'reveal_big',
    'phone_ring', 'banker', 'deal', 'no_deal', 'win', 'lose', 'reject'
];

export class AudioService {
    private readonly source: AudioSource;
    private readonly clips = new Map<string, AudioClip>();
    private volume = 0.7;
    private ready = false;

    constructor(parent: Node) {
        const node = new Node('Audio');
        parent.addChild(node);
        this.source = node.addComponent(AudioSource);
        this.source.volume = this.volume;
        resources.loadDir('audio', AudioClip, (err, assets) => {
            if (err) return;
            assets.forEach((clip) => {
                this.clips.set(clip.name, clip);
            });
            this.ready = true;
        });
    }

    play(name: string, volumeScale = 1): void {
        if (!this.ready) return;
        const clip = this.clips.get(name);
        if (!clip) return;
        try {
            this.source.playOneShot(clip, this.volume * volumeScale);
        } catch (error) {
            // 音效失败不影响流程
        }
    }

    setVolume(value: number): void {
        this.volume = Math.max(0, Math.min(1, value));
        this.source.volume = this.volume;
    }
}
