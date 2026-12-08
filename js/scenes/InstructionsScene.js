/**
 * InstructionsScene.js — Como jogar: objetivo, controlos, pontuação, vidas e os conceitos da cidade inteligente.
 */
import Phaser from '../phaser.js';
import UIButton from '../ui/UIButton.js';
import Sfx from '../utils/Sfx.js';
import Storage from '../utils/Storage.js';
import { GAME_WIDTH, SCORE, START_LIVES, INFRACTIONS_PER_LIFE } from '../config.js';

export default class InstructionsScene extends Phaser.Scene {
    constructor() { super('Instructions'); }

    create() {
        this.sfx = new Sfx(this);
        this.cameras.main.setBackgroundColor('#0e1726');
        const cx = GAME_WIDTH / 2;
        this.add.text(cx, 40, 'INSTRUÇÕES', { fontFamily: 'Arial Black, Arial', fontSize: '38px', color: '#ffffff' }).setOrigin(0.5);

        // três colunas: objetivo, controlos e pontuação
        const col = (x, title, color, body) => {
            this.add.text(x, 84, title, { fontFamily: 'Arial Black, Arial', fontSize: '19px', color });
            this.add.text(x, 114, body, { fontFamily: 'Arial', fontSize: '15px', color: '#e8eef5', lineSpacing: 4, wordWrap: { width: 370 } });
        };
        col(50, 'OBJETIVO', '#39e58c',
            'Conduz o autocarro elétrico pela linha: para em cada paragem (P1, P2, ...) e volta ao TERMINAL da Central para concluir o nível.\n\n' +
            'Para servir uma paragem, pára com parte do autocarro dentro do retângulo amarelo (faixa junto ao abrigo) até a barra encher.\n\n' +
            'A linha amarela, a seta e o minimapa mostram a rota até ao destino. Chega antes do fim do ⏱ para ganhar o bónus de rapidez.\n\n' +
            'Completa um nível para desbloquear o seguinte.');
        col(450, 'CONTROLOS', '#1fb6ff',
            '↑ / W  acelerar\n↓ / S  travar / marcha-atrás\n← → / A D  virar\nESPAÇO  buzina\nP / ESC  pausa / continuar\nR  reiniciar o nível\nTAB  mostrar sensores (V2V/V2I)\nM  música on/off  ·  F  ecrã inteiro\n\n' +
            'Na pausa: Continuar, Reiniciar nível ou Menu.\n\n' +
            'Telemóvel/tablet (na horizontal): arrasta o dedo na metade esquerda do ecrã (joystick); botões de buzina, ❚❚ pausa e ⛶ ecrã inteiro.');
        col(850, 'PONTUAÇÃO', '#ffc93c',
            `+${SCORE.perPassenger} por passageiro entregue\n` +
            `+${SCORE.quickBonus} extra por passageiro numa entrega rápida\n` +
            `+${SCORE.onDemandBonus} + segundos que sobram por pedido on-demand (rosa)\n` +
            `+${SCORE.levelBonus} + % de bateria ao concluir o nível\n` +
            `${SCORE.redLight} sinal vermelho  ·  ${SCORE.carBump} toque num carro\n` +
            `${SCORE.seriousCrash} colisão grave com um carro\n\n` +
            `VIDAS (${START_LIVES}): perdes uma numa colisão grave e a cada ${INFRACTIONS_PER_LIFE} sinais vermelhos no mesmo nível; ganhas uma a cada 2 pedidos on-demand no mesmo nível (máximo ${START_LIVES}).\n\n` +
            'FIM DE JOGO: atropelar um peão, bateria a zero ou sem vidas.');

        // os conceitos da cidade inteligente que influenciam o jogo
        this.add.text(50, 442, 'CIDADE INTELIGENTE', { fontFamily: 'Arial Black, Arial', fontSize: '19px', color: '#ff5ce1' });
        this.add.text(50, 472,
            '• Semáforos V2I: detetam as filas de carros e o autocarro (a andar ou parado) e dão-lhe prioridade (ícone "V2I"). O semáforo que conta para ti aparece maior.\n' +
            '• Na faixa exterior da borda do mapa não há semáforos: quem lá circula tem sempre prioridade (sinal em losango amarelo).\n' +
            '• Smart Grid: a bateria gasta-se com a velocidade e a lotação; recarrega parado nas zonas verdes SMART GRID.\n' +
            '• Carros autónomos V2V: comunicam entre si, mantêm a distância e travam em cadeia. Cuidado com eles!\n' +
            '• Peões: atravessam com o vermelho dos carros, mas alguns distraídos atravessam fora de tempo (com "!").\n' +
            '• Obras e acidentes cortam ruas ao acaso: o GPS recalcula a rota mais curta em tempo real.',
            { fontFamily: 'Arial', fontSize: '15px', color: '#e8eef5', lineSpacing: 6, wordWrap: { width: 1180 } });

        new UIButton(this, cx - 160, 668, 'VOLTAR', () => this.scene.start('Menu'), { width: 260, color: 0xffc93c });
        new UIButton(this, cx + 160, 668, 'JOGAR', () => { Sfx.startMusic(this); this.scene.start('Game', { level: this.startLevel(), score: 0 }); }, { width: 260, color: 0x39e58c });
        this.input.keyboard.once('keydown-ESC', () => this.scene.start('Menu'));
    }

    /** Nível escolhido no menu, nunca acima dos níveis desbloqueados. */
    startLevel() {
        const s = Storage.getSettings();
        return Math.min(s.startLevel || 0, s.unlocked - 1);
    }
}
