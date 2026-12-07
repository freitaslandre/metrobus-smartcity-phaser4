/**
 * TrafficCar.js — Veículo autónomo. CONCEITO 2 (mobilidade autónoma / V2V).
 *
 * Cada carro conduz sozinho sobre o grafo de ruas:
 *   - segue a faixa da direita da rua em que está;
 *   - pára na linha de paragem quando o semáforo do seu eixo não está verde;
 *   - no cruzamento escolhe aleatoriamente (com pesos) seguir em frente, virar ou,
 *     em último caso, dar a volta — nunca escolhe uma rua bloqueada;
 *   - V2V: recebe do TrafficManager o "líder" (veículo à frente na mesma faixa) e
 *     mantém a distância de segurança; se o líder anunciar que está a travar
 *     (mensagem V2V), começa a travar mais cedo — evitando colisões em cadeia.
 */
import Phaser from '../phaser.js';
import { LANE_OFFSET, STOP_LINE } from '../config.js';
import { DIRS } from '../world/CityMap.js';

const DECEL = 320;   // px/s² (travagem)
const ACCEL = 110;   // px/s² (aceleração)

// vetor "direita" de uma direção (no ecrã o y cresce para baixo)
const rightOf = (d) => ({ x: -d.y, y: d.x });
const dirKey = (d) => (d.x === 1 ? 'E' : d.x === -1 ? 'W' : d.y === 1 ? 'S' : 'N');

export default class TrafficCar extends Phaser.Physics.Arcade.Sprite {
    /**
     * @param {Phaser.Scene} scene
     * @param {TrafficManager} manager
     * @param {object} from  nó de origem
     * @param {string} dirName  'E' | 'W' | 'N' | 'S'
     * @param {number} progress  0..1 posição ao longo da rua
     */
    constructor(scene, manager, from, dirName, progress, color, cruise) {
        const d = DIRS[dirName];
        const to = from.links[dirName].node;
        const r = rightOf(d);
        const x = from.x + (to.x - from.x) * progress + r.x * LANE_OFFSET;
        const y = from.y + (to.y - from.y) * progress + r.y * LANE_OFFSET;
        super(scene, x, y, 'cars', color * 4);   // 4 frames por cor (linha) na spritesheet
        scene.add.existing(this);
        scene.physics.add.existing(this);
        this.body.setImmovable(true);
        this.body.moves = false;              // movimento controlado pela IA (cinemático)
        this.body.setSize(30, 18);
        this.setDepth(5);

        this.manager = manager;
        this.color = color;
        this.cruise = cruise;
        this.speed = cruise * 0.5;
        this.from = from;
        this.to = to;
        this.dir = { x: d.x, y: d.y };
        this.mode = 'approach';               // 'approach' (a caminho do cruzamento) | 'turn' (a atravessar)
        this.waypoints = [];
        this.heading = Math.atan2(d.y, d.x);
        this.braking = false;                 // mensagem V2V difundida aos carros de trás
        this.waitingAtLight = false;
        this.leader = null;                   // último líder detetado (para desenhar as ligações V2V)
        this.stuckTime = 0;
        this.ignoreLeaders = 0;
        this.blink = 0;
        this.signal = 0;                      // pisca da curva atual: 0 nenhum, 2 esquerdo, 3 direito
        this.setRotation(this.heading);
    }

    get axis() { return this.dir.x !== 0 ? 'EW' : 'NS'; }

    /** Ponto (na faixa) onde o carro pára antes do cruzamento de destino. */
    stopPoint() {
        const r = rightOf(this.dir);
        return {
            x: this.to.x - this.dir.x * STOP_LINE + r.x * LANE_OFFSET,
            y: this.to.y - this.dir.y * STOP_LINE + r.y * LANE_OFFSET
        };
    }

    /** Distância (ao longo da faixa) até à linha de paragem. */
    distanceToStop() {
        const s = this.stopPoint();
        return (s.x - this.x) * this.dir.x + (s.y - this.y) * this.dir.y;
    }

    update(dt) {
        let desired = this.cruise;
        this.waitingAtLight = false;

        if (this.mode === 'approach') {
            const dist = this.distanceToStop();
            const light = this.manager.lightAt(this.to);
            // o lado de chegada é o oposto da direção: na faixa com prioridade o estado é sempre verde
            const state = light ? light.stateFor(this.axis, dirKey({ x: -this.dir.x, y: -this.dir.y })) : 'green';
            if (dist < 6) {
                // chegou à linha de paragem: decide se avança
                if (state === 'green' || (state === 'yellow' && this.speed > 60 && dist > -10)) this.beginTurn();
                else { desired = 0; this.speed = Math.min(this.speed, 10); this.waitingAtLight = true; }
            } else if (state !== 'green') {
                // trava de forma suave para parar exatamente na linha (v² = 2·a·d)
                desired = Math.min(desired, Math.sqrt(2 * 220 * Math.max(0, dist - 3)));
                if (dist < 160 && this.speed < 15) this.waitingAtLight = true;
            }
        }

        // ---- V2V: veículo à frente
        this.leader = null;
        if (this.ignoreLeaders > 0) this.ignoreLeaders -= dt;
        else {
            const lead = this.manager.findLeader(this);
            if (lead) {
                this.leader = lead;
                desired = Math.min(desired, Math.max(0, (lead.gap - 8) * 2.4));
                // mensagem V2V "estou a travar": trava antecipadamente
                if (lead.braking && lead.gap < 110) desired = Math.min(desired, lead.speed * 0.8);
            }
        }

        // ---- acelera/trava em direção à velocidade desejada
        const prev = this.speed;
        if (desired < this.speed) this.speed = Math.max(desired, this.speed - DECEL * dt);
        else this.speed = Math.min(desired, this.speed + ACCEL * dt);
        this.braking = this.speed < prev - 0.5 || (desired < 5 && this.speed < 5);

        // ---- movimento
        const step = this.speed * dt;
        if (this.mode === 'approach') {
            this.x += this.dir.x * step;
            this.y += this.dir.y * step;
            // mantém-se centrado na faixa (corrige pequenos desvios)
            const r = rightOf(this.dir);
            const laneX = this.from.x + r.x * LANE_OFFSET, laneY = this.from.y + r.y * LANE_OFFSET;
            if (this.dir.x !== 0) this.y += (laneY - this.y) * Math.min(1, dt * 8);
            else this.x += (laneX - this.x) * Math.min(1, dt * 8);
            this.heading = Phaser.Math.Angle.RotateTo(this.heading, Math.atan2(this.dir.y, this.dir.x), 6 * dt);
        } else {
            this.followWaypoints(step, dt);
        }
        this.setRotation(this.heading);
        this.fitBody();

        // ---- desbloqueio de segurança (evita impasses raros em cruzamentos)
        if (this.speed < 2 && !this.waitingAtLight) {
            this.stuckTime += dt;
            if (this.stuckTime > 6) { this.ignoreLeaders = 1.2; this.stuckTime = 0; }
        } else this.stuckTime = 0;

        // ---- frame: 0 normal, 1 travão, 2 pisca esquerdo, 3 pisca direito (intermitente durante a curva)
        this.blink += dt;
        let frame = 0;
        if (this.braking) frame = 1;
        else if (this.mode === 'turn' && this.signal && Math.floor(this.blink * 4) % 2) frame = this.signal;
        this.setFrame(this.color * 4 + frame);
    }

    /** O corpo Arcade é um retângulo alinhado aos eixos: troca largura/altura conforme a direção. */
    fitBody() {
        const horizontal = Math.abs(Math.cos(this.heading)) > 0.707;
        if (horizontal !== this._bodyHorizontal) {
            this._bodyHorizontal = horizontal;
            if (horizontal) this.body.setSize(30, 18); else this.body.setSize(18, 30);
        }
    }

    followWaypoints(step, dt) {
        let remaining = step;
        while (remaining > 0 && this.waypoints.length) {
            const wp = this.waypoints[0];
            const dx = wp.x - this.x, dy = wp.y - this.y;
            const d = Math.hypot(dx, dy);
            if (d <= remaining) {
                this.x = wp.x; this.y = wp.y;
                remaining -= d;
                this.waypoints.shift();
            } else {
                this.x += (dx / d) * remaining;
                this.y += (dy / d) * remaining;
                this.heading = Phaser.Math.Angle.RotateTo(this.heading, Math.atan2(dy, dx), 9 * dt);
                remaining = 0;
            }
        }
        if (!this.waypoints.length) this.mode = 'approach';
    }

    /** Escolhe a próxima rua e cria a trajetória para atravessar o cruzamento. */
    beginTurn() {
        const B = this.to;
        const back = dirKey({ x: -this.dir.x, y: -this.dir.y });
        const straight = dirKey(this.dir);
        let options = [];
        for (const k of Object.keys(B.links)) {
            if (k === back || B.links[k].edge.blocked) continue;
            // pesos: seguir em frente é mais provável do que virar
            options.push({ k, w: k === straight ? 3 : 1.5 });
        }
        // estrada com prioridade: quem vem pela faixa exterior só continua na faixa exterior, e quem
        // vem das outras ruas não pode entrar nela (iria cortar a frente a quem não pára).
        // Se a regra deixar o carro sem saída (ruas cortadas), é ignorada para não ficar preso.
        const light = this.manager.lightAt(B);
        if (light && light.free.size) {
            const fromFree = light.free.has(back);
            const allowed = options.filter((o) => this.isOuterExit(B, o.k) === fromFree);
            if (allowed.length) options = allowed;
        }
        if (!options.length) {
            if (B.links[back] && !B.links[back].edge.blocked) options.push({ k: back, w: 1 });
            else { this.speed = 0; return; }
        }
        const total = options.reduce((s, o) => s + o.w, 0);
        let pick = this.manager.rng.frac() * total;
        let choice = options[0].k;
        for (const o of options) { pick -= o.w; if (pick <= 0) { choice = o.k; break; } }

        const d1 = this.dir, d2 = DIRS[choice];
        const r1 = rightOf(d1), r2 = rightOf(d2);
        const L = LANE_OFFSET;
        const exit = { x: B.x + d2.x * 60 + r2.x * L, y: B.y + d2.y * 60 + r2.y * L };
        const wps = [];
        // pisca: o sinal do produto vetorial d1 × d2 diz para que lado é a curva
        // (com o y do ecrã para baixo: positivo = direita, negativo = esquerda)
        const cross = d1.x * d2.y - d1.y * d2.x;
        if (choice === straight) this.signal = 0;
        else if (choice === back) this.signal = 2;          // inversão de marcha faz-se pela esquerda
        else this.signal = cross > 0 ? 3 : 2;
        if (choice === straight) {
            wps.push(exit);
        } else if (choice === back) {
            wps.push({ x: B.x + r1.x * L, y: B.y + r1.y * L }, { x: B.x - r1.x * L, y: B.y - r1.y * L }, exit);
        } else {
            // curva suave: curva de Bézier quadrática com o canto das duas faixas como ponto de controlo
            const p0 = { x: this.x, y: this.y };
            const corner = { x: B.x + r1.x * L + r2.x * L, y: B.y + r1.y * L + r2.y * L };
            for (let k = 1; k <= 8; k++) {
                const t = k / 8, u = 1 - t;
                wps.push({
                    x: u * u * p0.x + 2 * u * t * corner.x + t * t * exit.x,
                    y: u * u * p0.y + 2 * u * t * corner.y + t * t * exit.y
                });
            }
        }
        this.waypoints = wps;
        this.mode = 'turn';
        this.from = B;
        this.to = B.links[choice].node;
        this.dir = { x: d2.x, y: d2.y };
    }

    /**
     * A saída "k" do cruzamento B leva à faixa mais exterior da borda do mapa?
     * É o caso quando o lado direito dessa faixa (direita(d)*58) já fica fora do mapa.
     */
    isOuterExit(B, k) {
        const d = DIRS[k], r = rightOf(d), city = this.scene.city;
        const x = B.x + d.x * 58 + r.x * 58, y = B.y + d.y * 58 + r.y * 58;
        return x <= 0 || y <= 0 || x >= city.width || y >= city.height;
    }

    /** Rua onde o carro está (ou para onde vai). */
    get edge() {
        for (const k in this.from.links) if (this.from.links[k].node === this.to) return this.from.links[k].edge;
        return null;
    }
}