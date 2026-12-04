/**
 * TrafficManager.js — Gere os semáforos e os sensores de zona.
 * Cada braço de cada cruzamento com semáforo tem uma zona Arcade Physics estática
 * que deteta, por sobreposição (overlap), a aproximação do autocarro (pedido V2I).
 */
import TrafficLight from '../entities/TrafficLight.js';
import { DIRS } from '../world/CityMap.js';

export default class TrafficManager {
    constructor(scene, city, level, rng) {
        this.scene = scene;
        this.city = city;
        this.level = level;
        this.rng = rng;
        this.lights = new Map();                          // id do nó -> semáforo
        this.sensors = scene.physics.add.staticGroup();   // zonas de deteção
        this.bus = null;

        // um semáforo por cruzamento com 3 ou 4 ruas (os cantos do mapa só têm curva)
        for (const n of city.nodes) {
            if (Object.keys(n.links).length < 3) continue;
            const light = new TrafficLight(scene, n, level.lightGreen, rng);
            this.lights.set(n.id, light);
            for (const d of Object.keys(n.links)) {
                const dir = DIRS[d];
                const horizontal = dir.axis === 'EW';
                // zona de aproximação: de 48 px (borda do cruzamento) a 300 px, com a largura da estrada
                const zone = scene.add.zone(n.x + dir.x * 174, n.y + dir.y * 174, horizontal ? 252 : 96, horizontal ? 96 : 252);
                scene.physics.add.existing(zone, true);
                zone.light = light;
                zone.axis = dir.axis;
                this.sensors.add(zone);
            }
        }
    }

    lightAt(node) { return this.lights.get(node.id) || null; }

    /**
     * Pedido V2I: o sensor em que o autocarro está indica o cruzamento e o eixo.
     * Só conta se o autocarro estiver em andamento e a aproximar-se do cruzamento.
     * Devolve { light, axis } ou null.
     */
    busApproach(bus) {
        if (Math.abs(bus.speed) < 25) return null;
        const vx = Math.cos(bus.heading) * Math.sign(bus.speed), vy = Math.sin(bus.heading) * Math.sign(bus.speed);
        let req = null, best = Infinity;
        this.scene.physics.overlap(bus, this.sensors, (b, zone) => {
            const n = zone.light.node;
            const dx = n.x - bus.x, dy = n.y - bus.y;
            // a aproximar-se = a velocidade aponta para o cruzamento, no eixo da zona
            const approaching = zone.axis === 'EW' ? (dx * vx > 0 && Math.abs(vx) > 0.6) : (dy * vy > 0 && Math.abs(vy) > 0.6);
            const d = Math.abs(dx) + Math.abs(dy);
            if (approaching && d < best) { best = d; req = { light: zone.light, axis: zone.axis }; }
        });
        return req;
    }

    /** @returns {{priorityGiven:boolean}} */
    update(dt) {
        const req = this.bus ? this.busApproach(this.bus) : null;
        let priorityGiven = false;
        for (const l of this.lights.values()) {
            const ev = l.update(dt, req && req.light === l ? req : null);
            if (ev === 'priority') priorityGiven = true;
        }
        return { priorityGiven };
    }
}