/**
 * TrafficManager.js — Gere os semáforos, os sensores de zona e os carros autónomos.
 * Cada braço de cada cruzamento com semáforo tem uma zona Arcade Physics estática
 * que deteta, por sobreposição (overlap), a aproximação do autocarro (pedido V2I)
 * e os carros parados em fila (densidade de tráfego).
 * Gere também os peões das passadeiras.
 * Funciona também como "meio de comunicação" V2V: cada carro pergunta-lhe qual é o
 * veículo à sua frente e recebe a velocidade e o estado de travagem desse veículo.
 */
import TrafficLight from '../entities/TrafficLight.js';
import TrafficCar from '../entities/TrafficCar.js';
import Pedestrian from '../entities/Pedestrian.js';
import { DIRS } from '../world/CityMap.js';
import { STOP_LINE } from '../config.js';

const CAR_COLORS = 5;   // número de cores (linhas) na spritesheet cars.png (4 frames por cor)

export default class TrafficManager {
    constructor(scene, city, level, rng) {
        this.scene = scene;
        this.city = city;
        this.level = level;
        this.rng = rng;
        this.lights = new Map();                          // id do nó -> semáforo
        this.sensors = scene.physics.add.staticGroup();   // zonas de deteção
        this.bus = null;
        this.cars = scene.physics.add.group();            // grupo de física (para as colisões com o autocarro)
        this.carList = [];
        this.peds = scene.physics.add.group();
        this.pedList = [];
        this.debug = scene.add.graphics().setDepth(20);   // desenho dos sensores (tecla TAB)
        this.showSensors = false;

        // um semáforo por cruzamento com 3 ou 4 ruas (os cantos do mapa só têm curva)
        for (const n of city.nodes) {
            if (Object.keys(n.links).length < 3) continue;
            const light = new TrafficLight(scene, n, level.lightGreen, rng);
            this.lights.set(n.id, light);
            for (const d of Object.keys(n.links)) {
                const dir = DIRS[d];
                const horizontal = dir.axis === 'EW';
                // zona de aproximação: de 48 px (borda do cruzamento) a 330 px, com a largura da estrada.
                // É quase a rua inteira, para o pedido V2I chegar ao semáforo o mais cedo possível.
                const zone = scene.add.zone(n.x + dir.x * 189, n.y + dir.y * 189, horizontal ? 282 : 96, horizontal ? 96 : 282);
                scene.physics.add.existing(zone, true);
                zone.light = light;
                zone.axis = dir.axis;
                this.sensors.add(zone);
            }
        }
    }

    lightAt(node) { return this.lights.get(node.id) || null; }

    /** Coloca carros em ruas aleatórias, longe do autocarro e afastados uns dos outros. */
    spawnCars(bus) {
        this.bus = bus;
        let guard = 0;   // limite de tentativas, para nunca ficar preso no ciclo
        while (this.carList.length < this.level.cars && guard++ < 800) {
            const n = this.rng.pick(this.city.nodes);
            const d = this.rng.pick(Object.keys(n.links));
            const link = n.links[d];
            const progress = this.rng.realInRange(0.2, 0.55);           // posição ao longo da rua (0 a 1)
            const px = n.x + (link.node.x - n.x) * progress, py = n.y + (link.node.y - n.y) * progress;
            if (Math.hypot(px - bus.x, py - bus.y) < 300) continue;
            if (this.carList.some((c) => Math.hypot(c.x - px, c.y - py) < 90)) continue;
            const car = new TrafficCar(this.scene, this, n, d, progress,
                this.rng.between(0, CAR_COLORS - 1),
                this.rng.realInRange(this.level.carSpeed[0], this.level.carSpeed[1]));
            this.cars.add(car);
            // o grupo repõe as propriedades do corpo ao adicionar: volta a definir-se como cinemático
            car.body.setImmovable(true);
            car.body.moves = false;
            this.carList.push(car);
        }
    }

    /** Coloca peões em esquinas aleatórias dos passeios (quantidade definida por nível). */
    spawnPedestrians() {
        const count = this.level.crosswalks * this.level.pedsPerCrosswalk;
        const corners = this.rng.shuffle(this.city.pedCorners.slice());
        for (let k = 0; k < count && corners.length; k++) {
            const p = new Pedestrian(this.scene, this, corners[k % corners.length], this.rng);
            this.peds.add(p);
            p.body.moves = false;
            this.pedList.push(p);
        }
    }

    /**
     * V2V: procura o veículo mais próximo À FRENTE do carro, na mesma trajetória.
     * Usa o produto escalar (along = distância à frente) e o produto vetorial (lat = desvio lateral)
     * entre a direção do carro e o vetor até ao outro veículo.
     * Os peões a atravessar também contam como obstáculo (o carro pára para eles).
     * Devolve { gap, speed, braking, x, y } ou null.
     */
    findLeader(car) {
        const hx = Math.cos(car.heading), hy = Math.sin(car.heading);
        let best = null;
        const consider = (ox, oy, maxAlong, maxLat, length, speed, braking) => {
            const vx = ox - car.x, vy = oy - car.y;
            const along = vx * hx + vy * hy;                 // > 0 = está à frente
            if (along <= 0 || along > maxAlong) return;
            const lat = Math.abs(vx * hy - vy * hx);         // distância à linha da trajetória
            if (lat > maxLat) return;
            const gap = along - length;                      // espaço livre entre os dois veículos
            if (!best || gap < best.gap) best = { gap, speed, braking, x: ox, y: oy };
        };
        for (const o of this.carList) {
            if (o === car) continue;
            // só segue carros no mesmo sentido (evita impasses com carros a cruzar o cruzamento)
            const dot = Math.cos(o.heading) * hx + Math.sin(o.heading) * hy;
            if (dot < 0.3) continue;
            consider(o.x, o.y, 130, 13, 40, o.speed, o.braking);
        }
        const b = this.bus;
        if (b && b.active) consider(b.x, b.y, 150, 26, 58, Math.max(0, b.speed), b.isBraking || Math.abs(b.speed) < 10);
        for (const p of this.pedList) {
            if (p.state === 'cross') consider(p.x, p.y, 95, 20, 26, 0, true);
        }
        return best;
    }

    /**
     * Pedido V2I: o sensor em que o autocarro está indica o cruzamento e o eixo.
     * Só conta se o autocarro estiver virado para o cruzamento (a andar ou parado) e fora da faixa com prioridade.
     * Devolve { light, axis } ou null.
     */
    busApproach(bus) {
        // o pedido é feito sempre que o autocarro está virado para o cruzamento, mesmo parado
        // (à espera no vermelho); só não é feito em marcha-atrás
        if (bus.speed < -5) return null;
        const vx = Math.cos(bus.heading), vy = Math.sin(bus.heading);
        let req = null, best = Infinity;
        this.scene.physics.overlap(bus, this.sensors, (b, zone) => {
            const n = zone.light.node;
            const dx = n.x - bus.x, dy = n.y - bus.y;
            // a aproximar-se = a velocidade aponta para o cruzamento, no eixo da zona
            const approaching = zone.axis === 'EW' ? (dx * vx > 0 && Math.abs(vx) > 0.6) : (dy * vy > 0 && Math.abs(vy) > 0.6);
            const d = Math.abs(dx) + Math.abs(dy);
            // na faixa com prioridade não há semáforo, por isso não há pedido V2I a fazer
            const from = zone.axis === 'EW' ? (dx > 0 ? 'W' : 'E') : (dy > 0 ? 'N' : 'S');
            if (approaching && d < best && !zone.light.free.has(from)) { best = d; req = { light: zone.light, axis: zone.axis }; }
        });
        return req;
    }

    /**
     * Semáforo que se aplica ao autocarro: o do cruzamento à frente dele, no braço onde está
     * (mesmo parado). Devolve { light, from } ou null. "from" é o lado por onde o autocarro chega.
     */
    busFacingLight(bus) {
        const hx = Math.cos(bus.heading), hy = Math.sin(bus.heading);
        let res = null, best = Infinity;
        this.scene.physics.overlap(bus, this.sensors, (b, zone) => {
            const n = zone.light.node;
            const dx = n.x - bus.x, dy = n.y - bus.y;
            const facing = zone.axis === 'EW' ? (dx * hx > 0 && Math.abs(hx) > 0.6) : (dy * hy > 0 && Math.abs(hy) > 0.6);
            const d = Math.abs(dx) + Math.abs(dy);
            const from = zone.axis === 'EW' ? (dx > 0 ? 'W' : 'E') : (dy > 0 ? 'N' : 'S');
            if (facing && d < best && !zone.light.free.has(from)) {
                best = d;
                res = { light: zone.light, from };
            }
        });
        return res;
    }

    /**
     * Atualiza sensores, semáforos, carros e peões.
     * @returns {{priorityGiven:boolean}} priorityGiven = algum semáforo deu prioridade ao autocarro neste frame
     */
    update(dt) {
        // 1) sensores de zona: contar os carros parados na fila de cada braço e os peões a atravessar
        for (const l of this.lights.values()) { l.queue.EW = 0; l.queue.NS = 0; l.pedCrossing.EW = 0; l.pedCrossing.NS = 0; }
        this.scene.physics.overlap(this.cars, this.sensors, (car, zone) => {
            if (car.mode === 'approach' && car.speed < 15 && car.to === zone.light.node && car.axis === zone.axis) {
                zone.light.queue[zone.axis]++;
            }
        });
        for (const p of this.pedList) {
            if (p.state === 'cross' && p.crosswalk) {
                const l = this.lightAt(p.crosswalk.node);
                if (l) l.pedCrossing[p.crosswalk.roadAxis]++;
            }
        }

        // 2) semáforos (com eventual pedido V2I do autocarro)
        const req = this.bus ? this.busApproach(this.bus) : null;
        let priorityGiven = false;
        for (const l of this.lights.values()) {
            const ev = l.update(dt, req && req.light === l ? req : null);
            if (ev === 'priority') priorityGiven = true;
        }

        // 3) carros autónomos e peões
        for (const c of this.carList) c.update(dt);
        for (const p of this.pedList) p.update(dt, this.bus, this.level.jaywalkChance);

        if (this.showSensors) this.drawSensors(req);
        else this.debug.clear();
        return { priorityGiven };
    }

    /** Há algum carro na rua "edge"? (antes de criar um bloqueio, para não o pôr em cima de um carro) */
    edgeHasCars(edge) {
        return this.carList.some((c) => c.edge === edge);
    }

    /** Visualização dos sensores (tecla TAB): ligações V2V, zonas V2I e carros à espera no semáforo. */
    drawSensors(req) {
        const g = this.debug;
        g.clear();
        for (const c of this.carList) {
            if (c.leader) {
                // verde = a seguir o veículo da frente; vermelho = o da frente está a travar (mensagem V2V)
                g.lineStyle(2, c.leader.braking ? 0xff4d5e : 0x39e58c, 0.9);
                g.lineBetween(c.x, c.y, c.leader.x, c.leader.y);
            }
            if (c.waitingAtLight) { g.fillStyle(0xffc93c, 1); g.fillCircle(c.x, c.y, 4); }
        }
        for (const z of this.sensors.getChildren()) {
            const q = z.light.queue[z.axis];
            g.lineStyle(q > 0 ? 3 : 1, 0x1fb6ff, q > 0 ? 0.9 : 0.5);
            g.strokeRect(z.x - z.width / 2, z.y - z.height / 2, z.width, z.height);
        }
        for (const l of this.lights.values()) {
            const n = l.node;
            g.lineStyle(2, 0xffffff, 0.6);
            g.strokeRect(n.x - STOP_LINE + 20, n.y - STOP_LINE + 20, (STOP_LINE - 20) * 2, (STOP_LINE - 20) * 2);
        }
        if (req) {
            g.lineStyle(4, 0x39e58c, 1);
            g.lineBetween(this.bus.x, this.bus.y, req.light.node.x, req.light.node.y);
        }
    }
}