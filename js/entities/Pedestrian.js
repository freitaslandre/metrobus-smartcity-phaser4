/**
 * Pedestrian.js — Peão que passeia pela cidade.
 *
 * Anda pelos passeios de esquina em esquina (grafo de peões do CityMap) e, quando o caminho
 * escolhido passa por uma passadeira, espera no passeio até o semáforo dar vermelho aos
 * carros dessa rua. Nos níveis mais difíceis há peões "distraídos" que, com uma pequena
 * probabilidade, atravessam fora de tempo (aparecem com um "!").
 * Atropelar um peão termina imediatamente o jogo.
 */
import Phaser from '../phaser.js';

const WALK_SPEED = 42;   // px/s
const PED_COLORS = 4;    // variantes (linhas) na spritesheet ped.png

export default class Pedestrian extends Phaser.Physics.Arcade.Sprite {
    constructor(scene, manager, corner, rng) {
        // desvio pessoal fixo, para os peões não andarem todos exatamente na mesma linha
        const jitter = { x: rng.between(-6, 6), y: rng.between(-6, 6) };
        super(scene, corner.x + jitter.x, corner.y + jitter.y, 'ped', 0);
        scene.add.existing(this);
        scene.physics.add.existing(this);
        this.body.setCircle(7, 3, 3);
        this.body.moves = false;
        this.setDepth(4).setScale(1.3);

        this.manager = manager;
        this.rng = rng;
        this.jitter = jitter;
        this.variant = rng.between(0, PED_COLORS - 1);
        this.corner = corner;          // esquina onde está (ou de onde partiu)
        this.prev = null;              // esquina anterior (para não voltar logo para trás)
        this.link = null;              // ligação que está a percorrer
        this.crosswalk = null;         // { node, roadAxis } enquanto está na passadeira
        this.state = 'pause';          // 'pause' | 'walk' | 'waitCross' | 'cross'
        this.waitTime = rng.realInRange(0, 3);
        this.jaywalking = false;
        this.play(`ped-idle-${this.variant}`);

        // aviso "!" sobre peões distraídos
        this.alert = scene.add.text(this.x, this.y - 16, '!', {
            fontFamily: 'Arial', fontSize: '16px', fontStyle: 'bold', color: '#ffc93c', stroke: '#000', strokeThickness: 3
        }).setOrigin(0.5).setDepth(9).setVisible(false);
    }

    /** Ponto de destino da ligação atual (com o desvio pessoal). */
    get target() {
        return { x: this.link.to.x + this.jitter.x, y: this.link.to.y + this.jitter.y };
    }

    /** Está na faixa de rodagem (e não no passeio)? */
    get onRoad() {
        if (this.state !== 'cross') return false;
        const t = this.target;
        const d1 = Math.hypot(this.x - (this.corner.x + this.jitter.x), this.y - (this.corner.y + this.jitter.y));
        const d2 = Math.hypot(this.x - t.x, this.y - t.y);
        return d1 > 22 && d2 > 22;
    }

    /** Escolhe ao acaso a próxima ligação, evitando voltar para a esquina de onde veio. */
    chooseNext() {
        let options = this.corner.links.filter((l) => l.to !== this.prev);
        if (!options.length) options = this.corner.links;
        this.link = this.rng.pick(options);
        this.setRotation(Math.atan2(this.link.to.y - this.corner.y, this.link.to.x - this.corner.x));
        if (this.link.type === 'cross') {
            this.state = 'waitCross';
            this.play(`ped-idle-${this.variant}`);
        } else {
            this.state = 'walk';
            this.play(`ped-walk-${this.variant}`);
        }
    }

    update(dt, bus, jaywalkChance) {
        if (this.state === 'pause') {
            this.waitTime -= dt;
            if (this.waitTime <= 0) this.chooseNext();
        } else if (this.state === 'waitCross') {
            // só atravessa com o vermelho dos carros (ou, se for distraído, fora de tempo)
            const light = this.manager.lightAt(this.link.node);
            const allowed = light ? light.canPedestriansCross(this.link.roadAxis) : true;
            if (allowed) this.startCrossing(false);
            else if (jaywalkChance > 0 && this.rng.frac() < jaywalkChance * dt) this.startCrossing(true);
        } else {
            this.move(dt, bus);
        }
        this.alert.setPosition(this.x, this.y - 16).setVisible(this.jaywalking && this.onRoad);
    }

    startCrossing(jaywalk) {
        this.state = 'cross';
        this.jaywalking = jaywalk;
        this.crosswalk = { node: this.link.node, roadAxis: this.link.roadAxis };
        this.play(`ped-walk-${this.variant}`);
    }

    /** Avança em direção à esquina de destino. */
    move(dt, bus) {
        const t = this.target;
        const dx = t.x - this.x, dy = t.y - this.y;
        const d = Math.hypot(dx, dy);
        // na passadeira, não avança se o autocarro estiver mesmo à frente
        if (this.state === 'cross') {
            const ahead = ((bus.x - this.x) * dx + (bus.y - this.y) * dy) / (d || 1);
            if (ahead > 0 && ahead < 40 && Math.hypot(bus.x - this.x, bus.y - this.y) < 42) return;
        }
        const step = WALK_SPEED * (this.jaywalking ? 1.3 : 1) * dt;
        if (d <= step) {
            // chegou à esquina: às vezes faz uma pausa, depois escolhe o caminho seguinte
            this.x = t.x; this.y = t.y;
            this.prev = this.corner;
            this.corner = this.link.to;
            this.crosswalk = null;
            this.jaywalking = false;
            this.state = 'pause';
            this.waitTime = this.rng.frac() < 0.4 ? this.rng.realInRange(0.5, 2.5) : 0;
            this.play(`ped-idle-${this.variant}`);
        } else {
            this.x += (dx / d) * step;
            this.y += (dy / d) * step;
        }
    }
}