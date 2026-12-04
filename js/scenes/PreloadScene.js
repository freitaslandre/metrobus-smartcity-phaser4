import Phaser from '../phaser.js';
import { GAME_WIDTH, GAME_HEIGHT } from '../config.js';

// lista dos sons que estão em assets/audio/
const SOUNDS = ['click', 'horn', 'ding', 'bonus', 'crash', 'bump', 'whistle', 'charge', 'request', 'levelup', 'gameover', 'v2i', 'music'];

export default class PreloadScene extends Phaser.Scene {
    constructor() { super('Preload'); }

    preload() {
        const cx = GAME_WIDTH / 2, cy = GAME_HEIGHT / 2;
        // tileset da cidade: 18 peças de 48x48 lado a lado
        this.load.image('tiles', 'assets/images/tiles.png');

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
        this.scene.start('Menu');
    }
}