/**
 * GameOverScene.js — Resultados: pontuação final, estatísticas, recorde e Jogar Novamente.
 */
import Phaser from '../phaser.js';
import UIButton from '../ui/UIButton.js';
import Storage from '../utils/Storage.js';
import Sfx from '../utils/Sfx.js';
import { GAME_WIDTH, GAME_HEIGHT } from '../config.js';

// nível escolhido no menu (nunca acima dos níveis desbloqueados)
const startLevel = () => { const s = Storage.getSettings(); return Math.min(s.startLevel || 0, s.unlocked - 1); };

export default class GameOverScene extends Phaser.Scene {
    constructor() { super('GameOver'); }

    create(data) {
        this.sfx = new Sfx(this);
        const cx = GAME_WIDTH / 2;
        this.cameras.main.setBackgroundColor('#0e1726').fadeIn(400);

        // confettis simples quando se ganha / há recorde
        if (data.win || data.isRecord) {
            this.add.particles(0, -10, 'spark', {
                x: { min: 0, max: GAME_WIDTH }, speedY: { min: 80, max: 200 }, speedX: { min: -30, max: 30 },
                lifespan: 5000, scale: { start: 1.3, end: 0.6 }, frequency: 60,
                tint: [0x39e58c, 0xffc93c, 0x1fb6ff, 0xff5ce1]
            });
        }

        this.add.text(cx, 80, data.win ? 'LINHA CONCLUÍDA!' : 'FIM DE JOGO', {
            fontFamily: 'Arial Black, Arial', fontSize: '58px', color: data.win ? '#39e58c' : '#ff4d5e'
        }).setOrigin(0.5);
        this.add.text(cx, 140, data.reason || '', { fontFamily: 'Arial', fontSize: '22px', color: '#e8eef5' }).setOrigin(0.5);

        // pontuação com contagem animada
        const scoreText = this.add.text(cx, 220, '0', { fontFamily: 'Arial Black, Arial', fontSize: '72px', color: '#ffc93c' }).setOrigin(0.5);
        this.tweens.addCounter({
            from: 0, to: data.score, duration: 1200, ease: 'Cubic.out',
            onUpdate: (tw) => scoreText.setText(String(Math.round(tw.getValue())))
        });
        this.add.text(cx, 270, 'PONTOS', { fontFamily: 'Arial', fontSize: '16px', fontStyle: 'bold', color: '#9fb3c8' }).setOrigin(0.5);
        if (data.isRecord) {
            const r = this.add.text(cx, 305, 'NOVO RECORDE!', { fontFamily: 'Arial Black, Arial', fontSize: '26px', color: '#ff5ce1' }).setOrigin(0.5);
            this.tweens.add({ targets: r, scale: 1.15, duration: 500, yoyo: true, repeat: -1 });
        } else {
            this.add.text(cx, 305, `Recorde: ${Storage.getBest()}`, { fontFamily: 'Arial', fontSize: '20px', color: '#e8eef5' }).setOrigin(0.5);
        }

        const mins = Math.floor((data.time || 0) / 60), secs = Math.floor((data.time || 0) % 60);
        const stats = [
            ['Nível alcançado', `${data.level} · ${data.levelName}`],
            ['Passageiros entregues', data.delivered],
            ['Pedidos on-demand cumpridos', data.onDemand],
            ['Infrações (sinal vermelho)', data.infractions],
            ['Tempo de jogo', `${mins}m ${String(secs).padStart(2, '0')}s`]
        ];
        stats.forEach(([k, v], i) => {
            this.add.text(cx - 20, 360 + i * 34, k, { fontFamily: 'Arial', fontSize: '20px', color: '#9fb3c8' }).setOrigin(1, 0);
            this.add.text(cx + 20, 360 + i * 34, String(v), { fontFamily: 'Arial Black, Arial', fontSize: '20px', color: '#ffffff' }).setOrigin(0, 0);
        });

        new UIButton(this, cx - 170, GAME_HEIGHT - 80, 'JOGAR NOVAMENTE', () => this.scene.start('Game', { level: startLevel(), score: 0 }), { width: 300, color: 0x39e58c, fontSize: '22px' });
        new UIButton(this, cx + 170, GAME_HEIGHT - 80, 'MENU', () => this.scene.start('Menu'), { width: 260, color: 0xffc93c });
        this.input.keyboard.once('keydown-ENTER', () => this.scene.start('Game', { level: startLevel(), score: 0 }));
    }
}
