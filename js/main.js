/**
 * main.js — Ponto de entrada: configuração do Phaser (tamanho lógico, escala, física e cenas).
 */
import Phaser from './phaser.js';
import { GAME_WIDTH, GAME_HEIGHT } from './config.js';
import PreloadScene from './scenes/PreloadScene.js';
import MenuScene from './scenes/MenuScene.js';
import GameScene from './scenes/GameScene.js';
import HUD from './scenes/HUD.js';
import InstructionsScene from './scenes/InstructionsScene.js';
import GameOverScene from './scenes/GameOverScene.js';

const config = {
    type: Phaser.AUTO,
    parent: 'game',
    width: GAME_WIDTH,
    height: GAME_HEIGHT,
    backgroundColor: '#0e1726',
    scale: {
        mode: Phaser.Scale.FIT,               // ajusta a qualquer ecrã mantendo 16:9
        autoCenter: Phaser.Scale.CENTER_BOTH
    },
    physics: {
        default: 'arcade',
        arcade: { debug: false }
    },
    input: { activePointers: 3 },             // até 3 dedos (para o joystick no telemóvel)
    // a primeira cena da lista é a que arranca
    scene: [PreloadScene, MenuScene, InstructionsScene, GameScene, HUD, GameOverScene]
};

window.game = new Phaser.Game(config);