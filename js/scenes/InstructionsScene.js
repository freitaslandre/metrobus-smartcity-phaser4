/**
 * InstructionsScene.js — Como jogar: objetivo, controlos, pontuação e os dois conceitos técnicos.
 */
import Phaser from '../phaser.js';
import UIButton from '../ui/UIButton.js';
import Sfx from '../utils/Sfx.js';
import Storage from '../utils/Storage.js';
import { GAME_WIDTH, GAME_HEIGHT, SCORE } from '../config.js';

export default class InstructionsScene extends Phaser.Scene {
    constructor() { super('Instructions'); }

    create() {
        this.sfx = new Sfx(this);
        this.cameras.main.setBackgroundColor('#0e1726');
        const cx = GAME_WIDTH / 2;
        this.add.text(cx, 48, 'INSTRUÇÕES', { fontFamily: 'Arial Black, Arial', fontSize: '40px', color: '#ffffff' }).setOrigin(0.5);

        const col = (x, title, color, body) => {
            this.add.text(x, 100, title, { fontFamily: 'Arial Black, Arial', fontSize: '20px', color }).setOrigin(0, 0);
            this.add.text(x, 132, body, { fontFamily: 'Arial', fontSize: '16px', color: '#e8eef5', lineSpacing: 5, wordWrap: { width: 380 } });
        };
        col(50, 'OBJETIVO', '#39e58c',
            'Conduz o autocarro elétrico pela linha: para em cada paragem (P1, P2, ...) para os passageiros saírem e entrarem e volta à CENTRAL para concluir o nível.\n\n' +
            'A seta amarela e o minimapa mostram a rota calculada até ao próximo destino.\n\n' +
            'Para servir uma paragem, pára com o autocarro no retângulo amarelo até a barra encher.');
        col(450, 'CONTROLOS', '#1fb6ff',
            '↑ / W  acelerar\n↓ / S  travar / marcha-atrás\n← → / A D  virar\nESPAÇO  buzina\nP / ESC  pausa (Q volta ao menu)\nR  reiniciar o nível\nTAB  mostrar sensores (V2V/V2I)\nM  música on/off  ·  F  ecrã inteiro\n\n' +
            'Telemóvel/tablet (na horizontal): toca na metade esquerda do ecrã e arrasta (joystick virtual).');
        col(850, 'PONTUAÇÃO', '#ffc93c',
            `+${SCORE.perPassenger} por passageiro entregue\n+${SCORE.quickBonus} extra por passageiro em entregas rápidas\n+${SCORE.onDemandBonus} por pedido on-demand (rosa) a tempo\n` +
            `${SCORE.redLight} passar o sinal vermelho\n${SCORE.carBump} tocar num carro\n\n` +
            '3 vidas: perdes uma em cada colisão grave e a cada 5 sinais vermelhos;\nganhas uma a cada 2 pedidos on-demand no mesmo nível (máximo 3).\nFIM DE JOGO: atropelar um peão, bateria a zero ou sem vidas.');

        this.add.text(50, 420, 'CIDADE INTELIGENTE', { fontFamily: 'Arial Black, Arial', fontSize: '20px', color: '#ff5ce1' });
        this.add.text(50, 452,
            '• Semáforos V2I: detetam o autocarro e as filas de carros e dão prioridade ao transporte público (ícone "V2I").\n' +
            '• Smart Grid: a bateria gasta-se com a velocidade e a lotação — recarrega parado nas zonas verdes SMART GRID.\n' +
            '• Carros autónomos V2V: comunicam entre si, mantêm distância e travam em cadeia. Cuidado com eles!\n' +
            '• Obras e acidentes cortam ruas ao acaso: o GPS recalcula a rota mais curta em tempo real.',
            { fontFamily: 'Arial', fontSize: '16px', color: '#e8eef5', lineSpacing: 6, wordWrap: { width: 1180 } });

        new UIButton(this, cx - 160, 650, 'VOLTAR', () => this.scene.start('Menu'), { width: 260, color: 0xffc93c });
        new UIButton(this, cx + 160, 650, 'JOGAR', () => { Sfx.startMusic(this); this.scene.start('Game', { level: Storage.getSettings().startLevel || 0, score: 0 }); }, { width: 260, color: 0x39e58c });
        this.input.keyboard.once('keydown-ESC', () => this.scene.start('Menu'));
    }
}
