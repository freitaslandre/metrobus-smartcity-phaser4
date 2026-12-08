/**
 * HUD.js — Interface que corre por cima da GameScene (cena paralela).
 * Mostra pontuação, vidas, bateria, passageiros, nível, paragem seguinte,
 * infrações, pedidos on-demand, mensagens, seta para o destino, moldura do
 * minimapa, pausa, ecrã inteiro e o joystick virtual (ecrãs táteis).
 * Lê os valores do objeto "hud" da GameScene e recebe mensagens por eventos.
 */
import Phaser from '../phaser.js';
import VirtualJoystick from '../ui/VirtualJoystick.js';
import UIButton from '../ui/UIButton.js';
import { GAME_WIDTH, GAME_HEIGHT, COLORS } from '../config.js';
import Sfx from '../utils/Sfx.js';

const FONT = 'Arial';

export default class HUD extends Phaser.Scene {
    constructor() { super('HUD'); }

    create() {
        this.gameScene = this.scene.get('Game');
        this.sfx = new Sfx(this);
        this.toasts = [];
        this.paused = false;

        // ---------- barra superior
        this.add.rectangle(0, 0, GAME_WIDTH, 60, COLORS.dark, 0.88).setOrigin(0);
        this.add.rectangle(0, 60, GAME_WIDTH, 2, COLORS.primary, 0.8).setOrigin(0);
        const label = (x, t) => this.add.text(x, 8, t, { fontFamily: FONT, fontSize: '12px', color: '#9fb3c8', fontStyle: 'bold' });
        const value = (x, size = '22px') => this.add.text(x, 24, '', { fontFamily: FONT, fontSize: size, fontStyle: 'bold', color: '#ffffff' });

        label(16, 'PONTOS'); this.scoreText = value(16);
        label(150, 'VIDAS'); this.hearts = [0, 1, 2].map((i) => this.add.image(162 + i * 26, 38, 'icon-heart'));
        label(250, 'BATERIA');
        this.add.rectangle(250, 28, 150, 22).setOrigin(0).setStrokeStyle(2, 0xffffff, 0.8);
        this.add.rectangle(401, 34, 5, 10, 0xffffff, 0.8).setOrigin(0);
        this.batteryBar = this.add.rectangle(253, 31, 144, 16, COLORS.accent).setOrigin(0);
        this.batteryText = this.add.text(325, 39, '', { fontFamily: FONT, fontSize: '13px', fontStyle: 'bold', color: '#0e1726' }).setOrigin(0.5);
        this.boltIcon = this.add.image(425, 39, 'icon-bolt').setVisible(false);
        label(450, 'PASSAGEIROS'); this.add.image(462, 39, 'icon-person'); this.paxText = value(478, '20px');
        label(570, 'NÍVEL'); this.levelText = value(570, '17px');
        label(780, 'LINHA'); this.stopText = value(780, '17px');
        label(1000, 'INFRAÇÕES'); this.infText = value(1000, '20px');

        // botões: ecrã inteiro e pausa (também funcionam com o dedo)
        this.fullBtn = this.add.text(GAME_WIDTH - 64, 30, '⛶', { fontFamily: FONT, fontSize: '28px', color: '#ffffff' })
            .setOrigin(1, 0.5).setInteractive({ useHandCursor: true }).on('pointerup', () => this.toggleFullscreen());
        this.add.text(GAME_WIDTH - 16, 30, '❚❚', { fontFamily: FONT, fontSize: '26px', color: '#ffffff' })
            .setOrigin(1, 0.5).setInteractive({ useHandCursor: true }).on('pointerup', () => this.togglePause());

        // ---------- moldura e legenda do minimapa (a câmara do minimapa é da GameScene)
        const mm = this.gameScene.minimapRect;
        this.add.rectangle(mm.x - 3, mm.y - 3, mm.w + 6, mm.h + 6).setOrigin(0).setStrokeStyle(3, COLORS.primary, 1);
        this.add.text(mm.x, mm.y + mm.h + 6, 'GPS · rota dinâmica', { fontFamily: FONT, fontSize: '12px', color: '#e8eef5', backgroundColor: '#0e1726cc', padding: { x: 4, y: 2 } });

        // ---------- destino, pedidos on-demand e seta na margem do ecrã
        this.targetText = this.add.text(16, 74, '', { fontFamily: FONT, fontSize: '18px', fontStyle: 'bold', color: '#ffc93c', stroke: '#0e1726', strokeThickness: 5 });
        // contagem decrescente do bónus de entrega rápida (feedback do tempo de referência do trajeto)
        this.quickText = this.add.text(16, 100, '', { fontFamily: FONT, fontSize: '16px', fontStyle: 'bold', color: '#39e58c', stroke: '#0e1726', strokeThickness: 4 });
        this.onDemandText = this.add.text(16, 126, '', { fontFamily: FONT, fontSize: '16px', fontStyle: 'bold', color: '#ff5ce1', stroke: '#0e1726', strokeThickness: 4, lineSpacing: 4 });
        this.arrow = this.add.image(0, 0, 'arrow').setVisible(false).setDepth(5);
        this.arrowDist = this.add.text(0, 0, '', { fontFamily: FONT, fontSize: '13px', fontStyle: 'bold', color: '#ffffff', stroke: '#000', strokeThickness: 3 }).setOrigin(0.5).setDepth(5);

        // ---------- barra de embarque, aviso de bateria e velocidade
        this.serveBg = this.add.rectangle(GAME_WIDTH / 2, GAME_HEIGHT - 60, 260, 22, 0x000000, 0.6).setStrokeStyle(2, 0xffc93c).setVisible(false);
        this.serveBar = this.add.rectangle(GAME_WIDTH / 2 - 128, GAME_HEIGHT - 60, 1, 16, 0xffc93c).setOrigin(0, 0.5).setVisible(false);
        this.serveText = this.add.text(GAME_WIDTH / 2, GAME_HEIGHT - 86, 'A embarcar passageiros...', { fontFamily: FONT, fontSize: '15px', fontStyle: 'bold', color: '#ffffff', stroke: '#000', strokeThickness: 4 }).setOrigin(0.5).setVisible(false);
        this.lowBattery = this.add.text(GAME_WIDTH / 2, GAME_HEIGHT - 120, 'BATERIA FRACA — procura uma estação SMART GRID!', {
            fontFamily: FONT, fontSize: '20px', fontStyle: 'bold', color: '#ff4d5e', stroke: '#000', strokeThickness: 5
        }).setOrigin(0.5).setVisible(false);
        this.speedText = this.add.text(16, GAME_HEIGHT - 14, '', { fontFamily: FONT, fontSize: '15px', fontStyle: 'bold', color: '#ffffff', stroke: '#000', strokeThickness: 4 }).setOrigin(0, 1);

        // ---------- ecrãs táteis: joystick virtual e botão da buzina
        this.joystick = new VirtualJoystick(this);
        if (this.sys.game.device.input.touch) {
            this.add.text(16, GAME_HEIGHT - 40, 'Toca e arrasta à esquerda para conduzir', { fontFamily: FONT, fontSize: '13px', color: '#ffffff', stroke: '#000', strokeThickness: 3 }).setOrigin(0, 1).setAlpha(0.8);
            const horn = this.add.circle(GAME_WIDTH - 80, GAME_HEIGHT - 90, 42, 0xffc93c, 0.75).setInteractive();
            this.add.text(horn.x, horn.y, 'BUZINA', { fontFamily: FONT, fontSize: '13px', fontStyle: 'bold', color: '#0e1726' }).setOrigin(0.5);
            horn.on('pointerdown', () => this.sfx.play('horn', { gap: 500 }));
        }

        // ---------- aviso para rodar o dispositivo (o jogo é horizontal)
        this.rotateLayer = this.add.container(0, 0).setDepth(80).setVisible(false);
        this.rotateLayer.add([
            this.add.rectangle(0, 0, GAME_WIDTH, GAME_HEIGHT, 0x0e1726, 0.95).setOrigin(0),
            this.add.text(GAME_WIDTH / 2, GAME_HEIGHT / 2, '⟳\nRoda o dispositivo\npara a horizontal', {
                fontFamily: FONT, fontSize: '48px', fontStyle: 'bold', color: '#ffffff', align: 'center'
            }).setOrigin(0.5)
        ]);
        this.scale.on('orientationchange', this.checkOrientation, this);
        this.checkOrientation();

        // ---------- pausa: painel com três botões (continuar, reiniciar o nível, voltar ao menu)
        const cx = GAME_WIDTH / 2, cy = GAME_HEIGHT / 2;
        const panel = this.add.graphics();
        panel.fillStyle(0x16233a, 0.97).fillRoundedRect(cx - 220, cy - 190, 440, 380, 20);
        panel.lineStyle(3, 0x39e58c, 0.8).strokeRoundedRect(cx - 220, cy - 190, 440, 380, 20);
        this.pauseButtons = [
            new UIButton(this, cx, cy - 50, '▶  CONTINUAR', () => this.togglePause(), { width: 320, color: 0x39e58c }),
            new UIButton(this, cx, cy + 30, '↻  REINICIAR NÍVEL', () => this.restartLevel(), { width: 320, color: 0xffc93c }),
            new UIButton(this, cx, cy + 110, '⌂  MENU', () => this.quitToMenu(), { width: 320, color: 0x9fb3c8 })
        ];
        this.pauseLayer = this.add.container(0, 0).setDepth(50).setVisible(false);
        this.pauseLayer.add([
            // fundo interativo: bloqueia os cliques no resto da interface enquanto está em pausa
            this.add.rectangle(0, 0, GAME_WIDTH, GAME_HEIGHT, 0x000000, 0.6).setOrigin(0).setInteractive(),
            panel,
            this.add.text(cx, cy - 135, 'PAUSA', { fontFamily: FONT, fontSize: '48px', fontStyle: 'bold', color: '#ffffff' }).setOrigin(0.5),
            ...this.pauseButtons
        ]);
        this.pauseButtons.forEach((b) => b.disableInteractive());

        // teclas: P/ESC entram e saem da pausa, R reinicia o nível (a jogar ou em pausa).
        // São tratadas aqui porque, em pausa, a GameScene não recebe teclas.
        this.input.keyboard.on('keydown-R', () => this.restartLevel());
        this.input.keyboard.on('keydown-P', this.togglePause, this);
        this.input.keyboard.on('keydown-ESC', this.togglePause, this);

        // ---------- mensagens enviadas pela GameScene (eventos)
        this.onToast = (t, c, d) => this.showToast(t, c, d);
        this.onLevelComplete = (info) => this.showBanner(info.last ? 'LINHA CONCLUÍDA!' : `NÍVEL ${info.level.id} CONCLUÍDO!`, `Bónus de nível e bateria: +${info.bonus}`, '#39e58c');
        this.onGameOver = (reason) => this.showBanner('FIM DE JOGO', reason, '#ff4d5e');
        this.gameScene.events.on('toast', this.onToast);
        this.gameScene.events.on('level-complete', this.onLevelComplete);
        this.gameScene.events.on('game-over', this.onGameOver);
        // ao fechar esta cena, desliga os ouvintes (senão ficavam duplicados ao recomeçar o nível)
        this.events.once('shutdown', () => {
            this.gameScene.events.off('toast', this.onToast);
            this.gameScene.events.off('level-complete', this.onLevelComplete);
            this.gameScene.events.off('game-over', this.onGameOver);
            this.scale.off('orientationchange', this.checkOrientation, this);
            this.joystick.destroy();
        });
    }

    /** Ecrã inteiro; no telemóvel tenta também fixar a orientação horizontal (só funciona em Android). */
    toggleFullscreen() {
        if (this.scale.isFullscreen) { this.scale.stopFullscreen(); return; }
        this.scale.startFullscreen();
        try { this.scale.lockOrientation('landscape'); } catch (e) { /* não suportado (ex.: iPhone) */ }
    }

    /** Mostra o aviso e pausa o jogo quando um ecrã tátil está na vertical. */
    checkOrientation() {
        const portrait = this.sys.game.device.input.touch && window.innerHeight > window.innerWidth;
        this.rotateLayer.setVisible(portrait);
        if (portrait && !this.paused) this.togglePause();
    }

    /** Reinicia o nível: tira a pausa (para o som voltar) e pede à GameScene para recomeçar. */
    restartLevel() {
        if (this.gameScene.state !== 'playing') return;
        if (this.paused) { this.paused = false; this.sound.resumeAll(); this.scene.resume('Game'); }
        this.gameScene.restartLevel();
    }

    /** Sai do jogo para o menu principal (botão MENU da pausa). */
    quitToMenu() {
        this.sound.resumeAll();
        this.scene.stop('Game');
        this.scene.start('Menu');
    }

    togglePause() {
        if (this.gameScene.state !== 'playing') return;
        this.paused = !this.paused;
        if (this.paused) { this.scene.pause('Game'); this.sound.pauseAll(); }
        else { this.scene.resume('Game'); this.sound.resumeAll(); }
        this.pauseLayer.setVisible(this.paused);
        // os botões só reagem com a pausa visível; ao abrir, voltam ao aspeto normal (sem hover)
        this.pauseButtons.forEach((b) => {
            if (this.paused) { b.setInteractive({ useHandCursor: true }); b.draw(false); b.setScale(1); }
            else b.disableInteractive();
        });
    }

    /** Mensagem temporária no topo, por baixo da barra (longe do autocarro); até 4 empilhadas, a mais recente em cima. */
    showToast(text, color = '#ffffff', duration = 2200) {
        const t = this.add.text(GAME_WIDTH / 2, 0, text, {
            fontFamily: FONT, fontSize: '19px', fontStyle: 'bold', color, backgroundColor: '#0e1726dd', padding: { x: 12, y: 6 }
        }).setOrigin(0.5).setDepth(20);
        this.toasts.unshift(t);
        if (this.toasts.length > 4) this.toasts.pop().destroy();
        this.toasts.forEach((x, i) => x.setY(92 + i * 38));
        t.setAlpha(0);
        this.tweens.add({ targets: t, alpha: 1, duration: 150 });
        this.time.delayedCall(duration, () => {
            this.tweens.add({
                targets: t, alpha: 0, duration: 300, onComplete: () => {
                    const i = this.toasts.indexOf(t);
                    if (i >= 0) this.toasts.splice(i, 1);
                    t.destroy();
                }
            });
        });
    }

    /** Painel grande ao centro (nível concluído / fim de jogo), com animação de entrada. */
    showBanner(title, sub, color) {
        const box = this.add.container(GAME_WIDTH / 2, GAME_HEIGHT / 2).setDepth(40);
        box.add([
            this.add.rectangle(0, 0, 640, 170, 0x0e1726, 0.92).setStrokeStyle(4, Phaser.Display.Color.HexStringToColor(color).color),
            this.add.text(0, -28, title, { fontFamily: FONT, fontSize: '44px', fontStyle: 'bold', color }).setOrigin(0.5),
            this.add.text(0, 34, sub, { fontFamily: FONT, fontSize: '20px', color: '#ffffff' }).setOrigin(0.5)
        ]);
        box.setScale(0.3);
        this.tweens.add({ targets: box, scale: 1, duration: 400, ease: 'Back.easeOut' });
    }

    /**
     * Bónus de entrega rápida: verde com tempo de sobra, amarelo a piscar nos últimos 5 s,
     * cinzento quando o tempo acabou. Sem passageiros a bordo não há bónus, por isso fica escondido.
     */
    updateQuickText(h) {
        const t = this.quickText;
        if (!h.hasPassengers) { t.setVisible(false); return; }
        t.setVisible(true);
        if (h.quickLeft > 0) {
            const last = h.quickLeft <= 5;
            t.setText(`⏱ Entrega rápida: ${Math.ceil(h.quickLeft)} s  (+5 por passageiro)`);
            t.setColor(last ? '#ffc93c' : '#39e58c');
            t.setAlpha(last && Math.floor(this.time.now / 250) % 2 ? 0.45 : 1);
        } else {
            t.setText('⏱ Bónus de rapidez perdido nesta entrega');
            t.setColor('#9fb3c8').setAlpha(1);
        }
    }

    update() {
        const h = this.gameScene.hud;
        if (!h || h.score === undefined) return;
        this.scoreText.setText(String(h.score));
        this.hearts.forEach((img, i) => img.setAlpha(i < h.lives ? 1 : 0.2));

        const b = Phaser.Math.Clamp(h.battery, 0, 100);
        this.batteryBar.width = 144 * b / 100;
        this.batteryBar.fillColor = b > 50 ? COLORS.accent : b > 20 ? COLORS.warn : COLORS.danger;
        this.batteryText.setText(`${Math.ceil(b)}%`);
        this.boltIcon.setVisible(h.charging);
        this.lowBattery.setVisible(b < 20 && !h.charging && Math.floor(this.time.now / 400) % 2 === 0);

        this.paxText.setText(`${h.passengers}/${h.capacity}`);
        this.levelText.setText(`${h.levelId} · ${h.levelName}`);
        this.stopText.setText(`Paragem ${Math.min(h.stopIndex + 1, h.stopsTotal)}/${h.stopsTotal}${h.stopIndex >= h.stopsTotal ? ' ✓' : ''}`);
        this.infText.setText(String(h.infractions));
        this.targetText.setText(h.targetLabel);
        this.updateQuickText(h);
        this.onDemandText.setText(h.onDemand.map((o) => `★ Pedido on-demand ${o.label}: ${Math.ceil(o.time)}s`).join('\n'));
        this.speedText.setText(`${Math.round(h.speed / 4)} km/h`);

        const serving = h.serveProgress > 0;
        this.serveBg.setVisible(serving); this.serveBar.setVisible(serving); this.serveText.setVisible(serving);
        if (serving) this.serveText.setText(h.atDepot ? 'A desembarcar passageiros...' : 'A embarcar passageiros...');
        this.serveBar.width = Math.max(1, 256 * h.serveProgress);

        this.updateArrow(h);
    }

    /** Seta na margem do ecrã a apontar para o destino quando este está fora de vista. */
    updateArrow(h) {
        const cam = this.gameScene.cameras.main;
        const t = h.target;
        const sx = t.x - cam.scrollX, sy = t.y - cam.scrollY;   // posição do destino no ecrã
        const margin = 60;
        const onScreen = sx > margin && sx < GAME_WIDTH - margin && sy > 80 && sy < GAME_HEIGHT - margin;
        this.arrow.setVisible(!onScreen);
        this.arrowDist.setVisible(!onScreen);
        if (onScreen) return;
        const cx = GAME_WIDTH / 2, cy = GAME_HEIGHT / 2;
        const ang = Math.atan2(sy - cy, sx - cx);
        // ponto onde o raio (centro -> destino) sai do retângulo do ecrã, menos a margem
        const hw = cx - margin, hh = cy - 90;
        const k = Math.min(Math.abs(hw / Math.cos(ang) || Infinity), Math.abs(hh / Math.sin(ang) || Infinity));
        const ax = cx + Math.cos(ang) * k, ay = cy + 20 + Math.sin(ang) * k;
        this.arrow.setPosition(ax, ay).setRotation(ang).setScale(1 + 0.1 * Math.sin(this.time.now / 150));
        const dist = Math.round(Math.hypot(t.x - this.gameScene.bus.x, t.y - this.gameScene.bus.y) / 4);
        this.arrowDist.setPosition(ax - Math.cos(ang) * 34, ay - Math.sin(ang) * 34).setText(`${dist} m`);
    }
}
