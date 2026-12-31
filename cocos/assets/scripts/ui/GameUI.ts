/**
 * 2D UI 叠加层（黑金演播厅版）
 *
 * 用 Cocos 代码搭建 Canvas/UI：HUD、主持人气泡、门票/银行家/讨价还价/结果弹层，
 * 以及投影到 3D 箱子上的号码牌。所有按钮走 UICallbacks，不直接改 GameManager。
 */

import {
    Camera,
    Canvas,
    Color,
    Graphics,
    Label,
    Layers,
    Node,
    ResolutionPolicy,
    UITransform,
    Vec3,
    view,
    type EventTouch
} from 'cc';
import { fmt, fmtShort } from '../core';
import type { GameView } from '../core';
import type { Stage } from '../stage/Stage';
import {
    C,
    addUITransform,
    burstConfetti,
    drawPhoneIcon,
    drawTicketIcon,
    makeButton,
    makeGlassPanel,
    makeLabel,
    popIn,
    rgba,
    rollNumber,
    type UIButton
} from './theme';

export interface UICallbacks {
    onPlay(): void;
    onAd(): void;
    onShare(): void;
    onDeal(): void;
    onNoDeal(): void;
    onBargain(): void;
    onBargainKey(key: string): void;
    onBargainSubmit(): void;
    onBargainCancel(): void;
    onRestart(): void;
    onBoxTap(index: number): void;
    onSkipSpeech(): void;
}

interface BoxLabel {
    label: Label;
    tagBg: Node;
    tag: Label;
    hit: Node;
}

export class GameUI {
    readonly canvasNode: Node;
    readonly uiCamera: Camera;
    readonly H: number;

    private readonly cb: UICallbacks;
    private readonly stage: Stage;
    private readonly boxLabels: BoxLabel[] = [];
    private readonly tmpWorld = new Vec3();
    private readonly tmpUI = new Vec3();

    private readonly hud: Node;
    private readonly ticketLabel: Label;
    private readonly roundLabel: Label;
    private readonly remainLabel: Label;
    private readonly speechBar: Node;
    private readonly speechLabel: Label;
    private readonly speechHint: Label;

    private readonly ticketPanel: Node;
    private readonly ticketCard: Node;
    private readonly ticketCount: Label;
    private readonly ticketHint: Label;
    private readonly playBtn: UIButton;
    private readonly adBtn: UIButton;

    private readonly bankerPanel: Node;
    private readonly bankerCard: Node;
    private readonly bankerOffer: Label;
    private readonly bankerBox: Label;
    private readonly dealBtn: UIButton;
    private readonly bargainBtn: UIButton;

    private readonly bargainPanel: Node;
    private readonly bargainCard: Node;
    private readonly bargainInput: Label;
    private readonly bargainMsg: Label;
    private readonly bargainSubmit: UIButton;
    private readonly bargainCancel: UIButton;
    private readonly keyButtons: UIButton[] = [];

    private readonly resultPanel: Node;
    private readonly resultCard: Node;
    private readonly resultTitle: Label;
    private readonly resultMessage: Label;
    private readonly resultPrizeLabel: Label;
    private readonly resultExtra: Label;
    private readonly resultTickets: Label;

    private readonly toastNode: Node;
    private readonly toastLabel: Label;
    private boxInputEnabled = false;
    private toastUntil = 0;
    private offerToken = 0;
    private overlayName: string | null = 'ticket';

    constructor(parent: Node, stage: Stage, cb: UICallbacks) {
        this.cb = cb;
        this.stage = stage;
        view.setDesignResolutionSize(750, 1334, ResolutionPolicy.FIXED_WIDTH);
        const visible = view.getVisibleSize();
        this.H = visible.height;

        // UI 相机（覆盖在 3D 场景之上）
        const uiCamNode = new Node('UI Camera');
        uiCamNode.layer = Layers.Enum.UI_2D;
        uiCamNode.setPosition(0, 0, 100);
        this.uiCamera = uiCamNode.addComponent(Camera);
        this.uiCamera.projection = Camera.ProjectionType.ORTHO;
        this.uiCamera.orthoHeight = this.H / 2;
        this.uiCamera.clearFlags = Camera.ClearFlag.DEPTH_ONLY;
        this.uiCamera.visibility = Layers.Enum.UI_2D;
        this.uiCamera.priority = 10;

        // Canvas 根节点：不加 Widget，保持设计尺寸，由正交相机严格对齐
        this.canvasNode = new Node('Canvas');
        this.canvasNode.layer = Layers.Enum.UI_2D;
        addUITransform(this.canvasNode, visible.width, this.H);
        const canvas = this.canvasNode.addComponent(Canvas);
        canvas.alignCanvasWithScreen = false;
        this.canvasNode.addChild(uiCamNode);
        canvas.cameraComponent = this.uiCamera;
        parent.addChild(this.canvasNode);

        const topY = this.H / 2 - 64;

        // ---------- HUD 顶栏 ----------
        this.hud = new Node('HUD');
        this.hud.layer = Layers.Enum.UI_2D;
        this.canvasNode.addChild(this.hud);

        makeGlassPanel(this.hud, 'TopBar', 0, topY, 700, 72, 36);
        drawTicketIcon(this.hud, -314, topY, 30, C.gold);
        this.ticketLabel = makeLabel(this.hud, 'Tickets', -238, topY, 110, 44, '1', 32, C.gold, {
            bold: true,
            align: 'left',
            shadow: true
        });
        this.roundLabel = makeLabel(this.hud, 'Round', 10, topY, 360, 44, '等待开始', 23, C.sub, {
            bold: true
        });
        this.remainLabel = makeLabel(this.hud, 'Remain', 274, topY, 130, 44, '剩余 26', 26, C.text, {
            bold: true,
            align: 'right'
        });

        // 主持人台词条（可点击跳过）
        this.speechBar = new Node('SpeechBar');
        this.speechBar.layer = Layers.Enum.UI_2D;
        addUITransform(this.speechBar, 700, 112);
        this.speechBar.setPosition(0, topY - 104, 0);
        this.hud.addChild(this.speechBar);
        const sb = makeGlassPanel(this.speechBar, 'Bg', 0, 0, 700, 112, 24, C.gold);
        sb.setPosition(0, 0, 0);
        // 主持人头像
        const avatarNode = new Node('Avatar');
        avatarNode.layer = Layers.Enum.UI_2D;
        addUITransform(avatarNode, 76, 76);
        avatarNode.setPosition(-292, 0, 0);
        const ag = avatarNode.addComponent(Graphics);
        ag.fillColor = C.gold;
        ag.circle(0, 0, 36);
        ag.fill();
        ag.lineWidth = 3;
        ag.strokeColor = rgba(255, 245, 210, 255);
        ag.circle(0, 0, 36);
        ag.stroke();
        this.speechBar.addChild(avatarNode);
        makeLabel(avatarNode, 'HostName', 0, 0, 64, 64, '博', 38, C.ink, { bold: true, font: 'title' });
        this.speechLabel = makeLabel(this.speechBar, 'Speech', 38, 8, 560, 76, '', 25, C.cream, {
            align: 'left',
            wrap: true,
            lineHeight: 34
        });
        this.speechHint = makeLabel(this.speechBar, 'Hint', 300, -38, 90, 24, '轻点继续', 16, C.gold, {
            align: 'right'
        });
        this.speechBar.on(Node.EventType.TOUCH_END, (e: EventTouch) => {
            e.propagationStopped = true;
            this.cb.onSkipSpeech();
        });

        // 3D 箱子投影标签与点击热区
        this.buildBoxOverlays();

        // ---------- 门票弹层 ----------
        this.ticketPanel = new Node('TicketPanel');
        this.ticketPanel.layer = Layers.Enum.UI_2D;
        this.canvasNode.addChild(this.ticketPanel);
        this.makeDim(this.ticketPanel, 120);
        this.ticketCard = makeGlassPanel(this.ticketPanel, 'Card', 0, -10, 620, 790, 32);
        makeLabel(this.ticketCard, 'Title', 0, 292, 560, 92, '一掷千金', 76, C.gold, {
            font: 'title',
            bold: true,
            shadow: true,
            outline: rgba(92, 62, 14, 255),
            outlineWidth: 3
        });
        makeLabel(this.ticketCard, 'Sub', 0, 228, 560, 34, 'DEAL OR NO DEAL', 22, C.goldBright, {
            bold: true
        });
        // 分隔线
        const div = new Node('Divider');
        div.layer = Layers.Enum.UI_2D;
        addUITransform(div, 420, 2);
        div.setPosition(0, 196, 0);
        const dg = div.addComponent(Graphics);
        dg.fillColor = rgba(255, 212, 94, 70);
        dg.rect(-210, -1, 420, 2);
        dg.fill();
        this.ticketCard.addChild(div);

        makeLabel(this.ticketCard, 'TicketLabel', 0, 150, 300, 36, '当前门票', 24, C.sub);
        drawTicketIcon(this.ticketCard, -132, 86, 46, C.gold);
        this.ticketCount = makeLabel(this.ticketCard, 'Count', 46, 86, 220, 96, '1', 84, C.gold, {
            bold: true,
            align: 'left',
            shadow: true
        });
        this.ticketHint = makeLabel(this.ticketCard, 'Hint', 0, 14, 540, 60, '每日免费 1 张，次日恢复', 23, C.sub, {
            wrap: true
        });

        this.playBtn = makeButton(this.ticketCard, 'Play', 0, -78, 520, 88, '使用门票开始', 'primary', 34, () => this.cb.onPlay());
        this.adBtn = makeButton(this.ticketCard, 'Ad', 0, -182, 520, 78, '看广告 +1', 'secondary', 28, () => this.cb.onAd());
        makeButton(this.ticketCard, 'Share', 0, -268, 520, 64, '分享游戏（不奖励门票）', 'ghost', 22, () => this.cb.onShare());
        makeLabel(this.ticketCard, 'Notice', 0, -352, 560, 30, '游戏内筹码仅为虚拟娱乐，无现金价值。', 18, C.muted);

        // ---------- 银行家弹层 ----------
        this.bankerPanel = new Node('BankerPanel');
        this.bankerPanel.layer = Layers.Enum.UI_2D;
        this.canvasNode.addChild(this.bankerPanel);
        this.makeDim(this.bankerPanel, 150);
        this.bankerCard = makeGlassPanel(this.bankerPanel, 'Card', 0, 0, 620, 720, 32);
        drawPhoneIcon(this.bankerCard, 0, 272, 44, C.gold);
        makeLabel(this.bankerCard, 'Title', 0, 200, 560, 64, '银行家来电', 46, C.text, {
            font: 'title',
            bold: true,
            shadow: true
        });
        makeLabel(this.bankerCard, 'OfferLabel', 0, 146, 560, 34, '他出价', 24, C.sub);
        this.bankerOffer = makeLabel(this.bankerCard, 'Offer', 0, 68, 560, 100, '$0', 76, C.gold, {
            bold: true,
            shadow: true,
            outline: rgba(92, 62, 14, 255),
            outlineWidth: 3
        });
        this.bankerBox = makeLabel(this.bankerCard, 'Box', 0, 2, 560, 36, '你的 1 号箱', 23, C.sub);

        this.dealBtn = makeButton(this.bankerCard, 'Deal', 0, -84, 520, 86, '成交  DEAL', 'green', 34, () => this.cb.onDeal());
        makeButton(this.bankerCard, 'NoDeal', 0, -182, 520, 86, '继续  NO DEAL', 'danger', 32, () => this.cb.onNoDeal());
        this.bargainBtn = makeButton(this.bankerCard, 'Bargain', 0, -268, 520, 74, '讨价还价（仅一次）', 'secondary', 26, () => this.cb.onBargain());

        // ---------- 讨价还价弹层 ----------
        this.bargainPanel = new Node('BargainPanel');
        this.bargainPanel.layer = Layers.Enum.UI_2D;
        this.canvasNode.addChild(this.bargainPanel);
        this.makeDim(this.bargainPanel, 160);
        this.bargainCard = makeGlassPanel(this.bargainPanel, 'Card', 0, 0, 660, 960, 32);
        makeLabel(this.bargainCard, 'Title', 0, 412, 600, 62, '讨价还价', 48, C.gold, {
            font: 'title',
            bold: true,
            shadow: true
        });
        makeLabel(this.bargainCard, 'Sub', 0, 362, 600, 34, '只有一次机会，出价要高于银行家报价', 21, C.sub);
        const inputBox = new Node('InputBox');
        inputBox.layer = Layers.Enum.UI_2D;
        addUITransform(inputBox, 560, 100);
        inputBox.setPosition(0, 292, 0);
        const ig = inputBox.addComponent(Graphics);
        ig.fillColor = rgba(255, 255, 255, 14);
        ig.roundRect(-280, -50, 560, 100, 18);
        ig.fill();
        ig.lineWidth = 2;
        ig.strokeColor = rgba(255, 212, 94, 150);
        ig.roundRect(-280, -50, 560, 100, 18);
        ig.stroke();
        this.bargainCard.addChild(inputBox);
        this.bargainInput = makeLabel(this.bargainCard, 'Input', 0, 292, 520, 84, '输入你的出价', 48, C.gold, {
            bold: true,
            shadow: true
        });
        this.bargainMsg = makeLabel(this.bargainCard, 'Msg', 0, 212, 580, 40, '高于原报价，但别太贪心', 22, C.sub);

        const keys = [
            ['1', '2', '3'],
            ['4', '5', '6'],
            ['7', '8', '9'],
            ['0', '00', 'back']
        ];
        const kw = 164;
        const kh = 92;
        keys.forEach((row, r) => {
            row.forEach((key, c) => {
                const x = (c - 1) * (kw + 20);
                const y = 108 - r * (kh + 12);
                const label = key === 'back' ? '删除' : key;
                this.keyButtons.push(makeButton(
                    this.bargainCard, 'Key_' + key, x, y, kw, kh, label,
                    'dark', key === 'back' ? 30 : 40, () => this.cb.onBargainKey(key)
                ));
            });
        });
        this.bargainSubmit = makeButton(this.bargainCard, 'Submit', 0, -320, 560, 80, '提交出价', 'primary', 34, () => this.cb.onBargainSubmit());
        this.bargainCancel = makeButton(this.bargainCard, 'Cancel', 0, -410, 560, 60, '取消，回到原报价', 'ghost', 24, () => this.cb.onBargainCancel());

        // ---------- 结果弹层 ----------
        this.resultPanel = new Node('ResultPanel');
        this.resultPanel.layer = Layers.Enum.UI_2D;
        this.canvasNode.addChild(this.resultPanel);
        this.makeDim(this.resultPanel, 160);
        this.resultCard = makeGlassPanel(this.resultPanel, 'Card', 0, 0, 620, 800, 32);
        this.resultTitle = makeLabel(this.resultCard, 'Title', 0, 300, 560, 70, '游戏结束', 48, C.gold, {
            font: 'title',
            bold: true,
            shadow: true
        });
        makeLabel(this.resultCard, 'PrizeLabel', 0, 232, 560, 36, '你的最终筹码', 24, C.sub);
        this.resultPrizeLabel = makeLabel(this.resultCard, 'Prize', 0, 152, 560, 110, '$0', 80, C.gold, {
            bold: true,
            shadow: true,
            outline: rgba(92, 62, 14, 255),
            outlineWidth: 3
        });
        this.resultMessage = makeLabel(this.resultCard, 'Message', 0, 36, 580, 120, '', 23, C.text, {
            wrap: true,
            lineHeight: 34
        });
        this.resultExtra = makeLabel(this.resultCard, 'Extra', 0, -78, 560, 40, '', 23, C.sub);
        makeButton(this.resultCard, 'Restart', 0, -178, 520, 88, '再来一局', 'primary', 34, () => this.cb.onRestart());
        this.resultTickets = makeLabel(this.resultCard, 'Tickets', 0, -268, 560, 36, '当前门票：1', 22, C.sub);
        makeLabel(this.resultCard, 'Notice', 0, -352, 560, 30, '游戏内筹码仅为虚拟娱乐，无现金价值。', 18, C.muted);

        // ---------- Toast ----------
        this.toastNode = makeGlassPanel(this.canvasNode, 'Toast', 0, -this.H / 2 + 96, 620, 64, 32);
        this.toastLabel = makeLabel(this.toastNode, 'ToastText', 0, 0, 580, 48, '', 24, C.text, { bold: true });
        this.toastNode.active = false;

        this.setOverlay('ticket');
    }

    private makeDim(parent: Node, alpha: number): void {
        const node = new Node('Dim');
        node.layer = Layers.Enum.UI_2D;
        addUITransform(node, 750, this.H);
        const g = node.addComponent(Graphics);
        g.fillColor = rgba(4, 6, 16, alpha);
        g.rect(-375, -this.H / 2, 750, this.H);
        g.fill();
        parent.addChild(node);
    }

    private buildBoxOverlays(): void {
        const container = new Node('BoxLabels');
        container.layer = Layers.Enum.UI_2D;
        this.canvasNode.addChild(container);
        const hitContainer = new Node('BoxHits');
        hitContainer.layer = Layers.Enum.UI_2D;
        this.canvasNode.addChild(hitContainer);

        this.stage.boxes.forEach((box) => {
            const label = makeLabel(container, 'Num_' + (box.index + 1), 0, 0, 94, 56, String(box.index + 1), 32, C.gold, {
                bold: true,
                shadow: true
            });
            // “我的” 标签底
            const tagBg = new Node('TagBg_' + (box.index + 1));
            tagBg.layer = Layers.Enum.UI_2D;
            addUITransform(tagBg, 78, 34);
            const tg = tagBg.addComponent(Graphics);
            tg.fillColor = C.gold;
            tg.roundRect(-39, -17, 78, 34, 17);
            tg.fill();
            container.addChild(tagBg);
            const tag = makeLabel(tagBg, 'Tag_' + (box.index + 1), 0, 0, 74, 30, '我的', 20, C.ink, {
                bold: true
            });
            tagBg.active = false;

            const hit = new Node('Hit_' + (box.index + 1));
            hit.layer = Layers.Enum.UI_2D;
            addUITransform(hit, 100, 100);
            hit.setPosition(0, 0, 2);
            hit.on(Node.EventType.TOUCH_END, (e: EventTouch) => {
                e.propagationStopped = true;
                if (this.boxInputEnabled) this.cb.onBoxTap(box.index);
            });
            hitContainer.addChild(hit);
            this.boxLabels.push({ label, tagBg, tag, hit });
        });
    }

    /** 每帧把 3D 箱子位置投影到 UI 层（世界坐标 → 屏幕像素 → Canvas 中心原点） */
    update(): void {
        const visibleSize = view.getVisibleSize();
        const scaleX = view.getScaleX();
        const scaleY = view.getScaleY();
        this.stage.boxes.forEach((box, i) => {
            const item = this.boxLabels[i];
            this.stage.getBoxWorldPosition(box.index, this.tmpWorld);
            this.stage.camera.worldToScreen(this.tmpWorld, this.tmpUI);
            const x = this.tmpUI.x / scaleX - visibleSize.width / 2;
            const y = this.tmpUI.y / scaleY - visibleSize.height / 2;
            item.label.node.setPosition(x, y, 1);
            item.tagBg.setPosition(x, y - 44, 1);
            item.hit.setPosition(x, y, 2);
            item.label.string = box.opened ? fmtShort(box.amount) : String(box.index + 1);
            item.label.fontSize = box.opened ? 26 : 32;
            item.label.lineHeight = box.opened ? 34 : 42;
            item.label.color = box.player ? C.gold : box.opened ? rgba(255, 170, 180, 230) : C.cream;
            item.label.node.active = true;
            item.tagBg.active = box.player;
        });

        if (this.toastUntil > 0 && Date.now() >= this.toastUntil) {
            this.toastUntil = 0;
            this.toastNode.active = false;
        }
    }

    setBoxInputEnabled(enabled: boolean): void {
        this.boxInputEnabled = enabled;
        this.boxLabels.forEach((item) => {
            item.hit.active = enabled;
        });
    }

    setOverlay(overlay: string | null): void {
        this.overlayName = overlay;
        this.ticketPanel.active = overlay === 'ticket';
        this.bankerPanel.active = overlay === 'banker';
        this.bargainPanel.active = overlay === 'bargain';
        this.resultPanel.active = overlay === 'result';
        if (overlay === 'ticket') popIn(this.ticketCard);
        if (overlay === 'banker') popIn(this.bankerCard);
        if (overlay === 'bargain') popIn(this.bargainCard);
        if (overlay === 'result') popIn(this.resultCard);
        if (overlay) this.setBoxInputEnabled(false);
        this.speechBar.active = !!this.speechLabel.string && !overlay;
    }

    setSpeech(text: string): void {
        const content = text || '';
        this.speechLabel.string = content;
        this.speechBar.active = !!content && !this.overlayName;
    }

    showToast(text: string, duration = 2200): void {
        this.toastLabel.string = text;
        this.toastNode.active = true;
        this.toastUntil = Date.now() + duration;
    }

    updateView(view: GameView): void {
        const ticketText = view.debugUnlimited ? '∞' : String(view.tickets);
        this.ticketLabel.string = ticketText;
        this.ticketCount.string = ticketText;
        this.remainLabel.string = '剩余 ' + view.remainingCount;
        this.roundLabel.string = view.state === 'waiting_payment'
            ? '等待开始'
            : view.roundDesc.replace('：开局', '').replace('：打开', ' · ');
        this.ticketHint.string = view.debugUnlimited
            ? '本地试玩模式：不消耗门票，可无限开局'
            : view.tickets > 0
                ? '每日免费 1 张，次日恢复'
                : '今日免费门票已用完，看广告或明天再来';
        this.playBtn.setEnabled(view.tickets > 0 || view.debugUnlimited);
        // 讨价还价被拒后不能再成交，只能继续开箱
        this.dealBtn.setEnabled(!view.bargainRejected);
        this.dealBtn.setLabel(view.bargainRejected ? '成交已关闭（还价失败）' : '成交  DEAL');
        this.bargainBtn.setEnabled(!view.bargainUsed);
        this.resultTickets.string = '当前门票：' + view.tickets;
    }

    setBankerOffer(offer: number, playerBox: number, animate = false): void {
        this.bankerBox.string = '你的 ' + (playerBox + 1) + ' 号箱';
        this.offerToken += 1;
        const token = this.offerToken;
        if (animate) {
            rollNumber(this.bankerOffer, offer, 0.65);
        } else {
            this.bankerOffer.string = fmt(offer);
        }
        // 动画期间若被新值覆盖，由 rollNumber 的最终回调保证正确
        if (token < 0) this.bankerOffer.string = fmt(offer);
    }

    setBargainText(text: string, message: string, locked: boolean): void {
        this.bargainInput.string = text ? '$' + text.replace(/\B(?=(\d{3})+(?!\d))/g, ',') : '输入你的出价';
        this.bargainMsg.string = message || '高于原报价，但别太贪心';
        this.bargainMsg.color = message ? C.red : C.sub;
        this.bargainSubmit.setEnabled(!!text && !locked);
        this.bargainCancel.setEnabled(!locked);
        this.keyButtons.forEach((btn) => btn.setEnabled(!locked));
    }

    setResult(title: string, message: string, prize: number, extra: string, color: Color, win = false): void {
        this.resultTitle.string = title;
        this.resultTitle.color = color;
        this.resultMessage.string = message;
        this.resultExtra.string = extra;
        rollNumber(this.resultPrizeLabel, prize, 0.7);
        if (win) {
            burstConfetti(this.resultCard, 0, 40, 42);
        }
    }
}
