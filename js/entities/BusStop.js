/**
 * BusStop.js — Paragem de autocarro (ou a Central de Transportes).
 * Tem um abrigo no passeio, uma zona marcada na estrada (onde o autocarro tem de
 * parar) e passageiros à espera (sprites animados).
 */
import Phaser from '../phaser.js';

const PED_COLORS = 4;   // variantes (linhas) na spritesheet ped.png

export default class BusStop {
    /**
     * @param {string} kind 'stop' | 'depot'
     */
    constructor(scene, city, edge, label, kind = 'stop') {
        this.scene = scene;
        this.edge = edge;
        this.kind = kind;
        this.label = label;
        this.waiting = 0;
        this.waitingSprites = [];
        this.onDemand = 0;             // segundos restantes de um pedido on-demand (0 = sem pedido)
        this.isTarget = false;

        const horizontal = edge.axis === 'EW';
        this.side = city.sideOf(edge);
        const lane = 24 * this.side.side;
        // zona de embarque = retângulo marcado na estrada (faixa do lado do abrigo)
        this.zone = horizontal
            ? new Phaser.Geom.Rectangle(edge.mid.x - 60, edge.mid.y + lane - 20, 120, 40)
            : new Phaser.Geom.Rectangle(edge.mid.x + lane - 20, edge.mid.y - 60, 40, 120);

        // marcação na estrada
        const color = kind === 'depot' ? 0xff9f1c : 0xffc93c;
        const g = scene.add.graphics().setDepth(1);
        g.lineStyle(3, color, 0.9);
        g.strokeRectShape(this.zone);
        this.marking = g;
        const txt = kind === 'depot' ? 'TERMINAL' : 'BUS';
        this.roadText = scene.add.text(horizontal ? edge.mid.x : edge.mid.x + lane, horizontal ? edge.mid.y + lane : edge.mid.y, txt, {
            fontFamily: 'Arial Black, Arial', fontSize: kind === 'depot' ? '15px' : '13px', color: kind === 'depot' ? '#ff9f1c' : '#ffc93c'
        }).setOrigin(0.5).setDepth(1).setAlpha(0.85).setAngle(horizontal ? 0 : 90);

        // abrigo no passeio
        this.shelter = scene.add.image(this.side.x + (horizontal ? 0 : 6 * this.side.side), this.side.y + (horizontal ? 6 * this.side.side : 0), 'shelter').setDepth(3).setAngle(horizontal ? 0 : 90);
        if (kind === 'depot') this.shelter.setTint(0xffb347);

        // etiqueta com o número/nome da paragem
        this.tag = scene.add.text(this.side.x, this.side.y - (horizontal ? 22 : 34), label, {
            fontFamily: 'Arial', fontSize: '13px', fontStyle: 'bold', color: '#ffffff',
            backgroundColor: kind === 'depot' ? '#c45f00' : '#14213d', padding: { x: 5, y: 2 }
        }).setOrigin(0.5).setDepth(9);

        // anel de destaque quando é o destino atual
        this.ring = scene.add.circle(edge.mid.x, edge.mid.y, 70).setStrokeStyle(4, 0xffc93c).setDepth(2).setVisible(false);
        scene.tweens.add({ targets: this.ring, scale: { from: 0.85, to: 1.1 }, alpha: { from: 1, to: 0.4 }, duration: 700, yoyo: true, repeat: -1 });
    }

    contains(x, y) {
        return Phaser.Geom.Rectangle.Contains(this.zone, x, y);
    }

    /**
     * Alguma parte do autocarro está dentro do retângulo da paragem?
     * O autocarro é um retângulo rodado (76×34); são testados os 4 cantos, os pontos a meio
     * de cada lado e o centro. Basta um deles estar dentro do retângulo marcado.
     */
    touchesBus(bus) {
        const c = Math.cos(bus.heading), s = Math.sin(bus.heading);
        for (const a of [-36, 0, 36]) {          // ao longo do autocarro (trás, meio, frente)
            for (const b of [-15, 0, 15]) {      // de lado a lado
                if (this.contains(bus.x + c * a - s * b, bus.y + s * a + c * b)) return true;
            }
        }
        return false;
    }

    setTarget(on) {
        this.isTarget = on;
        this.ring.setVisible(on || this.onDemand > 0);
        this.ring.setStrokeStyle(4, this.onDemand > 0 && !on ? 0xff5ce1 : 0xffc93c);
    }

    /** Atualiza o número de passageiros à espera (sprites ao lado do abrigo). */
    setWaiting(n, rng) {
        this.waiting = n;
        while (this.waitingSprites.length > n) this.waitingSprites.pop().destroy();
        const horizontal = this.edge.axis === 'EW';
        while (this.waitingSprites.length < n) {
            const k = this.waitingSprites.length;
            const v = rng.between(0, PED_COLORS - 1);
            const off = (k - 2) * 12 + rng.between(-2, 2);
            // entre o lancil e o abrigo (do lado da estrada)
            const toRoad = -14 * this.side.side;
            const x = this.side.x + (horizontal ? off : toRoad);
            const y = this.side.y + (horizontal ? toRoad : off);
            const s = this.scene.add.sprite(x, y, 'ped', v * 4).setDepth(4).setScale(1.25);
            // viram-se para a estrada
            s.setRotation(horizontal ? (this.side.side > 0 ? -Math.PI / 2 : Math.PI / 2) : (this.side.side > 0 ? Math.PI : 0));
            s.play({ key: `ped-idle-${v}`, startFrame: rng.between(0, 1) });
            this.waitingSprites.push(s);
        }
    }

    /**
     * Animação de desembarque (usada no terminal): os passageiros saem do autocarro, caminham
     * até ao abrigo no passeio e desaparecem. São no máximo 8 figuras, para não encher o ecrã.
     */
    alightAnimation(bus, count) {
        const rng = this.scene.rng;
        const horizontal = this.edge.axis === 'EW';
        for (let k = 0; k < Math.min(count, 8); k++) {
            const v = rng.between(0, PED_COLORS - 1);
            const s = this.scene.add.sprite(bus.x, bus.y, 'ped', v * 4).setDepth(4).setScale(1.25).setAlpha(0);
            // cada passageiro vai para um ponto diferente ao longo do abrigo
            const off = (k - 3.5) * 12;
            const tx = this.side.x + (horizontal ? off : 0), ty = this.side.y + (horizontal ? 0 : off);
            s.setRotation(Math.atan2(ty - bus.y, tx - bus.x));   // vira-se para onde vai
            s.play(`ped-walk-${v}`);
            this.scene.tweens.chain({
                targets: s,
                tweens: [
                    { alpha: 1, duration: 120, delay: k * 140 },              // sai da porta, um de cada vez
                    { x: tx, y: ty, duration: 650 },                          // caminha até ao passeio
                    { alpha: 0, duration: 300, onComplete: () => s.destroy() }
                ]
            });
        }
    }

    /** Animação de embarque: os passageiros caminham para o autocarro e desaparecem. */
    boardAnimation(bus, count) {
        for (let k = 0; k < count && this.waitingSprites.length; k++) {
            const s = this.waitingSprites.pop();
            this.scene.tweens.add({
                targets: s, x: bus.x, y: bus.y, alpha: 0, duration: 400 + k * 90, onComplete: () => s.destroy()
            });
        }
        this.waiting = this.waitingSprites.length;
    }
}