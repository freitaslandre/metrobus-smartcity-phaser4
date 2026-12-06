/**
 * BlockageManager.js — Cria e remove bloqueios aleatórios (obras/acidentes).
 * A aleatoriedade é controlada: quantidade máxima, intervalo e duração definidos
 * por nível, e nunca se bloqueia uma rua se isso desligar parte da cidade.
 */
import RoadBlock from '../entities/RoadBlock.js';

export default class BlockageManager {
    constructor(scene, city, level, rng, traffic) {
        this.scene = scene;
        this.city = city;
        this.level = level;
        this.rng = rng;
        this.traffic = traffic;
        this.group = scene.physics.add.staticGroup();
        this.blocks = [];
        this.nextIn = level.newBlockEvery ? rng.realInRange(level.newBlockEvery[0], level.newBlockEvery[1]) : Infinity;
    }

    spawnInitial(bus) {
        for (let k = 0; k < this.level.initialBlocks; k++) this.trySpawn(bus, true);
    }

    /** Tenta criar um bloqueio numa rua válida. Devolve o bloqueio ou null. */
    trySpawn(bus, initial = false) {
        if (this.blocks.length >= this.level.maxBlocks) return null;
        const candidates = this.city.edges.filter((e) =>
            !e.feature && !e.blocked &&
            Math.hypot(e.mid.x - bus.x, e.mid.y - bus.y) > 350 &&
            (initial || !this.traffic.edgeHasCars(e)) &&
            this.city.isConnectedWithout(e));
        if (!candidates.length) return null;
        const edge = this.rng.pick(candidates);
        const type = this.rng.frac() < 0.6 ? 'obras' : 'acidente';
        const life = this.level.blockLifetime ? this.rng.realInRange(this.level.blockLifetime[0], this.level.blockLifetime[1]) : null;
        const block = new RoadBlock(this.scene, edge, type, this.group, life);
        this.blocks.push(block);
        return block;
    }

    /** @returns {{added: RoadBlock|null, removed: boolean}} */
    update(dt, bus) {
        let added = null, removed = false;
        for (const b of [...this.blocks]) {
            if (b.life === null) continue;
            b.life -= dt;
            if (b.life <= 0) {
                b.destroy();
                this.blocks.splice(this.blocks.indexOf(b), 1);
                removed = true;
            }
        }
        this.nextIn -= dt;
        if (this.nextIn <= 0) {
            added = this.trySpawn(bus);
            this.nextIn = this.rng.realInRange(this.level.newBlockEvery[0], this.level.newBlockEvery[1]);
        }
        return { added, removed };
    }
}