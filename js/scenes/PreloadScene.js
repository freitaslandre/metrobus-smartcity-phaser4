/**
 * PreloadScene.js — Carrega todas as imagens, spritesheets e sons (com barra de progresso)
 * e cria as animações usadas no jogo. No fim passa para o menu.
 */
import Phaser from '../phaser.js';
import { GAME_WIDTH, GAME_HEIGHT } from '../config.js';

// lista dos sons que estão em assets/audio/
const SOUNDS = ['click', 'horn', 'ding', 'bonus', 'crash', 'bump', 'whistle', 'charge', 'request', 'levelup', 'gameover', 'v2i', 'music'];

export default class PreloadScene extends Phaser.Scene {
    constructor() { super('Preload'); }

    preload() {
        const cx = GAME_WIDTH / 2, cy = GAME_HEIGHT / 2;
        // tileset da cidade: 22 peças de 48x48 lado a lado (inclui as 4 esquinas arredondadas)
        this.load.image('tiles', 'assets/images/tiles.png');
        // imagens simples (sem animação)
        this.load.image('shelter', 'assets/images/shelter.png');
        this.load.image('arrow', 'assets/images/arrow.png');
        this.load.image('icon-bolt', 'assets/images/icon-bolt.png');
        this.load.image('icon-heart', 'assets/images/icon-heart.png');
        this.load.image('icon-person', 'assets/images/icon-person.png');
        this.load.image('spark', 'assets/images/spark.png');      // partícula
        this.load.image('smoke', 'assets/images/smoke.png');      // partícula (fumo dos acidentes)
        this.load.image('cone', 'assets/images/cone.png');
        this.load.image('wreck', 'assets/images/wreck.png');      // carro acidentado
        // spritesheets (cada frame tem o mesmo tamanho; os frames são numerados 0, 1, 2...)
        this.load.spritesheet('bus', 'assets/images/bus.png', { frameWidth: 76, frameHeight: 34 });
        this.load.spritesheet('tlight', 'assets/images/tlight.png', { frameWidth: 14, frameHeight: 34 });
        this.load.spritesheet('cars', 'assets/images/cars.png', { frameWidth: 40, frameHeight: 22 });
        this.load.spritesheet('ped', 'assets/images/ped.png', { frameWidth: 20, frameHeight: 20 });
        this.load.spritesheet('charger', 'assets/images/charger.png', { frameWidth: 30, frameHeight: 30 });
        this.load.spritesheet('barrier', 'assets/images/barrier.png', { frameWidth: 46, frameHeight: 16 });
        this.add.text(cx, cy - 70, 'MetroBus: Smart City', {
            fontFamily: 'Arial', fontSize: '42px', fontStyle: 'bold', color: '#ffffff'
        }).setOrigin(0.5);
        const status = this.add.text(cx, cy + 50, 'A carregar...', {
            fontFamily: 'Arial', fontSize: '18px', color: '#9fb3c8'
        }).setOrigin(0.5);

        // barra de progresso: moldura + retângulo que cresce
        const W = 460, H = 22;
        this.add.rectangle(cx, cy, W + 8, H + 8).setStrokeStyle(2, 0x1fb6ff);
        const bar = this.add.rectangle(cx - W / 2, cy, 1, H, 0x39e58c).setOrigin(0, 0.5);

        // o Loader avisa o progresso (0 a 1) e o nome de cada ficheiro
        this.load.on('progress', (v) => { bar.width = Math.max(1, W * v); });
        this.load.on('fileprogress', (file) => status.setText('A carregar: ' + file.key));

        for (const k of SOUNDS) this.load.audio(k, `assets/audio/${k}.wav`);
    }

    create() {
        this.createAnimations();
        this.scene.start('Menu');
    }

    /** As animações são globais: criadas uma vez aqui, ficam disponíveis em todas as cenas. */
    createAnimations() {
        // autocarro: frames 0-1 a andar (letreiro pisca), 2-3 a travar (luzes de travão acesas)
        this.anims.create({ key: 'bus-drive', frames: this.anims.generateFrameNumbers('bus', { start: 0, end: 1 }), frameRate: 3, repeat: -1 });
        this.anims.create({ key: 'bus-brake', frames: this.anims.generateFrameNumbers('bus', { start: 2, end: 3 }), frameRate: 6, repeat: -1 });
    
        // carregador: brilho intermitente
        this.anims.create({ key: 'charger-glow', frames: this.anims.generateFrameNumbers('charger', { start: 0, end: 1 }), frameRate: 2.5, repeat: -1 });
        
        // barreira das obras: luz intermitente
        this.anims.create({ key: 'barrier-blink', frames: this.anims.generateFrameNumbers('barrier', { start: 0, end: 1 }), frameRate: 2, repeat: -1 });

        // peões: 4 variantes (linhas), 4 frames por linha; a andar usa os 4, parado alterna 2
        for (let v = 0; v < 4; v++) {
            this.anims.create({ key: `ped-walk-${v}`, frames: this.anims.generateFrameNumbers('ped', { start: v * 4, end: v * 4 + 3 }), frameRate: 8, repeat: -1 });
            this.anims.create({ key: `ped-idle-${v}`, frames: this.anims.generateFrameNumbers('ped', { frames: [v * 4 + 1, v * 4 + 3] }), frameRate: 1.5, repeat: -1 });
        }
    }
}