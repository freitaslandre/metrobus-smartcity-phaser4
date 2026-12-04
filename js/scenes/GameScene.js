import Phaser from '../phaser.js';
import CityMap, { T } from '../world/CityMap.js';
import { GAME_WIDTH, TILE, LEVELS } from '../config.js';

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
        // passeios e quarteirões são sólidos (usado quando o autocarro tiver física)
        this.layer.setCollisionBetween(T.SIDEWALK, T.DEPOT);
        this.physics.world.setBounds(0, 0, city.width, city.height);

        // ---------- câmara: limitada ao tamanho da cidade; por agora move-se com as setas
        const cam = this.cameras.main;
        cam.setBounds(0, 0, city.width, city.height);
        this.cursors = this.input.keyboard.createCursorKeys();

        this.add.text(GAME_WIDTH - 16, 16, `Nível ${this.level.id} · semente ${this.seed}\nSetas: mover câmara · R: nova cidade · ESC: menu`, {
            fontFamily: 'Arial', fontSize: '16px', color: '#ffffff', backgroundColor: '#0e1726cc', padding: { x: 8, y: 6 }, align: 'right'
        }).setOrigin(1, 0).setScrollFactor(0);   // scrollFactor 0 = fica fixo no ecrã

        this.input.keyboard.on('keydown-R', () => this.scene.restart({ level: this.levelIndex }));   // nova semente
        this.input.keyboard.once('keydown-ESC', () => this.scene.start('Menu'));
    }

    update(time, delta) {
        // câmara temporária: será substituída por seguir o autocarro no passo seguinte
        const speed = 0.6 * delta;
        const cam = this.cameras.main;
        if (this.cursors.left.isDown) cam.scrollX -= speed;
        if (this.cursors.right.isDown) cam.scrollX += speed;
        if (this.cursors.up.isDown) cam.scrollY -= speed;
        if (this.cursors.down.isDown) cam.scrollY += speed;
    }
}