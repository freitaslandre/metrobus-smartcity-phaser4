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
    PARK_TREE: 14, PARK: 15, PLAZA: 16, DEPOT: 17
};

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
        this.crosswalks = [];                                 // matriz [linha][coluna] com o índice do tile

        this.buildGraph();
        this.buildTiles();
        this.pickCrosswalks();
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
                mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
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

    // ------------------------------------------------------------ TILES
    /**
     * Preenche a matriz de tiles. Cada período de 8 tiles tem 2 de estrada e 6 de quarteirão:
     * com o resto da divisão por 8 (mx, my) sabe-se se o tile é estrada, passadeira, passeio ou interior.
     */
    buildTiles() {
        const rng = this.rng;
        // tipo de cada quarteirão, sorteado com pesos (weightedPick favorece os primeiros da lista)
        const blockTypes = [];
        for (let bj = 0; bj < this.rows - 1; bj++) {
            blockTypes[bj] = [];
            for (let bi = 0; bi < this.cols - 1; bi++) {
                blockTypes[bj][bi] = {
                    type: rng.weightedPick(['buildings', 'buildings', 'buildings', 'solar', 'park', 'plaza']),
                    roofs: [rng.pick([T.ROOF_GRAY, T.ROOF_BRICK, T.ROOF_BLUE, T.ROOF_DARK]), rng.pick([T.ROOF_GRAY, T.ROOF_BRICK, T.ROOF_BLUE])]
                };
            }
        }

        for (let ty = 0; ty < this.tilesH; ty++) {
            const row = [];
            for (let tx = 0; tx < this.tilesW; tx++) {
                const mx = tx % BLOCK, my = ty % BLOCK;
                const roadV = mx < 2, roadH = my < 2;      // os 2 primeiros tiles de cada período são estrada
                let t;
                if (roadV && roadH) t = T.ASPHALT;                                                         // cruzamento
                else if (roadH) t = (mx === 2 || mx === 7) ? T.CROSS_H : (my === 0 ? T.ROAD_H_TOP : T.ROAD_H_BOTTOM); // rua horizontal
                else if (roadV) t = (my === 2 || my === 7) ? T.CROSS_V : (mx === 0 ? T.ROAD_V_LEFT : T.ROAD_V_RIGHT); // rua vertical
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

    // ------------------------------------------------------------ PASSADEIRAS
    /**
     * Escolhe ao acaso as passadeiras (cruzamento + braço) onde vão circular peões.
     * A passadeira fica a 72 px do centro do cruzamento; o peão atravessa de um passeio
     * ao outro, perpendicularmente à rua (por isso só serve se as duas pontas forem passeio).
     */
    pickCrosswalks() {
        const candidates = [];
        for (const n of this.nodes) {
            for (const d of Object.keys(n.links)) {
                const dir = DIRS[d];
                const cxp = n.x + dir.x * 72, cyp = n.y + dir.y * 72;      // centro da passadeira
                const px = dir.y !== 0 ? 1 : 0, py = dir.x !== 0 ? 1 : 0;  // direção em que o peão anda
                const start = { x: cxp - px * 72, y: cyp - py * 72 };
                const end = { x: cxp + px * 72, y: cyp + py * 72 };
                if (this.tileAt(start.x, start.y) !== T.SIDEWALK || this.tileAt(end.x, end.y) !== T.SIDEWALK) continue;
                candidates.push({ node: n, arm: d, roadAxis: dir.axis, start, end, center: { x: cxp, y: cyp } });
            }
        }
        this.rng.shuffle(candidates);
        this.crosswalks = candidates.slice(0, this.level.crosswalks);
    }
}