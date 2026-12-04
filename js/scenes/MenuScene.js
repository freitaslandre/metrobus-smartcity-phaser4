import Phaser from '../phaser.js';
import { GAME_WIDTH, GAME_HEIGHT } from '../config.js';

export default class MenuScene extends Phaser.Scene {
    constructor() { super('Menu'); }

    create() {
        const cx = GAME_WIDTH / 2;

        // título
        const title = this.add.text(cx, 160, 'MetroBus', {
            fontFamily: 'Arial', fontSize: '80px', fontStyle: 'bold', color: '#ffffff'
        }).setOrigin(0.5);
        this.add.text(cx, 230, 'SMART CITY', {
            fontFamily: 'Arial', fontSize: '30px', fontStyle: 'bold', color: '#39e58c'
        }).setOrigin(0.5);
        // pequena animação (tween) a "respirar"
        this.tweens.add({ targets: title, scale: 1.05, duration: 1200, yoyo: true, repeat: -1, ease: 'Sine.inOut' });

        // botão JOGAR: retângulo interativo + texto
        const btn = this.add.rectangle(cx, 400, 300, 70, 0x39e58c).setInteractive({ useHandCursor: true });
        this.add.text(cx, 400, 'JOGAR', {
            fontFamily: 'Arial', fontSize: '32px', fontStyle: 'bold', color: '#0e1726'
        }).setOrigin(0.5);
        btn.on('pointerover', () => btn.setFillStyle(0x6ff0aa));
        btn.on('pointerout', () => btn.setFillStyle(0x39e58c));
        btn.on('pointerup', () => this.startGame());

        this.add.text(cx, 480, 'ou carrega em ENTER', { fontFamily: 'Arial', fontSize: '18px', color: '#9fb3c8' }).setOrigin(0.5);
        this.input.keyboard.once('keydown-ENTER', () => this.startGame());

        this.add.text(GAME_WIDTH - 12, GAME_HEIGHT - 10, 'Sistemas Multimédia 2026/27 — ECGM', {
            fontFamily: 'Arial', fontSize: '13px', color: '#9fb3c8'
        }).setOrigin(1, 1);

        // F: alterna ecrã inteiro (com proporção 16:9 deixa de haver barras laterais)
        this.input.keyboard.on('keydown-F', () => this.scale.toggleFullscreen());
    }

    startGame() {
        this.sound.play('click');
        // música de fundo: só uma instância, que continua a tocar entre cenas
        if (!this.sound.get('music')) this.sound.add('music', { loop: true, volume: 0.3 }).play();
        this.scene.start('Game');
    }
}