import Phaser from '../phaser.js';
import { GAME_WIDTH, GAME_HEIGHT } from '../config.js';

export default class GameScene extends Phaser.Scene {
    constructor() { super('Game'); }

    create() {
        this.cameras.main.setBackgroundColor('#5d9b4a');
        this.add.text(GAME_WIDTH / 2, GAME_HEIGHT / 2, 'Cena de jogo (em construção)\n\nESC para voltar ao menu', {
            fontFamily: 'Arial', fontSize: '32px', color: '#ffffff', align: 'center'
        }).setOrigin(0.5);

        this.input.keyboard.once('keydown-ESC', () => this.scene.start('Menu'));
    }
}