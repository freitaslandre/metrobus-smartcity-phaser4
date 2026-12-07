/**
 * config.js — Constantes globais do jogo e parâmetros de cada nível.
 * Centralizar aqui os números facilita afinar a dificuldade.
 */

// Dimensões lógicas do ecrã (o Scale Manager ajusta ao tamanho real da janela)
export const GAME_WIDTH = 1280;
export const GAME_HEIGHT = 720;

// Geometria da cidade (grelha de ruas)
export const TILE = 48;              // tamanho de cada tile em píxeis
export const BLOCK = 8;              // período da grelha: 2 tiles de estrada + 6 de quarteirão
export const CELL = TILE * BLOCK;    // distância entre cruzamentos (384 px)
export const ROAD_HALF = TILE;       // meia largura da estrada (a estrada tem 2 tiles = 96 px)
export const LANE_OFFSET = 24;       // distância do centro da estrada ao centro de cada faixa
export const STOP_LINE = 118;        // distância do centro do cruzamento ao ponto de paragem dos carros

// Autocarro
export const BUS = {
    maxSpeed: 230,          // px/s
    reverseSpeed: 80,
    accel: 170,
    brake: 340,
    drag: 90,
    turnRate: 2.6,          // rad/s à velocidade máxima
    capacity: 20,
    serveSpeed: 28,         // abaixo desta velocidade o autocarro conta como "parado" numa paragem
    serveTime: 1.0,         // segundos parado para embarcar/desembarcar
    seriousCrashSpeed: 120  // acima disto uma colisão com veículo é "grave" (perde vida)
};

// Pontuação
export const SCORE = {
    perPassenger: 10,       // por cada passageiro entregue
    quickBonus: 5,          // extra por passageiro se a entrega for rápida
    onDemandBonus: 40,      // pedido on-demand cumprido a tempo
    redLight: -50,          // passar sinal vermelho
    carBump: -20,           // toque num veículo
    seriousCrash: -60,      // colisão grave
    levelBonus: 100         // concluir o nível (+ bónus de bateria)
};

// Bateria / Smart Grid
export const BATTERY = {
    idleDrain: 0.12,        // %/s parado
    speedDrain: 0.85,       // %/s extra à velocidade máxima
    loadFactor: 0.5,        // lotação cheia aumenta o consumo em 50%
    chargeRate: 14          // %/s numa estação de carregamento
};

export const START_LIVES = 3;
export const INFRACTIONS_PER_LIFE = 5;   // a cada 5 sinais vermelhos no mesmo nível perde-se uma vida

/**
 * Parâmetros de cada nível — a aleatoriedade é sempre controlada por estes limites.
 * cols/rows = número de cruzamentos da grelha.
 */
export const LEVELS = [
    {
        id: 1,
        name: 'Cidade Calma',
        description: 'Para aprender: pouco trânsito, poucos peões e nenhuma obra. A rota é sempre direta.',
        cols: 6, rows: 5,
        cars: 9,
        carSpeed: [85, 110],
        crosswalks: 6, pedsPerCrosswalk: 1, jaywalkChance: 0,
        routeStops: 4, extraStops: 3,
        chargers: 2,
        initialBlocks: 0, newBlockEvery: null, maxBlocks: 0, blockLifetime: null,   // sem bloqueios: rotas diretas
        onDemandEvery: [30, 45], onDemandTime: 40, maxOnDemand: 1,
        drainMul: 1.0,
        lightGreen: [5, 7]
    },
    {
        id: 2,
        name: 'Muita Gente',
        description: 'Mais carros e peões, alguns a atravessar fora da passadeira. Aparecem obras e pedidos on-demand.',
        cols: 7, rows: 6,
        cars: 16,
        carSpeed: [95, 130],
        crosswalks: 14, pedsPerCrosswalk: 2, jaywalkChance: 0.06,
        routeStops: 6, extraStops: 4,
        chargers: 3,
        initialBlocks: 2, newBlockEvery: [18, 28], maxBlocks: 4, blockLifetime: [35, 55],
        onDemandEvery: [18, 28], onDemandTime: 32, maxOnDemand: 2,
        drainMul: 1.15,
        lightGreen: [4, 6]
    },
    {
        id: 3,
        name: 'Hora de Ponta',
        description: 'Trânsito intenso, peões distraídos e obras frequentes. A bateria gasta-se mais depressa.',
        cols: 7, rows: 6,
        cars: 24,
        carSpeed: [100, 140],
        crosswalks: 16, pedsPerCrosswalk: 2, jaywalkChance: 0.1,
        routeStops: 7, extraStops: 4,
        chargers: 3,
        initialBlocks: 3, newBlockEvery: [12, 20], maxBlocks: 5, blockLifetime: [30, 45],
        onDemandEvery: [15, 22], onDemandTime: 28, maxOnDemand: 2,
        drainMul: 1.3,
        lightGreen: [4, 6]
    }
];

// Chaves de armazenamento local
export const STORAGE_KEYS = {
    highscores: 'metrobus_highscores',
    settings: 'metrobus_settings'
};

// Cores da interface
export const COLORS = {
    primary: 0x1fb6ff,
    accent: 0x39e58c,
    warn: 0xffc93c,
    danger: 0xff4d5e,
    dark: 0x0e1726,
    panel: 0x14213d
};
