/**
 * MenuScene.js — Ecrã inicial: Jogar | Instruções | opções de som | recordes.
 * O fundo é uma cidade gerada procedimentalmente que se desloca lentamente.
 */
import Phaser from '../phaser.js';
import CityMap from '../world/CityMap.js';
import UIButton from '../ui/UIButton.js';
import Storage from '../utils/Storage.js';
import Sfx from '../utils/Sfx.js';
import { GAME_WIDTH, GAME_HEIGHT, LEVELS, TILE } from '../config.js';

export default class MenuScene extends Phaser.Scene {
    constructor() { super('Menu'); }

    create() {
        this.sfx = new Sfx(this);
        const cx = GAME_WIDTH / 2;

        // fundo: cidade aleatória a deslizar
        const rng = new Phaser.Math.RandomDataGenerator([String(Date.now())]);
        const city = new CityMap(LEVELS[1], rng);
        const map = this.make.tilemap({ data: city.data, tileWidth: TILE, tileHeight: TILE });
        map.createLayer(0, map.addTilesetImage('tiles', 'tiles', TILE, TILE, 0, 0), 0, 0);
        const cam = this.cameras.main;
        cam.setBounds(0, 0, city.width, city.height);
        this.tweens.add({ targets: cam, scrollX: city.width - GAME_WIDTH, scrollY: city.height - GAME_HEIGHT, duration: 60000, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
        // autocarro decorativo
        const bus = this.add.sprite(0, 0, 'bus').play('bus-drive').setScrollFactor(0).setScale(3).setPosition(cx, 220);
        this.tweens.add({ targets: bus, y: 228, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.inOut' });

        // painel escuro por cima do fundo
        this.add.rectangle(cx, GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT, 0x0e1726, 0.55).setScrollFactor(0);

        const title = this.add.text(cx, 95, 'MetroBus', { fontFamily: 'Arial Black, Arial', fontSize: '76px', color: '#ffffff', stroke: '#0e1726', strokeThickness: 10 }).setOrigin(0.5).setScrollFactor(0);
        this.add.text(cx, 155, 'SMART CITY', { fontFamily: 'Arial Black, Arial', fontSize: '28px', color: '#39e58c', stroke: '#0e1726', strokeThickness: 6, letterSpacing: 8 }).setOrigin(0.5).setScrollFactor(0);
        this.tweens.add({ targets: title, scale: 1.04, duration: 1400, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
        bus.setDepth(1);

        const buttons = [
            new UIButton(this, cx, 330, 'JOGAR', () => this.startGame(), { color: 0x39e58c, width: 300, height: 66, fontSize: '30px' }),
            new UIButton(this, cx - 150, 410, 'INSTRUÇÕES', () => this.scene.start('Instructions'), { width: 270, height: 54, fontSize: '21px' })
        ];
        const settings = Storage.getSettings();
        // nível inicial configurável (guardado no localStorage)
        this.startLevel = Phaser.Math.Clamp(settings.startLevel || 0, 0, LEVELS.length - 1);
        const levelBtn = new UIButton(this, cx + 150, 410, '', () => {
            this.startLevel = (this.startLevel + 1) % LEVELS.length;
            settings.startLevel = this.startLevel; Storage.saveSettings(settings);
            levelBtn.setLabel(`Nível inicial: ${this.startLevel + 1}`);
        }, { width: 270, height: 54, fontSize: '21px', color: 0xff5ce1 });
        levelBtn.setLabel(`Nível inicial: ${this.startLevel + 1}`);
        buttons.push(levelBtn);
        const musicBtn = new UIButton(this, cx - 150, 488, '', () => {
            settings.music = !settings.music; Storage.saveSettings(settings);
            musicBtn.setLabel(`Música: ${settings.music ? 'ON' : 'OFF'}`);
            Sfx.startMusic(this);
        }, { width: 270, height: 50, fontSize: '19px', color: 0xffc93c });
        musicBtn.setLabel(`Música: ${settings.music ? 'ON' : 'OFF'}`);
        const sfxBtn = new UIButton(this, cx + 150, 488, '', () => {
            settings.sfx = !settings.sfx; Storage.saveSettings(settings);
            this.sfx.settings = settings;
            sfxBtn.setLabel(`Efeitos: ${settings.sfx ? 'ON' : 'OFF'}`);
        }, { width: 270, height: 50, fontSize: '19px', color: 0xffc93c });
        sfxBtn.setLabel(`Efeitos: ${settings.sfx ? 'ON' : 'OFF'}`);
        for (const b of [...buttons, musicBtn, sfxBtn]) b.setScrollFactor(0);

        // recordes (localStorage)
        const scores = Storage.getHighscores();
        const lines = scores.length
            ? scores.map((s, i) => `${i + 1}.  ${String(s.score).padStart(5, ' ')} pts   (nível ${s.level}, ${s.date})`).join('\n')
            : 'Ainda sem recordes — sê o primeiro!';
        this.add.text(cx, 545, 'RECORDES', { fontFamily: 'Arial Black, Arial', fontSize: '18px', color: '#ffc93c' }).setOrigin(0.5, 0).setScrollFactor(0);
        this.add.text(cx, 572, lines, { fontFamily: 'Courier New, monospace', fontSize: '16px', color: '#e8eef5', align: 'left', lineSpacing: 2 }).setOrigin(0.5, 0).setScrollFactor(0);

        this.add.text(GAME_WIDTH - 12, GAME_HEIGHT - 10, 'Sistemas Multimédia 2026/27 — ECGM', { fontFamily: 'Arial', fontSize: '13px', color: '#9fb3c8' }).setOrigin(1, 1).setScrollFactor(0);

        this.input.keyboard.once('keydown-ENTER', () => this.startGame());
        // F: alterna ecrã inteiro
        this.input.keyboard.on('keydown-F', () => this.scale.toggleFullscreen());
        // a música só pode começar depois de uma interação (política dos browsers)
        this.input.once('pointerdown', () => Sfx.startMusic(this));
        this.input.keyboard.once('keydown', () => Sfx.startMusic(this));
        if (!this.sound.locked) Sfx.startMusic(this);
    }

    startGame() {
        Sfx.startMusic(this);
        this.scene.start('Game', { level: this.startLevel, score: 0 });
    }
}
