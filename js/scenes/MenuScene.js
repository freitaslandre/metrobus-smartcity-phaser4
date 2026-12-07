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
        // nível inicial: abre a janela de escolha de nível (os níveis desbloqueados ficam no localStorage)
        this.startLevel = Phaser.Math.Clamp(settings.startLevel || 0, 0, settings.unlocked - 1);
        settings.startLevel = this.startLevel;
        Storage.saveSettings(settings);
        this.levelBtn = new UIButton(this, cx + 150, 410, '', () => this.openLevelSelect(), { width: 270, height: 54, fontSize: '21px', color: 0xff5ce1 });
        this.levelBtn.setLabel(`Nível: ${this.startLevel + 1}`);
        buttons.push(this.levelBtn);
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

        this.input.keyboard.on('keydown-ENTER', () => { if (!this.modal) this.startGame(); });
        // F: alterna ecrã inteiro
        this.input.keyboard.on('keydown-F', () => this.scale.toggleFullscreen());
        // a música só pode começar depois de uma interação (política dos browsers)
        this.input.once('pointerdown', () => Sfx.startMusic(this));
        this.input.keyboard.once('keydown', () => Sfx.startMusic(this));
        if (!this.sound.locked) Sfx.startMusic(this);
    }

    /**
     * Janela (modal) de escolha de nível: um cartão por nível com o nome, a descrição da
     * dificuldade e os números principais. Um nível só fica disponível depois de se completar
     * o anterior; os bloqueados aparecem a cinzento com cadeado e não reagem ao clique.
     */
    openLevelSelect() {
        if (this.modal) return;
        const cx = GAME_WIDTH / 2, cy = GAME_HEIGHT / 2;
        const unlocked = Storage.getSettings().unlocked;
        const modal = this.add.container(0, 0).setScrollFactor(0).setDepth(50);
        this.modal = modal;
        const close = () => { modal.destroy(); this.modal = null; };

        // fundo escuro que tapa o menu (clicar fora dos cartões fecha a janela)
        const shade = this.add.rectangle(cx, cy, GAME_WIDTH, GAME_HEIGHT, 0x000000, 0.7).setInteractive();
        shade.on('pointerup', close);
        const panel = this.add.graphics();
        panel.fillStyle(0x16233a, 1).fillRoundedRect(cx - 560, cy - 250, 1120, 500, 20);
        panel.lineStyle(3, 0x39e58c, 0.8).strokeRoundedRect(cx - 560, cy - 250, 1120, 500, 20);
        // zona invisível sobre o painel para que um clique no painel não chegue ao fundo (não fecha)
        const block = this.add.zone(cx, cy, 1120, 500).setInteractive();
        const title = this.add.text(cx, cy - 212, 'ESCOLHE O NÍVEL', { fontFamily: 'Arial Black, Arial', fontSize: '30px', color: '#ffffff' }).setOrigin(0.5);
        modal.add([shade, panel, block, title]);

        LEVELS.forEach((lv, i) => {
            const x = cx + (i - 1) * 360, y = cy + 10;
            const open = i < unlocked;
            const selected = i === this.startLevel;
            const card = this.add.graphics();
            const drawCard = (hover) => {
                card.clear();
                card.fillStyle(open ? (hover ? 0x2a3d5e : 0x22324f) : 0x2b2f36, 1).fillRoundedRect(x - 165, y - 160, 330, 330, 16);
                card.lineStyle(selected ? 5 : 2, selected ? 0x39e58c : 0x9fb3c8, open ? 1 : 0.3).strokeRoundedRect(x - 165, y - 160, 330, 330, 16);
            };
            drawCard(false);
            const color = open ? '#ffffff' : '#6b7685';
            const stars = '★'.repeat(i + 1) + '☆'.repeat(LEVELS.length - 1 - i);
            const head = this.add.text(x, y - 130, `NÍVEL ${lv.id}`, { fontFamily: 'Arial Black, Arial', fontSize: '24px', color: open ? '#39e58c' : '#6b7685' }).setOrigin(0.5);
            const name = this.add.text(x, y - 95, `${lv.name}  ${stars}`, { fontFamily: 'Arial', fontSize: '20px', fontStyle: 'bold', color: open ? '#ffc93c' : '#6b7685' }).setOrigin(0.5);
            const desc = this.add.text(x, y - 68, lv.description, { fontFamily: 'Arial', fontSize: '16px', color, align: 'center', wordWrap: { width: 290 } }).setOrigin(0.5, 0);
            const stats = [
                `Paragens na rota: ${lv.routeStops}`,
                `Carros autónomos: ${lv.cars}`,
                `Peões: ${lv.crosswalks * lv.pedsPerCrosswalk}`,
                `Obras na via: ${lv.maxBlocks ? 'até ' + lv.maxBlocks : 'não'}`
            ].join('\n');
            const info = this.add.text(x, y + 30, stats, { fontFamily: 'Arial', fontSize: '16px', color: open ? '#9fb3c8' : '#6b7685', align: 'center', lineSpacing: 4 }).setOrigin(0.5, 0);
            modal.add([card, head, name, desc, info]);

            if (!open) {
                const lock = this.add.text(x, y + 135, `🔒 Completa o nível ${i}`, { fontFamily: 'Arial', fontSize: '17px', fontStyle: 'bold', color: '#ff7b8a' }).setOrigin(0.5);
                modal.add(lock);
                return;                                       // bloqueado: o cartão não é clicável
            }
            const hint = this.add.text(x, y + 135, selected ? '✔ Selecionado' : 'Clica para escolher', { fontFamily: 'Arial', fontSize: '17px', fontStyle: 'bold', color: selected ? '#39e58c' : '#e8eef5' }).setOrigin(0.5);
            const hit = this.add.zone(x, y + 5, 330, 330).setInteractive({ useHandCursor: true });
            hit.on('pointerover', () => drawCard(true));
            hit.on('pointerout', () => drawCard(false));
            hit.on('pointerup', () => {
                this.sfx.play('click');
                this.startLevel = i;
                const settings = Storage.getSettings();
                settings.startLevel = i;
                Storage.saveSettings(settings);
                this.levelBtn.setLabel(`Nível: ${i + 1}`);
                close();
            });
            modal.add([hint, hit]);
        });

        const closeBtn = new UIButton(this, cx, cy + 212, 'FECHAR', close, { width: 200, height: 46, fontSize: '19px', color: 0x9fb3c8 });
        modal.add(closeBtn);
        // A câmara do menu está sempre a deslizar (fundo animado). Num contentor, o scrollFactor do
        // contentor só afeta o desenho: as zonas de clique usam o scrollFactor de cada filho.
        // Por isso todos os elementos da janela ficam fixos no ecrã, senão os cliques ficariam desviados.
        modal.each((child) => child.setScrollFactor(0));
        // ESC também fecha a janela
        this.input.keyboard.once('keydown-ESC', () => { if (this.modal === modal) close(); });
    }

    startGame() {
        Sfx.startMusic(this);
        this.scene.start('Game', { level: this.startLevel, score: 0 });
    }
}
