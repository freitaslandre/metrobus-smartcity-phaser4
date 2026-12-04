import Phaser from '../phaser.js';
import CityMap, { T } from '../world/CityMap.js';
import Bus from '../entities/Bus.js';
import { TILE, LEVELS } from '../config.js';

export default class GameScene extends Phaser.Scene {
    constructor() { super('Game'); }

    init(data) {
        this.levelIndex = data.level ?? 0;
        // semente: com a mesma semente, a cidade gerada é sempre igual (aleatoriedade controlada)
        this.seed = data.seed ?? String(Date.now() % 1000000);
    }

    create() {
        this.level = LEVELS[this.levelIndex];
        this.rng = new Phaser.Math.RandomDataGenerator([this.seed + '-' + this.level.id]);

        // ---------- cidade: matriz gerada pelo CityMap + tileset PNG = Tilemap
        const city = this.city = new CityMap(this.level, this.rng);
        const map = this.make.tilemap({ data: city.data, tileWidth: TILE, tileHeight: TILE });
        const tileset = map.addTilesetImage('tiles', 'tiles', TILE, TILE, 0, 0);
        this.layer = map.createLayer(0, tileset, 0, 0);
        this.layer.setCollisionBetween(T.SIDEWALK, T.DEPOT);    // passeios e quarteirões são sólidos
        this.physics.world.setBounds(0, 0, city.width, city.height);

        // ---------- autocarro: começa numa rua horizontal perto do centro, na faixa da direita (+24 px)
        const start = city.nodeAt(Math.floor(city.cols / 2) - 1, Math.floor(city.rows / 2)).links.E.edge;
        this.bus = new Bus(this, start.mid.x, start.mid.y + 24, 0);

        // ---------- colisão do autocarro com os tiles sólidos
        this.physics.add.collider(this.bus, this.layer, () => this.bus.bounce());

        // ---------- câmara: segue o autocarro com suavização (lerp 0.12)
        const cam = this.cameras.main;
        cam.setBounds(0, 0, city.width, city.height);
        cam.startFollow(this.bus, true, 0.12, 0.12);

        // ---------- teclado: setas ou WASD; espaço = buzina
        const K = Phaser.Input.Keyboard.KeyCodes;
        this.keys = this.input.keyboard.addKeys({
            up: K.UP, down: K.DOWN, left: K.LEFT, right: K.RIGHT,
            w: K.W, s: K.S, a: K.A, d: K.D, horn: K.SPACE
        });
        this.keys.horn.on('down', () => this.sound.play('horn'));

        this.input.keyboard.on('keydown-R', () => this.scene.restart({ level: this.levelIndex }));   // nova cidade
        this.input.keyboard.once('keydown-ESC', () => this.scene.start('Menu'));

        // F: alterna ecrã inteiro
        this.input.keyboard.on('keydown-F', () => this.scale.toggleFullscreen());
    }

    update(time, delta) {
        const dt = Math.min(delta / 1000, 0.05);   // em segundos; limitado para evitar saltos se o jogo engasgar
        this.bus.drive(dt, this.readInput());
    }

    /** Converte as teclas num "input" para o autocarro (throttle e steer entre -1 e 1). */
    readInput() {
        const k = this.keys;
        const throttle = (k.up.isDown || k.w.isDown ? 1 : 0) - (k.down.isDown || k.s.isDown ? 1 : 0);
        const steer = (k.right.isDown || k.d.isDown ? 1 : 0) - (k.left.isDown || k.a.isDown ? 1 : 0);
        return { throttle, steer };
    }
}