/**
 * CityMap.js — Geração procedimental da cidade.
 * A cidade é uma grelha de cruzamentos (nós) ligados por ruas (arestas).
 * A partir dessa grelha é gerada a matriz de tiles usada pelo Tilemap.
 */
import { TILE, BLOCK, CELL, ROAD_HALF } from '../config.js';

// Índices das peças no tileset (assets/images/tiles.png), da esquerda para a direita
export const T = {
    GRASS: 0, ASPHALT: 1,
    ROAD_H_TOP: 2, ROAD_H_BOTTOM: 3, ROAD_V_LEFT: 4, ROAD_V_RIGHT: 5,
    CROSS_H: 6, CROSS_V: 7,
    SIDEWALK: 8,
    ROOF_GRAY: 9, ROOF_BRICK: 10, ROOF_BLUE: 11, ROOF_DARK: 12, ROOF_SOLAR: 13,
    PARK_TREE: 14, PARK: 15, PLAZA: 16, DEPOT: 17,
    // esquinas arredondadas dos passeios (canto do quarteirão virado para o cruzamento)
    CORNER_TL: 18, CORNER_TR: 19, CORNER_BL: 20, CORNER_BR: 21
};
/** O tile é passeio (direito ou esquina arredondada)? */
export const isSidewalk = (t) => t === T.SIDEWALK || (t >= T.CORNER_TL && t <= T.CORNER_BR);

// Direções (vetores unitários) e o eixo a que pertencem
export const DIRS = {
    E: { x: 1, y: 0, axis: 'EW' },
    W: { x: -1, y: 0, axis: 'EW' },
    S: { x: 0, y: 1, axis: 'NS' },
    N: { x: 0, y: -1, axis: 'NS' }
};

export default class CityMap {
    /**
     * @param {object} level  parâmetros do nível (config.js)
     * @param {Phaser.Math.RandomDataGenerator} rng  gerador aleatório com semente
     */
    constructor(level, rng) {
        this.level = level;
        this.rng = rng;
        this.cols = level.cols;                         // número de cruzamentos na horizontal
        this.rows = level.rows;                         // número de cruzamentos na vertical
        this.tilesW = (this.cols - 1) * BLOCK + 2;      // largura do mapa em tiles
        this.tilesH = (this.rows - 1) * BLOCK + 2;      // altura do mapa em tiles
        this.width = this.tilesW * TILE;                // largura do mundo em píxeis
        this.height = this.tilesH * TILE;

        this.nodes = [];
        this.edges = [];
        this.data = [];
        this.pedCorners = [];                           // grafo dos peões: esquinas dos passeios
        this.features = { depot: null, stops: [], chargers: [] };   // ruas da central, paragens e carregadores
        
        this.buildGraph();
        this.placeFeatures();
        this.buildTiles();
        this.buildPedestrianGraph();
    }

    // ------------------------------------------------------------ GRAFO
    /** Cria os cruzamentos (nós) e as ruas que os ligam (arestas). */
    buildGraph() {
        for (let j = 0; j < this.rows; j++) {
            for (let i = 0; i < this.cols; i++) {
                this.nodes.push({
                    id: j * this.cols + i, i, j,
                    x: i * CELL + ROAD_HALF, y: j * CELL + ROAD_HALF,   // centro do cruzamento em píxeis
                    links: {}                                           // direção -> { node, edge }
                });
            }
        }
        // liga cada nó ao vizinho da direita (E) e ao de baixo (S); a ligação inversa é guardada no outro nó
        const link = (a, b, dir, back) => {
            const edge = {
                id: this.edges.length, a, b,
                axis: DIRS[dir].axis,
                mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
                blocked: false,       // rua cortada (obras/acidente)
                feature: null         // 'depot' | 'stop' | 'charger' quando tem um elemento da cidade
            };
            this.edges.push(edge);
            a.links[dir] = { node: b, edge };
            b.links[back] = { node: a, edge };
        };
        for (let j = 0; j < this.rows; j++) {
            for (let i = 0; i < this.cols; i++) {
                const n = this.nodeAt(i, j);
                if (i < this.cols - 1) link(n, this.nodeAt(i + 1, j), 'E', 'W');
                if (j < this.rows - 1) link(n, this.nodeAt(i, j + 1), 'S', 'N');
            }
        }
    }

    nodeAt(i, j) {
        if (i < 0 || j < 0 || i >= this.cols || j >= this.rows) return null;
        return this.nodes[j * this.cols + i];
    }

    /** Cruzamento mais próximo de um ponto (arredonda a posição à grelha). */
    nearestNode(x, y) {
        const i = Math.min(this.cols - 1, Math.max(0, Math.round((x - ROAD_HALF) / CELL)));
        const j = Math.min(this.rows - 1, Math.max(0, Math.round((y - ROAD_HALF) / CELL)));
        return this.nodeAt(i, j);
    }

    /** Rua (aresta) mais próxima de um ponto: projeta o ponto em cada segmento e fica com o mais perto. */
    nearestEdge(x, y) {
        let best = null, bestD = Infinity;
        for (const e of this.edges) {
            // como as ruas são horizontais ou verticais, a projeção é só "prender" x e y ao segmento
            const px = Math.max(Math.min(e.a.x, e.b.x), Math.min(Math.max(e.a.x, e.b.x), x));
            const py = Math.max(Math.min(e.a.y, e.b.y), Math.min(Math.max(e.a.y, e.b.y), y));
            const d = (px - x) ** 2 + (py - y) ** 2;
            if (d < bestD) { bestD = d; best = e; }
        }
        return best;
    }

    /**
     * O grafo continua todo ligado sem a rua "skip"? Pesquisa em profundidade (DFS) a partir
     * do primeiro cruzamento: se chegar a todos, a cidade não fica dividida.
     * Usado para nunca criar bloqueios que deixem paragens inacessíveis.
     */
    isConnectedWithout(skip) {
        const seen = new Set([this.nodes[0].id]);
        const stack = [this.nodes[0]];
        while (stack.length) {
            const n = stack.pop();
            for (const d in n.links) {
                const { node, edge } = n.links[d];
                if (edge === skip || edge.blocked || seen.has(node.id)) continue;
                seen.add(node.id);
                stack.push(node);
            }
        }
        return seen.size === this.nodes.length;
    }

    // ------------------------------------------------------------ ELEMENTOS
    /**
     * Posição no passeio ao lado de uma rua (onde ficam os abrigos). Fica do lado de baixo
     * (ruas horizontais) ou da direita (ruas verticais), exceto na borda do mapa.
     */
    sideOf(edge) {
        if (edge.axis === 'EW') {
            const south = edge.a.j < this.rows - 1;
            return { x: edge.mid.x, y: edge.mid.y + (south ? 72 : -72), side: south ? 1 : -1 };
        }
        const east = edge.a.i < this.cols - 1;
        return { x: edge.mid.x + (east ? 72 : -72), y: edge.mid.y, side: east ? 1 : -1 };
    }

    /** Escolhe ao acaso as ruas da Central, dos carregadores e das paragens, afastadas entre si. */
    placeFeatures() {
        const rng = this.rng;
        const free = () => this.edges.filter((e) => !e.feature);
        const farFrom = (e, list, min) => list.every((o) => Math.hypot(o.mid.x - e.mid.x, o.mid.y - e.mid.y) >= min);

        // Central de Transportes: numa rua horizontal perto do centro do mapa
        const cx = this.width / 2, cy = this.height / 2;
        const central = this.edges.filter((e) => e.axis === 'EW' && Math.hypot(e.mid.x - cx, e.mid.y - cy) < CELL * 1.6);
        const depot = rng.pick(central.length ? central : this.edges);
        depot.feature = 'depot';
        this.features.depot = depot;

        // estações de carregamento (Smart Grid): bem afastadas entre si e da Central
        const placed = [depot];
        let guard = 0;
        while (this.features.chargers.length < this.level.chargers && guard++ < 500) {
            const e = rng.pick(free());
            if (!farFrom(e, placed, CELL * 2)) continue;
            e.feature = 'charger';
            this.features.chargers.push(e);
            placed.push(e);
        }

        // paragens: as da linha regular + extra (usadas pelos pedidos on-demand)
        const total = this.level.routeStops + this.level.extraStops;
        guard = 0;
        while (this.features.stops.length < total && guard++ < 1000) {
            const e = rng.pick(free());
            if (!farFrom(e, placed, CELL * 1.2)) continue;
            e.feature = 'stop';
            this.features.stops.push(e);
            placed.push(e);
        }
    }

    /** Quarteirão ao lado de uma rua (do lado do passeio onde ficam os elementos). */
    blockBeside(edge) {
        const s = this.sideOf(edge);
        const bi = Math.floor(s.x / CELL), bj = Math.floor(s.y / CELL);
        if (bi < 0 || bj < 0 || bi >= this.cols - 1 || bj >= this.rows - 1) return null;
        return { bi, bj };
    }

    // ------------------------------------------------------------ TILES
    /**
     * Preenche a matriz de tiles. Cada período de 8 tiles tem 2 de estrada e 6 de quarteirão:
     * com o resto da divisão por 8 (mx, my) sabe-se se o tile é estrada, passadeira, passeio ou interior.
     */
    buildTiles() {
        const rng = this.rng;
        // tipo de cada quarteirão, sorteado com pesos (weightedPick favorece os primeiros da lista)
        const blockTypes = [];
        const depotBlock = this.blockBeside(this.features.depot);   // quarteirão do edifício da Central
        for (let bj = 0; bj < this.rows - 1; bj++) {
            blockTypes[bj] = [];
            for (let bi = 0; bi < this.cols - 1; bi++) {
                let type = rng.weightedPick(['buildings', 'buildings', 'buildings', 'solar', 'park', 'plaza']);
                if (depotBlock && depotBlock.bi === bi && depotBlock.bj === bj) type = 'depot';
                blockTypes[bj][bi] = {
                    type,
                    roofs: [rng.pick([T.ROOF_GRAY, T.ROOF_BRICK, T.ROOF_BLUE, T.ROOF_DARK]), rng.pick([T.ROOF_GRAY, T.ROOF_BRICK, T.ROOF_BLUE])]
                };
            }
        }

        this.curbCorners = [];      // centros dos arcos das esquinas (para as colisões circulares)
        for (let ty = 0; ty < this.tilesH; ty++) {
            const row = [];
            for (let tx = 0; tx < this.tilesW; tx++) {
                const mx = tx % BLOCK, my = ty % BLOCK;
                const roadV = mx < 2, roadH = my < 2;      // os 2 primeiros tiles de cada período são estrada
                let t;
                if (roadV && roadH) t = T.ASPHALT;                                                         // cruzamento
                else if (roadH) t = (mx === 2 || mx === 7) ? T.CROSS_H : (my === 0 ? T.ROAD_H_TOP : T.ROAD_H_BOTTOM); // rua horizontal
                else if (roadV) t = (my === 2 || my === 7) ? T.CROSS_V : (mx === 0 ? T.ROAD_V_LEFT : T.ROAD_V_RIGHT); // rua vertical
                else if ((mx === 2 || mx === 7) && (my === 2 || my === 7)) {
                    // esquina do quarteirão: o passeio é um quarto de círculo com centro no canto interior
                    // do tile (raio de 1 tile); o resto do tile passa a ser estrada, para as curvas serem redondas
                    const left = mx === 2, top = my === 2;
                    t = top ? (left ? T.CORNER_TL : T.CORNER_TR) : (left ? T.CORNER_BL : T.CORNER_BR);
                    this.curbCorners.push({ x: (left ? tx + 1 : tx) * TILE, y: (top ? ty + 1 : ty) * TILE, r: TILE });
                }
                else if (mx === 2 || mx === 7 || my === 2 || my === 7) t = T.SIDEWALK;                    // anel de passeio
                else {
                    const b = blockTypes[Math.floor(ty / BLOCK)][Math.floor(tx / BLOCK)];
                    t = this.innerTile(b, mx - 3, my - 3);                                                // interior 4x4
                }
                row.push(t);
            }
            this.data.push(row);
        }
    }

    /** Tile do interior (4x4) de um quarteirão, conforme o tipo sorteado. */
    innerTile(b, x, y) {
        const rng = this.rng;
        switch (b.type) {
            case 'depot': return T.DEPOT;
            case 'park': return rng.frac() < 0.45 ? T.PARK_TREE : T.PARK;
            case 'plaza': return (x === 0 || x === 3 || y === 0 || y === 3) && rng.frac() < 0.5 ? T.PARK_TREE : T.PLAZA;
            case 'solar': return (x < 2) === (y < 2) ? T.ROOF_SOLAR : b.roofs[0];
            default: return (x < 2) ? b.roofs[0] : b.roofs[1];
        }
    }

    /** Índice do tile numa posição em píxeis (-1 fora do mapa). */
    tileAt(x, y) {
        const tx = Math.floor(x / TILE), ty = Math.floor(y / TILE);
        if (ty < 0 || ty >= this.tilesH || tx < 0 || tx >= this.tilesW) return -1;
        return this.data[ty][tx];
    }

    // ------------------------------------------------------------ PEÕES
    /**
     * Grafo dos peões. Os vértices são as esquinas dos passeios: 4 por cruzamento, a 72 px
     * do centro na diagonal (só as que caem em cima de passeio). As ligações são de dois tipos:
     *   - 'walk':  ao longo do passeio, até à esquina correspondente do cruzamento vizinho;
     *   - 'cross': pela passadeira, para a esquina do outro lado da rua (depende do semáforo).
     */
    buildPedestrianGraph() {
        const O = 72;
        const key = (n, sx, sy) => `${n.id}:${sx}:${sy}`;
        const map = new Map();
        for (const n of this.nodes) {
            for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
                const x = n.x + sx * O, y = n.y + sy * O;
                if (!isSidewalk(this.tileAt(x, y))) continue;
                const c = { id: key(n, sx, sy), node: n, sx, sy, x, y, links: [] };
                map.set(c.id, c);
                this.pedCorners.push(c);
            }
        }
        const link = (a, b, type, node = null, roadAxis = null) => {
            if (!a || !b) return;
            a.links.push({ to: b, type, node, roadAxis });
            b.links.push({ to: a, type, node, roadAxis });
        };
        for (const c of this.pedCorners) {
            const n = c.node;
            // pelo passeio: esquina da direita (E) e esquina de baixo (S) do cruzamento vizinho
            if (c.sx === 1 && n.links.E) link(c, map.get(key(n.links.E.node, -1, c.sy)), 'walk');
            if (c.sy === 1 && n.links.S) link(c, map.get(key(n.links.S.node, c.sx, -1)), 'walk');
            // pela passadeira: atravessa o braço E/W (rua do eixo EW) ou o braço N/S (rua do eixo NS)
            if (c.sy === -1 && n.links[c.sx === 1 ? 'E' : 'W']) link(c, map.get(key(n, c.sx, 1)), 'cross', n, 'EW');
            if (c.sx === -1 && n.links[c.sy === 1 ? 'S' : 'N']) link(c, map.get(key(n, 1, c.sy)), 'cross', n, 'NS');
        }
        // esquinas sem ligações não servem
        this.pedCorners = this.pedCorners.filter((c) => c.links.length > 0);
    }
}