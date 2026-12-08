/**
 * PassengerManager.js — Linha regular, passageiros e pedidos on-demand.
 *
 *  - A linha do nível é uma sequência de paragens (ordenadas pelo vizinho mais próximo
 *    a partir da Central) terminando com o regresso à Central.
 *  - Em cada paragem saem alguns passageiros (pontos) e entram os que estão à espera.
 *  - Entregas rápidas (abaixo do "tempo de referência" calculado pela rota) dão bónus.
 *  - Pedidos on-demand surgem aleatoriamente noutras paragens, com tempo limitado.
 */
import BusStop from '../entities/BusStop.js';
import { BUS, SCORE } from '../config.js';

export default class PassengerManager {
    constructor(scene, city, level, rng) {
        this.scene = scene;
        this.city = city;
        this.level = level;
        this.rng = rng;

        this.depot = new BusStop(scene, city, city.features.depot, 'CENTRAL', 'depot');

        // separa as paragens da linha regular das extra
        const all = city.features.stops.slice();
        const lineEdges = all.slice(0, level.routeStops);
        const extraEdges = all.slice(level.routeStops);

        // ordena a linha com a heurística do vizinho mais próximo (rota sensata)
        const ordered = [];
        let cur = city.features.depot.mid;
        const pool = lineEdges.slice();
        while (pool.length) {
            pool.sort((a, b) => Math.hypot(a.mid.x - cur.x, a.mid.y - cur.y) - Math.hypot(b.mid.x - cur.x, b.mid.y - cur.y));
            const e = pool.shift();
            ordered.push(e);
            cur = e.mid;
        }
        this.route = ordered.map((e, i) => new BusStop(scene, city, e, `P${i + 1}`));
        this.extra = extraEdges.map((e, i) => new BusStop(scene, city, e, `X${i + 1}`));
        this.allStops = [...this.route, ...this.extra];

        for (const s of this.route) s.setWaiting(rng.between(2, 5), rng);

        this.index = 0;                 // índice da próxima paragem da linha (== route.length -> Central)
        this.serveTimer = 0;
        this.serving = null;
        this.delivered = 0;
        this.legTime = 0;               // tempo desde a última paragem (para o bónus de rapidez)
        this.parTime = 60;
        this.nextOnDemand = rng.realInRange(level.onDemandEvery[0], level.onDemandEvery[1]);
        this.refreshTargets();
    }

    /** Destino atual (paragem da linha ou a Central no fim). */
    get target() {
        return this.index < this.route.length ? this.route[this.index] : this.depot;
    }

    get activeOnDemand() { return this.allStops.filter((s) => s.onDemand > 0); }

    /** Marca no mapa (anel) só a paragem que é o destino atual. */
    refreshTargets() {
        for (const s of [...this.allStops, this.depot]) s.setTarget(s === this.target);
    }

    /** Define o tempo de referência para a próxima entrega com base no comprimento da rota. */
    setPar(routeLength) {
        this.parTime = routeLength / (BUS.maxSpeed * 0.55) + BUS.serveTime + 6;
    }

    /**
     * @returns {Array} eventos para a GameScene: {type, ...}
     */
    update(dt, bus) {
        const events = [];
        this.legTime += dt;

        // --- pedidos on-demand: expirar
        for (const s of this.activeOnDemand) {
            s.onDemand -= dt;
            if (s.onDemand <= 0) {
                s.onDemand = 0;
                s.setWaiting(0, this.rng);
                s.setTarget(s === this.target);
                events.push({ type: 'ondemand-expired', stop: s });
            }
        }
        // --- pedidos on-demand: criar (aleatoriedade controlada)
        this.nextOnDemand -= dt;
        if (this.nextOnDemand <= 0) {
            this.nextOnDemand = this.rng.realInRange(this.level.onDemandEvery[0], this.level.onDemandEvery[1]);
            if (this.activeOnDemand.length < this.level.maxOnDemand) {
                const options = this.allStops.filter((s) => s !== this.target && s.onDemand <= 0 &&
                    Math.hypot(s.edge.mid.x - bus.x, s.edge.mid.y - bus.y) > 250 && this.route.indexOf(s) < this.index);
                const pool = options.length ? options : this.extra.filter((s) => s.onDemand <= 0);
                if (pool.length) {
                    const s = this.rng.pick(pool);
                    s.onDemand = this.level.onDemandTime;
                    s.setWaiting(this.rng.between(2, 4), this.rng);
                    s.setTarget(false);
                    events.push({ type: 'ondemand-new', stop: s });
                }
            }
        }

        // --- servir paragens: o autocarro tem de estar (quase) parado com alguma parte dentro do
        // retângulo marcado na estrada (o anel à volta só indica qual é a paragem)
        const slow = Math.abs(bus.speed) < BUS.serveSpeed;
        let candidate = null;
        if (slow) {
            if (this.target.touchesBus(bus)) candidate = this.target;
            else candidate = this.activeOnDemand.find((s) => s.touchesBus(bus)) || null;
        }
        if (candidate && candidate === this.serving) {
            this.serveTimer += dt;
            if (this.serveTimer >= BUS.serveTime) {
                events.push(...this.serve(candidate, bus));
                this.serveTimer = 0;
                this.serving = null;
            }
        } else {
            this.serving = candidate;
            this.serveTimer = 0;
        }
        return events;
    }

    /** Embarque/desembarque numa paragem. */
    serve(stop, bus) {
        const events = [];
        const rng = this.rng;
        if (stop.onDemand > 0 && stop !== this.target) {
            // pedido on-demand cumprido
            const free = BUS.capacity - bus.passengers;
            const board = Math.min(stop.waiting, free);
            stop.boardAnimation(bus, board);
            bus.passengers += board;
            const bonus = SCORE.onDemandBonus + Math.ceil(stop.onDemand);
            stop.onDemand = 0;
            stop.setWaiting(0, rng);
            stop.setTarget(false);
            events.push({ type: 'ondemand-done', stop, board, points: bonus });
            return events;
        }

        // paragem da linha (ou Central)
        const isDepot = stop === this.depot;
        let alight;
        if (isDepot) alight = bus.passengers;
        else if (bus.passengers > 0) alight = rng.between(Math.ceil(bus.passengers * 0.3), Math.ceil(bus.passengers * 0.7));
        else alight = 0;
        if (isDepot) stop.alightAnimation(bus, alight);   // no terminal toda a gente sai do autocarro
        bus.passengers -= alight;
        this.delivered += alight;

        const quick = this.legTime <= this.parTime;
        let points = alight * SCORE.perPassenger + (quick ? alight * SCORE.quickBonus : 0);

        let board = 0;
        let onDemand = false;                    // a paragem da linha também tinha um pedido on-demand?
        if (!isDepot) {
            board = Math.min(stop.waiting, BUS.capacity - bus.passengers);
            stop.boardAnimation(bus, board);
            bus.passengers += board;
            // se também houvesse um pedido on-demand nesta paragem, conta o bónus
            if (stop.onDemand > 0) { points += SCORE.onDemandBonus; stop.onDemand = 0; onDemand = true; }
            stop.setWaiting(0, rng);
        }
        events.push({ type: 'served', stop, alight, board, points, quick, isDepot, onDemand });

        this.index++;
        this.legTime = 0;
        if (isDepot) {
            this.index = this.route.length + 1;  // terminado
            events.push({ type: 'level-complete' });
        }
        this.refreshTargets();
        return events;
    }

    get serveProgress() {
        return this.serving ? this.serveTimer / BUS.serveTime : 0;
    }
}