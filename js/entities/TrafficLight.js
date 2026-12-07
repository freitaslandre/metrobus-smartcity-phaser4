/**
 * TrafficLight.js — Semáforo inteligente de um cruzamento (CONCEITO 1: V2I).
 *
 * O cruzamento alterna entre dar verde ao eixo Este-Oeste (EW) e ao eixo Norte-Sul (NS):
 * verde -> amarelo -> todos vermelhos -> verde no outro eixo (máquina de estados).
 *
 * Densidade de fila: os carros parados em cada eixo são contados pelos sensores de zona e
 * o tempo de verde é ajustado (mais carros à espera = verde mais longo).
 *
 * V2I (Vehicle-to-Infrastructure): o autocarro comunica a sua aproximação (a andar ou parado).
 *  - se chega por um eixo vermelho, o semáforo corta logo o verde do outro eixo, com amarelo e
 *    "todos vermelhos" mais curtos (só espera se houver peões a atravessar a rua do autocarro,
 *    e enquanto o pedido está ativo nenhum peão novo começa a atravessar essa rua);
 *  - se chega por um eixo verde, o verde é prolongado até ele passar.
 *  O ícone V2I aparece logo que o pedido chega ao semáforo.
 *
 * Estrada com prioridade: na faixa mais exterior do anel da borda do mapa não há semáforo.
 * Quem circula nessa faixa tem sempre prioridade (sinal amarelo em losango) e nunca pára.
 */
import Phaser from '../phaser.js';
const YELLOW_TIME = 1.8;     // segundos de amarelo
const ALL_RED_TIME = 0.8;    // segundos com todos os sinais vermelhos (segurança)
const PRIORITY_YELLOW = 1.0; // amarelo mais curto quando a mudança é pedida pelo autocarro
const PRIORITY_ALL_RED = 0.4;
const MIN_GREEN = 0.8;       // o verde nunca é cortado antes disto (os carros que arrancaram passam)
const MAX_EXTENSION = 6;     // prolongamento máximo do verde para o autocarro

export default class TrafficLight {
    constructor(scene, node, greenRange, rng) {
        this.scene = scene;
        this.node = node;
        this.greenAxis = rng.pick(['EW', 'NS']);                    // eixo que tem verde
        this.phase = 'green';                                        // 'green' | 'yellow' | 'allred'
        this.baseGreen = rng.realInRange(greenRange[0], greenRange[1]);
        this.timer = rng.realInRange(0, this.baseGreen);             // fases desencontradas entre cruzamentos
        this.queue = { EW: 0, NS: 0 };
        this.pedCrossing = { EW: 0, NS: 0 };
        this.priorityTimer = 0;                                      // tempo em que o ícone V2I fica visível
        this.extension = 0;
        this.busAxis = null;                                         // eixo de onde o autocarro pede prioridade
        this.priorityChange = false;                                 // a mudança atual foi pedida pelo autocarro?

        // um semáforo por cada sentido que chega ao cruzamento, colocado como na estrada real:
        // à DIREITA de quem chega e ANTES do cruzamento. Para um sentido d (vetor unitário):
        //   posição = centro - d*64 + direita(d)*64, com direita(d) = (-d.y, d.x)
        // (64 px põe o semáforo em cima do passeio, dentro da esquina arredondada)
        // Se essa posição fica fora do mapa, quem chega vem pela faixa mais exterior da borda:
        // essa faixa tem prioridade, por isso em vez de semáforo é posto o sinal de estrada com
        // prioridade, do outro lado da rua (à esquerda) e um pouco antes, para ficar visível.
        const o = 64;
        const city = scene.city;
        const inside = (x, y) => x > 0 && y > 0 && x < city.width && y < city.height;
        const approaches = [
            { from: 'W', d: { x: 1, y: 0 }, axis: 'EW' },    // vem de Oeste, segue para Este
            { from: 'E', d: { x: -1, y: 0 }, axis: 'EW' },   // vem de Este, segue para Oeste
            { from: 'N', d: { x: 0, y: 1 }, axis: 'NS' },    // vem de Norte, segue para Sul
            { from: 'S', d: { x: 0, y: -1 }, axis: 'NS' }    // vem de Sul, segue para Norte
        ];
        this.free = new Set();                               // lados de onde se chega com prioridade (sem semáforo)
        this.sprites = [];
        for (const a of approaches) {
            if (!node.links[a.from]) continue;               // só se existir rua desse lado
            const right = { x: -a.d.y, y: a.d.x };
            const x = node.x - a.d.x * o + right.x * o;
            const y = node.y - a.d.y * o + right.y * o;
            if (!inside(x, y)) {
                this.free.add(a.from);
                // o canto esquerdo é onde está o semáforo da rua lateral, por isso o sinal recua mais 50 px
                const back = o + 50;
                this.drawPrioritySign(scene, node.x - a.d.x * back - right.x * o, node.y - a.d.y * back - right.y * o);
                continue;
            }
            // a caixa do semáforo fica alinhada com a rua, com a luz vermelha do lado do cruzamento
            const angle = Phaser.Math.RadToDeg(Math.atan2(a.d.y, a.d.x)) + 90;
            const s = scene.add.sprite(x, y, 'tlight', 2).setDepth(7).setAngle(angle);
            s.axis = a.axis;
            s.from = a.from;                                 // de que lado chega quem obedece a este semáforo
            this.sprites.push(s);
        }

        // ícone que aparece quando o semáforo dá prioridade ao autocarro
        this.v2iIcon = scene.add.text(node.x, node.y - 6, 'V2I', {
            fontFamily: 'Arial', fontSize: '13px', fontStyle: 'bold', color: '#0e1726', backgroundColor: '#39e58c', padding: { x: 4, y: 2 }
        }).setOrigin(0.5).setDepth(9).setVisible(false);
        this.refreshSprites();
    }

    /** Sinal de estrada com prioridade: losango amarelo com contorno branco (estático, desenhado por código). */
    drawPrioritySign(scene, x, y) {
        const g = scene.add.graphics().setDepth(7);
        g.fillStyle(0xffffff, 1).fillPoints([{ x, y: y - 13 }, { x: x + 13, y }, { x, y: y + 13 }, { x: x - 13, y }], true);
        g.fillStyle(0xffc93c, 1).fillPoints([{ x, y: y - 9 }, { x: x + 9, y }, { x, y: y + 9 }, { x: x - 9, y }], true);
        g.lineStyle(1.5, 0x0e1726, 1).strokePoints([{ x, y: y - 13 }, { x: x + 13, y }, { x, y: y + 13 }, { x: x - 13, y }], true);
    }

    /**
     * Estado da luz para um eixo: 'green' | 'yellow' | 'red'.
     * Se for indicado o lado de chegada ("from") e esse lado tiver prioridade, é sempre 'green'.
     */
    stateFor(axis, from) {
        if (from && this.free.has(from)) return 'green';
        if (this.phase === 'allred') return 'red';
        if (axis !== this.greenAxis) return 'red';
        return this.phase;
    }

    /** Duração pretendida do verde atual: cresce com a fila do eixo verde e diminui com a fila do outro eixo. */
    greenTarget() {
        const other = this.greenAxis === 'EW' ? 'NS' : 'EW';
        const t = this.baseGreen + this.queue[this.greenAxis] * 1.2 - this.queue[other] * 0.6;
        return Phaser.Math.Clamp(t, 3, 12) + this.extension;
    }

    /**
     * @param {number} dt  segundos
     * @param {object|null} bus  pedido V2I { axis } se o autocarro se aproxima deste cruzamento
     * @returns {string|null} 'priority' quando dá prioridade ao autocarro
     */
    update(dt, bus) {
        this.timer += dt;
        let event = null;
        if (this.priorityTimer > 0) this.priorityTimer -= dt;
        this.busAxis = bus ? bus.axis : null;
        if (bus) this.priorityTimer = Math.max(this.priorityTimer, 0.3);   // ícone visível enquanto há pedido

        if (this.phase === 'green') {
            if (bus) {
                if (bus.axis !== this.greenAxis && this.timer > MIN_GREEN && this.pedCrossing[bus.axis] === 0) {
                    // autocarro num eixo vermelho: termina já o verde do outro eixo
                    this.phase = 'yellow';
                    this.timer = 0;
                    this.priorityChange = true;
                    this.priorityTimer = 2.5;
                    event = 'priority';
                } else if (bus.axis === this.greenAxis && this.timer > this.greenTarget() - 2 && this.extension < MAX_EXTENSION) {
                    // autocarro num eixo verde prestes a acabar: prolonga o verde
                    this.extension = Math.min(MAX_EXTENSION, this.extension + dt * 2);
                    if (this.priorityTimer <= 0.3) event = 'priority';
                    this.priorityTimer = 1.5;
                }
            }
            if (this.phase === 'green' && this.timer >= this.greenTarget()) {
                this.phase = 'yellow';
                this.timer = 0;
                this.priorityChange = false;
            }
        } else if (this.phase === 'yellow' && this.timer >= (this.priorityChange ? PRIORITY_YELLOW : YELLOW_TIME)) {
            this.phase = 'allred';
            this.timer = 0;
        } else if (this.phase === 'allred' && this.timer >= (this.priorityChange ? PRIORITY_ALL_RED : ALL_RED_TIME)) {
            this.greenAxis = this.greenAxis === 'EW' ? 'NS' : 'EW';
            this.phase = 'green';
            this.timer = 0;
            this.extension = 0;
            this.priorityChange = false;
        }
        this.refreshSprites();
        return event;
    }

    /** Destaca (maior e com contorno) o semáforo de quem chega pelo lado "from"; null tira o destaque. */
    highlight(from) {
        for (const s of this.sprites) {
            const on = s.from === from;
            s.setScale(on ? 1.8 : 1).setDepth(on ? 12 : 7);
        }
    }

    /** Escolhe o frame de cada sprite: 0 vermelho, 1 amarelo, 2 verde. */
    refreshSprites() {
        for (const s of this.sprites) {
            const st = this.stateFor(s.axis);
            s.setFrame(st === 'red' ? 0 : st === 'yellow' ? 1 : 2);
        }
        this.v2iIcon.setVisible(this.priorityTimer > 0);
    }

    /**
     * Os peões podem começar a atravessar a rua do eixo "roadAxis"?
     * Só quando esse eixo tem vermelho, ainda faltam pelo menos 3 s de verde no outro eixo e o
     * autocarro não está a pedir prioridade nessa rua.
     */
    canPedestriansCross(roadAxis) {
        if (this.busAxis === roadAxis) return false;     // o autocarro pediu prioridade nessa rua
        return this.phase === 'green' && this.greenAxis !== roadAxis && this.timer < this.greenTarget() - 3;
    }
}