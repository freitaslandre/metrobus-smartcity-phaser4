/**
 * Pedestrian.js — Peão que atravessa uma passadeira.
 *
 * Espera no passeio e só atravessa quando o semáforo dá vermelho aos carros da rua
 * que vai atravessar. No nível 2 há peões "distraídos" que, com uma pequena
 * probabilidade, atravessam fora de tempo — o jogador tem de estar atento.
 * Atropelar um peão termina imediatamente o jogo.
 */
import Phaser from '../phaser.js';

const WALK_SPEED = 42;   // px/s
const PED_COLORS = 4;   // variantes (linhas) na spritesheet ped.png

export default class Pedestrian extends Phaser.Physics.Arcade.Sprite {
    constructor(scene, manager, crosswalk, rng, offset) {
        // pequeno desvio lateral para os peões da mesma passadeira não ficarem sobrepostos
        const along = crosswalk.roadAxis === 'EW' ? { x: 1, y: 0 } : { x: 0, y: 1 };
        const a = { x: crosswalk.start.x + along.x * offset, y: crosswalk.start.y + along.y * offset };
        const b = { x: crosswalk.end.x + along.x * offset, y: crosswalk.end.y + along.y * offset };
        const startAtA = rng.frac() < 0.5;
        const from = startAtA ? a : b;
        super(scene, from.x, from.y, 'ped', 0);
        scene.add.existing(this);
        scene.physics.add.existing(this);
        this.body.setCircle(7, 3, 3);
        this.body.moves = false;
        this.setDepth(4).setScale(1.3);

        this.manager = manager;
        this.rng = rng;
        this.crosswalk = crosswalk;
        this.variant = rng.between(0, PED_COLORS - 1);
        this.from = from;
        this.target = startAtA ? b : a;
        this.state = 'wait';                    // 'wait' | 'cross'
        this.waitTime = rng.realInRange(1, 5);
        this.jaywalking = false;
        this.play(`ped-idle-${this.variant}`);
        this.faceTarget();

        // aviso "!" sobre peões distraídos
        this.alert = scene.add.text(this.x, this.y - 16, '!', {
            fontFamily: 'Arial', fontSize: '16px', fontStyle: 'bold', color: '#ffc93c', stroke: '#000', strokeThickness: 3
        }).setOrigin(0.5).setDepth(9).setVisible(false);
    }

    faceTarget() {
        this.setRotation(Math.atan2(this.target.y - this.y, this.target.x - this.x));
    }

    /** Está na faixa de rodagem (e não no passeio)? */
    get onRoad() {
        if (this.state !== 'cross') return false;
        const d1 = Math.hypot(this.x - this.from.x, this.y - this.from.y);
        const d2 = Math.hypot(this.x - this.target.x, this.y - this.target.y);
        return d1 > 22 && d2 > 22;
    }

    update(dt, light, bus, jaywalkChance) {
        if (this.state === 'wait') {
            this.waitTime -= dt;
            if (this.waitTime <= 0) {
                const allowed = light ? light.canPedestriansCross(this.crosswalk.roadAxis) : true;
                if (allowed) this.startCrossing(false);
                else if (jaywalkChance > 0 && this.rng.frac() < jaywalkChance * dt * 2) this.startCrossing(true);
            }
        } else {
            // não avança se o autocarro estiver mesmo à frente (em cima da passadeira)
            const dx = this.target.x - this.x, dy = this.target.y - this.y;
            const d = Math.hypot(dx, dy);
            const toBus = { x: bus.x - this.x, y: bus.y - this.y };
            const ahead = (toBus.x * dx + toBus.y * dy) / (d || 1);
            const busBlocking = ahead > 0 && ahead < 40 && Math.hypot(toBus.x, toBus.y) < 42;
            if (!busBlocking) {
                const step = WALK_SPEED * (this.jaywalking ? 1.3 : 1) * dt;
                if (d <= step) {
                    this.x = this.target.x; this.y = this.target.y;
                    // chegou ao outro lado: espera e depois volta
                    const old = this.from; this.from = this.target; this.target = old;
                    this.state = 'wait';
                    this.jaywalking = false;
                    this.waitTime = this.rng.realInRange(2, 7);
                    this.play(`ped-idle-${this.variant}`);
                    this.faceTarget();
                } else {
                    this.x += (dx / d) * step;
                    this.y += (dy / d) * step;
                }
            }
        }
        this.alert.setPosition(this.x, this.y - 16).setVisible(this.jaywalking && this.onRoad);
    }

    startCrossing(jaywalk) {
        this.state = 'cross';
        this.jaywalking = jaywalk;
        this.faceTarget();
        this.play(`ped-walk-${this.variant}`);
    }
}