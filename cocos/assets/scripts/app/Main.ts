/**
 * 3D 舞台版流程控制器（M2 灰盒版）
 *
 * 把用户操作转换成 GameManager 调用，驱动 Stage 演出与 UI 弹层；
 * 台词节奏统一使用 Date.now() 作为时间基准。
 */

import { _decorator, Component, EffectAsset, Font, ImageAsset, Texture2D, Color, director, profiler, resources } from 'cc';
import {
    GameConfig,
    GameManager,
    GameState,
    fmt,
    getDialog,
    createStorage
} from '../core';
import type { ResultPayload } from '../core';
import { Stage, type StageAssets } from '../stage/Stage';
import { GameUI, type UICallbacks } from '../ui/GameUI';
import { setThemeFonts } from '../ui/theme';
import { AudioService } from '../platform/AudioService';
import { createPlatformStorage, shareGame, showRewardedAd, vibrate } from '../platform/PlatformService';

const { ccclass } = _decorator;

interface Speech {
    doneAt: number;
    callback: (() => void) | null;
}

@ccclass('Main')
export class Main extends Component {
    private manager!: GameManager;
    private stage!: Stage;
    private ui!: GameUI;
    private audio!: AudioService;
    private speech: Speech | null = null;
    private inputLocked = false;
    private overlay: string | null = 'ticket';
    private adLoading = false;
    private bargainText = '';
    private bargainMessage = '';
    private bargainLocked = false;

    onLoad(): void {
        // 灰盒阶段关闭左下角性能统计面板，避免遮挡 UI
        profiler.hideStats();

        // 自定义 Shader、纹理与品牌字体随 resources 包按需加载；
        // 加载完成后 EffectAsset 自动注册，Stage / GameUI 再应用。
        const assets: StageAssets = {};
        const fonts = { title: null as Font | null, body: null as Font | null };
        let pending = 7;
        const finish = () => {
            pending -= 1;
            if (pending === 0) this.initStage(assets, fonts.title, fonts.body);
        };
        ['effects/gold-foil', 'effects/soft-glow', 'effects/stage-floor'].forEach((path) => {
            resources.load(path, EffectAsset, (err) => {
                if (err) console.warn('[stage] 自定义 Shader 加载失败:', path);
                finish();
            });
        });
        const loadTexture = (path: string, onOk: (tex: Texture2D) => void) => {
            // resources 里的 PNG 加载结果是 ImageAsset，需要转成 Texture2D 并设置 REPEAT
            resources.load(path, ImageAsset, (err, image) => {
                if (err || !image) {
                    console.warn('[stage] 纹理加载失败:', path);
                } else {
                    const tex = new Texture2D();
                    tex.image = image;
                    tex.setWrapMode(Texture2D.WrapMode.REPEAT, Texture2D.WrapMode.REPEAT);
                    onOk(tex);
                }
                finish();
            });
        };
        loadTexture('textures/leather_grain', (tex) => { assets.leatherTexture = tex; });
        loadTexture('textures/brushed_gold', (tex) => { assets.brushedTexture = tex; });
        resources.load('fonts/TitleSerif-Bold', Font, (err, font) => {
            if (!err) fonts.title = font;
            finish();
        });
        resources.load('fonts/BodySans-Bold', Font, (err, font) => {
            if (!err) fonts.body = font;
            finish();
        });
    }

    private initStage(assets: StageAssets, titleFont: Font | null, bodyFont: Font | null): void {
        const scene = director.getScene();
        if (!scene || this.ui) return;

        // 浏览器本地试玩没有真实激励视频广告位，自动开启不消耗门票，避免卡住；
        // 微信/抖音小游戏构建保持 debugUnlimited=false，走真实门票规则。
        const host = globalThis as unknown as { tt?: unknown; wx?: unknown };
        if (!host.tt && !host.wx) {
            GameConfig.ticket.debugUnlimited = true;
        }

        this.manager = new GameManager({ storage: createStorage(createPlatformStorage()) });
        this.stage = new Stage(scene, assets);
        this.audio = new AudioService(scene);
        setThemeFonts(titleFont, bodyFont);

        const cb: UICallbacks = {
            onPlay: () => this.onPlay(),
            onAd: () => this.onAd(),
            onShare: () => this.onShare(),
            onDeal: () => this.onDeal(),
            onNoDeal: () => this.onNoDeal(),
            onBargain: () => this.onBargain(),
            onBargainKey: (key: string) => this.onBargainKey(key),
            onBargainSubmit: () => this.onBargainSubmit(),
            onBargainCancel: () => this.onBargainCancel(),
            onRestart: () => this.onRestart(),
            onBoxTap: (index: number) => this.onBoxTap(index),
            onSkipSpeech: () => this.skipSpeech()
        };
        this.ui = new GameUI(scene, this.stage, cb);
        this.showTicket();
    }

    update(): void {
        if (!this.ui) return;
        const now = Date.now();
        if (this.speech && now >= this.speech.doneAt) {
            const callback = this.speech.callback;
            this.speech = null;
            if (callback) callback();
        }
        const view = this.manager.getState();
        this.stage.update();
        this.ui.updateView(view);
        this.ui.update();
        const canTap = !this.inputLocked && !this.overlay && !this.speech &&
            (view.state === GameState.Ready || view.state === GameState.Playing);
        this.ui.setBoxInputEnabled(canTap);
    }

    // ---------- 台词节奏 ----------

    private say(text: string, callback?: () => void): void {
        const chars = Array.from(String(text || '')).length;
        const delay = GameConfig.speech.charDelay;
        const hold = GameConfig.speech.hold;
        this.ui.setSpeech(text);
        this.speech = {
            doneAt: Date.now() + chars * delay + hold,
            callback: callback || null
        };
    }

    private clearSpeech(): void {
        this.speech = null;
        this.ui.setSpeech('');
    }

    /** 点击台词条跳过当前句：立即结束并触发下一段流程 */
    private skipSpeech(): void {
        if (!this.speech) return;
        const callback = this.speech.callback;
        this.speech = null;
        if (callback) callback();
    }

    private setOverlay(overlay: string | null): void {
        this.overlay = overlay;
        this.ui.setOverlay(overlay);
    }

    // ---------- 门票 ----------

    private showTicket(): void {
        this.setOverlay('ticket');
        this.inputLocked = false;
        this.adLoading = false;
        this.bargainText = '';
        this.bargainMessage = '';
        this.bargainLocked = false;
        this.stage.moveCamera('title');
        this.clearSpeech();
    }

    private onPlay(): void {
        if (this.overlay !== 'ticket' || this.adLoading) return;
        const result = this.manager.useTicket();
        if (!result.success) {
            this.audio.play('reject');
            this.ui.showToast(result.message || getDialog('noTicket'));
            return;
        }
        this.audio.play('click');
        this.setOverlay(null);
        this.inputLocked = true;
        this.stage.resetBoxes();
        this.stage.moveCamera('board');
        this.say(getDialog('welcome'), () => {
            this.say(getDialog('chooseBox', { count: GameConfig.amounts.length }), () => {
                this.inputLocked = false;
            });
        });
    }

    private onAd(): void {
        if (this.overlay !== 'ticket' || this.adLoading) return;
        const available = this.manager.canWatchAd();
        if (!available.success) {
            this.ui.showToast(available.message || getDialog('adLimit'));
            return;
        }
        this.adLoading = true;
        showRewardedAd().then((result) => {
            this.adLoading = false;
            if (result.ok) {
                const granted = this.manager.grantAdTicket();
                if (granted.success) {
                    this.audio.play('win');
                    this.ui.showToast(getDialog('adDone'));
                } else {
                    this.ui.showToast(granted.message || getDialog('adLimit'));
                }
                return;
            }
            const key = result.reason === 'not_finished'
                ? 'adNotFinished'
                : result.reason === 'unconfigured'
                    ? 'adNotConfigured'
                    : 'adFail';
            this.ui.showToast(getDialog(key));
        });
    }

    private onShare(): void {
        if (this.overlay !== 'ticket' || this.adLoading) return;
        shareGame();
        this.ui.showToast(getDialog('shareToast'));
    }

    // ---------- 开箱 ----------

    private onBoxTap(index: number): void {
        if (this.inputLocked || this.overlay || this.speech) return;
        const view = this.manager.getState();

        if (view.state === GameState.Ready) {
            if (!this.manager.selectPlayerBox(index)) return;
            this.audio.play('click');
            vibrate();
            this.inputLocked = true;
            this.stage.setPlayer(index);
            this.say(getDialog('boxSelected', { n: index + 1 }), () => {
                const next = this.manager.getState();
                this.say(getDialog('roundStart', { count: next.openCount }), () => {
                    this.inputLocked = false;
                });
            });
            return;
        }

        if (view.state === GameState.Playing) {
            const result = this.manager.openBox(index);
            if (!result.success) return;
            this.audio.play('box_open');
            const amount = result.amount || 0;
            const revealKey = amount >= 100000 ? 'reveal_big' : amount >= 1000 ? 'reveal_mid' : 'reveal_small';
            this.audio.play(revealKey);
            this.inputLocked = true;
            this.stage.revealBox(index, amount);
            const key = this.revealDialogKey(amount);
            this.say(getDialog(key, { n: index + 1, amount: fmt(result.amount) }), () => {
                if (result.roundComplete) {
                    this.startBankerFlow();
                } else {
                    this.inputLocked = false;
                }
            });
        }
    }

    private revealDialogKey(amount: number): string {
        if (amount >= 100000) return 'openedBig';
        if (amount >= 1000) return 'openedMid';
        if (amount >= 100) return 'openedSmall';
        return 'openedTiny';
    }

    // ---------- 银行家 ----------

    private startBankerFlow(): void {
        const view = this.manager.getState();
        this.inputLocked = true;
        this.stage.moveCamera('banker');
        this.audio.play('phone_ring');
        this.say(getDialog('bankerCalling'), () => {
            this.say(getDialog('hostCall'), () => {
                this.audio.play('banker');
                this.setOverlay('banker');
                this.ui.setBankerOffer(view.bankerOffer, view.playerBox, true);
                this.say(getDialog('offer', {
                    amount: fmt(view.bankerOffer),
                    n: view.playerBox + 1
                }) + ' ' + getDialog('dealOrNoDeal'));
            });
        });
    }

    private onDeal(): void {
        if (this.overlay !== 'banker') return;
        const result = this.manager.deal();
        if (!result.success) {
            this.ui.showToast(result.message || getDialog('dealBlockedAfterBargain'));
            return;
        }
        this.audio.play('deal');
        vibrate();
        this.setOverlay(null);
        this.inputLocked = true;
        this.stage.moveCamera('result');
        this.say(getDialog('dealResult', {
            prize: fmt(result.prize),
            n: (result.playerBox || 0) + 1
        }), () => {
            this.showResult(result);
        });
    }

    private onNoDeal(): void {
        if (this.overlay !== 'banker') return;
        const result = this.manager.noDeal();
        if (!result.success) return;
        this.audio.play('no_deal');
        vibrate();
        this.setOverlay(null);
        this.inputLocked = true;
        if (result.gameOver) {
            this.stage.moveCamera('result');
            this.say(getDialog('gameOver', { n: (result.playerBox || 0) + 1 }), () => {
                this.showResult(result);
            });
            return;
        }
        this.stage.moveCamera('board');
        this.say(getDialog('noDealResult'), () => {
            this.say(getDialog('roundStart', { count: result.openCount || 0 }), () => {
                this.inputLocked = false;
            });
        });
    }

    // ---------- 讨价还价 ----------

    private onBargain(): void {
        if (this.overlay !== 'banker') return;
        const result = this.manager.bargainStart();
        if (!result.success) {
            this.audio.play('reject');
            this.ui.showToast(result.message || '现在不能讨价还价。');
            return;
        }
        this.audio.play('click');
        this.bargainText = '';
        this.bargainMessage = '';
        this.bargainLocked = false;
        this.setOverlay('bargain');
        this.ui.setBargainText('', '', false);
        this.say(getDialog('bargainHint'));
    }

    private onBargainKey(key: string): void {
        if (this.overlay !== 'bargain' || this.bargainLocked) return;
        let text = this.bargainText || '';
        if (key === 'back') {
            text = text.slice(0, -1);
        } else if (key === '00') {
            text = text ? text + '00' : '0';
        } else if (/^\d$/.test(key)) {
            text = text === '0' ? key : text + key;
        }
        text = text.replace(/[^\d]/g, '').slice(0, 8);
        if (text.length > 1) text = text.replace(/^0+/, '');
        this.bargainText = text;
        this.bargainMessage = '';
        this.ui.setBargainText(text, '', false);
    }

    private onBargainSubmit(): void {
        if (this.overlay !== 'bargain' || this.bargainLocked) return;
        const value = Number(this.bargainText);
        if (!Number.isFinite(value) || value <= 0) {
            this.audio.play('reject');
            this.bargainMessage = getDialog('bargainInvalid');
            this.ui.setBargainText(this.bargainText, this.bargainMessage, false);
            return;
        }
        const result = this.manager.bargainSubmit(value);
        if (!result.success) {
            this.audio.play('reject');
            this.bargainMessage = result.message || getDialog('bargainInvalid');
            this.ui.setBargainText(this.bargainText, this.bargainMessage, false);
            return;
        }
        if (result.accepted) {
            this.audio.play('deal');
            vibrate();
            this.setOverlay(null);
            this.inputLocked = true;
            this.stage.moveCamera('result');
            this.say(getDialog('bargainAccept', { amount: fmt(result.prize) }), () => {
                this.showResult(result);
            });
            return;
        }
        this.audio.play('reject');
        this.bargainMessage = result.message || getDialog('bargainRejectHigh');
        this.bargainLocked = true;
        this.bargainText = '';
        this.ui.setBargainText('', this.bargainMessage, true);
        this.say(this.bargainMessage, () => {
            this.setOverlay('banker');
            this.ui.setBankerOffer(this.manager.bankerOffer, this.manager.playerBox);
            this.bargainMessage = '';
            this.bargainLocked = false;
            this.say(getDialog('dealOrNoDealAfterBargain'));
        });
    }

    private onBargainCancel(): void {
        if (this.overlay !== 'bargain' || this.bargainLocked) return;
        const result = this.manager.bargainCancel();
        if (!result.success) return;
        this.audio.play('click');
        this.setOverlay('banker');
        this.say(getDialog('dealOrNoDeal'));
    }

    // ---------- 结果 ----------

    private showResult(result: ResultPayload): void {
        const prize = Number(result.prize) || 0;
        const boxAmount = Number(result.playerBoxAmount) || 0;
        const isNoDeal = result.type === 'nodeal';
        const benchmark = isNoDeal ? (Number(result.lastOffer) || 0) : boxAmount;
        const diff = prize - benchmark;
        const offer = isNoDeal ? (Number(result.lastOffer) || 0) : (Number(result.offer) || 0);

        let title: string;
        if (diff > 0) {
            title = isNoDeal ? '你赢了银行家！' : (result.bargain ? '这一口价，漂亮！' : '卖得漂亮！');
        } else if (diff < 0) {
            title = '银行家赢了';
        } else {
            title = '平局！';
        }

        const boxNo = (Number(result.playerBox) || 0) + 1;
        let message: string;
        if (isNoDeal) {
            message = '你拒绝了 ' + fmt(result.lastOffer) + ' · 你的 ' +
                boxNo + ' 号箱是 ' + fmt(boxAmount);
        } else if (result.bargain) {
            message = '讨价还价成交 ' + fmt(prize) + '（原报价 ' + fmt(result.compareOffer) +
                '）· 你的 ' + boxNo + ' 号箱是 ' + fmt(boxAmount);
        } else {
            message = '成交 ' + fmt(offer) + ' · 你的 ' +
                boxNo + ' 号箱是 ' + fmt(boxAmount);
        }

        const extra = result.otherBoxAmount !== undefined && result.otherBoxAmount !== null
            ? '另一个箱子：' + fmt(result.otherBoxAmount)
            : '银行家报价：' + fmt(offer);
        const titleColor = diff > 0 ? new Color(57, 217, 154, 255)
            : diff < 0 ? new Color(255, 92, 108, 255)
                : new Color(255, 212, 94, 255);

        this.clearSpeech();
        this.setOverlay('result');
        this.stage.moveCamera('result');
        this.ui.setResult(title, message, prize, extra, titleColor, diff > 0);
        if (diff > 0) this.audio.play('win');
        else if (diff < 0) this.audio.play('lose');
        else this.audio.play('click');
    }

    private onRestart(): void {
        if (this.overlay !== 'result') return;
        this.clearSpeech();
        this.manager.resetGame();
        this.stage.resetBoxes();
        this.showTicket();
    }
}
